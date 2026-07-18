import { z } from 'zod';

/**
 * Develop-story run input — the `storyRef`-shaped run input for the develop-STORY pipeline. Relocated
 * from the generic `pipeline/state/input-schema.ts` (task.22) so the shared layer holds only the
 * work-item-neutral `pipelineInputSchema`; this file is the story sibling of
 * `pipelines/develop-task/input-schema.ts` (`taskRef`-shaped). Supplied to `createDevelopPipeline` via
 * the `inputSchema?` descriptor seam (Story 15.1) on `storyDescriptor`. Zod-only so it loads under
 * `node --experimental-strip-types`. Field set / defaults / `.describe()` text are byte-identical to the
 * former generic `developStoryInputSchema` (behaviour-preserving move).
 * [Source: task.22 §4; pipeline/state/input-schema.ts; story.14.4 / 15.1 seam]
 */
export const developStoryInputSchema = z.object({
  repoUrl: z
    .string()
    .url()
    .describe('Canonical clone URL of the target repo (e.g. https://github.com/org/name.git).'),
  storyRef: z
    .string()
    .describe(
      'Story reference (path / dir / bare filename / GH issue / Jira key), relative to the clone.',
    ),
  credentialsRef: z
    .string()
    .describe(
      'Opaque secret reference resolved per-run to git + tracker tokens. Never the secret itself.',
    ),
  baseBranch: z
    .string()
    .default('develop')
    .describe('Integration branch epic branches are cut from (git-strategy §2A).'),
  jiraBaseUrl: z
    .string()
    .url()
    .optional()
    .describe('Per-run Jira base URL; its presence selects Jira as the tracker.'),
  trackerOverride: z
    .enum(['github', 'jira', 'bitbucket'])
    .optional()
    .describe('Explicit tracker; otherwise auto-detected.'),
  repoHost: z
    .enum(['github', 'bitbucket'])
    .optional()
    .describe('Host-type override for enterprise/self-hosted hosts the parser cannot infer.'),
  approvalGates: z
    .array(z.enum(['review-clarifications', 'qa-clarifications', 'pre-finalise', 'on-halt']))
    .default([])
    .describe('Opt-in supervised-execution gates. Empty ⇒ fully autonomous.'),
  codeReviewBlocking: z
    .boolean()
    .default(true)
    .describe(
      'Run-level default for the diff code-review gate. true ⇒ high-confidence correctness bugs block by default; per-doc `code_review_blocking: false` always overrides.',
    ),
  qaEarlyAccept: z
    .boolean()
    .default(true)
    .describe(
      'Run-level default for QA-loop early-accept (task.98). true ⇒ a PASS gate whose residual issues are all severity:low exits the loop as accepted; per-doc `qa_early_accept: false` always overrides to restore strict PASS+zero-issue exit.',
    ),
  skillTrust: z
    .enum(['trusted', 'untrusted'])
    .default('untrusted')
    .describe(
      "Per-run trust tier for target-repo Agent-Skills (`.agents/skills/`). 'untrusted' (default, " +
        'fail-closed) ⇒ repo skills are NOT loaded into the privileged develop/qa-fix/qa-task agents ' +
        "(host baseline skills only); 'trusted' (self-owned / dogfood repos) ⇒ repo skills are offered, " +
        'with bodies wrapped in per-run boundary tokens. [task.77]',
    ),
});

export type DevelopStoryInput = z.infer<typeof developStoryInputSchema>;
