# QA Traceability Matrix

**Task**: task.4.docs-truth-pass.md
**Generated**: 2026-06-14

| Criterion | Spec files | Src files | Coverage | Uncertainty |
|-----------|-----------|-----------|----------|-------------|
| SC1: `epic-registry.md` Status column matches every epic file's frontmatter `status:` (1–15; `✅ Done` normalised to `✅ Complete`). | — | `docs/development/epic-registry.md` | partial | Documentation verification only; no automated spec |
| SC2: `AGENTS.md` no longer claims a stub test suite; `npm test` is documented in both `AGENTS.md` and the README verification procedure. | `src/mastra/tools/develop-story/run-tests.spec.ts` | `AGENTS.md`, `README.md`, `src/mastra/tools/develop-story/run-tests-tool.ts` | full | Test execution coverage validated in run-tests-tool spec |
| SC3: The three orphan step files are deleted and nothing imports them. | — | `src/mastra/workflows/develop-story/steps/` (deleted files) | full | No importers found; deletion confirmed via grep |
| SC4: `model-config.ts` comment accurately describes the shared chain's consumers. | — | `src/mastra/agents/model-config.ts` | partial | Comment update only; no spec for comment accuracy |
| SC5: Default `npm run dev` omits the weather agent/scorer; `ENABLE_REFERENCE_AGENTS=1` restores them. (Gating implemented + type-checked + builds) | — | `src/mastra/index.ts`, `src/mastra/agents/weather-agent.ts`, `src/mastra/tools/weather-tool.ts`, `src/mastra/scorers/answer-relevancy-scorer.ts` | integration | Conditional registration; no unit spec; manual smoke test documented |
| SC6: No runtime perf impact (documentation + conditional registration only). | — | `src/mastra/index.ts`, `src/mastra/agents/model-config.ts` | integration | Performance impact assessment deferred to runtime; no benchmark spec |
| SC7: `npm test` green — same pass count as HEAD (661 pass / 0 fail; no specs removed; no behaviour changed). | `src/mastra/tools/develop-story/run-tests.spec.ts` | `src/mastra/tools/develop-story/run-tests-tool.ts` | full | Test suite integration validated; 661 assertions green |
| SC8: `npx tsc --noEmit` clean. | — | `src/mastra/index.ts`, `src/mastra/agents/weather-agent.ts`, `src/mastra/agents/develop-story/commit-agent.ts`, `src/mastra/agents/develop-story/develop-agent.ts`, `src/mastra/agents/develop-story/finalise-agent.ts`, `src/mastra/agents/develop-story/qa-fix-agent.ts`, `src/mastra/agents/develop-story/review-agent.ts` | integration | TypeScript compilation gate; no unit spec |
| SC9: No new `eslint-disable`; no dead imports introduced. | — | `src/mastra/index.ts`, `src/mastra/workflows/develop-story/steps/develop-loop-body-step.ts`, `src/mastra/agents/model-config.ts` | partial | Linting check deferred to CI (task.6); manual review of imports |
| SC10: README documents the `ENABLE_REFERENCE_AGENTS` flag as the single migration step for the weather smoke test. | — | `README.md` | partial | Documentation verification only; no automated spec |
