---
id: task.72
title: "Live-run analytics report: cross-run aggregation + anomaly detection over archived dogfood run reports"
type: task
description: "Adds npm run live-report — a @mastra/core-free aggregator over the task.71 archive (.e2e/archive/live/**) and docs/testing/live-trend.jsonl. Per scenario: run count, accept rate, terminalReason/lastQaGate distributions, avg/max QA-cycle and develop-iteration counts, furthest-stage distribution, duration/token min-avg-max + trend, findings per run. A pure findAnomalies() anomaly pass names non-accepted runs, cycle-cap hits, duration/token outliers, and early-stall runs with suggested actions. Wired into dogfood-cycle as the analyse step; optionally enriches findings-to-task-stub with trend context."
tags: [analytics, e2e, testing, dogfood, reporting]
category: infrastructure
status: accepted
priority: High
created: 2026-07-02
updated: 2026-07-03
completed_date: 2026-07-03
estimated_effort_hours: 6
risk_level: low
epic: epic.16
assignee: unassigned
github_issue: 336
pr_number: 337
---

# Task 72 — live-run analytics report (`npm run live-report`)

**Status:** Accepted — 2026-07-03
**GitHub Issue**: [#336](https://github.com/Gamaroff/syntact/issues/336)
**Review**: ✅ All review recommendations from `task.72.review.1.live-run-analytics-report.md` implemented 2026-07-03

> Part of **epic.16.live-dogfood-loop**. Depends on **task.71** (archive layout under
> `.e2e/archive/live/` + `live-trend.jsonl` schema). Zero-token: reads artifacts only.

## 1. Overview

**One-sentence description.** A cross-run analytics command that turns the archived live dogfood run
reports and the committed live-trend history into per-scenario aggregates and a ranked anomaly list,
so pipeline issues are found by data instead of re-reading raw JSON.

**Scope (key deliverable).** `src/mastra/evals/live-report.ts` (`npm run live-report`), its
integration as the `dogfood-cycle` analyse step, and an optional trend-context enrichment of
`findings-to-task-stub.ts`.

## 2. Motivation

Task.71 makes every live run leave durable evidence (timestamped archive + trend row), but evidence
without aggregation is archaeology: to answer "does story.1.1 accept reliably?", "which stage do
failed runs stall at?", or "are runs getting slower/more expensive?", someone must open N JSON files
by hand. The existing reporters don't cover this: `e2e-report.ts` is the **file-variant**
baseline-diff trend (pass/fail vs committed baselines — a different contract), and `report.ts` (the
`npm run eval-report` dashboard) reads scorer scores + version-fragile trace attributes and imports
`@mastra/core`. The live loop needs an aggregator whose inputs are the stable, purpose-built RunReport
artifacts.

## 3. Technical Background

- **Inputs:** `.e2e/archive/live/<scenario>/<ISO-ts>.<runId>.report.json` (full `RunReport`s, parsed
  via `parseRunReport` from `src/mastra/evals/run-report.ts`) and `docs/testing/live-trend.jsonl`
  (task.71 `live-trend.ts` schema; covers runs whose full reports live on another machine).
- **RunReport fields available (v3):** `stable`: status, terminalReason, accepted, exitCode,
  pipelineMode, developHalted, qaHalted, lastQaGate, developIterCount, qaCycleCount, lastCompleted,
  bugReportsEmitted, prBaseBranch; `volatile`: runId, startedAt, finishedAt, durationMs, tokenUsage,
  lastCommitHash, prUrl.
- **Idioms to reuse:** table rendering + JSONL handling patterns from `e2e-report.ts`. The anomaly
  output is a **new local `Anomaly` type** (see §4) — not `evals/finding.ts`'s `Finding` (that model is
  severity+file+line, built for code-review findings, and the name `Issue` is already overloaded in the
  codebase: `bug-report.ts`, `GateIssue`, `QaIssue`).
