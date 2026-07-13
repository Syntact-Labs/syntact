---
id: story.6.6.plan
title: "Implementation Plan: Working-dir / sandbox cleanup + orphan GC"
type: plan
story-ref: story.6.6.cleanup-orphan-gc.md
---

# Implementation Plan: Working-dir / sandbox cleanup + orphan GC

> Requirements and acceptance criteria: [story.6.6.cleanup-orphan-gc.md](story.6.6.cleanup-orphan-gc.md)

## Overview

Build the FR23/D2 terminal-state cleanup as a single relative-import-free module (`cleanup.ts`) plus one
additive state field (`terminalReason`). The module exposes a pure disposition predicate (`classifyCleanup` /
`shouldCleanup`), a best-effort teardown helper (`cleanupRun`), an out-of-band TTL orphan sweeper
(`sweepOrphans`), and a lifecycle-hook factory (`createCleanupHooks` → `{ onFinish, onError }`). Everything is
dependency-injected (sandbox handle, `rm`/`readdir`/`stat`, `now`, `isActive`) so `node:test` covers the whole
module — there is **no** tsc-only step in this story. Wiring the hooks + sweeper into a registered workflow is
the Workflow Foundation epic's job.

## Task-by-Task Implementation Guide

### Task 1 + 2 + 3 + 4: `cleanup.ts` (predicate + teardown + sweeper + hook factory)

**Files to create:**
- `src/mastra/workspace/develop-story/cleanup.ts`

**Exact shape:**

```ts
import { rm as fsRm, readdir as fsReaddir, stat as fsStat } from 'node:fs/promises';
import { isAbsolute, join } from 'node:path';
import type {
  WorkflowFinishCallbackResult,
  WorkflowErrorCallbackInfo,
  WorkflowRunStatus,
} from '@mastra/core/workflows';
import type { WorkspaceSandbox } from '@mastra/core/workspace';

// ── Task 5 mirror: the discriminator the predicate reads (added to state.ts) ──
export type TerminalReason = 'completed' | 'deny' | 'abort' | 'halt';
export type CleanupDisposition = 'cleanup' | 'preserve';

// ── Task 1: pure disposition predicate (decision D2) ──
export function classifyCleanup(args: {
  status: WorkflowRunStatus;
  terminalReason?: TerminalReason;
}): CleanupDisposition {
  const { status, terminalReason } = args;
  if (status === 'success') return 'cleanup';                       // clean completion
  if (status === 'bailed' && (terminalReason === 'deny' || terminalReason === 'abort')) {
    return 'cleanup';                                               // gate deny/abort
  }
  // suspend (durability/approval), HALT (bailed+halt or absent reason),
  // failed/tripwire crash, and anything else → preserve (D2 + conservative default)
  return 'preserve';
}

export const shouldCleanup = (args: { status: WorkflowRunStatus; terminalReason?: TerminalReason }): boolean =>
  classifyCleanup(args) === 'cleanup';

// ── Task 2: best-effort teardown ──
type Logger = { warn: (msg: string) => void };
const noopLogger: Logger = { warn: () => {} };

export async function cleanupRun(opts: {
  workingDir: string;
  sandbox?: Pick<WorkspaceSandbox, 'destroy'> | undefined;
  rm?: typeof fsRm;
  logger?: Logger;
}): Promise<void> {
  const { workingDir, sandbox, rm = fsRm, logger = noopLogger } = opts;
  try {
    await sandbox?.destroy?.();
  } catch (err) {
    logger.warn(`cleanupRun: sandbox.destroy() failed — ${err instanceof Error ? err.message : String(err)}`);
  }
  try {
    await rm(workingDir, { recursive: true, force: true });
  } catch (err) {
    logger.warn(`cleanupRun: rm(workingDir) failed — ${err instanceof Error ? err.message : String(err)}`);
  }
}

// ── Task 3: out-of-band TTL orphan sweeper ──
export async function sweepOrphans(opts: {
  workspaceRoot: string;
  ttlMs: number;
  now: number;
  isActive?: (runId: string) => boolean | Promise<boolean>;
  readdir?: typeof fsReaddir;
  stat?: typeof fsStat;
  rm?: typeof fsRm;
}): Promise<string[]> {
  const { workspaceRoot, ttlMs, now } = opts;
  const readdir = opts.readdir ?? fsReaddir;
  const stat = opts.stat ?? fsStat;
  const rm = opts.rm ?? fsRm;
  const isActive = opts.isActive ?? (() => false);

  const entries = await readdir(workspaceRoot, { withFileTypes: true });
  const swept: string[] = [];
  for (const entry of entries) {
    const name = entry.name;
    // scope guard: only direct, simple-named children of workspaceRoot
    if (name === '.' || name === '..' || name.includes('/') || name.includes('\\') || isAbsolute(name)) continue;
    if (!entry.isDirectory()) continue;
    const full = join(workspaceRoot, name);
    const info = await stat(full);
    const age = now - info.mtimeMs;
    if (age <= ttlMs) continue;            // too fresh
    if (await isActive(name)) continue;    // live run — never sweep mid-run
    await rm(full, { recursive: true, force: true });
    swept.push(name);
  }
  return swept;
}

// ── Task 4: lifecycle-hook factory (thin; reads status + state + requestContext) ──
export function createCleanupHooks(opts?: { rm?: typeof fsRm; logger?: Logger }) {
  const rm = opts?.rm ?? fsRm;
  const logger = opts?.logger ?? noopLogger;

  const handle = async (info: {
    status: WorkflowRunStatus;
    state: Record<string, any>;
    requestContext: { get: (k: string) => unknown };
  }) => {
    const terminalReason = info.state?.terminalReason as TerminalReason | undefined;
    if (classifyCleanup({ status: info.status, terminalReason }) !== 'cleanup') return; // preserve → no-op
    const workingDir = info.state?.workingDir as string | undefined;
    if (!workingDir) return;
    const sandbox = info.requestContext.get('sandbox') as WorkspaceSandbox | undefined;
    await cleanupRun({ workingDir, sandbox, rm, logger });
  };

  return {
    onFinish: (result: WorkflowFinishCallbackResult) => handle(result),
    onError: (errorInfo: WorkflowErrorCallbackInfo) => handle(errorInfo),
  };
}
```

