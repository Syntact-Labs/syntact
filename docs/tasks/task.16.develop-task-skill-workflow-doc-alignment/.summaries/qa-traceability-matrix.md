# QA Traceability Matrix

**Task**: task.16.develop-task-skill-workflow-doc-alignment.md  
**Generated**: 2026-06-19

| Criterion | Spec files | Src files | Coverage | Uncertainty |
|-----------|-----------|-----------|----------|-------------|
| SC1: `SKILL.md` cross-references workflow and lists four approval gates + autonomous default | `.agents/skills/develop-task/SKILL.md` | `.agents/skills/develop-task/references/develop-pipeline-step-0-resolve-and-prepare.md` | full | — |
| SC2: Inactive-gate HALT-artifact difference documented | `.agents/skills/develop-task/SKILL.md` | `src/mastra/pipeline/gates/approval-gates.spec.ts` | full | — |
| SC3: Factory JSDoc points to skill/gate registry | — | `src/mastra/pipeline/factory/create-develop-pipeline.ts` | partial | No spec found for create-develop-pipeline; integration via approval-gates.spec.ts |
| SC4: `scripts/lite-mode.ts` prints FR3/FR17 classification; task.14 doc returns `pipeline_mode: standard` | `scripts/lite-mode.spec.ts` | `scripts/lite-mode.ts`, `src/mastra/pipeline/steps/detect-lite-mode.ts`, `src/mastra/pipeline/steps/lite-mode-inputs.ts` | full | — |
| SC5: Phase-0 detector runs CLI; aggregation recomputes `PIPELINE_MODE` from booleans | `scripts/lite-mode.spec.ts`, `src/mastra/pipeline/steps/detect-lite-mode.spec.ts` | `.agents/skills/develop-task/references/develop-pipeline-step-0-resolve-and-prepare.md`, `src/mastra/pipeline/steps/detect-lite-mode.ts` | full | — |
| SC6: `npm test` green (905 tests); `tsc --noEmit` clean | `src/mastra/tools/develop-story/story-status.spec.ts`, `src/mastra/pipeline/steps/detect-lite-mode.spec.ts`, `scripts/lite-mode.spec.ts` | `src/mastra/pipeline/factory/create-develop-pipeline.ts`, `src/mastra/tools/develop-story/story-status.ts` | full | — |
| SC7: `scripts/lite-mode.ts` runs under `node --experimental-strip-types` with no `@mastra/core` in load path | `scripts/lite-mode.spec.ts` | `scripts/lite-mode.ts`, `package.json` | full | — |
| SC8: `normalizeStatus` test covers skill Title-Case vocabulary + kebab lifecycle; lifecycle rationale documented | `src/mastra/tools/develop-story/story-status.spec.ts` | `src/mastra/pipeline/descriptor/work-item-descriptor.ts`, `src/mastra/pipeline/descriptor/task-descriptor.ts` | full | — |
| SC9: No doc naming-convention violations; agent-skills v0.15.3 released and re-vendored | `.agents/skills/develop-task/SKILL.md` | `src/mastra/pipeline/factory/create-develop-pipeline.ts` | full | — |

