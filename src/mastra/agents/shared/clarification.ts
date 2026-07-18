import { z } from 'zod';

/**
 * Shared structured-clarification contract for the develop-story agents.
 *
 * Pure, `@mastra/core`-free (imports only `zod`) so it loads under the configured test runner
 * (`node --experimental-strip-types --test "src/**\/*.spec.ts"`). Consolidates the three formerly
 * byte-identical copies that lived in `review-output.ts` (9.1), `qa-gate-output.ts` (9.3), and
 * `qa-fix-output.ts` (9.4) — each of those now re-exports from here, so their public surface is
 * unchanged. This is the single home for the FR27/FR28 clarification shape; the Epic 13
 * `qa-clarifications` gate (the first cross-agent consumer) imports from here too.
 * [Source: prd FR27/FR28; story.9.1 §Data Models; story.9.3 §Data Models; story.9.4 §Data Models]
 */

/**
 * A single structured clarification — the `AskUserQuestion` option shape (FR27). Always produced by
 * the agents; only suspended-on when the optional clarifications gate is active (Epic 13).
 */
export const clarificationSchema = z.object({
  question: z.string().describe('The clarifying question to surface to the human'),
  header: z.string().describe('Short chip label (≤12 chars) for the question'),
  options: z
    .array(z.object({ label: z.string(), description: z.string() }))
    .min(2)
    .max(4)
    .describe('2–4 mutually-exclusive answer options'),
});

export type Clarification = z.infer<typeof clarificationSchema>;

/**
 * App-layer batch-shape guard for FR27: at most `maxBatches` batches of `batchSize` questions each
 * (≤ 3 × 4 = 12 by default), preserving the QP1→QP2→QP3 grouping budget. Complements the parse-time
 * `.max(12)` cap each agent's output schema places on its `clarifications` array. [Source: prd FR27]
 */
export function isValidClarificationBatching(
  clarifications: readonly unknown[],
  batchSize = 4,
  maxBatches = 3,
): boolean {
  return clarifications.length <= batchSize * maxBatches;
}
