/**
 * Pure, `@mastra/core`-free per-run token-usage aggregation for the interactive pipeline runner (task.46).
 *
 * Mastra's `WorkflowResult` does NOT expose token usage — the totals live on each `agent.generate()`
 * result (`usage` = last step, `totalUsage` = summed across tool-use steps; shape
 * `{ inputTokens, outputTokens, totalTokens }`) but are never propagated to the workflow result
 * contract. A per-run total must therefore be *actively aggregated*: every pipeline agent call folds its
 * usage into a counter held on the run's shared `requestContext` (the same instance threaded through every
 * step), and the final commit stage copies the running total into `state` so the single-process runner
 * (`scripts/pipeline.ts`) can read it off `RunResult.state` and print it.
 *
 * Imports nothing from `@mastra/core` (the `RequestContext` is matched structurally as a {@link UsageStore}),
 * so this loads under the `node --experimental-strip-types` test runner.
 * [Source: project memory — test-runner-strip-types-constraints]
 */

/** The accumulated per-run token totals surfaced to the runner. */
export interface RunTokenUsage {
  inputTokens: number;
  outputTokens: number;
  totalTokens: number;
  /** Agent calls whose usage was folded in (whether or not the provider reported token counts). */
  calls: number;
  /** Calls that reported no usage — the total is a documented undercount when this is > 0. */
  callsWithoutUsage: number;
}

/** Minimal structural view of one call's token usage (AI SDK v5 / Mastra `LanguageModelUsage`). */
export interface AgentCallUsage {
  inputTokens?: number;
  outputTokens?: number;
  totalTokens?: number;
}

/** Structural view of an `agent.generate()` result's usage fields (last-step + all-step aggregate). */
export interface AgentGenerateUsageResult {
  usage?: AgentCallUsage;
  totalUsage?: AgentCallUsage;
}

/**
 * The slice of `RequestContext` this module needs — a typed get/set bag. `RequestContext<unknown>`
 * (`get(key: string): unknown` / `set(key: string, value: unknown): void`) satisfies this structurally,
 * so call sites pass `requestContext` directly without this module importing `@mastra/core`.
 */
export interface UsageStore {
  get(key: string): unknown;
  set(key: string, value: unknown): void;
}

/** `RequestContext` key under which the running per-run totals live. */
export const RUN_TOKEN_USAGE_KEY = 'pipelineTokenUsage';

export function emptyRunTokenUsage(): RunTokenUsage {
  return { inputTokens: 0, outputTokens: 0, totalTokens: 0, calls: 0, callsWithoutUsage: 0 };
}

const num = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? v : 0);

/**
 * Fold one agent call's usage into the running per-run total held on `store`. A missing/empty `usage`
 * still counts the call but increments `callsWithoutUsage` (a 0-token contribution) — so a provider that
 * omits usage surfaces as a "partial usage" note in the runner rather than a silent undercount. Returns
 * the updated totals (for convenience + unit testing).
 */
export function recordRunTokenUsage(
  store: UsageStore,
  usage: AgentCallUsage | undefined,
): RunTokenUsage {
  const prev =
    (store.get(RUN_TOKEN_USAGE_KEY) as RunTokenUsage | undefined) ?? emptyRunTokenUsage();
  const input = num(usage?.inputTokens);
  const output = num(usage?.outputTokens);
  // Prefer the provider's own total; fall back to input+output when only the components are present.
  const total = num(usage?.totalTokens) || input + output;
  const hasUsage = input > 0 || output > 0 || total > 0;
  const next: RunTokenUsage = {
    inputTokens: prev.inputTokens + input,
    outputTokens: prev.outputTokens + output,
    totalTokens: prev.totalTokens + total,
    calls: prev.calls + 1,
    callsWithoutUsage: prev.callsWithoutUsage + (hasUsage ? 0 : 1),
  };
  store.set(RUN_TOKEN_USAGE_KEY, next);
  return next;
}

/**
 * Record the token usage from one `agent.generate()` result. Prefers `totalUsage` (summed across
 * tool-use steps) and falls back to the last-step `usage`. A nullish `store` is a no-op — call sites
 * outside a pipeline run (smoke/eval harnesses) pass no `requestContext`.
 */
export function recordAgentResultUsage(
  store: UsageStore | undefined | null,
  result: AgentGenerateUsageResult | undefined,
): void {
  if (!store) return;
  recordRunTokenUsage(store, result?.totalUsage ?? result?.usage);
}

/**
 * Read the accumulated totals off `store` (empty totals when nothing was recorded). Needs only `get`,
 * so a read-only view of the request context (e.g. the lifecycle hook's `{ get }`) satisfies it.
 */
export function readRunTokenUsage(store: Pick<UsageStore, 'get'>): RunTokenUsage {
  return (store.get(RUN_TOKEN_USAGE_KEY) as RunTokenUsage | undefined) ?? emptyRunTokenUsage();
}

/** One-line human summary for the runner's final output. */
export function formatRunTokenUsage(usage: RunTokenUsage | undefined): string {
  if (!usage || usage.calls === 0) {
    return 'Token usage: unavailable (no agent calls recorded)';
  }
  const fmt = (n: number) => n.toLocaleString('en-US');
  let line =
    `Token usage: ${fmt(usage.totalTokens)} total ` +
    `(${fmt(usage.inputTokens)} in + ${fmt(usage.outputTokens)} out) ` +
    `across ${usage.calls} agent call(s)`;
  if (usage.callsWithoutUsage > 0) {
    line += ` — ⚠ partial: ${usage.callsWithoutUsage} call(s) reported no usage (counted as 0)`;
  }
  return line;
}

