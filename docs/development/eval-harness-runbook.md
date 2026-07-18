# Artifact-Quality Eval Harness — Runbook

> **What this is.** The operator's guide to measuring the **quality** of the code/artifacts the
> develop-story / develop-task pipelines generate, and to **comparing LLM code models on the same
> workload** — repeatably, with results recorded over time. Answers "how good is the generated code, and
> which model is better?", not just "did the pipeline exit 0?".
>
> Shipped in task.109 (PR #408). For the design rationale see
> [`docs/tasks/task.109.artifact-quality-eval-harness/`](../tasks/task.109.artifact-quality-eval-harness/);
> for a worked example + the first recorded benchmark see
> [`docs/testing/eval-matrix-2026-07-11.md`](../testing/eval-matrix-2026-07-11.md).

---

## 1. The mental model

Each run produces one **scorecard** (`src/mastra/evals/eval-scorecard.ts`) with two halves that combine into
a single 0–1 **weighted total** (60% objective / 40% rubric — objective anchors so a flaky grader can't swing it):

| Half | What it is | Needs a model? |
|---|---|---|
| **objective** | Deterministic signals: gate roll-up (typecheck/test/build/lint/format), coverage, the **test-realness heuristic** (role/label queries good, `data-*`/`getByTestId` bad), AC coverage, convergence cost (`qaCycleCount`, tokens). | No — zero tokens, same input → same score. |
| **rubric** | A **fixed** grader model (`SCORER_MODEL`) scores the diff 1–5 on correctness / test-quality / a11y / maintainability / standards. **Blind** to which code model produced the diff, temperature 0, **K-sample averaged** with the per-dimension spread recorded as a variance bound. | Yes — the grader (held constant across every comparison). |

**The comparison principle:** to compare code models fairly you **vary `MODEL_TIER_CODE`** and **hold
everything else fixed** — the review/analysis tiers *and* the grader. The grader is a constant ruler; the
only thing that changes between cells is the model that wrote the code. Quality differences are therefore
attributable to the code model.

Results accumulate in a committed trend, [`docs/testing/eval-scorecard-trend.jsonl`](../testing/eval-scorecard-trend.jsonl)
(one row per run, idempotent by `runId`), and are grouped for comparison by the model **fingerprint**
(`code=… review=… analysis=…`).

---

## 2. Prerequisites

Set in `.env` (loaded automatically by the `eval:*` npm scripts via `--env-file-if-exists`):

| Var | Purpose | Example |
|---|---|---|
| `OPENROUTER_API_KEY` | Serves DeepSeek/GLM/Qwen/etc. via the `openrouter/` prefix. | `sk-or-…` |
| `GOOGLE_API_KEY` | Needed if any tier/grader routes to `google/…`. | `AIza…` |
| `CRED_GAMAROFF_GIT_TOKEN` | Git token for the dogfood repo (clone/push/PR + reading PR diffs). **Note:** the repo's `.env` usually has a **valid** one even if you don't have personal creds. | `ghp_…` |
| `SCORER_MODEL` | The **fixed grader** model id. Hold this constant across a comparison. | `openrouter/deepseek/deepseek-v4-flash` |
| `MODEL_TIER_CODE` / `MODEL_TIER_REVIEW` / `MODEL_TIER_ANALYSIS` | The pipeline tiers. The matrix overrides `MODEL_TIER_CODE` per cell; review/analysis stay as set. | `openrouter/deepseek/deepseek-v4-pro` |

Model ids resolve through the gateway mappers, so `openrouter/<provider>/<slug>` works for any tier or the
grader (`npm run models:list` / `models:show` to inspect). See [[openmodel-gateway-routing]] for the gateway.

**Cost & time.** A live story cell runs the full dogfood pipeline: ≈ 0.7–1.5M tokens and ~10–40 min **per
cell**. A 2-model × story matrix is ≈ 1.5–3M tokens / 20–80 min. Bound it with `--max-tokens` per cell.
The `task.1` scenario is cheaper and faster than `story.1.1`.

---

## 3. The three things you'll do

### A) Run a live model comparison (the main event)

```bash
npm run eval:matrix -- \
  --models openrouter/deepseek/deepseek-v4-pro,openrouter/deepseek/deepseek-v4-flash \
  --scenarios story \
  --k 3 \
  --max-tokens 2000000
```

For each `{model × scenario}` cell it: resets the dogfood repo → runs the full pipeline with that
`MODEL_TIER_CODE` → captures the generated diff → scores it (objective + rubric) → appends a row to the
trend. At the end it prints a per-model comparison table.

| Flag | Meaning | Default |
|---|---|---|
| `--models a,b,c` | Code models to vary (one column each). **Required** for a live run. | — |
| `--scenarios task,story` | Workloads (run kinds). `task` = dogfood `task.1`, `story` = `story.1.1`. | `task,story` |
| `--k N` | Grader samples averaged per artifact (damps variance). | 3 |
| `--max-tokens N` | Per-cell token ceiling. | pipeline default |
| `--dry-run` | Re-score the **last captured** artifacts offline — **zero tokens** (objective only, no grader). Determinism check. | off |
| `--json` | Emit the comparison as JSON instead of a table. | off |

### B) Re-score offline with zero tokens (`--dry-run`)

```bash
npm run eval:matrix -- --dry-run --scenarios story
```

Re-scores whatever artifact was last captured for each scenario and re-emits the objective scorecard. Same
captured artifact → **byte-identical** objective score (the determinism guarantee). Useful after tuning the
objective weights, or to sanity-check the harness without spending tokens. (The grader is skipped in
dry-run; use `eval:grade-pr` below if you want a rubric score offline.)

### C) Re-grade an existing dogfood PR into a scorecard (`eval:grade-pr`)

When a live run already happened (or a matrix cell's inline capture missed), grade its PR directly — **no
pipeline re-run, no re-spend of pipeline tokens** (only the K grader calls):

```bash
# Find the archived report(s) for the run(s) you want to grade:
ls -t .e2e/archive/live/dogfood-story1/*.report.json

# Grade one or more PRs: <prNumber>:<archivedReportPath>
npm run eval:grade-pr -- \
  76:.e2e/archive/live/dogfood-story1/<ts>.<runId>.report.json \
  77:.e2e/archive/live/dogfood-story1/<ts>.<runId>.report.json
```

It fetches each PR's diff via the GitHub API, scores objective + rubric, appends to the trend, and prints
the comparison. The report supplies the run's `accepted` / `qaCycleCount` / `tokenUsage` / model attribution.

---

## 4. Where everything lives

| Path | What | Committed? |
|---|---|---|
| `docs/testing/eval-scorecard-trend.jsonl` | **The recorded benchmarks** — one row per scored run. | ✅ yes (the durable history) |
| `docs/testing/eval-matrix-<date>.md` | Human write-up of a comparison batch. | ✅ yes |
| `.e2e/live.<scenario>.report.json` | Latest run's report (overwritten each run). | ❌ gitignored |
| `.e2e/eval/<scenario>.record.json` | Latest captured diff (the eval record). | ❌ gitignored |
| `.e2e/archive/live/<scenario>/<ts>.<runId>.report.json` (+ `.record.json`) | Durable per-run archive (input to `eval:grade-pr`). | ❌ gitignored, local |

**Reading the trend row** (`src/mastra/evals/eval-scorecard.ts` → `evalScorecardTrendRowSchema`):
`codeModel` (the varied axis), `modelFingerprint` (grouping key), `objectiveScore`, `rubricScore`,
`weightedTotal`, `testRealness`, `acCoverage`, `qaCycleCount`, `tokenUsage`, `rubricSpread` (variance bound).
Append is **idempotent by `runId`**, so re-grading the same run never double-counts.

Quick look at the recorded benchmarks:

```bash
cat docs/testing/eval-scorecard-trend.jsonl | jq -c '{codeModel, objectiveScore, rubricScore, weightedTotal, tokenUsage, rubricSpread}'
```

---

## 5. Interpreting a comparison

```
Artifact-quality comparison — scenario: dogfood-story1
  code model                             runs  objective  rubric  weighted  test-real  qaCyc   tokens   spread
  openrouter/deepseek/deepseek-v4-pro       1     1.000    0.950    0.980      1.000     1.0    733756    1.00
  openrouter/deepseek/deepseek-v4-flash     1     1.000    0.933    0.973      1.000     1.0   1470936    3.00
```

- **weighted** is the headline quality score (higher = better). **objective** and **rubric** are its two halves.
- **spread** is the grader's largest per-dimension range across the K samples — a **variance bound**. A high
  spread means the grader was inconsistent on that artifact; treat its rubric score with more caution.
- **tokens** / **qaCyc** are efficiency, not quality — but a model that reaches the same quality for **half
  the tokens** (as `deepseek-v4-pro` did above) is the better practical choice.
- **n matters.** One run per model is a signal, not proof — models are non-deterministic and the QA loop
  varies. Accumulate more runs (re-run the matrix; rows append to the trend) to tighten the read.

---

## 6. Under the hood (worth knowing)

- **Capture is clone-independent.** The develop workflow sweeps its own working clone *before* the runner
  regains control, so the generated diff is captured by fetching the pushed **PR diff via the GitHub API**
  (`scripts/e2e/pr-diff.ts`), product-scoped via `filterUnifiedDiff` (excludes `docs/`, `.e2e/`). Capture is
  opt-in behind `E2E_EVAL_CAPTURE=1`, which the matrix sets per cell; a normal `dogfood:cycle` is unaffected.
- **The grader never learns the code model.** `buildRubricPrompt` receives only the diff + ACs + coding
  standards, and `assertPromptBlind` throws if any compared-model id leaks into the prompt.
- **Attribution is reused, not reinvented** — `modelTierIds()` (id strings only, secret-safe) and the
  `code=… review=… analysis=…` fingerprint from `live-report.ts`.

---

## 7. Caveats & known gaps

- **Small n.** Results are per-run; non-determinism means single runs can mislead. Prefer ≥3 runs per model
  for a decision.
- **The grader is itself a model** with variance — that's why it's temperature-0, K-sampled, and the spread
  is recorded. Keep `SCORER_MODEL` **constant** across any comparison you intend to read together; changing
  it re-baselines the rubric axis.
- **AC coverage is unscored for live cells (v1).** The dogfood work-item ACs live in the dogfood repo, so the
  objective AC-coverage signal is `null` (excluded from the weighted total) for live matrix cells. The pure
  `mapAcCoverage` is unit-tested; wiring the dogfood ACs in is a documented follow-up.
- **Multi-story build chains are out of scope (v1).** Only the clean-reset scenarios (`task.1`, `story.1.1`);
  the 1.2→1.4 chain needs merge-chaining develop (see [[dogfood-task1-fixture-fix-2026-07-11]]).

---

## 8. Troubleshooting

| Symptom | Cause / fix |
|---|---|
| `comparison — (no scorecards recorded yet)` | No trend rows for that scenario. If a live matrix ran, the inline capture may have missed — grade the PRs with `eval:grade-pr` (§3C). |
| `⚠ eval-capture: no working clone … no PR to fetch` | The run never opened a PR (early halt), so there's nothing to diff. Check the run's `terminalReason`. |
| `⚠ eval-capture: PR diff fetch failed` | `CRED_GAMAROFF_GIT_TOKEN` missing/expired, or the PR/branch was already torn down. Verify the token can read the dogfood repo. |
| Grader errors / empty output | `SCORER_MODEL` key missing or the model returned unparseable JSON — `generateStructured` retries + recovers fenced JSON; if it still fails, check the grader model id and provider key. |
| A cell shows `objective` lower than expected | A non-accepted run maps its gates to `fail` (penalised) by design — that's the regression-guard working, not a bug. |

---

## 9. Extending

- **More/other models:** add to `--models` (any `openrouter/…` slug the gateway serves). Cross-family picks
  (GLM, Qwen vs DeepSeek) give a more interesting read but may be less reliable on the pipeline.
- **Tune the weighting:** the objective sub-weights and the 60/40 objective:rubric split are named constants
  in `eval-scorecard.ts` (`OBJECTIVE_WEIGHTS`, `WEIGHTED_TOTAL_SPLIT`) — change them, then `--dry-run` to
  re-score the last artifacts and see the effect for free.
- **New scenarios:** the matrix currently maps `task`/`story` to the two committed dogfood configs; adding a
  scenario means adding a `KindConfig` in `dogfood-remote-core.ts`.

---

## Related

- Design + acceptance evidence: `docs/tasks/task.109.artifact-quality-eval-harness/`
- First recorded benchmark + the capture-bug story: `docs/testing/eval-matrix-2026-07-11.md`
- Determinism methodology it borrows from: `scripts/e2e/judge-replay.ts`
- Coding standards the grader scores against: `docs/architecture/concepts/coding-standards.md`
