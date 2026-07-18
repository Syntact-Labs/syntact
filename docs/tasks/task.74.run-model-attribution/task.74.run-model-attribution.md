---
id: task.74
title: "Model attribution for live e2e runs: effective tier config in RunReport v5, trend rows, and a per-model live-report breakdown"
type: task
description: "Records the effective model tier configuration (canonical id strings for code/review/analysis/structuredOutput) in RunReport volatile (v5), projects it into docs/testing/live-trend.jsonl rows, and groups live-report aggregates per model config — so multi-LLM comparison dogfood cycles are automatically attributable instead of relying on a hand-kept log."
tags: [analytics, e2e, testing, dogfood, models, telemetry]
category: infrastructure
status: accepted
completed_date: 2026-07-03
pr_number: 342
priority: Medium
created: 2026-07-03
updated: 2026-07-03
estimated_effort_hours: 8
risk_level: low
epic: null
assignee: unassigned
github_issue: 340
---

# Task 74 — model attribution for live e2e runs

**Status:** Accepted
**GitHub Issue**: [#340](https://github.com/Gamaroff/syntact/issues/340)
**Review**: ✅ All review recommendations from `task.74.review.1.run-model-attribution.md` implemented 2026-07-03

> Follow-up to **epic.16** (tasks 71–73). Depends on the shipped RunReport v4 (`run-report.ts`),
> `live-trend.ts`, and `live-report.ts`. Motivated by the multi-LLM comparison procedure in
> [`docs/runbooks/live-e2e-dogfood-run.md`](../../runbooks/live-e2e-dogfood-run.md), which currently
> requires a hand-kept model log.

## 1. Overview

**One-sentence description.** Capture which models a live run actually used — the effective
per-tier configuration from `resolveTierModel` — in the run's own artifacts (RunReport, archive,
trend row) and surface a per-model breakdown in `live-report`, so runs under different
`MODEL_TIER_*` configs are automatically distinguishable.

**Scope (key deliverables).** RunReport v5 additive `volatile.modelTiers`; `live-trend.jsonl` row
projection; `live-report` per-model grouping within each scenario; runner wiring in
`run-e2e-live.ts`.

**Expected outcome.** `npm run live-report -- --scenario dogfood-task1` shows aggregates split by
model config (e.g. `code=deepseek/deepseek-v4-pro` vs `code=google/gemini-2.5-pro`), and the
runbook's manual "Model comparison log" table becomes redundant.

## 2. Motivation

**Current problems**

1. Neither `RunReport` (v4) nor the committed trend rows record model identity — runs executed
   under different `MODEL_TIER_*` overrides land in the same scenario bucket indistinguishably.
2. Multi-LLM comparison (a stated goal of the live loop) therefore depends on a hand-maintained
   markdown table in the runbook, which decays and cannot be joined against `live-report --json`.
3. Anomaly triage lacks a key explanatory variable: a duration/token outlier may simply be a
   different (slower/cheaper) model, but the report cannot say so.

**Benefits**

1. Model config becomes a first-class dimension of the live-run history — zero manual bookkeeping.
2. `live-report` can answer "which model accepts more reliably / cheaper / faster?" directly.
3. Anomaly rows gain model context, cutting false-positive outlier investigations.
4. The comparison procedure in the runbook shrinks to "run cycles under each config".

## 3. Technical Background

- **Model resolution seam:** `src/mastra/agents/model-config.ts` — `resolveTierModel(tier)` is the
  pure resolver honouring `MODEL_TIER_{CODE,REVIEW,ANALYSIS}` overrides (override replaces only the
  primary; committed `google/*` fallbacks retained). It returns a **`ModelWithRetries[]` chain**;
  the module also resolves a 4th model, `structuredOutputModel` (`STRUCTURED_OUTPUT_MODEL`), which
  this task attributes alongside the three tiers. `codeModelConfig` / `reviewModelConfig` /
  `analysisModelConfig` are the resolved chains; `scripts/show-models.ts` (`npm run models:show`)
  already renders them. The module has a strip-types-safe spec (`model-config.spec.ts`).
