# QA Traceability Matrix

**Task**: task.63.remove-cognee-integration.md
**Generated**: 2026-07-01

> This is a **removal/revert** task. "Coverage" is assessed against verification evidence (grep sweeps, deletion checks, guarding specs) rather than new feature code. `full` = removal confirmed by direct evidence; `integration` = validated by a build/test command not run in this read-only pass.

| Criterion | Spec files | Src files | Coverage | Uncertainty |
|-----------|-----------|-----------|----------|-------------|
| SC1 (FUNCTIONAL): All `cognee-*.ts` tool/step/config files deleted, including co-located specs | — | — (all deleted) | full | `find src -iname '*cognee*'` returns nothing; `cognee-ingest.harness.ts` + `cognee-ingest-step.ts` confirmed absent |
| SC2 (FUNCTIONAL): `create-develop-pipeline.ts` no longer imports/wires `cogneeIngestStep` | — | `src/mastra/pipeline/factory/create-develop-pipeline.ts` | full | `grep -in cognee` on file returns nothing |
| SC3 (FUNCTIONAL): None of the 6 agents register `cogneeQueryTool` | — | `src/mastra/agents/develop-task/{develop-task-agent,qa-fix-task-agent,qa-task-agent}.ts`, `src/mastra/agents/develop-story/{develop-agent,qa-story-agent,qa-fix-agent}.ts` | full | All 6 files present; `grep -rin cognee src/mastra/agents/` returns nothing |
| SC4 (FUNCTIONAL): `instruction-templates.ts` no longer defines/interpolates `cogneeRecall` | `src/mastra/pipeline/agents/instruction-templates.spec.ts` | `src/mastra/pipeline/agents/instruction-templates.ts`, `instruction-baselines.ts` | full | `grep -in cognee` on both src files returns nothing; byte-equivalence spec present |
| SC5 (PERFORMANCE): No performance claims made or measured (pure removal, off-by-default feature) | — | — | none | N/A by design — no performance surface to test |
| SC6 (CODE QUALITY): `npm run typecheck` passes | — | (whole `src/` tree — orphaned-import guard) | integration | Not run in read-only mapper pass; grep confirms no orphaned `cognee-*` imports remain |
| SC7 (CODE QUALITY): `npm run lint` (biome) passes | — | (whole `src/` tree) | integration | Not run in read-only pass; grep confirms no stray Cognee comment fragments |
| SC8 (CODE QUALITY): `npm test` passes incl. `instruction-templates.spec.ts` byte-equivalence | `src/mastra/pipeline/agents/instruction-templates.spec.ts` | `instruction-templates.ts`, `instruction-baselines.ts` | integration | Guarding spec present and both src sides Cognee-free; execution deferred to /qa-task |
| SC9 (CODE QUALITY): `npm run harness` passes (pipeline builds/runs without ingest step) | `*.harness.ts` suite | `src/mastra/pipeline/factory/create-develop-pipeline.ts` | integration | `cognee-ingest.harness.ts` deleted; harness run deferred to /qa-task |
| SC10 (CODE QUALITY): No orphaned imports or unused exports left behind | — | (whole `src/` tree) | integration | Repo-wide `grep -ril cognee src/` returns nothing; final confirmation via typecheck |
| SC11 (MIGRATION): `task-registry.md` row 47 annotated as reverted by task.63 | — | `docs/tasks/task-registry.md` | full | Row 47 reads "...(reverted by task.63)"; row retained not deleted |
| SC12 (MIGRATION): `getting-started.md` + `setup-dev.sh` no longer reference Cognee, remaining steps renumbered | — | `docs/development/getting-started.md`, `scripts/setup-dev.sh` | partial | `grep -in cognee` on both returns nothing; step renumbering correctness is a manual/visual check not verifiable by grep |
| SC13 (MIGRATION): Historical `task.47`/`task.48`/`task.49` docs remain untouched | — | `docs/tasks/task.47.cognee-knowledge-graph-memory/` (+ task.48/49 refs) | full | task.47 dir intact (10+ artifacts); incidental Cognee mentions preserved in task.48/task.49 docs |