**Notes:**
- `cleanup.ts` has **zero relative imports** — only `node:*` + **type-only** `@mastra/core/*`. That is what
  keeps the whole module (including `createCleanupHooks`) node:test-runnable, unlike 6.2/6.3/6.5 whose thin
  `steps/*.ts` were tsc-only.
- `onError` receives `WorkflowErrorCallbackInfo` whose `status` is `'failed' | 'tripwire'` → both map to
  `preserve`, so `onError` typically no-ops. It is still wired so a deny/abort modelled via the error path
  (should the assembly epic choose that) still classifies correctly off `terminalReason`.
- `cleanupRun`'s `sandbox` is typed `Pick<WorkspaceSandbox,'destroy'>` so a spy needs only `destroy`.

### Task 5: additive `terminalReason` state field

**Files to modify:**
- `src/mastra/workflows/develop-story/state.ts`

**Exact change** — add inside `developStoryStateSchema` (after the existing fields; keep the partial-port
header comment accurate):

```ts
  terminalReason: z
    .enum(['completed', 'deny', 'abort', 'halt'])
    .optional()
    .describe(
      'Why the run reached a terminal/paused state; drives the FR23/D2 cleanup-vs-preserve decision. ' +
        'Written by the deny/abort path (Epic 13.6) and the HALT/escalation path; first read here by the ' +
        'cleanup hooks. Absent ⇒ preserve (conservative — never destroy a possibly-recoverable run).',
    ),
```

> Keep the `TerminalReason` type in `cleanup.ts` and this enum in lockstep. They are duplicated deliberately:
> `cleanup.ts` must not relative-import `state.ts` (that would break node:test strip-and-run). If they ever
> drift, `tsc --noEmit` on the assembly epic's wiring (which reads `state.terminalReason` and calls
> `classifyCleanup`) will catch it.

### Task 6: tests (`cleanup.spec.ts`)

**Files to create:**
- `src/mastra/workspace/develop-story/cleanup.spec.ts`

**Cases:**

```ts
// classify table (AC1 / IV2–IV4) — no I/O
for (const [status, terminalReason, expected] of [
  ['success',   undefined, 'cleanup'],
  ['bailed',    'deny',    'cleanup'],
  ['bailed',    'abort',   'cleanup'],
  ['bailed',    'halt',    'preserve'],
  ['bailed',    undefined, 'preserve'],   // ambiguous bail → preserve
  ['suspended', undefined, 'preserve'],
  ['paused',    undefined, 'preserve'],
  ['failed',    undefined, 'preserve'],
  ['tripwire',  undefined, 'preserve'],
] as const) {
  assert.equal(classifyCleanup({ status, terminalReason }), expected);
}
```

- **cleanupRun happy (AC2 / IV1)**: `const dir = await fs.mkdtemp(...)`; spy sandbox
  `{ destroy: () => { calls++; } }`; `await cleanupRun({ workingDir: dir, sandbox })`; assert `calls === 1`
  and `!existsSync(dir)`.
