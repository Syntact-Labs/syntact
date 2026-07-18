# QA Traceability Matrix

**Task**: task.76.commit-live-dogfood-archives.md
**Generated**: 2026-07-04

| Criterion | Spec files | Src files | Coverage | Uncertainty |
|-----------|-----------|-----------|----------|-------------|
| SC1: Both `e2e-live.yml` jobs invoke `dogfood:cycle`/`dogfood:cycle:story` instead of the raw runner | — | `.github/workflows/e2e-live.yml`, `package.json` | none | Workflow-only change; no unit spec covers YAML. Verify by inspecting run steps + `workflow_dispatch` |
| SC2: A CI run yields one commit containing a new archived report file AND a new trend-log line | `scripts/e2e/dogfood-cycle-core.spec.ts`, `src/mastra/evals/live-trend.spec.ts` | `.github/workflows/e2e-live.yml`, `scripts/e2e/dogfood-cycle-core.ts`, `src/mastra/evals/live-trend.ts` | partial | Specs cover archive/trend production; the CI commit step itself is untested — pending live `workflow_dispatch` |
| SC3: A CI run with nothing new to commit does not produce an empty commit | — | `.github/workflows/e2e-live.yml` | none | Guard (`git diff --cached --quiet` after `add -f`) is CI-only YAML logic; pending live-dispatch confirmation |
| SC4: `npm run live-report` shows full per-stage analytics for a CI-produced run (not "trend-only projection") | `src/mastra/evals/live-report.spec.ts` | `src/mastra/evals/live-report.ts` | partial | Spec covers `aggregateStages`/`rowFromReport` logic; end-to-end benefit depends on a committed archive from a live CI run |
| SC5: Workflow YAML is valid (parses; both jobs resolve to 10 steps, correct ordering) | — | `.github/workflows/e2e-live.yml` | none | Verify via `yaml.safe_load` / step-count inspection; no automated spec |
| SC6: No changes to application TypeScript (`typecheck`/`biome format` unaffected) | — | — | none | Negative criterion — verify via `git diff --stat` (only workflow + runbook changed) + `npm run typecheck` |
| SC7: `docs/runbooks/live-e2e-dogfood-run.md` updated to describe new CI auto-commit behavior | — | `docs/runbooks/live-e2e-dogfood-run.md` | none | Doc change; verify by reading Quick Reference / After-the-run / CI-variant sections |
| SC8: No consumer code changes required — additive to CI only | — | — | none | Negative criterion — verify no non-CI/non-doc files changed in the diff |
