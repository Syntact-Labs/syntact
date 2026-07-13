import { Agent } from '@mastra/core/agent';
import { alwaysLoadContextTool } from '../../tools/develop-story/always-load-context-tool';
import { storyStatusTool } from '../../tools/develop-story/story-status-tool';
import { artifactVerificationTool } from '../../tools/develop-story/artifact-verification-tool';
import { qaCycleTool } from '../../tools/develop-story/qa-cycle-tool';
import { runTestsTool } from '../../pipeline/tools/run-tests-tool';
import { runCommandTool } from '../../pipeline/tools/run-command-tool';
import { writeFileTool, editFileTool, readFileTool } from '../../pipeline/tools/file-edit-tools';
import {
  skillTool,
  skillReadTool,
  workspaceSkillInstructionFragment,
} from '../../pipeline/tools/skill-tools';
import { codeModelConfig } from '../model-config';
import { buildQaFixInstructions } from '../../pipeline/agents/instruction-templates';
import { storyAgentFragments } from '../../pipelines/develop-story/story-agent-fragments';

// Re-export schema + type so callers can pass it to .generate(...) (structuredOutput is a call-site
// option in @mastra/core 1.38.0, NOT a constructor field — see NOTE 1).
export { qaFixOutputSchema, type QaFixOutput } from '../shared/qa-fix-output';

/**
 * `qaFixAgent` — the develop-story pipeline's QA-fix reasoning node (the action sibling of
 * `qaStoryAgent`, 9.3: where 9.3 produces the gate, 9.4 acts on it).
 *
 * Consumes a QA gate object (`top_issues[]`, `nfr_validation`, `gate` verdict — provided by the
 * caller, typically the preceding `qaStoryAgent` run), prioritises the dev-owned issues, applies
 * targeted code fixes inside the per-run clone (workingDir / FR21) using the sandbox-bound tools
 * (NFR9), runs the post-fix test suite, and RETURNS a structured report. It always emits
 * `clarifications[]` (Step-2a fix-approach ambiguity) and records its autonomous fix-approach
 * decision in `fixApproach` (D1) — it never pauses for human input (FR19); whether the pipeline
 * suspends on the clarifications is the optional `qa-clarifications` gate's concern (Epic 13).
 *
 * PURE REASONING NODE (ADR 0001). The agent applies fixes in the sandbox and reports; it holds NO
 * gate-write, tracker, or commit tools. It NEVER writes/modifies the gate YAML — gate ownership stays
 * with `qaStoryAgent`. The bounded ≤N QA loop, per-cycle commit/push, report-exclusion, and re-review
 * scheduling are deterministic Epic 10 concerns, not agent-callable here.
 *
 * Structured output is read via:
 * ```ts
 * import { qaFixOutputSchema } from './qa-fix-agent';
 *
 * const result = await qaFixAgent.generate(prompt, {
 *   requestContext,                                  // MUST carry workingDir (FR21) + sandbox (NFR9)
 *   structuredOutput: { schema: qaFixOutputSchema, jsonPromptInjection: true },
 * });
 * const out = result.object;                         // typed as QaFixOutput — synchronous, NOT a Promise
 * ```
 * NOTE 1: against `@mastra/core` 1.38.0 `structuredOutput` is a `.generate()`/`.stream()` execution
 * option (returning `FullOutput.object`), NOT an `Agent` constructor field — same pattern as
 * `reviewAgent` (9.1) / `developAgent` (9.2) / `qaStoryAgent` (9.3).
 * NOTE 2: callers MUST pass `jsonPromptInjection: true`. Plain `structuredOutput: { schema }` fails on
 * Gemini ("Function calling with a response mime type: 'application/json' is unsupported") because
 * Mastra would send tools + a JSON response mime type in one request; the separate-`model` structuring
 * pass was evaluated and rejected (see qa-story-agent NOTE 2 / task.75). `requestContext` MUST carry `workingDir` (FR21)
 * AND the live `sandbox` handle (NFR9). The gate object is injected via the prompt — it is NOT fetched
 * autonomously (the caller already holds `out.gate` from the preceding qaStoryAgent run).
 * [Source: src/mastra/agents/develop-story/qa-story-agent.ts NOTE 1/NOTE 2; story.9.4 §API Specifications]
 */
export const qaFixAgent = new Agent({
  id: 'qa-fix-agent',
  name: 'QA Fix Agent',
  instructions: buildQaFixInstructions(storyAgentFragments) + workspaceSkillInstructionFragment,
  // code tier (model-config.ts): deepseek/deepseek-v4-pro → google/gemini-2.5-flash fallback,
  // env-overridable via MODEL_TIER_CODE (primary only; committed fallback retained, FR7).
  model: codeModelConfig,
  tools: {
    alwaysLoadContextTool,
    storyStatusTool,
    artifactVerificationTool,
    qaCycleTool,
    runTestsTool,
    runCommandTool,
    // Task 2 (F1) — FR6-guarded source file-edit surface; runCommandTool stays for codemods.
    writeFileTool,
    editFileTool,
    readFileTool,
    // Task 28 — per-run target-repo skill discovery (.agents/skills/; resolved off requestContext).
    skillTool,
    skillReadTool,
  },
});
