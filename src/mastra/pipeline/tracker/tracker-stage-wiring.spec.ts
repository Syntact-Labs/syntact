import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  wirePrOpened,
  wireQaCycleComment,
  wireQaFixComment,
  wireFinalised,
} from './tracker-stage-wiring.ts';
import {
  TRACKER_MARKERS,
  IN_REVIEW_CANDIDATES,
  DONE_CANDIDATES,
  qaCycleMarker,
  qaFixMarker,
} from './tracker-hooks.ts';
import type { TrackerAdapter } from './tracker-adapter';

// Recording fake TrackerAdapter — counts calls AND captures each call's args for assertion. No
// network, no provider SDK, no token (mirrors tracker-hooks.spec.ts). The args arrays let the tests
// assert candidate lists and markers, which is the whole point of the per-stage wiring layer.
function recordingAdapter(overrides: Partial<TrackerAdapter> = {}) {
  const calls: Record<string, unknown[]> = {};
  const rec = (k: string, arg: unknown) => {
    if (!calls[k]) calls[k] = [];
    calls[k].push(arg);
  };
  const base: TrackerAdapter = {
    provider: 'github',
    async signalStart(a) {
      rec('signalStart', a);
    },
    async transitionStatus(a) {
      rec('transitionStatus', a);
    },
    async setPriority(a) {
      rec('setPriority', a);
    },
    async openPR(a) {
      rec('openPR', a);
      return { url: 'https://example/pr/1', number: 1 };
    },
    async postPRComment(a) {
      rec('postPRComment', a);
    },
    async postIssueComment(a) {
      rec('postIssueComment', a);
    },
    async closeIssue(a) {
      rec('closeIssue', a);
    },
    async moveBoard(a) {
      rec('moveBoard', a);
    },
  };
  return { adapter: { ...base, ...overrides }, calls };
}

// ── Phase 1: wirePrOpened ───────────────────────────────────────────────────────────────────────

test('wirePrOpened transitions to In Review candidates and posts the PR-opened comment once', async () => {
  const { adapter, calls } = recordingAdapter();
  await wirePrOpened(adapter, undefined, {
    issueRef: '209',
    pr: { url: 'https://example/pr/7' },
  });

  assert.equal(calls.transitionStatus?.length, 1);
  assert.deepEqual((calls.transitionStatus?.[0] as { candidates: readonly string[] }).candidates, [
    ...IN_REVIEW_CANDIDATES,
  ]);
  assert.equal(calls.postPRComment?.length, 1);
  const comment = calls.postPRComment?.[0] as { pr: { url: string }; marker: string; body: string };
  assert.equal(comment.marker, TRACKER_MARKERS.prOpened);
  assert.equal(comment.pr.url, 'https://example/pr/7');
  assert.match(comment.body, /PR opened/);
  assert.equal(calls.postIssueComment, undefined);
});

test('wirePrOpened still transitions but skips the comment when no PR was opened (empty url)', async () => {
  const { adapter, calls } = recordingAdapter();
  await wirePrOpened(adapter, undefined, { issueRef: '209', pr: { url: '' } });

  assert.equal(calls.transitionStatus?.length, 1);
  assert.equal(calls.postPRComment, undefined);
});

// ── Phase 2: wireQaCycleComment / wireQaFixComment ────────────────────────────────────────────────

test('wireQaCycleComment posts to the PR (when prUrl set) with a cycle-scoped marker', async () => {
  const { adapter, calls } = recordingAdapter();
  await wireQaCycleComment(adapter, undefined, {
    issueRef: '209',
    prUrl: 'https://example/pr/7',
    cycle: 2,
    gate: 'CONCERNS',
    summary: '- [high] I1: thing',
  });

  assert.equal(calls.postPRComment?.length, 1);
  const c = calls.postPRComment?.[0] as { marker: string; body: string };
  assert.equal(c.marker, qaCycleMarker(2));
  assert.match(c.body, /QA cycle 2/);
  assert.match(c.body, /CONCERNS/);
  assert.equal(calls.postIssueComment, undefined);
});

