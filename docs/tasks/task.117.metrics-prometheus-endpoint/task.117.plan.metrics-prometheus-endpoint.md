---
id: task.117.plan
title: "Implementation Plan: Wire a GET /metrics Prometheus endpoint"
type: plan
task-ref: task.117.metrics-prometheus-endpoint.md
---

# Implementation Plan: Wire a GET /metrics Prometheus endpoint

> Requirements and success criteria:
> [task.117.metrics-prometheus-endpoint.md](task.117.metrics-prometheus-endpoint.md)

## Overview

Five phases. A pure in-memory registry + hand-written exposition formatter (Phase 1) is fed by a terminal
hook composed into the pipeline factory's **existing** `onFinish`/`onError` pair (Phase 3), and served by an
unauthenticated `GET /metrics` route (Phase 4). Phase 2 repairs the missing `state.startedAt` writer the
duration metric depends on. Phase 5 corrects contract §6 to describe what was actually built.

The design constraint threaded through every phase: **`run-metrics.ts` must not import `@mastra/core`**, so
it stays unit-testable under `node --experimental-strip-types`. The Mastra-typed adapter lives in a separate
file, harness-tested. This mirrors the deliberate split already used by `run-outcome.ts` and
`usage-accounting.ts`.

---

## Phase-by-Phase Implementation Guide

### Phase 1: Pure registry + exposition formatter

**Files to create:**
- `src/mastra/pipeline/agents/run-metrics.ts` — registry + formatter. Sibling of `run-outcome.ts` /
  `usage-accounting.ts`, chosen because both are pure modules this one composes with.
- `src/mastra/pipeline/agents/run-metrics.spec.ts` — unit tests.

**Import rule (hard):** may import from `./run-outcome` (pure) and `./usage-accounting` (pure). May **not**
import `@mastra/core`, `zod`-dependent state modules, or any storage. Verify with:

```bash
grep -n "@mastra/core" src/mastra/pipeline/agents/run-metrics.ts   # must return nothing
npm test                                                            # must load under strip-types
```

**Shape:**

```ts
/** The §2 label vocabulary. Copied verbatim from the contract table — a versioned interface. */
export type MetricKind = 'story' | 'task';
export type MetricOutcome = 'accepted' | 'non-accepted' | 'inconclusive';

/** One finished run's observation. All four §2 metrics derive from this single record. */
export interface RunObservation {
  kind: MetricKind;
  outcome: MetricOutcome;
  reason: string;        // the exact terminalReason string
  totalTokens: number;
  // Histogram inputs are nullable: `null` = "no real signal, do not observe" (never a synthetic 0).
  // durationSeconds is null for a terminal reached before `startedAt` was stamped; qaCycles is null when the
  // run halted before QA (qaCycleCount === 0). recordRun increments the counters either way but skips the
  // histogram observation for a null — a fabricated 0 would pollute §3's histogram_quantile alerts and §5's
  // p95 derivation.
  durationSeconds: number | null;
  qaCycles: number | null;
}

/** §3's alerts reference le="4"/le="5"; the 6 bucket covers the observed {4,5,6} tail (§3). */
const QA_CYCLE_BUCKETS = [1, 2, 3, 4, 5, 6] as const;
/** Runs are minutes-scale; spread across the observed band with headroom past the 45min mark. */
const DURATION_BUCKETS = [30, 60, 120, 300, 600, 1200, 1800, 2700, 3600] as const;

export interface RunMetricsRegistry {
  recordRun(obs: RunObservation): void;
  render(): string;
  reset(): void;   // tests only — never called by production code
}

export function createRunMetricsRegistry(): RunMetricsRegistry;

/** Process-wide singleton the hook increments and the route renders. */
export const runMetrics: RunMetricsRegistry;
```

**Internal representation.** Key each series by its label-set. A `Map<string, number>` keyed by a
canonical serialised label string is sufficient and keeps cardinality obvious:

```ts
const seriesKey = (labels: Record<string, string>): string =>
  Object.entries(labels).map(([k, v]) => `${k}=${v}`).join(',');
```

Cardinality is bounded by construction. The **label-sets** are fixed: `kind` (2) × `outcome` (3) = 6 for
tokens and duration, `kind` (2) × `reason` (8) = 16 for terminals, `kind` (2) = 2 for qa-cycles. No unbounded
label values — do not introduce one (no `runId`, no work-item id, no branch name).

