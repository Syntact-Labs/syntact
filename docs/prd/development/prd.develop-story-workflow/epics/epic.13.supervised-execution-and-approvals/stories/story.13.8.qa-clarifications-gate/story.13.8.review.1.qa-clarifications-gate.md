# Story Review Report: Story 13.8 — `qa-clarifications` gate (FR28)

**Reviewed:** 2026-06-12
**Review Depth:** Standard
**Story Status:** Draft
**Overall Assessment:** GOOD (one continuity fix recommended before implementation)

---

## Executive Summary

Story 13.8 is a high-quality, source-accurate gate-wiring story. Every `[Source: …]` citation
was verified against HEAD and found accurate (line numbers precise or drifted ≤2). The single
material issue is a **cross-story continuity gap**: the API-Specs pseudocode persists the
operator's answers/waiver with a naive post-`suspendForApproval` `setState({ ...state })`, which is
the exact anti-pattern the accepted sibling 13.7 carries a ⚠️ comment warning against — it would
clobber the `approvalLog` entry the primitive just appended (AC5/NFR7) and re-set the cleared
suspend markers.

**Critical Issues:** 0 🚨
**Important Issues:** 2 ⚠️
**Optional Improvements:** 2 💡

**User Clarifications:** 2 questions asked and answered
**Implementation Readiness:** 8.4 / 10
**Recommendation:** ✅ READY TO IMPLEMENT — after applying the two Important fixes below.

> **Implementation Status**: ✅ All recommendations implemented — 2026-06-12

---

## User Decisions & Clarifications

### Unified Question Point: Consolidated Clarifications

**Q1: Resume-state persistence pattern (Important Finding A).** How should 13.8 persist
answers/waiver on resume given the primitive already appended `approvalLog`?

- **User Decision**: **onResolve + thread state** — mirror 13.7's `onResolve`/`appendApprovalLog`
  reconstruction, build the resolved-state object once, and thread it through the rest of `execute`.
  Rewrite the pseudocode + Task 4b/4c.
- **Impact**: ✅ Applied. The API-Specs resume block and Task 4b/4c now show the `onResolve`
  reconstruction and the resolved-state threading. Keeps the two-point in-place design (not the
  dedicated-step fallback).

**Q2: Epic three-vs-two suspend points (Optional Finding C → elevated).** Should the epic AC be
reconciled to the story's consolidated two-point design?

- **User Decision**: **Update epic AC to two points** — edit the epic's Story 13.8 AC so epic and
  story agree verbatim.
- **Impact**: ✅ Applied. The epic's Story 13.8 AC1 was updated from "three source points" to the
  consolidated two-suspend-point wording, with the schema-consolidation rationale inline.

---

## 1. Template Structure Compliance

**Status:** PASS

All required sections present: Status, Story (As a / I want / So that), Acceptance Criteria
(numbered + Integration Verification), Tasks/Subtasks (checkboxes with AC mappings), Dev Notes
(with Testing, Manual Testing Steps, Data Models, API Specifications, Design decisions, Flow,
File Locations, Rollback Plan, Technical Constraints), Change Log (table), Dev Agent Record,
QA Handoff, QA Report, Bug Reports.

- File naming ✅ `story.13.8.qa-clarifications-gate.md` (dots as structural separators, hyphens in slug).
- Tracker linkage ✅ `github_issue: 143` in frontmatter; body table link `[#143](…/issues/143)`
  consistent; parent epic `[#49](…/issues/49)`. No dedup/sync needed (already linked).
- No unfilled placeholders in core sections (the `_To be filled by the dev agent._` markers in Dev
  Agent Record / QA Handoff are expected pre-implementation).

#### Optional

- None.

---

## 2. Epic Alignment

**Status:** ALIGNED (one deviation, now reconciled per Q2)

The story implements epic §Story 13.8 / FR28 faithfully — the attributable waiver (WAIVED only with
approver + reason), the on-halt orthogonality, the autonomous-baseline (D1) preservation, and the
"no new database entities" constraint are all carried through correctly.

#### Important

