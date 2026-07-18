---
type: review
task: task.73
review_number: 1
reviewed: 2026-07-03
review_depth: thorough
recommendation: READY TO IMPLEMENT
readiness_score: 8.5
github_issue: 338
---

# Task Review Report: Task 73 — Pipeline Stage Telemetry

**Reviewed:** 2026-07-03
**Review Depth:** Thorough (2 parallel Explore verification agents + manual)
**Task Status:** Planned
**Overall Assessment:** GOOD (high quality, minor factual corrections applied)

> **Implementation Status**: ✅ All 6 recommendations implemented — 2026-07-03

---

## Executive Summary

Task 73 is a well-scoped, technically literate observability task. Every load-bearing
architectural claim was verified against the codebase and holds: it is not yet implemented, it does
not conflict with ADR 0001, it fits epic.16, its task.72 dependency is merged, and its cross-reference
to task.71 review.1 (scope item 8) is genuine. The design correctly anticipates the `strictRegressions`
`!==` array-equality gotcha. Three factual issues surfaced — an overstated log-count figure, a
write-site list with composition errors, and a missing GitHub issue link — all now corrected in-place.
One genuine design decision (QA-cycle granularity) was resolved with the user.

**Critical Issues:** 0 🚨
**Important Issues:** 3 ⚠️ (all resolved)
**Optional Improvements:** 1 💡 (applied)

**User Clarifications:** 2 questions asked and answered
**Implementation Readiness:** 8.5/10
**Recommendation:** ✅ READY TO IMPLEMENT

---

## User Decisions & Clarifications

### Q1 — QA-cycle stage-event granularity (Technical/Implementation)

**Finding:** `loops/qa-loop-body-step.ts` does **not** write `currentStage` today, yet §4 item 3
wanted loop bodies to emit a per-QA-cycle event with `gate=CONCERNS` detail. Honoring that intent
requires adding a *new* `withStageEvent` site, not "mechanical adoption" of an existing write.

**User Decision:** **Add QA write site** — add a `withStageEvent` call inside `qa-loop-body-step.ts`
as a genuine new site, one event per QA cycle carrying `gate=…` detail.

**Impact:** §3, §4 item 3, Phase 2 step 3, and the Files Summary were updated to list this as a new
site distinct from the 12 existing `currentStage` writes.

### Q2 — Tracker linkage (Structure)

**Finding:** `github_issue: null` (platform: GitHub).

**User Decision:** **Sync to GitHub** — issue created, boarded, priority-mirrored, frontmatter written.

**Impact:** Issue [#338](https://github.com/Gamaroff/syntact/issues/338) created (labels `task` +
`priority:medium`, milestone "Technical Tasks (standalone)", added to Syntact Project board at P2 —
matching the task.72 precedent). Frontmatter `github_issue: 338` + body cross-reference link added.

---

## 1. Template Structure Compliance

**Status:** PASS (after fix)

- All required sections present (Overview → Rollback Plan). OKF frontmatter conforms: `type: task`
  present, `description` present, `tags` a valid list.
- **Important (fixed):** `github_issue: null` → linked to #338 with a body cross-reference line.
- Status vocabulary: left as `planned`. **Not** promoted to "Ready for Development" — that string is
  invalid for `registry-sync.ts` (accepts only planned/in progress/accepted/cancelled/deferred) and
  would break `sync-registry --check`. The develop-task pipeline handles promotion.

---

## 2. Technical Accuracy

**Status:** ACCURATE (after 2 corrections)
**Hallucinations Detected:** 0 — no invented libraries, APIs, or files.

Verified CONFIRMED against the codebase:

| Claim | Verdict | Evidence |
| --- | --- | --- |
| `RUN_REPORT_SCHEMA_VERSION = 3` | ✅ | `run-report.ts:35` |
| `volatile.tokenUsage` is a plain nullable number | ✅ | `run-report.ts:118-121` |
| `strictRegressions` uses `!==` (wrong for arrays) | ✅ | `run-report-diff.ts:145` — task correctly flags it |
| `FIELD_SEVERITY: Record<keyof RunReportStable, …>` compile-enforced | ✅ | `run-report-diff.ts:81` |
| `usage-accounting.ts` `RunTokenUsage` = totals + `calls` + `callsWithoutUsage` | ✅ | `usage-accounting.ts:18-25` |
| ADR 0001 keeps resume on artifacts not counters; observability log OK | ✅ | `adr.0001…md` Invariant 3 |
| task.71 review.1 defers full `RunTokenUsage` shape to task.73 | ✅ | `task.71.review.1…md:50-59` |
| 17 committed baselines all `"schema": 3` | ✅ | `evals/e2e/*.baseline.json` |
| v2→v3 (task.70) regenerated all baselines in-PR | ✅ | commit `3726dd7` |
| `pipeline-state.ts` is zod-only → new `stage-events.ts` strip-types-safe | ✅ | sole import is `zod` |
| Full-spine harness path `src/mastra/pipelines/*/` (plural) | ✅ | Files Summary pattern correct |

