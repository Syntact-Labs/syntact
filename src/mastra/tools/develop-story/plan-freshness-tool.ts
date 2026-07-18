import path from 'node:path';
import { createTool } from '@mastra/core/tools';
import { z } from 'zod';
import { repoRoot } from '../../pipeline/tools/repo-root';
import { comparePlanFreshness } from './plan-freshness';

export const planFreshnessTool = createTool({
  id: 'check-plan-freshness',
  description:
    "Compare a story's plan vs story mtime (plan older ⇒ stale, FR6), rooted at the per-run clone. Pure comparator — reports isStale only; the retry + proceed-with-latest fallback (R3-22) is the develop-stage gate's job.",
  inputSchema: z.object({
    epic: z.string().describe('Epic number segment, e.g. "7"'),
    story: z.string().describe('Story number segment, e.g. "4"'),
    storyFile: z.string().describe('Story document path RELATIVE to the clone root'),
  }),
  outputSchema: z.object({
    storyFile: z.string().describe('Echo of the input storyFile (clone-relative)'),
    planFile: z.string().nullable().describe('Discovered plan basename, or null when none present'),
    planExists: z.boolean().describe('Whether a co-located plan file was found'),
    planMtimeMs: z.number().nullable().describe('Plan file mtime in ms, or null when no plan'),
    storyMtimeMs: z.number().describe('Story file mtime in ms'),
    isStale: z.boolean().describe('planExists && plan older than story; false when no plan'),
  }),
  execute: async ({ epic, story, storyFile }, { requestContext }) => {
    if (!requestContext) {
      throw new Error(
        'planFreshnessTool: requestContext missing — cannot resolve the per-run clone (FR21)',
      );
    }
    const storyFileAbs = path.join(repoRoot(requestContext), storyFile); // single FR21 seam — never process.cwd()
    const storyDirAbs = path.dirname(storyFileAbs);
    const r = comparePlanFreshness({ storyDirAbs, storyFileAbs, epic, story });
    return { storyFile, ...r };
  },
});