Mind the counter-vs-histogram distinction when reasoning about the *exposed series* count: a counter emits
one line per label-set, but a **histogram** emits `(bucket count + _sum + _count)` lines per label-set. So
`run_tokens_total` is 6 series and `run_terminal_total` is 16, but `run_duration_seconds` is 6 × (9 buckets +
`+Inf` + `_sum` + `_count`) ≈ 72 and `qa_cycles` ≈ 2 × 9 ≈ 18. Still a small fixed ceiling — the guarantee is
"no unbounded labels", not a specific line count.

**Exposition rules** (the wire format — get these exactly right):

1. `# HELP <name> <text>` then `# TYPE <name> <counter|histogram>`, once per metric, immediately before its
   series block.
2. One line per series: `name{label="value",...} <number>`.
3. `service="syntact"` on **every** series (§2's constant resource label).
4. Histograms emit, for each label-set:
   - `<name>_bucket{...,le="<b>"}` for each bucket, **cumulative** (each count includes all lower buckets),
   - `<name>_bucket{...,le="+Inf"}` equal to `_count`,
   - `<name>_sum{...}` and `<name>_count{...}`.
5. `le` is always the **last** label on bucket lines (Prometheus convention).
6. Trailing newline at end of output.

Reference target (from contract §2 — note the exponent form there is Go float formatting; plain integers
are conformant and are what we emit):

```
# HELP syntact_pipeline_run_tokens_total Cumulative model tokens spent by finished pipeline runs.
# TYPE syntact_pipeline_run_tokens_total counter
syntact_pipeline_run_tokens_total{service="syntact",kind="task",outcome="accepted"} 1234567
```

**Label escaping** — Prometheus requires `\`, `"` and newline escaped in label *values*:

```ts
const escapeLabelValue = (v: string): string =>
  v.replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/\n/g, '\\n');
```

Defensive: `reason` is enum-derived today, so nothing currently needs escaping. Implement and test it anyway
— it is three lines, and it stops a future non-enum label from silently emitting a corrupt scrape.

**Outcome derivation** — reuse, do not re-implement:

```ts
import { classifyRunOutcome } from './run-outcome';

export function toMetricOutcome(status: string, terminalReason: string | undefined): MetricOutcome {
  const o = classifyRunOutcome(status, terminalReason);
  if (o.inconclusive) return 'inconclusive';   // infra-error | budget-exceeded — check FIRST
  return o.accepted ? 'accepted' : 'non-accepted';
}
```

Order matters: `classifyRunOutcome` returns `accepted:false` **and** `inconclusive:true` for the two
inconclusive reasons, so testing `accepted` first would mislabel them `non-accepted` — exactly the
accept-rate pollution task.96 and task.105 each went out of their way to prevent.

---

### Phase 2: Durable run-start timestamp

**File to modify:** `src/mastra/pipeline/workspace/steps/parse-repo-url-step.ts`

Add one field to the **existing** `setState` (currently at `:44-58`), directly beside the `runBudget` seed —
the same site, for the same run-start durability reason task.105 chose it:

```ts
        // task.105 — capture the in-spine run budget ONCE at run start from env ...
        runBudget: resolveRunBudget(process.env),
        // task.117 — stamp the run-start anchor ONCE (the schema's documented contract). `??` preserves an
        // existing value because a top-of-spine cold re-entry (tree-missing → re-clone) re-executes this
        // step; an unconditional write would then reset the duration anchor — silently shortening both the
        // run_duration_seconds observation and the PIPELINE_MAX_DURATION_MS bound it feeds. (The run.resume()
        // path does NOT re-run this step — it re-enters at the suspended step, restoring startedAt from the
        // snapshot — so the guard is about replay, not resume.)
        startedAt: state.startedAt ?? new Date().toISOString(),
```

**Why here and not the first step.** `rematerializeGateStep` is first in the spine, but it is the re-entry
guard; `parse-repo-url-step` is the first step that establishes durable run-scoped state and already owns the
identical "capture once at run start" concern for `runBudget`. Putting the two together keeps one site to
reason about.

**On the `??` guard and the two re-entry axes** (do not conflate them — `resume-run.ts:81-83` spells this out):
- **Replay** (a fresh run re-entering at the top of the spine, e.g. after a tree-missing cold clone):
  `parse-repo-url-step` *does* re-execute. This is the case the `??` guard defends — without it, replay would
  re-stamp `startedAt` and break write-once.
- **Resume** (`run.resume()` after a durability/approval suspend): the `@mastra/core` engine re-enters at the
  *suspended* step and does **not** replay the spine, so `parse-repo-url-step` never re-runs; `startedAt` is
  restored from the snapshot. The guard is irrelevant to this path (and, as a corollary, the resume path
  cannot *repair* a snapshot that somehow lacks `startedAt` — acceptable, since a fresh run always stamps it).

**Tests** (`parse-repo-url-step.spec.ts`) — both legs:

```
✓ fresh run: state.startedAt is set to an ISO timestamp
✓ re-entry: an existing state.startedAt is preserved unchanged   ← the regression guard
```

Inject the clock rather than asserting on wall-clock time. If the existing spec has no clock seam, assert
shape (`Date.parse(...)` is finite) for the fresh leg and exact equality for the preserve leg — the preserve
leg is the one that actually matters.

**Verify the revival is real** (this is the §5.1 behavioural change; prove it rather than assume it):

```bash
# Before: NaN → bound never fires. After: a real elapsed value.
node --experimental-strip-types -e "
  const { elapsedSinceStart, isRunOverBudget } = await import('./src/mastra/pipeline/agents/usage-accounting.ts');
  console.log(elapsedSinceStart(undefined, Date.now()));           // NaN  (today's behaviour)
  console.log(elapsedSinceStart(new Date(Date.now()-5000).toISOString(), Date.now())); // ~5000
"
```

(Per the repo's shell constraint, run node via `./node_modules/.bin/` or a temp `.mts` file if the bare
`node -e` invocation trips the nvm wrapper.)

---

### Phase 3: Terminal-emit hook

**Files:**
- `src/mastra/pipeline/factory/metrics-hooks.ts` (new)
- `src/mastra/pipeline/factory/metrics-hooks.harness.ts` (new)
- `src/mastra/pipeline/factory/create-develop-pipeline.ts` (modify, ~2 lines)

**Structure — mirror `createCleanupHooks` (`workspace/cleanup.ts:141-162`) closely.** It is the house
pattern for exactly this seam; matching it makes the new hook reviewable at a glance:

```ts
export function createMetricsHooks(opts?: { registry?: RunMetricsRegistry; logger?: Logger; now?: () => number }) {
  const registry = opts?.registry ?? runMetrics;
  const logger = opts?.logger ?? noopLogger;
  const now = opts?.now ?? Date.now;

  const handle = async (info: {
    status: WorkflowRunStatus;
    state: Record<string, any>;
    workflowId?: string;
    requestContext?: { get: (k: string) => unknown };
  }) => {
    try {
      if (!isTerminalStatus(info.status)) return;   // suspended/waiting/paused/running → not a terminal
      const terminalReason = info.state?.terminalReason as string | undefined;

      // Tokens: requestContext is the source of truth (folded in by EVERY agent call). state.tokenUsage is
      // only written by commit-step + the two budget sites, so halt/abort/deny never populate it.
      // Mirrors cleanup.ts:203-205.
      const usage = info.requestContext
        ? readRunTokenUsage(info.requestContext)
        : (info.state?.tokenUsage as RunTokenUsage | undefined);

      const qaCycleCount = info.state?.qaCycleCount as number | undefined;
      registry.recordRun({
        kind: kindFrom(info.workflowId, info.state),
        outcome: toMetricOutcome(info.status, terminalReason),
        reason: terminalReason ?? 'completed',
        totalTokens: usage?.totalTokens ?? 0,
        // null (not 0) when the source signal is genuinely absent — recordRun then skips the histogram
        // observation. See durationSecondsFrom (returns null on absent startedAt) and the qaCycles guard.
        durationSeconds: durationSecondsFrom(info.state?.startedAt, now()),
        qaCycles: qaCycleCount && qaCycleCount > 0 ? qaCycleCount : null,   // 0/unset ⇒ ran no QA ⇒ do not observe
      });
    } catch (err) {
      // NFR8 — a lifecycle callback must never crash run teardown (same contract cleanupRun honours).
      logger.warn(`createMetricsHooks: recordRun failed — ${err instanceof Error ? err.message : String(err)}`);
    }
  };

  return {
    onFinish: (result: WorkflowFinishCallbackResult) => handle(result),
    onError: (errorInfo: WorkflowErrorCallbackInfo) => handle(errorInfo),
  };
}
```

**Gotcha A — filter non-terminal statuses.** `onFinish` also fires with `status='suspended'`; `cleanup.ts:37`
documents this and `cleanup.spec.ts:55` pins it (`['suspended', undefined, 'preserve']`). Recording a suspend
would increment `run_terminal_total` on **every** clarification gate — inflating counters and corrupting
`rate()`. `WorkflowRunStatus` spans
`'running'|'success'|'failed'|'tripwire'|'suspended'|'waiting'|'pending'|'canceled'|'bailed'|'paused'|'skipped'`.

Allowlist terminals rather than denylisting the in-flight ones — a future status addition then defaults to
"not recorded" (safe) instead of "recorded as a terminal" (corrupt):

```ts
const TERMINAL_STATUSES = new Set(['success', 'failed', 'bailed', 'tripwire', 'canceled']);
const isTerminalStatus = (s: string): boolean => TERMINAL_STATUSES.has(s);
```

**Gotcha B — `kind` from `workflowId`, not state.** `state.workItemKind`
(`work-item-extension.ts:223`) is written at **Phase 0** by the resolve steps, so a terminal in an earlier
workspace step (parse-repo-url / provision / bind-sandbox / resolve-credentials) leaves it unset.
`workflowId` is set by the factory itself (`create-develop-pipeline.ts:103-104,:137`) and is always present:

```ts
const kindFrom = (workflowId: string | undefined, state: Record<string, any>): MetricKind => {
  if (workflowId === 'develop-story-workflow') return 'story';
  if (workflowId === 'develop-task-workflow') return 'task';
  // Fallback idiom per pr-title.ts:43, for a hand-constructed info without a workflowId (tests).
  return (state?.workItemKind as MetricKind | undefined) ?? (state?.epicId ? 'story' : 'task');
};
```

**Confirm `workflowId` is actually on the payload** before relying on it — the type is at
`@mastra/core/dist/workflows/types.d.ts:304-331` (`WorkflowFinishCallbackResult`). If it turns out absent at
runtime, fall back to the `workItemKind ?? (epicId ? …)` idiom and note it in the implementation report.

**Duration:**

```ts
const durationSecondsFrom = (startedAt: string | undefined, nowMs: number): number | null => {
  const ms = elapsedSinceStart(startedAt, nowMs);   // reuse usage-accounting's tested helper — NaN-safe
  // null (NOT 0) when startedAt is absent/unparseable — the run terminated before parse-repo-url-step
  // stamped it (e.g. an infra-error in rematerializeGateStep). The hook passes this through to recordRun,
  // which skips the histogram observation. A 0 here would fabricate a sub-30s run and skew §5's p95.
  return Number.isFinite(ms) && ms >= 0 ? ms / 1000 : null;
};
```

Reuse `elapsedSinceStart` rather than re-deriving: it already encodes the NaN-on-absent-`startedAt`
discipline, and one tested definition of "elapsed" keeps the metric and the budget bound in agreement.
Returning `null` (rather than `0`) on the NaN branch is what lets `recordRun` distinguish "no observation" from
"a genuine zero-second run" — see the `RunObservation` doc-comment in Phase 1.

**Wiring** (`create-develop-pipeline.ts:112-123`) — additive, alongside the existing two:

```ts
  const cleanupHooks = createCleanupHooks();
  const reportHooks = createReportFinalisationHooks();
  const metricsHooks = createMetricsHooks();                  // task.117
  const onFinish = async (result: WorkflowFinishCallbackResult) => {
    console.log(`[pipeline] finished — status=${result.status}`);
    await metricsHooks.onFinish(result);                      // task.117 — before cleanup (see below)
    await reportHooks.onFinish(result);
    await cleanupHooks.onFinish(result);
  };
  // ...same insertion in onError
```

**Ordering rationale:** metrics run **first**. It reads `requestContext` + `state` only and mutates nothing,
so it cannot perturb the two existing consumers; and `cleanupHooks` tears down the working dir, so anything
after it risks observing a half-torn-down run. Update the block's existing comment (which currently explains
only the report↔cleanup ordering) to cover all three.

