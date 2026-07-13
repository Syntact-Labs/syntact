---
id: task.11.plan
title: "Implementation Plan: NFR9 remote-filesystem provider"
type: plan
task-ref: task.11.nfr9-remote-filesystem-provider.md
---

# Implementation Plan: NFR9 remote-filesystem provider

> Requirements and success criteria: [task.11.nfr9-remote-filesystem-provider.md](task.11.nfr9-remote-filesystem-provider.md)

## Overview

Make the per-run `Workspace` **filesystem** provider-pluggable, mirroring the already-pluggable
sandbox seam. Add a `StubRemoteFilesystem` (offline, no SDK) that routes file ops through
`sandbox.executeCommand`, and select it in `createRunWorkspace` by branching on `sandbox.provider`
— so the single `SYNTACT_SANDBOX_PROVIDER` knob drives both sandbox and filesystem coherently and
file edits never touch the host fs under a remote sandbox.

## Key Patterns and References

- **Structural template — `StubRemoteSandbox`** (`src/mastra/pipeline/workspace/sandbox.ts:75-116`).
  It `implements WorkspaceSandbox`, advertises `provider = 'remote-stub'`, and delegates real work
  to an inner `LocalSandbox` so `CommandResult`s are real without a backend. `StubRemoteFilesystem`
  is the filesystem analogue of this exact idiom. **It currently delegates only `executeCommand`;
  this task adds a `processes` passthrough (`get processes() { return this.inner.processes; }`) so the
  filesystem's stdin-based `writeFile` can spawn through the stub.**
- **Provider resolution — `createRunSandbox` / `resolveProvider`** (`sandbox.ts:25-47`). The knob is
  `SYNTACT_SANDBOX_PROVIDER`; the resolved provider is already exposed on the bound handle as
  `sandbox.provider`. **Do not add a second env var** — read `sandbox.provider` in
  `createRunWorkspace` so sandbox + fs can never disagree.
- **The consumer that must keep working — `file-edit-ops.ts`** (`src/mastra/pipeline/tools/file-edit-ops.ts`).
  It calls only `fs.exists`, `fs.readFile`, `fs.writeFile` on the injected `WorkspaceFilesystem`.
  These three are the must-implement members; the FR6 guard (`workspace-path-guard.ts`) and write-log
  (`file-edit-tracking.ts`) sit above the filesystem and need no change.
- **Abstract base — `MastraFilesystem`** (`@mastra/core/workspace`, `dist/workspace/filesystem/mastra-filesystem.d.ts:74`).
  `LocalFilesystem extends MastraFilesystem`; the base supplies `_init`/`_destroy`/`ensureReady` and
  status management. Extend it so the stub only implements the abstract file-op members + `id`/`name`/
  `provider`/`status`.
- **Type-strip constraint** (project memory `test-runner-strip-types-constraints`). `@mastra/core`
  does not load under `node --experimental-strip-types`. The new module imports concrete classes from
  `@mastra/core/workspace`, so it CANNOT be exercised directly by a `.spec.ts` under the runner — same
  position as `sandbox.ts` (its `sandbox.spec.ts` tests `resolveProvider`/`createRunSandbox` shape, not
  a live `LocalSandbox`). Mirror that: keep the routing logic that the spec asserts (command shape,
  no-host-write) in a thin, injectable helper or test it via a sandbox spy that needs no `@mastra/core`
  concrete import. Confirm by running `npm test` against the new spec before wiring.

## Phase-by-Phase Implementation Guide

### Phase 1: `StubRemoteFilesystem` (offline, sandbox-routed)

**Files to create:**
- `src/mastra/pipeline/workspace/remote-filesystem.ts`
- `src/mastra/pipeline/workspace/remote-filesystem.spec.ts`

**Shape (mirror `StubRemoteSandbox`):**

