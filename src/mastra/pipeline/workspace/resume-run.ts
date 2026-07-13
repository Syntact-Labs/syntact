import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { RequestContext } from '@mastra/core/request-context';
import type { WorkspaceSandbox } from '@mastra/core/workspace';
import { isWorkingTreeReady, reMaterialize } from './re-materialize';
import { createRunSandbox } from './sandbox';
import { cloneRepo } from './provision';
import { resolveGitAuth } from '../tracker/auth/git-auth';
import { resolveSecret } from '../tracker/auth/secret-backend';
import { validateResumeSnapshot, validateColdReclone } from './resume-readiness';
import type { WorkItemPipelineState } from '../state/work-item-extension';

const execFileAsync = promisify(execFile);

/** Host-side git runner injected into the relative-import-free re-materialize helper (mirrors the gate). */
const git = async (args: string[], cwd: string) => {
  const { stdout, stderr } = await execFileAsync('git', args, { cwd });
  return { stdout, stderr };
};

/**
 * Raised when a run cannot be resumed because the persisted snapshot is missing required fields
 * (no `workingDir`/`storyBranch`, or — on the cold path — no repo coordinates / `credentialsRef`).
 * Carries the secret-free `blockingIssues` so the caller (Story 11.3 resume-detector HALT / Epic 13)
 * can surface an operator-facing HALT. The message never contains a token or an authenticated URL (NFR8).
 */
export class ResumeError extends Error {
  readonly blockingIssues: string[];
  constructor(blockingIssues: string[]) {
    // E4 (Story 15.4) — work-item-neutral wording (this entrypoint now resumes both story and task runs).
    // Operator-facing + secret-free (NFR8 unaffected).
    super(`Cannot resume develop run: ${blockingIssues.join('; ')}`);
    this.name = 'ResumeError';
    this.blockingIssues = blockingIssues;
  }
}

/**
 * The minimal slice of the registered `developStoryWorkflow` surface this entrypoint drives. Typed
 * structurally (rather than importing the heavily-generic `Workflow`/`Run`) so the entrypoint stays
 * decoupled from the workflow's full type parameters while still proving — at `tsc` time — that it
 * only ever calls `createRun({ runId })` then `run.resume({ requestContext, resumeData })`.
 * [Source: workflow.d.ts:254-260 (createRun → Promise<Run>), 557-574 (resume accepts requestContext)]
 */
/** The subset of `resume()`'s `outputOptions` a caller may need (e.g. `includeState` to inspect the result). */
export interface ResumeOutputOptions {
  includeState?: boolean;
  includeResumeLabels?: boolean;
}
export interface ResumableRun<TResult = unknown> {
  resume(params: {
    requestContext?: RequestContext;
    resumeData?: unknown;
    outputOptions?: ResumeOutputOptions;
  }): Promise<TResult>;
}
export interface ResumableWorkflow<TResult = unknown> {
  createRun(options: { runId: string }): Promise<ResumableRun<TResult>>;
}

export interface ResumeDevelopStoryRunOptions<TResult = unknown> {
  /** The registered `developStoryWorkflow` (or any workflow exposing the same createRun/resume surface). */
  workflow: ResumableWorkflow<TResult>;
  /** The persisted `runId` of the suspended run to resume. Re-used verbatim to target that run. */
  runId: string;
  /**
   * The snapshot `state` for `runId` (`developStoryStateSchema`). `workingDir`/`storyBranch` must be
   * present; the cold path additionally needs `repoUrl`/`baseBranch`/`repoHost`/`credentialsRef`.
   * `requestContext` is NOT part of the snapshot — it is rebuilt here every resume (NFR8).
   */
  snapshotState: WorkItemPipelineState;
  /** Optional payload forwarded to the suspended step's `resumeSchema` (e.g. an approval decision). */
  resumeData?: unknown;
  /** Optional `resume()` output options forwarded verbatim (e.g. `{ includeState: true }` to inspect the result). */
  outputOptions?: ResumeOutputOptions;
}

