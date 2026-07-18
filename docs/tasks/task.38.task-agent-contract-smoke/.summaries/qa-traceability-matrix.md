# QA Traceability Matrix

**Task**: task.38.task-agent-contract-smoke.md
**Generated**: 2026-06-25

| Criterion | Spec files | Src files | Coverage | Uncertainty |
|-----------|-----------|-----------|----------|-------------|
| SC1: `npm run smoke:agents -- --run` exercises all six task agents through `generateStructured` and reports a per-agent PASS/FAIL | `src/mastra/pipeline/agents/require-agent-object.spec.ts` | `scripts/agent-contract-smoke.ts`, `src/mastra/pipeline/agents/require-agent-object.ts` | full | — |
| SC2: On the configured tier, all six agents return schema-valid objects (PASS) | `src/mastra/agents/develop-task/*agent*.spec.ts`, `src/mastra/agents/shared/develop-output.spec.ts`, `src/mastra/agents/shared/qa-fix-output.spec.ts`, `src/mastra/agents/shared/finalise-output.spec.ts`, `src/mastra/agents/shared/commit-output.spec.ts` | `src/mastra/agents/develop-task/develop-task-agent.ts`, `src/mastra/agents/develop-task/review-task-agent.ts`, `src/mastra/agents/develop-task/qa-task-agent.ts`, `src/mastra/agents/develop-task/qa-fix-task-agent.ts`, `src/mastra/agents/develop-task/finalise-task-agent.ts`, `src/mastra/agents/develop-task/commit-task-agent.ts` | full | — |
| SC3: The report distinguishes first-shot success from fence-fallback recovery, so silent fragility is visible | `src/mastra/pipeline/agents/require-agent-object.spec.ts` | `scripts/agent-contract-smoke.ts` | partial | Fence-fallback logic in require-agent-object.ts; smoke output validation in script |
| SC4: One short generation per agent (≤ ~6 model calls per run); no repo provisioning | — | `scripts/agent-contract-smoke.ts` (performance monitoring) | partial | Performance benchmarking not explicitly tested; relies on runtime observation |
| SC5: Guard verified: zero token spend unless `--run`/`SMOKE=1` is supplied | — | `scripts/agent-contract-smoke.ts` (guard logic at entry) | unit | Guard implemented via CLI flag + env check; manual verification in implementation report |
| SC6: `npm run typecheck` + `npm run lint` clean on the new script | — | `scripts/agent-contract-smoke.ts`, `package.json` (script wiring) | unit | Static analysis only; no dedicated test files |
| SC7: Reuses the production `generateStructured` path (no re-implemented parsing) | `src/mastra/pipeline/agents/require-agent-object.spec.ts` | `src/mastra/pipeline/agents/require-agent-object.ts`, `scripts/agent-contract-smoke.ts` | full | — |
| SC8: Script header + `package.json` script documented; implementation report records the tier matrix results | `docs/development/dogfood-test-repo.md` (reference) | `scripts/agent-contract-smoke.ts` (header), `package.json` (script entry) | partial | Documentation references present; tier matrix results in implementation record (§12) |
| SC9: `docs/development/dogfood-test-repo.md` references this smoke as the pre-dogfood agent-contract gate | — | `docs/development/dogfood-test-repo.md` | integration | Cross-reference validation required; doc links to task.38 |
