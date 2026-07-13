# Observability / Metrics Contract (deploy-time)

> **Audience:** whoever deploys syntact and wires its monitoring. This document is the **contract**
> between the portable syntact codebase and your infrastructure's observability stack. It defines a
> **provider-neutral token/cost metrics contract** (metric names, types, labels, units) plus three alert
> conditions, and records the **exporter/sink recommendation** as an ADR-note. It also documents the
> **in-run cost/duration budget** you can opt into to bound worst-case run cost. Everything here is
> **deploy-time config** — which scrape topology, which log sink, which dashboard, and what ceiling to set
> are your decisions. The repo bakes in no specific monitoring stack and no ceiling number.
>
> _This file is part of syntact's portable deployment-contract set (`index.md`, `deployment-contract.md`,
> `model-provider-contract.md`, `storage-state-contract.md`, this doc). It is self-contained and does not
> depend on the siblings. Owner: task.105 (roadmap Track A items **A9** cost/rate controls + **A10**
> observability metric contract; mitigates risk **R4** — unbounded inference/compute cost)._

## 1. What syntact already accounts for (the signal source)

syntact aggregates **per-run token usage** in the pipeline spine — every agent call folds its usage into a
running total held on the run's shared `requestContext`
(`src/mastra/pipeline/agents/usage-accounting.ts`, `RunTokenUsage { inputTokens, outputTokens,
totalTokens, calls, callsWithoutUsage }`; key `pipelineTokenUsage`). The total is:

- **stamped on `state.tokenUsage`** at every terminal (finalise / commit / a QA-loop or budget/​infra
  terminal) — the authoritative per-run spend snapshot;
- **echoed per stage** on the append-only `state.stageEvents[]` log
  (`src/mastra/pipeline/state/stage-events.ts`, `stageEventSchema.tokensTotal` = the running total at that
  stage boundary; `detail` carries `iter=N` / `gate=CONCERNS`, etc.). Per ADR 0001 `stageEvents` is
  **observability-only, never read for control flow**.

The run's **terminal outcome** is `state.terminalReason` (`agents/run-outcome.ts` — `completed`, the
`NON_ACCEPT_TERMINAL_REASONS` set, and the two INCONCLUSIVE classes `infra-error` + `budget-exceeded`) and
its **QA-loop cost** is `state.qaCycleCount` (bounded by `MAX_QA_CYCLES = 5`). These are the raw signals
the metric contract below names — **this contract is a spec over existing accounting, not new accounting.**

## 2. The provider-neutral metrics contract (A10)

A deployer's monitoring stack scrapes these **named, formatted** metrics. They follow Prometheus
[naming conventions](https://prometheus.io/docs/practices/naming/) (namespaced `syntact_`, base-unit
suffix, `_total` on counters) and are expressed as **Prometheus text exposition** so any
Prometheus-compatible backend can consume them. Treat this table as a **versioned interface** — the names,
label keys, and units are stable; internal accounting changes (the `RunTokenUsage` shape) must not ripple
into it.

| Metric | Type | Unit | Labels | Source signal |
|--------|------|------|--------|---------------|
| `syntact_pipeline_run_tokens_total` | counter | tokens | `kind`, `outcome` | `state.tokenUsage.totalTokens` at the terminal |
| `syntact_pipeline_run_duration_seconds` | histogram | seconds | `kind`, `outcome` | wall-clock from `state.startedAt` to the terminal |
| `syntact_pipeline_qa_cycles` | histogram | cycles | `kind` | `state.qaCycleCount` at the terminal |
| `syntact_pipeline_run_terminal_total` | counter | runs | `kind`, `reason` | `state.terminalReason` (one increment per finished run) |

**Label vocabulary (stable):**

- `kind` — the work item: `story` | `task`.
- `outcome` — coarse terminal class: `accepted` | `non-accepted` | `inconclusive` (derived from
  `classifyRunOutcome`: `accepted` ⇔ `completed`; `inconclusive` ⇔ `infra-error` / `budget-exceeded`;
  everything in `NON_ACCEPT_TERMINAL_REASONS` ⇒ `non-accepted`).
- `reason` — the exact `terminalReason` string: `completed` | `non-acceptance` | `concerns-unfixable` |
  `halt` | `abort` | `deny` | `infra-error` | `budget-exceeded`.
- `service="syntact"` — a constant resource label present on every series (matches the tracing
  `serviceName: 'syntact'` in `src/mastra/index.ts`).

**Exposition example** (illustrative `HELP`/`TYPE` + a sample series):

