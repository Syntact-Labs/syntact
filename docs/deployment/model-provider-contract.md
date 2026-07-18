# Model-Provider Contract (deploy-time)

> **Audience:** whoever deploys syntact. This document is the **contract** between the portable syntact
> codebase and your infrastructure's model provider. Everything here is **deploy-time env config** —
> nothing in this document is baked into the repo, and no endpoint, company, or cluster specifics are
> committed. You supply the endpoint; the pipeline supplies the seam.
>
> _This file is part of syntact's portable deployment-contract set. Sibling contracts
> (`deployment-contract.md`, `storage-state-contract.md`, `observability-metrics-contract.md`) are
> authored by their own tasks (103/104/105) and may not exist yet — this contract is self-contained and
> does not depend on them._

## 1. What syntact needs from a model provider

syntact is a portable Mastra workflow framework. Its pipeline agents resolve one of three **tiers** —
`code`, `review`, `analysis` — to a model, each a small failover chain. A tier's model is any
provider-prefixed id string (`src/mastra/agents/model-config.ts`). syntact can run against:

- a **native** provider Mastra's router supports directly (`google/*`, `anthropic/*`, `openai/*`);
- the **OpenModel** gateway (`openmodel/*`, Anthropic-Messages protocol);
- **DeepSeek** direct (`deepseek/*`);
- the **OpenRouter** gateway (`openrouter/*`);
- **any OpenAI-compatible `/v1` endpoint you host or subscribe to** (`openai-compatible/*`) — vLLM, Ollama,
  TGI, LM Studio, or a cloud OpenAI-compatible API. **This is the portability path** this contract covers.

You do **not** have to change any code to point a tier at your endpoint. You set env vars.

## 2. The env surface (what you set)

| Env var | Required? | Meaning |
|---------|-----------|---------|
| `OPENAI_COMPATIBLE_BASE_URL` | **Required** for any `openai-compatible/*` id | Your endpoint's OpenAI-compatible base URL, ending in `/v1` (e.g. `http://vllm.internal:8000/v1`). Requesting an `openai-compatible/*` model with this unset throws a clear error at resolve time. |
| `OPENAI_COMPATIBLE_API_KEY` | **Optional** | Bearer token for the endpoint. **Keyless by default** — leave unset for a self-hosted endpoint that needs no auth; a bearer header is sent only when this is present. |
| `MODEL_TIER_CODE` / `MODEL_TIER_REVIEW` / `MODEL_TIER_ANALYSIS` | Optional (per tier) | Point a tier's **primary** at your endpoint: `MODEL_TIER_CODE=openai-compatible/<model-id>`. The committed fallback (a `google/*` model) is always retained, so a tier can never lose its failover path. |
| `MODEL_TIER_CODE_FALLBACK` / `MODEL_TIER_REVIEW_FALLBACK` / `MODEL_TIER_ANALYSIS_FALLBACK` | Optional (per tier) | Point a tier's **fallback** at your endpoint (or a second local model), replacing the committed `google/*` failover: `MODEL_TIER_CODE_FALLBACK=openai-compatible/<model-id>`. Unset ⇒ the committed `google/*` fallback is retained, exactly as today. |
| `MODEL_LOCAL_ONLY` | Optional | Set to the literal `1` to make model resolution **fail at boot** if any tier (primary or fallback) or the scorer resolves to a non-locally-routable id. See §10. |
| `SCORER_MODEL` | Optional | The LLM-judge scorer's single model; `openai-compatible/<id>` works here too. |

**Model id after the prefix.** `openai-compatible/<id>` — `<id>` is your endpoint's own model name exactly
as it appears in `GET /v1/models`. It may contain a slash (only the first `openai-compatible/` segment is
stripped): `openai-compatible/meta-llama/Llama-3.1-8B` → model id `meta-llama/Llama-3.1-8B`.

