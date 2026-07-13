---
id: task.105.plan
title: "Implementation Plan: In-run cost/rate controls & observability metric contract"
type: plan
task-ref: task.105.in-run-cost-controls-metric-contract.md
---

# Implementation Plan: In-run cost/rate controls & observability metric contract

> Requirements and success criteria: [task.105.in-run-cost-controls-metric-contract.md](task.105.in-run-cost-controls-metric-contract.md)

## Overview

Three additive changes, no removals: (1) a pure in-spine budget predicate wired into the loop-body
checkpoints so a runaway run — once a deployer opts in by setting a ceiling — halts to a clean,
**non-interactive** INCONCLUSIVE terminal (a plain `setState`+return modelled on task.96's `infra-error`,
NOT the interactive `suspendOnHalt` path the loop caps use) instead of running to the loop caps; the
mechanism **ships uncapped by default** (`PIPELINE_MAX_TOKENS` / `PIPELINE_MAX_DURATION_MS` unset); (2) a
documented, **provider-neutral** token/cost metrics contract (name/format + alert conditions) authored in
`docs/deployment/observability-metrics-contract.md`; (3) an exporter/sink **recommendation** (ADR-note),
not a committed infrastructure sink. All work reuses the existing per-run accounting (`readRunTokenUsage`
/ `RunTokenUsage` / `state.tokenUsage`) and the durable `state.startedAt` timestamp — nothing about token
*accounting* changes. The budget check fires at loop checkpoints only; a single in-flight agent call is
not interrupted (intra-call bounding is out of scope). Line references verified against `develop` at the
time of writing; re-verify at implementation time (memory: docs-truth-pass-decay).

## Phase-by-Phase Implementation Guide

### Phase 1 — In-spine cost/duration cap

**Files to modify:**
- `src/mastra/pipeline/agents/usage-accounting.ts` — add the budget predicate + ceiling resolution
- `src/mastra/pipeline/agents/run-outcome.ts` — add the budget terminal reason (task.96-class)
- `src/mastra/pipeline/state/pipeline-state.ts` — enum member + optional ceiling config field
- `src/mastra/pipeline/loops/develop-loop-body-step.ts` — budget check at the develop checkpoint
- `src/mastra/pipeline/loops/qa-loop-body-step.ts` — budget check at the QA checkpoint

**Anchor points (verify at implementation time):**
- Per-run total read: `readRunTokenUsage(store)` (`usage-accounting.ts:105`), returning
  `RunTokenUsage { inputTokens, outputTokens, totalTokens, calls, callsWithoutUsage }` (L18); stored
  under `RUN_TOKEN_USAGE_KEY = 'pipelineTokenUsage'` (L52) on `requestContext`.
- Loop-cap checkpoints (the precedent for a "check a bound before the next agent call" gate):
  `MAX_ITER` check in `develop-loop-body-step.ts` (`iterNum > MAX_ITER ⇒ HALT`, ~L194) and
  `MAX_QA_CYCLES` check in `qa-loop-body-step.ts` (`cycleNum > MAX_QA_CYCLES ⇒ HALT`, ~L667). Place the
  budget check adjacent to these — same "before the expensive agent call" position.
- Terminal-class precedent: `run-outcome.ts` — `INFRA_ERROR_TERMINAL_REASON = 'infra-error'` (L43),
  `NON_ACCEPT_TERMINAL_REASONS` (L26), `classifyRunOutcome` (L77, branches `infra-error` first so it is
  neither `completed` nor a non-accept). The state enum + sync contract live at `pipeline-state.ts:78–95`.
  **Terminal SHAPE precedent (critical):** `infra-error` is set as a plain `setState`+return (a
  preserve-RETURN — NOT a `bail`/teardown and NOT `suspendOnHalt`) at the qa-loop execute boundary; this
  is the NON-INTERACTIVE shape the budget kill copies. The loop-cap `MAX_ITER` / `MAX_QA_CYCLES` HALTs use
  the interactive `onHaltAt` → `suspendOnHalt` path — the budget kill must NOT copy that (see the conflict
  note under Exact changes step 3).
