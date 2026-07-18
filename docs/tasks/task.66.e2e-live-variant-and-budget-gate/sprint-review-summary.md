# Sprint Review Summary — Task 66

**Task:** task.66.e2e-live-variant-and-budget-gate
**Title:** Closed-loop e2e: live-token runner + tolerant/budget diff + opt-in secret-gated workflow
**Status:** ✅ ACCEPTED — 2026-07-02
**PR:** [#327](https://github.com/Gamaroff/syntact/pull/327) → develop
**Issue:** [#326](https://github.com/Gamaroff/syntact/issues/326)

---

## Summary

Third phase of the closed-loop eval framework (task.64 → task.65 → task.66). Adds a **real-token live
e2e** variant that drives `developTaskWorkflow` end-to-end against the live `Gamaroff/syntact-dogfood`
repo, emits the same `RunReport` (`variant:'live'`, real `tokenUsage`), and gates a manual/nightly
opt-in workflow on **invariants + budget ceilings only** — tolerant to F5 QA-judge non-determinism.

## Success Criteria Met (5/5)

1. ✅ `run-e2e-live.ts` produces a `variant:'live'` RunReport and reconciles via `classifyRunOutcome`.
2. ✅ Structural diff passes a benign judge flip that still accepts; fails on non-acceptance or a budget overrun.
3. ✅ Post-run teardown deletes the pushed dogfood feature branch and resets `docs/` fixtures.
4. ✅ `e2e-live.yml` skips cleanly when `RUN_E2E_LIVE` unset; runs + uploads when set; secrets never echoed.
5. ✅ `npm test` / `typecheck` / `lint` green; strict-mode diffs (task.64/65) unaffected.

## Key Features Implemented

- **Tolerant `structural` diff mode + budget ceilings** — additive `{ mode, budget }` options arg on
  `diffRunReport`; the 2-arg strict call is byte-identical (task.64/65 diffs untouched).
- **Non-interactive live runner** (`npm run e2e:live`) — develop-task spine minus the readline loop.
- **Net-new teardown** — deletes the pushed dogfood branch (token never logged) + resets `docs/` fixtures.
- **Opt-in secret-gated CI** — nightly/manual `e2e-live.yml` gated on `vars.RUN_E2E_LIVE`, mapping only
  `GOOGLE_API_KEY` + `CRED_GAMAROFF_GIT_TOKEN`/`_USERNAME`.

## Files

- `src/mastra/evals/run-report-diff.ts` (+ `.spec.ts`, +7 tests) — modify
- `scripts/e2e/run-e2e-live.ts` — new
- `.github/workflows/e2e-live.yml` — new
- `package.json` — `e2e:live` script

## Testing & QA

- Full `npm test` suite exit 0; `typecheck`, `lint`, `biome format` clean.
- QA Gate: **PASS**, quality score **100/100**, 0 blocking issues (2 advisory cleanups).

## Breaking Changes

None. `mode` defaults to `'strict'`; the workflow is inert until `RUN_E2E_LIVE=true`.

## Known Limitations / Future Work

- The live runner's happy path (real dogfood run) is exercised manually/nightly behind the opt-in gate;
  CI unit coverage proves the structural/budget diff logic deterministically.
- Advisory: align `WORK_ITEM_REF` to the real dogfood task.1 path; pre-run fixture reset is redundant
  (fresh clone per run) — documented in the task Implementation Notes.
