---
id: task.57.review.2
title: "Review Report: Task 57 — Pipeline tool-call repair + finalise AC determinism + dogfood observability (pipeline re-review)"
type: review
task-ref: task.57.pipeline-toolcall-repair-and-observability.md
reviewed: 2026-06-30
review-depth: standard
---

# Task Review Report (Re-review): Task 57 — Pipeline tool-call repair + finalise AC determinism + dogfood run observability

> **Context**: Automated re-review by the `develop-task` pipeline (Step 2/8) before development. Builds on
> the thorough `task.57.review.1.*` (which already drove all 3 Important fixes to closure). This pass
> confirms the corrected state still holds against the live codebase and promotes status for development.

**Reviewed:** 2026-06-30
**Review Depth:** Standard (pipeline re-review — delta verification against review.1)
**Task Status:** Planned → Ready for Development
**Overall Assessment:** EXCELLENT

---

## Executive Summary

Task 57 was already reviewed thoroughly (review.1, 9/10, READY TO IMPLEMENT) with all Important findings
fixed (Mastra 1.45 version correction, repair-seam reframe, body cross-reference link). This re-review
re-verified the keystone claims against the current working tree and found them still accurate:

- `repairToolCall` is genuinely absent from `src/mastra` (`grep -rn repairToolCall src/mastra` → none).
- `src/mastra/pipeline/tools/tool-call-repair.ts` does not yet exist (new-file deliverable, as planned).
- `@mastra/core` resolves to **1.45.0** — matches the task/plan (the 1.43 drift was corrected in review.1).
- `docs/runbooks/trigger-develop-pipeline.md` exists (Phase 3 edit target present).

No new blocking issues. The task remains single-sprint-sized, well-scoped, and correctly fences the
dogfood-fixture invariant. Proceeding to development.

**Critical Issues:** 0 🚨
**Important Issues:** 0 ⚠️ (3 from review.1 remain closed)
**Optional Improvements:** 2 💡 (carried from review.1 — both addressable during implementation)

**User Clarifications:** 0 (pipeline mode — autonomous)
**Implementation Readiness:** 9/10
**Recommendation:** ✅ READY TO IMPLEMENT

---

## Delta Verification (vs review.1)

| Claim re-checked | review.1 finding | review.2 result |
|---|---|---|
| `repairToolCall` absent in `src/mastra` | absent | ✅ still absent |
| `tool-call-repair.ts` (new file) | absent | ✅ still absent (to be created Phase 1) |
| `@mastra/core` version | 1.45.0 (1.43 was a drift, fixed) | ✅ 1.45.0 confirmed |
| `model-config.ts` / `finalise-step.ts` / `skill-tools.ts` / `require-agent-object.ts` | all present with cited symbols | ✅ paths intact |
| `docs/runbooks/trigger-develop-pipeline.md` | present | ✅ present |
| Repair-seam ordering (native primary, middleware fallback) | reframed in review.1 | ✅ task + plan reflect the inverted ordering |

---

## Carried-forward Optional Improvements (non-blocking)

1. 💡 **Phase 4 instruction home** — confirm whether develop/qa agent instruction strings live in 12
   per-agent files or a shared `instruction-*.ts` baseline before editing, so the skill-seam steer lands in
   one place. (Resolve during Phase 4.)
2. 💡 **Prove the off-switch** — exercise `PIPELINE_TOOLCALL_REPAIR=0` (pass-through) at least once in the
   Phase 5 evidence so the documented rollback path is demonstrated, not just asserted.

---

## Implementation Readiness Assessment

**Score:** 9/10 (unchanged from review.1)

**Recommendation:** ✅ **READY TO IMPLEMENT** — no critical issues, all Important findings closed, the single
material risk (repair-seam viability) is de-risked by the Phase 0 spike with the correct primary candidate
(`experimental_repairToolCall`).

---

## Next Steps

1. Phase 0 spike — confirm Mastra 1.45 forwards `experimental_repairToolCall` before writing production wiring.
2. Phase 1 — `repairToolCallArguments` util (type-strip-safe) + spec.
3. Phases 2–5 per the plan; capture the clean dogfood `task.1` run as acceptance proof.

---

## Review Metadata

- **Reviewer:** Claude (review-task skill, develop-task pipeline Step 2)
- **Review Date:** 2026-06-30
- **Review Depth:** Standard (delta re-review)
- **Task File:** docs/tasks/task.57.pipeline-toolcall-repair-and-observability/task.57.pipeline-toolcall-repair-and-observability.md
- **Sources Consulted:** working-tree greps (repairToolCall, tool-call-repair.ts), node_modules/@mastra/core (1.45.0), docs/runbooks/trigger-develop-pipeline.md, review.1 report
