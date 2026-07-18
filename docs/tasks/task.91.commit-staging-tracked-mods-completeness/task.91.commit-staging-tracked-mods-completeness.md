---
id: task.91
title: "Stop dropping tracked source modifications outside lastFilesModified from the pipeline commit"
type: task
description: "Make scoped commit staging include all tracked modifications (not only agent-self-reported ones) so legitimately-changed source files aren't silently dropped from the PR, keeping the committed state equal to the QA-tested state."
tags: [pipeline, commit, staging, correctness, dogfood-regression]
category: infrastructure
status: accepted
priority: High
created: 2026-07-08
updated: 2026-07-09
completed_date: 2026-07-09
estimated_effort_hours: 4
risk_level: medium
epic: null
assignee: unassigned
github_issue: 374
pr_number: 378
---

# Task 91 — Stop dropping tracked source modifications outside `lastFilesModified` from the commit

**Status:** Accepted

## Definition of Done - PASSED ✅

**Status:** ACCEPTED — 2026-07-09

**QA Gate:** ✅ PASS (90/100) — `task.91.gate.1.commit-staging-tracked-mods-completeness.yml`

All Definition of Done criteria verified:
- ✅ **Success Criteria:** SC1/SC2/SC4/SC5 verified by specs + green suite; **SC3 live-verified 2026-07-09** (story PR #53 + task PR #54: 0 `staging drop` warnings, committed diff complete on both pipelines — see gate `sc3_live_verification`).
- ✅ **Tests:** commit.spec 56/56; full suite 1572/1572; `tsc` 0; `biome lint` 0.
- ✅ **PR:** #378 → develop.
- ✅ **Documentation:** task doc (Dev Agent Record, QA Results), plan, QA report, gate. CHANGELOG N/A (internal refactor).
- ✅ **Security:** PASS — no auth/crypto surface; leak backstop preserved.
- ⚠️ **Compliance:** N/A (internal pipeline tooling).
- ✅ **Code Review (Step 3b):** 0 high-confidence bugs; 4 advisory findings (intentional/deferred/cosmetic).

**Accepted post-merge conditions** (non-blocking, tracked in the gate): SC3 live verification; CR-2 out-of-scope-rename follow-up task.

**Detailed Verification Log:** See `task.91.dod.1.commit-staging-tracked-mods-completeness.md`.

**Review**: ✅ All review recommendations from `task.91.review.1.commit-staging-tracked-mods-completeness.md` implemented 2026-07-09

**GitHub Issue**: [#374](https://github.com/Gamaroff/syntact/issues/374)

## 1. Overview

One-sentence: the pipeline's scoped commit staging only stages files inside
`scope = [workItemDir, ...lastFilesModified]`, so a tracked source file the develop/qa agent modified
but did **not** self-report in `lastFilesModified` is left unstaged and dropped from the commit — even
though QA validated it on disk.

- **Scope:** the scoped-staging path in `src/mastra/pipeline/tools/commit.ts` (`stageChanges` +
  `assertStagedWithinScope`), for both story and task pipelines.
- **Key deliverables:** (1) tracked modifications repo-wide (minus vendored trees) are staged, not just
  the allowlisted scope; (2) the untracked-additions allowlist (task.18/39/42 leak backstop) is
  preserved; (3) the "staging drop" warning stops firing for legitimate source edits.
- **Expected outcome:** the committed diff equals the working tree QA tested — no silent deliverable
  loss.

## 2. Motivation

**Discovered in the live dogfood run of 2026-07-08** (`dogfood-story1`). The warning fired **twice**
(QA cycle and final commit):

```
⚠️ staging drop: 1 tracked modification(s) outside scope left unstaged
   (missing from lastFilesModified?): src/setupTests.ts
```

Current problems:

1. **Legitimate source changes are silently dropped from the commit.** `src/setupTests.ts` was modified
   by the agent (needed for the story's tests) but was not in `lastFilesModified`, so it fell outside
   `scope` and `assertStagedWithinScope` left it unstaged. The guard *logs but does not throw* (by
   design, to avoid over-blocking on incidentally-dirty files), so the run proceeds and commits an
   incomplete diff.
2. **Committed state ≠ tested state.** The QA gate ran against the working tree *with* the modification
   on disk (so QA passed), but the committed branch omits it. The accepted PR may not reproduce the
   passing tests — a correctness/traceability hole hiding behind a green QA and `accepted=true`.
3. **The completeness of `lastFilesModified` is agent-dependent.** It relies on the develop/qa agent
   accurately self-reporting every file it touched. Any omission silently narrows the commit.

Benefits of the fix:

- The committed PR always contains every tracked change QA validated — deterministic, agent-independent.
- Keeps the task.18/39/42 protection against sweeping untracked vendored artifacts into the PR.
- Removes a whole class of "works in the run, broken in the merged branch" failures.

## 3. Technical Background

**Current architecture** (`src/mastra/pipeline/tools/commit.ts`):

- `stageChanges({ workingDir, scope })`:
  - **Scoped path** (scope non-empty): stages tracked mods + untracked files **within `scope` only**
    (`git ...  -- ...effectiveScope`, lines ~300-310), then `assertStagedWithinScope`.
  - **Default path** (scope empty): `git add -A -- . :(exclude)<report>` (line ~333) — the old denylist.
- `assertStagedWithinScope` (lines ~382-409):
  - **Over-scope leak** → `throw` (the task.39 backstop: 322 vendored `.agents/**` files once swept in).
  - **Under-scope drop** → `git diff --name-only` filtered to `!isWithinScope && !isVendored` →
    **logged, not thrown** (the drop we hit).
- `scope` is assembled in `create-pr-step.ts:166` and the commit step as
  `[state.workItemDir/storyDir, ...(state.lastFilesModified ?? [])]`.

**Why the allowlist exists:** task.18/39/42 — an un-scoped `git add -A`/`git add -u` once swept the
vendored `.claude`/`.agents` symlink tree into a PR. So untracked additions must stay allowlisted.

**Key insight for the fix:** the leak backstop is really only needed for **untracked** paths. A
**tracked** modification is already part of the repo history — staging it (`git add -u`) can never
introduce a surprise vendored artifact *except* files under the vendored trees, which are already
excluded by `isVendored`/`VENDORED_PREFIXES`. So tracked modifications can be staged repo-wide (minus
vendored prefixes and the in-progress report) without reopening the leak, while untracked additions stay
constrained to the allowlist.

**Target architecture:** in the scoped path, stage **all tracked modifications** repo-wide with the
vendored + report excludes (`git add -u -- . :(exclude)<vendored> :(exclude)<report>`), and keep the
scoped allowlist for **untracked** additions only. The under-scope drop check then has nothing
legitimate to report.

## 4. Scope

**In scope:**
- ✅ Stage all tracked modifications (minus vendored trees + in-progress report) in the scoped path.
- ✅ Keep untracked-file staging constrained to the allowlist (leak backstop intact).
- ✅ Update `assertStagedWithinScope` semantics so tracked mods are no longer flagged as drops.
- ✅ Specs for: a tracked mod outside `lastFilesModified` is committed; a vendored untracked file is NOT.

**Out of scope:**
- ❌ Weakening the over-scope leak `throw` for vendored/untracked leakage.
- ❌ The NUL-safety edge (task.85 — non-ASCII C-quoting) — separate, already tracked.
- ❌ Fixing agent `lastFilesModified` reporting itself (this fix makes the commit robust regardless).

## 5. Breaking Changes

None to public API. Behavioural change: the pipeline commit now includes tracked modifications it
previously dropped. This is the intended correction (completeness), not a regression. The format-heal
commit path (`stageFormatHeal`) and its excludes are unchanged.

## 6. Implementation Plan

> Detailed implementation guide: [task.91.plan.commit-staging-tracked-mods-completeness.md](task.91.plan.commit-staging-tracked-mods-completeness.md)

**Phase 1 — Stage tracked mods repo-wide in the scoped path (Risk: Medium)** ✅
- Files: `src/mastra/pipeline/tools/commit.ts`.
- [x] In the scoped branch of `stageChanges`, stage all tracked modifications repo-wide, excluding the
      vendored trees + the in-progress report. **Implementation deviation from the plan snippet:**
      implemented as *enumerate-then-add* — filter `trackedModList` to `!isVendored && !isReportPath`
      and `git add -- <list>` — **NOT** `git add -u -- . :(exclude)…`. The literal `git add -u -- .`
      FATALS with "pathspec '.' did not match any file(s)" on a clone with zero tracked files (caught by
      the existing task.84 fatal-safety spec); enumerate-then-add is the file's established fatal-safe
      pattern and yields the identical staged set.
- [x] Remove the now-redundant scope-filtered tracked-mod block (the `inScopeTrackedMods` filter +
      `git add -- ...inScopeTrackedMods` call). `trackedMods`/`trackedModList` computation kept
      (`lockfileCompanions` + the Phase-2 guard scope still need it).
- [x] Keep the existing scoped `git ls-files -o` (untracked) add constrained to `effectiveScope`.

**Phase 2 — Align the guard (Risk: Low)** ✅
- Files: `src/mastra/pipeline/tools/commit.ts` (`assertStagedWithinScope`).
- [x] **Expanded the scope passed to the guard call** — `stageChanges` computes
      `const guardScope = [...effectiveScope, ...trackedModList.filter((p) => !isVendored(p))]` and
      passes `guardScope` (not `effectiveScope`) to `assertStagedWithinScope`, so the over-scope leak
      check no longer throws on the tracked mods Phase 1 just staged.
- [x] The over-scope leak check still `throw`s for vendored/out-of-scope **untracked** leakage —
      `guardScope` only widens for already-tracked paths (locked by the rewritten `stageChanges`-throws
      spec: an untracked/vendored staged path still aborts the commit).
- [x] The under-scope drop check no longer fires for tracked mods now staged — the drop set naturally
      empties for legitimate tracked edits.
- [x] Rewrote the two pre-fix specs (`assertStagedWithinScope` over-scope-leak + `stageChanges` scope-
      mode-THROWS) so a staged tracked-mod-outside-declared-scope no longer throws, while a staged
      untracked/vendored-outside-scope path still does.

**Phase 3 — Tests + live verification (Risk: Low)** ◑ (unit ✅; live dogfood deferred to QA/Step 5)
- [x] `commit.spec.ts`: a tracked mod NOT in scope is staged + committed (real-git + fakeRunner); a
      vendored **untracked** file is NOT staged; the report file stays excluded. Full suite green
      (1572/1572), `typecheck` + `lint` clean.
- [x] `npm run dogfood:cycle:story` — **live-verified 2026-07-09**: 0 `staging drop` warnings; committed
      diff complete (PR Gamaroff/syntact-dogfood#53, incl. out-of-story-dir `src/App.test.tsx`).
- [x] Task-pipeline live verification (`stageChanges` shared across `create-pr-step.ts`,
      `commit-step.ts`, `qa-loop-body-step.ts`) — **live-verified 2026-07-09**: 0 warnings, `accepted=true`,
      stage-8 commit executed (PR #54, incl. `package-lock.json`). All three call sites exercised.

## 7. Files Summary

Core implementation:
1. ✅ `src/mastra/pipeline/tools/commit.ts` — scoped-path tracked-mod staging + guard alignment.

Tests:
2. ✅ `src/mastra/pipeline/tools/commit.spec.ts` — completeness + leak-backstop regression cases.

## 8. Testing Strategy

- **Unit:** with a temp git repo (as the existing `commit.spec.ts` does), modify a tracked file outside
  `scope`, run `stageChanges`, assert it is staged and committed; add an untracked file under
  `.agents/` and assert it is NOT staged and the leak guard still throws on an over-scope staged path.
- **Integration:** develop-story fullspine harness — a run that touches a file outside
  `lastFilesModified` commits it. Also verify via the develop-task-fullspine harness (task.37) or
  `npm run dogfood:cycle -- --kind task` — this fix covers both pipelines and `stageChanges` is shared across
  `create-pr-step.ts`, `commit-step.ts`, and `qa-loop-body-step.ts`.
- **Live:** `dogfood:cycle:story` — warning gone, diff complete.

## 9. Success Criteria

**Functional:**
- [x] A tracked source file modified by the agent but absent from `lastFilesModified` is staged and
      committed. *(Proven: real-git spec stages an out-of-scope tracked mod and asserts it lands in the commit.)*
- [x] Untracked additions remain allowlist-constrained; the vendored-tree leak backstop still throws.
      *(Proven: untracked-vendored-not-staged spec + rewritten `stageChanges`-throws spec.)*
- [x] The `staging drop` warning no longer fires for legitimate tracked source edits in a dogfood run.
      *(**Live-verified 2026-07-09** on develop @ 907bdebd. Story pipeline (dogfood-story1 → PR
      Gamaroff/syntact-dogfood#53): **0** `staging drop` warnings across 7 `stageChanges` executions
      (create-pr + 6 qa-fix cycles); committed diff complete incl. `src/App.test.tsx` — outside the story
      dir. Task pipeline (dogfood-task1 → PR #54): **0** warnings, `accepted=true`, stage-8 commit ran; diff
      complete incl. `package-lock.json`. Caveat: neither run adversarially re-hit the under-report drop
      (the 2026-07-08 incidental `src/setupTests.ts` did not recur), so this confirms no-regression +
      completeness, not a positive "caught a dropped file" — that stays unit-proven. See gate
      `sc3_live_verification`.)*

**Code quality:**
- [x] `npm test` (1572/1572) / `npm run typecheck` / `npm run lint` green; new spec cases cover both directions.

**Migration:**
- [x] No dogfood-repo hand-edits; fix is entirely in syntact (`commit.ts` + `commit.spec.ts`).

## 10. Risk Assessment

**MEDIUM — guard scope mismatch (staging fix lands without the guard update).**
- Risk: Phase 1 (repo-wide tracked-mod staging) ships without Phase 2's expanded guard scope, so
  `assertStagedWithinScope`'s over-scope leak check throws on every tracked mod staged outside the
  declared scope — every scoped commit with an out-of-scope tracked edit hard-fails instead of
  completing.
- Probability: Low (both phases are in the same task/PR). Impact: High (blocks all scoped commits with
  an out-of-scope tracked edit — likely the majority of dogfood runs, since `lastFilesModified`
  under-reporting is the norm this task is fixing).
- Mitigation: Phase 1 and Phase 2 must land in the same change — `assertStagedWithinScope` is called
  with `guardScope = [...effectiveScope, ...trackedModList.filter(p => !isVendored(p))]`, not
  `effectiveScope` alone. `commit.spec.ts:1022`/`:1052` are updated in the same change to lock in the
  new semantics, so a regression trips CI immediately rather than surfacing only in a live dogfood run.

**MEDIUM — reopening the vendored-artifact leak.**
- Risk: staging tracked mods repo-wide re-sweeps vendored files.
- Probability: Low. Impact: High (a 300+ file PR).
- Mitigation: `git add -u` only touches **already-tracked** paths; the vendored `.agents`/`.claude`
  trees are excluded by `VENDORED_PREFIXES` in the same pathspec, and the over-scope `throw` remains as
  the backstop. Add an explicit spec that a tracked-but-vendored change is excluded.

**LOW — committing an incidentally-dirty tracked file.**
- Risk: a tracked file the clone dirtied incidentally (not by the agent) gets committed.
- Probability: Low (per-run fresh clone). Impact: Low.
- Mitigation: acceptable trade — completeness of the deliverable outweighs an occasional incidental
  tracked change; untracked noise (the larger risk) stays allowlisted.

## 11. Rollback Plan

**Immediate (<1h):**
- Triggers: a dogfood run PR contains vendored `.agents/**` files, or `assertStagedWithinScope` starts
  throwing on legitimate commits.
- Steps: single-commit revert of the task PR → staging returns to the allowlist-only behaviour.
- Validation: `commit.spec.ts` green; a dogfood run PR contains only in-scope files.

**Partial:** keep Phase 1 tracked-mod staging, revert only the guard change if the drop-log wording
regresses.

**Forward fix:** tighten the tracked-mod pathspec (add excludes) rather than reverting.

**Triggers:** Critical = vendored files leak into a PR; Non-critical = drop-log noise.

## 12. Dev Agent Record

**Implementation Summary**: The scoped branch of `stageChanges` (`src/mastra/pipeline/tools/commit.ts`)
now stages **all** tracked modifications repo-wide (minus the vendored `.agents`/`.claude` trees and the
in-progress implementation report) instead of only the subset inside the allowlist scope. Untracked
additions stay allowlist-constrained (the task.18/39/42 leak backstop). The bidirectional guard
(`assertStagedWithinScope`) is called with a widened `guardScope` so the repo-wide tracked staging does
not trip the over-scope leak `throw`, while an untracked/vendored out-of-scope path still aborts the commit.

**Start / Completion Date**: 2026-07-09.

**Implementation Approach**:
- **Phase 1 (staging)** — replaced the `inScopeTrackedMods` filter + `git add -- …` with a repo-wide
  tracked-mods pass. Kept `trackedMods`/`trackedModList` (`git diff --name-only`) since
  `lockfileCompanions` and the Phase-2 guard scope consume it.
- **Deviation from the plan snippet (deliberate, documented)**: the plan specified
  `git add -u -- . :(exclude)…`. That literal form FATALS ("pathspec '.' did not match any file(s) known
  to git") when the clone has zero tracked files under `.` — reproduced by the existing task.84
  fatal-safety spec. Implemented instead as **enumerate-then-add**: `trackedModList.filter(p =>
  !isVendored(p) && !isReportPath(p))` then `git add -- <list>` (guarded on non-empty). Same staged set,
  no fatal — and consistent with the file's task.84 enumerate-then-add posture.
- **Phase 2 (guard)** — `guardScope = [...effectiveScope, ...trackedModList.filter(p => !isVendored(p))]`
  passed to `assertStagedWithinScope`. Untracked/vendored leaks are absent from `trackedModList`, so they
  are still flagged and thrown.
- **Behavioural change worth noting**: an explicitly-scoped **vendored tracked** modification is now
  excluded from the commit (the vendored trees are unconditionally excluded from the tracked pass). This
  matches task §Scope ("stage all tracked modifications minus vendored trees") and §10 mitigation ("add
  an explicit spec that a tracked-but-vendored change is excluded"). Targeted vendored **untracked**
  additions are still stageable via the allowlist.

**Testing Results**: `commit.spec.ts` 56/56; full suite **1572/1572** pass; `typecheck` (whole project)
and `biome lint` clean. New/updated coverage: out-of-scope tracked mod staged **and committed**
(real-git); untracked vendored file NOT staged (real-git); report excluded; `stageChanges` no longer
throws on an out-of-scope tracked mod but still throws on an untracked/vendored leak; `assertStagedWithinScope`
widened-scope semantics. Rewrote 3 pre-fix specs that asserted the old scope-constrained behaviour.

**File List** (modified):
- `src/mastra/pipeline/tools/commit.ts` — repo-wide tracked-mod staging (enumerate-then-add) + `guardScope`.
- `src/mastra/pipeline/tools/commit.spec.ts` — completeness + leak-backstop regression cases; 3 rewritten specs.

**Deferred Work**: live `dogfood:cycle:story` and task-pipeline live verification (heavyweight/outward) —
handled by the pipeline's QA/live step, not the develop step.

**Change Log**:
- 2026-07-09 — Implemented Phases 1–2; rewrote/added specs; suite green. Status → In Progress.
- 2026-07-09 — QA cycle 1: gate PASS (90/100); deployment production-CONDITIONAL. See QA Testing Results.
- 2026-07-09 — SC3 live verification completed (post-merge): story PR Gamaroff/syntact-dogfood#53 + task
  PR #54; 0 `staging drop` warnings, committed diff complete on both pipelines; deployment production →
  APPROVED. Gate `sc3_live_verification` recorded. Caveat: under-report drop condition not adversarially
  re-hit this run (no-regression + completeness confirmed; positive catch stays unit-proven).

## QA Testing Results

**QA Status**: PASS
**QA Engineer**: QA Engineer (develop-task pipeline, cycle 1)
**Testing Date**: 2026-07-09
**Quality Score**: 90/100
**Gate Decision**: PASS (deployment: staging APPROVED / production CONDITIONAL)

### QA Report
- **Full Report**: [task.91.qa.1.commit-staging-tracked-mods-completeness.md](./task.91.qa.1.commit-staging-tracked-mods-completeness.md)
- **Gate File**: [task.91.gate.1.commit-staging-tracked-mods-completeness.yml](./task.91.gate.1.commit-staging-tracked-mods-completeness.yml)

### Test Coverage Summary
- **Tests Executed**: 56 (commit.spec) / 1572 (full suite) — all pass; typecheck + lint clean
- **Phases Verified**: 2/2 code phases (Phase 3 unit-complete, live deferred)
- **Critical Issues**: 0 (no high-confidence code-review bugs)
- **NFR Status**: Security: PASS, Performance: PASS, Reliability: PASS, Maintainability: PASS

### Key Findings
Core fix correct and thoroughly tested. Adversarial review found 4 advisory findings (no high-confidence bugs): CR-1 targeted-vendored-tracked exclusion (**intentional** per §Scope/§10), CR-2 out-of-scope rename half-apply (**deferred** to follow-up task — low probability), CR-3 report-predicate parity (non-issue), CR-4 guardScope dedup (cosmetic). SC3 (live dogfood) proven mechanically at unit level; **live run completed 2026-07-09** — story PR Gamaroff/syntact-dogfood#53 + task PR #54, 0 `staging drop` warnings and committed diff complete on both pipelines (gate `sc3_live_verification`). See the QA report for full detail.