- **Three-vs-two suspend points (Finding C).** Epic AC1 enumerates **three** source points
  (qa-story Phase-1 risk-context, qa-gate ambiguous-gate, qa-fix). The story consolidates the first
  two into **one** qa-gate suspend because `qaAgentOutputSchema.clarifications` is a single
  `z.array(clarificationSchema).max(12)` that folds both question categories (verified at
  `qa-gate-output.ts:75`). The story justifies this in AC1 + the Design decision. **Per Q2**, the
  epic AC has been updated to the two-point reality. _Per user decision on Q2._

### Recommendations

1. ✅ **Epic AC reconciled to two suspend points** with the schema-consolidation rationale inline. _Per Q2._

---

## 3. Technical Accuracy

**Status:** ACCURATE
**Hallucinations Detected:** 0

A full anti-hallucination sweep verified all source claims against HEAD. Highlights:

- ✅ `approval-decision.ts` — `approvalResumeSchema` is non-strict (ignores extra keys); the
  "13.7/13.8 extend, not replace, this" comment exists; `resolveApprovalOutcome` parses + throws on
  unknown decision.
- ✅ `qa-gate-output.ts` — zod-only; `clarifications: z.array(clarificationSchema).max(12)`; waiver
  shape `{ active, reason?, approved_by? }`; `serializeGateYaml` renders an active waiver.
- ✅ `qa-loop-check.ts` — `isQaGateExit` exits on WAIVED **only** with `waiver.active && reason &&
  approved_by`; `MAX_QA_CYCLES = 5`.
- ✅ `qa-loop-body-step.ts` — `.dountil` body; `qaCycleCount = (state.qaCycleCount ?? 0) + 1`
  persisted at top; Step 1/3/4/5/8/9 structure matches.
- ✅ `develop-story-workflow.ts` — `.dountil(asLinkedStep(qaLoopBodyStep), … shouldExitQaLoop(state))`.
- ✅ `state.ts` — additive convention real (`reviewClarificationAnswers` already added by 13.7);
  `qaResumePoint` / `qaStoryGateDraft` / `qaClarificationAnswers` confirmed **net-new** (not present).
- ✅ `approval-gates.ts` — `'qa-loop-body'` is a registered stage; `on-halt` is crossCutting.
- ✅ The three new payload/harness files do **not** yet exist (correct for a Draft).
- ✅ Sibling `review-clarifications-payload.ts` (13.7) and `pre-finalise-payload.ts` (13.3) exist and
  follow the pattern 13.8's new payload module mirrors.

#### Optional

- **"Destructure `suspend`, `resumeData` into `qaLoopBodyStep.execute`" (Task 4, first sub-bullet)
  is slightly imprecise (Finding B).** The current execute signature **already** destructures
  `{ state, setState, requestContext, suspend, resumeData, bail }` (`qa-loop-body-step.ts:199`). The
  task should read "**use** the already-present `suspend`/`resumeData`" rather than "add" them. Harmless
  but avoidable confusion. ✅ Reworded.

### Recommendations

1. ✅ Task 4 wording corrected to reflect that `suspend`/`resumeData` are already in the signature.

---

## 4. Completeness & Gaps

**Status:** COMPLETE (one under-specification, now filled)

ACs map cleanly to tasks (every AC referenced; IV1–IV5 each have a harness/spec assertion). Dev Notes
cover data models, the suspend mechanics, the waiver transform, file locations, testing boundary
(strip-types), rollback, and risks. Manual Testing Steps correctly frame a headless workflow
(spec + harness + typecheck, optional Studio smoke).

#### Important

- **Resume-state persistence under-specified for the continuing-body case (Finding A — see §5/§7).**
  The story specifies *what* to persist (answers, cleared `qaResumePoint`, the waiver-applied gate)
  but the shown mechanism would drop the `approvalLog` append. ✅ Filled in via Q1 — the pseudocode
  + Task 4b/4c now show the `onResolve` reconstruction and how the resolved state threads into the
  truncation/exit/qa-fix/commit continuation.

#### Optional

