import { Agent } from '@mastra/core/agent';
import { alwaysLoadContextTool } from '../../tools/develop-story/always-load-context-tool';
import { storyStatusTool } from '../../tools/develop-story/story-status-tool';
import { storyEditTool } from '../../tools/develop-story/story-edit-tool';
import { artifactVerificationTool } from '../../tools/develop-story/artifact-verification-tool';
import { qaCycleTool } from '../../tools/develop-story/qa-cycle-tool';
// task.55 — give finalise read access to the work-item document BODY (not just status). Resolves the
// per-run clone via the `workspace` seam already on requestContext (bind-sandbox-step), mirroring developAgent.
import { readFileTool } from '../../pipeline/tools/file-edit-tools';
import { reviewModelConfig } from '../model-config';
import { buildFinaliseInstructions } from '../../pipeline/agents/instruction-templates';
import { taskAgentFragments } from '../../pipelines/develop-task/task-agent-fragments';

// Re-export the UNCHANGED structured-output schema (shared with develop-story verbatim).
export { finaliseOutputSchema, type FinaliseOutput } from '../shared/finalise-output';

/**
 * `finaliseTaskAgent` — the develop-TASK pipeline's acceptance-gate reasoning node. Identical
 * construction and tool set to `finaliseAgent`, built from `buildFinaliseInstructions(taskAgentFragments)`
 * (the AC-traceability dimension uses the task `criteriaLabel`). [Source: agents/develop-story/finalise-agent.ts; story.15.4 AC2]
 */
export const finaliseTaskAgent = new Agent({
  id: 'finalise-task-agent',
  name: 'Finalise Task Agent',
  instructions: buildFinaliseInstructions(taskAgentFragments),
  // review tier (model-config.ts): google/gemini-2.5-flash → google/gemini-2.5-pro, env-overridable
  // via MODEL_TIER_REVIEW (primary only; committed fallback retained, FR7).
  model: reviewModelConfig,
  tools: {
    alwaysLoadContextTool,
    storyStatusTool,
    storyEditTool,
    artifactVerificationTool,
    qaCycleTool,
    readFileTool,
  },
});
