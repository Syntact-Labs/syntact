import { Agent } from '@mastra/core/agent';
// Shared review tool surface — see review-tools.ts. Imported (not re-declared) so develop-task and
// develop-story review agents can't drift apart (f6b55b0).
import { reviewTools } from '../../pipeline/agents/review-tools';
import { reviewModelConfig } from '../model-config';
import { buildReviewInstructions } from '../../pipeline/agents/instruction-templates';
import { taskAgentFragments } from '../../pipelines/develop-task/task-agent-fragments';

// Re-export the UNCHANGED structured-output schema (Story 15.4: only instruction prose is re-flavoured;
// the discriminated-union output schemas are shared with develop-story verbatim).
export { reviewOutputSchema, type ReviewOutput } from '../shared/review-output';

/**
 * `reviewTaskAgent` — the develop-TASK pipeline's review reasoning node. Identical construction to
 * `reviewAgent` (develop-story) but built from `buildReviewInstructions(taskAgentFragments)` so the prose
 * frames success-criteria + impl-phase verification + NFR assessment for a TASK (not via a forked builder
 * and not via a schema change). Distinct `id` so both pipelines' agents coexist in the Mastra registry.
 * [Source: agents/develop-story/review-agent.ts; story.15.4 AC2]
 */
export const reviewTaskAgent = new Agent({
  id: 'review-task-agent',
  name: 'Review Task Agent',
  instructions: buildReviewInstructions(taskAgentFragments),
  // review tier (model-config.ts): google/gemini-2.5-flash → google/gemini-2.5-pro, env-overridable
  // via MODEL_TIER_REVIEW (primary only; committed fallback retained, FR7).
  model: reviewModelConfig,
  tools: reviewTools,
});
