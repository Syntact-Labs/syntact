---
id: task.42
title: "Scope the develop-task commit stage to the work item (close the task.18 allowlist's tracked-modification gap)"
status: accepted
category: bugfix
priority: Critical
created: 2026-06-26
updated: 2026-06-26
completed_date: 2026-06-26
pr_number: 258
estimated_effort_hours: 6
risk_level: medium
epic: null
assignee: unassigned
depends_on: null
---

# Task 42 — Scope the develop-task commit stage to the work item

> **Source:** FIX-1 from the task.39 controlled dogfood run (observation report:
> `../task.39.dogfood-controlled-run/task.39.implementation.1.dogfood-controlled-run-initial-run.md`).

> **Review:** ✅ All review recommendations from `task.42.review.1.commit-staging-scope-fix.md` implemented 2026-06-26 (diagnosis corrected: the leak is `git add -u`, not `git add -A`).
> Re-reviewed 2026-06-26 (`task.42.review.2.commit-staging-scope-fix.md`): diagnosis verified accurate against live code; Phase 2 assertion made bidirectional (drop guard added) + normalisation note. READY TO IMPLEMENT.
> Confirmation review 2026-06-26 (`task.42.review.3.commit-staging-scope-fix.md`, develop-task pipeline Step 2): diagnosis re-verified line-by-line; 0 critical / 0 important; readiness 9/10. Status promoted `planned → Ready for Development`.

## 1. Overview

The live `developTaskWorkflow` commit stage leaks **all tracked modifications repo-wide** into the PR, not just the work item's files. In the task.39 run, PR #7 on `syntact-dogfood` contained **346 files — 322 of them unrelated `.agents/**` vendored-skill files** plus stray docs (`epic-registry.md`, `task-registry.md`, `prd.todo-app/**`, `.github/workflows/ci.yml`, `AGENTS.md`). The task's real deliverables were buried.

**Root cause (corrected).** The task.18 allowlist *is* live (`src/mastra/pipeline/tools/commit.ts:111-126`, `status: accepted`), but it only scopes **untracked** files. The staging step still runs `git add -u` (commit.ts:120), which stages **every tracked modification anywhere in the clone** with no pathspec. When `prettier --write .` (task.45) reformatted the 322 tracked `.agents/**` files, `git add -u` swept all of them — the allowlist never sees tracked mods. There is **no** `git add -A` on the live path; the fix is to close the tracked-modification gap, not to introduce scoping that already exists. Constrain tracked-mod staging to the work item + the files the develop/qa-fix stages actually changed, and hard-exclude vendored tooling.

## 2. Motivation

- An incoherent, hundreds-of-files PR is unmergeable and unreviewable — it would recur on **every** item in an unattended sweep.
- The skill pipeline already solved this (task.18 `--scope`/`--exclude` staging); the Mastra workflow's commit stage has no equivalent guard.
- Secondary trigger in the dogfood run: `prettier --write .` reformatted the vendored tree (see task.45), but the **root cause of the PR pollution is un-scoped staging** — even without prettier, any incidental dirty file would leak.

## 3. Technical Background

- Live commit stage: `src/mastra/pipeline/steps/commit-step.ts` (Stage 8, commit) calls `stageChanges` in `src/mastra/pipeline/tools/commit.ts:111-126`. The leak is line 120: `git add -u` stages all tracked modifications repo-wide (the code comment wrongly asserts this is "always safe" — prettier reformatting the tracked vendored tree is the counter-example). The `git add -A` branch at line 124 is dead (`scope` is never empty at commit time).
- Reference contract: the skill-side `commit-changes` `--scope` mode (`git add -u` *constrained to scope* + explicit `git add -- <work-item-dir> <changed-dirs>`; never repo-wide) and the develop-pipeline Step 4/Step 8 scope-building logic. NB the existing `reportOutOfScopeUntracked` (commit.ts:133-161) is observe-only and untracked-only — it does not block tracked leaks.
- The work-item dir + changed-file set are already known to the workflow: `state.workItemDir` + `state.lastFilesModified` already feed `scope` at the commit step.

## 4. Scope

**In scope.** Scope the develop-task commit/PR staging to: the resolved work-item doc dir + top-level dirs of files changed since the base branch. Add a guard that refuses to stage vendored tooling (`.agents/**`, `.claude/**`) unless the item explicitly targets it.

**Out of scope.** The develop-story commit stage (mirror separately if it shares the bug); prettier behaviour (task.45).

## 5. Breaking Changes

None — narrows what gets committed. Existing well-scoped runs are unaffected.

## 6. Implementation Plan

