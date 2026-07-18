---
id: task.78
title: "Activate the testing feedback loop — zero-token e2e on push, multi-LLM benchmark pass, scorer surfacing"
type: task
description: "Turn the (already-built) feedback infrastructure from proven-but-idle into continuously-fed: gate the zero-token closed-loop e2e on every push/PR, run a deliberate multi-LLM benchmark matrix to populate the byModel comparison, and surface sampled scorer scores into live-report."
tags: [e2e, dogfood, ci, observability, evals, benchmark]
category: infrastructure
status: accepted
priority: High
created: 2026-07-06
updated: 2026-07-13
assignee: TBD
estimated_effort_hours: 10
---

# Technical Task: Activate the testing feedback loop

**Status:** Accepted — superseded (closed 2026-07-13)

> **Closure note (2026-07-13):** verified against `develop` — every SC's substantive goal is
> already met, so this task is closed as accepted rather than developed as a discrete effort:
> - **SC1** (per-change e2e gate): code landed in commit `7978c86` — `.github/workflows/e2e.yml`
>   runs on `push: ['**']` + `pull_request: [develop]` with the trend-append/auto-commit steps
>   guarded to canonical runs. The remaining `gh workflow enable` is blocked by the operator's
>   GitHub-Actions-credit decision (governance moved to local git hooks in task.100), **not** by
>   this task.
> - **SC2** (multi-LLM byModel signal + ≥3 story first-proof rows): met incidentally —
>   `docs/testing/live-trend.jsonl` grew from N=2 to **51 rows across 7 model configs**, including
>   **28 `dogfood-story1` rows** (first-proof far exceeded). The discrete "12-cell DeepSeek×Google
>   campaign + write-up" was never run as such and is now redundant: **task.109**'s `eval:matrix`
>   cross-family comparison (`docs/testing/eval-scorecard-trend.jsonl`) supplies a richer,
>   quality-axis model comparison on the same workload.
> - **SC3** (surface scorer scores in `live-report`): delivered by **task.79** — `live-report.ts`
>   aggregates observer-scorer means into both the human table and `--json` (empty-coverage
>   handled); `docs/runbooks/live-e2e-dogfood-run.md` labels this "(task.78 SC3)".
> - **SC4** (docs + cadence): `docs/runbooks/live-e2e-dogfood-run.md` documents the push/PR trigger,
>   tier benchmarking, and the scorer aggregate.
>
> Tracked in [`docs/development/project-completion-roadmap.md`](../../development/project-completion-roadmap.md).

---

## 1. Overview

The syntact pipeline's test and feedback infrastructure is comprehensive and green, but the
*feedback → tune → improve* loop is barely exercised: as of 2026-07-06 the committed history holds
**2** live-trend rows (both `dogfood-task1`, both DeepSeek, both accepted) and **2** e2e-trend rows,
with **zero** committed develop-story live runs and **zero** actual multi-LLM comparison data. The
machinery to compare models (`RunReport` v5 `modelTiers`, `live-report --json` `byModel`), to detect
anomalies, and to feed regressions back as draft tasks all exists — it just has almost no signal to
work against.

This task moves the loop from *proven* to *continuously fed*, along three axes:

1. **Cheap, continuous regression protection** — run the zero-token closed-loop e2e gate on every
   push and PR (not just nightly), so a structural regression is caught where it is introduced.
2. **Real comparison signal** — execute a deliberate multi-LLM benchmark matrix
   (task + story × DeepSeek + Google × 3 reps = 12 live runs) and commit the trend rows, giving
   `live-report`'s `byModel` breakdown a real distribution to compare and its anomaly detector a
   baseline.
3. **Surface the one continuous quality signal** — the ratio-sampled observer scorers
   (`gateConsistency`, `answerRelevancy`, task.9) already run on production agents but their scores
   never reach the human-facing analytics; fold them into `live-report`.

**Scope**: CI workflow change (`e2e.yml`), an operational benchmark campaign (committed trend rows +
a comparison write-up), a `live-report` enhancement to read + aggregate sampled scorer scores, and a
runbook/cadence update. No pipeline-agent or workflow-spine behavioural changes.

---

## 2. Motivation

### Current problems

1. **The loop is built but idle.** N=2 same-config live runs is not enough for the anomaly/outlier
   detector to have a baseline, and the `byModel` comparison has exactly one model group — the
   multi-LLM capability (task.74) has never actually been used.
2. **No committed develop-story live proof.** `dogfood:cycle:story` exists and is documented, but no
   story live run has ever landed in the committed trend history (leaving task.70 SC5 / task.71 SC3
   first-proof bookkeeping open).
3. **The zero-token gate only runs nightly.** `e2e.yml` is `schedule` + `workflow_dispatch` only, so
   a structural regression introduced on a feature branch isn't caught until the next 04:00 UTC run
   (and, with all CI currently disabled, not at all). The gate is free per-run — there is no cost
   reason not to run it per-change.
