import { Agent } from '@mastra/core/agent';
import { alwaysLoadContextTool } from '../../tools/develop-story/always-load-context-tool';
import { planFreshnessTool } from '../../tools/develop-story/plan-freshness-tool';
import { storyStatusTool } from '../../tools/develop-story/story-status-tool';
import { runTestsTool } from '../../pipeline/tools/run-tests-tool';
import { devRecordTool } from '../../tools/develop-story/dev-record-tool';
import { writeFileTool, editFileTool, readFileTool } from '../../pipeline/tools/file-edit-tools';
import {
  skillTool,
  skillReadTool,
  workspaceSkillInstructionFragment,
} from '../../pipeline/tools/skill-tools';
import { codeModelConfig } from '../model-config';
import { buildDevelopInstructions } from '../../pipeline/agents/instruction-templates';
import { storyAgentFragments } from '../../pipelines/develop-story/story-agent-fragments';

// Re-export schema + type so callers can pass it to .generate(...)
export { developOutputSchema, type DevelopOutput } from '../shared/develop-output';

/**
 * `developAgent` — the develop-story pipeline's code-editing reasoning node.
 *
 * Performs one iteration of code-editing work toward the acceptance criteria inside the
 * per-run sandbox, using only its authorised tool set. It never holds tracker or commit tools
 * (ADR 0001 — those side-effects stay deterministic). It reports completion via a structured
 * output object read by the caller as `result.object`.
 *
 * Structured output is read via:
 * ```ts
 * const result = await developAgent.generate(prompt, {
 *   requestContext,                               // MUST carry workingDir (FR21) + sandbox + workspace (NFR9)
 *   structuredOutput: { schema: developOutputSchema, jsonPromptInjection: true },
 * });
 * const out = result.object;                      // typed as DevelopOutput
 * ```
 * NOTE: callers MUST pass `jsonPromptInjection: true`. Plain `structuredOutput: { schema }` fails on a
 * tool-using agent: Gemini rejects tools + a JSON response mime in one request, and DeepSeek rejects the
 * `json_schema` response_format entirely ("This response_format type is unavailable now"). Injecting the
 * schema into the prompt sidesteps both. [Source: qa-story-agent.ts NOTE 2; DeepSeek json_mode docs]
 * NOTE: against `@mastra/core` 1.38.0 `structuredOutput` is a `.generate()`/`.stream()` execution
 * option (returning `FullOutput.object`), NOT an `Agent` constructor field.
 * [Source: src/mastra/agents/develop-story/review-agent.ts; architecture/concepts/coding-standards.md#agents]
 */
export const developAgent = new Agent({
  id: 'develop-agent',
  name: 'Develop Agent',
  instructions: buildDevelopInstructions(storyAgentFragments) + workspaceSkillInstructionFragment,
  // code tier (model-config.ts): google/gemini-2.5-pro → google/gemini-2.5-flash on the funded
  // Google key, env-overridable via MODEL_TIER_CODE (primary only; committed fallback retained, FR7).
  model: codeModelConfig,
  tools: {
    alwaysLoadContextTool,
    planFreshnessTool,
    storyStatusTool,
    runTestsTool,
    devRecordTool,
    // Task 2 (F1) — FR6-guarded source file-edit surface (NFR9: workspace fs, not host process).
    writeFileTool,
    editFileTool,
    readFileTool,
    // Task 28 — per-run target-repo skill discovery (.agents/skills/; resolved off requestContext).
    skillTool,
    skillReadTool,
  },
});
