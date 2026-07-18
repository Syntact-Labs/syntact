# Task Review Report: Task 42 — Scope the develop-task commit stage to the work item

**Reviewed:** 2026-06-26
**Review Depth:** Standard
**Task Status:** planned → Ready for Development
**Overall Assessment:** EXCELLENT

> **Implementation Status**: ✅ No new recommendations — confirmation pass. Task verified ready.

---

## Executive Summary

Third review of task 42, run automatically as Step 2 of the `/develop-task` pipeline. The corrected diagnosis (the leak is repo-wide `git add -u` at `commit.ts:120`, **not** `git add -A`) was re-verified line-by-line against the live code this pass and remains **accurate**. The two residual items from review.1 (diagnosis correction) and review.2 (bidirectional assertion / drop guard) are both already folded into the task body. No new critical or important issues found — the task is ready for implementation.

**Critical Issues:** 0 🚨
**Important Issues:** 0 ⚠️
**Optional Improvements:** 1 💡 (awareness only — no tracker linkage; dogfood-internal)

**User Clarifications:** 0 (autonomous pipeline pass — output format auto-selected "Comprehensive report")
**Implementation Readiness:** 9/10
**Recommendation:** READY TO IMPLEMENT

---

## User Decisions & Clarifications

Run inside the `/develop-task` orchestrator — all gates auto-answered per pipeline autonomous defaults (output format: Comprehensive report; no interactive questions). Prior interactive decisions are recorded in review.1 and review.2.

---

## 1. Template Structure Compliance

**Status:** PASS

All required sections present and concise (Overview, Motivation, Technical Background, Scope, Breaking Changes, Implementation Plan, Files Summary, Testing Strategy, Success Criteria, Risk Assessment, Rollback Plan). Frontmatter complete (`status: planned`, `priority: Critical`, `estimated_effort_hours: 6`, `risk_level: medium`, `category: bugfix`). No unfilled placeholders. Review-status banner (lines 21–22) correctly records the review.1 rewrite and review.2 re-review.

- **Optional:** No tracker linkage (`github_issue` / `jira_key`) in frontmatter — dogfood-internal FIX item; tracker sync is opt-in and not prompted in pipeline mode. Awareness only.

---

## 2. Technical Accuracy

**Status:** ACCURATE
**Hallucinations detected:** 0

Re-verified against `src/mastra/pipeline/tools/commit.ts` and `src/mastra/pipeline/steps/commit-step.ts` (read directly this pass):

| Task claim | Verified |
|---|---|
| `stageChanges` at `commit.ts:111-126`, called from the commit stage | ✅ `commit-step.ts:139` |
| Leak vector is `git add -u` at line 120, no pathspec, repo-wide | ✅ line 120 — `runGit(['add', '-u'], workingDir)` |
| Line 120 comment wrongly asserts "always safe" | ✅ comment present (`// tracked modifications (any path) — always safe`); prettier-on-vendored-tree is the counter-example |
| `git add -A` (line 124) is in a dead branch (`scope` non-empty at commit) | ✅ `scope` built non-empty at `commit-step.ts:135-138`, re-guarded at :145 |
| `reportOutOfScopeUntracked` (133-161) is observe-only + untracked-only | ✅ reads `git status --porcelain`, filters `??`, logs, no mutation |
| Clone-relative scope normalisation exists at `commit.ts:151-153` | ✅ `path.isAbsolute` → `path.relative`, trailing-slash strip — reusable for the new `git add -u -- <scope>` + assertions |
| `state.workItemDir` + `state.lastFilesModified` feed `scope` | ✅ `commit-step.ts:135-138` |

---

## 3. Implementation Plan Completeness

**Status:** COMPLETE

Three phases, each with a risk level and concrete, checkable steps:
- **Phase 1** (Low) — reproduce via the deterministic full-spine harness (task.37) or a unit test; locate the commit-stage git add.
- **Phase 2** (Medium) — constrain `git add -u` to the scope set; add `:(exclude).agents`/`:(exclude).claude` backstop; bidirectional assertion (over-scope leak via `git diff --cached --name-only`; under-scope drop via `git diff --name-only`); reuse the existing clone-relative normalisation (`commit.ts:151-153`).
- **Phase 3** (Low) — unit/harness test asserting the committed set equals the scope set; live re-run of the task.39 item.

Files Summary names the exact targets: `commit.ts` (`stageChanges` + assertion), `commit-step.ts` (Stage 8 wiring), and a co-located spec. Actionable without guesswork.

---

## 4. Consistency & Completeness

**Status:** CONSISTENT

Overview, Root cause, Scope, and Implementation Plan all align on the same diagnosis and fix. The §10 risk mitigation now correctly describes the bidirectional assertion (review.2 fix), matching Phase 2. Success Criteria map 1:1 to the plan (scoped commit, vendored-tooling exclusion, loud leak guard, coherent re-run, regression test). Testing Strategy (deterministic harness/unit test + live re-run acceptance check) covers all changed code.

---

## 5. Risk & Rollback Assessment

**Status:** ADEQUATE

MEDIUM risk correctly identified (over-narrow scoping could drop a legitimately changed file). Mitigation is sound and now bidirectional: scope from the actual changed-file set (not a fixed allowlist) + the over-scope leak check + the under-scope drop check. Rollback plan is trivial and correct (revert the staging change → prior over-broad behaviour returns; no data/schema impact).

---

## Summary of Recommendations

### Must Fix (Critical) — 0
_None._

### Should Fix (Important) — 0
_None._

### Consider (Optional) — 1
1. No tracker linkage in frontmatter — awareness only; not actioned in pipeline mode.

---

## Implementation Readiness Assessment

**Score:** 9/10

**Scoring Breakdown:**
- Template Compliance: 10/10
- Technical Accuracy: 10/10
- Implementation Clarity: 9/10
- Consistency: 9/10
- Risk Management: 9/10

**Confidence Level for Successful Implementation:** High

**Recommendation:** ✅ **READY TO IMPLEMENT** — score ≥ 8, zero critical/important issues, diagnosis verified against live code.

**Justification:** The diagnosis is accurate to the line, the plan is concrete and bidirectionally guarded, and the two prior review passes' fixes are already integrated. Nothing blocks development.

---

## Next Steps

Task is ready for implementation. The pipeline will proceed to Step 3 (`/develop`):
1. Constrain `git add -u` to the scope set + `:(exclude)` backstop in `stageChanges`.
2. Add the bidirectional leak/drop assertion reusing the clone-relative normalisation.
3. Add the co-located spec and run the regression test.

---

## Review Metadata

- **Reviewer:** review-task (develop-task pipeline, Step 2/8)
- **Review Date:** 2026-06-26
- **Review Depth:** Standard
- **Task File:** docs/tasks/task.42.commit-staging-scope-fix/task.42.commit-staging-scope-fix.md
- **Architecture Docs Consulted:** src/mastra/pipeline/tools/commit.ts, src/mastra/pipeline/steps/commit-step.ts (live code)
- **Prior Reviews:** task.42.review.1, task.42.review.2 (both READY TO IMPLEMENT after fixes)
