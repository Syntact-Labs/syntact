# Sprint Review Summary — Task 14

**Task:** Develop-pipeline task-aware lite-mode detection & traceability-mapper gate
**Status:** ✅ Accepted (2026-06-19)
**PR:** [#207](https://github.com/Gamaroff/syntact/pull/207) → develop
**Issue:** [#206](https://github.com/Gamaroff/syntact/issues/206)
**Quality Gate:** PASS (100/100)

---

## Summary

Taught the generic `pipeline/` lite-mode classifier and the FR17 traceability-mapper gate to recognise develop-**task** heading vocabulary in addition to develop-**story** vocabulary. Fixes findings H1 (lite-mode misclassified for every task — collapsed to risk-level alone) and H2 (traceability mapper dead for tasks). The develop-task pipeline now classifies lite/standard and fires the mapper on the same FR3/FR17 rules as develop-story.

## Success Criteria Met (9/9)

- Multi-phase/multi-module task → `standard`; small single-module low-risk task → `lite`.
- `hasSuccessCriteriaTable`/`acCount` populated from a task `## N. Success Criteria` section (numeric prefix tolerated; checkbox items counted).
- `shouldRunTraceabilityMapper` returns `true` for a standard task with >2 success criteria.
- `npm test` green, `tsc` clean, Biome clean; parsers import-free (strip-types-safe).
- All existing story fixtures classify identically (develop-story byte-equivalent); decision helpers untouched.

## Key Changes

- `lite-mode-inputs.ts` — dual-vocabulary `parseTaskCount` / `parseModuleCount`; new pure `parseSuccessCriteria` helper (matches acceptance|success criteria, counts numbered + checkbox items); optional numeric heading prefix.
- `detect-lite-mode-step.ts` — delegates AC/SC parsing to the new helper (byte-equivalent for stories; now testable).
- `detect-lite-mode.ts` — JSDoc only (decision rule unchanged).
- Specs — task fixtures across all three FR3 conditions, FR17 mapper-gate cases, and story regression guards.

## Testing & QA

- Full suite: 884/884 pass (62 in the lite-mode specs). `tsc --noEmit` clean. Biome clean.
- Traceability: 9/9 success criteria covered, 0 gaps.
- QA gate PASS (100/100); 0 issues; 1 QA cycle.

## Impact

Tasks now receive risk-proportionate QA depth (large/multi-module tasks get `standard`, not silently `lite`), and the FR17 traceability mapper runs for tasks with a real success-criteria table — parity with the develop-story pipeline, with no fork of the generic `pipeline/` layer.

## Breaking Changes

None — additive heading recognition; develop-story path byte-equivalent.

## Known Limitations / Future Work

- When task 17 renames story-centric identifiers (e.g. `state.resolvedStoryFile`), revisit the dual-vocabulary JSDoc wording for consistency.
