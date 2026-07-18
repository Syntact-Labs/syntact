import { createStep } from '@mastra/core/workflows';
import { z } from 'zod';
import type { PipelineInput } from '../../state/input-schema';
import { workItemPipelineStateSchema } from '../../state/work-item-extension';
import { workingDirFor } from '../../tools/repo-root';
import { resolveGitAuth } from '../../tracker/auth/git-auth';
import { resolveSecret } from '../../tracker/auth/secret-backend';
import { cloneRepo, assertDocsTree, ProvisionError } from '../provision';

const provisionOutputSchema = z.discriminatedUnion('ok', [
  z.object({ ok: z.literal(true), workingDir: z.string() }),
  z.object({ ok: z.literal(false), blockingIssues: z.array(z.string()) }),
]);

/**
 * Phase -1 clone step. Deterministic — single git invocation, no agent. On clone failure
 * or missing docs/ tree returns a clean blocking outcome; the assembled workflow (Workflow
 * Foundation epic) converts that into a bail()/HALT. No branch/tracker side-effect on error.
 */
export const provisionStep = createStep({
  id: 'provision',
  description:
    'Phase -1: clone repoUrl@baseBranch into a per-runId working dir; assert docs/ tree.',
  // inputData is the prior step's piped output (state-driven step); the run input is read via
  // getInitData(). Keep inputSchema permissive so the piped value validates at runtime.
  inputSchema: z.object({}).passthrough(),
  outputSchema: provisionOutputSchema,
  stateSchema: workItemPipelineStateSchema,
  execute: async ({ getInitData, state, setState, runId, requestContext }) => {
    if (!state?.repoUrl) {
      return {
        ok: false as const,
        blockingIssues: ['Missing repoUrl in state — run parse step first'],
      };
    }
    const workingDir = workingDirFor(runId);
    // Resolve the git credential for a private-repo clone (Story 6.4). `provision` runs BEFORE the
    // dedicated resolve-credentials step, so it resolves its own credential here — credentialsRef from
    // the run input, repoHost parsed into state by parse-repo-url. Mirrors the rematerialize cold path.
    // No credentialsRef ⇒ unauthenticated clone (public repo). A present-but-unresolvable ref is a
    // clean blocking outcome, never a hang (GIT_TERMINAL_PROMPT=0 in the runner backs this up).
    const init = getInitData() as PipelineInput | undefined;
    const credentialsRef = init?.credentialsRef ?? state?.credentialsRef;
    const repoHost = state?.repoHost ?? init?.repoHost ?? 'github';
    let credential: ReturnType<typeof resolveGitAuth> | undefined;
    if (credentialsRef) {
      try {
        credential = resolveGitAuth({ credentialsRef, repoHost, resolveSecret });
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        return { ok: false as const, blockingIssues: [message] };
      }
    }
    console.log(
      `[pipeline:phase-1] provision — cloning ${state.repoUrl} (branch: ${state.baseBranch ?? 'develop'})`,
    );
    try {
      await cloneRepo({
        repoUrl: state.repoUrl,
        baseBranch: state.baseBranch ?? 'develop',
        workingDir,
        credential,
      });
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