**Provider-neutrality invariant.** Adding an `openai-compatible/*` override never affects the other
providers. With no `openai-compatible/*` id set, resolution is byte-identical to a stock deployment. The
committed defaults (DeepSeek primary + Google fallback) still resolve and run.

## 3. Enumerate your endpoint's catalogue

List the models your endpoint exposes, formatted as ready-to-paste tier values:

```bash
export OPENAI_COMPATIBLE_BASE_URL=http://your-endpoint:8000/v1
# export OPENAI_COMPATIBLE_API_KEY=...   # only if your endpoint needs a bearer token
npm run models:list-openai-compatible
```

This runs `GET {base}/models` (keyless, or with a bearer header if a key is set) and prints
`openai-compatible/<id>` lines you can paste into a `MODEL_TIER_*` var.

## 4. Confirm connectivity (smoke)

Before pointing a tier at the endpoint, confirm one `chat/completions` round-trip succeeds:

```bash
npm run models:smoke-openai-compatible -- <model-id-from-the-catalogue>
```

A `✅ Round-trip OK` line means the endpoint answers over the keyless (or bearer) path you configured.
This is a raw-HTTP check — it does not import the pipeline, so it works against any stand-in endpoint (a
local vLLM/Ollama or an OpenAI-compatible cloud API) while you validate.

## 5. Verify the tier wiring

After setting `MODEL_TIER_*` in `.env`, confirm each tier resolves to your endpoint:

```bash
npm run models:show
```

You should see, for each overridden tier, the `[via OpenAI-compatible]` marker, the resolved `url`, and a
**masked** `apiKey` (never the live key), plus an `OpenAI-compatible endpoint: ON → <url>` banner line.

## 6. Capability validation (the real risk — do this before you rely on a model)

Structured output and tool-calling are **model-sensitive**. The seams that hold for DeepSeek may need
re-validation against your chosen model. syntact carries the harness to prove it per deployment:

1. **Point the tiers** at your endpoint's model(s) via `MODEL_TIER_*`.
2. **Run a full pipeline** end-to-end (the dogfood `--kind all` run, both the story and task paths), as in
   the existing `docs/testing/dogfood-run-*.md` reports.
3. **Structured output** — the judges/gates call through `generateStructured` /
   `generateStructuredResilient` (`src/mastra/pipeline/agents/require-agent-object.ts`), which recover a
   JSON object from prose/`json`-fenced output via `extractJsonObject`. A clean run means the model emits
   parseable structured output; frequent recoveries mean it fences like DeepSeek (fine); a parse failure
   *past* the recovery is a new failure mode to address.
4. **Tool-calling** — `PIPELINE_TOOLCALL_REPAIR` (default on; `=0` disables) in
   `src/mastra/pipeline/tools/tool-call-repair.ts` repairs malformed tool calls. Capture repair
   activations. If a model can't produce usable tool calls even with repair, choose a different model
   rather than over-fitting the repair seam.
5. **Transport errors** — `isTransportError` / `withTransportRetry` classify timeouts and error shapes and
   apply bounded retry. If your endpoint surfaces an error shape they don't recognise, extend the
   classifier.
6. **Measure latency + token/cost** per run and record them. **Setting any acceptance threshold is your
   call as the deployer** — syntact only measures and surfaces the numbers. In-run cost enforcement /
   ceilings are a separate concern (`observability-metrics-contract.md`, authored by task.105).

Record the outcome per candidate model in a dated `docs/testing/dogfood-run-<date>-openai-compatible.md`.

## 7. Run-planning inputs to record (D3)

Because syntact fans out across many agents, capture these endpoint properties before a full run so you can
size concurrency and context:

