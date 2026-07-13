---
id: task.66
title: "Closed-loop e2e: non-interactive live-token runner against syntact-dogfood + tolerant/budget diff + opt-in secret-gated workflow"
type: task
description: "task.64/65 give a deterministic zero-token e2e layer. This adds the live real-token variant: a non-interactive pipeline.ts (in-process, reads state.tokenUsage/terminalReason directly) that runs develop-task against Gamaroff/syntact-dogfood and emits the same RunReport. Because live runs are non-deterministic (F5 QA-judge), it introduces a tolerant diff mode that asserts only invariants (accepted? terminalReason class; PR opened) + budget ceilings (duration/tokens), never exact gate verdicts. Runs manual/nightly-only behind a repo var + a single mapped secret, with dogfood branch teardown + fixture reset."
tags: [eval, e2e, testing, dogfood, ci, live]
category: infrastructure
status: accepted
priority: Low
created: 2026-07-01
updated: 2026-07-02
completed_date: 2026-07-02
estimated_effort_hours: 7
risk_level: medium
epic: null
depends_on: [task.64, task.65]
assignee: unassigned
github_issue: 326
pr_number: 327
---

# Task 66 — live e2e variant + budget/tolerant gate

**Status:** Accepted

**Review**: ✅ All review recommendations from `task.66.review.1.live-e2e-and-budget-gate.md` implemented 2026-07-02 — ready for `/develop-task`

