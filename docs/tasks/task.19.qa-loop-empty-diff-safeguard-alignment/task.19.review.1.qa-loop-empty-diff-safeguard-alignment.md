# Task Review Report: Task 19 — Align develop-pipeline QA-loop empty-diff safeguard with the /develop-task skill

**Reviewed:** 2026-06-20
**Review Depth:** Standard (with thorough code verification)
**Task Status:** Planned
**Overall Assessment:** GOOD — exceptionally well-researched, but the core mechanism has a design gap that blocks its own functional criterion if implemented literally.

---

## Executive Summary

Task 19 is a high-quality, accurately-sourced task: every line-number reference, the "tree clean entering QA" premise, the "develop loop commits nothing", and the "behaviour is untested" claims all verify against the live code. However, the central proposal — "relocate the empty-diff check after qa-fix and **reuse `hasWorkingDiff` as-is, only the call site moves**" — is defeated by an intervening write the task did not account for: **Step 7 (`writeStoryStatusInProgress`) unconditionally dirties the work-item doc *before* Step 8 qa-fix runs**. A whole-tree `git diff HEAD -- .` placed after qa-fix therefore always sees that status-line change on cycle 1 and can never detect a no-op fix — the exact case the task targets. The fix is small and was decided during review (scope the diff to exclude the doc + report paths), but it changes Phase 2, the Files Summary, and two Success Criteria.

**Critical Issues:** 1 🚨
**Important Issues:** 3 ⚠️
**Optional Improvements:** 1 💡

**User Clarifications:** 2 questions asked and answered
**Implementation Readiness:** 7/10
**Recommendation:** NEEDS REVISION (small, well-scoped — the design decision is already made below)

---

## User Decisions & Clarifications

### Question Point — Technical / Design

**Q1: How should the relocated no-op detection be scoped so it reflects only qa-fix's edits, given Step 7 dirties the tree before qa-fix?**
- **User Decision:** **Scoped git diff (exclude doc + report)** — keep git as ground-truth (preserves the existing NFR9 read-only-git approach) but exclude the work-item doc and in-progress report paths from the post-fix diff: `git diff HEAD -- . ':(exclude)<doc>' ':(exclude)<report>'`. No reorder of Step 7; no reliance on the agent's self-reported `filesModified`.
- **Impact:** `hasWorkingDiff` cannot be reused verbatim — it must accept exclude paths (or a scoped variant is added). Rewrites Phase 2, the Files Summary "reused as-is" line, and the "helper reused, not duplicated" Success Criterion. Rejected alternatives: keying off `qaFixOutputSchema.filesModified` (trusts LLM self-report over git truth); reordering Step 7 after the check (shifts FR9 timing, risks develop-story state byte-equivalence CR1).

**Q2 (output format):** Comprehensive report → this file.

---

## Verification Log (claims checked against live code)

| Task claim | Verified? | Evidence |
|---|---|---|
| Empty-diff gate at `qa-loop-body-step.ts:618-625`, before qa-fix | ✅ Accurate | L618 comment "Step 6 — empty-diff check BEFORE qa-fix"; L619 `if (!hasWorkingDiff(workingDir))`; L620-624 `onHaltAt('qa-empty-diff', …)` |
| `hasWorkingDiff` at `:164-172` | ✅ Accurate | Defined L164-172; `git diff HEAD -- .` at L166 |
| `create-pr-step.ts:99-101` stages/commits | ✅ Accurate | L99 `stageChanges`, L101 `commitAndPush` |
| develop loop commits nothing | ✅ Accurate | No `stageChanges`/`commitAndPush`/commit calls in `develop-loop-body-step.ts` (only `lastCommitHash` log strings) |
| Behaviour is untested | ✅ Accurate | No `.spec.ts`/`.harness.ts` references `empty-diff` / `hasWorkingDiff` / `unfixable` |
| Skill spec order (qa-fix then `git diff --stat HEAD`) | ✅ Accurate | `develop-pipeline-step-5-6-qa-loop.md:251` step 0 "Check for actual changes" after 5b "Run QA Fix" |
| `skipToCommit` resume path exists | ✅ Accurate | L299/L420 set `skipToCommit=true`; commit block L698-721 reached by both paths; `!skipToCommit` block wraps Steps 3–8 (L560-696) |
| GitHub issue #215 linked + body cross-ref | ✅ Consistent | Issue #215 OPEN, title matches; body link `[#215]` at task L20 |

**No hallucinations detected.** Technical accuracy is excellent.

---

## 1. Template Structure Compliance

**Status:** PASS

