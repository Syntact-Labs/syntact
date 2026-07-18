/**
 * Verification harness for task.117 Phase 3 — the terminal-emit hook (`createMetricsHooks`) records the
 * right series for a terminal, ignores non-terminal statuses, reads tokens from `requestContext`, skips
 * absent histogram signals, derives `kind` from `workflowId`, and never crashes teardown (NFR8).
 *
 * A `.harness.ts` (run by `npm run harness`) to match the task's stated deliverable and drive the hook
 * against the real (type-only) `@mastra/core` callback shapes:
 *
 *     npm run harness
 *     # or: node --import tsx --test src/mastra/pipeline/factory/metrics-hooks.harness.ts
 *
 * Each test injects a FRESH registry via `createMetricsHooks({ registry: createRunMetricsRegistry() })` —
 * never the process-wide `runMetrics` singleton, which would make tests order-dependent — and asserts by
 * parsing `registry.render()`.
 */

import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { WorkflowFinishCallbackResult } from '@mastra/core/workflows';
import { createMetricsHooks } from './metrics-hooks';
import { createRunMetricsRegistry } from '../agents/run-metrics';
import { RUN_TOKEN_USAGE_KEY, type RunTokenUsage } from '../agents/usage-accounting';

const START = '2026-07-16T10:00:00.000Z';
const NOW_MS = Date.parse(START) + 120_000; // fixed 120s elapsed for deterministic duration observations

/** A requestContext stub whose only interesting key is the folded per-run token total. */
function requestContextWith(usage: RunTokenUsage | undefined) {
  const store = new Map<string, unknown>();
  if (usage) store.set(RUN_TOKEN_USAGE_KEY, usage);
  return { get: (k: string) => store.get(k) };
}

function usage(totalTokens: number): RunTokenUsage {
  return { inputTokens: 0, outputTokens: totalTokens, totalTokens, calls: 1, callsWithoutUsage: 0 };
}

/** Build a fake finish payload; only the fields `handle()` reads are populated. */
function finishPayload(
  over: Partial<{
    status: string;
    workflowId: string;
    state: Record<string, unknown>;
    requestContext: { get: (k: string) => unknown };
  }>,
): WorkflowFinishCallbackResult {
  return {
    status: over.status ?? 'success',
    workflowId: over.workflowId ?? 'develop-task-workflow',
    state: over.state ?? {},
    requestContext: over.requestContext ?? requestContextWith(usage(1000)),
  } as unknown as WorkflowFinishCallbackResult;
}

const hooksFor = (registry = createRunMetricsRegistry()) => ({
  registry,
  hooks: createMetricsHooks({ registry, now: () => NOW_MS }),
});

test('success terminal → run_terminal_total reason="completed" == 1, outcome="accepted", duration observed', async () => {
  const { registry, hooks } = hooksFor();
  await hooks.onFinish(
    finishPayload({
      status: 'success',
      state: { terminalReason: 'completed', startedAt: START, qaCycleCount: 2 },
    }),
  );
  const text = registry.render();
  assert.match(
    text,
    /^syntact_pipeline_run_terminal_total\{service="syntact",kind="task",reason="completed"\} 1$/m,
  );
  assert.match(
    text,
    /^syntact_pipeline_run_tokens_total\{service="syntact",kind="task",outcome="accepted"\} 1000$/m,
  );
  // 120s falls in the le="120" bucket; _count is 1.
  assert.match(
    text,
    /^syntact_pipeline_run_duration_seconds_count\{service="syntact",kind="task",outcome="accepted"\} 1$/m,
  );
  assert.match(text, /^syntact_pipeline_qa_cycles_count\{service="syntact",kind="task"\} 1$/m);
});

