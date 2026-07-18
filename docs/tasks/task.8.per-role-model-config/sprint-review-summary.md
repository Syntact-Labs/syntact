# Sprint Review Summary — Task 8: Per-role, env-overridable model configuration

**Status:** ✅ Accepted · **Date:** 2026-06-17 · **PR:** [#198](https://github.com/Gamaroff/syntact/pull/198) → develop · **Issue:** #159

## Summary

Replaced the single shared `agentModelConfig` chain with three env-overridable per-role tiers
(`code` / `review` / `analysis`), re-pointed all 20 agent consumers, and documented the override
variables. Operators can now change the model for any tier at runtime without a redeploy — and
revert instantly by unsetting the env var.

## Success criteria met

- ✅ `resolveTierModel(tier, env)` pure resolver with `ModelTier` type and `TIER_DEFAULTS`
  (code → `gemini-2.5-pro`/flash, review/analysis → flash/3.5-flash; `maxRetries: 4`)
- ✅ All 20 consumers re-pointed to `codeModelConfig` / `reviewModelConfig` / `analysisModelConfig`; zero `agentModelConfig` hits
- ✅ `MODEL_TIER_CODE` / `MODEL_TIER_REVIEW` / `MODEL_TIER_ANALYSIS` env overrides documented in `README.md`, `.env.example`, `AGENTS.md`
- ✅ 12 new type-strip-safe resolver tests (defaults, env override retains fallback, unknown-tier throw, whitespace trim)
- ✅ `tsc --noEmit` clean; full suite **752/752 green**; zero new biome suppressions

## Files

- `src/mastra/agents/model-config.ts` — `ModelTier`, `TIER_DEFAULTS`, `TIER_ENV_VAR`, `resolveTierModel`, exported tier configs
- `src/mastra/agents/model-config.spec.ts` (new) — 12 resolver tests (type-strip-safe)
- 18 agent files across `src/mastra/agents/develop-story/` and `src/mastra/pipelines/develop-task/agents/` — `model:` re-pointed
- `README.md`, `.env.example`, `AGENTS.md` — tier table + env var documentation

## QA

Gate **PASS** (100/100) — `task.8.gate.1.per-role-model-config.yml`. 1 cycle; no critical or important issues.
One non-blocking note: monitor pro-tier latency/cost on the code-tier hot path (reversible via `MODEL_TIER_CODE`).

## Known limitations / future work

- Interactive live-LLM develop-loop harness is credential/network-gated and runs nightly only; the
  deterministic export check + 12 resolver tests are the equivalent wiring proof.
- A finer per-agent override (below tier granularity) is deferred; tiers are the right default level.
