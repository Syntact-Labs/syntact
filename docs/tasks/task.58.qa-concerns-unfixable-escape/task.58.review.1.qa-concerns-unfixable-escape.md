---
id: task.58.review.1
title: "Review Report: QA loop escape for non-actionable CONCERNS"
type: review
task-ref: task.58.qa-concerns-unfixable-escape.md
reviewed: 2026-06-30
review_depth: standard
github_issue: 298
---

# Task Review Report: Task 58 — QA loop escape for an advisory CONCERNS with no fixable issues

> **Implementation Status**: ✅ All 4 recommendations implemented — 2026-06-30

**Reviewed:** 2026-06-30
**Review Depth:** Standard
**Task Status:** Planned
**Overall Assessment:** GOOD

---

## Executive Summary

Task 58 is a well-scoped, technically accurate plan to give the bounded QA loop a legible terminal when the judge returns an *advisory* `CONCERNS` with no dev-actionable issue, instead of dead-ending at the generic `qa-empty-diff` "unfixable" HALT. Every file, function, line reference, and the originating dogfood finding were verified against the live codebase — no hallucinations. Two Important clarifications (a predicate that diverged from its own definition; an unresolved empty-issues edge) and two Optional polish items were found and fixed.

**Critical Issues:** 0 🚨
**Important Issues:** 2 ⚠️
**Optional Improvements:** 2 💡

**User Clarifications:** 2 questions asked and answered (output format; fix scope)
**Implementation Readiness:** 8.5/10
**Recommendation:** READY TO IMPLEMENT (after the applied clarifications)

---

## User Decisions & Clarifications

### Q1 — Output format
- **User Decision:** Comprehensive report file.
- **Impact:** This co-located report is produced, plus a GitHub summary comment on #298.

### Q2 — Fix scope
- **User Decision:** Apply all (Important + Optional) fixes.
- **Impact:** I1, I2, O1, O2 all applied to the task/plan docs; see "Changes Made".

---

## 1. Template Structure Compliance

**Status:** PASS

The task follows the house template (numbered H2 sections 1–11), matching the planned-task house style of siblings task.57 / task.59 (which carry the trailing completion blocks only once accepted). Frontmatter carried all required fields except `tags`.

### Issues
- **Optional (O1):** `tags` absent from frontmatter — template ships `tags: []` and task.57 populated it. **Fixed** → `tags: [pipeline, qa-loop, finalise, terminal-reason]`.

OKF conformance: `type: task` present; `description` present and one-sentence; `github_issue` linkage present and valid. No Jira fields (GitHub-tracked task) — correct.

---

## 2. Technical Accuracy

**Status:** ACCURATE — **Hallucinations Detected: 0**

Every referenced symbol was verified against the source:

