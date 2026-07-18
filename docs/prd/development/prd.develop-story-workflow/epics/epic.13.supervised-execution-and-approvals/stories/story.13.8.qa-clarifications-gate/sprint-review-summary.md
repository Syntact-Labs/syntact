# Sprint Review Summary — Story 13.8: qa-clarifications gate (FR28)

**Epic:** 13 — Supervised Execution & Approvals
**Story:** 13.8 — qa-clarifications gate (restores the QA interview + attributable waiver)
**Status:** ✅ Accepted (2026-06-12)
**PR:** #149 → `feature/epic.13.supervised-execution-and-approvals`
**GitHub Issue:** #143

## Summary

Wired the FR28 `qa-clarifications` gate into the real QA loop body (`qaLoopBodyStep`). When `qa-clarifications` is in `approvalGates`, a supervised run pauses the QA loop to ask the operator the loop's human-decision questions — qa-story severity/waiver/priority (after `qaStoryAgent`) and qa-fix approach (after `qaFixAgent`) — feeds the answers into the gate decision and the fix, and supports an **attributable waiver** (`{approver, reason}`) that yields a `WAIVED` gate only when both are present.

## Acceptance Criteria Met

All 6 ACs + IV1–IV5 verified (10 full + 1 integration). QA gate PASS, quality 100/100.

## Key Features Implemented

- Pure, zod-only `qa-clarifications-payload.ts` — payload builder, superset resume schema (answers + optional waiver), `extractAnswers`, and the `applyWaiverDecision` resolver (the attribution heart).
- Two suspend points + a resume-idempotency guard in `qaLoopBodyStep` (no counter double-increment, no agent re-run; multi-point disambiguation via `qaResumePoint`).
- Three additive `.optional()` State fields — no migration.
- Answers threaded into the qa-fix prompt so the fix reflects the operator's judgment.

## Technical Details / Files

- **New:** `qa-clarifications-payload.ts`, `qa-clarifications-payload.spec.ts`, `qa-clarifications-gate.harness.ts`
- **Modified:** `steps/qa-loop-body-step.ts`, `state.ts`
- **Untouched:** `src/mastra/index.ts` (no registration), the spine, the QA agents, `isQaGateExit`, `serializeGateYaml`.

## Testing & QA

- `npm test` 628/628 (7 new) · `.dountil` round-trip harness PASS ×5 (waiver-granted / waiver-rejected / fix-approach / clean-PASS / gate-unset) via the production `resumeDevelopStoryRun` · `tsc --noEmit` clean.
- QA gate: PASS (100/100), no issues.

## Security & Compliance

- NFR8 honoured — the suspend payload carries gate context only (no resolved secret); structurally asserted in the spec. No compliance domains apply (headless workflow).

## Impact / Known Limitations

- **Additive & inert when unset:** with `approvalGates` empty, `qaLoopBodyStep` is byte-behaviour-identical to HEAD (FR19/D1). Reversible via single-PR revert; `.optional()` fields keep older snapshots loadable.
- **Dual-gate note:** when both on-halt (13.4) and qa-clarifications (13.8) are active at once, the on-halt-resume re-run intentionally does not re-offer qa-clarifications (guarded by `resumeData === undefined`). Documented in the Dev Agent Record; a dedicated dual-gate harness scenario is a future enhancement if that combination becomes supported.