**Important (fixed) — motivation log count overstated.** "The 39 `[pipeline:stage-N]` sites" — the
actual count in `src/mastra` is **11** (~10 true stage banners). Corrected to "~11 banner sites". Not
load-bearing on the design, but a factual error in the motivation.

**Optional (applied) — `tokenUsage` state nuance.** §2/§3 imply `state.tokenUsage` is a declared
schema field; `pipelineStateSchema` does not declare it, yet the runtime `state.tokenUsage` already
carries the full `RunTokenUsage` object (runners read `state.tokenUsage?.totalTokens`). Added a §3
note that scope item 8 is a low-risk passthrough, not a new state field.

---

## 3. Implementation Plan Completeness

**Status:** COMPLETE (after fix)

Phase structure is exemplary — explicit files, risk levels, concrete changes, and grep-verifiable
acceptance. The one gap was the write-site list.

**Important (fixed) — write-site list composition errors.** §3 listed `loops/qa-loop-body-step.ts`
as a `currentStage` write site (it is not) and **omitted** `pipelines/develop-task/resolve-task-step.ts`
and `pipelines/develop-story/resolve-story-step.ts` (both are). The net count is still 12. The list
was corrected, the grep-verified date stamped, and the QA-loop site reframed as a *new* site per Q1.
This matters because Phase 2's "mechanical adoption" framing undercounted the QA work; a developer
following the old list verbatim would have missed the two resolve steps and mis-attributed the QA
event.

---

## 4. Consistency & Completeness

**Status:** CONSISTENT

- Overview ↔ Scope ↔ Files Summary ↔ Success Criteria all align.
- Testing Strategy covers specs (pure functions), harnesses (order/monotonicity), file-e2e
  (`stageSequence` determinism gate), and manual live-report verification — proportional to the change.
- Breaking-change handling is correct: additive state (pre-change suspended runs resume with
  `stageEvents: []`), v3→v4 with in-PR baseline regen and version-tolerant loader skip-with-warning
  (loader confirmed at `live-report.ts:490-493, 657`).
- No Mermaid diagram present; the prose conveys the routing/sequence shape clearly — none required.
- Scope is single-sprint sized (~10h est.); no split warranted.

---

## 5. Risk & Rollback Assessment

**Status:** ADEQUATE

Risk table covers the real hazards (write-site churn, baseline-regen masking drift, snapshot growth,
token-delta misreading) with actionable mitigations. Rollback is a clean single-PR revert;
additive-only state strands no runs. The `stageEvents ≤ ~30` bound (loop caps `MAX_ITER=5` /
`MAX_QA_CYCLES=5`) is documented on the schema — note the new QA-loop site slightly increases the per-run
event count but stays well within the bound.

---

## Summary of Recommendations

### Must Fix (Critical) — 0
_None._

### Should Fix (Important) — 3 (all applied)
1. ✅ Correct §3 write-site list (drop `qa-loop-body`, add both `resolve-*-step.ts`; stamp grep date). — _per Q1_
2. ✅ Fix motivation log count 39 → ~11.
3. ✅ Link GitHub issue #338 (frontmatter + body). — _per Q2_

### Consider (Optional) — 1 (applied)
1. ✅ Add §3 note that `state.tokenUsage` is already the full `RunTokenUsage` at runtime (scope item 8 = passthrough).

---

## Implementation Readiness Assessment

**Score:** 8.5/10

- Template Compliance: 9/10
- Technical Accuracy: 8/10
- Implementation Clarity: 9/10
- Consistency: 9/10
- Risk Management: 9/10

**Confidence Level:** High

**Recommendation:** ✅ **READY TO IMPLEMENT** — no critical issues; all important issues corrected
in-place. The design is architecturally sound and the plan is grep-verifiable.

---

## Next Steps

1. Implement Phase 1 → 3 as written; the write-site list is now accurate but re-run
   `grep -rn "currentStage:" src/mastra` at implementation time as the plan advises.
2. Remember the QA-loop-body site is a **new** `withStageEvent` insertion, not adoption.
3. Apply the `strictRegressions` array-aware equality tweak when adding `stable.stageSequence`.
4. Regenerate all 17 baselines (`npm run e2e:file -- --update-baselines`) in the same PR; review the
   diff for only `stageSequence`/v4 changes.

---

## Review Metadata

- **Reviewer:** Claude (review-task skill, thorough)
- **Review Date:** 2026-07-03
- **Task File:** `docs/tasks/task.73.pipeline-stage-telemetry/task.73.pipeline-stage-telemetry.md`
- **Verification:** 2 parallel Explore agents (technical claims + already-implemented/ADR alignment)
- **Architecture Docs Consulted:** ADR 0001, epic.16.live-dogfood-loop, task.71 review.1, task.70 history
