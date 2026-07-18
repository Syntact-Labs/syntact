---
id: story.6.3.plan
title: "Implementation Plan: Pluggable per-run sandbox"
type: plan
story-ref: story.6.3.pluggable-per-run-sandbox.md
---

# Implementation Plan: Pluggable per-run sandbox

> Requirements and acceptance criteria: [story.6.3.pluggable-per-run-sandbox.md](story.6.3.pluggable-per-run-sandbox.md)

## Overview

Introduce a provider-agnostic per-run sandbox bound to the 6.2 clone (`state.workingDir`) and a single
command-execution seam (`runRepoCommand`) so all target-repo code execution flows through
`WorkspaceSandbox.executeCommand`, never the host process (NFR9). `LocalSandbox` is the trusted-local
default; the provider is selectable per run (config, not code). Ships as standalone modules + a thin
`createStep` — no workflow assembly, no `src/mastra/index.ts` change.

## Task-by-Task Implementation Guide

### Task 1 + 2: `sandbox.ts` — factory, seam, stub provider

**Files to create:**
- `src/mastra/workspace/develop-story/sandbox.ts` — **no relative imports** (node:test-runnable).

**Exact shape:**

```ts
import { LocalSandbox } from '@mastra/core/workspace';
import type {
  WorkspaceSandbox,
  CommandResult,
  ExecuteCommandOptions,
} from '@mastra/core/workspace';

export type SandboxProvider = 'local' | 'remote-stub';

export interface CreateRunSandboxOptions {
  workingDir: string;
  /** Overrides SYNTACT_SANDBOX_PROVIDER; defaults to 'local'. */
  provider?: SandboxProvider;
}

/** Resolve the provider key: explicit arg → env → 'local' (the per-run swap seam, NFR9). */
function resolveProvider(provider?: SandboxProvider): SandboxProvider {
  return provider ?? (process.env.SYNTACT_SANDBOX_PROVIDER as SandboxProvider) ?? 'local';
}

/**
 * Construct a per-run sandbox bound to the run's clone (workingDir). LocalSandbox is the
 * trusted-local default; a remote provider (E2B/Modal/Daytona/Blaxel) swaps in per run with
 * no call-site change. No remote SDK dependency is added here — `remote-stub` proves the seam.
 */
export function createRunSandbox(opts: CreateRunSandboxOptions): WorkspaceSandbox {
  const provider = resolveProvider(opts.provider);
  switch (provider) {
    case 'local':
      return new LocalSandbox({ workingDirectory: opts.workingDir });
    case 'remote-stub':
      return new StubRemoteSandbox(opts.workingDir);
    default:
      throw new Error(`Unknown sandbox provider: ${provider as string}`);
  }
}

/**
 * The single command-execution seam. EVERY target-repo command (tests/build/install/lint) must
 * call this — it routes through sandbox.executeCommand and never host child_process (NFR9).
 */
export async function runRepoCommand(
  sandbox: WorkspaceSandbox,
  command: string,
  args: string[] = [],
  opts?: ExecuteCommandOptions,
): Promise<CommandResult> {
  if (!sandbox.executeCommand) {
    throw new Error(`Sandbox provider '${sandbox.provider}' does not support executeCommand`);
  }
  return sandbox.executeCommand(command, args, opts);
}
```

**Stub remote provider** (offline, real `WorkspaceSandbox` — proves routing, not remote exec). Keep it
minimal; for a deterministic test it may delegate to a `LocalSandbox` internally OR run the command via
the same `executeCommand` contract. Delegating to an internal `LocalSandbox` keeps the result real while
the `provider`/`name` advertise "remote":

```ts
export class StubRemoteSandbox implements WorkspaceSandbox {
  readonly id: string;
  readonly name = 'StubRemoteSandbox';
  readonly provider = 'remote-stub';
  private readonly inner: LocalSandbox;

  constructor(workingDir: string) {
    this.inner = new LocalSandbox({ workingDirectory: workingDir });
    this.id = `remote-stub-${this.inner.id}`;
  }
  start() { return this.inner.start(); }
  stop() { return this.inner.stop(); }
  destroy() { return this.inner.destroy(); }
  // `isReady()` is @deprecated in the dist (prefer `status === 'running'`). It is optional on
  // WorkspaceSandbox, so the stub simply omits it rather than delegating to a deprecated method.
  getInfo() { return this.inner.getInfo(); }
  executeCommand(command: string, args?: string[], options?: ExecuteCommandOptions) {
    return this.inner.executeCommand!(command, args, options);
  }
}
```

> Verify `WorkspaceSandbox` member optionality against the installed dist before finalising — lifecycle
> methods are optional in the interface; only `id`/`name`/`provider` are required. If implementing the full
> interface is noisy, narrow the stub to the required members + `executeCommand` and cast, or extend
> `MastraSandbox` instead (it provides a default `executeCommand`). Pick whichever keeps `tsc` clean with
> least surface. [Source: node_modules/@mastra/core/dist/workspace/sandbox/sandbox.d.ts]

### Task 3: `bind-sandbox-step.ts`

**Files to create:**
- `src/mastra/workflows/develop-story/steps/bind-sandbox-step.ts` — mirrors `provision-step.ts` (6.2) /
  `parse-repo-url-step.ts` (6.1).

