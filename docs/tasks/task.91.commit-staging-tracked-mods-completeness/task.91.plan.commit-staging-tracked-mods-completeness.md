---
id: task.91.plan
title: "Implementation Plan: Stop dropping tracked source modifications outside lastFilesModified"
type: plan
task-ref: task.91.commit-staging-tracked-mods-completeness.md
---

# Implementation Plan: tracked-modification staging completeness

> Requirements and success criteria: [task.91.commit-staging-tracked-mods-completeness.md](task.91.commit-staging-tracked-mods-completeness.md)

## Overview

In the scoped branch of `stageChanges`, stage all **tracked** modifications repo-wide (excluding
vendored trees + the in-progress report) while keeping **untracked** additions constrained to the
allowlist. Align `assertStagedWithinScope` so the under-scope drop check no longer flags those tracked
mods.

## Phase-by-Phase Implementation Guide

### Phase 1: Stage tracked mods repo-wide in the scoped path

**Root cause (confirmed), `src/mastra/pipeline/tools/commit.ts`:**
- Scoped path (~lines 300-310) stages tracked + untracked **within `effectiveScope` only**:
  ```ts
  const { stdout: untrackedInScope } = await runGit(
    ['ls-files', '-o', '--exclude-standard', '--', ...effectiveScope, `:(exclude)${exclude}`], workingDir);
  // ...git add -- ...newFiles (untracked, in-scope)
  ```
  The tracked-mods add is likewise scope-bounded, so a tracked mod outside scope is never staged.
- `assertStagedWithinScope` (~398-407): `git diff --name-only` filtered `!isWithinScope && !isVendored`
  → the `⚠️ staging drop` log.

**Change — add a repo-wide tracked-mods pass in the scoped branch**, before the existing untracked
in-scope add:

