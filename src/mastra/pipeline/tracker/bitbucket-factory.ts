// bitbucketTrackerFactory — the thin `TrackerAdapterFactory` (keyed `'bitbucket'`) that constructs the
// real `fetch`-based Bitbucket Cloud REST v2 client and adapts it to the `BitbucketClient` seam (Epic 8,
// Story 8.4). This is the ONLY module that performs real `fetch`, mirroring how `github-factory.ts`
// imports `octokit` and `jira-factory.ts` imports `jira.js` while the spec'd cores stay runtime-free.
// Bitbucket rides the global `fetch` (Node ≥22.13) — NO new dependency (the cleanest provider).
// Not unit-tested (like `github-factory.ts` / `jira-factory.ts`); `tsc --noEmit` is its only gate.
//
// Deliberately NOT wired into `resolveTracker()`'s default factories map or `src/mastra/index.ts`
// here — registration into the pipeline is Story 8.5 / Epic 10. This story ships the factory as an
// importable value only (IV4: `src/mastra/index.ts` untouched).

import type { TrackerAdapterFactory } from './tracker-adapter';
import { makeBitbucketAdapter, type BitbucketClient } from './bitbucket-adapter';

const BASE = 'https://api.bitbucket.org/2.0';

/** Wider wire shape the factory reads to filter open PRs by branch pair (the adapter's `BitbucketPr`
 *  carries no branch fields — the head→base filter is the factory's job, per story Task 3). */
interface BitbucketPrWire {
  id: number;
  links: { html: { href: string } };
  source?: { branch?: { name?: string } };
  destination?: { branch?: { name?: string } };
}

/**
 * Construct the Bitbucket adapter from a resolved `TrackerContext`. The token + `repoOwner` (workspace)
 * + `repoName` (repo_slug) are non-null here — Story 8.1's `resolveTracker()` falls back to
 * `noTrackerAdapter` on a null token, and detection only routes to Bitbucket when the repo URL host is
 * `bitbucket.org`. Every request carries `Authorization: Bearer <token>` (never logged) and
 * `Content-Type: application/json`. The seam stays flat/provider-agnostic (`head`/`base`, `body`);
 * this factory is the only place that translates to Bitbucket's wire shape
 * (`head`→`source.branch.name`, `base`→`destination.branch.name`, `body`→`description`).
 */
export const bitbucketTrackerFactory: TrackerAdapterFactory = (ctx) => {
  const ws = ctx.repoOwner ?? ''; // Bitbucket workspace
  const slug = ctx.repoName ?? ''; // Bitbucket repo_slug
  const headers = {
    Authorization: `Bearer ${ctx.token ?? ''}`,
    'Content-Type': 'application/json',
  };
  const repo = `${BASE}/repositories/${ws}/${slug}`;

  const json = async (res: Response): Promise<unknown> => {
    if (!res.ok) throw new Error(`Bitbucket ${res.status}`);
    return res.json();
  };

  const client: BitbucketClient = {
    // List open PRs and filter to the head→base pair (the seam's contract — the adapter trusts this
    // and does not re-filter). Bitbucket returns `source`/`destination` branch names on each PR.
    listOpenPullRequests: async ({ head, base }) => {
      const data = (await json(await fetch(`${repo}/pullrequests?state=OPEN`, { headers }))) as {
        values?: BitbucketPrWire[];
      };
      const values = (data.values ?? [])
        .filter((pr) => pr.source?.branch?.name === head && pr.destination?.branch?.name === base)
        .map((pr) => ({ id: pr.id, links: pr.links }));
      return { values };
    },
    createPullRequest: async ({ title, body, head, base }) => {
      const created = (await json(
        await fetch(`${repo}/pullrequests`, {
          method: 'POST',
          headers,
          body: JSON.stringify({
            title,
            description: body,
            source: { branch: { name: head } },
            destination: { branch: { name: base } },
          }),
        }),
      )) as BitbucketPrWire;
      return { id: created.id, links: created.links };
    },
    listPRComments: async (prId) => {
      const data = (await json(
        await fetch(`${repo}/pullrequests/${prId}/comments`, { headers }),
      )) as { values?: { id: number; content: { raw: string } }[] };
      return { values: data.values ?? [] };
    },
    createPRComment: async (prId, raw) => {
      const created = (await json(
        await fetch(`${repo}/pullrequests/${prId}/comments`, {
          method: 'POST',
          headers,
          body: JSON.stringify({ content: { raw } }),
        }),
      )) as { id: number };
      return { id: created.id };
    },
    updatePRComment: async (prId, commentId, raw) =>
      json(
        await fetch(`${repo}/pullrequests/${prId}/comments/${commentId}`, {
          method: 'PUT',
          headers,
          body: JSON.stringify({ content: { raw } }),
        }),
      ),
  };

  return makeBitbucketAdapter(client, ctx);
};