- Terminal spend snapshot to mirror: `state.tokenUsage: readRunTokenUsage(requestContext)` as written at
  `src/mastra/pipeline/steps/finalise-step.ts:342`, `src/mastra/pipeline/steps/commit-step.ts:248`,
  `qa-loop-body-step.ts:1817`.
- Durable run-start timestamp for the duration bound: `state.startedAt` (ISO run-start,
  `src/mastra/pipeline/state/pipeline-state.ts:261`) — reuse this; do NOT add a new run-start field.
- Harness ceiling to mirror (env names + default pattern): `E2E_LIVE_MAX_TOKENS` /
  `E2E_LIVE_MAX_DURATION_MS` and `resolveBudget()` (`run-e2e-live.ts:162–163`, ~L275).

**Exact changes:**

1. Pure predicate + ceiling resolution in `usage-accounting.ts` (zero-import, strip-types-safe — this
   file already imports only its own types):

```ts
/** task.105 — resolved run-level budget ceiling. Either bound may be undefined (uncapped on that axis). */
export interface RunBudget {
  maxTokens?: number;      // e.g. PIPELINE_MAX_TOKENS
  maxDurationMs?: number;  // e.g. PIPELINE_MAX_DURATION_MS (from a run start timestamp)
}

/**
 * Pure budget predicate (task.105): `true` when the run has crossed its token and/or duration ceiling.
 * Reads the already-maintained running total — O(1), no accounting or provider call. A missing bound is
 * uncapped on that axis; empty usage (nothing recorded yet) is never over budget. MUST stay
 * side-effect-free and zero-import (strip-types runner). [Source: task.105 Phase 1]
 */
export function isRunOverBudget(
  usage: RunTokenUsage,
  budget: RunBudget,
  elapsedMs: number,
): boolean {
  if (typeof budget.maxTokens === 'number' && usage.totalTokens >= budget.maxTokens) return true;
  if (typeof budget.maxDurationMs === 'number' && elapsedMs >= budget.maxDurationMs) return true;
  return false;
}
```

   Resolve the ceiling from env (`PIPELINE_MAX_TOKENS` / `PIPELINE_MAX_DURATION_MS`; mirror
   `run-e2e-live.ts`'s `envNum` parse pattern but do NOT reuse the `E2E_LIVE_*` names — those stay
   harness-only). **Default is unset/uncapped** — when a var is absent, the corresponding bound is
   `undefined` and that axis is not enforced (do NOT bake a `DEFAULT_MAX_*` production number). Thread the
   resolved `RunBudget` through pipeline state/input so it is available in the loop bodies and survives
   resume. Compute `elapsedMs` from the durable `state.startedAt` (`pipeline-state.ts:261`), NOT a fresh
   per-step `Date.now()` baseline, so the duration bound survives suspend/resume. A deployer derives and
   sets a ceiling from their own baseline trend — see the task doc's Risk 1 and the deployer guidance in
   `docs/deployment/observability-metrics-contract.md`.

2. Budget terminal reason in `run-outcome.ts`, exactly mirroring the `infra-error` treatment (its own
   const, part of `TerminalReason`, NOT added to `NON_ACCEPT_TERMINAL_REASONS`, branched in
   `classifyRunOutcome` so it is INCONCLUSIVE):

```ts
/** task.105 — budget kill: the run crossed its token/duration ceiling and halted cleanly. INCONCLUSIVE,
 *  a sibling of task.96 `infra-error` — NEVER a non-accept reason (a budget stop is environmental, not a
 *  quality verdict), so it must stay OUT of NON_ACCEPT_TERMINAL_REASONS and be branched before them. */
export const BUDGET_EXCEEDED_TERMINAL_REASON = 'budget-exceeded' as const;
```

   Add `budget-exceeded` to the `TerminalReason` union here and to the `terminalReason` z.enum in
   `pipeline-state.ts` (the two are asserted in sync by `run-outcome.spec.ts` — a one-sided edit fails a
   test). In `classifyRunOutcome`, branch it alongside `infra-error` into the inconclusive path (return
   `accepted:false` with the inconclusive flag/exit code, NOT a non-accept). Decide with the reviewer
   whether to reuse `infra-error`'s exact `RunOutcome` shape or add a distinct `budget-exceeded` label so
   the *cause* is legible in the runner's final line — recommend a distinct label, same inconclusive class.

