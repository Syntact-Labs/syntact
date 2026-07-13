---
id: task.73
title: "Pipeline stage telemetry: per-stage completion events in state, RunReport v4 stageSequence, per-stage duration/token analytics"
type: task
description: "Adds a structured stageEvents log (stage label, ISO timestamp, running token total, optional detail) to pipelineStateSchema, written via a withStageEvent helper at every currentStage write site, so stage progress stops living only in stdout [pipeline:stage-N] logs and fragile trace spans. RunReport bumps to v4: volatile.stageEvents (never diffed) + stable.stageSequence (ordered labels — a deterministic routing-shape diff for the file variant). live-report gains per-stage duration/token analytics. All committed e2e baselines regenerate in the same PR (v2→v3 precedent)."
tags: [telemetry, pipeline, state, e2e, analytics, run-report]
category: infrastructure
status: accepted
priority: Medium
created: 2026-07-02
updated: 2026-07-03
completed_date: 2026-07-03
estimated_effort_hours: 10
risk_level: medium
epic: epic.16
assignee: unassigned
github_issue: 338
pr_number: 339
---

# Task 73 — pipeline stage telemetry (stageEvents → RunReport v4 → analytics)

**Status:** Accepted

**GitHub Issue**: [#338](https://github.com/Gamaroff/syntact/issues/338)

**Review**: ✅ All review recommendations from `task.73.review.1.pipeline-stage-telemetry.md` implemented 2026-07-03

> Part of **epic.16.live-dogfood-loop**. Code-independent of task.72 but lands after it (A → B → C)
> so analytics stay consumable at every step. Touches the durable state schema (additive-only) and
> bumps the RunReport schema — all committed baselines regenerate in this PR.

## 1. Overview

**One-sentence description.** Record a per-stage completion event (stage label, ISO timestamp,
running token total, optional detail) in durable pipeline state every time `currentStage` advances,
expose the events through RunReport v4, and surface per-stage durations and token deltas in the
live analytics.

**Scope (key deliverables).** `src/mastra/pipeline/state/stage-events.ts`, the additive
`stageEvents` state field, mechanical adoption at the ~12 `currentStage` write sites, RunReport v4
(`volatile.stageEvents` + `stable.stageSequence`), baseline regeneration, and `live-report`
per-stage analytics.

## 2. Motivation

- **Stage progress is not queryable.** State stores only `startedAt` and the label of the last
  completed stage (`currentStage`); per-stage timing exists nowhere durable. The ~11
  `console.log('[pipeline:stage-N] …')` banner sites go to stdout and are gone after the run; DuckDB trace
  spans are a documented "best-effort, version-fragile" fallback (`evals/report.ts`).
- **Analytics need it.** Epic.16's loop wants "which stage do failed runs stall at?", "which stage
  is slowest?", "where do the tokens go?" — none answerable today. `state.tokenUsage` is a single
  whole-run total.
- **The file variant gets a free routing-shape gate.** An ordered `stageSequence` is deterministic
  under the stubbed `file://` runner, so baseline diffs catch routing regressions (skipped stage,
  extra loop iteration) that today only surface via indirect fields.

## 3. Technical Background

- **State:** `src/mastra/pipeline/state/pipeline-state.ts` (`pipelineStateSchema`). ADR 0001 keeps
  `currentStage` a label (artifacts, not counters, are the resume source of truth) — this task does
  NOT change that; `stageEvents` is an additive observability log, not a control-flow input.
- **Write sites (12 modules, grep-verified 2026-07-03):** `steps/detect-lite-mode-step.ts`,
  `steps/resume-detector-gate-step.ts`, `steps/review-skip-check-step.ts`, `steps/skip-review-step.ts`,
  `steps/review-story-step.ts`, `steps/create-branch-step.ts`, `steps/create-pr-step.ts`,
  `steps/finalise-step.ts`, `steps/commit-step.ts`, `loops/develop-loop-body-step.ts`,
  `pipelines/develop-task/resolve-task-step.ts`, `pipelines/develop-story/resolve-story-step.ts`
  (re-verify at implementation time with `grep -rn "currentStage:" src/mastra`).
  **Note:** `loops/qa-loop-body-step.ts` does NOT currently write `currentStage` — it is added as a
  **new** `withStageEvent` site (see §4 item 3) to capture one event per QA cycle with `gate=…`
  detail; it is not "mechanical adoption" of an existing write. The two per-pipeline `resolve-*-step.ts`
  sites confirm stage events accrue for both the develop-task and develop-story spines.
- **Token counter:** `pipeline/agents/usage-accounting.ts` holds the running total on
  `requestContext` — reading it at each stage event yields per-stage token deltas for free
  (documented undercount via `callsWithoutUsage` applies). Note: `pipelineStateSchema` does not
  declare a `tokenUsage` field, but the runtime `state.tokenUsage` already carries the full
  `RunTokenUsage` object (runners read `state.tokenUsage?.totalTokens`), so scope item 8's
  "pass `state.tokenUsage` through" is a low-risk passthrough, not a new state field.
- **RunReport:** `src/mastra/evals/run-report.ts` (`RUN_REPORT_SCHEMA_VERSION = 3`);
  `run-report-diff.ts` diffs `stable` only, with a compile-enforced
  `Record<keyof RunReportStable, severity>` (`FIELD_SEVERITY`) — adding a stable field fails
  compilation until a severity is chosen. Note `strictRegressions` compares with `!==`, which is
  wrong for arrays — `stageSequence` needs a deep-equality tweak.
- **Baseline precedent:** the v2→v3 bump (task.70 `prBaseBranch`) regenerated all committed
  baselines (`npm run e2e:file -- --update-baselines`) in the same PR.
- **Bound:** loop caps (`MAX_ITER=5`, `MAX_QA_CYCLES=5`) keep `stageEvents` ≤ ~30 entries; document
  this on the schema.

## 4. Scope

**In scope**

1. `src/mastra/pipeline/state/stage-events.ts` (zod-only, strip-types-safe):
   - `stageEventSchema = { stage: string, at: ISO string, tokensTotal?: number, detail?: string }`.
   - `withStageEvent(state, stage, extras?)` → partial `{ currentStage, stageEvents: [...prior,
     event] }` for spreading into `setState` calls.
   - `stageDurations(events, startedAt)` — pure per-stage delta derivation (consecutive completion
     events; `startedAt` anchors the first).
   - `stageTokenDeltas(events)` — consecutive `tokensTotal` differences.
2. `pipeline-state.ts` — additive `stageEvents: z.array(stageEventSchema).default([])`.
3. Mechanical adoption at every existing `currentStage` write site (the 12 in §3), **plus one new
   `withStageEvent` site inside `loops/qa-loop-body-step.ts`** (which does not write `currentStage`
   today) so each QA cycle emits an event. Loop bodies pass `detail` (`develop`: `iter=2`; `qa`:
   `gate=CONCERNS`) and `tokensTotal` from the usage counter.
4. RunReport **v4**: `volatile.stageEvents` (full events; never diffed) + `stable.stageSequence:
   string[] | null` (ordered labels). `FIELD_SEVERITY` entry (suggest `medium`) +
   array-aware equality in `strictRegressions`. Runners (`run-e2e-live.ts`, `run-e2e-file.ts`) pass
   final-state `stageEvents` into `buildRunReport`.
5. Regenerate all committed baselines (`npm run e2e:file -- --update-baselines`) in this PR.
6. `live-report` per-stage analytics: avg duration per stage across runs, slowest stage, the stage
   where non-accepted runs stall, per-stage token deltas; pre-v4 archives skipped with a warning
   (loader tolerance already built in task.72).
7. `live-trend.ts` row extended additively if needed (e.g. `stageCount`), keeping old rows valid.
8. (Moved here from task.71 review.1) Extend `RunReport.volatile.tokenUsage` from a plain number to
   the full `RunTokenUsage` object (`usage-accounting.ts` — totals + `calls` +
   `callsWithoutUsage`) as part of the v4 bump, so the archived report and trend row can flag
   low-confidence token numbers; runners pass `state.tokenUsage` through instead of
   `totalTokens` only.

**Out of scope**

- Per-agent or per-model token breakdowns; dollar-cost estimation.
- Replacing `console.log` stage banners or the trace-span exporter.
- Any control-flow/resume behaviour change — `stageEvents` is observability-only, never read by
  gates, resume detection, or routing.

## 5. Breaking Changes

RunReport schema v3 → v4 (all baselines regenerated in-PR; `live-report`/`e2e-report` tolerate old
archives by skip-with-warning). Durable state change is additive-only — pre-change suspended runs
resume with `stageEvents: []`.

## 6. Implementation Plan

### Phase 1 — state + helper (Risk: Low)

1. `stage-events.ts` + specs (append semantics, duration derivation, token deltas, empty/single
   event edges).
2. `pipeline-state.ts` additive field.

### Phase 2 — write-site adoption (Risk: Medium)

3. Adopt `withStageEvent` at the 12 existing `currentStage` write sites (grep-verified list in §3)
   and add the one new site in `loops/qa-loop-body-step.ts`; loop bodies add `detail` + `tokensTotal`.
4. Full-spine harnesses (`develop-task-fullspine.harness.ts`,
   `develop-story-fullspine.harness.ts`) gain assertions that `stageEvents` accumulate in routing
   order with monotonic timestamps.

### Phase 3 — RunReport v4 + analytics (Risk: Medium)

5. `run-report.ts` v4 + `run-report-diff.ts` severity entry + array equality; runners pass
   `stageEvents`.
6. Regenerate baselines; `npm run e2e:file -- --check` green.
7. `live-report` per-stage section; `dogfood:cycle --dry-run` shows it against a v4 archive.

## 7. Files Summary

| File | Change |
| --- | --- |
| `src/mastra/pipeline/state/stage-events.ts` | NEW — schema + `withStageEvent` + derivations |
| `src/mastra/pipeline/state/stage-events.spec.ts` | NEW |
| `src/mastra/pipeline/state/pipeline-state.ts` | MOD — additive `stageEvents` field |
| 12 existing write sites + `loops/qa-loop-body-step.ts` (new site) (see §3) | MOD — `withStageEvent` adoption |
| `src/mastra/evals/run-report.ts` | MOD — v4: `stageEvents` (volatile) + `stageSequence` (stable) |
| `src/mastra/evals/run-report-diff.ts` | MOD — `FIELD_SEVERITY` entry + array equality |
| `scripts/e2e/run-e2e-live.ts`, `run-e2e-file.ts` | MOD — pass `stageEvents` to `buildRunReport` |
| `src/mastra/evals/e2e/*.baseline.json` | REGEN — v4 |
| `src/mastra/evals/live-report.ts` | MOD — per-stage analytics section |
| `src/mastra/pipelines/*/(fullspine harnesses)` | MOD — stage-order assertions |

## 8. Testing Strategy

- **Specs:** `stage-events.ts` pure functions; `run-report` v4 round-trip; diff severity + array
  equality.
- **Harnesses:** full-spine task + story harnesses assert stage-event order/monotonicity (zero
  tokens).
- **File e2e:** `npm run e2e:file -- --check` green after baseline regen — proves `stageSequence`
  determinism across all committed scenarios.
- **Manual:** `live-report` per-stage section over a v4 archive (from a `--dry-run` file-variant
  report or the next live cycle).

## 9. Success Criteria

1. Every pipeline run (task + story, file + live) persists `stageEvents` in routing order with
   monotonic timestamps; resume of a pre-change snapshot works (`stageEvents: []`).
2. RunReport v4 carries `volatile.stageEvents` + `stable.stageSequence`; the file-variant baseline
   gate diffs `stageSequence` (a deliberately reordered fixture run fails the diff).
3. `live-report` shows per-stage avg durations, slowest stage, stall-stage of non-accepted runs, and
   per-stage token deltas for v4 archives; pre-v4 archives skip with a warning.
4. All specs, harnesses, `npm run e2e:file -- --check`, typecheck, lint green.
5. No control-flow reads of `stageEvents` anywhere (grep-verifiable) — observability only.

## 10. Risk Assessment

| Risk | Likelihood | Impact | Mitigation |
| --- | --- | --- | --- |
| Write-site churn introduces a state regression | Medium | High | mechanical helper adoption; full-spine harnesses as the safety net; ADR 0001 untouched (events never read for control flow) |
| Baseline regen masks an unrelated drift | Low | Medium | regen in an otherwise-green tree; review the baseline diff for only stageSequence/v4 changes |
| Snapshot size growth | Low | Low | bounded ≤ ~30 events by loop caps; documented on the schema |
| Token deltas misread as exact | Medium | Low | `callsWithoutUsage` caveat propagated into report output |

## 11. Rollback Plan

Single PR — revert it. State field is additive (reverting strands no runs); baselines revert with
the PR; `live-report` falls back to v3-era behaviour via its version-tolerant loader.

## 12. Implementation Record

**Completed:** 2026-07-03 (develop-task pipeline, run 1)

### What was built (all three phases)

**Phase 1 — state + helper.** `src/mastra/pipeline/state/stage-events.ts` (zod-only, strip-types-safe):
`stageEventSchema` (`{ stage, at, tokensTotal?, detail? }`), `withStageEvent(state, stage, extras?)`
returning the `{ currentStage, stageEvents }` partial to spread into `setState`, and the pure derivations
`stageDurations(events, startedAt?)` + `stageTokenDeltas(events)`. Additive
`stageEvents: z.array(stageEventSchema).default([])` added to `pipelineStateSchema` (inherited by the
work-item extension). Full spec: `stage-events.spec.ts`.

**Phase 2 — write-site adoption.** `withStageEvent` adopted at all 12 existing `currentStage` write
sites (detect-lite-mode, resume-detector-gate ×4 paths, review-skip-check, skip-review, review-story ×3,
create-branch, create-pr ×2, finalise ×3, commit ×2, develop-loop-body ×6, resolve-task ×3, resolve-story
×3). One **new** site added inside `qa-loop-body-step.ts` (5 terminal setStates: onHalt proceed/halt,
no-file halt, gate-exit, continue) — one event per QA cycle carrying `gate=…` detail. Loop bodies pass
`detail` (`iter=N` / `gate=X cycle=N`) and `tokensTotal` from `readRunTokenUsage(requestContext)`;
finalise/commit also carry `tokensTotal`. Full-spine task + story harnesses assert `stageEvents`
accumulate in routing order with monotonic timestamps (resolve-* first, commit last).

**Phase 3 — RunReport v4 + analytics.** `RUN_REPORT_SCHEMA_VERSION = 4`; additive
`stable.stageSequence` (ordered labels, deep-array-equality in `strictRegressions`, `FIELD_SEVERITY:
medium`) + `volatile.stageEvents` (full log) + `volatile.tokenUsageDetail` (full `RunTokenUsage`). All
three are `.optional().nullable()` so pre-v4 live archives still parse (dashboard history preserved) while
the strict diff still flags `stageSequence` → forces baseline regen. `buildRunReport` derives all three
from final state — **no runner plumbing needed**. All 17 committed baselines regenerated to v4
(`npm run e2e:file -- --update-baselines`); `--check` green. `live-report` gains `aggregateStages` +
a per-stage section (avg duration, avg token delta, slowest stage, stall-stage of non-accepted runs;
pre-v4 runs skipped with a note). `live-trend` row extended additively with `stageCount` +
`tokenCallsWithoutUsage` (both `.optional()`; old rows valid).

### Testing results
- Unit suite: **1444/1444 pass** (`npm test`), incl. new `stage-events.spec` (25 cases), v4 `run-report`
  / `run-report-diff` / `live-report` / `live-trend` cases.
- `npm run e2e:file -- --check`: green after baseline regen; the only pre-regen regression was
  `stageSequence` (as designed).
- Full-spine harnesses assert stage-event order/monotonicity for both task + story spines.
- Typecheck + (Biome) lint green.

### Notes / decisions
- ADR 0001 preserved: `stageEvents` is never read by gates/resume/routing (observability-only).
- `pipeline-state.ts` uses an explicit `./stage-events.ts` import extension (matches the strip-types
  value-import convention already used by `run-report.ts`).
- Item 8 implemented as an additive `tokenUsageDetail` field (not a breaking change to the plain
  `volatile.tokenUsage` number) so pre-v4 archives keep parsing.

### Files
See §7 Files Summary; additionally created `stage-events.spec.ts`, and extended the existing
`run-report.spec.ts`, `run-report-diff.spec.ts`, `live-report.spec.ts`, `live-trend.spec.ts`, and both
`*-fullspine.harness.ts` with v4 / stage-telemetry coverage.

## QA Testing Results

**QA Status**: PASS
**QA Engineer**: QA Engineer (develop-task pipeline)
**Testing Date**: 2026-07-03
**Quality Score**: 100/100
**Gate Decision**: PASS

### QA Report
- **Full Report**: [task.73.qa.1.pipeline-stage-telemetry.md](./task.73.qa.1.pipeline-stage-telemetry.md)
- **Gate File**: [task.73.gate.1.pipeline-stage-telemetry.yml](./task.73.gate.1.pipeline-stage-telemetry.yml)

### Test Coverage Summary
- **Tests Executed**: 1605 (1444 unit + 103 eval + 58 harness) + `e2e:file --check` 17/17
- **Phases Verified**: 3/3
- **Critical Issues**: 0
- **NFR Status**: Security: PASS, Performance: PASS, Reliability: PASS, Maintainability: PASS

### Key Findings
No critical issues. Adversarial diff code review found 0 correctness bugs (all 7 high-risk areas verified);
2 optional low-severity cleanups noted for future polish. All 5 success criteria met.

## Definition of Done - PASSED ✅

**Status:** ACCEPTED

All Definition of Done criteria verified:

- ✅ **Success Criteria:** 5/5 met (stageEvents order+monotonicity; RunReport v4 stageSequence gate; live-report per-stage analytics; full suite green; no control-flow reads — ADR 0001)
- ✅ **Tests & PR:** PR #339 → develop; 1605 tests (1444 unit + 103 eval + 58 harness) + `e2e:file --check` 17/17 green; typecheck + biome clean
- ✅ **QA Gate:** PASS (100/100) — 0 issues; adversarial code review found 0 correctness bugs
- ✅ **Documentation:** task Implementation Record + on-schema v4 docs (CHANGELOG N/A — internal eval-artifact/observability change)
- ✅ **Security:** PASS — no secrets, no auth/crypto surface (auth/crypto N/A)
- ⚠️ **Compliance:** NOT_APPLICABLE — internal pipeline observability

**Detailed Verification Log:** See [task.73.dod.1.pipeline-stage-telemetry.md](./task.73.dod.1.pipeline-stage-telemetry.md).

**Task marked as ACCEPTED on:** 2026-07-03
