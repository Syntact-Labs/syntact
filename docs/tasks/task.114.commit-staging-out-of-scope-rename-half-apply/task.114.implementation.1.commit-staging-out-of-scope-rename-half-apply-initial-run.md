# Implementation Report: Prevent a half-applied out-of-scope rename in scoped commit staging

**Task**: `task.114.commit-staging-out-of-scope-rename-half-apply.md`
**Run Number**: 1
**Started**: 2026-07-15 00:00
**Status**: Completed

---

## Summary

Guards the scoped commit-staging path in `src/mastra/pipeline/tools/commit.ts` against half-applying
an out-of-scope tracked rename (old-side deletion staged repo-wide while the new untracked side stays
scope-bounded), per task.91's QA gate finding CR-2. This run implements Phase 1 (deletion-scope guard)
and Phase 2 (rename-direction spec coverage) per the task's Implementation Plan.

---

## Pipeline Configuration

| Setting | Value |
|---------|-------|
| Feature branch base | develop |
| PR target | develop |
| qa-planning gate | skipped (auto) |
| Task risk level | low |
| Pipeline mode | lite (risk_level=low, phase_count=0, single_module=true) |
| Always-load files | 1 file — docs/architecture/concepts/coding-standards.md |
| Board status | Backlog (pre-pipeline) → In Progress ✅ (Signal Work Started, this run) |

---

## Pipeline Progress

