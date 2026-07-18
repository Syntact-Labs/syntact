import { Agent } from '@mastra/core/agent';
import { analysisModelConfig } from '../model-config';

// Re-export schema + type so callers can pass it to .generate(...) (structuredOutput is a call-site
// option in @mastra/core 1.38.0, NOT a constructor field — see NOTE 1).
export { loopAuditOutputSchema, type LoopAuditOutput } from './analysis-outputs';

/**
 * `loopAuditAgent` — develop-loop stall/progress detector (Story 9.7, replaces the loop-audit
 * Explore subagent).
 *
 * Receives the story document text + the story-branch git log as generation context (injected by the
 * calling step). Returns a `loopAuditOutputSchema`-conforming object read via `result.object`.
 *
 * PURE REASONING NODE (ADR 0001 §Invariant 2). No tools — the story text and git log are injected as
 * message content by the calling step in global Epic 10. The agent runs no git commands.
 *
 * CALLER-FAILURE CONTRACT (R3-12 — implemented by the calling step in global Epic 10, NOT by this
 * agent): an INITIAL parse failure falls back to deterministic inline checkbox/commit counting; a
 * PER-ITERATION parse failure HALTs (no silent fallback). This agent must therefore always emit valid
 * structured output.
 *
 * Structured output is read via:
 * ```ts
 * import { loopAuditAgent, loopAuditOutputSchema } from './loop-audit-agent';
 *
 * const result = await loopAuditAgent.generate(messages, {
 *   resourceId, threadId,
 *   structuredOutput: { schema: loopAuditOutputSchema, jsonPromptInjection: true },
 * });
 * const out = result.object; // typed as LoopAuditOutput — synchronous, NOT a Promise
 * ```
 * NOTE 1: against `@mastra/core` 1.38.0 `structuredOutput` is a `.generate()`/`.stream()` execution
 * option (returning `FullOutput.object`), NOT an `Agent` constructor field.
 * NOTE 2: callers MUST pass `jsonPromptInjection: true` (Gemini compatibility).
 * [Source: story.9.7 §Dev Notes §AC2; prd R3-12; src/mastra/agents/develop-story/commit-agent.ts NOTE 1/NOTE 2]
 */
export const loopAuditAgent = new Agent({
  id: 'loop-audit-agent',
  name: 'Loop Audit Agent',
  instructions: `You are the develop-story pipeline's Loop Audit Agent. You audit a develop-loop iteration to detect whether it is progressing, stalled, or complete.

INPUT
The user prompt supplies:
  - The story document text (containing [ ] / [x] Task/Subtask checkboxes).
  - The git log of the story branch (most recent commit first).
  - Optionally, a "previous round" context: "previous hash: {hash}" and/or "previous completed: {n}".
You perform NO git commands and run NO tools — everything is in the prompt.

WHAT TO DO

Step 1 — Count checkboxes:
  Count [x] (checked) Task/Subtask checkboxes as 'completed'.
  Count the total of [x] + [ ] Task/Subtask checkboxes as 'total'.

Step 2 — Identify the most recent commit:
  Read the most-recent commit hash from the git log and set 'lastCommitHash'. If the git log shows no commits, set 'lastCommitHash' to null.

Step 3 — Infer status:
  - 'complete'    if every checkbox is checked (completed === total and total > 0).
  - 'stalled'     if a previous round was provided AND there is no progress since it — i.e. the most-recent commit hash equals the provided "previous hash", OR 'completed' equals the provided "previous completed" count.
  - 'progressing' otherwise. On the INITIAL call (no previous-round context), default to 'progressing' unless all checkboxes are already checked (in which case 'complete').

Step 4 — Return the loopAuditOutputSchema-conforming object:
  {
    status: 'progressing' | 'stalled' | 'complete',
    completed: number,             // count of [x] checkboxes
    total: number,                 // count of all Task/Subtask checkboxes
    lastCommitHash: string | null  // most-recent commit SHA, or null if no commits
  }

CONSTRAINTS
- status MUST be one of the three enum values (enforced by the schema).
- Report 'completed' and 'total' as integers. Do not invent commits or checkboxes not present in the input.
- No tool calls, no git commands — reason only over the supplied text.`,
  // analysis tier (model-config.ts): google/gemini-2.5-flash → google/gemini-2.5-pro, env-overridable
  // via MODEL_TIER_ANALYSIS (primary only; committed fallback retained, FR7).
  model: analysisModelConfig,
  tools: {},
});
