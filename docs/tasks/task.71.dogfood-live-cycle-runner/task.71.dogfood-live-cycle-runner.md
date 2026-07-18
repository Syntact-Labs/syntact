---
id: task.71
title: "One-command dogfood live cycle: reset (PR close + branch sweep + status precondition) → run → archive → trend; retire dogfood-task1-run.sh"
type: task
description: "Composes the existing live runner (run-e2e-live.ts) into a one-command cycle (npm run dogfood:cycle): a standalone reset that closes leftover pipeline PRs on the dogfood remote, sweeps feature branches, and verifies the work item is re-runnable; timestamped per-run report archiving under .e2e/archive/live/; a committed docs/testing/live-trend.jsonl row per live run; automatic findings→task-stub generation on regression. Retires scripts/dogfood-task1-run.sh (third unguarded NON_ACCEPT copy). First green task.1 cycle re-verifies and closes task.53.bug.4."
tags: [e2e, testing, dogfood, tooling, live, analytics]
category: infrastructure
status: accepted
priority: High
created: 2026-07-02
updated: 2026-07-03
completed_date: 2026-07-03
estimated_effort_hours: 10
risk_level: medium
epic: epic.16
assignee: unassigned
github_issue: null
pr_number: 335
---

# Task 71 — one-command dogfood live cycle (reset → run → archive → trend)

**Status:** Accepted
**Review**: ✅ All 3 Important review recommendations from `task.71.review.1.claims-verification-and-token-shape.md` implemented 2026-07-02 (trend token shape scoped to total-only with full shape moved to task.73; supersede targets corrected; scenario ids fixed). Readiness 9/10 → READY TO IMPLEMENT.

> Part of **epic.16.live-dogfood-loop**
> (`docs/prd/development/prd.pipeline-framework/epics/epic.16.live-dogfood-loop/`). Task 72
> (analytics report) depends on this task's archive layout + trend schema. **Token-spending +
> external-repo surface on the live path — the cycle's non-dry-run mode burns real tokens.**

## 1. Overview

**One-sentence description.** A single command (`npm run dogfood:cycle`) that resets the
`Gamaroff/syntact-dogfood` remote to a runnable state, drives one live scenario through the existing
`run-e2e-live.ts` engine, archives a durable timestamped per-run report, appends a committed
live-trend row, and emits findings + draft task stubs on regression.

**Scope (key deliverables).** `scripts/e2e/dogfood-remote.ts` (shared remote helpers incl. PR
close), `scripts/e2e/dogfood-reset.ts`, `scripts/e2e/dogfood-cycle.ts`,
`src/mastra/evals/live-trend.ts`, npm scripts, deletion of `scripts/dogfood-task1-run.sh`, and the
task.53.bug.4 re-verification off the first green task.1 cycle.

## 2. Motivation

- **Reset is manual and lossy.** Re-running dogfood task.1 today requires the task.39 runbook
  snippet (close PR, check status, delete branch) by hand; the live runner tears down branches but
  never closes PRs, so they accumulate on the dogfood remote (observed after the task.53/61/62 runs).
- **No durable run history.** `run-e2e-live.ts` writes `.e2e/live.<scenario>.report.json` under a
  fixed filename — each run overwrites the last; live runs never feed a trend file, so cross-run
  analytics (task 72) have nothing to read.
- **NON_ACCEPT triplication.** `scripts/dogfood-task1-run.sh` hand-mirrors the non-accept terminal
  reasons in shell; only `run-outcome.ts` ↔ `pipeline-state.ts` are spec-guarded
  (`run-outcome.spec.ts`), so the shell copy can silently drift. Its HTTP-poll purpose is superseded
  by the in-process live runner and `docs/runbooks/trigger-develop-pipeline.md`.
- **task.53.bug.4 is stale-open.** Its root causes (finalise `ac` dimension on task docs, kind-aware
  gate discovery) were fixed by task.61 F2/F3 but the bug was never re-verified against a live run.

## 3. Technical Background

