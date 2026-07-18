import path from 'node:path';
import { createTool } from '@mastra/core/tools';
import { z } from 'zod';
import { repoRoot } from '../../pipeline/tools/repo-root';
import { qaCycleCount } from './qa-cycle';

export const qaCycleTool = createTool({
  id: 'count-qa-cycles',
  description:
    "Reconstruct the QA cycle count from a story's .qa.{num}/.gate.{num} CR6 artifacts in the per-run clone, for the bounded QA loop / skip gate.",
  inputSchema: z.object({
    epic: z.string().describe('Epic number segment, e.g. "7" (stories only; pass "" for a task)'),
    story: z
      .string()
      .describe('Story number segment, e.g. "4" — for a task this carries the task id, e.g. "61"'),
    storyDir: z.string().describe('Story/task directory path RELATIVE to the clone root'),
    kind: z
      .enum(['story', 'task'])
      .optional()
      .describe(
        'Work-item kind (task.61 F3). Pass "task" for a task run so task.{id}.gate.* artifacts are matched; defaults to story when epic is set, task otherwise.',
      ),
  }),
  outputSchema: z.object({
    storyDir: z.string().describe('Echo of the input storyDir (clone-relative)'),
    cycleCount: z.number().int().describe('Highest {num} across qa/gate artifacts; 0 when none'),
    qaLatest: z.number().int().nullable().describe('Highest qa {num}, or null when none'),
    qaCount: z.number().int().describe('Number of qa.{num}.md artifacts present'),
    gateLatest: z.number().int().nullable().describe('Highest gate {num}, or null when none'),
    gateCount: z.number().int().describe('Number of gate.{num}.yml artifacts present'),
  }),
  execute: async ({ epic, story, storyDir, kind }, { requestContext }) => {
    if (!requestContext) {
      throw new Error(
        'qaCycleTool: requestContext missing — cannot resolve the per-run clone (FR21)',
      );
    }
    const storyDirAbs = path.join(repoRoot(requestContext), storyDir); // single FR21 seam — never process.cwd()
    const r = qaCycleCount({ storyDirAbs, epic, story, kind });
    return { storyDir, ...r };
  },
});
