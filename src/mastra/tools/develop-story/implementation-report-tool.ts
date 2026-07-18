import { createTool } from '@mastra/core/tools';
import { z } from 'zod';
import {
  bootstrapReport,
  appendStageTransition,
  finaliseReport,
  assertReportFinalised,
  nextReportNumber,
} from './implementation-report';

/**
 * Thin `createTool` wrapper over the deterministic implementation-report helpers (mirrors
 * `commit-push-tool.ts` over `commit.ts`) — present for Studio/agent visibility only. The workflow
 * steps call the extracted helpers DIRECTLY (the v1.38.0 `Tool.execute` type requires a full
 * `ToolExecutionContext` unavailable in workflow-step scope — same seam as commit/create-pr).
 */
export const implementationReportTool = createTool({
  id: 'implementation-report',
  description:
    'Create, incrementally append to, finalise, and assert the audit-trail implementation report ' +
    '(deterministic; FR11 commit / R3-23 completion gate).',
  inputSchema: z.object({
    action: z
      .enum(['bootstrap', 'append', 'finalise', 'assert'])
      .describe('Which report operation to perform.'),
    reportPath: z
      .string()
      .optional()
      .describe('Absolute report path (append / finalise / assert).'),
    storyDirAbs: z
      .string()
      .optional()
      .describe('Story directory (bootstrap) — where the report is written.'),
    epicId: z.string().optional().describe('Epic id segment (bootstrap).'),
    storyId: z.string().optional().describe('Story id segment (bootstrap).'),
    reportNumber: z
      .number()
      .int()
      .optional()
      .describe('Report number {N} (bootstrap); defaults to 1.'),
    startedAt: z.string().optional().describe('ISO start timestamp (bootstrap).'),
    stage: z
      .string()
      .optional()
      .describe('Stage label whose Pipeline-Progress row to flip (append).'),
    decisions: z.array(z.string()).optional().describe('Decision lines to append (append).'),
    issues: z.array(z.string()).optional().describe('Issue lines to append (append).'),
    progressNote: z.string().optional().describe('Notes-column text for the stage row (append).'),
    historyRow: z.string().optional().describe('QA Cycle History row to append (append).'),
    finalStatus: z
      .enum(['Completed', 'Accepted', 'Failed', 'Halted', 'Aborted'])
      .optional()
      .describe('Terminal final status (finalise).'),
    finishedAt: z.string().optional().describe('ISO finished timestamp (finalise).'),
    reportText: z.string().optional().describe('Raw report text to check (assert).'),
  }),
  outputSchema: z.object({
    reportPath: z.string().optional().describe('Path returned by bootstrap.'),
    nextReportNumber: z
      .number()
      .int()
      .optional()
      .describe('Next free report number (bootstrap helper).'),
    blockingIssues: z
      .array(z.string())
      .optional()
      .describe('Non-empty when the report is unfinalised (assert).'),
    ok: z.boolean().describe('True when the action completed without a blocking outcome.'),
  }),
  execute: async ({
    action,
    reportPath,
    storyDirAbs,
    epicId,
    storyId,
    reportNumber,
    startedAt,
    stage,
    decisions,
    issues,
    progressNote,
    historyRow,
    finalStatus,
    finishedAt,
    reportText,
  }) => {
    switch (action) {
      case 'bootstrap': {
        if (!storyDirAbs || !epicId || !storyId || !startedAt) {
          throw new Error(
            'implementation-report bootstrap: storyDirAbs, epicId, storyId and startedAt are required',
          );
        }
        const num = reportNumber ?? nextReportNumber(storyDirAbs);
        const path = bootstrapReport({
          storyDirAbs,
          epicId,
          storyId,
          reportNumber: num,
          startedAt,
        });
        return { reportPath: path, nextReportNumber: num, ok: true };
      }
      case 'append': {
        if (!reportPath || !stage) {
          throw new Error('implementation-report append: reportPath and stage are required');
        }
        appendStageTransition({ reportPath, stage, decisions, issues, progressNote, historyRow });
        return { reportPath, ok: true };
      }
      case 'finalise': {
        if (!reportPath || !finalStatus || !finishedAt) {
          throw new Error(
            'implementation-report finalise: reportPath, finalStatus and finishedAt are required',
          );
        }
        finaliseReport({ reportPath, finalStatus, finishedAt });
        return { reportPath, ok: true };
      }
      case 'assert': {
        const text = reportText ?? (reportPath ? undefined : '');
        const subject = text ?? '';
        const blockingIssues = assertReportFinalised(subject);
        return { blockingIssues, ok: blockingIssues.length === 0 };
      }
    }
  },
});
