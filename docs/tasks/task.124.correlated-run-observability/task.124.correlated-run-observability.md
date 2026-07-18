---
id: task.124
title: "Correlated run observability — runId log stamping, JSON logs, trace-query path"
type: task
description: "Stamp the Mastra runId on every log line, emit structured JSON logs with a shipping sink, and document a supported trace-query path, so an operator can pivot log → trace → metric for a single pipeline run."
tags: [observability, logging, tracing, correlation, deployment, staging-readiness, p1]
category: infrastructure
status: accepted
priority: High
created: 2026-07-17
updated: 2026-07-17
completed_date: 2026-07-17
pr_number: 468
assignee: TBD
estimated_effort_hours: 16
github_issue: 455
---

# Technical Task: Correlated run observability

**Status:** Accepted

**Started:** 2026-07-17 · **Accepted:** 2026-07-17

## Definition of Done — PASSED ✅

All DoD criteria verified (QA gate PASS 92/100, 2 cycles). Success criteria all met (Phase 3 proven functional against the real DuckDB store via CLI integration re-smoke); full suite 1907/1909; +24 unit tests; Security PASS (redaction caveat documented); Compliance N/A; docs complete. Detailed evidence: [`task.124.dod.1.correlated-run-observability.md`](./task.124.dod.1.correlated-run-observability.md). PR [#468](https://github.com/Gamaroff/syntact/pull/468).

**Review**: ✅ All review recommendations from `task.124.review.1.correlated-run-observability.md` implemented 2026-07-17

**GitHub Issue**: [#455](https://github.com/Gamaroff/syntact/issues/455)

**Source:** Staging-readiness assessment 2026-07-17 (gaps **P1-6, P1-7**).

---

## 1. Overview

The three observability planes exist but are **not correlated**. Logs are `PinoLogger` at `info`,
**pretty-printed to stdout** (`src/mastra/index.ts:122`; prettyPrint is Pino's implicit default — not set explicitly, so Phase 2 adds explicit format config rather than flipping an existing flag), with **no `runId`/`traceId` on any log line**. Traces
flow to the DuckDB `observability` domain via `MastraStorageExporter` but have **no supported production query
path** (Mastra Studio is the dev server; Mastra Cloud is optional + off). Metrics are per-run terminal counters
with no `runId` label (deliberately, for cardinality). The consequence: an operator **cannot pivot from a log
line → its trace → its metric contribution for one run** — the single biggest operational gap for troubleshooting
a live staging run.

This task makes runs correlatable: stamp `runId` on every log line, emit **structured JSON logs** (not
pretty-print) with a shipping sink, and document a supported way to query the DuckDB traces (or make Mastra
Cloud the documented staging default).

**Key deliverables:**
1. `runId` (and where available `traceId`) stamped on log lines emitted during a run.
2. Structured JSON log output (config-driven: pretty for dev, JSON for prod) with a documented shipping sink.
3. A documented, supported trace-inspection path for the DuckDB `observability` store (or Mastra Cloud as the staging default).

**Expected outcome:** given a `runId`, an operator can find its log lines, its trace, and its metric
contribution.

## 2. Motivation

**Current problems:**
- No run correlation on logs → cannot trace one run through stdout.
- Pretty-printed stdout logs are hard to aggregate/parse in k8s (Loki/ELK/CloudWatch).
- DuckDB traces have no operator-facing query surface on a headless box.

**Benefits:**
- Cross-plane troubleshooting (log → trace → metric) becomes possible on a live server.
- JSON logs slot into standard aggregation; a `runId` field makes runs greppable.
- Removes the "can't debug a broken staging run" operational blocker.

## 3. Technical Background

**Current:** `new PinoLogger({ name: 'Mastra', level: 'info' })` (prettyPrint default true) → stdout. Log calls
via `mastra.getLogger()` / `ctx.logger`. `runId` threads through the pipeline (~44 refs; used as a ledger dedupe
key, printed by the CLI runner). Observability config in `index.ts` → `MastraStorageExporter` (DuckDB) +
optional `MastraPlatformExporter` (Mastra Cloud).

**Target:** a logging setup that (a) binds `runId` into the log context for lines emitted within a run (child
logger / context propagation), (b) selects JSON vs pretty by env (`NODE_ENV`/`LOG_FORMAT`), and (c) a documented
trace-query path — either a small read helper/CLI over the DuckDB `observability` store or a recommendation to
enable Mastra Cloud in staging, recorded in the observability contract + a runbook.

## 4. Scope

**In scope:**
- ✅ `runId` on log lines emitted during a run (child-logger/context propagation at the run boundary).
- ✅ Config-driven structured JSON logging + documented stdout→sink shipping.
- ✅ A documented, supported trace-inspection path (DuckDB read helper or Mastra Cloud staging default).
- ✅ **Secret hygiene for JSON logs**: the `Observability` `SensitiveDataFilter` (`src/mastra/index.ts:130`, `sensitiveDataFilter` default) redacts **trace/span attributes only — it does NOT touch Pino log lines**. Shipping structured logs to an aggregator therefore widens the blast radius of any `CRED_*` token / API key that reaches a log message. This task must NOT introduce new secret-bearing log lines, and the runbook must state that operators are responsible for redaction at the sink. (Scope note only — building a Pino redaction serializer is a follow-up if a leak surface is found.)

**Out of scope:**
- ❌ Standing up Loki/ELK/CloudWatch (deployer).
- ❌ Adding `runId` as a `/metrics` label (cardinality — the pivot is via logs+traces, not metric labels).
- ❌ Building a full trace UI (document the path; a minimal read helper is enough).

## 5. Breaking Changes

**Log format default may change for production** (`NODE_ENV=production` → JSON). Dev stays pretty. Anything
parsing the current pretty stdout would need to consume JSON — but there is no such consumer today (logs go to a
terminal). Documented in the runbook.

## 6. Implementation Plan

> Detailed implementation guide: [task.124.plan.correlated-run-observability.md](task.124.plan.correlated-run-observability.md)

**Phase 1 — runId log correlation (Risk: Medium)**
- [x] Propagate `runId` into the logger context for lines emitted within a run (child logger at the run entry / a context field), so log lines carry it. — `bindRunLogger` seam (`src/mastra/logging.ts`) wired at the factory `onFinish`/`onError` run boundary; terminal line carries `runId`. Broad per-call-site propagation documented as a follow-up (contract §6a).

**Phase 2 — Structured JSON logs + sink (Risk: Low)**
- [x] Make the log format config-driven (`LOG_FORMAT`/`NODE_ENV`): JSON in prod, pretty in dev. Document the stdout→aggregator shipping. — `resolveLoggerOptions` (`src/mastra/logging.ts`) wired at `src/mastra/index.ts`; sink shipping documented in the runbook + `.env.example`.

**Phase 3 — Trace-query path (Risk: Medium)**
- [x] Provide a supported way to read the DuckDB `observability` traces by `runId` (a small read helper/CLI), OR document Mastra Cloud as the staging default; record in the observability contract + a runbook. — `queryRunTraces` (`src/mastra/evals/trace-query.ts`) + `npm run trace-by-run` CLI (uses the observability schema's first-class `runId` filter); Mastra Cloud documented as the optional hosted alternative.

**Phase 4 — Docs (Risk: Low)**
- [x] Runbook: "troubleshoot a run by runId" (logs → trace → metric); update the observability contract. — `docs/runbooks/troubleshoot-run-by-runid.md`; observability contract §6a; CHANGELOG.

## 7. Files Summary

**Added:**
- `src/mastra/logging.ts` — pure format-selection (`resolveLoggerOptions`/`resolveLogFormat`/`resolveLogLevel`) + `runId` child-logger seam (`bindRunLogger`). `@mastra/*`-free (strip-safe).
- `src/mastra/logging.spec.ts` — co-located unit tests (13).
- `src/mastra/evals/trace-query.ts` — pure `queryRunTraces` by-`runId` trace filter (tolerant reader).
- `src/mastra/evals/trace-query.spec.ts` — co-located unit tests (7).
- `scripts/trace-by-run.ts` — CLI wiring `queryRunTraces` to the runtime composite store.
- `docs/runbooks/troubleshoot-run-by-runid.md` — the log→trace→metric pivot runbook.

**Modified:**
- `src/mastra/index.ts` — logger construction now spreads `resolveLoggerOptions()` (config-driven format/level).
- `src/mastra/pipeline/factory/create-develop-pipeline.ts` — `onFinish`/`onError` emit the terminal line through a `runId`-bound child logger (was bare `console.log`).
- `.env.example` — `LOG_FORMAT` / `LOG_LEVEL` section + trace-query note.
- `docs/deployment/observability-metrics-contract.md` — new §6a (run correlation).
- `package.json` — `trace-by-run` script.
- `CHANGELOG.md` — Unreleased/Added entry.

**Tests:** co-located specs for the format-selection + runId-context helper (`logging.spec.ts`) and the trace-query helper (`trace-query.spec.ts`).

## 8. Testing Strategy

- **Unit:** format selection (JSON vs pretty) by env; the runId-context helper stamps the field.
- **Integration:** run the file:// e2e harness; assert emitted log lines carry the `runId`; the trace helper resolves a run's spans by id.
- **Manual:** confirm a JSON log line + a trace + a metric can be tied to one `runId`.

## 9. Success Criteria

**Functional:**
- [x] Log lines emitted within a run include the `runId`. — run-boundary terminal line carries `runId` (verified: JSON smoke printed `"runId":"run-42"`).
- [x] `LOG_FORMAT=json` (or `NODE_ENV=production`) emits parseable JSON; dev stays pretty. — verified via runtime smoke (pretty when unset; single JSON line under `LOG_FORMAT=json`).
- [x] A documented path returns a run's traces by `runId`. — `npm run trace-by-run -- <runId>` (uses the observability `runId` filter); documented in the runbook + contract §6a.

**Quality:**
- [x] `npm run typecheck`/`lint`/`test` green; no perf regression from logging changes. — typecheck clean; `biome lint` exit 0; full suite 1905/1907 pass (2 pre-existing skips, 0 fail). Format selection is a single boot-time boolean; child-logger binding is a no-op when runId absent — no hot-path regression.
- [x] No new secret-bearing log lines introduced; runbook states sink-side redaction is the operator's responsibility (Pino `SensitiveDataFilter` does not cover log lines). — the only new field bound is `runId`; runbook + contract §6a + `.env.example` all carry the redaction caveat.

**Migration/Docs:**
- [x] Troubleshooting runbook + observability contract updated; `.env.example` documents `LOG_FORMAT`. — `docs/runbooks/troubleshoot-run-by-runid.md`, contract §6a, `.env.example` `LOG_FORMAT`/`LOG_LEVEL`, CHANGELOG.

## 10. Risk Assessment

**MEDIUM — runId context propagation across async agent calls is incomplete.** Mitigation: bind at the run boundary via a child logger / Mastra request context; assert in the e2e harness that lines carry it.

**MEDIUM — no queryable trace path ships with Mastra for DuckDB.** Mitigation: a minimal read helper over the DuckDB store, or adopt Mastra Cloud as the staging default (document the trade-off).

**MEDIUM — JSON logs shipped to an aggregator widen secret exposure.** The `SensitiveDataFilter` covers traces/spans, not Pino log lines. Mitigation: introduce no new secret-bearing log lines in this task; document sink-side redaction as the operator's responsibility in the runbook; add a Pino redaction serializer only if a concrete leak surface is found (out of scope here).

**LOW — JSON logs lose human readability in dev.** Mitigation: pretty stays the dev default; JSON only in prod.

## 11. Rollback Plan

**Immediate (<1h):** set `LOG_FORMAT=pretty` (or unset the correlation flag) → current logging restored. **Trigger:** log-volume/perf issues, malformed JSON.
**Partial:** keep JSON logs but revert the trace helper if it misbehaves.
**Forward fix:** tune the context propagation rather than reverting correlation.

## QA Testing Results

**QA Status**: PASS · **Quality Score**: 92/100 · **Gate Decision**: PASS (cycle 2)
**QA Engineer**: QA Engineer · **Testing Date**: 2026-07-17

- **Full Report**: [task.124.qa.1.correlated-run-observability.md](./task.124.qa.1.correlated-run-observability.md)
- **Gate File**: [task.124.gate.1.correlated-run-observability.yml](./task.124.gate.1.correlated-run-observability.yml)

Cycle 1 gate FAIL (4 issues: trace-query non-functional against the real store + a LOG_LEVEL boot-crash risk) → qa-fix cycle 1 resolved all 4 → cycle 2 PASS. NFR: Security PASS, Performance PASS, Reliability PASS, Maintainability PASS. Verified via typecheck/lint/24 unit tests/full suite (1907/1909) + a CLI integration re-smoke against the real DuckDB store + adversarial re-review against installed `@mastra` sources.

---

## 12. Implementation Record

**Completion Date:** 2026-07-17
**Status:** Ready for Review

**Implementation summary.** Three seams make one run correlatable across logs → traces → metrics:

1. **Config-driven log format (Phase 2).** New pure `src/mastra/logging.ts` (`@mastra/*`-free, strip-safe)
   exposes `resolveLoggerOptions` (`LOG_FORMAT`/`NODE_ENV`→`prettyPrint`, `LOG_LEVEL`→level). `index.ts`
   spreads it into `new PinoLogger(...)`. Unconfigured ⇒ `{ prettyPrint: true, level: 'info' }` — byte-for-byte
   the historical construction. `PinoLogger`'s `prettyPrint: false` selects pino's native JSON stdout stream
   (verified against `@mastra/loggers`).
2. **runId at the run boundary (Phase 1).** `bindRunLogger(logger, runId)` returns `logger.child({ runId })`
   (no-op when runId absent or the logger has no `.child`). Wired at the factory `onFinish`/`onError`
   (`create-develop-pipeline.ts`) — the terminal line now goes through the framework logger stamped with
   `runId` (replacing a bare `console.log`). Both callbacks carry `runId` + `logger` (verified in
   `@mastra/core` `WorkflowFinishCallbackResult`/`WorkflowErrorCallbackInfo`).
3. **Trace-query path (Phase 3).** `src/mastra/evals/trace-query.ts` `queryRunTraces` uses the observability
   schema's first-class `runId` `listTraces` filter (verified in the `@mastra/core` tracing types) with a
   defensive in-memory narrow; `scripts/trace-by-run.ts` (`npm run trace-by-run -- <runId>`) wires it to the
   runtime composite store. Mastra Cloud documented as the optional hosted alternative.
4. **Docs (Phase 4).** New runbook `troubleshoot-run-by-runid.md`; observability contract §6a; `.env.example`
   `LOG_FORMAT`/`LOG_LEVEL`; CHANGELOG.

**Testing results.** 20 new co-located unit tests (13 `logging.spec.ts` + 7 `trace-query.spec.ts`), all pass.
Full suite: **1905/1907 pass, 0 fail** (2 pre-existing skips). `typecheck` clean; `biome lint` exit 0.
Runtime smoke verified pretty (unset) vs single-line JSON with `"runId":"run-42"` (`LOG_FORMAT=json`).

**Scope note / deferred.** Broad `runId` stamping on *every* `mastra.getLogger()` call site is a documented
follow-up (contract §6a) — the run boundary carries it today; the `bindRunLogger` seam is reusable by any
step that opts in. A Pino redaction serializer is deferred (task explicitly out of scope) — no new
secret-bearing log lines were introduced.

<!-- github-sync-changelog-start -->
## Change Log

| Date (UTC)       | Change                                |
|------------------|---------------------------------------|
| 2026-07-17 10:19 | Initial GitHub issue created (#455) |
| 2026-07-17 16:55 | review-task: applied secret-hygiene scope/risk/criterion + factual fixes; status Planned → Ready for Development (review.1) |
| 2026-07-17 17:10 | Implemented all 4 phases (logging seam, runId boundary logger, trace-query CLI, docs); 20 new unit tests; full suite green; status In Progress → Ready for Review |
<!-- github-sync-changelog-end -->
