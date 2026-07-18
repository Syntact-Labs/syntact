import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

// Import ONLY the pure resolver + its type — never `@mastra/core` — so this spec runs under
// `node --experimental-strip-types`. The `ModelTier` import is type-only (erased by the compiler);
// the module's `code/review/analysisModelConfig` exports transitively `import type ModelWithRetries`,
// which is likewise erased. See [[test-runner-strip-types-constraints]].
import {
  configureOpenModelEnv,
  DEEPSEEK_DEFAULT_URL,
  DEEPSEEK_PROVIDER_PREFIX,
  type ModelTier,
  modelTierIds,
  OPENAI_COMPATIBLE_PROVIDER_PREFIX,
  OPENMODEL_DEFAULT_URL,
  OPENMODEL_PROVIDER_PREFIX,
  OPENROUTER_DEFAULT_URL,
  OPENROUTER_PROVIDER_PREFIX,
  resolveScorerModel,
  resolveTierModel,
  SCORER_DEFAULT_MODEL,
  viaDeepSeek,
  viaOpenAiCompatible,
  viaOpenModel,
  viaOpenRouter,
} from './model-config.ts';

describe('resolveTierModel', () => {
  // Committed default is DeepSeek with a google/* fallback; with no DEEPSEEK_API_KEY in this env the
  // deepseek/* primary is passed through unmapped (keyless-safe) — the id string is what we assert here.
  describe('committed defaults (no env override, keyless)', () => {
    it('code tier defaults to deepseek-v4-pro → google/gemini-2.5-flash', () => {
      const chain = resolveTierModel('code', {});
      assert.deepEqual(chain, [
        { model: 'deepseek/deepseek-v4-pro', maxRetries: 4 },
        { model: 'google/gemini-2.5-flash', maxRetries: 4 },
      ]);
    });

    it('review tier defaults to deepseek-v4-pro → google/gemini-2.5-pro (task.80: acceptance-gating judge on the strong primary)', () => {
      const chain = resolveTierModel('review', {});
      assert.deepEqual(chain, [
        { model: 'deepseek/deepseek-v4-pro', maxRetries: 4 },
        { model: 'google/gemini-2.5-pro', maxRetries: 4 },
      ]);
    });

    it('analysis tier defaults to deepseek-v4-flash → google/gemini-2.5-pro', () => {
      const chain = resolveTierModel('analysis', {});
      assert.deepEqual(chain, [
        { model: 'deepseek/deepseek-v4-flash', maxRetries: 4 },
        { model: 'google/gemini-2.5-pro', maxRetries: 4 },
      ]);
    });
  });

  describe('MODEL_TIER_* override', () => {
    it('replaces the primary model only and retains the committed fallback', () => {
      const chain = resolveTierModel('code', { MODEL_TIER_CODE: 'google/gemini-3-pro' });
      assert.equal(chain[0].model, 'google/gemini-3-pro');
      // committed fallback retained unchanged
      assert.equal(chain[1].model, 'google/gemini-2.5-flash');
    });

    it('preserves the primary maxRetries budget on override', () => {
      const chain = resolveTierModel('code', { MODEL_TIER_CODE: 'google/gemini-3-pro' });
      assert.equal(chain[0].maxRetries, 4);
    });

    it('overrides the review tier independently of the others', () => {
      const env = { MODEL_TIER_REVIEW: 'anthropic/claude-haiku-4-5' };
      assert.equal(resolveTierModel('review', env)[0].model, 'anthropic/claude-haiku-4-5');
      // code/analysis untouched by a review override (keyless deepseek defaults pass through)
      assert.equal(resolveTierModel('code', env)[0].model, 'deepseek/deepseek-v4-pro');
      assert.equal(resolveTierModel('analysis', env)[0].model, 'deepseek/deepseek-v4-flash');
    });

    it('documented rollback: MODEL_TIER_CODE=google/gemini-2.5-pro reverts the code tier to Google', () => {
      const chain = resolveTierModel('code', { MODEL_TIER_CODE: 'google/gemini-2.5-pro' });
      assert.equal(chain[0].model, 'google/gemini-2.5-pro');
      assert.equal(chain[1].model, 'google/gemini-2.5-flash');
    });
  });

  describe('MODEL_TIER_*_FALLBACK override', () => {
    it('replaces the fallback only and retains the (default) primary', () => {
      const chain = resolveTierModel('code', { MODEL_TIER_CODE_FALLBACK: 'google/gemini-3-pro' });
      assert.equal(chain[0].model, 'deepseek/deepseek-v4-pro'); // primary untouched
      assert.equal(chain[1].model, 'google/gemini-3-pro');
    });

    it('composes independently with a primary override on the same tier', () => {
      const chain = resolveTierModel('code', {
        MODEL_TIER_CODE: 'anthropic/claude-haiku-4-5',
        MODEL_TIER_CODE_FALLBACK: 'google/gemini-3-pro',
      });
      assert.equal(chain[0].model, 'anthropic/claude-haiku-4-5');
      assert.equal(chain[1].model, 'google/gemini-3-pro');
    });

    it('preserves the committed fallback maxRetries budget on override', () => {
      const chain = resolveTierModel('code', { MODEL_TIER_CODE_FALLBACK: 'google/gemini-3-pro' });
      assert.equal(chain[1].maxRetries, 4);
    });

    it('modelTierIds() reflects the fallback override (attribution lockstep)', () => {
      const entries = modelTierIds({
        MODEL_TIER_ANALYSIS_FALLBACK: 'openai-compatible/local-model',
      });
      const analysis = entries.find((e) => e.tier === 'analysis');
      assert.deepEqual(analysis?.fallbacks, ['openai-compatible/local-model']);
    });
  });

  describe('MODEL_LOCAL_ONLY guard', () => {
    const LOCAL = { MODEL_LOCAL_ONLY: '1', OPENAI_COMPATIBLE_BASE_URL: 'http://localhost:8000/v1' };

    it('throws when no overrides are set at all (committed defaults are never local)', () => {
      assert.throws(
        () => resolveTierModel('code', LOCAL),
        /non-local model "deepseek\/deepseek-v4-pro"/,
      );
    });

    it('throws when the primary is local but the fallback is the committed google default', () => {
      assert.throws(
        () =>
          resolveTierModel('code', { ...LOCAL, MODEL_TIER_CODE: 'openai-compatible/vllm-model' }),
        /non-local model "google\/gemini-2\.5-flash"/,
      );
    });

    it('throws when the fallback is local but the primary is not', () => {
      assert.throws(
        () =>
          resolveTierModel('code', {
            ...LOCAL,
            MODEL_TIER_CODE_FALLBACK: 'openai-compatible/vllm-model-2',
          }),
        /non-local model "deepseek\/deepseek-v4-pro"/,
      );
    });

    it('passes clean when every entry in the tier is openai-compatible', () => {
      assert.doesNotThrow(() =>
        resolveTierModel('code', {
          ...LOCAL,
          MODEL_TIER_CODE: 'openai-compatible/vllm-model',
          MODEL_TIER_CODE_FALLBACK: 'openai-compatible/vllm-model-2',
        }),
      );
    });

    it('treats deepseek/* as local when DEEPSEEK_BASE_URL is set (self-hosted)', () => {
      assert.doesNotThrow(() =>
        resolveTierModel('code', {
          ...LOCAL,
          MODEL_TIER_CODE: 'deepseek/deepseek-v4-pro',
          MODEL_TIER_CODE_FALLBACK: 'openai-compatible/vllm-model-2',
          DEEPSEEK_BASE_URL: 'http://vllm.internal:8001/v1',
          DEEPSEEK_API_KEY: 'k',
        }),
      );
    });

    it('treats deepseek/* as non-local when DEEPSEEK_BASE_URL is unset (cloud default)', () => {
      assert.throws(
        () =>
          resolveTierModel('code', {
            ...LOCAL,
            MODEL_TIER_CODE: 'deepseek/deepseek-v4-pro',
            MODEL_TIER_CODE_FALLBACK: 'openai-compatible/vllm-model-2',
          }),
        /non-local model "deepseek\/deepseek-v4-pro"/,
      );
    });

    it('rejects openmodel/* and openrouter/* even with their gateway keys set', () => {
      assert.throws(() =>
        resolveTierModel('code', {
          ...LOCAL,
          MODEL_TIER_CODE: 'openmodel/deepseek-v4-pro',
          MODEL_TIER_CODE_FALLBACK: 'openai-compatible/vllm-model-2',
          OPENMODEL_API_KEY: 'om-k',
        }),
      );
      assert.throws(() =>
        resolveTierModel('code', {
          ...LOCAL,
          MODEL_TIER_CODE: 'openrouter/deepseek/deepseek-chat',
          MODEL_TIER_CODE_FALLBACK: 'openai-compatible/vllm-model-2',
          OPENROUTER_API_KEY: 'sk-or-k',
        }),
      );
    });

    it('unset MODEL_LOCAL_ONLY is a no-op — committed defaults resolve without throwing', () => {
      assert.doesNotThrow(() => resolveTierModel('code', {}));
    });

    it('non-"1" MODEL_LOCAL_ONLY values ("0", "true", "") are all no-ops', () => {
      for (const v of ['0', 'true', '']) {
        assert.doesNotThrow(() => resolveTierModel('code', { MODEL_LOCAL_ONLY: v }));
      }
    });

    it('resolveScorerModel throws under the committed default, passes when overridden local', () => {
      assert.throws(() => resolveScorerModel(LOCAL), /non-local model "google\/gemini-2\.5-flash"/);
      assert.doesNotThrow(() =>
        resolveScorerModel({ ...LOCAL, SCORER_MODEL: 'openai-compatible/vllm-model' }),
      );
    });
  });

  describe('empty / whitespace overrides fall back to default', () => {
    it('empty-string override is ignored', () => {
      const chain = resolveTierModel('code', { MODEL_TIER_CODE: '' });
      assert.equal(chain[0].model, 'deepseek/deepseek-v4-pro');
    });

    it('whitespace-only override is ignored (.trim() branch)', () => {
      const chain = resolveTierModel('code', { MODEL_TIER_CODE: '   ' });
      assert.equal(chain[0].model, 'deepseek/deepseek-v4-pro');
    });

    it('undefined env value falls back to default', () => {
      const chain = resolveTierModel('analysis', {});
      assert.equal(chain[0].model, 'deepseek/deepseek-v4-flash');
    });
  });

  describe('availability invariant', () => {
    it('every tier keeps at least one fallback entry (length >= 2), even when overridden', () => {
      for (const tier of ['code', 'review', 'analysis'] as ModelTier[]) {
        assert.ok(resolveTierModel(tier, {}).length >= 2, `${tier} default has a fallback`);
        const overridden = resolveTierModel(tier, { [`MODEL_TIER_${tier.toUpperCase()}`]: 'x/y' });
        assert.ok(overridden.length >= 2, `${tier} override retains a fallback`);
      }
    });
  });

  describe('unknown tier', () => {
    it('throws on an unknown tier name', () => {
      assert.throws(() => resolveTierModel('bogus' as ModelTier, {}), /Unknown model tier/);
    });
  });

  describe('OpenModel gateway routing (openmodel/ prefix)', () => {
    const KEY = { OPENMODEL_API_KEY: 'om-test-key' };

    it('rewrites an openmodel/<id> override to the anthropic/<id> router string', () => {
      const chain = resolveTierModel('code', {
        MODEL_TIER_CODE: 'openmodel/deepseek-v4-pro',
        ...KEY,
      });
      assert.equal(chain[0].model, 'anthropic/deepseek-v4-pro');
      // committed native fallback retained untouched — true independent failover
      assert.equal(chain[1].model, 'google/gemini-2.5-flash');
    });

    it('preserves the primary retry budget when gateway-routed', () => {
      const chain = resolveTierModel('code', { MODEL_TIER_CODE: 'openmodel/glm-5.2', ...KEY });
      assert.equal(chain[0].maxRetries, 4);
    });

    it('leaves native provider overrides untouched even when the gateway key is set', () => {
      const chain = resolveTierModel('code', { MODEL_TIER_CODE: 'google/gemini-3-pro', ...KEY });
      assert.equal(chain[0].model, 'google/gemini-3-pro');
    });

    it('throws when a gateway id is requested without OPENMODEL_API_KEY', () => {
      assert.throws(
        () => resolveTierModel('code', { MODEL_TIER_CODE: 'openmodel/deepseek-v4-flash' }),
        /OPENMODEL_API_KEY is not set/,
      );
    });
  });

  describe('viaOpenModel', () => {
    it('passes native provider strings through unchanged', () => {
      assert.equal(viaOpenModel('google/gemini-2.5-pro', {}), 'google/gemini-2.5-pro');
    });

    it('passes already-resolved object configs through unchanged', () => {
      const obj = { providerId: 'x', modelId: 'y', url: 'u', apiKey: 'k' };
      assert.equal(viaOpenModel(obj, {}), obj);
    });

    it('rewrites openmodel/<id> to anthropic/<id> (Anthropic-Messages protocol)', () => {
      assert.equal(
        viaOpenModel('openmodel/qwen3.7-max', { OPENMODEL_API_KEY: 'om-k' }),
        'anthropic/qwen3.7-max',
      );
    });

    it('throws a clear error when the gateway key is missing', () => {
      assert.throws(
        () => viaOpenModel('openmodel/deepseek-v4-flash', {}),
        /OPENMODEL_API_KEY is not set/,
      );
    });

    it('exposes the prefix it keys off', () => {
      assert.equal(OPENMODEL_PROVIDER_PREFIX, 'openmodel/');
    });
  });

  describe('OpenRouter routing (openrouter/ prefix)', () => {
    const KEY = { OPENROUTER_API_KEY: 'sk-or-test' };

    it('rewrites openrouter/<slug> to an inline OpenAI-compatible config (slug slash preserved)', () => {
      const chain = resolveTierModel('code', {
        MODEL_TIER_CODE: 'openrouter/deepseek/deepseek-chat',
        ...KEY,
      });
      assert.deepEqual(chain[0].model, {
        providerId: 'openrouter',
        modelId: 'deepseek/deepseek-chat',
        url: OPENROUTER_DEFAULT_URL,
        apiKey: 'sk-or-test',
      });
      // committed native fallback retained untouched
      assert.equal(chain[1].model, 'google/gemini-2.5-flash');
    });

    it('viaOpenRouter strips only the first segment, keeping the slug provider/model', () => {
      assert.deepEqual(viaOpenRouter('openrouter/z-ai/glm-4.6', { OPENROUTER_API_KEY: 'k' }), {
        providerId: 'openrouter',
        modelId: 'z-ai/glm-4.6',
        url: OPENROUTER_DEFAULT_URL,
        apiKey: 'k',
      });
    });

    it('honours OPENROUTER_BASE_URL', () => {
      const m = viaOpenRouter('openrouter/openai/gpt-4o', {
        OPENROUTER_API_KEY: 'k',
        OPENROUTER_BASE_URL: 'http://proxy/api/v1',
      }) as { url: string };
      assert.equal(m.url, 'http://proxy/api/v1');
    });

    it('passes native strings and object configs through unchanged', () => {
      assert.equal(viaOpenRouter('google/gemini-2.5-pro', {}), 'google/gemini-2.5-pro');
      const obj = { providerId: 'x', modelId: 'y', url: 'u', apiKey: 'k' };
      assert.equal(viaOpenRouter(obj, {}), obj);
    });

    it('throws when a gateway slug is requested without OPENROUTER_API_KEY', () => {
      assert.throws(
        () => viaOpenRouter('openrouter/deepseek/deepseek-chat', {}),
        /OPENROUTER_API_KEY is not set/,
      );
    });

    it('exposes the prefix it keys off', () => {
      assert.equal(OPENROUTER_PROVIDER_PREFIX, 'openrouter/');
    });
  });

  describe('DeepSeek routing (deepseek/ prefix)', () => {
    const KEY = { DEEPSEEK_API_KEY: 'sk-ds-test' };

    it('rewrites deepseek/<model> to an inline OpenAI-compatible config at api.deepseek.com', () => {
      const chain = resolveTierModel('review', {
        MODEL_TIER_REVIEW: 'deepseek/deepseek-v4-flash',
        ...KEY,
      });
      assert.deepEqual(chain[0].model, {
        providerId: 'deepseek',
        modelId: 'deepseek-v4-flash',
        url: DEEPSEEK_DEFAULT_URL,
        apiKey: 'sk-ds-test',
      });
      // committed native fallback retained untouched
      assert.equal(chain[1].model, 'google/gemini-2.5-pro');
    });

    it('honours DEEPSEEK_BASE_URL', () => {
      const m = viaDeepSeek('deepseek/deepseek-v4-pro', {
        DEEPSEEK_API_KEY: 'k',
        DEEPSEEK_BASE_URL: 'http://proxy/ds',
      }) as { url: string };
      assert.equal(m.url, 'http://proxy/ds');
    });

    it('passes native strings and object configs through unchanged', () => {
      assert.equal(viaDeepSeek('google/gemini-2.5-pro', {}), 'google/gemini-2.5-pro');
      const obj = { providerId: 'x', modelId: 'y', url: 'u', apiKey: 'k' };
      assert.equal(viaDeepSeek(obj, {}), obj);
    });

    it('keyless-safe: passes a deepseek slug through UNCHANGED when DEEPSEEK_API_KEY is absent', () => {
      // DeepSeek is a committed default, so a missing key must NOT throw at resolve/module-load time —
      // the id string is returned unmapped and a real call fails at generate time (like google/*).
      assert.equal(viaDeepSeek('deepseek/deepseek-v4-flash', {}), 'deepseek/deepseek-v4-flash');
      // …and the committed default chain resolves keyless without throwing.
      assert.doesNotThrow(() => resolveTierModel('code', {}));
    });

    it('exposes the prefix it keys off', () => {
      assert.equal(DEEPSEEK_PROVIDER_PREFIX, 'deepseek/');
    });
  });

  describe('OpenAI-compatible routing (openai-compatible/ prefix)', () => {
    const BASE = { OPENAI_COMPATIBLE_BASE_URL: 'http://localhost:8000/v1' };

    it('rewrites openai-compatible/<id> to an inline OpenAI-compatible config, keyless by default', () => {
      const chain = resolveTierModel('code', {
        MODEL_TIER_CODE: 'openai-compatible/llama-3.1-8b-instruct',
        ...BASE,
      });
      assert.deepEqual(chain[0].model, {
        providerId: 'openai-compatible',
        modelId: 'llama-3.1-8b-instruct',
        url: 'http://localhost:8000/v1',
        apiKey: '', // keyless-default — no OPENAI_COMPATIBLE_API_KEY set
      });
      // committed native fallback retained untouched — true independent failover
      assert.equal(chain[1].model, 'google/gemini-2.5-flash');
    });

    it('carries the bearer key when OPENAI_COMPATIBLE_API_KEY is set', () => {
      const m = viaOpenAiCompatible('openai-compatible/my-model', {
        ...BASE,
        OPENAI_COMPATIBLE_API_KEY: 'sk-selfhost-test',
      });
      assert.deepEqual(m, {
        providerId: 'openai-compatible',
        modelId: 'my-model',
        url: 'http://localhost:8000/v1',
        apiKey: 'sk-selfhost-test',
      });
    });

    it('strips only the first segment, keeping a model id that carries its own slash', () => {
      const m = viaOpenAiCompatible('openai-compatible/meta-llama/Llama-3.1-8B', BASE) as {
        modelId: string;
      };
      assert.equal(m.modelId, 'meta-llama/Llama-3.1-8B');
    });

    it('keyless default: does NOT throw when OPENAI_COMPATIBLE_API_KEY is absent', () => {
      assert.doesNotThrow(() => viaOpenAiCompatible('openai-compatible/m', BASE));
      const m = viaOpenAiCompatible('openai-compatible/m', BASE) as { apiKey: string };
      assert.equal(m.apiKey, '');
    });

    it('throws a clear error when the prefix is requested with no OPENAI_COMPATIBLE_BASE_URL', () => {
      assert.throws(
        () => viaOpenAiCompatible('openai-compatible/m', {}),
        /OPENAI_COMPATIBLE_BASE_URL is not set/,
      );
      // …and via the tier resolver too (opt-in only — never a committed default, so keyless load is safe).
      assert.throws(
        () => resolveTierModel('code', { MODEL_TIER_CODE: 'openai-compatible/m' }),
        /OPENAI_COMPATIBLE_BASE_URL is not set/,
      );
    });

    it('passes native strings and object configs (and other prefixes) through unchanged', () => {
      assert.equal(viaOpenAiCompatible('google/gemini-2.5-pro', {}), 'google/gemini-2.5-pro');
      assert.equal(viaOpenAiCompatible('deepseek/deepseek-v4-pro', {}), 'deepseek/deepseek-v4-pro');
      assert.equal(viaOpenAiCompatible('openrouter/z-ai/glm-4.6', {}), 'openrouter/z-ai/glm-4.6');
      const obj = { providerId: 'x', modelId: 'y', url: 'u', apiKey: 'k' };
      assert.equal(viaOpenAiCompatible(obj, {}), obj);
    });

    it('exposes the prefix it keys off', () => {
      assert.equal(OPENAI_COMPATIBLE_PROVIDER_PREFIX, 'openai-compatible/');
    });
  });

  describe('the gateway mappers are independent', () => {
    it('openmodel/ and openrouter/ overrides resolve via their own gateway, side by side', () => {
      const env = { OPENMODEL_API_KEY: 'om-k', OPENROUTER_API_KEY: 'sk-or-k' };
      assert.equal(
        resolveTierModel('code', { ...env, MODEL_TIER_CODE: 'openmodel/deepseek-v4-pro' })[0].model,
        'anthropic/deepseek-v4-pro',
      );
      assert.equal(
        (
          resolveTierModel('code', {
            ...env,
            MODEL_TIER_CODE: 'openrouter/deepseek/deepseek-chat',
          })[0].model as { providerId: string }
        ).providerId,
        'openrouter',
      );
    });

    it('openai-compatible/ resolves via its own inline config, side by side with the others', () => {
      const env = { OPENMODEL_API_KEY: 'om-k', OPENAI_COMPATIBLE_BASE_URL: 'http://ep/v1' };
      assert.equal(
        (
          resolveTierModel('code', {
            ...env,
            MODEL_TIER_CODE: 'openai-compatible/llama-3.1-8b',
          })[0].model as { providerId: string }
        ).providerId,
        'openai-compatible',
      );
      // an openmodel/ override in the same env still routes via the Anthropic router string
      assert.equal(
        resolveTierModel('review', { ...env, MODEL_TIER_REVIEW: 'openmodel/glm-5.2' })[0].model,
        'anthropic/glm-5.2',
      );
    });

    it('provider-neutrality: the committed default resolution is byte-identical with the new seam present', () => {
      // Even with an OpenAI-compatible endpoint configured, tiers with no openai-compatible/ override
      // resolve EXACTLY as before — the new mapper is a no-op on every prefix it does not own.
      const env = { OPENAI_COMPATIBLE_BASE_URL: 'http://ep/v1' };
      assert.deepEqual(resolveTierModel('code', env), [
        { model: 'deepseek/deepseek-v4-pro', maxRetries: 4 },
        { model: 'google/gemini-2.5-flash', maxRetries: 4 },
      ]);
      assert.deepEqual(resolveTierModel('review', env), [
        { model: 'deepseek/deepseek-v4-pro', maxRetries: 4 },
        { model: 'google/gemini-2.5-pro', maxRetries: 4 },
      ]);
      assert.deepEqual(resolveTierModel('analysis', env), [
        { model: 'deepseek/deepseek-v4-flash', maxRetries: 4 },
        { model: 'google/gemini-2.5-pro', maxRetries: 4 },
      ]);
    });
  });

  describe('configureOpenModelEnv', () => {
    it('points ANTHROPIC_BASE_URL / ANTHROPIC_API_KEY at the gateway when the key is set', () => {
      const env: Record<string, string | undefined> = { OPENMODEL_API_KEY: 'om-k' };
      configureOpenModelEnv(env);
      assert.equal(env.ANTHROPIC_BASE_URL, OPENMODEL_DEFAULT_URL);
      assert.equal(env.ANTHROPIC_API_KEY, 'om-k');
    });

    it('honours OPENMODEL_BASE_URL for self-host / proxy endpoints', () => {
      const env: Record<string, string | undefined> = {
        OPENMODEL_API_KEY: 'om-k',
        OPENMODEL_BASE_URL: 'http://localhost:8080/v1',
      };
      configureOpenModelEnv(env);
      assert.equal(env.ANTHROPIC_BASE_URL, 'http://localhost:8080/v1');
    });

    it('overrides a pre-existing ANTHROPIC_API_KEY (global consolidation onto OpenModel)', () => {
      const env: Record<string, string | undefined> = {
        OPENMODEL_API_KEY: 'om-k',
        ANTHROPIC_API_KEY: 'sk-ant-real',
      };
      configureOpenModelEnv(env);
      assert.equal(env.ANTHROPIC_API_KEY, 'om-k');
    });

    it('is a no-op when OPENMODEL_API_KEY is unset (native Anthropic preserved)', () => {
      const env: Record<string, string | undefined> = { ANTHROPIC_API_KEY: 'sk-ant-real' };
      configureOpenModelEnv(env);
      assert.equal(env.ANTHROPIC_API_KEY, 'sk-ant-real');
      assert.equal(env.ANTHROPIC_BASE_URL, undefined);
    });
  });

  // task.74 — attribution helper: canonical id strings per tier, secret-safe.
  describe('modelTierIds (task.74)', () => {
    it('returns the three chain tiers with committed default primaries (no env override)', () => {
      const entries = modelTierIds({});
      assert.deepEqual(
        entries.map((e) => e.tier),
        ['code', 'review', 'analysis'],
      );
      const byTier = new Map(entries.map((e) => [e.tier, e]));
      // modelTierIds reads the raw pre-gateway ids, so the DeepSeek committed defaults show as their id
      // strings regardless of whether DEEPSEEK_API_KEY is present.
      assert.equal(byTier.get('code')?.primary, 'deepseek/deepseek-v4-pro');
      assert.deepEqual(byTier.get('code')?.fallbacks, ['google/gemini-2.5-flash']);
      assert.equal(byTier.get('review')?.primary, 'deepseek/deepseek-v4-pro');
      assert.deepEqual(byTier.get('review')?.fallbacks, ['google/gemini-2.5-pro']);
      assert.equal(byTier.get('analysis')?.primary, 'deepseek/deepseek-v4-flash');
    });

    it('honours MODEL_TIER_* on the primary only and retains the committed fallback', () => {
      const entries = modelTierIds({ MODEL_TIER_CODE: 'openmodel/deepseek-v4-pro' });
      const code = entries.find((e) => e.tier === 'code');
      assert.equal(code?.primary, 'openmodel/deepseek-v4-pro');
      // Override never removes the failover path — the committed fallback id string is retained.
      assert.deepEqual(code?.fallbacks, ['google/gemini-2.5-flash']);
    });

    it('emits ONLY id strings — never a resolved config object or secret material', () => {
      // Even with every gateway key present (which would make resolveTierModel produce object configs
      // carrying url/apiKey), modelTierIds reads the PRE-gateway ids, so no secret can ever leak.
      const env: Record<string, string | undefined> = {
        MODEL_TIER_CODE: 'deepseek/deepseek-v4-pro',
        MODEL_TIER_REVIEW: 'openrouter/z-ai/glm-4.6',
        DEEPSEEK_API_KEY: 'sk-deepseek-SECRET',
        OPENROUTER_API_KEY: 'sk-or-SECRET',
        OPENMODEL_API_KEY: 'om-SECRET',
      };
      const serialized = JSON.stringify(modelTierIds(env));
      for (const e of modelTierIds(env)) {
        assert.equal(typeof e.primary, 'string');
        for (const f of e.fallbacks) assert.equal(typeof f, 'string');
      }
      assert.ok(!serialized.includes('SECRET'), 'no secret material in modelTierIds output');
      assert.ok(!serialized.includes('apiKey'), 'no apiKey field in modelTierIds output');
      assert.ok(!serialized.includes('url'), 'no url field in modelTierIds output');
      // The raw override id IS present (that is the point) — it is a model id, not a secret.
      assert.ok(serialized.includes('deepseek/deepseek-v4-pro'));
    });
  });
});

