---
id: story.6.2.plan
title: "Implementation Plan: Phase -1 provisioning (clone into per-runId working dir)"
type: plan
story-ref: story.6.2.phase-minus-1-provisioning.md
---

# Implementation Plan: Phase -1 provisioning (clone into per-`runId` working dir)

> Requirements and acceptance criteria: [story.6.2.phase-minus-1-provisioning.md](story.6.2.phase-minus-1-provisioning.md)

## Overview

Add the Phase -1 provisioning seam: a `repoRoot(requestContext)` accessor (FR21), host-side clone +
`docs/`-tree assert helpers, a `Workspace` factory wiring a per-`runId` `LocalFilesystem` resolver, a
thin deterministic `provision-step`, and two additive `state` fields (`workingDir`, `provisioned`). The
clone targets an unauthenticated `file://` fixture (auth is 6.4; sandbox command-routing is 6.3).
Modules-only — no workflow assembly, no `index.ts` change.

## Task-by-Task Implementation Guide

### Task 1: `repoRoot(requestContext)` accessor + `workingDirFor(runId)`

**File:** `src/mastra/tools/develop-story/repo-root.ts` (NEW)

Keep this module free of relative imports so it stays node:test-runnable; the `RequestContext` import is
**type-only** (erased at runtime).

```ts
import os from 'node:os';
import path from 'node:path';
import type { RequestContext } from '@mastra/core/request-context';

const WORKING_DIR_KEY = 'workingDir';

/** Resolve the configurable workspace root (per-run dirs live under it). */
export function workspaceRoot(): string {
  return process.env.SYNTACT_WORKSPACE_ROOT ?? path.join(os.tmpdir(), 'syntact-workspaces');
}

/** Deterministic per-run working dir. Distinct runIds ⇒ distinct dirs (FR22). */
export function workingDirFor(runId: string, root: string = workspaceRoot()): string {
  if (!runId) throw new Error('workingDirFor: runId is required');
  return path.join(root, runId);
}

/**
 * The single FR21 re-rooting seam: every repository-path read resolves through here,
 * never process.cwd(). Throws if provisioning (Story 6.2) has not run yet.
 */
export function repoRoot(requestContext: RequestContext): string {
  const dir = requestContext.get(WORKING_DIR_KEY) as string | undefined;
  if (!dir) {
    throw new Error('repoRoot: workingDir not set on requestContext — Phase -1 provisioning has not run');
  }
  return dir;
}

export { WORKING_DIR_KEY };
```

> Verify the `@mastra/core/request-context` subpath/type name against the installed dist before relying
> on it; if the type is not exported from a public subpath, type the param structurally
> (`{ get(key: string): unknown }`) — the runtime behaviour is identical and keeps the module
> import-light.

### Task 2: Provisioning helpers + `Workspace` factory

**File:** `src/mastra/workspace/develop-story/provision.ts` (NEW)

```ts
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { stat, mkdir } from 'node:fs/promises';
import path from 'node:path';

const execFileAsync = promisify(execFile);

export class ProvisionError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ProvisionError';
  }
}

export interface CloneArgs {
  repoUrl: string;
  baseBranch: string;
  workingDir: string;
}

/**
 * Host-side clone of repoUrl@baseBranch into workingDir. Story 6.3 re-homes this into the
 * bound sandbox; Story 6.4 adds credentialsRef-resolved auth. No target-repo CODE runs here.
 */
export async function cloneRepo({ repoUrl, baseBranch, workingDir }: CloneArgs): Promise<void> {
  await mkdir(path.dirname(workingDir), { recursive: true }); // ensure workspace root exists
  try {
    await execFileAsync('git', [
      'clone',
      '--branch', baseBranch,
      '--single-branch',
      repoUrl,
      workingDir,
    ]);
  } catch (err) {
    const reason = err instanceof Error ? err.message : String(err);
    throw new ProvisionError(`Clone of ${repoUrl}@${baseBranch} failed: ${reason}`);
  }
}

/** CR6 MVP gate: the clone must carry a docs/ DIRECTORY. Throws ProvisionError otherwise. */
export async function assertDocsTree(workingDir: string): Promise<void> {
  const docsPath = path.join(workingDir, 'docs');
  try {
    const s = await stat(docsPath);
    if (!s.isDirectory()) {
      throw new ProvisionError(`Conforming docs/ tree missing: ${docsPath} exists but is not a directory`);
    }
  } catch (err) {
    if (err instanceof ProvisionError) throw err;
    throw new ProvisionError(`Conforming docs/ tree missing at ${docsPath} (CR6)`);
  }
}
```