- **Id representation (important):** a `ModelWithRetries` entry's `.model` field is a
  `MastraModelConfig` — **not guaranteed to be a plain string**. After the gateway mappers
  (`viaOpenModel`/`viaDeepSeek`/`viaOpenRouter`) it can be an object carrying provider
  options/headers, and the type's separate optional `.id` field is *not* the model id. Attribution
  must therefore capture the **canonical id string** (e.g. `google/gemini-2.5-pro`), never the raw
  object — see the `modelTierIds()` helper in §6 / the plan. This is what keeps the "model ids only,
  no secrets" criterion true.
- **RunReport (v4):** `src/mastra/evals/run-report.ts` — `stable` (structural, diffed) vs
  `volatile` (run-specific, excluded from structural diffs). `BuildRunReportMeta` already accepts
  optional **runner-supplied** volatile inputs (`tokenUsage`, `bugReportsEmitted`, timing); model
  tiers follow that caller-supplied path. (Note: `tokenUsageDetail`/`stageEvents` are *not*
  `BuildRunReportMeta` inputs — they are read off `state.tokenUsage` inside `buildRunReport`; model
  tiers are env-derived and must come from the runner, so `tokenUsage` is the correct precedent.)
  Version history documents each additive bump (v2–v4); all additions are `.optional().nullable()`
  for backward parsing.
- **Trend rows:** `src/mastra/evals/live-trend.ts` — `liveTrendRowSchema`, `buildLiveTrendRow`
  (projects a report into a committed JSONL row), idempotent by runId. Task.73 extended rows with
  `stageCount` / `tokenCallsWithoutUsage` — the same additive pattern applies.
- **Report:** `src/mastra/evals/live-report.ts` — `LiveRunRow` unifies archive + trend sources;
  `aggregateByScenario`, `findAnomalies`, `aggregateStages`; forward-compatible loader skips
  unknown schema versions with a warning.
- **Caveat (attribution fidelity):** the recorded config is the *effective chain at run start*;
  mid-run fallback to a secondary model (retry exhaustion) is not per-call attributed — that
  granularity is out of scope (would require per-call model capture in token-usage telemetry).

## 4. Scope

**In scope**

0. `model-config.ts` — add a pure, spec-covered `modelTierIds()` helper returning the **canonical
   id strings** per tier (code/review/analysis + structuredOutput), derived so the value is always a
   string and never the raw `MastraModelConfig` object (no provider options/keys). Keeps
   `run-report.ts` free of the `model-config.ts` import.
1. `run-report.ts` — schema v5: additive `volatile.modelTiers`
   (`{ tier, primary, fallbacks }[]`, `tier ∈ {code, review, analysis, structuredOutput}`),
   `.optional().nullable()`; version-history note.
2. `run-e2e-live.ts` — pass the resolved tier config (via `modelTierIds()`) into
   `buildRunReportMeta` volatile inputs (caller-supplied, like `tokenUsage`). File-variant runner
   leaves it null (agents are mocked).
3. `live-trend.ts` — additive row projection (primary model id per tier, e.g.
   `modelTiers: { code, review, analysis, structuredOutput }`), idempotency unchanged.
4. `live-report.ts` — per-model grouping inside each scenario aggregate (group key = the tier
   primaries fingerprint, all four tiers); model context on anomaly rows; `--json` carries the
   breakdown.
5. Baseline regeneration for the file-variant scenarios (schema bump lands in `meta.schema`).
6. Runbook update: replace the manual "Model comparison log" section in
   `docs/runbooks/live-e2e-dogfood-run.md` with the automatic breakdown.

**Out of scope**

- Per-call / per-agent model attribution (mid-run fallback tracking) and dollar-cost estimation.
- Any change to model *selection* behaviour (`model-config.ts` resolution logic is read, not
  modified).
- Recording provider API keys or any secret material (model **ids only**).

## 5. Breaking Changes

None at the API level. RunReport schema bumps v4 → v5 additively (`.optional().nullable()`), so
pre-v5 archives and trend rows still parse; `live-report` treats rows without `modelTiers` as
`model: unknown` (grouped separately, counted like the task.73 `runsWithoutStageData` pattern).

## 6. Implementation Plan

> Detailed implementation guide: [task.74.plan.run-model-attribution.md](task.74.plan.run-model-attribution.md)

### Phase 1 — capture (Risk: Low)

- [x] `model-config.ts`: pure `modelTierIds()` helper → canonical id **strings** per tier
      (code/review/analysis + structuredOutput); spec asserts strings-only, no object/secret leakage
