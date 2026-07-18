import { createDevelopPipeline } from '../../pipeline/factory/create-develop-pipeline';
import { storyDescriptor } from './story-descriptor';

/**
 * `developStoryWorkflow` — the develop-story pipeline, re-expressed (Story 14.4, FR4) as
 * `createDevelopPipeline(storyDescriptor)`. The factory (`pipeline/factory/create-develop-pipeline.ts`)
 * assembles the exact spine that was previously inline in `workflows/develop-story/develop-story-workflow.ts`,
 * byte-equivalently — the workflow id stays `develop-story-workflow` (CR1), the input schema stays
 * `developStoryInputSchema`, the state schema stays the composed work-item schema, and the run/resume
 * API is identical. `src/mastra/index.ts` registers this same `developStoryWorkflow` handle (NFR5).
 *
 * Producing the next pipeline is now supplying a descriptor, not authoring a workflow. The old inline
 * assembly at `workflows/develop-story/develop-story-workflow.ts` is removed (no shim). [Source: prd FR4
 * lines 154-156, CR1 lines 189-191, NFR5; story.14.4 AC3 / Task 5]
 */
export const developStoryWorkflow = createDevelopPipeline(storyDescriptor);
