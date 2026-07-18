import type { Step } from '@mastra/core/workflows';
import type { WorkItemDescriptor } from '../../pipeline/descriptor/work-item-descriptor';
import { taskArtifactNaming } from './task-artifact-naming'; // Story 15.3
import { taskBranchStrategy } from './task-branch-strategy'; // Story 15.2
import { resolveTaskStep } from './resolve-task-step'; // Story 15.2
import { developTaskStateSchema } from './state'; // Story 15.1
import { developTaskInputSchema } from './input-schema'; // Story 15.2 (def) + 15.1 (seam)
import { taskWritableSections } from './task-agent-fragments';
import { reviewTaskAgent } from '../../agents/develop-task/review-task-agent';
import { developTaskAgent } from '../../agents/develop-task/develop-task-agent';
import { qaTaskAgent } from '../../agents/develop-task/qa-task-agent';
import { qaFixTaskAgent } from '../../agents/develop-task/qa-fix-task-agent';
import { finaliseTaskAgent } from '../../agents/develop-task/finalise-task-agent';
import { commitTaskAgent } from '../../agents/develop-task/commit-task-agent';

/**
 * `taskDescriptor` — the `WorkItemDescriptor` for the develop-TASK pipeline (Story 15.4, the convergence
 * point). It assembles the pieces 15.1–15.3 delivered plus this story's agent fragments + six agents, and
 * is the sole input to `createDevelopPipeline(taskDescriptor)` (FR1/FR2). The factory builds everything
 * generic from the `pipeline/` layer; this descriptor supplies only the work-item specifics:
 *   - `artifactNaming`  ⇐ `taskArtifactNaming` (15.3 — report stem `task.{id}`)
 *   - `branchStrategy`  ⇐ `taskBranchStrategy` (15.2 — `deriveTaskBranch`, `hasParentBranch: false`)
 *   - `statusLifecycle` ⇐ the task triple (= story values; `normalizeStatus` maps the task vocabulary to it)
 *   - `writableSections`⇐ `taskWritableSections` (FR9(b) task write surface)
 *   - `resolveStep`     ⇐ `resolveTaskStep` (15.2 — Phase-0 task-ref resolve)
 *   - `agents`          ⇐ the six task agents (15.4 AC2, built from the shared templates)
 *   - `stateSchema`     ⇐ `developTaskStateSchema` (15.1 seam — task state superset)
 *   - `inputSchema`     ⇐ `developTaskInputSchema` (15.1 seam + 15.2 def — `taskRef`-shaped)
 *
 * Imports follow the allowed `pipelines/` → `pipeline/` direction only; no `pipeline/` module imports a
 * task concept. [Source: story.15.4 AC3 / Task 4; pipelines/develop-story/story-descriptor.ts]
 */
export const taskDescriptor: WorkItemDescriptor = {
  kind: 'task',
  artifactNaming: taskArtifactNaming,
  branchStrategy: taskBranchStrategy,
  // `ready-for-development` is intentionally NOT in this triple: it is the review-promotion target
  // (`reviewTaskAgent` sets it in Step 2), not a state the develop LOOP audits against — the loop only
  // ever leaves a doc in-progress / ready-for-review / accepted (the R3-1 audit set). `normalizeStatus`
  // still maps `Ready for Development → ready-for-development` for the review surface. (task.16 / L1)
  statusLifecycle: {
    inProgress: 'in-progress',
    readyForReview: 'ready-for-review',
    accepted: 'accepted',
  },
  // FR6/FR9(b) task write surface — sourced from the single canonical list in `task-agent-fragments.ts`
  // (shared with the instruction fragments so the prose section labels and the contract surface cannot drift).
  writableSections: [...taskWritableSections],
  // resolveTaskStep is a concrete Step; the contract types resolveStep as the opaque `Step`.
  resolveStep: resolveTaskStep as Step,
  agents: {
    review: reviewTaskAgent,
    develop: developTaskAgent,
    qa: qaTaskAgent,
    qaFix: qaFixTaskAgent,
    finalise: finaliseTaskAgent,
    commit: commitTaskAgent,
  },
  // 15.1 seam fields — the factory installs these as the workflow's state/input schemas (via `??`).
  stateSchema: developTaskStateSchema,
  inputSchema: developTaskInputSchema,
};
