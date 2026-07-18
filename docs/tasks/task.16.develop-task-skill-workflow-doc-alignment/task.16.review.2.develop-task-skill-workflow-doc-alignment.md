---
id: task.16.review.2
title: "Review Report (re-review): Align /develop-task skill ↔ workflow docs, status-vocabulary, lite-mode detection"
type: review
task-ref: task.16.develop-task-skill-workflow-doc-alignment.md
reviewed: 2026-06-19
review-depth: standard
context: develop-task pipeline Step 2 (re-review + auto-apply of review.1 refinements)
---

# Task Review Report (Re-review): Task 16 — Align /develop-task skill ↔ workflow/code

> **Implementation Status**: ✅ All review.1 recommendations (3 Important + 3 Optional) implemented — 2026-06-19

**Reviewed:** 2026-06-19
**Review Depth:** Standard (re-review; thorough verification already on record in `task.16.review.1.*`)
**Task Status:** Planned → **Ready for Development** (promoted by this review)
**Overall Assessment:** GOOD — ready to implement

---

## Executive Summary

This is the develop-task pipeline's Step-2 re-review of Task 16. A comprehensive thorough review (`task.16.review.1.*`, same day) already verified every technical claim against the live tree (0 hallucinations) and rated the task READY TO IMPLEMENT (8.5/10), conditional on applying 3 Important wording refinements. Those refinements had **not** yet been applied to the task doc. This pass re-confirmed review.1's findings still hold (task doc unchanged; no deliverable already implemented), then **auto-applied all 3 Important + 3 Optional refinements** per the pipeline's Step-8.5 autonomous default, and promoted the status.

**Critical Issues:** 0 🚨
**Important Issues:** 3 ⚠️ (all from review.1 — now **resolved** by edits applied in this pass)
**Optional Improvements:** 3 💡 (all from review.1 — now **applied**)

**Implementation Readiness:** 9/10 (was 8.5 — the Phase-4 precision gaps that capped clarity are now closed)
**Recommendation:** ✅ **READY TO IMPLEMENT**

---

## Re-confirmation Ledger (what was re-checked this pass)

| Check | Result |
|---|---|
| Task doc unchanged since review.1 (Phase 4 still said "return that JSON verbatim") | ✅ Confirmed — review.1 findings still applicable |
| `scripts/lite-mode.ts` already implemented? | ❌ Absent — Phase 4 deliverable genuinely outstanding |
| `lite-mode` npm script present? | ❌ Absent |
| SKILL.md Execution-surfaces / approval-gates note present? | ❌ Absent — Phase 1 deliverable outstanding |
| `story-status.spec.ts` already covers full task vocabulary? | ⚠️ Partial — has `canonicalStatus` cases for `Ready for Development`/`Planned`, but NOT the full skill+workflow set nor the deprecated synonyms (`Completed`, `Ready for QA`, `ready-for-dev`). Phase 3 still adds value. **Note for Step 3:** the spec tests a `canonicalStatus` helper; confirm its relationship to `normalizeStatus` (the function named in the task) before adding cases. |
| factory `create-develop-pipeline.ts` `@see` to the skill present? | ❌ Absent (only a `@see story.14.4` JSDoc) — Phase 2 deliverable outstanding |

No "already implemented / should be closed" condition found — the task is valid and not redundant.

---

## Refinements Applied This Pass (review.1 → resolved)

### Important (3)
1. **Phase 4 Agent-3 merge contract** — reworded from "return its JSON verbatim" to: run the CLI for the FR3/FR17 classification, then **merge** the CLI fields (incl. new `ac_count`) with the agent's own `skills_config_exists` + `always_load_files` discovery into the **existing return shape**. Prevents dropping the two discovery fields and breaking always-load resolution (step-0 lines 191/509).
2. **Three-spot recompute edit** — Phase 4 now explicitly enumerates all three edit sites in `develop-pipeline-step-0-resolve-and-prepare.md` (Aggregation block + line 190 + line 308) and resolves the self-contradiction with the existing "do not re-evaluate inline" guidance by permitting the mechanical boolean AND of the CLI's pre-computed booleans.
3. **Cross-repo edit location** — Phase 1 and the Phase 4 Layering note now state the agent-skills-upstream → `release.sh` → `setup-consumer.sh` re-vendor flow (per review.1 Q2 + `skills-cross-repo-release-vendor`), rather than an in-repo `.agents/` edit that would be clobbered on next vendor.

### Optional (3)
1. **`pipeline/` vs `pipelines/` orientation note** added to Phase 4 (singular = shared infra; plural = the workflow).
2. **Phase 3 `statusLifecycle` comment** reworded to *augment* the existing `task-descriptor.ts:23` JSDoc by explaining *why* `ready-for-development` is omitted (review-promotion target, not a develop-loop audit state).
3. **Set-membership recompute** — Phase 4 now specifies `risk_ok` as `risk_level ∈ {low, absent}` (reject all other values), matching production `decideLiteMode`'s `low`/undefined-only semantics; no truthy/substring check.

---

## Implementation Readiness Assessment

**Score:** 9/10

- Template Compliance: 10/10
- Technical Accuracy: 9/10 (verified in review.1; 0 hallucinations)
- Implementation Clarity: 9/10 (Phase-4 merge contract + three-spot edit list now explicit)
- Consistency: 9/10 (step-0 lines 190/308 contradiction resolved in the plan)
- Risk Management: 9/10

**Confidence:** High.
**Recommendation:** ✅ **READY TO IMPLEMENT.**

---

## Next Steps

1. Proceed to develop-task Step 3 (`/develop`).
2. During develop: make the SKILL.md / step-0-doc edits on the **canonical agent-skills source**, release, and re-vendor into syntact (`.agents/` + `.claude/`).
3. Confirm the `canonicalStatus` ↔ `normalizeStatus` relationship before writing the Phase-3 spec cases.

---

## Review Metadata

- **Reviewer:** review-task skill (re-review, develop-task pipeline Step 2)
- **Review Date:** 2026-06-19
- **Task File:** docs/tasks/task.16.develop-task-skill-workflow-doc-alignment/task.16.develop-task-skill-workflow-doc-alignment.md
- **Prior review:** task.16.review.1.develop-task-skill-workflow-doc-alignment.md (thorough, same day)
