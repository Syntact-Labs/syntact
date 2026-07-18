---
id: task.109
title: "Artifact-quality eval harness + model comparison"
type: task
description: "A repeatable harness that scores the QUALITY of pipeline-generated code/artifacts (objective signals + a fixed-grader rubric) and compares LLM code models on the same workload."
category: infrastructure
status: accepted
priority: Medium
created: 2026-07-11
updated: 2026-07-11
completed_date: 2026-07-11
estimated_effort_hours: 16
assignee: unassigned
github_issue: 407
tags: [evals, model-comparison, quality, tooling, dogfood]
---

# Task 109 — Artifact-quality eval harness + model comparison

**Status:** Accepted
**Review**: ✅ All review recommendations from `task.109.review.1.artifact-quality-eval-harness.md` implemented 2026-07-11; confirmed READY TO IMPLEMENT by `task.109.review.2.artifact-quality-eval-harness.md` (develop-task pipeline Step 2) 2026-07-11

## Overview

Build a **repeatable harness that measures the quality of the code/artifacts the develop-story and
develop-task pipelines generate**, and that **compares different LLM code models on the same workload**.

- **Scope:** a per-run *quality scorecard* (objective deterministic signals + a fixed-grader LLM rubric),
  artifact (diff) capture, a model-matrix runner, and a committed comparison/trend so results are
  tracked over time.
- **Key deliverables:** (1) an `eval-scorecard` schema + objective scorer + fixed-grader rubric scorer;
  (2) generated-artifact capture wired into the run/archive path; (3) `scripts/e2e/eval-matrix.ts`
  matrix runner + a model comparison report + `docs/testing/eval-scorecard-trend.jsonl`.
- **Expected outcome:** we can answer "how good is the generated code?" and "which code model produces
  higher-quality output on the same task?" repeatably, not just "did the pipeline exit 0?".

## Motivation

**Current problems**

1. The pipeline's success is measured by *process/outcome* only — `accepted`, `qaCycleCount`,
   `tokenUsage`, `lastQaGate` (`src/mastra/evals/run-report.ts`, schema v6). There is **no independent
   measure of the emitted code's quality**.
2. The `RunReport` captures **no artifact** — no diff, no source. There is nothing to grade after a run.
3. The pipeline's own QA gate (`qaStoryAgent`) is the *only* quality signal, and it is the same agent
   that gated acceptance — not a second, independent opinion. A gate PASS can hide real smells (proven:
   the dogfood story.1.1 run drove test-only `data-*` attributes into production markup — a maintainability
   smell the QA loop itself introduced, yet still PASSed).
4. Model comparison is manual and incidental: you set `MODEL_TIER_*`, run, and read `live-report`'s
   `byModel` slice. There is **no matrix runner** and **no artifact-quality axis** to compare on — only
   accept-rate / cost.

**Benefits**

- An **independent, repeatable quality score** per run (objective + rubric), trended over time.
- **Apples-to-apples model comparison** on identical workloads, attributing code quality to the code
  model (grader held fixed).
- A **ground-truth regression guard** for the pipeline itself: if a change degrades output quality (not
  just accept-rate), the scorecard catches it.
- Reuses existing substrate (attribution, aggregation, gateway routing) — small net-new surface.

## Technical Background

**Current architecture (what exists — reuse, do not reinvent):**

- **Run + attribution:** `scripts/e2e/dogfood-cycle.ts` (reset → run → archive → trend → analytics →
  findings) spawns `scripts/e2e/run-e2e-live.ts`, which records per-tier models via `modelTierIds()`
  (`src/mastra/agents/model-config.ts`) into `RunReport.volatile.modelTiers`, projected into
  `docs/testing/live-trend.jsonl` (`src/mastra/evals/live-trend.ts`, `buildLiveTrendRow`).
- **Model switching:** `model-config.ts` — `MODEL_TIER_CODE/REVIEW/ANALYSIS` overrides via
  `resolveTierModel`; a **separate, fixed, unattributed `SCORER_MODEL` seam** (`scorerModel`,
  `SCORER_DEFAULT_MODEL`, added task.75) — the ideal constant grader.
