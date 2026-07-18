# QA Traceability Matrix

**Task**: task.14.develop-pipeline-task-aware-lite-mode-detection.md
**Generated**: 2026-06-19

| Success Criterion | Test Coverage | Coverage | Status |
|---|---|---|---|
| SC1: A multi-phase, multi-module task doc classifies as `standard` (not `lite`) when story-equivalent inputs would. | `detect-lite-mode.spec.ts:490-537` (end-to-end task fixtures: `standardManyPhases`, `standardMultiModule`) | full | PASS |
| SC2: A small, single-module, low-risk task classifies as `lite`. | `detect-lite-mode.spec.ts:475-488,520-527` (end-to-end task fixture: `liteTask`) | full | PASS |
| SC3: `hasSuccessCriteriaTable`/`acCount` are populated from a task's `## Success Criteria` section (numeric prefix tolerated; checkbox items counted). | `detect-lite-mode.spec.ts:405-470` (parseSuccessCriteria tests: numeric prefix, checkbox items, Success Criteria Verification) | full | PASS |
| SC4: `shouldRunTraceabilityMapper` can return `true` for a standard task with >2 success criteria. | `lite-mode-check.spec.ts:63-77` (Scenario F: end-to-end FR17 proof with task checkbox Success Criteria) | full | PASS |
| SC5: `npm test` green; `npx tsc --noEmit` clean. | Test suite completion: 884 tests pass (56 suites), tsc clean (verified in implementation record) | full | PASS |
| SC6: `pipeline/` parsers remain import-free (strip-types-safe); no `taskDescriptor` import added. | `lite-mode-inputs.ts` (verified module-level imports), `detect-lite-mode.ts` (verified pure functions) | full | PASS |
| SC7: Biome lint passes. | Biome check clean on all five touched files (verified in implementation record) | full | PASS |
| SC8: All existing story fixtures classify identically (develop-story byte-equivalent). | `detect-lite-mode.spec.ts:351-403` (FR3 fixtures resolve as specified), `detect-lite-mode.spec.ts:167-208` (story branch regression guard) | full | PASS |
| SC9: No change to `decideLiteMode` / `shouldRunTraceabilityMapper` logic. | Logic layer untouched (verified in implementation record); all decision helper tests pass | full | PASS |

## Summary

**Total Success Criteria**: 9  
**Fully Covered**: 9  
**Gaps**: None

All success criteria are covered by the unit and integration tests in `detect-lite-mode.spec.ts` and `lite-mode-check.spec.ts`. Task-document fixtures and FR17 gate cases confirm both the functional requirements (multi-condition classification, mapper gating) and regression guards (story byte-equivalence, parser purity).
