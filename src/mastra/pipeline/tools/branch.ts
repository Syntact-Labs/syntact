import { execFile } from 'node:child_process';
import { promisify } from 'node:util';

const execFileAsync = promisify(execFile);

// Relative-import-free on purpose (node:test caveat): collaborators are INJECTED and the
// error class is defined locally, so this module runs directly under
// `node --experimental-strip-types --test` without resolving sibling modules.
export class BranchToolError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'BranchToolError';
  }
}

/** Injectable git runner. Resolves with captured output; rejects on non-zero exit. */
export type GitRunner = (
  args: string[],
  cwd: string,
) => Promise<{ stdout: string; stderr: string }>;

export const defaultGitRunner: GitRunner = async (args, cwd) => {
  const { stdout, stderr } = await execFileAsync('git', args, { cwd });
  return { stdout, stderr };
};

const EPIC_PREFIX = 'feature/epic.';
const STORY_PREFIX = 'feature/story.';
const WORKITEM_PREFIX = 'feature/';

/** Build the canonical epic branch name from IDs (callers that hold IDs, not pre-built names). */
export function epicBranchName({ epic, name }: { epic: number | string; name: string }): string {
  return `${EPIC_PREFIX}${epic}.${name}`;
}

/** Build the canonical story branch name from IDs. */
export function storyBranchName({
  epic,
  story,
  name,
}: {
  epic: number | string;
  story: number | string;
  name: string;
}): string {
  return `${STORY_PREFIX}${epic}.${story}.${name}`;
}

/** True iff a local branch ref exists. Non-zero exit (absent) ⇒ false, never throws on a clean miss. */
async function branchExists(name: string, cwd: string, runGit: GitRunner): Promise<boolean> {
  try {
    await runGit(['show-ref', '--verify', '--quiet', `refs/heads/${name}`], cwd);
    return true;
  } catch {
    return false; // show-ref exits non-zero when the ref is absent
  }
}

export interface EnsureBranchesArgs {
  epicBranch: string;
  storyBranch: string;
  baseBranch: string;
  workingDir: string;
  runGit?: GitRunner;
}

export interface EnsureBranchesResult {
  epicBranch: string;
  storyBranch: string;
  baseBranch: string;
  createdEpicBranch: boolean;
  createdStoryBranch: boolean;
}

/**
 * Idempotently ensure the epic branch exists (cut from baseBranch) and create/checkout the story
 * branch from the epic branch ref. Per git-strategy CR5: story branches are NEVER based on develop.
 */
export async function ensureBranches({
  epicBranch,
  storyBranch,
  baseBranch,
  workingDir,
  runGit = defaultGitRunner,
}: EnsureBranchesArgs): Promise<EnsureBranchesResult> {
  // Guard: reject legacy `epic/epic.*` / malformed prefixes (IV2).
  if (!epicBranch.startsWith(EPIC_PREFIX)) {
    throw new BranchToolError(`epicBranch must start with "${EPIC_PREFIX}" (got "${epicBranch}")`);
  }
  if (!storyBranch.startsWith(STORY_PREFIX)) {
    throw new BranchToolError(
      `storyBranch must start with "${STORY_PREFIX}" (got "${storyBranch}")`,
    );
  }
  if (!baseBranch) throw new BranchToolError('baseBranch is required (no hard-coded develop)');

  // 1. Ensure epic branch from base (idempotent; never disturbs the current checkout).
  let createdEpicBranch = false;
  if (!(await branchExists(epicBranch, workingDir, runGit))) {
    await runGit(['branch', epicBranch, baseBranch], workingDir);
    createdEpicBranch = true;
  }

  // 2. Story branch ALWAYS starts from the epic branch ref — never develop (AC4).
  if (!(await branchExists(epicBranch, workingDir, runGit))) {
    throw new BranchToolError(
      `epic branch ${epicBranch} missing after ensure — refusing to base story on develop`,
    );
  }
  let createdStoryBranch = false;
  if (await branchExists(storyBranch, workingDir, runGit)) {
    await runGit(['checkout', storyBranch], workingDir); // safe under pre-existing branch (AC5)
  } else {
    await runGit(['checkout', '-b', storyBranch, epicBranch], workingDir);
    createdStoryBranch = true;
  }

  return { epicBranch, storyBranch, baseBranch, createdEpicBranch, createdStoryBranch };
}

export interface EnsureStandaloneBranchArgs {
  branch: string;
  baseBranch: string;
  workingDir: string;
  runGit?: GitRunner;
}

export interface EnsureStandaloneBranchResult {
  branch: string;
  baseBranch: string;
  created: boolean;
}

/**
 * Idempotently ensure a standalone work-item branch cut DIRECTLY from `baseBranch` — no parent epic
 * (the task / hotfix-style invariant, the inverse of `ensureBranches`' "story branches NEVER from
 * develop"). Added as a sibling so `ensureBranches` (and its 8 specs) stay untouched. Guards the
 * generic `feature/` prefix; checks out a pre-existing branch instead of failing (idempotent).
 * [Source: story.15.2 §AC2 (E2 escalation); story.15.2.plan §Task 6]
 */
export async function ensureStandaloneBranch({
  branch,
  baseBranch,
  workingDir,
  runGit = defaultGitRunner,
}: EnsureStandaloneBranchArgs): Promise<EnsureStandaloneBranchResult> {
  if (!branch.startsWith(WORKITEM_PREFIX)) {
    throw new BranchToolError(`branch must start with "${WORKITEM_PREFIX}" (got "${branch}")`);
  }
  if (!baseBranch) throw new BranchToolError('baseBranch is required (no hard-coded develop)');

  if (await branchExists(branch, workingDir, runGit)) {
    await runGit(['checkout', branch], workingDir); // safe under a pre-existing branch (idempotent)
    return { branch, baseBranch, created: false };
  }
  await runGit(['checkout', '-b', branch, baseBranch], workingDir);
  return { branch, baseBranch, created: true };
}
