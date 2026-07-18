---
id: story.7.1.plan
title: "Implementation Plan: Branch tool (guarded epic-branch ensure + story-branch create)"
type: plan
story-ref: story.7.1.branch-tool.md
---

# Implementation Plan: Branch tool (guarded epic-branch ensure + story-branch create)

> Requirements and acceptance criteria: [story.7.1.branch-tool.md](story.7.1.branch-tool.md)

## Overview

Ship a deterministic Mastra tool that idempotently ensures the parent epic branch exists and
creates/checks out the story branch from it, against the per-run clone resolved via `repoRoot`. The
git logic lives in a relative-import-free, dependency-injected module (`branch.ts`) so it is unit-
testable under Node's native type-stripping runner; a thin `createTool` wrapper (`branch-tool.ts`)
wires the real `repoRoot` seam and default `git` runner. No composition-root change — wiring is the
control-flow epic's job (Epic 10).

## Task-by-Task Implementation Guide

### Task 1 + 2: Core branch module (`src/mastra/tools/develop-story/branch.ts`)

**New file.** Relative-import-free (mirrors `auth/git-auth.ts`). Pattern source: `provision.ts`
(`GitRunner`/`defaultGitRunner`) and `rematerialize-gate-step.ts` (the `(args, cwd) => {stdout,stderr}`
runner shape).

```ts
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';

const execFileAsync = promisify(execFile);

export class BranchToolError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'BranchToolError';
  }
}

/** Injectable git runner. Resolves with captured output; rejects on non-zero exit. */
export type GitRunner = (args: string[], cwd: string) => Promise<{ stdout: string; stderr: string }>;

export const defaultGitRunner: GitRunner = async (args, cwd) => {
  const { stdout, stderr } = await execFileAsync('git', args, { cwd });
  return { stdout, stderr };
};

const EPIC_PREFIX = 'feature/epic.';
const STORY_PREFIX = 'feature/story.';

/** Build the canonical branch names from IDs (callers that hold IDs, not pre-built names). */
export function epicBranchName({ epic, name }: { epic: number | string; name: string }): string {
  return `${EPIC_PREFIX}${epic}.${name}`;
}
export function storyBranchName(
  { epic, story, name }: { epic: number | string; story: number | string; name: string },
): string {
  return `${STORY_PREFIX}${epic}.${story}.${name}`;
}

/** True iff a local branch ref exists. Non-zero exit (absent) ⇒ false, never throws on a clean miss. */
async function branchExists(name: string, cwd: string, runGit: GitRunner): Promise<boolean> {
  try {
    await runGit(['show-ref', '--verify', '--quiet', `refs/heads/${name}`], cwd);
    return true;
  } catch {
    return false; // show-ref exits non-zero when the ref is absent
  }
}

export interface EnsureBranchesArgs {
  epicBranch: string;
  storyBranch: string;
  baseBranch: string;
  workingDir: string;
  runGit?: GitRunner;
}

export interface EnsureBranchesResult {
  epicBranch: string;
  storyBranch: string;
  baseBranch: string;
  createdEpicBranch: boolean;
  createdStoryBranch: boolean;
}

export async function ensureBranches({
  epicBranch,
  storyBranch,
  baseBranch,
  workingDir,
  runGit = defaultGitRunner,
}: EnsureBranchesArgs): Promise<EnsureBranchesResult> {
  // Guard: reject legacy `epic/epic.*` / malformed prefixes (IV2).
  if (!epicBranch.startsWith(EPIC_PREFIX)) {
    throw new BranchToolError(`epicBranch must start with "${EPIC_PREFIX}" (got "${epicBranch}")`);
  }
  if (!storyBranch.startsWith(STORY_PREFIX)) {
    throw new BranchToolError(`storyBranch must start with "${STORY_PREFIX}" (got "${storyBranch}")`);
  }
  if (!baseBranch) throw new BranchToolError('baseBranch is required (no hard-coded develop)');

  // 1. Ensure epic branch from base (idempotent; never disturbs the current checkout).
  let createdEpicBranch = false;
  if (!(await branchExists(epicBranch, workingDir, runGit))) {
    await runGit(['branch', epicBranch, baseBranch], workingDir);
    createdEpicBranch = true;
  }

  // 2. Story branch ALWAYS starts from the epic branch ref — never develop (AC4).
  if (!(await branchExists(epicBranch, workingDir, runGit))) {
    throw new BranchToolError(`epic branch ${epicBranch} missing after ensure — refusing to base story on develop`);
  }
  let createdStoryBranch = false;
  if (await branchExists(storyBranch, workingDir, runGit)) {
    await runGit(['checkout', storyBranch], workingDir); // safe under pre-existing branch (AC5)
  } else {
    await runGit(['checkout', '-b', storyBranch, epicBranch], workingDir);
    createdStoryBranch = true;
  }

  return { epicBranch, storyBranch, baseBranch, createdEpicBranch, createdStoryBranch };
}
```

