import { z } from 'zod';

/**
 * Develop-task run input — identical to `developStoryInputSchema` (`pipeline/state/input-schema.ts`)
 * except `storyRef` → `taskRef` and the `baseBranch` describe (a task forks from AND PR-targets the
 * base branch, with no parent epic). This story DEFINES it (co-located with its first consumer, the
 * resolve step); Story 15.4 SUPPLIES it on the task descriptor via the `inputSchema?` seam opened in
 * Story 15.1. Zod-only so it loads under `node --experimental-strip-types`.
 * [Source: pipeline/state/input-schema.ts:3-39; story.15.1 forward note; story.15.2 §AC3]
 */
export const developTaskInputSchema = z.object({
  repoUrl: z
    .string()
    .url()
    .describe('Canonical clone URL of the target repo (e.g. https://github.com/org/name.git).'),
  taskRef: z
    .string()
    .describe(
      'Task reference (path / dir / bare filename / bare id / GH issue / Jira key), relative to the clone.',
    ),
  credentialsRef: z
    .string()
    .describe(
      'Opaque secret reference resolved per-run to git + tracker tokens. Never the secret itself.',
    ),
  baseBranch: z
    .string()
    .default('develop')
    .describe('Branch the task branch forks from AND the PR targets (no parent epic).'),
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

export type DevelopTaskInput = z.infer<typeof developTaskInputSchema>;
