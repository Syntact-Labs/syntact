import { createStep } from '@mastra/core/workflows';
import { z } from 'zod';
import {
  appendStageTransition,
  ensureReportForStory,
} from '../../tools/develop-story/implementation-report';
// Story 14.4 (Task 2) — the work-item branch derivation is supplied by the factory via
// `descriptor.branchStrategy` (FR3), replacing the static `deriveStoryBranch` import.
import type { BranchStrategy } from '../descriptor/work-item-descriptor';
import { withStageEvent } from '../state/stage-events';
import { workItemPipelineStateSchema } from '../state/work-item-extension';
import { ensureBranches, ensureStandaloneBranch } from '../tools/branch';
import { repoRoot } from '../tools/repo-root';
import { resolveTrackerAdapter, signalStartHook } from '../tracker/tracker-hooks';

const createBranchOutputSchema = z.discriminatedUnion('ok', [
  z.object({ ok: z.literal(true), storyBranch: z.string() }),
  z.object({ ok: z.literal(false), blockingIssues: z.array(z.string()) }),
]);

/**
 * Stage 1 — create-branch (Story 10.1, Task 5).
 *
 * Deterministic side-effect step (ADR 0001): invokes the `branchTool` git logic DIRECTLY from step
 * code (never via agent tool-use) to ensure the epic branch and cut the story branch from it on the
 * per-run clone. It calls the tool's extracted pure helper `ensureBranches(...)` rather than
 * `branchTool.execute(...)`: under `@mastra/core` 1.38.0 a tool's `.execute` is typed for the full
 * agent/tool `ToolExecutionContext` (with a required `observe` helper) that workflow-step scope
 * cannot synthesise — `ensureBranches` is exactly what `branchTool.execute` wraps, so this is the
 * same deterministic operation, fully ADR-0001-compliant, with clean types (IV3). The FR21 clone
 * root is resolved via the `repoRoot(requestContext)` seam, mirroring the tool. Fires
 * `signalStartHook` (non-blocking, FR16) on the resolved tracker adapter, then writes the confirmed
 * `storyBranch` back to state. [Source: story.10.1 Task 5; ADR 0001; src/mastra/pipeline/tools/branch-tool.ts]
 *
 * Story 14.4 (Task 2) — re-expressed as a factory parameterized by `descriptor.branchStrategy` so the
 * work-item branch name is derived from the descriptor (FR3), not a statically-imported story helper.
 * Byte-identical to the prior `createBranchStep` object when called with the story branch strategy
 * (`branchStrategy.workItemBranch === deriveStoryBranch`).
 */
export const createCreateBranchStep = (branchStrategy: BranchStrategy) =>
  createStep({
    id: 'create-branch',
    description:
      'Stage 1: ensure the epic branch and cut the story branch from it (deterministic, ADR 0001).',
    inputSchema: z.object({}).passthrough(),
    outputSchema: createBranchOutputSchema,
    stateSchema: workItemPipelineStateSchema,
    execute: async ({ state, setState, requestContext }) => {
      const epicBranch = state.epicBranch;
      // Generic, work-item-agnostic branch resolution (E2): prefer the generic `workItemBranch`, then
      // the story-named `storyBranch`, then derive from the resolved work-item file. `resolvedWorkItemFile`
      // is the neutral identity field (story OR task); the `?? resolvedStoryFile` tail covers a
      // pre-genericization snapshot (CR2). Story path is byte-equivalent — for a story, `workItemBranch`
      // is unset until this step writes it, so this falls through to `storyBranch` exactly as before. [Story 15.2]
      const resolvedWorkItemFile = state.resolvedWorkItemFile ?? state.resolvedStoryFile;
      const workItemBranch =
        state.workItemBranch ??
        state.storyBranch ??
        (resolvedWorkItemFile ? branchStrategy.workItemBranch(resolvedWorkItemFile) : null);
      if (!workItemBranch) {
        return {
          ok: false as const,
          blockingIssues: [`create-branch: cannot derive a work-item branch (no branch state)`],
        };
      }

      console.log(`[pipeline:stage-1] create-branch — ${workItemBranch}`);
      const workingDir = repoRoot(requestContext); // FR21 seam — never process.cwd()
      let resultBranch: string;
      if (branchStrategy.hasParentBranch === false) {
        // Task (no parent epic): cut the branch directly from baseBranch via the no-epic sibling.
        const r = await ensureStandaloneBranch({
          branch: workItemBranch,
          baseBranch: state.baseBranch ?? 'develop',
          workingDir,
        });
        resultBranch = r.branch;
      } else {
        // Story (default): epic→story, byte-equivalent with the prior `ensureBranches` call.
        if (!epicBranch) {
          return {
            ok: false as const,
            blockingIssues: [
              `create-branch: missing branch inputs (epicBranch=unset, workItemBranch=${workItemBranch})`,
            ],
          };
        }
        const r = await ensureBranches({
          epicBranch,
          storyBranch: workItemBranch,
          baseBranch: state.baseBranch ?? 'develop',
          workingDir,
        });
        resultBranch = r.storyBranch;
      }

      // Non-blocking work-started signal (FR16); a missing adapter no-ops via noTrackerAdapter.
      const adapter = resolveTrackerAdapter(requestContext);
      // issueRef = the REAL linked tracker issue (trackerIssueRef, from frontmatter github_issue /
      // jira_key — written by both resolve steps) or '' when none is linked. We DON'T fall back to
      // workItemId / storyId / the branch name: those are work-item ids (e.g. `task.1`, `8.2`), not
      // issue numbers — `issueNumber()` would extract a digit and signal a nonexistent or unrelated
      // issue. Empty ⇒ the adapter logs "no linked tracker issue — skipping" (debug) and skips the API
      // call (FR16, non-blocking).
      await signalStartHook(adapter, undefined, {
        issueRef: state.trackerIssueRef ?? '',
      });

      // Story 11.4 — bootstrap the audit-trail report at the FIRST stage that runs so a HALT before the
      // develop loop still leaves a report, then append the create-branch stage transition.
      // `resolvedWorkItemFile` is the work-item-agnostic doc path (story OR task); the `?? resolvedStoryFile`
      // tail covers a pre-genericization snapshot (CR2). The `storyFileAbs` helper key stays story-named.
      const reportPath = resolvedWorkItemFile
        ? ensureReportForStory({
            storyFileAbs: resolvedWorkItemFile,
            epicId: state.epicId ?? '',
            storyId: state.workItemId ?? state.storyId ?? '',
            reportStem: state.reportBaseName,
            startedAt: new Date().toISOString(),
            existingReportPath: state.reportPath,
          })
        : state.reportPath;
      if (reportPath) appendStageTransition({ reportPath, stage: 'create-branch' });

      // Keep writing `storyBranch` (output-schema field name + downstream readers) AND the generic
      // `workItemBranch` (read by create-pr / resume-run). The output-schema field name `storyBranch`
      // is intentionally left as-is to avoid rippling the discriminated union / downstream chain.
      await setState({
        ...state,
        storyBranch: resultBranch,
        workItemBranch: resultBranch,
        ...withStageEvent(state, 'create-branch'),
        reportPath,
      });
      return { ok: true as const, storyBranch: resultBranch };
    },
  });
