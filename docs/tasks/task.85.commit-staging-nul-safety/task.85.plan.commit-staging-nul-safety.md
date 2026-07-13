---
id: task.85.plan
title: "Implementation Plan: NUL-safe scoped staging in commit.ts"
type: plan
task-ref: task.85.commit-staging-nul-safety.md
---

# Implementation Plan: NUL-safe scoped staging in commit.ts

> Requirements and success criteria: [task.85.commit-staging-nul-safety.md](task.85.commit-staging-nul-safety.md)

## Overview

Switch every path-listing git read in the scoped-staging path (`stageChanges()` + `assertStagedWithinScope()`)
to `-z` (NUL-delimited) and parse with a new `splitGitLinesNul` helper, so a non-ASCII/control-char filename is
never C-quoted before it is compared to scope or handed to `git add`. Guard semantics are untouched — only the
parse format changes. Line numbers below are as of `develop` after task.84 merged; re-verify at implementation
time (see `docs-truth-pass-decay` — anchors drift).

## Phase-by-Phase Implementation Guide

### Phase 1: NUL splitter + `-z` on the five reads

**File:** `src/mastra/pipeline/tools/commit.ts`

**1a. Add the helper** immediately after `splitGitLines` (~line 83-88):

```ts
/** Split NUL-delimited git output (`-z`) into non-empty paths. Unlike {@link splitGitLines} this does NOT
 *  trim and does NOT split on newlines: `-z` output is exact and unquoted (git skips the `core.quotePath`
 *  C-quoting it would otherwise apply to non-ASCII/control-char names), and a filename may legitimately
 *  contain a leading/trailing space. Used everywhere an enumerated path is compared to scope or fed to
 *  `git add` (task.85 — a C-quoted path fatals `git add` and false-leaks the task.42 guard). */
function splitGitLinesNul(stdout: string): string[] {
  return stdout.split('\0').filter((p) => p.length > 0);
}
```

**1b. `stageChanges` tracked-mods read** (~line 275-276):

```ts
// before
const { stdout: trackedMods } = await runGit(['diff', '--name-only'], workingDir);
const trackedModList = splitGitLines(trackedMods);
// after
const { stdout: trackedMods } = await runGit(['diff', '--name-only', '-z'], workingDir);
const trackedModList = splitGitLinesNul(trackedMods);
```

**1c. `stageChanges` new-files enumeration** (~line 304-307) — the crash site:

```ts
// before
const { stdout: untrackedInScope } = await runGit(
  ['ls-files', '-o', '--exclude-standard', '--', ...effectiveScope, `:(exclude)${exclude}`],
  workingDir,
);
const newFiles = splitGitLines(untrackedInScope);
// after
const { stdout: untrackedInScope } = await runGit(
  ['ls-files', '-o', '-z', '--exclude-standard', '--', ...effectiveScope, `:(exclude)${exclude}`],
  workingDir,
);
const newFiles = splitGitLinesNul(untrackedInScope);
```

**1d. `stageChanges` drop-log staged read** (~line 317-318):

```ts
// before
const { stdout: stagedForDrop } = await runGit(['diff', '--cached', '--name-only'], workingDir);
const stagedSet = new Set(splitGitLines(stagedForDrop));
// after
const { stdout: stagedForDrop } = await runGit(['diff', '--cached', '--name-only', '-z'], workingDir);
const stagedSet = new Set(splitGitLinesNul(stagedForDrop));
```

**1e. `assertStagedWithinScope` staged (over-scope) read** (~line 390-391) — the false-leak site:

```ts
// before
const { stdout: stagedOut } = await runGit(['diff', '--cached', '--name-only'], workingDir);
const leaked = splitGitLines(stagedOut).filter((p) => !isWithinScope(p, scope));
// after
const { stdout: stagedOut } = await runGit(['diff', '--cached', '--name-only', '-z'], workingDir);
const leaked = splitGitLinesNul(stagedOut).filter((p) => !isWithinScope(p, scope));
```

**1f. `assertStagedWithinScope` unstaged (under-scope) read** (~line 398-400):

```ts
// before
const { stdout: unstagedOut } = await runGit(['diff', '--name-only'], workingDir);
const dropped = splitGitLines(unstagedOut).filter(
  (p) => !isWithinScope(p, scope) && !isVendored(p),
);
// after
const { stdout: unstagedOut } = await runGit(['diff', '--name-only', '-z'], workingDir);
const dropped = splitGitLinesNul(unstagedOut).filter(
  (p) => !isWithinScope(p, scope) && !isVendored(p),
);
```

**1g. Remove the task.84 `CR-2 out of scope` NOTE comment** in the new-files block (it documented this exact
edge as deferred; it is now fixed — replace with a one-line `task.85: -z keeps non-ASCII names round-tripping`).

**Do NOT touch:** `stageFormatHeal` (~366, output only length-checked — no scope compare, no `git add` of the
list), `reportOutOfScopeUntracked` (`status --porcelain`, pure observability, never throws/stages), the default
denylist branch, and `isWithinScope`/`isVendored`/the throw/warn logic.

### Phase 2: Tests

**File:** `src/mastra/pipeline/tools/commit.spec.ts`

