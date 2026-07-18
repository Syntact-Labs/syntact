import path from 'node:path';
import { createStep } from '@mastra/core/workflows';
import { z } from 'zod';
import { withStageEvent } from '../state/stage-events';
import { workItemPipelineStateSchema } from '../state/work-item-extension';
import { computeReviewSkip } from './review-skip-check';

const reviewSkipCheckOutputSchema = z.discriminatedUnion('ok', [
  z.object({ ok: z.literal(true), reviewSkip: z.boolean() }),
  z.object({ ok: z.literal(false), blockingIssues: z.array(z.string()) }),
]);

/**
 * Stage 2a — review-skip-check (Story 10.2, Task 4).
 *
 * Reads the work-item-agnostic identity (`resolvedWorkItemFile` / `workItemId`, with `epicId` when a
 * story run supplies one) from STATE — written at Phase 0 by `resolveStoryStep`/`resolveTaskStep` —
 * evaluates the FR5 skip matrix via the pure `computeReviewSkip` helper, and
 * writes the resulting `reviewSkip` boolean to state. The `.branch()` immediately after routes to
 * `skipReviewStep` (reviewSkip === true) or `reviewStoryStep` (reviewSkip !== true).
 *
 * `inputSchema` is a passthrough — under Mastra `inputData` is the PREVIOUS step's output
 * (createBranchStep's `{ ok, storyBranch }` union), NOT state; the values this step needs come from
 * `state`. On an unresolved Phase 0 it returns a blocking `{ ok: false }` outcome rather than
 * throwing, mirroring `reviewStoryStep`. [Source: story.10.2 Task 4 / review.1 I1/I2; FR21]
 */
export const reviewSkipCheckStep = createStep({
  id: 'review-skip-check',
  description:
    'Stage 2a: evaluate the FR5 status × review-report matrix and write reviewSkip to state for the .branch() that follows.',
  inputSchema: z.object({}).passthrough(),
  outputSchema: reviewSkipCheckOutputSchema,
  stateSchema: workItemPipelineStateSchema,
  execute: async ({ state, setState }) => {
    // `resolvedWorkItemFile`/`workItemId` are the work-item-agnostic identity fields (story OR task),
    // written at Phase 0 by `resolveStoryStep`/`resolveTaskStep`; the `?? resolvedStoryFile` / `?? storyId`
    // tails cover a pre-genericization snapshot (CR2). On a task run the story-named fields stay unwritten
    // (tasks have no parent epic), so reading the neutral fields here is what lets the skip matrix run for
    // tasks — mirroring `resumeDetectorGateStep`, which reads `verifyArtifacts` the same way. `epicId` is
    // story-only and optional: `computeReviewSkip` keys the report scan off the work-item dir, so a missing
    // epic simply yields no `story.{epic}.{story}.…` match (the same behaviour the resume gate accepts).
    // The `computeReviewSkip`/`storyFileAbs` helper contract keeps its story-named params as a stable
    // internal contract.
    const resolvedFile = state.resolvedWorkItemFile ?? state.resolvedStoryFile;
    const workItemId = state.workItemId ?? state.storyId;
    if (!resolvedFile || !workItemId) {
      const missing = [!resolvedFile && 'resolvedWorkItemFile', !workItemId && 'workItemId'].filter(
        Boolean,
      );
      return {
        ok: false as const,
        blockingIssues: [
          `review-skip-check: ${missing.join(', ')} unset (Phase 0 did not resolve)`,
        ],
      };
    }

    const workItemDirAbs = path.dirname(resolvedFile);
    const reviewSkip = computeReviewSkip({
      storyFileAbs: resolvedFile,
      storyDirAbs: workItemDirAbs,
      epicId: state.epicId ?? '',
      storyId: workItemId,
    });

    await setState({ ...state, reviewSkip, ...withStageEvent(state, 'review-skip-check') });
    return { ok: true as const, reviewSkip };
  },
});
