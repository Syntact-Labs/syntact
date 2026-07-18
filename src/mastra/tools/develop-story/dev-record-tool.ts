import path from 'node:path';
import { createTool } from '@mastra/core/tools';
import { z } from 'zod';
import { repoRoot } from '../../pipeline/tools/repo-root.ts';
import {
  applyDevRecord,
  assertWritable,
  STORY_HEADINGS,
  type DevRecordConfig,
  type DocHeadings,
} from './dev-record.ts';
import { normalizeSections } from '../../agents/shared/develop-output.ts';

export const devRecordTool = createTool({
  id: 'write-dev-record',
  description:
    "Write the develop-agent's authorised story-doc updates: tick Tasks/Subtasks checkboxes, " +
    'write Dev Agent Record (Completion Notes / File List / Debug Log References), update Status, ' +
    'and append to Change Log. All writes are guarded by the FR6 restricted write surface — ' +
    'Acceptance Criteria, Dev Notes, and Testing are read-only. Rooted at repoRoot (FR21).',
  inputSchema: z.object({
    storyFile: z.string().describe('Story document path RELATIVE to the clone root (repoRoot)'),
    tasksToTick: z
      .array(z.string())
      .optional()
      .describe('Task text patterns to check off (substring match, case-insensitive)'),
    status: z
      .string()
      .optional()
      .describe(
        'New status body value (e.g. "Ready for Review"). Updates both frontmatter status: and ## Status body.',
      ),
    devAgentRecord: z
      .object({
        completionNotes: z.string().describe('Free-text summary of what the agent accomplished'),
        fileList: z.array(z.string()).describe('All files created/modified/deleted in this run'),
        debugLogRefs: z
          .array(z.string())
          .describe('References to debug log files (empty when none)'),
      })
      .optional()
      .describe('Content to write into the ## Dev Agent Record section'),
    changeLogEntry: z
      .string()
      .optional()
      .describe('Single changelog entry to append to the ## Change Log section'),
  }),
  outputSchema: z.object({
    storyFile: z.string(),
    tasksTickedCount: z.number().int(),
    statusUpdated: z.boolean(),
    devAgentRecordWritten: z.boolean(),
    changeLogAppended: z.boolean(),
  }),
  execute: async (
    { storyFile, tasksToTick, status, devAgentRecord, changeLogEntry },
    { requestContext },
  ) => {
    if (!requestContext) {
      throw new Error(
        'devRecordTool: requestContext missing — cannot resolve the per-run clone (FR21)',
      );
    }

    // FR9(b) (Story 15.4) — resolve the active work item's write surface from the work-item-neutral
    // requestContext keys. A task pipeline's `resolveTaskStep` sets `docWritableSections` (the FR6
    // writable headings) + `docHeadings` (the doc-heading labels); absent ⇒ story defaults, so the
    // develop-story write path is byte-equivalent. The tool itself stays work-item-agnostic (no import
    // of a task concept — layering preserved).
    const rawSections = requestContext.get('docWritableSections') as string[] | undefined;
    const rawHeadings = requestContext.get('docHeadings') as DocHeadings | undefined;
    const headings: DocHeadings = rawHeadings ?? STORY_HEADINGS;
    const config: DevRecordConfig | undefined =
      rawSections || rawHeadings
        ? {
            allowedSections: rawSections ? normalizeSections(rawSections) : undefined,
            headings: rawHeadings ?? STORY_HEADINGS,
          }
        : undefined;

    // Eagerly assert write surface for all requested operations — fail fast before any I/O.
    if (status !== undefined) assertWritable(headings.status, config?.allowedSections);
    if (devAgentRecord !== undefined)
      assertWritable(headings.devAgentRecord, config?.allowedSections);
    if (changeLogEntry !== undefined) assertWritable(headings.changeLog, config?.allowedSections);
    if (tasksToTick?.length) assertWritable(headings.tasks, config?.allowedSections);

    const storyFileAbs = path.join(repoRoot(requestContext), storyFile);

    const result = applyDevRecord({
      storyFileAbs,
      tasksToTick,
      status,
      devAgentRecord,
      changeLogEntry,
      config,
    });

    return {
      storyFile,
      tasksTickedCount: result.tasksTickedCount,
      statusUpdated: result.statusUpdated,
      devAgentRecordWritten: result.devAgentRecordWritten,
      changeLogAppended: result.changeLogAppended,
    };
  },
});