**Harness test** (`metrics-hooks.harness.ts`, run by `npm run harness` — `@mastra/core` will not load under
strip-types, per the repo's documented constraint):

```
✓ success terminal → run_terminal_total{kind,reason="completed"} == 1, outcome="accepted"
✓ bailed + terminalReason="halt" → outcome="non-accepted", reason="halt"
✓ bailed + terminalReason="budget-exceeded" → outcome="inconclusive"    ← the misclassification guard
✓ status="suspended" → registry unchanged                                ← the counter-inflation guard
✓ terminal with no state.startedAt → counters increment, run_duration_seconds _count stays 0  ← pre-stamp skip
✓ terminal with qaCycleCount=0 → run_terminal_total increments, qa_cycles _count stays 0       ← pre-QA skip
✓ tokens read from requestContext when state.tokenUsage is absent
✓ kind derives from workflowId for both pipelines when workItemKind is unset
✓ a throwing registry is swallowed + logged; handle() resolves          ← NFR8
```

Inject a fresh registry per test via `createMetricsHooks({ registry: createRunMetricsRegistry() })` — never
assert against the process-wide `runMetrics` singleton, which would make tests order-dependent.

---

### Phase 4: Route registration

**File to create:** `src/mastra/server/metrics-route.ts`

```ts
import { registerApiRoute } from '@mastra/core/server';
import { runMetrics } from '../pipeline/agents/run-metrics';

/** Prometheus text exposition content type (format version 0.0.4). */
const EXPOSITION_CONTENT_TYPE = 'text/plain; version=0.0.4; charset=utf-8';

export const metricsRoute = registerApiRoute('/metrics', {
  method: 'GET',
  // task.117 — DELIBERATE. `requiresAuth` defaults to TRUE (see @mastra/core/dist/server/index.d.ts), so
  // omitting this would inherit whatever auth the deployment configured and silently break scraping.
  // Prometheus scrape clients support only static bearer/basic auth — never the interactive/SSO flows
  // Mastra's auth providers (MastraAuthWorkos/MastraAuthOkta) exist for. Standard exporters (node-exporter,
  // kube-state-metrics) ship unauthenticated for this reason: network isolation is the control, applied by
  // the deployer via a NetworkPolicy ingress rule scoped to the scraper.
  // See docs/deployment/observability-metrics-contract.md §6.
  requiresAuth: false,
  handler: (c) => c.text(runMetrics.render(), 200, { 'Content-Type': EXPOSITION_CONTENT_TYPE }),
});
```

**File to modify:** `src/mastra/index.ts` — add the `server` key (there is none today):

```ts
import { metricsRoute } from './server/metrics-route';

export const mastra = new Mastra({
  // ...agents, workflows, scorers, storage, logger, observability, editor unchanged...
  // task.117 — GET /metrics serving the §2 metrics contract. Additive: `apiRoutes` is the only field
  // supplied, so every other server default is untouched.
  server: { apiRoutes: [metricsRoute] },
});
```

**Verify the mounted path — do not assume it.** Rebirth's scrape config and NetworkPolicy are wired against
whatever this returns, so confirm before writing §6:

```bash
npm run dev    # or: mastra dev
curl -i http://localhost:4111/metrics          # expect 200 + exposition, no credentials supplied
curl -i http://localhost:4111/api/metrics      # check whether custom routes mount under /api instead
curl -i http://localhost:4111/api/agents       # regression: existing server surface still responds
```

Record the **observed** path in contract §6 and in the final report. If it is not `/metrics`, that is not a
bug to fix — it is the fact to document (and to tell the deployer).

---

### Phase 5: Documentation

**File:** `docs/deployment/observability-metrics-contract.md`

Replace §6's final "**Scope decision (why the route is documented, not wired here)**" paragraph
(lines 177-183). **Keep** the §2 table's names/types/units/labels, the "Why not the existing exporters"
subsection, and the "Deployer-owned" paragraph — all still accurate.

**One in-table correction** (the interface stays frozen; only the descriptive column changes): the
`syntact_pipeline_run_tokens_total` row's **Source signal** column reads `state.tokenUsage.totalTokens at the
terminal`, but the hook reads `requestContext` first (folded in by every agent call) with `state.tokenUsage`
only as a fallback — because `state.tokenUsage` is never written on halt/abort/deny. Correct the Source-signal
cell to `requestContext (pipelineTokenUsage), state.tokenUsage fallback`, matching the implementation. This is
prose, not part of the versioned interface an external consumer binds to, so fixing it is in bounds (and
leaving it wrong would document a source the code deliberately does not use).

Replacement content for the scope-decision paragraph should state:

- **Status**: implemented in task.117 — the route is wired, not merely recommended.
- **Path**: the observed path from Phase 4.
- **Skipped observations**: a run terminating before `startedAt` is stamped is absent from
  `run_duration_seconds` (not recorded as `0`); a run halting before QA is absent from `qa_cycles`. Both still
  increment `run_terminal_total`. So a histogram's `_count` can legitimately trail `run_terminal_total` — that
  gap is by design, keeping §3's `histogram_quantile` alerts and §5's p95 free of synthetic zeros.
- **Auth**: `requiresAuth: false`, with the scrape-client rationale, and network isolation named as the
  intended control.
- **No dependency**: the exposition format is hand-written; the original objection was to coupling the
  framework to a metrics *library*, which a hand-written formatter avoids entirely. Say this plainly — a
  future reader deserves to know the ADR changed its mind and why, not to find a silently rewritten note.
- **Gating**: none — the route is always registered (unlike `MastraPlatformExporter`, which is env-gated).
  Nothing to configure to turn it on.
- **Counter-reset semantics**: in-memory, resets on process restart; normal Prometheus semantics, `rate()`
  handles it.
- **Process-locality constraint** (Risk 1) — the operationally load-bearing one:

  > **Metrics cover runs executed in the process that serves `/metrics`.** The registry is in-memory and
  > per-process. A run started through the server's workflow API increments counters this endpoint can see;
  > a run started by the CLI runner (`scripts/pipeline.ts`, which loads the Mastra instance in-process and
  > never starts the HTTP server) increments counters in a short-lived process with no `/metrics` surface,
  > and they are lost on exit. If your deployment triggers runs via CLI, this endpoint will report an empty
  > registry — that is the design, not a fault. Cross-process aggregation (e.g. a push gateway) is a
  > deployer-owned option and is not wired here.

- **Resumed-run duration caveat** (Risk 3), styled as a sibling of §2's existing "Undercount caveat":

  > **Resumed-run caveat.** `startedAt` is stamped once at run start and preserved across suspend/resume, so
  > a run halted for an operator decision and later resumed reports the **total** elapsed wall-clock —
  > including the wait — in `syntact_pipeline_run_duration_seconds`, and that same elapsed value feeds the
  > `PIPELINE_MAX_DURATION_MS` bound. Account for this when deriving a ceiling (§5) and when reading the
  > duration percentiles: a long-halted run can breach a duration ceiling on human wait time rather than
  > compute. Filter by `outcome` to separate accepted runs from halted ones.

- Note that §4's `PIPELINE_MAX_DURATION_MS` is **now genuinely enforced** (it previously could not fire), and
  cross-reference task.117.

**File:** `CHANGELOG.md` — `[Unreleased]`, Keep-a-Changelog headings:

```markdown
### Added
- `GET /metrics` Prometheus text exposition endpoint serving the four metrics specified in
  `docs/deployment/observability-metrics-contract.md` §2 (`syntact_pipeline_run_tokens_total`,
  `syntact_pipeline_run_duration_seconds`, `syntact_pipeline_qa_cycles`,
  `syntact_pipeline_run_terminal_total`). Unauthenticated by design — Prometheus scrape clients cannot
  perform interactive auth; network isolation is the intended control. No new dependency: the exposition
  format is hand-written. Metrics cover runs executed in the serving process. (task.117)

### Fixed
- `state.startedAt` is now written at run start. The state schema documented it as "written once at run
  start" but nothing wrote it, so `elapsedSinceStart` always returned `NaN`. (task.117)

### Changed
- **`PIPELINE_MAX_DURATION_MS` is now enforced.** It has never been able to fire (it depended on the
  unwritten `state.startedAt`). Deployments that already set this variable will begin seeing
  `budget-exceeded` terminals at a ceiling that previously had no effect — re-derive it against
  `docs/deployment/observability-metrics-contract.md` §5, or unset it to restore the uncapped default.
  (task.117)
```

**File:** `docs/production/production-roadmap.md` — two status touch-ups so the roadmap stops overstating what
task.105 delivered:
- **A10** (currently "✅ done (task.105) … the sink stays deployer-owned"): note the `/metrics` route is now
  *wired* in task.117, closing the Phase-3 scope decision that A10 had left as "documented, not wired".
- **R4** ("✅ mitigated (task.105) — A9 in-spine cost cap landed … opt-in via `PIPELINE_MAX_TOKENS`/
  `PIPELINE_MAX_DURATION_MS`") and the A9 status line it rests on: annotate that the
  `PIPELINE_MAX_DURATION_MS` half was **inert** (dead `state.startedAt`) until task.117 wrote the anchor —
  the token half worked, the duration half did not fire. Do not silently rewrite; state the correction so the
  history is legible.

**Registry:** add the task 117 row to `docs/tasks/task-registry.md` and bump **Next Available Task Number**
to 118. Scope the row to this task only — CI's `sync-registry --check` requires a committed
`task.{id}.*.md` for every row, so unrelated rows fail the build even when they pass locally.

---

## Key Patterns and References

| Concern | Follow | Why |
|---|---|---|
| Hook factory shape | `workspace/cleanup.ts:141` `createCleanupHooks` | the house pattern for this exact seam |
| Reading tokens at a terminal | `workspace/cleanup.ts:203-205` | `state.tokenUsage` is unset on halt/abort/deny |
| Non-terminal status filtering | `workspace/cleanup.ts:45-52` `classifyCleanup` | `onFinish` fires on suspend |
| Never crashing teardown | `cleanupRun` warn-and-continue (NFR8) | a lifecycle callback must not kill a run |
| Pure/strip-types-safe module | `run-outcome.ts`, `usage-accounting.ts` | `@mastra/core` won't load under strip-types |
| Capture-once-at-run-start | `parse-repo-url-step.ts:56` `runBudget` | identical durability concern |
| Outcome classification | `run-outcome.ts` `classifyRunOutcome` | single source of truth; don't re-derive |
| Kind fallback | `pr-title.ts:43` `workItemKind ?? (epicId ? …)` | documented idiom |

**Repo constraints that will bite otherwise:**

- `@mastra/core` does **not** load under `node --experimental-strip-types` → pure logic in `.spec.ts`-tested
  modules, Mastra-typed code in `.harness.ts`-tested ones (`npm run harness`).
- Bare `node -e` / `npx` can trip an nvm wrapper → use `./node_modules/.bin/<bin>` or a temp `.mts` run via
  `node --import tsx`.
- `format:check` is `biome format .` and is **not** PR-gating; `typecheck` + `lint` + `test` are.
- `sync-registry --check` needs the registry scoped to committed task docs.

---

## Testing Approach

| Level | File | Command | Covers |
|---|---|---|---|
| Unit | `agents/run-metrics.spec.ts` | `npm test` | formatter, buckets, escaping, cardinality, outcome mapping, null-input histogram skip |
| Unit | `workspace/steps/parse-repo-url-step.spec.ts` | `npm test` | `startedAt` stamp + preserve-on-re-entry |
| Harness | `factory/metrics-hooks.harness.ts` | `npm run harness` | terminal→series, suspend-ignored, token fallback, NFR8 |
| Manual | — | `mastra dev` + `curl` | mounted path, content type, no-auth, `/api/agents` regression |

**The three tests that matter most** — each guards a specific way this lands subtly wrong rather than
loudly broken:

1. **`suspended` records nothing.** Otherwise every clarification gate inflates `run_terminal_total` and
   every `rate()` alert in §3 silently lies.
2. **`budget-exceeded` → `outcome="inconclusive"`, not `"non-accepted"`.** Both task.96 and task.105 went out
   of their way to keep inconclusive terminals out of the accept-rate trend; mapping it wrong here
   reintroduces exactly the pollution they prevented, one layer up.
3. **`startedAt` preserved on re-entry.** Otherwise every resume resets the duration anchor, under-reporting
   the metric *and* weakening the budget bound — and it would look fine in any single-pass test.

**Assert metric names as literal strings** (`'syntact_pipeline_run_tokens_total'`, not a constant reference).
§2 is a versioned interface with an external consumer; a test that reads the same constant as the
implementation cannot catch a rename, which is precisely the failure mode that would break Rebirth's
dashboards without breaking a single build.
</content>