| Step | Status | Required Artifacts | Notes | Subagent summary ref |
|------|--------|--------------------|-------|----------------------|
| 1. create-branch | ✅ Done | Branch `feature/task.114.*` exists in git | Created during a standalone `/review-task` run's branch setup (base: develop), pushed to origin. Re-used here rather than recreated. | — |
| 2. review-task | ✅ Done | `task.114.review.1.commit-staging-out-of-scope-rename-half-apply.md` exists | Ran standalone before this pipeline invocation. READY TO IMPLEMENT, 9/10, 0 critical / 2 important issues (both fixed in-review: stale GitHub issue #379 renumbering, under-specified test-migration guidance for 2 fakeRunner tests). Status promoted `planned` → `in progress` (registry-valid substitute for the generic "Ready for Development" — this repo's `sync-registry` vocabulary has no such state; see task-status-vocabulary precedent from task.116). Committed `9a09f94` + registry-sync follow-up `1749fe6`; pushed to origin (pre-push gate: 1815/1815 tests). | — |
| 3. develop | ✅ Done | Task status == `Ready for Review` | Single-iteration: all 3 phases implemented per the plan file. `npm test` 1817/1817 (+2 new), `typecheck`/`lint` clean. Status promoted `in progress` → `ready for review`. Committed `44c99f7`; pushed to origin (pre-push gate: 1817/1817 tests). Dev-complete comment posted to issue #379. | — |
| 4. create-pr | ✅ Done | PR URL; issue comment posted | PR #446: https://github.com/Gamaroff/syntact/pull/446 (develop ← feature/task.114.*). Issue #379 commented + board moved to In Review. | — |
| 5–6. qa-task / qa-fix loop | ✅ Done | `task.114.qa.{N}.*.md`; `task.114.gate.{N}.*.yml`; PR comment posted | Cycle 1: PASS (100/100), 0 issues, 0 code-review findings — clean pass, no qa-fix needed. | — |
| 7. finalise | ✅ Done | `task.114.dod.{N}.*.md`; task `status: accepted` | DoD: ACCEPTED (6/6 SCs, security PASS, compliance N/A, docs N/A). Canonical PR comment + full DoD body posted. Issue #379 closed + board → Done. Sprint Review summary generated. Committed `9e6cce5`; pushed. | — |
| 8. commit-changes | ✅ Done | All artifacts committed and pushed | Report committed in the terminal Step 8 commit; pushed to PR #446. | — |

> The `Subagent summary ref` column points to the JSON artifact described in `references/subagent-summary-artifact.md`. Use `—` for steps that don't dispatch a subagent or for in-flight pipelines started before this column existed.

---

## Decisions Log

### Pipeline Startup — 2026-07-15

- Feature branch base: develop — branch `feature/task.114.commit-staging-out-of-scope-rename-half-apply`
  already existed (created during a standalone `/review-task` run's branch setup, base develop).
  Confirmed `develop` as the recorded base for the Decisions Log (no PR opened yet, so no divergent
  target was possible).
- PR target branch: develop (default — no prior signal to the contrary).
- qa-planning gate: skipped (auto — no prompt).
- **Steps 1-2 pre-satisfied**: this `/develop-task` invocation follows a standalone `/create-task` →
  `/review-task` run earlier (2026-07-15), outside this pipeline session. Branch creation (Step 1) and
  review (Step 2) were already completed but **not yet committed** when this orchestrator was invoked
  (`task.114.review.1...md` was untracked; the task + plan docs carried uncommitted in-review fixes).
  User confirmed (AskUserQuestion, "Resume from Step 2") to treat Step 1 as done and the existing
  review.1 report + applied fixes as Step 2's output, rather than re-running `/review-task` (which would
  duplicate a clean 9/10 review with no new information — task doc unchanged since that review).
- Status correction: task frontmatter/body `status` was still `planned` despite the review's
  READY TO IMPLEMENT outcome and the GitHub issue #379 comment explicitly noting "status left as
  planned (registry-sync vocabulary has no valid 'ready for development' state)". Promoted
  `planned` → `in progress` here, matching this repo's actual status vocabulary
  (planned → in progress → ready for review → accepted) and the identical precedent set by task.116's
  Step 2 (see that task's implementation report, same resume scenario).
- Tracker: `tracker=github`, issue #379 `OPEN`, no PR yet. Issue title/body had already been corrected
  from stale "Task 94" references to "Task 114" during the standalone review (per that review's Q4).
  Board: issue was not yet on the project board (item-list query for #379 returned empty pre-pipeline).
- Signal Work Started (this run, post branch+lock): posted "Pipeline started — branch:
  `feature/task.114.commit-staging-out-of-scope-rename-half-apply`" comment
  (https://github.com/Gamaroff/syntact/issues/379#issuecomment-4985510113); added issue #379 to project
  board 2 and moved Status → In Progress (verified via post-condition query: `status: "In progress"`);
  Priority was unset, so auto-set to P2 – Medium.
- Lite-mode detection (`npm run lite-mode`): `risk_level=low`, `phase_count=0`, `single_module=true` →
  boolean recompute (`risk_ok=true AND phase_count<3 AND single_module=true`) agrees with the CLI's own
  `pipeline_mode: lite` — no discrepancy. `skills-config.yaml` exists;
  `always_load_files=["docs/architecture/concepts/coding-standards.md"]`.
- Plan file found: `task.114.plan.commit-staging-out-of-scope-rename-half-apply.md` — included as
  implementation context for `/develop`; already carries the review's test-migration fixes (exact
  fakeRunner test names/lines and the real-temp-git-repo remediation for
  `commit.spec.ts:523`/`commit.spec.ts:669`).
- Review-outcome tracker comment: the standalone `/review-task` run already posted a "Task Review
  Complete" comment to issue #379 with the READY TO IMPLEMENT outcome and fix summary — not duplicated
  here (Step 2's tracker-comment protocol is satisfied by the pre-existing comment).

---

## Issues Log

_Problems encountered and how they were resolved or escalated._

### Step 3 — Develop

- **Phase 1** (`src/mastra/pipeline/tools/commit.ts`): extended the `trackedModsToStage` filter with an
  `isDeletion` check (`!existsSync(path.join(workingDir, p))`, reusing the already-imported `existsSync`
  per the plan — no new git call, no fakeRunner call-sequence shift). An out-of-scope tracked deletion
  is now excluded from the repo-wide add; modifications/additions are unaffected. Left `guardScope`
  unmodified after verifying (via the passing rename specs, no spurious drop-warning) that it already
  includes every entry of `trackedModList` — an unstaged out-of-scope deletion is still recognised as
  "in scope" by the under-scope drop check, so the optional CR-4 dedup fold-in was not needed for
  correctness and was left out to keep the change minimal.
- **Phase 2** (`src/mastra/pipeline/tools/commit.spec.ts`): added 2 new real-git integration tests
  (out-of-scope rename → neither side staged; in-scope rename → both sides staged) using `git mv` +
  `git reset` to simulate the pipeline's pre-stage working-tree state (matching the task.114 review's
  live git experiment — `git mv` stages a rename immediately, which `git reset` must undo first).
  Converted the 2 fakeRunner tests flagged by the review (former `commit.spec.ts:523`/`:669`) to real
  temp-git-repo tests per the review's Q3 decision — their synthetic `/x/...` paths made `existsSync`
  always report `false`, misclassifying an out-of-scope tracked *modification* as a deletion and
  wrongly dropping it. The literal git-argv call-sequence assertions were necessarily replaced with
  `git diff --cached` staged-state assertions (the real-git pattern already used at the line-784
  integration test); all substantive behavioral assertions (in-scope/out-of-scope/vendored staging,
  drop-log absence) were preserved.
- **Implementation discovery (not a plan deviation in substance)**: the in-scope rename test's
  `git diff --cached --name-only` initially reported only the new path, not the deletion — the
  environment's global `diff.renames` config detects a staged 100%-similarity rename pair and collapses
  the name-only report to a single line. Fixed by asserting with `--no-renames` in that one test so both
  underlying staged paths are visible; the deletion IS correctly staged (confirmed via
  `--name-status` showing `R100` and via direct instrumentation) — this was a test-assertion gap, not an
  implementation bug.
- Full repo test suite: 1817/1817 pass (1815 baseline + 2 new rename-direction tests), 0 fail.
  `tsc --noEmit` clean. `biome check --write` reformatted the edited region of `commit.spec.ts`
  (line-wrapping only); tests re-run green after the format pass.
- Task doc: Phase 1/2/3 and Success Criteria checkboxes checked off; Files Summary updated; status
  frontmatter/body promoted `in progress` → `ready for review`. `npm run sync-registry -- --check`
  clean (no drift — `ready for review` and `in progress` share the same registry bucket).
- No `CHANGELOG.md` entry: this is an internal pipeline commit-staging correctness fix with no
  externally observable behaviour change; the sibling task.91/84/42 fixes to the same tool were
  likewise never recorded in `CHANGELOG.md` (checked — no matches for `stageChanges`/`commit.ts`).

---

## QA Iteration History

_Track each QA review/fix cycle._

### QA Cycle 1 — 2026-07-16
**Gate Result**: PASS
**Issues Found**: none (0 HIGH, 0 MEDIUM, 0 LOW; code review 0 bugs, 0 cleanups)
**Action**: Proceeding to finalise — clean pass, no qa-fix needed.

---

## Completion

**Finished**: 2026-07-16 02:40
**Final Status**: Completed
**Branch**: feature/task.114.commit-staging-out-of-scope-rename-half-apply
**PR**: https://github.com/Gamaroff/syntact/pull/446
**QA Iterations**: 1 (clean PASS, no qa-fix needed)
**DoD Summary**: docs/tasks/task.114.commit-staging-out-of-scope-rename-half-apply/task.114.dod.1.commit-staging-out-of-scope-rename-half-apply.md

### Completion Summary

Task 114 closes task.91's QA gate finding CR-2: an out-of-scope tracked rename could half-apply in the
pipeline's scoped commit-staging path (old-side deletion staged repo-wide while the new untracked side
stayed allowlist-bounded). A deletion-scope guard (`isDeletion` via `existsSync`) now excludes out-of-scope
tracked deletions from the repo-wide add, while preserving task.91's completeness for out-of-scope
modifications. Steps 1-2 (branch + review) were pre-satisfied by a standalone `/create-task` →
`/review-task` run before this pipeline invocation (user confirmed "Resume from Step 2"). Development
(Step 3) implemented all 3 plan phases in one iteration: the guard predicate, 2 new rename-direction
real-git tests, and 2 fakeRunner tests converted to real-git per the review's Q3 decision. QA (Steps 5-6)
passed clean on cycle 1 (100/100, 0 code-review findings). Finalise (Step 7) verified all 6 success
criteria via 4 parallel DoD agents (AC/security PASS, compliance/docs N/A — consistent with sibling
tasks 42/84/91) and accepted the task. 1817/1817 tests pass throughout (independently re-verified 4
times across the pipeline).