**Notes:**
- `git branch <epic> <base>` creates the epic branch without checking it out — leaves the working
  tree on the clone's default branch until the story checkout, matching git-strategy's intent.
- The second `branchExists(epicBranch)` re-check is the structural guard for AC4: if the epic branch
  is somehow still absent we throw rather than letting `checkout -b` resolve a `develop`-rooted ref.

### Task 3: createTool wrapper (`src/mastra/tools/develop-story/branch-tool.ts`)

**New file.** tsc-only (imports `@mastra/core` + relative `./repo-root`, so not a `node:test` target).

```ts
import { createTool } from '@mastra/core/tools';
import { z } from 'zod';
import { repoRoot } from './repo-root';
import { ensureBranches } from './branch';

export const branchTool = createTool({
  id: 'ensure-branches',
  description:
    'Ensure the epic branch exists and create/checkout the story branch from it (idempotent, per git-strategy CR5).',
  inputSchema: z.object({
    epicBranch: z.string().describe('feature/epic.{n}.{name} — ensured/created from baseBranch'),
    storyBranch: z
      .string()
      .describe('feature/story.{epic}.{story}.{name} — matches the story filename; created from the epic branch'),
    baseBranch: z
      .string()
      .default('develop')
      .describe('Integration branch the epic branch is cut from (sourced from state; not a hard-coded git-layer literal)'),
  }),
  outputSchema: z.object({
    epicBranch: z.string(),
    storyBranch: z.string(),
    baseBranch: z.string(),
    createdEpicBranch: z.boolean().describe('true if the epic branch was created this run'),
    createdStoryBranch: z.boolean().describe('true if the story branch was created this run'),
  }),
  execute: async ({ epicBranch, storyBranch, baseBranch }, { requestContext }) => {
    if (!requestContext) {
      throw new Error('branchTool: requestContext missing — cannot resolve the per-run clone (FR21)');
    }
    const workingDir = repoRoot(requestContext); // single FR21 seam — never process.cwd()
    return ensureBranches({ epicBranch, storyBranch, baseBranch, workingDir });
  },
});
```

> **Signature verified** against the installed `@mastra/core@1.38.0`: `execute(inputData, context)`
> where `context: ToolExecutionContext` carries `requestContext?: RequestContext`
> (`node_modules/@mastra/core/dist/tools/types.d.ts:410-412`) — matching `weather-tool.ts`'s
> `(inputData, context)` comment. `requestContext` is **optional** on the type, hence the guard above
> (without it, `repoRoot(undefined)` would throw an opaque "cannot read .get of undefined").

### Task 4: Co-located tests (`src/mastra/tools/develop-story/branch.spec.ts`)

**New file.** Pattern source: `re-materialize.spec.ts:40-55` (real temp git repo) and
`repo-root.spec.ts:3` (`.ts` import extension).

