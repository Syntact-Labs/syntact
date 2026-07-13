import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeJiraAdapter, toADF, type JiraClient } from './jira-adapter.ts';

// ── Fake JiraClient ─────────────────────────────────────────────────────────────────────────────
// Records every call and returns programmable fixtures. No network, no real jira.js, no token.

interface FakeOpts {
  /** Sequence of getIssue status.name across successive reads (initial read, then post-verify read). */
  statuses?: string[];
  comments?: Array<{ id: string; body: unknown }>;
  transitions?: Array<{ id: string; name: string; to: { name: string } }>;
}

function fakeClient(opts: FakeOpts = {}) {
  const calls: string[] = [];
  const addedBodies: unknown[] = [];
  const updatedBodies: unknown[] = [];
  const doneTransitions: Array<{ id: string }> = [];
  const comments = opts.comments ? [...opts.comments] : [];
  const statuses = opts.statuses ?? ['To Do'];
  let statusIdx = 0;

  const client: JiraClient = {
    getIssue: async () => {
      calls.push('getIssue');
      const name = statuses[Math.min(statusIdx, statuses.length - 1)];
      statusIdx++;
      return { fields: { status: { name } } };
    },
    getComments: async () => {
      calls.push('getComments');
      return { comments };
    },
    addComment: async (_key, body) => {
      calls.push('addComment');
      addedBodies.push(body);
      const id = String(comments.length + 1);
      comments.push({ id, body });
      return { id };
    },
    updateComment: async (_key, _id, body) => {
      calls.push('updateComment');
      updatedBodies.push(body);
      return {};
    },
    getTransitions: async () => {
      calls.push('getTransitions');
      return { transitions: opts.transitions ?? [] };
    },
    doTransition: async (_key, transition) => {
      calls.push('doTransition');
      doneTransitions.push(transition);
      return {};
    },
  };
  return { client, calls, addedBodies, updatedBodies, doneTransitions };
}

const count = (calls: string[], name: string) => calls.filter((c) => c === name).length;
const ctx = { token: 't', jiraBaseUrl: 'https://acme.atlassian.net' };
const KEY = 'RB-15';
const MARKER = 'tracker:pr-opened';

// biome-ignore lint/suspicious/noExplicitAny: test cast to the ADF doc shape for assertion access
const asDoc = (body: unknown) => body as any;

// ── 0. toADF pure renderer (IV4) ─────────────────────────────────────────────────────────────────

test('toADF wraps text in a minimal ADF doc, appending the marker as a trailing paragraph', () => {
  assert.deepEqual(toADF('hello'), {
    version: 1,
    type: 'doc',
    content: [{ type: 'paragraph', content: [{ type: 'text', text: 'hello' }] }],
  });
  const marked = toADF('hello', 'tracker:x');
  assert.equal(marked.content.length, 2);
  assert.equal(marked.content[1].content[0].text, 'tracker:x');
});

// ── 1. ADF body shape on comment (IV4 / AC1) ──────────────────────────────────────────────────────

test('postIssueComment sends a well-formed ADF doc with the marker in a trailing paragraph (IV4/AC1)', async () => {
  const { client, calls, addedBodies } = fakeClient();
  const adapter = makeJiraAdapter(client, ctx);
  await adapter.postIssueComment({ issueRef: KEY, marker: MARKER, body: 'PR opened' });
  assert.equal(count(calls, 'addComment'), 1);
  const doc = asDoc(addedBodies[0]);
  assert.equal(doc.type, 'doc');
  assert.equal(doc.version, 1);
  assert.equal(doc.content[0].type, 'paragraph');
  assert.equal(doc.content[0].content[0].text, 'PR opened');
  assert.equal(doc.content[1].content[0].text, MARKER, 'marker rides as a trailing paragraph');
});

// ── 2. Marker-keyed upsert: create then update, never a 2nd add (IV3) ─────────────────────────────

test('postIssueComment creates on first call and updates in place on re-entry — never a 2nd add (IV3)', async () => {
  const { client, calls } = fakeClient();
  const adapter = makeJiraAdapter(client, ctx);
  await adapter.postIssueComment({ issueRef: KEY, marker: MARKER, body: 'PR opened' });
  await adapter.postIssueComment({ issueRef: KEY, marker: MARKER, body: 'PR opened (updated)' });
  assert.equal(count(calls, 'addComment'), 1, 'exactly one add across two calls');
  assert.equal(count(calls, 'updateComment'), 1, 'second call edits the marked comment in place');
});

// ── 3. Ordered-candidate match: to.name then name, case-insensitive (AC2) ──────────────────────────

