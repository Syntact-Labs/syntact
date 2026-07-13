import path from 'node:path';
import { createTool } from '@mastra/core/tools';
import { z } from 'zod';
import { repoRoot } from '../../pipeline/tools/repo-root';
import { verifyArtifacts } from './artifacts';

const artifactSignalSchema = z.object({
  exists: z.boolean().describe('true when at least one artifact of this type was found'),
  count: z.number().int().describe('how many {num} instances matched'),
  latestNum: z.number().int().nullable().describe('highest matched {num}, or null when none'),
  files: z.array(z.string()).describe('matched basenames'),
});

export const artifactVerificationTool = createTool({
  id: 'verify-story-artifacts',
  description:
    "Assert the existence of a story's pipeline artifacts (review/qa/gate/dod/bug) by the CR6 canonical naming pattern, rooted at the per-run clone, for the skip/resume gates.",
  inputSchema: z.object({
    epic: z.string().describe('Epic number segment, e.g. "7"'),
    story: z.string().describe('Story number segment, e.g. "3"'),
    storyDir: z
      .string()
      .describe('Story directory path RELATIVE to the clone root (where artifacts co-locate)'),
  }),
  outputSchema: z.object({
    storyDir: z.string().describe('Echo of the input storyDir (clone-relative)'),
    artifacts: z.object({
      review: artifactSignalSchema,
      qa: artifactSignalSchema,
      gate: artifactSignalSchema,
      dod: artifactSignalSchema,
      bug: artifactSignalSchema,
    }),
  }),
  execute: async ({ epic, story, storyDir }, { requestContext }) => {
    if (!requestContext) {
      throw new Error(
        'artifactVerificationTool: requestContext missing — cannot resolve the per-run clone (FR21)',
      );
    }
    const storyDirAbs = path.join(repoRoot(requestContext), storyDir); // single FR21 seam — never process.cwd()
    const artifacts = verifyArtifacts({ storyDirAbs, epic, story });
    return { storyDir, artifacts };
  },
});
