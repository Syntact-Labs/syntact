---
id: task.116.plan
title: "Implementation Plan: Configurable per-tier model fallback + MODEL_LOCAL_ONLY enforcement guard"
type: plan
task-ref: task.116.model-tier-fallback-local-only-guard.md
---

# Implementation Plan: Configurable per-tier model fallback + MODEL_LOCAL_ONLY enforcement guard

> Requirements and success criteria: [task.116.model-tier-fallback-local-only-guard.md](task.116.model-tier-fallback-local-only-guard.md)

## Overview

Add a `MODEL_TIER_*_FALLBACK` env override (symmetric with the existing `MODEL_TIER_*` primary
override) and a `MODEL_LOCAL_ONLY` boot-time guard to `src/mastra/agents/model-config.ts`, then
document and smoke-test both seams. All new logic is additive to the existing pure-resolver
functions — no existing branch is removed or restructured.

## Phase-by-Phase Implementation Guide

### Phase 1: Core resolver

**Files to modify:**
- `src/mastra/agents/model-config.ts` — add the fallback-override map, the local-only guard, and
  wire both into the three resolver functions.
- `src/mastra/agents/model-config.spec.ts` — new `describe` blocks.

**Exact changes — `model-config.ts`:**

1. Add alongside the existing `TIER_ENV_VAR` (currently at line 64-68):

   ```typescript
   const TIER_FALLBACK_ENV_VAR: Record<ModelTier, string> = {
     code: 'MODEL_TIER_CODE_FALLBACK',
     review: 'MODEL_TIER_REVIEW_FALLBACK',
     analysis: 'MODEL_TIER_ANALYSIS_FALLBACK',
   };
   ```