- **Effort estimate may be light (Finding D).** `estimated_effort_hours: 8` for a story the Dev Notes
  themselves call "the hardest variant" (suspend-inside-`.dountil` + two suspend points + counter
  idempotency + a 5-scenario harness) reads optimistic; 10–12h would not be surprising. Non-blocking
  (does not affect the gate); confirm or adjust at planning.

### Recommendations

1. ✅ Resume-persistence mechanism specified concretely (onResolve + threaded resolved state). _Per Q1._
2. 💡 Consider revisiting `estimated_effort_hours` at sprint planning.

---

## 5. Consistency & Conflicts

**Status:** CONFLICTS FOUND (one, now resolved)

#### Important — Finding A (the headline issue)

- **The API-Specs pseudocode contradicts the accepted 13.7 implementation it claims to mirror.**

  The story repeatedly states it mirrors 13.7 ("Like the sibling `review-clarifications` gate (13.7)…",
  Design decision references to "the 13.7 pattern"). But its concrete resume pseudocode
  (lines 350–371) shows:

  ```ts
  await suspendForApproval({ state, setState, resumeData, suspend }, { gate: 'qa-clarifications', buildPayload: () => ({}) });
  gate = applyWaiverDecision(state.qaStoryGateDraft!, resumeData);
  await setState({ ...state, qaResumePoint: undefined, qaClarificationAnswers: extractAnswers(resumeData) });
  ```

  The primitive's resume leg (`approval-gate-step.ts:94–100`) has already done
  `setState({ ...ctx.state, suspendedFor: undefined, pendingApproval: undefined, approvalLog:
  appendApprovalLog(…, outcome.logEntry) })`. The step's local `state` is the **pre-resolution**
  snapshot, so `setState({ ...state, … })`:
  1. **drops the `approvalLog` entry** the primitive just appended → violates **AC5 / NFR7** (the
     decision is no longer recorded); and
  2. **re-sets `suspendedFor: 'approval'` and `pendingApproval`** the primitive just cleared → risks
     a stuck/re-suspended run.

  13.7 solved exactly this — `review-story-step.ts:56–61` carries a ⚠️ comment ("onResolve (not a
  naive second setState): the primitive's resume leg already appended the decision … The closure
  `state` here is the PRE-resolution snapshot …") and uses the `onResolve` hook to reconstruct the
  resolved state with `appendApprovalLog(s.approvalLog, outcome.logEntry)` in the same write
  (`review-story-step.ts:69–76`).

  **Added 13.8 nuance:** 13.7 simply `return`s after `onResolve`; 13.8 must **continue** the loop
  body (truncation → `isQaGateExit` → qa-fix → commit/push). So the resolved-state object built in
  `onResolve` must also be the object the rest of `execute` reads from — it has to be threaded
  through, not just written. The pseudocode did not show this.

  **Resolution (per Q1):** ✅ Pseudocode + Task 4b/4c rewritten to use the `onResolve` reconstruction
  and to thread the resolved state through the continuation. Two-point in-place design retained
  (dedicated-step fallback not taken). _Per user decision on Q1._

### Recommendations

1. ✅ Resume block rewritten to the 13.7 `onResolve` + `appendApprovalLog(outcome.logEntry)` pattern,
   with the resolved-state object threaded into the continuing body. _Per Q1._

---

## 6. Quality & Clarity

**Clarity Scores:**

- Story Statement: 9/10
- Acceptance Criteria: 9/10 (measurable, IV-backed)
- Tasks/Subtasks: 9/10 (granular, AC-mapped; the one gap was the resume mechanism, now fixed)
- Dev Notes: 9/10 (exceptional sourcing + risk analysis)
- Testing Guidance: 10/10 (strip-types boundary, harness scenarios enumerated)

**Overall Clarity:** 9/10

The story is unusually well-researched — the "Edge Cases / Key Risks" and "Design decision" sections
pre-empt the real implementation hazards (double-increment, agent re-run, multi-point disambiguation,
suspend-inside-`.dountil`). Scope is appropriate for one story; no split recommended.

#### Optional

- None beyond Finding D (effort estimate).

