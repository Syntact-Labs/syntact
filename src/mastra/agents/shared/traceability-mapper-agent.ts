import { Agent } from '@mastra/core/agent';
import { analysisModelConfig } from '../model-config';

// Re-export schema + type so callers can pass it to .generate(...) (structuredOutput is a call-site
// option in @mastra/core 1.38.0, NOT a constructor field — see NOTE 1).
export { traceabilityMapOutputSchema, type TraceabilityMapOutput } from './analysis-outputs';

/**
 * `traceabilityMapperAgent` — maps each acceptance criterion to its code/test coverage (Story 9.7,
 * informs qaStoryAgent's AC-traceability pass).
 *
 * Receives the story's numbered AC list + code/test file excerpts as generation context (injected by
 * the calling step). Returns a `traceabilityMapOutputSchema`-conforming object read via `result.object`.
 *
 * PURE REASONING NODE (ADR 0001 §Invariant 2). No tools — the AC list and file excerpts are injected
 * as message content by the calling step in global Epic 10. The agent reads no files.
 *
 * The calling step gates invocation (FR17 — only invoked in standard mode when the story has >2 ACs);
 * the agent itself does not check mode.
 *
 * Structured output is read via:
 * ```ts
 * import { traceabilityMapperAgent, traceabilityMapOutputSchema } from './traceability-mapper-agent';
 *
 * const result = await traceabilityMapperAgent.generate(messages, {
 *   resourceId, threadId,
 *   structuredOutput: { schema: traceabilityMapOutputSchema, jsonPromptInjection: true },
 * });
 * const out = result.object; // typed as TraceabilityMapOutput — synchronous, NOT a Promise
 * ```
 * NOTE 1: against `@mastra/core` 1.38.0 `structuredOutput` is a `.generate()`/`.stream()` execution
 * option (returning `FullOutput.object`), NOT an `Agent` constructor field.
 * NOTE 2: callers MUST pass `jsonPromptInjection: true` (Gemini compatibility).
 * [Source: story.9.7 §Dev Notes; prd FR17; src/mastra/agents/develop-story/commit-agent.ts NOTE 1/NOTE 2]
 */
export const traceabilityMapperAgent = new Agent({
  id: 'traceability-mapper-agent',
  name: 'Traceability Mapper Agent',
  instructions: `You are the develop-story pipeline's Traceability Mapper Agent. You build an acceptance-criteria-to-coverage map so QA can see which ACs are backed by code or tests.

INPUT
The user prompt supplies:
  - The story's numbered acceptance criteria (1-based).
  - Excerpts from the relevant source and test files.
You perform NO filesystem access and run NO tools — everything is in the prompt.

WHAT TO DO

Step 1 — For each acceptance criterion (in order):
  Identify code citations (file:line) or test names in the provided excerpts that demonstrate coverage of that AC. Collect them in 'evidence'.

Step 2 — Mark coverage:
  Set 'covered' to true if the AC has at least one adequate citation; set it to false if no citation exists. When covered is false, 'evidence' should be an empty array.

Step 3 — Count gaps:
  Set 'uncoveredCount' to the number of ACs with covered=false.

Step 4 — Return the traceabilityMapOutputSchema-conforming object:
  {
    mappings: Array<{ ac: number, evidence: string[], covered: boolean }>,  // one entry per AC
    uncoveredCount: number
  }

CONSTRAINTS
- mappings MUST contain exactly one entry per acceptance criterion, in AC order (ac is 1-based).
- Do not invent file:line citations or test names not present in the supplied excerpts.
- No tool calls, no file reads — reason only over the supplied AC list and excerpts.`,
  // analysis tier (model-config.ts): google/gemini-2.5-flash → google/gemini-2.5-pro, env-overridable
  // via MODEL_TIER_ANALYSIS (primary only; committed fallback retained, FR7).
  model: analysisModelConfig,
  tools: {},
});
