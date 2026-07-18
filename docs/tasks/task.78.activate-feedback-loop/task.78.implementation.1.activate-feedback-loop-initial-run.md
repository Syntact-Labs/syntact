# task.78 — Implementation Report (initial run)

**Date:** 2026-07-06
**Branch:** `feature/task.78.activate-feedback-loop`
**Framework SHA (matrix):** `7978c86` (frozen across all 12 live runs)

---

## Summary

Moved the (already-built) testing feedback loop from *proven-but-idle* to *fed*: gated the zero-token
closed-loop e2e on every push/PR, ran a deliberate 12-run multi-LLM benchmark matrix (the first real
DeepSeek-vs-Google comparison + the first-ever committed develop-story live proof), and surfaced sampled
observer-scorer scores in `live-report`. The campaign itself surfaced two substantive findings, each
promoted to a follow-up task (findings→task loop).

## Success criteria

| SC | Status | Evidence |
|---|---|---|
| SC1 — zero-token e2e gate per-change | ✅ Done | `e2e.yml` push (all branches) + PR triggers; trend-commit guarded to canonical runs. Commit `7978c86`. GitHub-level `gh workflow enable` flagged as the operator activation step (not auto-run — see Open items). |
| SC2 — multi-LLM matrix executed + committed | ✅ Done | 12 live runs (task+story × deepseek-v4 + gemini-2.5 × 3) + 2 historical rows in `docs/testing/live-trend.jsonl` (commit `5c5b5c7`). First committed develop-story live-accept. byModel write-up below. |
| SC3 — scorer scores surfaced | ✅ Done (aggregate) | `scorer-aggregate.ts` + `scorer-store.ts` + `live-report` section/`--json` (commit `6f172a5`). Per-run/model correlation deferred to task.79 (data limitation — see finding 1). |
| SC4 — docs + cadence | ✅ Done | Runbook updated (live-report scorer section); cadence recommendation below. |

## Benchmark result (the payoff)

`dogfood-story1` — **both models accept 100%**:

| Model | accept | tokens min/avg/max | duration | QA cycles avg/max |
|---|---|---|---|---|
| deepseek-v4-pro | 3/3 | 1.0M / **3.4M** / 6.2M | 426–1707s | 3.7 / 6 |
| gemini-2.5-pro | 3/3 | 314k / **399k** / 545k | 305–347s | 1.7 / 2 |

`dogfood-task1` — **unreliable for both**:

| Model | accept | tokens | duration | QA cycles |
|---|---|---|---|---|
| deepseek-v4-pro | 3/5 (incl. 2 historical) | 1.0–3.3M | 514–806s | 1.2 |
| gemini-2.5-pro | **0/3** | 403–665k | 325–419s | 1.0 |

**Reading:** for the story pipeline, gemini-2.5 is the clear economic winner — equal 100% acceptance at
~8.5× lower token cost, ~3.3× faster, half the QA cycles. One deepseek story run breached the 5M-token
budget ceiling (6.2M, 6 QA cycles) yet still completed — confirming the ceiling is a post-hoc gate, not a
mid-run stop. The task path is the weak link independent of model.

## Findings promoted to tasks

1. **Scorer rows are not run-correlated** → **task.79**. `mastra_scorers` has empty `resourceId`/`threadId`
   and a per-agent `runId`, so scores can only be aggregated globally, not per run/model. SC3 ships the
   global view; task.79 wires the correlation key.
2. **develop-task acceptance is unreliable (3/8)** → **task.80**. Finalise DoD blocks on unchecked AC
   checkboxes + an absent Progress Tracking / Dev Agent Record section, plus a QA-gate FAIL that recurs
   more under gemini (0/3) than deepseek (3/5). develop-story accepts 6/6 by contrast.

Additional quality signal (now visible via SC3, logged for task.80/79 follow-up): `review-completeness`
scored **0.00** (2 samples) and review `answer-relevancy` **0.45** — likely the scorer parser not matching
the model's review-output shape, or genuinely thin reviews.

## Cadence recommendation (SC4)

- Zero-token `e2e:file` now gates every push/PR — no cadence needed, it is continuous.
- The real-token dogfood cycle stays **manual/on-demand** (operator's Actions-minutes decision). Suggested
  rhythm: a small benchmark refresh (1 task + 1 story per active model config) whenever a pipeline-affecting
  change lands, committing the trend rows, so `byModel` and the anomaly detector keep a live distribution.

## Verification

- `npm test` (full suite) — green (see QA gate).
- `tsc --noEmit` — clean. `biome check` — clean on changed files.
- `live-report` human + `--json` render the scorer section against real data.
- 6 new `scorer-aggregate.spec.ts` cases; existing `live-report.spec.ts` unaffected (dynamic import keeps
  `@libsql/client` out of the static graph).

## Open items

- **GitHub activation:** re-enable the workflow at the platform level — `gh workflow enable "E2E
  (closed-loop)"` — after merge (the push trigger takes effect on `develop`). Intentionally NOT auto-run,
  since the operator disabled all CI on 2026-07-03 to save Actions minutes; this is their flip to make.
- Follow-ups task.79 (scorer run-correlation) and task.80 (develop-task acceptance) are authored + planned.