**File:** `src/mastra/workspace/develop-story/workspace.ts` (NEW)

```ts
import { Workspace, LocalFilesystem, LocalSandbox } from '@mastra/core/workspace';
import { repoRoot } from '../../tools/develop-story/repo-root';

/**
 * The multi-repo isolation primitive: a filesystem RESOLVER routes a distinct per-runId
 * working dir each request (centralising FR21), plus a sandbox bound to that dir.
 * Sandbox pluggability/remote-swap + command routing is Story 6.3.
 */
export function createDevelopStoryWorkspace(workingDirectory?: string) {
  return new Workspace({
    filesystem: ({ requestContext }) => new LocalFilesystem({ basePath: repoRoot(requestContext) }),
    sandbox: new LocalSandbox(workingDirectory ? { workingDirectory } : {}),
  });
}
```

> `workspace.ts` has one relative import (`repo-root`) — it is therefore tsc-covered, not node:test-run.
> The clone/docs logic that *is* node:test-covered lives in `provision.ts` (no relative imports).
> Re-verify the `Workspace`/`LocalFilesystem`/`LocalSandbox` constructor option names against the
> installed `1.38.0` dist (`workspace.d.ts`, `local-filesystem.d.ts`, `local-sandbox.d.ts`).

### Task 3: The provision step

**File:** `src/mastra/workflows/develop-story/steps/provision-step.ts` (NEW)

```ts
import { createStep } from '@mastra/core/workflows';
import { z } from 'zod';
import { developStoryStateSchema } from '../state';
import { workingDirFor } from '../../../tools/develop-story/repo-root';
import { cloneRepo, assertDocsTree, ProvisionError } from '../../../workspace/develop-story/provision';

const provisionInputSchema = z.object({
  repo: z.object({
    repoHost: z.enum(['github', 'bitbucket']),
    repoOwner: z.string(),
    repoName: z.string(),
  }),
}); // = the 6.1 parse step's success payload; repoUrl/baseBranch are read from state

const provisionOutputSchema = z.discriminatedUnion('ok', [
  z.object({ ok: z.literal(true), workingDir: z.string() }),
  z.object({ ok: z.literal(false), blockingIssues: z.array(z.string()) }),
]);

export const provisionStep = createStep({
  id: 'provision',
  description: 'Phase -1: clone repoUrl@baseBranch into a per-runId working dir; assert docs/ tree.',
  inputSchema: provisionInputSchema,
  outputSchema: provisionOutputSchema,
  stateSchema: developStoryStateSchema,
  execute: async ({ state, setState, runId, requestContext }) => {
    if (!state?.repoUrl) {
      return { ok: false as const, blockingIssues: ['Missing repoUrl in state — run parse step first'] };
    }
    const workingDir = workingDirFor(runId);
    try {
      await cloneRepo({ repoUrl: state.repoUrl, baseBranch: state.baseBranch ?? 'develop', workingDir });
      await assertDocsTree(workingDir);
      await setState({ ...state, workingDir, provisioned: true });
      requestContext.set('workingDir', workingDir);
      return { ok: true as const, workingDir };
    } catch (err) {
      if (err instanceof ProvisionError) {
        return { ok: false as const, blockingIssues: [err.message] };
      }
      throw err;
    }
  },
});
```

> Confirm the exact `execute` context destructure (`runId`, `requestContext`, `state`, `setState`)
> against `@mastra/core@1.38.0` — 6.1 verified `state`/`setState`/`runId`/`requestContext` are present.
> If `requestContext.set` typing is strict, cast or use the structural type as in `repo-root.ts`.

### Task 4: Extend the state schema

**File:** `src/mastra/workflows/develop-story/state.ts` (MODIFY) — add inside the `z.object({...})`:

```ts
  workingDir: z.string().describe('Absolute per-run clone root (workspaceRoot/{runId}) — re-rooting anchor.'),
  provisioned: z.boolean().default(false).describe('Phase -1 completed; drives re-materialization (FR12a).'),
```

Keep the "intentionally partial — extended by later stories" header comment.

### Task 5: Tests

