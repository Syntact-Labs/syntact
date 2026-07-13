# Task Review Report: Task 46 — Runner token-cost accounting + Stage-8 epic-less id-display fix

**Reviewed:** 2026-06-26
**Review Depth:** Standard (with codebase verification)
**Task Status:** planned
**Overall Assessment:** NEEDS IMPROVEMENT (corrected during this review)

> **Implementation Status**: ✅ All 6 recommendations implemented — 2026-06-26

---

## Executive Summary

Task 46 is a small, well-motivated observability fix, but its technical framing did not match the code. The Stage-8 fix pointed at the wrong directory (`src/mastra/pipelines/develop-task/**`) when the line lives in the shared `src/mastra/pipeline/steps/commit-step.ts`; it mischaracterized `?.1` as a "missing interpolation" when the id is in fact interpolated correctly and the `?` is a by-design epic-less fallback; and it missed that the same expression feeds the real commit-message prompt and miscalls a task a "story". Phase 1's token plan assumed usage was "already returned by the Mastra calls" — verification shows `WorkflowResult` does not expose usage, so a counter must be wired. All findings were corrected in-document per user decisions.

**Critical Issues:** 1 🚨
**Important Issues:** 3 ⚠️
**Optional Improvements:** 1 💡

**User Clarifications:** 4 questions asked and answered
**Implementation Readiness:** 8/10 (post-fix)
**Recommendation:** READY TO IMPLEMENT (after applied fixes)

---

## User Decisions & Clarifications

### Question Point 1: Output Format
**Q1: Comprehensive report or action plan?**
- **User Decision:** Comprehensive report.
- **Impact:** This file generated and co-located with the task.

### Question Point 2: Technical & Implementation
**Q2: How wide should the `?.1` fix be scoped, given it also feeds the commit-message prompt (L72)?**
- **User Decision:** Log + message prompt + wording — fix L67 and L72 and stop calling a task a "story".
- **Impact:** §3, §4, §6 Phase 2, §7, §9 rewritten to cover both interpolation sites and the kind-aware label.

**Q3: Token accounting — usage isn't on `WorkflowResult`. How to handle?**
- **User Decision:** Wire a counter + raise effort.
- **Impact:** Phase 1 rewritten to specify a real aggregation seam (requestContext/per-call hook); `estimated_effort_hours` 3 → 6; Phase 1 risk Low → Medium; §10 raised to LOW–MEDIUM.

