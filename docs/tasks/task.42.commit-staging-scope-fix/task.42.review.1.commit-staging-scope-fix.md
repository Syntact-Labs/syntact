# Task Review Report: Task 42 — Scope the develop-task commit stage to the work item

**Reviewed:** 2026-06-26
**Review Depth:** Standard
**Task Status:** planned
**Overall Assessment:** NEEDS IMPROVEMENT

---

## Executive Summary

The task targets a **real and still-present bug** — the develop-task commit stage leaks unrelated files into the PR — but its **diagnosis is factually wrong**, which would mislead the implementer. The task claims the commit stage does un-scoped `git add -A` and that it must "enforce the task.18 allowlist live." In fact, task.18 is already `status: accepted` and its allowlist is live in `commit.ts:111-126`. The actual leak vector is `git add -u` (commit.ts:120), which stages **all tracked modifications repo-wide** with no pathspec — the allowlist only constrains *untracked* files. This explains the 346-file PR: `prettier --write .` reformatted the 322 *tracked* `.agents/**` files and `git add -u` swept every one.

**Critical Issues:** 2 🚨
**Important Issues:** 3 ⚠️
**Optional Improvements:** 2 💡

**User Clarifications:** 3 questions asked and answered
**Implementation Readiness:** 5/10
**Recommendation:** NEEDS REVISION

---

## User Decisions & Clarifications

### Question Point 1: Diagnosis
**Q1: The task's diagnosis is inaccurate (no `git add -A`; scoping already live; real leak is `git add -u` repo-wide). How to handle?**
- **User Decision:** Rewrite around the `git add -u` leak — keep the task; correct the framing.
- **Impact:** Overview, Technical Background, and Phase 2 are rewritten to target the real bug. The task is retained (the leak is unfixed in live code).

### Question Point 2: Fix approach
**Q2: What should the corrected fix do about the tracked-modification leak?**
- **User Decision:** Both — constrain `git add -u` to the scope set AND add a `.agents/**`/`.claude/**` pathspec exclusion as a backstop.
- **Impact:** Phase 2 specifies a two-pronged fix; the leak assertion guards over- and under-scoping.

### Question Point 3: Output
**Q3: Report vs action plan?**
- **User Decision:** Comprehensive report file (this document), then apply fixes.

---

## 1. Template Structure Compliance

**Status:** PASS (minor)

All required sections present and concise. Frontmatter complete (`status`, `priority: Critical`, `estimated_effort_hours: 6`, `risk_level: medium`). No unfilled placeholders.

- **Optional:** No tracker linkage (`github_issue` / `jira_key`) in frontmatter. This task is a dogfood-internal FIX item; tracker sync is opt-in and was not prompted (no remote create made). Flagged for awareness only.

---

## 2. Technical Accuracy

**Status:** ISSUES FOUND
**Hallucinations / inaccuracies detected:** 2 (both Critical)

### Critical

- **Non-existent `git add -A` in the scoped path (incorrect root-cause).**
  - **Location:** §1 Overview ("stages everything dirty"), §3 Technical Background ("Find the staging call (likely `git add -A` / add-all) and replace with a scoped add").
  - **Issue:** The live commit stage (`src/mastra/pipeline/steps/commit-step.ts` → `stageChanges` in `src/mastra/pipeline/tools/commit.ts:111-126`) does **not** call `git add -A` on the normal path. With a non-empty `scope` (always the case at commit time), it runs `git add -u` (line 120) then `git add -- <scope> :(exclude)*.implementation.*.md` (line 122). The `git add -A` branch (line 124) is dead in practice (`scope` is never empty).
  - **Evidence:** `commit.ts:119-125` read directly; comment at lines 104-110 documents the allowlist as the task.18 fix.
  - **Recommendation:** Rewrite the root cause to: **`git add -u` stages all tracked modifications repo-wide; the allowlist only scopes untracked files, so any incidental tracked edit (e.g. prettier reformatting the vendored tree) leaks into the commit.**