- **Rate limits / concurrency** the endpoint allows (requests/min, max concurrent).
- **Context window** per model (the pipeline's larger prompts must fit).
- **Throughput / latency** at your expected concurrency.

## 8. Rollback

The seam is additive and opt-in, so rollback is instant and staged:

- **Config-level (instant):** unset `OPENAI_COMPATIBLE_BASE_URL` and the `MODEL_TIER_*` overrides. Tiers
  fall back to the committed DeepSeek/Google defaults — the pipeline resolves and runs exactly as before.
- **Verification after rollback:** `npm run models:show` shows the committed defaults; a
  DeepSeek/OpenModel smoke run stays green.

## 9. Adapter question (Anthropic-specific behaviour)

The strong prior — given `viaOpenRouter` / `viaDeepSeek` already run the same agents over OpenAI-compatible
endpoints — is that **no OpenAI↔Anthropic adapter is required**: the pipeline agents depend only on
structured output (via `jsonPromptInjection`, provider-neutral) and tool-calling (guarded by the repair
seam), not on Anthropic-only features (prompt-caching headers, Anthropic-specific stop reasons, or
Anthropic tool-result formatting). If your capability run (§6) surfaces an agent that does depend on such
behaviour, that is when an adapter shim would be introduced — opt-in per prefix, preserving the fallback
invariant. **As of task.101 no adapter is needed** for the OpenAI-compatible path.

## 10. Fully local / air-gapped deployment

To run with **zero cloud-provider egress** — every tier's full chain, and the scorer, resolved to
your own endpoint:

1. **Point every tier's primary at your endpoint:**
   ```bash
   export OPENAI_COMPATIBLE_BASE_URL=http://vllm.internal:8000/v1
   export MODEL_TIER_CODE=openai-compatible/<model-id>
   export MODEL_TIER_REVIEW=openai-compatible/<model-id>
   export MODEL_TIER_ANALYSIS=openai-compatible/<model-id>
   ```
2. **Point every tier's fallback at a local model too** — or explicitly accept running with no
   failover for that tier:
   ```bash
   export MODEL_TIER_CODE_FALLBACK=openai-compatible/<second-model-id>
   export MODEL_TIER_REVIEW_FALLBACK=openai-compatible/<second-model-id>
   export MODEL_TIER_ANALYSIS_FALLBACK=openai-compatible/<second-model-id>
   ```
   Leaving a `*_FALLBACK` unset keeps the committed `google/*` fallback — **this will fail the
   `MODEL_LOCAL_ONLY` check below**. If you knowingly want to run without a local-only guarantee,
   skip step 5 instead of setting these.
3. **Point the scorer at a local model** (or leave it unset and skip step 5 for the scorer only):
   ```bash
   export SCORER_MODEL=openai-compatible/<model-id>
   ```
4. **Validate BEFORE enabling enforcement** (suitable for a CI/CD image-build step too):
   ```bash
   npm run models:smoke-local-only
   ```
   Prints a PASS/FAIL line per tier + scorer. **Run this before step 5, not after** —
   `resolveTierModel`'s guard fires at module-load time once `MODEL_LOCAL_ONLY` is ambient in your
   shell/`.env`, so validating first (while the flag is still unset) gets you a clean per-tier
   report instead of the raw thrown error a partially-configured deployment would otherwise hit on
   the very next command. Fix any `❌` line, re-run, repeat until every line is `✅`.
5. **Enable the enforcement guard** (only once step 4 is all-`✅`):
   ```bash
   export MODEL_LOCAL_ONLY=1
   ```
6. **Confirm the running deployment still resolves clean:**
   ```bash
   npm run models:show
   ```
   A clean run (no thrown error) with every tier showing `[via OpenAI-compatible]` — and a
   `MODEL_LOCAL_ONLY: on` banner line — confirms the deployment is fully local end-to-end. A thrown
   `MODEL_LOCAL_ONLY is set but ... resolves to non-local model "..."` error at this point means
   something changed since step 4 (e.g. a `.env` edit) — re-run step 4 to isolate which entry.

**Rollback**: unset `MODEL_LOCAL_ONLY` — the pipeline still runs against whatever `MODEL_TIER_*`
you've configured, just without the boot-time cloud-egress assertion.
