---
id: task.8.plan
title: "Implementation Plan: Per-role, env-overridable model configuration"
type: plan
task-ref: task.8.per-role-model-config.md
---

# Implementation Plan: Per-role, env-overridable model configuration

> Requirements and success criteria: [task.8.per-role-model-config.md](task.8.per-role-model-config.md)

## Overview

Split the single `agentModelConfig` chain in `src/mastra/agents/model-config.ts` into three tier
chains built by one pure, env-aware resolver, then re-point each of the **20** agent consumers to the
right tier (12 `develop-story`, 6 `develop-task`, `loop-audit` under `pipeline/loops/`, and the
reference `weatherAgent`). The committed defaults put the **four** source-writing agents
(`developAgent`, `qaFixAgent`, `developTaskAgent`, `qaFixTaskAgent`) on `gemini-2.5-pro` (flash
fallback) and leave everything else on the current flash chain; `MODEL_TIER_*` env vars override any
tier's primary at runtime.

> **Do this first:** verify the live `@mastra/core` model API (`ModelWithRetries`, `AgentConfig.model`,
> `StructuredOutputOptions.model`) via the `/mastra` skill + Context7. The resolver only reshapes the
> array already present in `model-config.ts`, but confirm the type before editing — do not code from
> memory.

## Phase-by-Phase Implementation Guide

### Phase 1: Tier config + resolver (`src/mastra/agents/model-config.ts`)

**Files to modify:**
- `src/mastra/agents/model-config.ts` — replace the single `agentModelConfig` export with tier
  defaults + resolver + three tier exports; rewrite the stale header comment.

**Exact changes** (illustrative — adapt symbol shapes to the verified Mastra API):

```ts
import { type ModelWithRetries } from '@mastra/core/agent';

export type ModelTier = 'code' | 'review' | 'analysis';

/**
 * Per-role model tiers for the 20 agent consumers across both pipelines
 * (12 develop-story + 6 develop-task + loop-audit + the reference weatherAgent).
 * `code`   — developAgent, qaFixAgent, developTaskAgent, qaFixTaskAgent: source-writing, strongest reasoning primary.
 * `review` — reviewAgent, qaStoryAgent, finaliseAgent, reviewTaskAgent, qaTaskAgent, finaliseTaskAgent: grading/synthesis, flash.
 * `analysis` — the classifier/summariser/poll/detector/loop-audit nodes (+ commitTaskAgent, weatherAgent): flash.
 * Each tier keeps a fallback chain with tuned p-retry (FR7): primary retry-exhaustion fails over
 * to a different-generation model, unlikely to be co-throttled. Provider-prefixed strings per FR7.
 * Defaults are overridable per tier via MODEL_TIER_{CODE,REVIEW,ANALYSIS} (primary only; the
 * committed fallback is always retained so availability never degrades on override).
 * [Source: node_modules/@mastra/core/dist/agent/types.d.ts — ModelWithRetries, AgentConfig.model]
 */
const TIER_DEFAULTS: Record<ModelTier, ModelWithRetries[]> = {
  code: [
    { model: 'google/gemini-2.5-pro', maxRetries: 4 },
    { model: 'google/gemini-2.5-flash', maxRetries: 4 },
  ],
  review: [
    { model: 'google/gemini-2.5-flash', maxRetries: 4 },
    { model: 'google/gemini-3.5-flash', maxRetries: 4 },
  ],
  analysis: [
    { model: 'google/gemini-2.5-flash', maxRetries: 4 },
    { model: 'google/gemini-3.5-flash', maxRetries: 4 },
  ],
};

const TIER_ENV_VAR: Record<ModelTier, string> = {
  code: 'MODEL_TIER_CODE',
  review: 'MODEL_TIER_REVIEW',
  analysis: 'MODEL_TIER_ANALYSIS',
};

/**
 * Pure resolver: returns a tier's fallback chain, honouring a MODEL_TIER_* primary override.
 * Override replaces ONLY the primary model id; the committed fallback entries are retained so
 * an override can never leave a tier without a failover path. Kept free of `@mastra/core` runtime
 * imports so it unit-tests under `node --experimental-strip-types`.
 */
export function resolveTierModel(
  tier: ModelTier,
  env: Record<string, string | undefined> = process.env,
): ModelWithRetries[] {
  const defaults = TIER_DEFAULTS[tier];
  if (!defaults) throw new Error(`Unknown model tier: ${tier}`);
  const override = env[TIER_ENV_VAR[tier]]?.trim();
  if (!override) return defaults;
  // override primary, keep committed fallback(s)
  return [{ model: override, maxRetries: defaults[0].maxRetries }, ...defaults.slice(1)];
}

export const codeModelConfig: ModelWithRetries[] = resolveTierModel('code');
export const reviewModelConfig: ModelWithRetries[] = resolveTierModel('review');
export const analysisModelConfig: ModelWithRetries[] = resolveTierModel('analysis');

// Unchanged — single-model structuring pass (formats already-reasoned JSON; flash sufficient).
export const structuredOutputModel = 'google/gemini-3.5-flash';
```

