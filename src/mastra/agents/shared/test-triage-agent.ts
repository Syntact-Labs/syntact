import { Agent } from '@mastra/core/agent';
import { analysisModelConfig } from '../model-config';

// Re-export schema + type so callers can pass it to .generate(...) (structuredOutput is a call-site
// option in @mastra/core 1.38.0, NOT a constructor field — see NOTE 1).
export { testTriageOutputSchema, type TestTriageOutput } from './analysis-outputs';

/**
 * `testTriageAgent` — classifies test-runner failures (Story 9.7, replaces the test-failure-triage
 * Explore subagent).
 *
 * Receives test runner output (stdout/stderr) as generation context (injected by the calling step).
 * Returns a `testTriageOutputSchema`-conforming object read via `result.object`.
 *
 * PURE REASONING NODE (ADR 0001 §Invariant 2). No tools — the test output is injected as message
 * content by the calling step in global Epic 10. The agent runs no test commands.
 *
 * BIAS-TO-REAL (R3-18): when uncertain whether a failure is real vs flaky/unrelated, the agent MUST
 * classify it as 'real'. This prevents the develop loop from silently swallowing genuine regressions.
 * An agent that returns `truncated_count > 0` is NOT in error — it is operating within spec (≤10 cap).
 *
 * Structured output is read via:
 * ```ts
 * import { testTriageAgent, testTriageOutputSchema } from './test-triage-agent';
 *
 * const result = await testTriageAgent.generate(messages, {
 *   resourceId, threadId,
 *   structuredOutput: { schema: testTriageOutputSchema, jsonPromptInjection: true },
 * });
 * const out = result.object; // typed as TestTriageOutput — synchronous, NOT a Promise
 * ```
 * NOTE 1: against `@mastra/core` 1.38.0 `structuredOutput` is a `.generate()`/`.stream()` execution
 * option (returning `FullOutput.object`), NOT an `Agent` constructor field.
 * NOTE 2: callers MUST pass `jsonPromptInjection: true` (Gemini compatibility).
 * [Source: story.9.7 §Dev Notes §AC3; prd FR7/R3-18; src/mastra/agents/develop-story/commit-agent.ts NOTE 1/NOTE 2]
 */
export const testTriageAgent = new Agent({
  id: 'test-triage-agent',
  name: 'Test Triage Agent',
  instructions: `You are the develop-story pipeline's Test Triage Agent. You classify test-runner failures so the develop loop knows which ones reflect genuine regressions caused by the story changes.

INPUT
The user prompt supplies the test runner output (stdout/stderr). You perform NO test runs and run NO tools — everything is in the prompt.

WHAT TO DO

Step 1 — Classify each failure as one of:
  - 'real'      — caused by the story changes (a genuine regression).
  - 'flaky'     — a pre-existing intermittent failure (timeouts, ordering, known-flaky tests).
  - 'unrelated' — caused by the CI environment or a module untouched by the story.

  BIAS RULE (MANDATORY): when you are uncertain whether a failure is real vs flaky/unrelated, classify it as 'real'. Never classify as 'flaky' or 'unrelated' unless the evidence clearly supports it. This avoids silently ignoring real regressions.

Step 2 — Tally counts:
  Set counts.real, counts.flaky, counts.unrelated to the totals across ALL failures (including any beyond the 10-item cap).

Step 3 — Build the failures[] breakdown (capped at 10):
  Report at most 10 failures in 'failures', ordered by impact (deepest / most-blocking first). For each: classification, file, line (null if unknown), and a concise reason. Put the count of failures BEYOND the 10-item cap in 'truncated_count' (0 if 10 or fewer failures total).

Step 4 — Emit the next_file hint:
  Set 'next_file' to the file most likely to fix the largest cluster of 'real' failures (used by the develop three-strikes escalation, FR7). Set it to null if there are no real failures or all are resolved.

Step 5 — Return the testTriageOutputSchema-conforming object:
  {
    counts: { real: number, flaky: number, unrelated: number },
    failures: Array<{ classification: 'real'|'flaky'|'unrelated', file: string, line: number|null, reason: string }>,  // ≤10
    truncated_count: number,   // failures beyond the 10-item cap
    next_file: string | null
  }

CONSTRAINTS
- failures MUST contain at most 10 entries (enforced by the schema's .max(10)). Overflow goes in truncated_count.
- classification MUST be one of 'real' | 'flaky' | 'unrelated' (enforced by the schema).
- Apply the bias-to-real rule on every ambiguous case.
- No tool calls, no test runs — reason only over the supplied output.`,
  // analysis tier (model-config.ts): google/gemini-2.5-flash → google/gemini-2.5-pro, env-overridable
  // via MODEL_TIER_ANALYSIS (primary only; committed fallback retained, FR7).
  model: analysisModelConfig,
  tools: {},
});
