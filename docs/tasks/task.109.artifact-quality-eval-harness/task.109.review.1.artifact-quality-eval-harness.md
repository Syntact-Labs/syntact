# Task Review Report: Task 109 — Artifact-quality eval harness + model comparison

> **Implementation Status**: ✅ All 6 recommendations implemented — 2026-07-11

**Reviewed:** 2026-07-11
**Review Depth:** Thorough (codebase-verified against every reuse claim)
**Task Status:** Planned
**Overall Assessment:** GOOD (strong plan; one load-bearing architectural error + one ground-truth gap, both corrected)

---

## Executive Summary

Task 109 is a well-scoped, well-motivated additive harness that reuses the existing run/attribution/aggregation substrate correctly on nearly every point. A codebase verification pass confirmed the schema version, the `modelTierIds`/`modelFingerprint`/`aggregateByModel` line-number citations, the `SCORER_MODEL` grader seam, `judge-replay`'s temperature-0 methodology, the non-strip-safe `report.ts` sibling, and the archive path — all accurate. Two real issues were found: (1) the Phase-2 diff-capture hook point is described against a process where the working clone no longer exists, and (2) the ground-truth fixture the quality claim rests on is not committed to the repo. Both were resolved with user-selected approaches and applied.

**Critical Issues:** 1 🚨 (fixed)
**Important Issues:** 1 ⚠️ (fixed)
**Optional Improvements:** 4 💡 (3 fixed, 1 noted)

**User Clarifications:** 3 questions asked and answered
**Implementation Readiness:** 9/10 (post-fix)
**Recommendation:** READY TO IMPLEMENT (after applied corrections)

---

## User Decisions & Clarifications

