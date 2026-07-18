---
id: task.101.plan
title: "Implementation Plan: Self-hosted / OpenAI-compatible model-provider fit"
type: plan
task-ref: task.101.local-vllm-model-protocol-fit.md
---

# Implementation Plan: Self-hosted / OpenAI-compatible model-provider fit

This plan is the *how* for [task.101.local-vllm-model-protocol-fit.md](task.101.local-vllm-model-protocol-fit.md). It assumes the reader has the task doc's §3 Technical Background in hand. The repo work (seam, contract doc, unit tests, connectivity smoke) is fully finalisable now; only the **live capability run against a specific deployed endpoint is a PENDING follow-up** (Phase 3), and it can be dry-run against any stand-in OpenAI-compatible endpoint (a local vLLM/Ollama/TGI/LM Studio or OpenRouter) in the meantime. Endpoint URL, auth, and tier→model mapping are **deploy-time env config**, documented in `docs/deployment/model-provider-contract.md`, never baked into the codebase.

## Guiding principle

The OpenAI-compatible path is **not new architecture** — it is one more entry in the existing mapper chain in `src/mastra/agents/model-config.ts`:

```
resolveTierModel(tier) → viaOpenRouter(viaDeepSeek(viaOpenModel(entry.model, env), env), env)
```

`viaOpenRouter` is the template: it turns `openrouter/<slug>` into an inline OpenAI-compatible custom-provider config `{ providerId, modelId, url, apiKey }`, needs no global env mutation, and passes every non-matching string through untouched. `viaDeepSeek` is the **keyless-safe** template: it never throws when its key is absent, so module load survives keyless/mocked contexts. A self-hosted OpenAI-compatible endpoint (vLLM/Ollama/TGI/LM Studio) is the same `/v1` `chat/completions` shape, so `viaOpenAiCompatible` is a near-copy of `viaOpenRouter` with `viaDeepSeek`'s keyless default. **Do not reinvent routing — clone the proven mapper.**

## Phase 1 — Connect & enumerate (against any OpenAI-compatible endpoint)

**Goal:** prove the lister + smoke work against any OpenAI-compatible base URL, keyless or bearer.

1. Author `scripts/list-openai-compatible.ts` by cloning `scripts/list-openmodel.ts` (which already does `GET {base}/models` and prints ready-to-paste tier values). Read the base URL from `OPENAI_COMPATIBLE_BASE_URL` and the optional key from `OPENAI_COMPATIBLE_API_KEY`; send the bearer header **only when a key is present** (keyless-first). Keep it strip-types-safe (top-level `export {}`, no `@mastra/core` import) so it runs under the same `node --env-file-if-exists=.env --experimental-strip-types` invocation as `models:list`. Add a `models:list-openai-compatible` (or reuse a `--target` flag) npm script.
2. Smoke a single `chat/completions` round-trip against a stand-in model to confirm both the keyless and bearer paths yield a non-empty completion (a throwaway `.mts` in repo root run via `node --import tsx`, per the shell-wrapper memory — bare `node -e` trips the nvm wrapper).
3. Draft `docs/deployment/model-provider-contract.md`: the deploy-time env surface (base URL, optional API key), how to enumerate a catalogue, and the run-planning inputs (rate limits / concurrency / context-window a deployer should record). Infra-neutral — no endpoint or company name.

**Exit:** `GET /v1/models` returns the catalogue against a stand-in endpoint; one completion succeeds (keyless + bearer); the contract doc drafts the env surface.

## Phase 2 — Add the `viaOpenAiCompatible` seam & make the tiers mappable

**Goal:** `MODEL_TIER_*=openai-compatible/<id>` resolves to a working OpenAI-compatible config for every tier, keyless by default.

1. In `src/mastra/agents/model-config.ts`, add next to the OpenRouter block:
   - `export const OPENAI_COMPATIBLE_PROVIDER_PREFIX = 'openai-compatible/';`
   - `export function viaOpenAiCompatible(model, env = process.env)` — return `model` unchanged unless it's a string starting with `OPENAI_COMPATIBLE_PROVIDER_PREFIX`; otherwise build `{ providerId: 'openai-compatible', modelId: model.slice(prefix.length), url: env.OPENAI_COMPATIBLE_BASE_URL, apiKey: env.OPENAI_COMPATIBLE_API_KEY }`. **Keyless default:** allow an empty/placeholder key rather than throwing (mirroring `viaDeepSeek`, unlike `viaOpenRouter`) — self-hosted endpoints commonly run without per-call auth. `OPENAI_COMPATIBLE_BASE_URL` is required for a `openai-compatible/` id; throw a clear error only if the prefix is requested with no base URL set.