**GitHub Issue**: [#326](https://github.com/Gamaroff/syntact/issues/326)

> Depends on **task.64** (RunReport + diff) and **task.65** (scenario baselines + reporter). Third phase
> of the closed-loop eval framework (plan `~/.claude/plans/what-remains-to-be-ticklish-bird.md`).
> **Token-spending + flakiness surface — opt-in only.**

## 1. Overview

**One-sentence description.** Add a non-interactive, real-token e2e runner that drives develop-task
against the live `Gamaroff/syntact-dogfood` repo, emits the same `RunReport`, and gates a manual/nightly
opt-in workflow on **invariants + budget ceilings only** (tolerant to F5 QA-judge non-determinism).

**Scope (key deliverable).** `run-e2e-live.ts` + a `structural` diff mode + a secret-gated `e2e-live.yml`.

## 2. Motivation

**Problem.** The zero-token file:// runner proves composition/routing but stubs every agent, so it never
exercises the real models, real GitHub, or real token cost. Live dogfooding today is a hand-run script +
hand-authored markdown — no machine-readable artifact, no repeatable gate. But a live run is
**non-deterministic** (F5: the QA judge flips PASS↔CONCERNS on identical input), so it cannot be diffed
with the strict structural equality used for stubbed runs.

**Benefit.** A repeatable, budgeted live proof that emits the same artifact schema and fails red only on
a real regression (didn't accept, opened no PR, or blew a duration/token ceiling) — not on a benign
judge flip.

## 3. Technical Background

- **In-process live-runner seam** — `scripts/pipeline.ts` already has the pieces to reuse:
  `buildInput(...)` (L108), `mastra.getWorkflow(...).createRun()` + `run.start({ outputOptions: {
  includeState: true } })` (L164/171), `classifyRunOutcome` (L224), `formatRunTokenUsage` (L229). The
  new runner is `pipeline.ts` **minus the readline clarification loop** (autonomous, no interactive
  gates) plus `buildRunReport(res, meta)`. Note the real signature is
  `buildRunReport(run: FinishedRun, meta: BuildRunReportMeta)` (`run-report.ts:157`); `meta` requires
  more than `variant` — the runner must also supply `durationMs` (wall-clock it around `run.start`) and
  the live `tokenUsage` (from `res.state.tokenUsage` — the file variant emits `null`; task.66 is where
  real tokens first populate the report). `variant: 'live'` is already a valid enum member
  (`runReportVariantSchema`, `run-report.ts:28`) — no schema change needed.
- **Why in-process, not `dogfood-task1-run.sh`** — in-process has direct access to `res.state.tokenUsage`
  and `res.state.terminalReason`; the HTTP `/runs/{runId}` boundary doesn't carry token usage cleanly
  (see task.62). `dogfood-task1-run.sh` stays as the deployed-server smoke.
- **Tolerant diff** — extend `diffRunReport` (task.64) with `mode: 'strict' | 'structural'`. Current
  signature is `diffRunReport(baseline, actual)` (`run-report-diff.ts:70`, no options object yet), so
  add a third options arg: `diffRunReport(baseline, actual, { mode = 'strict', budget })`. `structural`
  compares only **invariants**: `accepted`, and whether `terminalReason ∈ NON_ACCEPT_TERMINAL_REASONS`
  (`run-outcome.ts:26`) vs accept, and `prUrl` present — plus **budget assertions** on the volatile
  `durationMs`/`tokenUsage` against ceilings supplied via `budget: { maxDurationMs, maxTokens }` (the
  runner/workflow provides the numbers; these fields are deliberately excluded from strict-mode compares,
  `run-report-diff.ts:10-11`). It never compares exact `lastQaGate`/gate verdicts (F5).
- **Opt-in secret gating** — `e2e-live.yml` mirrors `harness.yml`'s `vars.RUN_HARNESSES` pattern
  (`harness.yml:31`) with `vars.RUN_E2E_LIVE == 'true'`, mapping ONLY `GOOGLE_API_KEY` + the single
  `CRED_GAMAROFF_GIT_TOKEN` from `secrets.*` (never echoed). These secret→env mappings are net-new — no
  workflow maps them today (`harness.yml`/`e2e.yml` deliberately read no real secrets).
- **Dogfood invariants** [project memory — syntact-dogfood-repo-invariant] — the runner must NOT
  hand-edit generated source; between runs it resets the dogfood `docs/` fixtures to committed state and,
  after capturing the report, deletes the pushed `feature/*` branch on the remote (branch-accumulation
  hygiene — the recurring dogfood issue from `task.39.review.6`). **This teardown is net-new code** — the
  existing deny/abort teardown (`workspace/cleanup.ts`) only sweeps the *local* clone dir; nothing today
  deletes a *pushed remote* branch, and the dogfood fixture reset is currently a manual precondition
  comment (`dogfood-task1-run.sh:3-4`), not automated. Build it explicitly: `git push origin --delete
  <branch>` (authed via the mapped `CRED_GAMAROFF_GIT_TOKEN`) + `git checkout -- docs/` in the dogfood
  clone.

## 4. Scope

**In scope.**
- ✅ `scripts/e2e/run-e2e-live.ts` (`npm run e2e:live`) — non-interactive live develop-task run →
  `buildRunReport({ variant:'live' })` → `./.e2e/live.<scenario>.report.json`.
- ✅ `diffRunReport` `mode: 'structural'` (invariants + budget) — additive to task.64's strict mode.
- ✅ Budget ceilings (duration + tokens) configurable; asserted in structural mode.
- ✅ `.github/workflows/e2e-live.yml` — nightly + `workflow_dispatch`, gated `RUN_E2E_LIVE`, one mapped
  git secret + `GOOGLE_API_KEY`, with a teardown step.
- ✅ Post-run: delete the pushed dogfood feature branch; reset dogfood `docs/` fixtures.

**Out of scope.**
- ❌ Findings→task loop → task.67. ❌ Per-PR live runs (cost) — nightly/manual only.
- ❌ Any pipeline behaviour change.

## 5. Breaking Changes
None. The `mode` param defaults to `'strict'` so task.64/65 file diffs are unaffected.

## 6. Implementation Plan

### Phase 1 — structural/budget diff mode (Risk: Low)
Files: `src/mastra/evals/run-report-diff.ts` (+ `.spec.ts`)
- [x] Add an options arg: `diffRunReport(baseline, actual, { mode = 'strict', budget? })` (keep the
      2-arg call working — default `mode:'strict'` so task.64/65 file diffs are untouched). `structural`:
      compare `accepted` + accept-vs-non-accept class of `terminalReason` + `prUrl` presence; assert
      `durationMs ≤ budget.maxDurationMs` and `tokenUsage ≤ budget.maxTokens` when `budget` is supplied;
      ignore exact gate verdicts. Budget ceilings are **passed in by the caller** (runner/workflow), not
      hard-coded and not read from the baseline.
- [x] Spec: a benign `lastQaGate` PASS↔CONCERNS flip that still accepts → `ok:true` in structural mode but
      would differ in strict mode; a non-accept terminal or a budget overrun (`durationMs`/`tokenUsage`
      over ceiling) → a `Finding`.

### Phase 2 — live runner (Risk: Medium)
Files: `scripts/e2e/run-e2e-live.ts`, `package.json`
- [x] Reuse `buildInput` + `createRun().start({ includeState:true })` + `classifyRunOutcome` +
      `formatRunTokenUsage`; NO readline loop (autonomous). Target dogfood `task.1`. Emit the live RunReport.
- [x] Reset dogfood `docs/` fixtures pre-run (`git checkout -- docs/` in the dogfood clone); delete the
      pushed `feature/*` branch post-run (`git push origin --delete <branch>`, authed via
      `CRED_GAMAROFF_GIT_TOKEN`). **Net-new teardown** — `workspace/cleanup.ts` only sweeps the local
      clone dir and does not delete remote branches. Never hand-edit generated source.
- [x] `package.json`: `"e2e:live": "node --env-file-if-exists=.env --import tsx scripts/e2e/run-e2e-live.ts"`.

### Phase 3 — opt-in secret-gated workflow (Risk: Low)
Files: `.github/workflows/e2e-live.yml`
- [x] Nightly + `workflow_dispatch`; step gated `if: vars.RUN_E2E_LIVE == 'true'`; map only
      `GOOGLE_API_KEY` + `CRED_GAMAROFF_GIT_TOKEN` from `secrets.*` (never echoed); upload the live report;
      run the teardown even on failure.

## 7. Files Summary
1. `src/mastra/evals/run-report-diff.ts` (+ `.spec.ts`) — add options arg `{ mode: strict|structural,
   budget }`, back-compatible with the current 2-arg call (modify).
2. `scripts/e2e/run-e2e-live.ts` — non-interactive live runner + teardown (new).
3. `.github/workflows/e2e-live.yml` — opt-in secret-gated nightly live run (new).
4. `package.json` — `e2e:live` script (modify).

## 8. Testing Strategy
- **Unit (`npm test`):** structural-mode diff spec (benign flip → ok; non-accept / budget overrun → Finding).
- **Manual (budgeted):** set `RUN_E2E_LIVE=true` + secrets locally/dispatch; run one dogfood `task.1`;
  assert accepted-invariant + budget pass, live report emitted, feature branch deleted, fixtures reset.

## 9. Success Criteria
- [x] `run-e2e-live.ts` produces a `variant:'live'` RunReport for a dogfood run and reconciles via
      `classifyRunOutcome`.
- [x] Structural diff passes on a benign judge flip that still accepts; fails on non-acceptance or a
      budget-ceiling overrun.
- [x] Post-run teardown deletes the pushed dogfood feature branch and resets `docs/` fixtures.
- [x] `e2e-live.yml` skips cleanly when `RUN_E2E_LIVE` is unset; runs + uploads when set; secrets never echoed.
- [x] `npm test`/`typecheck`/`lint` green; strict-mode diffs (task.64/65) unaffected.

## 10. Risk Assessment
**MEDIUM — real tokens + external repo mutation.** Mitigations: one scenario, opt-in var + secret gate,
budget ceiling in the report, structural-only diff (a single F5 flip never fails red), explicit
branch/fixture teardown; nightly not per-PR. ADR 0001 preserved — the gate is the workflow layer, not an
agent-call failure.

## 11. Rollback Plan
Revert the PR; the live runner + `e2e-live.yml` are removed and `diffRunReport` reverts to strict-only.
Because the workflow is opt-in behind a repo var, an un-reverted merge is inert until `RUN_E2E_LIVE=true`.

## 12. Implementation Notes (2026-07-02)

**Status:** Ready for Review — all 3 phases implemented; `npm test` (full suite green), `typecheck`, `lint`, and `biome format` all pass.

**Files changed:**
- `src/mastra/evals/run-report-diff.ts` (modify) — added `BudgetCeilings` / `DiffMode` / `DiffOptions`
  and a 3rd `options` arg to `diffRunReport(baseline, actual, { mode='strict', budget? })`. The 2-arg
  call is byte-identical (default `strict`), so task.64/65 file diffs are untouched. `structural` mode
  compares only invariants — `accepted`, accept-vs-non-accept **class** of `terminalReason` (via
  `NON_ACCEPT_TERMINAL_REASONS`), and `prUrl` presence — plus caller-supplied budget ceilings on the
  volatile `durationMs`/`tokenUsage`. Never compares `lastQaGate`/counters. Kept `@mastra/core`-free
  (imports only the pure `run-outcome.ts`), so it still loads under `--experimental-strip-types`.
- `src/mastra/evals/run-report-diff.spec.ts` (modify) — 7 new structural-mode tests: benign PASS↔CONCERNS
  flip is clean structurally but a strict regression; non-accept terminal flags `accepted`+`terminalReason`;
  duration/token overruns are budget Findings; no-budget skips volatile assertions; dropped PR is a
  regression; within-budget still-accepting run is clean.
- `scripts/e2e/run-e2e-live.ts` (new) — non-interactive live runner: `developTaskInputSchema` →
  `createRun().start({ includeState:true })` (autonomous, no readline/gates) → `classifyRunOutcome` +
  `buildRunReport({ variant:'live', tokenUsage: state.tokenUsage.totalTokens, durationMs })` →
  `.e2e/live.dogfood-task1.report.json`. Tolerant gate via `diffRunReport(mode:'structural', budget)`
  against an in-memory expected-good invariant baseline (no committed live baseline to manage). Exit 0
  only when accepted AND structural gate passes. **Net-new teardown** in a `finally` (runs even on
  failure): deletes the pushed dogfood `feature/task.1.*` branch (`git push --delete`, authed via
  `CRED_GAMAROFF_GIT_TOKEN`, URL never logged) and resets the clone's `docs/` fixtures
  (`git checkout -- docs/` + `git clean -fd docs/` in `state.workingDir`).
- `package.json` (modify) — `"e2e:live"` script (`--env-file-if-exists=.env --import tsx`, like `pipeline`).
- `.github/workflows/e2e-live.yml` (new) — nightly (05:00 UTC, offset) + `workflow_dispatch`; run step
  gated `if: vars.RUN_E2E_LIVE == 'true'` (clean `::notice::` skip otherwise); maps ONLY `GOOGLE_API_KEY`
  + `CRED_GAMAROFF_GIT_TOKEN`/`_USERNAME` from `secrets.*` (never echoed); uploads the live report; an
  `always()` backstop step sweeps any leftover `feature/task.1.*` branches (`set +x`, URL never echoed).

**Decisions:**
- Budget ceilings are caller-supplied (`E2E_LIVE_MAX_DURATION_MS`/`E2E_LIVE_MAX_TOKENS`, defaults 45 min /
  5M tokens) and asserted only in structural mode — never read from a baseline (per review Q2).
- The runner diffs against an **in-memory** invariant baseline rather than a committed live baseline: in
  structural mode a committed live baseline would only ever encode the same invariants, and F5
  non-determinism means its volatile/gate fields are meaningless. This keeps the gate real with zero
  baseline-management burden.
- Status set to `Ready for Review` (valid syntact `registry-sync` vocabulary → In-Progress bucket), not
  the generic "Ready for Development".

## 13. Change Log
- 2026-07-02 — Implemented Phases 1–3 (structural/budget diff mode, live runner + teardown, opt-in
  secret-gated workflow). All quality gates green. Status → Ready for Review.
- 2026-07-02 — QA cycle 1: Gate **PASS** (100/100); 0 blocking issues, 2 advisory cleanups.

## QA Testing Results

**QA Status**: PASS
**QA Engineer**: QA Engineer
**Testing Date**: 2026-07-02
**Quality Score**: 100/100
**Gate Decision**: PASS

### QA Report
- **Full Report**: [task.66.qa.1.live-e2e-and-budget-gate.md](./task.66.qa.1.live-e2e-and-budget-gate.md)
- **Gate File**: [task.66.gate.1.live-e2e-and-budget-gate.yml](./task.66.gate.1.live-e2e-and-budget-gate.yml)

### Test Coverage Summary
- **Tests Executed**: full `npm test` suite (exit 0) + 16 run-report-diff specs (7 new)
- **Phases Verified**: 3/3
- **Critical Issues**: 0
- **NFR Status**: Security: PASS, Performance: PASS, Reliability: PASS, Maintainability: PASS

### Key Findings
No critical issues identified. Two advisory cleanups (cosmetic `WORK_ITEM_REF` label; documented
post-run fixture-reset design note). Secrets handled safely; strict-mode diffs unaffected.

## Definition of Done - PASSED ✅

**Status:** ACCEPTED

### QA Report Summary
- **QA Report**: `task.66.qa.1.live-e2e-and-budget-gate.md`
- **Gate File**: `task.66.gate.1.live-e2e-and-budget-gate.yml`
- **Gate Status**: ✅ PASS — **Quality Score**: 100/100

All Definition of Done criteria have been verified:

✅ **Success Criteria:** 5/5 met (structural/budget diff; live runner; teardown; opt-in workflow; green gates)
✅ **Tests:** full `npm test` suite exit 0 (+7 new structural-mode specs); `typecheck`, `lint`, `biome format` clean
✅ **PR Review:** PR #327 → develop; QA gate PASS is the review authority (autonomous pipeline)
✅ **Documentation:** task doc updated (Implementation Notes, Change Log, QA Results); CHANGELOG N/A (internal tooling)
✅ **Security Review:** ✅ PASS — secrets never echoed (token redacted; `set +x`; `secrets.*` mapping only)
✅ **Compliance Review:** ⚠️ N/A — internal eval/CI tooling (no GDPR/PCI/WCAG surface)

**Detailed Verification Log:** See [`task.66.dod.1.live-e2e-and-budget-gate.md`](./task.66.dod.1.live-e2e-and-budget-gate.md).

**Task marked as ACCEPTED on:** 2026-07-02
