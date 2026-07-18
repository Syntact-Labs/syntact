# Task Review Report: Task 42 — Scope the develop-task commit stage to the work item

**Reviewed:** 2026-06-26
**Review Depth:** Standard
**Task Status:** planned
**Overall Assessment:** GOOD

> **Implementation Status**: ✅ All 3 recommendations (1 Important + 2 Optional) implemented — 2026-06-26

---

## Executive Summary

This is the second review of task 42. The review.1 rewrite corrected the diagnosis (the leak is repo-wide `git add -u`, **not** a `git add -A` add-all), and that corrected diagnosis was verified line-by-line against the live code this pass — it is **accurate**. The task is now well-grounded and close to ready. One residual substantive issue remains: §10 overstates the leak assertion as catching "both directions," when the Phase 2 assertion as specified (`staged ⊆ scope`) only catches over-scoping. Per user decision, Phase 2 will add an explicit drop guard so the assertion is genuinely bidirectional, sharpening the MEDIUM risk mitigation.

**Critical Issues:** 0 🚨
**Important Issues:** 1 ⚠️
**Optional Improvements:** 2 💡

**User Clarifications:** 2 questions asked and answered
**Implementation Readiness:** 8/10 (→ 9/10 after the drop-guard fix)
**Recommendation:** READY TO IMPLEMENT (after the one Important fix)

---

## User Decisions & Clarifications

### Q1: Output format
- **User Decision:** Comprehensive report (this file).

### Q2: Under-scoping (dropped-file) guard
- **User Decision:** Add a drop guard too — Phase 2 also asserts no tracked modification (`git diff --name-only` vs scope) was left unstaged outside `.agents`/`.claude`, making the assertion genuinely bidirectional.
- **Impact:** §6 Phase 2 gains a second assertion direction; §10 mitigation is corrected to reflect it. Directly addresses the MEDIUM risk (a too-narrow `lastFilesModified` silently dropping a deliverable).

---

## 1. Template Structure Compliance

**Status:** PASS

All required sections present and concise. Frontmatter complete (`status: planned`, `priority: Critical`, `estimated_effort_hours: 6`, `risk_level: medium`). No unfilled placeholders. The review-status banner (line 21) correctly records the review.1 rewrite.

- **Optional:** No tracker linkage (`github_issue` / `jira_key`) in frontmatter — dogfood-internal FIX item; tracker sync opt-in, not prompted. Awareness only.

---

## 2. Technical Accuracy

**Status:** ACCURATE
**Hallucinations detected:** 0

Verified against `src/mastra/pipeline/tools/commit.ts` and `src/mastra/pipeline/steps/commit-step.ts` (read directly this pass):

| Task claim | Verified |
|---|---|
| `stageChanges` at `commit.ts:111-126`, called from the commit stage | ✅ `commit-step.ts:139` |
| Leak vector is `git add -u` at line 120, no pathspec, repo-wide | ✅ line 120 |
| Line 120 comment wrongly asserts "always safe" | ✅ comment present; prettier-on-vendored-tree is the counter-example |
| `git add -A` (line 124) is in a dead branch (`scope` non-empty at commit) | ✅ `scope` built non-empty at `commit-step.ts:135-138`, re-guarded at :145 |
| `reportOutOfScopeUntracked` (133-161) is observe-only + untracked-only | ✅ reads `git status --porcelain`, filters `??`, logs, no mutation |
| `state.workItemDir` + `state.lastFilesModified` feed `scope` | ✅ `commit-step.ts:135-138` |

The corrected root cause is sound. No invented APIs, paths, or patterns.

---

## 3. Implementation Plan Completeness

**Status:** GAPS FOUND (one Important)

### Important

- **Leak assertion is one-directional as specified (under-scoping not caught).** §6 Phase 2's third bullet — `git diff --cached --name-only` vs the scope set — catches only staged-but-out-of-scope paths (leaks). It does **not** catch the opposite failure: a tracked file changed by develop/qa-fix that is absent from `lastFilesModified`, which the newly-constrained `git add -u -- <scope>` will silently drop. That dropped-deliverable case is exactly the MEDIUM risk in §10. Per Q2, add a second assertion direction: compare `git diff --name-only` (unstaged tracked modifications remaining after staging) against the scope set, and fail/log if any in-repo tracked mod outside `.agents`/`.claude` was left unstaged.

