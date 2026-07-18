import { Agent } from '@mastra/core/agent';
import { alwaysLoadContextTool } from '../../tools/develop-story/always-load-context-tool';
import { storyStatusTool } from '../../tools/develop-story/story-status-tool';
import { storyEditTool } from '../../tools/develop-story/story-edit-tool';
import { artifactVerificationTool } from '../../tools/develop-story/artifact-verification-tool';
import { qaCycleTool } from '../../tools/develop-story/qa-cycle-tool';
// task.55 — give finalise read access to the work-item document BODY (not just status). Resolves the
// per-run clone via the `workspace` seam already on requestContext (bind-sandbox-step), mirroring developAgent.
import { readFileTool } from '../../pipeline/tools/file-edit-tools';
import { reviewModelConfig } from '../model-config';
import { buildFinaliseInstructions } from '../../pipeline/agents/instruction-templates';
import { storyAgentFragments } from '../../pipelines/develop-story/story-agent-fragments';
import { answerRelevancyScorer } from '../../scorers/answer-relevancy-scorer';

// Re-export schema + type so callers can pass it to .generate(...) (structuredOutput is a call-site
// option in @mastra/core 1.38.0, NOT a constructor field — see NOTE 1).
export { finaliseOutputSchema, type FinaliseOutput } from '../shared/finalise-output';

/**
 * `finaliseAgent` — the develop-story pipeline's acceptance-gate reasoning node (Story 9.5).
 *
 * Reads the latest QA gate via qaCycleTool + artifactVerificationTool, fans out five DoD dimension
 * checks (4 ported from the `finalise` skill + 1 new NFR re-assertion), evaluates the acceptance
 * matrix, and — on the acceptance path — writes the story document (`status: accepted`,
 * `completed_date`, `updated`, `pr_number`) and produces the DoD body string. On the HALT path it
 * returns `accepted: false` with gaps listed and leaves the story document unchanged.
 *
 * PURE REASONING NODE (ADR 0001). The agent holds NO tracker, commit, or postPRComment tools.
 * The PR comment post (marker-keyed idempotent upsert), Document-link re-point, and tracker
 * close/transition are deterministic Epic 10 concerns, not agent-callable here.
 *
 * Structured output is read via:
 * ```ts
 * import { finaliseOutputSchema } from './finalise-agent';
 *
 * const result = await finaliseAgent.generate(prompt, {
 *   requestContext,                                         // MUST carry workingDir (FR21)
 *   structuredOutput: { schema: finaliseOutputSchema, jsonPromptInjection: true },
 * });
 * const out = result.object;                               // typed as FinaliseOutput — synchronous, NOT a Promise
 * ```
 * NOTE 1: against `@mastra/core` 1.38.0 `structuredOutput` is a `.generate()`/`.stream()` execution
 * option (returning `FullOutput.object`), NOT an `Agent` constructor field — same pattern as
 * `reviewAgent` (9.1) / `developAgent` (9.2) / `qaStoryAgent` (9.3) / `qaFixAgent` (9.4).
 * NOTE 2: callers MUST pass `jsonPromptInjection: true`. Plain `structuredOutput: { schema }` fails
 * on Gemini ("Function calling with a response mime type: 'application/json' is unsupported").
 * [Source: src/mastra/agents/develop-story/qa-fix-agent.ts NOTE 1/NOTE 2; story.9.5 §API Specifications]
 */
export const finaliseAgent = new Agent({
  id: 'finalise-agent',
  name: 'Finalise Agent',
  instructions: buildFinaliseInstructions(storyAgentFragments),
  // review tier (model-config.ts): google/gemini-2.5-flash → google/gemini-2.5-pro, env-overridable
  // via MODEL_TIER_REVIEW (primary only; committed fallback retained, FR7).
  model: reviewModelConfig,
  tools: {
    alwaysLoadContextTool,
    storyStatusTool,
    storyEditTool,
    artifactVerificationTool,
    qaCycleTool,
    readFileTool,
  },
  // Task 9 — construction-time, ratio-sampled observer scorer (ADR 0001: observe only, never mutate
  // pipeline state; non-blocking). answerRelevancy is LLM-judged, so the low sample rate keeps token
  // cost and store volume bounded.
  scorers: {
    relevancy: { scorer: answerRelevancyScorer, sampling: { type: 'ratio', rate: 0.2 } },
  },
});