- [x] `run-report.ts`: v5 `volatile.modelTiers` schema (4-tier enum) + version-history entry
- [x] `run-e2e-live.ts`: call `modelTierIds()` at run start, thread through `BuildRunReportMeta`
      (caller-supplied volatile input, like `tokenUsage`)
- [x] Regenerate file-variant baselines (`npm run e2e:file -- --update-baselines`)

### Phase 2 — persist (Risk: Low)

- [x] `live-trend.ts`: additive `modelTiers` projection in `buildLiveTrendRow` + schema
- [x] Specs: projection, idempotency, pre-v5 row tolerance

### Phase 3 — report (Risk: Low)

- [x] `live-report.ts`: model-config fingerprint, per-model grouping in scenario aggregates,
      model context on anomalies, `--json` shape
- [x] Runbook: drop the manual comparison log; document the automatic breakdown
- [x] Specs: grouping math, unknown-model bucket, mixed v4/v5 sources

## 7. Files Summary

| File | Change |
| --- | --- |
| `src/mastra/agents/model-config.ts` | MOD — pure `modelTierIds()` id-string helper (4 tiers) |
| `src/mastra/agents/model-config.spec.ts` | MOD — strings-only / no-secret-leak assertions |
| `src/mastra/evals/run-report.ts` | MOD — v5 `volatile.modelTiers` |
| `src/mastra/evals/run-report.spec.ts` | MOD — v5 parse/build cases |
| `scripts/e2e/run-e2e-live.ts` | MOD — resolve + thread tier config |
| `src/mastra/evals/live-trend.ts` | MOD — row projection |
| `src/mastra/evals/live-trend.spec.ts` | MOD — projection/tolerance cases |
| `src/mastra/evals/live-report.ts` | MOD — per-model grouping + anomaly context |
| `src/mastra/evals/live-report.spec.ts` | MOD — grouping specs |
| `src/mastra/evals/e2e/*.baseline.json` | REGEN — schema bump |
| `docs/runbooks/live-e2e-dogfood-run.md` | MOD — automatic breakdown replaces manual log |

## 8. Testing Strategy

- **Unit specs (primary, strip-types-safe):** v5 schema parse/build round-trip; pre-v5 archive and
  trend-row tolerance (null/absent `modelTiers`); trend projection + idempotency; `live-report`
  grouping math over fixture rows mixing two model configs and an unknown-model row; anomaly rows
  carry model context.
- **File-variant regression:** `npm run e2e:file -- --check` green after baseline regeneration
  (modelTiers null in file runs — mocked agents).
- **Manual (data-dependent):** one `dogfood:cycle --dry-run` re-archive to confirm the loader path;
  a real cycle after merge shows the model fingerprint in the analyse summary.

## 9. Success Criteria

1. A live run's RunReport records the effective per-tier model config (primaries + retained
   fallbacks) for all four tiers (code/review/analysis/structuredOutput), sourced via
   `modelTierIds()` as id **strings**, and the archived copy + trend row carry the primaries — with
   **no secret material** (spec-enforced: the helper never emits the raw `MastraModelConfig` object).
2. `npm run live-report` (and `--json`) groups each scenario's aggregates per model config, with
   pre-v5 rows in an explicit `unknown` bucket (skip-none, crash-none).
3. Anomaly output names the model config of the offending run.
4. Pre-v5 archives/trend rows still parse; `npm run e2e:file -- --check` green with regenerated
   baselines; full suite (`typecheck`, `lint`, `test`) green and new code strip-types-safe.
5. The runbook's manual model log is retired in favour of the automatic breakdown.

## 10. Risk Assessment

| Risk | Likelihood | Impact | Mitigation |
| --- | --- | --- | --- |
| Schema bump breaks old archive parsing | Low | Medium | additive `.optional().nullable()` (v2–v4 precedent) + explicit tolerance specs |
| Fingerprint churn (fallback list changes regroup history) | Medium | Low | group by tier **primaries** only; fallbacks recorded but not part of the group key |
| Attribution wrong when a run falls back mid-run | Medium | Low | documented fidelity caveat (§3); per-call attribution explicitly out of scope |
| Id capture leaks secret material (`.model` is a `MastraModelConfig`, may be an object) | Low | High | `modelTierIds()` returns canonical id **strings** only; spec asserts no `providerOptions`/`headers`/keys ever serialized |
| Baseline regen noise in the PR | Low | Low | regen in an isolated commit, `e2e:file -- --check` gates it |

