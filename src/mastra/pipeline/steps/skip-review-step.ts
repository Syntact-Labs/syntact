import { createStep } from '@mastra/core/workflows';
import { z } from 'zod';
import {
  appendStageTransition,
  ensureReportForStory,
} from '../../tools/develop-story/implementation-report';
import { withStageEvent } from '../state/stage-events';
import { workItemPipelineStateSchema } from '../state/work-item-extension';

/**
 * Stage 2a (skip arm) — skip-review (Story 10.2, Task 5).
 *
 * Pass-through for the `.branch()` skip path: reached only when `reviewSkipCheckStep` set
 * `reviewSkip === true` (story already promoted AND a review report exists on disk). It logs the
 * skip and (Story 11.4) appends the review stage transition — marking the `review` Pipeline-Progress
 * row resolved with a "skipped" note so the report reflects the skip arm just like the run arm. The
 * two branch arms (`skip-review` / `review-story`) converge on `developStep`. [Source: story.10.2 Task 5]
 */
export const skipReviewStep = createStep({
  id: 'skip-review',
  description:
    'Branch (skip arm): bypass the review agent — story already promoted with a review report.',
  inputSchema: z.object({}).passthrough(),
  outputSchema: z.object({ skipped: z.boolean() }),
  stateSchema: workItemPipelineStateSchema,
  execute: async ({ state, setState, mastra }) => {
    mastra.getLogger().info('review skipped — story already promoted with a review report');

    // `resolvedWorkItemFile` is the work-item-agnostic doc path (story OR task); the `?? resolvedStoryFile`
    // tail covers a pre-genericization snapshot (CR2). The `ensureReportForStory`/`storyFileAbs` helper
    // contract keeps its story-named params as a stable internal contract.
    const workItemFileAbs = state.resolvedWorkItemFile ?? state.resolvedStoryFile;
    const reportPath = workItemFileAbs
      ? ensureReportForStory({
          storyFileAbs: workItemFileAbs,
          epicId: state.epicId ?? '',
          storyId: state.workItemId ?? state.storyId ?? '',
          reportStem: state.reportBaseName,
          startedAt: new Date().toISOString(),
          existingReportPath: state.reportPath,
        })
      : state.reportPath;
    if (reportPath)
      appendStageTransition({
        reportPath,
        stage: 'review',
        progressNote: 'skipped — already reviewed',
      });

    await setState({ ...state, ...withStageEvent(state, 'skip-review'), reportPath });
    return { skipped: true };
  },
});
