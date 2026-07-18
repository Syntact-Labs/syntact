import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeGithubAdapter, type GitHubClient } from './github-adapter.ts';

// ── Fake GitHubClient ────────────────────────────────────────────────────────────────────────
// Records every call and returns programmable fixtures. No network, no real octokit, no token.

interface FakeOpts {
  comments?: Array<{ id: number; body?: string }>;
  openPRs?: Array<{ html_url: string; number: number }>;
  issueState?: 'open' | 'closed';
  /** Sequence of the board item's current Status/Priority value across successive reads. */
  currents?: Array<string | undefined>;
  options?: Array<{ id: string; name: string }>;
  noBoard?: boolean;
  boardNumber?: number;
}

function boardResponse(
  current: string | undefined,
  options: Array<{ id: string; name: string }>,
  fieldName: string,
  number: number,
) {
  return {
    repository: {
      issue: {
        projectItems: {
          nodes: [
            {
              id: 'item-1',
              fieldValueByName: current ? { name: current } : null,
              project: {
                id: 'proj-1',
                number,
                title: 'Board',
                fields: { nodes: [{ id: 'field-1', name: fieldName, options }] },
              },
            },
          ],
        },
      },
    },
  };
}

function fakeClient(opts: FakeOpts = {}) {
  const calls: string[] = [];
  const bodies: string[] = [];
  const comments = opts.comments ? [...opts.comments] : [];
  const options = opts.options ?? [];
  let readIdx = 0;

  const client: GitHubClient = {
    rest: {
      issues: {
        listComments: async () => {
          calls.push('listComments');
          return { data: comments };
        },
        createComment: async (p) => {
          calls.push('createComment');
          bodies.push(p.body);
          comments.push({ id: comments.length + 100, body: p.body });
          return { data: { id: comments.length + 99, html_url: 'comment-url' } };
        },
        updateComment: async (p) => {
          calls.push('updateComment');
          bodies.push(p.body);
          return {};
        },
        update: async () => {
          calls.push('issues.update');
          return {};
        },
        get: async () => {
          calls.push('issues.get');
          return { data: { state: opts.issueState ?? 'open' } };
        },
      },
      pulls: {
        create: async () => {
          calls.push('pulls.create');
          return { data: { html_url: 'pr-url', number: 7 } };
        },
        list: async () => {
          calls.push('pulls.list');
          return { data: opts.openPRs ?? [] };
        },
      },
    },
    graphql: async (query: string, vars?: Record<string, unknown>) => {
      if (query.includes('updateProjectV2ItemFieldValue')) {
        calls.push('graphql:set');
        return {} as never;
      }
      calls.push('graphql:read');
      if (opts.noBoard) {
        return { repository: { issue: { projectItems: { nodes: [] } } } } as never;
      }
      const cur = opts.currents
        ? opts.currents[Math.min(readIdx, opts.currents.length - 1)]
        : undefined;
      readIdx++;
      return boardResponse(
        cur,
        options,
        String(vars?.field ?? 'Status'),
        opts.boardNumber ?? 1,
      ) as never;
    },
  };
  return { client, calls, bodies };
}

const count = (calls: string[], name: string) => calls.filter((c) => c === name).length;
const ctx = { repoOwner: 'acme', repoName: 'widgets' };
const PR_MARKER = '<!-- tracker:pr-opened -->';

// ── 1. Marker-keyed comment upsert (IV3): create then update, never a 2nd create ───────────────

test('postPRComment creates on first call and updates in place on re-entry (IV3)', async () => {
  const { client, calls } = fakeClient();
  const adapter = makeGithubAdapter(client, ctx);
  const pr = { url: 'pr-url', number: 7 };

  await adapter.postPRComment({ pr, marker: PR_MARKER, body: 'PR opened' });
  await adapter.postPRComment({ pr, marker: PR_MARKER, body: 'PR opened (updated)' });

  assert.equal(count(calls, 'createComment'), 1, 'exactly one create across two calls');
  assert.equal(count(calls, 'updateComment'), 1, 'second call edits in place');
});

