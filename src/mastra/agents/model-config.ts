import type { ModelWithRetries } from '@mastra/core/agent';
import type { MastraModelConfig } from '@mastra/core/llm';

/**
 * Per-role model tiers for the 20 agent consumers across both pipelines — 12 `develop-story` agents
 * (`developAgent`, `qaFixAgent`, `reviewAgent`, `qaStoryAgent`, `finaliseAgent`, `commitAgent`, and the
 * analysis nodes `surfaceMapAgent`, `testTriageAgent`, `traceabilityMapperAgent`, `trackerPollAgent`,
 * `resumeDetectorAgent`, `prBodySummariserAgent`), 6 `develop-task` agents (`developTaskAgent`,
 * `qaFixTaskAgent`, `reviewTaskAgent`, `qaTaskAgent`, `finaliseTaskAgent`, `commitTaskAgent`),
 * `loopAuditAgent` (under `pipeline/loops/`), and the dev-flag-gated reference `weatherAgent` — mapped to
 * three tiers:
 *
 *   `code`     — `developAgent`, `qaFixAgent`, `developTaskAgent`, `qaFixTaskAgent`: source-writing, the
 *                hardest reasoning in either pipeline, so the stronger primary (`deepseek-v4-pro`).
 *   `review`   — `reviewAgent`, `qaStoryAgent`, `finaliseAgent`, `reviewTaskAgent`, `qaTaskAgent`,
 *                `finaliseTaskAgent`: grading/synthesis AND the acceptance-gating QA-judge + finalise
 *                verdict. task.80 raised this primary from `-flash` to `-pro`: on the develop-task path the
 *                flash judge's PASS↔CONCERNS non-determinism drove non-acceptance — a harsh flash FAIL /
 *                non-actionable CONCERNS that the qa-fix loop terminates on at cycle 1 (see
 *                `docs/tasks/task.80.*`). The stronger primary stabilises the acceptance gate; the
 *                `MODEL_TIER_REVIEW` env seam still rolls it back to `-flash` for cost-sensitive runs.
 *   `analysis` — the classifier/summariser/poll/detector/loop-audit nodes (+ `commitTaskAgent`,
 *                `weatherAgent`): cheapest work, `deepseek-v4-flash`.
 *
 * **Committed default = DeepSeek** (`deepseek/deepseek-v4-{pro,flash}`), with a `google/*` fallback entry
 * per tier. Each tier keeps that fallback with tuned p-retry (FR7): on primary retry-exhaustion the router
 * fails over to the Google model — a different provider / serving stack, unlikely to be co-throttled.
 * DeepSeek requires `DEEPSEEK_API_KEY`; when it is absent the `deepseek/*` primary is passed through
 * unmapped (see `viaDeepSeek` — keyless-safe, so module load never throws in mocked/keyless contexts) and a
 * real call fails over to the Google fallback (or fails at call time if neither key is set).
 *
 * Defaults are overridable per tier via `MODEL_TIER_{CODE,REVIEW,ANALYSIS}` (see `resolveTierModel`): an
 * override replaces ONLY the tier's primary model id; the committed fallback is retained unless a
 * `MODEL_TIER_{CODE,REVIEW,ANALYSIS}_FALLBACK` override also replaces it (task.116) — either way the
 * tier can never lose its failover path. This is the env seam for per-stage A/B without a code change
 * (e.g. roll the `code` tier back to Google with `MODEL_TIER_CODE=google/gemini-2.5-pro`). A deployer
 * can additionally set `MODEL_LOCAL_ONLY=1` (see `assertLocallyRoutable`) to make resolution throw if
 * any tier's chain — or the scorer — would ever resolve to a non-locally-routable model, enforcing a
 * zero-cloud-egress deployment instead of relying on config discipline.
 * [Source: node_modules/@mastra/core/dist/agent/types.d.ts — ModelWithRetries (L199), AgentConfig.model (L319)]
 */
export type ModelTier = 'code' | 'review' | 'analysis';