test('bailed + terminalReason="halt" → outcome="non-accepted", reason="halt"', async () => {
  const { registry, hooks } = hooksFor();
  await hooks.onFinish(
    finishPayload({
      status: 'bailed',
      state: { terminalReason: 'halt', startedAt: START, qaCycleCount: 1 },
    }),
  );
  const text = registry.render();
  assert.match(
    text,
    /^syntact_pipeline_run_terminal_total\{service="syntact",kind="task",reason="halt"\} 1$/m,
  );
  assert.match(
    text,
    /^syntact_pipeline_run_tokens_total\{service="syntact",kind="task",outcome="non-accepted"\} 1000$/m,
  );
});

test('bailed + terminalReason="budget-exceeded" → outcome="inconclusive" (the misclassification guard)', async () => {
  const { registry, hooks } = hooksFor();
  await hooks.onFinish(
    finishPayload({
      status: 'bailed',
      state: { terminalReason: 'budget-exceeded', startedAt: START, qaCycleCount: 3 },
    }),
  );
  const text = registry.render();
  assert.match(
    text,
    /^syntact_pipeline_run_tokens_total\{service="syntact",kind="task",outcome="inconclusive"\} 1000$/m,
  );
  assert.match(
    text,
    /^syntact_pipeline_run_terminal_total\{service="syntact",kind="task",reason="budget-exceeded"\} 1$/m,
  );
});

test('status="suspended" records nothing (the counter-inflation guard)', async () => {
  const { registry, hooks } = hooksFor();
  await hooks.onFinish(
    finishPayload({ status: 'suspended', state: { terminalReason: undefined, startedAt: START } }),
  );
  const seriesLines = registry
    .render()
    .split('\n')
    .filter((l) => l && !l.startsWith('#'));
  assert.equal(seriesLines.length, 0, 'a suspend must leave the registry untouched');
});

test('terminal with no state.startedAt → counters increment, run_duration_seconds _count stays 0 (pre-stamp skip)', async () => {
  const { registry, hooks } = hooksFor();
  await hooks.onFinish(
    finishPayload({ status: 'success', state: { terminalReason: 'completed', qaCycleCount: 2 } }),
  );
  const text = registry.render();
  assert.match(text, /^syntact_pipeline_run_terminal_total\{[^}]*\} 1$/m);
  assert.doesNotMatch(text, /^syntact_pipeline_run_duration_seconds_count\{/m); // no duration series created
});

test('terminal with qaCycleCount=0 → run_terminal_total increments, qa_cycles _count stays 0 (pre-QA skip)', async () => {
  const { registry, hooks } = hooksFor();
  await hooks.onFinish(
    finishPayload({
      status: 'success',
      state: { terminalReason: 'completed', startedAt: START, qaCycleCount: 0 },
    }),
  );
  const text = registry.render();
  assert.match(text, /^syntact_pipeline_run_terminal_total\{[^}]*\} 1$/m);
  assert.doesNotMatch(text, /^syntact_pipeline_qa_cycles_count\{/m); // no qa histogram series created
});

test('tokens read from requestContext when state.tokenUsage is absent', async () => {
  const { registry, hooks } = hooksFor();
  await hooks.onFinish(
    finishPayload({
      status: 'success',
      state: { terminalReason: 'completed', startedAt: START },
      requestContext: requestContextWith(usage(4242)),
    }),
  );
  assert.match(registry.render(), /^syntact_pipeline_run_tokens_total\{[^}]*\} 4242$/m);
});

test('tokens fall back to state.tokenUsage when requestContext is absent', async () => {
  const { registry, hooks } = hooksFor();
  // requestContext undefined → hook reads state.tokenUsage.
  await hooks.onFinish({
    status: 'success',
    workflowId: 'develop-task-workflow',
    state: { terminalReason: 'completed', startedAt: START, tokenUsage: usage(77) },
  } as unknown as WorkflowFinishCallbackResult);
  assert.match(registry.render(), /^syntact_pipeline_run_tokens_total\{[^}]*\} 77$/m);
});

