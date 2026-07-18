# QA Traceability Matrix

**Task**: task.64.e2e-run-report-and-file-runner.md
**Generated**: 2026-07-01

| Criterion | Spec files | Src files | Coverage | Uncertainty |
|-----------|-----------|-----------|----------|-------------|
| SC1: `buildRunReport` accepted/exitCode match `classifyRunOutcome` for accepted + every `NON_ACCEPT_TERMINAL_REASONS` case | `src/mastra/evals/run-report.spec.ts` | `src/mastra/evals/run-report.ts`, `src/mastra/pipeline/agents/run-outcome.ts` | full | — |
| SC2: `npm run e2e:file` emits deterministic `happy.report.json`; `--check` passes vs baseline and fails (non-zero + `Finding`) on a stable-field regression | `src/mastra/evals/run-report-diff.spec.ts` (diff/regression logic) | `scripts/e2e/run-e2e-file.ts`, `src/mastra/evals/run-report-diff.ts`, `src/mastra/evals/e2e/happy.baseline.json` | partial | Runner script itself has no `.spec.ts`; determinism + `--check` exit codes verified via manual runner smoke (Implementation Record), not an automated test |
| SC3: `npm run harness` fully green after the fixture extraction | `src/mastra/pipelines/develop-task/develop-task-fullspine.harness.ts` | `src/mastra/pipelines/develop-task/develop-task-fullspine-fixture.ts` | integration | Harness (`*.harness.ts`) is the regression guard, run via `npm run harness` not `npm test`; extraction-affected file 16/16 green, one unrelated timing flake noted in another harness |
| SC4: `e2e.yml` runs green on `workflow_dispatch` and uploads the report artifact | — | `.github/workflows/e2e.yml` | none | No automated test; workflow verified structurally only — requires push + a `workflow_dispatch` run to confirm (deferred to QA/finalise per task doc) |
| SC5 (Quality): `npm test`, `npm run typecheck`, `npm run lint` all green; new pure modules load under strip-types | `src/mastra/evals/run-report.spec.ts`, `src/mastra/evals/run-report-diff.spec.ts` | `src/mastra/evals/run-report.ts`, `src/mastra/evals/run-report-diff.ts` | full | Pure modules confirmed `@mastra/core`-free (header comments + `.ts`-extension imports for strip-types) |
| SC6 (Quality): volatile fields (runId, timestamps, durationMs, tokenUsage, commitHash, prUrl) excluded from the diff | `src/mastra/evals/run-report-diff.spec.ts` (volatile-only diff → `ok:true`) | `src/mastra/evals/run-report-diff.ts`, `src/mastra/evals/run-report.ts` (stable/volatile schema split) | full | — |