## 11. Rollback Plan

- **Immediate (<1h):** revert the single PR. Old reports/rows parse regardless (additive schema);
  `live-report` simply loses the breakdown. Trigger: baseline gate or trend parsing regression on
  `develop`.
- **Partial:** Phases are independently revertible in reverse order (report → persist → capture);
  reverting Phase 3 alone restores the v4-era report output while keeping capture.
- **Forward fix:** grouping/rendering defects in `live-report` are read-side only — fix forward.

---

## Definition of Done - PASSED ✅

**Status:** ACCEPTED

**QA Gate:** ✅ PASS (`task.74.gate.1.run-model-attribution.yml`, 100/100)

All Definition of Done criteria verified:

- ✅ **Success Criteria:** 5/5 met (SC1–SC5, each traced to code + tests).
- ✅ **Tests & PR:** PR #342 open; 258 specs green (112 new-module + 146 eval/e2e); `e2e:file --check` PASSED; typecheck + lint clean; strip-types-safe.
- ✅ **Documentation:** runbook manual model log retired for the automatic breakdown; task doc + plan updated; v5 version-history comment.
- ✅ **Security:** secret-safety verified end-to-end (id capture never reaches gateway config objects/keys; spec-enforced).
- ⚠️ **Compliance:** N/A (internal eval/telemetry tooling — no PII/GDPR/PCI/WCAG surface; model ids only).

**Detailed Verification Log:** See [`task.74.dod.1.run-model-attribution.md`](./task.74.dod.1.run-model-attribution.md).

**Task marked as ACCEPTED on:** 2026-07-03

---

## QA Testing Results

**QA Status**: PASS
**QA Engineer**: QA Engineer
**Testing Date**: 2026-07-03
**Quality Score**: 100/100
**Gate Decision**: PASS

### QA Report
- **Full Report**: [task.74.qa.1.run-model-attribution.md](./task.74.qa.1.run-model-attribution.md)
- **Gate File**: [task.74.gate.1.run-model-attribution.yml](./task.74.gate.1.run-model-attribution.yml)

### Test Coverage Summary
- **Tests Executed**: 258 (112 new-module specs + 146 eval/e2e-core specs); `e2e:file --check` PASSED
- **Phases Verified**: 3/3
- **Critical Issues**: 0
- **NFR Status**: Security: PASS, Performance: PASS, Reliability: PASS, Maintainability: PASS

### Key Findings
No critical issues. Independent adversarial diff review found zero bugs and verified the secret-safety and back-compat claims end-to-end. Three advisory cleanups recorded as future recommendations (non-blocking).

---

## QA Artifacts (to be created during QA)

- QA report: `task.74.qa.[n].run-model-attribution.md`
- Bug reports (if any): `task.74.bug.[n].[name].md`
- Quality gate: `task.74.gate.[n].run-model-attribution.yml`

## Change Log

| Date | Change |
| --- | --- |
| 2026-07-03 | Task created (follow-up to epic.16; motivated by the live-e2e runbook's manual model log). |
| 2026-07-03 | Review 1 fixes: secret-safe `modelTierIds()` helper for id strings (was raw `.model`); `structuredOutput` added as a 4th attributed tier; corrected `BuildRunReportMeta` caller-supplied precedent. See `task.74.review.1.run-model-attribution.md`. |
| 2026-07-03 | Implemented Phases 1–3. `modelTierIds()` in `model-config.ts` (pre-gateway id strings, secret-safe); RunReport v5 `volatile.modelTiers` (runner-supplied); trend-row `modelTiers` projection; `live-report` `modelFingerprint`/`aggregateByModel`/`byModel` breakdown + anomaly model context (shared `aggregateCore`, no math duplication); runner wiring; runbook automated. 17 baselines regenerated to `schema: 5`. New specs: 112 pass across the 4 modules; typecheck + lint clean; 146 eval/e2e specs green (no regressions). **Deferred (intentional, per plan §Phase 3 "consider"):** per-model outlier medians — anomalies carry the fingerprint but outlier thresholds stay scenario-wide to limit scope. |