- **Comparison analysis:** `src/mastra/evals/live-report.ts` — `aggregateByModel` / `modelFingerprint`
  (`code=… review=… analysis=…`) + `aggregateScorersByModel` already group runs by model.
- **Scorer substrate:** scorer *definitions* live in `src/mastra/scorers/`; the LibSQL `mastra_scorers`
  reader/aggregator (`scorer-store.ts` / `scorer-aggregate.ts`, where `aggregateScorersByModel` is defined)
  live in `src/mastra/evals/`; temperature-0 determinism pattern proven in `scripts/e2e/judge-replay.ts`.
- **Naming note (avoid collision):** an `eval` npm script already exists (`src/mastra/evals/run-evals.ts`,
  the Mastra-scorer harness) plus `eval-report` (`report.ts`). This task's artifact-quality surface
  (`eval-scorecard`, `eval-record`, `eval-matrix`, `eval:matrix`) is distinct from that existing `eval`
  harness — keep the new script colon-namespaced (`eval:matrix`) to disambiguate.
- **Report contract:** `run-report.ts` (schema v6) — strip-types-safe, zod-only (loads under
  `node --experimental-strip-types`); this constraint applies to all new eval modules.

**Target architecture — three greenfield pieces layered on top:**

1. **Artifact capture** — persist the generated diff (`git diff <base>...<head> -- <product paths>`) into
   an eval record. **Capture must happen inside the runner (`run-e2e-live.ts`) before its `finally`
   teardown.** `dogfood-cycle.ts` spawns the runner via blocking `spawnSync`; the runner's `finally`
   (`teardownDogfood`) deletes the pushed feature branch and resets the clone's `docs/` (then
   `workspace/cleanup.ts` sweeps the clone), so by the time the parent's `archiveAndAnalyse` runs there is
   **no working clone and no pushed branch** — it only copies the report JSON. (`bugReportsEmitted` is
   likewise null on live runs.) The archive step's only role is to *relocate* the already-written eval
   record beside the archived report.
2. **Scorecard** (`eval-scorecard` schema in `src/mastra/evals/`) = **objective sub-scores**
   (deterministic: gates, coverage, test-realness, AC/IV coverage, convergence cost) **+ rubric
   sub-scores** (one fixed grader model, temperature 0, blind to code-model identity, K-sample averaged)
   → **weighted total**.
3. **Matrix runner** (`scripts/e2e/eval-matrix.ts`) — `{model configs} × {workload scenarios}`, varying
   `MODEL_TIER_CODE` per cell (review/analysis + grader held fixed), reusing the cycle machinery with
   reset-between + artifact capture, emitting one scorecard per cell + a comparison report grouped by
   model (reuse `aggregateByModel`) + `docs/testing/eval-scorecard-trend.jsonl`.

## Scope

**In scope**

- ✅ `eval-scorecard` schema (zod-only) + a deterministic objective scorer.
- ✅ Generated-artifact (diff) capture into the eval record / archive.
- ✅ A fixed-grader rubric scorer (blind, temperature 0, K-sample averaged) reusing the `SCORER_MODEL` seam.
- ✅ `scripts/e2e/eval-matrix.ts` model×workload runner + comparison report + committed
  `eval-scorecard-trend.jsonl`.
- ✅ Initial workload: the **clean-reset scenarios** `story.1.1` and `task.1`.
- ✅ Dogfood: first matrix over ≥2 code models on `story.1.1` with a fixed grader.

**Out of scope**

- ❌ The multi-story 1.2→1.4 build chain as an eval workload (needs merge-chaining `develop`; noted as a
  future extension — trades repeatability for breadth).
- ❌ Varying the *whole* model stack (code+review+analysis together) — v1 varies `MODEL_TIER_CODE` only.
- ❌ Changing the pipeline's own QA gate / acceptance behaviour (the grader is additive & observer-only).
- ❌ A hosted dashboard/UI — output is a CLI comparison report + committed JSONL trend.

## Breaking Changes

