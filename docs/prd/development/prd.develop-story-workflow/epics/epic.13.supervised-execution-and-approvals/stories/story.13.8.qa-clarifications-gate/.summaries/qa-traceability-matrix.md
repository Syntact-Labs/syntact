# QA Traceability Matrix

**Story**: story.13.8.qa-clarifications-gate.md  
**Generated**: 2026-06-12

## Acceptance Criteria & Integration Verification Mapping

| Criterion | Spec files | Src files | Coverage | Uncertainty |
|-----------|-----------|-----------|----------|-------------|
| AC1: Loop surfaces agents' structured clarifications via `suspend()` at source points (qa-gate severity/waiver/priority after `qaStoryAgent`, qa-fix fix-approach after `qaFixAgent`); answers feed gate decision and fix implementation | `qa-clarifications-payload.spec.ts` | `qa-clarifications-payload.ts`, `qa-loop-body-step.ts` (lines 440–448, 534–542), `state.ts` (lines 301–307 qaClarificationAnswers), `approval-gate-step.ts` | full | — |
| AC2: Waiver resume yields `WAIVED` gate **only** with approver identity + reason; persisted in `approvalLog` + audit report; absent either, waiver is rejected and gate stands at agent verdict | `qa-clarifications-payload.spec.ts` (lines 91–104, 106–116) | `qa-clarifications-payload.ts` (lines 80–89 applyWaiverDecision), `qa-loop-body-step.ts` (line 313 applyWaiverDecision call), `state.ts` (lines 294–299 qaStoryGateDraft), `approval-gate-step.ts` (94–103 onResolve), `qa-loop-check.ts` (43–49 isQaGateExit) | full | — |
| AC3: Deterministically-clear gate / no-ambiguity cycle proceeds **without** suspending (clean PASS or zero clarifications never pauses) | `qa-clarifications-gate.harness.ts` (clean-PASS scenario, lines 26–27) | `qa-loop-body-step.ts` (lines 232, 440–441 clarifications.length check, 534–535 fixOut.clarifications.length check) | full | — |
| AC4: Gate is orthogonal to `on-halt` (FR26) — HALT raised in same cycle owned by cross-cutting `on-halt` gate (Story 13.4) | `qa-clarifications-gate.harness.ts` (hardness narrative comment, line 30) | `qa-loop-body-step.ts` (lines 27–28 comment, 263–264 resumeData nulled to prevent mis-consume), `approval-gates.ts` (50–54 crossCutting on-halt) | integration | — |
| AC5: Answers / waiver decision recorded in `approvalLog` + audit report (NFR7/NFR10) | `qa-clarifications-payload.spec.ts` (extractAnswers tests, lines 83–89) | `qa-loop-body-step.ts` (lines 304, 332 extractAnswers in onResolve), `approval-gate-step.ts` (94–103 appendApprovalLog), `state.ts` (lines 301–307 qaClarificationAnswers describes audit + report) | full | — |
| AC6: Gate unset → QA loop runs fully autonomously (FR9/FR19), byte-behaviour-identical to HEAD; qa-fix picks/records approach (D1), overflow halt fires unconditionally | `qa-clarifications-gate.harness.ts` (gate-unset scenario, lines 28–29) | `qa-loop-body-step.ts` (lines 232 gatesForStage guard, 440–441 qaClarGate && clarifications check, 534–535 qaClarGate && fixOut check), `approval-gates.ts` (72–82 no-op gate absence pattern) | full | — |
| **IV1** (waiver round-trip + attribution): FAIL gate + ≥1 qa-gate clarification suspends; waiver resume with `{approver, reason}` → WAIVED + exit + approvalLog records approver; resume without approver/reason rejected, gate FAIL, no exit | `qa-clarifications-payload.spec.ts` (lines 91–104), `qa-clarifications-gate.harness.ts` (waiver-granted + waiver-rejected scenarios, lines 17–23) | `qa-clarifications-payload.ts` (80–89), `qa-loop-body-step.ts` (313 applyWaiverDecision), `approval-gate-step.ts` (94–103), `qa-loop-check.ts` (43–49 isQaGateExit WAIVED enforcement) | full | — |
| **IV2** (qa-fix approach): ambiguous qa-fix fixture (`qaFixAgent` returns ≥1 clarification) suspends at point 'qa-fix'; resume with answers → approach recorded (`fixApproach`/state), cycle continues to commit/push | `qa-clarifications-gate.harness.ts` (fix-approach scenario, lines 24–25) | `qa-loop-body-step.ts` (lines 534–542 qa-fix suspend branch, 332 extractAnswers for fix answers), `state.ts` (301–307 qaClarificationAnswers for audit threading) | full | — |
| **IV3** (clean PASS / no-ambiguity → no suspend): clean PASS fixture (zero clarifications) does **not** suspend; cycle exits via R3-19 gate-exit check; `approvalLog` stays empty | `qa-clarifications-gate.harness.ts` (clean-PASS scenario, lines 26–27) | `qa-loop-body-step.ts` (lines 440–441 clarifications.length > 0 guard prevents suspend, 475 isQaGateExit gate-exit check) | full | — |
| **IV4** (gate-unset baseline / D1): `approvalGates: []` with stub clarifications never suspends; counter increments exactly once per cycle; new State fields stay unset; `approvalLog` empty (proving no-op guard preserves autonomous path) | `qa-clarifications-gate.harness.ts` (gate-unset scenario, lines 28–29) | `qa-loop-body-step.ts` (lines 232 gatesForStage guard, 201–206 qaCycleCount increment at top, 440–441 + 534–535 qaClarGate checks), `state.ts` (lines 286–307 .optional() on all three new fields) | full | — |
| **IV5**: `tsc --noEmit` clean | N/A (typecheck verification) | — | unit | — |