- **cleanupRun best-effort**: throwing `destroy` and a throwing injected `rm` → `cleanupRun` resolves (no
  throw); assert `logger.warn` captured the two warnings (and that warnings contain no secret-looking tokens).
- **hook preserve no-op (IV3 / IV4)**: `createCleanupHooks({ rm: spyRm })`; call `onFinish` with a synthetic
  `{ status: 'suspended', state: { workingDir: dir }, requestContext: { get: () => undefined } }` and with
  `{ status: 'bailed', state: { workingDir: dir, terminalReason: 'halt' }, ... }`; assert `spyRm` **not**
  called and `existsSync(dir)` still true.
- **hook cleanup (AC2)**: `onFinish` with `{ status: 'success', state: { workingDir: dir },
  requestContext: { get: (k) => (k === 'sandbox' ? spySandbox : undefined) } }`; assert `spySandbox.destroy`
  called once and dir removed.
- **sweepOrphans (AC4 / IV5)**: temp `workspaceRoot` with `run-old/`, `run-new/`, `run-live/`; backdate
  `run-old` + `run-live` mtimes via `fs.utimes` (or inject a fixed `now` + `stat` stub); `isActive = (n) => n
  === 'run-live'`; create a sentinel file `${workspaceRoot}/../sentinel.txt` **outside** the root;
  `const swept = await sweepOrphans({ workspaceRoot, ttlMs: 60_000, now: Date-equivalent })`; assert
  `swept === ['run-old']`, `existsSync(run-new)` && `existsSync(run-live)` true, sentinel untouched.
  > Note: `now` is injected (a number) so the test does not call `Date.now()` — pass an explicit epoch and
  > backdate the fixture mtimes relative to it.
- **sweep scope guard**: feed a stub `readdir` returning a dirent named `..` / `../escape` and assert `rm` is
  never called with an out-of-root path.

Clean up all temp dirs (and the sentinel) in `afterEach`. Spec imports sources with explicit `.ts`
(`import { classifyCleanup, cleanupRun, sweepOrphans, createCleanupHooks } from './cleanup.ts'`).

## Key Patterns and References

- **Injected-deps for node:test coverage** — copy the pattern 6.4/6.5 used (`resolveSecret` / `cloneRepo` /
  `git` / `createRunSandbox` injection). Here inject `rm` / `readdir` / `stat` / `now` / `isActive` and accept
  the sandbox handle directly. This keeps `cleanup.ts` relative-import-free → fully node:test-covered.
- **Lifecycle callback shapes** — `WorkflowFinishCallbackResult` / `WorkflowErrorCallbackInfo` from
  `@mastra/core/dist/workflows/types.d.ts` (lines 288–347): read `status`, `state`, `requestContext`. Type
  them **type-only**. Verify against installed `1.38.0` before coding.
- **`WorkflowRunStatus`** — `'running'|'success'|'failed'|'tripwire'|'suspended'|'waiting'|'pending'|
  'canceled'|'bailed'|'paused'` (`types.d.ts:196`). `bail()` → `'bailed'`; `suspend()` → `'suspended'`/
  `'paused'`.
- **`WorkspaceSandbox.destroy()`** — optional lifecycle ("terminate instance"); call via `sandbox?.destroy?.()`
  (6.3 set the live handle on `requestContext`). [`workspace/sandbox/sandbox.d.ts`]
- **Decision D2** — preserve the halt snapshot + working dir; only completion + deny/abort tear down; the TTL
  GC reclaims the filesystem, never a snapshot. [PRD FR23 + change-log D2]
- **No `Date.now()` in the module** — `sweepOrphans` takes `now` as a parameter so it is deterministic and the
  caller (a scheduled sweeper in Epic 12) supplies the clock. (Also keeps tests reproducible.)

## Testing Approach

- Node built-in runner (`node --experimental-strip-types --test "src/**/*.spec.ts"`, wired by 6.1).
- Co-located `cleanup.spec.ts`; **entire** module covered via DI (predicate has no I/O; teardown/sweep/hooks
  use spies + temp dirs + injected `now`). No tsc-only module in this story.
- Pure filesystem fixtures in `os.tmpdir()` — no git, no network, no auth, no real workflow run. Synthetic
  `WorkflowFinishCallbackResult`/`WorkflowErrorCallbackInfo` literals exercise the hooks. Sentinel file outside
  `workspaceRoot` proves the sweep scope guard.
- Gate: `npm test` green + `npx tsc --noEmit` clean + `git status` shows `src/mastra/index.ts` unchanged.
