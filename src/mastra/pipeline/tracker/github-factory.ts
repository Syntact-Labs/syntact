// githubTrackerFactory — the thin `TrackerAdapterFactory` (keyed `'github'`) that constructs the
// real `octokit` client and adapts it to the `GitHubClient` seam (Epic 8, Story 8.2). This is the
// ONLY module that imports the `octokit` runtime, mirroring how `branch-tool.ts` is the thin wrapper
// that imports its sibling library while the spec'd core (`github-adapter.ts`) stays runtime-free.
// Not unit-tested (like `branch-tool.ts`); `tsc --noEmit` is its only gate.
//
// Deliberately NOT wired into `resolveTracker()`'s default factories map or `src/mastra/index.ts`
// here — registration into the pipeline is Story 8.5 / Epic 10. This story ships the factory as an
// importable value only (IV4: `src/mastra/index.ts` untouched).

import { Octokit } from 'octokit';
import type { TrackerAdapterFactory } from './tracker-adapter';
import { makeGithubAdapter, type GitHubClient } from './github-adapter';

/**
 * Construct the GitHub adapter from a resolved `TrackerContext`. The token is non-null here — Story
 * 8.1's `resolveTracker()` falls back to `noTrackerAdapter` on a null token, so the factory is only
 * reached with a usable token. `octokit`'s runtime is a structural superset of `GitHubClient`, so it
 * is cast through the shared subset. `projectBoardNumber` is supplied by the 8.5 wiring (read from the
 * clone's `project.yml`); absent here, the adapter defaults to the issue's first board.
 */
export const githubTrackerFactory: TrackerAdapterFactory = (ctx) => {
  const octokit = new Octokit({ auth: ctx.token ?? undefined });
  const client = octokit as unknown as GitHubClient;
  return makeGithubAdapter(client, {
    repoOwner: ctx.repoOwner ?? '',
    repoName: ctx.repoName ?? '',
    projectBoardNumber: ctx.projectBoardNumber,
    logger: ctx.logger,
  });
};
