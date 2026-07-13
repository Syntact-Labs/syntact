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
import { taskAgentFragments } from '../../pipelines/develop-task/task-agent-fragments';

// Re-export the UNCHANGED structured-output schema (shared with develop-story verbatim).
export { developOutputSchema, type DevelopOutput } from '../shared/develop-output';

/**
 * `developTaskAgent` — the develop-TASK pipeline's code-editing reasoning node. Identical construction
 * and tool set to `developAgent` (the tools resolve paths via requestContext/repoRoot — work-item-
 * agnostic), built from `buildDevelopInstructions(taskAgentFragments)`. [Source: agents/develop-story/develop-agent.ts; story.15.4 AC2]
 */
export const developTaskAgent = new Agent({
  id: 'develop-task-agent',
  name: 'Develop Task Agent',
  // task.57 — append the workspace-skill steering fragment (parity with develop-story's developAgent) so
  // the model calls the `workspace-skill` / `workspace-skill-read` tools to consult cloned skills instead
  // of `bash grep`-ing the vendored `.agents/skills` tree (which the tool-call defect dropped silently).
  instructions: buildDevelopInstructions(taskAgentFragments) + workspaceSkillInstructionFragment,
  // code tier (model-config.ts): google/gemini-2.5-pro → google/gemini-2.5-flash on the funded
  // Google key, env-overridable via MODEL_TIER_CODE (primary only; committed fallback retained, FR7).
  model: codeModelConfig,
  tools: {
    alwaysLoadContextTool,
    planFreshnessTool,
    storyStatusTool,
    runTestsTool,
    devRecordTool,
    writeFileTool,
    editFileTool,
    readFileTool,
    // task.57 — per-run target-repo skill discovery (parity with develop-story developAgent, task.28/29).
    skillTool,
    skillReadTool,
  },
});