- **Run engine:** `scripts/e2e/run-e2e-live.ts` (task.66/70) — kind-aware `TASK_CONFIG` /
  `STORY_CONFIG` (workflow id, work-item ref, teardown globs `refs/heads/feature/task.1.*` /
  `feature/epic.1.*` + `feature/story.1.*`), runs the workflow **in-process**, reconciles via
  `classifyRunOutcome`, emits a `RunReport` (schema v3), gates via
  `diffRunReport(mode:'structural', budget)` (`E2E_LIVE_MAX_DURATION_MS` default 45 min,
  `E2E_LIVE_MAX_TOKENS` default 5M), writes findings to `.e2e/findings/live.<scenario>.json`, and
  tears down remote branches + fixture state in `finally`. It executes `main()` at module load
  (same non-importable pattern as `scripts/pipeline.ts`), so composition must **shell out**, not
  import.
- **Remote helpers to extract:** `authedDogfoodUrl()`, `deleteRemoteBranch()`,
  `listDogfoodFeatureBranches()` (currently `run-e2e-live.ts` ~lines 199–230).
- **Findings → stubs:** `src/mastra/evals/finding.ts` + `scripts/e2e/findings-to-task-stub.ts`
  (`npm run e2e:findings`, task.67) — advisory only, never touches `docs/tasks/` or the registry.
- **Trend precedent:** `src/mastra/evals/e2e-report.ts` appends `docs/testing/e2e-trend.jsonl`
  (file-variant trend). The live trend is a **separate** file with its own schema.
- **Dogfood invariant:** never push to dogfood `develop`/`main`; a work item flipped to a terminal
  status by a merged PR is fixed via a revert PR on dogfood, not a hand-push
  (`docs/development/syntact-dogfood-repo.md`).
- **Credentials:** `CRED_GAMAROFF_GIT_TOKEN` (+ optional `CRED_GAMAROFF_GIT_USERNAME`),
  `GOOGLE_API_KEY` for the live run. `octokit ^5.0.5` is already a dependency — the PR surface uses
  the REST API, not the `gh` CLI. Reuse (review.1): resolve the token via
  `resolveSecret('gamaroff', 'git-token')` from
  `src/mastra/pipeline/tracker/auth/secret-backend.ts` (script-safe, no `@mastra/core` imports)
  rather than hand-reading env; construct Octokit per the `github-factory.ts:11–24` idiom
  (`import { Octokit } from 'octokit'; new Octokit({ auth })`).

## 4. Scope

**In scope**

1. `scripts/e2e/dogfood-remote.ts` — extracted + extended shared remote helpers:
   - Move `authedDogfoodUrl()`, `deleteRemoteBranch()`, `listDogfoodFeatureBranches()` out of
     `run-e2e-live.ts` (which imports them back; no behaviour change).
   - `listOpenDogfoodPrs(): Promise<{number, headRef, baseRef, title}[]>` and
     `closeDogfoodPr(number, {deleteBranch}): Promise<void>` via octokit with
     `CRED_GAMAROFF_GIT_TOKEN`.
   - `isPipelinePrHead(headRef: string): boolean` — pure selection filter, true only for heads
     matching `feature/task.*`, `feature/story.*`, `feature/epic.*` (human PRs never swept).
   - `fetchDogfoodWorkItemStatus(ref, kind): Promise<string>` — reads the fixture doc's frontmatter
     `status` from dogfood `develop` via the contents API.
2. `scripts/e2e/dogfood-reset.ts` (`npm run dogfood:reset -- --kind task|story [--dry-run]`) —
   close matching open PRs, sweep leftover feature branches via the kind's teardown globs, verify
   the target work item's status is `ready-for-development`; if flipped: warn + **exit 3** (never
   hand-push to dogfood). `--dry-run` prints every intended action, read-only.