test('postPRComment recovers the PR number from the url when number is absent', async () => {
  // The pipeline persists only `prUrl` (a string) — QA-cycle/finalise comments arrive with no
  // `number`. The adapter must parse it from `.../pull/N` rather than no-op.
  const { client, calls } = fakeClient();
  const adapter = makeGithubAdapter(client, ctx);

  await adapter.postPRComment({
    pr: { url: 'https://github.com/o/r/pull/4' },
    marker: PR_MARKER,
    body: 'QA cycle 1',
  });

  assert.equal(count(calls, 'createComment'), 1, 'url-only ref still comments');
});

test('postPRComment no-ops when the ref has neither a number nor a parseable url', async () => {
  const { client, calls } = fakeClient();
  const adapter = makeGithubAdapter(client, ctx);

  await adapter.postPRComment({ pr: { url: '' }, marker: PR_MARKER, body: 'x' });

  assert.equal(count(calls, 'createComment'), 0, 'unparseable ref → no-op');
});

test('postIssueComment upserts on the issue number parsed from the ref', async () => {
  const { client, calls } = fakeClient();
  const adapter = makeGithubAdapter(client, ctx);
  await adapter.postIssueComment({ issueRef: '#77', marker: PR_MARKER, body: 'hi' });
  assert.equal(count(calls, 'createComment'), 1);
});

// ── 2. openPR idempotency on a pre-existing open PR ────────────────────────────────────────────

test('openPR returns the existing open PR without creating a duplicate', async () => {
  const { client, calls } = fakeClient({ openPRs: [{ html_url: 'existing-pr', number: 3 }] });
  const adapter = makeGithubAdapter(client, ctx);
  const ref = await adapter.openPR({ head: 'feature/x', base: 'develop', title: 't', body: 'b' });
  assert.deepEqual(ref, { url: 'existing-pr', number: 3 });
  assert.equal(count(calls, 'pulls.create'), 0, 'no duplicate PR created');
});

test('openPR creates a PR when none exists', async () => {
  const { client, calls } = fakeClient({ openPRs: [] });
  const adapter = makeGithubAdapter(client, ctx);
  const ref = await adapter.openPR({ head: 'feature/x', base: 'develop', title: 't', body: 'b' });
  assert.deepEqual(ref, { url: 'pr-url', number: 7 });
  assert.equal(count(calls, 'pulls.create'), 1);
});

// ── 3. closeIssue no-op when already closed (IV3) ──────────────────────────────────────────────

test('closeIssue closes an open issue', async () => {
  const { client, calls } = fakeClient({ issueState: 'open' });
  const adapter = makeGithubAdapter(client, ctx);
  await adapter.closeIssue({ issueRef: '77' });
  assert.equal(count(calls, 'issues.update'), 1);
});

test('closeIssue is a no-op when the issue is already closed (IV3)', async () => {
  const { client, calls } = fakeClient({ issueState: 'closed' });
  const adapter = makeGithubAdapter(client, ctx);
  await adapter.closeIssue({ issueRef: '77' });
  assert.equal(count(calls, 'issues.update'), 0, 'no write when already closed');
});

// ── 4. Board case-insensitive match + set-same-option no-op (IV3, AC2/AC4) ──────────────────────

test('moveBoard is a no-op when already on the target column (case-insensitive, AC4)', async () => {
  const { client, calls } = fakeClient({
    currents: ['Done'],
    options: [{ id: 'o-done', name: 'Done' }],
  });
  const adapter = makeGithubAdapter(client, ctx);
  await adapter.moveBoard({ issueRef: '77', column: 'done' });
  assert.equal(count(calls, 'graphql:set'), 0, 'set-same-option is a no-op');
  assert.equal(count(calls, 'createComment'), 0, 'no warning emitted');
});