```ts
import { MastraFilesystem } from '@mastra/core/workspace';
import type {
  WorkspaceSandbox, WorkspaceFilesystem, ProviderStatus,
  ReadOptions, WriteOptions, FileStat, FileEntry, FileContent,
} from '@mastra/core/workspace';

/**
 * Offline stub "remote" filesystem (task.11 / NFR9). A real WorkspaceFilesystem that proves the
 * Workspace filesystem seam is provider-agnostic: every file op routes through the bound sandbox's
 * executeCommand (POSIX cat/tee/test/...) and NEVER through host node:fs. No remote SDK, no network
 * — like StubRemoteSandbox, the underlying executeCommand is still a LocalSandbox, so it proves
 * ROUTING, not real isolation.
 */
export class StubRemoteFilesystem extends MastraFilesystem implements WorkspaceFilesystem {
  readonly id: string;
  readonly name = 'StubRemoteFilesystem';
  readonly provider = 'remote-stub';
  status: ProviderStatus = 'ready';
  private readonly sandbox: WorkspaceSandbox;

  constructor(sandbox: WorkspaceSandbox) {
    super({ name: 'StubRemoteFilesystem' });
    this.sandbox = sandbox;
    this.id = `remote-stub-fs-${sandbox.id}`;
  }

  // Reads / metadata go through executeCommand (no stdin needed).
  private async sh(command: string, args: string[] = []) {
    if (!this.sandbox.executeCommand) {
      throw new Error(`StubRemoteFilesystem: sandbox '${this.sandbox.provider}' has no executeCommand`);
    }
    return this.sandbox.executeCommand(command, args);
  }

  // The three the file-edit ops actually call — implement first, cover in the spec:
  async exists(path: string): Promise<boolean> {
    const r = await this.sh('test', ['-e', path]);
    return r.exitCode === 0;
  }
  async readFile(path: string, _o?: ReadOptions): Promise<string> {
    const r = await this.sh('cat', [path]);
    if (r.exitCode !== 0) throw new Error(`readFile ${path}: ${r.stderr}`);
    return r.stdout;
  }
  async writeFile(path: string, content: FileContent, _o?: WriteOptions): Promise<void> {
    // Content MUST flow through stdin, never argv. executeCommand has no stdin option, so use the
    // spawn/ProcessHandle path. Only the path is interpolated (clone-relative, FR6-guarded) — quote it.
    if (!this.sandbox.processes) {
      throw new Error(`StubRemoteFilesystem: sandbox '${this.sandbox.provider}' has no processes/spawn`);
    }
    await this.sh('mkdir', ['-p', dirname(path)]);
    const proc = await this.sandbox.processes.spawn(`tee ${shellQuote(path)}`);
    proc.writer.end(asString(content));      // deliver content via stdin + signal EOF
    const r = await proc.wait();
    if (r.exitCode !== 0) throw new Error(`writeFile ${path}: ${r.stderr}`);
  }

  // Remaining required members: appendFile → spawn `tee -a <path>` (same stdin path as writeFile);
  // deleteFile→`rm`, copyFile→`cp`, moveFile→`mv`, mkdir/rmdir, readdir→`ls -1`, stat→`stat` are
  // executeCommand wrappers. For any member the develop/qa-fix path provably never reaches, throw a
  // clear NotSupported-style error rather than a silent no-op.
}
```

> **Prerequisite — `StubRemoteSandbox` must expose `processes`.** The spawn path above only works if the
> stub forwards it. Add to `StubRemoteSandbox` (in `sandbox.ts`), mirroring the `executeCommand` delegation:
> ```ts
> get processes() { return this.inner.processes; }
> ```

**Critical details:**
- **Content goes through stdin via `spawn`, not `executeCommand` argv.** Verified against
  `@mastra/core/dist/workspace/sandbox/types.d.ts`: `ExecuteCommandOptions extends CommandOptions` and
  **neither carries a stdin/input field** (only timeout/env/cwd/onStdout/onStderr/abortSignal/maxRetainedBytes).
  The API's stdin facility is `sandbox.processes.spawn(cmd)` → `ProcessHandle.writer` / `sendStdin()` →
  `wait()` (`process-handle.d.ts:69,80`). Interpolating multi-line / special-char content into a command
  string re-introduces the exact quoting fragility task.2 eliminated, so the spawn path is mandatory, not
  optional. (A base64-through-argv fallback exists but is unnecessary once `processes` is forwarded.)
- **Path confinement.** Paths arriving here are clone-relative (the file-edit ops pass clone-relative
  paths); the sandbox already binds `workingDirectory`, so commands resolve under the clone. Assert
  no absolute-path escape in the spec.
- **Implement the full abstract surface to satisfy `tsc`.** `tsc --noEmit` will fail until every
  abstract member of `MastraFilesystem` is present. Stub the rare ones, but make them throw — never
  silently succeed.

**Spec (`remote-filesystem.spec.ts`):**
- Build a **sandbox spy**: an object with `id`, `provider`, an `executeCommand` that records
  `(command, args)` (for `cat`/`test`/…), and a `processes.spawn` that records the spawned command and
  returns a fake `ProcessHandle` (capturing what is written to `writer`/`sendStdin`, then resolving
  `wait()` with an exit code). Emulate a real fs against an in-memory map (or a `node:fs` temp dir the
  test owns and asserts is the *only* place writes land).
