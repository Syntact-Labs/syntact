---
id: task.114.review.1
title: "Review Report: Task 114 - Prevent a half-applied out-of-scope rename in scoped commit staging"
type: review
task-ref: task.114.commit-staging-out-of-scope-rename-half-apply.md
---

# Task Review Report: Task 114 - Prevent a half-applied out-of-scope rename in scoped commit staging

> **Implementation Status**: ✅ All 2 recommendations implemented — 2026-07-15

**Reviewed:** 2026-07-15
**Review Depth:** Standard
**Task Status:** Planned
**Overall Assessment:** GOOD

---

## Executive Summary

Task 114 is a small, well-scoped, technically accurate fix for a real defect (CR-2 from task.91's QA gate). All core technical claims were independently verified against the current `commit.ts`/`commit.spec.ts` code and a live git rename experiment — none were hallucinated. Two real issues were found and fixed during this review: an under-specified test-migration risk in the implementation plan, and a stale GitHub issue left over from a task renumbering (94 → 114).

**Critical Issues:** 0 🚨
**Important Issues:** 2 ⚠️ (both fixed during this review)
**Optional Improvements:** 0 💡

**User Clarifications:** 4 questions asked and answered
**Implementation Readiness:** 9/10
**Recommendation:** READY TO IMPLEMENT

---

## User Decisions & Clarifications

### Question Point 1: Output Format & Branch Setup

**Q1: Comprehensive report or action plan only?**
- **User Decision**: Comprehensive report
- **Impact**: This report was generated and saved co-located with the task.

**Q2: Create a feature branch before editing?**
- **User Decision**: Create `feature/task.114.*` from `develop`
- **Impact**: Branch `feature/task.114.commit-staging-out-of-scope-rename-half-apply` created from `develop`; all review edits (this report, plan/task fixes, GitHub issue update) landed there, not on `develop`.

### Question Point 2: Technical Accuracy — Test Migration Risk

**Q3: How should the plan address the 2 fakeRunner tests broken by the `existsSync` deletion check?**
- **User Decision**: Rewrite those 2 tests onto a real temp git repo (via `initRepoWithOrigin()`)
- **Impact**: Both the task document (Implementation Plan §Phase 2) and the plan document (Phase 1 note) were updated with the specific test names (`commit.spec.ts:523`, `commit.spec.ts:669`), the specific broken assertions (`app.ts`, `src/unrelated.ts`), and the correct fix (real temp dir, NOT scoping the tracked paths into `effectiveScope`, which would eliminate the regression coverage those tests exist to provide).

### Question Point 3: Tracker Consistency — Stale Issue

**Q4: Should GitHub issue #379 be corrected for the task.94 → task.114 renumbering?**
- **User Decision**: Update the issue title + body to task.114
- **Impact**: `gh issue edit 379` applied — title changed from `[Task 94] …` to `[Task 114] …`; body's `## Document` path corrected from the dead `task.94.../task.94....md` reference to the current `task.114.../task.114....md` path.

---

## 1. Template Structure Compliance

**Status:** PASS

- All required sections present (Overview, Motivation, Technical Background, Scope, Breaking Changes, Implementation Plan, Files Summary, Testing Strategy, Success Criteria, Risk Assessment, Rollback Plan).
- File naming follows convention: `task.114.commit-staging-out-of-scope-rename-half-apply.md` (dots as structural separators, hyphens within the descriptive name).
- No unfilled placeholders (`[TBD]`, `[TODO]`, etc.) found.
- OKF frontmatter: `type: task` ✅, `description` ✅ (one-sentence summary present), `tags` is a YAML list ✅. No `resource` field — not required (absence is not a finding).
- Metadata complete: `status: planned`, `priority: Medium`, `estimated_effort_hours: 2`, `risk_level: low`.

### Issues

#### Important
- **Stale GitHub issue reference**: `github_issue: 379` was valid (issue exists, OPEN), but the issue's own title/body still referenced this task's pre-renumbering identity ("Task 94") and a dead document path. This is outside the skill's standard "local doc ↔ tracker key" consistency check (which only verifies the *local* cross-reference, and that was already correct — `**GitHub Issue**: [#379](...)` in the task body matched frontmatter). The drift was in the remote artifact itself.
  - **Location:** GitHub issue #379 (title + body `## Document` line)
  - **Recommendation:** ✅ Fixed — issue updated to `[Task 114] …` and the correct document path. _Per user decision on Q4._

### Recommendations (Based on User Decisions)

1. **Fixed GitHub issue #379 title/body** to reference task.114 instead of the stale task.94 numbering — _Per user decision on Q4_.

---

## 2. Technical Accuracy

**Status:** ACCURATE
**Hallucinations Detected:** 0

All technical claims were checked against the live `src/mastra/pipeline/tools/commit.ts` and verified empirically:

- The `trackedModsToStage` filter, `guardScope` construction, `existsSync` import, and `isWithinScope`/`isVendored` helpers exist exactly as described (lines 291–382 of `commit.ts` at review time).
- **Core premise independently verified via a live git experiment**: for an *unstaged* rename (`git mv old.ts new.ts` followed by `git reset` to simulate the pipeline's pre-stage working-tree state), `git diff --name-only` reports only `old.ts` (as a deletion) — the new path never appears (it's untracked, invisible to `git diff` against HEAD). This exactly matches the task's central claim that a rename's old side is an unconstrained tracked deletion while the new side is a scope-bounded untracked addition.
- The origin citation (task.91 QA gate, finding CR-2, `recommendations.future`) was checked against `task.91.gate.1.commit-staging-tracked-mods-completeness.yml` and matches verbatim in substance (finding text, disposition, and the CR-4 dedup follow-up both correctly cited).
- No invented libraries, APIs, or file paths. No hallucinations found.

### Issues

#### Important
- **Under-specified test-migration guidance**: the plan's own risk note ("detection-method test churn") correctly flagged that *some* fakeRunner tests could regress, but its suggested generic mitigation ("scope the fakeRunner cases so their tracked paths are within `effectiveScope`") does not work for the two tests that actually break, because scoping their tracked-mod paths into `effectiveScope` would eliminate the very regression assertion those tests exist to make (that an out-of-scope tracked *modification* still stages, per task.91).
  - **Location:** Task doc §6 Phase 2; Plan doc §Phase 1 note
  - **Evidence:** Traced both affected tests by name (`commit.spec.ts:523`, `commit.spec.ts:669`) and confirmed via read that their `workingDir: '/x'` is a synthetic path that never exists on disk; the new `existsSync`-based `isDeletion` check would report every one of their tracked-mod paths as "deleted," including the out-of-scope paths those tests specifically assert *are staged* (`app.ts`, `src/unrelated.ts`).
  - **Recommendation:** ✅ Fixed — both documents now name the exact tests, the exact broken assertions, and the correct fix (convert to a real temp git repo via `initRepoWithOrigin()`, matching the existing pattern at `commit.spec.ts:784`, which already covers this scenario end-to-end and needs no change). _Per user decision on Q3._

### Recommendations (Based on User Decisions)

1. **Task doc §6 Phase 2 and plan doc §Phase 1** updated with the specific test names, assertions, and fix strategy — _Per user decision on Q3_.

---

## 3. Implementation Plan Completeness

**Status:** COMPLETE

- Phase 1 (guard) and Phase 2 (tests) are concretely specified with exact file/line references and before/after code snippets in the co-located plan document.
- File changes are specific (not vague): `commit.ts` — extend the `trackedModsToStage` filter predicate; `commit.spec.ts` — add rename-direction test cases.
- Dependencies between phases are implicit and correctly ordered (guard → tests → verify); no ambiguity found.
- `estimated_effort_hours: 2` is reasonable for a single-predicate change + targeted spec additions; not flagged as diverging.

### Issues

None beyond the test-migration gap already addressed in §2 above (that gap sits at the Implementation Plan / Testing boundary and has been resolved in both documents).

### Recommendations (Based on User Decisions)

None additional — covered above.

---

## 4. Consistency & Completeness

**Status:** CONSISTENT

- Overview, Motivation, Technical Background, and Implementation Plan all describe the same mechanism (deletion-scope guard) without contradiction.
- Files Summary matches the files touched in the Implementation Plan (`commit.ts`, `commit.spec.ts`).
- Testing Strategy covers the functional Success Criteria 1:1 (out-of-scope rename → neither side; in-scope rename → both sides; out-of-scope modification → still stages).
- Scope/complexity: single phase, single file + its spec, no natural sub-task split candidates — appropriately sized as one task.

### Issues

None found.

---

## 5. Risk & Rollback Assessment

**Status:** ADEQUATE

- Risk assessment correctly identifies the two real risks: (a) an accepted trade-off (a genuine out-of-scope deletion is left unapplied — correctly assessed as low-probability/low-impact and strictly safer than the current bug), and (b) the test-detection-method churn risk (now concretely resolved per §2/§3 above).
- Rollback plan is realistic: single-commit revert, partial-revert option (keep the CR-4 dedup, drop only the deletion guard), and a named forward-fix path. Rollback triggers are clearly stated (a legitimate in-scope deliverable dropped, or a CI spec regression).

### Issues

None found.

---

## Summary of Recommendations

### Must Fix (Critical) - 0 issues

None.

### Should Fix (Important) - 2 issues — both already applied

1. ✅ **Fixed**: GitHub issue #379 title/body updated from stale "Task 94" references to "Task 114" (including the dead document-path reference).
2. ✅ **Fixed**: Task doc §6 Phase 2 and plan doc §Phase 1 now specify exactly which 2 fakeRunner tests break under the `existsSync`-based deletion check, why the plan's original generic mitigation would silently remove real regression coverage, and the correct fix (real temp git repo, not effectiveScope-narrowing).

### Consider (Optional) - 0 items

None.

---

## Implementation Readiness Assessment

**Score:** 9/10

**Scoring Breakdown:**

- Template Compliance: 10/10
- Technical Accuracy: 10/10 (verified empirically; zero hallucinations)
- Implementation Clarity: 9/10 (now fully unambiguous re: test migration after fixes)
- Consistency: 10/10
- Risk Management: 9/10

**Confidence Level for Successful Implementation:** High

**Recommendation:**

✅ **READY TO IMPLEMENT**

**Justification:** The task's technical premise was independently reproduced against real git behavior and matches the document precisely. The two issues surfaced during review (stale tracker issue, under-specified test-migration guidance) have both been fixed in place during this review session, per the user's explicit decisions. No remaining ambiguity blocks a developer from executing the plan as written.

---

## Next Steps

Task is ready for implementation. Developer should:

1. Follow the Implementation Plan phase by phase (guard → tests → verify), using the now-corrected test-migration guidance for `commit.spec.ts:523` and `commit.spec.ts:669`.
2. Check off Progress Tracking checkboxes as phases complete.
3. Run `npm test && npm run typecheck && npm run lint` after each phase.
4. Refer to the Rollback Plan if a spec regression or an unexpected in-scope drop occurs.

---

## Review Metadata

- **Reviewer:** Claude (review-task skill, standard depth)
- **Review Date:** 2026-07-15
- **Review Depth:** Standard
- **Task File:** `docs/tasks/task.114.commit-staging-out-of-scope-rename-half-apply/task.114.commit-staging-out-of-scope-rename-half-apply.md`
- **Plan File:** `docs/tasks/task.114.commit-staging-out-of-scope-rename-half-apply/task.114.plan.commit-staging-out-of-scope-rename-half-apply.md`
- **Architecture Docs Consulted:** N/A (infrastructure task grounded directly in source code)
- **Source Verified:** `src/mastra/pipeline/tools/commit.ts`, `src/mastra/pipeline/tools/commit.spec.ts`, `task.91.gate.1.commit-staging-tracked-mods-completeness.yml`, live git rename experiment (`git 2.52.0`), `task-registry.md`, GitHub issue #379
