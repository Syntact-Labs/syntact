import { createStep } from '@mastra/core/workflows';
import { z } from 'zod';
import { resolveRunBudget } from '../../agents/usage-accounting';
import type { PipelineInput } from '../../state/input-schema';
import { workItemPipelineStateSchema } from '../../state/work-item-extension';
import { parseRepoUrl, RepoUrlParseError } from '../../tools/repo-url';

const parseRepoUrlOutputSchema = z.discriminatedUnion('ok', [
  z.object({
    ok: z.literal(true),
    repo: z.object({
      repoHost: z.enum(['github', 'bitbucket']),
      repoOwner: z.string(),
      repoName: z.string(),
    }),
  }),
  z.object({
    ok: z.literal(false),
    blockingIssues: z.array(z.string()),
  }),
]);

/**
 * Phase -1 (parse) seam. Deterministic — no agent, no IO. Story 6.2 extends this
 * step with clone + sandbox binding. On a parse failure it returns a clean blocking
 * outcome; the assembled workflow (Workflow Foundation epic) converts that into a bail()/HALT.
 */
export const parseRepoUrlStep = createStep({
  id: 'parse-repo-url',
  description: 'Parse repoUrl into host/owner/name and write repo fields to state.',
  // State-driven step: it is NOT first in the spine, so its piped `inputData` is the PRIOR step's
  // output, not the run input. Read the run input via `getInitData()` and keep `inputSchema`
  // permissive so the piped value validates (matches rematerialize-gate / detect-lite-mode).
  inputSchema: z.object({}).passthrough(),
  outputSchema: parseRepoUrlOutputSchema,
  stateSchema: workItemPipelineStateSchema,
  execute: async ({ getInitData, state, setState }) => {
    const init = getInitData() as PipelineInput | undefined;
    if (!init?.repoUrl) {
      return { ok: false as const, blockingIssues: ['Missing repoUrl in run input'] };
    }
    try {
      const info = parseRepoUrl(init.repoUrl, { repoHost: init.repoHost });
      await setState({
        ...state,
        repoUrl: init.repoUrl,
        repoHost: info.repoHost,
        repoOwner: info.repoOwner,
        repoName: info.repoName,
        baseBranch: init.baseBranch ?? 'develop',
        approvalGates: init.approvalGates ?? [], // Story 13.1 — echo opt-in gates into state (FR24)
        codeReviewBlocking: init.codeReviewBlocking ?? true, // task.50 — run-level code-review gate default (blocking)
        qaEarlyAccept: init.qaEarlyAccept ?? true, // task.98 — run-level QA-loop early-accept default (enabled)
        // task.105 — capture the in-spine run budget ONCE at run start from env (PIPELINE_MAX_TOKENS /
        // PIPELINE_MAX_DURATION_MS). Ships unset ⇒ {} (inert); durable in state so it survives suspend/resume.
        runBudget: resolveRunBudget(process.env),
        skillTrust: init.skillTrust ?? 'untrusted', // task.77 — echo per-run skill trust tier into state (fail-closed)
      });
      return { ok: true as const, repo: info };
    } catch (err) {
      if (err instanceof RepoUrlParseError) {
        return { ok: false as const, blockingIssues: [err.message] };
      }
      throw err;
    }
  },
});