3. Loop-body checkpoint wiring (both `develop-loop-body-step.ts` and `qa-loop-body-step.ts`), at the SAME
   checkpoint position as the existing cap check (before the agent call) but using the **non-interactive
   task.96 `infra-error` preserve-return shape — NOT the loop-cap `onHaltAt`/`suspendOnHalt` shape**:

```ts
// ── task.105 budget check — halt a runaway run before the next (expensive) agent call ──
// Only engages when a ceiling is set (budget.maxTokens / maxDurationMs defined); uncapped by default.
const usage = readRunTokenUsage(requestContext);
const elapsedMs = state.startedAt ? Date.now() - Date.parse(state.startedAt) : 0;
if (isRunOverBudget(usage, budget, elapsedMs)) {
  // Clean, NON-INTERACTIVE INCONCLUSIVE terminal — copy the task.96 `infra-error` preserve-RETURN
  // (plain setState + return), NOT the interactive suspendOnHalt path. No operator prompt, no suspend.
  await setState({
    ...resolved,
    terminalReason: BUDGET_EXCEEDED_TERMINAL_REASON,
    tokenUsage: usage,
    ...withStageEvent(resolved, /* stage label */, {
      detail: `budget-exceeded tokens=${usage.totalTokens}`,
      tokensTotal: usage.totalTokens,
    }),
  });
  return /* the same preserve-RETURN shape the task.96 `infra-error` terminal uses at this boundary */;
}
```

   **Conflict resolution — halt shape (explicit).** An earlier draft said "mirror the `MAX_ITER` /
   `MAX_QA_CYCLES` halt return exactly". That is WRONG for this terminal: those loop-cap HALTs go through
   `onHaltAt` → `suspendOnHalt` (`qa-loop-body-step.ts:497–568`), which is an **interactive suspend/resume**
   that waits for an operator continue/override/abort decision. A budget kill must be **non-interactive** —
   it copies task.96's `infra-error` preserve-return (a plain `setState`+return at the execute boundary;
   `qa-loop-body-step.harness.ts:601–650` confirms it is a preserve-RETURN, not a `bail`). Do NOT route the
   budget kill through `suspendOnHalt`.

   Notes:
   - Place the check at the SAME checkpoint as the `iterNum > MAX_ITER` / `cycleNum > MAX_QA_CYCLES`
     guard (before the agent), so no expensive call runs after the ceiling is crossed — but use the
     `infra-error` preserve-return terminal shape, not the loop-cap suspend shape.
   - Derive `elapsedMs` from durable `state.startedAt` (`pipeline-state.ts:261`), NOT a fresh per-step
     `Date.now()` baseline, so the duration bound survives suspend/resume.
   - Stamp `state.tokenUsage` on this terminal (like the other terminals) so the runner/report render the
     real spend at the kill point.
   - The whole block is inert when the ceiling is unset (`isRunOverBudget` returns `false` on undefined
     bounds) — the uncapped default path never calls `setState` here.

### Phase 2 — Metric emission contract + alert conditions

**Files to modify:**
- `docs/deployment/observability-metrics-contract.md` — the new portable, provider-neutral contract doc
  (the deliverable); linked from `docs/deployment/index.md`
- `src/mastra/pipeline/state/stage-events.ts` — confirm the signal source (`tokensTotal`); no schema
  change expected (reuse the existing field)
- `src/mastra/index.ts` — reference point for where the metric is emitted (wired in Phase 3)

**Exact changes:**

