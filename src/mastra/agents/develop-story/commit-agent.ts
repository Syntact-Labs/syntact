import { Agent } from '@mastra/core/agent';
import { analysisModelConfig } from '../model-config';
import { buildCommitInstructions } from '../../pipeline/agents/instruction-templates';
import { storyAgentFragments } from '../../pipelines/develop-story/story-agent-fragments';

// Re-export schema + type so callers can pass it to .generate(...) (structuredOutput is a call-site
// option in @mastra/core 1.38.0, NOT a constructor field — see NOTE 1).
export { commitOutputSchema, type CommitOutput } from '../shared/commit-output';

/**
 * `commitAgent` — crafts the Conventional-Commit message for the terminal commit stage (Story 9.6).
 *
 * Receives the accepted story's change set (file list + summaries) as generation context.
 * Returns a `commitOutputSchema`-conforming object read via `result.object`.
 *
 * PURE REASONING NODE (ADR 0001). No tools — the change set is injected as message content by the
 * deterministic commit stage in global Epic 10. No git commands are run by this agent; all git
 * operations (stage/commit/push) remain in the deterministic Story-7.2 commit tool.
 *
 * Structured output is read via:
 * ```ts
 * import { commitAgent, commitOutputSchema } from './commit-agent';
 *
 * const result = await commitAgent.generate(messages, {
 *   requestContext,
 *   structuredOutput: { schema: commitOutputSchema, jsonPromptInjection: true },
 * });
 * const out = result.object;  // typed as CommitOutput — synchronous, NOT a Promise
 * ```
 * NOTE 1: against `@mastra/core` 1.38.0 `structuredOutput` is a `.generate()`/`.stream()` execution
 * option (returning `FullOutput.object`), NOT an `Agent` constructor field.
 * NOTE 2: callers MUST pass `jsonPromptInjection: true` (Gemini compatibility).
 * [Source: src/mastra/agents/develop-story/finalise-agent.ts NOTE 1/NOTE 2; story.9.6 §API Specifications]
 */
export const commitAgent = new Agent({
  id: 'commit-agent',
  name: 'Commit Agent',
  instructions: buildCommitInstructions(storyAgentFragments),
  // analysis tier (model-config.ts): google/gemini-2.5-flash → google/gemini-2.5-pro, env-overridable
  // via MODEL_TIER_ANALYSIS (primary only; committed fallback retained, FR7).
  model: analysisModelConfig,
  tools: {},
});