**Notes:**
- Keep `maxRetries: 4` per entry (matches today's chain — Success Criterion: no retry-count drift on
  review/analysis).
- `resolveTierModel` defaults its `env` param so the three module-level exports read `process.env`,
  but tests can inject a fixture env — that's what makes it strip-types testable without globals.
- Decide whether to *remove* `agentModelConfig` (preferred — forces every consumer to pick a tier and
  the grep stays clean) vs. alias it. Removal is the chosen path; all **20** consumers are updated in
  Phase 3, so nothing dangles. (Removal is the safer choice precisely because it makes `tsc` fail loudly
  on any missed consumer — the original 14-vs-20 miscount would have surfaced at build time.)

### Phase 2: Resolver unit tests (`src/mastra/agents/model-config.spec.ts` — new)

**Files to add:**
- `src/mastra/agents/model-config.spec.ts`

**Must stay type-strip-safe:** import ONLY `resolveTierModel` (and the `ModelTier` type) from
`./model-config` — never `@mastra/core` — so the spec runs under the project's
`node --experimental-strip-types` runner ([[test-runner-strip-types-constraints]]). Note the module
also exports `codeModelConfig` etc. which transitively `import type { ModelWithRetries }` — a *type*
import is erased by strip-types, so importing the resolver is safe; verify the suite stays green.

**Cases:**
- `resolveTierModel('code', {})` → `gemini-2.5-pro` primary, `gemini-2.5-flash` fallback.
- `resolveTierModel('review', {})` and `('analysis', {})` → `gemini-2.5-flash` → `gemini-3.5-flash`.
- `resolveTierModel('code', { MODEL_TIER_CODE: 'google/gemini-3-pro' })` → primary swapped, fallback
  `gemini-2.5-flash` retained, `maxRetries` preserved.
- Empty string / whitespace override (`MODEL_TIER_CODE: '  '`) → falls back to default (the `.trim()`
  branch).
- Override never drops the fallback: result `.length >= 2` for every tier.
- `resolveTierModel('bogus' as ModelTier, {})` throws `Unknown model tier`.

### Phase 3: Re-point agents to their tier

**Mechanical — one import + one `model:` line per file.** For each agent, change the import source
symbol and the `model:` value; update the adjacent inline comment that currently names the shared
flash chain.

Before (e.g. `develop-agent.ts:12,46`):
```ts
import { agentModelConfig } from '../model-config';
// ...
  model: agentModelConfig,
```
After:
```ts
import { codeModelConfig } from '../model-config';
// ...
  // code tier (model-config.ts): gemini-2.5-pro → gemini-2.5-flash, env-overridable via MODEL_TIER_CODE.
  model: codeModelConfig,
```

Import-path note: `develop-story` agents import `'../model-config'`; `develop-task` agents import
`'../../../agents/model-config'`; `loop-audit` imports `'../../agents/model-config'`; `weatherAgent`
imports `'./model-config'`. Change the symbol on both the import line and the `model:` line.