```ts
import { createStep } from '@mastra/core/workflows';
import { z } from 'zod';
import { developStoryStateSchema } from '../state';
import { createRunSandbox } from '../../../workspace/develop-story/sandbox';
import { repoRoot } from '../../../tools/develop-story/repo-root'; // from 6.2

const bindSandboxInputSchema = z.object({
  workingDir: z.string().describe('Provisioned clone root from Phase -1 (Story 6.2).'),
});

const bindSandboxOutputSchema = z.discriminatedUnion('ok', [
  z.object({ ok: z.literal(true), sandboxId: z.string() }),
  z.object({ ok: z.literal(false), blockingIssues: z.array(z.string()) }),
]);

export const bindSandboxStep = createStep({
  id: 'bind-sandbox',
  description: 'Bind a per-run sandbox to the provisioned workingDir and record sandboxId.',
  inputSchema: bindSandboxInputSchema,
  outputSchema: bindSandboxOutputSchema,
  stateSchema: developStoryStateSchema,
  execute: async ({ inputData, state, setState, requestContext }) => {
    // Resolve from state/input first. repoRoot() THROWS (does not return undefined) when
    // workingDir is unset, so call it only inside the try below — otherwise its throw would
    // escape the clean-halt contract instead of returning the { ok: false } blocking variant.
    let workingDir = state.workingDir ?? inputData?.workingDir;
    try {
      workingDir = workingDir ?? repoRoot(requestContext);
      if (!workingDir) {
        return { ok: false as const, blockingIssues: ['Missing workingDir — provisioning has not run'] };
      }
      const sandbox = createRunSandbox({ workingDir });
      await sandbox.start?.();
      await setState({ ...state, sandboxId: sandbox.id });
      requestContext.set('sandbox', sandbox);
      return { ok: true as const, sandboxId: sandbox.id };
    } catch (err) {
      return { ok: false as const, blockingIssues: [(err as Error).message] };
    }
  },
});
```

> Resolve the exact relative depth of the `sandbox.ts` / `repo-root.ts` imports against the on-disk 6.2
> layout (`steps/` is one level below `workflows/develop-story/`). This step has relative imports → it is
> `tsc --noEmit`-checked, not node:test-run (the 6.1/6.2 caveat).

### Task 4: extend `state.ts`

**Files to modify:** `src/mastra/workflows/develop-story/state.ts` — add one field to the existing object:

```ts
  // ...existing repo + workspace fields (6.1, 6.2)...
  sandboxId: z
    .string()
    .optional()
    .describe('Per-run sandbox instance id; drives reattach (6.5) / teardown (6.6).'),
```

Keep the partial-schema header comment accurate (now: repo + workspace + sandbox fields).

### Task 5: `sandbox.spec.ts`

**Files to create:** `src/mastra/workspace/develop-story/sandbox.spec.ts` — explicit `.ts` imports.

```ts
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createRunSandbox, runRepoCommand } from './sandbox.ts';
import type { WorkspaceSandbox, CommandResult } from '@mastra/core/workspace';

const tmps: string[] = [];
async function ws() { const d = await mkdtemp(join(tmpdir(), 'syntact-sandbox-')); tmps.push(d); return d; }
after(async () => { for (const d of tmps) await rm(d, { recursive: true, force: true }); });

test('IV1 — local sandbox runs a fixture command bound to workingDir', async () => {
  const sandbox = createRunSandbox({ workingDir: await ws() });
  await sandbox.start?.();
  const r = await runRepoCommand(sandbox, 'node', ['-e', 'process.stdout.write("sandbox-ok")']);
  assert.equal(r.exitCode, 0);
  assert.match(r.stdout, /sandbox-ok/);
  assert.ok(sandbox.id.length > 0);          // IV3 — non-empty sandboxId
  await sandbox.destroy?.();
});

test('IV2 — remote-stub provider routes the same command through the same interface', async () => {
  const sandbox = createRunSandbox({ workingDir: await ws(), provider: 'remote-stub' });
  await sandbox.start?.();
  const r = await runRepoCommand(sandbox, 'node', ['-e', 'process.stdout.write("sandbox-ok")']);
  assert.equal(r.exitCode, 0);
  assert.match(r.stdout, /sandbox-ok/);
  assert.equal(sandbox.provider, 'remote-stub');
  await sandbox.destroy?.();
});

test('IV3 — runRepoCommand routes only through executeCommand (spy)', async () => {
  const calls: Array<[string, string[] | undefined]> = [];
  const spy = {
    id: 'spy-1', name: 'Spy', provider: 'spy',
    executeCommand: async (c: string, a?: string[]) => {
      calls.push([c, a]);
      return { success: true, exitCode: 0, stdout: '', stderr: '', executionTimeMs: 0 } as CommandResult;
    },
  } as unknown as WorkspaceSandbox;
  await runRepoCommand(spy, 'npm', ['test']);
  assert.deepEqual(calls, [['npm', ['test']]]);
});
```

## Key Patterns and References

- **Step exemplars:** `src/mastra/workflows/develop-story/steps/parse-repo-url-step.ts` (6.1) and the 6.2
  `provision-step.ts` — thin `execute`, discriminated `outputSchema`, catch-not-rethrow.
- **node:test relative-import caveat:** `sandbox.ts` stays relative-import-free → node:test-covered;
  `bind-sandbox-step.ts` is `tsc`-only.
- **API surface:** `@mastra/core/workspace` (`LocalSandbox`, `WorkspaceSandbox`, `CommandResult`,
  `ExecuteCommandOptions`) verified against installed `1.38.0` dist.
- **Per-run construction, not a Workspace resolver:** the `Workspace.sandbox` is a single static instance;
  per-run isolation comes from constructing the sandbox per run in the bind step (see story Architectural
  note).

## Testing Approach

- `npm test` (Node built-in runner) runs `sandbox.spec.ts` (offline `node -e` fixture, temp `workingDir`).
- `npx tsc --noEmit` type-checks `sandbox.ts`, `bind-sandbox-step.ts`, and the `state.ts` change (IV5).
- `git status` confirms `src/mastra/index.ts` untouched (IV4).
- Destroy started sandboxes and remove temp dirs in `after` hooks; stray dirs reclaimed by 6.6 TTL GC.
