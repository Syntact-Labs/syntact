---
id: story.6.5.plan
title: "Implementation Plan: Re-materialize-on-resume gate"
type: plan
story-ref: story.6.5.re-materialize-on-resume-gate.md
---

# Implementation Plan: Re-materialize-on-resume gate

> Requirements and acceptance criteria: [story.6.5.re-materialize-on-resume-gate.md](story.6.5.re-materialize-on-resume-gate.md)

## Overview

Build the deterministic FR12a re-materialize gate as two modules + one additive state field: a
relative-import-free helper (`re-materialize.ts`, dependency-injected so `node:test` covers it) and a thin
`createStep` gate (`rematerialize-gate-step.ts`, `tsc`-checked) that wires the real Story 6.2/6.3/6.4 modules.
The gate is a no-op on a warm tree and a full Phase -1 re-run (credentialed re-clone → `git fetch` →
`git checkout storyBranch` → re-bind sandbox) on a cold tree, with a clean blocking HALT when the story branch
is absent on `origin`.

## Task-by-Task Implementation Guide

### Task 1: `re-materialize.ts` helper (injected deps, node:test-covered)

**Files to create:**
- `src/mastra/workspace/develop-story/re-materialize.ts`

**Exact shape:**

```ts
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import type { WorkspaceSandbox } from '@mastra/core/workspace';

// Secret-free error taxonomy. BranchAbsentError is the R3-14 HALT (story branch gone from origin).
export class RematerializeError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'RematerializeError';
  }
}
export class BranchAbsentError extends RematerializeError {
  constructor(public readonly branch: string) {
    super(`Story branch '${branch}' is absent on origin after re-clone — manual recovery required.`);
    this.name = 'BranchAbsentError';
  }
}

// Injected runners — no relative imports, so Node's --test can strip-and-run this module directly.
export type GitRunner = (args: string[], cwd: string) => Promise<{ stdout: string; stderr: string }>;
export type CloneRepo = (opts: {
  repoUrl: string;
  baseBranch: string;
  workingDir: string;
  credential?: unknown; // GitCredential from 6.4 — typed loosely to avoid a relative import
}) => Promise<void>;
export type CreateRunSandbox = (opts: { workingDir: string; provider?: string }) => WorkspaceSandbox;

export async function isWorkingTreeReady(opts: {
  workingDir: string;
  storyBranch: string;
  git: GitRunner;
}): Promise<boolean> {
  const { workingDir, storyBranch, git } = opts;
  if (!workingDir || !existsSync(workingDir) || !existsSync(join(workingDir, '.git'))) return false;
  try {
    const { stdout } = await git(['rev-parse', '--abbrev-ref', 'HEAD'], workingDir);
    return stdout.trim() === storyBranch;
  } catch {
    return false; // not a usable git tree
  }
}

export async function reMaterialize(opts: {
  repoUrl: string;
  baseBranch: string;
  storyBranch: string;
  workingDir: string;
  credential?: unknown;
  cloneRepo: CloneRepo;
  git: GitRunner;
  createRunSandbox: CreateRunSandbox;
  provider?: string;
}): Promise<{ sandbox: WorkspaceSandbox }> {
  const { repoUrl, baseBranch, storyBranch, workingDir, credential, cloneRepo, git, createRunSandbox, provider } = opts;
  await cloneRepo({ repoUrl, baseBranch, workingDir, credential });
  await git(['fetch', 'origin'], workingDir);
  try {
    await git(['checkout', storyBranch], workingDir);
  } catch {
    throw new BranchAbsentError(storyBranch);
  }
  const sandbox = createRunSandbox({ workingDir, provider });
  await sandbox.start?.();
  return { sandbox };
}
```

**Notes:**
- `credential` is typed as `unknown` deliberately — importing 6.4's `GitCredential` would add a relative
  import and break node:test strip-and-run. The thin step (Task 3) passes the real typed credential; the
  helper just forwards it to `cloneRepo`.
