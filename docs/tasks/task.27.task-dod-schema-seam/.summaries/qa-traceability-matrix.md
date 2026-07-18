# QA Traceability Matrix

**Task**: task.27.task-dod-schema-seam.md
**Generated**: 2026-06-21

| Criterion | Spec files | Src files | Coverage | Uncertainty |
|-----------|-----------|-----------|----------|-------------|
| SC1: parseWorkItemDoD returns typed WorkItemDoD with dod-json block | `src/mastra/pipeline/state/work-item-dod.spec.ts` | `src/mastra/pipeline/state/work-item-dod.ts` | full | — |
| SC2: parseWorkItemDoD returns null when no block present | `src/mastra/pipeline/state/work-item-dod.spec.ts` | `src/mastra/pipeline/state/work-item-dod.ts` | full | — |
| SC3: safeParseWorkItemDoD returns null without throwing on nonexistent path | `src/mastra/pipeline/state/work-item-dod.spec.ts` | `src/mastra/pipeline/state/work-item-dod.ts` | full | — |
| SC4: state.workItemDod written by resolveTaskStep when task doc has dod-json | `src/mastra/pipelines/develop-task/resolve-task-step.ts` | `src/mastra/pipelines/develop-task/resolve-task-step.ts` | partial | Integration test coverage via qa-loop-body-step.harness.ts |
| SC5: state.workItemDod written by resolveStoryStep when story doc has dod-json | `src/mastra/pipelines/develop-story/resolve-story-step.ts` | `src/mastra/pipelines/develop-story/resolve-story-step.ts` | partial | Integration test coverage via qa-loop-body-step.harness.ts |
| SC6: state.workItemDod undefined for existing tasks/stories without dod-json (no regression) | — | `src/mastra/pipeline/state/work-item-extension.ts`, `src/mastra/pipeline/state/work-item-dod.ts` | integration | Regression coverage via full npm test suite (971 tests) |
| SC7: Static Gate uses state.workItemDod.deterministicConstraints when present; falls back when absent | `src/mastra/pipeline/gates/static-gate.spec.ts`, `src/mastra/pipeline/loops/qa-loop-body-step.harness.ts` | `src/mastra/pipeline/loops/qa-loop-body-step.ts`, `src/mastra/pipeline/gates/static-gate.ts` | full | — |
| SC8: Both develop-task-workflow and develop-story-workflow benefit from dod-json block | `src/mastra/pipeline/loops/qa-loop-body-step.harness.ts` | `src/mastra/pipeline/state/work-item-dod.ts`, `src/mastra/pipelines/develop-task/resolve-task-step.ts`, `src/mastra/pipelines/develop-story/resolve-story-step.ts` | integration | Covered by shared work-item-dod module and dual resolve-step wiring |
| SC9: node --import tsx --test work-item-dod.spec.ts passes all 6 tests | `src/mastra/pipeline/state/work-item-dod.spec.ts` | `src/mastra/pipeline/state/work-item-dod.ts` | full | — |
| SC10: tsc --noEmit 0 errors | — | All modified/new files | unit | Type checking via CI/pre-commit |
| SC11: biome lint 0 errors/0 warnings | — | All modified/new files | unit | Linting via CI/pre-commit |
| SC12: Zero @mastra/core import in work-item-dod modules | `src/mastra/pipeline/state/work-item-dod.spec.ts` | `src/mastra/pipeline/state/work-item-dod.ts` | full | — |
| SC13: npm test no regressions in pipeline test suites | `src/mastra/pipeline/loops/qa-loop-body-step.harness.ts`, `src/mastra/pipeline/gates/static-gate.spec.ts` | All 6 implementation files | integration | Full suite: 971 tests pass |
| SC14: Existing story resolve step tests unaffected (additive field only) | — | `src/mastra/pipelines/develop-story/resolve-story-step.ts`, `src/mastra/pipeline/state/work-item-extension.ts` | unit | Schema additive change (z.optional()) with backward compat |
