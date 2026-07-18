import { z } from 'zod';
// Value import carries the `.ts` extension so this pure module resolves under the strip-types test
// runner (`node --experimental-strip-types`) — Node's runtime ESM resolver needs the extension for a
// relative value import, and `tsconfig.allowImportingTsExtensions` keeps `tsc --noEmit` happy. The
// `Clarification` import below is type-only (erased at runtime), so it needs no extension.
import { approvalResumeSchema } from '../approval-decision.ts';
import type { Clarification } from '../../../agents/shared/clarification';

/**
 * Story 13.7 — pure helpers for the review-clarifications gate (FR27).
 *
 * Imports `zod` + the zod-only `approval-decision` + the `Clarification` TYPE only (no `@mastra/core`),
 * so it loads under `node --experimental-strip-types` and gets a co-located `.spec.ts`. Named exports,
 * no default. The review-clarifications gate is a question/answer pause whose resume payload is a
 * documented SUPERSET of the canonical `{ decision, note? }` shape: the operator's per-question answers
 * ride alongside the proceed decision.
 * [Source: story.13.7 AC1/AC2; approval-decision.ts:21 "13.7/13.8 extend, not replace, this"; NFR8]
 */

/**
 * Build the suspend payload from the agent's already-produced `out.clarifications`. Gate context only —
 * NFR8: the payload carries the questions, never a resolved secret/token. [Source: story.13.7 AC1; NFR8]
 */
export function buildReviewClarificationsPayload(
  clarifications: Clarification[],
): Record<string, unknown> {
  return {
    gate: 'review-clarifications',
    questionCount: clarifications.length,
    batches: clarifications,
  };
}

/**
 * Superset of the canonical `{ decision, note? }` resume schema — adds the per-question answers (AC2).
 * The primitive's resume leg `.parse`s with the BASE `approvalResumeSchema` (non-strict — it ignores the
 * extra `answers` key), so it still logs the proceed decision while this gate step separately extracts the
 * answers. [Source: approval-decision.ts:21-26; story.13.7 AC2]
 */
export const reviewClarificationsResumeSchema = approvalResumeSchema.extend({
  answers: z
    .array(z.object({ question: z.string(), answer: z.string() }))
    .default([])
    .describe('Operator answers to the batched review clarifications (FR27).'),
});
export type ReviewClarificationsResume = z.infer<typeof reviewClarificationsResumeSchema>;

/**
 * Parse `resumeData` → answers; returns `[]` when absent/empty. Pure and defensive: the engine-level
 * `resumeSchema` already validated the resume on the way in (it throws there on a bad `decision`), so
 * `extractAnswers` uses `safeParse` and returns `[]` rather than throwing if handed a partial payload.
 * [Source: story.13.7 AC2/AC4]
 */
export function extractAnswers(resumeData: unknown): { question: string; answer: string }[] {
  const parsed = reviewClarificationsResumeSchema.safeParse(resumeData);
  return parsed.success ? parsed.data.answers : [];
}