- A pre-existing non-empty `workingDir` makes `git clone` fail. If 6.2's `cloneRepo` does not already clear
  the target, clear it here before clone (e.g. `await rm(workingDir, { recursive: true, force: true })` via
  `node:fs/promises`) — see Key Patterns.

### Task 2: additive `storyBranch` state field

**Files to modify:**
- `src/mastra/workflows/develop-story/state.ts`

**Exact change** — add inside `developStoryStateSchema` (after the existing repo fields; keep the partial-port
header comment accurate):

```ts
  storyBranch: z
    .string()
    .optional()
    .describe(
      'Durable story branch (feature/story.{epic}.{story}.{name}). Written by the create-branch stage ' +
        '(Workflow Foundation / git epic); first read here by the re-materialize gate to restore the ' +
        'in-progress checkout on resume (FR12a).',
    ),
```

### Task 3: `rematerialize-gate-step.ts` (thin, tsc-checked)

**Files to create:**
- `src/mastra/workflows/develop-story/steps/rematerialize-gate-step.ts`

**Skeleton:**

```ts
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { createStep } from '@mastra/core/workflows';
import { z } from 'zod';
import { developStoryStateSchema } from '../state';
import { isWorkingTreeReady, reMaterialize } from '../../workspace/develop-story/re-materialize';
import { cloneRepo } from '../../workspace/develop-story/provision';        // 6.2
import { createRunSandbox } from '../../workspace/develop-story/sandbox';   // 6.3
import { resolveGitAuth } from '../../tools/develop-story/auth/git-auth';   // 6.4
import { resolveSecret } from '../../tools/develop-story/auth/secret-backend'; // 6.4

const execFileAsync = promisify(execFile);
const git = async (args: string[], cwd: string) => {
  const { stdout, stderr } = await execFileAsync('git', args, { cwd });
  return { stdout, stderr };
};

const rematerializeGateOutputSchema = z.discriminatedUnion('ok', [
  z.object({ ok: z.literal(true), reMaterialized: z.boolean() }),
  z.object({ ok: z.literal(false), blockingIssues: z.array(z.string()) }),
]);

export const rematerializeGateStep = createStep({
  id: 'rematerialize-gate',
  description: 'Re-materialize the per-run working tree from origin on resume (FR12a), before the resume-detector.',
  inputSchema: z.object({}).passthrough(),
  outputSchema: rematerializeGateOutputSchema,
  stateSchema: developStoryStateSchema,
  execute: async ({ state, setState, requestContext }) => {
    const { workingDir, storyBranch, repoUrl, baseBranch, repoHost, credentialsRef } = state ?? {};
    if (!workingDir || !storyBranch) {
      return { ok: false as const, blockingIssues: ['Missing workingDir or storyBranch in state — cannot re-materialize.'] };
    }
    try {
      if (await isWorkingTreeReady({ workingDir, storyBranch, git })) {
        requestContext.set('workingDir', workingDir);
        // warm: re-attach existing sandbox handle, or bind a fresh one if absent
        const sandbox = createRunSandbox({ workingDir });
        await sandbox.start?.();
        requestContext.set('sandbox', sandbox);
        return { ok: true as const, reMaterialized: false };
      }
      const credential = await resolveGitAuth({ credentialsRef, repoHost, resolveSecret });
      const { sandbox } = await reMaterialize({
        repoUrl, baseBranch, storyBranch, workingDir, credential, cloneRepo, git, createRunSandbox,
      });
      await setState({ ...state, provisioned: true, sandboxId: sandbox.id });
      requestContext.set('workingDir', workingDir);
      requestContext.set('sandbox', sandbox);
      requestContext.set('gitCredential', credential);
      return { ok: true as const, reMaterialized: true };
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      return { ok: false as const, blockingIssues: [message] };
    }
  },
});
```

**Notes:**
- Catch **broadly** (not `instanceof BranchAbsentError`) — `re-materialize.ts` is relative-import-free so its
  error class is not shared by identity with the step bundle; the message is secret-free by contract.