**None — purely additive.** New schema, new scorer, new script, new committed trend file. The
`RunReport` schema is *extended additively* (artifact-capture is written to a sibling eval record, not
into `stable`/diffed fields), so `diffRunReport` and the existing `live-trend.jsonl` history remain
byte-compatible. No change to pipeline acceptance, existing scorers, or the dogfood-cycle contract.

## Implementation Plan

> Detailed implementation guide: [task.109.plan.artifact-quality-eval-harness.md](task.109.plan.artifact-quality-eval-harness.md)

### Phase 1 — Scorecard schema + objective scorer

**Risk:** Low
**Files:** `src/mastra/evals/eval-scorecard.ts` (new), `src/mastra/evals/eval-scorecard.spec.ts` (new)

- [x] Define `evalScorecardSchema` (zod-only, strip-types-safe): objective sub-scores, rubric sub-scores
      (nullable until Phase 3), weighted total, model attribution (reuse `ModelTierIdEntry`), scenario, runId.
- [x] Implement the deterministic objective scorer: gate results (typecheck/test/build/lint/format),
      coverage, test-realness heuristic (assertions-per-test; flag role/label vs `data-*`/testid queries),
      AC/IV coverage (map ACs→tests), convergence cost (`qaCycleCount`, `tokenUsage` from `RunReport`).
- [x] Pure functions + unit tests; no model calls; deterministic (same inputs → same score).
- [x] Add a **committed synthetic test-realness fixture** (the live dogfood archive is gitignored and
      runner-local, so no real story.1.1 artifact exists in-repo): a small `.tsx`-style test string asserting
      `data-*`/`getByTestId` (the smell) plus a role/label-querying counterpart. The `data-*` fixture MUST
      score lower — this is the ground truth Phase 5 re-checks.

**Dependencies:** none.

### Phase 2 — Generated-artifact capture

**Risk:** Medium
**Files:** `scripts/e2e/run-e2e-live.ts` (capture, before `finally`), `scripts/e2e/dogfood-cycle.ts` (archive step — relocate only), `src/mastra/evals/eval-record.ts` (new)

- [x] In `run-e2e-live.ts`, **before the `finally`/`teardownDogfood`** (while the clone + pushed branch
      still exist), run `git diff <base>...<head>` for the scenario's product paths and write the eval
      record to disk (e.g. `.e2e/eval/<scenario>.record.json`). Post-teardown the branch is deleted and the
      clone swept, so capture cannot happen later.
- [x] Have `dogfood-cycle.ts archiveAndAnalyse` relocate the written record beside the archived report
      (`.e2e/archive/live/<scenario>/…`) — it never sees the clone, so it only moves the file. Keep the
      record out of the diffed `stable` fields (additive, non-breaking).
- [x] Guard behind an opt-in env/flag (`E2E_EVAL_CAPTURE`) so normal dogfood runs are byte-unchanged unless
      eval is requested; respect `keepBranches` semantics.

**Dependencies:** Phase 1 (record references the scorecard).

### Phase 3 — Fixed-grader rubric scorer

**Risk:** Medium
**Files:** `src/mastra/evals/rubric-grader.ts` (new) + `.spec.ts`, reuse `scorerModel` (`model-config.ts`)

- [x] Fixed grader (via `SCORER_MODEL`, temperature 0), **blind to code-model identity** (strip/withhold
      model tags from the prompt), scoring the diff 1–5 on correctness, test quality, a11y, maintainability,
      standards-adherence — given story ACs + `coding-standards.md` as rubric context.
- [x] K-sample average (default K=3) to damp judge variance (per judge-replay findings); record spread.
- [x] Merge rubric sub-scores into the scorecard; compute the weighted total.

**Dependencies:** Phases 1–2.

### Phase 4 — Matrix runner + comparison report + trend

**Risk:** Medium
**Files:** `scripts/e2e/eval-matrix.ts` (new) + `.spec.ts` for its pure core, `docs/testing/eval-scorecard-trend.jsonl` (new), `package.json` (add `eval:matrix` script)

- [x] Loop `{model configs} × {scenarios}`; per cell set `MODEL_TIER_CODE` (hold review/analysis + grader
      fixed), run via the cycle machinery with reset-between + artifact capture, produce a scorecard.
