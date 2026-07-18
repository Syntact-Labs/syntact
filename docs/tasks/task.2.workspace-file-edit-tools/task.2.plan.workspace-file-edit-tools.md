---
id: task.2.plan
title: "Implementation Plan: Workspace file-edit tools for developAgent and qaFixAgent"
type: plan
task-ref: task.2.workspace-file-edit-tools.md
---

# Implementation Plan: Workspace file-edit tools

> Requirements and success criteria: [task.2.workspace-file-edit-tools.md](task.2.workspace-file-edit-tools.md)

## Overview

Adopt Mastra's native workspace filesystem tools (`writeFileTool` + `editFileTool` + `readFileTool`) behind a per-run `Workspace` bound to `state.workingDir`, wrapped with a project-owned FR6 path guard. The `Workspace` is resolved per-run off `requestContext` (mirroring the existing sandbox handle), because agents are registered statically but `workingDir` is per-run.

## Verify-before-coding — ✅ DONE (review.1, 2026-06-12)

Confirmed against installed `@mastra/core@1.38.0` (`node_modules/@mastra/core/dist/workspace/*.d.ts`):
- **No external package.** `@mastra/workspace-fs-local` does not exist / is not installed. `@mastra/core/workspace` exports everything: `Workspace`, `LocalFilesystem` (+ `LocalFilesystemOptions`), `createWorkspaceTools`, `readFileTool`, `writeFileTool`, `editFileTool`, `requireWorkspace`, `requireFilesystem`, `WorkspaceToolConfig`, `WorkspaceToolsConfig`, `ToolConfigContext`. (`src/mastra/workspace/develop-story/workspace.ts:1` already imports `LocalFilesystem` from here.)
- `Workspace` constructor: `{ id?, name?, filesystem?, sandbox?, tools?, autoSync?, operationTimeout?, ... }`. `filesystem` accepts a provider **or** a `({ requestContext }) => filesystem` resolver.
- Lifecycle: **`await workspace.init()`** / `destroy()` — there is **no `.start()`** on `Workspace` (the sandbox keeps its own `.start?.()`).
- File I/O is **not** on `Workspace`. Use the exported `writeFileTool`/`editFileTool`/`readFileTool` (tool ids `mastra_workspace_write_file`/`_edit_file`/`_read_file`) or `createWorkspaceTools(workspace, ctx?)` (async → `Promise<Record<string, Tool>>`). Inside a wrapper, resolve via `requireWorkspace`/`requireFilesystem`.
- `WorkspaceToolConfig` fields: `enabled`, `requireApproval` (default `false`), `requireReadBeforeWrite` (write/edit only), `name`, `maxOutputTokens`.
- `LocalFilesystem({ basePath, contained: true /* default */ })` natively confines all ops to `basePath` (path-traversal + symlink-escape protection) and supports a `readOnly` flag.

**Decision:** use the full `Workspace` + `LocalFilesystem` from `@mastra/core/workspace`. The earlier "hybrid fallback" is moot — both live in core. Prefer importing the individual (sync) file tools for the static agent `tools:` map over `createWorkspaceTools` (which is async).

## Phase-by-Phase Implementation Guide

### Phase 1: Dependency + per-run Workspace seam

**Files:**
- `src/mastra/workspace/develop-story/workspace.ts` (extend) — add `createRunWorkspace`; reconcile/remove the dead `createDevelopStoryWorkspace()` (used nowhere in `src/`).
- `src/mastra/workflows/develop-story/steps/bind-sandbox-step.ts` — stash the workspace.

**`workspace.ts` (sketch — no new dependency):**
```ts
import { Workspace, LocalFilesystem } from '@mastra/core/workspace';
import type { WorkspaceSandbox } from '@mastra/core/workspace';

export interface CreateRunWorkspaceOptions {
  workingDir: string;          // absolute per-run clone root (FR21 / state.workingDir)
  sandbox: WorkspaceSandbox;   // the handle bound by bind-sandbox-step (createRunSandbox)
}

/**
 * Per-run Workspace: LocalFilesystem rooted at the clone (contained — native
 * traversal/symlink-escape protection) + the bound per-run sandbox.
 * NFR9: LocalFilesystem runs file ops in the HOST process — acceptable for the
 * trusted-local default (matches LocalSandbox). A remote fs provider is the
 * untrusted-repo follow-up (parallels StubRemoteSandbox) — tracked as task.11.
 */
export function createRunWorkspace({ workingDir, sandbox }: CreateRunWorkspaceOptions): Workspace {
  return new Workspace({
    filesystem: new LocalFilesystem({ basePath: workingDir, contained: true }),
    sandbox,
    // approval off (autonomous pipeline, FR19); read-before-write on for surgical edits
    tools: {
      mastra_workspace_write_file: { enabled: true, requireApproval: false },
      mastra_workspace_edit_file: { enabled: true, requireApproval: false, requireReadBeforeWrite: true },
      mastra_workspace_read_file: { enabled: true, requireApproval: false },
    },
  });
}
```

