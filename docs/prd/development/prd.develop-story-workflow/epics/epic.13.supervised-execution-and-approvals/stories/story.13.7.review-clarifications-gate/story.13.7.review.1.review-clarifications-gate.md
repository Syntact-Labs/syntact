# Story Review Report: Story 13.7 — `review-clarifications` gate (FR27)

**Reviewed:** 2026-06-12
**Review Depth:** Thorough (interactive, source-verified against HEAD)
**Story Status:** Draft
**Overall Assessment:** EXCELLENT

---

## Executive Summary

Story 13.7 wires the FR27 `review-clarifications` gate into `reviewStoryStep` by applying the Story 13.2 `suspendForApproval` primitive and the Story 13.1 `gatesForStage` registry at the FR5 review stage. It is one of the most accurately sourced stories reviewed in this epic: **every** `[Source: file:line]` citation was independently verified against the actual codebase and the parent epic/PRD — and all but one checked out exactly. The single substantive technical risk is a **resume-pass `setState` ordering hazard** in the story's normative API-spec pseudocode that, if copied verbatim, would silently clobber the primitive's `approvalLog` append and pending-marker clearing (the mandated harness IV1 would catch it, but the reference snippet actively misleads the implementer).

**Critical Issues:** 0 🚨
**Important Issues:** 2 ⚠️
**Optional Improvements:** 3 💡

**User Clarifications:** 0 questions needed — the story is unambiguous and well-specified; findings are concrete recommendations, not decisions requiring product input.
**Implementation Readiness:** 9/10
**Recommendation:** ✅ READY TO IMPLEMENT (apply the two important fixes to the spec text first; no scope or design change required)

> **Implementation Status**: ✅ All recommendations implemented — 2026-06-12. Status promoted Draft → Ready for Development.

---

## User Decisions & Clarifications

### Unified Question Point: Consolidated Clarifications

No clarifying questions were required. The story's requirements, ACs, IVs, and design decisions are internally consistent and fully traceable to the epic (§Story 13.7) and PRD (FR27/FR6/FR19). The findings below are actionable corrections to the implementation guidance, not ambiguities needing user resolution.

Output format selected: **Comprehensive report** (this file).

---

## 1. Template Structure Compliance

**Status:** PASS

- All required sections present: Status, Story, Acceptance Criteria (+ Integration Verification), Tasks/Subtasks, Dev Notes (with Testing Requirements + Manual Testing Steps), Change Log, Dev Agent Record, QA Handoff, QA Report, Bug Reports.
- File naming correct: `story.13.7.review-clarifications-gate.md` (DOTS as structural separators, hyphens within the name).
- Tracker linkage intact: `github_issue: 142`; body cross-reference `[#142](https://github.com/Gamaroff/syntact/issues/142)` matches frontmatter; parent epic `[#49]` referenced.
- `estimated_effort_hours: 8` present; dependencies `["13.1", "13.2"]` correct.
- Mermaid sequence diagram present with the required YAML metadata/assumptions block (Step 6.5: **pass** — syntactically valid, time-order correct, no architectural violations; actors map to real components).
- Manual Testing Steps present and correctly framed as the headless spec+harness+typecheck path.

#### Critical / Important / Optional

None.

---

## 2. Epic Alignment

**Status:** ALIGNED

Verified against `epic.13.supervised-execution-and-approvals.md` and `prd.develop-story-workflow.md`:

- **Title** matches the epic Stories Breakdown verbatim: *"`review-clarifications` gate (restores the review interview, FR27)"* (Medium priority). ✅
- **Dependencies** 13.1 + 13.2 are consistent with the epic's "no forward dependencies" layering (input/registry → generic primitive → concrete gates). ✅
- **FR27** quoted accurately — structured `{ question, header, options }[]`, ≤3 batches of 1–4, QP1→QP2→QP3 grouping, suspend + `resumeSchema`-validated answers feeding both review edits and the develop stage (FR6). ✅
- **FR19** autonomous-baseline-preservation, **FR6** develop-context threading, **FR5** review stage, **NFR7/NFR8/NFR10** all exist and match the story's usage. ✅
- 13.7 is correctly characterized as the first **question/answer** gate, distinct from the approve/deny gates 13.3 (`pre-finalise`) and 13.4 (`on-halt`). ✅
- Epic Compatibility Requirements confirm "no new database entities" / additive-only / no migration — exactly as the story claims for the `reviewClarificationAnswers` field. ✅