All required sections present (Overview, Motivation, Technical Background current/target, Scope in/out, Breaking Changes, Implementation Plan with phased risk, Files Summary, Testing Strategy, Success Criteria, Risk Assessment, Rollback Plan, Progress Tracking, Change Log). Frontmatter complete: `status: Planned`, `priority: Medium`, `estimated_effort_hours: 4`, `risk_level: low`, `github_issue: 215`. Filename follows `task.{n}.{descriptive-name}.md`. No placeholders. Effort estimate (4h) is reasonable for verify + one-file relocation + new tests — no flag.

---

## 2. Technical Accuracy

**Status:** ACCURATE — **Hallucinations Detected: 0**

See Verification Log above. The task is unusually rigorous: it traces runtime control flow correctly and cites real line numbers. The single accuracy problem is not a hallucination but an **omission** — the intervening Step 7 write (next section).

---

## 3. Implementation Plan Completeness

**Status:** GAPS FOUND

### 🚨 Critical

**C1 — Relocated whole-tree `hasWorkingDiff` is defeated by the Step-7 status write.**
- **Location:** Phase 2 (bullet 2), §3 Target state, §7 Files Summary, §9 Success Criteria.
- **Issue:** The plan says "Add a post-qa-fix no-op-fix check after `qaFixAgent` … HALT only when the fix produced no working-tree change" and "`hasWorkingDiff` is reused as-is; only its call site moves." But `hasWorkingDiff` is a **whole-tree** `git diff HEAD -- .` (L166), and **Step 7 `writeStoryStatusInProgress(storyFileAbs)` (L627-628) unconditionally writes the doc file** (frontmatter `status:` + body `## Status`, `Ready for Review → In Progress`) immediately before Step 8 qa-fix. On cycle 1 the doc enters QA as `Ready for Review`, so Step 7 produces a real diff. After qa-fix, a whole-tree check therefore **always** sees a dirty tree and **can never fire "unfixable"** — directly contradicting Success Criterion "The qa-empty-diff/unfixable HALT can only fire after qaFixAgent has run and produced no edits." The relocation as written cannot satisfy its own functional goal.
- **Evidence:** `hasWorkingDiff` L164-172; Step 7 write L627-628 (unconditional); gate/log writes occur only *after* the commit (L747-750), so the status write is the sole confound.
- **Resolution (decided Q1):** Scope the post-fix diff to exclude the work-item doc and the in-progress report:
  `git diff HEAD -- . ':(exclude)<doc-relpath>' ':(exclude)<report-relpath>'`. Either extend `hasWorkingDiff` to accept exclude globs or add a scoped helper (e.g. `qaFixProducedDiff(workingDir, excludePaths)`). Ground-truth git is retained (NFR9); no reorder; no reliance on agent self-report.

### ⚠️ Important

**I1 — "reuse as-is" wording contradicts the chosen fix.**
- **Location:** §3 ("`hasWorkingDiff` … is reused as-is; only its call site moves"), §9 Code Quality ("`hasWorkingDiff` helper reused, not duplicated").
- **Issue:** Per C1/Q1 the helper must change (accept exclude paths) or gain a scoped sibling. These two lines actively steer the implementer toward the broken naive reuse.
- **Recommendation:** Reword to: "the post-fix check uses a doc/report-excluded git diff (extend `hasWorkingDiff` with an exclude-paths parameter, or add a thin scoped helper); the pre-fix call site is removed."

**I2 — Post-fix check placement is ambiguous and resume-unsafe if mis-placed.**
- **Location:** Phase 2 bullets 2–3 ("after `qaFixAgent` (Step 8), before the Step 9 commit").
- **Issue:** Steps 9–12 (commit, L698-721) are **outside** the `if (!skipToCommit) {…}` block (L560-696) and are reached by **both** the first-pass and the qa-fix-**resume** paths. Placing the new check at L697 (just before the shared commit) runs it on resume too and **false-halts a valid resume** whose fix ran on the first pass. The check must sit **inside** the `!skipToCommit` block — after the qa-fix suspend handling, before the L696 closing brace — so it runs only on a genuine first-pass-after-fix. The plan flags the resume risk (good) but does not specify the exact placement that guarantees it.
- **Recommendation:** State explicitly: "place the post-fix check inside the `!skipToCommit` block (after the qa-fix clarification-suspend handling, before its closing brace), so it never executes on the `skipToCommit` resume path."

**I3 — The step's own header docstring goes stale on the move.**
- **Location:** Not mentioned in §7 Files Summary.
- **Issue:** The numbered step list in the file docstring (L74-84) hard-codes "6. empty-diff check … **before qa-fix** ⇒ HALT" then "7. status backward edge", "8. invoke qaFixAgent". After relocating the check past Step 8, this list is wrong.
- **Recommendation:** Add to Files Summary / Phase 2: "update the step-list docstring (`qa-loop-body-step.ts:74-84`) to reflect the new order (empty-diff/no-op check now after qa-fix)."

