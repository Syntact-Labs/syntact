# Artifact-quality eval matrix — cross-family comparison (2026-07-12)

> **How to operate the harness (durable guide):** [`docs/development/eval-harness-runbook.md`](../development/eval-harness-runbook.md).
> This file is a dated point-in-time report of the **first cross-family** comparison batch. For the first
> (intra-family DeepSeek pro-vs-flash) batch see [`eval-matrix-2026-07-11.md`](./eval-matrix-2026-07-11.md).
>
> Task lineage: [task.109 — Artifact-quality eval harness + model comparison](../tasks/task.109.artifact-quality-eval-harness/task.109.artifact-quality-eval-harness.md).

This batch pushes the harness past its first (intra-family) read into a **cross-family** comparison: three
non-DeepSeek flagship coders as the code model against the established **n=3 DeepSeek-v4-pro baseline** — the
"more interesting read" the runbook's §9 flags. The grader (`SCORER_MODEL=deepseek-v4-flash`) and the
review/analysis tiers were held **identical to the 2026-07-11 batch**, so every new row differs only in the
`code=` axis and is directly comparable to the existing six.

## Setup (held fixed → only the code model varies)

| Axis | Value | Varied? |
|---|---|---|
| **code** (the axis under test) | `z-ai/glm-5.2`, `qwen/qwen3.7-max`, `moonshotai/kimi-k2.7-code` (all via OpenRouter) | ✅ one column each |
| review | `openrouter/deepseek/deepseek-v4-pro` | ❌ fixed (matches 07-11) |
| analysis | `openrouter/deepseek/deepseek-v4-flash` | ❌ fixed |
| **grader** (`SCORER_MODEL`) | `openrouter/deepseek/deepseek-v4-flash`, temperature 0, K=3, blind to code-model id | ❌ fixed ruler |
| scenario | `dogfood-story1` (`story.1.1`) | — |

**Gateway note.** The OpenModel gateway (which carries the newest GLM/Qwen/Kimi builds over the Anthropic
protocol) was **unfunded this session** — all three candidates returned `insufficient balance` on a smoke
call — so the code axis was routed through the **funded OpenRouter key** instead. Gateway choice does not
affect comparability: the grader is a separate, fixed OpenRouter/DeepSeek call. Before spending, all three
cross-family models passed the `gateway-smoke` harness for both **tool-calling** and **structured output**
(the two capabilities that actually break the pipeline).

## Results — 5-model comparison (dogfood-story1)

```
Artifact-quality comparison — scenario: dogfood-story1  (aggregated)
  code model                             runs  objective  rubric  weighted  test-real  qaCyc    tokens   spread
  openrouter/deepseek/deepseek-v4-pro       3     1.000    0.967    0.987      1.000     1.0    617040    1.00
  openrouter/z-ai/glm-5.2                   2     1.000    0.950    0.980      1.000     1.0    978414    1.00
  openrouter/moonshotai/kimi-k2.7-code      1     0.929    0.933    0.930      1.000     3.0   1543190    1.00
  openrouter/deepseek/deepseek-v4-flash     3     0.952    0.883    0.925      1.000     2.3   2589289    4.00
  openrouter/qwen/qwen3.7-max               1     0.857    0.750    0.814      1.000     5.0   2608918    0.00
```

GLM-5.2 per-run: 0.987 (rubric 0.967, 1.53M tok, 1 cyc) · 0.973 (rubric 0.933, 425k tok, 1 cyc) — both
accepted at **1 QA cycle**. Kimi and Qwen are **n=1** (first cross-family signal, not proof — see the caveat
below). GLM was deepened to **n=2**; a third run was stopped early, so it stands at n=2 vs the DeepSeek
baselines' n=3.