| File | New import | Inline comment tier |
| --- | --- | --- |
| `agents/develop-story/develop-agent.ts` | `codeModelConfig` | code |
| `agents/develop-story/qa-fix-agent.ts` | `codeModelConfig` | code |
| `agents/develop-story/review-agent.ts` | `reviewModelConfig` | review |
| `agents/develop-story/qa-story-agent.ts` | `reviewModelConfig` | review |
| `agents/develop-story/finalise-agent.ts` | `reviewModelConfig` | review |
| `agents/develop-story/commit-agent.ts` | `analysisModelConfig` | analysis |
| `agents/develop-story/surface-map-agent.ts` | `analysisModelConfig` | analysis |
| `agents/develop-story/test-triage-agent.ts` | `analysisModelConfig` | analysis |
| `agents/develop-story/traceability-mapper-agent.ts` | `analysisModelConfig` | analysis |
| `agents/develop-story/tracker-poll-agent.ts` | `analysisModelConfig` | analysis |
| `agents/develop-story/resume-detector-agent.ts` | `analysisModelConfig` | analysis |
| `agents/develop-story/pr-body-summariser-agent.ts` | `analysisModelConfig` | analysis |
| `pipelines/develop-task/agents/develop-task-agent.ts` | `codeModelConfig` | code |
| `pipelines/develop-task/agents/qa-fix-task-agent.ts` | `codeModelConfig` | code |
| `pipelines/develop-task/agents/review-task-agent.ts` | `reviewModelConfig` | review |
| `pipelines/develop-task/agents/qa-task-agent.ts` | `reviewModelConfig` | review |
| `pipelines/develop-task/agents/finalise-task-agent.ts` | `reviewModelConfig` | review |
| `pipelines/develop-task/agents/commit-task-agent.ts` | `analysisModelConfig` | analysis |
| `pipeline/loops/loop-audit-agent.ts` | `analysisModelConfig` | analysis |
| `agents/weather-agent.ts` | `analysisModelConfig` | analysis |

`qa-fix-agent.ts` / `qa-story-agent.ts` also keep their existing `structuredOutputModel` usage in the
`structuredOutput: { model }` call — do **not** touch that line. (The `develop-task` agents do not
use `structuredOutputModel`, so there is no equivalent line to preserve there.)

**Verification grep after this phase:**
```
grep -rn "agentModelConfig" src/   # → must return zero hits (covers agents/, pipelines/, pipeline/loops/)
```

### Phase 4: Documentation

**Files to modify:**
- `README.md` — add the three overrides to the environment/config section:
  - `MODEL_TIER_CODE` — primary model for source-writing agents (default `google/gemini-2.5-pro`).
  - `MODEL_TIER_REVIEW` — primary for review/QA-gate/finalise agents (default `google/gemini-2.5-flash`).
  - `MODEL_TIER_ANALYSIS` — primary for classifier/summariser nodes (default `google/gemini-2.5-flash`).
  - Note: override sets the **primary** only; the committed fallback is always retained.
- `.env.example` — add the same three vars (commented, with their defaults). **Confirmed present.**
- `AGENTS.md` env section — add the same three vars. **Confirmed present.**

### Phase 5: Verify

- `npx tsc --noEmit` → clean.
- `npm test` → full suite green, including the new `model-config.spec.ts`.
- `grep -rn "agentModelConfig" src/` → zero hits (covers `agents/`, `pipelines/develop-task/`, `pipeline/loops/`).
- Spot-run a develop-loop harness; assert the developAgent's resolved chain has `gemini-2.5-pro` as
  primary (the `code` tier). Then run once with `MODEL_TIER_CODE=google/gemini-2.5-flash` set and
  confirm it reverts — proves the override seam and the documented rollback.

## Key Patterns and References

- **Current single-chain source of truth:** `src/mastra/agents/model-config.ts` (the file this task
  refactors) — copy its `ModelWithRetries[]` shape, `maxRetries: 4`, and provider-prefixed-string
  convention (FR7) into the tier defaults.
- **Consumer pattern:** every agent does `import { <chain> } from '<rel>/model-config'` + `model: <chain>`
  — see `develop-agent.ts:12,46` (relative path varies by location — see the Phase-3 table). The re-point is purely swapping the symbol.
- **Strip-types test constraint:** keep `model-config.spec.ts` free of `@mastra/core` runtime imports;
  the resolver is pure so this is straightforward ([[test-runner-strip-types-constraints]]).
- **Mastra API:** verify against `@mastra/core` 1.38.0 via `/mastra` + Context7 before coding
  (`ModelWithRetries`, `AgentConfig.model`).

## Testing Approach

- **Unit (real coverage):** `resolveTierModel` — all branches (defaults, override-replaces-primary,
  empty-env fallback, fallback-retained invariant, unknown-tier throw). This is the only logic worth
  unit-testing; agents are config-only.
- **Type/regression:** `tsc --noEmit` + full existing suite green after re-pointing (no dangling
  `agentModelConfig` import) is the proof the agent wiring is correct.
- **Harness spot-check:** one develop-loop harness run to confirm tier resolution end-to-end and the
  env-override rollback path.
