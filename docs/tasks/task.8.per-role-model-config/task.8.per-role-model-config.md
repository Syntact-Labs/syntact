---
id: task.8
title: "Per-role, env-overridable model configuration"
type: task
category: infrastructure
priority: Medium
status: accepted
created: 2026-06-13
updated: 2026-06-17
completed_date: 2026-06-17
pr_number: 198
assignee: unassigned
estimated_effort_hours: 5
risk_level: medium
epic: null
github_issue: 159
source-plan: "docs/development/pipeline-review-remediation-plan.md (task.8, Phase 4)"
---

# Task 8: Per-role, env-overridable model configuration

**GitHub Issue**: [#159](https://github.com/Gamaroff/syntact/issues/159)

**Review**: ✅ All critical + important recommendations from `task.8.review.1.consumer-inventory.md` implemented 2026-06-17 (consumer inventory corrected 14 → 20; `loop-audit` path fixed; 6 `develop-task` agents added; docs scope expanded to README + `.env.example` + `AGENTS.md`).

> Detailed implementation guide: [task.8.plan.per-role-model-config.md](task.8.plan.per-role-model-config.md)
>
> Source: [pipeline-review-remediation-plan.md](../../development/pipeline-review-remediation-plan.md) — Phase 4, **task.8** (fixes **F8-models**). Grounded in finding set F1–F11.

## 1. Overview

**One-sentence description:** Replace the single shared `agentModelConfig` flash chain in `src/mastra/agents/model-config.ts` with three per-role model tiers (`code` / `review` / `analysis`), each independently overridable via environment variables, so that code-writing agents can run on a stronger reasoning model while the cheap analysis nodes stay on flash — and any stage can be A/B-tested without a code change.

**Scope:** A centralised refactor of one config module plus a one-line tier re-point in each of the **20** agent consumers across both pipelines — 12 `develop-story` agents, 6 `develop-task` agents, `loop-audit` (under `pipeline/loops/`), and the reference `weatherAgent`. The tier→model defaults are chosen here; the env-override seam (`MODEL_TIER_CODE`, `MODEL_TIER_REVIEW`, `MODEL_TIER_ANALYSIS`) lets deployers change models per stage without touching source. The per-model fallback-chain + p-retry pattern (FR7) is preserved within every tier.

**Key deliverables:**
1. `model-config.ts` exports three `ModelWithRetries[]` chains — `codeModelConfig`, `reviewModelConfig`, `analysisModelConfig` — built by a pure, env-aware resolver helper.
2. A pure `resolveTierModel(tier, env)` helper (+ co-located `model-config.spec.ts`) that maps a tier name and `process.env` to its chain, honouring `MODEL_TIER_*` overrides and falling back to the committed default.
3. Every agent re-pointed from `agentModelConfig` to its tier chain; the stale "three develop-story agents" comment corrected to reflect the real topology — **20 consumers** across `develop-story` (12), `develop-task` (6), `pipeline/loops` (1), and the reference `weatherAgent`, mapped to 3 tiers.
4. README/AGENTS env documentation for the three override variables.

**Expected outcome:** `developAgent`/`qaFixAgent` default to `google/gemini-2.5-pro` (flash fallback); `review` and `analysis` tiers keep the current flash chain; all three are env-overridable. Pipeline behaviour is otherwise unchanged (ADR 0001 invariants hold; structuring pass untouched), and the full spec + harness suite stays green.

## 2. Motivation

**Current problems:**
1. **One flash chain for everything.** All 20 consumers across both pipelines — including the **four** that *write source code* (`developAgent`, `qaFixAgent`, `developTaskAgent`, `qaFixTaskAgent`) — share `agentModelConfig = [gemini-2.5-flash → gemini-3.5-flash]` (`model-config.ts:22-25`). The hardest reasoning task in the pipeline (writing correct code edits) runs on the same flash tier as a tracker-poll classifier. (Finding **F8-models**.)
2. **No per-stage tuning without a code change.** To trial a stronger model on the code-writing agents you must edit source and redeploy; there is no env seam. This blocks cheap A/B evaluation (which task.9's scorers/evals would measure).
3. **Stale documentation.** The module header still says "all functional agents (`weatherAgent` + the three develop-story agents)" — there are now **20 consumers across two pipelines** (12 `develop-story`, 6 `develop-task`, `loop-audit`, `weatherAgent`). The comment misrepresents the blast radius of a model change. (Finding **F8-comment** was the *comment-only* slice fixed under task.4; this task fixes the underlying single-tier *design*.)

**Benefits of the solution:**
1. **Right model for the job** — stronger reasoning where source is written, flash where the work is classification/summarisation; better code-edit quality without paying pro-tier cost on every node.
2. **Per-stage A/B without redeploys** — `MODEL_TIER_CODE=...` etc. swap a tier's model at deploy time; pairs directly with task.9 (evals measure the swap).
3. **Centralised, auditable** — one module owns the tier→model mapping; all 20 agents reference a named tier, so the blast radius of any model change is explicit and one-line per agent.
4. **FR7 preserved per tier** — each tier keeps a fallback chain with tuned p-retry, so the availability story (primary retry-exhaustion → different-generation failover) is unchanged.

## 3. Technical Background

### Current architecture (verified 2026-06-13)

`src/mastra/agents/model-config.ts` exports a single chain consumed by every agent:

```ts
export const agentModelConfig: ModelWithRetries[] = [
  { model: 'google/gemini-2.5-flash', maxRetries: 4 },
  { model: 'google/gemini-3.5-flash', maxRetries: 4 },
];
export const structuredOutputModel = 'google/gemini-3.5-flash'; // single-model structuring pass
```

Each agent does `import { agentModelConfig } from '<rel>/model-config'` and sets `model: agentModelConfig`. **20 consumers in total** (verified 2026-06-17 via `grep -rl "agentModelConfig" src/`), spanning four locations: `src/mastra/agents/develop-story/` (12), `src/mastra/pipelines/develop-task/agents/` (6), `src/mastra/pipeline/loops/` (1, `loop-audit`), and `src/mastra/agents/` (the reference `weatherAgent`):

| Consumer | Location | Proposed tier |
| --- | --- | --- |
| `develop-agent.ts` (writes source) | `agents/develop-story/` | **code** |
| `qa-fix-agent.ts` (writes source / codemods) | `agents/develop-story/` | **code** |
| `review-agent.ts` | `agents/develop-story/` | **review** |
| `qa-story-agent.ts` | `agents/develop-story/` | **review** |
| `finalise-agent.ts` | `agents/develop-story/` | **review** |
| `commit-agent.ts` | `agents/develop-story/` | analysis |
| `surface-map-agent.ts` | `agents/develop-story/` | analysis |
| `test-triage-agent.ts` | `agents/develop-story/` | analysis |
| `traceability-mapper-agent.ts` | `agents/develop-story/` | analysis |
| `tracker-poll-agent.ts` | `agents/develop-story/` | analysis |
| `resume-detector-agent.ts` | `agents/develop-story/` | analysis |
| `pr-body-summariser-agent.ts` | `agents/develop-story/` | analysis |
| `loop-audit-agent.ts` | `pipeline/loops/` | analysis |
| `develop-task-agent.ts` (writes source) | `pipelines/develop-task/agents/` | **code** |
| `qa-fix-task-agent.ts` (writes source / codemods) | `pipelines/develop-task/agents/` | **code** |
| `review-task-agent.ts` | `pipelines/develop-task/agents/` | **review** |
| `qa-task-agent.ts` | `pipelines/develop-task/agents/` | **review** |
| `finalise-task-agent.ts` | `pipelines/develop-task/agents/` | **review** |
| `commit-task-agent.ts` | `pipelines/develop-task/agents/` | analysis |
| `weather-agent.ts` (reference, gated by `ENABLE_REFERENCE_AGENTS`) | `agents/` | analysis |

> ⚠️ **Mind the two pipelines and the import depths.** `develop-story` agents import `'../model-config'`; `develop-task` agents import `'../../../agents/model-config'`; `loop-audit` imports `'../../agents/model-config'`; `weatherAgent` imports `'./model-config'`. Removing `agentModelConfig` without re-pointing **all 20** breaks `tsc --noEmit`.

`structuredOutputModel` is a **single** `MastraModelConfig` (not a fallback array) used by `qaStoryAgent`/`qaFixAgent` for the per-call structuring pass — it is **out of scope** for tiering (it only formats already-reasoned JSON; flash is sufficient) and is left unchanged. (Verified: the `develop-task` pipeline agents do **not** import `structuredOutputModel` — only the two `develop-story` QA agents do — so this out-of-scope boundary is unaffected by the added consumers.)

### Target architecture (committed defaults — user-confirmed)

| Tier | Primary | Fallback | Agents |
| --- | --- | --- | --- |
| `code` | `google/gemini-2.5-pro` | `google/gemini-2.5-flash` | developAgent, qaFixAgent, developTaskAgent, qaFixTaskAgent (4) |
| `review` | `google/gemini-2.5-flash` | `google/gemini-3.5-flash` | reviewAgent, qaStoryAgent, finaliseAgent, reviewTaskAgent, qaTaskAgent, finaliseTaskAgent (6) |
| `analysis` | `google/gemini-2.5-flash` | `google/gemini-3.5-flash` | commit, surface-map, test-triage, traceability-mapper, tracker-poll, resume-detector, pr-body-summariser, loop-audit, commitTaskAgent + weatherAgent (10) |

Each tier is produced by a resolver that reads `MODEL_TIER_{CODE,REVIEW,ANALYSIS}` from `process.env`: when set, the override string becomes the tier's primary model (committed fallback retained); when unset, the committed default chain is used. The resolver is a pure function so it is unit-testable under `node --experimental-strip-types` (see [[test-runner-strip-types-constraints]]).

> **API verification gate:** before coding, confirm the current `@mastra/core` `ModelWithRetries` / `AgentConfig.model` / `StructuredOutputOptions.model` shapes via the `/mastra` skill + Context7 — do not work from memory. The version cited in `model-config.ts` is `@mastra/core` 1.38.0.

## 4. Scope

**In scope:**
- ✅ Splitting `agentModelConfig` into `codeModelConfig` / `reviewModelConfig` / `analysisModelConfig`.
- ✅ A pure env-aware tier resolver + its co-located spec.
- ✅ Re-pointing all 20 consumers (both pipelines + loop-audit + weatherAgent) to the correct tier chain.
- ✅ `MODEL_TIER_CODE` / `MODEL_TIER_REVIEW` / `MODEL_TIER_ANALYSIS` env overrides (primary-model override, committed fallback retained).
- ✅ Documenting the three env vars (README + AGENTS / `.env.example` if present).
- ✅ Correcting the stale module-header comment (13 agents / 3 tiers).

**Out of scope:**
- ❌ `structuredOutputModel` — stays a single flash model (structuring pass only).
- ❌ Scorers/evals to *measure* the model change — that is **task.9** (pairs with this task).
- ❌ Per-agent (sub-tier) model selection — tiers are the granularity; finer control is YAGNI until evals justify it.
- ❌ Changing the retry counts / p-retry backoff behaviour (preserved as-is per tier).
- ❌ Removing or re-gating `weatherAgent` (handled by task.4).

## 5. Breaking Changes

**None — internal configuration only.** No public API, schema, or workflow-state change.

- The exported symbol `agentModelConfig` is **removed** and replaced by three tier exports. This is an internal module surface (only the 20 agent files import it, all updated in this task), so there is no external consumer to migrate. Migration path for any stray importer: replace `agentModelConfig` with the appropriate tier export (`codeModelConfig` for source-writing agents, else `reviewModelConfig` / `analysisModelConfig`).
- Default runtime behaviour changes for the **four** source-writing agents only (`developAgent`, `qaFixAgent`, `developTaskAgent`, `qaFixTaskAgent` now default to `gemini-2.5-pro` primary). Operators wanting the old behaviour set `MODEL_TIER_CODE=google/gemini-2.5-flash` — a single override governs the code tier across **both** pipelines symmetrically. All other agents are byte-equivalent to today.

## 6. Implementation Plan

> Detailed implementation guide: [task.8.plan.per-role-model-config.md](task.8.plan.per-role-model-config.md)

**Phase 1 — Tier config + resolver (`model-config.ts`)** · Risk: Medium
- [x] Verify current Mastra model API via `/mastra` + Context7 before editing.
- [x] Add `type ModelTier = 'code' | 'review' | 'analysis'` and a `TIER_DEFAULTS` map of committed chains.
- [x] Add pure `resolveTierModel(tier, env)` → `ModelWithRetries[]` honouring `MODEL_TIER_*` overrides.
- [x] Export `codeModelConfig` / `reviewModelConfig` / `analysisModelConfig` built from the resolver against `process.env`.
- [x] Replace the stale "three develop-story agents" header comment with the accurate topology: 20 consumers across `develop-story` (12), `develop-task` (6), `pipeline/loops` (1), and the reference `weatherAgent`, mapped to 3 tiers.
- [x] Keep `structuredOutputModel` unchanged.

**Phase 2 — Resolver unit tests (`model-config.spec.ts`)** · Risk: Low
- [x] New co-located spec (type-strip-safe — pure helper only, no `@mastra/core` import) covering: default chains per tier; `MODEL_TIER_*` override replaces primary, retains fallback; unset/empty env → default; unknown tier rejected.

**Phase 3 — Re-point all 20 consumers to tiers** · Risk: Low
- [x] **code** (4): `develop-agent.ts`, `qa-fix-agent.ts`, `develop-task/agents/develop-task-agent.ts`, `develop-task/agents/qa-fix-task-agent.ts` → `codeModelConfig` (+ update the inline model comment).
- [x] **review** (6): `review-agent.ts`, `qa-story-agent.ts`, `finalise-agent.ts`, `develop-task/agents/review-task-agent.ts`, `develop-task/agents/qa-task-agent.ts`, `develop-task/agents/finalise-task-agent.ts` → `reviewModelConfig`.
- [x] **analysis** (10): the 7 `develop-story` analysis nodes (`commit`, `surface-map`, `test-triage`, `traceability-mapper`, `tracker-poll`, `resume-detector`, `pr-body-summariser`), `pipeline/loops/loop-audit-agent.ts`, `develop-task/agents/commit-task-agent.ts`, and `weather-agent.ts` → `analysisModelConfig`.
- [x] **Mind import depths**: `develop-story` uses `'../model-config'`; `develop-task` uses `'../../../agents/model-config'`; `loop-audit` uses `'../../agents/model-config'`; `weatherAgent` uses `'./model-config'`.
- [x] Verification grep after this phase: `grep -rn "agentModelConfig" src/` → **zero hits** (covers `agents/`, `pipelines/`, and `pipeline/loops/`).

**Phase 4 — Docs** · Risk: Low
- [x] Document `MODEL_TIER_CODE` / `MODEL_TIER_REVIEW` / `MODEL_TIER_ANALYSIS` in **all three** (all confirmed present): `README.md`, `.env.example`, `AGENTS.md`.

**Phase 5 — Verify** · Risk: Low
- [x] `tsc --noEmit` clean; full spec suite green; `grep -rn "agentModelConfig" src/` → zero hits; spot-run a develop-loop harness to confirm `developAgent` resolves to the `code` tier.

## 7. Files Summary

**Core implementation:**
1. ✅ `src/mastra/agents/model-config.ts` — tier defaults, env resolver, three tier exports, corrected comment.

**Tests:**
2. ✅ `src/mastra/agents/model-config.spec.ts` — **new**, pure resolver unit tests.

**Agent re-points — `develop-story` (one-line each):**
3. ✅ `src/mastra/agents/develop-story/develop-agent.ts` → `codeModelConfig`
4. ✅ `src/mastra/agents/develop-story/qa-fix-agent.ts` → `codeModelConfig`
5. ✅ `src/mastra/agents/develop-story/review-agent.ts` → `reviewModelConfig`
6. ✅ `src/mastra/agents/develop-story/qa-story-agent.ts` → `reviewModelConfig`
7. ✅ `src/mastra/agents/develop-story/finalise-agent.ts` → `reviewModelConfig`
8. ✅ `src/mastra/agents/develop-story/commit-agent.ts` → `analysisModelConfig`
9. ✅ `src/mastra/agents/develop-story/surface-map-agent.ts` → `analysisModelConfig`
10. ✅ `src/mastra/agents/develop-story/test-triage-agent.ts` → `analysisModelConfig`
11. ✅ `src/mastra/agents/develop-story/traceability-mapper-agent.ts` → `analysisModelConfig`
12. ✅ `src/mastra/agents/develop-story/tracker-poll-agent.ts` → `analysisModelConfig`
13. ✅ `src/mastra/agents/develop-story/resume-detector-agent.ts` → `analysisModelConfig`
14. ✅ `src/mastra/agents/develop-story/pr-body-summariser-agent.ts` → `analysisModelConfig`

**Agent re-points — `develop-task` pipeline (import path `'../../../agents/model-config'`):**
15. ✅ `src/mastra/pipelines/develop-task/agents/develop-task-agent.ts` → `codeModelConfig`
16. ✅ `src/mastra/pipelines/develop-task/agents/qa-fix-task-agent.ts` → `codeModelConfig`
17. ✅ `src/mastra/pipelines/develop-task/agents/review-task-agent.ts` → `reviewModelConfig`
18. ✅ `src/mastra/pipelines/develop-task/agents/qa-task-agent.ts` → `reviewModelConfig`
19. ✅ `src/mastra/pipelines/develop-task/agents/finalise-task-agent.ts` → `reviewModelConfig`
20. ✅ `src/mastra/pipelines/develop-task/agents/commit-task-agent.ts` → `analysisModelConfig`

**Agent re-points — other locations:**
21. ✅ `src/mastra/pipeline/loops/loop-audit-agent.ts` → `analysisModelConfig` (import path `'../../agents/model-config'`)
22. ✅ `src/mastra/agents/weather-agent.ts` → `analysisModelConfig`

**Documentation (all three exist — confirmed 2026-06-17):**
23. ✅ `README.md` — document the three `MODEL_TIER_*` overrides.
24. ✅ `.env.example` — add the three vars (commented, with defaults).
25. ✅ `AGENTS.md` — add the three vars to the env section.

## 8. Testing Strategy

**Unit tests:**
- Scope: the pure `resolveTierModel` helper — the only branching logic in the change.
- Cases: each tier's default chain; `MODEL_TIER_CODE`/`REVIEW`/`ANALYSIS` override sets primary + retains committed fallback; empty-string / unset env → default; unknown tier throws. Asserts the override does **not** drop the fallback (availability invariant).
- Command: `npm test` (the `model-config.spec.ts` runs under `node --experimental-strip-types`; keep the spec free of `@mastra/core` imports per [[test-runner-strip-types-constraints]]).
- Target: resolver branches fully covered.

**Integration / regression:**
- The agent files have no specs (Mastra agents aren't unit-testable under strip-types); the proof is `tsc --noEmit` clean + the full existing suite green after re-pointing (no agent imports the removed `agentModelConfig`).
- Spot-run one develop-loop harness and assert `developAgent`'s resolved model is the `code` tier (pro primary) — confirms wiring end-to-end.

**Manual / config:**
- Set `MODEL_TIER_CODE=google/gemini-2.5-flash` and confirm via the resolver test (and optionally a harness) that the code tier reverts to flash — the documented rollback path.

## 9. Success Criteria

**Functional:**
- [x] `model-config.ts` exports `codeModelConfig`, `reviewModelConfig`, `analysisModelConfig`; `agentModelConfig` is gone and **no file imports it** (`grep -rn "agentModelConfig" src/` → zero hits across both pipelines).
- [x] The 4 source-writing agents (`developAgent`, `qaFixAgent`, `developTaskAgent`, `qaFixTaskAgent`) resolve to the `code` tier (`gemini-2.5-pro` primary, flash fallback) by default; the 6 review agents and 10 analysis nodes resolve to their committed flash chains.
- [x] `MODEL_TIER_CODE` / `MODEL_TIER_REVIEW` / `MODEL_TIER_ANALYSIS` override the corresponding tier's primary model at runtime without a code change; committed fallback is retained.
- [x] `structuredOutputModel` is unchanged.

**Performance / behaviour:**
- [x] FR7 fallback-chain + per-model p-retry behaviour preserved within every tier (each chain has ≥1 fallback entry).
- [x] No change to retry counts or backoff for the review/analysis tiers vs current `agentModelConfig`.

**Code quality:**
- [x] `tsc --noEmit` clean.
- [x] Full spec suite green; new `model-config.spec.ts` passes under `--experimental-strip-types`.
- [x] Stale "three develop-story agents" comment corrected (20 consumers across both pipelines / 3 tiers).

**Migration / docs:**
- [x] The three `MODEL_TIER_*` env vars documented in all three: README, `.env.example`, and `AGENTS.md`.
- [x] Remediation plan Status Tracker row for task.8 updated on landing (PR #198 merged to develop 2026-06-17; row 3 + sizing table → ✅ Done).

## 10. Risk Assessment

**MEDIUM**
1. **Pro-tier availability / cost / latency on the hot path.** developAgent/qaFixAgent moving to `gemini-2.5-pro` could be slower, costlier, or hit different rate limits than flash.
   - Probability: Medium · Impact: Medium
   - Mitigation: every tier keeps a flash **fallback** entry, so pro retry-exhaustion fails over to flash automatically (FR7). Operators can fully revert with `MODEL_TIER_CODE=google/gemini-2.5-flash` — no redeploy.
   - Rollback: set the env override, or revert the two agent re-points.
2. **Model-id correctness.** A wrong/typo'd provider string (`google/gemini-2.5-pro`) only fails at first call, not at build.
   - Probability: Low · Impact: Medium
   - Mitigation: verify the exact provider-prefixed id against Mastra/Context7 before committing (API verification gate); harness spot-run exercises a real call.

**LOW**
3. **Stale Mastra API assumptions.** Coding the resolver against a remembered `ModelWithRetries` shape.
   - Mitigation: `/mastra` + Context7 verification gate in Phase 1; the resolver only constructs the existing array shape already in `model-config.ts`.
4. **Strip-types test breakage.** Importing `@mastra/core` into `model-config.spec.ts` would break the test runner.
   - Mitigation: keep the resolver pure and the spec free of `@mastra/core` imports ([[test-runner-strip-types-constraints]]); test the helper, not the agents.

## 11. Rollback Plan

**Immediate (< 5 min, no deploy):**
- Trigger: pro tier unavailable, too slow, or degrading code-edit quality.
- Step: set `MODEL_TIER_CODE=google/gemini-2.5-flash` (and/or the other two vars) in the runtime env. The resolver immediately serves the flash chain again.
- Validation: `resolveTierModel('code', env)` returns the flash primary; harness run shows developAgent on flash.

**Partial (< 30 min):**
- When to use: env override insufficient (e.g. the tier *structure* itself is suspect).
- Step: revert the two `code`-tier agent re-points (Phase 3) to point at `reviewModelConfig` (flash), leaving the rest of the refactor intact.

**Forward fix:**
- When to use: a specific analysis/review node needs a different model than its tier.
- Approach: that is the signal to add a finer override (or move the node to a different tier) — a follow-up, not a revert. Tiers remain the default granularity.

**Rollback triggers:**
- Critical: code-tier model unavailable with no successful failover → set `MODEL_TIER_CODE` to flash.
- Non-critical: cost/latency concerns → tune via env, fix forward.

---

## Implementation Record

**Completed**: 2026-06-17 · **Status**: Ready for Review · _(developed via `/develop-task` pipeline; full audit trail in `task.8.implementation.1.per-role-model-config-initial-run.md`)_

**Summary**: Replaced the single shared `agentModelConfig` chain with three env-overridable per-role tiers (`code` / `review` / `analysis`) built by a pure resolver, and re-pointed all 20 consumers across both pipelines.

**Approach**:
- **Phase 1** — `model-config.ts`: added `ModelTier` type, `TIER_DEFAULTS` (code = `gemini-2.5-pro`→`gemini-2.5-flash`; review/analysis = `gemini-2.5-flash`→`gemini-3.5-flash`, all `maxRetries: 4`), `TIER_ENV_VAR`, and the pure `resolveTierModel(tier, env=process.env)` (throws on unknown tier; trims env override; override replaces primary only and always retains the committed fallback). Exported `code/review/analysisModelConfig`; kept `structuredOutputModel` unchanged; rewrote the stale header comment to the accurate 20-consumer / 3-tier topology.
- **Phase 2** — new `model-config.spec.ts` (12 cases, type-strip-safe: imports only `resolveTierModel` + `type ModelTier` via `'./model-config.ts'`, no `@mastra/core`). Covers defaults per tier, primary-override-retains-fallback, `maxRetries` preserved, empty/whitespace `.trim()` fallback, length≥2 availability invariant, documented rollback, unknown-tier throw.
- **Phase 3** — re-pointed all 20 consumers (import symbol + `model:` + adjacent tier comment); `grep -rn "agentModelConfig" src/` → zero hits. `structuredOutput: { model: structuredOutputModel }` paths untouched.
- **Phase 4** — documented `MODEL_TIER_CODE` / `MODEL_TIER_REVIEW` / `MODEL_TIER_ANALYSIS` in `README.md` (tier table), `.env.example` (commented defaults), and `AGENTS.md` (Conventions bullet).

**Testing results**: `tsc --noEmit` clean; full suite **752/752 green** (incl. the 12 new resolver tests); zero `agentModelConfig` hits. Deterministic wiring check confirmed `codeModelConfig` primary = `google/gemini-2.5-pro` (flash fallback), review/analysis = flash→3.5-flash, and `MODEL_TIER_CODE=google/gemini-2.5-flash` rollback resolves to a flash primary. _(Interactive live-LLM develop-loop harness is credential/network-gated — runs nightly; the deterministic export check is the equivalent wiring proof.)_

**Deferred**: Remediation-plan Status Tracker row (Seq 3 / `task.8`) flips to Done **on landing** (merge), per the success-criterion wording — handled at finalise/post-merge, not during develop.

---

## QA Testing Results

**QA Status**: PASS
**QA Engineer**: QA Engineer
**Testing Date**: 2026-06-17
**Quality Score**: 100/100
**Gate Decision**: PASS

### QA Report
- **Full Report**: [task.8.qa.1.per-role-model-config.md](./task.8.qa.1.per-role-model-config.md)
- **Gate File**: [task.8.gate.1.per-role-model-config.yml](./task.8.gate.1.per-role-model-config.yml)

### Test Coverage Summary
- **Tests Executed**: 752 (28 suites) — all passing
- **Phases Verified**: 5/5
- **Critical Issues**: 0
- **NFR Status**: Security: PASS, Performance: PASS, Reliability: PASS, Maintainability: PASS

### Key Findings
No critical issues identified. typecheck + lint clean; 752/752 specs green incl. 12 new resolver tests; zero `agentModelConfig` hits; tier wiring verified (code→gemini-2.5-pro). One non-blocking future note: monitor pro-tier latency/cost on the code-tier hot path (reversible via `MODEL_TIER_CODE`).

---

## Definition of Done - PASSED ✅

**Status:** ACCEPTED

### QA Report Summary
**QA Report**: `task.8.qa.1.per-role-model-config.md` · **Gate File**: `task.8.gate.1.per-role-model-config.yml`
**Gate Status**: ✅ PASS · **Quality Score**: 100/100

All Definition of Done criteria verified:

✅ **Success Criteria:** 11/11 met (1 deferred-to-landing item is non-blocking, handled post-merge)
✅ **Tests:** 752/752 specs (28 suites) — incl. 12 new resolver tests under `--experimental-strip-types`
✅ **Static analysis:** `tsc --noEmit` 0 errors; `biome lint` 0 errors; `grep -rn "agentModelConfig" src/` → zero hits
✅ **PR:** #198 → develop (Closes #159), QA gate PASS
✅ **Documentation:** README (tier table), `.env.example` (commented defaults), AGENTS.md (Conventions)
✅ **Security:** PASS — no secrets; reads `MODEL_TIER_*` from env; no auth surface
⚠️ **Compliance:** N/A — internal model-config refactor (no GDPR/PCI/WCAG/HIPAA surface)
✅ **Reliability:** PASS — every tier retains a fallback (FR7); `maxRetries: 4` preserved

**Task marked as ACCEPTED on:** 2026-06-17

**Detailed Verification Log:** See [`task.8.dod.1.per-role-model-config.md`](./task.8.dod.1.per-role-model-config.md) for complete evidence.

---

## QA Artifacts (created during QA, co-located here)

- QA report: `task.8.qa.1.per-role-model-config.md`
- Bug reports (if any): `task.8.bug.N.<slug>.md`
- Quality gate: `task.8.gate.1.per-role-model-config.yml`

## Next Steps

This skill produces documentation only. To implement, run `/develop-task docs/tasks/task.8.per-role-model-config/task.8.per-role-model-config.md` as a separate step. Pairs well with **task.9** (scorers/evals to measure the model change).