```ts
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { ensureBranches, epicBranchName, storyBranchName, BranchToolError } from './branch.ts';

const EPIC = 'feature/epic.7.deterministic-tool-layer';
const STORY = 'feature/story.7.1.branch-tool';

function newRepo(): string {
  const dir = mkdtempSync(path.join(os.tmpdir(), 'branch-spec-'));
  const g = (args: string[]) => execFileSync('git', args, { cwd: dir });
  g(['init', '-q']);
  g(['config', 'user.email', 't@t']);
  g(['config', 'user.name', 't']);
  g(['commit', '-q', '--allow-empty', '-m', 'init']);
  g(['branch', '-M', 'develop']);
  return dir;
}
const branches = (dir: string) =>
  execFileSync('git', ['branch', '--format=%(refname:short)'], { cwd: dir }).toString().split('\n').filter(Boolean);

test('creates epic from base and story from epic', async () => {
  const dir = newRepo();
  const r = await ensureBranches({ epicBranch: EPIC, storyBranch: STORY, baseBranch: 'develop', workingDir: dir });
  assert.equal(r.createdEpicBranch, true);
  assert.equal(r.createdStoryBranch, true);
  assert.ok(branches(dir).includes(EPIC) && branches(dir).includes(STORY));
  // AC4: story descends from epic, not develop.
  execFileSync('git', ['merge-base', '--is-ancestor', EPIC, STORY], { cwd: dir });
});

test('re-run is a no-op (IV1)', async () => {
  const dir = newRepo();
  await ensureBranches({ epicBranch: EPIC, storyBranch: STORY, baseBranch: 'develop', workingDir: dir });
  const before = branches(dir).sort();
  const r = await ensureBranches({ epicBranch: EPIC, storyBranch: STORY, baseBranch: 'develop', workingDir: dir });
  assert.equal(r.createdEpicBranch, false);
  assert.equal(r.createdStoryBranch, false);
  assert.deepEqual(branches(dir).sort(), before);
});

test('rejects legacy epic/ prefix (IV2)', async () => {
  const dir = newRepo();
  await assert.rejects(
    () => ensureBranches({ epicBranch: 'epic/epic.7.x', storyBranch: STORY, baseBranch: 'develop', workingDir: dir }),
    BranchToolError,
  );
});

test('name constructors', () => {
  assert.equal(epicBranchName({ epic: 7, name: 'deterministic-tool-layer' }), EPIC);
  assert.equal(storyBranchName({ epic: 7, story: 1, name: 'branch-tool' }), STORY);
});
```

### Task 5: Verification

```bash
npm test                              # all specs green incl. branch suite
./node_modules/.bin/tsc --noEmit      # exit 0 (covers branch-tool.ts wrapper)
git status src/mastra/index.ts        # no change (IV3)
```

## Key Patterns and References

- **Injectable git runner + default:** `src/mastra/workspace/develop-story/provision.ts:22-26`.
- **`(args, cwd) => {stdout,stderr}` runner in a wrapper:** `rematerialize-gate-step.ts:14-18`.
- **Relative-import-free module for node:test:** `auth/git-auth.ts:4-7`, `cleanup.ts`.
- **Real temp-git-repo fixtures:** `workspace/develop-story/re-materialize.spec.ts:40-55`.
- **`repoRoot` seam (reuse, don't re-read workingDir):** `tools/develop-story/repo-root.ts:18-28`.
- **createTool minimal shape:** `tools/weather-tool.ts:4-21`.
- **Branch naming + lineage rules:** `docs/development/git-strategy.md` §1B, Quick Reference, v3.1 NOTE.

## Testing Approach

- Pure-logic, fixture-driven unit tests on `ensureBranches` + helpers (no network, no mocks beyond
  the real `git` binary against a tmp repo).
- The `createTool` wrapper is intentionally **not** unit-tested under `node:test` (it pulls
  `@mastra/core` + a relative import); `tsc --noEmit` is its safety net — the same logic/wrapper test
  boundary the codebase already uses for steps.
- Idempotency proven by asserting `created*` flags + unchanged branch list on re-run; AC4 proven via
  `git merge-base --is-ancestor <epic> <story>`.
