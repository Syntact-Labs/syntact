import path from 'node:path';
import { createTool } from '@mastra/core/tools';
import { z } from 'zod';
import { repoRoot } from '../../pipeline/tools/repo-root';
import { readStoryStatus } from './story-status';

export const storyStatusTool = createTool({
  id: 'read-story-status',
  description:
    "Read a story document's status from YAML frontmatter (with ## Status body fallback), rooted at the per-run clone, for the skip gate.",
  inputSchema: z.object({
    // Work-item-neutral param (story OR task) — shared by reviewAgent + reviewTaskAgent via reviewTools.
    // Renamed from `storyFile` (task.44): the story-named schema rejected the task agent's arg, surfacing
    // as `Error converting tool call input to JSON` on every task review.
    documentFile: z.string().describe('Work-item document path RELATIVE to the clone root'),
  }),
  outputSchema: z.object({
    documentFile: z.string().describe('Echo of the input documentFile (clone-relative)'),
    status: z
      .string()
      .nullable()
      .describe(
        'Verbatim status string, or null when neither frontmatter nor a ## Status body section is present',
      ),
    source: z.enum(['frontmatter', 'body', 'none']).describe('Where the status was resolved from'),
  }),
  execute: async ({ documentFile }, { requestContext }) => {
    if (!requestContext) {
      throw new Error(
        'storyStatusTool: requestContext missing — cannot resolve the per-run clone (FR21)',
      );
    }
    const documentFileAbs = path.join(repoRoot(requestContext), documentFile); // single FR21 seam — never process.cwd()
    const { status, source } = readStoryStatus({ storyFileAbs: documentFileAbs });
    return { documentFile, status, source };
  },
});
