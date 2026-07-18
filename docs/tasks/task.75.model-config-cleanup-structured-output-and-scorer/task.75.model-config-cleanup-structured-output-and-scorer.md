---
id: task.75
title: "Model-config cleanup: remove the dormant structuredOutput model seam, registry-fy the scorer model, refresh model docs"
type: task
description: "Deletes the never-called STRUCTURED_OUTPUT_MODEL seam (structuredOutputModel export + misleading structuredOutput run-report attribution) after investigation showed wiring it in would be harmful; adds a SCORER_MODEL seam so answer-relevancy-scorer stops hardcoding its model; refreshes tech-stack.md and .env.example to the committed DeepSeek tier defaults."
tags: [models, model-config, scorers, analytics, docs]
category: infrastructure
status: accepted
completed_date: 2026-07-04
pr_number: 344
priority: Low
created: 2026-07-03
updated: 2026-07-04
estimated_effort_hours: 4
risk_level: low
epic: null
assignee: unassigned
github_issue: null
---

# Task 75 — model-config cleanup: structuredOutput seam removal + scorer registry-fication

**Status:** Accepted
**PR**: [#344](https://github.com/Gamaroff/syntact/pull/344) — merged 2026-07-04

> Stacked on PR [#343](https://github.com/Gamaroff/syntact/pull/343) (`feature/deepseek-default-tiers`
> — DeepSeek committed defaults, keyless-safe `viaDeepSeek`). Follow-up to task.8 (per-role tiers) and
> task.74 (model attribution).

## 1. Overview

**One-sentence description.** Remove the dormant `structuredOutputModel` / `STRUCTURED_OUTPUT_MODEL`
seam (and its misleading run-report attribution), route the one remaining hardcoded model — the
`answerRelevancyScorer` judge — through a new `SCORER_MODEL` seam in `model-config.ts`, and bring
`tech-stack.md` / `.env.example` in line with the committed DeepSeek tier defaults.

**Scope (key deliverables).**
- `model-config.ts`: delete `STRUCTURED_OUTPUT_ENV_VAR` / `STRUCTURED_OUTPUT_DEFAULT_MODEL` /
  `structuredOutputModel` / `AttributedModelTier`; `modelTierIds()` returns the three chain tiers only;
  add `SCORER_MODEL_ENV_VAR` / `SCORER_DEFAULT_MODEL` / `resolveScorerModel` / `scorerModel`.
- `answer-relevancy-scorer.ts`: `model: scorerModel` (same default id — no behavior change).
- Attribution consumers loosened backward-compatibly: `run-report.ts` keeps the legacy
  `structuredOutput` enum member so archived v5 reports parse; `live-trend.ts` / `live-report.ts` make
  it optional; `modelFingerprint` appends ` so=…` only when present (historical fingerprints stay
  byte-identical; new runs are 3-part).
- `scripts/show-models.ts`: scorer line replaces the structuredOutput line.
- Docs: `tech-stack.md` §Models & providers (DeepSeek defaults, prefix/seam table, scorer seam,
  structured-output note), `.env.example` `SCORER_MODEL` entry, stale agent doc comments.

## 2. Key decision — DELETE the structuredOutput seam, do not wire it up

The seam was dormant: `structuredOutputModel` had no production call site (`jsonStructuredOutput()`
sets no `model`, so the structuring pass runs on each agent's own tier chain), yet `modelTierIds()`
attributed `STRUCTURED_OUTPUT_MODEL` in every run fingerprint — a knob that changed the fingerprint
with zero behavioral effect. Wiring it in was investigated and rejected on five points (verified
against installed `@mastra/core` 1.45.0):

1. `dist/chunk-HQPHHGZE.js:25257` — providing `structuredOutput.model` flips the call from **direct**
   mode to **processor** mode: an internal `structured-output-structurer` agent makes a SECOND LLM call
   per structured generate, across all 14 pipeline call sites (cost/latency doubling on the heaviest calls).
2. Processor mode changes the main agent's prompt ("You don't need to format your response as JSON…"),
   altering every agent's behavior.
3. It breaks the DeepSeek fence-recovery seam: `generateStructured`'s `extractJsonObject(result.text)`
   recovery becomes dead weight (the main text is prose by instruction), and a structuring miss forces a
   full retry of the expensive main call.
4. `StructuredOutputOptionsBase.model` is a single `MastraModelConfig` — no fallback chain. With the
   DeepSeek default and no `DEEPSEEK_API_KEY` (a supported keyless setup) every structuring pass would
   hard-fail with no Google failover.
5. The repo already tried and rejected exactly this pattern (`qa-story-agent.ts` NOTE 2: the
   separate-`model` pass "dropped nested fields"; `jsonPromptInjection` proved markedly more reliable —
   throwaway-harness IV finding, Story 9.1 DoD).

**Non-goal:** `SCORER_MODEL` is deliberately NOT added to `modelTierIds()` / run-report attribution —
scorers are observer-only eval infra (sampled at ratio 0.2), not pipeline stages.

**Scorer default rationale:** scorer factories take a single model (no fallback chain), so the default
stays the cheap `google/gemini-2.5-flash` judge rather than the DeepSeek tier primary — a `deepseek/*`
default would hard-fail scoring in a Google-only setup with no failover to save it.

## 3. Success criteria

1. `grep -rn "structuredOutputModel\|STRUCTURED_OUTPUT" src scripts` → zero production hits (Mastra's
   `STRUCTURED_OUTPUT_SCHEMA_VALIDATION_FAILED` error-code string excepted).
2. `answer-relevancy-scorer.ts` contains no hardcoded model id; `SCORER_MODEL=…` overrides it (verified
   via `npm run models:show`).
3. Archived ≤task.74 v5 reports (4-entry `modelTiers` with `structuredOutput`) still parse; their
   fingerprints stay byte-identical. New runs emit 3-entry `modelTiers` and 3-part fingerprints.
4. `npm test`, `npm run typecheck`, `npm run lint`, `npm run format:check` all pass; no
   `RUN_REPORT_SCHEMA_VERSION` bump (shape unchanged, legacy enum member retained).
5. `tech-stack.md` §Models & providers matches the committed DeepSeek defaults and documents the
   provider-switching workflow (`MODEL_TIER_*`, prefixes, `models:show`/`models:list`).

## 4. Risks

- **Fingerprint regrouping:** new runs' 3-part `modelFingerprint` forms a new analytics bucket vs
  historical 4-part rows — one-time, truthful regrouping; historical rows untouched.
- **Mastra pin:** the processor-mode evidence was read from installed `@mastra/core` 1.45.0 dist;
  re-verify if the lockfile moves.
