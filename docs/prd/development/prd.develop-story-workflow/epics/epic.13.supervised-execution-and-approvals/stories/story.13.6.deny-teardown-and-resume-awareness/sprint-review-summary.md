# Sprint Review Summary — Story 13.6

**Story:** Deny/abort teardown + resume-detector awareness
**Epic:** Epic 13 — Supervised Execution and Approvals
**Status:** ✅ ACCEPTED
**Acceptance Date:** 2026-06-12
**PR:** [#147](https://github.com/Gamaroff/syntact/pull/147)
**Issue:** [#141](https://github.com/Gamaroff/syntact/issues/141)

---

## Summary

Closed the two remaining durability seams on the Story 13.2 approval-gate primitive so supervision
composes cleanly with resume instead of corrupting it: (1) a deny/abort now provably drives the full
FR23 teardown end-to-end (working dir removed, sandbox destroyed) via the production `createCleanupHooks`
lifecycle, and (2) the resume path is approval-aware — a cold-resumed approval suspend re-materializes the
clone (FR12a) and re-presents the pending approval rather than silently skipping it.

## Acceptance Criteria Met

- **AC1** — deny/abort triggers `bail()` + FR23 clean teardown (dir removed + `sandbox.destroy()`), proven end-to-end.
- **AC2** — resume-detector distinguishes an approval suspend (re-present) from a durability suspend (continue) via a pure, gate-agnostic discriminator.
- **AC3** — a cold-resumed approval re-materializes the clone, then re-presents the pending approval with markers intact (never skipped).

## Key Features Implemented

- Pure `classifyResumeSuspend` / `isApprovalSuspend` discriminators (`@mastra/core`-free, strip-types-safe).
- Approval-aware short-circuit in the resume-detector gate (before the model-backed agent), gate-agnostic across the approval gate (13.2) and on-halt gate (13.4).
- Two end-to-end verification harnesses driving the real `createCleanupHooks` and `resumeDevelopStoryRun` entrypoints.

## Technical Details / Files

**Modified (additive):**
- `src/mastra/workflows/develop-story/steps/resume-gate-decision.ts` (+ `.spec.ts`)
- `src/mastra/workflows/develop-story/steps/resume-detector-gate-step.ts`

**New:**
- `src/mastra/workflows/develop-story/deny-teardown.harness.ts`
- `src/mastra/workflows/develop-story/resume-represent.harness.ts`

## Testing & QA

- **QA Gate:** PASS (100/100).
- **Unit:** 612/612 (incl. 14 in `resume-gate-decision.spec.ts`).
- **Harnesses:** deny-teardown + resume-represent both PASS.
- **Static:** `tsc --noEmit` clean.
- **IV5:** `src/mastra/index.ts` byte-identical to HEAD; additive-only diff.

## Security & Compliance

- **Security:** NFR8 no-leak verified end-to-end (fake token absent from state/snapshot/payload/logs).
- **Compliance:** N/A (headless workflow internals).

## Impact

Closes epic Risk Mitigation (c): "corrupts resume by skipping a re-presented approval or leaking a
working dir on deny." The autonomous baseline (FR19) is preserved bit-for-bit — with no gate active,
nothing suspends for approval, so neither seam fires.

## Known Limitations / Future Work

None. Change is additive and revert-by-PR per the Rollback Plan.
