import { z } from 'zod';

/**
 * Pure, `@mastra/core`-free review-output core for `reviewAgent`.
 *
 * This module imports only `zod` + (transitively) nothing from `@mastra/core`, so it loads under the
 * configured test runner (`node --experimental-strip-types --test "src/**\/*.spec.ts"`). All
 * unit-testable decision logic for the review agent lives here; the `Agent` wrapper in
 * `review-agent.ts` (which imports `@mastra/core/agent`) is verified by `tsc --noEmit` + a throwaway
 * harness instead. [Source: project memory — test-runner-strip-types-constraints]
 */

export const VERDICTS = ['GO', 'NO-GO (Revision)', 'NO-GO (Rework)'] as const;

// Clarification contract is shared across the develop-story agents — defined once in
// ./clarification.ts and re-exported here so this module's public surface is unchanged.
// [Source: prd FR27; consolidated from 9.1/9.3/9.4 duplicates]
import {
  clarificationSchema,
  isValidClarificationBatching,
  type Clarification,
} from './clarification.ts';
export { clarificationSchema, isValidClarificationBatching, type Clarification };

/**
 * The agent's `structuredOutput` contract, read via `await result.object`. The deprecated
 * `output`/`experimental_output` form is not used. [Source: coding-standards.md#schemas-zod]
 */
export const reviewOutputSchema = z.object({
  verdict: z.enum(VERDICTS).describe('GO promotes; either NO-GO halts'),
  score: z.number().int().min(1).max(10).describe('Implementation readiness score (1–10)'),
  criticalCount: z.number().int().min(0).describe('Number of critical issues found'),
  importantCount: z.number().int().min(0).describe('Number of important issues found'),
  categories: z
    .object({
      templateCompliance: z.number().min(1).max(10),
      epicAlignment: z.number().min(1).max(10),
      technicalAccuracy: z.number().min(1).max(10),
      completeness: z.number().min(1).max(10),
      consistency: z.number().min(1).max(10),
      qualityClarity: z.number().min(1).max(10),
      previousStoryContinuity: z.number().min(1).max(10).nullable(),
    })
    .describe(
      'Per-dimension sub-scores; previousStoryContinuity is null for the first story in an epic',
    ),
  summary: z.string().describe('Executive summary of the review outcome'),
  appliedCorrections: z
    .array(
      z.object({
        section: z.string().describe('Story section the fix targeted'),
        severity: z.enum(['critical', 'important']),
        description: z.string(),
      }),
    )
    .describe('Critical + important fixes the agent applied to the story doc (FR5)'),
  promotion: z
    .object({
      promote: z.boolean(),
      fromStatus: z.string(),
      toStatus: z.string(),
    })
    .describe('Dual status-field promotion outcome'),
  // Parse-time cap at 12 (≤3 batches of 4); the per-batch grouping is additionally checked by
  // isValidClarificationBatching at the app layer.
  clarifications: z
    .array(clarificationSchema)
    .max(12)
    .describe('Structured clarifications — always produced (AC4)'),
  halt: z
    .object({ shouldHalt: z.boolean(), reason: z.string().nullable() })
    .describe('HALT signal on NO-GO or any un-promoted outcome (AC3)'),
});

export type ReviewOutput = z.infer<typeof reviewOutputSchema>;

// --- Decision logic (the testable heart) ---

export interface OutcomeInput {
  score: number;
  criticalCount: number;
  technicalAccuracy: number;
  completeness: number;
}

export interface OutcomeResult {
  verdict: (typeof VERDICTS)[number];
  promote: boolean;
  effectiveScore: number;
}

/**
 * Decide the verdict + promote flag from the readiness score and blocker counts.
 *
 * - **GO ⇔ effectiveScore ≥ 8 AND criticalCount === 0** (promote).
 * - **Score-cap**: Technical Accuracy < 6 OR Completeness < 6 ⇒ cap the score at 5 ⇒ forces NO-GO.
 * - effectiveScore < 5 OR any critical ⇒ NO-GO (Rework); otherwise NO-GO (Revision).
 *
 * [Source: review-story SKILL.md §Verdict rules / Floor Gate; prd FR5 R2-10]
 */
export function decideOutcome(i: OutcomeInput): OutcomeResult {
  const capped = i.technicalAccuracy < 6 || i.completeness < 6 ? Math.min(i.score, 5) : i.score;
  if (capped >= 8 && i.criticalCount === 0) {
    return { verdict: 'GO', promote: true, effectiveScore: capped };
  }
  if (capped < 5 || i.criticalCount > 0) {
    return { verdict: 'NO-GO (Rework)', promote: false, effectiveScore: capped };
  }
  return { verdict: 'NO-GO (Revision)', promote: false, effectiveScore: capped };
}

export interface PromotionEdits {
  frontmatter: { key: string; value: string };
  body: { heading: string; value: string };
}

/**
 * The dual status-field sync (FR5/FR19): frontmatter `status: ready-for-development` (lowercase-kebab)
 * and body `Status: Ready for Development` (Title Case). [Source: prd FR5 / FR19 dual-field-sync]
 */
export function promotionEdits(): PromotionEdits {
  return {
    frontmatter: { key: 'status', value: 'ready-for-development' },
    body: { heading: 'Status', value: 'Ready for Development' },
  };
}