### Phase 1 — Reproduce + locate (Risk: Low)
- [x] Reproduce via the deterministic full-spine harness (task.37) or a unit test asserting the staged set. — Unit tests in `commit.spec.ts` reproduce the leak (a tracked mod / `.agents` mod outside scope must not stage); full-spine harness (`develop-task-fullspine.harness.ts`) exercises the scoped commit/PR path end-to-end (10/10 green).
- [x] Locate the commit-stage git add in the develop-task workflow. — `stageChanges` in `commit.ts`; the leak was the bare `git add -u` (former line 120), shared by all four callers (commit-step, create-pr-step, qa-loop-body-step, commit-push-tool).

### Phase 2 — Close the tracked-modification gap (Risk: Medium)
- [x] Constrain `git add -u` to the scope set — stage only tracked modifications within the work-item dir + changed dirs, not repo-wide. — **Implemented as:** compute tracked mods via `git diff --name-only`, filter by `isWithinScope`, `git add -- <list>`. A pathspec-limited `git add -u -- <scope>` was rejected — it ERRORS (`pathspec did not match`) when a scope dir holds no tracked file (git ≤2.52).
- [x] Vendored-tooling backstop so `.agents`/`.claude` can never be staged unless the item explicitly targets it. — **Deviation from a literal `:(exclude).agents` pathspec:** that pathspec, combined with a subdir positive (`docs/tasks/…`), zeroes out *all* matches in git ≤2.52 (empirically verified), and is redundant since the work-item scope never reaches the vendored tree. Enforced instead in code: scope-filtering keeps vendored mods out (a vendored path is in scope only when explicitly targeted), and the over-scope guard below throws loudly on any out-of-scope staged path.
- [x] Add a **bidirectional** assertion over tracked paths (`assertStagedWithinScope`):
  - **Over-scoping (leak):** `git diff --cached --name-only` vs the normalised scope set — any staged path outside scope throws `CommitToolError` (the loud leak/vendored backstop).
  - **Under-scoping (drop):** `git diff --name-only` (tracked mods still unstaged) vs the scope set — any tracked mod outside scope AND outside `.agents`/`.claude` is logged loudly + returned (not thrown — an incidentally-dirty file is a legitimate skip).
- [x] Reuse the clone-relative scope normalisation — extracted from `reportOutOfScopeUntracked` into the exported `normaliseScope(scope, workingDir)` helper, now shared by scoped staging, both assertion directions, and the untracked observer.

### Phase 3 — Verify (Risk: Low)
- [x] Unit/harness test asserting only in-scope files are committed. — `commit.spec.ts`: 32/32 (leak-throws, vendored-not-staged, drop-warns, normaliseScope, targeted-vendored-allowed); full suite 1125/1125; full-spine harness 10/10. Typecheck + lint + format clean.
- [ ] Re-run the task.39 controlled item; confirm the PR contains only the deliverables + the item's docs. — **Deferred to live acceptance** (requires the `syntact-dogfood` controlled run, not reproducible in this dev clone). The full-spine harness is the deterministic stand-in and passes.

## 7. Files Summary

- Modify: `src/mastra/pipeline/tools/commit.ts` — `stageChanges` (scoped tracked-mod staging), new exported `normaliseScope` + `assertStagedWithinScope`, `reportOutOfScopeUntracked` refactored onto the shared helpers.
- Modify: `src/mastra/pipeline/tools/commit.spec.ts` — updated the two tests that encoded the old repo-wide behaviour; added leak/drop/vendored/normalisation tests.
- **Not modified:** `src/mastra/pipeline/steps/commit-step.ts` — the Stage 8 wiring already passes `scope` correctly; fixing the shared `stageChanges` closes the leak for all four callers (commit-step, create-pr-step, qa-loop-body-step, commit-push-tool) at once, so no per-caller change is needed.

## 8. Testing Strategy

Deterministic harness/unit test asserting the committed file set equals the scope set; live re-run of the task.39 item as the acceptance check.

## 9. Success Criteria

- [x] A develop-task run commits **only** the work-item dir + files the stages actually changed. — scoped tracked-mod staging + scoped new-files add.
- [x] Vendored `.agents/**`/`.claude/**` never enter the commit unless the item targets them. — kept out structurally by scope-filtering; over-scope guard throws if one is ever staged out of scope; targeted-vendored test confirms a deliberately-named vendored path can still be staged.
- [x] A leak guard fails/skips loudly if an out-of-scope path is staged. — `assertStagedWithinScope` throws `CommitToolError` on over-scope; warns on under-scope drops.
- [ ] Re-running the task.39 controlled item yields a coherent PR (deliverables only). — deferred to live dogfood acceptance; full-spine harness is the deterministic stand-in (green).
- [x] Regression test added and green. — `commit.spec.ts` 32/32; full suite 1125/1125; harness 10/10.

