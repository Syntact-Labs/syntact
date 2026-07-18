# QA Traceability Matrix

**Story**: story.15.1.extend-pipeline-state-for-tasks.md
**Generated**: 2026-06-16

| Criterion | Spec files | Src files | Coverage | Uncertainty |
|-----------|-----------|-----------|----------|-------------|
| AC1: Task state schema is an additive superset of the composed pipeline state | `src/mastra/pipelines/develop-task/state.spec.ts` (tests a/b/c) | `src/mastra/pipelines/develop-task/state.ts`; `src/mastra/pipeline/state/work-item-extension.ts` | full | — |
| AC2: Minimal, backward-compatible factory schema seam (epic.14 escalation E1) | `src/mastra/pipelines/develop-story/develop-story-workflow.spec.ts` (regression coverage) | `src/mastra/pipeline/descriptor/work-item-descriptor.ts` (optional fields); `src/mastra/pipeline/factory/create-develop-pipeline.ts` (fallback logic + type-only casts) | full | — |
| AC3: Co-located spec proves the superset + round-trip | `src/mastra/pipelines/develop-task/state.spec.ts` (superset, round-trip, additive-delta canary — 3 tests) | `src/mastra/pipelines/develop-task/state.ts` (schema definition) | full | — |
| AC4: No regression; type-clean | `src/mastra/pipelines/develop-story/develop-story-workflow.spec.ts` (develop-story regression); `src/mastra/pipeline/state/pipeline-state.spec.ts` (base schema regression) | `src/mastra/pipeline/state/pipeline-state.ts`; `src/mastra/workflows/develop-story/state.ts`; `src/mastra/pipelines/develop-story/*` (untouched); `src/mastra/index.ts` (untouched) | full | — |