test('kind derives from workflowId for both pipelines when workItemKind is unset', async () => {
  const { registry, hooks } = hooksFor();
  await hooks.onFinish(
    finishPayload({
      workflowId: 'develop-story-workflow',
      state: { terminalReason: 'completed', startedAt: START },
    }),
  );
  await hooks.onFinish(
    finishPayload({
      workflowId: 'develop-task-workflow',
      state: { terminalReason: 'completed', startedAt: START },
    }),
  );
  const text = registry.render();
  assert.match(
    text,
    /^syntact_pipeline_run_terminal_total\{service="syntact",kind="story",reason="completed"\} 1$/m,
  );
  assert.match(
    text,
    /^syntact_pipeline_run_terminal_total\{service="syntact",kind="task",reason="completed"\} 1$/m,
  );
});

test('failed terminal with no terminalReason → reason="failed" (not "completed"), outcome="non-accepted" (QA CR-1)', async () => {
  const { registry, hooks } = hooksFor();
  await hooks.onFinish(finishPayload({ status: 'failed', state: { startedAt: START } })); // terminalReason absent
  const text = registry.render();
  // reason mirrors the crash status, NOT the success bucket…
  assert.match(
    text,
    /^syntact_pipeline_run_terminal_total\{service="syntact",kind="task",reason="failed"\} 1$/m,
  );
  assert.doesNotMatch(text, /reason="completed"/);
  // …and the tokens series is filed under non-accepted, consistent with reason.
  assert.match(
    text,
    /^syntact_pipeline_run_tokens_total\{service="syntact",kind="task",outcome="non-accepted"\} 1000$/m,
  );
});

test('task.125 — a terminal with stageEvents folds per-stage durations into the stage-timing histogram', async () => {
  const { registry, hooks } = hooksFor();
  // Two stages: develop at +30s from start, qa at +90s from develop. stageDurations anchors the first to
  // state.startedAt, so develop=30s, qa=60s.
  const stageEvents = [
    { stage: 'develop', at: new Date(Date.parse(START) + 30_000).toISOString(), tokensTotal: 500 },
    { stage: 'qa', at: new Date(Date.parse(START) + 90_000).toISOString(), tokensTotal: 900 },
  ];
  await hooks.onFinish(
    finishPayload({
      status: 'success',
      state: { terminalReason: 'completed', startedAt: START, qaCycleCount: 2, stageEvents },
    }),
  );
  const text = registry.render();
  assert.match(
    text,
    /^syntact_pipeline_stage_duration_seconds_sum\{service="syntact",kind="task",stage="develop"\} 30$/m,
  );
  assert.match(
    text,
    /^syntact_pipeline_stage_duration_seconds_sum\{service="syntact",kind="task",stage="qa"\} 60$/m,
  );
  assert.match(
    text,
    /^syntact_pipeline_stage_duration_seconds_count\{service="syntact",kind="task",stage="develop"\} 1$/m,
  );
});

test('task.125 — a terminal with no stageEvents adds no stage-timing series (early-crash no-op)', async () => {
  const { registry, hooks } = hooksFor();
  await hooks.onFinish(finishPayload({ status: 'failed', state: { startedAt: START } }));
  assert.doesNotMatch(registry.render(), /^syntact_pipeline_stage_duration_seconds_count\{/m);
});

test('a throwing registry is swallowed and logged; handle() resolves (NFR8)', async () => {
  const warnings: string[] = [];
  const throwingRegistry = {
    recordRun: () => {
      throw new Error('boom');
    },
    recordRunStart: () => {},
    recordRunEnd: () => {},
    recordHttpRequest: () => {},
    recordStageDurations: () => {},
    render: () => '',
    reset: () => {},
  };
  const hooks = createMetricsHooks({
    registry: throwingRegistry,
    logger: { warn: (m: string) => warnings.push(m) },
    now: () => NOW_MS,
  });
  await assert.doesNotReject(() =>
    hooks.onFinish(
      finishPayload({
        status: 'success',
        state: { terminalReason: 'completed', startedAt: START },
      }),
    ),
  );
  assert.equal(warnings.length, 1);
  assert.match(warnings[0], /recordRun failed — boom/);
});