2. Insert `viaOpenAiCompatible` into the mapper chain in `resolveTierModel` **and** `resolveScorerModel`: `viaOpenAiCompatible(viaOpenRouter(viaDeepSeek(viaOpenModel(entry.model, env), env), env), env)`. Order is immaterial because each mapper only touches its own prefix — but keep it consistent across both resolvers.
3. Extend `scripts/show-models.ts`: add a `[via OpenAI-compatible]` branch to the per-tier readout and print `OpenAI-compatible endpoint: ON → <url>` alongside the existing OpenModel/OpenRouter lines. The `renderModel` masking already hides `apiKey`.
4. Extend the provider-prefix enumerations so the docs stay a single source of truth:
   - `docs/architecture/concepts/tech-stack.md` (§ model-routing) — add the `openai-compatible/*` seam to the "direct provider seams (OpenAI-compatible inline configs)" line alongside `deepseek/*` and `openrouter/*`. Describe it generically (self-hosted or cloud OpenAI-compatible endpoint), no company/endpoint name.
   - `docs/architecture/concepts/coding-standards.md` (§ `jsonStructuredOutput` providers) — add the OpenAI-compatible provider to the enumerated provider list.
5. Document `OPENAI_COMPATIBLE_BASE_URL` / `OPENAI_COMPATIBLE_API_KEY` + an example `MODEL_TIER_*=openai-compatible/<id>` in `.env.example`.
6. Verify with `npm run models:show` — correct `url`, masked key, `[via OpenAI-compatible]` on each tier.

**Exit:** `models:show` reports tiers routing to the OpenAI-compatible endpoint; `viaOpenAiCompatible` unit tests pass; non-matching strings still pass through untouched; provider-prefix docs updated.

## Phase 3 — Capability validation (full dogfood run) — **PENDING / follow-up**

**Goal:** prove a chosen model sustains the pipeline end-to-end. This is the capability phase; it is **de-scoped from autonomous finalisation** because it needs a deployer-supplied live endpoint — dry-run it against a stand-in OpenAI-compatible endpoint in the meantime.

