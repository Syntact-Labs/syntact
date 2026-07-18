/**
 * Fetch a pull request's unified diff via the GitHub REST API (task.109).
 *
 * The live eval capture (`run-e2e-live.ts`) originally diffed the local working clone, but the develop
 * workflow sweeps that clone before `run.start()` returns — so by capture time there is no clone to diff.
 * The pushed feature branch + its PR still exist on the remote at that point (teardown deletes them only in
 * the later `finally`), so the robust, clone-independent capture is the PR diff from the API. This module is
 * shared by the runner's capture fallback and the standalone `eval-grade-pr.ts` scorer.
 *
 * Script-layer module (uses global `fetch`); never imported by the strip-types-safe `src/mastra/evals/*`.
 */

/** Parse the PR number from a GitHub PR URL (`.../pull/76`). Returns null when it doesn't match. */
export function parsePrNumber(prUrl: string | undefined | null): number | null {
  if (!prUrl) return null;
  const m = prUrl.match(/\/pull\/(\d+)(?:$|[/?#])/);
  return m ? Number(m[1]) : null;
}

/**
 * Fetch a PR's unified diff (`Accept: application/vnd.github.diff`), authed with the given token. Throws on
 * a non-2xx response (the caller decides whether that is fatal). The token is never logged.
 */
export async function fetchPrDiff(opts: {
  owner: string;
  repo: string;
  number: number;
  token: string;
}): Promise<string> {
  const res = await fetch(
    `https://api.github.com/repos/${opts.owner}/${opts.repo}/pulls/${opts.number}`,
    {
      headers: {
        Authorization: `Bearer ${opts.token}`,
        Accept: 'application/vnd.github.diff',
        'X-GitHub-Api-Version': '2022-11-28',
        'User-Agent': 'syntact-eval-harness',
      },
    },
  );
  if (!res.ok) {
    throw new Error(`GitHub PR diff fetch failed: ${res.status} ${res.statusText}`);
  }
  return res.text();
}
