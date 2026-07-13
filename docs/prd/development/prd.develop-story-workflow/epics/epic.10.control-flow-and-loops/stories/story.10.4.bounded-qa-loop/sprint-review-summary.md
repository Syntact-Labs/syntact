# Sprint Review Summary — Story 10.4: Bounded QA loop (`.dountil`, ≤5 cycles)

**Status:** ✅ Accepted
**Accepted:** 2026-06-10
**PR:** [#111](https://github.com/Gamaroff/syntact/pull/111) → `feature/epic.10.control-flow-and-loops`
**Issue:** [#106](https://github.com/Gamaroff/syntact/issues/106)

## Summary

Replaced the develop-story workflow's single-pass Stage 5–6 QA shells with a bounded `.dountil(qaLoopBodyStep, shouldExitQaLoop)` loop (MAX_QA_CYCLES=5). QA now converges on a passing/waived gate or escalates, instead of looping unbounded.

## Acceptance Criteria Met

All 13 ACs/IVs verified: precise gate-exit predicate (R3-19 PASS+empty / WAIVED+documented), qa-fix → commit/push (report-excluded, R3-5) → re-review with FR9 status backward edge, empty-diff & PR-diverged halts (R3-8 deterministic fetchPrState with null re-poll), truncated-findings halt, and cycle-cap escalation.

## Key Features Implemented

- **State** (`state.ts`): additive `qaCycleCount`, `qaHalted`, `lastQaGate`, `prUrl`.
- **Pure helper** (`qa-loop-check.ts`): `MAX_QA_CYCLES`, `shouldExitQaLoop`, `isQaGateExit` (R3-19) — `@mastra/core`-free, 12 unit scenarios.
- **Loop body** (`qa-loop-body-step.ts`): 12-step bounded QA cycle.
- **Wiring** (`develop-story-workflow.ts`): `.dountil` replaces the two shells.
- **PR persistence** (`create-pr-step.ts`): `prUrl` written to state for the R3-8 check.

## Testing & QA

- **Tests:** 474/474 pass (+12 new); `tsc --noEmit` clean.
- **QA Gate:** PASS, quality score 100/100 (cycle 1, no qa-fix needed).
- **NFR:** Security · Performance · Reliability · Maintainability all PASS.

## Security & Compliance

- Security PASS — git token via `requestContext` only (NFR8), no hardcoded secrets, no injection.
- Compliance PASS — coding-standards adherence; GDPR/PCI/WCAG/HIPAA N/A (internal backend workflow).

## Files Modified

- Modified: `state.ts`, `steps/create-pr-step.ts`, `develop-story-workflow.ts`
- Created: `steps/qa-loop-check.ts`, `steps/qa-loop-check.spec.ts`, `steps/qa-loop-body-step.ts`

## Known Limitations / Future Work

- `runRepoTests` is replicated from `develop-loop-body-step` (deliberate, documented). Future: extract a shared helper module (non-blocking; tracked in the gate `recommendations.future`).
- `qa-loop-body-step.ts` has no `.spec.ts` by design (imports `@mastra/core`); its R3-19 decision logic is unit-tested via `isQaGateExit`, the rest via `tsc` + Manual Testing Steps.
