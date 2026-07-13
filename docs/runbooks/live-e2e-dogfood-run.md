# Runbook: Live e2e dogfood proof runs (+ multi-LLM comparison)

**Purpose:** Kick off a **real-token, real-repo** end-to-end run of the develop-task / develop-story
pipeline against `Gamaroff/syntact-dogfood` with one command, interpret the result, and run the same
scenario across different LLM configurations to compare outputs.
**Audience:** Anyone executing a live proof cycle (epic.16) or benchmarking model tiers against the
dogfood backlog.
**Last verified:** 2026-07-05 against `scripts/e2e/dogfood-cycle-core.ts`, `dogfood-cycle.ts`,
`run-e2e-live.ts`, `dogfood-reset.ts`, `dogfood-remote-core.ts`, `src/mastra/evals/live-report.ts` on
`develop` (RunReport **v5** / `modelTiers` automatic attribution, task.74; HITL gates + keep-open teardown,
task.82).

> This runbook covers the **packaged one-command cycle** (`npm run dogfood:cycle`, task.71). For the
> raw REST trigger against a running server, see
> [`trigger-develop-pipeline.md`](./trigger-develop-pipeline.md). For what the dogfood repo is and its
> invariants, see [`../development/syntact-dogfood-repo.md`](../development/syntact-dogfood-repo.md).

---

## Quick Reference

| Command | Runs | Cost |
|---|---|---|
| `npm run dogfood:reset -- --kind task --dry-run` | Zero-token preview of the reset step | Free |
| `npm run models:show` | Prints effective model tiers | Free |
| `npm run dogfood:cycle` | Full cycle: reset → live `developTaskWorkflow` run (scenario `dogfood-task1`) → archive → trend → analytics → findings | Real tokens + real PR on dogfood repo if accepted |
| `npm run dogfood:cycle:story` | Same, but `developStoryWorkflow` (scenario `dogfood-story1`) | Real tokens, pricier than task |
| `npm run dogfood:cycle -- --kind all` | Task cycle then story cycle | Highest cost |
| `npm run dogfood:cycle -- --dry-run` | Re-exercises the last **archived** report, no new live run | Free |
| `npm run dogfood:cycle -- --gates pre-finalise --keep-branches` | HITL cycle (task.82): suspends at the `pre-finalise` gate, leaves the PR **OPEN** for review (exit `4`) | Real tokens + a reviewable PR left open |
| `npm run pipeline -- --kind task --file 1 --gates pre-finalise` | Interactive HITL run: prompts approve/deny at `pre-finalise` in-terminal | Real tokens (against whatever repo you point it at) |
| `npm run e2e:live` / `e2e:live:story` | Raw underlying runner — no preflight/archive/trend/analytics | Real tokens, minimal output — prefer `dogfood:cycle` |

**Where results land:**

| Artifact | Path |
|---|---|
| Working report (overwritten each run) | `.e2e/live.<scenario>.report.json` |
| Durable archive (one per run; **CI force-commits it**, local stays uncommitted) | `.e2e/archive/live/<scenario>/<timestamp>.<runId>.report.json` |
| Committed trend log (cross-machine; **CI auto-commits**, local runs commit manually) | `docs/testing/live-trend.jsonl` |
| Findings (only on regression, exit 1) | `.e2e/findings/live.<scenario>.json` |
| Pipeline PR (on accepted runs) | Opened by the pipeline, then **auto-closed** when post-run teardown deletes its head branch — it persists in history as closed/unmerged (see teardown note below). With HITL (`--gates pre-finalise`) or `--keep-branches`, teardown is skipped and the PR stays **OPEN** for review (task.82) |

> **CI vs. local (task.76):** `e2e-live.yml` (CI) now runs the full `dogfood:cycle`/`dogfood:cycle:story`
> path and **auto-commits** the archived report + trend row on every run (guarded — no empty commits).
> Local/manual `dogfood:cycle` runs still archive locally only; committing the trend row locally remains a
> manual step.

