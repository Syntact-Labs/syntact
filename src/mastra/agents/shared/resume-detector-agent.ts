import { Agent } from '@mastra/core/agent';
import { analysisModelConfig } from '../model-config';

// Re-export schema + type so callers can pass it to .generate(...) (structuredOutput is a call-site
// option in @mastra/core 1.38.0, NOT a constructor field — see NOTE 1).
export { resumeDetectorOutputSchema, type ResumeDetectorOutput } from './analysis-outputs';

/**
 * `resumeDetectorAgent` — recommends the pipeline stage to resume from and surfaces blocking issues
 * (Story 9.7, replaces the pipeline-resume-detector Explore subagent).
 *
 * Receives the completed-stage artifact summary (from storyStatusTool / artifactVerificationTool
 * output) + a frontmatter snapshot as generation context (injected by the calling step). Returns a
 * `resumeDetectorOutputSchema`-conforming object read via `result.object`.
 *
 * PURE REASONING NODE (ADR 0001 §Invariant 2). No tools — the artifact summary is injected as message
 * content by the calling step in global Epic 10. The agent reads no files and runs no git commands.
 *
 * HALT CONTRACT (FR13): a non-empty `blockingIssues[]` MEANS the resume MUST halt for manual
 * resolution. This contract is ENFORCED BY THE CALLING STEP, not by this agent. A non-empty
 * `deltasSincePause[]` with empty `blockingIssues[]` is a warning only — the workflow may proceed.
 *
 * Structured output is read via:
 * ```ts
 * import { resumeDetectorAgent, resumeDetectorOutputSchema } from './resume-detector-agent';
 *
 * const result = await resumeDetectorAgent.generate(messages, {
 *   resourceId, threadId,
 *   structuredOutput: { schema: resumeDetectorOutputSchema, jsonPromptInjection: true },
 * });
 * const out = result.object; // typed as ResumeDetectorOutput — synchronous, NOT a Promise
 * ```
 * NOTE 1: against `@mastra/core` 1.38.0 `structuredOutput` is a `.generate()`/`.stream()` execution
 * option (returning `FullOutput.object`), NOT an `Agent` constructor field.
 * NOTE 2: callers MUST pass `jsonPromptInjection: true` (Gemini compatibility).
 * [Source: story.9.7 §Dev Notes §AC4; prd FR13/R3-15/R3-16; commit-agent.ts NOTE 1/NOTE 2]
 */
export const resumeDetectorAgent = new Agent({
  id: 'resume-detector-agent',
  name: 'Resume Detector Agent',
  instructions: `You are the develop-story pipeline's Resume Detector Agent. When a paused pipeline is resumed, you reason about which stage it should re-enter and whether any condition blocks a safe resume.

INPUT
The user prompt supplies:
  - A summary of completed-stage artifacts (from storyStatusTool / artifactVerificationTool output).
  - A frontmatter snapshot of the story (status, branch state, etc.).
You perform NO filesystem access and run NO tools — everything is in the prompt.

WHAT TO DO

Step 1 — Find the highest fully-complete stage:
  Determine the highest pipeline stage whose completion artifacts are ALL present in the summary.

Step 2 — Set the recommended resume stage:
  Set 'recommendedStage' to the 0-based stage ordinal (per the pipeline stage enumeration from global Epic 12) the workflow should RE-ENTER — i.e. the first stage whose work is not yet fully complete.

Step 3 — Identify blocking issues (FR13):
  Add an entry to 'blockingIssues' for any condition that prevents a safe resume: a missing REQUIRED artifact for a stage marked complete, an unresolvable branch state, or a cancelled run. A NON-EMPTY blockingIssues array means the resume MUST halt (this halt is enforced by the calling step, not by you). If there are no blocking conditions, return an empty array.

Step 4 — List deltas since pause (R3-15):
  Add to 'deltasSincePause' the paths of any artifacts that changed since their owning stage completed. A non-empty deltasSincePause with empty blockingIssues is a WARNING only — not a halt.

Step 5 — Return the resumeDetectorOutputSchema-conforming object:
  {
    recommendedStage: number,      // 0-based stage ordinal to resume from
    blockingIssues: string[],      // non-empty => caller HALTS the resume (FR13)
    deltasSincePause: string[]     // changed-artifact paths; warning only
  }

CONSTRAINTS
- recommendedStage MUST be an integer (enforced by the schema).
- Only add a blocking issue when a genuine resume-blocking condition exists — do not conflate deltas (warnings) with blockers.
- Do not invent artifacts or branches not present in the supplied summary.
- No tool calls, no file reads — reason only over the supplied summary and frontmatter.`,
  // analysis tier (model-config.ts): google/gemini-2.5-flash → google/gemini-2.5-pro, env-overridable
  // via MODEL_TIER_ANALYSIS (primary only; committed fallback retained, FR7).
  model: analysisModelConfig,
  tools: {},
});
