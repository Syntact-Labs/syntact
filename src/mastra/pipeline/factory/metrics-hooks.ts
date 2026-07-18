/**
 * task.117 — the terminal-emit adapter: a thin `createMetricsHooks()` returning `{ onFinish, onError }`
 * that folds each FINISHED run into the in-memory metrics registry (`agents/run-metrics.ts`). Composed
 * ADDITIVELY into the pipeline factory's existing `onFinish`/`onError` pair, structurally mirroring
 * `workspace/cleanup.ts`'s `createCleanupHooks` — the house pattern for exactly this seam.
 *
 * All `@mastra/core` imports are TYPE-ONLY (erased by `--experimental-strip-types`); the runtime logic uses
 * only the pure sibling modules, whose relative imports carry the explicit `.ts` extension (the `cleanup.ts`
 * pattern). The registry increment is a read-only fold over `state` + `requestContext` that mutates nothing
 * the two existing hook consumers touch. [Source: project memory — test-runner-strip-types-constraints]
 */

import type {
  WorkflowFinishCallbackResult,
  WorkflowErrorCallbackInfo,
  WorkflowRunStatus,
} from '@mastra/core/workflows';
import {
  runMetrics,
  toMetricOutcome,
  type MetricKind,
  type RunMetricsRegistry,
} from '../agents/run-metrics.ts';
import {
  elapsedSinceStart,
  readRunTokenUsage,
  type RunTokenUsage,
} from '../agents/usage-accounting.ts';
import { stageDurations, type StageEvent } from '../state/stage-events.ts';

type Logger = { warn: (msg: string) => void };
const noopLogger: Logger = { warn: () => {} };

/**
 * Allowlist of TERMINAL statuses. `onFinish` also fires for in-flight statuses (`suspended`/`waiting`/
 * `paused`/`running`, documented at `cleanup.ts:37`, pinned by `cleanup.spec.ts`), which are NOT terminals —
 * recording them would inflate every counter on each suspend and corrupt `rate()`. Allowlist rather than
 * denylist so a FUTURE status addition defaults to "not recorded" (safe), not "recorded as a terminal".
 */
const TERMINAL_STATUSES = new Set<string>(['success', 'failed', 'bailed', 'tripwire', 'canceled']);
const isTerminalStatus = (s: string): boolean => TERMINAL_STATUSES.has(s);

/**
 * Derive `kind` from `workflowId`, NOT from `state.workItemKind`: the latter is written at Phase 0, so a
 * terminal in an earlier workspace step (parse-repo-url / provision / bind-sandbox / resolve-credentials)
 * leaves it unset. `workflowId` is set by the factory itself and is always present. The `workItemKind ??
 * (epicId ? …)` tail is the `pr-title.ts:43` fallback idiom, for a hand-constructed info without a workflowId.
 */
const kindFrom = (workflowId: string | undefined, state: Record<string, unknown>): MetricKind => {
  if (workflowId === 'develop-story-workflow') return 'story';
  if (workflowId === 'develop-task-workflow') return 'task';
  return (state?.workItemKind as MetricKind | undefined) ?? (state?.epicId ? 'story' : 'task');
};

/**
 * Elapsed seconds since `state.startedAt`, or `null` (NOT `0`) when it is absent/unparseable — the run
 * terminated before `parse-repo-url-step` stamped it (e.g. an `infra-error` in `rematerializeGateStep`).
 * `null` tells `recordRun` to skip the histogram observation; a `0` would fabricate a sub-30s run and skew
 * §5's p95. Reuses `elapsedSinceStart` (NaN-safe) so the metric and the budget bound share one definition.
 */
const durationSecondsFrom = (startedAt: string | undefined, nowMs: number): number | null => {
  const ms = elapsedSinceStart(startedAt, nowMs);
  return Number.isFinite(ms) && ms >= 0 ? ms / 1000 : null;
};

interface HookInfo {
  status: WorkflowRunStatus;
  state?: Record<string, unknown>;
  workflowId?: string;
  requestContext?: { get: (k: string) => unknown };
}

/**
 * `createMetricsHooks()` — inject `registry`/`logger`/`now` for tests; production uses the process-wide
 * `runMetrics` singleton, the noop logger, and `Date.now`.
 */
export function createMetricsHooks(opts?: {
  registry?: RunMetricsRegistry;
  logger?: Logger;
  now?: () => number;
}) {
  const registry = opts?.registry ?? runMetrics;
  const logger = opts?.logger ?? noopLogger;
  const now = opts?.now ?? Date.now;

  const handle = async (info: HookInfo): Promise<void> => {
    try {
      if (!isTerminalStatus(info.status)) return; // suspended/waiting/paused/running → not a terminal
      const state = info.state ?? {};
      const terminalReason = state.terminalReason as string | undefined;

      // Tokens: requestContext is the source of truth (folded in by EVERY agent call). state.tokenUsage is
      // only written by commit-step + the two budget sites, so halt/abort/deny never populate it. Mirrors
      // cleanup.ts:203-205.
      const usage: RunTokenUsage | undefined = info.requestContext
        ? readRunTokenUsage(info.requestContext)
        : (state.tokenUsage as RunTokenUsage | undefined);

      const qaCycleCount = state.qaCycleCount as number | undefined;
      const kind = kindFrom(info.workflowId, state);
      registry.recordRun({
        kind,
        outcome: toMetricOutcome(info.status, terminalReason),
        // 'completed' ONLY for a genuine success with no explicit terminalReason. A non-success terminal
        // (an uncaught failed/tripwire/canceled that never set terminalReason) uses its status instead, so
        // reason stays consistent with outcome — labelling a crash "completed" would file it under the
        // success reason bucket while outcome correctly reads non-accepted. Status values are bounded, so
        // cardinality stays fixed. (task.117 QA CR-1)
        reason: terminalReason ?? (info.status === 'success' ? 'completed' : info.status),
        totalTokens: usage?.totalTokens ?? 0,
        // null (NOT 0) when the source signal is genuinely absent — recordRun then skips the histogram.
        durationSeconds: durationSecondsFrom(state.startedAt as string | undefined, now()),
        qaCycles: qaCycleCount && qaCycleCount > 0 ? qaCycleCount : null, // 0/unset ⇒ ran no QA ⇒ do not observe
      });

      // task.125 — per-stage timing: fold the run's stage-completion log (task.73 `state.stageEvents`) into a
      // {kind,stage} duration histogram, anchoring the first stage to `state.startedAt`. Pure derivation via
      // the existing `stageDurations` helper — a terminal with no stageEvents (early crash) yields `[]`, so
      // `recordStageDurations` is a no-op. This exports the data that already lived in state (contract §2 gap).
      const stageEvents = (state.stageEvents as readonly StageEvent[] | undefined) ?? [];
      if (stageEvents.length > 0) {
        registry.recordStageDurations(
          kind,
          stageDurations(stageEvents, state.startedAt as string | undefined),
        );
      }
    } catch (err) {
      // NFR8 — a lifecycle callback must NEVER crash run teardown (the same contract cleanupRun honours).
      logger.warn(
        `createMetricsHooks: recordRun failed — ${err instanceof Error ? err.message : String(err)}`,
      );
    }
  };

  return {
    onFinish: (result: WorkflowFinishCallbackResult) => handle(result),
    onError: (errorInfo: WorkflowErrorCallbackInfo) => handle(errorInfo),
  };
}
