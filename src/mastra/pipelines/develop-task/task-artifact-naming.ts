import type { ArtifactNaming } from '../../pipeline/descriptor/work-item-descriptor';

/**
 * `taskArtifactNaming` — the `ArtifactNaming` slice of the (Story 15.4) `taskDescriptor`. Supplies the
 * implementation-report STEM only: `task.{id}` → `ensureReportForStory` appends `.implementation.{N}.md`
 * to produce `task.{id}.implementation.{N}.md` co-located in the task directory (FR3).
 *
 * NOT here:
 *  - the gate pattern `task.{id}.gate.*.yml` — supplied via Story 15.4's agent fragments
 *    (`AgentArtifactNaming.gateFilePattern`), not `descriptor.artifactNaming`.
 *  - `qa` / `bug` / `dod` / `review` `task.{id}.*` paths — permitted by the generic, already
 *    work-item-agnostic `pipeline/tools/workspace-path-guard.ts` (task.2 regression, CR4); no guard edit.
 *
 * The `report` callback receives `WorkItemReportIds`; narrow on `kind: 'task'` for the task stem.
 * [Source: develop-task skill step-0 (task.{id}.implementation.{N}.md); step-7 (task.{id}.dod)]
 */
export const taskArtifactNaming: ArtifactNaming = {
  report: (ids) => (ids.kind === 'task' ? `task.${ids.taskId}` : ''),
};
