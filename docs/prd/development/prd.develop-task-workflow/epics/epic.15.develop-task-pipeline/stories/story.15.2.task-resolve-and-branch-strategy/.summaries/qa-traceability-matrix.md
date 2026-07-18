# QA Traceability Matrix

**Story**: story.15.2.task-resolve-and-branch-strategy.md
**Generated**: 2026-06-17

| Criterion | Spec files | Src files | Coverage | Uncertainty |
|-----------|-----------|-----------|----------|-------------|
| AC1: Task resolution from `docs/tasks/` + registry (resolveTaskRef, classifyTaskRef, bare-id precedence, recursive glob, parseTaskRegistry) | `src/mastra/pipelines/develop-task/resolve-task.spec.ts` | `src/mastra/pipelines/develop-task/resolve-task.ts` | full | — |
| AC2: Branch-from-`develop` derivation (deriveTaskBranch, taskBranchStrategy, hasParentBranch policy, ensureStandaloneBranch, E2 escalation) | `src/mastra/pipeline/tools/branch.spec.ts`, `src/mastra/pipelines/develop-task/resolve-task.spec.ts` | `src/mastra/pipeline/tools/branch.ts`, `src/mastra/pipeline/state/work-item-extension.ts`, `src/mastra/pipeline/steps/create-branch-step.ts`, `src/mastra/pipeline/descriptor/work-item-descriptor.ts`, `src/mastra/pipelines/develop-task/task-branch-strategy.ts`, `src/mastra/pipelines/develop-task/resolve-task.ts` | full | — |
| AC3: `developTaskInputSchema` defined (taskRef-shaped, baseBranch describe) | `src/mastra/pipelines/develop-task/input-schema.spec.ts` | `src/mastra/pipelines/develop-task/input-schema.ts` | full | — |
| AC4: `resolve-task-step` wires resolver into Phase-0 step (declares developTaskStateSchema, resolves via resolveTaskRef, writes state, HALT path) | `src/mastra/pipelines/develop-task/input-schema.spec.ts` | `src/mastra/pipelines/develop-task/resolve-task-step.ts`, `src/mastra/pipelines/develop-task/resolve-task.ts` | full | — |
| AC5: Co-located specs cover resolution + branch derivation + registry shape (34 task cases, 4 ensureStandaloneBranch cases, 8 ensureBranches unchanged) | `src/mastra/pipelines/develop-task/resolve-task.spec.ts`, `src/mastra/pipeline/tools/branch.spec.ts`, `src/mastra/pipelines/develop-task/input-schema.spec.ts` | `src/mastra/pipelines/develop-task/resolve-task.ts`, `src/mastra/pipeline/tools/branch.ts`, `src/mastra/pipelines/develop-task/input-schema.ts` | full | — |
| AC6: No regression; type-clean (full suite passes, typecheck clean, story path byte-equivalent) | `src/mastra/pipelines/develop-task/resolve-task.spec.ts`, `src/mastra/pipeline/tools/branch.spec.ts`, `src/mastra/pipelines/develop-task/input-schema.spec.ts` | `src/mastra/pipelines/develop-task/resolve-task.ts`, `src/mastra/pipeline/tools/branch.ts`, `src/mastra/pipeline/state/work-item-extension.ts`, `src/mastra/pipeline/steps/create-branch-step.ts`, `src/mastra/pipeline/steps/create-pr-step.ts`, `src/mastra/pipeline/descriptor/work-item-descriptor.ts` | integration | Story path byte-equiv confirmed via develop-story specs remaining green; tsc clean verified in build |

