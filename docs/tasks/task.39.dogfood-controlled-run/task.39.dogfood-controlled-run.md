---
id: task.39
title: "Controlled single-item live run of develop-task against the syntact-dogfood repo"
status: accepted
category: testing
priority: High
created: 2026-06-25
updated: 2026-06-26
completed_date: 2026-06-26
pr_number: 256
estimated_effort_hours: 4
risk_level: medium
epic: null
assignee: unassigned
depends_on: task.37, task.38
github_issue: 250
---

# Task 39 — Controlled live run of develop-task against syntact-dogfood

**GitHub Issue**: [#250](https://github.com/Gamaroff/syntact/issues/250)
**Review**: ✅ Reviewed 2026-06-25 (`task.39.review.3.dogfood-controlled-run.md`, supersedes review.2/review.1) — load-bearing facts re-confirmed (entry-gate deps task.37/38 accepted, npm scripts present, resolver source intact); readiness 9/10, READY TO IMPLEMENT. Status promoted `planned → Ready for Development` by develop-task pipeline.

> Part 3 of 3 of the **develop-task E2E test system** (siblings: [task.37](../task.37.develop-task-fullspine-harness/task.37.develop-task-fullspine-harness.md) deterministic harness, [task.38](../task.38.task-agent-contract-smoke/task.38.task-agent-contract-smoke.md) agent-contract smoke). This is the **bridge run**: one small real item, fully observed under supervision gates, before any unattended multi-item dogfood sweep. **Depends on task.37 + task.38 being green** — do not run this until the deterministic spine and the agent contracts are both verified.
>
> Detailed implementation guide: [task.39.plan.dogfood-controlled-run.md](task.39.plan.dogfood-controlled-run.md)

## 1. Overview

**One-sentence description.** Drive the live `developTaskWorkflow` against the already-stood-up `syntact-dogfood` GitHub repo for a single, smallest real task — under supervision gates — and capture an observation runbook + results so the team can proceed to a full dogfood sweep with confidence.

**Scope.** A repeatable runbook + a recorded observation report. No syntact source changes; the only artifacts are docs in this task directory (and whatever the pipeline itself produces in the dogfood repo). If the run surfaces a syntact bug, that fix is a separate task.

**Key deliverables.**
1. A controlled invocation procedure (`npm run pipeline -- --kind task …`) targeting one minimal dogfood item (e.g. `task.1.eslint-prettier-config`) with supervision gates enabled.
2. An observation report recording each stage (branch → develop → PR → QA gates → finalise → commit), token/time cost, and any HALT/anomaly.
3. A go/no-go checklist that gates the subsequent unattended multi-item dogfood sweep.

**Expected outcome.** A real PR opened on `syntact-dogfood` by the workflow, the task doc moved to `accepted`, a pushed commit — all observed and recorded — proving the end-to-end path works against a real remote + tracker.

## 2. Motivation

**Current problems.**
- task.37 proves *wiring* (stubbed) and task.38 proves *agent contracts* (isolated), but neither exercises the **integrated live path**: real clone, real branch, real gates against real `npm test`/`npm run lint`, a real PR via the GitHub tracker adapter, and a real push.
- Jumping straight to an unattended multi-item dogfood sweep risks burning tokens and leaving half-built branches/PRs if an integration issue (auth, tracker, base-branch, resolver) only manifests live.
- There is no recorded baseline of what a healthy live task run looks like (stage timings, token cost, expected log lines) to compare future runs against.

**Benefits.**
- **De-risks the real dogfood** — one observed item catches live-only failures (credential wiring, tracker permissions, base branch, resolver HALTs) before they multiply.
- **Supervised, reversible** — approval gates (`qa-clarifications`, `pre-finalise`, `on-halt`) keep a human in the loop and allow a clean abort.
- **Reusable runbook + baseline** — codifies the invocation and a healthy-run reference for every future dogfood session.
- **Clear go/no-go** — an explicit checklist before committing to the full sweep.

## 3. Technical Background

**Current architecture.** The live entry point is the interactive runner `scripts/pipeline.ts` (`npm run pipeline -- --kind task --file <ref> …`), which starts `developTaskWorkflow` with a `developTaskInputSchema` input and drives clarification gates in-session via `resumeDevelopStoryRun`. Unlike the harnesses, it provisions for real: Phase -1 clones `repoUrl`, Phase 0 resolves the tracker (real `githubTrackerFactory` when a GitHub URL + token resolve) and the task ref, then runs Stages 1–8 against the clone, opening a real PR and pushing a real commit.

**Credentials.** Per-run secrets resolve from `CRED_<UPPER_SNAKE(credentialsRef)>_GIT_TOKEN` and `…_TRACKER_TOKEN` (`pipeline/tracker/auth/secret-backend.ts`); set them in `.env` (memory `harness-cold-resume-file-origin` + the dogfood doc). Tokens are never persisted to state (NFR8).

**Target subject.** The `syntact-dogfood` repo is already stood up with backlog + `main`/`develop` branches per `docs/development/dogfood-test-repo.md`. The smallest standalone task in its worked example is `task.1.eslint-prettier-config`, which exercises the develop-task pipeline specifically. Resolve the ref by **full path** (unambiguous) or **bare id** (`1` → exact recursive glob `**/task.1.*.md`), never the dotted `task.1.<name>` form. The develop-task ref resolver is `classifyTaskRef` / `resolveTaskRef` in `src/mastra/pipelines/develop-task/resolve-task.ts` (NOT the story resolver `classifyRef`/`resolve-story.ts`): a bare dotted `task.1.<name>` classifies as a directory ref (`classifyTaskRef` → `'dir'`, `resolve-task.spec.ts:69`) and HALTs unless it is a real path. The dogfood doc's Step 5b documents the analogous story rule; see its task-resolution note for the task specifics.

**Supervision gates.** `approvalGates` (`pipeline/gates/approval-gates.ts`) are opt-in: `review-clarifications`, `qa-clarifications`, `pre-finalise`, `on-halt`. Enabling `pre-finalise` + `on-halt` gives a human checkpoint before the doc is marked `accepted` and on any HALT — ideal for a first controlled run.

## 4. Scope

**In scope.**
- ✅ A runbook (`task.39.plan.…`) with the exact command, env, ref form, and gate selection for one dogfood item.
- ✅ Executing the run under supervision and recording an observation report (stages, timings, tokens, anomalies).
- ✅ A go/no-go checklist for the subsequent full sweep.
- ✅ Cleanup guidance (closing/merging the throwaway PR, deleting the feature branch, resetting the dogfood item's status) so the run is repeatable.

**Out of scope.**
- ❌ The full multi-item / multi-story dogfood sweep (this is the single-item bridge that precedes it).
- ❌ Any change to syntact source. A bug found here → a separate fix task; this task only observes and records.
- ❌ Standing up or re-scaffolding the dogfood repo (already done; if it has drifted, that's a `dogfood-test-repo.md` follow-up, not this task).
- ❌ Story-pipeline (`developStoryWorkflow`) runs.

## 5. Breaking Changes

None to syntact. The run mutates the **external** `syntact-dogfood` repo (a feature branch, a PR, a commit, a status change) — all reversible via the cleanup step. No syntact code, schema, or config changes.

## 6. Implementation Plan

> Detailed implementation guide: [task.39.plan.dogfood-controlled-run.md](task.39.plan.dogfood-controlled-run.md)

### Phase 1 — Pre-flight (Risk: Low)
- [ ] Confirm task.37 (`npm run harness`) and task.38 (`smoke:agents --run`) are green — the entry gate for this task.
- [ ] Verify `.env` has `CRED_<REF>_GIT_TOKEN` + `CRED_<REF>_TRACKER_TOKEN` with push + PR scope on `syntact-dogfood`.
- [ ] Confirm the dogfood repo is green (`main`/`develop` pushed, `npm test`/`npm run lint` pass) and pick the smallest item; confirm its ref resolves (full path or bare number).

### Phase 2 — Controlled execution (Risk: Medium)
- [ ] Run `npm run pipeline -- --kind task --file <ref> --repo-url <dogfood> --credentials-ref <ref> --base-branch develop --gates qa-clarifications,pre-finalise,on-halt`.
- [ ] Observe each stage; answer any clarification/approval prompt deliberately; record stage transitions, timings, token cost, and log lines (commit hashes, push status, gate verdicts).
- [ ] On HALT, capture the terminal reason + report artifact; do not force past it.

### Phase 3 — Verify, record, decide (Risk: Low)
- [ ] Verify outcome on the remote: feature branch pushed, real PR opened, QA passed/looped as expected, dogfood task doc → `accepted`, commit pushed.
- [ ] Write the observation report (healthy-run baseline + any anomalies) and the go/no-go checklist.
- [ ] Clean up: close/merge the PR, delete the feature branch, reset the dogfood item status so the run is repeatable.

## 7. Files Summary

**Docs (new, in this task dir):**
1. ✅ `task.39.plan.dogfood-controlled-run.md` — the runbook (command, env, gates, cleanup).
2. ✅ `task.39.implementation.1.dogfood-controlled-run.md` *(created during execution)* — the observation report + go/no-go checklist + baseline.

**Read / reuse (no modification):**
3. `scripts/pipeline.ts` — the live runner + flags/env it reads.
4. `docs/development/dogfood-test-repo.md` — repo contract, ref-resolution rules (Step 5b), invocation input.
5. `docs/runbooks/trigger-develop-pipeline.md` — REST/Postman alternative invocation (referenced by the dogfood doc).
6. `src/mastra/pipeline/gates/approval-gates.ts` — gate semantics for the chosen supervision set.
7. `src/mastra/pipeline/tracker/auth/secret-backend.ts` — `CRED_*` env contract.

**External (mutated, then cleaned up):** the `syntact-dogfood` repo (feature branch, PR, commit, status).

## 8. Testing Strategy

This task *is* a live test; "testing" here is observation discipline + reversibility.

- **Supervised execution:** run with `pre-finalise` + `on-halt` gates so a human approves before `accepted` and on any HALT; abort cleanly if anything looks wrong.
- **Stage-by-stage verification:** assert each expected transition (branch created → develop loop → PR opened → QA gates → finalise → commit) against the live remote, not just the runner's exit code.
- **Resolver pre-check:** before the full run, confirm the chosen ref classifies/resolves (per `classifyRef`, dogfood doc Step 5b) to avoid a confusing early HALT.
- **Idempotency / repeatability:** the cleanup step (close PR, delete branch, reset status) must leave the dogfood repo able to re-run the same item — verify by resolving the ref again post-cleanup.
- **Baseline capture:** record token cost + per-stage timing so future runs have a reference for regressions.

## 9. Success Criteria

**Functional**
- [ ] The live run completes with `status: success` (or a *correctly* handled, recorded HALT with an actionable reason).
- [ ] On `syntact-dogfood`: a feature branch is pushed, a real PR is opened targeting `develop`, the QA loop runs the repo's real `npm test`/`npm run lint`, the task doc reaches `accepted`, and a commit is pushed.
- [ ] Supervision gates fired as configured (a human checkpoint occurred before `accepted`).

**Performance / cost**
- [ ] Token + wall-clock cost recorded as a baseline for one item.
- [ ] No runaway loop (develop/QA cycles stayed within `MAX_ITER`/`MAX_QA_CYCLES`).

**Code quality / correctness**
- [ ] The PR's diff is coherent for the item (no stray/unrelated files — confirms the commit-staging allowlist, task.18, holds live).
- [ ] No credential leakage in logs, PR body, or commit (NFR8) — spot-check the observation report.

**Migration / docs**
- [ ] Observation report + go/no-go checklist written; healthy-run baseline documented.
- [ ] Cleanup completed and verified; the item is re-runnable.
- [ ] `docs/development/dogfood-test-repo.md` updated with a pointer to this controlled-run runbook as the pre-sweep step.

## 10. Risk Assessment

**HIGH**
1. **Live integration failure (auth / tracker permissions / base branch / resolver).**
   - Probability: Medium · Impact: High (the run's whole purpose is to find these; but it can leave half-built state).
   - Mitigation: pre-flight (Phase 1) verifies tokens, repo greenness, and ref resolution; `on-halt` gate stops cleanly; cleanup step reverses partial state. Any syntact bug → separate fix task.

**MEDIUM**
2. **Token spend higher than expected** (long develop/QA loops on a "small" item).
   - Mitigation: pick the genuinely smallest item; gates allow early abort; record cost and stop if it exceeds a pre-agreed ceiling.
3. **Dogfood repo drift** since last verification (stale branches, red tests) causes a spurious failure.
   - Mitigation: Phase 1 greenness check before spending; if drifted, fix the repo (separate concern) before running.
4. **Leftover PR/branch pollutes the repo** and blocks a clean re-run.
   - Mitigation: cleanup is a first-class Phase 3 step; verify re-resolvability afterward.

**LOW**
5. **Observation gaps** (missed a stage/anomaly) weaken the baseline.
   - Mitigation: the runbook lists every expected stage + log line to capture; record verbatim.

## 11. Rollback Plan

**Immediate (< 1 hour).** Abort via the `on-halt` / `pre-finalise` gate (decline to proceed) or Ctrl-C the runner. Then reverse external state on `syntact-dogfood`: close the PR, delete the feature branch, `git reset`/revert any pushed commit on the branch, and reset the dogfood item's `status` to its pre-run value.

**Partial.** If the run got partway (e.g. branch + commit but PR failed), keep the branch for inspection, skip merge, and record the stage reached; delete the branch once the observation report is written.

**Forward fix.** If the failure is in the **dogfood repo** (red tests, drift), fix that repo and re-run — not a syntact rollback. If the failure is a **syntact** bug, record it, abort, and open a separate fix task; do not attempt to patch syntact within this task.

**Triggers.**
- Critical (abort + reverse external state): credential leak observed, runaway loop, or wrong-repo/wrong-branch targeting.
- Non-critical (forward): a single clarification mis-answer or a recoverable HALT with a clear cause — re-run after cleanup.

## Definition of Done - PASSED ✅

**Status:** ACCEPTED

**Gate:** ✅ PASS (`task.39.gate.1.dogfood-controlled-run.yml`, quality 100/100)

All Definition of Done criteria verified (this is an observation/runbook task — "Done" = the run was executed live and recorded):

✅ **Deliverables:** runbook, observation report (healthy-run baseline + anomalies), go/no-go checklist (verdict: **NO-GO** for the sweep), cleanup executed + verified re-runnable, `dogfood-test-repo.md` pre-sweep pointer added.
✅ **Live run:** `developTaskWorkflow` vs `syntact-dogfood` (task.1) executed end-to-end; status=success; bounded loops; QA ran the repo's real gates.
✅ **Security (NFR8):** no secret/token leakage in deliverables, PR, or commits.
⚠️ **Compliance:** N/A (docs-only, no regulated surface).
✅ **Docs:** observation report + go/no-go + pre-sweep pointer; FIX-1…FIX-5 follow-ups recorded.

**Recorded subject findings (not task defects):** incoherent PR / commit staging not scoped to work item; item not promoted to `accepted`; story/task identity bleed — captured with FIX-1…FIX-5 recommendations. These are the bridge run's *findings*; recording them is the task's purpose.

**Detailed Verification Log:** see [`task.39.dod.1.dogfood-controlled-run.md`](./task.39.dod.1.dogfood-controlled-run.md).

**Task marked as ACCEPTED on:** 2026-06-26

## QA Testing Results

**QA Status**: PASS (CONCERNS → PASS after qa-fix cycle 1)
**QA Engineer**: QA Engineer (develop-task pipeline Step 5–6)
**Testing Date**: 2026-06-26
**Quality Score**: 100/100
**Gate Decision**: PASS

### QA Report
- **Full Report**: [task.39.qa.1.dogfood-controlled-run.md](./task.39.qa.1.dogfood-controlled-run.md)
- **Gate File**: [task.39.gate.1.dogfood-controlled-run.yml](./task.39.gate.1.dogfood-controlled-run.yml)

### Test Coverage Summary
- **Phases Verified**: 3/3 (pre-flight, execution, verify+record+cleanup)
- **Tests**: docs-only task — Step 3b (diff code review) skipped (no reviewable code)
- **Critical Issues**: 0 · MEDIUM (fixed): 1 (TASK-39-BUG-1)
- **NFR Status**: Security PASS, Performance CONCERNS (token cost not surfaced — FIX-5), Reliability PASS, Maintainability PASS

### Key Findings
Observation deliverables complete; the live run produced a **NO-GO** verdict for the unattended sweep with critical *subject* findings (incoherent PR / staging not scoped; item not accepted; story/task identity bleed) → recommended FIX-1…FIX-5 follow-up tasks. These are findings about the develop-task pipeline, not defects in this observation task.
