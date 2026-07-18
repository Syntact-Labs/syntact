import { z } from 'zod';
// Reuse the COMPOSED epic.14 schema (base + pipeline-mechanics + story-identity), NOT the bare base:
// every shared spine step declares `workItemPipelineStateSchema`, and under @mastra/core 1.38.0 a step
// commits setState writes only for fields in its own stateSchema (unknown keys stripped). Extending the
// bare `pipelineStateSchema` would drop the mechanics fields (reviewSkip, acCount, …) the shared
// develop/QA loop bodies write. So the task pipeline reuses the composed schema and ADDS task-identity
// fields. [Source: epic.15 escalation E1 → decision (b-refined); pipeline/state/work-item-extension.ts:11-26]
import { workItemPipelineStateSchema } from '../../pipeline/state/work-item-extension.ts';

/**
 * Develop-task durable state = the composed work-item pipeline state extended additively with the four
 * task-identity fields. Installed as the task workflow's stateSchema via the factory E1 seam
 * (`descriptor.stateSchema`). Additive-only superset of `workItemPipelineStateSchema` (CR2): no base,
 * mechanics, or story-identity field is removed or altered. Zod-only so it loads under
 * `node --experimental-strip-types`. The four fields mirror their story-identity siblings (taskId⇐storyId,
 * resolvedTaskFile⇐resolvedStoryFile, taskBranch⇐storyBranch, taskDir⇐storyDir); there is NO epicId/
 * epicBranch sibling — a task forks from `develop` (baseBranch) with no parent epic.
 * [Source: epic.15 §Story 15.1; pipeline/state/work-item-extension.ts:31-101]
 */
export const developTaskStateSchema = workItemPipelineStateSchema.extend({
  taskId: z
    .string()
    .optional()
    .describe(
      'Task number segment (e.g. "8"). Mirrors storyId; no epicId sibling (tasks have no parent epic).',
    ),
  resolvedTaskFile: z
    .string()
    .optional()
    .describe(
      'Clone-rooted path to the task doc after Phase-0 resolve (resolve-task step, Story 15.2). Mirrors resolvedStoryFile.',
    ),
  taskBranch: z
    .string()
    .optional()
    .describe(
      'Durable task branch (feature/task.{id}.{name}). Written by the create-branch stage; first read by ' +
        'the re-materialize gate to restore the in-progress checkout on resume (FR12a). Mirrors storyBranch.',
    ),
  taskDir: z
    .string()
    .optional()
    .describe(
      'Clone-rooted task directory — resolved INSIDE workingDir, never the framework cwd (FR21). Mirrors storyDir.',
    ),
});

export type DevelopTaskState = z.infer<typeof developTaskStateSchema>;