test('transitionStatus picks the first available candidate (to.name then name, case-insensitive) (AC2)', async () => {
  const { client, calls, doneTransitions } = fakeClient({
    statuses: ['To Do', 'In Review'], // initial read (not a candidate), post-verify read = landed
    transitions: [
      { id: '11', name: 'Start', to: { name: 'To Do' } },
      { id: '21', name: 'Review', to: { name: 'In Review' } },
    ],
  });
  const adapter = makeJiraAdapter(client, ctx);
  // 'Blocked' is absent; 'in review' (lower-case) is the first present candidate by to.name.
  await adapter.transitionStatus({ issueRef: KEY, candidates: ['Blocked', 'in review'] });
  assert.equal(count(calls, 'doTransition'), 1);
  assert.deepEqual(doneTransitions[0], { id: '21' });
});

// ── 4. No-match → log-and-skip, ZERO doTransition, no fallback (IV2 / AC3 — the core guard) ────────

test('transitionStatus with only an unrelated transition available logs and skips — no fallback (IV2/AC3)', async () => {
  const warnings: string[] = [];
  const { client, calls } = fakeClient({
    statuses: ['In Progress'],
    transitions: [{ id: '11', name: 'Back to backlog', to: { name: 'To Do' } }],
  });
  const adapter = makeJiraAdapter(client, {
    ...ctx,
    logger: { warn: (m: string) => warnings.push(m) },
  });
  await adapter.transitionStatus({
    issueRef: KEY,
    candidates: ['In Review', 'Code Review', 'Ready for Review'],
  });
  assert.equal(
    count(calls, 'doTransition'),
    0,
    'no fallback transition — the LLM-fallback regression guard',
  );
  assert.equal(warnings.length, 1);
  assert.match(warnings[0], /No transition matching/);
});

// ── 5. Read-before-write no-op when already at a target status (IV3) ──────────────────────────────

test('transitionStatus is a no-op when the issue already holds a target status (IV3)', async () => {
  const { client, calls } = fakeClient({ statuses: ['Done'] });
  const adapter = makeJiraAdapter(client, ctx);
  await adapter.transitionStatus({ issueRef: KEY, candidates: ['Done', 'Closed', 'Resolved'] });
  assert.equal(count(calls, 'getIssue'), 1, 'one read, then no-op');
  assert.equal(count(calls, 'getTransitions'), 0, 'no transitions fetched');
  assert.equal(count(calls, 'doTransition'), 0, 'no write');
});

// ── 6. Post-condition verify warns (without throwing) when the transition did not stick (R3-4) ────

test('transitionStatus warns without throwing when the post-condition verify shows it did not stick', async () => {
  const warnings: string[] = [];
  const { client, calls } = fakeClient({
    statuses: ['To Do', 'To Do'], // initial read, then verify read still 'To Do' (did not stick)
    transitions: [{ id: '21', name: 'Review', to: { name: 'In Review' } }],
  });
  const adapter = makeJiraAdapter(client, {
    ...ctx,
    logger: { warn: (m: string) => warnings.push(m) },
  });
  await assert.doesNotReject(() =>
    adapter.transitionStatus({ issueRef: KEY, candidates: ['In Review'] }),
  );
  assert.equal(count(calls, 'doTransition'), 1);
  assert.equal(count(calls, 'getIssue'), 2, 'initial read + post-condition verify');
  assert.equal(warnings.length, 1);
  assert.match(warnings[0], /did not stick/);
});

// ── 7. setPriority is a deliberate no-op — zero Jira writes (AC4 / R3-3) ───────────────────────────

test('setPriority performs no Jira write at all (AC4 / R3-3)', async () => {
  const { client, calls } = fakeClient();
  const adapter = makeJiraAdapter(client, ctx);
  await adapter.setPriority({ issueRef: KEY, priority: 'high' });
  assert.equal(calls.length, 0, 'zero client calls — Jira priority is never auto-set');
});

// ── 8. openPR is a logged no-op returning an empty ref (AC8) ───────────────────────────────────────

test('openPR is a logged no-op returning an empty PullRequestRef (AC8)', async () => {
  const { client, calls } = fakeClient();
  const adapter = makeJiraAdapter(client, ctx);
  const ref = await adapter.openPR({ head: 'feature/x', base: 'develop', title: 't', body: 'b' });
  assert.deepEqual(ref, { url: '' });
  assert.equal(calls.length, 0, 'zero client calls — Jira does not host git PRs');
});

// ── 8b. postPRComment issue-key contract (Option B; AC1, AC8) ─────────────────────────────────────

test('postPRComment upserts on pr.issueRef when present, with the same ADF body shape (AC1/AC8)', async () => {
  const { client, calls, addedBodies } = fakeClient();
  const adapter = makeJiraAdapter(client, ctx);
  await adapter.postPRComment({
    pr: { url: '', issueRef: KEY },
    marker: MARKER,
    body: 'PR opened',
  });
  assert.equal(count(calls, 'addComment'), 1);
  const doc = asDoc(addedBodies[0]);
  assert.equal(doc.type, 'doc');
  assert.equal(doc.content[0].content[0].text, 'PR opened');
});

