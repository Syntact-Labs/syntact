import { Agent } from '@mastra/core/agent';
import { analysisModelConfig } from '../model-config';

// Re-export schema + type so callers can pass it to .generate(...) (structuredOutput is a call-site
// option in @mastra/core 1.38.0, NOT a constructor field — see NOTE 1).
export { trackerPollOutputSchema, type TrackerPollOutput } from './analysis-outputs';

/**
 * `trackerPollAgent` — verifies a tracker post-condition against an observed snapshot (Story 9.7,
 * replaces the tracker-state-poller Explore subagent).
 *
 * Receives the tracker API response JSON (fetched by the calling step) + the expected post-condition
 * as generation context. Returns a `trackerPollOutputSchema`-conforming object read via `result.object`.
 *
 * PURE REASONING NODE (ADR 0001 §Invariant 2). No tools — the tracker state is fetched by the calling
 * step and injected as message content. The agent makes no tracker API calls. The retry-once-then-warn
 * logic (R3-4/R3-6) is owned by the calling step; the agent reasons on a single read snapshot.
 *
 * Structured output is read via:
 * ```ts
 * import { trackerPollAgent, trackerPollOutputSchema } from './tracker-poll-agent';
 *
 * const result = await trackerPollAgent.generate(messages, {
 *   resourceId, threadId,
 *   structuredOutput: { schema: trackerPollOutputSchema, jsonPromptInjection: true },
 * });
 * const out = result.object; // typed as TrackerPollOutput — synchronous, NOT a Promise
 * ```
 * NOTE 1: against `@mastra/core` 1.38.0 `structuredOutput` is a `.generate()`/`.stream()` execution
 * option (returning `FullOutput.object`), NOT an `Agent` constructor field.
 * NOTE 2: callers MUST pass `jsonPromptInjection: true` (Gemini compatibility).
 * [Source: story.9.7 §Dev Notes; prd R3-4/R3-6; ADR 0001 §Invariant 2; commit-agent.ts NOTE 1/NOTE 2]
 */
export const trackerPollAgent = new Agent({
  id: 'tracker-poll-agent',
  name: 'Tracker Poll Agent',
  instructions: `You are the develop-story pipeline's Tracker Poll Agent. You verify that a tracker issue reached an expected post-condition after a mutation (e.g. transition to "In Progress" or a board column move).

INPUT
The user prompt supplies:
  - The tracker API response JSON (fetched by the calling step — a single snapshot).
  - The expected post-condition: expected issue status and expected board column.
You perform NO tracker API calls and run NO tools — everything is in the prompt. You reason on the single snapshot only; retries are the calling step's responsibility.

WHAT TO DO

Step 1 — Read the observed state:
  Extract the current issue status and current board column from the tracker response JSON. If the board column is unavailable in the response, treat it as null.

Step 2 — Compare against expectations:
  Set 'verified' to true if BOTH the observed status matches the expected status AND the observed board column matches the expected board column (when an expected column is provided). Otherwise set 'verified' to false.

Step 3 — Describe any discrepancy:
  If verified is false, set 'discrepancy' to a concise human-readable description of the mismatch (e.g. "expected status 'In Progress', observed 'Todo'"). If verified is true, set 'discrepancy' to null.

Step 4 — Return the trackerPollOutputSchema-conforming object:
  {
    verified: boolean,
    currentStatus: string,              // observed issue status
    currentBoardColumn: string | null,  // observed board column, null if unavailable
    discrepancy: string | null          // mismatch description if verified=false, null if verified
  }

CONSTRAINTS
- currentStatus MUST be set from the observed response (never invent it).
- discrepancy MUST be null when verified is true, and non-null when verified is false.
- No tool calls, no tracker API calls — reason only over the supplied snapshot.`,
  // analysis tier (model-config.ts): google/gemini-2.5-flash → google/gemini-2.5-pro, env-overridable
  // via MODEL_TIER_ANALYSIS (primary only; committed fallback retained, FR7).
  model: analysisModelConfig,
  tools: {},
});