| Reference | Verified location |
|---|---|
| Step 8b `qa-empty-diff` HALT | `src/mastra/pipeline/loops/qa-loop-body-step.ts` L1346-1364 |
| `onHaltAt` (hardcodes `terminalReason: 'halt'`) | same file, ~L449 (autonomous path L481-489) |
| `isQaGateExit`, `MAX_QA_CYCLES = 5` | `src/mastra/pipeline/loops/qa-loop-check.ts` |
| `acceptByGate` (PASS/active-WAIVED only) | `src/mastra/agents/shared/finalise-output.ts` L122-137 |
| `NON_ACCEPT_TERMINAL_REASONS`, `classifyRunOutcome` | `src/mastra/pipeline/agents/run-outcome.ts` (PR #297) |
| `terminalReason` enum | `src/mastra/pipeline/state/pipeline-state.ts:69` |
| fullspine harness | `src/mastra/pipelines/develop-task/develop-task-fullspine.harness.ts` |
| Origin finding F-QA1 | `../task.39.dogfood-controlled-run/task.39.review.4.dogfood-rerun-2026-06-30.md` |

The claim that the runner is "already terminal-reason-aware after the PR-297 fix" is correct.

### Non-finding (recorded so a re-review does not re-flag it)
The `src/mastra/pipeline/...` (singular, runtime) vs `src/mastra/pipelines/develop-task/...` (plural, harness) spellings are **not** an inconsistency — they are the intentional separate trees documented in `docs/architecture/concepts/source-tree.md` ("the three pipeline trees — don't confuse them"). Both paths exist and are correct as written.

---

## 3. Implementation Plan Completeness

**Status:** GAPS FOUND → resolved

### Important (I1) — predicate snippet diverged from its own definition
The plan's Phase-1 prose defines "non-actionable CONCERNS" as **all-low severity AND no dev-owned action AND all deterministic gates PASS/SKIP this cycle**. The concrete `isNonActionableConcerns` snippet only checked `top_issues.every(i => i.severity === 'low')` — omitting the dev-owned check, which directly contradicts Success Criterion *"a CONCERNS with any medium/high **or dev-owned** issue still routes to qa-fix."* A low-severity-but-dev-owned issue would have been mis-classified as non-actionable.

**Fix applied:** expanded the snippet to also check `suggested_owner` / `suggested_action` (via small pure helpers), and made explicit that the third condition (deterministic gates clean) is enforced at the call site in `qa-loop-body-step.ts` — guarded by `!hadDeterministicGateFailThisCycle` — because that state is not part of the gate object the pure predicate receives.

### Important (I2) — empty-`top_issues` CONCERNS was an unresolved edge
`[].every(...) === true`, so the predicate silently classifies a zero-issue CONCERNS as non-actionable. The plan's testing line was self-contradictory ("false for … empty issues (decide: empty CONCERNS is non-actionable)"). This interacts with `isQaGateExit`, which exits on PASS+empty but never CONCERNS.

**Fix applied:** pinned the decision — empty CONCERNS **is** non-actionable — as an explicit asserted truth-table row in the plan's testing approach, and added a matching Functional success criterion in the task so Phase 2's spec is unambiguous.

---

## 4. Consistency & Completeness

**Status:** CONSISTENT

- Scope, Breaking Changes, Risk and Rollback sections are coherent and mutually consistent; the gate-authoritative acceptance contract (task.43/52) is correctly identified as the invariant to preserve.
- Testing Strategy covers unit (predicate truth table), integration (stubbed-judge fullspine), and regression (PASS/WAIVED/FAIL byte-unchanged) — appropriate for the change.
- **Optional (O2):** the A/B/C option is intentionally deferred to Phase 1 (decision-recording is a deliverable). To keep an autonomous no-gate run deterministic, the plan's recommended "Option B as floor" is now surfaced as the explicit default-if-unresolved in the task's Phase 1. **Fixed.**

### Effort estimate
`estimated_effort_hours: 8` matches a rubric recompute (~8h: base 2 + AC cap + plan tasks + medium risk + files>5 + integration keyword, snapped to 8). No divergence — no finding.

---

## 5. Risk & Rollback Assessment

**Status:** ADEQUATE

Risk register correctly ranks the two MEDIUM risks (weakening QA via auto-accept; acceptance-contract drift in `acceptByGate`) and the LOW enum-growth risk, each with an actionable mitigation. Rollback plan is realistic: immediate revert of the routing + predicate; partial keep-Option-B-drop-Option-A; forward-fix by tightening the predicate. Triggers are concrete (Critical: a genuinely-failing item accepted). No gaps.

---

## Summary of Recommendations

### Must Fix (Critical) — 0
_None._

### Should Fix (Important) — 2
1. **I1** — Align `isNonActionableConcerns` with its prose definition (dev-owned check + call-site gate guard). ✅ Applied.
2. **I2** — Pin and test the empty-`top_issues` CONCERNS decision. ✅ Applied.

### Consider (Optional) — 2
1. **O1** — Add `tags` frontmatter. ✅ Applied.
2. **O2** — Surface "Option B as floor" as the Phase-1 default for autonomous runs. ✅ Applied.

---

## Implementation Readiness Assessment

**Score:** 8.5/10

| Dimension | Score |
|---|---|
| Template Compliance | 9/10 |
| Technical Accuracy | 10/10 |
| Implementation Clarity | 8/10 |
| Consistency | 8/10 |
| Risk Management | 9/10 |

**Confidence Level for Successful Implementation:** High

**Recommendation:** ✅ **READY TO IMPLEMENT** — no critical issues; the two Important gaps were predicate/spec clarifications now applied. The remaining open A/B/C choice is a deliberate Phase-1 deliverable with a deterministic default now in place.

---

## Next Steps

1. Run `/develop-task` on this task; resolve the A/B/C decision in Phase 1 (default: Option B).
2. Implement the pure predicate + call-site routing per the (now-aligned) plan snippets.
3. Land the predicate truth table, `run-outcome.spec.ts` case, and the stubbed-judge fullspine scenario; confirm PASS/WAIVED/FAIL runs are byte-unchanged.

---

## Review Metadata

- **Reviewer:** review-task (Claude)
- **Review Date:** 2026-06-30
- **Review Depth:** Standard
- **Task File:** `docs/tasks/task.58.qa-concerns-unfixable-escape/task.58.qa-concerns-unfixable-escape.md`
- **Architecture Docs Consulted:** `docs/architecture/concepts/{coding-standards,source-tree}.md`
- **Codebase Verification:** `qa-loop-body-step.ts`, `qa-loop-check.ts`, `finalise-output.ts`, `run-outcome.ts`, `pipeline-state.ts`
