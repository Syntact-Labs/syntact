import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeBitbucketAdapter, type BitbucketClient } from './bitbucket-adapter.ts';

// ── Fake BitbucketClient ──────────────────────────────────────────────────────────────────────────
// Records every call and returns programmable fixtures. No network, no real fetch, no token. The
// fake represents the seam's ALREADY-FILTERED result for listOpenPullRequests (the head→base filter
// is the factory's job — see bitbucket-factory.ts), so `openPRs` is whatever the seam would return.

interface FakePr {
  id: number;
  links: { html: { href: string } };
}
interface FakeComment {
  id: number;
  content: { raw: string };
}
interface FakeOpts {
  /** Open PRs the seam returns for the head→base pair (already filtered). Default: none. */
  openPRs?: FakePr[];
  /** Existing PR comments. Mutated as createPRComment runs, so a second list reflects the create. */
  comments?: FakeComment[];
  /** Method name to force-reject, to exercise the non-blocking guard (FR16 / IV1). */
  rejectOn?: keyof BitbucketClient;
}

const NEW_PR: FakePr = {
  id: 7,
  links: { html: { href: 'https://bitbucket.org/ws/repo/pull-requests/7' } },
};

function fakeClient(opts: FakeOpts = {}) {
  const calls: string[] = [];
  const createdRaw: string[] = [];
  const updatedRaw: string[] = [];
  const comments: FakeComment[] = opts.comments ? [...opts.comments] : [];
  let nextCommentId = comments.length + 1;

  const maybeReject = (name: keyof BitbucketClient) => {
    if (opts.rejectOn === name) throw new Error(`forced ${name} failure`);
  };

  const client: BitbucketClient = {
    listOpenPullRequests: async ({ head, base }) => {
      calls.push('listOpenPullRequests');
      maybeReject('listOpenPullRequests');
      void head;
      void base;
      return { values: opts.openPRs ?? [] };
    },
    createPullRequest: async () => {
      calls.push('createPullRequest');
      maybeReject('createPullRequest');
      return NEW_PR;
    },
    listPRComments: async () => {
      calls.push('listPRComments');
      maybeReject('listPRComments');
      return { values: comments };
    },
    createPRComment: async (_prId, raw) => {
      calls.push('createPRComment');
      maybeReject('createPRComment');
      createdRaw.push(raw);
      const id = nextCommentId++;
      comments.push({ id, content: { raw } }); // so a re-list finds it on re-entry
      return { id };
    },
    updatePRComment: async (_prId, _commentId, raw) => {
      calls.push('updatePRComment');
      maybeReject('updatePRComment');
      updatedRaw.push(raw);
      return {};
    },
  };
  return { client, calls, createdRaw, updatedRaw };
}

const count = (calls: string[], name: string) => calls.filter((c) => c === name).length;

/** Logger that records warn lines so non-blocking degradation can be asserted (and the token never leaks). */
function fakeLogger() {
  const warns: string[] = [];
  const debugs: string[] = [];
  return {
    logger: { warn: (m: string) => warns.push(m), debug: (m: string) => debugs.push(m) },
    warns,
    debugs,
  };
}

const MARKER = '<!-- tracker:pr-opened -->';
const PR = { url: 'https://bitbucket.org/ws/repo/pull-requests/7', number: 7 };
const OPEN_INPUT = { head: 'feature/x', base: 'develop', title: 'My PR', body: 'PR body' };

// ── 1. openPR — create on a no-PR fixture (AC1) ────────────────────────────────────────────────────

test('openPR creates a PR and returns its ref when no open PR exists (AC1)', async () => {
  const { client, calls } = fakeClient({ openPRs: [] });
  const adapter = makeBitbucketAdapter(client, {});

  const ref = await adapter.openPR(OPEN_INPUT);

  assert.deepEqual(ref, { url: NEW_PR.links.html.href, number: 7 });
  assert.equal(count(calls, 'listOpenPullRequests'), 1);
  assert.equal(count(calls, 'createPullRequest'), 1);
});

// ── 2. openPR — idempotent return on a pre-existing-open-PR fixture (IV2 / AC2) ─────────────────────

test('openPR returns the existing ref and records ZERO creates when an open PR exists (IV2)', async () => {
  const existing: FakePr = {
    id: 42,
    links: { html: { href: 'https://bitbucket.org/ws/repo/pull-requests/42' } },
  };
  const { client, calls } = fakeClient({ openPRs: [existing] });
  const adapter = makeBitbucketAdapter(client, {});

  const ref = await adapter.openPR(OPEN_INPUT);

  assert.deepEqual(ref, { url: existing.links.html.href, number: 42 });
  assert.equal(count(calls, 'createPullRequest'), 0); // ADR 0001 — no duplicate create
});

