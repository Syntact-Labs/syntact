import { Agent } from '@mastra/core/agent';
import { analysisModelConfig } from '../model-config';
import { buildCommitInstructions } from '../../pipeline/agents/instruction-templates';
import { taskAgentFragments } from '../../pipelines/develop-task/task-agent-fragments';

export { commitOutputSchema, type CommitOutput } from '../shared/commit-output';

export const commitTaskAgent = new Agent({
  id: 'commit-task-agent',
  name: 'Commit Task Agent',
  instructions: buildCommitInstructions(taskAgentFragments),
  model: analysisModelConfig,
  tools: {},
});