**File:** `src/mastra/workspace/develop-story/provision.spec.ts` (NEW)

```ts
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync, existsSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { cloneRepo, assertDocsTree, ProvisionError } from './provision.ts';

const tmp = mkdtempSync(path.join(os.tmpdir(), 'syntact-fixt-'));
after(() => rmSync(tmp, { recursive: true, force: true }));

function seedRepo(name: string, withDocs: boolean): string {
  const dir = path.join(tmp, name);
  mkdirSync(dir, { recursive: true });
  const git = (args: string[]) => execFileSync('git', args, { cwd: dir });
  git(['init', '-b', 'develop']);
  git(['config', 'user.email', 't@t.dev']);
  git(['config', 'user.name', 'T']);
  if (withDocs) {
    mkdirSync(path.join(dir, 'docs'));
    writeFileSync(path.join(dir, 'docs', 'README.md'), '# docs');
  }
  writeFileSync(path.join(dir, 'file.txt'), 'x');
  git(['add', '-A']);
  git(['commit', '-m', 'seed']);
  return `file://${dir}`;
}

test('clone with docs/ resolves workingDir and passes assertDocsTree', async () => {
  const url = seedRepo('src-docs', true);
  const workingDir = path.join(tmp, 'clone-docs', 'run-1');
  await cloneRepo({ repoUrl: url, baseBranch: 'develop', workingDir });
  assert.ok(existsSync(workingDir));
  await assertDocsTree(workingDir); // does not throw
});

test('clone without docs/ → assertDocsTree throws ProvisionError', async () => {
  const url = seedRepo('src-nodocs', false);
  const workingDir = path.join(tmp, 'clone-nodocs', 'run-1');
  await cloneRepo({ repoUrl: url, baseBranch: 'develop', workingDir });
  await assert.rejects(() => assertDocsTree(workingDir), ProvisionError);
});

test('bad clone path → cloneRepo throws ProvisionError', async () => {
  await assert.rejects(
    () => cloneRepo({ repoUrl: 'file:///no/such/repo', baseBranch: 'develop', workingDir: path.join(tmp, 'x', 'run') }),
    ProvisionError,
  );
});
```

**File:** `src/mastra/tools/develop-story/repo-root.spec.ts` (NEW)

```ts
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { repoRoot, workingDirFor } from './repo-root.ts';

test('workingDirFor: distinct runIds → distinct dirs (FR22)', () => {
  assert.notEqual(workingDirFor('run-a', '/ws'), workingDirFor('run-b', '/ws'));
  assert.equal(workingDirFor('run-a', '/ws'), '/ws/run-a');
});

test('repoRoot: throws when workingDir unset', () => {
  const ctx = { get: () => undefined } as any;
  assert.throws(() => repoRoot(ctx), /workingDir not set/);
});

test('repoRoot: returns the path when set', () => {
  const ctx = { get: (k: string) => (k === 'workingDir' ? '/ws/run-a' : undefined) } as any;
  assert.equal(repoRoot(ctx), '/ws/run-a');
});
```

Then: `npm test` (all pass) and `npx tsc --noEmit` (clean); confirm `git status` shows
`src/mastra/index.ts` unchanged.

## Key Patterns and References

- **Halt union** — mirror `steps/parse-repo-url-step.ts` (6.1): `z.discriminatedUnion('ok', […])`,
  catch the typed error, return `{ ok: false, blockingIssues }`, never rethrow the domain error.
- **Self-contained helpers** — `provision.ts` and `repo-root.ts` avoid relative imports so node:test can
  run them under `--experimental-strip-types` (the step + workspace factory are tsc-covered only).
- **Re-rooting** — `repoRoot(requestContext)` is the only place that reads `workingDir`; the filesystem
  resolver and downstream tools call it (FR21).
- **Exemplars** — `src/mastra/agents/weather-agent.ts`, `tools/weather-tool.ts`: named-const exports,
  thin `execute`, IO factored below the export.

## Testing Approach

- Node built-in runner via the existing `npm test` script; fixtures built at test time as local `file://`
  bare/working repos (offline, deterministic); temp dirs cleaned in `after`.
- Cover: clone-with-docs (success), clone-without-docs (ProvisionError), bad-path clone (ProvisionError),
  `workingDirFor` distinctness, `repoRoot` set/unset. The step itself is contract-checked by `tsc`.
