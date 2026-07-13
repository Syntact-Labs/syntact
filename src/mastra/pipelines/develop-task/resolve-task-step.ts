import { createStep } from '@mastra/core/workflows';
import { z } from 'zod';
import { withStageEvent } from '../../pipeline/state/stage-events';
import { safeParseWorkItemDoD } from '../../pipeline/state/work-item-dod';
import { createRealFsOps } from '../../pipeline/steps/resolve-work-item-common';
import { repoRoot } from '../../pipeline/tools/repo-root';
import { deriveTaskBranch, readTrackerIssueRef, resolveTaskRef } from './resolve-task';
import { developTaskStateSchema } from './state';
import { taskDocHeadings, taskWritableSections } from './task-agent-fragments';
import { taskArtifactNaming } from './task-artifact-naming';

const resolveTaskOutputSchema = z.discriminatedUnion('ok', [
  z.object({
    ok: z.literal(true),
    taskFile: z.string(),
    taskDir: z.string(),
    taskId: z.string(),
    taskBranch: z.string(),
  }),
  z.object({ ok: z.literal(false), blockingIssues: z.array(z.string()) }),
]);

/**
 * Real `node:fs`-backed filesystem operations injected into the pure `resolveTaskRef` helper. Mirrors
 * `resolve-story-step.ts`'s `realFsOps`, but the `grepFrontmatter` candidate filter matches task files
 * (`/^task\.\d+\./`) instead of story files.
 */
const realFsOps = createRealFsOps(/^task\.\d+\./);

/**
 * Phase-0 task-ref resolve step (Story 15.2) — the task sibling of `resolveStoryStep`.
 *
 * Reads `taskRef` from the run input (`developTaskInputSchema`, via `getInitData`) and the per-run clone
 * root via the FR21 seam `repoRoot(requestContext)`, then resolves the task file + id + dir + branch
 * through the pure `resolveTaskRef` helper. On success it writes `resolvedTaskFile`, `taskId`, `taskDir`,
 * `taskBranch`, `workItemBranch` (= `taskBranch`), and the GENERIC work-item identity fields
 * `resolvedWorkItemFile` / `workItemId` / `workItemDir` (= the task file / id / dir) so the shared
 * pipeline steps (develop-loop-body, review-skip-check, create-pr, finalise) can locate the task doc via
 * the neutral `resolvedWorkItemFile ?? resolvedStoryFile` read path — without the task pipeline writing
 * into any story-named field. `storyBranch` and `epicBranch` are NOT written (`workItemBranch` covers the
 * branch seam; tasks have no parent epic). On any `{ ok:false }` (unresolved / ambiguous / terminal / unexpected status) it
 * realises the settled HALT — `setState({ terminalReason:'halt' })` FIRST so cleanup PRESERVES the
 * snapshot (D2), then `bail` so NO branch/tracker side-effect runs.
 * [Source: story.15.2 §AC4; resolve-story-step.ts:77-124; story.15.2.plan §Task 3]
 */
export const resolveTaskStep = createStep({
  id: 'resolve-task',
  description:
    'Phase 0: resolve the taskRef into a clone-rooted task file + task id + dir + branch (no parent epic).',
  inputSchema: z.object({}).passthrough(),
  outputSchema: resolveTaskOutputSchema,
  stateSchema: developTaskStateSchema,
  execute: async ({ getInitData, state, setState, requestContext, bail }) => {
    const input = getInitData<{ taskRef?: string }>();
    const taskRef = input?.taskRef;
    if (!taskRef) {
      await setState({
        ...state,
        terminalReason: 'halt',
        ...withStageEvent(state, 'resolve-task'),
      });
      return bail({
        ok: false as const,
        blockingIssues: ['resolve-task: taskRef missing from run input'],
      });
    }

    const workingDir = repoRoot(requestContext); // FR21 seam — never process.cwd()

    // FR9(b) (Story 15.4) — publish the task write surface + doc-heading labels on the work-item-neutral
    // requestContext seam so the (work-item-agnostic) dev-record tool writes the TASK doc headings
    // ('Implementation Record', 'Progress Tracking', …) instead of the hardcoded story headings. The
    // story path never sets these ⇒ the dev-record tool defaults to the story set (byte-equivalent).
    requestContext.set('docWritableSections', [...taskWritableSections]);
    requestContext.set('docHeadings', { ...taskDocHeadings });

    const resolved = resolveTaskRef(taskRef, workingDir, realFsOps);
    if (!resolved.ok) {
      // terminalReason='halt' FIRST so cleanup PRESERVES the snapshot (D2), then bail before any stage.
      await setState({
        ...state,
        terminalReason: 'halt',
        ...withStageEvent(state, 'resolve-task'),
      });
      return bail(resolved);
    }

    const taskBranch =
      state.taskBranch ?? deriveTaskBranch(resolved.taskFile) ?? resolved.taskBranch;
    // task.27 — resolved.taskFile is ALREADY absolute (resolvedAbs, resolve-task.ts) — no path.join.
    // safeParseWorkItemDoD never throws; undefined when no `dod-json` block ⇒ Static Gate fallback.
    const workItemDod = safeParseWorkItemDoD(resolved.taskFile) ?? undefined;
    // Read the real tracker issue number (github_issue / jira_key) from the task frontmatter so
    // downstream tracker calls use the correct issue ref instead of a digit from the branch name.
    const trackerIssueRef = readTrackerIssueRef(resolved.taskFile, realFsOps) ?? undefined;
    await setState({
      ...state,
      resolvedTaskFile: resolved.taskFile,
      taskId: resolved.taskId,
      taskDir: resolved.taskDir,
      taskBranch,
      workItemDod,
      trackerIssueRef,
      // Generic, work-item-agnostic branch field read by the generalized create-branch / create-pr
      // steps (E2). Dual-written alongside the typed `taskBranch`; never the story-named fields.
      workItemBranch: taskBranch,
      // Work-item-agnostic identity fields (genericization) — the task sibling of the workItemBranch
      // seam. The shared spine reads `resolvedWorkItemFile ?? resolvedStoryFile` (and id/dir
      // equivalents), so writing the neutral fields here lets the develop loop, review-skip-check,
      // create-pr, and finalise locate the TASK doc without the task pipeline ever writing into the
      // story-named fields. `storyBranch` / `epicId` / `epicBranch` stay unwritten (tasks have no
      // parent epic; the branch seam is covered by `workItemBranch` above).
      resolvedWorkItemFile: resolved.taskFile,
      workItemId: resolved.taskId,
      workItemDir: resolved.taskDir,
      workItemKind: 'task',
      // Work-item report stem (E3) — the single site the descriptor's naming authority is consumed.
      // Read by the 7 report call sites as `ensureReportForStory({ reportStem })` ⇒
      // `task.{id}.implementation.{N}.md`. Keeps the generic `pipeline/` layer descriptor-free.
      reportBaseName: taskArtifactNaming.report({ kind: 'task', taskId: resolved.taskId }),
      ...withStageEvent(state, 'resolve-task'),
    });

    return {
      ok: true as const,
      taskFile: resolved.taskFile,
      taskDir: resolved.taskDir,
      taskId: resolved.taskId,
      taskBranch,
    };
  },
});
