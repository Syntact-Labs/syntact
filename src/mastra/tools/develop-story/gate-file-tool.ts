import path from 'node:path';
import { createTool } from '@mastra/core/tools';
import { z } from 'zod';
import { repoRoot } from '../../pipeline/tools/repo-root';
import { writeGateFile } from './gate-file';
import { qaGateSchema } from '../../agents/shared/qa-gate-output';

/**
 * Persist a QA gate object to the canonical co-located gate path in the per-run clone.
 *
 * DETERMINISTIC CALLER-SIDE tool (ADR 0001) — this is NOT wired into `qaStoryAgent` (the agent is a pure
 * reasoning node that returns the gate object but writes nothing). It is the optional tool-shaped surface
 * for the Epic 10 deterministic persistence step; that step may equally call the pure `writeGateFile`
 * helper directly. Resolves the next gate number from existing artifacts, rooted at
 * `repoRoot(requestContext)` (the single FR21 seam — never `process.cwd()`). Write surface is the gate
 * artifact ONLY. [Source: story.9.3 §Task 2; adr.0001]
 */
export const gateFileTool = createTool({
  id: 'write-qa-gate',
  description:
    'Persist a QA gate object to the canonical co-located story.{epic}.{story}.gate.{num}.{name}.yml path in the per-run clone. Resolves the next gate number from existing artifacts. Restricted to the gate artifact — never edits story content.',
  inputSchema: z.object({
    epic: z.string().describe('Epic number segment, e.g. "9"'),
    story: z.string().describe('Story number segment, e.g. "3"'),
    storyDir: z.string().describe('Story directory path RELATIVE to the clone root'),
    name: z.string().describe('Descriptive slug for the gate file'),
    gate: qaGateSchema,
  }),
  outputSchema: z.object({
    gateFile: z.string().describe('Clone-relative path the gate was persisted to'),
    num: z.number().int().describe('Resolved gate number'),
  }),
  execute: async ({ epic, story, storyDir, name, gate }, { requestContext }) => {
    if (!requestContext) {
      throw new Error(
        'gateFileTool: requestContext missing — cannot resolve the per-run clone (FR21)',
      );
    }
    const storyDirAbs = path.join(repoRoot(requestContext), storyDir); // single FR21 seam — never process.cwd()
    const { gateFile, num } = writeGateFile({ storyDirAbs, epic, story, name, gate });
    return { gateFile: path.join(storyDir, gateFile), num };
  },
});
