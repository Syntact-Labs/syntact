import path from 'node:path';
import { createTool } from '@mastra/core/tools';
import { z } from 'zod';
import { repoRoot } from '../../pipeline/tools/repo-root';
import { applyStoryEdits } from './story-edit';

export const storyEditTool = createTool({
  id: 'apply-story-edits',
  description:
    'Apply review fixes to a story doc and (optionally) promote its dual status fields (frontmatter status + body ## Status), rooted at the per-run clone. FR5 restricted write surface — section replacements + status only; NOT a general-purpose editor and holds no tracker/commit side-effects (ADR 0001).',
  inputSchema: z.object({
    // Work-item-neutral param (story OR task) — shared by reviewAgent + reviewTaskAgent via reviewTools.
    // Renamed from `storyFile` (task.44) so the task review agent's arg validates (was the root of the
    // `Error converting tool call input to JSON` at review).
    documentFile: z.string().describe('Work-item document path RELATIVE to the clone root'),
    edits: z
      .array(
        z.object({
          section: z
            .string()
            .describe('Heading text of the section to replace, e.g. "Acceptance Criteria"'),
          replacement: z.string().describe('New body content for that section'),
        }),
      )
      .default([])
      .describe('Targeted section replacements for critical + important fixes'),
    promoteTo: z
      .object({
        frontmatter: z.string().describe('Frontmatter status value, e.g. "ready-for-development"'),
        body: z.string().describe('Body ## Status value, e.g. "Ready for Development"'),
      })
      .optional()
      .describe(
        'Dual status-field promotion — omit to leave status untouched (NO-GO / un-promoted)',
      ),
    frontmatterFields: z
      .record(z.string(), z.string())
      .optional()
      .describe(
        'Acceptance-path frontmatter upserts, e.g. { completed_date: "2026-06-09", updated: "2026-06-09", pr_number: "42" }. Applied after any promoteTo write.',
      ),
  }),
  outputSchema: z.object({
    documentFile: z.string().describe('Echo of the input documentFile (clone-relative)'),
    applied: z.number().int().describe('How many section edits matched and were applied'),
    promoted: z
      .boolean()
      .describe('Whether a status promotion was requested and at least one field rewritten'),
  }),
  execute: async ({ documentFile, edits, promoteTo, frontmatterFields }, { requestContext }) => {
    if (!requestContext) {
      throw new Error(
        'storyEditTool: requestContext missing — cannot resolve the per-run clone (FR21)',
      );
    }
    const documentFileAbs = path.join(repoRoot(requestContext), documentFile); // single FR21 seam — never process.cwd()
    const { applied, promoted } = applyStoryEdits({
      storyFileAbs: documentFileAbs,
      edits,
      promoteTo,
      frontmatterFields,
    });
    return { documentFile, applied, promoted };
  },
});
