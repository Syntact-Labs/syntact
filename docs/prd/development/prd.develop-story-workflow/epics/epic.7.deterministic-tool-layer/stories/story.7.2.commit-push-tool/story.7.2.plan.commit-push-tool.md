---
id: story.7.2.plan
title: "Implementation Plan: Commit & push tool"
type: plan
story-ref: story.7.2.commit-push-tool.md
---

# Implementation Plan: Commit & push tool

> Requirements and acceptance criteria: [story.7.2.commit-push-tool.md](story.7.2.commit-push-tool.md)

## Overview

Add a deterministic commit/push tool as three files mirroring Story 7.1's split: a relative-import-free
core (`commit.ts`) with a co-located `node:test` spec, and a thin `createTool` wrapper
(`commit-push-tool.ts`, tsc-only) that wires `repoRoot(requestContext)` + the `gitCredential` already on
the request context. The core builds and validates a Conventional Commit, stages changes while excluding
the in-progress implementation report, commits, and (unless `dryRun`) pushes to `origin` with the
per-run credential — scrubbing the token from any error.

## Task-by-Task Implementation Guide

### Task 1 + 3: Core module `commit.ts`

**Files to create:**
- `src/mastra/tools/develop-story/commit.ts`

**Shape (mirror `rematerialize-gate-step.ts`'s stdout-returning runner + `provision.ts`'s patterns):**

```ts
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
// Type-only — erased at runtime, keeps this module relative-import-free (provision.ts pattern).
import type { GitCredential } from '../auth/git-auth';

const execFileAsync = promisify(execFile);

export class CommitToolError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'CommitToolError';
  }
}

/** Injectable runner — returns stdout (needed for `git rev-parse HEAD`). */
export type GitRunner = (args: string[], cwd: string) => Promise<{ stdout: string; stderr: string }>;

export const defaultGitRunner: GitRunner = async (args, cwd) => {
  const { stdout, stderr } = await execFileAsync('git', args, { cwd });
  return { stdout, stderr };
};

/** Default pathspec excluding the CR6 in-progress implementation report. */
const DEFAULT_REPORT_PATHSPEC = '*.implementation.*.md';

/** SECRET-BEARING — transient only; never log/persist. Mirrors provision.ts authenticatedCloneUrl
 *  and git-auth.ts toAuthenticatedUrl (spec asserts parity). */
function authenticatedRemoteUrl(repoUrl: string, cred: GitCredential): string {
  const u = new URL(repoUrl);
  u.username = encodeURIComponent(cred.username);
  u.password = encodeURIComponent(cred.token);
  return u.toString();
}

/** Strip any embedded credential/URL from an error message (NFR8).
 *  Intentionally a URL-pattern regex rather than provision.ts's split-on-literal-`credential.token`:
 *  both satisfy NFR8, and the regex needs no credential in scope (it also catches a userinfo URL
 *  echoed by git even when the token value isn't to hand). Divergence from provision.ts is deliberate. */
function scrub(message: string): string {
  return message.replace(/https?:\/\/[^@\s]+@/g, 'https://***@');
}
```

### Task 2: Message build + validation

```ts
export const ALLOWED_TYPES = [
  'feat', 'fix', 'docs', 'style', 'refactor', 'perf', 'test', 'chore', 'ci', 'build',
] as const;

const CONVENTIONAL_RE =
  /^(feat|fix|docs|style|refactor|perf|test|chore|ci|build)(\([a-z0-9-]+\))?(!)?: .+/;

export function validateConventionalCommit(message: string): void {
  if (!CONVENTIONAL_RE.test(message)) {
    throw new CommitToolError(
      `Commit message is not a valid Conventional Commit (<type>(<scope>): <description>): "${message.split('\n')[0]}"`,
    );
  }
}

export function buildCommitMessage(args: {
  type: string; scope?: string; description: string; body?: string; footer?: string;
}): string {
  const { type, scope, description, body, footer } = args;
  if (!description?.trim()) throw new CommitToolError('Commit description is required');
  const header = scope ? `${type}(${scope}): ${description.trim()}` : `${type}: ${description.trim()}`;
  const message = [header, body?.trim(), footer?.trim()].filter(Boolean).join('\n\n');
  validateConventionalCommit(message);   // rejects disallowed type before any git mutation
  return message;
}
```

