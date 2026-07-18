# QA Traceability Matrix

**Task**: task.17.develop-pipeline-task-path-terminology.md
**Generated**: 2026-06-19

| Criterion | Spec files | Src files | Coverage | Uncertainty |
|-----------|-----------|-----------|----------|-------------|
| SC1: Generic step read sites carry a comment clarifying the field is work-item-generic on the task path | `src/mastra/pipeline/steps/detect-lite-mode.spec.ts`, `src/mastra/pipeline/state/pipeline-state.spec.ts` | `src/mastra/pipeline/steps/detect-lite-mode-step.ts`, `src/mastra/pipeline/steps/create-pr-step.ts`, `src/mastra/pipeline/steps/finalise-step.ts`, `src/mastra/pipeline/steps/commit-step.ts` | full | — |
| SC2: No misleadingly story-named local variable remains on the task path where a clean rename was possible | `src/mastra/pipeline/steps/detect-lite-mode.spec.ts` | `src/mastra/pipeline/steps/resume-detector-gate-step.ts`, `src/mastra/pipeline/steps/review-story-step.ts`, `src/mastra/pipeline/loops/develop-loop-body-step.ts` | partial | `qa-loop-body-step.ts` annotated rather than renamed per task scope |
| SC3: npm test green (905 pass / 0 fail); tsc --noEmit clean | `src/mastra/pipeline/**/*.spec.ts` (56 suites total) | All pipeline source files | full | — |
| SC4: develop-story serialized state + behaviour byte-equivalent (durable field untouched) | `src/mastra/pipelines/develop-story/develop-story-workflow.spec.ts` | `src/mastra/pipeline/state/work-item-extension.ts` | full | — |
| SC5: The durable-field decision is recorded (Tier B′ vs Tier B) with migration notes | — | Implementation Record in task.17.develop-pipeline-task-path-terminology.md | integration | — |