test('wireQaCycleComment falls back to the issue comment when no PR url is present', async () => {
  const { adapter, calls } = recordingAdapter();
  await wireQaCycleComment(adapter, undefined, {
    issueRef: '209',
    cycle: 1,
    gate: 'PASS',
  });

  assert.equal(calls.postIssueComment?.length, 1);
  const c = calls.postIssueComment?.[0] as { issueRef: string; marker: string };
  assert.equal(c.issueRef, '209');
  assert.equal(c.marker, qaCycleMarker(1));
  assert.equal(calls.postPRComment, undefined);
});

test('wireQaFixComment posts a qa-fix-marked comment, PR-or-issue per prUrl', async () => {
  const onPr = recordingAdapter();
  await wireQaFixComment(onPr.adapter, undefined, {
    issueRef: '209',
    prUrl: 'https://example/pr/7',
    cycle: 3,
    commitHash: 'abc123',
  });
  const prComment = onPr.calls.postPRComment?.[0] as { marker: string; body: string };
  assert.equal(prComment.marker, qaFixMarker(3));
  assert.match(prComment.body, /QA fix cycle 3/);
  assert.match(prComment.body, /abc123/);

  const onIssue = recordingAdapter();
  await wireQaFixComment(onIssue.adapter, undefined, { issueRef: '209', cycle: 3 });
  assert.equal(onIssue.calls.postIssueComment?.length, 1);
  assert.equal(onIssue.calls.postPRComment, undefined);
});

test('per-cycle markers are DISTINCT across cycles (no upsert collision — audit trail preserved)', () => {
  assert.notEqual(qaCycleMarker(1), qaCycleMarker(2));
  assert.notEqual(qaFixMarker(1), qaFixMarker(2));
  assert.notEqual(qaCycleMarker(1), qaFixMarker(1));
  // ...but stable for the SAME cycle (idempotent upsert on resume re-entry)
  assert.equal(qaCycleMarker(2), qaCycleMarker(2));
});

// ── Phase 3: wireFinalised ────────────────────────────────────────────────────────────────────────

test('wireFinalised posts the finalised comment and transitions to Done candidates', async () => {
  const { adapter, calls } = recordingAdapter();
  await wireFinalised(adapter, undefined, {
    issueRef: '209',
    prUrl: 'https://example/pr/7',
    body: '✅ DoD verified',
  });

  assert.equal(calls.postPRComment?.length, 1);
  assert.equal((calls.postPRComment?.[0] as { marker: string }).marker, TRACKER_MARKERS.finalised);
  assert.equal(calls.transitionStatus?.length, 1);
  assert.deepEqual((calls.transitionStatus?.[0] as { candidates: readonly string[] }).candidates, [
    ...DONE_CANDIDATES,
  ]);
});

test('wireFinalised falls back to the issue comment when no PR url is present', async () => {
  const { adapter, calls } = recordingAdapter();
  await wireFinalised(adapter, undefined, { issueRef: '209', body: '✅ DoD verified' });

  assert.equal(calls.postIssueComment?.length, 1);
  assert.equal(calls.transitionStatus?.length, 1);
  assert.equal(calls.postPRComment, undefined);
});

// ── FR16: non-blocking across every wiring helper ─────────────────────────────────────────────────

test('every wiring helper is non-blocking when the adapter throws (FR16)', async () => {
  const boom = () => {
    throw new Error('boom');
  };
  const rejecting = recordingAdapter({
    transitionStatus: async () => boom(),
    postPRComment: async () => boom(),
    postIssueComment: async () => boom(),
  }).adapter;

  await assert.doesNotReject(() =>
    wirePrOpened(rejecting, undefined, { issueRef: '209', pr: { url: 'u' } }),
  );
  await assert.doesNotReject(() =>
    wireQaCycleComment(rejecting, undefined, { issueRef: '209', cycle: 1, gate: 'FAIL' }),
  );
  await assert.doesNotReject(() =>
    wireQaFixComment(rejecting, undefined, { issueRef: '209', prUrl: 'u', cycle: 1 }),
  );
  await assert.doesNotReject(() =>
    wireFinalised(rejecting, undefined, { issueRef: '209', body: 'x' }),
  );
});