/** One tier's canonical model ids for run attribution — id strings ONLY, never a resolved config object. */
export interface ModelTierIdEntry {
  tier: ModelTier;
  /** Canonical primary model id string, e.g. "google/gemini-2.5-pro" (pre-gateway; never a secret). */
  primary: string;
  /** Canonical fallback model id strings (the committed failover chain after the primary). */
  fallbacks: string[];
}

const TIER_DEFAULTS: Record<ModelTier, ModelWithRetries[]> = {
  code: [
    { model: 'deepseek/deepseek-v4-pro', maxRetries: 4 },
    { model: 'google/gemini-2.5-flash', maxRetries: 4 },
  ],
  review: [
    { model: 'deepseek/deepseek-v4-pro', maxRetries: 4 },
    { model: 'google/gemini-2.5-pro', maxRetries: 4 },
  ],
  analysis: [
    { model: 'deepseek/deepseek-v4-flash', maxRetries: 4 },
    { model: 'google/gemini-2.5-pro', maxRetries: 4 },
  ],
};

const TIER_ENV_VAR: Record<ModelTier, string> = {
  code: 'MODEL_TIER_CODE',
  review: 'MODEL_TIER_REVIEW',
  analysis: 'MODEL_TIER_ANALYSIS',
};

/**
 * Per-tier FALLBACK override, symmetric with `TIER_ENV_VAR` (task.116). Unlike the primary override,
 * this replaces the committed fallback entry — the availability invariant (FR7) is preserved because
 * the tier always resolves to a two-entry chain either way, just with a different failover model.
 */
const TIER_FALLBACK_ENV_VAR: Record<ModelTier, string> = {
  code: 'MODEL_TIER_CODE_FALLBACK',
  review: 'MODEL_TIER_REVIEW_FALLBACK',
  analysis: 'MODEL_TIER_ANALYSIS_FALLBACK',
};

/**
 * Prefix that opts a model id into the OpenModel multi-model gateway (https://docs.openmodel.ai).
 * OpenModel fronts Claude/DeepSeek/GLM/Qwen/Kimi/MiniMax (Anthropic-Messages protocol), GPT (Responses
 * API) and Gemini under one `om-*` key. This seam supports the Anthropic-protocol families — DeepSeek,
 * GLM, Qwen, etc. — reachable WITHOUT a per-provider key, e.g. `openmodel/deepseek-v4-pro`,
 * `openmodel/glm-5.2`. The id after the prefix is OpenModel's own model name (run `GET /v1/models`
 * against the gateway, or check the Console, for the exact strings).
 */
export const OPENMODEL_PROVIDER_PREFIX = 'openmodel/';
export const OPENMODEL_DEFAULT_URL = 'https://api.openmodel.ai/v1';

/**
 * Pure mapper: rewrites an `openmodel/<id>` model string to the `anthropic/<id>` router string; leaves
 * every other value untouched (native `provider/model` strings and resolved object configs pass through).
 *
 * OpenModel serves its non-OpenAI / non-Gemini models (DeepSeek, GLM, Qwen, Kimi, MiniMax, Claude) over
 * the Anthropic *Messages* protocol and exposes NO `/chat/completions` route — so Mastra's inline
 * OpenAI-compatible custom-provider config (which targets `/chat/completions`) cannot reach it. Routing
 * therefore goes through Mastra's built-in `anthropic/` provider, whose base URL `configureOpenModelEnv`
 * points at the gateway (verified end-to-end: an `anthropic/deepseek-v4-pro` round-trip returns text).
 *
 * Routing is explicit via the `openmodel/` prefix — never implicit on the presence of the key — so a
 * native override like `google/gemini-2.5-pro` is never rewritten. Throws a clear error if a gateway id
 * is requested without `OPENMODEL_API_KEY`, rather than failing opaquely at call time.
 *
 * Stays free of `@mastra/core` *runtime* imports (the indexed `ModelWithRetries['model']` type is erased
 * by the compiler) so it unit-tests under `node --experimental-strip-types`.
 */
