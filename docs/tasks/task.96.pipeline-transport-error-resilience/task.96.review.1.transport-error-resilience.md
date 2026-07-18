# Task Review Report: Task 96 — Pipeline resilience to transient model-API transport errors

**Reviewed:** 2026-07-10
**Review Depth:** Standard
**Task Status:** Planned
**Overall Assessment:** GOOD

> **Implementation Status**: ✅ All 8 recommendations implemented — 2026-07-10

---

## Executive Summary

Task 96 is a well-sourced, technically accurate infrastructure task derived from a real dogfood
regression (`docs/testing/dogfood-run-2026-07-10.md`, run `d38229bd`). Every file path, symbol, line
reference, and error signature in the document was verified against the live codebase and holds up. The
task's two-gap framing (no survivable degradation + infra-crash-mis-reported-as-QA-FAIL) is correct and
the fix direction is sound. The main weaknesses were (1) an under-specified design tension in SC3/SC4 —
`infra-error` fits neither existing terminal-reason bucket — and (2) an incomplete "Key files / seams"
list that omitted the single most relevant seam (`run-outcome.ts`). Both are now resolved, and the lean
format has been fleshed out with an Implementation Plan, Testing Strategy, Rollback Plan, and Progress
Tracking.

**Critical Issues:** 0 🚨
**Important Issues:** 4 ⚠️
**Optional Improvements:** 3 💡

**User Clarifications:** 4 questions asked and answered
**Implementation Readiness:** 9/10
**Recommendation:** READY TO IMPLEMENT

---

## User Decisions & Clarifications

### Q1: SC2 retry placement
- **User Decision:** New wrapper layered **above** `generateStructured`, applied to all model-calling stages.
- **Impact:** Resolves the SC2 hedge; covers develop/finalise/review, not just QA; keeps
  `generateStructured`'s documented structured-output-only contract intact. SC2 rewritten accordingly.

### Q2: `infra-error` outcome model
- **User Decision:** Pre-gate branch in `run-e2e-live.ts`, mirroring the task.82 suspended-terminal
  precedent. `infra-error` added to the enum but **not** to `NON_ACCEPT_TERMINAL_REASONS`.
- **Impact:** Reuses a proven pattern, avoids invasively re-typing the binary `RunOutcome`, and cleanly
  yields the desired inconclusive (neither accepted nor regression) semantics. SC3/SC4 rewritten.

### Q3: Missing template sections
- **User Decision:** Add phased Implementation Plan + Testing Strategy + Rollback Plan + Progress Tracking.
- **Impact:** Task is now executable by the develop-task pipeline with concrete, ordered phases.