1. Define the metric contract as a stable spec. Reuse `RunTokenUsage` and the `stageEvents.tokensTotal`
   signal. Follow Prometheus naming conventions — document each of: metric name(s), TYPE (counter for
   cumulative tokens; gauge for a run's live total; histogram/summary for per-run duration), unit
   suffix, HELP text, and the label set (at minimum `service="syntact"`, work-item kind story|task,
   terminal outcome/reason, tier/model if available). Suggested shape (finalise names with the reviewer):

   - `syntact_pipeline_run_tokens_total` (counter, labels: `kind`, `outcome`) — cumulative tokens.
   - `syntact_pipeline_run_duration_seconds` (histogram, labels: `kind`, `outcome`) — wall-clock per run.
   - `syntact_pipeline_qa_cycles` (gauge/histogram, label: `kind`) — QA cycles per run (stuck-loop signal).
   - `syntact_pipeline_run_terminal_total` (counter, labels: `kind`, `reason`) — terminal reasons,
     including `budget-exceeded` / `infra-error` — the run-failure/inconclusive signal.

2. Specify the three alert conditions as scrapeable expressions (leave the exact thresholds to the
   deployer — the deployer derives and sets any ceiling/threshold from their own observed baseline; this
   task ships the mechanism uncapped-by-default plus the metrics contract, not a number):
   - **Run failure** — rate of terminal counters in the non-accept + inconclusive set exceeding a
     threshold (keys off `syntact_pipeline_run_terminal_total{reason=...}`).
   - **Stuck / oscillating QA loop** — `syntact_pipeline_qa_cycles` at/near `MAX_QA_CYCLES`, or repeated
     high-cycle runs (the {4,5,6} tail).
   - **Cost spike** — `syntact_pipeline_run_tokens_total` rate (or per-run gauge) crossing a ceiling
     relative to the trend baseline; the `budget-exceeded` terminal is itself a hard signal.

3. Document the contract as a versioned interface (name/labels/units) in
   `docs/deployment/observability-metrics-contract.md` so a deployer's scraping is decoupled from internal
   accounting changes — this is the provider-neutral interface any Prometheus-compatible backend consumes.
   Include deployer guidance for deriving a ceiling (`PIPELINE_MAX_TOKENS` / `PIPELINE_MAX_DURATION_MS`)
   from their own baseline trend.

### Phase 3 — Exporter/sink recommendation (ADR-note)

**Files to modify:**
- `docs/deployment/observability-metrics-contract.md` — a short ADR-note section recording the
  recommended exporter/sink approach
- `src/mastra/index.ts` — wire the minimal `/metrics` seam if trivially portable, else document the emit
  points for a deployer to wire

**Anchor point:** `src/mastra/index.ts:111–121` — the single `Observability` config
(`serviceName: 'syntact'`) with `MastraStorageExporter()` (→ DuckDB `observability` domain) and the
`MASTRA_PLATFORM_ACCESS_TOKEN`-gated `MastraPlatformExporter()`. `SensitiveDataFilter` is auto-applied;
`PinoLogger` (L103) emits structured logs to stdout.

**Recommendation to record (portable — no company/infra specifics):**
- **Recommended exposure: a Prometheus-text `/metrics` route** (e.g. on the existing REST surface), or
  documented emit points if a route is not trivially portable. This is the generic, provider-neutral
  contract; the specific scrape mechanism (direct scrape, static/annotation config, or a push path) is
  **deployer-owned** and not decided here.
- **Why not the existing exporters:** the DuckDB `MastraStorageExporter` is trace-oriented, not a
  Prometheus scrape target; the Platform exporter is Mastra Cloud, gated + optional. Neither is a drop-in
  metrics sink — hence the `/metrics` recommendation. Record this rationale in the ADR-note.
- **Deployer-owned (explicitly out of scope):** which scrape topology, whether structured logs flow to any
  particular log sink, and which dashboarding tool. The alert conditions (Phase 2) are provider-neutral
  metric/label expressions so any Prometheus-compatible backend can consume them.

**Deliverable:** a single recorded recommendation (ADR-note in
`docs/deployment/observability-metrics-contract.md`) + either the minimal `/metrics` seam wired in
`index.ts` or documented emit points for a deployer to wire. Do NOT stand up any monitoring/scrape infra
here (deployer-owned).

## Key Patterns and References

- **Zero-import predicate style:** `qa-loop-check.ts` header (must load under
  `node --experimental-strip-types --test`) — `isRunOverBudget` follows the same constraint in
  `usage-accounting.ts` (already `@mastra/core`-free).
- **INCONCLUSIVE terminal class + shape:** task.96 `infra-error` in `run-outcome.ts` (const L43,
  `classifyRunOutcome` L77) + the enum-sync contract with `pipeline-state.ts:78–95` — copy this exactly
  for `budget-exceeded`, INCLUDING its **non-interactive preserve-return shape** (plain `setState`+return
  at the execute boundary; `qa-loop-body-step.harness.ts:601–650`), NOT the interactive loop-cap
  `suspendOnHalt` shape.
- **Loop-cap checkpoint precedent (position only, NOT halt shape):** `MAX_ITER` (`develop-loop-check.ts:9`,
  checked ~L194 in the develop loop body) and `MAX_QA_CYCLES` (`qa-loop-check.ts:9`, checked ~L667 in the
  QA loop body). Use their checkpoint POSITION (before the agent call); do NOT use their interactive
  `onHaltAt`/`suspendOnHalt` return shape.
- **Harness ceiling precedent (env parse only):** `resolveBudget()` / `E2E_LIVE_MAX_TOKENS` /
  `E2E_LIVE_MAX_DURATION_MS` (`run-e2e-live.ts:162–163`) — reuse the parse pattern, NOT the names, and
  ship the production ceiling **unset by default** (no `DEFAULT_MAX_*` number).
- **Durable run-start timestamp:** `state.startedAt` (`src/mastra/pipeline/state/pipeline-state.ts:261`) —
  the duration bound baseline (survives resume).
- **Terminal spend stamp:** `state.tokenUsage = readRunTokenUsage(requestContext)`
  (`src/mastra/pipeline/steps/finalise-step.ts:342`, `src/mastra/pipeline/steps/commit-step.ts:248`,
  `qa-loop-body-step.ts:1817`).
- **Observability wiring:** `src/mastra/index.ts:111–121`; stage telemetry `stage-events.ts`
  (`withStageEvent`, `stageEventSchema.tokensTotal`) — ADR 0001: `stageEvents` is observability-only,
  NEVER read for control flow (so the budget check must read `requestContext`, not `stageEvents`).
- **Portable contract target:** `docs/deployment/observability-metrics-contract.md` — the provider-neutral
  metrics contract + exporter/sink ADR-note + deployer ceiling-derivation guidance (linked from
  `docs/deployment/index.md`).
- **Roadmap source:** `docs/production/production-roadmap.md` A9 (§"A9"), A10 (§"A10"), risk R4 — the
  requirements this task discharges.

## Testing Approach

- **Unit** (strip-types runner): `isRunOverBudget` truth table (under/at/over token; duration; unset
  bound; empty usage) and ceiling resolution (env override, malformed → default) in
  `usage-accounting.spec.ts`; the `budget-exceeded` INCONCLUSIVE classification + enum-sync assertion in
  `run-outcome.spec.ts` (mirror the existing `infra-error` test).
- **Harness** (loop-body level, stubbed agents/fixtures — follow the existing `*.harness.ts` pattern): a
  run whose running total crosses the ceiling halts to `budget-exceeded` (via the non-interactive
  preserve-return, NOT an interactive suspend) before the next agent call, stamps `state.tokenUsage`, and
  does not reach the loop cap; a suspend/resume round-trip preserves `state.startedAt` and the resolved
  budget. Also assert the uncapped-default path: with no ceiling env set, `isRunOverBudget` returns
  `false` and no `budget-exceeded` terminal fires.
- **Type-strip constraint:** any helper consumed by specs stays `@mastra/core`-free (extract pure
  helpers as done for `qa-loop-check.ts`).
- **Contract validation:** the metric-contract doc is self-consistent (names/labels/units) and the three
  alert conditions map to the documented metrics; the sink note records one decision + rationale.
- **Live validation is advisory / post-merge:** a single dogfood cycle can confirm the default ceiling
  does not kill a healthy run, but it is not a deterministic gate (a real budget kill needs a
  pathological run to reproduce).
