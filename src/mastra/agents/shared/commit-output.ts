import { z } from 'zod';

/**
 * Pure, `@mastra/core`-free module for commitAgent Conventional-Commit output.
 *
 * Loads under `node --experimental-strip-types` (project test-runner constraint).
 * Imports only `zod`. The `commitAgent` itself (in `commit-agent.ts`)
 * requires `@mastra/core` and therefore has no `.spec.ts`.
 * [Source: project memory — test-runner-strip-types-constraints; story.9.6.commit-agent.md §Dev Notes]
 */

// ---------------------------------------------------------------------------
// Schema
// ---------------------------------------------------------------------------

export const commitOutputSchema = z.object({
  commitMessage: z.string().describe('Full formatted Conventional-Commit message'),
  type: z
    .enum(['feat', 'fix', 'docs', 'style', 'refactor', 'perf', 'test', 'chore', 'ci', 'build'])
    .describe('Conventional-Commit type'),
  scope: z.string().describe('Functional area or story.{epic}.{story}'),
  description: z.string().max(72).describe('Short imperative summary, ≤72 chars'),
  body: z.string().nullable().describe('Optional expanded body; null if one-liner suffices'),
});

export type CommitOutput = z.infer<typeof commitOutputSchema>;

// ---------------------------------------------------------------------------
// Validation
// ---------------------------------------------------------------------------

const CONVENTIONAL_COMMIT_RE =
  /^(feat|fix|docs|style|refactor|perf|test|chore|ci|build)\([^)]+\): .{1,72}$/;

/**
 * Returns `true` if the subject line (first line of `message`) matches the
 * Conventional-Commit format: `<type>(<scope>): <description>` with
 * description ≤ 72 characters.
 * [Source: docs/development/git-strategy.md §Commit Message Convention; prd CR5]
 */
export function validateConventionalCommit(message: string): boolean {
  const subject = message.split('\n')[0];
  return CONVENTIONAL_COMMIT_RE.test(subject);
}