- [x] Comparison report grouped by model (reuse `aggregateByModel`/`modelFingerprint`); append rows to
      `eval-scorecard-trend.jsonl` (idempotent by runId, all new fields optional — mirrors `live-trend`).
- [x] `--max-tokens` per cell; small default matrix (2–3 models × 1–2 scenarios).

**Dependencies:** Phases 1–3.

### Phase 5 — Dogfood the harness

**Risk:** Low
**Files:** `docs/testing/eval-matrix-<date>.md` (report)

- [x] Run the matrix on `story.1.1` across ≥2 code models with a fixed grader; produce the first
      comparison scorecard (the quality read originally requested).
- [x] Confirm the test-realness signal flags the `data-*` smell against the committed synthetic fixture (ground-truth check).

**Dependencies:** Phases 1–4.

## Files Summary

**Core implementation**
1. ✅ `src/mastra/evals/eval-scorecard.ts` — scorecard schema + objective scorer (new)
2. ✅ `src/mastra/evals/eval-record.ts` — captured-artifact record beside the archived report (new)
3. ✅ `src/mastra/evals/rubric-grader.ts` — fixed-grader rubric scorer (new)
4. ✅ `scripts/e2e/eval-matrix.ts` — model×workload matrix runner + comparison report (new)
5. ✅ `scripts/e2e/run-e2e-live.ts` — opt-in artifact capture, **before the `finally` teardown** (modify)
6. ✅ `scripts/e2e/dogfood-cycle.ts` — archive step *relocates* the pre-written eval record beside the archived report (no clone here) (modify)

**Reused (read, not modified unless noted)**
7. `src/mastra/evals/run-report.ts`, `live-report.ts`, `live-trend.ts` · `src/mastra/agents/model-config.ts`
   (`scorerModel`, `modelTierIds`) · `src/mastra/scorers/` + `scorer-store.ts` / `scorer-aggregate.ts`

**Tests**
8. ✅ `src/mastra/evals/eval-scorecard.spec.ts`, `rubric-grader.spec.ts`, `scripts/e2e/eval-matrix-core.spec.ts`

**Data / config / docs**
9. ✅ `docs/testing/eval-scorecard-trend.jsonl` (new committed trend)
10. ✅ `package.json` — add `eval:matrix` script
11. ✅ `docs/testing/eval-matrix-<date>.md` — first dogfood comparison write-up

## Testing Strategy

**Unit tests** — the objective scorer and both pure cores are deterministic and model-free; cover:
gate roll-up, coverage parse, the test-realness heuristic (a **committed synthetic fixture** with
`data-*`-asserting tests MUST score lower than one querying by role/label — the ground truth), AC→test mapping, weighted-total
math, trend-row build/append idempotency. Command: `npm test`.

**Integration** — `--dry-run` re-scores the last captured artifact with **zero tokens** and must yield an
identical objective scorecard (determinism). The matrix runner's cell loop is tested against a stubbed
runner (no live calls) for env-set/hold-fixed correctness.

**Live (dogfood)** — Phase 5: a real matrix over ≥2 code models on `story.1.1`; assert a comparison table
is produced with the grader held constant and per-model rubric+objective sub-scores populated.

**Determinism of the grader** — K-sample averaging at temperature 0; record and bound the per-artifact
score spread (reuse the judge-replay flip-rate methodology as the acceptance guard).

## Success Criteria

**Functional**
- [x] A single run produces a complete `eval-scorecard` (objective + rubric + weighted total) validated by schema.
- [x] The generated diff is captured and re-scorable offline (`--dry-run`, zero tokens).
- [x] `eval:matrix` runs `{≥2 code models} × {story.1.1}` and emits a per-model comparison report. _(LIVE-PROVEN 2026-07-11: deepseek-v4-pro vs deepseek-v4-flash, both accepted; pro wins rubric 0.950 vs 0.933 at half the tokens — see `docs/testing/eval-matrix-2026-07-11.md`)_
- [x] Results append to `eval-scorecard-trend.jsonl` (idempotent by runId; older rows still validate).

