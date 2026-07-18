---
id: task.114
title: "Prevent a half-applied out-of-scope rename in the pipeline scoped commit staging"
type: task
description: "Stop the scoped commit-staging path from committing a lone out-of-scope tracked deletion (a rename's old side) without its untracked replacement, which task.91's repo-wide tracked-mod staging can produce — a broken intermediate commit."
tags: [pipeline, commit, staging, correctness, rename, task.91-followup]
category: infrastructure
status: accepted
priority: Medium
created: 2026-07-09
updated: 2026-07-16
completed_date: 2026-07-16
pr_number: 446
estimated_effort_hours: 2
risk_level: low
epic: null
assignee: unassigned
github_issue: 379
pr_number: null
---

# Task 114 — Prevent a half-applied out-of-scope rename in scoped commit staging

**Status:** Accepted
**Review**: ✅ All review recommendations from `task.114.review.1.commit-staging-out-of-scope-rename-half-apply.md` implemented 2026-07-15
**Development**: ✅ All 3 phases implemented 2026-07-16 — `npm test` 1817/1817, `typecheck`/`lint` green

**GitHub Issue**: [#379](https://github.com/Gamaroff/syntact/issues/379)

**Origin**: Code-review finding **CR-2** from the QA of [task.91](../task.91.commit-staging-tracked-mods-completeness/task.91.commit-staging-tracked-mods-completeness.md) (gate `task.91.gate.1`, `recommendations.future`).

## 1. Overview

One-sentence: after task.91 made the scoped path stage **all** tracked modifications repo-wide, an
out-of-scope **rename** can now half-apply — the old-side **deletion** is staged repo-wide while the new
untracked side stays allowlist-constrained (scope-bounded), so the commit can delete a file without its
replacement.

- **Scope:** the scoped-staging branch of `stageChanges` in `src/mastra/pipeline/tools/commit.ts` (the
  `trackedModsToStage` add introduced by task.91).
- **Key deliverables:** (1) an out-of-scope tracked **deletion** is no longer committed alone; (2) the
  task.91 completeness fix for out-of-scope **modifications** is preserved; (3) specs cover a rename
  whose new side is out of scope.
- **Expected outcome:** no broken intermediate commit (a deletion with no replacement) from a scoped
  pipeline commit; in-scope renames continue to stage both sides.

## 2. Motivation

**Discovered in QA of task.91** (adversarial diff review, CR-2, confidence medium). task.91 stages every
tracked modification repo-wide (minus vendored + report). `git diff --name-only` lists a rename's old
path as a **deletion**, so `git add -- <old>` stages the removal repo-wide. The new path is an
**untracked** file; task.91 deliberately keeps untracked additions allowlist-constrained (the task.39
leak backstop), so a new path **outside** `effectiveScope` is NOT staged.

Net effect for an out-of-scope rename whose new path the agent did not report in `lastFilesModified`:

- old path: **deleted** in the commit,
- new path: **absent** from the commit,

→ a broken intermediate state (imports of the new file fail; the deletion may break the build). The
pre-task.91 code staged **neither** side (both dropped), which was incomplete but not build-breaking.

Current problems:

1. **A scoped pipeline commit can be broken.** This is the pipeline's core commit path (`create-pr-step`,
   `commit-step`, `qa-loop-body-step` all call `stageChanges`), so the blast radius is every scoped commit.
2. **Low probability, but real.** It requires the agent to rename a tracked file and report neither path
   (the new path is normally reported → in scope → staged). Across many runs it will eventually occur.

Benefits of the fix:

- The scoped commit is never left with a lone deletion; renames are either fully applied (both sides) or
  not applied (neither) — never half.
- Keeps task.91's completeness win for out-of-scope **modifications**.

## 3. Technical Background

**Current architecture** (`src/mastra/pipeline/tools/commit.ts`, post-task.91):

