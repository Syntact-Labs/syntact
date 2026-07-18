import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  signalStartHook,
  transitionStatusHook,
  openPRHook,
  postPRCommentHook,
  closeIssueHook,
  resolveTrackerAdapter,
  TRACKER_MARKERS,
} from './tracker-hooks.ts';
import type { TrackerAdapter } from './tracker-adapter';

// Recording fake TrackerAdapter — counts each method call. No network, no real provider SDK, no token.
function recordingAdapter(overrides: Partial<TrackerAdapter> = {}) {
  const calls: Record<string, number> = {};
  const bump = (k: string) => {
    calls[k] = (calls[k] ?? 0) + 1;
  };
  const base: TrackerAdapter = {
    provider: 'github',
    async signalStart() {
      bump('signalStart');
    },
    async transitionStatus() {
      bump('transitionStatus');
    },
    async setPriority() {
      bump('setPriority');
    },
    async openPR() {
      bump('openPR');
      return { url: 'https://example/pr/1', number: 1 };
    },
    async postPRComment() {
      bump('postPRComment');
    },
    async postIssueComment() {
      bump('postIssueComment');
    },
    async closeIssue() {
      bump('closeIssue');
    },
    async moveBoard() {
      bump('moveBoard');
    },
  };
  return { adapter: { ...base, ...overrides }, calls };
}

test('each hook invokes its adapter method exactly once, with no extra reads (IV4 / AC4)', async () => {
  const { adapter, calls } = recordingAdapter();

  await signalStartHook(adapter, undefined, { issueRef: 'i' });
  await transitionStatusHook(adapter, undefined, { issueRef: 'i', candidates: ['In Progress'] });
  const pr = await openPRHook(adapter, undefined, { head: 'h', base: 'b', title: 't', body: 'x' });
  await postPRCommentHook(adapter, undefined, { pr, marker: TRACKER_MARKERS.prOpened, body: 'x' });
  await closeIssueHook(adapter, undefined, { issueRef: 'i' });

  assert.equal(calls.signalStart, 1);
  assert.equal(calls.transitionStatus, 1);
  assert.equal(calls.openPR, 1);
  assert.equal(calls.postPRComment, 1);
  assert.equal(calls.closeIssue, 1);
  // No verify/retry, no read-before-write: the hooks never touch other adapter methods.
  assert.equal(calls.setPriority, undefined);
  assert.equal(calls.postIssueComment, undefined);
  assert.equal(calls.moveBoard, undefined);
});

test('a rejecting adapter is non-blocking — every hook logs and returns (IV2 / AC3)', async () => {
  const rejecting = recordingAdapter({
    signalStart: async () => {
      throw new Error('boom');
    },
    transitionStatus: async () => {
      throw new Error('boom');
    },
    openPR: async () => {
      throw new Error('boom');
    },
    postPRComment: async () => {
      throw new Error('boom');
    },
    closeIssue: async () => {
      throw new Error('boom');
    },
  }).adapter;

  await assert.doesNotReject(() => signalStartHook(rejecting, undefined, { issueRef: 'i' }));
  await assert.doesNotReject(() =>
    transitionStatusHook(rejecting, undefined, { issueRef: 'i', candidates: ['Done'] }),
  );
  const pr = await openPRHook(rejecting, undefined, {
    head: 'h',
    base: 'b',
    title: 't',
    body: 'x',
  });
  assert.equal(pr.url, ''); // fallback PullRequestRef — proves no throw escaped
  await assert.doesNotReject(() =>
    postPRCommentHook(rejecting, undefined, {
      pr: { url: 'u' },
      marker: TRACKER_MARKERS.prOpened,
      body: 'x',
    }),
  );
  await assert.doesNotReject(() => closeIssueHook(rejecting, undefined, { issueRef: 'i' }));
});

test('re-entry converges — an idempotent (upsert) adapter yields zero net new effects on the second pass (IV3 / AC5)', async () => {
  const created = new Set<string>();
  let creates = 0;
  const { adapter } = recordingAdapter({
    postPRComment: async ({ marker }: { pr: unknown; marker: string; body: string }) => {
      if (!created.has(marker)) {
        created.add(marker);
        creates++;
      }
    },
  });
  const args = { pr: { url: 'u' }, marker: TRACKER_MARKERS.prOpened, body: 'x' };

  await postPRCommentHook(adapter, undefined, args);
  await postPRCommentHook(adapter, undefined, args); // resume re-entry — same marker

  assert.equal(creates, 1); // marker-keyed upsert converged, no duplicate
});

test('resolveTrackerAdapter falls back to noTrackerAdapter when requestContext lacks the key (AC7)', () => {
  assert.equal(resolveTrackerAdapter({ get: () => undefined }).provider, 'none');
  assert.equal(resolveTrackerAdapter(undefined).provider, 'none');
});

test('resolveTrackerAdapter returns the published adapter when present', () => {
  const { adapter } = recordingAdapter();
  const got = resolveTrackerAdapter({ get: (k) => (k === 'trackerAdapter' ? adapter : undefined) });
  assert.equal(got, adapter);
});

test('hooks tolerate an undefined logger on the failure path (safeLog guard)', async () => {
  // Regression guard: nonBlocking calls log.warn?.() in its catch; an undefined logger must not crash.
  const rejecting = recordingAdapter({
    signalStart: async () => {
      throw new Error('x');
    },
  }).adapter;
  await assert.doesNotReject(() => signalStartHook(rejecting, undefined, { issueRef: 'i' }));
});
