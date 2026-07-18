import { createTool } from '@mastra/core/tools';
import { z } from 'zod';
import { repoRoot } from './repo-root';
import {
  buildCommitMessage,
  stageChanges,
  commitAndPush,
  reportOutOfScopeUntracked,
} from './commit';
import type { GitCredential } from '../tracker/auth/git-auth';

export const commitPushTool = createTool({
  id: 'commit-and-push',
  description:
    'Stage intended changes (excluding the in-progress implementation report), commit as a Conventional Commit, and push to origin using the per-run resolved credential (CR5).',
  inputSchema: z.object({
    type: z
      .string()
      .describe('Conventional Commit type — feat|fix|docs|style|refactor|perf|test|chore|ci|build'),
    scope: z.string().optional().describe('Optional commit scope (module or story id)'),
    description: z
      .string()
      .describe('Imperative, lower-case commit description (the text after the colon)'),
    branch: z.string().describe('Branch to push (typically the story branch from Story 7.1)'),
    reportPath: z
      .string()
      .optional()
      .describe(
        'Implementation report to exclude from staging; defaults to the *.implementation.*.md glob',
      ),
    stageScope: z
      .array(z.string())
      .optional()
      .describe(
        'Allowlist of clone-relative paths to stage; when set, stage `git add -u` + these paths and never `git add -A` (task.18). Distinct from `scope`, which is the Conventional Commit message scope.',
      ),
    dryRun: z
      .boolean()
      .default(false)
      .describe('When true, stage + commit + validate but skip the network push'),
  }),
  outputSchema: z.object({
    commitHash: z.string().describe('git rev-parse HEAD after the commit'),
    message: z.string().describe('The validated Conventional-Commit message that was committed'),
    branch: z.string(),
    pushed: z.boolean().describe('false when dryRun skipped the push'),
  }),
  execute: async (
    { type, scope, description, branch, reportPath, stageScope, dryRun },
    { requestContext },
  ) => {
    if (!requestContext) {
      throw new Error(
        'commitPushTool: requestContext missing — cannot resolve the per-run clone (FR21)',
      );
    }
    const workingDir = repoRoot(requestContext); // single FR21 seam — never process.cwd()
    // Credential is READ from the request context (set by the provisioning / re-materialize gate);
    // this tool never re-resolves the secret (NFR8).
    const credential = requestContext.get('gitCredential') as GitCredential | undefined;
    const message = buildCommitMessage({ type, scope, description });
    // task.18 — forward the OPTIONAL staging allowlist (`stageScope`) as `stageChanges({ scope })`.
    // When unset, stageChanges keeps the prior `git add -A` denylist (byte-identical to before).
    await stageChanges({ workingDir, reportPath, scope: stageScope });
    if (stageScope && stageScope.length > 0) {
      await reportOutOfScopeUntracked({ workingDir, scope: stageScope });
    }
    const { commitHash, pushed } = await commitAndPush({
      workingDir,
      message,
      branch,
      credential,
      dryRun,
    });
    return { commitHash, message, branch, pushed };
  },
});
