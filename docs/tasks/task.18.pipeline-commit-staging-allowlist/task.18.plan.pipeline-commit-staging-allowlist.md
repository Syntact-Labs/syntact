---
id: task.18.plan
title: "Implementation Plan: Scope Mastra-pipeline commit staging to an allowlist"
type: plan
task-ref: task.18.pipeline-commit-staging-allowlist.md
---

# Implementation Plan: Scope Mastra-pipeline commit staging to an allowlist

> Requirements and success criteria: [task.18.pipeline-commit-staging-allowlist.md](task.18.pipeline-commit-staging-allowlist.md)

## Overview

Replace the Mastra pipeline's denylist staging (`git add -A` minus the report) with an **opt-in
allowlist** (`git add -u` + named `scope` paths) so a pipeline commit can never sweep untracked
loop artifacts. All changes are in the syntact runtime (`src/mastra/`); there is **no** `.agents/skills`
or agent-skills work (see the task's Architectural Note). The runtime runs in an isolated per-run clone
of the *full target repo* (`repo-root.ts:13` `workingDirFor`; `provision.ts:74` `git clone
--single-branch`), so unscoped `git add -A` reaches every untracked file in that clone.

## Phase-by-Phase Implementation Guide

### Phase 1: `scope` allowlist mode in `stageChanges`

**File:** `src/mastra/pipeline/tools/commit.ts`

```ts
export async function stageChanges(args: {
  workingDir: string;
  reportPath?: string;
  scope?: string[];                 // NEW — opt-in allowlist of clone-relative paths
  runGit?: GitRunner;
}): Promise<void> {
  const { workingDir, reportPath, scope, runGit = defaultGitRunner } = args;
  const exclude = reportPath ?? DEFAULT_REPORT_PATHSPEC;
  if (scope && scope.length > 0) {
    await runGit(['add', '-u'], workingDir);                                   // tracked mods (safe, any path)
    await runGit(['add', '--', ...scope, `:(exclude)${exclude}`], workingDir); // new files only within scope
  } else {
    await runGit(['add', '-A', '--', '.', `:(exclude)${exclude}`], workingDir); // unchanged default
  }
}
```

- `git add -u` stages modifications to already-tracked files anywhere — safe, because a tracked file can
  never be an "unrelated untracked artifact". The only thing `-A` adds beyond `-u` is *untracked* files —
  precisely what scope must restrict.
- `git add -- <scope> :(exclude)<report>` adds new files only inside the named scope, with the report
  pathspec still winning inside scope (precedence: exclude wins).
- The `else` branch is the current code verbatim — keep it byte-for-byte so existing tests pass.

### Phase 2: wire the three staging call sites

Each stage builds `scope` from existing state and passes it through. Read:
- `state.storyDir` — `src/mastra/pipeline/state/work-item-extension.ts:115` (clone-rooted work-item dir).
- `state.lastFilesModified` — `src/mastra/pipeline/state/pipeline-state.ts:132` (write-log-reconciled
  changed/produced paths).

```ts
const scope = [state.storyDir, ...(state.lastFilesModified ?? [])].filter(Boolean) as string[];
```

- **Step 4 — `src/mastra/pipeline/steps/create-pr-step.ts:89`**
  `await stageChanges({ workingDir, scope });` — report stays out of scope (no `stageReport` here, FR8).
- **Step 8 — `src/mastra/pipeline/steps/commit-step.ts:128`**
  `await stageChanges({ workingDir, scope });` then keep the existing
  `if (reportPath) await stageReport({ workingDir, reportPath });` (FR11) unchanged.
- **QA-fix — `src/mastra/pipeline/loops/qa-loop-body-step.ts:704`**
  `await stageChanges({ workingDir, reportPath, scope });` (this site already passes `reportPath`).

When `scope` resolves empty (state not yet populated), omit it / pass `[]` → `stageChanges` falls back to
the current `git add -A` behaviour. No regression.

### Phase 3: tool-surface parity + observability guard

**File:** `src/mastra/pipeline/tools/commit-push-tool.ts` (`:11-30` schema, `:48` call)

- Add `stageScope: z.array(z.string()).optional().describe('Allowlist of clone-relative paths to stage; when set, never git add -A')` to the input schema.
  **Name it `stageScope`, not `scope`** — `commit-push-tool.ts:15` already has `scope: z.string().optional()`
  for the Conventional Commit *message* scope (forwarded to `buildCommitMessage`). Reusing `scope` would
  collide with that field.
- Forward as `stageChanges({ workingDir, reportPath, scope: stageScope })` (the `stageChanges` param stays `scope`).

**Observability guard** (in the three stages, after staging): log untracked-and-unstaged `??` paths from
`git status --porcelain` that are not under any scope entry, e.g.:

```
⚠️ staged in scope; left untracked (out of scope): <paths>
```

This is a log line only (no auto-commit, no hold-aside) — it makes the allowlist's exclusions visible so
nothing is silently dropped.

### Phase 4: tests

**File:** `src/mastra/pipeline/tools/commit.spec.ts`

Mirror the existing patterns exactly:
- `fakeRunner` (record-and-reply `GitRunner`) for argv assertions — assert the sequence
  `['add','-u']` then `['add','--', …scope, ':(exclude)…']` in `scope` mode, and the unchanged
  `['add','-A','--','.',':(exclude)…']` in default mode.
- `initRepoWithOrigin()` real temp-repo integration:
  1. baseline commit;
  2. modify one tracked file *outside* `storyDir`; add one new file *inside* `storyDir`; add one
     unrelated untracked file *outside* scope;
  3. `stageChanges({ workingDir, scope: [storyDir] })`;
  4. assert `git diff --cached --name-only` contains the tracked-modified + in-scope new file and NOT the
     out-of-scope file; assert an in-progress report under `storyDir` is excluded.

## Key Patterns and References

- `git add -u` stages tracked modifications only (not new files) — the reason scope must name new files.
- Pathspec magic `:(exclude)` — gitglossary(7); the report exclusion the allowlist preserves.
- Per-run isolated clone: `repo-root.ts:8-16`, `workspace/provision.ts:74`.
- Scope signal already in state: `work-item-extension.ts:115` (`storyDir`), `pipeline-state.ts:132`
  (`lastFilesModified`).
- Test harness: `commit.spec.ts` `fakeRunner` + `initRepoWithOrigin()`; `node:test` under
  `--experimental-strip-types`; keep `commit.ts` `@mastra/core`-free.
- The manual hold-aside this replaces (skill-surface mitigation): project memory
  `develop-task-sibling-untracked-pr-scope`.

## Testing Approach

- Unit (argv) + integration (temp repo) in `commit.spec.ts` are the gate.
- Regression: existing `commit.spec.ts` AC1/AC6/round-trip cases must pass unchanged (default path
  untouched).
- Manual: run a develop-pipeline dry-run in a clone with an untracked out-of-scope file; confirm
  scope-only staging via `git diff --cached --name-only`.