### Optional

- **Pathspec normalisation for the constrained `git add -u`.** `scope` mixes an absolute `state.workItemDir` (from `path.dirname` of an absolute doc path) with relative `lastFilesModified` entries — the same mix `reportOutOfScopeUntracked` already normalises (`commit.ts:151-153`). The constrained `git add -u -- <scope>` and the new tracked-leak/drop assertions should reuse that same clone-relative normalisation so an absolute `workItemDir` matches correctly. Worth a one-line note in Phase 2 so the implementer reuses the existing helper rather than re-deriving it.

---

## 4. Consistency & Completeness

**Status:** ISSUES FOUND (one Important — the §10 overstatement)

### Important

- **§10 mitigation overstates the assertion.** "the leak assertion catches both directions" is not true of the assertion as written in §6 (staged ⊆ scope catches leaks only). After the Q2 fix adds the drop guard, the statement becomes accurate. Fix §6 first, then §10's claim is earned.

### Verified

- Testing Strategy (deterministic harness/unit test on the staged set + live re-run of the task.39 item) matches the existing task.18 test patterns and is appropriate.
- Success Criteria are measurable and map cleanly onto the corrected fix.
- §3's "dead branch" framing for `git add -A` is correct; the explicit `if (scope.length > 0)` guard at `commit-step.ts:145` means scope *can* be empty in principle, so "dead in practice" is the right phrasing (no change needed).

---

## 5. Risk & Rollback Assessment

**Status:** ADEQUATE (strengthened by the Q2 fix)

- Risk (MEDIUM — "over-narrow scoping could drop a legitimately changed file") is the right risk and is precisely the under-scoping case the Q2 drop guard now covers. With the bidirectional assertion, both over- and under-scoping are caught at the staging boundary.
- Rollback (revert the staging change; prior over-broad behaviour returns; no data/schema impact) is sound.

---

## Summary of Recommendations

### Must Fix (Critical) — 0

None.

### Should Fix (Important) — 1

1. §6 Phase 2 + §10: add a drop-guard assertion direction (`git diff --name-only` vs scope, excluding `.agents`/`.claude`) and correct §10 to claim bidirectionality only once §6 earns it. _Per Q2._

### Consider (Optional) — 2

1. Note pathspec normalisation reuse (`commit.ts:151-153`) for the constrained `git add -u` and the new assertions.
2. Add `github_issue`/`jira_key` linkage if this should be tracked remotely.

---

## Implementation Readiness Assessment

**Score:** 8/10 (→ 9/10 after the Important fix)

- Template Compliance: 9/10
- Technical Accuracy: 9/10
- Implementation Clarity: 8/10
- Consistency: 7/10 (the §10 overstatement)
- Risk Management: 8/10

**Confidence Level for Successful Implementation:** High.

**Recommendation:** ✅ **READY TO IMPLEMENT** once the single Important fix (drop guard + §10 wording) lands. The diagnosis is correct and the fix direction is well-specified.

---

## Next Steps

1. Apply the Important fix (drop guard in §6 Phase 2 + §10 correction) and the optional normalisation note.
2. Run `/develop-task` — the task is safe to implement.

---

## Review Metadata

- **Reviewer:** Claude (review-task skill)
- **Review Date:** 2026-06-26
- **Review Depth:** Standard
- **Task File:** docs/tasks/task.42.commit-staging-scope-fix/task.42.commit-staging-scope-fix.md
- **Prior Review:** task.42.review.1.commit-staging-scope-fix.md (diagnosis rewrite — applied)
- **Source Consulted:** `src/mastra/pipeline/tools/commit.ts` (read), `src/mastra/pipeline/steps/commit-step.ts` (read)
</parameter>
