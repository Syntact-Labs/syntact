import { createTool } from '@mastra/core/tools';
import { z } from 'zod';
import { repoRoot } from './repo-root';
import { ensureBranches } from './branch';

export const branchTool = createTool({
  id: 'ensure-branches',
  description:
    'Ensure the epic branch exists and create/checkout the story branch from it (idempotent, per git-strategy CR5).',
  inputSchema: z.object({
    epicBranch: z.string().describe('feature/epic.{n}.{name} — ensured/created from baseBranch'),
    storyBranch: z
      .string()
      .describe(
        'feature/story.{epic}.{story}.{name} — matches the story filename; created from the epic branch',
      ),
    baseBranch: z
      .string()
      .default('develop')
      .describe(
        'Integration branch the epic branch is cut from (sourced from state; not a hard-coded git-layer literal)',
      ),
  }),
  outputSchema: z.object({
    epicBranch: z.string(),
    storyBranch: z.string(),
    baseBranch: z.string(),
    createdEpicBranch: z.boolean().describe('true if the epic branch was created this run'),
    createdStoryBranch: z.boolean().describe('true if the story branch was created this run'),
  }),
  execute: async ({ epicBranch, storyBranch, baseBranch }, { requestContext }) => {
    if (!requestContext) {
      throw new Error(
        'branchTool: requestContext missing — cannot resolve the per-run clone (FR21)',
      );
    }
    const workingDir = repoRoot(requestContext); // single FR21 seam — never process.cwd()
    // `baseBranch` is typed `string | undefined` here (mastra types execute input from `z.input`,
    // where `.default('develop')` makes the field optional), but zod applies the default during
    // input validation, so a value is always present at runtime. The git layer still reads this
    // resolved value — the only 'develop' literal lives in the schema default above (AC2).
    return ensureBranches({ epicBranch, storyBranch, baseBranch: baseBranch!, workingDir });
  },
});
