import { LocalFilesystem, Workspace } from '@mastra/core/workspace';
import type { WorkspaceFilesystem, WorkspaceSandbox } from '@mastra/core/workspace';

import { StubRemoteFilesystem } from './remote-filesystem.ts';

export interface CreateRunWorkspaceOptions {
  /** Absolute per-run clone root (FR21 / state.workingDir). */
  workingDir: string;
  /** The live per-run sandbox handle bound by bind-sandbox-step (createRunSandbox). */
  sandbox: WorkspaceSandbox;
}

/**
 * Select the per-run filesystem provider **coherently with the bound sandbox** (task.11 / NFR9).
 *
 * One knob — `SYNTACT_SANDBOX_PROVIDER` — flows through `sandbox.provider`, so the sandbox and the
 * filesystem can never disagree (no remote-sandbox + host-fs combination). There is intentionally no
 * separate `SYNTACT_FILESYSTEM_PROVIDER`.
 *
 * - `'local'` → `LocalFilesystem` rooted at the clone (the trusted-local default, byte-identical to
 *   before this seam existed; `contained: true` gives native path-traversal/symlink-escape protection).
 * - any non-local provider → `StubRemoteFilesystem`, which routes every file op through the sandbox
 *   (`executeCommand` for reads/metadata, `processes.spawn` + stdin for content writes) so source edits
 *   never touch the host process.
 */
function createRunFilesystem(workingDir: string, sandbox: WorkspaceSandbox): WorkspaceFilesystem {
  return sandbox.provider === 'local'
    ? new LocalFilesystem({ basePath: workingDir, contained: true })
    : new StubRemoteFilesystem(sandbox);
}

/**
 * Per-run `Workspace` for the develop-story / develop-task pipelines (Task 2; filesystem seam task.11).
 *
 * Combines a per-run filesystem (selected coherently with the bound sandbox) with the bound per-run
 * sandbox, giving the develop / qa-fix agents a real file-edit surface (via the FR6-guarded file-edit
 * tools) that resolves the correct working dir per request. Replaces the earlier static
 * `createDevelopStoryWorkspace()` (which was unused and paired a fresh `LocalSandbox` rather than the
 * per-run handle).
 *
 * - Tool config: approval off (autonomous pipeline, FR19); read-before-write on for surgical edits —
 *   identical across both providers.
 * - **NFR9 (seam closed):** the filesystem is now provider-pluggable. The `local` default keeps the
 *   host-process `LocalFilesystem` (matches `LocalSandbox`); any non-local sandbox selects
 *   `StubRemoteFilesystem`, which routes file ops through the sandbox so untrusted-repo edits never
 *   land on the Mastra host fs. A **real** remote backend (E2B/Modal/Daytona/Blaxel, or the sandbox's
 *   native fs) drops in when a real remote *sandbox* provider is wired — the same deferral
 *   `StubRemoteSandbox` applied to the execution seam. No remote SDK dependency is added here.
 *
 * The returned workspace must be `init()`-ed and stashed on `requestContext` under `'workspace'`
 * by the caller (bind-sandbox-step), parallel to the sandbox handle.
 */
export function createRunWorkspace({ workingDir, sandbox }: CreateRunWorkspaceOptions): Workspace {
  return new Workspace({
    filesystem: createRunFilesystem(workingDir, sandbox),
    sandbox,
    // Task 28 — per-run repo skill discovery. `.agents/skills` is the agent-neutral convention path
    // (see docs/development/dogfood-test-repo.md); it is resolved by the workspace filesystem rooted at
    // workingDir, so it works for both `local` (LocalFilesystem) and `remote-stub` (routes through the
    // sandbox) with no cwd dependency. An absent dir yields an empty `skills.list()` — never an error.
    // The hand-rolled skillTool / skillReadTool resolve `workspace.skills` off requestContext (the
    // workspace is never assigned to an Agent, so Mastra's auto-injection does not apply here).
    skills: ['.agents/skills'],
    tools: {
      mastra_workspace_write_file: { enabled: true, requireApproval: false },
      mastra_workspace_edit_file: {
        enabled: true,
        requireApproval: false,
        requireReadBeforeWrite: true,
      },
      mastra_workspace_read_file: { enabled: true, requireApproval: false },
    },
  });
}
