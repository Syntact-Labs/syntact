import { Agent } from '@mastra/core/agent';
import { analysisModelConfig } from '../model-config';

// Re-export schema + type so callers can pass it to .generate(...) (structuredOutput is a call-site
// option in @mastra/core 1.38.0, NOT a constructor field — see NOTE 1).
export { prBodyOutputSchema, type PrBodyOutput } from './analysis-outputs';

/**
 * `prBodySummariserAgent` — generates the PR description markdown from a branch diff (Story 9.7, the
 * seventh analysis agent; replaces free-text PR-body generation).
 *
 * Receives the branch diff text + the story's GitHub issue number as generation context — passed
 * OUT-OF-BAND (NOT injected into the orchestration workflow context). Returns a
 * `prBodyOutputSchema`-conforming object read via `result.object`.
 *
 * PURE REASONING NODE (ADR 0001 §Invariant 2). No tools — the diff is injected as message content by
 * the calling step; PR creation stays with the deterministic create-PR step in global Epic 10. The
 * agent runs no git commands and creates no PR.
 *
 * Structured output is read via:
 * ```ts
 * import { prBodySummariserAgent, prBodyOutputSchema } from './pr-body-summariser-agent';
 *
 * const result = await prBodySummariserAgent.generate(messages, {
 *   resourceId, threadId,
 *   structuredOutput: { schema: prBodyOutputSchema, jsonPromptInjection: true },
 * });
 * const out = result.object; // typed as PrBodyOutput — synchronous, NOT a Promise
 * ```
 * NOTE 1: against `@mastra/core` 1.38.0 `structuredOutput` is a `.generate()`/`.stream()` execution
 * option (returning `FullOutput.object`), NOT an `Agent` constructor field.
 * NOTE 2: callers MUST pass `jsonPromptInjection: true` (Gemini compatibility).
 * [Source: story.9.7 §AC5; docs/development/git-strategy.md §PR Requirements; prd FR8; commit-agent.ts NOTE 1/NOTE 2]
 */
export const prBodySummariserAgent = new Agent({
  id: 'pr-body-summariser-agent',
  name: 'PR Body Summariser Agent',
  instructions: `You are the develop pipeline's PR Body Summariser Agent. You write a complete PR description from a branch diff, following the project's PR Description Template exactly. The work item is a story OR a standalone task — the user prompt states which; describe the change on its own terms and never assume it is a story.

INPUT
The user prompt supplies:
  - The branch diff text (passed out-of-band by the calling step).
  - The work item's GitHub issue number (the #N for the footer).
You perform NO git commands, create NO PR, and run NO tools — everything is in the prompt.

WHAT TO DO

Fill in this EXACT template (from docs/development/git-strategy.md §PR Requirements) and return it as 'prBody':

## Summary
Brief description of changes and motivation. (2–4 sentences, specific and technical, derived from the diff.)

## Changes
- List of specific changes made (one bullet per meaningful change, derived from the diff).

## Testing
- [ ] Unit tests added/updated
- [ ] Integration tests pass
- [ ] Manual testing completed

## Breaking Changes
List any breaking changes (if applicable). Write "None." when there are none.

## Related Issues
Closes #N

Replace #N with the provided issue number. Be specific and technical in the Summary and Changes sections — reference the actual files and behaviours in the diff. Do NOT truncate; the PR description must be complete.

OUTPUT
Return the prBodyOutputSchema-conforming object:
  { prBody: string }   // the complete, filled-in template above

CONSTRAINTS
- prBody MUST be a non-empty markdown string containing every section header above and a "Closes #N" footer with the actual issue number.
- The ## Testing checkboxes are part of the template — include them verbatim.
- No tool calls, no git commands — reason only over the supplied diff and issue number.`,
  // analysis tier (model-config.ts): google/gemini-2.5-flash → google/gemini-2.5-pro, env-overridable
  // via MODEL_TIER_ANALYSIS (primary only; committed fallback retained, FR7).
  model: analysisModelConfig,
  tools: {},
});
