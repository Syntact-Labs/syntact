import { Agent } from '@mastra/core/agent';
import { alwaysLoadContextTool } from '../../tools/develop-story/always-load-context-tool';
import { storyStatusTool } from '../../tools/develop-story/story-status-tool';
import { artifactVerificationTool } from '../../tools/develop-story/artifact-verification-tool';
import { qaCycleTool } from '../../tools/develop-story/qa-cycle-tool';
import { runTestsTool } from '../../pipeline/tools/run-tests-tool';
import {
  skillTool,
  skillReadTool,
  workspaceSkillInstructionFragment,
} from '../../pipeline/tools/skill-tools';
import { reviewModelConfig } from '../model-config';
import { buildQaInstructions } from '../../pipeline/agents/instruction-templates';
import { taskAgentFragments } from '../../pipelines/develop-task/task-agent-fragments';

// Re-export the UNCHANGED structured-output schema (shared with develop-story verbatim).
export { qaAgentOutputSchema, type QaAgentOutput } from '../shared/qa-gate-output';

/**
 * `qaTaskAgent` — the develop-TASK pipeline's QA reasoning node. Identical construction and tool set to
 * `qaStoryAgent`, built from `buildQaInstructions(taskAgentFragments)` so the prose frames the TASK DoD;
 * picks up `task.{id}.gate.*` via the gate-pattern fragment. Output gate schema unchanged.
 * [Source: agents/develop-story/qa-story-agent.ts; story.15.4 AC2]
 */
export const qaTaskAgent = new Agent({
  id: 'qa-task-agent',
  name: 'QA Task Agent',
  // task.57 — append the workspace-skill steering fragment so the QA agent consults cloned skills via the
  // `workspace-skill` / `workspace-skill-read` tools instead of `bash grep` against the vendored tree.
  instructions: buildQaInstructions(taskAgentFragments) + workspaceSkillInstructionFragment,
  // review tier (model-config.ts): google/gemini-2.5-flash → google/gemini-2.5-pro, env-overridable
  // via MODEL_TIER_REVIEW (primary only; committed fallback retained, FR7).
  model: reviewModelConfig,
  tools: {
    alwaysLoadContextTool,
    storyStatusTool,
    artifactVerificationTool,
    qaCycleTool,
    runTestsTool,
    // task.57 — per-run target-repo skill discovery (task.28/29).
    skillTool,
    skillReadTool,
  },
});