**`bind-sandbox-step.ts` change** — after `requestContext.set('sandbox', sandbox)` (currently `bind-sandbox-step.ts:47`):
```ts
const workspace = createRunWorkspace({ workingDir, sandbox });
await workspace.init();                 // Workspace lifecycle is init(), NOT start()
requestContext.set('workspace', workspace);
```
Keep the existing clean-halt try/catch contract — a workspace construction failure returns the `{ ok: false, blockingIssues }` variant, never throws past the step (same pattern as the sandbox bind).

> Note: do not add a state field for the workspace — it is request-scoped like the sandbox handle. On resume, `bind-sandbox-step` reconstructs both against the re-materialized clone (the re-materialize gate already runs first).

### Phase 2: FR6 path guard + guarded tool exports

**Files:**
- `src/mastra/tools/develop-story/workspace-path-guard.ts` (+ `.spec.ts`) — pure, type-strip-safe (NO `@mastra/core` import).
- `src/mastra/tools/develop-story/file-edit-tools.ts` (new) — guarded exports.

**`workspace-path-guard.ts` (sketch):**
```ts
import path from 'node:path';

// FR6: source files are writable; the story document is NOT (owned by devRecordTool/storyEditTool).
// Pattern follows isWritableStorySection (develop-output.ts) but inverts: here we deny the story doc.
const STORY_DOC_RE = /(^|\/)story\.\d+\.\d+\.[^/]+\.md$/;          // story.{epic}.{story}.{name}.md
const GATE_OR_QA_RE = /(^|\/)story\.\d+\.\d+\..*\.(gate\.\d+\..*\.yml|qa\.\d+\..*\.md)$/;

export interface PathGuardResult { ok: boolean; reason?: string; }

/** True when relPath is a safe, writable source path inside the clone. */
export function isWritableRepoPath(relPath: string): PathGuardResult {
  const norm = path.posix.normalize(relPath.replaceAll('\\', '/'));
  if (norm.startsWith('..') || path.posix.isAbsolute(norm)) {
    return { ok: false, reason: 'path escapes the clone root (FR21/NFR9)' };
  }
  if (STORY_DOC_RE.test(norm) || GATE_OR_QA_RE.test(norm)) {
    return { ok: false, reason: 'story document is owned by devRecordTool/storyEditTool (FR6)' };
  }
  return { ok: true };
}
```

**`file-edit-tools.ts` (sketch)** — wrap the native tools so every write validates first. Two viable shapes (pick after the Phase-0 API check):
- **(a) Wrapper tools** that read `workspace` off `requestContext`, run `isWritableRepoPath`, then delegate to `workspace.writeFile` / the native tool's `execute`.
- **(b) Tool-config guard** if `createWorkspaceTools` supports a path-validation hook — preferred if it exists (less surface).

Wrapper sketch (option a):
```ts
import { createTool } from '@mastra/core/tools';
import { z } from 'zod';
import type { Workspace } from '@mastra/core/workspace';
import { isWritableRepoPath } from './workspace-path-guard';

function requireWorkspace(requestContext: unknown): Workspace {
  const ws = (requestContext as any)?.get?.('workspace') as Workspace | undefined;
  if (!ws) throw new Error('file-edit tools: workspace not in requestContext — bind-sandbox-step has not run');
  return ws;
}

export const writeFileTool = createTool({
  id: 'write-repo-file',
  description: 'Create or overwrite a source file in the per-run clone (FR6 guarded; NFR9 — workspace fs, never host child_process). Story docs are NOT writable here.',
  inputSchema: z.object({
    path: z.string().describe('Clone-relative path'),
    content: z.string(),
    overwrite: z.boolean().default(true),
  }),
  outputSchema: z.object({ path: z.string(), bytes: z.number().int() }),
  execute: async ({ path: rel, content, overwrite }, { requestContext }) => {
    const guard = isWritableRepoPath(rel);
    if (!guard.ok) throw new Error(`write rejected: ${guard.reason} (${rel})`);
    const ws = requireWorkspace(requestContext);
    // Workspace has NO writeFile(); resolve the filesystem provider and write through it.
    const fs = await ws.resolveFilesystem({ requestContext });   // or requireFilesystem(...)
    await fs.writeFile(rel, content, { overwrite });             // confirm exact WriteOptions in code
    recordWrite(requestContext, rel);                            // write-log for filesModified reconciliation
    return { path: rel, bytes: Buffer.byteLength(content) };
  },
});
// editFileTool (old→new, requireReadBeforeWrite) + readFileTool follow the same wrapper shape.
//
// Alternative (less custom): import the exported writeFileTool/editFileTool/readFileTool from
// '@mastra/core/workspace' and pre-validate the path in a thin wrapper before delegating to their
// execute(). Either way `requireWorkspace`/`requireFilesystem` are the core-provided resolvers.
```
Record written paths for the loop body — either return them (as above) or expose a small `requestContext`-scoped write log the loop can read.