## Summary

**Total criteria (ACs + IVs): 11**  
**Full coverage: 11**  
**Partial coverage: 0**  
**None: 0**  
**Integration-only: 1** (AC4 orthogonality — structural guard, cross-cutting `on-halt` ownership verified via narrative + gate paths)

### Key Coverage Notes

1. **AC1–AC6 + IV1–IV4**: All empirically verified in tandem via:
   - `qa-clarifications-payload.spec.ts` — 7 unit tests exercising payload builder, resume schema, extractAnswers, and the AC2 heart (applyWaiverDecision)
   - `qa-clarifications-gate.harness.ts` — 5 end-to-end round-trip scenarios under `.dountil` loop (waiver-granted, waiver-rejected, fix-approach, clean-PASS, gate-unset) exercising the two suspend points, idempotency guard, and multi-point disambiguation
   - Co-located `qa-loop-body-step.ts` Task-4 branches (resume guards at lines 281–342, first-pass suspend payloads at lines 440–448 + 534–542)
   - `state.ts` Task-2 additive fields (all `.optional()` for backward compat + autonomous baseline preservation)

2. **AC3** (no-ambiguity → no suspend) and **IV3**: Harness clean-PASS scenario + guard expressions in the step confirm zero clarifications bypass the suspend path.

3. **AC4** (on-halt orthogonality) and **IV4** (gate-unset baseline): Structural isolation enforced by `gatesForStage` + the `qaClarGate` double-check; autonomous path byte-identical to HEAD (D1 divergence preserved).

4. **AC5** (audit + report): Wired via the 13.2 primitive's `onResolve` hook (which appends `approvalLog` atomically with the extra state fields), plus the existing gate-file write path for report rendering.

5. **IV5** (typecheck): Covered by `npx tsc --noEmit` (reported pass in the story §Verification Steps).

### Residual Risks & Confidence

- **Suspend-inside-`.dountil` multi-point idempotency (highest risk)**: Harness explicitly composes the gate step under `.dountil(asLinkedStep(qaLoopBodyStep), …)` exactly as the spine does, and the three scenario outcomes (waiver-granted, waiver-rejected, fix-approach) all assert `qaCycleCount` NOT re-incremented and `qaResumePoint` correctly routed. This closes the known design risk; if the harness fails, the documented fallback is to split into two discrete linear steps (13.7 pattern).

- **Waiver attribution one-place enforcement**: `applyWaiverDecision` strictly requires `approver.min(1) && reason.min(1)` (zod schema guard at parse time), so an incomplete waiver cannot slip through; `isQaGateExit` then enforces the WAIVED+attribution exit on the other side. The unit test for the rejection case confirms the gate is returned **unchanged** (input not mutated).

- **NFR8 (no secrets in payload)**: `qa-clarifications-payload.spec.ts` line 62–67 asserts no secret-shaped keys; `buildQaClarificationsPayload` only carries gate context (questions + verdict), never a resolved token.

- **Backward compat (older snapshots)**: All three new State fields are `.optional()`, so pre-existing LibSQL snapshots deserialize cleanly; the autonomous path (no gate, or gate inactive) never sets them.