export function viaOpenModel(
  model: ModelWithRetries['model'],
  env: Record<string, string | undefined> = process.env,
): ModelWithRetries['model'] {
  if (typeof model !== 'string' || !model.startsWith(OPENMODEL_PROVIDER_PREFIX)) return model;
  const modelId = model.slice(OPENMODEL_PROVIDER_PREFIX.length);
  if (!env.OPENMODEL_API_KEY?.trim()) {
    throw new Error(
      `Model "${model}" routes through the OpenModel gateway but OPENMODEL_API_KEY is not set.`,
    );
  }
  return `anthropic/${modelId}`;
}

/**
 * Side-effecting bootstrap: points Mastra's built-in Anthropic provider at the OpenModel gateway when
 * `OPENMODEL_API_KEY` is set, so the `anthropic/<id>` strings produced by `viaOpenModel` resolve to
 * OpenModel's Anthropic-Messages endpoint. No-op when the key is unset. Call once at process start
 * (see `src/mastra/index.ts`); `@ai-sdk/anthropic` reads `ANTHROPIC_BASE_URL` lazily at generate time.
 *
 * ⚠️ `ANTHROPIC_BASE_URL` / `ANTHROPIC_API_KEY` are GLOBAL: while OpenModel is active EVERY `anthropic/*`
 * model (including real `anthropic/claude-*` ids and any pre-existing `ANTHROPIC_API_KEY`) routes through
 * OpenModel, not api.anthropic.com. The committed tier fallbacks are all `google/*`, so this only affects
 * models you deliberately route via `anthropic/`. Unset `OPENMODEL_API_KEY` to restore native Anthropic.
 */
export function configureOpenModelEnv(env: Record<string, string | undefined> = process.env): void {
  const apiKey = env.OPENMODEL_API_KEY?.trim();
  if (!apiKey) return;
  env.ANTHROPIC_BASE_URL = env.OPENMODEL_BASE_URL?.trim() || OPENMODEL_DEFAULT_URL;
  env.ANTHROPIC_API_KEY = apiKey;
}

/**
 * Prefix that opts a model id into DeepSeek's own API (https://api.deepseek.com).
 * DeepSeek IS OpenAI `/chat/completions`-compatible, so it maps onto Mastra's inline
 * custom-provider config. The id after the prefix is DeepSeek's model name, e.g.
 * `deepseek/deepseek-v4-flash`, `deepseek/deepseek-v4-pro`.
 */
export const DEEPSEEK_PROVIDER_PREFIX = 'deepseek/';
export const DEEPSEEK_DEFAULT_URL = 'https://api.deepseek.com';

/**
 * Pure mapper: rewrites a `deepseek/<model-id>` string into a Mastra custom-provider config pointed at
 * DeepSeek's OpenAI-compatible endpoint; leaves every other value untouched. `DEEPSEEK_BASE_URL` overrides
 * the endpoint.
 *
 * **Keyless-safe** (DeepSeek is a committed tier default): with no `DEEPSEEK_API_KEY` we cannot build the
 * provider config, so the `deepseek/<id>` string is passed through **unchanged** rather than throwing — so
 * module-load resolution of the committed defaults never crashes in a keyless environment (the zero-token
 * mocked file-e2e, keyless CI unit tests, a contributor without the key). This mirrors how a native
 * `google/*` default is keyless-safe: a real generate call with the unmapped `deepseek/*` string then
 * fails at call time exactly as an unconfigured native provider would — the failure is deferred, not
 * silenced. Set `DEEPSEEK_API_KEY` to actually route to DeepSeek.
 */
export function viaDeepSeek(
  model: ModelWithRetries['model'],
  env: Record<string, string | undefined> = process.env,
): ModelWithRetries['model'] {
  if (typeof model !== 'string' || !model.startsWith(DEEPSEEK_PROVIDER_PREFIX)) return model;
  const apiKey = env.DEEPSEEK_API_KEY?.trim();
  if (!apiKey) return model; // keyless passthrough — load never throws; real calls fail at generate time
  return {
    providerId: 'deepseek',
    modelId: model.slice(DEEPSEEK_PROVIDER_PREFIX.length),
    url: env.DEEPSEEK_BASE_URL?.trim() || DEEPSEEK_DEFAULT_URL,
    apiKey,
  };
}