```
# HELP syntact_pipeline_run_tokens_total Cumulative model tokens spent by finished pipeline runs.
# TYPE syntact_pipeline_run_tokens_total counter
syntact_pipeline_run_tokens_total{service="syntact",kind="task",outcome="accepted"} 1.234567e+06
# HELP syntact_pipeline_run_terminal_total Finished runs by terminal reason.
# TYPE syntact_pipeline_run_terminal_total counter
syntact_pipeline_run_terminal_total{service="syntact",kind="story",reason="budget-exceeded"} 3
# HELP syntact_pipeline_qa_cycles QA-loop cycles per finished run (bounded by MAX_QA_CYCLES=5).
# TYPE syntact_pipeline_qa_cycles histogram
syntact_pipeline_qa_cycles_bucket{service="syntact",kind="story",le="5"} 42
```

> **Undercount caveat (carried from the accounting layer).** When a provider omits usage,
> `RunTokenUsage.callsWithoutUsage > 0` and the token total is a documented undercount. The token metrics
> inherit that caveat — treat them as a lower bound, not an exact billing figure.

## 3. Alert conditions (A10) — provider-neutral expressions

Expressed as scrapeable metric/label expressions any Prometheus-compatible backend can turn into alert
rules. **Thresholds are intentionally left to the deployer** — derive them from your own observed baseline
trend (see §5); the framework ships no number.

1. **Run failure** — the rate of non-accepting + inconclusive terminals is elevated:
   `sum(rate(syntact_pipeline_run_terminal_total{reason=~"non-acceptance|concerns-unfixable|halt|abort|deny|infra-error|budget-exceeded"}[<window>]))`
   over your chosen threshold. (Split `infra-error` / `budget-exceeded` out if you want inconclusive runs
   to page differently from substantive non-acceptances.)
2. **Stuck / oscillating QA loop** — runs are repeatedly reaching the high end of the cycle band
   (`MAX_QA_CYCLES = 5`): a rising
   `histogram_quantile(0.9, rate(syntact_pipeline_qa_cycles_bucket{kind="story"}[<window>]))`, or a
   sustained fraction of runs in the `le="4"|"5"` buckets (the observed `{4,5,6}` tail).
3. **Cost spike** — token spend rate crosses a ceiling relative to the trend baseline:
   `rate(syntact_pipeline_run_tokens_total[<window>])` over your derived threshold. The
   `syntact_pipeline_run_terminal_total{reason="budget-exceeded"}` counter is itself a **hard** cost signal
   — any increment means an opted-in ceiling was actually hit.

## 4. In-run cost/duration budget (A9) — opt-in, uncapped by default

Beyond the loop caps (`MAX_ITER=5` × `MAX_QA_CYCLES=5`, which bound *iterations*, not *cost*), syntact has
an **in-spine budget** that bounds worst-case run **cost** at loop checkpoints. It **ships unset
(uncapped)** — with neither var set, behaviour is exactly today's loop-cap-only behaviour. You opt in by
setting a ceiling:

| Env var | Required? | Meaning |
|---------|-----------|---------|
| `PIPELINE_MAX_TOKENS` | **Optional** | Per-run token ceiling. **Unset ⇒ uncapped.** A positive integer; malformed / non-positive values are treated as unset (never a `0` ceiling that would kill every run). |
| `PIPELINE_MAX_DURATION_MS` | **Optional** | Per-run wall-clock ceiling in ms, measured from `state.startedAt`. **Unset ⇒ uncapped.** Same parse discipline. |

**Semantics (what a set ceiling does):**

- The budget is resolved **once at run start** (`resolveRunBudget`, seeded into `state.runBudget` by
  `parse-repo-url-step`) so it is durable and survives suspend/resume.
- It is checked at the **develop-loop and QA-loop checkpoints** — the same position as the loop-cap
  checks, **before the next (expensive) agent call**. On breach the run degrades to a clean,
  **non-interactive** `budget-exceeded` terminal (a plain `setState`+return modelled on task.96's
  `infra-error`; **never** an interactive suspend/HALT waiting on an operator).
- `budget-exceeded` is **INCONCLUSIVE** — `accepted:false`, but deliberately **not** a
  `NON_ACCEPT_TERMINAL_REASONS` member, so a cost-guard stop never pollutes the accept-rate trend or trips
  the structural-regression detector. It is distinct from an accepted run and from a substantive QA
  non-acceptance.
- **Bound is at loop checkpoints only.** A single in-flight agent call still runs to its own timeout;
  intra-call wedge bounding is out of scope.

**Rollback:** raise or unset the env — no code deploy, no data migration.

## 5. Deployer guidance — deriving a ceiling

The framework ships **no** ceiling number because a healthy run's cost is workload- and model-dependent
(the story path's `qaCycleCount` already reaches `{4,5,6}` on the tail, and per-cycle token cost varies by
tier). Derive your own:

1. **Baseline.** Run uncapped (the default) for a representative period and scrape
   `syntact_pipeline_run_tokens_total` / `syntact_pipeline_run_duration_seconds`. Take a high percentile
   (e.g. p95/p99) of healthy **accepted** runs per `kind`.