test('transitionStatus picks the first available candidate and sets it', async () => {
  const { client, calls } = fakeClient({
    currents: ['Todo', 'In Review'],
    options: [
      { id: 'o-ip', name: 'In Progress' },
      { id: 'o-rev', name: 'In Review' },
    ],
  });
  const adapter = makeGithubAdapter(client, ctx);
  // 'Blocked' is absent; 'In Review' is the first present candidate.
  await adapter.transitionStatus({ issueRef: '77', candidates: ['Blocked', 'In Review'] });
  assert.equal(count(calls, 'graphql:set'), 1);
});

// ── 5. Verify-then-retry once, then succeed (AC3) ──────────────────────────────────────────────

test('moveBoard retries the set once when the first write does not land, then succeeds (AC3)', async () => {
  const { client, calls } = fakeClient({
    currents: ['Todo', 'Todo', 'In Progress'], // initial read, stale verify, landed verify
    options: [{ id: 'o-ip', name: 'In Progress' }],
  });
  const adapter = makeGithubAdapter(client, ctx);
  await adapter.moveBoard({ issueRef: '77', column: 'In Progress' });
  assert.equal(count(calls, 'graphql:set'), 2, 'exactly two set mutations (initial + one retry)');
  assert.equal(count(calls, 'createComment'), 0, 'no warning — it landed');
});

// ── 6. No-board / absent option → marker-keyed warning, non-throwing (IV2, R3-7) ───────────────

test('moveBoard on an issue with no board posts the marker-keyed warning and does not throw (IV2)', async () => {
  const { client, calls, bodies } = fakeClient({ noBoard: true });
  const adapter = makeGithubAdapter(client, ctx);
  await adapter.moveBoard({ issueRef: '77', column: 'Done' });
  assert.equal(count(calls, 'graphql:set'), 0);
  assert.equal(count(calls, 'createComment'), 1, 'warning comment posted');
  assert.match(bodies[0], /<!-- tracker:board-warning -->/);
});

test('moveBoard warns once (upsert) on re-entry against a no-board issue — never stacks (AC4)', async () => {
  // First call creates the warning; the fake retains it so the second call must update, not re-create.
  const { client, calls } = fakeClient({ noBoard: true });
  const adapter = makeGithubAdapter(client, ctx);
  await adapter.moveBoard({ issueRef: '77', column: 'Done' });
  await adapter.moveBoard({ issueRef: '77', column: 'Done' });
  assert.equal(count(calls, 'createComment'), 1, 'warning created once');
  assert.equal(count(calls, 'updateComment'), 1, 'second warning edits in place');
});

// ── 7. setPriority maps the priority word onto the board option (GitHub sets priority) ──────────

test('setPriority maps a word to the Pn board option and sets it', async () => {
  const { client, calls } = fakeClient({
    currents: ['P2', 'P1'],
    options: [
      { id: 'o-p1', name: 'P1' },
      { id: 'o-p2', name: 'P2' },
    ],
  });
  const adapter = makeGithubAdapter(client, ctx);
  await adapter.setPriority({ issueRef: '77', priority: 'high' }); // high → P1
  assert.equal(count(calls, 'graphql:set'), 1);
});

// ── 8. signalStart moves the board and posts a work-started comment ─────────────────────────────

test('signalStart moves the board to in-progress and upserts a work-started comment', async () => {
  const { client, calls, bodies } = fakeClient({
    currents: ['Todo', 'In Progress'],
    options: [{ id: 'o-ip', name: 'In Progress' }],
  });
  const adapter = makeGithubAdapter(client, ctx);
  await adapter.signalStart({ issueRef: '77' });
  assert.ok(count(calls, 'graphql:set') >= 1, 'board moved to in-progress');
  assert.equal(count(calls, 'createComment'), 1, 'work-started comment posted');
  assert.match(bodies[0], /<!-- tracker:work-started -->/);
});