- Drive the real task.2 ops — `writeRepoFile`/`readRepoFile`/`editRepoFile` from `file-edit-ops.ts`
  — with a `StubRemoteFilesystem(spy)`.
- Assert: (a) **reads** route via `executeCommand` (`cat`, `test`) and **writes** route via
  `processes.spawn` (`tee <path>`) with content delivered through the process stdin, never argv;
  (b) **no write occurred outside the sandbox path** (the host CWD / a watched temp dir is untouched);
  (c) round-trip `write → read` returns the content byte-for-byte, including a multi-line + special-char
  case; (d) FR6 guard still throws for a story-doc path (the guard runs before the fs is touched).
- Keep this spec type-strip-safe: import the **spy** and the **ops**, not a concrete `@mastra/core`
  filesystem. If importing `StubRemoteFilesystem` (which imports `MastraFilesystem`) breaks the runner,
  test the routing via the spy + ops only and assert the class shape in a `mastra build`-covered path.

### Phase 2: coherent provider selection in `createRunWorkspace`

**File to modify:** `src/mastra/pipeline/workspace/workspace.ts`

**Exact change** — replace the unconditional `LocalFilesystem` (line 35) with a branch on the bound
sandbox's provider:

```ts
import { Workspace, LocalFilesystem } from '@mastra/core/workspace';
import type { WorkspaceFilesystem, WorkspaceSandbox } from '@mastra/core/workspace';
import { StubRemoteFilesystem } from './remote-filesystem';

function createRunFilesystem(workingDir: string, sandbox: WorkspaceSandbox): WorkspaceFilesystem {
  // Coherent with the sandbox seam: a non-local sandbox implies a sandbox-routed filesystem so
  // file edits never touch the host process (NFR9). One knob — SYNTACT_SANDBOX_PROVIDER — flows
  // through sandbox.provider; no separate filesystem env var, no incoherent combinations.
  return sandbox.provider === 'local'
    ? new LocalFilesystem({ basePath: workingDir, contained: true })
    : new StubRemoteFilesystem(sandbox);
}

export function createRunWorkspace({ workingDir, sandbox }: CreateRunWorkspaceOptions): Workspace {
  return new Workspace({
    filesystem: createRunFilesystem(workingDir, sandbox),
    sandbox,
    tools: { /* unchanged: write/edit/read with approval off, read-before-write on */ },
  });
}
```

**Also update the JSDoc block (lines 20-31):** the current NFR9 paragraph says a remote filesystem
provider "is the follow-up (task.11)". Rewrite it to: the seam now exists (local → host
`LocalFilesystem`; non-local → sandbox-routed `StubRemoteFilesystem`); a real remote *backend* lands
when a real remote sandbox provider is wired (mirrors the `StubRemoteSandbox` → real-provider path).

### Phase 3: verification & caveat cleanup

**Files:** `src/mastra/pipeline/workspace/sandbox.ts` (the `processes` passthrough lands in Phase 1; any
comment tidy-up only here), `src/mastra/pipeline/workspace/file-edit-tools.harness.ts` (optional).

- Run `npm test` — all existing workspace + file-edit specs green (proves the `local` default is
  byte-identical) plus the new `remote-filesystem.spec.ts`.
- Run `npx tsc --noEmit` — clean (this is the gate that forces the full abstract surface).
- Optional: parameterise `file-edit-tools.harness.ts` to also run under
  `SYNTACT_SANDBOX_PROVIDER=remote-stub` and assert the clone is mutated via the sandbox path. Gate it
  so the default harness run is unchanged.
- Grep for the "task.11" follow-up mention in `workspace.ts` and confirm it's been rephrased to
  "seam closed; real backend deferred".

## Testing Approach

- **Primary proof:** `remote-filesystem.spec.ts` — zero host-fs writes + read-via-`executeCommand` /
  write-via-`processes.spawn` routing + byte-exact round-trip (incl. multi-line/special chars) + FR6
  guard still fires.
- **Regression proof:** the existing `local`-default specs/harnesses unchanged and green.
- **Type gate:** `tsc --noEmit` forces a complete `WorkspaceFilesystem` implementation.
- **Strip-safety:** confirm the new spec runs under `node --experimental-strip-types`; if the concrete
  `@mastra/core` import blocks it, keep the asserted routing logic behind the injectable sandbox spy
  (the same accommodation `sandbox.spec.ts` makes).
