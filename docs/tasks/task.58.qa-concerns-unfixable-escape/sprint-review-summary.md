# Sprint Review Summary — Task 58

**Task:** QA loop: escape an advisory CONCERNS with no fixable issues
**Status:** ✅ Accepted (2026-06-30)
**PR:** [#302](https://github.com/Gamaroff/syntact/pull/302) → `develop`
**GitHub Issue:** [#298](https://github.com/Gamaroff/syntact/issues/298)
**QA Gate:** PASS (100/100)

## Summary

The bounded QA loop now has a distinct, legible terminal (`concerns-unfixable`) for an *advisory* `CONCERNS` verdict whose `top_issues` carry nothing a dev/qa-fix can act on — instead of routing such a verdict to a no-op qa-fix that dead-ended at the generic `qa-empty-diff` "unfixable" HALT and left a clean deliverable permanently un-accepted (origin: task.39 dogfood finding F-QA1).

## Key Changes (Option B)

- **Pure predicate** `isNonActionableConcerns` (+ `isDevOwned`/`mapsToCodeEdit`) classifies a CONCERNS as non-actionable iff every `top_issue` is low-severity, non-dev-owned, and non-code-edit (empty = non-actionable, pinned).
- **Call-site routing** in `qa-loop-body-step.ts` (Step 6) escapes to `concerns-unfixable` via `onHaltAt`, guarded by `hadDeterministicGateSignalThisCycle` (advisory lint/format FAIL still routes to qa-fix) and restricted to a genuine first pass.
- **Terminal plumbing**: `concerns-unfixable` added to the `terminalReason` enum + `NON_ACCEPT_TERMINAL_REASONS` + a dedicated `classifyRunOutcome` phrase, with a dual-declaration sync assertion guarding drift.
- **Finalise preservation**: the non-accept branch preserves `concerns-unfixable` instead of flattening it to `non-acceptance` (acceptance unchanged — `acceptByGate` untouched).

## Files Modified

`qa-loop-check.ts` (+spec), `qa-loop-body-step.ts`, `pipeline-state.ts`, `run-outcome.ts` (+spec), `finalise-step.ts`, `develop-task-fullspine.harness.ts`.

## Testing & QA

- 38 unit tests (predicate truth table + dual-declaration drift guard) — green
- `tsc --noEmit` clean
- 16 fullspine harness scenarios (2 new: escape + actionable-CONCERNS regression) — green; PASS/WAIVED/FAIL byte-unchanged
- Adversarial diff code review: 2 advisory findings (CR-1 resume guard, CR-2 stale comment) — both fixed in-cycle

## Impact

Removes a class of false negatives (clean work blocked by judge variance) without weakening QA; makes the non-converging outcome legible for operators and sweeps; keeps the gate-authoritative acceptance contract (task.43/52) intact.

## Known Limitations / Future Work

- The escape is first-pass-only by design; if the `qa-clarifications` gate is ever enabled by default, consider threading the deterministic-gate-signal bit through suspend/resume state so the escape can also fire on a resumed cycle.
- Option A (severity-floored auto-waive) was deferred; can be layered on top once the actionability predicate is trusted in real runs.