- `resolveGitAuth` / `resolveSecret` / `cloneRepo` / `createRunSandbox` are 6.2/6.4/6.3 imports — if those
  stories have not landed, this step does not type-check; develop after they merge (see story Dependency note).

### Task 4: credentialed clone reuse

No new code beyond passing `credential` through `reMaterialize` → `cloneRepo`. Confirm 6.4 Task 6 made
`cloneRepo` accept `credential?` and apply `toAuthenticatedUrl`. If not yet landed, the helper still forwards
`credential` and tests inject a stub `cloneRepo` that records it.

### Task 5: tests (`re-materialize.spec.ts`)

**Files to create:**
- `src/mastra/workspace/develop-story/re-materialize.spec.ts`

**Fixture builder (offline):**

```ts
// in a temp dir:
// 1. git init source; commit docs/ on baseBranch (e.g. 'develop')
// 2. git checkout -b feature/story.6.5.x ; commit ; (this is storyBranch)
// 3. git init --bare remote.git ; git remote add origin file://remote.git ; git push origin develop feature/story.6.5.x
// 4. for branch-absent fixture: push ONLY develop (omit the story branch)
```

**Cases:**
- **IV2 warm no-op**: clone the remote into `workingDir`, `git checkout storyBranch`; spy `cloneRepo`;
  `reMaterialize` path is NOT taken because `isWorkingTreeReady` → `true`; assert spy called 0 times.
- **IV1 cold reconstruct**: `workingDir` = missing path; inject a real `cloneRepo` (clone the `file://` remote)
  + real host `git` + spy `createRunSandbox`; assert `<workingDir>/.git` exists, `rev-parse HEAD == storyBranch`,
  spy sandbox bound to `workingDir`.
- **IV3 branch absent**: use the no-story-branch remote; `reMaterialize` throws `BranchAbsentError`; assert
  `err.branch === storyBranch` and message names it.
- **incomplete tree**: `workingDir` exists, wrong branch checked out → `isWorkingTreeReady` → `false`.

Clean up temp dirs + `sandbox.destroy?.()` in `afterEach`.

## Key Patterns and References

- **Discriminated halt union** — copy the exact shape from
  `src/mastra/workflows/develop-story/steps/parse-repo-url-step.ts` (6.1): `z.discriminatedUnion('ok', […])`,
  catch-and-return blocking, never rethrow.
- **Injected-deps for node:test coverage** — copy the pattern 6.4 used for `resolveSecret` injection into
  `git-auth.ts`; here inject `cloneRepo` / `git` / `createRunSandbox`.
- **Stale clone target** — `git clone` refuses a non-empty target. Mirror 6.2's "clone into a fresh `{runId}`
  path"; on re-materialize the path may hold a partial dir, so `rm -rf` it (via `node:fs/promises`) before
  `cloneRepo`, or clone to a temp sibling and atomically rename.
- **Secret discipline** — resolved credential → `requestContext` only; never `setState`, never a log line; the
  authenticated URL from `toAuthenticatedUrl` is transient. (NFR8, enforced by 6.4 + `SensitiveDataFilter`.)
- **`@mastra/core@1.38.0`** — `state` + `await setState(...)` (not `getState()`); `requestContext` /
  `runId` / `logger` on the execute context. Verify against installed dist before coding.

## Testing Approach

- Node built-in runner (`node --experimental-strip-types --test "src/**/*.spec.ts"`, wired by 6.1).
- Co-located `re-materialize.spec.ts`; helper is fully covered via DI; the thin step is `tsc --noEmit`-only.
- All git fixtures are local `file://` bare repos built at test time — no network, no auth, no committed
  binaries. Hermetic temp dirs cleaned in `afterEach`.
- Gate: `npm test` green + `npx tsc --noEmit` clean + `git status` shows `src/mastra/index.ts` unchanged.