---

## 7. Previous Story Context

**Status:** ISSUES FOUND (one, now resolved — see Finding A)

13.8 correctly inherits the 13.1 registry, the 13.2 primitive, and the Epic-12 State fields. It claims
to mirror the accepted 13.7. The one continuity miss was the `onResolve` lesson (Finding A): 13.7's
hard-won fix for persisting extra state after the primitive's resume-leg `setState` was not carried
into 13.8's pseudocode. ✅ Now incorporated.

Other continuity facts verified sound: the strip-types test boundary, the additive-only State
convention (13.7's `reviewClarificationAnswers` is the live precedent), and the "gate lives inside the
existing step" approach (13.7 inside `reviewStoryStep`, 13.8 inside `qaLoopBodyStep`).

### Recommendations

1. ✅ 13.7's `onResolve` persistence pattern adopted. _Per Q1._

---

## 8. Summary of Recommendations

### Must Fix (Critical) — 0

_None._

### Should Fix (Important) — 2

1. ✅ **Adopt 13.7's `onResolve` resume-persistence pattern** (Finding A) — rewrite the API-Specs
   pseudocode + Task 4b/4c so answers/waiver are persisted via the primitive's `onResolve` hook with
   `appendApprovalLog(outcome.logEntry)`, and the resolved-state object is threaded through the
   continuing loop body. _Applied per Q1._
2. ✅ **Reconcile the epic AC to two suspend points** (Finding C) — update epic §Story 13.8 AC1.
   _Applied per Q2._

### Consider (Optional) — 2

1. ✅ Reword Task 4's "destructure `suspend`/`resumeData`" to "use the already-present …" (Finding B).
2. 💡 Revisit `estimated_effort_hours: 8` at planning — likely 10–12h given the resume-idempotency
   complexity (Finding D).

---

## Implementation Readiness Assessment

**Score:** 8.4 / 10

**Scoring Breakdown:**

- Template Compliance: 10/10
- Epic Alignment: 9/10
- Technical Accuracy: 9/10
- Completeness: 9/10
- Consistency: 7/10 → (post-fix 9/10)
- Quality & Clarity: 9/10
- Previous Story Continuity: 7/10 → (post-fix 9/10)

(Floor gate not triggered — Technical Accuracy and Completeness both ≥ 6.)

**Confidence Level for Successful Implementation:** High

**Recommendation:** ✅ **READY TO IMPLEMENT** — score ≥ 8, zero critical issues. With the two
Important fixes applied (per Q1/Q2), the story's authoritative guidance no longer points the dev at
the `approvalLog`-clobbering anti-pattern.

**Justification:** The story is source-accurate and complete; the only material risk was a documented
anti-pattern in the resume pseudocode, which has been corrected to the proven 13.7 approach.

---

## Next Steps

1. Read Dev Notes thoroughly — especially the "Design decision — where the gate suspends" and the
   "Edge Cases / Key Risks" before touching `qaLoopBodyStep`.
2. Prove the suspend-inside-`.dountil` multi-point round-trip in `qa-clarifications-gate.harness.ts`
   **before** wiring the production step (the story's own instruction). If it does not round-trip
   cleanly, fall back to the dedicated-step split.
3. Run `/develop` to begin implementation.

---

## Review Metadata

- **Reviewer:** review-story (interactive)
- **Review Date:** 2026-06-12
- **Review Depth:** Standard
- **Story File:** docs/prd/development/prd.develop-story-workflow/epics/epic.13.supervised-execution-and-approvals/stories/story.13.8.qa-clarifications-gate/story.13.8.qa-clarifications-gate.md
- **Parent Epic:** epic.13.supervised-execution-and-approvals.md
- **Architecture Docs / Source Consulted:** approval-decision.ts, approval-gate-step.ts, approval-gates.ts, qa-gate-output.ts, qa-fix-output.ts, clarification.ts, qa-loop-check.ts, qa-loop-body-step.ts, develop-story-workflow.ts, state.ts, review-story-step.ts (13.7), review-clarifications-payload.ts, resume-run.ts