**Analyze:** `npm run live-report` (flags: `--json`, `--scenario <name>`, `--since <ISO-date>`,
`--outlier-multiple <n>`; includes a `byModel` breakdown) · `npm run e2e:findings` (draft a fix-task
stub from a regression's findings) · `npm run smoke:agents -- --run` (pre-flight schema check before
spending tokens).

See below for full detail on prerequisites, step-by-step usage, and troubleshooting.

---

## What a live run is (and what it costs)

A live run drives the **real** `developTaskWorkflow` / `developStoryWorkflow` — real agents, real
model tokens, real pushes and PRs on the external `Gamaroff/syntact-dogfood` repo — then gates the
resulting `RunReport` on **structural invariants + budget** (`variant: 'live'`, structural diff mode).
It is deliberately tolerant of benign non-determinism (a QA `PASS↔CONCERNS` flip that still accepts
stays green) and hard-fails on: run not accepted, story PR not targeting its `feature/epic.{N}.*`
branch, or budget overrun.

> **Note (task.83):** the develop-task path formats its OWN generated artifacts (the impl report and
> co-located gate/qa/review/bug/dod files) **before** the QA judge runs `format:check`, so the pipeline
> no longer fails acceptance on its own unformatted implementation report. A prior batch (2026-07-07,
> `dogfood-task1`) returned `concerns-unfixable` at `qaCycleCount:1` on exactly that self-inflicted
> finding; that failure mode is now closed by an ordering fix in `qa-loop-body-step.ts` (a residual
> generated-artifact-only format CONCERNS is treated as re-evaluate, not terminal).

- **Budget ceilings (defaults):** 45 minutes / 5,000,000 tokens
  (`DEFAULT_MAX_DURATION_MS` / `DEFAULT_MAX_TOKENS` in `scripts/e2e/dogfood-remote-core.ts`).
  Override per run with `--max-tokens <n>` / `--max-duration-ms <n>`, or via env
  `E2E_LIVE_MAX_TOKENS` / `E2E_LIVE_MAX_DURATION_MS`.
- **Safety invariants:** the cycle never pushes to dogfood `develop`/`main`. If a merged pipeline PR
  already promoted a fixture to a terminal status, the reset **aborts (exit 3) before any tokens are
  spent** — fix that with a **revert PR on the dogfood repo**, never a hand-push
  ([core invariant](../development/syntact-dogfood-repo.md)).
- **Exit codes** (`CYCLE_EXIT`, `scripts/e2e/dogfood-cycle-core.ts`):
  `0` accepted + gate green · `1` not accepted or structural/budget regression (findings emitted) ·
  `2` CLI usage error · `3` precondition/reset failure (aborted before token spend) ·
  `4` **suspended** at an approval gate — PR left OPEN for review, awaiting a human decision (task.82).
  Exit `4` is a "human must act" outcome, **not** a failure: under `--kind all` the fold ranks it below
  `1`, so a sibling regression is never masked by a suspended run.

## Prerequisites

All read from `.env` (the npm scripts run with `--env-file-if-exists=.env`):

