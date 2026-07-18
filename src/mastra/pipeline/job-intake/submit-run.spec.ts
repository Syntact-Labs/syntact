import { test } from 'node:test';
import assert from 'node:assert/strict';
import { submitRun, type StartableWorkflow, type StartableRun } from './submit-run.ts';

/** A fake run that records the `start` call and resolves/rejects per the injected outcome. */
function fakeRun(
  runId: string,
  outcome: 'resolve' | 'reject',
): StartableRun & { started: unknown[] } {
  const started: unknown[] = [];
  return {
    runId,
    started,
    start(opts) {
      started.push(opts);
      return outcome === 'reject'
        ? Promise.reject(new Error('boom'))
        : Promise.resolve({ status: 'success' });
    },
  };
}

function fakeWorkflow(run: StartableRun): StartableWorkflow {
  return { createRun: () => Promise.resolve(run) };
}

test('submitRun returns the runId from createRun immediately', async () => {
  const run = fakeRun('run-abc', 'resolve');
  const res = await submitRun(fakeWorkflow(run), { repoUrl: 'x' });
  assert.equal(res.runId, 'run-abc');
});

test('submitRun starts the run in the background with includeState, passing through inputData', async () => {
  const run = fakeRun('run-1', 'resolve');
  const input = { repoUrl: 'https://example.com/r.git', storyRef: '1.1' };
  await submitRun(fakeWorkflow(run), input);
  // start was invoked (detached) with the exact input + includeState.
  assert.equal((run as unknown as { started: unknown[] }).started.length, 1);
  assert.deepEqual((run as unknown as { started: Array<Record<string, unknown>> }).started[0], {
    inputData: input,
    outputOptions: { includeState: true },
  });
});

test('submitRun does not await the run: returns before start settles', async () => {
  let settled = false;
  const run: StartableRun = {
    runId: 'run-slow',
    start: () =>
      new Promise((resolve) =>
        setTimeout(() => {
          settled = true;
          resolve({ status: 'success' });
        }, 30),
      ),
  };
  const res = await submitRun(fakeWorkflow(run), {});
  assert.equal(res.runId, 'run-slow');
  assert.equal(settled, false, 'submitRun must return before the background run settles');
});

test('submitRun routes a background rejection to onError (no unhandled rejection)', async () => {
  const run = fakeRun('run-err', 'reject');
  const seen: Array<{ error: unknown; runId: string }> = [];
  await submitRun(
    fakeWorkflow(run),
    {},
    { onError: (error, runId) => seen.push({ error, runId }) },
  );
  // The rejection is delivered on a later microtask — flush it.
  await new Promise((r) => setTimeout(r, 5));
  assert.equal(seen.length, 1);
  assert.equal(seen[0].runId, 'run-err');
  assert.ok(seen[0].error instanceof Error);
});

// ───────────────────────── task.125 — in-flight-run gauge symmetry ─────────────────────────

test('submitRun fires onRunStart once BEFORE dispatch and onRunEnd once after the run resolves (leak-free)', async () => {
  const run = fakeRun('run-g1', 'resolve');
  const events: string[] = [];
  await submitRun(
    fakeWorkflow(run),
    {},
    { onRunStart: () => events.push('start'), onRunEnd: () => events.push('end') },
  );
  // start fires synchronously before submitRun returns; the run was already dispatched.
  assert.deepEqual(events, ['start']);
  assert.equal((run as unknown as { started: unknown[] }).started.length, 1);
  // end fires when the background run settles — flush the microtask.
  await new Promise((r) => setTimeout(r, 5));
  assert.deepEqual(events, ['start', 'end'], 'gauge must return to baseline exactly once');
});

test('submitRun fires onRunEnd even when the background run REJECTS (gauge never leaks on a crash)', async () => {
  const run = fakeRun('run-g2', 'reject');
  const events: string[] = [];
  await submitRun(
    fakeWorkflow(run),
    {},
    {
      onRunStart: () => events.push('start'),
      onRunEnd: () => events.push('end'),
      onError: () => events.push('error'),
    },
  );
  await new Promise((r) => setTimeout(r, 5));
  // onError AND onRunEnd both fire — the `.finally` decrements regardless of the rejection.
  assert.ok(events.includes('error'), 'rejection routed to onError');
  assert.equal(events.filter((e) => e === 'start').length, 1);
  assert.equal(
    events.filter((e) => e === 'end').length,
    1,
    'exactly one decrement, even on reject',
  );
  assert.equal(events[events.length - 1], 'end', 'end settles last');
});

test('submitRun fires onRunEnd even when run.start() throws SYNCHRONOUSLY (gauge invariant is absolute)', async () => {
  const events: string[] = [];
  const throwingRun: StartableRun = {
    runId: 'run-sync',
    start: () => {
      throw new Error('sync boom'); // start() threw before returning a promise
    },
  };
  await assert.rejects(
    () =>
      submitRun(fakeWorkflow(throwingRun), {}, {
        onRunStart: () => events.push('start'),
        onRunEnd: () => events.push('end'),
      }),
    /sync boom/,
  );
  // Even on a synchronous throw, the increment is matched by a decrement — no leak.
  assert.deepEqual(events, ['start', 'end']);
});