1. Point the tiers at the candidate model (Phase 2) and run a full dogfood pipeline (`--kind all`, both paths), as done in prior `docs/testing/dogfood-run-*.md` reports.
2. **Instrument structured output:** the judges/gates call through `generateStructured`/`generateStructuredResilient` in `src/mastra/pipeline/agents/require-agent-object.ts`, which already fall back to `extractJsonObject` when the model fences its JSON. Capture whether the fallback fired (a clean run = the model emits parseable structured output; frequent `extractJsonObject` recoveries = the model fences like DeepSeek, which is *fine*; a *parse failure past* the fallback = a new failure mode to fix, e.g. widen `jsonStructuredOutput`'s `errorStrategy:'warn'` handling or the extractor).
3. **Instrument tool-calling:** `PIPELINE_TOOLCALL_REPAIR` (default on) in `src/mastra/pipeline/tools/tool-call-repair.ts` repairs malformed tool calls. Log repair activations. If the model can't produce usable tool calls even with repair, that's the R1 failure — escalate model choice rather than over-fitting the repair seam.
4. **Measure latency + token/cost** per run and surface the numbers for the **deployer** to set any acceptance threshold; **task.105** owns in-run *enforcement / ceilings*. The dogfood reports already track token usage per path; add wall-clock.
5. Write `docs/testing/dogfood-run-<date>-openai-compatible.md` in the style of the existing run reports: model(s) used, both-path outcome, structured-output/tool-call observations, latency/cost, and any seam tuning applied.
6. Repeat per candidate model until a mapping runs green on both paths.

**Exit:** a green `--kind all` run on the OpenAI-compatible substrate with structured output + tool-calling validated and metrics recorded.

## Phase 4 — Provider-neutrality regression + adapter (contingent)

**Goal:** confirm the new seam broke nothing, and answer the adapter question.

1. **Regression:** run the model-config unit suite and a smoke resolution for `deepseek/*`, `openmodel/*`, `openrouter/*`, `google/*` — assert the new seam left them unchanged. Confirm the committed fallbacks are still retained under an `openai-compatible/` override (availability invariant).
2. **Answer the adapter question:** during Phase 3, note whether any agent depended on Anthropic-specific behaviour (e.g. a prompt-caching header, an Anthropic-only stop reason, or tool-result formatting) that the OpenAI-compatible path couldn't express. The strong prior — given `viaOpenRouter`/`viaDeepSeek` already run the same agents over OpenAI-compatible endpoints — is *no adapter needed*. Record the finding either way.
3. **Only if an adapter is required:** build a minimal OpenAI↔Anthropic shim, keep it opt-in per prefix, preserve the fallback invariant, unit-test it, and write an ADR under `docs/` documenting why (mirroring the ADR pattern referenced in the library-skills memory).
4. Finalise `docs/deployment/model-provider-contract.md` with the validated capability-run procedure + the adapter decision, so downstream deployment-contract tasks (task.103 deployment-contract, task.104 storage-state, task.105 metrics) have a stable reference.

**Exit:** existing provider paths regression-green; adapter question answered in writing; contract doc finalised.

## Key Patterns & References

- **Mapper template:** `viaOpenRouter` in `src/mastra/agents/model-config.ts` — the exact inline OpenAI-compatible config shape to clone (`{ providerId, modelId, url, apiKey }`, no global env mutation, prefix-gated, passthrough-by-default).
- **Keyless-safe precedent:** `viaDeepSeek` (same file) — the keyless passthrough pattern the new seam defaults to (self-hosted endpoints often run without per-call auth).
- **Catalogue lister:** `scripts/list-openmodel.ts` — `GET {base}/models`; clone for `list-openai-compatible` (send the bearer header only when a key is present).
- **Resolved-config readout:** `scripts/show-models.ts` (`npm run models:show`) — add the `[via OpenAI-compatible]` branch; `renderModel` already masks keys.
- **Provider-prefix enumerations:** `docs/architecture/concepts/tech-stack.md` (§ model-routing) and `docs/architecture/concepts/coding-standards.md` (§ structured-output providers) — extend both to include the new seam.
- **Structured-output seam:** `jsonStructuredOutput` / `extractJsonObject` / `generateStructured` / `generateStructuredResilient` in `src/mastra/pipeline/agents/require-agent-object.ts`.
- **Tool-call-repair seam:** `src/mastra/pipeline/tools/tool-call-repair.ts`, gated by `PIPELINE_TOOLCALL_REPAIR` (`=0` disables; default on).
- **Transport resilience:** `isTransportError` / `withTransportRetry` (task.96) — confirm it classifies the endpoint's error shapes.
- **Deploy-time contract (this task's in-repo deliverable):** `docs/deployment/model-provider-contract.md` — the deployer's env surface (base URL, optional key, `MODEL_TIER_*` map) + capability-validation procedure. Sits in the portable deployment-contract tree (`docs/deployment/index.md`, `deployment-contract.md`).
- **Threshold ownership:** latency/cost **threshold-setting** is left to the **deployer**; **in-run enforcement / ceilings** → task.105 (`observability-metrics-contract.md`). This task only measures and surfaces the numbers.
- **Memory gotchas:** `.env` `MODEL_TIER_*` masks committed defaults; bare `node`/`npx` trip the nvm wrapper (use `./node_modules/.bin/*` + a temp `.mts` via `node --import tsx`); `@mastra/core` won't load under `--experimental-strip-types` (keep lister/scripts type-strip-safe).

## Testing Approach

1. **Unit first (no live endpoint needed):** `viaOpenAiCompatible` spec co-located with the model-config tests — prefix match, `OPENAI_COMPATIBLE_BASE_URL` override, **keyless default** behaviour (no throw when key absent), passthrough of `deepseek/`/`openrouter/`/`google/` strings. Plus a provider-neutrality assertion that the existing resolution outputs are byte-identical with the seam present.
2. **Config check:** `npm run models:show` with `MODEL_TIER_*=openai-compatible/<id>` set.
3. **Connectivity smoke:** `scripts/list-openai-compatible.ts` + one `chat/completions` round-trip against a stand-in endpoint (keyless + bearer).
4. **Capability run (PENDING):** full dogfood `--kind all` on the OpenAI-compatible substrate, capturing `extractJsonObject` / `tool-call-repair` activations and latency/cost.
5. **Regression:** full existing suite green; a DeepSeek/OpenModel smoke run still green (no hard-coupling to the new seam).

Build seam + unit + connectivity (steps 1–3) and the contract doc *now* — these finalise autonomously. Gate only the capability run (step 4) on a deployer-supplied endpoint, keeping the follow-up as narrow as possible.
