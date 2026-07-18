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
| `syntact_pipeline_run_tokens_total` | counter | tokens | `kind`, `outcome` | `requestContext` (`pipelineTokenUsage`), `state.tokenUsage` fallback |
| `syntact_pipeline_run_duration_seconds` | histogram | seconds | `kind`, `outcome` | wall-clock from `state.startedAt` to the terminal |
| `syntact_pipeline_qa_cycles` | histogram | cycles | `kind` | `state.qaCycleCount` at the terminal |
| `syntact_pipeline_run_terminal_total` | counter | runs | `kind`, `reason` | `state.terminalReason` (one increment per finished run) |

**Operational metrics (task.125 — P1-8).** Added alongside the four run-terminal metrics above for live
operability (request rate, latency, error-rate, in-flight load, per-stage timing). Additive — the four
metrics above keep their exact names/labels/order, and these render *after* them, so an existing scrape parse
is byte-compatible.

| Metric | Type | Unit | Labels | Source signal |
|--------|------|------|--------|---------------|
| `syntact_pipeline_runs_in_flight` | gauge | runs | — | server-hosted runs currently executing (inc at `POST /runs` dispatch, dec when the run settles — `job-intake/submit-run.ts`) |
| `syntact_http_requests_total` | counter | requests | `method`, `route`, `status` | every request the Mastra server serves (`server/http-metrics-middleware.ts`) |
| `syntact_http_request_duration_seconds` | histogram | seconds | `method`, `route` | wall-clock latency of each served request |
| `syntact_pipeline_stage_duration_seconds` | histogram | seconds | `kind`, `stage` | per-stage wall-clock from `state.stageEvents` (task.73), folded at the terminal |

**Label vocabulary (stable):**

- `kind` — the work item: `story` | `task`.
- `outcome` — coarse terminal class: `accepted` | `non-accepted` | `inconclusive` (derived from
  `classifyRunOutcome`: `accepted` ⇔ `completed`; `inconclusive` ⇔ `infra-error` / `budget-exceeded`;
  everything in `NON_ACCEPT_TERMINAL_REASONS` ⇒ `non-accepted`).
- `reason` — the exact `terminalReason` string: `completed` | `non-acceptance` | `concerns-unfixable` |
  `halt` | `abort` | `deny` | `infra-error` | `budget-exceeded`.
- `method` — HTTP method (`GET` | `POST` | …).
- `route` — the matched route **pattern**, never the concrete URL (`/runs/:id`, not `/runs/abc-123`), so
  cardinality stays bounded; an unmatched request collapses to the single `unmatched` bucket.
- `status` — numeric HTTP status as a string (`"200"`, `"500"`); `status=~"5.."` selects the error class,
  so **error-rate is derived from `syntact_http_requests_total`** (no separate pre-computed error metric).
- `stage` — the pipeline stage label from `state.stageEvents` (`create-branch`, `develop`, `qa`, …).
- `service="syntact"` — a constant resource label present on every series (matches the tracing
  `serviceName: 'syntact'` in `src/mastra/index.ts`).

> **In-flight gauge is server-scoped.** It counts runs executing **in the long-lived server process** (the
> one that serves `/metrics`). CLI runs (`npm run pipeline`) execute out-of-process and are intentionally not
> counted — see §6. The gauge is leak-free by construction (symmetric inc/dec around the background run, with
> a clamp at 0), so a sustained non-zero floor is a real stuck-run signal, not drift.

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
# HELP syntact_pipeline_runs_in_flight Pipeline runs currently executing in this server process. …
# TYPE syntact_pipeline_runs_in_flight gauge
syntact_pipeline_runs_in_flight{service="syntact"} 2
# HELP syntact_http_requests_total HTTP requests served by the Mastra server, by method/route/status …
# TYPE syntact_http_requests_total counter
syntact_http_requests_total{service="syntact",method="POST",route="/runs",status="202"} 17
syntact_http_requests_total{service="syntact",method="GET",route="/metrics",status="200"} 8640
# HELP syntact_http_request_duration_seconds HTTP request latency in seconds, by method/route.
# TYPE syntact_http_request_duration_seconds histogram
syntact_http_request_duration_seconds_bucket{service="syntact",method="POST",route="/runs",le="0.5"} 15
# HELP syntact_pipeline_stage_duration_seconds Per-stage wall-clock duration of finished pipeline runs …
# TYPE syntact_pipeline_stage_duration_seconds histogram
syntact_pipeline_stage_duration_seconds_bucket{service="syntact",kind="task",stage="develop",le="300"} 9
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
4. **HTTP error-rate** (task.125) — the 5xx share of served requests is elevated:
   `sum(rate(syntact_http_requests_total{status=~"5.."}[<window>])) / sum(rate(syntact_http_requests_total[<window>]))`
   over your chosen fraction (e.g. `> 0.05`). Scope with `route="/runs"` to page on the job-intake surface
   specifically.
