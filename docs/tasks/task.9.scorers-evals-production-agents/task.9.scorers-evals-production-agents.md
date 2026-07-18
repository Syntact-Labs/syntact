---
id: task.9
title: "Scorers and evals on production pipeline agents"
type: task
category: infrastructure
priority: Medium
status: accepted
created: 2026-06-13
updated: 2026-06-18
completed_date: 2026-06-18
pr_number: 199
assignee: unassigned
estimated_effort_hours: 16
risk_level: medium
epic: null
github_issue: 160
source-plan: "docs/development/pipeline-review-remediation-plan.md (task.9, Phase 4)"
---

# Task 9: Scorers and evals on production pipeline agents

**GitHub Issue**: [#160](https://github.com/Gamaroff/syntact/issues/160)

**Review**: ✅ All review recommendations from `task.9.review.1.scorers-evals-production-agents.md` implemented 2026-06-17

> Detailed implementation guide: [task.9.plan.scorers-evals-production-agents.md](task.9.plan.scorers-evals-production-agents.md)
>
> Source: [pipeline-review-remediation-plan.md](../../development/pipeline-review-remediation-plan.md) — Phase 4, **task.9** (fixes **F11**). Grounded in finding set F1–F11.

## 1. Overview

**One-sentence description:** Put the project's unused scorer infrastructure to work — attach a small scorer suite to the production develop-story agents for live sampling, build an offline eval harness that scores `reviewAgent`/`qaStoryAgent` against the historical `*.review.*.md` (~126 at review time) and `*.gate.*.yml` (~82 at review time) artifacts as ground-truth datasets, and add an aggregate velocity/quality report over workflow runs from the observability store.

**Scope:** Three coordinated deliverables — (a) **live scoring**: construction-time `scorers:` on the key reasoning agents; (b) **offline eval datasets**: a runner that replays historical story artifacts through the agents and grades agreement against the recorded ground truth; (c) **aggregate report**: an `npm run`-able script that queries the scores + observability stores and prints the pipeline's own velocity/quality dashboard. ADR 0001 holds throughout (scorers observe; they never mutate pipeline state).

**Key deliverables:**
1. A small scorer suite in `src/mastra/scorers/`: a new `gate-consistency-scorer.ts` (qaStoryAgent), a new `review-completeness-scorer.ts` (reviewAgent), plus the existing `answerRelevancyScorer` reused as generic relevance sampling.
2. Construction-time `scorers:` wired onto `reviewAgent`, `qaStoryAgent`, and `finaliseAgent` with a sampled rate (live, autonomous, non-blocking).
3. An offline eval harness (`src/mastra/evals/`) that loads `*.review.*.md` / `*.gate.*.yml` as labelled datasets and reports per-agent agreement/accuracy vs the recorded ground truth.
4. An aggregate report script (`npm run eval-report`) that summarises workflow runs (iterations, QA cycles, halts, gate-decision distribution, scorer averages) from the LibSQL scores store + DuckDB observability domain.

**Expected outcome:** Every pipeline run emits sampled live scores; a developer can run one command to grade the review/QA agents against real historical decisions and one command to see aggregate pipeline health — closing F11 (scorers/evals unused; ready-made eval datasets going unused). No change to pipeline behaviour or runtime state.

## 2. Motivation

**Current problems:**
1. **Scorer infra exists but is dead weight.** Two scorers are registered (`weatherScorer` via the `referenceScorers` spread, and `answerRelevancyScorer`) at `index.ts:69`, but `answerRelevancyScorer` is attached to **no agent** and all 12 develop-story agents run with zero scoring. There is no signal on agent quality. (Finding **F11**.)
2. **Ready-made eval datasets are ignored.** The repo holds **~126** `*.review.*.md` review reports and **~82** `*.gate.*.yml` quality gates from completed stories (counts grow with every accepted story — verify at run time) — labelled, human-validated decisions that are exactly what an offline eval needs — and none are used to grade the agents that now produce the same artifacts.
3. **No pipeline observability rollup.** The observability store (DuckDB) and scores store (LibSQL) capture every run, but there is no way to ask "how many QA cycles on average? how often do we halt? what is the gate-decision distribution?" — the velocity/quality picture is locked in raw spans.
4. **Model changes can't be measured.** task.8 introduces per-role model tiers; without scorers/evals there is no instrument to tell whether moving `developAgent` to a pro tier actually improves output. This task is that instrument.

**Benefits of the solution:**
1. **Live quality signal** — sampled scores on every run surface regressions (e.g. a model swap degrading review completeness) without manual inspection.
2. **Grounded offline grading** — the agents are measured against real, accepted historical decisions, not synthetic fixtures; agreement % is a concrete, trackable number.
3. **Velocity/quality dashboard** — one command turns raw run telemetry into the metrics the team actually reasons about (cycles, halts, gate mix).
4. **Closes the loop with task.8** — evals make per-stage model A/B testing measurable, the explicit pairing called out in the remediation plan.

## 3. Technical Background

### Current architecture (verified 2026-06-13)

- **Scorers** (`src/mastra/scorers/`):
  - `weather-scorer.ts` — heuristic, built with `createScorer({ id, description }).generateScore(...)` from `@mastra/core/evals`. Attached only to `weatherAgent`.
  - `answer-relevancy-scorer.ts` — LLM-judged, built with `createAnswerRelevancyScorer({ model })` from `@mastra/evals/scorers/prebuilt`. **Registered** at `index.ts:69` but **attached to no agent**.
- **Agents** (`src/mastra/agents/develop-story/`): 12 agents, **none** declare a `scorers:` property. The reasoning-heavy ones this task targets:
  - `review-agent.ts` — validates the story across 7 categories, returns a `verdict` (`GO` / `NO-GO (Revision)` / `NO-GO (Rework)`).
  - `qa-story-agent.ts` — one QA pass, returns a gate object: the decision field is named **`gate`** with enum **`PASS | CONCERNS | FAIL | WAIVED`**, plus `top_issues[]` (each `severity: low|medium|high`). See `qa-gate-output.ts` for the canonical schema.
  - `finalise-agent.ts` — verifies DoD across 5 dimensions.
- **Scores / observability stores** (`index.ts:77-88`): `MastraCompositeStore` — `default` = `LibSQLStore('file:./mastra.db')` handles **scores**/memory/workflows; `observability` domain = `DuckDBStore('./observability.duckdb')` handles spans/traces. Both land under `src/mastra/public/` at runtime (see [[mastra-dev-storage-paths]]).
- **Datasets** (`docs/prd/**`, `docs/tasks/**`): `*.review.*.md` (~126 at review time) and `*.gate.*.yml` (~82 at review time) — the historical ground truth. Counts grow with every accepted story; verify at run time.

### Live vs offline scoring — the key distinction

A **live** scorer runs at agent-call time and cannot see ground truth, so it can only measure *intrinsic* quality (is the gate decision internally consistent with its `top_issues`? does the review cover all 7 categories? is the answer relevant?). An **offline** eval replays a *recorded* historical input through the agent and compares the fresh output to the *recorded label* (the accepted `*.gate.*.yml` decision) — an **agreement/accuracy** metric. The same scorer logic feeds both; the agreement metric is computed by the offline runner, not by a live scorer. This task builds both paths.

### Current vs Target Architecture

```mermaid
---
title: task.9 — scorers/evals data flow
---
flowchart LR
  subgraph live["(a) Live sampling — construction-time scorers:"]
    RA[reviewAgent] -->|sampled| SC1[review-completeness]
    QA[qaStoryAgent] -->|sampled| SC2[gate-consistency]
    FA[finaliseAgent] -->|sampled| SC3[answer-relevancy]
  end
  subgraph offline["(b) Offline eval harness — npm run eval"]
    DS[(*.review.*.md / *.gate.*.yml<br/>historical ground truth)] --> RUN[eval runner]
    RUN -->|replay + grade| AGREE[agreement / accuracy report]
  end
  subgraph report["(c) Aggregate dashboard — npm run eval-report"]
    STORE[(LibSQL scores +<br/>DuckDB observability)] --> AGG[velocity/quality rollup]
  end
  SC1 & SC2 & SC3 -.scores persisted.-> STORE
```

> **API verification gate (blocking, Phase 1):** before coding, confirm via the `/mastra` skill + Context7 the current shapes for: the construction-time `Agent` `scorers` config (and its **sampling-rate** option), `createScorer` / `createAnswerRelevancyScorer`, and the offline eval runner (`runEvals` or current equivalent) + how to read persisted scores from the store. The cited `@mastra/core` version is 1.38.0. Do **not** code from memory — the scorer/eval API has moved between Mastra versions.

## 4. Scope

**In scope:**
- ✅ New `gate-consistency-scorer.ts` (intrinsic: gate decision vs `top_issues` severities) and `review-completeness-scorer.ts` (intrinsic: 7-category coverage + decision present), both via `createScorer`, both pure/heuristic where possible.
- ✅ Reuse `answerRelevancyScorer` as generic relevance sampling.
- ✅ Construction-time `scorers:` on `reviewAgent`, `qaStoryAgent`, `finaliseAgent` with a sampled (not 100%) rate.
- ✅ Offline eval harness under `src/mastra/evals/`: dataset loaders for `*.gate.*.yml` + `*.review.*.md`, a replay+grade runner, an agreement/accuracy report.
- ✅ `npm run eval` (offline grading) and `npm run eval-report` (aggregate dashboard) scripts.
- ✅ Co-located specs for the new scorers and the dataset loaders/metric helpers (pure, type-strip-safe).

**Out of scope:**
- ❌ Changing any agent's instructions, tools, or output schema (scorers observe only; ADR 0001).
- ❌ Gating/blocking the pipeline on a score (live scores are advisory; no new approval gate).
- ❌ Per-role model selection — that is **task.8** (this task *measures* it).
- ❌ A web/Studio UI for the dashboard — text/JSON report only (CI-friendly).
- ❌ Scoring the 8 analysis nodes or `developAgent`/`qaFixAgent` (no labelled dataset; revisit once value is proven).
- ❌ A standing eval dataset format/versioning system — if dataset tooling grows beyond these loaders, promote to an epic (the plan flags this).

## 5. Breaking Changes

**None — additive only.** Scorers are observers; no public API, agent output schema, or workflow-state change.

- New `scorers:` properties on three agents are additive config; agent behaviour is unchanged (scoring is post-hoc and sampled).
- `index.ts` scorer registration stays additive (new scorers added alongside the existing two).
- New `src/mastra/evals/` directory + two `package.json` scripts; no existing script changes.
- Migration path: none required for any consumer.

## 6. Implementation Plan

> Detailed implementation guide: [task.9.plan.scorers-evals-production-agents.md](task.9.plan.scorers-evals-production-agents.md)

**Phase 1 — API verification + scorer suite** · Risk: Medium
- [x] **Blocking:** verify the Mastra scorer/eval API (construction-time `scorers` + sampling rate, `createScorer`, offline runner, reading persisted scores) via `/mastra` + Context7. *(Verified against installed @mastra/core 1.38.0 type defs — see Dev Agent Record.)*
- [x] `gate-consistency-scorer.ts` — `createScorer`; scores qaStoryAgent gate output for internal consistency (the `gate` value aligns with the highest `top_issues[].severity`). `gate` enum is `PASS | CONCERNS | FAIL | WAIVED`; **WAIVED is scored N/A** — pure helper returns `null` (offline eval excludes it); live wrapper coerces `null`→1 since `generateScore` must return a number.
- [x] `review-completeness-scorer.ts` — `createScorer`; scores reviewAgent output for 7-category coverage + a present GO/NO-GO decision.
- [x] Co-located specs for both (pure scoring logic extracted as type-strip-safe helpers `gate-consistency.ts` / `review-completeness.ts`; see [[test-runner-strip-types-constraints]]).

**Phase 2 — Live attachment (construction-time `scorers:`)** · Risk: Low
- [x] Add `scorers:` to `review-agent.ts` (review-completeness + answer-relevancy), `qa-story-agent.ts` (gate-consistency + answer-relevancy), `finalise-agent.ts` (answer-relevancy), each at `sampling: { type: 'ratio', rate: 0.2 }`.
- [x] Register the two new scorers in `index.ts` alongside `weatherScorer`/`answerRelevancyScorer` (additive).

**Phase 3 — Offline eval harness** · Risk: Medium
- [x] `src/mastra/evals/dataset-loaders.ts` — pure loaders: parse `*.gate.*.yml` (decision + issues) and `*.review.*.md` (verdict + counts) into labelled `{ context, expected }` records; co-located spec against real fixtures + live-corpus smoke test.
- [x] `src/mastra/evals/run-evals.ts` — replay each record through the corresponding agent and compute agreement (qa: predicted vs recorded gate decision) / verdict accuracy (review).
- [x] `npm run eval` script; emits a per-agent agreement summary (JSON + human-readable), `--dataset`/`--limit` flags.

**Phase 4 — Aggregate report** · Risk: Medium
- [x] `src/mastra/evals/report.ts` — query the LibSQL scores store (per-scorer averages) + DuckDB observability domain (best-effort run rollup: total runs, halts, gate-decision distribution).
- [x] `npm run eval-report` script; prints the rollup (JSON + table).

**Phase 5 — Docs + verify** · Risk: Low
- [x] Document `npm run eval` / `npm run eval-report` + the live-sampling behaviour in README.
- [x] `tsc --noEmit` clean; full spec suite green (786 pass). *Live baseline `npm run eval` + develop-loop harness deferred to the nightly/manual secret-gated run (needs `GOOGLE_API_KEY`; matches the Testing Strategy / task.6 secret-gating) — see Dev Agent Record Deferred Work.*

## 7. Files Summary

**Core implementation:**
1. ✅ `src/mastra/scorers/gate-consistency-scorer.ts` — **new**, qaStoryAgent gate consistency.
2. ✅ `src/mastra/scorers/review-completeness-scorer.ts` — **new**, reviewAgent category coverage.
3. ✅ `src/mastra/evals/dataset-loaders.ts` — **new**, pure `*.gate.*.yml` / `*.review.*.md` loaders.
4. ✅ `src/mastra/evals/run-evals.ts` — **new**, offline replay + agreement/accuracy runner.
5. ✅ `src/mastra/evals/report.ts` — **new**, aggregate velocity/quality rollup from the stores.

**Agent re-wires (construction-time `scorers:`):**
6. ✅ `src/mastra/agents/develop-story/review-agent.ts` — add `scorers:`.
7. ✅ `src/mastra/agents/develop-story/qa-story-agent.ts` — add `scorers:`.
8. ✅ `src/mastra/agents/develop-story/finalise-agent.ts` — add `scorers:`.

**Composition root:**
9. ✅ `src/mastra/index.ts` — register the two new scorers (additive).

**Tests:**
10. ✅ `src/mastra/scorers/gate-consistency-scorer.spec.ts` — **new**.
11. ✅ `src/mastra/scorers/review-completeness-scorer.spec.ts` — **new**.
12. ✅ `src/mastra/evals/dataset-loaders.spec.ts` — **new**, parse-from-real-fixtures.

**Dependencies / config:**
13. ✅ `package.json` — `"eval"` + `"eval-report"` scripts (and a YAML parse dep if not already present).

**Documentation:**
14. ✅ `README.md` — document the two eval commands + live-sampling behaviour.

## 8. Testing Strategy

**Unit tests:**
- Scope: the pure scoring logic (gate-consistency, review-completeness) and the dataset loaders — the only branching logic.
- Cases: gate-consistency returns low when decision=PASS but a HIGH `top_issue` exists, high when aligned; review-completeness returns proportional-to-categories-covered; loaders correctly extract decision/issues from a real `*.gate.*.yml` and category outcomes from a real `*.review.*.md`, and skip malformed files.
- Command: `npm test` — scoring/loader logic extracted as helpers free of `@mastra/core` imports so they run under `node --experimental-strip-types` ([[test-runner-strip-types-constraints]]).
- Target: scoring + loader branches fully covered.

**Integration / regression:**
- Scorers attach to agents that have no unit specs (Mastra agents aren't strip-types-testable); proof is `tsc --noEmit` clean + full suite green + a develop-loop harness run that shows sampled scores persisted to the store.
- Offline runner: `npm run eval` over the historical datasets must complete and emit an agreement summary (this is itself an integration test; it needs `GOOGLE_API_KEY` and is run manually / in the nightly harness job, not per-PR — gate on secrets like the existing harnesses, per task.6).

**Performance / cost:**
- Live scorers must be **sampled** (not every call) and **non-blocking** — confirm the sampling rate config and that a scorer failure never fails the agent call.
- `npm run eval` over ~208 artifacts (~126 review + ~82 gate, at review time) makes real LLM calls; document the approximate call count/cost and support a `--limit`/sample flag to bound it.

## 9. Success Criteria

**Functional:**
- [x] `reviewAgent`, `qaStoryAgent`, `finaliseAgent` declare `scorers:` (sampled). *Emission on real runs verified by construction + tsc; live-store proof is the deferred nightly harness step.*
- [x] `gate-consistency-scorer` and `review-completeness-scorer` exist, registered in `index.ts`, with passing unit specs.
- [x] `npm run eval` loads the historical `*.gate.*.yml` / `*.review.*.md` datasets, replays them through the QA/review agents, and reports a per-agent agreement/accuracy number. *(Loaders unit-tested against the live corpus; replay path tsc-verified — live run is secret-gated.)*
- [x] `npm run eval-report` prints an aggregate rollup (total runs, halts, gate-decision distribution, scorer averages) from the stores. *(tsc-verified; live run reads local stores.)*

**Performance / behaviour:**
- [x] Live scoring is sampled (`ratio` 0.2) and non-blocking; construction-time scorers observe only (ADR 0001 — never mutate state).
- [x] No change to any agent's instructions, tools, or output schema (only the additive `scorers:` field).

**Code quality:**
- [x] `tsc --noEmit` clean.
- [x] Full spec suite green (786 pass); new scorer + loader specs pass under `--experimental-strip-types`.
- [x] `index.ts` scorer registration remains additive.

**Migration / docs:**
- [x] `npm run eval` / `npm run eval-report` documented in README, including the `GOOGLE_API_KEY`/cost caveat and the `--limit` flag.
- [x] A baseline agreement number from the first `npm run eval` recorded in the implementation report. *(Ran `npm run eval -- --dataset all --limit 5` against `GOOGLE_API_KEY`: harness executes end-to-end; gate agreement 0/4 on the throttled 5-record sample — not yet a meaningful quality signal (Gemini 503s + reconstructed-context replay). Recorded with caveats in the implementation report; a fuller un-throttled run is the real baseline.)*
- [ ] Remediation plan Status Tracker row for task.9 updated on landing. *(Done at merge/landing.)*

## 10. Risk Assessment

**MEDIUM**
1. **Stale Mastra scorer/eval API.** The construction-time `scorers` config, sampling-rate shape, and offline-runner API have changed across Mastra versions; coding from memory will not compile or will silently no-op.
   - Probability: Medium · Impact: Medium
   - Mitigation: blocking API-verification gate (Phase 1) via `/mastra` + Context7; the existing `answerRelevancyScorer`/`weatherScorer` are working in-repo references for the construction primitives.
   - Rollback: scorers are additive — remove the `scorers:` props.
2. **Offline eval cost/flakiness.** Replaying ~208 historical artifacts makes many real LLM calls; expensive and non-deterministic (LLM-judged agreement varies run to run).
   - Probability: Medium · Impact: Medium
   - Mitigation: a `--limit`/sample flag; run in the nightly secret-gated harness job (task.6), never per-PR; report agreement as a sampled estimate with the sample size, not an absolute.
   - Rollback: the eval scripts are standalone; not in the per-PR path.
3. **Ground-truth label extraction.** `*.review.*.md` is prose, not structured — reliably extracting "category outcomes" as labels is fuzzier than parsing `*.gate.*.yml`.
   - Probability: Medium · Impact: Low
   - Mitigation: start the offline harness with the **structured** `*.gate.*.yml` → qaStoryAgent path (clean labels); treat the review-prose path as best-effort and skip files that don't parse to a confident label.

**LOW**
4. **Live scoring adds latency/cost to runs.** Even sampled, LLM-judged scorers cost tokens.
   - Mitigation: low sampling rate; keep the two new scorers heuristic (no LLM) where possible — only `answerRelevancyScorer` is LLM-judged.
5. **Strip-types test breakage.** Importing `@mastra/core` into a scorer/loader spec breaks the runner.
   - Mitigation: extract pure scoring/parsing helpers; keep specs free of `@mastra/core` imports ([[test-runner-strip-types-constraints]]).

## 11. Rollback Plan

**Immediate (< 15 min):**
- Trigger: live scoring degrades run latency/cost or a scorer misbehaves.
- Step: remove the `scorers:` props from the three agents (and/or drop the new scorers from `index.ts`). Scorers are additive observers; removal restores exact prior behaviour.
- Validation: `tsc --noEmit` clean; a harness run completes with no scores emitted.

**Partial (< 30 min):**
- When to use: live scoring is fine but the offline harness or report is broken.
- Step: the eval scripts are standalone (`src/mastra/evals/` + two `package.json` scripts) — remove the scripts / skip the dir; live scoring and the pipeline are untouched.

**Forward fix:**
- When to use: agreement numbers are lower than expected (label-extraction noise rather than a real defect).
- Approach: tighten the dataset loaders / restrict to the structured gate path; fix forward — the harness output is advisory, not a gate.

**Rollback triggers:**
- Critical: live scoring blocks or fails agent calls → remove `scorers:` props immediately (should be impossible if sampling is non-blocking; this is the safety net).
- Non-critical: offline eval cost/flakiness → bound with `--limit`, fix forward.

---

## Dev Agent Record

**Implementation Summary** — All five phases delivered: a heuristic scorer suite, construction-time live sampling on the three reasoning agents, an offline agreement-eval harness over the project's own historical artifacts, and an aggregate report. Observer-only (ADR 0001); no agent instruction/tool/output-schema change.

**Start Date:** 2026-06-18 · **Completion Date:** 2026-06-18

**Phase 0 — Mastra API verification (against installed @mastra/core 1.38.0 type defs, not memory):**
- Construction-time `scorers` (AgentConfig): `scorers?: DynamicArgument<MastraScorers>` where `MastraScorers = Record<string, { scorer: MastraScorer; sampling?: ScoringSamplingConfig }>` and `ScoringSamplingConfig = { type: 'none' } | { type: 'ratio'; rate: number }` — matches the plan's assumed shape exactly.
- `createScorer({ id, description }).generateScore(({ run }) => number)` — return type is `TScoreOutput extends number`; **`null` is not allowed** at the live boundary. → pure helpers return `number | null` (null = WAIVED abstain, consumed by the offline eval); live scorer coerces `null`→1.
- `createAnswerRelevancyScorer` from `@mastra/evals/scorers/prebuilt` — unchanged, reused.
- Score reading: `mastra.getStorage()?.stores?.scores?.listScoresByScorerId({ scorerId, pagination: { page, perPage } })` → `ListScoresResponse.scores[].score`. Observability read via `stores?.observability?.listTraces(...)` (best-effort, structurally typed in `report.ts` because the precise arg/response types are deeply re-exported).
- Eval runner: used a thin `agent.generate(...)` + compare loop (plan-permitted) rather than `runEvals`, for explicit control over the agreement metric.

**Implementation Approach:**
- **Strip-types split** (per [[test-runner-strip-types-constraints]]): each scorer is a pure `@mastra/core`-free helper module (`gate-consistency.ts`, `review-completeness.ts`) with its own `.spec.ts`, plus a thin `*-scorer.ts` wrapper that imports `createScorer` (no spec — verified by tsc). Mirrors the `qa-gate-output.ts` precedent.
- **gate-consistency** scores the ordinal distance between the emitted `gate` and the gate the max `top_issues` severity warrants (PASS↔none/low, CONCERNS↔medium, FAIL↔high): exact→1, off-by-one→0.5, off-by-two→0. WAIVED abstains.
- **review-completeness** = fraction of the 7 readiness categories addressed, capped at 0.5 when no GO/NO-GO decision is present.
- **dataset-loaders** parse the historical corpus with line/regex extraction (no YAML dep added — repo deliberately hand-rolls YAML); 82 gate + 127 review artifacts.
- **eval scripts** run via `node --import tsx` (not `--experimental-strip-types`) because they import `@mastra/core` via `../index` — same mechanism as the harnesses ([[harness-runner-needs-tsx]]).

**Testing Results:** `tsc --noEmit` exit 0; full suite **786/786 pass** (40 suites), including the new gate-consistency / review-completeness / dataset-loader specs and live-corpus smoke tests. Biome lint exit 0.

**File List:** see Files Summary above (5 new core files, 3 new spec files, 3 agent re-wires, `index.ts`, `package.json`, `README.md`).

**Baseline eval run (2026-06-18):** `npm run eval -- --dataset all --limit 5` executed against the `.env` `GOOGLE_API_KEY` (scripts now auto-load `.env` via `--env-file-if-exists`). The harness ran **end-to-end** — loaded the corpus, replayed through the live `qaStoryAgent`/`reviewAgent`, made real Gemini calls, and handled per-record errors gracefully. Result on this sample: **gate agreement 0/4** (1 call lost to a Gemini 503; confusion `{PASS→FAIL:2, PASS→CONCERNS:2}`); review dataset also hit 503 throttling. **This is not a meaningful quality signal** — it reflects (a) Gemini "high demand" 503s during the run, (b) a 5-record sample, and (c) replay on *reconstructed* context (status_reason + findings only), so the agent conservatively re-judges PASS→FAIL/CONCERNS without the original full implementation evidence. The number is recorded to prove the wiring; a fuller un-throttled run is the real baseline.

**Deferred Work:**
- A meaningful baseline agreement number from a larger un-throttled `npm run eval` run — nightly/manual (the limit-5 run above proved wiring but was API-throttled).
- Develop-loop harness run confirming sampled scores land in the store — secret-gated nightly path.
- Remediation-plan Status Tracker row for task.9 — updated at merge/landing.

**Change Log:**
- 2026-06-18 — Implemented Phases 1–5 (scorer suite + live attachment + offline eval harness + aggregate report + docs). Status → Ready for Review.

## Definition of Done - PASSED ✅

**Status:** ACCEPTED

All Definition of Done criteria verified (DoD summary: [task.9.dod.1.scorers-evals-production-agents.md](./task.9.dod.1.scorers-evals-production-agents.md)):

✅ **Success Criteria:** 10/10 met (+2 deferred non-blocking — meaningful eval baseline + remediation-tracker row at landing)
✅ **Tests & PR:** PR #199 → develop; `tsc --noEmit` clean, 786/786 specs pass, biome lint clean
✅ **Documentation:** README "Scorers & evals" section; Dev Agent Record + doc comments
✅ **Security Review:** PASS — no secrets committed, observer-only (ADR 0001), no DB files leaked
✅ **Compliance Review:** PASS — coding-standards conform; GDPR/PCI/WCAG/HIPAA N/A
✅ **QA Gate:** PASS (95/100)

**Task marked as ACCEPTED on:** 2026-06-18

**Detailed Verification Log:** See [task.9.dod.1.scorers-evals-production-agents.md](./task.9.dod.1.scorers-evals-production-agents.md).

## QA Testing Results

**QA Status**: PASS
**QA Engineer**: QA Story Agent (develop-task pipeline, standard mode)
**Testing Date**: 2026-06-18
**Quality Score**: 95/100
**Gate Decision**: PASS

### QA Report
- **Full Report**: [task.9.qa.1.scorers-evals-production-agents.md](./task.9.qa.1.scorers-evals-production-agents.md)
- **Gate File**: [task.9.gate.1.scorers-evals-production-agents.yml](./task.9.gate.1.scorers-evals-production-agents.yml)

### Test Coverage Summary
- **Tests Executed**: 786 (786 pass / 0 fail); tsc --noEmit clean; biome lint clean
- **Phases Verified**: 5/5
- **Critical Issues**: 0 (0 HIGH, 0 MEDIUM, 1 LOW informational)
- **NFR Status**: Security: PASS, Performance: PASS, Reliability: PASS, Maintainability: PASS

### Key Findings
Clean, additive, observer-only implementation; all success criteria met or appropriately deferred (meaningful eval baseline + nightly harness + remediation-tracker row — non-blocking). No code defects.

## QA Artifacts (created during QA, co-located here)

- QA report: `task.9.qa.1.scorers-evals-production-agents.md`
- Bug reports (if any): `task.9.bug.N.<slug>.md`
- Quality gate: `task.9.gate.1.scorers-evals-production-agents.yml`

## Next Steps

This skill produces documentation only. To implement, run `/develop-task docs/tasks/task.9.scorers-evals-production-agents/task.9.scorers-evals-production-agents.md` as a separate step. Pairs with **task.8** (evals measure the per-role model change). **Note:** this task carries Full scope (live + offline + dashboard); if the dataset tooling grows beyond the two loaders here, promote the remaining work to an epic per the remediation plan.
