# Sprint Review Summary — Task 101

**Task:** Self-hosted / OpenAI-compatible model-provider fit
**Status:** ✅ Accepted (2026-07-13)
**PR:** [#421](https://github.com/Gamaroff/syntact/pull/421) → develop
**GitHub Issue:** [#398](https://github.com/Gamaroff/syntact/issues/398)
**QA Gate:** PASS (100/100)

---

## Summary

Added a portable, env-driven **OpenAI-compatible model-provider seam** so a deployer can point any agent tier at their own `/v1` `chat/completions` endpoint (vLLM, Ollama, TGI, LM Studio, or any OpenAI-compatible cloud API) with zero code change, and published the deploy-time contract. This closes the portability gap — syntact was previously validated primarily against DeepSeek/OpenModel.

## Success Criteria Met (in-scope)

- ✅ `openai-compatible/<id>` prefix + keyless-default `viaOpenAiCompatible` mapper, wired into `resolveTierModel` + `resolveScorerModel`; `models:show` confirms per tier.
- ✅ Provider-prefix enumerations extended (tech-stack.md, coding-standards.md).
- ✅ Unit-tested (11 new cases incl. provider-neutrality byte-identical assertion); full suite 1754/1754 green.
- ✅ Self-contained deploy contract `docs/deployment/model-provider-contract.md`.
- ✅ Catalogue lister + connectivity smoke — live-proven against an OpenRouter stand-in (345 models; `chat/completions` round-trip `pong`).

## Deferred (PENDING follow-up, by design)

- ⏳ Phase 3 — live capability dogfood run against a specific deployer-supplied model (structured-output + tool-calling validation, latency/cost). Gated on an endpoint (D1/D2). Adapter question already answered in writing (no adapter needed).

## Key Features Implemented

- Keyless-by-default seam (base URL required, API key optional) — mirrors `viaOpenRouter`'s inline config with `viaDeepSeek`'s keyless-safe passthrough.
- `scripts/list-openai-compatible.ts` + `scripts/smoke-openai-compatible.ts` + `models:list-openai-compatible` / `models:smoke-openai-compatible` npm scripts.
- `show-models.ts` `[via OpenAI-compatible]` readout + endpoint banner (apiKey masked).

## Files Modified / Added

- `src/mastra/agents/model-config.ts`, `src/mastra/agents/model-config.spec.ts`
- `scripts/list-openai-compatible.ts` (new), `scripts/smoke-openai-compatible.ts` (new), `scripts/show-models.ts`
- `package.json`, `.env.example`
- `docs/deployment/model-provider-contract.md` (new)
- `docs/architecture/concepts/tech-stack.md`, `docs/architecture/concepts/coding-standards.md`

## Testing & QA

- Full suite: 1754/1754 pass, 0 fail (regression gate — provider-neutrality preserved).
- QA gate: PASS 100/100; adversarial diff code review: 0 correctness bugs (1 low cleanup applied — trailing-slash normalisation).
- Connectivity live-proven against an OpenRouter stand-in.

## Impact & Breaking Changes

None. Additive, opt-in seam (inert unless env-configured). Committed DeepSeek/Google defaults unchanged. Rollback is instant (unset env vars).

## Known Limitations / Future Work

- Phase 3 live capability validation is deferred pending a deployer endpoint.
- Optional: factor out the shared base-URL/header boilerplate in the two diagnostic scripts (low priority).