### Q4: Tracker linkage
- **User Decision:** Sync to GitHub.
- **Impact:** Issue [#387](https://github.com/Gamaroff/syntact/issues/387) created, added to board (P1),
  `github_issue: 387` written to frontmatter + body cross-reference.

---

## 1. Template Structure Compliance

**Status:** ISSUES FOUND (resolved)

### Important
- **Missing Implementation Plan / Testing Strategy / Rollback Plan / Progress Tracking** — the task used a
  lean SC-driven format. → **Fixed:** all four sections added (per Q3).
- **`github_issue: null`** — no tracker linkage. → **Fixed:** issue #387 created and linked (per Q4).

### OKF frontmatter conformance
- `type: task` ✓ · `description` present ✓ (thorough) · `tags` is a list ✓ · `estimated_effort_hours: 6` ✓.
  No conformance issues.

---

## 2. Technical Accuracy

**Status:** ACCURATE
**Hallucinations Detected:** 0

Every technical claim was verified against the codebase:

| Claim | Verification |
|---|---|
| `generateStructured` only retries empty structured output; transport errors propagate | ✓ Confirmed — doc at `require-agent-object.ts:53-55` |
| `qaStoryAgent` call via `generateStructured` in `qa-loop-body-step.ts` | ✓ `qa-loop-body-step.ts:1149` |
| `findings-to-task-stub.ts` `gateReasonSection` reads `findings[0].gateReason` + `topFindings` | ✓ line 62-70 |
| `run-e2e-live.ts` structural-regression `accepted` check | ✓ `classifyRunOutcome` at line 368; baseline `terminalReason:'completed'` |
| `terminalReason` plumbing + `classifyCleanup` precedent | ✓ `approval-gate-step.ts`, `pipeline-state.ts:70` |
| Error signatures (ETIMEDOUT, ConnectTimeoutError, undici) | ✓ Match the dogfood report verbatim |

### Important (accuracy/completeness)
- **Omitted primary seam.** The "Key files" list pointed at `approval-gate-step.ts` (`classifyCleanup`) as
  the `terminalReason` precedent but omitted `src/mastra/pipeline/agents/run-outcome.ts` —
  `classifyRunOutcome` + `NON_ACCEPT_TERMINAL_REASONS` + the enum-sync spec — which is the **actual**
  SC3/SC4 seam, and `pipeline-state.ts` (the enum that must gain `infra-error`). → **Fixed:** both added to
  "Key files / seams" with the sync-check note.

---

## 3. Implementation Plan Completeness

**Status:** COMPLETE (after fixes)

### Important
- **SC3/SC4 under-specified the three-way outcome tension.** `classifyRunOutcome` is binary
  (`accepted: true/false`) and `NON_ACCEPT_TERMINAL_REASONS` is spec-locked to the enum. An `infra-error`
  reason belongs to neither bucket: adding it to the non-accept set yields `accepted=false` (the exact
  trend pollution SC4 exists to prevent); leaving it out makes it look like `completed` (a false
  acceptance). → **Fixed:** SC3/SC4 now specify enum-only membership + the pre-gate branch (per Q2), and a
  4-phase Implementation Plan makes the ordering explicit (classifier → wrapper → terminal state → gate).

### Optional
- **Partial `tokenUsage` capture is best-effort.** The crash reported `tokenUsage=null` ("no agent calls
  recorded"); if usage is only assembled at run end, partial capture may be non-trivial. SC3 now labels it
  best-effort — acceptable.

---

## 4. Consistency & Completeness

**Status:** CONSISTENT

- Overview, Two-Gaps, SC, and Non-goals are internally aligned; Non-goals correctly fences off "changing
  genuine substantive QA-FAIL handling," which directly protects the `NON_ACCEPT_TERMINAL_REASONS`
  semantics.
- Testing Strategy (added) maps 1:1 to SC1/SC2/SC3/SC5 + the SC2/SC3 injection harness and SC6 gates.

### Optional
- **Cleanup disposition for `infra-error` was unspecified.** FR23/D2 cleanup keys on `terminalReason`
  (`absent ⇒ preserve`). → Added a recommendation to **preserve** the branch on an infra terminal so
  partial work is inspectable/recoverable.

---

## 5. Risk & Rollback Assessment

**Status:** ADEQUATE (after fixes)

- The task's own Risk section correctly identifies the shared-seam + terminal-state blast radius and the
  right mitigations (bounded retries, additive enum member, fixture-injected tests). A concrete Rollback
  Plan is now added, keyed on the two realistic failure triggers (false-positive transport classification;
  spurious `infra-error` entry) with revert + verification steps.

---

## Summary of Recommendations

### Must Fix (Critical) — 0
_None._

### Should Fix (Important) — 4 · all applied
1. Add `run-outcome.ts` + `pipeline-state.ts` enum + spec-sync to "Key files / seams". ✅
2. Resolve the SC3/SC4 three-way tension — enum-only `infra-error` + pre-gate branch (Q2). ✅
3. Resolve the SC2 retry-placement hedge — new wrapper above the seam (Q1). ✅
4. Add Implementation Plan / Testing Strategy / Rollback / Progress Tracking; link GitHub issue. ✅

### Consider (Optional) — 3 · applied
1. Best-effort partial `tokenUsage` note in SC3. ✅
2. `infra-error` cleanup = preserve (FR23/D2). ✅
3. Phase ordering makes the risky terminal-state change land last. ✅

---

## Implementation Readiness Assessment

**Score:** 9/10

- Template Compliance: 9/10 · Technical Accuracy: 10/10 · Implementation Clarity: 9/10 ·
  Consistency: 9/10 · Risk Management: 9/10

**Confidence Level:** High

**Recommendation:** ✅ **READY TO IMPLEMENT** — no critical issues; all important/optional items applied.

**Justification:** The task was already accurate and well-motivated; the review closed the one genuine
design gap (the inconclusive-outcome model) with a decision grounded in an existing in-repo precedent, and
filled the structural gaps needed for the develop-task pipeline.

---

## Next Steps

1. `/develop-task docs/tasks/task.96.pipeline-transport-error-resilience/task.96.pipeline-transport-error-resilience.md`
2. Execute Phases 1→4 in order; check off Progress Tracking as each lands.
3. Prove SC2/SC3 with the transport-error injection harness (no live-outage dependency).

---

## Review Metadata

- **Reviewer:** Claude (review-task skill)
- **Review Date:** 2026-07-10
- **Review Depth:** Standard
- **Task File:** `docs/tasks/task.96.pipeline-transport-error-resilience/task.96.pipeline-transport-error-resilience.md`
- **Seams verified:** `require-agent-object.ts`, `qa-loop-body-step.ts`, `run-outcome.ts`,
  `pipeline-state.ts`, `approval-gate-step.ts`, `run-e2e-live.ts`, `findings-to-task-stub.ts`,
  `dogfood-cycle-core.ts`
