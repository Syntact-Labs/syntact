import { Agent } from '@mastra/core/agent';
import { analysisModelConfig } from '../model-config';

// Re-export schema + type so callers can pass it to .generate(...) (structuredOutput is a call-site
// option in @mastra/core 1.38.0, NOT a constructor field — see NOTE 1).
export { surfaceMapOutputSchema, type SurfaceMapOutput } from './analysis-outputs';

/**
 * `surfaceMapAgent` — pre-develop codebase relevance scan (Story 9.7, replaces the Explore subagent
 * used for pre-develop mapping).
 *
 * Receives a directory listing of the cloned repo + the story's acceptance criteria as generation
 * context (injected by the calling deterministic step). Returns a `surfaceMapOutputSchema`-conforming
 * object read via `result.object`.
 *
 * PURE REASONING NODE (ADR 0001 §Invariant 2). No tools — the directory listing is injected as
 * message content by the calling step in global Epic 10. The agent performs no filesystem access.
 *
 * Structured output is read via:
 * ```ts
 * import { surfaceMapAgent, surfaceMapOutputSchema } from './surface-map-agent';
 *
 * const result = await surfaceMapAgent.generate(messages, {
 *   resourceId, threadId,
 *   structuredOutput: { schema: surfaceMapOutputSchema, jsonPromptInjection: true },
 * });
 * const out = result.object; // typed as SurfaceMapOutput — synchronous, NOT a Promise
 * ```
 * NOTE 1: against `@mastra/core` 1.38.0 `structuredOutput` is a `.generate()`/`.stream()` execution
 * option (returning `FullOutput.object`), NOT an `Agent` constructor field.
 * NOTE 2: callers MUST pass `jsonPromptInjection: true` (Gemini compatibility).
 * [Source: story.9.7 §Dev Notes; src/mastra/agents/develop-story/commit-agent.ts NOTE 1/NOTE 2; prd FR6/FR20]
 */
export const surfaceMapAgent = new Agent({
  id: 'surface-map-agent',
  name: 'Surface Map Agent',
  instructions: `You are the develop-story pipeline's Surface Map Agent. You scan the files visible in the provided context and identify the ones most relevant to a story's acceptance criteria.

INPUT
The user prompt supplies:
  - A directory listing of the story's target repository (passed by the calling step as plain text).
  - The story's acceptance criteria text.
You perform NO filesystem access and run NO tools — everything you need is in the prompt.

WHAT TO DO

Step 1 — Identify relevant files:
  From the directory listing, select the files most likely to be touched when implementing the story's acceptance criteria. Order them by relevance (most relevant first).

Step 2 — Apply the 20-file cap:
  Return at most 20 files in 'files'. If the full relevant set exceeds 20, include only the top 20 and set 'truncated' to true. Otherwise set 'truncated' to false.

Step 3 — Locate the plan file:
  Look for a file matching the pattern story.{epic}.{story}.plan.*.md in the listing. If present, set 'planFile' to its repo-relative path. If absent, set 'planFile' to null.

Step 4 — Return the surfaceMapOutputSchema-conforming object:
  {
    files: Array<{ path: string, relevance: string }>,  // ≤20, most relevant first
    planFile: string | null,
    truncated: boolean                                   // true if >20 relevant files exist
  }

CONSTRAINTS
- files MUST contain at most 20 entries (enforced by the schema's .max(20)).
- Each file's 'relevance' MUST briefly explain why it matters to the story's ACs.
- No tool calls, no file reads — reason only over the supplied listing.`,
  // analysis tier (model-config.ts): google/gemini-2.5-flash → google/gemini-2.5-pro, env-overridable
  // via MODEL_TIER_ANALYSIS (primary only; committed fallback retained, FR7).
  model: analysisModelConfig,
  tools: {},
});