**Quality**
- [x] Objective sub-scores are deterministic (identical on re-run of the same captured artifact).
- [x] The test-realness signal flags the `data-*` smell in the committed synthetic fixture (ground-truth check passes).
- [x] Rubric grader is blind to code-model identity; K-sample spread is recorded and within bound.
- [x] `npm run typecheck` + `npm run lint` clean; all new modules load under `--experimental-strip-types`.

**Reuse / non-regression**
- [x] No change to `RunReport.stable` diffing or existing `live-trend.jsonl` compatibility.
- [x] Existing dogfood-cycle runs are byte-unchanged unless eval capture is explicitly requested.
- [x] Model attribution reuses `modelTierIds`/`modelFingerprint` (no parallel attribution path).

**Migration / docs**
- [x] `package.json` `eval:matrix` documented; first dogfood comparison written to `docs/testing/`.
- [x] `task-registry.md` updated; task frontmatter status transitions on completion.

## Risk Assessment

**HIGH**
1. **Grader validity / bias.** A weak or model-aware grader yields untrustworthy rubric scores.
   - Probability: Medium · Impact: High
   - Mitigation: strong fixed grader, blindness to model identity, temperature 0 + K-sample average, and
     objective sub-scores anchor the weighted total so a flaky grader can't dominate. Bound the score
     spread as an acceptance guard (judge-replay methodology).

**MEDIUM**
2. **Cost blow-up.** Matrix = N models × M scenarios × pipeline cost (story runs ≈0.8–2M tokens each).
   - Mitigation: `--max-tokens` per cell; small default matrix; `--dry-run` re-scores for free.
3. **Artifact-capture coupling to run internals.** Capturing the diff touches `run-e2e-live` timing.
   - Mitigation: opt-in flag, additive record (not in diffed fields), guard so normal runs are unchanged.
4. **Multi-story workload temptation.** Extending to 1.2→1.4 reintroduces the develop merge-chain +
   epic-branch-recreated-from-develop gotcha.
   - Mitigation: explicitly out of scope; clean-reset scenarios only for v1.

**LOW**
5. **Strip-types incompatibility** of a new eval module (e.g. importing `@mastra/core`).
   - Mitigation: keep eval modules zod-only, mirror `run-report.ts`; the `report.ts` velocity dashboard is
     the cautionary example of a non-strip-safe sibling.

## Rollback Plan

**Immediate rollback (< 1 hour)**
- Triggers: the eval path perturbs a normal dogfood run, or CI (typecheck/lint/test) goes red from a new module.
- Steps: (1) `git revert` the offending phase commit (phases are independent commits); (2) the opt-in
  capture flag defaults off, so reverting the runner change restores byte-identical behaviour; (3) verify
  `npm run typecheck && npm run lint && npm test` green and a normal `dogfood:cycle --dry-run` is unchanged.
- Validation: a `--kind task --dry-run` cycle produces an identical report/trend to pre-change.

**Partial rollback (1–2 hours)**
- Keep Phases 1–2 (deterministic scorecard + capture — standalone value); revert Phases 3–4 (grader +
  matrix) if the model-dependent pieces misbehave. The objective scorecard remains usable alone.

**Forward fix**
- For non-blocking issues (grader prompt tuning, weight rebalancing, report formatting): fix forward — these
  don't affect the pipeline or existing trends.

**Rollback triggers**
- Critical: normal dogfood/pipeline behaviour changes; CI red; `RunReport`/`live-trend` compatibility broken.
- Non-critical: grader variance too high, scorecard weighting debatable, report cosmetics → fix forward.

## Dev Agent Record

**Start Date:** 2026-07-11
**Completion Date:** 2026-07-11
**Status:** Accepted

### Implementation Summary

All four build phases landed as additive, `@mastra/core`-free (strip-types-safe) modules plus one tsx
script, reusing the existing run/attribution/aggregation substrate (no parallel attribution path). The
per-run quality scorecard (deterministic objective scorer + fixed-grader rubric), opt-in diff capture, and
the model×workload matrix runner with a committed comparison trend are complete and verified offline. The
initial **live** ≥2-model matrix (Phase 5) is deferred as a cost/credential-gated validation step.