// task.75 — single-model seam for LLM-judge scorers (no fallback chain; see model-config.ts rationale).
describe('resolveScorerModel', () => {
  it('defaults to the committed cheap judge (no env override)', () => {
    assert.equal(resolveScorerModel({}), SCORER_DEFAULT_MODEL);
    assert.equal(SCORER_DEFAULT_MODEL, 'google/gemini-2.5-flash');
  });

  it('honours SCORER_MODEL and ignores an empty/whitespace-only override', () => {
    assert.equal(
      resolveScorerModel({ SCORER_MODEL: 'google/gemini-2.5-pro' }),
      'google/gemini-2.5-pro',
    );
    assert.equal(resolveScorerModel({ SCORER_MODEL: '   ' }), SCORER_DEFAULT_MODEL);
  });

  it('passes a deepseek/* override through unmapped when keyless (keyless-safe)', () => {
    assert.equal(
      resolveScorerModel({ SCORER_MODEL: 'deepseek/deepseek-v4-flash' }),
      'deepseek/deepseek-v4-flash',
    );
  });

  it('maps a deepseek/* override to the inline provider config when keyed', () => {
    const resolved = resolveScorerModel({
      SCORER_MODEL: 'deepseek/deepseek-v4-flash',
      DEEPSEEK_API_KEY: 'sk-deepseek-test',
    });
    assert.deepEqual(resolved, {
      providerId: 'deepseek',
      modelId: 'deepseek-v4-flash',
      url: DEEPSEEK_DEFAULT_URL,
      apiKey: 'sk-deepseek-test',
    });
  });

  it('maps an openrouter/* override to the inline provider config (slug slash preserved)', () => {
    const resolved = resolveScorerModel({
      SCORER_MODEL: 'openrouter/z-ai/glm-4.6',
      OPENROUTER_API_KEY: 'sk-or-test',
    });
    assert.deepEqual(resolved, {
      providerId: 'openrouter',
      modelId: 'z-ai/glm-4.6',
      url: OPENROUTER_DEFAULT_URL,
      apiKey: 'sk-or-test',
    });
  });

  it('maps an openmodel/* override to the anthropic/ router string when keyed, throws keyless', () => {
    assert.equal(
      resolveScorerModel({ SCORER_MODEL: 'openmodel/glm-5.2', OPENMODEL_API_KEY: 'om-k' }),
      'anthropic/glm-5.2',
    );
    assert.throws(
      () => resolveScorerModel({ SCORER_MODEL: 'openmodel/glm-5.2' }),
      /OPENMODEL_API_KEY/,
    );
  });

  it('maps an openai-compatible/* override to the inline provider config (keyless by default)', () => {
    const resolved = resolveScorerModel({
      SCORER_MODEL: 'openai-compatible/llama-3.1-8b-instruct',
      OPENAI_COMPATIBLE_BASE_URL: 'http://localhost:8000/v1',
    });
    assert.deepEqual(resolved, {
      providerId: 'openai-compatible',
      modelId: 'llama-3.1-8b-instruct',
      url: 'http://localhost:8000/v1',
      apiKey: '',
    });
  });

  it('throws for an openai-compatible/* scorer override with no base URL set', () => {
    assert.throws(
      () => resolveScorerModel({ SCORER_MODEL: 'openai-compatible/m' }),
      /OPENAI_COMPATIBLE_BASE_URL is not set/,
    );
  });
});
