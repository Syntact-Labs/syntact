import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { stat, mkdir } from 'node:fs/promises';
import path from 'node:path';
// Type-only import — erased at runtime, so this module stays relative-import-free and its
// co-located spec keeps running under Node's native test runner (6.2 caveat).
import type { GitCredential } from '../tracker/auth/git-auth';

const execFileAsync = promisify(execFile);

export class ProvisionError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ProvisionError';
  }
}

/**
 * Injectable git runner. Defaults to the real `git` child process; tests pass a spy to assert
 * the (secret-bearing) clone URL without a real network clone (Story 6.4 IV1).
 */
export type GitRunner = (args: string[]) => Promise<void>;

const defaultGitRunner: GitRunner = async (args) => {
  // GIT_TERMINAL_PROMPT=0 — never block on an interactive username/password prompt. A missing or
  // unauthorized credential then fails fast with a non-zero exit (caught + scrubbed below) instead
  // of hanging the dev server on stdin. [NFR8 defence-in-depth]
  await execFileAsync('git', args, { env: { ...process.env, GIT_TERMINAL_PROMPT: '0' } });
};

export interface CloneArgs {
  repoUrl: string;
  baseBranch: string;
  workingDir: string;
  /**
   * Optional resolved git credential (Story 6.4). When supplied, the clone authenticates over
   * HTTPS using a token-bearing URL. Defaults to `undefined`, so Story 6.2's unauthenticated
   * `file://` fixture clone is unchanged (backward-compatible additive change).
   */
  credential?: GitCredential;
  /** Injectable git runner (tests pass a spy). Defaults to the real `git`. */
  runGit?: GitRunner;
}

/**
 * Build an HTTPS clone URL carrying the credential. SECRET-BEARING — transient use only; never
 * log or persist the return value. Mirrors `toAuthenticatedUrl` in
 * `pipeline/tracker/auth/git-auth.ts` (the canonical shaper); kept inline so this module
 * stays relative-import-free. `provision.spec.ts` asserts the output equals the canonical
 * shaper's, so the two cannot silently diverge.
 */
function authenticatedCloneUrl(repoUrl: string, cred: GitCredential): string {
  const u = new URL(repoUrl);
  u.username = encodeURIComponent(cred.username);
  u.password = encodeURIComponent(cred.token);
  return u.toString();
}

/**
 * Host-side clone of repoUrl@baseBranch into workingDir. Story 6.3 re-homes this into the
 * bound sandbox; Story 6.4 adds credentialsRef-resolved auth (the optional `credential`).
 * No target-repo CODE runs here.
 */
export async function cloneRepo({
  repoUrl,
  baseBranch,
  workingDir,
  credential,
  runGit = defaultGitRunner,
}: CloneArgs): Promise<void> {
  await mkdir(path.dirname(workingDir), { recursive: true });
  const cloneUrl = credential ? authenticatedCloneUrl(repoUrl, credential) : repoUrl;
  try {
    await runGit(['clone', '--branch', baseBranch, '--single-branch', cloneUrl, workingDir]);
  } catch (err) {
    let reason = err instanceof Error ? err.message : String(err);
    // Defence-in-depth (NFR8): git may echo the authenticated remote URL (token included) in
    // its error. Scrub the token before it can reach the ProvisionError message. The error
    // itself only ever names the BARE repoUrl — never the secret-bearing URL.
    if (credential) {
      reason = reason
        .split(credential.token)
        .join('***')
        .split(encodeURIComponent(credential.token))
        .join('***');
    }
    throw new ProvisionError(`Clone of ${repoUrl}@${baseBranch} failed: ${reason}`);
  }
}

/** CR6 MVP gate: the clone must carry a docs/ DIRECTORY. Throws ProvisionError otherwise. */
export async function assertDocsTree(workingDir: string): Promise<void> {
  const docsPath = path.join(workingDir, 'docs');
  try {
    const s = await stat(docsPath);
    if (!s.isDirectory()) {
      throw new ProvisionError(
        `Conforming docs/ tree missing: ${docsPath} exists but is not a directory`,
      );
    }
  } catch (err) {
    if (err instanceof ProvisionError) throw err;
    throw new ProvisionError(`Conforming docs/ tree missing at ${docsPath} (CR6)`);
  }
}