/**
 * The Token Cost report-cell rendering: `formatRunTokenUsage` minus the leading `Token usage: ` label.
 * Reuses the formatter verbatim so the cell stays pipe-free (markdown-table-safe) and the
 * `unavailable (no agent calls recorded)` sentinel survives. One tested place for the prefix strip.
 */
export function formatRunTokenCost(usage: RunTokenUsage | undefined): string {
  return formatRunTokenUsage(usage).replace(/^Token usage: /, '');
}

// ── task.105 — in-spine, uncapped-by-default run budget (roadmap A9 / risk R4) ─────────────────────────
//
// The only hard bounds on a production run are the loop caps (MAX_ITER=5 / MAX_QA_CYCLES=5); neither
// bounds *cost*. This adds an optional token/duration ceiling enforced at the loop-body checkpoints,
// reusing the running per-run total above. It ships UNSET (uncapped) by default — enforcement engages only
// once a deployer sets `PIPELINE_MAX_TOKENS` / `PIPELINE_MAX_DURATION_MS`. Kept in this pure, `@mastra/core`-
// free module (loads under `--experimental-strip-types`), mirroring `qa-loop-check.ts`'s zero-import style.

/**
 * A resolved run-level budget ceiling. Either bound may be `undefined` → uncapped on that axis. Both
 * `undefined` (the default) ⇒ the mechanism is inert (`isRunOverBudget` always returns `false`).
 * [Source: task.105 Phase 1]
 */
export interface RunBudget {
  /** Token ceiling (from `PIPELINE_MAX_TOKENS`); `undefined` ⇒ tokens uncapped. */
  maxTokens?: number;
  /** Wall-clock ceiling in ms (from `PIPELINE_MAX_DURATION_MS`), measured from `state.startedAt`;
   *  `undefined` ⇒ duration uncapped. */
  maxDurationMs?: number;
}

/**
 * Pure budget predicate (task.105): `true` when the run has crossed its token and/or duration ceiling.
 * Reads only the already-maintained running total + a precomputed `elapsedMs` — O(1), no accounting or
 * provider call. A missing bound is uncapped on that axis; empty usage (nothing recorded yet) is never
 * over budget; a negative/NaN `elapsedMs` (unparseable/absent `startedAt`) never trips the duration bound.
 * MUST stay side-effect-free and zero-import (strip-types runner). [Source: task.105 Phase 1]
 */
export function isRunOverBudget(
  usage: RunTokenUsage,
  budget: RunBudget,
  elapsedMs: number,
): boolean {
  if (typeof budget.maxTokens === 'number' && usage.totalTokens >= budget.maxTokens) return true;
  if (
    typeof budget.maxDurationMs === 'number' &&
    Number.isFinite(elapsedMs) &&
    elapsedMs >= budget.maxDurationMs
  ) {
    return true;
  }
  return false;
}

/** Structural view of the process env slice the budget reader needs (avoids importing node types here). */
export interface BudgetEnv {
  PIPELINE_MAX_TOKENS?: string;
  PIPELINE_MAX_DURATION_MS?: string;
}

/**
 * Parse one positive-integer env var; anything absent, non-numeric, ≤0, or non-finite ⇒ `undefined`
 * (uncapped on that axis — a malformed value is treated as UNSET, never a crash and never a `0` ceiling
 * that would kill every run). Mirrors the `envNum` parse discipline in `scripts/e2e/run-e2e-live.ts`
 * (whose `E2E_LIVE_*` names stay harness-only — this reads the production `PIPELINE_*` names).
 */
function parsePositiveIntEnv(raw: string | undefined): number | undefined {
  if (raw === undefined) return undefined;
  const n = Number(raw);
  return Number.isFinite(n) && Number.isInteger(n) && n > 0 ? n : undefined;
}

/**
 * Resolve the run budget from env (`PIPELINE_MAX_TOKENS` / `PIPELINE_MAX_DURATION_MS`). Ships **unset**:
 * with neither var set (the default) both bounds are `undefined` and the returned budget is inert. A
 * deployer opts in by setting a ceiling derived from their own observed baseline trend (see
 * `docs/deployment/observability-metrics-contract.md`). Pure — reads only the passed `env` bag.
 * [Source: task.105 Phase 1]
 */
export function resolveRunBudget(env: BudgetEnv): RunBudget {
  return {
    maxTokens: parsePositiveIntEnv(env.PIPELINE_MAX_TOKENS),
    maxDurationMs: parsePositiveIntEnv(env.PIPELINE_MAX_DURATION_MS),
  };
}

/**
 * Elapsed wall-clock ms since the durable run-start timestamp (`state.startedAt`, ISO). Returns `NaN`
 * when `startedAt` is absent or unparseable so the duration bound is simply not enforced (never a
 * spurious kill). Kept here beside the predicate so both share one tested definition; `nowMs` is injected
 * for deterministic unit tests. [Source: task.105 Phase 1]
 */
export function elapsedSinceStart(startedAt: string | undefined, nowMs: number): number {
  if (!startedAt) return NaN;
  const started = Date.parse(startedAt);
  return Number.isNaN(started) ? NaN : nowMs - started;
}