5. **HTTP latency (p90)** (task.125) — request latency is climbing:
   `histogram_quantile(0.9, sum by (le,route) (rate(syntact_http_request_duration_seconds_bucket[<window>])))`
   over your derived seconds threshold.
6. **Stuck in-flight load** (task.125) — runs are not draining (a wedged or leaking server):
   `min_over_time(syntact_pipeline_runs_in_flight[<window>]) > <N>` — a sustained non-zero floor over a
   window longer than a healthy run's wall-clock means runs are not reaching a terminal. (The gauge is
   leak-free, so this is a genuine stuck-run signal, not accounting drift.)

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
- Per-stage granularity ← the append-only `state.stageEvents[]` (`stageEventSchema.tokensTotal` + `detail`),
  via the pure helpers `stageTokenDeltas` / `stageDurations` in `state/stage-events.ts`. **Now wired
  (task.125)** as `syntact_pipeline_stage_duration_seconds{kind,stage}`, folded at the terminal by
  `factory/metrics-hooks.ts`.

**Route wired (task.117 — supersedes the earlier "documented, not wired" scope decision).** The Phase-3
decision above originally deferred wiring, reasoning that a real `/metrics` route needs a Prometheus
*client/registry* that would couple the framework to one metrics library. task.117 revisited that premise:
the objection is sound about a *library*, but does not transfer to the *route* — the text exposition format
is a stable, trivially hand-writable wire format (§2 carries a worked example). So the route is now wired
with a hand-written formatter and **no new dependency**, which dissolves the coupling objection rather than
conceding it. The ADR changed its mind, and this note records why.

- **Path**: `GET /metrics` (root, not under `/api` — Mastra reserves the `/api` prefix for its built-in
  routes and mounts custom `apiRoutes` at their literal path). Wire your scrape config and NetworkPolicy
  ingress against `/metrics`.
- **Auth**: `requiresAuth: false`, set explicitly. `requiresAuth` defaults to `true`, so *omitting* it would
  inherit whatever auth the deployment configured and silently break scraping — Prometheus scrape clients
  support only static bearer/basic auth, never the interactive/SSO flows Mastra's auth providers exist for.
  **Network isolation is the intended control** (a NetworkPolicy ingress rule scoped to the scraper), exactly
  as every standard exporter (node-exporter, kube-state-metrics) ships unauthenticated.
- **No dependency**: the exposition is hand-written (`src/mastra/pipeline/agents/run-metrics.ts`, a pure
  `@mastra/core`-free module); `package.json` is untouched.
- **Gating**: none. The route is always registered (unlike `MastraPlatformExporter`, which is env-gated) —
  nothing to configure to turn it on.
- **Counter-reset semantics**: the registry is in-memory and resets on process restart. This is normal
  Prometheus counter behaviour — `rate()` handles resets natively; it is not data loss.
- **Skipped observations (why a histogram `_count` can trail `run_terminal_total`).** A run terminating
  before `state.startedAt` is stamped (e.g. an `infra-error` in an early workspace step) is **absent** from
  `syntact_pipeline_run_duration_seconds` — it is *not* recorded as a `0`. Likewise a run that halts before
  the QA loop (`qaCycleCount = 0`) is absent from `syntact_pipeline_qa_cycles`. Both still increment
  `syntact_pipeline_run_terminal_total`. So a histogram's `_count` legitimately trailing the terminal counter
  is **by design** — it keeps §3's `histogram_quantile` alerts and §5's p95 derivation free of synthetic
  zeros. An absent observation is honest; a fabricated `0` is a lie.

> **Process-locality constraint (the operationally load-bearing one).** Metrics cover runs executed in the
> process that serves `/metrics`. The registry is in-memory and per-process. A run started through the
> server's workflow API increments counters this endpoint can see; a run started by the CLI runner
> (`scripts/pipeline.ts`, which loads the Mastra instance in-process and never starts the HTTP server)
> increments counters in a short-lived process with no `/metrics` surface, and they are lost on exit. **If
> your deployment triggers runs via CLI, this endpoint will report an empty registry — that is the design,
> not a fault.** Cross-process aggregation (e.g. a push gateway) is a deployer-owned option and is not wired
> here.

**CLI-run durability — resolution (task.125, P2-14).** The blind spot above was flagged as a durability gap.
The resolution is a **routing decision, not a new subsystem**: staging deployments trigger runs through the
**server** job-intake surface (`POST /api/runs`, task.122), so every staged run executes *in the long-lived
`/metrics` process* and is fully visible — request/latency/error-rate, the in-flight gauge, per-stage timing,
and the four §2 terminals. This is the lowest-cost path and is now the documented staging trigger (see
`docs/runbooks/trigger-develop-pipeline.md`).