/**
 * Deterministic resume entrypoint for `developStoryWorkflow` (Story 11.2, mechanism A / FR12a).
 *
 * On `run.resume()` the `@mastra/core` engine re-enters at the *suspended* step — it does NOT replay
 * the spine, so the step-1 `rematerializeGateStep` does not auto-fire mid-pipeline. This entrypoint
 * is therefore the caller that re-materializes the working tree FIRST and supplies a freshly built
 * `requestContext` (which is ephemeral and never snapshotted) carrying the live `workingDir` /
 * `sandbox` (and, on cold, the resolved `gitCredential`) before handing control back to the engine.
 *
 * - **Warm** (`isWorkingTreeReady` → true): re-attach to the intact tree — a `<2s` no-op, no re-clone
 *   (NFR3). The `LocalSandbox` is a thin handle over `workingDir`, so re-binding is the re-attach.
 * - **Cold** (tree missing/incomplete): reconstruct from `origin` first — credentialed re-clone +
 *   fetch + `checkout storyBranch` + re-provision sandbox (reusing the Epic 6 `reMaterialize`), then
 *   continue (FR12a). The resolved credential goes to `requestContext` ONLY — never `state`, never a
 *   log (NFR8).
 *
 * The warm/cold reconstruction mirrors `rematerialize-gate-step.ts:55-89` exactly; the one difference
 * is that this entrypoint cannot `setState` (it runs before the engine restores state from the
 * snapshot), so it re-affirms nothing in `state` — the resumed step reads `workingDir`/`sandbox` from
 * the supplied `requestContext` via the FR21 seam, and `state.workingDir` is already restored intact.
 *
 * @throws {ResumeError} when the snapshot lacks the fields required to resume (secret-free message).
 */
export async function resumeDevelopStoryRun<TResult = unknown>(
  opts: ResumeDevelopStoryRunOptions<TResult>,
): Promise<TResult> {
  const { workflow, runId, snapshotState, resumeData, outputOptions } = opts;

  const ready = validateResumeSnapshot(snapshotState);
  if (!ready.ok) throw new ResumeError(ready.blockingIssues);

  // Non-null after validateResumeSnapshot — narrow for the type system.
  const workingDir = snapshotState.workingDir!;
  // E4 (Story 15.4) — generic branch read: a task snapshot populates `workItemBranch` (and never
  // `storyBranch`); a story snapshot populates `storyBranch` and (post-15.2) `workItemBranch` too — so
  // `workItemBranch ?? storyBranch` is byte-equivalent for a story and correct for a task. `validateResumeSnapshot`
  // already guaranteed at least one is present.
  const branch = snapshotState.workItemBranch ?? snapshotState.storyBranch!;

  const run = await workflow.createRun({ runId });

  // `requestContext` is ephemeral and per-call — rebuilt every resume, never read from the snapshot.
  const requestContext = new RequestContext();

  let sandbox: WorkspaceSandbox;
  if (await isWorkingTreeReady({ workingDir, storyBranch: branch, git })) {
    // WARM: re-attach to the intact tree (no re-clone — NFR3).
    sandbox = createRunSandbox({ workingDir });
    await sandbox.start?.();
    requestContext.set('workingDir', workingDir);
    requestContext.set('sandbox', sandbox);
  } else {
    // COLD: reconstruct from origin FIRST (FR12a). Validate the extra coordinates the re-clone needs.
    const cold = validateColdReclone(snapshotState);
    if (!cold.ok) throw new ResumeError(cold.blockingIssues);
    const { baseBranch } = snapshotState;
    // validateColdReclone (above) halts when any of these are absent, so they are always defined here.
    const repoUrl = snapshotState.repoUrl!;
    const credentialsRef = snapshotState.credentialsRef!;
    const repoHost = snapshotState.repoHost!;
    const credential = resolveGitAuth({ credentialsRef, repoHost, resolveSecret });
    ({ sandbox } = await reMaterialize({
      repoUrl,
      baseBranch,
      storyBranch: branch,
      workingDir,
      credential,
      cloneRepo,
      git,
      createRunSandbox,
    }));
    requestContext.set('workingDir', workingDir);
    requestContext.set('sandbox', sandbox);
    requestContext.set('gitCredential', credential); // ephemeral — never snapshotted (NFR8)
  }

  return run.resume({ requestContext, resumeData, outputOptions });
}