#### Critical / Important / Optional

None.

---

## 3. Technical Accuracy

**Status:** ISSUES FOUND (minor)
**Hallucinations Detected:** 0

Every technical claim was traced to source. Confirmed TRUE against HEAD:

- `approval-decision.ts:14-26` — the reserved comment *"the clarifications gates (13.7/13.8) reuse approve/deny and EXTEND the resume payload with answers"* / *"13.7/13.8 extend, not replace, this"* exists verbatim. `approvalResumeSchema` is `{ decision, note? }`, non-strict (extra keys ignored). `.parse` throws on a bogus decision; the proceed branch sets no `terminalReason`. ✅
- `approval-gate-step.ts` — `suspendForApproval(ctx, opts)` is the documented two-phase primitive; first pass sets `suspendedFor='approval'`+`pendingApproval`, resume pass validates, appends `approvalLog`, and clears markers. Options shape includes `{ gate, buildPayload, resumeLabel }`. ✅
- `approval-gates.ts:72-82` — `gatesForStage(stage, gates)` returns the filtered gate list. ✅
- `review-story-step.ts` — current `execute` destructures `{ state, setState, requestContext }`, calls `reviewAgent.generate`, checks `out.halt`, calls `appendStageTransition({ ..., stage: 'review' })`; **no** existing suspend/resume logic. ✅
- `clarification.ts:19-42` — `clarificationSchema` is exactly `{ question, header, options:{label,description}[] }` (`.min(2).max(4)`); `Clarification` type and `isValidClarificationBatching` (≤3×4) exist. ✅
- `review-output.ts:60` — `clarifications: z.array(clarificationSchema).max(12).describe('Structured clarifications — always produced (AC4)')`; re-exports the `Clarification` type. ✅
- `develop-loop-body-step.ts` — the `if (iterNum === 1)` branch assembles `developPrompt` (via `.filter(Boolean).join('\n\n')`), reads no `reviewClarificationAnswers` today. ✅
- `develop-story-workflow.ts:124-127` — review runs as a `.branch` (`skipReviewStep` on `reviewSkip===true`, else `reviewStoryStep`) wrapped in `asLinkedStep`; `.dountil` at :140 reads `state`. ✅
- `approval-gate-step.harness.ts` + `resumeDevelopStoryRun` (`../../workspace/develop-story/resume-run`) + sibling `pre-finalise-payload.ts` all exist exactly where claimed. ✅
- `state.ts` — `approvalGates`/`suspendedFor`/`pendingApproval`/`approvalLog` present; `reviewClarificationAnswers` correctly **absent** (this story adds it); additive convention (10.4/10.5/11.3) holds. ✅
- **IV3 scaffolding is real:** `weatherAgent`, `weather-tool`, `weatherScorer`/`answerRelevancyScorer`, and the `MastraCompositeStore` are genuinely registered in `src/mastra/index.ts` — so IV3's "load and run unchanged" is a valid regression assertion, **not** a copied template artifact. ✅

### Issues

#### Important

