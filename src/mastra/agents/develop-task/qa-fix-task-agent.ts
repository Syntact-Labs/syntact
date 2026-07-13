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
import { taskAgentFragments } from '../../pipelines/develop-task/task-agent-fragments';

// Re-export the UNCHANGED structured-output schema (shared with develop-story verbatim).
export { qaFixOutputSchema, type QaFixOutput } from '../shared/qa-fix-output';

/**
 * `qaFixTaskAgent` — the develop-TASK pipeline's QA-fix reasoning node. Identical construction and tool
 * set to `qaFixAgent`, built from `buildQaFixInstructions(taskAgentFragments)`.
 * [Source: agents/develop-story/qa-fix-agent.ts; story.15.4 AC2]
 */
export const qaFixTaskAgent = new Agent({
  id: 'qa-fix-task-agent',
  name: 'QA Fix Task Agent',
  // task.57 — append the workspace-skill steering fragment (parity with develop-story qaFixAgent) so the
  // model consults cloned skills via `workspace-skill` / `workspace-skill-read`, not `bash grep`.
  instructions: buildQaFixInstructions(taskAgentFragments) + workspaceSkillInstructionFragment,
  // code tier (model-config.ts): google/gemini-2.5-pro → google/gemini-2.5-flash on the funded
  // Google key, env-overridable via MODEL_TIER_CODE (primary only; committed fallback retained, FR7).
  model: codeModelConfig,
  tools: {
    alwaysLoadContextTool,
    storyStatusTool,
    artifactVerificationTool,
    qaCycleTool,
    runTestsTool,
    runCommandTool,
    writeFileTool,
    editFileTool,
    readFileTool,
    // task.57 — per-run target-repo skill discovery (parity with develop-story qaFixAgent, task.28/29).
    skillTool,
    skillReadTool,
  },
});
