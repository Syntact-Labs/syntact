# Task Review Report: Task 38 — Live agent-contract smoke for the develop-task agents

**Reviewed:** 2026-06-25
**Review Depth:** Quick (focused re-review — cross-task scope with task.40)
**Task Status:** planned
**Overall Assessment:** GOOD — well-formed; one cross-task scope decision settled

---

## Executive Summary

This is a **focused re-review** triggered by task.40 (which adds a new `qaCodeReviewAgent` to the QA loop) — not a fresh full review. The question: does documenting task.40 require task.38 to change? Answer: **task.38 was already correct** (it anticipated analysis-tier helpers behind an optional `--helpers` flag), but task.40 introduces one genuine decision — the *placement* of the new agent's contract check — which is now settled. No critical or important defects; readiness unchanged from review.1 (9/10).

**Critical Issues:** 0 🚨
**Important Issues:** 0 ⚠️
**Optional Improvements:** 1 💡 (applied — cross-task note)

**User Clarifications:** 2 questions asked and answered
**Implementation Readiness:** 9/10
**Recommendation:** READY TO IMPLEMENT (with the task.40 dependency noted)

---

## User Decisions & Clarifications

**Q1 — Where should `qaCodeReviewAgent`'s contract check live in the smoke?**
- **Decision:** **Core check** (with the six role agents) — a 7th always-run check, NOT the optional `--helpers` analysis bucket.
- **Rationale:** `qaCodeReviewAgent` is **review-tier** (same tier and structured-output risk class as `qa`/`review`/`finalise`); a silent fence on its output would break QA code review. It does not belong in the "analysis-tier helpers" group.
- **Impact:** task.38 §4 + Phase 3 updated to mark it a core (Phase 2) check; the optional `--helpers` bucket remains for the five analysis helpers only.

**Q2 — Add a forward-reference note in task.38?**
- **Decision:** Yes — make the 38↔40 dependency bidirectional.
- **Impact:** Added a "Cross-task dependency — task.40" note to the header blockquote.

---

## Findings

### Was a change actually needed? (the trigger question)
- **No structural change required.** task.38 already covers the analysis-tier helpers optionally (§1 "and optionally the analysis-tier helpers"; Phase 3 `--helpers` flag), so the new agent was not a blind spot — only its *placement* was undecided.
- The one concrete cross-task edit (adding `qaCodeReviewAgent` to the smoke) is **owned by task.40 Phase 4**, so the dependency was already tracked one-way; this review made it bidirectional and settled the tier-placement.

### Sequencing (recorded, no action)
- task.38 should land **after task.37** (reuses `seedColdOrigin`) — already noted.
- task.38 ↔ task.40: if task.38 lands first, it ships the six-agent core; task.40 adds the 7th core check. If task.40 lands first, task.38 includes it from the start. Either order is consistent.

### Minor (not flagged for change)
- The title still says "six … agents" while the body covers helpers — accurate for the role agents that exist today; the new notes clarify the 7th (review-tier) addition. No retitle needed (qaCodeReviewAgent doesn't exist until task.40).

---

## Changes Applied (Step 8.5)
1. ✅ Added a "Cross-task dependency — task.40" note (header blockquote) — review-tier `qaCodeReviewAgent` is a CORE check; sequencing spelled out.
2. ✅ §4 In scope — added the 7th core-check bullet.
3. ✅ Phase 3 — clarified that `qaCodeReviewAgent` (review-tier) belongs in the core Phase-2 set, NOT the optional analysis-helper bucket.

---

## Implementation Readiness Assessment

**Score:** 9/10 (unchanged from review.1)

**Recommendation:** ✅ **READY TO IMPLEMENT**

**Justification:** task.38 was already implementable; this pass only settled the task.40 cross-task scope (qaCodeReviewAgent → core check) and made the dependency bidirectional. No new blockers. Sibling task.39 needs no re-review (a live dogfood run is agnostic to which agents exist).

---

## Review Metadata
- **Reviewer:** Claude (review-task skill)
- **Review Date:** 2026-06-25
- **Review Depth:** Quick (focused, task.40-triggered)
- **Task File:** docs/tasks/task.38.task-agent-contract-smoke/task.38.task-agent-contract-smoke.md
- **Trigger:** task.40 (qa-code-review-agent) documentation
