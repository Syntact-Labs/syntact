---
id: task.116
title: "Configurable per-tier model fallback + MODEL_LOCAL_ONLY enforcement guard"
type: task
description: "Add a MODEL_TIER_*_FALLBACK override seam symmetric with the existing primary override, and a MODEL_LOCAL_ONLY boot-time guard that throws if any tier or the scorer resolves to a non-locally-routable model — closing the gap where a deployer configuring openai-compatible/* primaries still silently fails over to Google on retry-exhaustion."
tags: [model-config, deployment, local-only, vllm]
category: infrastructure
status: accepted
priority: Critical
created: 2026-07-15
updated: 2026-07-15
completed_date: 2026-07-15
pr_number: 445
assignee: TBD
estimated_effort_hours: 8
github_issue: 444
---

# Task 116: Configurable per-tier model fallback + MODEL_LOCAL_ONLY enforcement guard

**Status:** Accepted

**GitHub Issue**: [#444](https://github.com/Gamaroff/syntact/issues/444)

---

## 1. Overview

`src/mastra/agents/model-config.ts` resolves each of the three model tiers (`code`, `review`,
`analysis`) to a primary + committed fallback chain. `MODEL_TIER_{CODE,REVIEW,ANALYSIS}` lets a
deployer override the **primary** only — the committed `google/gemini-2.5-*` fallback is always
retained by design (FR7, the "availability invariant"). There is currently no env seam to override
the fallback, and no way to assert that an entire tier's chain is free of cloud providers. This task
adds both: a `MODEL_TIER_*_FALLBACK` override seam symmetric with the existing primary override, and
a `MODEL_LOCAL_ONLY` boot-time guard that turns "no cloud providers" from a config-discipline hope
into an enforced invariant — the mirror image of FR7's "always has a fallback" guarantee.

**Scope**: `src/mastra/agents/model-config.ts` (`resolveTierModel`, `resolveScorerModel`, and the
internal `rawTierIdChain` attribution helper), `model-config.spec.ts`, `scripts/show-models.ts`,
a new `scripts/smoke-local-only.ts`, `docs/deployment/model-provider-contract.md`, `.env.example`,
`package.json`, and `CHANGELOG.md`. No changes to the `openai-compatible/*` mapper itself
(`viaOpenAiCompatible`, task.101) — that seam already works correctly for local models.

---

## 2. Motivation

### Current Problems

1. **No fallback override seam**: `resolveTierModel()`'s override logic is `defaults.slice(1)` —
   the committed fallback entries are always appended verbatim. A deployer cannot replace the
   fallback without a code change.
2. **Silent cloud egress on a "local-only" deployment**: a deployer who sets
   `MODEL_TIER_CODE=openai-compatible/<vllm-model>` for all three tiers has *not* achieved a
   cloud-free deployment — on primary retry-exhaustion, the pipeline still attempts a live call to
   `google/gemini-2.5-*`. For a self-hosted Kubernetes/Hetzner deployment with no egress to Google's
   API (or a hard requirement that no call ever leaves the cluster), this is a silent contract
   violation with no way to detect it short of a live failure.
3. **`resolveScorerModel()` has the same blind spot**: `SCORER_DEFAULT_MODEL` is
   `google/gemini-2.5-flash`; `SCORER_MODEL` can replace it outright (single model, no chain) but
   there is no way to *assert* the replacement is local — an unset `SCORER_MODEL` in a "local-only"
   deployment silently resolves to Google.
4. **No enforcement mechanism**: "local-only" is currently a documentation convention
   (`docs/deployment/model-provider-contract.md` §8's rollback note implies the reverse — that
   Google is always one retry-exhaustion away). There is no boot-time check a deployer can run to
   *prove* a deployment is cloud-free before shipping it.

### Benefits of the Fix

1. **Closes the fallback gap**: `MODEL_TIER_CODE_FALLBACK` etc. let a deployer replace the
   committed `google/*` fallback with a second self-hosted model (e.g. two vLLM replicas, or a
   smaller local model as the failover), without losing FR7's availability invariant.
2. **Enforced local-only invariant**: `MODEL_LOCAL_ONLY=1` makes "zero cloud egress" a boot-time
   assertion instead of a hope — a misconfigured local-only deployment fails fast at
   `npm run models:show` / process start, not at 2am on first retry-exhaustion in production.
3. **Zero behavior change for existing deployments**: both seams are opt-in and additive. Unset
   `MODEL_TIER_*_FALLBACK` ⇒ byte-identical fallback resolution to today. Unset/non-`'1'`
   `MODEL_LOCAL_ONLY` ⇒ the guard never runs.
4. **Unblocks the Hetzner/vLLM deployment target**: this is the critical-path gap identified in a
   source audit for a fully local, zero-cloud-provider Kubernetes deployment — closing it unblocks
   the downstream deployment work.
5. **A deployment-pipeline-runnable smoke check**: `scripts/smoke-local-only.ts` (mirroring the
   existing `scripts/smoke-openai-compatible.ts`) lets a CI/CD image-build step assert local-only
   compliance per tier without hand-inspecting `models:show` output.

---

## 3. Technical Background

### Current Architecture

`TIER_DEFAULTS` (model-config.ts:49-62) hardcodes each tier's `[primary, fallback]` pair. Two
functions consume it:

- `resolveTierModel(tier, env)` (model-config.ts:275-293) — builds the resolved `ModelWithRetries[]`
  chain, applying `TIER_ENV_VAR` (`MODEL_TIER_{CODE,REVIEW,ANALYSIS}`) to override **only**
  `chain[0]` (the primary):
  ```typescript
  const chain = override
    ? [{ model: override, maxRetries: defaults[0].maxRetries }, ...defaults.slice(1)]
    : defaults;
  ```
  Every resolved entry is then piped through `viaOpenModel → viaDeepSeek → viaOpenRouter →
  viaOpenAiCompatible` (each a no-op on prefixes it doesn't own).
- `rawTierIdChain(tier, env)` (model-config.ts:355-368) — the same override logic on the
  **pre-gateway** id strings, feeding `modelTierIds()` (task.74's run-attribution helper). This
  already has to stay in lockstep with `resolveTierModel`'s override semantics; the fallback
  override introduced here must be threaded through **both** functions identically or attribution
  will silently drift from what actually resolved.
- `resolveScorerModel(env)` (model-config.ts:318-326) — single-model resolver (no chain) for the
  LLM-judge scorer; `SCORER_MODEL` replaces `SCORER_DEFAULT_MODEL` (`google/gemini-2.5-flash`)
  outright.

`scripts/show-models.ts` imports the three eagerly-resolved tier exports
(`codeModelConfig`/`reviewModelConfig`/`analysisModelConfig`, computed at module load via
`resolveTierModel('code')` etc. with `process.env`) and renders each tier's resolved chain with
`apiKey` masked.

`docs/deployment/model-provider-contract.md` is the deploy-time contract: it documents the
`OPENAI_COMPATIBLE_*` / `MODEL_TIER_*` / `SCORER_MODEL` env surface but has no local-only guarantee
— §8 (Rollback) explicitly describes *unsetting* the local overrides to fall back to
DeepSeek/Google, the inverse of what a local-only deployer needs asserted.

### Target Architecture

- `TIER_FALLBACK_ENV_VAR: Record<ModelTier, string>` — `MODEL_TIER_CODE_FALLBACK` /
  `MODEL_TIER_REVIEW_FALLBACK` / `MODEL_TIER_ANALYSIS_FALLBACK`, mirroring `TIER_ENV_VAR`.
  `resolveTierModel` and `rawTierIdChain` both apply it to `chain[1]` (the tier's single committed
  fallback entry today), retaining `defaults[1].maxRetries` — same override shape as the primary
  seam, just one index over.
- `MODEL_LOCAL_ONLY_ENV_VAR = 'MODEL_LOCAL_ONLY'`, checked via `env.MODEL_LOCAL_ONLY === '1'`
  (matches this codebase's off-by-default boolean-flag convention — plain `'1'`/`'0'` strings, e.g.
  `commit-step.ts`'s `PIPELINE_WRITE_DEV_RECORD_TOKENS === '1'` — not `'true'`/`'false'`, and not the
  on-by-default `!== '0'` kill-switch pattern used by `PIPELINE_TOOLCALL_REPAIR`, since this is an
  opt-in safety assertion that must ship inert).
- A pure `isLocallyRoutable(rawId, env)` classifier: `openai-compatible/*` → local;
  `deepseek/*` → local **only if** `env.DEEPSEEK_BASE_URL` is set (a self-hosted DeepSeek-compatible
  endpoint override — otherwise it's the cloud `api.deepseek.com` default); every other prefix
  (`google/*`, `anthropic/*`, `openai/*`, `openmodel/*`, `openrouter/*`, and bare unprefixed ids) →
  not local.
- `resolveTierModel` and `resolveScorerModel` each call an internal guard when
  `MODEL_LOCAL_ONLY` is enabled: every raw id in the tier's chain (or the scorer's single id) is
  classified, and the first non-local id throws a clear, actionable `Error` naming the tier (or
  `scorer`) and the offending id.
- Because `codeModelConfig`/`reviewModelConfig`/`analysisModelConfig`/`scorerModel` are computed
  eagerly at module load against `process.env`, setting `MODEL_LOCAL_ONLY=1` in a real deployment's
  environment makes a non-compliant configuration **fail at process start** (import time) — a true
  boot-time guard, not just a lint the deployer has to remember to run.
- `scripts/smoke-local-only.ts` — a new script that sets `MODEL_LOCAL_ONLY=1` in-process and calls
  `resolveTierModel`/`resolveScorerModel` directly (not the eager module-level exports, so a single
  non-compliant tier doesn't abort the whole report) inside a per-tier `try/catch`, printing
  PASS/FAIL per tier + the scorer — runnable as a deployment-pipeline gate before shipping an image.
- `scripts/show-models.ts` gains a `MODEL_LOCAL_ONLY: on/off` banner line for visibility (no other
  change — a guard failure surfaces as the script's own crash with the thrown error's message,
  which is the confirmation mechanism the deploy contract already asks the deployer to read).

### Important Clarifications

- **This does not change what "local" means for `openai-compatible/*`** — that classification
  (task.101) is unconditional: any `openai-compatible/<id>` counts as local regardless of what
  `OPENAI_COMPATIBLE_BASE_URL` actually points at. syntact cannot verify the URL is really
  inside the deployer's cluster; the contract is "you told us this is your self-hosted endpoint via
  the dedicated prefix," same trust boundary as today.
- **`openmodel/*` and `openrouter/*` are always non-local**, even though they're not explicitly
  named as cloud in the originating audit — both are inherently hosted gateway services (OpenModel,
  OpenRouter), so `MODEL_LOCAL_ONLY` must reject them too, not just the native `google/anthropic/openai`
  prefixes.
- **The committed defaults themselves are not locally-routable.** `MODEL_LOCAL_ONLY=1` with *no*
  other overrides throws for every tier (`deepseek/*` cloud primary, `google/*` cloud fallback) — this
  is intentional: flipping the flag alone must never silently "pass" a deployment that hasn't
  actually been pointed at local models.

---

## 4. Scope

### In Scope

✅ **Fallback override seam**: `MODEL_TIER_{CODE,REVIEW,ANALYSIS}_FALLBACK` in `resolveTierModel` +
`rawTierIdChain`, kept in lockstep.
✅ **`MODEL_LOCAL_ONLY` guard**: applied in `resolveTierModel` (all three tiers) and
`resolveScorerModel`, covering both primary and fallback entries of every chain.
✅ **Deploy-time documentation**: a "Fully local / air-gapped deployment" section in
`docs/deployment/model-provider-contract.md`, plus env-surface table rows for the two new vars.
✅ **`.env.example`** additions for both new seams, matching the file's existing heavily-annotated
style.
✅ **`scripts/smoke-local-only.ts`** (Task B, folded in as a small deliverable) — a deployment-gate
script mirroring `scripts/smoke-openai-compatible.ts`.
✅ **`scripts/show-models.ts`** — a one-line `MODEL_LOCAL_ONLY` status banner.
✅ **Unit tests** in `model-config.spec.ts` covering both seams and the backward-compatibility
regression guard.
✅ **`CHANGELOG.md`** `[Unreleased]` entry.

### Out of Scope

❌ **The `openai-compatible/*` mapper itself** (`viaOpenAiCompatible`) — task.101 already delivers
this; not touched here.
❌ **Removing or weakening the committed `google/*` default fallback** for deployers who have not
opted into `MODEL_LOCAL_ONLY` — hard backward-compatibility requirement.
❌ **A `GOOGLE_BASE_URL` reroute seam** — out of scope; `MODEL_LOCAL_ONLY` solves the actual problem
(never call Google) without needing to make Google itself reroutable.
❌ **Multi-entry fallback chains** (more than one fallback per tier) — `TIER_DEFAULTS` today is
always `[primary, fallback]`; the override seam replaces the single existing fallback entry, not a
list.
❌ **A CI/CD pipeline integration for `smoke-local-only.ts`** — the script is delivered as a
runnable gate; wiring it into a specific deployment pipeline (e.g. a downstream Rebirth CI job) is
that pipeline's own concern, not this task's.

---

## 5. Breaking Changes

None — both seams are additive and opt-in. `MODEL_TIER_*_FALLBACK` unset ⇒ byte-identical fallback
resolution to today (regression-tested in Phase 1). `MODEL_LOCAL_ONLY` unset or any value other than
the literal `'1'` ⇒ the guard function is never invoked; `resolveTierModel`/`resolveScorerModel`
behave exactly as before (regression-tested in Phase 1). No existing exported symbol's signature
changes.

---

## 6. Implementation Plan

> Detailed implementation guide: [task.116.plan.model-tier-fallback-local-only-guard.md](task.116.plan.model-tier-fallback-local-only-guard.md)

### Phase 1: Core resolver — fallback override seam + `MODEL_LOCAL_ONLY` guard

**Risk Level**: Medium (touches `resolveTierModel`/`resolveScorerModel`, the model-resolution seam
every pipeline agent depends on — regression risk is mitigated by the existing exhaustive spec suite
plus new regression-guard tests, but any resolver bug here is high-blast-radius).

**Files**:
- `src/mastra/agents/model-config.ts`
- `src/mastra/agents/model-config.spec.ts`

**Changes**:
- [x] Add `TIER_FALLBACK_ENV_VAR` map and apply it in `resolveTierModel` (replace `chain[1]`,
      retain `defaults[1].maxRetries`), mirroring the existing primary-override branch.
- [x] Apply the same fallback-override logic in `rawTierIdChain` so `modelTierIds()` attribution
      never drifts from what `resolveTierModel` actually resolved.
- [x] Add `MODEL_LOCAL_ONLY_ENV_VAR`, `isLocalOnlyEnabled(env)`, and a pure
      `isLocallyRoutable(rawId, env)` classifier (openai-compatible → local; deepseek with
      `DEEPSEEK_BASE_URL` set → local; everything else → not local).
- [x] Wire the guard into `resolveTierModel` (check the tier's full raw chain — primary +
      fallback, post-override) and `resolveScorerModel` (check the single raw scorer id).
- [x] Add spec cases: fallback-override replaces only the fallback (primary untouched); primary +
      fallback overrides compose independently; `MODEL_LOCAL_ONLY` throws on a cloud primary; throws
      on a cloud fallback (local primary, committed-default fallback); throws with no overrides at
      all (committed defaults are never local); passes clean when every tier + the scorer is fully
      local; deepseek/* + `DEEPSEEK_BASE_URL` counts as local; deepseek/* without it does not; unset
      / non-`'1'` `MODEL_LOCAL_ONLY` is a no-op (full regression pass against the existing suite).

**Dependencies**: None — first phase.

---

### Phase 2: Deploy-time documentation

**Risk Level**: Low (docs + env-template only).

**Files**:
- `docs/deployment/model-provider-contract.md`
- `.env.example`
- `CHANGELOG.md`

**Changes**:
- [x] Add `MODEL_TIER_*_FALLBACK` and `MODEL_LOCAL_ONLY` rows to the model-provider-contract's §2
      env-surface table.
- [x] Add a new "Fully local / air-gapped deployment" section walking through: set
      `OPENAI_COMPATIBLE_BASE_URL`, set `MODEL_TIER_*`, set `MODEL_TIER_*_FALLBACK` (or explicitly
      accept no failover by leaving it unset and documenting the risk), set `MODEL_LOCAL_ONLY=1`,
      run `npm run models:show` to confirm no cloud id resolves anywhere, run
      `npm run models:smoke-local-only` as the pipeline-gate check.
- [x] Add the two new vars to `.env.example` in the existing `MODEL_TIER_*` block, following its
      annotation density and style (see the block at `.env.example:79-94`).
- [x] Add a `CHANGELOG.md` `[Unreleased]` → `### Added` entry per Keep-a-Changelog convention,
      matching the task.113 entry's style immediately above it.

**Dependencies**: Depends on Phase 1 (documents the shipped seam names/behavior).

---

### Phase 3: Local-only smoke script + `models:show` visibility

**Risk Level**: Low (new opt-in script + one banner line in an existing script; no change to any
resolver behavior).

**Files**:
- `scripts/smoke-local-only.ts` (new)
- `scripts/show-models.ts`
- `package.json`

**Changes**:
- [x] Create `scripts/smoke-local-only.ts`: force `process.env.MODEL_LOCAL_ONLY = '1'`, call
      `resolveTierModel('code'|'review'|'analysis', process.env)` and `resolveScorerModel` each
      inside its own `try/catch` (not the eager module-level exports — one non-compliant tier must
      not abort the report), print a PASS/FAIL line per tier + scorer, and exit non-zero if any
      failed (deployment-pipeline-gate-shaped exit code). **Implementation discovery**: the
      eager module-level exports (`codeModelConfig` etc.) evaluate at import time using the ambient
      `process.env` — if `MODEL_LOCAL_ONLY=1` is already set in the shell/`.env` *before* this
      script runs, importing `model-config.ts` throws before the script's own per-tier try/catch
      ever executes, defeating the whole point. Fixed by setting `process.env.MODEL_LOCAL_ONLY =
      '1'` only *after* the import line (so eager exports evaluate guard-free), documented inline
      with a comment, and the deploy contract's §10 walkthrough was reordered so
      `models:smoke-local-only` runs *before* `export MODEL_LOCAL_ONLY=1` in the real shell, not
      after. Verified live: partial config → `models:show` crashes with the guard's error (as
      intended, fail-fast), `smoke-local-only` prints a clean per-tier `❌`/`✅` report + exit 1
      instead of crashing; fully-local config → both pass clean, exit 0.
- [x] Add a `models:smoke-local-only` script to `package.json`, matching the
      `models:smoke-openai-compatible` entry's `node --env-file-if-exists=.env
      --experimental-strip-types` invocation shape.
- [x] Add a `MODEL_LOCAL_ONLY: on/off` banner line to `scripts/show-models.ts`'s existing gateway
      status banner block.

**Dependencies**: Depends on Phase 1 (`resolveTierModel`/`resolveScorerModel` must already throw
correctly under `MODEL_LOCAL_ONLY` for the smoke script to have anything meaningful to catch).

---

## 7. Files Summary

### Files to Modify (Core Implementation)

1. ✅ `src/mastra/agents/model-config.ts` - fallback override seam + `MODEL_LOCAL_ONLY` guard on
   `resolveTierModel`, `rawTierIdChain`, `resolveScorerModel`.
2. ✅ `scripts/show-models.ts` - `MODEL_LOCAL_ONLY` status banner line.

### Files to Modify (Tests)

3. ✅ `src/mastra/agents/model-config.spec.ts` - fallback-override cases, `MODEL_LOCAL_ONLY`
   throw/pass cases (primary, fallback, no-override, deepseek self-hosted exception), regression
   no-op case, scorer-model guard cases.

### Files to Create (New Script)

4. ✅ `scripts/smoke-local-only.ts` - per-tier + scorer local-only compliance report, deployment-gate
   shaped (non-zero exit on any failure).

### Files to Modify (Dependencies / Wiring)

5. ✅ `package.json` - new `models:smoke-local-only` npm script.

### Files to Modify (Documentation)

6. ✅ `docs/deployment/model-provider-contract.md` - env-surface table rows + "Fully local /
   air-gapped deployment" section.
7. ✅ `.env.example` - `MODEL_TIER_*_FALLBACK` / `MODEL_LOCAL_ONLY` annotated entries.
8. ✅ `CHANGELOG.md` - `[Unreleased]` entry.

### Files to Delete

None.

---

## 8. Testing Strategy

### Unit Tests

**Scope**: Pure-function coverage of `resolveTierModel`, `rawTierIdChain` (via `modelTierIds`),
and `resolveScorerModel` under the two new env seams — no network, no `@mastra/core` runtime import
(spec must keep loading under `node --experimental-strip-types`, per
[[test-runner-strip-types-constraints]]).

**Actions**:
- [x] Fallback override replaces `chain[1]` only, primary (`chain[0]`) untouched — mirror the
      existing `'replaces the primary model only and retains the committed fallback'` test shape.
- [x] Primary override + fallback override compose independently on the same tier.
- [x] `MODEL_LOCAL_ONLY=1` throws when a tier's primary is a cloud id.
- [x] `MODEL_LOCAL_ONLY=1` throws when a tier's primary is local (`openai-compatible/*`) but the
      fallback is still the committed `google/*` default.
- [x] `MODEL_LOCAL_ONLY=1` with no `MODEL_TIER_*` overrides at all throws for every tier (committed
      defaults are never local).
- [x] `MODEL_LOCAL_ONLY=1` passes clean (no throw) when every tier's primary AND fallback are
      `openai-compatible/*`.
- [x] `deepseek/*` with `DEEPSEEK_BASE_URL` set counts as locally-routable under the guard.
- [x] `deepseek/*` without `DEEPSEEK_BASE_URL` does NOT count as locally-routable (cloud
      `api.deepseek.com` default) and throws.
- [x] `openmodel/*` and `openrouter/*` ids both throw under `MODEL_LOCAL_ONLY=1` even with their
      respective gateway keys set.
- [x] Unset / `'0'` / `'true'` (not the literal `'1'`) `MODEL_LOCAL_ONLY` is a no-op — full existing
      test suite continues to pass unmodified (regression guard).
- [x] `resolveScorerModel` throws under `MODEL_LOCAL_ONLY=1` with the committed default
      (`google/gemini-2.5-flash`) and passes with `SCORER_MODEL=openai-compatible/*`.
- [x] `modelTierIds()` reflects a fallback override in its `fallbacks` array (attribution stays in
      lockstep with `resolveTierModel`).

**Command**: `npm test` (or the repo's `node --experimental-strip-types --test` invocation for this
spec file specifically).

**Target**: Every new branch in the guard + fallback-override logic has at least one direct test;
no reduction in existing coverage.

---

### Integration Tests

**Scope**: End-to-end confirmation that the new script and doc walkthrough actually work against a
real (or stand-in) `openai-compatible/*` endpoint.

**Actions**:
- [x] Run `npm run models:show` with `MODEL_LOCAL_ONLY` unset — output unchanged from before this
      task (byte-identical banner + tier lines aside from the new status line). Verified live
      against the repo's real `.env` (openrouter-routed tiers) — new `MODEL_LOCAL_ONLY: off` line
      only, rest identical.
- [x] Run `npm run models:show` with `MODEL_TIER_*` + `MODEL_TIER_*_FALLBACK` all set to
      `openai-compatible/*` ids and `MODEL_LOCAL_ONLY=1` — process starts cleanly, banner shows
      `MODEL_LOCAL_ONLY: on`, every tier shows the `[via OpenAI-compatible]` marker. Verified live.
- [x] Run `npm run models:show` with `MODEL_LOCAL_ONLY=1` and only `MODEL_TIER_CODE` set (fallback
      left at committed default) — process crashes with the new guard's clear error naming the
      `code` tier's fallback. Verified live: threw
      `MODEL_LOCAL_ONLY is set but tier "code" resolves to non-local model "google/gemini-2.5-flash"`.
- [x] Run `npm run models:smoke-local-only` against the same two configurations — PASS report for
      the fully-local config, a per-tier FAIL line (not a crash) for the partially-local one, correct
      exit code in both cases. Verified live: exit 0 (all ✅) vs. exit 1 (4× ❌, one per tier +
      scorer, no crash).

---

### Contract Tests

**Scope**: Ensure the existing exported API surface stays stable for consumers of `model-config.ts`
outside this task (every pipeline agent import).

**Actions**:
- [x] Verify `resolveTierModel`, `resolveScorerModel`, `modelTierIds`, and all `via*` mapper
      function signatures are unchanged (only new exports added: `TIER_FALLBACK_ENV_VAR`,
      `MODEL_LOCAL_ONLY_ENV_VAR`, and the new pure helpers). Confirmed: no existing signature
      touched, `TIER_FALLBACK_ENV_VAR` stays internal (not exported, mirrors `TIER_ENV_VAR`).
- [x] Verify `codeModelConfig`/`reviewModelConfig`/`analysisModelConfig`/`scorerModel` (the eager
      module-level exports every agent imports) resolve identically to before this task when
      `MODEL_LOCAL_ONLY` is unset in the test/CI environment. Confirmed by the pre-existing
      `'provider-neutrality: the committed default resolution is byte-identical'` test still
      passing unmodified, plus the full 1815/1815 suite green.

---

### Performance Tests

Not applicable — this is a pure config-resolution change with no hot-path or runtime-loop impact;
the guard runs once at module load / resolve time, not per-request.

---

### Consumer Tests

**Scope**: Confirm no pipeline agent that imports `codeModelConfig`/`reviewModelConfig`/
`analysisModelConfig`/`scorerModel` is affected by the change when `MODEL_LOCAL_ONLY` is unset.

**Actions**:
- [x] Run the existing zero-token / mocked file-e2e suite (keyless CI path) unmodified — confirms
      module load never throws in the default (unset `MODEL_LOCAL_ONLY`) keyless environment.
      Confirmed via the full `npm test` run (1815/1815 pass, 0 fail).

**Command**: `npm test`

---

## 9. Success Criteria

### Functional

- [x] `MODEL_TIER_{CODE,REVIEW,ANALYSIS}_FALLBACK` overrides the tier's fallback model id only,
      leaving the primary (default or overridden) untouched.
- [x] `MODEL_LOCAL_ONLY=1` causes `resolveTierModel`/`resolveScorerModel` to throw a clear,
      actionable error identifying the offending tier (or scorer) and model id whenever any resolved
      entry — primary or fallback — is not locally-routable.
- [x] `MODEL_LOCAL_ONLY=1` passes cleanly (no throw, no behavior change to the resolved chain) when
      every tier's primary and fallback, and the scorer, are `openai-compatible/*` (or `deepseek/*`
      with `DEEPSEEK_BASE_URL` set).
- [x] Unset / non-`'1'` `MODEL_LOCAL_ONLY` produces byte-identical resolution to the pre-task
      behavior for every existing test case.
- [x] `npm run models:show` and the new `npm run models:smoke-local-only` both surface the guard's
      pass/fail state without requiring a source read to interpret.

### Performance

Not applicable to this task's scope (pure config resolution; no benchmarkable hot path).

- [x] No measurable startup-time regression from the added guard logic (a handful of string-prefix
      checks per tier at module load).

### Code Quality

- [x] All new/changed code in `model-config.ts` stays free of `@mastra/core` *runtime* imports
      (type-only imports preserved) so the module and its spec keep loading under
      `node --experimental-strip-types`.
- [x] `npm run lint` / `npm run typecheck` / `npm run format:check` pass on all changed files.
- [x] Test coverage for the new guard + fallback-override branches matches the existing file's
      per-branch coverage density (every new conditional has at least one direct assertion).

### Migration

- [x] `CHANGELOG.md` `[Unreleased]` entry documents both new env vars and the guard's behavior.
- [x] `docs/deployment/model-provider-contract.md` documents both seams and a full "fully local /
      air-gapped deployment" walkthrough a downstream deployer can follow without reading the source.
- [x] `.env.example` documents both new vars in the existing annotated style, including the
      deepseek-self-hosted exception for `MODEL_LOCAL_ONLY`.
- [x] No consumer (pipeline agent) code changes required — the change is additive and opt-in.

---

## 10. Risk Assessment

### High Risk Areas

None identified. The change is additive/opt-in to the model-resolution seam rather than a rewrite
of it, and the seam already carries an exhaustive spec suite (task.75/task.101-era tests) that any
regression would trip.

### Medium Risk Areas

**1. Guard placement inside the eagerly-evaluated module-level exports**

- **Risk**: `codeModelConfig`/`reviewModelConfig`/`analysisModelConfig`/`scorerModel` are computed
  at module import time against `process.env`. If `MODEL_LOCAL_ONLY=1` is set in an environment the
  task author didn't anticipate (e.g. a CI job that imports `model-config.ts` transitively for an
  unrelated reason, with `MODEL_LOCAL_ONLY=1` set globally but no local model configured), the
  **entire module fails to load**, taking down anything that imports it — not just the offending
  tier.
- **Probability**: Low (the flag is new and off-by-default; no existing CI job sets it).
- **Impact**: Major if it does happen (import-time crash, not a graceful degradation).
- **Mitigation**: Document clearly (in both the CHANGELOG and the deploy contract) that
  `MODEL_LOCAL_ONLY` is an intentional fail-fast boot guard, not a soft warning — this is the
  explicit design goal (requirement 2 of the originating audit), not an accident. The new
  `scripts/smoke-local-only.ts` gives deployers a way to validate the flag *before* setting it in a
  real boot environment, specifically to avoid hitting this at deploy time.
- **Rollback**: Unset `MODEL_LOCAL_ONLY` (or set it to anything other than `'1'`) — the module loads
  exactly as before.

**2. `rawTierIdChain` / `resolveTierModel` override logic drifting out of lockstep**

- **Risk**: The fallback-override branch must be added identically to both functions (one feeds
  `RunReport` attribution via `modelTierIds()`, the other feeds actual model resolution). A copy-paste
  divergence here would make `modelTierIds()` report a fallback that isn't what actually resolved —
  a silent observability bug, not a functional one, but one that would undermine trust in run
  attribution.
- **Probability**: Low — both functions are short and co-located; a shared test asserting
  `modelTierIds().fallbacks` matches `resolveTierModel()`'s raw fallback id under the same env
  closes this directly.
- **Impact**: Minor (observability drift only; does not affect actual model calls).
- **Mitigation**: The Testing Strategy explicitly includes an attribution-lockstep test
  (`modelTierIds()` reflects a fallback override).
- **Rollback**: Revert the `rawTierIdChain` change only; `resolveTierModel` is independent.

### Low Risk Areas

**1. `scripts/show-models.ts` banner line**

- **Risk**: Cosmetic-only change (one new console.log line); no risk to resolution behavior.
- **Mitigation**: None needed beyond the existing manual verification step in Phase 3.

**2. `.env.example` / contract-doc drift from the shipped implementation**

- **Risk**: Documentation describes behavior slightly differently from what ships (e.g. wrong env
  var name).
- **Mitigation**: Phase 2 is sequenced after Phase 1 lands, so docs are written against the actual
  shipped export names, not a plan-stage guess.

---

## 11. Rollback Plan

### Immediate Rollback (< 1 hour)

**Triggers**:
- A deployer reports `MODEL_LOCAL_ONLY` throwing unexpectedly in an environment that was not
  intentionally opting into local-only enforcement.
- The fallback-override seam produces an incorrect chain for any existing `MODEL_TIER_*` (primary)
  configuration — a regression in previously-working behavior.

**Steps**:
1. Revert the `model-config.ts` / `model-config.spec.ts` commit(s) for this task (the change is
   additive, so a clean revert is possible without touching unrelated code).
2. Confirm `npm run models:show` and the full test suite return to pre-task output.
3. Leave the documentation changes (Phase 2) in place only if they still describe *reality* after
   the revert — otherwise revert those too, in the same rollback commit.

**Verification**: `npm test` green; `npm run models:show` output matches the pre-task baseline for
every tier with no env overrides set.

---

### Partial Rollback (1-2 hours)

**When to Use**: One of the two seams (fallback override vs. `MODEL_LOCAL_ONLY` guard) is
problematic but the other is working correctly — they are independent code paths within
`resolveTierModel`/`resolveScorerModel`.

**Steps**:
1. Revert only the guard-wiring lines (the `isLocalOnlyEnabled` check + its call sites) while
   keeping the `TIER_FALLBACK_ENV_VAR` override logic, or vice versa.
2. Re-run the full spec file to confirm the remaining seam's tests still pass in isolation.

---

### Forward Fix (< 4 hours)

**When to Use**: The guard's error message is unclear, or `isLocallyRoutable`'s classification is
wrong for a prefix not covered by the originating audit (e.g. a future new gateway prefix added
after this task ships).

**Approach**: Fix `isLocallyRoutable` or the error-message template directly; both are small, pure,
independently-testable functions — no need to revert the seam itself for a classification tweak.

---

### Rollback Triggers

**Critical (Immediate Rollback)**:
- Any existing deployment (not opting into `MODEL_LOCAL_ONLY`) sees a behavior change in its
  resolved model chain.
- `MODEL_LOCAL_ONLY` guard logic has a false positive that would block a genuinely fully-local
  deployment (e.g. misclassifying a valid `openai-compatible/*` id).

**Non-Critical (Forward Fix)**:
- Error message wording is unclear but the guard's pass/fail logic is correct.
- `scripts/smoke-local-only.ts` output formatting could be improved.
- A newly-added future gateway prefix isn't yet classified by `isLocallyRoutable` (defaults to
  "not local," which is the safe failure direction).

---

## Progress Tracking

### Phase 1: Core resolver — fallback override seam + `MODEL_LOCAL_ONLY` guard
- [x] `TIER_FALLBACK_ENV_VAR` + `resolveTierModel` fallback-override branch
- [x] `rawTierIdChain` fallback-override branch (attribution lockstep)
- [x] `MODEL_LOCAL_ONLY_ENV_VAR` + `isLocalOnlyEnabled` + `isLocallyRoutable`
- [x] Guard wired into `resolveTierModel` and `resolveScorerModel`
- [x] Full spec coverage (fallback override, guard throw/pass cases, regression no-op) — 71/71 tests pass

### Phase 2: Deploy-time documentation
- [x] `model-provider-contract.md` env-surface table + air-gapped deployment section
- [x] `.env.example` entries
- [x] `CHANGELOG.md` `[Unreleased]` entry

### Phase 3: Local-only smoke script + `models:show` visibility
- [x] `scripts/smoke-local-only.ts`
- [x] `package.json` `models:smoke-local-only` script
- [x] `scripts/show-models.ts` banner line

---

## QA Testing Results

**QA Status**: PASS
**QA Engineer**: QA Engineer
**Testing Date**: 2026-07-15 (cycle 1 CONCERNS → cycle 2 PASS after qa-fix)
**Quality Score**: 100/100
**Gate Decision**: PASS

### QA Report
- **Full Report**: [task.116.qa.1.model-tier-fallback-local-only-guard.md](./task.116.qa.1.model-tier-fallback-local-only-guard.md)
- **Gate File**: [task.116.gate.1.model-tier-fallback-local-only-guard.yml](./task.116.gate.1.model-tier-fallback-local-only-guard.yml)

### Test Coverage Summary
- **Tests Executed**: 1815 (71 in `model-config.spec.ts`, 14 new)
- **Phases Verified**: 3/3
- **Critical Issues**: 0 HIGH, 0 MEDIUM (1 found and fixed — see Key Findings)
- **NFR Status**: Security: PASS, Performance: PASS, Reliability: PASS, Maintainability: PASS

### Key Findings
Cycle 1 found one medium-severity code-review finding (CR-1 / `task.116.bug.1`):
`scripts/smoke-local-only.ts` crashed instead of reporting cleanly if `MODEL_LOCAL_ONLY` was
already ambient at invocation. Fixed via `qa-fix` (dynamic import after explicitly clearing the
env var) and independently re-verified in cycle 2 with zero new findings. Core resolver/guard
logic (Phase 1) had zero issues across both cycles.

---

## References

- **Related Task**: `docs/tasks/task.101.local-vllm-model-protocol-fit/` (delivered the
  `openai-compatible/*` seam this task builds the local-only guard on top of).
- **Related Task**: `docs/tasks/task.103.runtime-containerization-secrets-contract/`,
  `docs/tasks/task.104.runtime-dependency-contract-state-mcp/`,
  `docs/tasks/task.105.in-run-cost-controls-metric-contract/` (sibling deploy-contract tasks for the
  same infrastructure-agnostic Kubernetes/Hetzner deployment target).
- **Related Documentation**: `docs/deployment/model-provider-contract.md` (the contract this task
  extends).

---

## Notes

### Important Reminders

- The `deepseek/*` + `DEEPSEEK_BASE_URL` local-routability exception exists because DeepSeek's
  provider config is OpenAI-`/chat/completions`-compatible (`viaDeepSeek`) and therefore *can* point
  at a self-hosted DeepSeek-compatible endpoint — the classifier must check the actual env override,
  not just the prefix, to avoid either over- or under-classifying it.
- `openmodel/*` and `openrouter/*` were not explicitly named as "cloud" in the originating audit but
  are both hosted gateway services with no self-host option in this codebase today — they must be
  treated as non-local by `isLocallyRoutable`, or the guard has a hole a deployer could walk through
  unknowingly.
- Do not add a `GOOGLE_BASE_URL` reroute seam as part of this task — it was explicitly named as out
  of scope by the originating audit; `MODEL_LOCAL_ONLY` solves the actual "never call Google" problem
  without needing Google itself to be reroutable.

### Known Issues

**Open** (Non-blocking, pre-existing):
- ⚠️ `docs/deployment/model-provider-contract.md` currently has no local-only guarantee — this is
  the gap this task closes, tracked here only for completeness.

### Future Improvements

- If a future gateway prefix is added (a fourth `via*` mapper), `isLocallyRoutable` needs a
  corresponding classification branch — flagged in the Rollback Plan's non-critical triggers as the
  safe-by-default failure mode (unclassified ⇒ not local ⇒ guard fires) rather than a blocking gap.
- `scripts/smoke-local-only.ts` could later be extended to also smoke-test a live round-trip per
  tier (mirroring `smoke-openai-compatible.ts`'s live check) rather than just structural resolution
  — out of scope here since the originating audit scoped Task B as a structural pass/fail report.

---

## Definition of Done - PASSED ✅

**Status:** ACCEPTED

### QA Report Summary

**QA Report**: `task.116.qa.1.model-tier-fallback-local-only-guard.md`
**Gate File**: `task.116.gate.1.model-tier-fallback-local-only-guard.yml`
**Gate Status**: ✅ PASS (2 QA cycles — CONCERNS → fix CR-1 → PASS)
**Quality Score**: 100/100

All Definition of Done criteria have been verified:

✅ **Success Criteria**: All 13 criteria met (Functional, Performance N/A, Code Quality, Migration)
✅ **PR Review & Tests**: PR #445, no external reviewer (solo-authored autonomous pipeline, no
CHANGES_REQUESTED), full suite 1815/1815 pass at every commit
✅ **Documentation**: CHANGELOG.md, `docs/deployment/model-provider-contract.md` §10, `.env.example`
all updated
✅ **Security Review**: ✅ PASS — no secrets, no security TODOs, no new dependencies
✅ **Compliance Review**: N/A — pure internal infra config, no data/UI/payment/health surface

**Detailed Verification Log:** See
[`task.116.dod.1.model-tier-fallback-local-only-guard.md`](./task.116.dod.1.model-tier-fallback-local-only-guard.md)
for complete verification evidence and timestamps.

**Task marked as ACCEPTED on:** 2026-07-15

---

**Status:** Accepted

**Next Steps**:
1. Implement according to the Implementation Plan (Phase 1 → 2 → 3).
2. Mark checkboxes as completed.
3. Hand off to QA when complete.
4. QA will create:
   - QA Report: `task.116.qa.1.model-tier-fallback-local-only-guard.md`
   - Bug Reports (if needed): `task.116.bug.[N].model-tier-fallback-local-only-guard.md`
   - Quality Gate: `task.116.gate.1.model-tier-fallback-local-only-guard.yml` (co-located in task
     directory)
