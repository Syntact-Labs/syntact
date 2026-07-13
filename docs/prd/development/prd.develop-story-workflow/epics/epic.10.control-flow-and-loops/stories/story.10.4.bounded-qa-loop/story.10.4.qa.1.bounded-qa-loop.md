# QA Report: Story 10.4 — Bounded QA loop (`.dountil`, ≤5 cycles)

**Epic**: Epic 10 — Control Flow and Loops
**Story**: 10.4 — Bounded QA loop (`.dountil`, ≤5 cycles)
**QA Engineer**: QA Story Agent
**Testing Completed**: 2026-06-10
**Status**: PASS

---

## Executive Summary

Story 10.4 replaces the Stage 5–6 single-pass QA shells with a bounded `.dountil` QA loop. The implementation is a faithful mirror of the Story 10.3 develop-loop design, all acceptance criteria and integration verifications are traced to code/tests, the full suite passes (474/474, +12 new), and `tsc --noEmit` is clean. **Gate: PASS, quality score 100/100.** One low-severity maintainability observation (helper duplication) is recorded as a future improvement; it does not block.

**Review Methodology**: Adaptive strategy → direct tools (rule 1/2: >500 documented tests, small 6-file change). Caller-supplied traceability matrix consumed (`.summaries/qa-traceability-matrix.md`).

## Test Results Summary

### Acceptance Criteria Status (via supplied traceability matrix — 13 ACs/IVs, all covered)

| AC/IV | Status | Evidence |
| --- | --- | --- |
| Gate-exit only on PASS+empty / WAIVED+documented (R3-19) | ✅ PASS | `isQaGateExit` + 8 spec scenarios; `qa-loop-body-step` Step 5 |
| PASS-with-issues / CONCERNS / FAIL → qa-fix → commit/push → re-review | ✅ PASS | `qa-loop-body-step` Steps 5–9 |
| qa-fix commit excludes report (R3-5) | ✅ PASS | `stageChanges({ workingDir, reportPath })` Step 9 |
| FR9 status backward edge (Ready for Review → In Progress) | ✅ PASS | `writeStoryStatusInProgress` Step 7 |
| Empty-diff halt ("unfixable") | ✅ PASS | `hasWorkingDiff` Step 6 |
| PR-diverged MERGED/CLOSED halt; null re-poll → optimistic OPEN (R3-8) | ✅ PASS | `fetchPrState` Step 10 |
| Truncated findings halt unconditionally | ✅ PASS | Step 4 truncated_count check |
| Escalation artifact at cycle limit | ✅ PASS | Step 2 cap check |
| IV1 (cap-at-5 + truncated halt) | ✅ PASS | tsc + Manual Testing Steps (Studio) |
| IV2 (existing workflows unaffected) | ✅ PASS | 474/474 tests pass, no regressions |
| IV3 (`tsc --noEmit` clean) | ✅ PASS | Verified clean |

## NFR Compliance Assessment

- **Security** — PASS: `fetchPrState` threads the per-run git token from `requestContext` (NFR8); no hardcoded secrets.
- **Performance** — PASS: bounded ≤5 cycles, cap enforced before agents.
- **Reliability** — PASS: R3-8 null re-poll → optimistic OPEN; try/catch on REST/git reads; every terminal condition sets `qaHalted` + escalation.
- **Maintainability** — PASS (low-severity note): mirrors `develop-loop-body-step`; pure `isQaGateExit` extracted + 12 unit scenarios. `runRepoTests` is replicated rather than shared — deliberate and documented in-code.

## Test Architecture Assessment

- `qa-loop-check.spec.ts`: 12 scenarios — 4 for `shouldExitQaLoop`/`MAX_QA_CYCLES`, 8 for `isQaGateExit` including both R3-19 WAIVED-undocumented negatives.
- `qa-loop-body-step.ts` correctly has **no** `.spec.ts` — it imports `@mastra/core/workflows`, incompatible with the `node --experimental-strip-types` runner. This matches the established repo pattern (`develop-loop-body-step.ts`, `create-pr-step.ts`). Its decision logic (R3-19) is extracted to the pure, tested `isQaGateExit`; step-level flows verified by `tsc` + Manual Testing Steps. **Not a coverage gap** — the documented, accepted constraint.

## Issues Found

No HIGH or MEDIUM severity issues.

**LOW (informational, non-blocking)**: `runRepoTests` duplicated between `qa-loop-body-step.ts` and `develop-loop-body-step.ts`. Tracked as a future refactor in the gate `recommendations.future`.

## Final Assessment

### Gate Status: PASS

**Rationale**: All ACs/IVs implemented and traced; full suite green; tsc clean; no critical/medium issues. NFRs all PASS.

### Deployment Recommendation: APPROVED

### Next Steps

1. Proceed to `/finalise` (DoD verification).
2. Optionally action the future refactor (shared `runRepoTests`).

---

**Gate File**: [story.10.4.gate.1.bounded-qa-loop.yml](./story.10.4.gate.1.bounded-qa-loop.yml)
**Traceability Matrix**: [.summaries/qa-traceability-matrix.md](./.summaries/qa-traceability-matrix.md)
