---
id: task.109.plan
title: "Implementation Plan: Artifact-quality eval harness + model comparison"
type: plan
task-ref: task.109.artifact-quality-eval-harness.md
---

# Implementation Plan: Artifact-quality eval harness + model comparison

> Requirements and success criteria: [task.109.artifact-quality-eval-harness.md](task.109.artifact-quality-eval-harness.md)

## Overview

Layer three greenfield pieces on top of the existing run/attribution/aggregation substrate: a per-run
**quality scorecard** (deterministic objective signals + a fixed-grader LLM rubric), **artifact (diff)
capture** so there is something to grade, and a **model-matrix runner** that varies `MODEL_TIER_CODE`
while holding review/analysis + the grader fixed, emitting a per-model comparison and a committed trend.

## Reuse map (do NOT reinvent)

- **Attribution:** `modelTierIds(env)` (`src/mastra/agents/model-config.ts:323`) → `ModelTierIdEntry[]`
  (id strings only, secret-safe). Already threaded into reports at `run-e2e-live.ts:279`. Reuse verbatim.
- **Fixed grader:** `scorerModel` / `SCORER_MODEL` / `SCORER_DEFAULT_MODEL` (`model-config.ts:252–263`) —
  already the fixed, unattributed observer model. The rubric grader routes through it; never varied in a matrix.
- **Comparison:** `aggregateByModel` (`live-report.ts:492`), `modelFingerprint` (`:404`),
  `aggregateScorersByModel` (defined in `evals/scorer-aggregate.ts:121`, consumed by `live-report.ts`) —
  group scorecards by model with the existing helpers.
- **Trend plumbing pattern:** `live-trend.ts` `buildLiveTrendRow` / `appendLiveTrendRow` (idempotent by
  `runId`, all later fields `.optional()`). Mirror this exactly for `eval-scorecard-trend.jsonl`.
- **Report contract:** `run-report.ts` (schema v6, zod-only). All new eval modules stay zod-only /
  strip-types-safe (no `@mastra/core` import — that is why `report.ts` is a separate non-strip-safe sibling).
- **Determinism:** `judge-replay.ts` temperature-0 pin + flip-rate summary — reuse the methodology to bound
  grader variance.
- **Capture hook:** capture the diff **inside the runner `run-e2e-live.ts`, before its `finally`
  `teardownDogfood`** (`:448`) — that teardown deletes the pushed branch + resets the clone's `docs/`, and
  `workspace/cleanup.ts` then sweeps the clone. `dogfood-cycle.ts` spawns the runner via blocking
  `spawnSync`, so by the time the parent's `archiveAndAnalyse` (`:99`) runs there is **no clone and no
  branch** — it only `copyFileSync`s the report JSON (`bugReportsEmitted` is null on live runs). The
  archive step's role is limited to *relocating* the pre-written eval record beside the archived report.

## Phase-by-Phase Implementation Guide

### Phase 1 — Scorecard schema + objective scorer
**Files:** `src/mastra/evals/eval-scorecard.ts` (new), `eval-scorecard.spec.ts` (new)

- `evalScorecardSchema` (zod): `{ schema, scenario, runId, modelTiers: ModelTierIdEntry[], objective: {...},
  rubric: {...} | null, weightedTotal: number | null }`. Rubric nullable until Phase 3.
- `objective`: `{ gates: {typecheck, test, build, lint, format}: 'pass'|'fail', coveragePct?, testRealness:
  {assertionsPerTest, roleLabelQueries, domScaffoldQueries, score}, acCoverage: {covered:number[], gaps:number[]},
  convergence: {qaCycleCount, tokens} }`.
- Pure functions: `scoreObjective(report: RunReport, gateResults, coverage, testAst, acMap)` → objective block;
  `weightObjective(objective)` → 0..1. No I/O, no model calls — deterministic.
- **Test-realness heuristic (the key signal):** parse test files (lightweight — regex/AST) for
  `getByRole`/`getByLabelText` (good) vs `getAttribute('data-...')` / `getByTestId` (smell). A **committed
  synthetic fixture** (tests asserting `data-task-id`) MUST score below one querying by role/label.
- Tests: the live dogfood archive is gitignored + runner-local, so no real story.1.1 `App.test.tsx` exists
  in-repo — author a committed synthetic fixture pair (`data-*`-asserting vs role/label) → assert the smell
  is flagged (ground truth).

### Phase 2 — Generated-artifact capture
**Files:** `scripts/e2e/run-e2e-live.ts` (modify), `scripts/e2e/dogfood-cycle.ts` (archive step), `src/mastra/evals/eval-record.ts` (new)

