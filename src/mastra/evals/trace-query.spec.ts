import { test } from 'node:test';
import assert from 'node:assert/strict';
import { queryRunTraces, type ObservabilityTraceReader, type TraceLike } from './trace-query.ts';

/** Build a fake reader that records the args it was called with and returns a fixed trace list. */
function fakeReader(
  traces: TraceLike[],
  opts: { throwErr?: string; honourFilter?: boolean } = {},
): { reader: ObservabilityTraceReader; lastFilterRunId: () => string | null | undefined } {
  let lastFilterRunId: string | null | undefined;
  const reader: ObservabilityTraceReader = {
    async listTraces(args) {
      lastFilterRunId = args.filters?.runId;
      if (opts.throwErr) throw new Error(opts.throwErr);
      // honourFilter=true simulates a server that narrows by runId; default returns all (tests the
      // in-memory defensive narrowing).
      const out = opts.honourFilter
        ? traces.filter((t) => t.runId === args.filters?.runId)
        : traces;
      // Mastra `listTraces` returns its root-span array under `spans` (ListTracesResponse) — pin the real
      // contract so a regression back to `traces` is caught (BUG-1).
      return { spans: out };
    },
  };
  return { reader, lastFilterRunId: () => lastFilterRunId };
}

test('queryRunTraces passes the runId as a server-side filter', async () => {
  const { reader, lastFilterRunId } = fakeReader([]);
  await queryRunTraces(reader, 'run-1');
  assert.equal(lastFilterRunId(), 'run-1');
});

test('queryRunTraces returns matching traces and their summary fields', async () => {
  const { reader } = fakeReader([
    { traceId: 't1', name: 'develop-task-workflow', runId: 'run-1', spanType: 'workflow_run' },
    { traceId: 't2', name: 'other', runId: 'run-1', spanType: 'agent_run' },
  ]);
  const out = await queryRunTraces(reader, 'run-1');
  assert.equal(out.traceCount, 2);
  assert.deepEqual(out.traces[0], {
    traceId: 't1',
    name: 'develop-task-workflow',
    spanType: 'workflow_run',
  });
  assert.equal(out.note, undefined);
});

test('queryRunTraces defensively narrows in-memory when the adapter ignores the filter', async () => {
  const { reader } = fakeReader([
    { traceId: 't1', runId: 'run-1' },
    { traceId: 't2', runId: 'run-2' }, // adapter returned a non-matching row
  ]); // honourFilter defaults false → returns both
  const out = await queryRunTraces(reader, 'run-1');
  assert.equal(out.traceCount, 1);
  assert.equal(out.traces[0]?.traceId, 't1');
});

test('queryRunTraces flags an unverified result when no trace carries a runId', async () => {
  const { reader } = fakeReader([{ traceId: 't1' }, { traceId: 't2' }]);
  const out = await queryRunTraces(reader, 'run-1');
  assert.equal(out.traceCount, 2); // trusts the server-side filter
  assert.match(out.note ?? '', /unverified/);
});

test('queryRunTraces returns an empty summary with a note when nothing matches', async () => {
  const { reader } = fakeReader([], { honourFilter: true });
  const out = await queryRunTraces(reader, 'run-404');
  assert.equal(out.traceCount, 0);
  assert.match(out.note ?? '', /no traces found/);
});

test('queryRunTraces rejects a blank runId without querying', async () => {
  const { reader, lastFilterRunId } = fakeReader([{ traceId: 't1', runId: 'x' }]);
  const out = await queryRunTraces(reader, '   ');
  assert.equal(out.traceCount, 0);
  assert.match(out.note ?? '', /no runId/);
  assert.equal(lastFilterRunId(), undefined); // never called
});

test('queryRunTraces never throws — a reader error becomes a noted zero-count summary', async () => {
  const { reader } = fakeReader([], { throwErr: 'duckdb unavailable' });
  const out = await queryRunTraces(reader, 'run-1');
  assert.equal(out.traceCount, 0);
  assert.match(out.note ?? '', /duckdb unavailable/);
});