CLI runs (`npm run pipeline`) stay **intentionally out of the `/metrics` surface**: they are a local/dev and
one-shot-harness path, execute out-of-process, and would need a cross-process sink to aggregate. The two
alternatives — a **Prometheus push-gateway** (CLI runs push on exit) and a **persisted registry** (shared
durable counter store) — were considered and **deliberately not built**: both add infrastructure and a new
failure surface to make an ephemeral, non-staging path observable, for no operational benefit over "run
staging through the server". A deployer who genuinely needs CLI-run metrics can wire a push-gateway
(deployer-owned, unchanged from the note above); the framework does not ship one. The in-flight gauge is
server-scoped for the same reason (§2).

> **Resumed-run caveat** (a sibling of the "Undercount caveat" in §2). `state.startedAt` is stamped once at
> run start and preserved across suspend/resume, so a run halted for an operator decision and later resumed
> reports the **total** elapsed wall-clock — including the wait — in
> `syntact_pipeline_run_duration_seconds`, and that same elapsed value feeds the `PIPELINE_MAX_DURATION_MS`
> bound (§4). Account for this when deriving a ceiling (§5) and reading the duration percentiles: a
> long-halted run can breach a duration ceiling on human wait time rather than compute. Filter by `outcome`
> to separate accepted runs from halted ones.

Note that §4's `PIPELINE_MAX_DURATION_MS` control is **now genuinely enforced** — it depended on
`state.startedAt`, which was declared but never written until task.117 (so the duration ceiling could never
fire, whatever a deployer set). See task.117 and this repo's `CHANGELOG.md` (`Changed`).

**Deployer-owned (explicitly out of scope):** the scrape topology, whether structured logs and dashboards
flow to any particular stack, and the ceiling/threshold numbers (§4–5). The alert conditions (§3) are
provider-neutral so any Prometheus-compatible backend can consume them.

## 6a. Run correlation — log → trace → metric (task.124, roadmap P1-6/P1-7)

The three planes in §1 (logs, traces, metrics) are now **correlatable by `runId`**, so an operator can
pivot a single run across all three during a live-staging investigation.

**Logs — format + `runId` (P1-6).** The stdout log format is config-driven via `src/mastra/logging.ts`
(`resolveLoggerOptions`, wired at `src/mastra/index.ts`):

- `LOG_FORMAT=json` (or `NODE_ENV=production`) → newline-delimited JSON to stdout (aggregator-friendly);
  unset ⇒ `pretty` (the human-readable dev default, byte-for-byte unchanged). `LOG_FORMAT=pretty` forces
  pretty even in prod (the documented rollback). `LOG_LEVEL` (default `info`) sets the pino level.
- The **run-boundary terminal line** (`[pipeline] finished — status=…` / `[pipeline] error — status=…`,
  emitted from the factory `onFinish`/`onError`) is written through a `runId`-bound child logger
  (`bindRunLogger`), so it carries `"runId":"<id>"` in JSON mode — greppable per run.
- **Scope caveat**: broad `runId` propagation across every `mastra.getLogger()` call site is a documented
  follow-up. Today the run boundary carries `runId`; steps that fetch the root logger do not yet. The
  binding seam (`bindRunLogger`) is reusable by any step that wants to opt in.
- **Security**: the `Observability` `SensitiveDataFilter` redacts **trace/span attributes only — NOT Pino
  log lines**. Shipping JSON logs to a sink widens the exposure of any secret placed in a log message.
  syntact introduces no new secret-bearing log lines; **sink-side redaction is the operator's
  responsibility**. A Pino redaction serializer is a future task if a concrete leak surface is found.

**Traces — supported query path (P1-7).** Two supported ways to read a run's traces by `runId`:

1. **Headless (recommended default): `npm run trace-by-run -- <runId> [--json]`** — reads the composite
   store's `observability` domain (DuckDB `local`, or the Postgres backend) via the pure
   `queryRunTraces` helper (`src/mastra/evals/trace-query.ts`), using the observability schema's
   first-class `runId` filter. No hosted UI required.
2. **Hosted (optional): Mastra Cloud** — set `MASTRA_PLATFORM_ACCESS_TOKEN` to enable
   `MastraPlatformExporter` and use the Cloud trace UI. Off by default; Cloud is a paid/optional
   dependency, hence the local helper is the documented staging default.

**Metrics — per-run contribution.** `/metrics` is intentionally **not** labelled by `runId` (cardinality —
see §2/§6). The pivot from a run to its metric contribution is via logs+traces (this section), not a
per-run metric label. Read the aggregate series (`syntact_pipeline_run_*`) for the run's outcome bucket.

**The pivot, end to end:** grep a JSON log line's `runId` → `npm run trace-by-run -- <runId>` for its
spans → read `/metrics` for its outcome's contribution. Worked runbook:
[docs/runbooks/troubleshoot-run-by-runid.md](../runbooks/troubleshoot-run-by-runid.md).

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
