# Artifact-quality eval matrix — first write-up (2026-07-11)

> **How to operate the harness (durable guide):** [`docs/development/eval-harness-runbook.md`](../development/eval-harness-runbook.md).
> This file is a dated point-in-time report of the first comparison batch — the runbook is the reusable process.
>
> Task: [task.109 — Artifact-quality eval harness + model comparison](../tasks/task.109.artifact-quality-eval-harness/task.109.artifact-quality-eval-harness.md)

This is the first dogfood write-up of the artifact-quality eval harness (task.109). It documents what the
harness measures, how to run it, the **offline determinism/ground-truth verification** that was performed,
and the **live ≥2-model matrix** results (n=3 per model — see "Live results" below).

## What the harness measures

Each run yields an `eval-scorecard` (`src/mastra/evals/eval-scorecard.ts`) with two halves:

- **objective** (deterministic, zero-token): gate roll-up, coverage, the **test-realness heuristic**
  (role/label queries vs `data-*`/`getByTestId` scaffolding), AC coverage, and convergence cost
  (`qaCycleCount`, `tokenUsage` from the `RunReport`). Same captured artifact → identical objective score.
- **rubric** (fixed grader, `src/mastra/evals/rubric-grader.ts`): the `SCORER_MODEL` grader scores the diff
  1–5 on correctness / test-quality / a11y / maintainability / standards, **blind to the code-model
  identity**, at temperature 0, **K-sample averaged** (default K=3) with the per-dimension spread recorded
  as the variance bound. The objective half anchors the weighted total (0.6 objective / 0.4 rubric) so a
  flaky grader cannot dominate.

The generated diff is captured **inside the live runner** (`run-e2e-live.ts`, opt-in `E2E_EVAL_CAPTURE`,
before the `finally` teardown deletes the branch and resets the clone) as an `eval-record`
(`src/mastra/evals/eval-record.ts`); `dogfood-cycle.ts` relocates it beside the archived report.

## How to run

```bash
# Live matrix — vary the CODE model, hold review/analysis + the fixed grader (SCORER_MODEL) constant:
npm run eval:matrix -- --models deepseek/deepseek-v4-pro,google/gemini-2.5-pro --scenarios story --k 3
#   (resolve real code-model ids via `npm run models:list`)

# Offline re-score of the last captured artifacts (zero tokens) — the determinism gate:
npm run eval:matrix -- --dry-run --json
```

Each cell sets `MODEL_TIER_CODE` and `E2E_EVAL_CAPTURE=1`, runs the existing dogfood cycle (reset → run →
capture), scores the artifact, and appends one row to the committed
[`eval-scorecard-trend.jsonl`](./eval-scorecard-trend.jsonl) (idempotent by `runId`). A per-model comparison
table (grouped on the reused `modelFingerprint`) is printed at the end.

## Verification performed (offline, this task)

The full harness was exercised offline against a **synthetic captured artifact** (no live tokens):

- **Determinism gate** — `eval:matrix --dry-run` re-scored the captured artifact twice and produced a
  **byte-identical objective scorecard** (`objective=1.000`), and the second run was **idempotent by runId**
  (no duplicate trend row).
- **Ground-truth (test-realness)** — the committed synthetic fixtures
  (`src/mastra/evals/test-realness-fixtures.ts`) prove the smell detector: the `data-*`/`getByTestId`
  fixture **scores strictly below** the role/label fixture (`eval-scorecard.spec.ts`,
  `rubric-grader.spec.ts`, `eval-matrix-core.spec.ts` — all green under `npm test`).
- **Comparison report** — the runner emits a per-model table grouped by model fingerprint from the trend.
- **Byte-unchanged normal runs** — capture + relocate are guarded (`E2E_EVAL_CAPTURE` / file-exists), so a
  normal `dogfood:cycle` with no eval flag is unchanged.

## Live results — ≥2-model comparison (n=3 per model, 2026-07-11/12)

The live matrix was run **three times per model**: `deepseek-v4-pro` vs `deepseek-v4-flash` as the code model
× `story.1.1`, k=3, holding review/analysis + the fixed grader (`deepseek-v4-flash`) constant, all via
OpenRouter. Every cell ran the full dogfood story pipeline and **accepted**. Scorecards committed to
[`eval-scorecard-trend.jsonl`](./eval-scorecard-trend.jsonl) (6 rows):

```
Artifact-quality comparison — scenario: dogfood-story1  (aggregated, n=3 each)
  code model                             runs  objective  rubric  weighted  test-real  qaCyc    tokens   spread
  openrouter/deepseek/deepseek-v4-pro       3     1.000    0.967    0.987      1.000     1.0    617040    1.00
  openrouter/deepseek/deepseek-v4-flash     3     0.952    0.883    0.925      1.000     2.3   2589289    4.00
```

Per-run (rubric / weighted / tokens / spread):
- **pro**: 0.95/0.980/734k/1 · 0.95/0.980/477k/1 · 1.00/1.000/640k/0 — tight and consistent.
- **flash**: 0.93/0.973/1.47M/3 · 0.82/0.862/4.50M/4 · 0.90/0.939/1.80M/2 — more variable, one run needed
  extra QA cycles (dragging its objective/convergence).

**Read:** **`deepseek-v4-pro` is the clearly better code model on this workload**, and the gap **widened with
more data** vs the n=1 snapshot (weighted 0.987 vs 0.925; was 0.980 vs 0.973):
- **Higher quality** — rubric 0.967 vs 0.883, objective 1.000 vs 0.952 (flash occasionally needs extra QA
  cycles → lower convergence).
- **~4× more token-efficient** — 617k avg vs 2.59M avg per run.
- **Fewer QA cycles** (1.0 vs 2.3 avg) and **lower grader variance** (max spread 1 vs 4).
- Both hit test-realness 1.000 (role/label tests, no `data-*` smell).

This is exactly the "which code model produces higher-quality output on the same task?" read the harness was
built for — grader held fixed and blind to the code-model identity. (n=3 per model; keep accumulating rows to
tighten it further.)

To reproduce / extend (~0.5–4.5M tokens per story cell — flash runs longer):

```bash
npm run eval:matrix -- --models openrouter/deepseek/deepseek-v4-pro,openrouter/deepseek/deepseek-v4-flash \
  --scenarios story --k 3 --max-tokens 2000000
```

> **Reliability note (follow-up).** In the n=3 batch, capture worked inline for all 6 cells (validating the
> PR-diff fix below), but the matrix's **grader call** hit a transient `EPIPE` on the two flash cells and lost
> their inline score — the matrix's `invokeGrader` isn't wrapped in the transport-retry the pipeline uses
> (`withTransportRetry`, task.96). Recovered losslessly by re-grading their archived PRs via
> `npm run eval:grade-pr`. Wrapping the matrix + `eval-grade-pr` grader calls in transport-retry is a small
> follow-up.

### Capture bug found + fixed (dogfooding payoff)

The first live run surfaced a real Phase-2 defect: the develop workflow **sweeps its own working clone
before `run.start()` returns**, so the runner's post-run `git diff` of the local clone found no clone
(`⚠ eval-capture: no working clone present`) and no artifact was captured. Fixed by making capture
**clone-independent** — when the local clone is gone, it fetches the pushed **PR diff via the GitHub API**
(the branch + PR still exist pre-teardown), product-scoped via `filterUnifiedDiff`. The two runs above were
scored retroactively from their PRs (#76, #77) with the same objective + fixed-grader path via the new
`npm run eval:grade-pr` tool (re-grade any dogfood PR into a scorecard without re-spending pipeline tokens).
