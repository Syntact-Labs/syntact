# QA Traceability Matrix

**Task**: task.22.develop-story-workflow-layout-consolidation.md
**Generated**: 2026-06-20

| Criterion | Spec files | Src files | Coverage | Uncertainty |
|-----------|-----------|-----------|----------|-------------|
| SC1: All develop-story files live under `src/mastra/pipelines/develop-story/`; `workflows/develop-story/` is removed. | `develop-story-workflow.spec.ts` | `src/mastra/pipelines/develop-story/{state.ts,resolve-story-step.ts,*.harness.ts,resolve-story.ts,input-schema.ts}` | full | — |
| SC2: `pipeline/steps/resolve-story.ts` and story-shaped input default no longer live in generic layer; generic `pipeline/` layer production code is work-item-neutral. | `resolve-story.spec.ts`, `pipeline-state.spec.ts` | `src/mastra/pipelines/develop-story/{resolve-story.ts,input-schema.ts}`, `src/mastra/pipeline/state/pipeline-state.ts` | full | — |
| SC3: No dangling imports (`git grep` clean for old paths). | — | `src/mastra/{index.ts,pipeline/**/*.ts,pipelines/**/*.ts}` | integration | Verified via `git grep` with zero dangling refs to `workflows/develop-story` or `pipeline/steps/resolve-story` |
| SC4: `npm run typecheck`, `npm run lint`, `npm test` all green; develop-story harnesses pass. | `develop-story-workflow.spec.ts`, `resolve-story.spec.ts`, `pipeline-state.spec.ts`, `approval-gates.spec.ts`, `pre-finalise-payload.spec.ts` | `src/mastra/pipelines/develop-story/**/*.ts`, `src/mastra/pipeline/**/*.ts` | full | Harnesses: `deny-teardown.harness.ts`, `pre-finalise-gate.harness.ts`, `qa-clarifications-gate.harness.ts`, `resume-represent.harness.ts`, `review-clarifications-gate.harness.ts` all pass |
| SC5: Durable state schema unchanged; no persisted-field renames. | `pipeline-state.spec.ts`, `resolve-story.spec.ts`, `develop-story-workflow.spec.ts` | `src/mastra/pipeline/state/work-item-extension.ts` (untouched), `src/mastra/pipelines/develop-story/state.ts` | full | `work-item-extension.ts` not modified; state round-trip tests pass |
| SC6: develop-task path byte-equivalent (shared factory) — its suite stays green. | `task-descriptor.spec.ts`, `state.spec.ts`, `input-schema.spec.ts`, `resolve-task.spec.ts` | `src/mastra/pipelines/develop-task/**/*.ts`, `src/mastra/pipeline/create-develop-pipeline.ts` | full | Shared `createDevelopPipeline` factory verified; develop-task suite 935/935 tests pass |