```ts
// task.91 — stage ALL tracked modifications (git add -u), not just those inside the allowlist scope.
// A tracked path is already in history, so this can't sweep a surprise UNTRACKED vendored artifact;
// the vendored trees are still excluded here, and untracked additions below stay scope-bounded.
const trackedPathspec = ['.', ...VENDORED_PREFIXES.flatMap((v) => [`:(exclude)${v}`, `:(exclude)${v}/**`]),
  `:(exclude)${exclude}`];
await runGit(['add', '-u', '--', ...trackedPathspec], workingDir);

// (unchanged) untracked additions remain constrained to effectiveScope — the leak backstop:
const { stdout: untrackedInScope } = await runGit(
  ['ls-files', '-o', '--exclude-standard', '--', ...effectiveScope, `:(exclude)${exclude}`], workingDir);
```

Reuse the module's existing `VENDORED_PREFIXES` and `exclude`/`DEFAULT_REPORT_PATHSPEC` constants (the
same ones `stageFormatHeal` uses at lines ~355-364).

**Also in Phase 1**: delete the now-redundant scope-filtered tracked-mod block (the `inScopeTrackedMods`
filter + its `git add -- ...inScopeTrackedMods` call, current lines ~283-286) — the new repo-wide
`git add -u` pass already stages that same set. Keep the `trackedMods`/`trackedModList` computation
(`git diff --name-only` + `splitGitLines`); `lockfileCompanions(normScope, trackedModList)` still needs it.

### Phase 2: Align the guard

**CRITICAL — this is not a no-op.** As originally scoped, Phase 2 read "keep the over-scope leak throw
exactly as-is." Review found this directly undoes Phase 1: `assertStagedWithinScope`'s leak check
(`leaked = staged.filter(p => !isWithinScope(p, scope))`, commit.ts:391) does not distinguish
tracked-origin from untracked-origin staged paths, and it is evaluated — and throws — *before* the drop
check ever runs. So the moment Phase 1 stages a tracked mod outside the declared scope (the exact fix
this task delivers), the leak check sees it in `git diff --cached --name-only`, outside `scope`, and
throws `CommitToolError`. The silent drop becomes a hard commit failure — worse than the bug being fixed.

**`assertStagedWithinScope` — required change:**
- In `stageChanges`, compute an **expanded scope** for the guard call instead of passing `effectiveScope`
  directly:
  ```ts
  const guardScope = [...effectiveScope, ...trackedModList.filter((p) => !isVendored(p))];
  await assertStagedWithinScope({ workingDir, scope: guardScope, runGit, log });
  ```
  This widens what counts as "in scope" for the **leak** check to include every tracked modification
  Phase 1 just staged (minus vendored trees, which Phase 1's pathspec already excludes from staging in
  the first place). An **untracked** file outside `effectiveScope` — including a vendored one — is still
  absent from `trackedModList` (it was never a tracked modification), so it is NOT added to `guardScope`
  and the leak check still throws on it. The task.39 backstop is preserved.
- The **under-scope drop** computation (`git diff --name-only`, i.e. still-unstaged tracked mods) will
  now be empty for legitimate tracked edits because Phase 1 staged them into the tracked-mods pass. With
  `guardScope` in place, no further relaxation of the drop predicate is needed.
- Confirm the leak check is computed from `git diff --cached --name-only` (staged) and the drop check
  from `git diff --name-only` (unstaged) — the Phase 1 add moves tracked mods from the latter to the
  former, and the `guardScope` widening keeps the (now-staged) former set from tripping the leak check.

**Test updates (also Phase 2, not deferred to Phase 3):**
- `commit.spec.ts:1022-1029` ("`assertStagedWithinScope` throws CommitToolError when a staged tracked
  path falls outside scope") currently asserts the pre-fix semantics — a staged tracked path outside
  `scope` throws unconditionally. Rewrite so a path that is present in the tracked-mod set (passed via
  the widened `guardScope` in the real call site) does NOT throw; keep an untracked/vendored path outside
  scope throwing.
- `commit.spec.ts:1052-1058` ("`stageChanges` scope mode THROWS when staging leaks an out-of-scope
  tracked path") exercises the same pre-fix behavior through `stageChanges` directly and needs the
  equivalent rewrite — a tracked mod outside `scope` should now stage and commit successfully; only an
  untracked/vendored leak should still throw through this entry point.

### Phase 3: Tests + live verification

**`commit.spec.ts` (temp-repo pattern already present):**
- Modify a tracked file OUTSIDE `scope` → `stageChanges({ scope })` → assert it is in
  `git diff --cached --name-only` and lands in the commit.
- Create an untracked file under `.agents/skills/x` → assert it is NOT staged.
- Modify a tracked file UNDER a vendored prefix → assert it is NOT staged (excluded).
- The in-progress `*.implementation.*.md` report stays excluded.

**Live:**
```bash
npm run dogfood:reset -- --kind story && npm run dogfood:cycle:story
# expect: no "staging drop" warning; committed diff includes the previously-dropped file.

npm run dogfood:reset -- --kind task && npm run dogfood:cycle -- --kind task
# task-pipeline coverage (review Q3): stageChanges is shared across create-pr-step.ts, commit-step.ts,
# and qa-loop-body-step.ts — confirm the fix holds through the task pipeline too, not just story.
```

## Key Patterns and References

- `VENDORED_PREFIXES`, `DEFAULT_REPORT_PATHSPEC`, `normaliseScope`, `isVendored`, `isWithinScope` —
  all already in `commit.ts`; reuse, do not redefine.
- `stageFormatHeal` (`commit.ts:348-368`) is the reference for a safe repo-wide `git add` with
  `:(exclude)` magic pathspecs under a top-level `.` positive (avoids the git ≤2.52 subdir-zeroing caveat).
- Scope assembly: `create-pr-step.ts:166` and the commit step.
- Lineage context: task.18 (allowlist), task.39/42 (leak backstop + bidirectional guard), task.84
  (stale-path tolerance), task.85 (NUL-safety — out of scope here).

## Testing Approach

- Drive the assertions through the real temp-git-repo helper in `commit.spec.ts` so the pathspec
  behaviour is exercised against actual `git`, not a mock.
- Add both a positive (tracked mod committed) and a negative (vendored untracked NOT committed) case to
  lock the leak backstop.