// ── 3. postPRComment — marker-keyed upsert: create then update on re-entry (IV3) ───────────────────

test('postPRComment creates once then edits-in-place on re-entry — exactly one create across two calls (IV3)', async () => {
  const { client, calls, createdRaw, updatedRaw } = fakeClient({ comments: [] });
  const adapter = makeBitbucketAdapter(client, {});

  // First call: empty comment list → create.
  await adapter.postPRComment({ pr: PR, marker: MARKER, body: 'first body' });
  // Second call: the fake's comment list now contains the marked comment → update-in-place.
  await adapter.postPRComment({ pr: PR, marker: MARKER, body: 'second body' });

  assert.equal(count(calls, 'createPRComment'), 1); // exactly one create (no duplicate)
  assert.equal(count(calls, 'updatePRComment'), 1); // edit-in-place on re-entry
  assert.ok(createdRaw[0].includes('first body'));
  assert.ok(updatedRaw[0].includes('second body'));
});

// ── 4. postPRComment — markdown content.raw body includes body + marker (AC3) ──────────────────────

test('postPRComment sends markdown content.raw including both the body and the marker token (AC3)', async () => {
  const { client, createdRaw } = fakeClient({ comments: [] });
  const adapter = makeBitbucketAdapter(client, {});

  await adapter.postPRComment({ pr: PR, marker: MARKER, body: 'Hello **markdown**' });

  assert.equal(createdRaw.length, 1);
  assert.ok(createdRaw[0].includes('Hello **markdown**'), 'body present');
  assert.ok(createdRaw[0].includes(MARKER), 'marker appended for re-entry matching');
});

// ── 5. Degraded no-ops perform zero client calls and never throw (AC4 / IV1) ───────────────────────

test('the six out-of-scope methods are degraded no-ops — zero client calls, never throw (AC4)', async () => {
  const { client, calls } = fakeClient();
  const adapter = makeBitbucketAdapter(client, {});

  await adapter.transitionStatus({ issueRef: '1', candidates: ['In Progress'] });
  await adapter.moveBoard({ issueRef: '1', column: 'Done' });
  await adapter.closeIssue({ issueRef: '1' });
  await adapter.setPriority({ issueRef: '1', priority: 'P2' });
  await adapter.signalStart({ issueRef: '1' });
  await adapter.postIssueComment({ issueRef: '1', marker: MARKER, body: 'x' });

  assert.equal(calls.length, 0, 'no-ops must perform no client call');
});

// ── 6. Forced rejection → log-and-return, non-blocking (IV1 / FR16) ────────────────────────────────

test('openPR logs-and-returns the { url: "" } fallback when the client rejects (IV1)', async () => {
  const { client } = fakeClient({ rejectOn: 'createPullRequest' });
  const { logger, warns } = fakeLogger();
  const adapter = makeBitbucketAdapter(client, { logger });

  const ref = await adapter.openPR(OPEN_INPUT);

  assert.deepEqual(ref, { url: '' });
  assert.equal(warns.length, 1);
  assert.ok(warns[0].includes('bitbucket:openPR'));
  assert.ok(!warns[0].includes('token'), 'never log the token');
});

test('postPRComment logs-and-returns (void) when the client rejects (IV1)', async () => {
  const { client } = fakeClient({ rejectOn: 'listPRComments' });
  const { logger, warns } = fakeLogger();
  const adapter = makeBitbucketAdapter(client, { logger });

  const result = await adapter.postPRComment({ pr: PR, marker: MARKER, body: 'x' });

  assert.equal(result, undefined);
  assert.equal(warns.length, 1);
  assert.ok(warns[0].includes('bitbucket:postPRComment'));
});

// ── 7. postPRComment degrades when the PR has no number (no client call) ───────────────────────────

test('postPRComment is a no-op when pr.number is absent', async () => {
  const { client, calls } = fakeClient();
  const { logger, warns } = fakeLogger();
  const adapter = makeBitbucketAdapter(client, { logger });

  await adapter.postPRComment({ pr: { url: 'x' }, marker: MARKER, body: 'x' });

  assert.equal(calls.length, 0);
  assert.equal(warns.length, 1);
});