- `stageChanges` scoped branch computes `trackedModList = splitGitLines(git diff --name-only)` and stages
  `trackedModsToStage = trackedModList.filter(p => !isVendored(p) && !isReportPath(p))` via
  `git add -- <list>` — **repo-wide**, including out-of-scope deletions (rename old sides).
- Untracked additions are enumerated by `git ls-files -o --exclude-standard -- ...effectiveScope
  :(exclude)<report>` and added — **scope-bounded** (the task.39 leak backstop).
- `assertStagedWithinScope` receives `guardScope = [...effectiveScope, ...trackedModList.filter(!isVendored)]`.

**Key insight for the fix:** a rename's two sides are asymmetric under the current logic — the old-side
deletion is unconstrained (tracked) while the new-side addition is scope-constrained (untracked). The
half-apply is eliminated by making the **deletion** side obey the same scope constraint as the addition
side: an out-of-scope tracked **deletion** should not be staged (matching pre-task.91 deletion behaviour),
while out-of-scope tracked **modifications/additions** stay staged (task.91's fix).

**Target architecture:** in the scoped path, split tracked changes into deletions vs non-deletions.
Stage non-deletions repo-wide (task.91 completeness). Stage deletions only when within `effectiveScope`.
An out-of-scope rename then stages neither side (old side scope-guarded, new side already scope-bounded) —
never a lone deletion.

## 4. Scope

**In scope:**
- ✅ Guard out-of-scope tracked **deletions** out of the repo-wide `trackedModsToStage` add.
- ✅ Preserve task.91 staging of out-of-scope tracked **modifications/additions**.
- ✅ Specs: an out-of-scope rename stages neither side (no lone deletion); an in-scope rename stages both;
  an out-of-scope pure modification still stages (task.91 regression guard).

**Out of scope:**
- ❌ Staging the untracked new-side of an out-of-scope rename (would reopen the task.39 untracked leak —
  untracked additions stay allowlist-constrained).
- ❌ Full git rename-pair detection (`-M`) — the deletion-scope guard is sufficient and simpler.
- ❌ Re-visiting the task.91 vendored-tracked exclusion (CR-1) or the NUL-safety edge (task.85).

## 5. Breaking Changes

None to public API. Behavioural: an out-of-scope tracked **deletion** is no longer staged by a scoped
commit (reverting to the pre-task.91 deletion behaviour for out-of-scope deletions), while out-of-scope
**modifications** continue to stage. Trade-off: a genuine out-of-scope deletion (not a rename) is left
unapplied — a benign lingering file, strictly safer than a build-breaking lone deletion.

## 6. Implementation Plan

> Detailed implementation guide: [task.114.plan.commit-staging-out-of-scope-rename-half-apply.md](task.114.plan.commit-staging-out-of-scope-rename-half-apply.md)

**Phase 1 — Guard out-of-scope deletions (Risk: Low)**
- Files: `src/mastra/pipeline/tools/commit.ts`.
- [x] Determine deletions without breaking the existing call sequence — prefer `existsSync`-based
      detection (a deleted tracked path is absent on disk; `existsSync` is already imported/used) over a
      new `git diff --diff-filter=D` call, which would shift the fakeRunner call-sequence assertions.
      (If a git-status source is preferred, update the affected fakeRunner sequence specs accordingly.)
- [x] Extend the `trackedModsToStage` filter: additionally drop `p` when it is a deletion AND
      `!isWithinScope(p, effectiveScope)`. Modifications/additions are unaffected.
- [x] Keep `guardScope` consistent with what is actually staged — verified, not modified: `guardScope`
      already includes every entry of `trackedModList` (staged or not), so a newly-unstaged out-of-scope
      deletion is still recognised as "in scope" by `assertStagedWithinScope`'s under-scope drop check and
      is correctly NOT flagged as a spurious drop (confirmed by the rename specs below, which log no drop
      warning). The CR-4 dedup refactor was left out as genuinely optional — no correctness gap without it.

**Phase 2 — Tests (Risk: Low)**
- Files: `src/mastra/pipeline/tools/commit.spec.ts`.
- [x] Real-git: rename a tracked file whose new path is OUTSIDE scope → assert NEITHER the old-path
      deletion NOR the new path is staged/committed (no lone deletion).
- [x] Real-git: rename a tracked file whose new path is IN scope → assert BOTH sides stage.
- [x] Regression: an out-of-scope tracked **modification** (not a deletion) still stages (task.91).
- [x] Confirm no fakeRunner sequence specs regress (choose the `existsSync` detection to avoid a new git call).
      Two EXISTING fakeRunner tests assert an out-of-scope tracked modification stages using a synthetic
      `/x/...` workingDir (`commit.spec.ts:523`, `commit.spec.ts:669`) — `existsSync` reports every
      synthetic path as absent, so the new deletion guard would wrongly drop their out-of-scope assertions
      (`app.ts`, `src/unrelated.ts`). Rewrite those two assertions onto a real temp git repo via
      `initRepoWithOrigin()` (do NOT scope their tracked paths into `effectiveScope` — that would remove
      the regression coverage they exist to provide). The real-git integration test at `commit.spec.ts:784`
      already covers this case end-to-end and needs no change.

**Phase 3 — Verify (Risk: Low)**
- [x] `npm test` / `npm run typecheck` / `npm run lint` green.

## 7. Files Summary

Core implementation:
1. `src/mastra/pipeline/tools/commit.ts` — deletion-scope guard in the scoped `trackedModsToStage` add
   (`isDeletion` via `existsSync`; an out-of-scope tracked deletion is filtered out of the repo-wide add).

Tests:
2. `src/mastra/pipeline/tools/commit.spec.ts` — 2 new rename-direction integration tests (out-of-scope
   rename stages neither side; in-scope rename stages both sides), plus the 2 existing fakeRunner tests
   at (former) lines 523/669 converted to real temp-git-repo integration tests to remain compatible with
   the new `existsSync`-based deletion detection.

## 8. Testing Strategy

- **Unit:** with the existing temp-git-repo helper (`initRepoWithOrigin`) in `commit.spec.ts`, `git mv` a
  tracked file (or delete+add) so the old side is a tracked deletion and the new side untracked; run
  `stageChanges` with a scope that excludes the new path; assert neither side is staged. Repeat with the
  new path in scope and assert both sides stage. Add a pure out-of-scope modification case as the task.91
  regression guard.
- **Integration:** the develop-story/develop-task fullspine harness already exercises `stageChanges`; no
  new integration needed beyond the unit real-git cases.

## 9. Success Criteria

**Functional:**
- [x] An out-of-scope rename stages neither side (no lone deletion committed).
- [x] An in-scope rename stages both sides.
- [x] An out-of-scope tracked modification still stages (task.91 preserved).

**Code quality:**
- [x] `npm test` / `npm run typecheck` / `npm run lint` green; new spec cases cover both rename directions.
- [x] No fakeRunner call-sequence spec regressions (the 2 tests that would have regressed were converted
      to real-git integration tests per the review's Q3 decision, rather than left broken).

**Migration:**
- [x] Change confined to `commit.ts` + `commit.spec.ts`; no dogfood-repo hand-edits.

## 10. Risk Assessment

**LOW — reintroducing an out-of-scope-deletion drop.**
- Risk: guarding out-of-scope deletions means a genuine out-of-scope deletion (not a rename) is left
  unapplied in the scoped commit.
- Probability: Low. Impact: Low (a lingering file, not a build break; the agent's reported deliverables
  are in scope and stage normally).
- Mitigation: accepted trade — a lingering file is strictly safer than a lone build-breaking deletion; the
  common case (agent reports the new path) stages both sides.

**LOW — detection-method test churn.**
- Risk: choosing a `git diff --diff-filter=D` source shifts the fakeRunner call-sequence assertions.
- Probability: Medium if that source is chosen. Impact: Low (test-only).
- Mitigation: prefer `existsSync`-based deletion detection (no new git call), or update the sequence specs
  in the same change.

## 11. Rollback Plan

**Immediate (<1h):**
- Triggers: a scoped commit unexpectedly drops a legitimate in-scope change, or a spec regresses in CI.
- Steps: single-commit revert → staging returns to task.91 behaviour (out-of-scope deletions staged again).
- Validation: `commit.spec.ts` green; a dogfood run PR contains the expected files.

**Partial:** revert only the deletion guard, keep any `guardScope`/dedup refactor.

**Forward fix:** switch the deletion-detection source (existsSync ↔ git status) rather than reverting.

**Triggers:** Critical = a legitimate in-scope deliverable dropped from a commit; Non-critical = spec-only churn.

## QA Testing Results

**QA Status**: PASS
**QA Engineer**: QA Engineer
**Testing Date**: 2026-07-16
**Quality Score**: 100/100
**Gate Decision**: PASS

### QA Report
- **Full Report**: [task.114.qa.1.commit-staging-out-of-scope-rename-half-apply.md](./task.114.qa.1.commit-staging-out-of-scope-rename-half-apply.md)
- **Gate File**: [task.114.gate.1.commit-staging-out-of-scope-rename-half-apply.yml](./task.114.gate.1.commit-staging-out-of-scope-rename-half-apply.yml)

### Test Coverage Summary
- **Tests Executed**: 1817 (60 in `commit.spec.ts`, +4 net vs. pre-task baseline: 2 new rename-direction tests, 2 converted from fakeRunner to real-git)
- **Phases Verified**: 3/3
- **Critical Issues**: 0
- **NFR Status**: Security: PASS, Performance: PASS, Reliability: PASS, Maintainability: PASS

### Key Findings
No critical or medium issues identified. Adversarial diff code review (Step 3b) found zero findings. All 12 success criteria met on first QA cycle.

## Definition of Done - PASSED ✅

**Status:** ACCEPTED

### QA Report Summary

**QA Report**: `task.114.qa.1.commit-staging-out-of-scope-rename-half-apply.md`
**Gate File**: `task.114.gate.1.commit-staging-out-of-scope-rename-half-apply.yml`
**Gate Status**: ✅ PASS
**Quality Score**: 100/100

All Definition of Done criteria have been verified:

✅ **Success Criteria:** All 6 criteria met — an out-of-scope rename stages neither side; an in-scope rename stages both sides; an out-of-scope tracked modification still stages (task.91 preserved); tests/typecheck/lint green with both rename directions covered; no fakeRunner call-sequence regressions; change confined to `commit.ts` + `commit.spec.ts`.
✅ **Tests:** 1817/1817 pass (independently re-verified twice — once by QA, once by the finalise DoD agent), 60/60 in `commit.spec.ts`.
✅ **PR Review:** PR #446 (OPEN, no CHANGES_REQUESTED — solo-authored autonomous pipeline run, no external-review-required step in this repo's workflow).
✅ **Documentation:** N/A — internal pipeline-tool correctness fix with no public API/CLI/config/user-visible surface, consistent with sibling tasks 42/84/91 (none carry a CHANGELOG entry either).
✅ **Security Review:** ✅ PASS — no secrets, no unsafe eval/exec patterns, no PII logging; git invocation uses `execFile` with array argv (no injection risk).
✅ **Compliance Review:** N/A — no GDPR/PCI-DSS/WCAG/HIPAA surface (pure internal git-staging logic change).

**Detailed Verification Log:** See `task.114.dod.1.commit-staging-out-of-scope-rename-half-apply.md` for complete verification evidence and timestamps.

**Task marked as ACCEPTED on:** 2026-07-16