| Requirement | Detail |
|---|---|
| `DEEPSEEK_API_KEY` | The committed default primary is **DeepSeek** (`deepseek/deepseek-v4-*`) — set this to actually run on DeepSeek. Keyless-safe: if unset, the run does **not** error but silently falls over to the `google/*` fallback (so you'd be benchmarking Google, not DeepSeek). Confirm the effective tiers with `npm run models:show`. |
| `GOOGLE_API_KEY` | Required by the cycle preflight, and used by the committed `google/*` fallback (and by any `google/*` override). |
| `CRED_GAMAROFF_GIT_TOKEN` | GitHub PAT for the dogfood repo — classic scope `repo` + `workflow`, or fine-grained with Contents / Pull requests / Workflows read-write. |
| `CRED_GAMAROFF_GIT_USERNAME` | Recommended alongside the token. |
| Fixture is runnable | The target work item's frontmatter `status` on dogfood `develop` must be `ready-for-development` (the reset verifies this; terminal status → exit 3). |

> ⚠️ `OPENMODEL_API_KEY`, while set, **globally reroutes all `anthropic/*` model traffic** through the
> OpenModel gateway. Unset it unless that is intentional for the run you are comparing.

The cycle runs the workflow directly (via the spawned live runner) — **you do not need a running
server**. (Anyone triggering via REST instead must use `npm run build && npm run start`, never
`mastra dev` — see the [watcher gotcha](./trigger-develop-pipeline.md).)

## Step 1 — Preflight (zero-token)

Preview exactly what the reset would do, read-only:

```bash
npm run dogfood:reset -- --kind task --dry-run
npm run dogfood:reset -- --kind story --dry-run
```

The reset (task.71) makes the remote cleanly re-runnable: it closes leftover **open pipeline PRs**
(heads matching `feature/{task,story,epic}.*` only — human PRs are never touched), deletes leftover
feature branches matching the kind's teardown globs, and verifies the fixture status. Flags:
`--kind task|story`, `--dry-run`.

Optionally confirm which models the run will use:

```bash
npm run models:show
```

## Step 2 — Run a cycle

```bash
npm run dogfood:cycle              # task.1  → scenario dogfood-task1  (develop-task)
npm run dogfood:cycle:story        # story.1.1 → scenario dogfood-story1 (develop-story)
npm run dogfood:cycle -- --kind all   # task then story, reset between; worst exit code wins
```

One cycle = **reset → live run → archive → trend → analytics → findings**:

1. **Preflight** — missing `GOOGLE_API_KEY` / `CRED_GAMAROFF_GIT_TOKEN` aborts with exit 3, zero tokens.
2. **Reset** — as in Step 1 (skip with `--skip-reset` if you just ran it).
3. **Live run** — spawns `run-e2e-live.ts` (real workflow; `approvalGates` empty by default so the run is
   fully autonomous); in-`finally` teardown deletes pushed dogfood `feature/*` branches and resets the
   clone. With `--gates` (or `E2E_LIVE_APPROVAL_GATES`) set, the run instead **suspends** at the gate and
   teardown skips the branch deletion — see **Human-in-the-loop (HITL) runs** below.
4. **Archive** — durable copy of the report to `.e2e/archive/live/<scenario>/<ts>.<runId>.report.json`.
5. **Trend** — appends one idempotent-by-runId row to the **committed** `docs/testing/live-trend.jsonl`.
6. **Analytics** — prints the scenario summary (skip with `--no-analytics`).
7. **Findings** — on regression, emits findings JSON + a draft fix-task stub (task.67 loop).

Other flags (`scripts/e2e/dogfood-cycle-core.ts`): `--file <ref>` overrides the work-item ref (not
combinable with `--kind all`); `--dry-run` re-exercises the last archived report with zero tokens
(useful to sanity-check the pipeline of the cycle itself); `--gates <list>` / `--keep-branches` enable
HITL (below).

### Human-in-the-loop (HITL) runs (task.82)

> **Full procedure:** [`hitl-pr-approval-gates.md`](./hitl-pr-approval-gates.md) — enabling the gate on
> both drivers, the interactive approve/deny flow, and the end-to-end verification checklist. The summary
> below covers the dogfood-cycle knobs.

The pipeline has a mature opt-in approval-gate subsystem; this cycle surfaces it as a one-flag switch.
The gate reused for PR review is **`pre-finalise`** — it suspends at Stage 7, *after* the PR is opened
(Stage 4) and QA is green, but *before* the run accepts the work item, comments the DoD, and closes the
tracker issue. Two ways to drive it:

**A. Interactive (full approve/deny) — `npm run pipeline`:**

```bash
npm run pipeline -- --kind task --file 1 --gates pre-finalise
```

Runs the workflow in this terminal and, on the `pre-finalise` suspend, prints the DoD summary + PR URL and
prompts `Approve finalise? [y/N]` (+ an optional note). `y` ⇒ the run accepts as normal; anything else ⇒
**deny**: the run `bail()`s, the work item is left un-accepted, and the tracker is untouched. The `on-halt`
gate (continue/abort/override) is driven the same way. Gates also resolve from `PIPELINE_APPROVAL_GATES`.

**B. Headless "pause-and-leave-open" — the dogfood cycle:**

```bash
npm run dogfood:cycle -- --gates pre-finalise --keep-branches
```

The dogfood live runner cannot answer an interactive prompt mid-run, so HITL here is **pause-and-leave-open**:
the run **suspends** at `pre-finalise`, the runner logs the pending gate + PR URL + an interactive resume
hint, exits **`4`**, and — because the run is suspended (or `--keep-branches` / `E2E_LIVE_KEEP_BRANCHES` is
set) — teardown **skips the remote branch deletion**, so the PR stays **OPEN** on the dogfood pulls page for
you to review and merge on GitHub. (The local `docs/` fixture reset still runs — it is harmless clone
hygiene.) The next cycle's reset closes any leftover pipeline PR and sweeps the branch, so re-runnability is
preserved. `--keep-branches` on its own (no `--gates`) also leaves an accepted autonomous run's branch + PR
intact instead of tearing it down.

**Env knobs:** `PIPELINE_APPROVAL_GATES` (interactive default), `E2E_LIVE_APPROVAL_GATES` (cycle → runner,
forwarded automatically from `--gates`), `E2E_LIVE_KEEP_BRANCHES` (forwarded from `--keep-branches`). All
gate lists are comma-separated and validated — an unknown gate name fails loud (the four valid names:
`review-clarifications`, `qa-clarifications`, `pre-finalise`, `on-halt`). Unset ⇒ `[]` ⇒ fully autonomous,
byte-identical to today.

> **Always prefer `dogfood:cycle` over bare `npm run e2e:live`.** The standalone runner has no env
> preflight (a missing key surfaces mid-run, after token spend) and writes only the fixed-name,
> gitignored `.e2e/live.<scenario>.report.json` — no archive, no trend row, no analytics.

> **Story refs are bare numbers.** `1.1`, never the dotted `story.1.1.<name>` (misclassified as a
> directory → resolver HALT). Full paths also work via `--file`.

## Step 3 — Interpret the result

- **Exit 0** — run accepted, invariants + budget green. By default the pushed branches used by the run
  are torn down in the runner's `finally`, so the pipeline's PR is **auto-closed** by GitHub (branch
  deleted ⇒ PR closes, unmerged) — it does **not** stay open for merge. The PR remains visible in history
  for inspection. (This is why a plain accepted run leaves *no* open PR on the pulls page.) To leave the
  PR **open** for review instead, use the HITL path — `--gates pre-finalise` (suspend before accept, exit
  `4`) or `--keep-branches` (skip teardown of an accepted run). See **Human-in-the-loop (HITL) runs** in
  Step 2.
- **Exit 1** — not accepted or a structural/budget regression. Findings are at
  `.e2e/findings/*.json`, and a draft fix-task stub was emitted (`npm run e2e:findings`). Do **not**
  hand-fix the dogfood repo; fix the syntact pipeline or the dogfood fixture and re-run.
- **Exit 3** — precondition failure, no tokens spent. Most commonly a missing credential or a fixture
  flipped to a terminal status by a previously merged pipeline PR (fix via revert PR on dogfood).
- **Exit 4 (task.82)** — the run **suspended** at an approval gate (`--gates`/`E2E_LIVE_APPROVAL_GATES`).
  Tokens *were* spent up to Stage 7; the PR is **OPEN** for review and the run awaits your decision.
  Review/merge the PR on GitHub, or resume interactively with the printed hint
  (`npm run pipeline -- --kind <kind> --file <ref> --gates <list>`). This is not a failure — the next
  cycle's reset sweeps the leftover branch/PR before the following run.

Cross-run view at any time:

```bash
npm run live-report                       # per-scenario aggregates + ranked anomalies + per-stage analytics
npm run live-report -- --json             # machine-readable
npm run live-report -- --scenario dogfood-task1 --since 2026-07-01
```

`live-report` reads the local archive plus the committed trend rows, deduped by runId. Flags:
`--json`, `--scenario <name>`, `--since <ISO-date>`, `--outlier-multiple <n>`. Per-stage analytics
(durations, token deltas, stall stages — RunReport v4 `stageEvents`, task.73) are available only on
the machine holding the full archive; trend-only rows carry projections (`stageCount`,
`tokenCallsWithoutUsage`).

`live-report` also prints an **observer-scorer aggregate** (task.78 SC3) — the sampled
`gateConsistency` / `answerRelevancy` / `reviewCompleteness` scores the develop-story review/QA agents
emit, read from the local `./mastra.db` (`mastra_scorers`), grouped by scorer + agent with a low-mean
flag. It is **global** (not run- or model-correlated: scorer rows carry no pipeline runId yet — task.79
tracks that), and appears in both the human table and `--json` (`scorerScores`). An environment with no
`mastra.db` degrades to a single "no sampled scores" line, never an error.

## Multi-LLM comparison runs

The pipeline's models are selected per tier via `.env` overrides — the runner itself is
model-agnostic, so comparing LLMs is just repeated cycles under different configs:

1. Set the tier overrides (and the matching provider key) in `.env`, e.g.:

   ```bash
   # Config A — committed defaults (comment all MODEL_TIER_* lines): code+review deepseek-v4-pro,
   #            analysis -flash (task.80 raised the review tier to -pro; needs DEEPSEEK_API_KEY;
   #            falls back to google/* without it)
   # Config B — Google family. Keep the acceptance-gating review tier on -pro (task.80): a -flash judge
   #            drove develop-task non-acceptance. Roll review back to -flash only for a cost A/B.
   MODEL_TIER_CODE=google/gemini-2.5-pro
   MODEL_TIER_REVIEW=google/gemini-2.5-pro
   MODEL_TIER_ANALYSIS=google/gemini-2.5-flash
   ```

2. Confirm the effective tiers: `npm run models:show`.
3. Run the cycle(s): `npm run dogfood:cycle` and/or `npm run dogfood:cycle:story`.
4. **Repeat per config, then compare — attribution is automatic (task.74).** Each run records its
   effective per-tier config (code / review / analysis / structuredOutput, model **ids only**) in its
   `RunReport` (`volatile.modelTiers`, v5) and trend row — no hand-kept log. Read the per-model
   comparison off `live-report` — see **Model comparison (automatic)** below.

Notes for fair comparisons:

- Reset between runs is automatic (the cycle does it); each config should start from the same
  `ready-for-development` fixture state.
- DeepSeek / OpenModel tiers rely on the tool-call repair seam (on by default;
  `PIPELINE_TOOLCALL_REPAIR=0` disables) and the structured-output JSON-fence fallback — expect
  higher `tokenCallsWithoutUsage` (token totals are a documented undercount there).
- Budget ceilings apply per run regardless of model — a slower model can fail the duration ceiling
  without being "wrong"; consider `--max-duration-ms` for slow-but-cheap configs.

### Model comparison (automatic — task.74)

Model attribution is recorded automatically — no hand-kept log. To compare configs after running
cycles under each:

```bash
npm run live-report -- --scenario dogfood-task1        # human table with a byModel breakdown
npm run live-report -- --scenario dogfood-task1 --json  # byModel[] under each scenario; anomalies carry .model
```

The `byModel` breakdown groups runs by their tier-primaries fingerprint
(`code=… review=… analysis=… so=…`), so "which model accepts more reliably / faster / cheaper?" reads
straight off the report. Grouping is on primaries only — a committed fallback change never regroups
history. Fidelity caveat: the recorded config is the effective chain at run start; a mid-run fallback to
a secondary model (retry exhaustion) is not per-call attributed (out of scope, task.74 §3).

## After the run

- **Commit the trend row(s)** appended to `docs/testing/live-trend.jsonl` (they are the committed,
  cross-machine history) — each row now carries its `modelTiers` primaries, so the comparison survives
  across machines with no manual log. **On CI (`e2e-live.yml`) this is now automatic (task.76)** — the
  workflow force-adds the archived report + trend row and commits/pushes them itself. On a **local** run
  it remains a manual step: commit `docs/testing/live-trend.jsonl` yourself (the `.e2e/` archive stays
  local/uncommitted) if you want the row in the committed, cross-machine history.
- **First-proof bookkeeping (epic.16):** a green task cycle satisfies task.71 SC3 and provides the
  evidence to close `task.53.bug.4`; a green story cycle is develop-story's inaugural live-accept
  proof (task.70 SC5). Tick the deferred success criteria in those task docs and update
  `epic.16.live-dogfood-loop.md` progress.
- **On regression:** review `.e2e/findings/*.json`, promote the emitted stub into a real task
  (`npm run e2e:findings`), and leave the dogfood repo alone — the findings→task loop is the fix
  path.

## Troubleshooting

| Symptom | Cause | Fix |
|---|---|---|
| Exit 3 before anything ran | Missing `GOOGLE_API_KEY` / `CRED_GAMAROFF_GIT_TOKEN`, or fixture in terminal status | Set the key; or revert PR on dogfood to restore `ready-for-development` |
| Exit 2 immediately | Unknown/malformed flag | See flag list in Step 2 (note the `npm run x -- --flag` double-dash) |
| Resolver HALT "no story file in directory" | Dotted `story.1.1.<name>` ref | Use bare `1.1` or a full path via `--file` |
| Run green but late PR comments missing (REST path only) | Server ran under `mastra dev`; watcher restart killed the exporter | Use `npm run build && npm run start` ([runbook](./trigger-develop-pipeline.md)) |
| `expected object, received undefined` from a reasoning model | Structured output wrapped in prose/JSON fences | Handled by the repair seam; if disabled, re-enable (`PIPELINE_TOOLCALL_REPAIR` unset) |
| Token totals look too low | Provider calls without usage metadata | Expected undercount — check `tokenCallsWithoutUsage` in the report / trend row |

## CI variant

> **Status: DISABLED (2026-07-03).** The nightly GitHub Actions workflows are turned off to avoid
> consuming Actions minutes — `E2E Live (real-token dogfood)`, `E2E (closed-loop)`, `CI`, and
> `Harness (integration)` are all `disabled_manually`. **The nightly live run is optional** — it is a
> convenience, not a gate; local `npm run dogfood:cycle` is the source of truth. Nothing queues while
> disabled, so **no credits are spent**. Re-enable when ready:
>
> ```bash
> gh workflow enable "E2E Live (real-token dogfood)"   # + "E2E (closed-loop)" / "CI" / "Harness (integration)"
> gh workflow list --all                               # confirm state
> ```

`.github/workflows/e2e-live.yml` runs the same two scenarios nightly (05:00 UTC) and on manual
dispatch, but every job is **also** gated on the repo variable `RUN_E2E_LIVE == 'true'` — an
unconfigured fork/clone skips cleanly even when the workflow is enabled. To actually run it: re-enable
the workflow (above), set `RUN_E2E_LIVE=true`, add secrets `DEEPSEEK_API_KEY` (the committed default
primary) + `GOOGLE_API_KEY` (the committed fallback) + `CRED_GAMAROFF_GIT_TOKEN`
(+ optional `CRED_GAMAROFF_GIT_USERNAME`), then dispatch. CI uses the committed default (**DeepSeek**)
tiers — local `.env` overrides do not apply there; if `DEEPSEEK_API_KEY` is not set as a secret the run
falls back to the `google/*` fallback (so add it to actually exercise DeepSeek in CI).

> **Committed history (task.76):** every CI run — nightly or manual dispatch — now runs the full
> `dogfood:cycle`/`dogfood:cycle:story` path (not the raw `e2e:live` runner) and **auto-commits** the
> archived `RunReport` (`.e2e/archive/live/<scenario>/*.report.json`, force-added past the blanket `.e2e/`
> gitignore) plus the `docs/testing/live-trend.jsonl` row, in one guarded commit per job (no empty commits,
> hermetic `github-actions[bot]` identity, fetch+rebase push retry). So a re-enabled nightly run produces a
> permanent, full-fidelity paper trail in git history — not just an expiring artifact upload — and
> `npm run live-report` gets full per-stage analytics for CI-produced runs, not a trend-only projection.