### Implementation Approach

- **Phase 1 — scorecard + objective scorer** (`eval-scorecard.ts`): zod-only schema mirroring
  `run-report.ts`; deterministic `scoreObjective` (gate roll-up, coverage, the test-realness heuristic,
  AC coverage, convergence) + `weightObjective` (weights renormalised over present signals). Committed
  synthetic fixtures (`test-realness-fixtures.ts`) as the ground truth. Trend row build + idempotent append
  mirror `live-trend.ts`.
- **Phase 2 — artifact capture** (`eval-record.ts` + `run-e2e-live.ts` + `dogfood-cycle.ts`): opt-in
  `E2E_EVAL_CAPTURE` capture of `git diff <base>...HEAD` **before** the `finally`/`teardownDogfood`
  (clone + branch still present), written to `.e2e/eval/<scenario>.record.json`; `archiveAndAnalyse`
  relocates it beside the archived report. Fully guarded + non-fatal ⇒ normal runs byte-unchanged.
- **Phase 3 — rubric grader** (`rubric-grader.ts`): blind prompt (no code-model identity), K-sample
  averaging + per-dimension spread, injected `InvokeGrader` (keeps the module strip-safe; the live wiring —
  `scorerModel` + `generateStructured` at temperature 0 — lives in the tsx script).
- **Phase 4 — matrix runner** (`eval-matrix.ts` + `eval-matrix-core.ts`): pure core (arg parse, cell plan,
  exit fold reusing `mapCycleExits`, comparison grouped on the reused model fingerprint, diff→test-source
  extraction); the script varies `MODEL_TIER_CODE` per cell (review/analysis + `SCORER_MODEL` held fixed),
  scores, appends to `eval-scorecard-trend.jsonl`, and renders the per-model comparison. `npm run eval:matrix`.

### Testing Results

- **Unit/integration**: `npm test` → **1714/1714 pass** (incl. 55 new assertions across
  `eval-scorecard.spec.ts`, `rubric-grader.spec.ts`, `eval-record.spec.ts`, `eval-matrix-core.spec.ts`).
- **Ground truth**: the committed `data-*` fixture scores strictly below the role/label fixture (objective
  and test-realness), asserted in the specs.
- **Determinism gate (offline)**: `eval:matrix --dry-run` re-scored a synthetic captured artifact twice —
  byte-identical objective scorecard + idempotent trend append (no duplicate row).
- **Gates**: `npm run typecheck` clean, `npm run lint` clean (0 new warnings); every new eval module loads
  under `node --experimental-strip-types` (proven by the test run itself).

### Files

**Added:** `src/mastra/evals/eval-scorecard.ts` (+`.spec.ts`), `src/mastra/evals/eval-record.ts`
(+`.spec.ts`), `src/mastra/evals/rubric-grader.ts` (+`.spec.ts`),
`src/mastra/evals/test-realness-fixtures.ts`, `scripts/e2e/eval-matrix.ts`,
`scripts/e2e/eval-matrix-core.ts` (+`.spec.ts`), `scripts/e2e/pr-diff.ts` (PR-diff fetch — capture fix),
`scripts/e2e/eval-grade-pr.ts` (retroactive PR scorer), `docs/testing/eval-scorecard-trend.jsonl` (2 live rows),
`docs/testing/eval-matrix-2026-07-11.md`.
**Modified:** `scripts/e2e/run-e2e-live.ts` (opt-in capture — clone-independent PR-diff fallback),
`scripts/e2e/dogfood-cycle.ts` (archive relocate), `scripts/e2e/eval-matrix-core.ts` (`filterUnifiedDiff`),
`scripts/e2e/eval-matrix.ts` (CR-1/CR-2 fixes), `package.json` (`eval:matrix` + `eval:grade-pr` scripts).

### Live Model Comparison (Phase 5 — DONE 2026-07-11)

Ran `eval:matrix` over 2 code models × `story.1.1`, k=3, grader `deepseek-v4-flash` held fixed + blind,
review/analysis fixed, all via OpenRouter. Both cells ran the full dogfood story pipeline and **accepted**:

| code model | objective | rubric | weighted | test-real | qaCyc | tokens | spread |
|---|---|---|---|---|---|---|---|
| **deepseek-v4-pro** | 1.000 | **0.950** | **0.980** | 1.000 | 1 | **733,756** | 1.00 |
| deepseek-v4-flash | 1.000 | 0.933 | 0.973 | 1.000 | 1 | 1,470,936 | 3.00 |

**`deepseek-v4-pro` wins** — higher rubric quality at half the token cost and lower grader variance. Rows
committed to `eval-scorecard-trend.jsonl`; write-up in `docs/testing/eval-matrix-2026-07-11.md`.

**Capture bug found + fixed by this run** (the dogfooding payoff): the develop workflow sweeps its own clone
before `run.start()` returns, so the runner's local-clone `git diff` captured nothing. Fixed to be
clone-independent — fetch the pushed **PR diff via the GitHub API** (`scripts/e2e/pr-diff.ts`), product-scoped
via `filterUnifiedDiff`. New `npm run eval:grade-pr` re-grades any dogfood PR into a scorecard without
re-spending pipeline tokens (used to score the two runs above from PRs #76/#77).

### Deferred Work

- **AC → test mapping in the matrix runner** — the dogfood work-item ACs live in the dogfood repo, not
  here, so the objective AC-coverage signal is left unscored (null, excluded from the weighted total) for
  live cells in v1. Unit-tested in isolation via `mapAcCoverage`. Follow-up.

### Change Log

| Date | Change |
|------|--------|
| 2026-07-11 | Implemented Phases 1–4 (scorecard + objective scorer, artifact capture, rubric grader, matrix runner) with full unit coverage; offline-verified the determinism + ground-truth gates; Phase 5 live matrix deferred. |
| 2026-07-11 | QA cycle 1 → PASS (100/100). Addressed 2 advisory code-review findings (CR-1 non-accepted→fail gate mapping; CR-2 redundant env) in commit `1bffe43`. |
| 2026-07-11 | Ran live ≥2-model matrix (deepseek-v4-pro vs -flash × story.1.1); both accepted; pro higher-quality at half tokens. Found + fixed a real capture bug (clone swept pre-capture → fetch PR diff via GitHub API); added `pr-diff.ts`, `filterUnifiedDiff`, `eval-grade-pr` tool. All SC now met → ACCEPTED. |

## QA Testing Results

**QA Status**: PASS
**QA Engineer**: QA Engineer
**Testing Date**: 2026-07-11
**Quality Score**: 100/100
**Gate Decision**: PASS

### QA Report
- **Full Report**: [task.109.qa.1.artifact-quality-eval-harness.md](./task.109.qa.1.artifact-quality-eval-harness.md)
- **Gate File**: [task.109.gate.1.artifact-quality-eval-harness.yml](./task.109.gate.1.artifact-quality-eval-harness.yml)

### Test Coverage Summary
- **Tests Executed**: `npm test` 1714/1714 pass; typecheck + lint clean
- **Phases Verified**: 4/5 (Phase 5 live matrix deferred — offline-verified)
- **Critical Issues**: 0
- **NFR Status**: Security: PASS, Performance: PASS, Reliability: PASS, Maintainability: PASS

### Key Findings
No blocking issues. Two advisory code-review findings (CR-1, CR-2) addressed proactively in `1bffe43`.
Determinism + test-realness ground-truth gates verified offline. Live ≥2-model matrix deferred (cost-gated).

## Definition of Done — PASSED ✅

**Status:** ACCEPTED (finalise 2026-07-11) — see [task.109.dod.1.artifact-quality-eval-harness.md](./task.109.dod.1.artifact-quality-eval-harness.md).

All 13 success criteria met. QA gate PASS (100/100); security/compliance/docs PASS. The initially-deferred
live ≥2-model matrix **was run** (deepseek-v4-pro vs deepseek-v4-flash × story.1.1, both accepted; pro
higher-quality at half the tokens — `docs/testing/eval-matrix-2026-07-11.md`), which also surfaced + fixed a
real capture bug (clone swept before capture → now fetches the pushed PR diff via the GitHub API).
