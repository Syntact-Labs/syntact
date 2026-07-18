import { z } from 'zod';

/**
 * `pipelineInputSchema` — the work-item-NEUTRAL run input shared by every develop pipeline. It carries
 * only the fields the generic `pipeline/` spine reads (repo URL, credentials, base branch, tracker
 * selectors, opt-in gates); it deliberately omits the work-item ref (`storyRef` / `taskRef`), which each
 * concrete pipeline adds in its own co-located input schema (`pipelines/develop-story/input-schema.ts`,
 * `pipelines/develop-task/input-schema.ts`).
 *
 * task.22: the former `developStoryInputSchema` lived here and leaked `storyRef` into the shared layer.
 * It was relocated to `pipelines/develop-story/input-schema.ts`; this neutral schema is the
 * generic-layer default (`createDevelopPipeline` falls back to it via `??`, and the generic Phase -1/0
 * steps type their `getInitData()` against `PipelineInput`). Field set / defaults / `.describe()` text of
 * the retained fields are byte-identical to the former story schema — behaviour-preserving (CR1).
 */
export const pipelineInputSchema = z.object({
  repoUrl: z
    .string()
    .url()
    .describe('Canonical clone URL of the target repo (e.g. https://github.com/org/name.git).'),
  credentialsRef: z
    .string()
    .describe(
      'Opaque secret reference resolved per-run to git + tracker tokens. Never the secret itself.',
    ),
  baseBranch: z
    .string()
    .default('develop')
    .describe('Integration branch the work-item branch is cut from (git-strategy §2A).'),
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

export type PipelineInput = z.infer<typeof pipelineInputSchema>;