test('postPRComment warns and no-ops (zero client calls) when pr.issueRef is absent — no guessing (AC8)', async () => {
  const warnings: string[] = [];
  const { client, calls } = fakeClient();
  const adapter = makeJiraAdapter(client, {
    ...ctx,
    logger: { warn: (m: string) => warnings.push(m) },
  });
  await adapter.postPRComment({ pr: { url: '' }, marker: MARKER, body: 'PR opened' });
  assert.equal(calls.length, 0, 'no client calls without an issue key');
  assert.equal(warnings.length, 1);
  assert.match(warnings[0], /issueRef absent/);
});

// ── 8c. Mapped methods funnel through the transition protocol port (AC8) ──────────────────────────

test('signalStart transitions to In Progress and upserts a work-started comment', async () => {
  const { client, calls, addedBodies } = fakeClient({
    statuses: ['To Do', 'In Progress'], // transition initial read, then verify read = landed
    transitions: [{ id: '31', name: 'Start', to: { name: 'In Progress' } }],
  });
  const adapter = makeJiraAdapter(client, ctx);
  await adapter.signalStart({ issueRef: KEY });
  assert.equal(count(calls, 'doTransition'), 1, 'moved to In Progress');
  assert.equal(count(calls, 'addComment'), 1, 'work-started comment posted');
  assert.match(asDoc(addedBodies[0]).content[1].content[0].text, /tracker:work-started/);
});

test('closeIssue maps to the finalise candidates (Done/Closed/Resolved) (AC8)', async () => {
  const { client, calls, doneTransitions } = fakeClient({
    statuses: ['In Review', 'Done'],
    transitions: [{ id: '41', name: 'Finish', to: { name: 'Done' } }],
  });
  const adapter = makeJiraAdapter(client, ctx);
  await adapter.closeIssue({ issueRef: KEY });
  assert.equal(count(calls, 'doTransition'), 1);
  assert.deepEqual(doneTransitions[0], { id: '41' });
});

test('moveBoard maps the column to a single-candidate transition — a Jira column IS the status (AC8)', async () => {
  const { client, calls, doneTransitions } = fakeClient({
    statuses: ['To Do', 'In Review'],
    transitions: [{ id: '21', name: 'Review', to: { name: 'In Review' } }],
  });
  const adapter = makeJiraAdapter(client, ctx);
  await adapter.moveBoard({ issueRef: KEY, column: 'In Review' });
  assert.equal(count(calls, 'doTransition'), 1);
  assert.deepEqual(doneTransitions[0], { id: '21' });
});

// ── 8d. Unparseable issue ref → no-op, no client call ─────────────────────────────────────────────

test('postIssueComment with an unparseable issueRef no-ops without calling the client', async () => {
  const { client, calls } = fakeClient();
  const adapter = makeJiraAdapter(client, ctx);
  await adapter.postIssueComment({ issueRef: 'not-a-key', marker: MARKER, body: 'x' });
  assert.equal(calls.length, 0, 'no client calls for an unparseable ref');
});

// ── 9. Forced rejection → log-and-return for every method (IV1 / FR16) ────────────────────────────

function rejectingClient(): JiraClient {
  const boom = async () => {
    throw new Error('boom');
  };
  return {
    getIssue: boom as never,
    getComments: boom as never,
    addComment: boom as never,
    updateComment: boom as never,
    getTransitions: boom as never,
    doTransition: boom as never,
  };
}

test('every mutating adapter method logs-and-returns on a forced client rejection (IV1/FR16)', async () => {
  const cases: Array<[string, (a: ReturnType<typeof makeJiraAdapter>) => Promise<unknown>]> = [
    ['signalStart', (a) => a.signalStart({ issueRef: KEY })],
    ['transitionStatus', (a) => a.transitionStatus({ issueRef: KEY, candidates: ['Done'] })],
    ['postIssueComment', (a) => a.postIssueComment({ issueRef: KEY, marker: MARKER, body: 'x' })],
    [
      'postPRComment',
      (a) => a.postPRComment({ pr: { url: '', issueRef: KEY }, marker: MARKER, body: 'x' }),
    ],
    ['closeIssue', (a) => a.closeIssue({ issueRef: KEY })],
    ['moveBoard', (a) => a.moveBoard({ issueRef: KEY, column: 'Done' })],
  ];

  for (const [name, run] of cases) {
    const warnings: string[] = [];
    const adapter = makeJiraAdapter(rejectingClient(), {
      ...ctx,
      logger: { warn: (m: string) => warnings.push(m) },
    });
    await assert.doesNotReject(() => run(adapter), `${name} must not throw`);
    assert.ok(warnings.length >= 1, `${name} logs a non-blocking warning`);
  }

  // setPriority and openPR are pure no-ops — they never touch the client and never throw.
  const adapter = makeJiraAdapter(rejectingClient(), ctx);
  await assert.doesNotReject(() => adapter.setPriority({ issueRef: KEY, priority: 'high' }));
  const ref = await adapter.openPR({ head: 'h', base: 'b', title: 't', body: 'b' });
  assert.equal(ref.url, '', 'openPR returns the empty PullRequestRef fallback');
});
