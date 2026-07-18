# QA Traceability Matrix

**Task**: task.46.runner-token-cost-and-log-glitch.md
**Generated**: 2026-06-27

| Criterion | Spec files | Src files | Coverage | Uncertainty |
|-----------|-----------|-----------|----------|-------------|
| SC1: The runner prints a per-run token total in its final summary | `src/mastra/pipeline/agents/usage-accounting.spec.ts` | `scripts/pipeline.ts`, `src/mastra/pipeline/agents/usage-accounting.ts`, `src/mastra/pipeline/agents/require-agent-object.ts`, `src/mastra/pipeline/state/work-item-extension.ts`, `src/mastra/pipeline/steps/commit-step.ts`, `src/mastra/pipeline/loops/develop-loop-body-step.ts` | full | — |
| SC2: For a task run, Stage-8 log line and commit-message prompt render `task.{id}` (no `?.` prefix), do not call task a "story" | `src/mastra/pipeline/tools/pr-title.spec.ts` | `src/mastra/pipeline/tools/pr-title.ts`, `src/mastra/pipeline/steps/commit-step.ts`, `src/mastra/pipeline/steps/create-pr-step.ts` | full | — |
| SC3: For a story run, Stage-8 output unchanged (`{epicId}.{workItemId}`, still "story") | `src/mastra/pipeline/tools/pr-title.spec.ts` | `src/mastra/pipeline/tools/pr-title.ts`, `src/mastra/pipeline/steps/commit-step.ts` | full | — |
| SC4: Verified on a harness or live run for both work-item kinds | — | `src/mastra/pipelines/develop-task/develop-task-fullspine.harness.ts` | integration | Deferred to QA/manual per task spec §9 — model env required; unit + typecheck + lint green; wiring compiles tree-wide |