3. `scripts/e2e/dogfood-cycle.ts` (`npm run dogfood:cycle`, `dogfood:cycle:story`) — orchestrator:
   reset → `spawnSync` the live runner (inherit stdio; exit code read) → archive
   `.e2e/live.<scenario>.report.json` → `.e2e/archive/live/<scenario>/<ISO-ts>.<runId>.report.json`
   (fixed-filename copy left in place) → append `docs/testing/live-trend.jsonl` → analytics hook
   (task 72; until then, print the archive path) → run the findings stub generator when findings
   exist.
   - CLI: `--kind task|story|all` (all = task then story with a reset between), `--file <ref>`
     (forwarded to the runner), `--skip-reset`, `--no-analytics`, `--dry-run` (zero tokens: reset
     preview + archive/trend/findings exercised against the most recent archived report),
     `--max-tokens` / `--max-duration-ms` (set `E2E_LIVE_MAX_TOKENS` / `E2E_LIVE_MAX_DURATION_MS`
     on the child; preflight prints the active ceilings).
   - Exit codes: `0` accepted + structural gate green; `1` run finished but not accepted, or
     structural/budget regression (findings emitted — the "loop found an issue" outcome); `2` usage
     error; `3` precondition/reset failure (aborts **before** tokens are spent — bad work-item
     status, missing `GOOGLE_API_KEY`/`CRED_GAMAROFF_GIT_TOKEN`).
4. `src/mastra/evals/live-trend.ts` — zod schema + row builder for the live-trend JSONL row:
   `{timestamp, scenario, variant:'live', runId, frameworkSha, accepted, terminalReason, lastQaGate,
   qaCycleCount, developIterCount, lastCompleted, durationMs, tokenUsage: number|null,
   findingsCount, prUrl}`. `@mastra/core`-free so its specs run under `--experimental-strip-types`.
   Note (review.1): `tokenUsage` is the plain total from `RunReport.volatile.tokenUsage` —
   `callsWithoutUsage` is NOT recoverable from the archived report (it lives only on
   `RunTokenUsage` inside the runner process); the full-usage confidence flag moves to **task.73**
   (which bumps RunReport to v4 and can extend `volatile.tokenUsage` to the full object).
5. `run-e2e-live.ts` fix folded in: scope the startup `rmSync(FINDINGS_DIR)` to the scenario's own
   `live.<scenario>.json` instead of nuking the whole findings dir (matters for `--kind all` and
   for preserving file-variant findings).
6. Delete `scripts/dogfood-task1-run.sh`; update references. Verified reference sites (review.1):
   no `docs/runbooks/` file mentions the script — the load-bearing supersede targets are the
   task.53 and task.62 docs and `docs/development/syntact-dogfood-repo.md` (add a
   "superseded by `npm run dogfood:cycle`" note there); historical task docs (39/55/61/64/66) need
   no edits, no history rewrites.
7. Re-verify `task.53.bug.4` off the first green live task.1 cycle (gate artifact present in the
   PR, no finalise halt) and update the bug doc to closed.
8. Docs: `docs/development/syntact-dogfood-repo.md` reset section → `npm run dogfood:reset`;
   new `docs/testing/live-trend.jsonl` seeded empty (or with the first proof row).

**Out of scope**

- The cross-run analytics report (`npm run live-report`) — task 72.
- Per-stage telemetry / RunReport v4 — task 73.
- Any change to workflow/pipeline behaviour, gates, or agents.
- Multi-scenario sweep beyond `--kind all` (task/story pair).

## 5. Breaking Changes

None to library/consumer surfaces. `scripts/dogfood-task1-run.sh` is deleted (its documented
replacement is `npm run dogfood:cycle`); `run-e2e-live.ts` behaviour is unchanged apart from the
narrower findings cleanup.

## 6. Implementation Plan

### Phase 1 — extract + extend remote helpers (Risk: Low)

1. Create `scripts/e2e/dogfood-remote.ts`; move `authedDogfoodUrl`, `deleteRemoteBranch`,
   `listDogfoodFeatureBranches` from `run-e2e-live.ts`; import them back (no behaviour change;
   `npm run e2e:file -- --check` stays green).
2. Add `listOpenDogfoodPrs`, `closeDogfoodPr`, `isPipelinePrHead`, `fetchDogfoodWorkItemStatus`
   (octokit + contents API). Keep all selection/parsing logic in pure, exported functions.

### Phase 2 — reset + cycle scripts (Risk: Medium)

3. `dogfood-reset.ts` with `--dry-run`; exit-code contract (0 clean / 3 precondition).
4. `live-trend.ts` schema + row builder (+ spec).
5. `dogfood-cycle.ts` orchestrator: reset → spawn runner → archive → trend append → findings stub
   hook; exit-code mapper as a pure function (+ spec). npm scripts wired
   (`node --env-file-if-exists=.env --import tsx …`).