## 9a. Implementation Record (2026-06-26)

- **Root fix location:** the leak was the bare `git add -u` in the shared `stageChanges` (`commit.ts`), not per-caller wiring. Fixed once at the function; all four callers (commit-step, create-pr-step, qa-loop-body-step, commit-push-tool) inherit it.
- **Scoped tracked-mod staging:** `git diff --name-only` → filter `isWithinScope` → `git add -- <list>`. Chosen over a pathspec-limited `git add -u -- <scope>` because the latter errors on a scope dir with no tracked files.
- **Vendored backstop deviation:** the literal `:(exclude).agents`/`:(exclude).claude` pathspec zeroes out all matches when combined with a subdir positive (git ≤2.52, empirically verified) and is redundant under work-item scoping. Replaced with code-level scope-filtering + the loud over-scope assertion guard. `VENDORED_PREFIXES` retained as the denylist for the under-scope drop guard.
- **Shared helper:** clone-relative normalisation extracted to exported `normaliseScope`; `reportOutOfScopeUntracked` refactored onto it + `isWithinScope` (behaviour-preserving).
- **Validation:** typecheck clean, `biome lint`/`biome format` clean, unit suite 1125/1125, full-spine harness 10/10.

## 9b. Change Log

| Date | Change |
|------|--------|
| 2026-06-26 | Implemented Phase 2 fix in `commit.ts` (`stageChanges` scoped staging, `normaliseScope`, `assertStagedWithinScope`); updated `commit.spec.ts`. Status Ready for Development → Ready for Review. |
| 2026-06-26 | QA cycle 1 (CONCERNS, 90/100). qa-fix: guard empty normalised scope in `stageChanges` → fall back to denylist (no no-positive-pathspec `git add`); added regression test (TASK-42-001 resolved). |

## 10. Risk Assessment

**MEDIUM** — over-narrow scoping could drop a legitimately changed file (e.g. a tracked deliverable missing from `lastFilesModified`). Mitigation: scope from the actual changed-file set (not a fixed allowlist) + the **bidirectional** Phase 2 assertion — the over-scoping check catches leaks (staged outside scope) and the under-scoping check catches drops (tracked mods outside `.agents`/`.claude` left unstaged).

## 11. Rollback Plan

Revert the staging change; the prior (over-broad) behaviour returns. No data/schema impact.

## Definition of Done — PASSED ✅

**Status:** ACCEPTED (2026-06-26)

- ✅ **Success Criteria:** 4/5 met; criterion 4 (live task.39 re-run) deferred to dogfood acceptance, substituted by the green full-spine harness (documented deferral, not a code gap).
- ✅ **Tests:** `commit.spec.ts` 33/33; full suite 1125/1125; full-spine harness 10/10; tsc + biome lint/format clean.
- ✅ **PR:** #258 → develop.
- ✅ **QA Gate:** PASS (100/100) — `task.42.gate.1.commit-staging-scope-fix.yml`.
- ✅ **Security:** No secrets; NFR8 scrub path untouched.
- ⚠️ **Compliance:** N/A (internal pipeline tooling).
- ✅ **Docs:** Task doc, reviews, QA artifacts, implementation report co-located; CHANGELOG N/A (internal refactor).

**Detailed Verification Log:** [task.42.dod.1.commit-staging-scope-fix.md](./task.42.dod.1.commit-staging-scope-fix.md)

## QA Testing Results

**QA Status**: PASS (after qa-fix cycle 1)
**QA Engineer**: QA Engineer (develop-task pipeline)
**Testing Date**: 2026-06-26
**Quality Score**: 100/100
**Gate Decision**: PASS

### QA Report
- **Full Report**: [task.42.qa.1.commit-staging-scope-fix.md](./task.42.qa.1.commit-staging-scope-fix.md)
- **Gate File**: [task.42.gate.1.commit-staging-scope-fix.yml](./task.42.gate.1.commit-staging-scope-fix.yml)

### Test Coverage Summary
- **Tests Executed**: 32 (commit.spec.ts); full suite 1125/1125; harness 10/10
- **Phases Verified**: 3/3 (Phase 3 live re-run deferred)
- **Critical Issues**: 0 (TASK-42-001 resolved in qa-fix cycle 1)
- **NFR Status**: Security: PASS, Performance: PASS, Reliability: PASS, Maintainability: PASS

### Key Findings
Core scoping fix correct and well-tested. The one reliability concern (empty normalised-scope edge) was hardened in qa-fix cycle 1 — gate PASS (100/100).
