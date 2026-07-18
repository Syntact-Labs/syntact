---
id: task.84.plan
title: "Implementation Plan: Harden qa-fix commit staging against stale-path git-add crashes"
type: plan
task-ref: task.84.qa-fix-staging-pathspec-crash.md
---

# Implementation Plan: qa-fix staging pathspec-crash hardening

> Requirements and success criteria: [task.84.qa-fix-staging-pathspec-crash.md](task.84.qa-fix-staging-pathspec-crash.md)

## Overview

One surgical change to `stageChanges()` in `src/mastra/pipeline/tools/commit.ts`: before the "new files
in scope" `git add`, resolve the agent-reported `effectiveScope` to the paths that actually exist in the
worktree, so a phantom entry (a file the agent created-then-renamed/deleted but still reports in
`lastFilesModified`) is skipped instead of triggering `fatal: pathspec … did not match any files`, which
today escapes the workflow step and halts the whole develop-task pipeline before finalise.

## Phase-by-Phase Implementation Guide

### Phase 1: Missing-path-tolerant new-files staging

**Files to modify:**
- `src/mastra/pipeline/tools/commit.ts` — the scoped branch of `stageChanges()` (currently lines ~264–291).

**The crash, precisely.** Inside `if (normScope.length > 0)`:

```ts
// line 274-285 — SAFE: derived from git, every path exists/tracked
const { stdout: trackedMods } = await runGit(['diff', '--name-only'], workingDir);
const trackedModList = splitGitLines(trackedMods);
const effectiveScope = [...normScope, ...lockfileCompanions(normScope, trackedModList)];
const inScopeTrackedMods = trackedModList.filter((p) => isWithinScope(p, effectiveScope));
if (inScopeTrackedMods.length > 0) {
  await runGit(['add', '--', ...inScopeTrackedMods], workingDir);
}
// line 287 — CRASH SITE: effectiveScope is the raw agent-reported list.
// `git add -- <missing path>` => fatal: pathspec '.eslintrc.cjs' did not match any files
await runGit(['add', '--', ...effectiveScope, `:(exclude)${exclude}`], workingDir);
await assertStagedWithinScope({ workingDir, scope: effectiveScope, runGit, log });
```

**Recommended fix (primary) — enumerate the real untracked-in-scope set with `git ls-files`.**
`git ls-files -o --exclude-standard` returns **nothing** for a pathspec that matches no file (it does not
error), so it is the git-native way to stage "new files in scope" without a fatal on a phantom entry. It
also naturally honours the `:(exclude)<report>` pathspec.

```ts
// Stage NEW (untracked) files within scope. `git ls-files -o` NEVER errors on an unmatched pathspec
// (unlike `git add`), so a stale `lastFilesModified` entry the agent created-then-renamed/deleted is
// simply enumerated as nothing rather than fataling and halting the whole QA loop (task.84).
const { stdout: untrackedInScope } = await runGit(
  ['ls-files', '-o', '--exclude-standard', '--', ...effectiveScope, `:(exclude)${exclude}`],
  workingDir,
);
const newFiles = splitGitLines(untrackedInScope);
if (newFiles.length > 0) {
  await runGit(['add', '--', ...newFiles], workingDir);
}
// Visibility: surface any reported scope path that resolved to nothing on disk (dropped, not silently
// swallowed) — a real missing deliverable still shows here + in the under-scope guard below.
const missing = effectiveScope.filter(
  (p) => p !== '.' && !existsSync(join(workingDir, p)),
);
if (missing.length > 0) {
  log(`[stageChanges] dropped ${missing.length} reported path(s) absent from the worktree: ${missing.join(', ')}`);
}
await assertStagedWithinScope({ workingDir, scope: effectiveScope, runGit, log });
```

**Alternative fix (fallback, if `ls-files` shows any edge) — plain existence filter, keep the `git add`:**

```ts
const presentScope = effectiveScope.filter((p) => p === '.' || existsSync(join(workingDir, p)));
const dropped = effectiveScope.filter((p) => !presentScope.includes(p));
if (dropped.length > 0) log(`[stageChanges] dropped absent reported path(s): ${dropped.join(', ')}`);
if (presentScope.length > 0) {
  await runGit(['add', '--', ...presentScope, `:(exclude)${exclude}`], workingDir);
}
```

Both preserve the happy-path staged set exactly (for a consistent scope, `ls-files -o` returns precisely
the new files the old `git add` would have added, and `presentScope === effectiveScope`). Prefer the
`ls-files` route: it stages *only* untracked new files, leaving tracked-mods staging to the existing
line-284 add — no redundant re-add, and provably no fatal.

**Imports:** `commit.ts` already imports `path` as a default (`import path from 'node:path'`), so use
`path.join(workingDir, entry)` — do **not** add a separate `import { join } from 'node:path'` (redundant).
The only new import needed is `import { existsSync } from 'node:fs';` at the top of `commit.ts`.