- **Cap constants:** import `MAX_QA_CYCLES` (`pipeline/loops/qa-loop-check.ts`) and `MAX_ITER`
  (`pipeline/loops/develop-loop-check.ts`) — both `= 5` and both `@mastra/core`-free — as the source of
  truth for the cycle-cap rule; do not hardcode `5`.
- **Constraint:** `@mastra/core`-free so specs run under `node --experimental-strip-types`. Confirmed
  clean for every reused module (`run-report.ts`, `e2e-report.ts`, `finding.ts`, `live-trend.ts`,
  `qa-loop-check.ts`, `develop-loop-check.ts`).

## 4. Scope

**In scope**

1. `src/mastra/evals/live-report.ts` + thin CLI entry (`npm run live-report [-- --json
   --scenario <name> --since <ISO-date>]`):
   - Load + validate archives and trend rows; dedupe by `runId` (a run present in both sources
     counts once; the full report wins).
   - Per scenario: run count, accept rate, terminalReason distribution, `lastQaGate` distribution,
     avg/max `qaCycleCount` & `developIterCount`, `lastCompleted` (furthest-stage) distribution,
     duration and token min/avg/max with trend direction (first-half vs second-half means),
     findings count per run.
   - `findAnomalies(rows): Anomaly[]` — pure anomaly pass returning a new local type:

     ```ts
     type Anomaly = {
       rule: 'non-accepted' | 'cap-hit' | 'duration-outlier' | 'token-outlier' | 'early-stall';
       runId: string;
       timestamp: string;
       archivePath: string;
       suggestedAction: string;
     };
     ```

     Rules: non-accepted runs; cycle counts at cap (import `MAX_QA_CYCLES`/`MAX_ITER`, both `= 5` — do
     not hardcode); duration/token outliers (> configurable multiple of the scenario median, default
     2×); runs that stalled earlier than the scenario's modal `lastCompleted` stage. Each anomaly names
     `runId`, timestamp, archive path, and a suggested action ("inspect archived report", "run `npm run
     e2e:findings`", "draft fix task via /create-task").
   - Human table output by default; `--json` for machine consumption.
   - Skip-with-warning on reports whose schema version it can't parse (forward-compat with task.73's
     v4 bump and any later versions).
2. `scripts/e2e/dogfood-cycle.ts` — invoke `live-report --scenario <scenario>` as the cycle's
   analyse step; print the anomaly section in the cycle summary (replaces the task.71 placeholder).
3. `scripts/e2e/findings-to-task-stub.ts` — optional `--context <live-report-json>` flag embedding
   the scenario's accept-rate/trend line into the stub's Motivation section.

**Out of scope**

- Per-stage duration/token analytics (needs task.73's `stageEvents`; `live-report` gains those
  columns there).
- Dollar-cost estimation, per-agent breakdowns, dashboards/UI.
- Any change to what runs persist (that is task.71/73 territory).

## 5. Breaking Changes

None. New command + additive flags.

## 6. Implementation Plan

### Phase 1 — aggregator core (Risk: Low)

1. Row-loading module: archive glob + trend JSONL + `parseRunReport`, dedupe by runId,
   schema-version tolerance (skip + warn).
2. Aggregation pure functions (distributions, rates, trend direction) + `findAnomalies`.
3. CLI entry + table/JSON renderers; npm script.

### Phase 2 — loop integration (Risk: Low)

4. Wire into `dogfood-cycle.ts` as the analyse step; summary includes top anomalies.
5. `findings-to-task-stub.ts --context` enrichment.

## 7. Files Summary

| File | Change |
| --- | --- |
| `src/mastra/evals/live-report.ts` | NEW — aggregator + anomaly pass + renderers |
| `src/mastra/evals/live-report.spec.ts` | NEW — fixture-driven aggregation/anomaly specs |
| `scripts/e2e/dogfood-cycle.ts` | MOD — analyse step |
| `scripts/e2e/findings-to-task-stub.ts` | MOD — `--context` enrichment |
| `scripts/e2e/findings-to-task-stub.spec.ts` | MOD — context-render case |
| `package.json` | MOD — `live-report` script |

## 8. Testing Strategy

- **Specs over fixture RunReport arrays (primary verification):** accept-rate math, distribution
  counting, trend direction, every `findAnomalies` rule (including boundary cases: cycle exactly at
  cap, outlier exactly at threshold), `--since` filtering, runId dedupe, unknown-schema skip. Specs are
  the authoritative test surface because local `.e2e/archive/live/` and `docs/testing/live-trend.jsonl`
  are empty on a fresh checkout (task.71 archives live on the runner that produced them).
- **Manual (data-dependent):** run `dogfood:cycle` once to populate the archive, then `npm run
  live-report` against it; `dogfood:cycle --dry-run` showing the analyse step output. If no live archive
  is present locally, `live-report` must exit cleanly with an empty-set message (add a spec for the
  zero-rows case).

## 9. Success Criteria

1. `npm run live-report` renders per-scenario aggregates + anomalies from the existing archive/trend
   with zero tokens; `--json`, `--scenario`, `--since` behave as specified.
2. A non-accepted or outlier run in the archive appears in the anomaly section with runId, archive
   path, and suggested action.
3. `dogfood:cycle` prints the analyse summary after every run (live and `--dry-run`).
4. Unknown-schema archives are skipped with a warning, not a crash.
5. `npm run typecheck && npm run lint && npm test` green; new modules are strip-types-safe.

## 10. Risk Assessment

| Risk | Likelihood | Impact | Mitigation |
| --- | --- | --- | --- |
| Small-N statistics mislead (2–3 runs) | Medium | Low | report prints N prominently; anomaly rules are absolute (non-accept, cap-hit) before relative (outliers) |
| Schema drift vs task.73 v4 | Medium | Low | version-tolerant loader (skip + warn) built in from day one |
| Double-counting archive+trend rows | Low | Low | runId dedupe + spec |

## 11. Rollback Plan

Single PR — revert it. Pure read-side tooling; no persisted formats change.

---

## Implementation Record

**Implemented:** 2026-07-03 · **Status:** Ready for Review

### Summary

`npm run live-report` ships as a pure, `@mastra/core`-free cross-run aggregator over the task.71 archive
(`.e2e/archive/live/**`) and the committed `docs/testing/live-trend.jsonl`. It renders per-scenario
aggregates and a ranked anomaly list (human table by default, `--json` for machines), is wired into
`dogfood-cycle` as the in-process analyse step, and enriches `findings-to-task-stub` via `--context`.

### Approach

- **`src/mastra/evals/live-report.ts`** (NEW) — unified `LiveRunRow` over both sources; `dedupeRows`
  (archive report wins per `runId`, backfilling `findingsCount` from the trend row); `filterRows`
  (`--scenario`, `--since`); `aggregateByScenario` (accept rate, terminalReason/lastQaGate/lastCompleted
  distributions, qa-cycle & develop-iter avg+max, duration/token min-avg-max with first-half-vs-second-half
  trend); pure `findAnomalies` (`non-accepted`, `cap-hit` importing `MAX_QA_CYCLES`/`MAX_ITER`,
  `duration-outlier`/`token-outlier` at a configurable `--outlier-multiple` default 2× and a ≥3-run min
  sample, `early-stall` via a canonical stage-rank vs the scenario modal stage). Forward-compatible loader:
  a report whose `meta.schema` exceeds the supported version is skipped with a warning, not a crash.
  CLI-guard idiom keeps the module importable by its spec under `--experimental-strip-types`.
- **`scripts/e2e/dogfood-cycle.ts`** (MOD) — analyse step now calls `summariseScenarioForCycle(scenario)`
  in-process (dropped the task.72 placeholder + the now-unused `ARCHIVE_ROOT` import).
- **`scripts/e2e/findings-to-task-stub.ts`** (MOD) — new `--context <live-report-json>` flag; `parseStubArgs`
  + `contextLineFor` + `RenderStubOptions.contextLine` embed a one-line accept-rate/trend note into the
  stub Motivation.
- **`package.json`** — `live-report` script (run via `--experimental-strip-types`, proving the constraint).

### Testing Results

- `npm run typecheck` ✅ · `npm run lint` ✅ (0 errors) · `npm test` ✅ **1417/1417 pass, 0 fail**.
- New specs: `live-report.spec.ts` (aggregation math, every anomaly rule incl. cap-exact-at-cap and
  outlier-exact-at-threshold boundaries, dedupe, `--since`/`--scenario` filtering, unknown-schema skip,
  zero-rows clean exit) + `findings-to-task-stub.spec.ts` (`--context` render, `parseStubArgs`,
  `contextLineFor`).
- Manual (seeded gitignored `.e2e/` archive, cleaned up after): human table + 3-rule anomaly section for a
  non-accepted run; `--json` empty-set; `dogfood:cycle --dry-run` analyse summary; unknown-schema skip
  warning. `docs/testing/live-trend.jsonl` restored to empty.

### Success Criteria — all met

1. ✅ `npm run live-report` renders per-scenario aggregates + anomalies with zero tokens; `--json`,
   `--scenario`, `--since` behave as specified.
2. ✅ A non-accepted/outlier run appears in the anomaly section with runId, archive path, suggested action.
3. ✅ `dogfood:cycle` prints the analyse summary after every run (verified `--dry-run`).
4. ✅ Unknown-schema archives are skipped with a warning, not a crash.
5. ✅ `typecheck && lint && test` green; new modules are strip-types-safe.

### Deferred Work

None. Per-stage duration/token analytics remain out of scope (await task.73's `stageEvents`).

## Definition of Done - PASSED ✅

**Status:** ACCEPTED

**QA Gate:** ✅ PASS (100/100) — `task.72.gate.1.live-run-analytics-report.yml`

All Definition of Done criteria verified:

- ✅ **Success Criteria:** 5/5 met (traceability matrix + QA gate)
- ✅ **Tests:** `npm test` 1418 pass / 0 fail; `typecheck` + `lint` clean; new modules strip-types-safe
- ✅ **PR:** #337 → develop (open, pending merge)
- ✅ **Documentation:** task doc + module doc comments (no root CHANGELOG in repo)
- ✅ **Security:** PASS — read-only tooling, no risk surface
- ⚠️ **Compliance:** N/A — internal developer analytics
- ✅ **Code Review (Step 3b):** 0 bugs; 1 advisory cleanup (CR-1) applied

**Detailed Verification Log:** See `task.72.dod.1.live-run-analytics-report.md`.
**Task marked as ACCEPTED on:** 2026-07-03

## QA Testing Results

**QA Status**: PASS
**QA Engineer**: QA Engineer
**Testing Date**: 2026-07-03
**Quality Score**: 100/100
**Gate Decision**: PASS

### QA Report
- **Full Report**: [task.72.qa.1.live-run-analytics-report.md](./task.72.qa.1.live-run-analytics-report.md)
- **Gate File**: [task.72.gate.1.live-run-analytics-report.yml](./task.72.gate.1.live-run-analytics-report.yml)

### Test Coverage Summary
- **Tests Executed**: full suite green (1417+ pass, 0 fail); 45 cases across the two touched eval specs
- **Phases Verified**: 2/2
- **Critical Issues**: 0
- **NFR Status**: Security: PASS, Performance: PASS, Reliability: PASS, Maintainability: PASS

### Key Findings
No functional defects. One advisory code-review cleanup (CR-1 — double-parse in `loadArchiveRows`) was applied (added `parseRunReportObject()` to `run-report.ts`).

## Change Log

| Date | Change |
| --- | --- |
| 2026-07-03 | Implemented live-report aggregator + anomaly pass + specs; wired dogfood-cycle analyse step; added findings-to-task-stub `--context`. Status → Ready for Review. |
| 2026-07-03 | QA cycle 1: PASS (100/100). Applied code-review CR-1 (parse-once via new `parseRunReportObject`). |