- **"Enforce the task.18 allowlist live" — task.18 is already live.**
  - **Location:** Title, §1 Overview.
  - **Issue:** `docs/tasks/task.18.*/task.18.*.md` is `status: accepted`; the allowlist shipped (PR #214). Framing the task as making task.18 "live" implies the scoping is absent. It is present — but **incomplete**: it never constrains tracked modifications.
  - **Recommendation:** Reframe as: the task.18 allowlist is live but has a **gap** — it scopes untracked files only. This task closes the tracked-modification gap.

### Verified-correct claims (kept)

- The Scope section's proposal to "refuse to stage vendored tooling (`.agents/**`, `.claude/**`)" **is** the correct backstop — no precedent exists for it today (`stageChanges` has no vendored exclusion).
- Scope inputs are genuinely available: `state.workItemDir` and `state.lastFilesModified` already feed `scope` at the commit step.
- `reportOutOfScopeUntracked` (commit.ts:133-161) already exists but is **untracked-only and non-mutating** — it observes, it does not block. The leak assertion in Phase 2 must cover *tracked* staged paths too.

---

## 3. Implementation Plan Completeness

**Status:** GAPS FOUND

### Critical

- **Phase 2 fix direction is misdirected.** "Replace add-all with scoped staging" — there is no add-all to replace. Per Q2, Phase 2 must instead: (a) constrain `git add -u` to the scope set (stage only tracked mods within scope), and (b) add a `:(exclude).agents` / `:(exclude).claude` pathspec backstop.

### Important

- **Leak assertion under-specified.** Phase 2's "no staged path falls outside the scope set" should explicitly cover *tracked* staged paths (run `git diff --cached --name-only` against the normalised scope set), since the existing `reportOutOfScopeUntracked` only inspects `??` entries. Without this, the very files that leaked in task.39 (tracked, reformatted) go undetected.

### Optional

- Name the exact files in §7 Files Summary: `src/mastra/pipeline/tools/commit.ts` (`stageChanges`) and `src/mastra/pipeline/steps/commit-step.ts`, plus the spec alongside `commit.ts`.

---

## 4. Consistency & Completeness

**Status:** ISSUES FOUND

### Important

- **Internal contradiction:** §1/§3/§6 describe a "replace `git add -A`" fix, while §4 Scope proposes the (correct) vendored-exclude guard. After the rewrite these align on the `git add -u` + exclude framing.

### Verified

- Testing Strategy (deterministic harness + live re-run of the task.39 item) is appropriate and matches existing task.18 test patterns.
- Success Criteria are measurable and map to the corrected fix once the diagnosis is fixed.

---

## 5. Risk & Rollback Assessment

**Status:** ADEQUATE

- Risk (MEDIUM, "over-narrow scoping could drop a legitimately changed file") is the **right** risk and is sharpened by the corrected fix: constraining `git add -u` to the scope set is exactly where a too-narrow `lastFilesModified` could drop a file. The bidirectional leak assertion mitigates both directions. Rollback (revert the staging change) is sound and impact-free.

---

## Summary of Recommendations

### Must Fix (Critical) — 2

1. Rewrite §1 Overview and §3 Technical Background: remove the `git add -A`/"no scoping" framing; state the root cause as repo-wide `git add -u` staging tracked mods, with the allowlist scoping untracked files only. _Per Q1._
2. Rewrite §6 Phase 2 to the two-pronged fix (scope `git add -u` + `.agents`/`.claude` pathspec exclusion), and reframe the title/Overview so task.18 is "live but with a tracked-mod gap." _Per Q1/Q2._

### Should Fix (Important) — 3

1. Specify the leak assertion covers tracked staged paths (`git diff --cached --name-only`), not just untracked. _Per Q2._
2. Resolve the §1/§3 vs §4 internal contradiction (handled by the rewrite).
3. Note that `reportOutOfScopeUntracked` is observe-only and must be extended/duplicated for blocking on tracked leaks.

### Consider (Optional) — 2

1. Name exact file paths in §7.
2. Add `github_issue`/`jira_key` linkage if this should be tracked remotely.

---

## Implementation Readiness Assessment

**Score:** 5/10

- Template Compliance: 9/10
- Technical Accuracy: 3/10 (wrong root cause; would misdirect the implementer)
- Implementation Clarity: 5/10
- Consistency: 5/10
- Risk Management: 8/10

**Confidence Level for Successful Implementation:** Low (as written) → High (after the diagnosis rewrite).

**Recommendation:** ⚠️ **NEEDS REVISION** — the underlying bug is real and worth fixing, but the task must be re-grounded in the actual staging code before handoff, or the implementer will look for a `git add -A` that isn't there.

---

## Next Steps

1. Apply the Critical + Important rewrites (offered below).
2. Re-ground Phase 2 on `commit.ts:120` (`git add -u`).
3. Then `/develop-task` is safe to run.

---

## Review Metadata

- **Reviewer:** Claude (review-task skill)
- **Review Date:** 2026-06-26
- **Review Depth:** Standard
- **Task File:** docs/tasks/task.42.commit-staging-scope-fix/task.42.commit-staging-scope-fix.md
- **Source Consulted:** `src/mastra/pipeline/tools/commit.ts`, `src/mastra/pipeline/steps/commit-step.ts`, `docs/tasks/task.18.pipeline-commit-staging-allowlist/`, task-registry.md