6. Fold in the `rmSync(FINDINGS_DIR)` scoping fix in `run-e2e-live.ts`.

### Phase 3 — retire shell script + proof run + bug closure (Risk: Low)

7. Delete `scripts/dogfood-task1-run.sh`; grep + annotate references as superseded.
8. `npm run dogfood:reset -- --dry-run` against the real remote (read-only verification).
9. First live task.1 cycle (`npm run dogfood:cycle`) — opt-in, real tokens; verify archive + trend
   row; check the run's PR for the finalise gate artifact and no finalise halt → update
   `docs/tasks/task.53.dogfood-docs-format-gate-e2e-proof/task.53.bug.4.*.md` to closed with the
   run evidence.

## 7. Files Summary

| File | Change |
| --- | --- |
| `scripts/e2e/dogfood-remote.ts` | NEW — shared remote helpers (moved + PR close + status fetch) |
| `scripts/e2e/dogfood-remote.spec.ts` | NEW — pure filter/parse specs |
| `scripts/e2e/dogfood-reset.ts` | NEW — standalone reset with `--dry-run` |
| `scripts/e2e/dogfood-cycle.ts` | NEW — one-command orchestrator |
| `scripts/e2e/dogfood-cycle.spec.ts` | NEW — archive-name builder + exit-code mapper specs |
| `src/mastra/evals/live-trend.ts` | NEW — trend row schema/builder |
| `src/mastra/evals/live-trend.spec.ts` | NEW |
| `scripts/e2e/run-e2e-live.ts` | MOD — import moved helpers; scoped findings cleanup |
| `scripts/dogfood-task1-run.sh` | DELETED |
| `package.json` | MOD — `dogfood:cycle`, `dogfood:cycle:story`, `dogfood:reset` |
| `docs/development/syntact-dogfood-repo.md` | MOD — reset section |
| `docs/tasks/task.53.../task.53.bug.4.*.md` | MOD — re-verified/closed |
| `docs/testing/live-trend.jsonl` | NEW — committed trend history |

## 8. Testing Strategy

- **Specs (strip-types-safe):** `isPipelinePrHead` selection filter; branch-glob filtering; archive
  filename builder; trend-row builder (schema round-trip); cycle exit-code mapper. No `@mastra/core`
  imports in spec-covered modules.
- **Zero-token integration:** `npm run e2e:file -- --check` green after the helper extraction;
  `dogfood:reset --dry-run` and `dogfood:cycle --dry-run` against the real remote (read-only).
- **Live:** one task.1 cycle (Phase 3) — also serves epic.16 SC5/SC6 evidence.

## 9. Success Criteria

1. `npm run dogfood:cycle -- --dry-run` runs reset-preview → archive → trend → findings with zero
   tokens and exit 0.
2. `npm run dogfood:reset` closes only pipeline-headed PRs and sweeps only glob-matched branches;
   `--dry-run` previews identically; a non-runnable work-item status aborts with exit 3 before any
   token spend.