2. **Add headroom.** Set `PIPELINE_MAX_TOKENS` / `PIPELINE_MAX_DURATION_MS` comfortably **above** that
   percentile (e.g. 1.5–2×) so legitimate high-cycle runs are not killed. The terminal is INCONCLUSIVE and
   re-runnable, so a wrongly-killed run is legible and recoverable rather than mis-scored — but a too-low
   ceiling still wastes work.
3. **Watch the signal.** Alert on `syntact_pipeline_run_terminal_total{reason="budget-exceeded"}`. A
   steady stream of budget kills means the ceiling is too low (raise it) **or** you have a genuine
   runaway-cost problem (investigate) — the metric distinguishes the two by whether kills correlate with a
   token/duration spike.
4. **Re-derive on change.** Changing model tiers or the workload mix shifts the baseline — re-derive.

## 6. ADR-note — exporter / sink recommendation (A10, Phase 3)

**Status:** Accepted (recommendation only — no infrastructure sink committed).
**Context:** the metrics in §2 need an exposure surface a Prometheus-compatible scraper can read.

**Decision — recommend a Prometheus-text `/metrics` route.** Expose the §2 metrics as a Prometheus text
exposition endpoint (e.g. `GET /metrics` on the runtime's HTTP surface). This is the generic,
provider-neutral contract; the concrete scrape mechanism (direct scrape, static/annotation config, or a
push-gateway path) and the concrete backend/store are **deployer-owned** and not decided here.

**Why not the existing exporters.** syntact's `Observability` config (`src/mastra/index.ts`) has two
exporters, neither a drop-in Prometheus scrape target:

- `MastraStorageExporter()` → the composite store's DuckDB `observability` domain. **Trace/span-oriented**,
  not a metrics endpoint — a scraper cannot read it as Prometheus text.
- `MastraPlatformExporter()` → Mastra Cloud, **gated on `MASTRA_PLATFORM_ACCESS_TOKEN`** and optional.
  Cloud-hosted, not a local scrape target.

Hence the `/metrics` recommendation rather than reusing either exporter.

**Emit points (for a deployer wiring the route).** A `/metrics` handler builds the §2 series from the
already-durable state — **no new accounting**:

- `syntact_pipeline_run_tokens_total` / `syntact_pipeline_run_duration_seconds` /
  `syntact_pipeline_qa_cycles` / `syntact_pipeline_run_terminal_total` ← `state.tokenUsage`,
  `state.startedAt`→terminal wall-clock, `state.qaCycleCount`, `state.terminalReason` at each finished run.
- Per-stage granularity (if wanted) ← the append-only `state.stageEvents[]`
  (`stageEventSchema.tokensTotal` + `detail`), via the pure helpers `stageTokenDeltas` / `stageDurations`
  in `state/stage-events.ts`.

**Scope decision (why the route is documented, not wired here).** The runtime today exposes the Mastra
server surface (`GET /api/agents` etc.) but no metrics registry; wiring a real `/metrics` route needs an
HTTP handler + a Prometheus client/registry, which is **not trivially portable** and would couple the
framework to one metrics library. Per the task's Phase 3 ("wire the minimal seam if trivially portable,
otherwise document the emit points"), this contract **documents the emit points and the recommendation**;
a deployer wires the route against their chosen client. This keeps the framework sink-agnostic (risk R4 /
Low-risk items 3–4).

**Deployer-owned (explicitly out of scope):** the scrape topology, whether structured logs and dashboards
flow to any particular stack, and the ceiling/threshold numbers (§4–5). The alert conditions (§3) are
provider-neutral so any Prometheus-compatible backend can consume them.

## 7. References

- `src/mastra/pipeline/agents/usage-accounting.ts` — `RunTokenUsage`, `readRunTokenUsage`, and the
  task.105 budget primitives (`RunBudget`, `isRunOverBudget`, `resolveRunBudget`, `elapsedSinceStart`).
- `src/mastra/pipeline/agents/run-outcome.ts` — `classifyRunOutcome`, `BUDGET_EXCEEDED_TERMINAL_REASON`,
  `INFRA_ERROR_TERMINAL_REASON`, `NON_ACCEPT_TERMINAL_REASONS`.
- `src/mastra/pipeline/state/stage-events.ts` — `stageEventSchema.tokensTotal`, `stageTokenDeltas`,
  `stageDurations`.
- `src/mastra/index.ts` — the `Observability` config (`MastraStorageExporter` / `MastraPlatformExporter`).
- `docs/production/production-roadmap.md` — Track A **A9** (cost/rate controls), **A10** (observability
  metric contract), risk **R4**.
- Sibling contracts: [`index.md`](index.md), [`deployment-contract.md`](deployment-contract.md),
  [`model-provider-contract.md`](model-provider-contract.md), `storage-state-contract.md`.
