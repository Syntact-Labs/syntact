import { existsSync } from 'node:fs';
import { rm } from 'node:fs/promises';
import { join } from 'node:path';
// Type-only imports — erased by Node's native type-stripping, so this module stays free of
// runtime relative imports and its co-located spec keeps running under `node --test` (the
// 6.1/6.2 caveat). Mirrors provision.ts, which type-only-imports GitCredential the same way.
import type { WorkspaceSandbox } from '@mastra/core/workspace';
import type { GitCredential } from '../tracker/auth/git-auth';
import type { SandboxProvider } from './sandbox';

/**
 * Secret-free error taxonomy for the re-materialize gate. Every message is safe to surface to
 * an operator (no token, no authenticated URL) — see NFR8.
 */
export class RematerializeError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'RematerializeError';
  }
}

/**
 * The R3-14 HALT: the story branch is absent on `origin` after a clean re-clone (e.g. it was
 * deleted following a premature merge). A deliberate, non-retryable block for manual recovery.
 */
export class BranchAbsentError extends RematerializeError {
  // Explicit field (not a constructor parameter property) — Node's strip-only type mode
  // (`--experimental-strip-types`, used by `npm test`) does not support parameter properties.
  readonly branch: string;
  constructor(branch: string) {
    super(
      `Story branch '${branch}' is absent on origin after re-clone — manual recovery required.`,
    );
    this.name = 'BranchAbsentError';
    this.branch = branch;
  }
}

/**
 * Injected git runner: `(args, cwd) => { stdout, stderr }`. The thin gate step passes a real
 * `node:child_process` `execFile` runner; the spec passes a real host runner against a `file://`
 * fixture. Injecting (rather than importing) keeps this module relative-import-free for node:test.
 */
export type GitRunner = (
  args: string[],
  cwd: string,
) => Promise<{ stdout: string; stderr: string }>;

/**
 * Injected clone seam (Story 6.2 `cloneRepo`). Typed to the real `cloneRepo` parameter shape so
 * the gate step can pass it without a cast. `credential` is the resolved Story 6.4 `GitCredential`
 * (type-only import → erased at runtime).
 */
export type CloneRepo = (opts: {
  repoUrl: string;
  baseBranch: string;
  workingDir: string;
  credential?: GitCredential;
}) => Promise<void>;

/**
 * Injected sandbox factory (Story 6.3 `createRunSandbox`). `provider` matches the real
 * `SandboxProvider` union so the real factory is assignable under `strictFunctionTypes`.
 */
export type CreateRunSandbox = (opts: {
  workingDir: string;
  provider?: SandboxProvider;
}) => WorkspaceSandbox;

/**
 * Deterministic readiness probe (no agent, no LLM). The working tree is ready when the directory
 * exists, carries a clone (`<workingDir>/.git`), AND has `storyBranch` checked out. Any failure to
 * read the current branch (not a usable git tree) reports not-ready, driving the cold re-clone path.
 */
export async function isWorkingTreeReady(opts: {
  workingDir: string;
  storyBranch: string;
  git: GitRunner;
}): Promise<boolean> {
  const { workingDir, storyBranch, git } = opts;
  if (!workingDir || !existsSync(workingDir) || !existsSync(join(workingDir, '.git'))) return false;
  try {
    const { stdout } = await git(['rev-parse', '--abbrev-ref', 'HEAD'], workingDir);
    return stdout.trim() === storyBranch;
  } catch {
    return false; // not a usable git tree → fall through to the cold re-clone path
  }
}

/**
 * Cold-resume reconstruction (FR12a Phase -1 re-run): clear any stale partial dir, credentialed
 * re-clone, `git fetch origin`, `git checkout storyBranch`, then bind a fresh per-run sandbox.
 *
 * Safe because every stage pushes its commits to `origin` at each stage boundary — only
 * uncommitted work can be lost. A `git checkout` failure means the branch is gone from `origin`
 * → `BranchAbsentError` (R3-14). The resolved credential is forwarded to `cloneRepo` only; it is
 * never logged or returned.
 */
export async function reMaterialize(opts: {
  repoUrl: string;
  baseBranch: string;
  storyBranch: string;
  workingDir: string;
  credential?: GitCredential;
  cloneRepo: CloneRepo;
  git: GitRunner;
  createRunSandbox: CreateRunSandbox;
  provider?: SandboxProvider;
}): Promise<{ sandbox: WorkspaceSandbox }> {
  const {
    repoUrl,
    baseBranch,
    storyBranch,
    workingDir,
    credential,
    cloneRepo,
    git,
    createRunSandbox,
    provider,
  } = opts;
  // `git clone` refuses a non-empty target. A cold resume may leave a partial dir behind, so clear
  // it first (no-op when the path is already missing). Mirrors 6.2's "clone into a fresh path".
  await rm(workingDir, { recursive: true, force: true });
  await cloneRepo({ repoUrl, baseBranch, workingDir, credential });
  // 6.2's cloneRepo is a `--single-branch --branch baseBranch` clone, so its fetch refspec covers
  // only baseBranch. Fetch the story branch EXPLICITLY (a bare `git fetch origin` would not widen
  // the refspec) and check out FETCH_HEAD — deterministic regardless of the clone's refspec. A
  // missing branch on origin makes the fetch (or checkout) fail → BranchAbsentError (R3-14).
  try {
    await git(['fetch', 'origin', storyBranch], workingDir);
    await git(['checkout', '-B', storyBranch, 'FETCH_HEAD'], workingDir);
  } catch {
    throw new BranchAbsentError(storyBranch);
  }
  const sandbox = createRunSandbox({ workingDir, provider });
  await sandbox.start?.();
  return { sandbox };
}
