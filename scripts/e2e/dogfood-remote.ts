/**
 * Side-effectful dogfood remote helpers (task.71) — git pushes/queries + the octokit PR surface.
 *
 * The git-based teardown helpers (`authedDogfoodUrl`, `deleteRemoteBranch`,
 * `listDogfoodFeatureBranches`) moved here VERBATIM from `run-e2e-live.ts` (which imports them back —
 * no behaviour change); task.71 adds the PR-close + work-item-status surface the reset needs.
 *
 * tsx-only: imports `octokit`, which does not load under `node --experimental-strip-types` — keep
 * spec-covered logic in `dogfood-remote-core.ts`. Credentials resolve via the tracker-auth
 * `resolveSecret` seam (`resolveSecret('gamaroff','git-token')` → `CRED_GAMAROFF_GIT_TOKEN`) instead
 * of hand-read env vars; the authed URL is NEVER logged.
 */
import { execFileSync } from 'node:child_process';
import { Octokit } from 'octokit';
import { resolveSecret } from '../../src/mastra/pipeline/tracker/auth/secret-backend.ts';
import {
  DOGFOOD_BASE_BRANCH,
  DOGFOOD_CREDENTIALS_REF,
  DOGFOOD_OWNER,
  DOGFOOD_REPO,
  DOGFOOD_REPO_URL,
  parseFrontmatterStatus,
  parseLsRemoteHeads,
} from './dogfood-remote-core.ts';

/** The dogfood git token (may be absent — callers decide whether that is fatal). */
export function dogfoodToken(): string | undefined {
  return resolveSecret(DOGFOOD_CREDENTIALS_REF, 'git-token');
}

/**
 * Authed dogfood remote URL for push/query. NEVER logged (it embeds the token). Falls back to the
 * plain URL when no token is present (the caller guards against that first).
 */
export function authedDogfoodUrl(): string {
  const token = dogfoodToken();
  const user = resolveSecret(DOGFOOD_CREDENTIALS_REF, 'git-username') ?? 'x-access-token';
  if (!token) return DOGFOOD_REPO_URL;
  return `https://${encodeURIComponent(user)}:${encodeURIComponent(token)}@github.com/${DOGFOOD_OWNER}/${DOGFOOD_REPO}.git`;
}

/** Delete one pushed remote branch. `stdio: 'pipe'` + a redacted catch keep the authed URL out of logs. */
export function deleteRemoteBranch(branch: string): void {
  try {
    execFileSync('git', ['push', authedDogfoodUrl(), '--delete', branch], { stdio: 'pipe' });
    console.log(`  ↳ deleted remote dogfood branch: ${branch}`);
  } catch {
    console.warn(
      `  ⚠ could not delete remote dogfood branch ${branch} (already gone or auth issue)`,
    );
  }
}

/**
 * Branch discovery — sweep leftover heads matching `globs`. Used as the teardown fallback when run
 * state carries no branch, and by the reset's leftover-branch sweep. `git ls-remote` accepts multiple
 * refspec patterns.
 */
export function listDogfoodFeatureBranches(globs: string[]): string[] {
  try {
    const out = execFileSync('git', ['ls-remote', '--heads', authedDogfoodUrl(), ...globs], {
      stdio: ['ignore', 'pipe', 'ignore'],
    }).toString();
    return parseLsRemoteHeads(out);
  } catch {
    return [];
  }
}

/** One open PR on the dogfood remote, reduced to what the reset sweep needs. */
export interface DogfoodPr {
  number: number;
  headRef: string;
  baseRef: string;
  title: string;
}

/** Octokit against the dogfood repo — construction mirrors `tracker/github-factory.ts`. */
function dogfoodOctokit(): Octokit {
  const token = dogfoodToken();
  return new Octokit(token ? { auth: token } : {});
}

/** List open PRs on the dogfood remote (first 100 — the sandbox never accumulates more). */
export async function listOpenDogfoodPrs(): Promise<DogfoodPr[]> {
  const octokit = dogfoodOctokit();
  const res = await octokit.rest.pulls.list({
    owner: DOGFOOD_OWNER,
    repo: DOGFOOD_REPO,
    state: 'open',
    per_page: 100,
  });
  return res.data.map((pr) => ({
    number: pr.number,
    headRef: pr.head.ref,
    baseRef: pr.base.ref,
    title: pr.title,
  }));
}

/**
 * Close one dogfood PR (equivalent of the task.39 runbook's `gh pr close <num> --delete-branch`).
 * Branch deletion is delegated to {@link deleteRemoteBranch} (individually guarded, non-throwing);
 * the close itself throws on API failure so the caller can surface it.
 */
export async function closeDogfoodPr(
  pr: DogfoodPr,
  opts: { deleteBranch: boolean },
): Promise<void> {
  const octokit = dogfoodOctokit();
  await octokit.rest.pulls.update({
    owner: DOGFOOD_OWNER,
    repo: DOGFOOD_REPO,
    pull_number: pr.number,
    state: 'closed',
  });
  console.log(`  ↳ closed dogfood PR #${pr.number} (${pr.headRef} → ${pr.baseRef})`);
  if (opts.deleteBranch) deleteRemoteBranch(pr.headRef);
}

/**
 * Read the work item's frontmatter `status` from the dogfood BASE branch via the contents API.
 * Returns null when the file or its status line cannot be read (callers warn, not throw — the run
 * itself will halt legibly if the item is genuinely unresolvable).
 */
export async function fetchDogfoodWorkItemStatus(workItemRef: string): Promise<string | null> {
  try {
    const octokit = dogfoodOctokit();
    const res = await octokit.rest.repos.getContent({
      owner: DOGFOOD_OWNER,
      repo: DOGFOOD_REPO,
      path: workItemRef,
      ref: DOGFOOD_BASE_BRANCH,
    });
    const data = res.data as { content?: string; encoding?: string };
    if (!data.content) return null;
    const markdown = Buffer.from(data.content, 'base64').toString('utf8');
    return parseFrontmatterStatus(markdown);
  } catch {
    return null;
  }
}