- `evalRecordSchema` (zod): `{ runId, scenario, diff: string, productPaths: string[], baseRef, headRef }`.
- In the runner (`run-e2e-live.ts`), **before the `finally` `teardownDogfood`** (clone + branch still
  present), when an opt-in `E2E_EVAL_CAPTURE=1` (or `--eval`) is set, run
  `git diff <base>...<head> -- <productPaths>` and write `.e2e/eval/<scenario>.record.json`. The parent
  `archiveAndAnalyse` later relocates it beside the report via a sibling of `archivePathFor` (it has no
  clone of its own).
- Additive only: NOT written into `RunReport.stable` (keeps `diffRunReport` + `live-trend` byte-compatible).
- Guard so a normal `dogfood:cycle` with no eval flag is byte-unchanged.

### Phase 3 — Fixed-grader rubric scorer
**Files:** `src/mastra/evals/rubric-grader.ts` (new) + `.spec.ts`

- `gradeArtifact({ diff, acs, codingStandards }, { k=3 })`: builds a rubric prompt (1–5 on correctness,
  test quality, a11y, maintainability, standards), calls the fixed `scorerModel` at temperature 0, K times,
  averages, records spread. **Blindness:** the prompt MUST NOT contain the code model's identity — strip any
  model tags before grading.
- Merge into the scorecard's `rubric` block; `weightedTotal = wObj*objective + wRub*rubric` (weights are
  named constants, documented, tunable).
- Tests: stub the model client (scripted `{object}` returns, mirroring how `generateStructured` returns
  `result.object` unvalidated) → assert averaging, spread, blindness (no model id in prompt), weighting math.

### Phase 4 — Matrix runner + comparison report + trend
**Files:** `scripts/e2e/eval-matrix.ts` (new) + `eval-matrix-core.spec.ts`, `docs/testing/eval-scorecard-trend.jsonl` (new), `package.json`

- Pure core (`eval-matrix-core.ts`): parse `--models a,b,c`, `--scenarios story.1.1,task.1`, `--k`,
  `--max-tokens`; build the cell plan; fold per-cell exit codes (reuse `mapCycleExits` pattern).
- Runner: for each cell, spawn the cycle with env `{ ...process.env, MODEL_TIER_CODE: model, E2E_EVAL_CAPTURE: '1',
  E2E_LIVE_MAX_TOKENS }` (review/analysis + `SCORER_MODEL` untouched = held fixed). After each cell: score
  (Phase 1 + 3), append to `eval-scorecard-trend.jsonl` (idempotent by runId).
- Comparison report: read the trend, `aggregateByModel`, render a table (model → objective, rubric, weighted,
  qaCycles, tokens). `--json` for machine use. `npm run eval:matrix`.
- Tests: stub the spawn; assert env is set per cell and review/analysis/scorer are NOT varied; assert trend
  append idempotency and older-row validation.

### Phase 5 — Dogfood
- `npm run eval:matrix -- --models deepseek/deepseek-v4-pro,google/gemini-2.5-pro --scenarios story.1.1 --k 3`
  (models illustrative; resolve real ids via `npm run models:list`). Fixed grader via `SCORER_MODEL`.
- Verify: comparison table populated, grader held constant, test-realness flags the `data-*` smell, write up
  `docs/testing/eval-matrix-<date>.md`.

## Key Patterns and References

- **Env-forwarding into the spawned runner:** `dogfood-cycle.ts spawnLiveRunner` uses `env: { ...process.env, ... }`
  — the matrix runner sets `MODEL_TIER_CODE` per cell the same way `E2E_LIVE_QA_EARLY_ACCEPT` was forwarded.
- **Idempotent append + optional fields:** copy `appendLiveTrendRow` (`live-trend.ts:194`) semantics exactly.
- **Secret-safety:** attribution uses `modelTierIds` (id strings only) — never log resolved gateway `url`/`apiKey`.
- **Zod-only guard:** validate each new module loads via `node --import tsx` and under `--experimental-strip-types`
  (the test runner constraint) before wiring into the CLI.

## Testing Approach

- Deterministic units for Phase 1/4 pure cores (no model, no network).
- Stubbed-model units for Phase 3 (scripted `{object}` returns; assert averaging/blindness/weighting).
- Stubbed-spawn units for Phase 4 (assert per-cell env holds review/analysis/grader fixed).
- `--dry-run` re-score of a captured artifact yields an identical objective scorecard (determinism gate).
- Ground-truth fixture: a committed synthetic `data-*`-asserting test fixture must trip the test-realness smell detector (scoring below its role/label counterpart).
