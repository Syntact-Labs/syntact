import { Agent } from '@mastra/core/agent';
// Shared review tool surface — kept identical to develop-task's reviewTaskAgent so the two can't drift
// (f6b55b0). Includes read-only doc access (readFileTool) + the FR5 restricted write surface (storyEditTool).
import { reviewTools } from '../../pipeline/agents/review-tools';
import { reviewModelConfig } from '../model-config';
import { buildReviewInstructions } from '../../pipeline/agents/instruction-templates';
import { storyAgentFragments } from '../../pipelines/develop-story/story-agent-fragments';
import { reviewCompletenessScorer } from '../../scorers/review-completeness-scorer';
import { answerRelevancyScorer } from '../../scorers/answer-relevancy-scorer';

// Re-export the structured-output schema so callers (the Task-5 harness / Epic 10 workflow) can pass it
// to `.generate(...)` — see the invocation note on `reviewAgent` below.
export { reviewOutputSchema, type ReviewOutput } from '../shared/review-output';

/**
 * `reviewAgent` — the develop-story pipeline's review reasoning node.
 *
 * Runs the ported review-story **validate-and-apply** flow autonomously: scores readiness across the
 * seven categories, applies critical + important fixes to the story doc and promotes it on a GO — all
 * without a human in the loop. It owns its document/status side-effect (FR5 restricted write surface via
 * `storyEditTool`) but holds NO tracker/commit tools — those stay deterministic per ADR 0001.
 *
 * Modelled on `weatherAgent` (id/name/instructions/model/tools wired by import).
 *
 * Structured output is read via:
 * ```ts
 * const result = await reviewAgent.generate(prompt, {
 *   requestContext,                              // MUST carry workingDir (FR21)
 *   structuredOutput: { schema: reviewOutputSchema, jsonPromptInjection: true },
 * });
 * const out = result.object;                     // typed as ReviewOutput
 * ```
 * NOTE: callers MUST pass `jsonPromptInjection: true`. Plain `structuredOutput: { schema }` fails on a
 * tool-using agent: Gemini rejects tools + a JSON response mime in one request, and DeepSeek rejects the
 * `json_schema` response_format entirely ("This response_format type is unavailable now"). Injecting the
 * schema into the prompt sidesteps both. [Source: qa-story-agent.ts NOTE 2; DeepSeek json_mode docs]
 * NOTE: against `@mastra/core` 1.38.0 `structuredOutput` is a `.generate()`/`.stream()` execution
 * option (returning `FullOutput.object`), NOT an `Agent` constructor field. The coding-standards
 * "`structuredOutput: { schema }` + `result.object`" guidance describes this call-site pattern.
 * [Source: src/mastra/agents/weather-agent.ts; architecture/concepts/coding-standards.md#agents;
 *  node_modules/@mastra/core/dist/agent/agent.d.ts generate() overloads]
 */
export const reviewAgent = new Agent({
  id: 'review-agent',
  name: 'Review Agent',
  instructions: buildReviewInstructions(storyAgentFragments),
  // review tier (model-config.ts): google/gemini-2.5-flash → google/gemini-2.5-pro, env-overridable
  // via MODEL_TIER_REVIEW (primary only; committed fallback retained, FR7).
  model: reviewModelConfig,
  tools: reviewTools,
  // Task 9 — construction-time, ratio-sampled observer scorers (ADR 0001: observe only, never mutate
  // pipeline state; non-blocking). reviewCompleteness is heuristic (no LLM cost); answerRelevancy is
  // LLM-judged, so the low sample rate keeps token cost and store volume bounded.
  scorers: {
    reviewCompleteness: {
      scorer: reviewCompletenessScorer,
      sampling: { type: 'ratio', rate: 0.2 },
    },
    relevancy: { scorer: answerRelevancyScorer, sampling: { type: 'ratio', rate: 0.2 } },
  },
});
