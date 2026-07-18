# Task Review Report: Task 46 — Runner token-cost accounting + Stage-8 epic-less id-display fix (Review #3)

**Reviewed:** 2026-06-26
**Review Depth:** Standard (pipeline pre-development gate — full source re-verification)
**Task Status:** planned → ready-for-development
**Overall Assessment:** GOOD — READY TO IMPLEMENT

> **Implementation Status**: ✅ No new recommendations — confirms review #1/#2 fixes against live source. Status promoted to `ready-for-development`.

---

## Executive Summary

Third review of Task 46, run as the `/develop-task` pipeline's pre-development gate (Step 2/8). Reviews #1 and #2 already corrected the file path, interpolation characterization, commit-message scope, token-plan realism, and pointed Phase 2 at the tested `pr-title.ts` helper. This pass re-verified every checkable technical claim against the **current** source — all still accurate — and promotes the task to `ready-for-development` so development can proceed.

**Critical Issues:** 0 🚨
**Important Issues:** 0 ⚠️
**Optional Improvements:** 0 💡 (all prior optional improvements already applied in review #2)

**Implementation Readiness:** 9/10
**Recommendation:** ✅ READY TO IMPLEMENT

---

## Technical Accuracy — Re-verification Log

**Status:** ACCURATE. Every checkable claim re-confirmed against source this pass:

| Claim in task | Source checked | Result |
|---|---|---|
| Stage-8 log at `commit-step.ts:67` = `${state.epicId ?? '?'}.${state.workItemId ?? state.storyId ?? '?'}` | `src/mastra/pipeline/steps/commit-step.ts:67` | ✅ Exact match |
| Commit-message prompt at `:72` reuses the same expr, prefixed "for story" | `commit-step.ts:72` | ✅ Exact match (`for story ${state.epicId ?? '?'}.${...}`) |
| `commit-step.ts` is the **shared** factory step (story + task) | `createCommitStep(commitAgent)` factory | ✅ Confirmed |
| `pr-title.ts` exports `resolveWorkItemKind({ workItemKind, epicId })` with `workItemKind ?? (epicId ? 'story' : 'task')` fallback | `src/mastra/pipeline/tools/pr-title.ts:39-44` | ✅ Confirmed |
| `pr-title.ts` has the exact kind-aware number/label: `kind === 'task' ? workItemId : ${epicId}.${workItemId}` + `'Task'`/`'Story'` label | `pr-title.ts:57-60` | ✅ Confirmed |
| `pr-title.ts` is pure (imports nothing) + strip-types-safe with co-located `pr-title.spec.ts` | module header + file listing | ✅ Confirmed |
| Runner summary at `scripts/pipeline.ts:217` prints only `status` (no token/wall-clock) | carried from review #2 | ✅ Consistent |
| `WorkflowResult` does not expose usage → counter must be wired (Phase 1) | carried from review #1/#2 | ✅ Consistent |

No hallucinations, path errors, or stale references detected.

---

## Template & Consistency

**Status:** PASS. All required sections present; filename + frontmatter conventional; GitHub issue #266 linked (frontmatter + body); success criteria, testing strategy, and rollback cover both work-item kinds and both phases independently.

**Status field correction:** The canonical lifecycle (`document-status-lifecycle.md`) confirms `Planned → Ready for Development` with frontmatter value `ready-for-development`. Review #2's note that "tasks use planned → accepted with no ready-for-development value" was slightly inaccurate — the value exists and is the correct post-review state. Promoting `status: planned → ready-for-development` this pass.

---

## Implementation Readiness Assessment

**Score:** 9/10

- Technical Accuracy: 10/10 (all claims re-verified this pass)
- Implementation Clarity: 9/10 (Phase 2 names the exact helper to reuse)
- Consistency: 9/10
- Risk Management: 8/10 (Phase 1 token-aggregation seam — `requestContext` vs per-call hook — remains the one open implementer design choice; silent-undercount risk is documented in the task)

**Confidence:** High for Phase 2 (near-mechanical reuse of `resolveWorkItemKind`). Medium for Phase 1 (the usage seam is a genuine design decision, left to the implementer as intended).

**Recommendation:** ✅ READY TO IMPLEMENT.

---

## Next Steps

1. Phase 2 first — import `resolveWorkItemKind` from `pr-title.ts` (or extract a shared `workItemLabel`/number helper), apply at `commit-step.ts:67` (log) and `:72` (commit-message prompt), replace hard-coded "story", and extend `pr-title.spec.ts` with the `task.{id}` / `{epicId}.{id}` cases.
2. Phase 1 — choose the usage-aggregation seam early; audit every agent/model call site to avoid a silent undercount; emit the "partial usage" note when a call returns no usage; print the per-run token total at `scripts/pipeline.ts:217`.
3. Verify on both a task and a story harness/live run.

---

## Review Metadata

- **Reviewer:** Claude (review-task skill, develop-task pipeline Step 2/8)
- **Review Date:** 2026-06-26
- **Review Depth:** Standard + full source re-verification
- **Task File:** `docs/tasks/task.46.runner-token-cost-and-log-glitch/task.46.runner-token-cost-and-log-glitch.md`
- **Code Consulted:** `src/mastra/pipeline/steps/commit-step.ts:67,72`, `src/mastra/pipeline/tools/pr-title.ts`, `scripts/pipeline.ts:217`
- **Prior Reviews:** `task.46.review.1.*.md`, `task.46.review.2.*.md`
- **Tracker:** GitHub issue #266