**2a. New real-repo cases** (use `initRepoWithOrigin()` / `show()` — real git is required to reproduce C-quoting;
the fakeRunner returns whatever bytes you give it, so it can't prove the round-trip):

```ts
test('task.85: an untracked non-ASCII in-scope file is staged without fataling git add OR the guard', async () => {
  const { dir } = initRepoWithOrigin();
  const taskDir = 'docs/tasks/task.85';
  mkdirSync(path.join(dir, taskDir), { recursive: true });
  writeFileSync(path.join(dir, taskDir, 'café.ts'), 'export const c = 1;\n'); // git C-quotes this without -z
  await assert.doesNotReject(() => stageChanges({ workingDir: dir, scope: [taskDir] }));
  const staged = show(dir, ['diff', '--cached', '--name-only']);       // still C-quoted in this display read
  assert.ok(staged.includes('caf') && staged.trim().length > 0, `non-ASCII new file staged (got: ${staged.trim()})`);
});

test('task.85: a tracked-modified non-ASCII in-scope file is staged (not dropped) and not false-leaked', async () => {
  const { dir } = initRepoWithOrigin();
  const g = (a: string[]) => execFileSync('git', a, { cwd: dir });
  const taskDir = 'docs/tasks/task.85';
  mkdirSync(path.join(dir, taskDir), { recursive: true });
  writeFileSync(path.join(dir, taskDir, 'café.ts'), 'export const c = 1;\n');
  g(['add', '-A']); g(['commit', '-q', '-m', 'baseline non-ascii deliverable']);
  writeFileSync(path.join(dir, taskDir, 'café.ts'), 'export const c = 2;\n'); // tracked mod
  const logged: string[] = [];
  await assert.doesNotReject(() => stageChanges({ workingDir: dir, scope: [taskDir], log: (m) => logged.push(m) }));
  const staged = show(dir, ['diff', '--cached', '--name-only']);
  assert.ok(staged.includes('caf'), 'tracked-modified non-ASCII file IS staged');
});
```

**2b. Update existing fakeRunner specs.** For EVERY test that sets a `'diff --name-only'`, `'diff --cached'`, or
`'ls-files -o'` reply in `fakeRunner({...})` and/or asserts those argvs positionally:

- Change the mock return string delimiter from `\n` to `\0`
  (e.g. `'diff --name-only': 'a.ts\nb.ts\n'` → `'a.ts\0b.ts\0'`).
- Add `-z` to the expected argv, appended after arg1:
  - `['diff','--name-only']` → `['diff','--name-only','-z']`
  - `['diff','--cached','--name-only']` → `['diff','--cached','--name-only','-z']`
  - `['ls-files','-o','--exclude-standard', …]` → `['ls-files','-o','-z','--exclude-standard', …]`
- **Mock keys are unchanged** — `fakeRunner`'s key is `"${args[0]} ${args[1]}"`, and `-z` is arg2/arg3, so
  `"diff --name-only"`, `"diff --cached"`, `"ls-files -o"` still match. Only the delimiter + expected argv move.

Affected tests are those touching the scoped `stageChanges` branch and the `assertStagedWithinScope` specs —
grep the spec for `'diff --name-only'`, `'diff --cached'`, `'ls-files -o'`, and any `calls[N]` asserting
`['diff', …]` / `['ls-files', …]`. (task.84 already made these positional; this is a mechanical delimiter+`-z`
pass over the same set — ~8-10 tests.) Keep every task.42 leak/drop and task.84 phantom/deletion assertion.

### Phase 3: Docs + verification

- [ ] `tsc --noEmit`; run `src/mastra/pipeline/tools/commit.spec.ts` alone first (real-repo cases are slow),
      then full `npm test`; biome on `commit.ts` + `commit.spec.ts`.
- [ ] Fill the Implementation Record / Progress Tracking; reconcile the registry row.

## Key Patterns and References

- **`splitGitLines` sibling to mirror:** `commit.ts:83` — same shape, `\n`+trim; the NUL variant drops the trim.
- **Crash site:** `commit.ts:~304` (`ls-files -o` → `git add`). **False-leak site:** `commit.ts:~390`
  (`assertStagedWithinScope` staged read → `isWithinScope`).
- **Immune siblings (do NOT touch):** `stageFormatHeal` (`~366`, length-only), `reportOutOfScopeUntracked`
  (`status --porcelain`, observability), the default denylist add.
- **Injectable `runGit` / `fakeRunner`:** `commit.spec.ts` — record-and-reply, key `"${args[0]} ${args[1]}"`.
- **`isWithinScope` / `isVendored` / `normaliseScope`:** `commit.ts` — reuse unchanged.
- **Lineage:** task.84 gate `recommendations.future` (CR-2) + the inline CR-2 comment removed in Phase 1g.

## Testing Approach

Unit-first with a real-repo authoritative repro for the C-quoting behaviour (fakeRunner can't produce genuine
git quoting). Assert the argv sequence in fakeRunner specs to lock the `-z` shape and `:(exclude)<report>`
precedence; assert no-throw + staged-set membership in the real-repo non-ASCII cases. The deterministic repro is
the gate; a live dogfood run is not required (mirrors task.84's treatment).
