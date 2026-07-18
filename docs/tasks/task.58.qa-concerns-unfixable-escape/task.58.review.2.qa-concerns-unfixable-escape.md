---
id: task.58.review.2
title: "Review Report: QA loop escape for non-actionable CONCERNS (pipeline re-review)"
type: review
task-ref: task.58.qa-concerns-unfixable-escape.md
reviewed: 2026-06-30
review_depth: standard
github_issue: 298
---

# Task Review Report: Task 58 — QA loop escape for an advisory CONCERNS with no fixable issues (re-review)

> **Implementation Status**: ✅ All 2 recommendations implemented — 2026-06-30

> **Context**: Second review, run by the `/develop-task` pipeline (Step 2) immediately before implementation. The first pass ([`task.58.review.1.qa-concerns-unfixable-escape.md`](task.58.review.1.qa-concerns-unfixable-escape.md)) reached READY TO IMPLEMENT (8.5/10) and applied all 4 recommendations (I1, I2, O1, O2). This pass re-verifies the corrected document against the live codebase and promotes the task for development.

**Reviewed:** 2026-06-30
**Review Depth:** Standard
**Task Status (pre-review):** Planned
**Overall Assessment:** GOOD

---

## Executive Summary

The task and its plan are accurate, well-scoped, and internally consistent after the review.1 fixes. A fresh codebase scan confirms the work is **not yet implemented** (the task is still needed and not partially done), and every referenced symbol and extension point was re-verified against the current source. No new critical or important issues found. The task is ready for development.