/**
 * Prefix that opts a model id into the OpenRouter gateway (https://openrouter.ai). OpenRouter fronts
 * 300+ models under one `sk-or-*` key and — unlike OpenModel — IS OpenAI `/chat/completions`-compatible,
 * so it maps directly onto Mastra's inline custom-provider config (`createOpenAICompatible(...).chatModel`).
 * The id after the prefix is OpenRouter's slug (itself containing a `/`), e.g.
 * `openrouter/deepseek/deepseek-chat`, `openrouter/z-ai/glm-4.6`, `openrouter/qwen/qwen-2.5-72b-instruct`.
 */
export const OPENROUTER_PROVIDER_PREFIX = 'openrouter/';
export const OPENROUTER_DEFAULT_URL = 'https://openrouter.ai/api/v1';

/**
 * Pure mapper: rewrites an `openrouter/<slug>` model string into a Mastra custom-provider config pointed
 * at OpenRouter's OpenAI-compatible endpoint; leaves every other value untouched (native strings and
 * already-resolved object configs pass through). Only the FIRST `openrouter/` segment is stripped, so the
 * slug's own `provider/model` slash survives (`openrouter/deepseek/deepseek-chat` → modelId
 * `deepseek/deepseek-chat`).
 *
 * Unlike `viaOpenModel` this needs NO global env mutation — the inline object carries url + apiKey, so
 * `openrouter/` and `anthropic/` (real Anthropic) coexist without conflict. Routing is explicit via the
 * prefix; throws if a gateway id is requested without `OPENROUTER_API_KEY`. `OPENROUTER_BASE_URL` overrides
 * the endpoint. Type-only import keeps the module loadable under `node --experimental-strip-types`.
 */
export function viaOpenRouter(
  model: ModelWithRetries['model'],
  env: Record<string, string | undefined> = process.env,
): ModelWithRetries['model'] {
  if (typeof model !== 'string' || !model.startsWith(OPENROUTER_PROVIDER_PREFIX)) return model;
  const modelId = model.slice(OPENROUTER_PROVIDER_PREFIX.length);
  const apiKey = env.OPENROUTER_API_KEY?.trim();
  if (!apiKey) {
    throw new Error(
      `Model "${model}" routes through OpenRouter but OPENROUTER_API_KEY is not set.`,
    );
  }
  return {
    providerId: 'openrouter',
    modelId,
    url: env.OPENROUTER_BASE_URL?.trim() || OPENROUTER_DEFAULT_URL,
    apiKey,
  };
}

/**
 * Prefix that opts a model id into a generic, self-hosted or cloud **OpenAI-compatible** `/v1`
 * `chat/completions` endpoint (vLLM, Ollama, TGI, LM Studio, or any OpenAI-API-shaped server). Like
 * `openrouter/` and `deepseek/` this maps onto Mastra's inline custom-provider config; the id after the
 * prefix is the endpoint's own model name, e.g. `openai-compatible/llama-3.1-8b-instruct`,
 * `openai-compatible/meta-llama/Llama-3.1-8B` (only the FIRST `openai-compatible/` segment is stripped, so
 * a model id carrying its own `/` survives). The endpoint URL / optional key are deploy-time env config —
 * see `docs/deployment/model-provider-contract.md`.
 */
export const OPENAI_COMPATIBLE_PROVIDER_PREFIX = 'openai-compatible/';

/**
 * Pure mapper: rewrites an `openai-compatible/<id>` model string into a Mastra custom-provider config
 * pointed at the deployer's OpenAI-compatible endpoint (`OPENAI_COMPATIBLE_BASE_URL`); leaves every other
 * value untouched (native strings and already-resolved object configs pass through).
 *
 * **Keyless by default** (mirrors `viaDeepSeek`, unlike `viaOpenRouter`): self-hosted endpoints commonly
 * run without per-call auth, so a missing/empty `OPENAI_COMPATIBLE_API_KEY` is NOT an error — the config
 * is built with an empty key. Only the **base URL is required**: an `openai-compatible/` id is meaningless
 * without an endpoint to reach, so a clear error is thrown if the prefix is requested with no
 * `OPENAI_COMPATIBLE_BASE_URL` set (rather than failing opaquely at call time). Because `openai-compatible/`
 * is never a committed tier default (opt-in only via `MODEL_TIER_*`), this throw can never fire at
 * module-load resolution of the committed defaults — keyless module load stays safe.
 *
 * Needs NO global env mutation — the inline object carries url + apiKey, so it coexists with native
 * `anthropic/*` and the other gateway seams. Type-only `@mastra/core` import keeps this module loadable
 * under `node --experimental-strip-types`.
 */