2. Add the local-only constants and classifier — place after the `viaOpenAiCompatible` block
   (after line 258, before `resolveTierModel`), since the classifier needs
   `OPENAI_COMPATIBLE_PROVIDER_PREFIX` and `DEEPSEEK_PROVIDER_PREFIX` already defined above it:

   ```typescript
   /**
    * Env var that, when set to the literal `'1'`, makes resolveTierModel()/resolveScorerModel()
    * throw if any resolved chain entry is not locally-routable. Off-by-default, opt-in-only
    * (matches this file's `PIPELINE_WRITE_DEV_RECORD_TOKENS`-style '1'/'0' convention, not
    * 'true'/'false' — see commit-step.ts).
    */
   export const MODEL_LOCAL_ONLY_ENV_VAR = 'MODEL_LOCAL_ONLY';

   function isLocalOnlyEnabled(env: Record<string, string | undefined>): boolean {
     return env[MODEL_LOCAL_ONLY_ENV_VAR] === '1';
   }

   /**
    * Classifies a RAW (pre-gateway) model id string as locally-routable for MODEL_LOCAL_ONLY.
    * `openai-compatible/*` is unconditionally local (task.101's portability seam — the trust
    * boundary is the deployer's own choice of prefix, same as everywhere else in this file).
    * `deepseek/*` is local only when DEEPSEEK_BASE_URL points it at a self-hosted endpoint;
    * unset it resolves to the cloud api.deepseek.com default. Every other prefix (native
    * google/anthropic/openai, and the openmodel/openrouter hosted gateways) is never local.
    */
   function isLocallyRoutable(
     rawId: string,
     env: Record<string, string | undefined>,
   ): boolean {
     if (rawId.startsWith(OPENAI_COMPATIBLE_PROVIDER_PREFIX)) return true;
     if (rawId.startsWith(DEEPSEEK_PROVIDER_PREFIX)) return Boolean(env.DEEPSEEK_BASE_URL?.trim());
     return false;
   }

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
   ```

3. `resolveTierModel` (currently lines 275-293) — add the fallback override and the guard call.
   `defaults[tier]` is always `[primary, fallback]` today, so the override replaces index 1:

   ```typescript
   export function resolveTierModel(
     tier: ModelTier,
     env: Record<string, string | undefined> = process.env,
   ): ModelWithRetries[] {
     const defaults = TIER_DEFAULTS[tier];
     if (!defaults) throw new Error(`Unknown model tier: ${tier}`);
     const override = env[TIER_ENV_VAR[tier]]?.trim();
     const fallbackOverride = env[TIER_FALLBACK_ENV_VAR[tier]]?.trim();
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
   ```

   Note: `assertLocallyRoutable` runs on the RAW ids (before the `via*` mappers), same as
   `rawTierIdChain` below — the classifier's prefix checks only make sense pre-gateway-rewrite.
   `chain.map((e) => e.model as string)` is safe here because `defaults`/overrides are always plain
   provider/model strings at this point (never an object) — same invariant `canonicalModelId`
   documents.

4. `rawTierIdChain` (currently lines 355-368) — thread the same fallback override through so
   `modelTierIds()` attribution never drifts from what `resolveTierModel` resolved:

   ```typescript
   function rawTierIdChain(
     tier: ModelTier,
     env: Record<string, string | undefined>,
   ): { primary: string; fallbacks: string[] } {
     const defaults = TIER_DEFAULTS[tier];
     if (!defaults) throw new Error(`Unknown model tier: ${tier}`);
     const override = env[TIER_ENV_VAR[tier]]?.trim();
     const fallbackOverride = env[TIER_FALLBACK_ENV_VAR[tier]]?.trim();
     const primary = override || canonicalModelId(defaults[0].model);
     const fallbacks = defaults
       .slice(1)
       .map((e, i) => (i === 0 && fallbackOverride ? fallbackOverride : canonicalModelId(e.model)));
     return { primary, fallbacks };
   }
   ```

5. `resolveScorerModel` (currently lines 318-326) — add the guard on the single resolved id:

   ```typescript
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
   ```

**JS hoisting note**: `assertLocallyRoutable`/`isLocallyRoutable`/`isLocalOnlyEnabled` must be
declared (function declarations, not `const` arrow functions) *before* `resolveTierModel` textually,
OR use function declarations anywhere in the module (hoisted) — match `rawTierIdChain`'s existing
placement pattern (declared after its caller `modelTierIds`, works today because it's a function
declaration). Keep the new helpers as `function` declarations for the same reason, placed in the
"Prefix" mapper section for readability as shown above.

**Exact changes — `model-config.spec.ts`:**

Add new `describe` blocks after the existing `'MODEL_TIER_* override'` block (after line 83):

```typescript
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
    const entries = modelTierIds({ MODEL_TIER_ANALYSIS_FALLBACK: 'openai-compatible/local-model' });
    const analysis = entries.find((e) => e.tier === 'analysis');
    assert.deepEqual(analysis?.fallbacks, ['openai-compatible/local-model']);
  });
});