Per-run PRs on the dogfood sandbox: qwen → [#82](https://github.com/Gamaroff/syntact-dogfood/pull/82),
glm-5.2 → [#83](https://github.com/Gamaroff/syntact-dogfood/pull/83),
kimi-k2.7-code → [#84](https://github.com/Gamaroff/syntact-dogfood/pull/84).

## Read

- **GLM-5.2 reaches near-parity with the pipeline's own tuned primary.** Across n=2 GLM-5.2 landed at
  **weighted 0.980 vs DeepSeek-v4-pro's 0.987** — objective 1.000 in both, rubric 0.950 vs 0.967 — and
  **both runs converged in a single QA cycle** (its first run scored a dead-heat 0.987; the second 0.973).
  That a *cross-family* model comes within 0.007 of the DeepSeek-tuned pipeline's own primary is the standout
  result — the first time the harness has shown a non-DeepSeek model at peer quality. It pays ~**1.6× the
  tokens** on average (978k vs 617k; its cheaper run was 425k), so DeepSeek-v4-pro remains the better
  *practical* pick, but on output quality GLM-5.2 is a genuine peer. (n=2 vs the baseline's n=3 — a stronger
  signal than a single run, still worth one more to fully settle.)
- **Kimi-k2.7-code is solid mid-pack** — weighted 0.930, essentially level with DeepSeek-v4-flash (0.925) and
  ahead of it on convergence-adjusted objective, needing 3 QA cycles.
- **Qwen3.7-max is the weakest here** — weighted 0.814, and it needed **all 5 QA cycles** (hit the anti-loop
  cap) to accept. It still produced clean role/label tests (test-realness 1.0), so the miss is on
  correctness/maintainability rubric quality and convergence cost, not test smell.
- **Every model hit test-realness 1.000** — none reached for `data-*`/`getByTestId` scaffolding; the smell
  detector separated on quality, not on test style.
- **Quality ranking (weighted):** deepseek-v4-pro (0.987) ≳ glm-5.2 (0.980) > kimi (0.930) ≈
  deepseek-v4-flash (0.925) > qwen (0.814).

## Reliability finding surfaced by this batch (→ candidate follow-up task)

The first cross-family attempt at GLM-5.2 and Kimi-k2.7-code **both crashed at `review-story`** — a step that
runs the **fixed `deepseek-v4-pro` review tier** *before* the code model does any work (qaCycleCount=0,
tokenUsage=null, no PR). The error was identical on both:

```
step.review-story: reviewAgent (after 3 attempt(s)): agent returned no structured output
  (result.object was undefined) — the model produced no schema-valid object
```

Because `review-story` is upstream of `develop` and uses a **fixed** tier, this is **not** a GLM/Kimi quality
signal — it was a transient DeepSeek *empty-structured-output* flake during a provider-unstable window (the
matrix's grader ate an `EPIPE` in the same window and rode it out via `withTransportRetry`). The two crashed
rows were discarded and the cells re-run; both then **accepted cleanly** (terminalReason `completed`).

The gap worth capturing: `reviewAgent` treats a transient **empty structured output** as a hard failure —
3 attempts exhausted → the whole ~40-minute run dies with `terminalReason=null`. This is a **distinct**
failure mode from [[pipeline-transport-error-resilience]] (task.96, which classified *transport* errors as
`infra-error` and retried them): an empty-but-HTTP-200 response is neither a transport error nor a cause for
failover to the Google review fallback. A one-cell provider blip should not kill the run. Suggested:
classify "no schema-valid object after N attempts" as inconclusive/`infra-error` (not a substantive FAIL) at
the QA/review boundary, and/or fail over to the tier's committed fallback on repeated empty objects.

## Caveats

- **Cross-family cells are low-n.** DeepSeek pro/flash are n=3; **GLM-5.2 is n=2**, Kimi and Qwen are **n=1**.
  Low-n runs are a signal, not proof — models are non-deterministic and the QA loop varies. One more GLM run
  would fully settle the near-parity claim.
- **Grader held constant** (`deepseek-v4-flash`) — do not compare these weighted totals against any batch that
  changed `SCORER_MODEL`.
- **Same v1 gaps as 07-11:** AC coverage is `null` for live cells; multi-story build chains out of scope.

## Reproduce / extend

```bash
# The three cross-family cells (grader + review/analysis held fixed via .env):
npm run eval:matrix -- \
  --models openrouter/z-ai/glm-5.2,openrouter/qwen/qwen3.7-max,openrouter/moonshotai/kimi-k2.7-code \
  --scenarios story --k 3 --max-tokens 4000000
```
