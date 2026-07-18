---
id: task.114.plan
title: "Implementation Plan: Prevent a half-applied out-of-scope rename in scoped commit staging"
type: plan
task-ref: task.114.commit-staging-out-of-scope-rename-half-apply.md
---

# Implementation Plan: out-of-scope rename half-apply guard

> Requirements and success criteria: [task.114.commit-staging-out-of-scope-rename-half-apply.md](task.114.commit-staging-out-of-scope-rename-half-apply.md)

## Overview

In the scoped branch of `stageChanges`, stop staging an out-of-scope tracked **deletion** (a rename's old
side) while keeping task.91's repo-wide staging of out-of-scope **modifications/additions**. The new
untracked side of a rename is already scope-bounded, so guarding the deletion side makes an out-of-scope
rename stage neither side — never a lone deletion.

## Phase-by-Phase Implementation Guide

### Phase 1: Guard out-of-scope deletions

**File:** `src/mastra/pipeline/tools/commit.ts` — scoped branch of `stageChanges` (the task.91
`trackedModsToStage` block, ~lines 300-310).

**Current (post-task.91):**
```ts
const isReportPath = (p: string): boolean =>
  exclude === DEFAULT_REPORT_PATHSPEC
    ? /\.implementation\..+\.md$/.test(path.basename(p))
    : p === exclude;
const trackedModsToStage = trackedModList.filter((p) => !isVendored(p) && !isReportPath(p));
if (trackedModsToStage.length > 0) {
  await runGit(['add', '--', ...trackedModsToStage], workingDir);
}
```

**Change — add a deletion-scope guard.** A deleted tracked path is absent on disk, so reuse the already-
imported `existsSync` (used a few lines below for the drop-visibility check) rather than adding a
`git diff --diff-filter=D` call (which would shift the fakeRunner call-sequence assertions in
`commit.spec.ts`):

```ts
const isDeletion = (p: string): boolean => !existsSync(path.join(workingDir, p));
const trackedModsToStage = trackedModList.filter((p) => {
  if (isVendored(p) || isReportPath(p)) return false;
  // task.114 — an out-of-scope DELETION (a rename's old side) is left unstaged so the commit never
  // contains a lone deletion whose untracked replacement stays scope-bounded (a half-applied rename).
  // In-scope deletions still stage; out-of-scope MODIFICATIONS still stage (task.91 completeness).
  if (isDeletion(p) && !isWithinScope(p, effectiveScope)) return false;
  return true;
});
if (trackedModsToStage.length > 0) {
  await runGit(['add', '--', ...trackedModsToStage], workingDir);
}
```

> Note on the fakeRunner specs: those tests use synthetic `/x/...` paths that do not exist on disk, so
> `existsSync` returns false for all of them → they would be treated as deletions. Two EXISTING fakeRunner
> tests assert that an out-of-scope tracked **modification** (not a deletion) still stages — the new
> `isDeletion` check would misclassify their synthetic paths as deletions and wrongly drop them, breaking
> the assertion:
> - `commit.spec.ts:523` ("stageChanges scope mode stages ALL tracked mods repo-wide … task.91") asserts
>   `app.ts` (declared out of scope) is staged.
> - `commit.spec.ts:669` ("… pulls a regenerated package-lock.json into scope …") asserts `src/unrelated.ts`
>   (declared out of scope) is staged.
>
> Scoping these two tests' tracked paths to be *within* `effectiveScope` is NOT a valid fix — it would gut
> the very regression they exist to guard (task.91: an out-of-scope tracked modification still stages).
> Instead, rewrite the affected assertions in these two tests onto a real temp git repo via
> `initRepoWithOrigin()` (same pattern as the line-784 real-git integration test), with the relevant paths
> actually present on disk so `existsSync` correctly reports them as modifications, not deletions. The
> existing real-git test at `commit.spec.ts:784` already covers the `app.ts` out-of-scope-modification case
> end-to-end and needs no change; only the two fakeRunner tests above need conversion (or their
> out-of-scope-modification assertion moved out of the fakeRunner suite if a full rewrite is not desired).
> Verify every other fakeRunner sequence spec still passes unchanged.

**Optionally fold in CR-4 (guardScope dedup):**
```ts
// derive guardScope from what we actually staged (single source; no recomputed filter)
const guardScope = [...effectiveScope, ...trackedModsToStage];
await assertStagedWithinScope({ workingDir, scope: guardScope, runGit, log });
```

### Phase 2: Tests

**File:** `src/mastra/pipeline/tools/commit.spec.ts` (real-git via `initRepoWithOrigin`).

- **Out-of-scope rename → neither side staged:**
  ```ts
  // baseline tracked file OUTSIDE the work-item dir
  writeFileSync(join(dir, 'src/old.ts'), '...'); g(['add','-A']); g(['commit','-q','-m','base']);
  // rename it out of scope (git mv or delete+create), new path also out of scope
  g(['mv', 'src/old.ts', 'src/new.ts']);
  await stageChanges({ workingDir: dir, scope: ['docs/tasks/task.114'] });
  const staged = show(dir, ['diff','--cached','--name-only']);
  assert.ok(!staged.includes('src/old.ts'), 'old-side deletion NOT staged (no lone deletion)');
  assert.ok(!staged.includes('src/new.ts'), 'new untracked side NOT staged (still allowlist-bounded)');
  ```
- **In-scope rename → both sides staged:** put the work-item dir in scope and `git mv` a file within it;
  assert both the deletion and the new file stage.
- **Regression (task.91):** an out-of-scope tracked **modification** (not a deletion) still stages.

### Phase 3: Verify

```bash
node --experimental-strip-types --test src/mastra/pipeline/tools/commit.spec.ts
npm test && npm run typecheck && npm run lint
```

## Key Patterns and References

- `existsSync`, `isWithinScope`, `isVendored`, `VENDORED_PREFIXES`, `normaliseScope` — already in
  `commit.ts`; reuse.
- task.91 introduced the `trackedModsToStage` block and `guardScope`; this task refines only the deletion
  handling within it.
- Lineage: task.18 (allowlist), task.39/42 (leak backstop), task.84 (enumerate-then-add fatal-safety),
  task.91 (repo-wide tracked-mod completeness — this task's parent), task.85 (NUL-safety, separate).

## Testing Approach

- Drive all assertions through the real temp-git-repo helper so the pathspec / staging behaviour is
  exercised against actual `git`. Cover both rename directions plus the modification regression guard.
- Re-run the full `commit.spec.ts` to confirm no fakeRunner sequence regressions from the deletion
  detection.
