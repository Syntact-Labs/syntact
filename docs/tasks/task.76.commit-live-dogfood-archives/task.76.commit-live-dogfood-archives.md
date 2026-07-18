---
id: task.76
title: "Commit live-dogfood archived RunReports to repo history + bring CI onto the cycle path"
type: task
description: "Make CI's live-dogfood runs produce a permanent, committed RunReport archive + trend row instead of an expiring artifact, by switching e2e-live.yml onto dogfood:cycle."
tags: [e2e, dogfood, ci, observability]
category: infrastructure
status: accepted
priority: Medium
created: 2026-07-04
updated: 2026-07-04
completed_date: 2026-07-04
assignee: TBD
estimated_effort_hours: 8
github_issue: 345
pr_number: 346
---

# Technical Task: Commit live-dogfood archived RunReports to repo history + bring CI onto the cycle path

**Status:** Accepted

**Review**: ✅ All review recommendations from `task.76.review.1.commit-live-dogfood-archives.md` implemented 2026-07-04; re-verified with no drift in `task.76.review.2.commit-live-dogfood-archives.md` (READY TO IMPLEMENT, 9/10) — develop-task pipeline Step 2/8, 2026-07-04

**GitHub Issue**: [#345](https://github.com/Gamaroff/syntact/issues/345)

---

## 1. Overview

Switch `.github/workflows/e2e-live.yml`'s two jobs (`e2e-live`, `e2e-live-story`) from the raw `npm run e2e:live` / `e2e:live:story` runner to the packaged `npm run dogfood:cycle` / `dogfood:cycle:story`, and add a guarded, CI-only commit step that force-adds the archived `RunReport` JSON plus the appended trend row into git history. Today the full-fidelity per-run report only ever exists on the machine that produced it (`.e2e/` is entirely gitignored); the only thing that survives across machines is a manually-committed, lossy trend-log projection — and CI doesn't even produce that, since it bypasses `dogfood:cycle` entirely.

**Scope**: CI workflow changes (`e2e-live.yml`) plus a runbook update. No application code, schema, or local dev-workflow changes.

---

## 2. Motivation

### Current Problems

1. **Full RunReport detail is local-machine-only**: `.e2e/archive/live/<scenario>/<ts>.<runId>.report.json` (the durable per-run archive `dogfood:cycle` already writes) is covered by the blanket `.e2e/` gitignore entry — it never leaves the machine that produced it.
2. **The only committed history is a lossy, manual projection**: `docs/testing/live-trend.jsonl` deliberately drops `stable.stageSequence`, the full `volatile.stageEvents` per-stage log, full `volatile.tokenUsageDetail`, and `modelTiers[].fallbacks` — and a human has to remember to `git add`/commit it after every local run.
3. **CI doesn't use `dogfood:cycle` at all**: `e2e-live.yml` calls the raw `npm run e2e:live` / `e2e:live:story` runner directly, so it never resets, archives, trends, or runs analytics — its only persistence is an `actions/upload-artifact@v4` step, which expires per GitHub's retention policy.
4. **Per-stage analytics silently degrade**: `live-report.ts`'s `aggregateStages` can only compute per-stage duration/token-delta/stall-stage data for archive-sourced rows (`rowFromReport`); any run whose full archive isn't present locally (i.e. every CI run, and any local run whose archive was cleaned) contributes nothing to that analysis — `rowFromTrend` explicitly nulls `stageEvents`/`startedAtIso`.

### Benefits of Committing the Archive

1. **Permanent, full-fidelity paper trail**: every CI-produced run's complete `RunReport` survives indefinitely in git history, not just for the artifact-retention window.
2. **CI runs join the same history local runs already build**: nightly/manual-dispatch runs automatically get archived + trended with zero manual steps, closing the gap that today makes CI contribute nothing durable.
3. **Full per-stage analytics for every CI run**: `npm run live-report` stops falling back to "trend-only projection" for CI-originated rows.
4. **Removes a forgettable manual step**: mirrors how `e2e.yml`'s own trend-log commit is already fully automated — this task closes the same gap for the live-dogfood workflow.

---

## 3. Technical Background

### Current Architecture

- `scripts/e2e/dogfood-cycle.ts` (local orchestrator, task.71): `reset → spawn live runner → archiveAndAnalyse → analytics → findings`. The archive step (`archiveAndAnalyse`, lines 94–122) copies the working report to `archivePathFor(scenario, finishedAt, runId)` under `.e2e/archive/live/` — a plain, byte-identical `copyFileSync`, gitignored. The trend step calls `appendLiveTrendRow`, which `appendFileSync`s one JSON line to the **committed** `docs/testing/live-trend.jsonl` — but nothing in `dogfood-cycle.ts` or `dogfood-cycle-core.ts` ever runs `git add`/`git commit` (confirmed by grep — zero matches); the runbook explicitly documents committing that file as a manual, human, post-cycle step.
- `.github/workflows/e2e-live.yml` (task.66): two jobs, each runs the raw runner (`run: npm run e2e:live` / `e2e:live:story`) directly — bypassing `dogfood-cycle.ts` entirely, so no reset, archive, trend, or analytics happen in CI. Persistence is only the `actions/upload-artifact@v4` step (`.e2e/live.*.report.json`, `.e2e/findings/*.json`), which expires.
- `.github/workflows/e2e.yml` (task.65, sibling zero-token workflow) already has a working, proven CI-commit pattern for its own trend file: `permissions: contents: write` at the job level, a guard (`git diff --quiet -- docs/testing/e2e-trend.jsonl`) that skips an empty commit, a hermetic `github-actions[bot]` identity via `git -c user.name=... -c user.email=...`, and a 3-attempt fetch+rebase retry loop before `git push`.
- `.gitignore` line 36: a single blanket `.e2e/` entry with no scoped negation for the archive subtree.

### Target Architecture

- Both `e2e-live.yml` jobs invoke `npm run dogfood:cycle` / `npm run dogfood:cycle:story` in place of the raw runner — this picks up reset, archive, trend, analytics, and findings for free, matching local dev behavior and the runbook's own "always prefer `dogfood:cycle`" guidance. Environment variables are already injected via the workflow's `env:` block, and `dogfood:cycle`'s `--env-file-if-exists=.env` flag no-ops harmlessly when no `.env` file exists (as in CI) — no change needed there.
- A new step after the run, in both jobs: `git add -f .e2e/archive/live/<scenario>/*.report.json docs/testing/live-trend.jsonl` (force-add bypasses the blanket `.e2e/` gitignore for just these explicit paths — **no `.gitignore` edit needed**, avoiding the fragility of scoped negation patterns), guarded by an untracked-and-modified-aware diff check (force-added new files are untracked, so the guard must check `git status --porcelain` / `git diff --cached --quiet` after staging, not `git diff --quiet` on the unstaged tree as `e2e.yml` does), committed with the same hermetic bot identity, and pushed with the same fetch+rebase retry loop.
- The existing "on regression" step's condition is tightened to key off the actual cycle exit code (`1` = regression) rather than a blanket `failure()`, so a precondition failure (`3`) or usage error (`2`) — both of which also make the step's own conclusion `failure` — no longer print a misleading "regression detected" message.
- The existing regression-hint, skip-notice, artifact-upload, and teardown-backstop steps are otherwise unchanged.

### Important Clarifications

- **Local/manual runs are explicitly out of scope for auto-commit** — this task only wires up CI. A developer running `dogfood:cycle` on their laptop still gets a local, uncommitted archive and must still manually commit the trend row if they want it in history, exactly as today.
- **This does not change the trend row schema, the archive path convention, or the `RunReport` schema** — it only changes *who* commits the already-produced artifacts, and *when* (CI, automatically, vs. a human, manually).

---

## 4. Scope

### In Scope

✅ **CI workflow**: switch both `e2e-live.yml` jobs (`e2e-live`, `e2e-live-story`) from the raw runner to `dogfood:cycle` / `dogfood:cycle:story`.
✅ **CI-only commit automation**: new guarded step per job that force-adds the archived report(s) + trend row and commits/pushes them, reusing `e2e.yml`'s proven pattern.
✅ **Regression-condition tightening**: the "on regression" warning step keys off the real exit code, not blanket `failure()`.
✅ **Docs**: update `docs/runbooks/live-e2e-dogfood-run.md` to describe CI's new auto-commit behavior.

### Out of Scope

❌ **Auto-committing from local/manual `dogfood:cycle` runs** — stays local-only and uncommitted; the trend-log commit there also stays manual, unchanged from today (explicit user decision).
❌ **Pruning or rotating old committed archives** — flagged as a future follow-up if repo growth becomes a real concern; not solved by this task.
❌ **Changing the `RunReport` schema, archive path structure, or trend row fields** — purely a "who commits it" change.
❌ **Re-enabling the currently-disabled nightly `E2E Live` schedule** — a separate decision (see the runbook's "CI variant" section); this task's changes apply whenever the workflow *does* run (manual dispatch today), independent of that decision.

---

## 5. Breaking Changes

None — API/schema-stable. This only changes CI workflow internals and adds a commit step; `dogfood:cycle` already accepts the same environment inputs (secrets) the raw runner does, and its `--env-file-if-exists` flag is a documented no-op when no `.env` file is present.

---

## 6. Implementation Plan

> Detailed implementation guide: [task.76.plan.commit-live-dogfood-archives.md](task.76.plan.commit-live-dogfood-archives.md)

### Phase 1: Switch CI run commands

**Risk Level**: Low

**Files**:
- `.github/workflows/e2e-live.yml`

**Changes**:
- [x] `e2e-live` job: replace `run: npm run e2e:live` with `run: npm run dogfood:cycle`
- [x] `e2e-live-story` job: replace `run: npm run e2e:live:story` with `run: npm run dogfood:cycle:story`
- [x] Confirm existing step `id:`s (`e2e_live`, `e2e_live_story`) still resolve — the old `steps.<id>.conclusion` regression gate was replaced by an explicit `steps.<id>.outputs.exit_code` capture (Phase 2); no dangling `.conclusion` references remain (Upload/Notice/Teardown key off `always()`/`vars.RUN_E2E_LIVE`)

**Dependencies**: None

---

### Phase 2: Add guarded commit step + tighten regression condition

**Risk Level**: Medium

**Files**:
- `.github/workflows/e2e-live.yml`

**Changes**:
- [x] Add `permissions: contents: write` at the job level for both `e2e-live` and `e2e-live-story` (narrowly scoped, matching `e2e.yml`)
- [x] New step "Commit archived report + trend row (guarded — no empty commits)" after the run step in each job:
  - `git add -f .e2e/archive/live/dogfood-task1/*.report.json docs/testing/live-trend.jsonl` (task job) / the `dogfood-story1` equivalent (story job)
  - Guard against an empty commit using a staged-changes check (force-added files are untracked, so `git diff --cached --quiet` after `add -f`, not the unstaged `git diff --quiet` `e2e.yml` uses)
  - Commit with the hermetic `github-actions[bot]` identity, message e.g. `chore(e2e-live): archive <scenario> run [skip ci]`
  - Push with the same 3-attempt fetch+rebase retry loop as `e2e.yml`
- [x] Tighten the "on regression" step's `if:` condition so it only fires for the cycle's actual regression exit code (`1`), not any nonzero exit (`2`/`3` are usage/precondition failures, not regressions) — implemented via `continue-on-error: true` + explicit `set +e` exit-code capture into `outputs.exit_code`, a new "Fail the job on a real (non-regression) usage/precondition error" step (`!= '0' && != '1'`), and the regression-hint step gated on `== '1'`

**Dependencies**: Phase 1

---

### Phase 3: Docs

**Risk Level**: Low

**Files**:
- `docs/runbooks/live-e2e-dogfood-run.md`

**Changes**:
- [x] Update the "Quick Reference" and "After the run" sections to note CI now auto-commits the archive + trend row; local/manual runs still require a manual trend commit (unchanged)
- [x] Note in the "CI variant" section that re-enabling the nightly schedule will also now produce committed history automatically

**Dependencies**: Phase 2

---

## 7. Files Summary

### Files to Modify (Core Implementation)

1. ✅ `.github/workflows/e2e-live.yml` - switch both jobs to `dogfood:cycle`/`dogfood:cycle:story`, add guarded commit step + permissions, tighten regression condition

### Files to Modify (Documentation)

2. ✅ `docs/runbooks/live-e2e-dogfood-run.md` - document CI's new auto-commit behavior

No test files, dependency changes, or deletions.

---

## 8. Testing Strategy

### Unit Tests

Not applicable — no application/TypeScript code changes, workflow-only.

### Integration Tests

**Scope**: Manually verify the new CI behavior end-to-end via `workflow_dispatch` before relying on the (currently-disabled) nightly schedule.

**Actions**:
- [ ] Dispatch `e2e-live.yml` with `vars.RUN_E2E_LIVE=true` and confirm the job produces a new committed file under `.e2e/archive/live/<scenario>/` and a new line in `docs/testing/live-trend.jsonl`, in the same commit
- [ ] Confirm a run with nothing new to commit does not produce an empty commit
- [ ] Confirm the commit lands with the correct bot identity and message

**Command**: `gh workflow run "E2E Live (real-token dogfood)"` (requires `RUN_E2E_LIVE=true` repo variable and the documented secrets configured)

### Consumer Tests

**Scope**: Confirm downstream analysis tooling benefits from the committed archive.

**Actions**:
- [ ] After pulling a CI-produced commit, run `npm run live-report` and confirm the CI run's stage analytics now populate (no longer "trend-only projection")

---

## 9. Success Criteria

### Functional

- [x] Both `e2e-live.yml` jobs invoke `dogfood:cycle`/`dogfood:cycle:story` instead of the raw runner
- [ ] A CI run (task or story) results in one commit containing both a new archived report file and a new trend-log line — *pending live `workflow_dispatch` verification (per Testing Strategy); commit-step logic implemented & YAML-validated*
- [ ] A CI run with nothing new to commit does not produce an empty commit — *guard (`git diff --cached --quiet` after `add -f`) implemented; pending live-dispatch confirmation*
- [ ] `npm run live-report` shows full per-stage analytics for a CI-produced run, not "trend-only projection" — *pending live-dispatch + pull of a CI-produced commit*

### Performance

Not applicable — this is a durability/observability change with no runtime performance claims.

### Code Quality

- [x] Workflow YAML is valid (parses under `yaml.safe_load`; both jobs resolve to 10 steps with correct ordering — a full `workflow_dispatch` remains the runtime confirmation)
- [x] No changes to application TypeScript — `npm run typecheck` / `biome format .` unaffected (only `.github/workflows/e2e-live.yml` + a runbook markdown file changed)

### Migration

- [x] `docs/runbooks/live-e2e-dogfood-run.md` updated to describe the new CI behavior
- [x] No consumer code changes required — additive to CI only, no change to any local workflow

---

## 10. Risk Assessment

### High Risk Areas

None identified.

### Medium Risk Areas

**1. Concurrent push race between the two parallel jobs**
- **Risk**: `e2e-live` and `e2e-live-story` can run in parallel (no `needs:` between them today) and both attempt to commit+push to the same branch around the same time
- **Probability**: Medium (only when both jobs run in the same dispatch/schedule window and both produce new data)
- **Impact**: Minor (a transient push rejection, not data loss — the retry loop handles it)
- **Mitigation**: reuse the proven 3-attempt fetch+rebase retry loop from `e2e.yml`; if retries prove flaky in practice, a follow-up could serialize the jobs via `needs:`
- **Rollback**: revert the workflow file to the previous raw-runner version; no data corruption risk since commits are additive

**2. `git add -f` scope creep**
- **Risk**: force-adding gitignored paths is an unusual pattern — an overly broad glob could accidentally stage something unintended from `.e2e/`
- **Probability**: Low (paths are explicit, scenario-scoped globs)
- **Impact**: Minor (an unwanted file committed, easily reverted)
- **Mitigation**: scope `add -f` to explicit `*.report.json` globs only, never `.e2e/` wholesale; manually review the first CI-produced commit before trusting it long-term

### Low Risk Areas

**1. Repo growth from committing reports indefinitely**
- Modest estimated growth (~5-8KB/report; low MB/year even at nightly cadence). No pruning built into this task — revisit as a future follow-up if repo size becomes a real concern.

**2. Non-diffable whole-file-replace churn**
- Each report is a fresh JSON blob, not a meaningful diff. Accepted tradeoff — same category already accepted for the (much smaller) trend log.

**3. "On regression" step misreporting a precondition/usage failure as a regression**
- Addressed directly in Phase 2 by keying the condition off the real exit code.

---

## 11. Rollback Plan

### Immediate Rollback (< 1 hour)

**Triggers**:
- CI commits land incorrectly (wrong files staged, malformed JSON, broken guard logic causing empty or duplicate commits)

**Steps**:
1. Revert the `.github/workflows/e2e-live.yml` change (revert the merge commit / PR)
2. No application code is affected, so nothing else needs reverting

**Verification**: confirm the next scheduled/dispatched run behaves exactly as it did pre-change (raw runner, artifact-upload only, no commit)

---

### Partial Rollback (1-2 hours)

**When to Use**: the `dogfood:cycle` switch (Phase 1) works fine but the commit step (Phase 2) has issues

**Steps**:
1. Remove the new commit step and `permissions: contents: write`
2. Leave the run-command switch (Phase 1) in place — CI still gets reset/archive/trend/analytics locally on the runner, it just won't be committed

---

### Forward Fix (< 4 hours)

**When to Use**: minor issues (commit message formatting, glob too narrow/broad) that don't block the pipeline

**Approach**: fix forward in a follow-up PR — the commit step is additive and idempotent (guarded against empty commits), so a cosmetic issue here doesn't corrupt the trend log's own dedup-by-runId logic

### Rollback Triggers

**Critical (Immediate Rollback)**:
- CI job failures caused by the new commit step (push failures blocking the pipeline, malformed commits)

**Non-Critical (Forward Fix)**:
- Cosmetic issues (commit message wording, minor glob scoping)

---

## Progress Tracking

### Phase 1: Switch CI run commands
- [x] `e2e-live` job switched
- [x] `e2e-live-story` job switched

### Phase 2: Add guarded commit step + tighten regression condition
- [x] Permissions added
- [x] Commit step added (both jobs)
- [x] Regression condition tightened

### Phase 3: Docs
- [x] Runbook updated

---

## References

- **Related Runbook**: `docs/runbooks/live-e2e-dogfood-run.md`
- **Related Tasks**: task.65 (trend reporter + `e2e.yml` commit precedent), task.66 (`e2e-live.yml` origin), task.71 (`dogfood:cycle` orchestrator), task.72 (`live-report`), task.73 (stage telemetry), task.74 (model attribution)

---

## Notes

### Important Reminders

- Do not touch `.gitignore` — the chosen mechanism is `git add -f` on explicit paths, not a gitignore negation pattern (which is fragile with nested directories).
- Local/manual `dogfood:cycle` runs remain uncommitted by design — only CI auto-commits.

### Future Improvements

- Archive pruning/rotation if repo size becomes a concern.
- Consider serializing the two CI jobs (`needs:`) if the concurrent-push retry loop proves flaky in practice.

---

**Status:** Accepted

## Definition of Done - PASSED ✅

**Status:** ACCEPTED

**Final QA Gate:** ✅ PASS — `task.76.gate.2.commit-live-dogfood-archives.yml` (95/100), after 2 QA cycles (cycle 1 FAIL → CR-1 fix → cycle 2 PASS).

All applicable Definition of Done criteria verified:

- ✅ **Success Criteria:** all in-scope, statically-verifiable criteria met (both jobs on `dogfood:cycle`, guarded commit step, regression tightening, YAML valid, no TS changes, runbook updated). The 3 live-runtime criteria (one commit w/ archive + trend row; no empty commit; `live-report` full analytics) are documented deferred manual checks per the task's Testing Strategy (`workflow_dispatch` with `RUN_E2E_LIVE=true`).
- ✅ **PR:** #346 — CR-1 (gate inversion) found in QA and fixed; a structural regression now fails CI red again while the archive still commits first.
- ✅ **Security:** PASS — narrowly-scoped `contents: write`; no secret echoed.
- ⚠️ **Compliance:** N/A — internal CI-observability change.
- ✅ **Documentation:** runbook updated.

**Detailed Verification Log:** See [`task.76.dod.1.commit-live-dogfood-archives.md`](./task.76.dod.1.commit-live-dogfood-archives.md).

**Task marked as ACCEPTED on:** 2026-07-04

## QA Testing Results

**QA Status**: PASS (cycle 2 re-review)
**QA Engineer**: QA Engineer (develop-task pipeline)
**Testing Date**: 2026-07-04
**Quality Score**: 95/100 (cycle 2; cycle 1 was 70/100 FAIL)
**Gate Decision**: PASS (cycle 2) — CR-1 fixed and verified in cycle 1; re-review confirmed no new issues

### QA Reports
- **Cycle 1 (FAIL)**: [task.76.qa.1](./task.76.qa.1.commit-live-dogfood-archives.md) / [gate.1](./task.76.gate.1.commit-live-dogfood-archives.yml)
- **Cycle 2 (PASS)**: [task.76.qa.2](./task.76.qa.2.commit-live-dogfood-archives.md) / [gate.2](./task.76.gate.2.commit-live-dogfood-archives.yml)

### Key Findings
- **CR-1 (HIGH, blocking)** — ✅ FIXED (qa-fix cycle 1, verified cycle 2): gate inversion — a structural regression (`dogfood:cycle` exit 1) no longer failed the CI job. Fix: reordered both jobs to run → `always()` archive commit → informational regression-hint → **unified "Fail the job on any cycle failure" step gated on `exit_code != '0'`** (turns the job red on exit 1/2/3). The archive commit still runs first (on `always()`), so a regression run is archived before the job goes red; the regression-hint stays informational.
- CR-2 (advisory / deferred): concurrent-push race dropping an archive commit — task's accepted Medium Risk #1 (`needs:` serialization deferred).
- CR-3 (advisory / future): duplicated commit block across both jobs — extract to a composite action.
- NFR (cycle 2): Security PASS, Performance PASS, Reliability PASS, Maintainability PASS.

## Implementation Summary (2026-07-04)

All three phases implemented in `.github/workflows/e2e-live.yml` + `docs/runbooks/live-e2e-dogfood-run.md`:

- **Phase 1** — both jobs switched from the raw runner to the packaged cycle (`e2e-live` → `npm run dogfood:cycle`, `e2e-live-story` → `npm run dogfood:cycle:story`), so CI now resets/archives/trends/analyses every run.
- **Phase 2** — job-level `permissions: contents: write` added to both jobs; each run step is `continue-on-error: true` with an explicit `set +e` exit-code capture into `outputs.exit_code` (the review.1 `bash -e` fix). Final step order per job (after the QA cycle-1 CR-1 fix): run → guarded "Commit archived report + trend row" (`always()`; force-adds `.e2e/archive/live/<scenario>/*.report.json` + `docs/testing/live-trend.jsonl`, guards via `git diff --cached --quiet`, commits under the hermetic `github-actions[bot]` identity, pushes with a 3-attempt fetch+rebase retry) → informational "On regression" hint (`== '1'`, no exit) → **unified "Fail the job on any cycle failure" step (`exit_code != '0'`)** that turns the job red on exit 1/2/3. This preserves the invariant+budget gate (a structural regression = exit 1 fails red) while the archive commits first via `always()`.
- **Phase 3** — runbook Quick Reference / After-the-run / CI-variant sections document the new CI auto-commit behavior and its local-run distinction.

Validation: `.github/workflows/e2e-live.yml` parses cleanly (10 steps per job, correct ordering); no application TypeScript touched. Live `workflow_dispatch` end-to-end confirmation of the commit behavior is deferred to manual post-merge verification per the Testing Strategy (requires `RUN_E2E_LIVE=true` + secrets).

**Next Steps**:
1. Implement according to the implementation plan (see co-located plan file)
2. Mark checkboxes as completed
3. Hand off to QA when complete
4. QA will create:
   - QA Report: `task.76.qa.[number].commit-live-dogfood-archives.md`
   - Bug Reports (if needed): `task.76.bug.[N].commit-live-dogfood-archives.md`
   - Quality Gate: `task.76.gate.[number].commit-live-dogfood-archives.yml` (co-located in task directory)