### Question Point 3: Tracker
**Q4: No linked tracker issue — create one?**
- **User Decision:** Create and link.
- **Impact:** GitHub issue [#266](https://github.com/Gamaroff/syntact/issues/266) created, added to board #2, `github_issue: 266` + body link written to the task.

---

## 1. Template Structure Compliance

**Status:** PASS

All required sections present; filename follows `task.{id}.{descriptive-name}.md`. The only compliance gap was the missing tracker linkage (no `github_issue`) — resolved this review.

---

## 2. Technical Accuracy

**Status:** ISSUES FOUND (corrected)
**Hallucinations / inaccuracies detected:** 3

#### 🚨 Critical — Wrong file path for the Stage-8 fix
- **Location:** §3 Technical Background, §7 Files Summary.
- **Claim:** Fix lives in `src/mastra/pipelines/develop-task/**`.
- **Reality:** The log line is `src/mastra/pipeline/steps/commit-step.ts:67` — a **shared** factory step used by both story and task pipelines. `grep -rn "stage-8] commit" src/` returns exactly this file; the `develop-task/` directory contains no such log.
- **Resolution:** Both sections re-pointed at the shared step; added an explicit note that the fix necessarily affects the story pipeline too (intended; epic-less branch is a no-op for stories).

#### ⚠️ Important — `?.1` mischaracterized as a "missing interpolation"
- **Location:** §1, §2.
- **Reality:** `commit-step.ts:67` = `${state.epicId ?? '?'}.${state.workItemId ?? state.storyId ?? '?'}`. The `.1` (work-item id) **is** interpolated correctly; the `?` is the `epicId ?? '?'` fallback, and tasks legitimately have no epic. The defect is the **epic-less display format**, not a broken interpolation.
- **Resolution:** §1/§2 rewritten to describe the epic-less display path accurately.

#### ⚠️ Important — Same expression feeds the real commit message + "story" wording
- **Location:** not previously captured.
- **Reality:** `commit-step.ts:72` reuses the identical expression inside the commit-agent prompt: ``... for story ${state.epicId ?? '?'}.${...}`` — so a task's commit message is composed "for story ?.1". Higher-impact than the cosmetic log.
- **Resolution:** Scope extended to L72 and to replacing "story" with a work-item-kind-aware label.

---

## 3. Implementation Plan Completeness

**Status:** GAPS FOUND (corrected)

#### ⚠️ Important — Phase 1 assumed usage was already available
- **Location:** §3, §6 Phase 1.
- **Reality:** Verified against `@mastra/core` — `WorkflowResult` exposes `status`/`result`/`input`/`steps`/tracing only; no `usage`/`totalTokens`. Usage exists inside individual agent/model calls but is not propagated to the workflow result. The "aggregate … if exposed" path does not exist; a counter must be actively wired.
- **Resolution:** Phase 1 rewritten with a concrete seam (requestContext accumulation / per-call usage hook), a partial-usage guard, and Medium risk. Effort raised 3h → 6h.

#### 💡 Optional — `scripts/pipeline.ts` prints neither cost nor wall-clock today
- The final summary (`pipeline.ts:217`) prints only `status`. §1 originally implied wall-clock was recorded; corrected. Consider adding wall-clock alongside the token total while in that code.

---

## 4. Consistency & Completeness

**Status:** CONSISTENT (post-fix)

Success criteria, testing strategy, and rollback now cover both work-item kinds (task vs story) and both Phase 1 and Phase 2 independently. Testing strategy now calls out a type-strip-safe usage-summing helper as the unit-testable seam (consistent with the project's test-runner constraints), with the agent-call wiring left to harness/manual.

---

## 5. Risk & Rollback Assessment

**Status:** ADEQUATE (post-fix)

- §10 raised to LOW–MEDIUM: Phase 1 touches every agent/model call site, so a missed site silently undercounts — the dominant risk. Phase 2 is observability-only.
- Rollback now notes the two phases revert independently and flags the shared-step blast radius (verify the story path is unchanged).

---

## Summary of Recommendations (all applied)

### Must Fix (Critical)
1. ✅ Re-point the Stage-8 fix from `src/mastra/pipelines/develop-task/**` to the shared `src/mastra/pipeline/steps/commit-step.ts`.

### Should Fix (Important)
2. ✅ Correct the `?.1` description: epic-less display format, not a missing interpolation.
3. ✅ Extend scope to the commit-message prompt (L72) and the "story"→kind-aware wording.
4. ✅ Rewrite Phase 1 for real usage aggregation (no `WorkflowResult.usage`); raise effort/risk.

### Consider (Optional)
5. ✅ Note that the runner prints only `status` today; consider adding wall-clock with the token total.

### Tracker
6. ✅ Created and linked GitHub issue #266; board #2; frontmatter + body link written.

---

## Implementation Readiness Assessment

**Score:** 8/10

- Template Compliance: 9/10
- Technical Accuracy: 8/10 (post-fix; was ~4/10)
- Implementation Clarity: 8/10
- Consistency: 8/10
- Risk Management: 8/10

**Confidence Level:** High for Phase 2; Medium for Phase 1 (the usage seam is the one open design choice — requestContext vs per-call hook — left to the implementer).

**Recommendation:** ✅ READY TO IMPLEMENT.

---

## Next Steps

1. Implement Phase 2 first (low-risk, self-contained display fix in `commit-step.ts`).
2. For Phase 1, pick the usage-aggregation seam early (requestContext counter vs per-call hook) and audit every agent/model call site to avoid silent undercount.
3. Verify on both a task and a story harness/live run.

---

## Review Metadata

- **Reviewer:** Claude (review-task skill)
- **Review Date:** 2026-06-26
- **Review Depth:** Standard + codebase verification
- **Task File:** `docs/tasks/task.46.runner-token-cost-and-log-glitch/task.46.runner-token-cost-and-log-glitch.md`
- **Code Consulted:** `scripts/pipeline.ts`, `src/mastra/pipeline/steps/commit-step.ts`, `src/mastra/pipelines/develop-task/**`, `@mastra/core` workflow result types
- **Tracker:** GitHub issue #266