### Task 3 (cont.): stage / commit / push

```ts
export async function stageChanges(args: {
  workingDir: string; reportPath?: string; runGit?: GitRunner;
}): Promise<void> {
  const { workingDir, reportPath, runGit = defaultGitRunner } = args;
  const exclude = reportPath ?? DEFAULT_REPORT_PATHSPEC;
  // pathspec exclusion: stage everything except the in-progress implementation report
  await runGit(['add', '-A', '--', '.', `:(exclude)${exclude}`], workingDir);
}

export async function commitAndPush(args: {
  workingDir: string; message: string; branch: string;
  credential?: GitCredential; remote?: string; dryRun?: boolean; runGit?: GitRunner;
}): Promise<{ commitHash: string; pushed: boolean }> {
  const { workingDir, message, branch, credential, remote = 'origin', dryRun = false, runGit = defaultGitRunner } = args;

  // Guard empty staging → clear error rather than raw git failure.
  const { stdout: staged } = await runGit(['diff', '--cached', '--name-only'], workingDir);
  if (!staged.trim()) throw new CommitToolError('No staged changes to commit');

  await runGit(['commit', '-m', message], workingDir);
  const { stdout } = await runGit(['rev-parse', 'HEAD'], workingDir);
  const commitHash = stdout.trim();

  if (dryRun) return { commitHash, pushed: false };

  try {
    if (credential) {
      const { stdout: remoteUrl } = await runGit(['remote', 'get-url', remote], workingDir);
      const authed = authenticatedRemoteUrl(remoteUrl.trim(), credential);
      await runGit(['push', authed, `HEAD:${branch}`], workingDir);
    } else {
      await runGit(['push', remote, `HEAD:${branch}`], workingDir);
    }
  } catch (err) {
    const reason = err instanceof Error ? err.message : String(err);
    throw new CommitToolError(`git push failed: ${scrub(reason)}`);   // NFR8
  }
  return { commitHash, pushed: true };
}
```

> Note: the empty-staging guard uses `git diff --cached --name-only`. An alternative is to let `git commit`
> fail and translate the error — the explicit guard gives a cleaner message.

### Task 4: createTool wrapper `commit-push-tool.ts`

**Files to create:**
- `src/mastra/tools/develop-story/commit-push-tool.ts`

```ts
import { createTool } from '@mastra/core/tools';
import { z } from 'zod';
import { repoRoot } from './repo-root';
import { buildCommitMessage, stageChanges, commitAndPush } from './commit';
import type { GitCredential } from './auth/git-auth';

export const commitPushTool = createTool({
  id: 'commit-and-push',
  description:
    'Stage intended changes (excluding the in-progress implementation report), commit as a Conventional Commit, and push to origin using the per-run resolved credential (CR5).',
  inputSchema: z.object({
    type: z.string().describe('Conventional Commit type — feat|fix|docs|style|refactor|perf|test|chore|ci|build'),
    scope: z.string().optional().describe('Optional commit scope (module or story id)'),
    description: z.string().describe('Imperative, lower-case commit description'),
    branch: z.string().describe('Branch to push (typically the story branch from Story 7.1)'),
    reportPath: z.string().optional().describe('Implementation report to exclude; defaults to *.implementation.*.md'),
    dryRun: z.boolean().default(false).describe('When true, stage+commit+validate but skip the network push'),
  }),
  outputSchema: z.object({
    commitHash: z.string(),
    message: z.string(),
    branch: z.string(),
    pushed: z.boolean(),
  }),
  execute: async ({ type, scope, description, branch, reportPath, dryRun }, { requestContext }) => {
    const workingDir = repoRoot(requestContext);
    const credential = requestContext.get('gitCredential') as GitCredential | undefined;
    const message = buildCommitMessage({ type, scope, description });
    await stageChanges({ workingDir, reportPath });
    const { commitHash, pushed } = await commitAndPush({ workingDir, message, branch, credential, dryRun });
    return { commitHash, message, branch, pushed };
  },
});
```

- `repoRoot` import is extensionless (app code, `moduleResolution: bundler`).
- The credential is **read** from `requestContext.get('gitCredential')` — never re-resolved here.

### Task 5: Spec `commit.spec.ts`

**Files to create:**
- `src/mastra/tools/develop-story/commit.spec.ts`

