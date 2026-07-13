import { createScorer } from '@mastra/core/evals';
import { parseReviewOutput, scoreReviewCompleteness } from './review-completeness';

// Re-export the pure helpers so the offline eval harness can reach the testable core without
// importing `@mastra/core/evals`.
export {
  parseReviewOutput,
  scoreReviewCompleteness,
  categoryCoverage,
  hasDecision,
} from './review-completeness';
export { REVIEW_CATEGORY_KEYS, REVIEW_VERDICTS } from './review-completeness';
export type { ReviewShape, ReviewVerdict } from './review-completeness';

/**
 * `reviewCompletenessScorer` — heuristic (no LLM cost) observer on `reviewAgent` output.
 *
 * Scores the fraction of the seven readiness categories addressed, gated on the presence of an
 * explicit GO/NO-GO decision. See `review-completeness.ts` for the scoring core and its unit spec.
 * ADR 0001: pure observation — never mutates pipeline state.
 */
export const reviewCompletenessScorer = createScorer({
  id: 'review-completeness-scorer',
  description:
    'Scores a review output for coverage of the seven readiness categories plus a present GO/NO-GO decision',
}).generateScore(({ run }) => scoreReviewCompleteness(parseReviewOutput(run.output)));