- **(T3-IMP-1) Resume-pass `setState` clobbers the primitive's writes — the normative API-spec pseudocode is subtly wrong.**
  - **Location:** Dev Notes › API Specifications, lines 289–292 (and mirrored in the plan's Task 4, plan lines 182–192).
  - **Evidence:** `suspendForApproval`'s resume leg (`approval-gate-step.ts:94-100`) performs its own
    `setState({ ...ctx.state, suspendedFor: undefined, pendingApproval: undefined, approvalLog: appendApprovalLog(...) })`.
    The story then shows a **second** call: `await setState({ ...state, reviewClarificationAnswers: extractAnswers(resumeData) })` (line 291) using the **stale, closure-captured `state`** — whose `suspendedFor` is still `'approval'`, `pendingApproval` is still set, and `approvalLog` lacks the just-appended entry. If `setState` is replace-style (and `...state` re-spreads the pre-resolution values regardless), this reverts the primitive's resume-pass mutations: **the `approvalLog` entry is dropped and the pending markers are restored.** That directly contradicts AC4 ("answers are recorded in `approvalLog`") and harness IV1 ("`approvalLog` gains one entry", "pending markers cleared").
  - **Why it matters:** This is the first gate that must persist *additional* state on the resume pass beyond what the primitive writes — there is no proven sibling pattern (13.3 is pure approve/deny, single `setState`). The plan flags the hazard in prose ("re-read latest state … whichever the engine's `setState` semantics make atomic. Verify in the harness."), but the **story's normative `ts` block shows the clobbering form without the caveat**, so a dev implementing from the story will copy it.
  - **Recommendation:** Use the primitive's purpose-built **`onResolve` hook** (`approval-gate-step.ts:38-49`, fires AFTER the resume-pass `setState`) to persist the answers in a single, correctly-ordered write — e.g. pass `onResolve` (or a follow-on `setState` that merges onto the *post-primitive* state, not the stale closure value). At minimum, replace the lines 289–292 pseudocode with the `onResolve`-based form (or annotate it as illustrative-only) and make **harness IV1's `approvalLog.length===1` + cleared-markers assertions the explicit gate** that proves whichever approach is chosen. This is a spec-text fix — no design or scope change.

#### Optional

- **(T3-OPT-1) NFR8 source citation is imprecise.**
  - **Location:** Technical Constraints, lines 494–495: *"The existing `SensitiveDataFilter` keeps snapshot/trace clean. [Source: NFR8; state.ts:247-254]"*.
  - **Evidence:** `state.ts:247-254` is the `pendingApproval` field definition (`payload: z.unknown()`) — there is **no** `SensitiveDataFilter` there; that processor lives at the Mastra observability/telemetry layer, not in `state.ts`.
  - **Impact:** Low — the NFR8 guarantee itself holds (the payload structurally carries only questions, and Task 3 adds a structural no-secret-key test). Only the supporting line citation is wrong.
  - **Recommendation:** Drop the `state.ts:247-254` cite (or repoint it to the actual filter config) and lean on the structural NFR8 test as the evidence.

---

## 4. Completeness & Gaps

**Status:** COMPLETE

- Every AC (1–5) and IV (1–4) maps to at least one task; tasks carry `(AC: …)` annotations and explicit `IVn` mapping (Task 6). No orphaned ACs.
- File locations are concrete (full paths for all new/modified/untouched files). Testing strategy is explicit and respects the strip-types boundary (pure module → `.spec.ts`; `@mastra/core` importers → `tsc --noEmit` + `*.harness.ts`).
- The two real design risks are surfaced and have a documented fallback: **(a)** suspend-from-inside-a-`.branch`-arm (Task 6 mandates proving the round-trip; fallback = dedicated post-branch linear step), and **(b)** resume idempotency (guard the agent call behind `resumeData === undefined`).
- Rollback Plan, Technical Constraints, and Data Models sections are thorough and accurate.

#### Critical / Important / Optional

- **(T4-OPT-1)** The branch-arm-suspend risk (Dev Notes lines 310–318) is the single highest-uncertainty item. It is correctly flagged with a fallback, but consider adding a one-line **explicit go/no-go checkpoint** to Task 6 ("if the `.branch`-arm resume does not reach `status==='success'`, STOP and take the post-branch fallback before touching `review-story-step.ts`") so the harness genuinely gates the production wiring rather than being run after the fact.

---

## 5. Consistency & Conflicts

**Status:** CONSISTENT

- ACs ↔ tasks ↔ Dev Notes ↔ Flow diagram all agree on the activation predicate (`gatesForStage('review-story', approvalGates).includes('review-clarifications') && out.clarifications.length > 0`), the superset resume schema, and the additive State field.
- Naming is consistent with siblings: `review-clarifications-payload.ts` sits cleanly alongside `approval-decision.ts` (13.2), `approval-gates.ts` (13.1), and `pre-finalise-payload.ts` (13.3).
- One internal tension, already noted as **T3-IMP-1**: the API-spec resume pseudocode (lines 290–292) is inconsistent with AC4/IV1's recorded-`approvalLog` requirement. Resolving T3-IMP-1 removes it.

#### Critical / Important / Optional

None beyond the T3-IMP-1 cross-reference above.

---

## 6. Quality & Clarity

**Clarity Scores:**

- Story Statement: 10/10
- Acceptance Criteria: 9/10 (specific, testable, each IV names exact state predicates)
- Tasks/Subtasks: 9/10 (concrete, sequenced, AC-mapped, with inline source cites)
- Dev Notes: 9/10 (exceptional depth; the design-decision sections are model-quality)
- Testing Guidance: 10/10

**Overall Clarity:** 9/10

### Issues

#### Optional

- **(T6-OPT-1)** Scope/size: 7 tasks but tightly coupled to a single ~8h PR with one cohesive concern (wire one gate). **No split recommended** — splitting would fragment an atomic suspend/resume/thread change.

---

## 7. Previous Story Context

**Status:** CONSISTENT

The carry-forward from 13.1/13.2/13.3 is accurate and well-documented (Previous Story Insights, lines 195–228): the primitive is the whole HITL mechanism, the resume superset is a *documented* extension (verified in `approval-decision.ts`), the agent already emits `clarifications` unconditionally (verified in `review-output.ts`), and the strip-types test boundary is correctly applied. The "bail()/teardown is not this gate's concern" reasoning is sound — a clarifications proceed never tears down (confirmed: the proceed branch in `approval-decision.ts` sets no `terminalReason`).

---

## 8. Summary of Recommendations

### Must Fix (Critical) — 0

_None._

### Should Fix (Important) — 2

1. ✅ **(T3-IMP-1)** Rewrite the API-spec resume pseudocode to persist `reviewClarificationAnswers` via the primitive's `onResolve` hook, reconstructing the resolved state from `outcome.logEntry` with `appendApprovalLog` so it cannot clobber the primitive's `approvalLog` append + marker clearing. Harness IV1's `approvalLog.length===1` + cleared-markers assertions named as the explicit proof. Task 4's "Resume pass" subtask updated to match. *(Applied 2026-06-12.)*
2. ✅ **(T3-OPT-1)** NFR8 citation corrected (lines were 494–495) — removed the inaccurate `state.ts:247-254` `SensitiveDataFilter` cite; now leans on the structural no-secret-key test in Task 3. *(Applied 2026-06-12.)*

### Consider (Optional) — 3

1. ✅ **(T4-OPT-1)** Added an explicit STOP/go-no-go checkpoint to Task 6 for the `.branch`-arm-suspend round-trip before wiring production. *(Applied 2026-06-12.)*
2. **(T3-OPT-1)** (folded into Important #2 above).
3. **(T6-OPT-1)** None required on scope — confirmed single cohesive story; no split.

---

## Implementation Readiness Assessment

**Score:** 9/10

**Scoring Breakdown:**

- Template Compliance: 10/10
- Epic Alignment: 10/10
- Technical Accuracy: 8/10 (one misleading reference snippet + one imprecise citation; zero hallucinations)
- Completeness: 9/10
- Consistency: 9/10
- Quality & Clarity: 9/10
- Previous Story Continuity: 9/10

**Floor gate:** Not triggered (Technical Accuracy 8 ≥ 6 and Completeness 9 ≥ 6).

**Confidence Level for Successful Implementation:** High

**Recommendation:** ✅ **READY TO IMPLEMENT**

**Justification:** Score ≥ 8 with zero critical issues. The two important findings are corrections to *spec text* (a reference snippet and a citation), not gaps in design, scope, or feasibility — and the story's own mandated harness assertions (IV1) already encode the correctness check that the T3-IMP-1 fix targets.

---

## Next Steps

The story is ready for `/develop`. Before/while implementing:

1. Apply T3-IMP-1: persist answers on resume via `onResolve` (or a post-primitive merge), never a second `setState({ ...state, … })` on the stale closure state.
2. Apply T3-OPT-1: fix the NFR8 citation.
3. Treat Task 6's `.branch`-arm-suspend round-trip as a hard gate (T4-OPT-1) — if it doesn't round-trip, take the documented post-branch fallback before editing `review-story-step.ts`.

---

## Review Metadata

- **Reviewer:** Claude (review-story, interactive)
- **Review Date:** 2026-06-12
- **Review Depth:** Thorough
- **Story File:** docs/prd/development/prd.develop-story-workflow/epics/epic.13.supervised-execution-and-approvals/stories/story.13.7.review-clarifications-gate/story.13.7.review-clarifications-gate.md
- **Parent Epic:** epic.13.supervised-execution-and-approvals.md
- **Architecture/Source Docs Consulted:** approval-decision.ts, approval-gate-step.ts, approval-gates.ts, review-story-step.ts, clarification.ts, review-output.ts, develop-loop-body-step.ts, develop-story-workflow.ts, state.ts, index.ts, approval-gate-step.harness.ts, pre-finalise-payload.ts, prd.develop-story-workflow.md (FR5/FR6/FR19/FR27/NFR7/NFR8/NFR10), epic.13 Stories Breakdown + Compatibility Requirements
