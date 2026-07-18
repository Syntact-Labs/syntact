import { createDevelopPipeline } from '../../pipeline/factory/create-develop-pipeline';
import { taskDescriptor } from './task-descriptor';

/**
 * `developTaskWorkflow` — the develop-TASK pipeline, assembled purely by the factory (Story 15.4, FR1/FR4)
 * as `createDevelopPipeline(taskDescriptor)`, mirroring `develop-story-workflow.ts`. The factory consumes
 * the descriptor's `stateSchema`/`inputSchema` seam (15.1) so the workflow's state is
 * `developTaskStateSchema` and input is `developTaskInputSchema`; `workflowIdFor('task')` ⇒ id
 * `develop-task-workflow`. The spine (Phase -1 → Phase 0 → Stages 1–8), the four Epic-13 gates, the
 * bounded loops (MAX_ITER / MAX_QA_CYCLES), and the suspend/resume code paths are all REUSED from the
 * shared `pipeline/` layer, not re-implemented (NFR3). `developStoryWorkflow` is untouched (CR1/NFR5).
 * [Source: story.15.4 AC4; pipelines/develop-story/develop-story-workflow.ts]
 */
export const developTaskWorkflow = createDevelopPipeline(taskDescriptor);
