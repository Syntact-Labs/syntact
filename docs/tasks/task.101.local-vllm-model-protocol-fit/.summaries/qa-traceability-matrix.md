# QA Traceability Matrix

**Task**: task.101.local-vllm-model-protocol-fit.md
**Generated**: 2026-07-13

Source section: `## Success Criteria` (grouped: Seam & config / Contract & connectivity / Capability validation).

| Criterion | Spec files | Src files | Coverage | Uncertainty |
|-----------|-----------|-----------|----------|-------------|
| SC1 (Seam & config): `openai-compatible/` prefix + `viaOpenAiCompatible` mapper resolves `MODEL_TIER_*=openai-compatible/<id>` to a keyless-default OpenAI-compatible config; `npm run models:show` confirms per tier | `src/mastra/agents/model-config.spec.ts` | `src/mastra/agents/model-config.ts`, `scripts/show-models.ts` | full | — |
| SC2 (Seam & config): provider-prefix enumerations in `tech-stack.md` and `coding-standards.md` include the new OpenAI-compatible seam | — | `docs/architecture/concepts/tech-stack.md`, `docs/architecture/concepts/coding-standards.md` | partial | Doc-only criterion — verified by inspection, no automated spec |
| SC3 (Seam & config): `viaOpenAiCompatible` unit-tested (prefix match, keyless default, base-URL override, passthrough) and provider-neutrality preserved (DeepSeek/OpenModel/OpenRouter/Google still resolve; full suite green) | `src/mastra/agents/model-config.spec.ts` | `src/mastra/agents/model-config.ts` | full | — |
| SC4 (Contract & connectivity): `docs/deployment/model-provider-contract.md` documents the deploy-time env surface (base URL, optional API key, `MODEL_TIER_*` map), catalogue enumeration, and capability-validation procedure — infra-neutral | — | `docs/deployment/model-provider-contract.md`, `.env.example` | partial | Doc-only criterion — verified by inspection, no automated spec |
| SC5 (Contract & connectivity): catalogue lister enumerates an OpenAI-compatible `GET /v1/models` and a `chat/completions` smoke call succeeds against a stand-in endpoint | — | `scripts/list-openai-compatible.ts`, `scripts/smoke-openai-compatible.ts` | integration | Live connectivity smoke (network-dependent); no deterministic unit spec — proven against OpenRouter stand-in (345 models; round-trip `pong`) |
| SC6 (Capability validation): full dogfood pipeline run completes green on an OpenAI-compatible substrate with structured output parsing cleanly at every judge/gate and tool-calling holding (seam activations captured) | — | — | none | PENDING follow-up (Phase 3, gated on deployer endpoint) — out of scope for this PR |
| SC7 (Capability validation): per-run latency + token/cost measured, recorded, and surfaced for the deployer to set any acceptance threshold (task.105 owns in-run enforcement) | — | — | none | PENDING follow-up (Phase 3, gated on deployer endpoint) — out of scope for this PR |
| SC8 (Capability validation): the adapter question answered in writing (adapter built only if required); contract doc finalised with the validated procedure | — | — | none | PENDING follow-up (Phase 3, gated on deployer endpoint) — out of scope for this PR |

**Coverage summary**: 8 SCs — 2 full, 2 partial, 1 integration, 3 none (all `none` are the documented PENDING Phase 3 capability-validation follow-up).