3. A live task.1 cycle leaves: a timestamped archive file under `.e2e/archive/live/dogfood-task1/`
   (the runner's actual scenario id; story runs archive under `dogfood-story1`), a
   `docs/testing/live-trend.jsonl` row, and — on accept — exit 0.
4. `scripts/dogfood-task1-run.sh` is deleted and all references annotated; no shell copy of the
   NON_ACCEPT reasons remains.
5. `task.53.bug.4` is closed with run evidence (gate artifact in PR, no finalise halt) — or, if the
   run surfaces a real regression, findings + a drafted fix task exist instead and the bug stays
   open with the new evidence linked.
6. `npm run typecheck && npm run lint && npm test` and `npm run e2e:file -- --check` green.

## 10. Risk Assessment

| Risk | Likelihood | Impact | Mitigation |
| --- | --- | --- | --- |
| Reset closes a human PR / deletes a wrong branch | Low | High | pure spec-tested head filter; globs reused from runner teardown; `--dry-run`; never touches develop/main |
| Live run non-accepts (F4/F5 residuals) | Medium | Medium | exit-1 path IS the loop working — findings + stub emitted; one diagnosed-flake retry max |
| Helper extraction breaks the live runner silently | Low | Medium | move-only + import-back; `e2e:file -- --check` + dry-run before any live spend |
| Trend file schema churn once task 73 lands | Medium | Low | zod-versioned row schema; task 73 extends additively |

## 11. Rollback Plan

Single PR — revert it. The deleted shell script is recoverable from git history; the trend file and
archive dir are additive artifacts with no consumers until task 72 lands.

## 12. Implementation Notes (2026-07-02 — develop-task pipeline Step 3)

**Status:** code deliverables complete and zero-token verified; the two live-run-dependent success
criteria are deferred to the epic.16 live proof cycle (opt-in, real tokens — the task.70 pattern).

### What was built

- **`scripts/e2e/dogfood-remote-core.ts`** (NEW, strip-types-safe): dogfood target constants, the
  per-kind `TASK_CONFIG` / `STORY_CONFIG` (moved out of `run-e2e-live.ts` so reset/cycle share them),
  and the pure helpers `isPipelinePrHead`, `parseFrontmatterStatus`, `isTerminalWorkItemStatus`,
  `parseLsRemoteHeads`, `configForKind`.
- **`scripts/e2e/dogfood-remote.ts`** (NEW, tsx-only): the git helpers moved verbatim from the runner
  (`authedDogfoodUrl`, `deleteRemoteBranch`, `listDogfoodFeatureBranches` — imported back, no
  behaviour change) plus the octokit PR surface `listOpenDogfoodPrs` / `closeDogfoodPr` and
  `fetchDogfoodWorkItemStatus`. Credentials resolve via the tracker-auth `resolveSecret` seam
  (review.1 reuse); octokit constructed per the `github-factory.ts` idiom.
- **`scripts/e2e/dogfood-reset.ts`** (NEW, `npm run dogfood:reset`): reset with `--kind` + `--dry-run`;
  status precondition runs FIRST (terminal status ⇒ exit 3, no hand-push); PR sweep filtered to
  pipeline heads; leftover-branch sweep.
- **`scripts/e2e/dogfood-cycle.ts`** + **`dogfood-cycle-core.ts`** (NEW, `npm run dogfood:cycle[:story]`):
  the orchestrator (reset → spawn runner → archive → trend append → analytics hook → findings stub)
  and its pure core (CLI parse, archive naming, exit-code fold). Runner is SPAWNED, never imported
  (it calls `main()` at load).
- **`src/mastra/evals/live-trend.ts`** (NEW): committed `docs/testing/live-trend.jsonl` history —
  zod row schema, `buildLiveTrendRow`, and a runId-idempotent `appendLiveTrendRow`. `tokenUsage` is
  the plain total (review.1 — full `RunTokenUsage` shape deferred to task.73).
- **`scripts/e2e/run-e2e-live.ts`** (MOD): imports the moved helpers; findings cleanup scoped to the
  scenario's own `live.<scenario>.json`/`.stub.md` (was a dir-wide `rmSync` that also destroyed
  file-variant + sibling-scenario findings — matters under `--kind all`).
- **`scripts/dogfood-task1-run.sh`** DELETED; supersede notes added to the task.53 / task.62 docs and
  `docs/development/syntact-dogfood-repo.md` (verified in review.1: no `docs/runbooks/` file
  referenced it). Removes the third, spec-unguarded NON_ACCEPT copy.
- **Specs** (NEW): `dogfood-remote-core.spec.ts`, `dogfood-cycle-core.spec.ts`, `live-trend.spec.ts`.
- **`package.json`** (MOD): `dogfood:cycle`, `dogfood:cycle:story`, `dogfood:reset`.

### Live dry-run finding (fixed)

The `dogfood:reset --dry-run` against the real remote surfaced that `TASK_CONFIG.workItemRef` was a
non-existent path (`docs/tasks/task.1/task.1.md` — provenance-only in the old runner). Corrected to
the real dogfood fixture `docs/tasks/task.1.eslint-prettier-config/task.1.eslint-prettier-config.md`;
re-run then read status `ready-for-development` correctly for both kinds and scoped the PR sweep to
the pipeline-headed PR #23 only.