### 💡 Optional

**O1 — Reconcile the rollback "forward fix" note.**
- §11 forward-fix suggests "compare HEAD to the explicit `qaFixAgent` filesModified record." `qaFixOutputSchema.filesModified` does exist (`qa-fix-output.ts:59`) but is currently unconsumed and was *not* chosen (Q1 picked ground-truth git). Update the note so the documented forward-fix matches the implemented approach (e.g. "widen/narrow the exclude-path set" rather than switching to the LLM-reported list).

---

## 4. Consistency & Completeness

**Status:** CONSISTENT (apart from the C1/I1 contradiction above)

Overview ↔ Scope ↔ Plan ↔ Testing align. Testing Strategy cases (a) fix edits → proceed, (b) fix no edits → HALT, (c) resume with first-pass diff → commit map cleanly to the three Success Criteria and to the control-flow paths verified in code. Importantly, **test case (b) will expose C1 during Phase 3** — a no-op-fix test against a whole-tree check would fail because Step 7 dirties the tree — so the gap is discoverable, not silent, but the plan should be corrected up-front so the implementer builds the scoped check rather than "fixing" the test by accident. Scope boundaries (no skill edits, byte-equivalence for develop-story) are crisp and correct. No Mermaid diagram is present; none is needed — the prose + step list convey the control flow adequately.

---

## 5. Risk & Rollback Assessment

**Status:** ADEQUATE

Risk register is honest: shared-step regression (Medium), pre-check-guards-a-real-condition (Medium, hard-gated behind Phase 1 verification), resume interaction (Low). The Phase 1 "verify the premise before relocating" gate is the right instinct. One addition: the register should name **C1's confound** as a Medium risk ("post-fix whole-tree diff includes the Step-7 status write → check never fires") with the scoped-diff mitigation. Rollback is single-file and clean; only the §11 forward-fix wording needs the O1 tweak.

---

## Summary of Recommendations

### Must Fix (Critical) — 1
1. **C1** — Rework Phase 2 / §3 / §7 / §9 to use a **doc+report-excluded** post-fix diff (extend `hasWorkingDiff` with exclude paths or add a scoped helper); the naive whole-tree reuse cannot fire "unfixable" because Step 7 always dirties the tree first.

### Should Fix (Important) — 3
2. **I1** — Reword "`hasWorkingDiff` reused as-is" (§3) and "helper reused, not duplicated" (§9) to match the scoped-diff fix.
3. **I2** — Specify the post-fix check sits **inside** the `!skipToCommit` block (before L696) so it never false-halts the resume path.
4. **I3** — Add "update the step-list docstring (L74-84)" to the Files Summary / Phase 2.

### Consider (Optional) — 1
5. **O1** — Align the §11 rollback forward-fix note with the chosen ground-truth-git approach (and optionally add C1's confound to the §10 risk register).

---

## Implementation Readiness Assessment

**Score:** 7/10

- Template Compliance: 10/10
- Technical Accuracy: 9/10 (one material omission — the Step-7 confound — not a hallucination)
- Implementation Clarity: 6/10 (the core mechanism is under-specified and, as written, self-contradictory)
- Consistency: 7/10
- Risk Management: 8/10

**Confidence for successful implementation:** Medium-High — the gap is real but the fix is small and already decided.

**Recommendation:** ⚠️ **NEEDS REVISION** — apply C1 + I1–I3 (all editable now), then the task is READY. No critical unknowns remain; Phase 1's verification gate plus the scoped-diff decision close the design risk.

---

## Next Steps

1. Apply the C1 + I1–I3 (and O1) edits to the task document (offered below).
2. Re-confirm `status: Planned` → can advance to Ready for Development once edits land.
3. Run `/develop-task docs/tasks/task.19.qa-loop-empty-diff-safeguard-alignment/task.19.qa-loop-empty-diff-safeguard-alignment.md`.

---

## Review Metadata

- **Reviewer:** Claude (review-task skill, standard depth + code verification)
- **Review Date:** 2026-06-20
- **Task File:** docs/tasks/task.19.qa-loop-empty-diff-safeguard-alignment/task.19.qa-loop-empty-diff-safeguard-alignment.md
- **Code consulted:** `qa-loop-body-step.ts` (L74-84, 164-172, 299/420, 560-721), `create-pr-step.ts` (L95-105), `develop-loop-body-step.ts`, `qa-fix-output.ts` (L58-86), `develop-pipeline-step-5-6-qa-loop.md` (L245-265)
- **Branch:** feature/task.19.qa-loop-empty-diff-safeguard-alignment
