# QA Traceability Matrix — task.8 (per-role model config)

Maps each Success Criterion (§9) to implementing source/test files. Generated during develop-task Step 5 (QA).

| Criterion | Spec files | Src files | Coverage | Uncertainty |
|-----------|-----------|-----------|----------|-------------|
| SC1: `model-config.ts` exports `code/review/analysisModelConfig`; `agentModelConfig` removed | `src/mastra/agents/model-config.spec.ts` | `src/mastra/agents/model-config.ts` | full | — |
| SC2: 4 source-writing agents resolve to `code` tier (gemini-2.5-pro primary, flash fallback) | `src/mastra/agents/model-config.spec.ts` | `develop-story/develop-agent.ts`, `develop-story/qa-fix-agent.ts`, `pipelines/develop-task/agents/develop-task-agent.ts`, `pipelines/develop-task/agents/qa-fix-task-agent.ts` | full | — |
| SC3: 6 review agents + 10 analysis nodes resolve to flash chains | `src/mastra/agents/model-config.spec.ts` | All 16 review/analysis re-points across `develop-story`, `develop-task`, `pipeline/loops`, `weather-agent` | full | — |
| SC4: `MODEL_TIER_CODE/REVIEW/ANALYSIS` overrides primary at runtime; fallback retained | `src/mastra/agents/model-config.spec.ts` (override cases) | `src/mastra/agents/model-config.ts` (`resolveTierModel`, `TIER_ENV_VAR`) | full | — |
| SC5: `structuredOutputModel` unchanged | — | `src/mastra/agents/model-config.ts` | unit | Inline const export; no dedicated spec |
| SC6: FR7 fallback-chain + per-model p-retry preserved per tier (≥1 fallback) | `src/mastra/agents/model-config.spec.ts` (length≥2 invariant) | `src/mastra/agents/model-config.ts` (`TIER_DEFAULTS`) | full | — |
| SC7: No retry-count/backoff change for review/analysis tiers | `src/mastra/agents/model-config.spec.ts` (maxRetries preserved) | `src/mastra/agents/model-config.ts` (`maxRetries: 4` per entry) | full | — |
| SC8: `tsc --noEmit` clean | — | All re-points + model-config.ts; `grep -rn "agentModelConfig" src/` → zero hits | build | Build verification |
| SC9: Full spec suite green; spec passes under `--experimental-strip-types` | `src/mastra/agents/model-config.spec.ts` (12 cases, no `@mastra/core` runtime import) | `src/mastra/agents/model-config.ts` (pure resolver) | full | — |
| SC10: Stale "three develop-story agents" comment corrected (20 consumers / 3 tiers) | — | `src/mastra/agents/model-config.ts` (module header) | doc | Documentation only |
| SC11: `MODEL_TIER_*` vars documented in README, `.env.example`, `AGENTS.md` | — | `README.md`, `.env.example`, `AGENTS.md` | doc | Verified via grep |

> SC = Success Criterion (functional/performance/quality/migration items in §9). 11 criteria mapped; all have an implementing artifact. SC5/SC8/SC10/SC11 are config/doc/build-verified (no dedicated unit test by design).
