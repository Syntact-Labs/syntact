# QA Report: Story 10.3 — Bounded develop loop (`.dountil`, MAX_ITER=5) + stall detection

**Epic**: Epic 10 — Control Flow and Loops
**Story**: 10.3 — Bounded develop loop (`.dountil`, MAX_ITER=5) + stall detection
**QA Engineer**: QA Engineer
**Testing Completed**: 2026-06-10
**Status**: PASS

---

## Executive Summary

Story 10.3 replaces the single-shot Stage-3 `developStep` with a bounded `.dountil` loop. The implementation is correct, well-tested where the strip-types runner allows, and follows established codebase conventions. `tsc --noEmit` is clean (IV3) and the full suite passes 462/462 including 7 new exit-predicate scenarios (IV2). No blocking or non-blocking issues found. **Gate: PASS (100/100).**

## Review Methodology

Adaptive strategy: **direct tools** — story is well-tested (462 passing tests), small scope (3 files created + 3 modified), and touches no auth/payment/security paths. Caller-supplied traceability matrix consumed (`.summaries/qa-traceability-matrix.md`, 15 criteria) — internal AC extraction skipped.

## Test Results Summary

### Acceptance Criteria / Integration Verification Status

| Criterion | Status | Evidence |
| --------- | ------ | -------- |
| Exit on `Ready for Review` **or** `accepted` | ✅ PASS | `shouldExitDevelopLoop` (develop-loop-check.ts:22) + spec A/B/C; loop-body status audit (R3-1) |
| HALT at iteration 5 (NFR1) | ✅ PASS | Pre-increment cap check in develop-loop-body-step.ts (`iterNum > MAX_ITER` before agent); MAX_ITER=5 spec G |
| HALT on no-progress / stall (R3-13) | ✅ PASS | Stall compare: `auditCompleted <= lastCompleted && auditLastCommitHash === lastCommitHash` (both checkbox-count AND commit-hash) |
| Three-strikes test escalation (FR7) | ✅ PASS | Inner `while (strikeCount < 3)` with testTriageAgent + `next_file` re-prompt; HALT + blocker on 3rd |
| First-iteration context injection (FR6/FR20) | ✅ PASS | `iterNum === 1` branch: surfaceMapAgent + comparePlanFreshness + resolveAlwaysLoad; resume context on iter ≥2 |
| IV1 (cap / three-strikes / first-iter) | ✅ PASS | Predicate paths spec-covered; full integration via documented manual Studio fixtures |
| IV2 (existing workflows unaffected) | ✅ PASS | `npm test` 462/462; weatherAgent/scorers untouched |
| IV3 (`tsc --noEmit` clean) | ✅ PASS | Verified clean |

## Issues Found

None. No HIGH/MEDIUM/LOW issues identified.

## Code Quality Review

- **Conventions**: named exports, kebab-case files, no relative-import extensions (except the required `.ts` on the runtime-loaded pure helper, matching `review-skip-check.ts`). Heavy, accurate inline documentation.
- **Type safety**: no `any`, no `@ts-ignore`, no `console.*`. The four casts are justified (`requestContext.get(...) as WorkspaceSandbox | undefined`, `readdirSync(..., { recursive: true }) as string[]`, `terminalReason: 'halt' as const`, the pre-existing `asLinkedStep`).
- **Two correctness improvements over the literal plan/story**, both validated against `@mastra/core` 1.38.0 source and documented:
  1. `.dountil` exit predicate destructures `{ state }` (the plan's positional `(state) =>` would pass the full `LoopConditionFunction` params object and never exit).
  2. Tests are re-run via the extracted `runRepoCommand` + `classifyTestRun` helpers rather than `runTestsTool.execute()` (Tool.execute's v1.38.0 type needs a full ToolExecutionContext a step can't synthesise — create-pr-step precedent / project memory). Same NFR9-compliant behaviour, `tsc`-clean.
- **`asLinkedStep` wrap** on the loop body is the correct escape hatch for `.dountil`'s stricter invariant input-link vs the `.branch` union output — consistent with the existing spine.

## NFR Compliance Assessment

| NFR | Status | Notes |
| --- | ------ | ----- |
| Security | ✅ PASS | Sandbox-routed test re-run (NFR9); only read-only `git log` uses direct child_process, documented |
| Performance | ✅ PASS | Doubly bounded (MAX_ITER=5 + three-strikes ≤3); no unbounded IO |
| Reliability | ✅ PASS | Explicit HALT paths; R3-12 fallback contract; R3-13 dual-progress stall check; try/catch on audit/git |
| Maintainability | ✅ PASS | Pure predicate + spec; matches review-skip-check pattern; well-documented |

## Test Architecture Assessment

- `develop-loop-check.spec.ts` — 7 scenarios (A–G) cover both exit branches (ready-for-review/accepted), Title-Case normalization, continue paths, the `developHalted` override, the initial undefined state, and `MAX_ITER === 5`. Clear arrange-act-assert, isolated, fast.
- `develop-loop-body-step.ts` cannot have a `.spec.ts` (imports `@mastra/core/workflows`; the `node --experimental-strip-types` runner only loads `@mastra/core`-free modules). This is an **accepted, documented project constraint** — integration is verified via the manual Studio fixtures enumerated in the story QA Handoff (never-completing cap-at-5, three-strikes, first-iteration context, happy-path). Not a coverage gap.

## Final Assessment

### Gate Status: PASS

**Rationale**: All ACs/IVs implemented and verified; automated gates green (tsc + 462 tests); zero issues; NFRs all PASS.

### Deployment Recommendation: APPROVED

### Next Steps

1. Proceed to `/finalise` (pipeline Step 7) — verify DoD and accept.

---

**QA Report Reference**: `story.10.3.qa.1.bounded-develop-loop.md` (co-located)
**Gate File**: `story.10.3.gate.1.bounded-develop-loop.yml` (co-located)
**Traceability Matrix**: `.summaries/qa-traceability-matrix.md`