### Phase 3: Wire agents + verifiable filesModified

**`develop-agent.ts`** (`:107`):
```ts
tools: {
  alwaysLoadContextTool, planFreshnessTool, storyStatusTool, runTestsTool, devRecordTool,
  writeFileTool, editFileTool, readFileTool,   // NEW (guarded)
},
```
Instruction update (`:54` area): replace the vague "write code edits to the sandbox filesystem" with the concrete tool contract: "Use `writeFileTool` to create/overwrite files and `editFileTool` for surgical old→new edits (read first). You may NOT edit the story document through these tools — record progress via `devRecordTool` only." Keep the "NO tracker/commit/push tools" rule.

**`qa-fix-agent.ts`** — add the same three tools; **keep `runCommandTool`** (codemods, `patch`, `git apply`, formatters).

**`develop-loop-body-step.ts`** (`developAgent.generate` at `:288`) — after the agent returns, reconcile `developOut.filesModified` with the recorded write set:
```ts
const recorded = readWriteLog(requestContext);                 // from the wrapper tools
const filesModified = recorded.length ? recorded : developOut.filesModified;
// log a discrepancy if they diverge; prefer `recorded` (deterministic, ADR 0001)
```

### Phase 4: Tests + harness

**`workspace-path-guard.spec.ts`** (node:test, type-strip-safe):
```ts
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isWritableRepoPath } from './workspace-path-guard.ts';

test('allows a source file', () => assert.equal(isWritableRepoPath('src/foo.ts').ok, true));
test('rejects outside the clone', () => assert.equal(isWritableRepoPath('../etc/passwd').ok, false));
test('rejects the story doc (FR6)', () =>
  assert.equal(isWritableRepoPath('docs/.../story.10.3.bounded-develop-loop.md').ok, false));
```

**Binding test** — extend the bind-sandbox spec: after `execute`, assert `requestContext.get('workspace')` is defined and a `writeFile`→`readFile` round-trips inside a temp clone.

**Tool-set specs / harnesses** — update any assertion on `developAgent`/`qaFixAgent` tool sets; extend fixtures that stash `sandbox` to also stash `workspace` (add a shared `withRunContext({ sandbox, workspace })` test helper to avoid duplication).

## Key Patterns and References

- **Tool/helper split + requestContext guard:** `src/mastra/tools/develop-story/story-edit-tool.ts` (tool) + `story-edit.ts` (pure helper); `run-command-tool.ts` (sandbox-off-requestContext guard, throws when absent).
- **FR-restricted write surface:** `develop-output.ts` `isWritableStorySection` — same shape, inverted target.
- **Sandbox seam:** `workspace/develop-story/sandbox.ts` (`createRunSandbox`, `runRepoCommand`, `StubRemoteSandbox` as the provider-agnostic proof — the remote **filesystem** follow-up should mirror this stub).
- **FR21 seam:** `tools/develop-story/repo-root.ts` (`repoRoot(requestContext)`); never `process.cwd()`.
- **Type-strip constraint:** keep the guard helper free of `@mastra/core` imports so its `.spec.ts` runs under `node --experimental-strip-types` (see memory `[[test-runner-strip-types-constraints]]`).
- **ADR 0001:** tools are deterministic; agents reason, steps/tools own side-effects.

## Testing Approach

- Unit: pure guard helper (allow/deny matrix) — fast, no Mastra import.
- Integration: real `Workspace` against an OS temp dir; write→read round-trip; `requireReadBeforeWrite` rejection.
- Harness: one develop iteration yields a real file write and a reconciled `filesModified`; keep it credential/network-free.
- Regression: full `npm test` + the 10 `.harness.ts` files green.
