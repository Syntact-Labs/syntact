# Task Review Report: Task 46 — Runner token-cost accounting + Stage-8 epic-less id-display fix (Review #2)

**Reviewed:** 2026-06-26
**Review Depth:** Standard (with full codebase verification)
**Task Status:** planned
**Overall Assessment:** GOOD — READY TO IMPLEMENT

> **Implementation Status**: ✅ All recommendations from this pass implemented — 2026-06-26

---

## Executive Summary

This is the second review of Task 46, following review #1 (which corrected a wrong file path, a mischaracterized interpolation, missing commit-message scope, and an over-optimistic token plan). Review #2 re-verified every checkable technical claim against the live source: all are now **accurate**. The task is well-framed and implementable.

One substantive improvement surfaced that review #1 missed: Phase 2's display fix is **already solved** by a pure, unit-tested helper (`src/mastra/pipeline/tools/pr-title.ts`). The task previously described inventing an inline `workItemLabel` derivation; it now reuses that existing source of truth. No critical or important defects remain.

**Critical Issues:** 0 🚨
**Important Issues:** 0 ⚠️
**Optional Improvements:** 1 💡 (applied — Phase 2 helper reuse)

**User Clarifications:** 2 questions asked and answered
**Implementation Readiness:** 9/10
**Recommendation:** ✅ READY TO IMPLEMENT

---

## User Decisions & Clarifications

### Q1: Output format?
- **User Decision:** Comprehensive report.
- **Impact:** This file (`review.2`) generated and co-located with the task.

### Q2: Phase 2 — reuse the existing tested `pr-title.ts` kind/label helper, or keep the generic inline instruction?
- **User Decision:** Reuse `pr-title.ts`.
- **Impact:** §3, §6 Phase 2, §7, §8 updated to point at `resolveWorkItemKind` + the kind-aware number/label logic and to extend `pr-title.spec.ts` for Phase 2 coverage.

---

## 1. Technical Accuracy — Verification Log

**Status:** ACCURATE. Every checkable claim was confirmed against source this pass:

| Claim in task | Source checked | Result |
|---|---|---|
| Stage-8 log at `commit-step.ts:67` = `${state.epicId ?? '?'}.${state.workItemId ?? state.storyId ?? '?'}` | `src/mastra/pipeline/steps/commit-step.ts:67` | ✅ Exact match |
| Commit-message prompt at `:72` reuses the same expr, prefixed "for story" | `commit-step.ts:72` | ✅ Exact match |
| `commit-step.ts` is the **shared** factory step (story + task) | `createCommitStep(commitAgent)` factory | ✅ Confirmed |
| Runner summary at `scripts/pipeline.ts:217` prints only `status` (no token/wall-clock) | `scripts/pipeline.ts:217` | ✅ Confirmed |
| `WorkflowResult` does not expose usage → counter must be wired | (carried from review #1; consistent with the schema) | ✅ Consistent |
| `state.workItemKind` exists as `'story' \| 'task'` with `?? (epicId ? 'story' : 'task')` fallback | `work-item-extension.ts:223-231` | ✅ Confirmed (field + documented fallback) |

No hallucinations or path errors detected.

---

## 2. Template & Consistency

**Status:** PASS. All required sections present; filename + frontmatter conventional; GitHub issue #266 linked (frontmatter + body). Success criteria, testing strategy, and rollback cover both work-item kinds and both phases independently.

**Minor note (non-issue):** the body's "Ready for development" annotation co-exists with frontmatter `status: planned`. Verified the repo convention has **no** `ready-for-development` frontmatter value (tasks use `planned → accepted`), so `status: planned` is correct — the body line is a free-text readiness note, not an enum mismatch. Left as-is.

---

## 3. The one improvement (applied) — Phase 2 should reuse `pr-title.ts`

**Severity:** Optional → applied.

`src/mastra/pipeline/tools/pr-title.ts` already implements precisely what Phase 2 needs, and was deliberately extracted as a pure, strip-types-safe module with a co-located `pr-title.spec.ts`:

- `resolveWorkItemKind({ workItemKind, epicId })` — the `workItemKind ?? (epicId ? 'story' : 'task')` fallback.
- `number = kind === 'task' ? workItemId : ` + "`${epicId}.${workItemId}`" — the exact display format Phase 2 specifies.
- `label = kind === 'task' ? 'Task' : 'Story'` — the kind-aware wording replacing the hard-coded "story".

**Why it matters:** the prior Phase 2 wording ("derive a `workItemLabel` from `state.workItemKind`") would have re-implemented tested logic inline in `commit-step.ts`, drifting from the create-pr title's source of truth. Reusing (or extracting a shared helper from) `pr-title.ts` keeps one source of truth and gives Phase 2 unit coverage via `pr-title.spec.ts` instead of leaving it harness-only.

**Resolution (applied this review):** §3, §6 Phase 2, §7, and §8 updated to import `resolveWorkItemKind` / factor a shared helper, and to extend `pr-title.spec.ts` for the `task.{id}` / `{epicId}.{id}` cases.

---

## Implementation Readiness Assessment

**Score:** 9/10

- Technical Accuracy: 10/10 (all claims verified this pass)
- Implementation Clarity: 9/10 (Phase 2 now names the exact helper to reuse)
- Consistency: 9/10
- Risk Management: 8/10 (Phase 1 token-aggregation seam — requestContext vs per-call hook — remains the one open design choice; silent-undercount risk noted)

**Confidence:** High for Phase 2 (now a near-mechanical reuse). Medium for Phase 1 (the usage seam is a real design decision left to the implementer, as intended).

**Recommendation:** ✅ READY TO IMPLEMENT.

---

## Next Steps

1. Implement Phase 2 first — import `resolveWorkItemKind` from `pr-title.ts` (or extract a shared `workItemLabel` helper), apply at `commit-step.ts:67` and `:72`, and add the `task.{id}` / `{epicId}.{id}` cases to `pr-title.spec.ts`.
2. For Phase 1, pick the usage-aggregation seam early and audit every agent/model call site to avoid a silent undercount; emit the "partial usage" note when a call returns no usage.
3. Verify on both a task and a story harness/live run.

---

## Review Metadata

- **Reviewer:** Claude (review-task skill)
- **Review Date:** 2026-06-26
- **Review Depth:** Standard + codebase verification
- **Task File:** `docs/tasks/task.46.runner-token-cost-and-log-glitch/task.46.runner-token-cost-and-log-glitch.md`
- **Code Consulted:** `scripts/pipeline.ts:217`, `src/mastra/pipeline/steps/commit-step.ts:67,72`, `src/mastra/pipeline/state/work-item-extension.ts:209-231`, `src/mastra/pipeline/tools/pr-title.ts` (+ `pr-title.spec.ts`), `src/mastra/pipeline/steps/create-pr-step.ts`
- **Prior Review:** `task.46.review.1.runner-token-cost-and-log-glitch.md`
- **Tracker:** GitHub issue #266