export function viaOpenAiCompatible(
  model: ModelWithRetries['model'],
  env: Record<string, string | undefined> = process.env,
): ModelWithRetries['model'] {
  if (typeof model !== 'string' || !model.startsWith(OPENAI_COMPATIBLE_PROVIDER_PREFIX))
    return model;
  const modelId = model.slice(OPENAI_COMPATIBLE_PROVIDER_PREFIX.length);
  const url = env.OPENAI_COMPATIBLE_BASE_URL?.trim();
  if (!url) {
    throw new Error(
      `Model "${model}" routes through an OpenAI-compatible endpoint but OPENAI_COMPATIBLE_BASE_URL is not set.`,
    );
  }
  // Keyless-default: an empty/absent key is valid (self-hosted endpoints often need none).
  const apiKey = env.OPENAI_COMPATIBLE_API_KEY?.trim() ?? '';
  return {
    providerId: 'openai-compatible',
    modelId,
    url,
    apiKey,
  };
}

/**
 * Env var that, when set to the literal `'1'`, makes `resolveTierModel`/`resolveScorerModel` throw if
 * any resolved chain entry is not locally-routable (task.116). Off-by-default, opt-in-only — matches
 * this codebase's `'1'`/`'0'`-string convention for opt-in flags (e.g.
 * `PIPELINE_WRITE_DEV_RECORD_TOKENS === '1'` in `commit-step.ts`), not the on-by-default `!== '0'`
 * kill-switch convention used by `PIPELINE_TOOLCALL_REPAIR`.
 */
export const MODEL_LOCAL_ONLY_ENV_VAR = 'MODEL_LOCAL_ONLY';

function isLocalOnlyEnabled(env: Record<string, string | undefined>): boolean {
  return env[MODEL_LOCAL_ONLY_ENV_VAR] === '1';
}

/**
 * Classifies a RAW (pre-gateway) model id string as locally-routable for `MODEL_LOCAL_ONLY`.
 * `openai-compatible/*` is unconditionally local (task.101's portability seam — the trust boundary is
 * the deployer's own choice of prefix, same as everywhere else in this file). `deepseek/*` is local
 * only when `DEEPSEEK_BASE_URL` points it at a self-hosted endpoint; unset it resolves to the cloud
 * `api.deepseek.com` default. Every other prefix (native `google/anthropic/openai`, and the hosted
 * `openmodel/openrouter` gateways) is never local.
 */
function isLocallyRoutable(rawId: string, env: Record<string, string | undefined>): boolean {
  if (rawId.startsWith(OPENAI_COMPATIBLE_PROVIDER_PREFIX)) return true;
  if (rawId.startsWith(DEEPSEEK_PROVIDER_PREFIX)) return Boolean(env.DEEPSEEK_BASE_URL?.trim());
  return false;
}

/**
 * Throws a clear, actionable error naming the offending tier/scorer and model id when
 * `MODEL_LOCAL_ONLY` is enabled and any of `ids` is not locally-routable. No-op when the flag is off.
 */
function assertLocallyRoutable(
  label: string,
  ids: string[],
  env: Record<string, string | undefined>,
): void {
  if (!isLocalOnlyEnabled(env)) return;
  for (const id of ids) {
    if (!isLocallyRoutable(id, env)) {
      throw new Error(
        `MODEL_LOCAL_ONLY is set but ${label} resolves to non-local model "${id}". ` +
          `Every entry must be an openai-compatible/<id> (or a deepseek/<id> with ` +
          `DEEPSEEK_BASE_URL set to a self-hosted endpoint). Unset MODEL_LOCAL_ONLY to allow ` +
          `cloud fallback, or repoint this entry at a local endpoint.`,
      );
    }
  }
}