// ── 9. Forced rejection → log-and-return for every method (IV1, FR16) ──────────────────────────

function rejectingClient() {
  const warnings: string[] = [];
  const boom = async () => {
    throw new Error('boom');
  };
  const client: GitHubClient = {
    rest: {
      issues: {
        listComments: boom as never,
        createComment: boom as never,
        updateComment: boom as never,
        update: boom as never,
        get: boom as never,
      },
      pulls: { create: boom as never, list: boom as never },
    },
    graphql: boom as never,
  };
  return { client, warnings, logger: { warn: (m: string) => warnings.push(m) } };
}

test('every adapter method logs-and-returns on a forced client rejection (IV1)', async () => {
  const pr = { url: 'pr-url', number: 7 };
  const cases: Array<[string, (a: ReturnType<typeof makeGithubAdapter>) => Promise<unknown>]> = [
    ['signalStart', (a) => a.signalStart({ issueRef: '77' })],
    ['transitionStatus', (a) => a.transitionStatus({ issueRef: '77', candidates: ['Done'] })],
    ['setPriority', (a) => a.setPriority({ issueRef: '77', priority: 'high' })],
    ['moveBoard', (a) => a.moveBoard({ issueRef: '77', column: 'Done' })],
    ['postPRComment', (a) => a.postPRComment({ pr, marker: PR_MARKER, body: 'x' })],
    [
      'postIssueComment',
      (a) => a.postIssueComment({ issueRef: '77', marker: PR_MARKER, body: 'x' }),
    ],
    ['closeIssue', (a) => a.closeIssue({ issueRef: '77' })],
  ];

  for (const [name, run] of cases) {
    const { client, logger } = rejectingClient();
    const adapter = makeGithubAdapter(client, { ...ctx, logger });
    await assert.doesNotReject(() => run(adapter), `${name} must not throw`);
  }

  // openPR returns the empty-ref fallback rather than throwing.
  const { client, logger } = rejectingClient();
  const adapter = makeGithubAdapter(client, { ...ctx, logger });
  const ref = await adapter.openPR({ head: 'h', base: 'b', title: 't', body: 'b' });
  assert.equal(ref.url, '', 'openPR returns the empty PullRequestRef fallback');
});

// ── 10. Unparseable issue ref → no-op, no client call ──────────────────────────────────────────

test('postIssueComment with an unparseable ref no-ops without calling the client', async () => {
  const { client, calls } = fakeClient();
  const adapter = makeGithubAdapter(client, ctx);
  await adapter.postIssueComment({ issueRef: 'not-a-number', marker: PR_MARKER, body: 'x' });
  assert.equal(calls.length, 0, 'no client calls for an unparseable ref');
});

// An ABSENT ref (the common "work item has no linked tracker issue" case) is a calm debug skip, NOT a
// warning; a NON-EMPTY ref that doesn't contain a number is a genuine anomaly and still warns. Both
// no-op without touching the client. [tracker UX — graceful no-op]
test('an absent issueRef logs at debug (not warn) and no-ops; a malformed ref warns', async () => {
  const { client, calls } = fakeClient();
  const warnings: string[] = [];
  const debugs: string[] = [];
  const adapter = makeGithubAdapter(client, {
    ...ctx,
    logger: { warn: (m) => warnings.push(m), debug: (m) => debugs.push(m) },
  });

  await adapter.signalStart({ issueRef: '' }); // absent → debug
  assert.equal(warnings.length, 0, 'absent ref must not warn');
  assert.equal(debugs.length, 1, 'absent ref logs one debug breadcrumb');
  assert.match(debugs[0], /no linked tracker issue — skipping/);

  await adapter.signalStart({ issueRef: 'nope' }); // malformed → warn
  assert.equal(warnings.length, 1, 'malformed ref warns');
  assert.match(warnings[0], /unparseable issueRef 'nope'/);

  assert.equal(calls.length, 0, 'neither case touches the client');
});
