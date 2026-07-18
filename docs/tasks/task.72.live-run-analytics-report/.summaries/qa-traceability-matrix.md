# QA Traceability Matrix

**Task**: task.72.live-run-analytics-report.md
**Generated**: 2026-07-03

| Criterion | Spec files | Src files | Coverage | Uncertainty |
|-----------|-----------|-----------|----------|-------------|
| SC1: `npm run live-report` renders per-scenario aggregates + anomalies (zero tokens); `--json`/`--scenario`/`--since` behave as specified | `src/mastra/evals/live-report.spec.ts` | `src/mastra/evals/live-report.ts`, `package.json` | full | — |
| SC2: A non-accepted/outlier run appears in the anomaly section with runId, archive path, and suggested action | `src/mastra/evals/live-report.spec.ts` | `src/mastra/evals/live-report.ts` | full | — |
| SC3: `dogfood:cycle` prints the analyse summary after every run (live and `--dry-run`) | `src/mastra/evals/live-report.spec.ts` (`summariseScenarioForCycle`), `scripts/e2e/dogfood-cycle-core.spec.ts` | `scripts/e2e/dogfood-cycle.ts`, `src/mastra/evals/live-report.ts` | partial | dogfood-cycle-core.spec.ts does not reference the analyse wiring; `summariseScenarioForCycle` is unit-tested but the in-process wiring in dogfood-cycle.ts was verified manually via `--dry-run` |
| SC4: Unknown-schema archives are skipped with a warning, not a crash | `src/mastra/evals/live-report.spec.ts` | `src/mastra/evals/live-report.ts` | full | — |
| SC5: `npm run typecheck && npm run lint && npm test` green; new modules are strip-types-safe | — | `package.json`, `src/mastra/evals/live-report.ts`, `scripts/e2e/findings-to-task-stub.ts` | integration | Meta-criterion verified by CI toolchain commands, not a dedicated spec; strip-types safety enforced via the `--experimental-strip-types` npm script and CLI-guard idiom |
