# Sprint Review Summary — Task 97

**Task:** Stop the recurring dogfood `task.1` `ac:FAIL` advisory (Option A)
**Status:** ✅ Accepted — 2026-07-10
**PR:** [#391](https://github.com/Gamaroff/syntact/pull/391) → `develop`
**Issue:** [#390](https://github.com/Gamaroff/syntact/issues/390)
**QA Gate:** PASS (100/100)

## What shipped

Reworded the two `task.1.eslint-prettier-config` Implementation-Plan checkboxes that the develop-task
pipeline never ticks — the source of the recurring finalise `ac:FAIL — 2 unchecked checkbox(es)` advisory on
every task-path dogfood run:

- **Phase 6** "Commit formatted changes as a separate `chore: apply initial format` commit" → outcome box
  "Formatted code is committed and `npm run format:check` exits 0" (the pipeline commits formatting via the
  QA Format Gate, not a discrete chore commit).
- **Phase 5** `if: false` "Note:" checkbox → prose blockquote (context, not an action).
- Risk-mitigation guidance preserved as prose (Format-Gate mechanism noted).

The fixture change landed in `Gamaroff/syntact-dogfood` @ `6f1ee45` (that repo's `develop`). The syntact PR
carries the task-doc bookkeeping only — **zero acceptance-critical code change**.

## Verification

- `computeAcDimension(task.97, 'task')` → PASS; simulated finalise-ac over the reworded fixture confirms both
  problem boxes resolved with no new un-tickable box.
- SC2 (fixture still asserts the same green gates) ✅; SC3 (no syntact acceptance-logic change) ✅.

## Known limitation / follow-up

- **SC1** (a fresh `dogfood-task1` run finalising `ac:PASS`) was **deferred by decision** to the next
  scheduled `dogfood:cycle` (~29-min live run) — to be recorded in that run's report + trend row.

## Impact

Removes persistent, misleading `ac:FAIL` noise from every task-path dogfood report and eliminates the latent
false-non-acceptance risk at its source, without touching any acceptance-critical syntact logic.
