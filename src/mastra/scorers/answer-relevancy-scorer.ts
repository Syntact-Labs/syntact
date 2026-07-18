import { createAnswerRelevancyScorer } from '@mastra/evals/scorers/prebuilt';
import { scorerModel } from '../agents/model-config';

// First production (LLM-judged) scorer. Unlike the heuristic `weatherScorer`
// (built with the `createScorer` primitive from @mastra/core/evals), this comes
// from the @mastra/evals prebuilt library and asks an LLM whether a response
// actually addresses the user's question. (Task 1; builds on Epic 4 / FR15.)
export const answerRelevancyScorer = createAnswerRelevancyScorer({
  // SCORER_MODEL env seam; committed default google/gemini-2.5-flash (cheap judge, GOOGLE_API_KEY).
  model: scorerModel,
  // `options` is optional — DEFAULT_OPTIONS (scale: 1, uncertaintyWeight: 0.3) apply.
  // For a 0–100 score instead of 0–1: options: { scale: 100, uncertaintyWeight: 0.3 }
});