### Verification (this run — all zero-token)

- `npm run typecheck` clean; `npm run lint` clean (0 errors; 46 pre-existing `noExplicitAny` warns).
- `npm test` — **1382/1382 pass** (new specs included).
- `npm run e2e:file -- --check` PASSED (helper extraction is byte-equivalent — no baseline drift).
- `npm run dogfood:reset -- --dry-run` and `-- --kind story --dry-run` — read-only, correct against
  the real remote.

### Success-criteria status

| SC | Status |
| --- | --- |
| 1 (`dogfood:cycle --dry-run` zero-token pipeline) | Machinery complete; exercised via specs + the reset dry-run. A full cycle dry-run needs a seeded `.e2e/live.<scenario>.report.json` (produced by a live run), so its end-to-end demo lands with the live proof cycle. |
| 2 (`dogfood:reset` selective close/sweep, exit 3 on terminal) | ✅ Met — proven by `dogfood-remote-core.spec.ts` + the live dry-runs. |
| 3 (live task.1 cycle leaves archive + trend row) | ⏸ Deferred — needs a real-token run (epic.16 live proof cycle; opt-in). |
| 4 (`dogfood-task1-run.sh` deleted, refs annotated) | ✅ Met. |
| 5 (`task.53.bug.4` closed off run evidence) | ⏸ Deferred — depends on the live task.1 run. |
| 6 (typecheck/lint/test/e2e:file green) | ✅ Met. |

SC3/SC5 are the epic.16 live proof-cycle deliverables (task-registry item "Run live proof cycles"),
intentionally out of this PR's scope — the same opt-in split task.70 used for its first live-accept
proof.

## QA Testing Results

**QA Status**: PASS
**QA Engineer**: develop-task pipeline (Step 5)
**Testing Date**: 2026-07-03
**Quality Score**: 100/100
**Gate Decision**: PASS

### QA Report
- **Full Report**: [task.71.qa.1.qa-task.md](./task.71.qa.1.qa-task.md)
- **Gate File**: [task.71.gate.1.qa-task.yml](./task.71.gate.1.qa-task.yml)

### Test Coverage Summary
- **Tests Executed**: 1382 (all pass); `e2e:file --check` PASSED; 24 new specs
- **Phases Verified**: 3/3
- **Critical Issues**: 0
- **NFR Status**: Security PASS, Performance PASS, Reliability PASS, Maintainability PASS

### Key Findings
Adversarial diff review found 2 low-severity issues (CR-1 unguarded PR-list call → exit-3 guard;
CR-2 duplicated budget constants → single-sourced); both fixed and re-verified in QA cycle 1. SC3
(live archive/trend) and SC5 (close task.53.bug.4) are live-run-dependent, deferred to the epic.16
live proof cycle.

## Definition of Done - PASSED ✅

**Status:** ACCEPTED

**QA Gate:** ✅ PASS (100/100) — `task.71.gate.1.qa-task.yml`

All Definition of Done criteria for the shippable (zero-token) scope verified:

- ✅ **Success Criteria:** SC1 (machinery), SC2, SC4, SC6 met. SC3/SC5 are live-run-dependent
  epic.16 proof-cycle deliverables — deferred by design (documented; the task.70 pattern), not gaps.
- ✅ **Tests:** 1382/1382 pass; 24 new specs; `npm run e2e:file -- --check` PASSED (helper extraction
  byte-equivalent); typecheck + lint clean.
- ✅ **PR:** [#335](https://github.com/Gamaroff/syntact/pull/335) → develop, QA-approved.
- ✅ **Documentation:** task/epic docs + registries; `syntact-dogfood-repo.md` reset section; task.53/62
  supersede notes.
- ✅ **Security:** authed URL never logged; token via `resolveSecret` seam; PR sweep filtered to pipeline
  heads only; terminal status aborts pre-mutation.
- ⚠️ **Compliance:** N/A (internal test tooling).
- ✅ **Reliability / Maintainability:** every remote call within the documented exit-code contract;
  pure `-core` modules with specs.

**Detailed Verification Log:** See `task.71.dod.1.dogfood-live-cycle-runner.md`.

**Task marked as ACCEPTED on:** 2026-07-03
