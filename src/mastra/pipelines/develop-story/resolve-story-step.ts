import { createStep } from '@mastra/core/workflows';
import { z } from 'zod';
import { withStageEvent } from '../../pipeline/state/stage-events';
import { safeParseWorkItemDoD } from '../../pipeline/state/work-item-dod';
import {
  createRealFsOps,
  readTrackerIssueRef,
} from '../../pipeline/steps/resolve-work-item-common';
import { repoRoot } from '../../pipeline/tools/repo-root';
import { deriveStoryBranch, resolveStoryRef } from './resolve-story';
import { developStoryStateSchema } from './state';

const resolveStoryOutputSchema = z.discriminatedUnion('ok', [
  z.object({
    ok: z.literal(true),
    storyFile: z.string(),
    storyDir: z.string(),
    epicId: z.string(),
    storyId: z.string(),
    epicBranch: z.string(),
  }),
  z.object({ ok: z.literal(false), blockingIssues: z.array(z.string()) }),
]);

/** Real `node:fs`-backed filesystem operations injected into the pure `resolveStoryRef` helper. */
const realFsOps = createRealFsOps(/^story\.\d+\.\d+\./);

/**
 * Phase-0 story-ref resolve step (Story 10.1 stub → completed in Story 12.2).
 *
 * Reads `storyRef` from the run input (`developStoryInputSchema`, via `getInitData`) and the per-run
 * clone root via the FR21 seam `repoRoot(requestContext)`, then resolves the story file + epic/story
 * IDs + story dir + epic branch through the pure `resolveStoryRef` helper. On success it writes
 * `resolvedStoryFile`, `storyDir`, `epicId`, `storyId`, `epicBranch`, and `storyBranch` to state so
 * Stage 1 (`create-branch`) can cut the branches. On any `{ ok:false }` (unresolved ref, missing
 * `epic:` field, epic-file-not-found, terminal/unexpected status) it realises the settled HALT —
 * `setState({ terminalReason:'halt' })` FIRST so cleanup PRESERVES the snapshot (D2), then `bail` so
 * NO branch/tracker side-effect runs. [Source: story.12.2 §AC1–AC6; resume-detector-gate-step.ts:178-191]
 */
export const resolveStoryStep = createStep({
  id: 'resolve-story',
  description:
    'Phase 0: resolve the storyRef into a clone-rooted story file + epic/story IDs + epic branch.',
  inputSchema: z.object({}).passthrough(),
  outputSchema: resolveStoryOutputSchema,
  stateSchema: developStoryStateSchema,
  execute: async ({ getInitData, state, setState, requestContext, bail }) => {
    const input = getInitData<{ storyRef?: string }>();
    const storyRef = input?.storyRef;
    if (!storyRef) {
      await setState({
        ...state,
        terminalReason: 'halt',
        ...withStageEvent(state, 'resolve-story'),
      });
      return bail({
        ok: false as const,
        blockingIssues: ['resolve-story: storyRef missing from run input'],
      });
    }

    const workingDir = repoRoot(requestContext); // FR21 seam — never process.cwd()
    const resolved = resolveStoryRef(storyRef, workingDir, realFsOps);
    if (!resolved.ok) {
      // terminalReason='halt' FIRST so cleanup PRESERVES the snapshot (D2), then bail before any stage.
      await setState({
        ...state,
        terminalReason: 'halt',
        ...withStageEvent(state, 'resolve-story'),
      });
      return bail(resolved);
    }

    const storyBranch = state.storyBranch ?? deriveStoryBranch(resolved.storyFile) ?? undefined;
    // task.27 — resolved.storyFile is ALREADY absolute (resolvedAbs) — no path.join.
    // safeParseWorkItemDoD never throws; undefined when no `dod-json` block ⇒ Static Gate fallback.
    const workItemDod = safeParseWorkItemDoD(resolved.storyFile) ?? undefined;
    // Read the real tracker issue (github_issue / jira_key) from the story frontmatter so downstream
    // tracker calls signal the LINKED issue — never a digit fabricated from the storyId / branch name
    // (which would mutate a nonexistent or unrelated issue's board). Mirrors the develop-task path.
    const trackerIssueRef = readTrackerIssueRef(resolved.storyFile, realFsOps) ?? undefined;
    await setState({
      ...state,
      resolvedStoryFile: resolved.storyFile,
      storyDir: resolved.storyDir,
      epicId: resolved.epicId,
      storyId: resolved.storyId,
      epicBranch: resolved.epicBranch,
      storyBranch,
      trackerIssueRef,
      // Work-item-agnostic identity fields (genericization) — written alongside the story-named
      // siblings so the shared spine reads `resolvedWorkItemFile ?? resolvedStoryFile` etc. On a story
      // run the two carry identical values; the story-named fields remain for back-compat + cosmetics.
      resolvedWorkItemFile: resolved.storyFile,
      workItemId: resolved.storyId,
      workItemDir: resolved.storyDir,
      workItemKind: 'story',
      ...withStageEvent(state, 'resolve-story'),
      workItemDod,
    });

    return {
      ok: true as const,
      storyFile: resolved.storyFile,
      storyDir: resolved.storyDir,
      epicId: resolved.epicId,
      storyId: resolved.storyId,
      epicBranch: resolved.epicBranch,
    };
  },
});