**Critical Issues:** 0 🚨
**Important Issues:** 0 ⚠️
**Optional Improvements:** 2 💡 (both applied — see §6; review.1's O1/O2 also remain applied)

**Implementation Readiness:** 9/10
**Recommendation:** ✅ READY TO IMPLEMENT

---

## 1. Template Structure Compliance

**Status:** PASS

Numbered H2 sections 1–11 present; frontmatter complete including `tags` (added by review.1 O1). `type: task`, one-sentence `description`, and `github_issue: 298` linkage all present and valid. GitHub-tracked task (no Jira fields) — correct.

---

## 2. Technical Accuracy — Re-verification

**Status:** ACCURATE — **Hallucinations Detected: 0**

Re-verified against the live codebase this run:

| Reference | Verified |
|---|---|
| `NON_ACCEPT_TERMINAL_REASONS = ['non-acceptance','halt','abort','deny']` | `src/mastra/pipeline/agents/run-outcome.ts:20` — confirmed central set; `'concerns-unfixable'` is additive |
| `terminalReason` zod enum | `src/mastra/pipeline/state/pipeline-state.ts:69` — confirmed extension point |
| `isQaGateExit`, `MAX_QA_CYCLES = 5`, `shouldExitQaLoop` | `src/mastra/pipeline/loops/qa-loop-check.ts` — confirmed pure-predicate pattern to mirror |
| `isNonActionableConcerns` / `concerns-unfixable` | repo-wide grep → **absent** → not yet implemented |

The singular `src/mastra/pipeline/...` (runtime) vs plural `src/mastra/pipelines/develop-task/...` (harness) trees are intentional and both correct (per `source-tree.md`) — recorded as a non-finding so a third pass does not re-flag.

---

## 3. Implementation Plan Completeness

**Status:** COMPLETE

The plan ([`task.58.plan.qa-concerns-unfixable-escape.md`](task.58.plan.qa-concerns-unfixable-escape.md)) is implementation-ready:
- Phase 1 records the policy decision with a deterministic default (Option B = distinct legible terminal `concerns-unfixable`, Option A layered only if provably safe).
- The `isNonActionableConcerns` snippet encodes the **full** definition (all-low **and** no dev-owned/code-edit action via `isDevOwned`/`mapsToCodeEdit` helpers) — the I1 fix is present and consistent with Success Criterion "any medium/high **or dev-owned** issue still routes to qa-fix."
- The empty-`top_issues` decision (I2) is pinned: empty CONCERNS ⇒ non-actionable, asserted as an explicit truth-table row.
- The third condition ("all deterministic gates PASS/SKIP this cycle") is correctly enforced at the call site (`!hadDeterministicGateFailThisCycle`), not in the pure predicate — the right seam, since that state lives in the loop body.

---

## 4. Consistency & Completeness

**Status:** CONSISTENT

Scope, Breaking Changes, Risk, and Rollback are mutually coherent. Testing Strategy covers unit (predicate truth table), integration (stubbed-judge fullspine), and regression (PASS/WAIVED/FAIL byte-unchanged). `estimated_effort_hours: 8` matches the rubric. The gate-authoritative acceptance contract (task.43/52) is correctly identified as the invariant to preserve.

---

## 5. Risk & Rollback Assessment

**Status:** ADEQUATE

Two MEDIUM risks (weakening QA via auto-accept; acceptance-contract drift in `acceptByGate`) and one LOW (enum growth) are each ranked with an actionable mitigation. The conservative default (lead with Option B, the legible block; layer Option A only if the floor is provably safe) keeps the change low-risk. Rollback is realistic (revert routing + predicate; partial keep-B-drop-A; forward-fix by tightening the predicate). No gaps.

---

## Summary of Recommendations

### Must Fix (Critical) — 0
_None._

### Should Fix (Important) — 0
_None — review.1's I1/I2 remain correctly applied._

### Consider (Optional) — 2 (both applied this pass)
1. **O3 (from architecture pre-pass, medium)** — the terminal-reason set lives in **two** independent declarations (`pipeline-state.ts` z.enum + `run-outcome.ts` `NON_ACCEPT_TERMINAL_REASONS`/`TerminalReason`); the plan named both files but had no guard against a one-sided edit. ✅ Applied: added a **dual-declaration drift guard** note to the plan's terminal-reason plumbing and a **terminal-reason sync assertion** to the testing approach.
2. **O4 (from architecture pre-pass, low)** — `onHaltAt` only hardcodes `terminalReason:'halt'` in the `r.kind==='halt'` (autonomous) branch (~L487). ✅ Applied: clarified the plan to thread the optional `terminalReason` arg specifically into that L482–488 branch.

_review.1's O1/O2 remain applied._

## 6. Pre-pass Corroboration

- **Codebase already-implemented scan** → `implementation_status: not-implemented`. The exact dead-end (advisory CONCERNS → qa-fix → no diff → `qa-empty-diff` "unfixable" HALT) is live and unmitigated at `qa-loop-body-step.ts:1358`. The discriminator the predicate needs already exists in schema (`qa-gate-output.ts`: `OWNER=['dev','sm','po']`, `SEVERITY=['low','medium','high']`) → "non-dev-actionable" ≡ `suggested_owner != 'dev'`. Task is fully needed.
- **Architecture alignment scan** → `aligned`. Every cited file/symbol confirmed; pure-predicate pattern mirrors `isQaGateExit`; `terminalReason` enum + `NON_ACCEPT_TERMINAL_REASONS` is the correct additive extension point. No coding-standard or source-tree conflict. The two findings above (O3 medium, O4 low) were surfaced and applied.

---

## Implementation Readiness Assessment

**Score:** 9/10

| Dimension | Score |
|---|---|
| Template Compliance | 9/10 |
| Technical Accuracy | 10/10 |
| Implementation Clarity | 9/10 |
| Consistency | 9/10 |
| Risk Management | 9/10 |

**Confidence Level for Successful Implementation:** High

**Recommendation:** ✅ **READY TO IMPLEMENT** — no critical or important issues; review.1 fixes verified intact; the work is confirmed not-yet-implemented; the A/B/C decision is a deliberate Phase-1 deliverable with a deterministic default in place.

---

## Next Steps

1. Phase 1 — record the option chosen (default: Option B) in the plan during `/develop`.
2. Implement the pure `isNonActionableConcerns` predicate (+ helpers) with co-located spec; wire the call-site routing in `qa-loop-body-step.ts`; thread an optional `terminalReason` through `onHaltAt`.
3. Add `'concerns-unfixable'` to the `terminalReason` enum + `NON_ACCEPT_TERMINAL_REASONS` (+ `classifyRunOutcome` phrase); land the truth table, `run-outcome.spec.ts` case, and the stubbed-judge fullspine scenario; confirm PASS/WAIVED/FAIL runs byte-unchanged.

---

## Review Metadata

- **Reviewer:** review-task (Claude) — develop-task pipeline Step 2
- **Review Date:** 2026-06-30
- **Review Depth:** Standard
- **Task File:** `docs/tasks/task.58.qa-concerns-unfixable-escape/task.58.qa-concerns-unfixable-escape.md`
- **Codebase Verification:** `run-outcome.ts:20`, `pipeline-state.ts:69`, `qa-loop-check.ts`, repo-wide grep for `isNonActionableConcerns`/`concerns-unfixable` (absent)
- **Pre-pass:** architecture-alignment + codebase-already-implemented Explore agents dispatched; key findings independently re-verified inline.