**Why dropping a phantom is correct, not lossy:**
- A **deleted tracked file** the agent reported is already staged as a deletion by the line-284
  tracked-mods add (`git diff --name-only` lists deleted tracked paths). The step-2 add only ever needed to
  pick up **new/untracked** files, all of which exist on disk by definition.
- A phantom path (renamed-away `.eslintrc.cjs`) has no file and no tracked deletion in scope → there is
  literally nothing to stage for it → skipping is the only correct action.

### Phase 2: Tests

**Files to modify:**
- `src/mastra/pipeline/tools/commit.spec.ts`

`stageChanges` takes an injectable `runGit: GitRunner` and `log`, so no real git/clone is needed — mock
`runGit` to return canned `git diff --name-only` / `git ls-files -o` output and assert the emitted command
sequence. Existing specs in this file show the pattern.

**Cases:**
- [ ] **Phantom path → no throw.** `scope = [workItemDir, 'eslint.config.js', '.eslintrc.cjs']`, mock
      `ls-files -o` to return only `eslint.config.js` (and any real work-item artifacts), stub `existsSync`
      (or use a temp dir) so `.eslintrc.cjs` is absent. Assert: `stageChanges` resolves (no throw); the
      `git add` for new files is called with the present files only; a drop is logged; `.eslintrc.cjs`
      never appears as a `git add` positive pathspec.
- [ ] **Consistent scope → identical behaviour (regression).** All scope entries exist. Assert
      **staged-set equivalence** (`git diff --cached --name-only`) — NOT literal identity of the old
      `git add -- …effectiveScope` argv, which the primary `ls-files` route replaces. Concretely: the
      tracked-mods add fires with unchanged argv; the new-files staging emits the enumerate-then-add
      sequence (`git ls-files -o --exclude-standard -- …effectiveScope :(exclude)<report>` → `git add --
      <newFiles>`) with `:(exclude)<report>` precedence preserved; the guard runs. (If you adopt the
      `existsSync` fallback instead, the single `git add -- <presentScope> :(exclude)<report>` argv is
      byte-identical on a consistent scope and can be asserted literally.)
- [ ] **Reported tracked-deletion edge.** Agent reports a tracked file it deleted; `git diff --name-only`
      includes it → staged by the tracked-mods add; the same path is absent from the worktree so the
      new-files enumeration/filter skips it without error.

> Note on the harness: `commit.ts` is a plain module (no `@mastra/core/workflows` import), so `commit.spec.ts`
> runs fine under `npm test`'s `--experimental-strip-types` runner (unlike `qa-loop-body-step.ts`, which
> must be exercised via `npm run harness` — see the repo's test-runner constraints).

### Phase 3: Docs + verification

- [ ] Run `tsc --noEmit`, `npm test` (confirm the 3 new `commit.spec.ts` cases pass and no existing commit
      specs regress), and biome lint/format on `commit.ts` + `commit.spec.ts`.
- [ ] Fill the Implementation Record / Progress Tracking in the task doc; reconcile the registry row.
- [ ] Optional, non-blocking: a single Gemini `dogfood:cycle --kind task` to confirm the halt is gone.

## Key Patterns and References

- **Crash site:** `src/mastra/pipeline/tools/commit.ts:287` (`git add -- ...effectiveScope`).
- **Safe sibling to mirror:** the tracked-mods add at `commit.ts:274-285` computes its list from
  `git diff --name-only` — the same "compute-then-add, never a raw pathspec" discipline this fix extends
  to the new-files add.
- **Immune sibling (do not touch):** `stageFormatHeal()` (`commit.ts:309`) uses a top-level `.` positive
  pathspec, so it can't hit this.
- **Guard to preserve:** `assertStagedWithinScope()` (`commit.ts:343`) — the task.42 bidirectional
  over-scope(leak)/under-scope(drop) guard; keep it running on the full `effectiveScope`.
- **Caller context:** `src/mastra/pipeline/loops/qa-loop-body-step.ts:1539-1552` builds
  `scope = [workItemDir, ...lastFilesModified]` and calls `formatGeneratedArtifacts` then `stageChanges`
  before `commitAndPush`.
- **`splitGitLines` / `normaliseScope` / `isWithinScope` / `lockfileCompanions`** already exist in
  `commit.ts` — reuse; do not reimplement.

## Testing Approach

Unit-only is sufficient and authoritative: the bug is a pure function of `stageChanges`'s command
construction, fully reproducible with an injected `runGit` and a controlled worktree/`existsSync`. Assert
exact `runGit` argv to lock the `:(exclude)<report>` precedence and the tracked-mods add. The live dogfood
confirmation is optional and deferred (the deterministic repro is the gate).