4. **Scorer scores are invisible.** The observer scorers write to Mastra storage but neither
   `live-report` nor `e2e-report` surfaces them, so the only *continuous quality* signal on real runs
   is absent from the dashboard a human would tune from.

### Benefits

- A regression is caught at introduction, per-change, at zero token cost.
- `live-report --scenario … --json` yields a real `byModel` answer to "which tier accepts more
  reliably / faster / cheaper?" backed by ≥3 samples per (kind, model) cell.
- The first committed develop-story live-accept proof lands, closing the epic.16 first-proof
  bookkeeping.
- Sampled quality (gate-consistency, answer-relevancy) joins cost/duration/acceptance in one view.

---

## 3. Success Criteria

- **SC1 — Zero-token e2e gate runs per-change.** `.github/workflows/e2e.yml` triggers on `push`
  (all branches) and `pull_request` (→ develop) in addition to the existing schedule/dispatch, and
  the workflow is re-enabled at the GitHub level (`gh workflow enable "E2E (closed-loop)"`). The
  trend-append + auto-commit steps remain constrained to canonical runs (schedule / dispatch /
  push-to-develop) so feature pushes and PRs run the gate but never mutate committed trend history.
- **SC2 — Multi-LLM benchmark matrix executed + committed.** The full matrix
  (task + story × DeepSeek + Google × 3 reps = 12 live cycles) is run via `dogfood:cycle --kind all`
  under each config; all resulting rows land in `docs/testing/live-trend.jsonl`, and a comparison
  write-up (the `live-report --json` `byModel` breakdown + interpretation) is captured in the
  implementation report. Includes ≥3 committed develop-story live rows (first-proof).
- **SC3 — Scorer scores surfaced in live-report.** `live-report` reads the sampled scorer scores
  produced on real runs and includes them in both the human table and `--json` output, with a clear
  indication of sample coverage (scores are ratio-sampled, so absence ≠ failure). Specs cover the
  aggregation + the empty/partial-coverage case.
- **SC4 — Docs + cadence updated.** `docs/runbooks/live-e2e-dogfood-run.md` reflects the new CI
  trigger and the benchmark procedure; a cadence recommendation is recorded so the trend log keeps
  accumulating.

---

## 4. Scope

### In scope

- `.github/workflows/e2e.yml` — add `push` / `pull_request` triggers; guard trend steps to canonical
  runs (**done in this branch**).
- Benchmark campaign execution + trend-row commit + comparison write-up (operational; uses existing
  `dogfood:cycle` tooling — no code change).
- `src/mastra/evals/live-report.ts` (+ spec) — read + aggregate sampled scorer scores.
- `docs/runbooks/live-e2e-dogfood-run.md` — CI trigger + benchmark + cadence note.

### Out of scope

- Any change to pipeline-agent behaviour, the workflow spine, gate routing, or scorer sampling rates.
- Re-enabling the real-token nightly (`e2e-live.yml`) — deliberately left off per the operator's
  cost decision; the benchmark here is a one-shot, human-initiated campaign, not a recurring CI job.
- Per-call model attribution of mid-run fallbacks (documented task.74 §3 limitation, unchanged).

---

## 5. Notes on the benchmark campaign

- **Config A (committed default):** `MODEL_TIER_CODE=deepseek/deepseek-v4-pro`,
  `MODEL_TIER_REVIEW=MODEL_TIER_ANALYSIS=deepseek/deepseek-v4-flash` (needs `DEEPSEEK_API_KEY`).
- **Config B (Google):** `MODEL_TIER_CODE=google/gemini-2.5-pro`,
  `MODEL_TIER_REVIEW=MODEL_TIER_ANALYSIS=google/gemini-2.5-flash` (needs `GOOGLE_API_KEY`).
- Reset is automatic between cycles; each cycle's PR on the dogfood repo is closed by the next
  cycle's reset, so only the final PR per batch remains open (expected — the durable evidence is the
  archived report + committed trend row, not the PR).
- Budget ceilings (45 min / 5M tokens per run) apply per model; a slow-but-cheap config can trip the
  duration ceiling without being "wrong".
- `OPENMODEL_API_KEY` only reroutes `anthropic/*` traffic; neither config uses an `anthropic/*` tier,
  so it is a no-op for this matrix and is left as-is.

---

## 6. Risks

| Risk | Mitigation |
|---|---|
| Editing report/pipeline source mid-campaign contaminates later runs (tsx imports live source) | Freeze framework SHA: land SC1 + task doc, commit, run all 12 cycles, then do SC3 code. |
| A misconfigured run burns tokens on a doomed cycle | Canary the first cycle; abort the batch on exit 2 (usage) / 3 (precondition); exit 1 (regression) is valid data, not an abort. |
| Google tier trips the duration ceiling | Record as a legitimate comparison data point; raise `--max-duration-ms` only if needed for a fair cost read. |