/**
 * Pure resolver: returns a tier's fallback chain, honouring a `MODEL_TIER_*` primary override.
 *
 * An override replaces ONLY the primary model id; the committed fallback entries are retained so an
 * override can never leave a tier without a failover path (availability invariant, FR7). An empty or
 * whitespace-only override is ignored (falls back to the committed default).
 *
 * Every resolved entry (default OR override) is passed through `viaOpenModel`, `viaDeepSeek`,
 * `viaOpenRouter`, then `viaOpenAiCompatible`, so an `openmodel/<id>`, `deepseek/<id>`, `openrouter/<slug>`,
 * or `openai-compatible/<id>` value anywhere in the chain is rewritten to the right provider/gateway
 * config; native ids are unaffected (each mapper is a no-op on a prefix it does not own).
 *
 * Kept free of `@mastra/core` *runtime* imports (the `ModelWithRetries` import is a type-only import,
 * erased by the compiler) so it unit-tests under `node --experimental-strip-types`.
 */
export function resolveTierModel(
  tier: ModelTier,
  env: Record<string, string | undefined> = process.env,
): ModelWithRetries[] {
  const defaults = TIER_DEFAULTS[tier];
  if (!defaults) throw new Error(`Unknown model tier: ${tier}`);
  const override = env[TIER_ENV_VAR[tier]]?.trim();
  const fallbackOverride = env[TIER_FALLBACK_ENV_VAR[tier]]?.trim();
  // Override the primary and/or fallback model id independently; each retains its own committed
  // retry budget. The fallback override (task.116) mirrors the primary override's shape one index over.
  const primaryEntry = override
    ? { model: override, maxRetries: defaults[0].maxRetries }
    : defaults[0];
  const fallbackEntry = fallbackOverride
    ? { model: fallbackOverride, maxRetries: defaults[1].maxRetries }
    : defaults[1];
  const chain = [primaryEntry, fallbackEntry, ...defaults.slice(2)];
  assertLocallyRoutable(
    `tier "${tier}"`,
    chain.map((e) => e.model as string),
    env,
  );
  return chain.map((entry) => ({
    ...entry,
    model: viaOpenAiCompatible(
      viaOpenRouter(viaDeepSeek(viaOpenModel(entry.model, env), env), env),
      env,
    ),
  }));
}

export const codeModelConfig: ModelWithRetries[] = resolveTierModel('code');
export const reviewModelConfig: ModelWithRetries[] = resolveTierModel('review');
export const analysisModelConfig: ModelWithRetries[] = resolveTierModel('analysis');

/**
 * Env seam + committed default for LLM-judge scorers (`answerRelevancyScorer`).
 *
 * Scorer factories take a SINGLE `MastraModelConfig` (no fallback chain), so the default stays the cheap
 * `google/gemini-2.5-flash` judge rather than the DeepSeek tier primary — a `deepseek/*` default would
 * hard-fail scoring at call time in a Google-only setup, with no failover to save it. Deliberately NOT
 * attributed in `modelTierIds()`: scorers are observer-only eval infra (sampled), not pipeline stages.
 */
export const SCORER_MODEL_ENV_VAR = 'SCORER_MODEL';
export const SCORER_DEFAULT_MODEL = 'google/gemini-2.5-flash';

/**
 * Pure resolver for the scorer model, honouring `SCORER_MODEL` (empty/whitespace ignored) and routed
 * through the same gateway mappers as the tiers, so `SCORER_MODEL=openrouter/<slug>` / `=deepseek/<id>` /
 * `=openmodel/<id>` / `=openai-compatible/<id>` all work. The mappers are typed on `ModelWithRetries['model']`
 * (= `DynamicArgument<MastraModelConfig>`) but only ever return a string or an OpenAI-compatible config
 * object — never the function member — so the narrowing cast is safe. Type-only import keeps this module
 * loadable under `node --experimental-strip-types`.
 */
