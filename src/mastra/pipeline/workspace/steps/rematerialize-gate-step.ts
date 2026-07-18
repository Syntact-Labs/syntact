import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { createStep } from '@mastra/core/workflows';
import { z } from 'zod';
import { workItemPipelineStateSchema } from '../../state/work-item-extension';
import { isWorkingTreeReady, reMaterialize } from '../re-materialize';
import { cloneRepo } from '../provision'; // Story 6.2
import { createRunSandbox } from '../sandbox'; // Story 6.3
import { resolveGitAuth } from '../../tracker/auth/git-auth'; // Story 6.4
import { resolveSecret } from '../../tracker/auth/secret-backend'; // Story 6.4

const execFileAsync = promisify(execFile);

/** Host-side git runner injected into the relative-import-free re-materialize helper. */
const git = async (args: string[], cwd: string) => {
  const { stdout, stderr } = await execFileAsync('git', args, { cwd });
  return { stdout, stderr };
};

const rematerializeGateOutputSchema = z.discriminatedUnion('ok', [
  z.object({ ok: z.literal(true), reMaterialized: z.boolean() }),
  z.object({ ok: z.literal(false), blockingIssues: z.array(z.string()) }),
]);

/**
 * Deterministic re-materialize-on-resume gate (FR12a). Runs on resume, BEFORE the resume-detector
 * (FR13, Story 11.3), so artifact re-verification always runs against a present clone.
 *
 * - **Warm path** (intact tree, story branch checked out): a fast no-op (<2s, NFR3) — restores the
 *   live `workingDir` / `sandbox` handles to `requestContext`, no re-clone.
 * - **Cold path** (missing/incomplete tree): re-runs Phase -1 — credentialed re-clone + `git fetch`
 *   + `git checkout storyBranch` + re-provision sandbox — then re-affirms state.
 * - **Branch absent on origin** (or any re-clone/re-provision failure): returns the clean blocking
 *   variant (`{ ok: false, blockingIssues }`) for the assembled workflow to convert into a HALT
 *   (R3-14). Caught BROADLY (not cross-module `instanceof`) because re-materialize.ts is kept
 *   relative-import-free; its messages are secret-free by contract (NFR8).
 *
 * NFR8: the resolved git credential goes to `requestContext` only — never `setState`, never a log.
 */
export const rematerializeGateStep = createStep({
  id: 'rematerialize-gate',
  description:
    'Re-materialize the per-run working tree from origin on resume (FR12a), before the resume-detector.',
  inputSchema: z.object({}).passthrough(),
  outputSchema: rematerializeGateOutputSchema,
  stateSchema: workItemPipelineStateSchema,
  execute: async ({ state, setState, requestContext }) => {
    const { workingDir, storyBranch, repoUrl, baseBranch, repoHost, credentialsRef } = state ?? {};
    if (!workingDir || !storyBranch) {
      return {
        ok: false as const,
        blockingIssues: ['Missing workingDir or storyBranch in state — cannot re-materialize.'],
      };
    }
    try {
      if (await isWorkingTreeReady({ workingDir, storyBranch, git })) {
        // Warm: restore the live handles. A LocalSandbox is a thin handle over a directory, so
        // re-binding to the same workingDir is the in-process re-attach (no re-clone — NFR3).
        requestContext.set('workingDir', workingDir);
        const sandbox = createRunSandbox({ workingDir });
        await sandbox.start?.();
        requestContext.set('sandbox', sandbox);
        return { ok: true as const, reMaterialized: false };
      }
      // Cold: the re-clone needs the repo coordinates + auth reference. These are required state
      // fields, but guard defensively (state may be partial on an early resume) and narrow types.
      if (!repoUrl || !baseBranch || !repoHost || !credentialsRef) {
        return {
          ok: false as const,
          blockingIssues: [
            'Missing repoUrl/baseBranch/repoHost/credentialsRef in state — cannot re-clone.',
          ],
        };
      }
      // Resolve auth per-run (6.4), reconstruct the tree (6.2), re-provision the sandbox (6.3).
      const credential = resolveGitAuth({ credentialsRef, repoHost, resolveSecret });
      const { sandbox } = await reMaterialize({
        repoUrl,
        baseBranch,
        storyBranch,
        workingDir,
        credential,
        cloneRepo,
        git,
        createRunSandbox,
      });
      await setState({ ...state, provisioned: true, sandboxId: sandbox.id });
      requestContext.set('workingDir', workingDir);
      requestContext.set('sandbox', sandbox);
      requestContext.set('gitCredential', credential); // ephemeral — never snapshotted (NFR8)
      return { ok: true as const, reMaterialized: true };
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      return { ok: false as const, blockingIssues: [message] };
    }
  },
});
