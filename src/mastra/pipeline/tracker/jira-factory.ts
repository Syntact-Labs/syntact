// jiraTrackerFactory — the thin `TrackerAdapterFactory` (keyed `'jira'`) that constructs the real
// `jira.js` Version3 client and adapts it to the `JiraClient` seam (Epic 8, Story 8.3). This is the
// ONLY module that imports the `jira.js` runtime, mirroring how `github-factory.ts` is the thin
// wrapper that imports `octokit` while the spec'd core (`jira-adapter.ts`) stays runtime-free.
// Not unit-tested (like `github-factory.ts`); `tsc --noEmit` is its only gate.
//
// Deliberately NOT wired into `resolveTracker()`'s default factories map or `src/mastra/index.ts`
// here — registration into the pipeline is Story 8.5 / Epic 10. This story ships the factory as an
// importable value only (IV5: `src/mastra/index.ts` untouched).

import { Version3Client, type Version3Models } from 'jira.js';
import type { TrackerAdapterFactory } from './tracker-adapter';
import { makeJiraAdapter, type JiraClient } from './jira-adapter';

/**
 * Construct the Jira adapter from a resolved `TrackerContext`. The token + `jiraBaseUrl` are non-null
 * here — Story 8.1's `resolveTracker()` falls back to `noTrackerAdapter` on a null token, and
 * detection only routes to Jira when `jiraBaseUrl` is present. `jira.js`'s `Version3Client` is mapped
 * onto the minimal structural `JiraClient` subset the adapter calls (method names differ — `issues.*`
 * / `issueComments.*` — so each is wired explicitly rather than cast wholesale). Auth uses an OAuth2
 * access token; the exact credential shape is an 8.5 / 6.4 concern the seam is agnostic to.
 */
export const jiraTrackerFactory: TrackerAdapterFactory = (ctx) => {
  const v3 = new Version3Client({
    host: ctx.jiraBaseUrl ?? '',
    authentication: { oauth2: { accessToken: ctx.token ?? '' } },
  });

  const toBody = (body: unknown) => body as unknown as Version3Models.Document;

  const client: JiraClient = {
    getIssue: (key) =>
      v3.issues.getIssue({ issueIdOrKey: key, fields: ['status'] }) as unknown as ReturnType<
        JiraClient['getIssue']
      >,
    getComments: (key) =>
      v3.issueComments.getComments({ issueIdOrKey: key }) as unknown as ReturnType<
        JiraClient['getComments']
      >,
    addComment: (key, body) =>
      v3.issueComments.addComment({
        issueIdOrKey: key,
        comment: toBody(body),
      }) as unknown as ReturnType<JiraClient['addComment']>,
    updateComment: (key, id, body) =>
      v3.issueComments.updateComment({ issueIdOrKey: key, id, body: toBody(body) }),
    getTransitions: (key) =>
      v3.issues.getTransitions({ issueIdOrKey: key }) as unknown as ReturnType<
        JiraClient['getTransitions']
      >,
    doTransition: (key, transition) => v3.issues.doTransition({ issueIdOrKey: key, transition }),
  };

  return makeJiraAdapter(client, {
    token: ctx.token ?? '',
    jiraBaseUrl: ctx.jiraBaseUrl ?? '',
    logger: ctx.logger,
  });
};