describe('MODEL_LOCAL_ONLY guard', () => {
  const LOCAL = { MODEL_LOCAL_ONLY: '1', OPENAI_COMPATIBLE_BASE_URL: 'http://localhost:8000/v1' };

  it('throws when no overrides are set at all (committed defaults are never local)', () => {
    assert.throws(() => resolveTierModel('code', LOCAL), /non-local model "deepseek\/deepseek-v4-pro"/);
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
```

Add `MODEL_LOCAL_ONLY_ENV_VAR` to the import list at the top of the spec file only if a test needs
the exported constant directly (not strictly required — the tests above use the literal env key
`'MODEL_LOCAL_ONLY'`, matching how `TIER_ENV_VAR` keys are used as literals elsewhere in the
existing suite).

### Phase 2: Deploy-time documentation

**Files to modify:**
- `docs/deployment/model-provider-contract.md`
- `.env.example`
- `CHANGELOG.md`

**Exact changes — `model-provider-contract.md`:**

Add two rows to the §2 table (after the `MODEL_TIER_CODE / ... / MODEL_TIER_ANALYSIS` row, before
`SCORER_MODEL`, around line 34):

```markdown
| `MODEL_TIER_CODE_FALLBACK` / `MODEL_TIER_REVIEW_FALLBACK` / `MODEL_TIER_ANALYSIS_FALLBACK` | Optional (per tier) | Point a tier's **fallback** at your endpoint (or a second local model), replacing the committed `google/*` failover: `MODEL_TIER_CODE_FALLBACK=openai-compatible/<model-id>`. Unset ⇒ the committed `google/*` fallback is retained, exactly as today. |
| `MODEL_LOCAL_ONLY` | Optional | Set to the literal `1` to make model resolution **fail at boot** if any tier (primary or fallback) or the scorer resolves to a non-locally-routable id. See §10. |
```

Add a new §10 (after the existing §9 "Adapter question", which ends the file):

```markdown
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
   skip step 4 instead of setting these.
3. **Point the scorer at a local model** (or leave it unset and skip step 4 for the scorer only):
   ```bash
   export SCORER_MODEL=openai-compatible/<model-id>
   ```
4. **Enable the enforcement guard:**
   ```bash
   export MODEL_LOCAL_ONLY=1
   ```
5. **Confirm nothing resolves to a cloud id:**
   ```bash
   npm run models:show
   ```
   A clean run (no thrown error) with every tier showing `[via OpenAI-compatible]` confirms the
   deployment is fully local. A thrown `MODEL_LOCAL_ONLY is set but ... resolves to non-local
   model "..."` error names exactly which tier/entry still needs a local override.
6. **Run the deployment-gate check** (suitable for a CI/CD image-build step):
   ```bash
   npm run models:smoke-local-only
   ```
   Prints a PASS/FAIL line per tier + scorer and exits non-zero if any entry is non-local — without
   needing to parse `models:show`'s free-text output.

**Rollback**: unset `MODEL_LOCAL_ONLY` — the pipeline still runs against whatever `MODEL_TIER_*`
you've configured, just without the boot-time cloud-egress assertion.
```

**Exact changes — `.env.example`:**

In the existing `MODEL_TIER_*` block (currently lines 79-90), add after the three
`MODEL_TIER_ANALYSIS` example line (line 90):

```bash
# Per-tier FALLBACK override (optional). Replaces ONLY that tier's fallback entry — the primary
# (default or overridden above) is untouched. Unset ⇒ the committed google/* fallback is retained,
# byte-identical to today. Same prefix seams as the primary apply.
# MODEL_TIER_CODE_FALLBACK=openai-compatible/<second-model-id>
# MODEL_TIER_REVIEW_FALLBACK=openai-compatible/<second-model-id>
# MODEL_TIER_ANALYSIS_FALLBACK=openai-compatible/<second-model-id>

# Local-only enforcement guard (optional). Set to the literal 1 to make resolveTierModel /
# resolveScorerModel THROW at resolve time (including at module-load / process-start, since the
# tier exports below are computed eagerly) if any resolved entry — primary or fallback — is not
# locally-routable (openai-compatible/*, or deepseek/* with DEEPSEEK_BASE_URL pointed at a
# self-hosted endpoint). Off by default — a stock deployment is unaffected.
# MODEL_LOCAL_ONLY=1
```

**Exact changes — `CHANGELOG.md`:**

Add under `## [Unreleased]` → `### Added`, above the existing task.113 entry (after line 9):

```markdown
- **Local-only model deployment guard** (task.116) — `MODEL_TIER_{CODE,REVIEW,ANALYSIS}_FALLBACK`
  lets a deployer override a tier's fallback model (symmetric with the existing `MODEL_TIER_*`
  primary override), and `MODEL_LOCAL_ONLY=1` makes model resolution fail fast at boot if any tier
  or the scorer would ever resolve to a non-locally-routable model — enforcing a zero-cloud-egress
  deployment instead of relying on config discipline. `npm run models:smoke-local-only` gives a
  deployment pipeline a scriptable pass/fail gate. Fully opt-in; unset ⇒ no behavior change.
```

### Phase 3: Local-only smoke script + `models:show` visibility

**Files to modify:**
- `scripts/smoke-local-only.ts` (new)
- `scripts/show-models.ts`
- `package.json`

**Exact changes — `scripts/smoke-local-only.ts` (new file, mirrors `scripts/smoke-openai-compatible.ts`'s header-comment style):**

```typescript
// Reports per-tier + scorer MODEL_LOCAL_ONLY compliance without crashing the whole process on the
// first non-compliant entry — unlike importing the eager codeModelConfig/etc. exports (which throw
// at module load), this calls the pure resolvers directly inside a per-tier try/catch so every tier
// gets a line in the report. Exits non-zero if any tier/scorer fails — suitable as a deployment-
// pipeline gate before shipping an image.
//
// Usage:  npm run models:smoke-local-only
import {
  resolveScorerModel,
  resolveTierModel,
  type ModelTier,
} from '../src/mastra/agents/model-config.ts';

process.env.MODEL_LOCAL_ONLY = '1';

const tiers: ModelTier[] = ['code', 'review', 'analysis'];
let failed = false;

console.log('\nMODEL_LOCAL_ONLY compliance check (forced on for this script)\n');

for (const tier of tiers) {
  try {
    resolveTierModel(tier, process.env);
    console.log(`✅ ${tier.padEnd(9)} — fully local`);
  } catch (err) {
    failed = true;
    console.log(`❌ ${tier.padEnd(9)} — ${(err as Error).message}`);
  }
}

try {
  resolveScorerModel(process.env);
  console.log(`✅ ${'scorer'.padEnd(9)} — fully local`);
} catch (err) {
  failed = true;
  console.log(`❌ ${'scorer'.padEnd(9)} — ${(err as Error).message}`);
}

console.log('');
if (failed) {
  console.error('MODEL_LOCAL_ONLY compliance check FAILED — see entries above.\n');
  process.exit(1);
}
console.log('MODEL_LOCAL_ONLY compliance check PASSED — no cloud id resolves anywhere.\n');
```

**Exact changes — `scripts/show-models.ts`:**

Add one banner line in the existing status-banner block (after the `OpenAI-compatible endpoint:`
line, currently line 48):

```typescript
const localOnly = process.env.MODEL_LOCAL_ONLY === '1';
console.log(`MODEL_LOCAL_ONLY:        ${localOnly ? 'ON — non-local resolution throws' : 'off'}`);
```

Import `resolveTierModel`/`resolveScorerModel` are not needed for this line — it reads
`process.env` directly like the other banner lines above it (`openModelOn`, `openRouterOn`, etc.).

**Exact changes — `package.json`:**

Add alongside the existing `models:smoke-openai-compatible` entry (after line 32):

```json
"models:smoke-local-only": "node --env-file-if-exists=.env --experimental-strip-types scripts/smoke-local-only.ts",
```

## Key Patterns and References

- Follow this file's off-by-default boolean-env convention exactly: literal `'1'` string enables,
  everything else (including `'true'`) is off — see `commit-step.ts:266`
  (`PIPELINE_WRITE_DEV_RECORD_TOKENS === '1'`). Do NOT use the `!== '0'` kill-switch pattern
  (`tool-call-repair.ts:81`) — that pattern is for on-by-default features, which `MODEL_LOCAL_ONLY`
  is not.
- Reuse `canonicalModelId` (model-config.ts:345) inside `rawTierIdChain` exactly as it already does
  — do not duplicate its object/string narrowing logic in the new fallback-override branch.
- The guard functions (`isLocalOnlyEnabled`, `isLocallyRoutable`, `assertLocallyRoutable`) are
  internal (not exported) — same visibility level as the existing `canonicalModelId` /
  `rawTierIdChain` helpers, since nothing outside this module needs to call them directly (only
  `resolveTierModel`/`resolveScorerModel`, which already are exported, need to expose the *effect*
  of the guard).

## Testing Approach

- All new tests live in `src/mastra/agents/model-config.spec.ts`, in the same `node:test` /
  `node:assert/strict` style as the existing suite — no new test framework or file.
- Every test passes a plain `env` object literal (never touches real `process.env`), matching the
  existing suite's isolation approach — no test pollution between cases, no `beforeEach` needed.
- Run via the repo's existing strip-types-safe invocation (`npm test`, or whatever the package.json
  `test` script resolves to for `node --experimental-strip-types --test`).
- Manual verification (Phase 3) exercises the actual CLI scripts end-to-end against a fabricated
  `.env` — no live vLLM endpoint is required since `models:show`/`models:smoke-local-only` only
  need `OPENAI_COMPATIBLE_BASE_URL` to be *set* (a string), not reachable, for resolution to
  succeed (the resolver never makes a network call).