**Fixture (mirror `provision.spec.ts` / `re-materialize.spec.ts:40-55`):**

```ts
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import {
  buildCommitMessage, validateConventionalCommit, stageChanges, commitAndPush, CommitToolError,
} from './commit.ts';

function initRepoWithOrigin() {
  const origin = mkdtempSync(path.join(tmpdir(), 'origin-'));
  execFileSync('git', ['init', '-q', '--bare', origin]);
  const dir = mkdtempSync(path.join(tmpdir(), 'clone-'));
  const g = (args: string[]) => execFileSync('git', args, { cwd: dir });
  g(['init', '-q']);
  g(['config', 'user.email', 't@t']); g(['config', 'user.name', 't']);
  g(['commit', '-q', '--allow-empty', '-m', 'init']);
  g(['branch', '-m', 'feature/story.7.2.commit-push-tool']);
  g(['remote', 'add', 'origin', origin]);
  return { dir, origin };
}
```

**Cases:**
- **validation (IV2):** `assert.throws(() => buildCommitMessage({ type: 'wip', description: 'x' }), CommitToolError)`; `validateConventionalCommit('feat(auth): ok')` does not throw.
- **report exclusion + dryRun (AC1, IV1):** write `app.ts` at the repo root **and the implementation report at its real nested depth** (e.g. `docs/prd/.../stories/story.7.2.commit-push-tool/story.7.2.implementation.1.md` — `mkdirSync(..., { recursive: true })` first; do **not** place it flat at the repo root); `stageChanges`; `commitAndPush({ ..., dryRun: true })`; assert returned `commitHash` truthy, `pushed === false`, and `git show --stat HEAD` (via `execFileSync`) includes `app.ts` but **not** the nested `…/story.7.2.implementation.1.md`. This proves the `*.implementation.*.md` pathspec excludes across directory separators — the flat-root placement would give false confidence since the report is only ever nested.
- **real push (AC3):** use a **fresh** `initRepoWithOrigin()` (or stage a new change) so there is something to commit — `dryRun: false`, no credential (local `file://`/path origin) → assert `git -C <origin> log` shows the commit; `pushed === true`. (Re-running on a repo whose changes were already committed would correctly trip the empty-staging guard, not push.)
- **empty staging:** with nothing staged, `commitAndPush` throws `CommitToolError('No staged changes to commit')`.
- **authed-URL parity:** import `toAuthenticatedUrl` is NOT possible (relative-import-free); instead duplicate the expected string in the test and assert the inline shaper output equals it for a sample cred — OR keep a dedicated `provision.spec.ts`-style parity assertion. (Document this as the chosen approach during dev.)

### Task 6: Verification

```bash
npm test
./node_modules/.bin/tsc --noEmit          # exit 0
git status src/mastra/index.ts            # no change (IV3)
```

## Key Patterns and References

- **Runner with stdout:** `rematerialize-gate-step.ts:14-18` (`git(args, cwd) => { stdout, stderr }`) — not `provision.ts`'s `void` runner.
- **Relative-import-free + injected deps + local error class:** `git-auth.ts:4-31`, `provision.ts:5-26`.
- **Authed URL shaper (inline, parity-asserted):** `git-auth.ts:66-75` (`toAuthenticatedUrl`), `provision.ts:44-52` (`authenticatedCloneUrl`).
- **Token scrubbing on git error:** `provision.ts` clone catch block (defence-in-depth, NFR8).
- **createTool minimal shape:** `weather-tool.ts:4-21`; coding-standards `## Tools`.
- **Re-rooting seam:** `repo-root.ts:18-28`.
- **Credential on requestContext:** `rematerialize-gate-step.ts:88` (`requestContext.set('gitCredential', credential)`).

## Testing Approach

- Native `node:test` + `node:assert/strict`, run via `npm test` (`node --experimental-strip-types --test "src/**/*.spec.ts"`).
- Real temp git repo + bare/`file://` origin in `os.tmpdir()`; no network, no real credentials.
- Exercise `commit.ts` only; `commit-push-tool.ts` is tsc-covered (imports `@mastra/core` + relative `repo-root`).
- Assert: report exclusion, Conventional-Commit rejection, dry-run commit+hash, real local push, empty-staging guard, authed-URL parity.
