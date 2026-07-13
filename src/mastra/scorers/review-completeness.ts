/**
 * Pure, `@mastra/core`-free scoring core for `reviewCompletenessScorer`.
 *
 * Loads under `node --experimental-strip-types --test` (imports nothing runtime-only). The
 * `createScorer` wrapper lives in `review-completeness-scorer.ts`.
 * [Source: project memory — test-runner-strip-types-constraints]
 */

/** The seven readiness dimensions reviewAgent scores (mirrors reviewOutputSchema.categories). */
export const REVIEW_CATEGORY_KEYS = [
  'templateCompliance',
  'epicAlignment',
  'technicalAccuracy',
  'completeness',
  'consistency',
  'qualityClarity',
  'previousStoryContinuity',
] as const;

export const REVIEW_VERDICTS = ['GO', 'NO-GO (Revision)', 'NO-GO (Rework)'] as const;
export type ReviewVerdict = (typeof REVIEW_VERDICTS)[number];

export interface ReviewShape {
  verdict?: string;
  categories?: Record<string, number | null | undefined>;
}

/** A category is "addressed" when its sub-score is a number, or explicitly null (the N/A used for
 * `previousStoryContinuity` on the first story in an epic). Missing/undefined = not addressed. */
export function categoryCoverage(categories: ReviewShape['categories']): number {
  if (!categories) return 0;
  let covered = 0;
  for (const key of REVIEW_CATEGORY_KEYS) {
    const v = categories[key];
    if (typeof v === 'number' || v === null) covered += 1;
  }
  return covered / REVIEW_CATEGORY_KEYS.length;
}

export function hasDecision(verdict: string | undefined): boolean {
  return !!verdict && (REVIEW_VERDICTS as readonly string[]).includes(verdict);
}

/**
 * Completeness of a reviewAgent output: the fraction of the seven readiness categories addressed,
 * gated on the presence of an explicit GO/NO-GO decision. A missing decision caps the score at 0.5
 * even if every category is present — an incomplete review without a verdict is not actionable.
 * Always returns a number in [0, 1] (this is an intrinsic completeness check, never an abstain).
 */
export function scoreReviewCompleteness(output: ReviewShape | null | undefined): number {
  if (!output) return 0;
  const coverage = categoryCoverage(output.categories);
  return hasDecision(output.verdict) ? coverage : Math.min(coverage, 0.5);
}

/** Best-effort extraction of a `ReviewShape` from `run.output` (object or JSON string). */
export function parseReviewOutput(output: unknown): ReviewShape | null {
  let o: unknown = output;
  if (typeof o === 'string') {
    try {
      o = JSON.parse(o);
    } catch {
      return null;
    }
  }
  if (!o || typeof o !== 'object') return null;
  const rec = o as Record<string, unknown>;
  const verdict = typeof rec.verdict === 'string' ? rec.verdict : undefined;
  const categories =
    rec.categories && typeof rec.categories === 'object'
      ? (rec.categories as Record<string, number | null | undefined>)
      : undefined;
  if (verdict === undefined && categories === undefined) return null;
  return { verdict, categories };
}
