import type { Step } from '@mastra/core/workflows';
import type { WorkItemDescriptor } from '../../pipeline/descriptor/work-item-descriptor';
// Story-flavoured composition — the descriptor layer (`pipelines/`) MAY import these at their current
// paths (the allowed `pipelines/` → story direction; only the generic `pipeline/` layer must never
// import `pipelines/`). [Source: story.14.4 Task 4; prd system topology 296-300]
import { reviewAgent } from '../../agents/develop-story/review-agent';
import { developAgent } from '../../agents/develop-story/develop-agent';
import { qaStoryAgent } from '../../agents/develop-story/qa-story-agent';
import { qaFixAgent } from '../../agents/develop-story/qa-fix-agent';
import { finaliseAgent } from '../../agents/develop-story/finalise-agent';
import { commitAgent } from '../../agents/develop-story/commit-agent';
import { resolveStoryStep } from './resolve-story-step';
import { deriveStoryBranch } from './resolve-story';
import { developStoryInputSchema } from './input-schema';
import { storyWritableSections } from './story-agent-fragments';

/**
 * `storyDescriptor` — the `WorkItemDescriptor` for the develop-STORY pipeline. It supplies the
 * work-item-specific contract values to `createDevelopPipeline` (FR4); the factory builds everything
 * generic from `pipeline/`. In Epic 14 this is the factory's sole consumer (a `taskDescriptor` is
 * prd.B / Epic 15).
 *
 * Each value abstracts the existing develop-story behaviour (NOT an invention):
 *   - `branchStrategy.workItemBranch` ⇐ `deriveStoryBranch` (`feature/story.{e}.{s}.{name}`)
 *   - `artifactNaming.report`         ⇐ `ensureReportForStory` (`story.{e}.{s}.implementation.{N}.md`)
 *   - `statusLifecycle`               ⇐ the `['in-progress','ready-for-review','accepted']` vocabulary
 *                                        the develop-loop status audit (R3-1) recognises
 *   - `writableSections`              ⇐ the FR6 authorized-story-update surface
 *   - `resolveStep`                   ⇐ `resolveStoryStep`
 *   - `agents`                        ⇐ the six hand-authored story agents (14.5 templatises them)
 *
 * [Source: story.14.4 Task 4 / AC3; index.ts agent set; develop skill §Authorized Story Updates]
 */
export const storyDescriptor: WorkItemDescriptor = {
  kind: 'story',
  artifactNaming: {
    // ensureReportForStory derives the run number {N} + `.implementation.{N}.md` suffix; the descriptor
    // abstracts only the base STEM (Story 15.3 / E3). Unconsumed on the story path today (the factory
    // defers the deterministic-step rewiring), so the reshape to a stem is behaviour-neutral (CR1).
    report: (ids) => (ids.kind === 'story' ? `story.${ids.epicId}.${ids.storyId}` : ''),
  },
  branchStrategy: {
    workItemBranch: deriveStoryBranch,
  },
  statusLifecycle: {
    inProgress: 'in-progress',
    readyForReview: 'ready-for-review',
    accepted: 'accepted',
  },
  // FR6 authorized-story-update surface (the doc sections develop/qa-fix agents may write). Sourced from
  // the single canonical list in `story-agent-fragments.ts` (14.5) — shared with the instruction
  // fragments so the prose section labels and the contract surface cannot drift apart.
  writableSections: [...storyWritableSections],
  // resolveStoryStep is a concrete Step; the contract types resolveStep as the opaque `Step`.
  resolveStep: resolveStoryStep as Step,
  agents: {
    review: reviewAgent,
    develop: developAgent,
    qa: qaStoryAgent,
    qaFix: qaFixAgent,
    finalise: finaliseAgent,
    commit: commitAgent,
  },
  // task.22 — the story-shaped input schema was relocated out of the generic `pipeline/state/input-schema.ts`
  // (now the work-item-neutral `pipelineInputSchema`). The descriptor now supplies it explicitly via the
  // 15.1 `inputSchema?` seam (mirroring `taskDescriptor`), so the assembled `developStoryWorkflow` keeps the
  // SAME runtime input schema — byte-equivalent (CR1). `stateSchema` is intentionally still omitted: its
  // factory `??` fallback is the neutral `workItemPipelineStateSchema` (== the historical story state).
  inputSchema: developStoryInputSchema,
};