### Q1 (Technical): Where should Phase 2 capture the generated diff?
- **Finding:** Both docs place capture at `dogfood-cycle.ts archiveAndAnalyse` "where the working clone still exists." Verification proved this false — `spawnLiveRunner` uses **blocking `spawnSync`**, so the child `run-e2e-live.ts` runs its `finally` → `teardownDogfood` (deletes the pushed feature branch, resets the clone's `docs/`; the clone is then swept by `workspace/cleanup.ts`) *before* the parent's `archiveAndAnalyse` runs. The parent only `copyFileSync`s the report JSON. Additionally, `bugReportsEmitted` is **null on live runs** (its meta is omitted in `run-e2e-live.ts`; it is measured only in the offline file variant `run-e2e-file.ts`).
- **User Decision:** **In-runner, pre-teardown** — capture inside `run-e2e-live.ts` before the `finally` teardown; write an eval-record file that the parent archive step then relocates.
- **Impact:** Technical Background item 1, Phase 2, and Files Summary corrected; plan reuse-map "Archive hook" bullet rewritten.

### Q2 (Ground truth): How should the test-realness fixture be sourced?
- **Finding:** Phase 1's headline unit test and Phase 5's ground-truth check depend on "the recorded story.1.1 `App.test.tsx`" with the `data-*` smell. That artifact is not in the repo — the dogfood archive is gitignored and runner-local (`live-report.ts:6`), and teardown resets it.
- **User Decision:** **Commit a synthetic fixture** reproducing the `data-*`/`getByTestId` smell plus a role/label counterpart, independent of any live run.
- **Impact:** Phase 1 test bullet, Testing Strategy, Phase 5, and plan Testing Approach reworded to a committed synthetic fixture.

### Q3 (Process): Output format?
- **User Decision:** Comprehensive report (this file).

---

## 1. Template Structure Compliance

**Status:** PASS

- All required sections present: Overview, Motivation, Technical Background, Scope, Breaking Changes, Implementation Plan (5 phases with Risk/Files/Dependencies), Files Summary, Testing Strategy, Success Criteria, Risk Assessment, Rollback Plan.
- OKF frontmatter conformant: `type: task` ✓, `description` ✓, `tags` list ✓, `status: planned`, `github_issue: 407`, `estimated_effort_hours: 16`.
- File naming ✓ (`task.109.artifact-quality-eval-harness.md`; DOTS as separators, hyphens within name).
- No placeholders / TBD markers.
- **Optional:** No explicit "Progress Tracking" section (Success Criteria checkboxes cover it) — not worth adding.

---

## 2. Technical Accuracy

**Status:** ISSUES FOUND (all minor except the capture-point contradiction)
**Hallucinations Detected:** 0 (no invented libraries/APIs; every cited symbol exists)

### Critical

- **Phase-2 capture point contradicts the runtime process model.** *Location:* Technical Background → Target architecture #1; Phase 2; plan Reuse-map "Archive hook" (`:33`). The stated capture site (`archiveAndAnalyse`, parent process) has no working clone and no pushed branch by the time it runs. *Evidence:* `spawnLiveRunner` → `spawnSync` (blocking); `run-e2e-live.ts` teardown in `finally` (`:448`) deletes branch + resets `docs/`; parent archive only copies report JSON (`:126`); `bugReportsEmitted` omitted from live meta (`run-e2e-live.ts` `buildRunReport`) → null. *Fix (applied):* capture in `run-e2e-live.ts` pre-teardown; archive step only relocates the record. Note the plan's Phase 2 *body* already said "in the runner" — the fix reconciles the contradictory reuse-map/Technical-Background prose with it.

### Optional (accuracy nits — fixed)

- `scorer-store.ts` / `scorer-aggregate.ts` are in `src/mastra/evals/`, not `src/mastra/scorers/` (the latter holds scorer *definitions*). *Fixed in Technical Background.*
- `aggregateScorersByModel` is defined in `scorer-aggregate.ts`, only consumed by `live-report.ts`. *Clarified in plan reuse-map.*
- `diffRunReport` is in `run-report-diff.ts`, not `run-report.ts` (task never claims its location, so no doc change needed — noted for the implementer).
- Existing `npm run eval` (`run-evals.ts`, the Mastra-scorer harness) + `eval-report` (`report.ts`) sit adjacent to the new `eval-scorecard`/`eval-record`/`eval-matrix` surface. *Added a one-line disambiguation so `eval:matrix` isn't confused with the existing `eval` harness.*

### Verified-correct claims (no change)

Schema `RUN_REPORT_SCHEMA_VERSION = 6` ✓ · `modelTierIds()` `:323` ✓ · `modelFingerprint` `:404` ✓ · `aggregateByModel` `:492` ✓ · `ModelTierIdEntry` `:41` ✓ · `scorerModel`/`SCORER_MODEL`/`SCORER_DEFAULT_MODEL` seam ✓ · `judge-replay.ts` temperature-0/flip-rate ✓ · `report.ts` non-strip-safe (`import { mastra } from '../index'`) ✓ · `.e2e/archive/live/<scenario>/` + `archivePathFor` ✓ · `dogfood:cycle` / `npm test` / `typecheck` / `lint` commands ✓.

---

## 3. Implementation Plan Completeness

**Status:** COMPLETE

Phases are concrete, file-scoped, checkbox-driven, with explicit dependencies and per-phase risk. The plan file adds precise line-number anchors and a reuse map. The only completeness defects were the two corrected above (capture site; fixture source). Convergence-cost signal correctly relies on `qaCycleCount`/`tokenUsage` (both populated on live runs) — not `bugReportsEmitted` (null on live), so no dependency on the null field.

---

## 4. Consistency & Completeness

**Status:** CONSISTENT (post-fix)

The pre-fix inconsistency was internal: the plan's Phase 2 body ("in the runner, working clone still present") contradicted its own reuse-map "Archive hook" bullet and the task's Technical Background. Reconciled. Testing Strategy, Success Criteria, and Rollback Plan are thorough; the `--dry-run` zero-token determinism gate and the K-sample spread bound are strong acceptance guards.

---

## 5. Risk & Rollback Assessment

**Status:** ADEQUATE

Risks are well-identified (grader bias, cost blow-up, capture coupling, multi-story temptation, strip-types). Rollback is phased and honest (Phases 1–2 standalone; 3–4 revertible). Risk #3 (capture coupling to `run-e2e-live` timing) is now *more* accurate given the corrected in-runner capture point — worth keeping front-of-mind since capture must sit before `teardownDogfood` and respect `keepBranches`.

---

## Summary of Recommendations

### Must Fix (Critical) — 1
1. ✅ Correct the Phase-2 capture point to in-runner pre-teardown; stop attributing capture to `archiveAndAnalyse`/`bugReportsEmitted`.

### Should Fix (Important) — 1
1. ✅ Replace the non-existent "recorded story.1.1 `App.test.tsx`" ground truth with a committed synthetic fixture.

### Consider (Optional) — 4
1. ✅ Fix `scorer-store`/`scorer-aggregate` path (`evals/` not `scorers/`).
2. ✅ Add `eval` vs `eval:matrix` namespace disambiguation.
3. ✅ Clarify `aggregateScorersByModel` definition location in the plan.
4. 💡 (noted only) `diffRunReport` lives in `run-report-diff.ts` — implementer awareness.

---

## Implementation Readiness Assessment

**Score:** 9/10 (post-fix; 7/10 pre-fix)

- Template Compliance: 10/10
- Technical Accuracy: 9/10 (one contradiction, now fixed)
- Implementation Clarity: 9/10
- Consistency: 9/10
- Risk Management: 9/10

**Confidence:** High. **Recommendation:** ✅ READY TO IMPLEMENT.

**Justification:** The only implementation-blocking issue (capture site) and the only correctness-of-claim issue (ground-truth fixture) are corrected; everything else was already accurate against the codebase.

---

## Next Steps

1. Implement Phase 1 (schema + objective scorer + the new committed synthetic test-realness fixture).
2. Phase 2 capture strictly in `run-e2e-live.ts` before `teardownDogfood`; write the eval record; have `archiveAndAnalyse` relocate it beside the archived report.
3. Phases 3–5 as written.

---

## Review Metadata

- **Reviewer:** Claude (review-task)
- **Review Date:** 2026-07-11
- **Review Depth:** Thorough
- **Task File:** `docs/tasks/task.109.artifact-quality-eval-harness/task.109.artifact-quality-eval-harness.md`
- **Sources Consulted:** `run-report.ts`, `run-report-diff.ts`, `model-config.ts`, `live-report.ts`, `live-trend.ts`, `dogfood-cycle.ts`, `dogfood-cycle-core.ts`, `run-e2e-live.ts`, `run-e2e-file.ts`, `judge-replay.ts`, `report.ts`, `scorer-store.ts`, `scorer-aggregate.ts`, `package.json`.