export function resolveScorerModel(
  env: Record<string, string | undefined> = process.env,
): MastraModelConfig {
  const id = env[SCORER_MODEL_ENV_VAR]?.trim() || SCORER_DEFAULT_MODEL;
  assertLocallyRoutable('the scorer model', [id], env);
  return viaOpenAiCompatible(
    viaOpenRouter(viaDeepSeek(viaOpenModel(id, env), env), env),
    env,
  ) as MastraModelConfig;
}

export const scorerModel: MastraModelConfig = resolveScorerModel();

/**
 * Extract a tier entry's canonical model-id STRING for run attribution (task.74).
 *
 * ⚠️ Secret-safety: `ModelWithRetries['model']` is a `MastraModelConfig` — after the gateway mappers it
 * can be an object carrying `url`/`apiKey`/provider options. This helper is only ever called on the
 * PRE-gateway `TIER_DEFAULTS` / override strings (always plain provider/model ids), so it returns the
 * string directly; the defensive object branch extracts ONLY `modelId` (never `url`/`apiKey`/headers), so
 * no secret material can ever reach a report or trend row. Returns `'unknown'` for any shape without an
 * id string (unreachable for the committed defaults, but keeps the helper total).
 *
 * NOTE: this `'unknown'` sentinel is a distinct concept from live-report's `modelFingerprint` returning
 * `'unknown'` for a NULL `modelTiers` (a pre-v5 run). Both are only reachable via paths that don't apply
 * to the committed string defaults; if the object branch here ever becomes reachable, a `code=unknown …`
 * fingerprint would read differently from the bare `'unknown'` pre-v5 bucket — intended, but worth noting.
 */
function canonicalModelId(model: ModelWithRetries['model']): string {
  if (typeof model === 'string') return model;
  if (model && typeof model === 'object' && 'modelId' in model) {
    const id = (model as { modelId?: unknown }).modelId;
    if (typeof id === 'string') return id;
  }
  return 'unknown';
}

/** Raw (pre-gateway) canonical id chain for a fallback tier, honouring the `MODEL_TIER_*` primary override. */
function rawTierIdChain(
  tier: ModelTier,
  env: Record<string, string | undefined>,
): { primary: string; fallbacks: string[] } {
  const defaults = TIER_DEFAULTS[tier];
  if (!defaults) throw new Error(`Unknown model tier: ${tier}`);
  const override = env[TIER_ENV_VAR[tier]]?.trim();
  const fallbackOverride = env[TIER_FALLBACK_ENV_VAR[tier]]?.trim();
  // Mirror resolveTierModel's override rule (primary and/or fallback; task.116) — but on the RAW
  // pre-gateway ids, so the result is always id strings and attribution never drifts from resolution.
  const primary = override || canonicalModelId(defaults[0].model);
  const fallbacks = defaults
    .slice(1)
    .map((e, i) => (i === 0 && fallbackOverride ? fallbackOverride : canonicalModelId(e.model)));
  return { primary, fallbacks };
}

/**
 * Pure attribution helper (task.74): the effective per-tier model ids at run start, as id STRINGS.
 *
 * Returns one entry per tier — `code`, `review`, `analysis` (each a primary + retained committed
 * fallbacks, honouring `MODEL_TIER_*`). Sourced from the PRE-gateway ids, so the values are always
 * plain provider/model strings and never carry gateway config or secrets — the runner threads this into
 * `RunReport.volatile.modelTiers`. (Reports produced before task.75 also carried a `structuredOutput`
 * entry; that seam was removed — structured output runs on the calling agent's tier model via
 * `jsonPromptInjection`, so a separate attribution was misleading.) Kept `@mastra/core`-runtime-free
 * (type-only imports) so it and its spec load under `node --experimental-strip-types`.
 */
export function modelTierIds(
  env: Record<string, string | undefined> = process.env,
): ModelTierIdEntry[] {
  const tiers: ModelTier[] = ['code', 'review', 'analysis'];
  return tiers.map((tier) => ({
    tier,
    ...rawTierIdChain(tier, env),
  }));
}
