import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
// git-auth.ts is itself relative-import-free, so it loads under --experimental-strip-types.
import { type GitCredential, toAuthenticatedUrl } from '../tracker/auth/git-auth.ts';
import {
  assertStagedWithinScope,
  authenticatedRemoteUrl,
  buildCommitMessage,
  buildCommitPrompt,
  CommitToolError,
  commitAndPush,
  type GitRunner,
  hasUncommittedChanges,
  hasUnpushedCommits,
  listChangedPaths,
  lockfileCompanions,
  normaliseScope,
  pushBranch,
  pushExisting,
  reportOutOfScopeUntracked,
  resolveHead,
  stageChanges,
  stageFormatHeal,
  stageReport,
  validateConventionalCommit,
  workItemCommitScope,
} from './commit.ts';

/** Real temp git repo + bare `origin` remote in os.tmpdir() (mirrors provision.spec.ts /
 *  re-materialize.spec.ts). No network, no real credentials. */
function initRepoWithOrigin(): { dir: string; origin: string } {
  const origin = mkdtempSync(path.join(os.tmpdir(), 'commit-origin-'));
  execFileSync('git', ['init', '-q', '--bare', origin]);
  const dir = mkdtempSync(path.join(os.tmpdir(), 'commit-clone-'));
  const g = (args: string[]) => execFileSync('git', args, { cwd: dir });
  g(['init', '-q']);
  g(['config', 'user.email', 't@t']);
  g(['config', 'user.name', 't']);
  g(['commit', '-q', '--allow-empty', '-m', 'init']);
  g(['branch', '-m', 'feature/story.7.2.commit-push-tool']);
  g(['remote', 'add', 'origin', origin]);
  return { dir, origin };
}

const show = (dir: string, args: string[]) => execFileSync('git', args, { cwd: dir }).toString();

// ── Message build + validation (AC2, IV2) ──────────────────────────────────────────────────

test('buildCommitMessage rejects a disallowed type before any git mutation (IV2)', () => {
  assert.throws(() => buildCommitMessage({ type: 'wip', description: 'x' }), CommitToolError);
});

test('buildCommitMessage rejects an empty description', () => {
  assert.throws(() => buildCommitMessage({ type: 'feat', description: '   ' }), CommitToolError);
});

test('buildCommitMessage assembles scope and validates a good message', () => {
  assert.equal(
    buildCommitMessage({ type: 'feat', scope: 'story-7-2', description: 'add commit-push tool' }),
    'feat(story-7-2): add commit-push tool',
  );
  assert.equal(buildCommitMessage({ type: 'docs', description: 'tidy notes' }), 'docs: tidy notes');
});

test('buildCommitMessage sanitizes a dotted/agent-emitted scope to the Conventional-Commit charset', () => {
  // Agents emit dotted story ids as the scope (e.g. `story.1.1`); the validator allows only [a-z0-9-].
  // The scope must be normalised (dots → hyphens) rather than throwing CommitToolError.
  assert.equal(
    buildCommitMessage({
      type: 'feat',
      scope: 'story.1.1',
      description: 'implement initial story requirements',
    }),
    'feat(story-1-1): implement initial story requirements',
  );
  // Underscores/spaces/mixed case collapse to hyphens; leading/trailing hyphens are trimmed.
  assert.equal(
    buildCommitMessage({ type: 'fix', scope: 'Epic_2 Auth.', description: 'guard token' }),
    'fix(epic-2-auth): guard token',
  );
});

// ── task.52 (Finding C): kind-correct commit scope (no more story-shaped scope on tasks) ──────────

test('workItemCommitScope: a task yields task.{id}, never the story-shaped story--{id}', () => {
  // The dogfood regression: epicId '' + bare task id produced `story-.1` → `story--1` after sanitisation.
  assert.equal(workItemCommitScope({ kind: 'task', epicId: '', storyId: '1' }), 'task.1');
  // Through buildCommitMessage the dot normalises to the CC charset → `task-1` (NOT `story--1`).
  assert.equal(
    buildCommitMessage({
      type: 'fix',
      scope: workItemCommitScope({ kind: 'task', epicId: '', storyId: '1' }),
      description: 'qa-fix cycle 1',
    }),
    'fix(task-1): qa-fix cycle 1',
  );
});

test('workItemCommitScope: a story yields story.{epic}.{story} (→ story-1-1 via buildCommitMessage)', () => {
  assert.equal(workItemCommitScope({ kind: 'story', epicId: '1', storyId: '1' }), 'story.1.1');
  assert.equal(
    buildCommitMessage({
      type: 'fix',
      scope: workItemCommitScope({ kind: 'story', epicId: '1', storyId: '1' }),
      description: 'qa-fix cycle 1',
    }),
    'fix(story-1-1): qa-fix cycle 1',
  );
});

// ── task.53 bug 3: terminal-commit prompt grounds the agent in the real change set ────────────────

test('buildCommitPrompt names the work item, flags the terminal/finalisation context, and steers off `feat: implement`', () => {
  const prompt = buildCommitPrompt({ messageRef: 'task.1' });
  assert.match(prompt, /task\.1/);
  assert.match(prompt, /finalisation artifacts/i);
  // The exact failure mode reported in bug 3 must be explicitly discouraged.
  assert.match(prompt, /do NOT use 'feat: implement/);
});

test('buildCommitPrompt enumerates the changed files so the agent infers the type from them', () => {
  const prompt = buildCommitPrompt({
    messageRef: 'task.1',
    changedPaths: [
      'docs/tasks/task.1/task.1.dod.1.md',
      'docs/tasks/task.1/task.1.gate.1.qa-task.yml',
    ],
  });
  assert.match(prompt, /Changed files in this commit:/);
  assert.match(prompt, /- docs\/tasks\/task\.1\/task\.1\.dod\.1\.md/);
  assert.match(prompt, /- docs\/tasks\/task\.1\/task\.1\.gate\.1\.qa-task\.yml/);
});

test('buildCommitPrompt degrades to the bare ref (no file block) when the change set is empty', () => {
  const prompt = buildCommitPrompt({ messageRef: 'story.9.6', changedPaths: [] });
  assert.match(prompt, /story\.9\.6/);
  assert.doesNotMatch(prompt, /Changed files in this commit:/);
});

test('listChangedPaths returns clone-relative modified/added/untracked paths, normalising a rename to the new path', async () => {
  const { dir } = initRepoWithOrigin();
  const g = (args: string[]) => execFileSync('git', args, { cwd: dir });
  // A committed file we then rename (staged rename → `R  old -> new`).
  writeFileSync(path.join(dir, 'old.txt'), 'x');
  mkdirSync(path.join(dir, 'docs'));
  writeFileSync(path.join(dir, 'docs', '.keep'), ''); // make docs/ a tracked dir
  g(['add', 'old.txt', 'docs/.keep']);
  g(['commit', '-q', '-m', 'seed']);
  g(['mv', 'old.txt', 'new.txt']);
  // An untracked finalisation-style artifact inside the already-tracked work-item dir.
  writeFileSync(path.join(dir, 'docs', 'task.1.dod.1.md'), '# dod');
  const paths = await listChangedPaths({ workingDir: dir });
  assert.ok(paths.includes('new.txt'), `rename normalised to new path; got ${paths.join(', ')}`);
  assert.ok(!paths.includes('old.txt'), 'the `old -> new` arrow is stripped to the new path only');
  assert.ok(paths.includes('docs/task.1.dod.1.md'), 'untracked artifact is listed');
});

test('validateConventionalCommit accepts a valid header and rejects an invalid one', () => {
  assert.doesNotThrow(() => validateConventionalCommit('feat(auth): ok'));
  assert.throws(() => validateConventionalCommit('wip(auth): nope'), CommitToolError);
});

// ── Report exclusion + dryRun (AC1, AC4, AC5, IV1) ─────────────────────────────────────────

test('stageChanges excludes the implementation report at its real nested depth; dryRun commits without pushing (AC1, IV1)', async () => {
  const { dir, origin } = initRepoWithOrigin();
  writeFileSync(path.join(dir, 'app.ts'), 'export const x = 1;\n');
  // The report only ever lives nested per CR6 — placing it here proves the *.implementation.*.md
  // pathspec excludes across directory separators, which a flat-root placement would not.
  const reportDir = path.join(
    dir,
    'docs',
    'prd',
    'development',
    'epics',
    'epic.7',
    'stories',
    'story.7.2.commit-push-tool',
  );
  mkdirSync(reportDir, { recursive: true });
  writeFileSync(path.join(reportDir, 'story.7.2.implementation.1.md'), '# report\n');

  await stageChanges({ workingDir: dir });
  const message = buildCommitMessage({
    type: 'feat',
    scope: 'story-7-2',
    description: 'add commit-push tool',
  });
  const { commitHash, pushed } = await commitAndPush({
    workingDir: dir,
    message,
    branch: 'feature/story.7.2.commit-push-tool',
    dryRun: true,
  });

  assert.ok(commitHash);
  assert.equal(pushed, false);
  const stat = show(dir, ['show', '--stat', 'HEAD']);
  assert.ok(stat.includes('app.ts'), 'app.ts should be committed');
  assert.ok(
    !stat.includes('implementation.1.md'),
    'the nested implementation report must NOT be committed',
  );
  // dryRun skipped the push: origin has no commit on the branch yet.
  assert.throws(() =>
    execFileSync('git', ['log', 'feature/story.7.2.commit-push-tool'], { cwd: origin }),
  );
});

// ── Real local push, no credential (AC3) ───────────────────────────────────────────────────

test('commitAndPush pushes to a local file/bare origin and reports pushed:true (AC3)', async () => {
  const { dir, origin } = initRepoWithOrigin();
  writeFileSync(path.join(dir, 'app.ts'), 'export const y = 2;\n');
  await stageChanges({ workingDir: dir });
  const message = buildCommitMessage({ type: 'feat', description: 'real push' });
  const { commitHash, pushed } = await commitAndPush({
    workingDir: dir,
    message,
    branch: 'feature/story.7.2.commit-push-tool',
    dryRun: false,
  });
  assert.equal(pushed, true);
  const originLog = show(origin, ['log', '--oneline', 'feature/story.7.2.commit-push-tool']);
  assert.ok(originLog.includes(commitHash.slice(0, 7)), 'origin should carry the pushed commit');
});

// ── Empty-staging guard (AC6) ──────────────────────────────────────────────────────────────

test('commitAndPush throws CommitToolError when nothing is staged (AC6)', async () => {
  const { dir } = initRepoWithOrigin();
  // Nothing added → empty staging set.
  await assert.rejects(
    () =>
      commitAndPush({
        workingDir: dir,
        message: 'feat: nothing',
        branch: 'feature/story.7.2.commit-push-tool',
      }),
    (err: unknown) =>
      err instanceof CommitToolError && err.message === 'No staged changes to commit',
  );
});

test('the report exclusion alone yields an empty staging set → AC6 fires', async () => {
  const { dir } = initRepoWithOrigin();
  const reportDir = path.join(dir, 'docs', 'prd', 'stories', 'story.7.2.commit-push-tool');
  mkdirSync(reportDir, { recursive: true });
  writeFileSync(path.join(reportDir, 'story.7.2.implementation.1.md'), '# only the report\n');
  await stageChanges({ workingDir: dir });
  await assert.rejects(
    () =>
      commitAndPush({
        workingDir: dir,
        message: 'feat: x',
        branch: 'feature/story.7.2.commit-push-tool',
      }),
    CommitToolError,
  );
});

// ── Story 11.4: stageReport (FR11) + FR8/FR11 round-trip ─────────────────────────────────────

test('stageReport issues exactly `git add -- <reportPath>` (FR11)', async () => {
  const { run, calls } = fakeRunner({});
  await stageReport({
    workingDir: '/x',
    reportPath: 'docs/story.11.4.implementation.1.md',
    runGit: run,
  });
  assert.deepEqual(calls, [['add', '--', 'docs/story.11.4.implementation.1.md']]);
});

test('FR8 then FR11: stageChanges excludes the report, stageReport adds it back → both land in the commit', async () => {
  const { dir } = initRepoWithOrigin();
  writeFileSync(path.join(dir, 'app.ts'), 'export const w = 4;\n');
  const reportDir = path.join(dir, 'docs', 'prd', 'stories', 'story.11.4.audit-trail-report');
  mkdirSync(reportDir, { recursive: true });
  const reportRel = 'docs/prd/stories/story.11.4.audit-trail-report/story.11.4.implementation.1.md';
  writeFileSync(path.join(dir, reportRel), '# finalised report\n');

  await stageChanges({ workingDir: dir }); // FR8 — default pathspec excludes the report
  // After FR8 staging only app.ts is staged; the report is excluded.
  assert.ok(show(dir, ['diff', '--cached', '--name-only']).includes('app.ts'));
  assert.ok(
    !show(dir, ['diff', '--cached', '--name-only']).includes('implementation.1.md'),
    'FR8: report excluded by stageChanges default pathspec',
  );

  await stageReport({ workingDir: dir, reportPath: reportRel }); // FR11 — explicitly add the finalised report
  const staged = show(dir, ['diff', '--cached', '--name-only']);
  assert.ok(staged.includes('app.ts'), 'app.ts still staged');
  assert.ok(staged.includes('implementation.1.md'), 'FR11: finalised report now staged');

  const { commitHash } = await commitAndPush({
    workingDir: dir,
    message: 'docs: x',
    branch: 'feature/story.7.2.commit-push-tool',
    dryRun: true,
  });
  const stat = show(dir, ['show', '--stat', commitHash]);
  assert.ok(
    stat.includes('app.ts') && stat.includes('implementation.1.md'),
    'both the code change and the finalised report are in the commit',
  );
});

// ── Authed-URL parity (NFR8 / no silent divergence) ────────────────────────────────────────

test('inline authenticatedRemoteUrl matches git-auth.toAuthenticatedUrl byte-for-byte', () => {
  const cred: GitCredential = {
    scheme: 'https',
    username: 'x-access-token',
    token: 's3cr3t/+=tok',
  };
  const url = 'https://github.com/Gamaroff/syntact.git';
  assert.equal(authenticatedRemoteUrl(url, cred), toAuthenticatedUrl(url, cred));
});

// ── Story 11.3 (Task 6): commit-stage re-entry idempotency (ADR 0001 §4) ─────────────────────

/** Record-and-reply fake GitRunner: returns canned stdout per first-arg, records every call. */
function fakeRunner(replies: Record<string, string>): { run: GitRunner; calls: string[][] } {
  const calls: string[][] = [];
  const run: GitRunner = async (args) => {
    calls.push(args);
    const key = `${args[0]} ${args[1] ?? ''}`.trim();
    return { stdout: replies[key] ?? replies[args[0]] ?? '', stderr: '' };
  };
  return { run, calls };
}

test('hasUncommittedChanges: porcelain output present → true, empty → false', async () => {
  const dirty = fakeRunner({ 'status --porcelain': ' M app.ts\n' });
  assert.equal(await hasUncommittedChanges({ workingDir: '/x', runGit: dirty.run }), true);
  const clean = fakeRunner({ 'status --porcelain': '   \n' });
  assert.equal(await hasUncommittedChanges({ workingDir: '/x', runGit: clean.run }), false);
});

test('hasUnpushedCommits: rev-list count > 0 → true (ahead of upstream), 0 → false', async () => {
  const ahead = fakeRunner({ 'rev-list --count': '2\n' });
  assert.equal(
    await hasUnpushedCommits({ workingDir: '/x', branch: 'feature/b', runGit: ahead.run }),
    true,
  );
  // assert the upstream range is queried as {remote}/{branch}..HEAD
  assert.ok(ahead.calls.some((c) => c.join(' ') === 'rev-list --count origin/feature/b..HEAD'));
  const upToDate = fakeRunner({ 'rev-list --count': '0\n' });
  assert.equal(
    await hasUnpushedCommits({ workingDir: '/x', branch: 'feature/b', runGit: upToDate.run }),
    false,
  );
});

test('hasUnpushedCommits: git failure (remote branch absent) → true, never throws', async () => {
  // Reproduces the crash from create-pr-step: when the branch has never been pushed,
  // `git rev-list --count origin/<branch>..HEAD` exits 128 ("ambiguous argument").
  // The catch block must absorb the error and return true (all commits are unpushed).
  const throwing: GitRunner = async () => {
    throw Object.assign(new Error('Command failed: git rev-list --count origin/feature/b..HEAD'), {
      code: 128,
    });
  };
  await assert.doesNotReject(() =>
    hasUnpushedCommits({ workingDir: '/x', branch: 'feature/b', runGit: throwing }),
  );
  assert.equal(
    await hasUnpushedCommits({ workingDir: '/x', branch: 'feature/b', runGit: throwing }),
    true,
  );
});

test('re-entry: committed-but-unpushed → pushExisting pushes HEAD, NO new commit (ADR 0001 §4)', async () => {
  const { run, calls } = fakeRunner({ 'rev-parse HEAD': 'abc1234\n' });
  const result = await pushExisting({ workingDir: '/x', branch: 'feature/b', runGit: run });
  assert.equal(result.commitHash, 'abc1234');
  assert.equal(result.pushed, true);
  // pushed the existing HEAD; never staged or committed.
  assert.ok(calls.some((c) => c[0] === 'push' && c.includes('HEAD:feature/b')));
  assert.ok(!calls.some((c) => c[0] === 'commit'), 'must NOT create a new commit on re-entry');
  assert.ok(!calls.some((c) => c[0] === 'add'), 'must NOT stage on re-entry');
});

test('re-entry: committed-and-pushed → resolveHead returns the existing hash with no mutation', async () => {
  const { run, calls } = fakeRunner({ 'rev-parse HEAD': 'def5678\n' });
  const head = await resolveHead({ workingDir: '/x', runGit: run });
  assert.equal(head, 'def5678');
  assert.ok(
    !calls.some((c) => c[0] === 'commit' || c[0] === 'push' || c[0] === 'add'),
    'no-op path must not commit, push, or stage',
  );
});

test('pushExisting on a real repo pushes the existing commit without creating a new one', async () => {
  const { dir, origin } = initRepoWithOrigin();
  writeFileSync(path.join(dir, 'app.ts'), 'export const z = 3;\n');
  await stageChanges({ workingDir: dir });
  // First land a commit locally (dryRun → committed but NOT pushed: the crash window).
  const { commitHash } = await commitAndPush({
    workingDir: dir,
    message: 'feat: land',
    branch: 'feature/story.7.2.commit-push-tool',
    dryRun: true,
  });
  // Resume → push the existing HEAD, no new commit.
  const before = show(dir, ['rev-list', '--count', 'HEAD']).trim();
  const result = await pushExisting({
    workingDir: dir,
    branch: 'feature/story.7.2.commit-push-tool',
  });
  const after = show(dir, ['rev-list', '--count', 'HEAD']).trim();
  assert.equal(before, after, 'pushExisting must not add a commit');
  assert.equal(result.commitHash, commitHash);
  const originLog = show(origin, ['log', '--oneline', 'feature/story.7.2.commit-push-tool']);
  assert.ok(
    originLog.includes(commitHash.slice(0, 7)),
    'origin should now carry the existing commit',
  );
});

// ── task.90: pushBranch publishes the epic-branch REF (by name, never HEAD) before openPR ─────────

test('pushBranch (plain remote): pushes the branch ref BY NAME with --set-upstream, never HEAD', async () => {
  const { run, calls } = fakeRunner({});
  await pushBranch({ workingDir: '/x', branch: 'feature/epic.1.x', runGit: run });
  const push = calls.find((c) => c[0] === 'push');
  assert.ok(push, 'issued a git push');
  assert.deepEqual(push, [
    'push',
    '--set-upstream',
    'origin',
    'refs/heads/feature/epic.1.x:refs/heads/feature/epic.1.x',
  ]);
  // The whole point vs pushExisting (I-1): the refspec targets the branch by name, NEVER HEAD — a
  // HEAD:<branch> refspec would publish the story HEAD (current branch) onto the epic branch.
  assert.ok(!push?.some((a) => a.startsWith('HEAD:')), 'must NOT push HEAD onto the epic branch');
});

test('pushBranch (credentialed): pushes the ref to the authed URL WITHOUT -u (no token in .git/config, NFR8)', async () => {
  const cred: GitCredential = { scheme: 'https', username: 'x-access-token', token: 's3cr3t' };
  const { run, calls } = fakeRunner({
    'remote get-url': 'https://github.com/Gamaroff/syntact.git\n',
  });
  await pushBranch({ workingDir: '/x', branch: 'feature/epic.1.x', credential: cred, runGit: run });
  const push = calls.find((c) => c[0] === 'push');
  assert.ok(push, 'issued a git push');
  // Pushed to the token-bearing URL, by ref name, and crucially WITHOUT --set-upstream — `-u` on an
  // authed URL would persist the secret into .git/config (NFR8). Mirrors commitAndPush/pushExisting.
  assert.ok(push?.[1]?.includes('s3cr3t'), 'pushed to the authenticated remote URL');
  assert.ok(
    !push?.includes('--set-upstream'),
    'must NOT set upstream on the token-bearing URL (NFR8)',
  );
  assert.equal(
    push?.[push.length - 1],
    'refs/heads/feature/epic.1.x:refs/heads/feature/epic.1.x',
    'refspec targets the branch by name',
  );
  assert.ok(!push?.some((a) => a.startsWith('HEAD:')), 'no HEAD refspec');
});

test('pushBranch scrubs the token from a push error (NFR8)', async () => {
  const cred: GitCredential = { scheme: 'https', username: 'x-access-token', token: 's3cr3t' };
  const throwing: GitRunner = async (args) => {
    if (args[0] === 'remote')
      return { stdout: 'https://github.com/Gamaroff/syntact.git\n', stderr: '' };
    throw new Error(
      'fatal: push rejected https://x-access-token:s3cr3t@github.com/Gamaroff/syntact',
    );
  };
  await assert.rejects(
    () =>
      pushBranch({
        workingDir: '/x',
        branch: 'feature/epic.1.x',
        credential: cred,
        runGit: throwing,
      }),
    (err: unknown) => {
      assert.ok(err instanceof CommitToolError, 'wraps in CommitToolError');
      assert.ok(!/s3cr3t/.test((err as Error).message), 'token must be scrubbed from the error');
      return true;
    },
  );
});

test('pushBranch on a real repo publishes the epic branch REF to origin (not HEAD) and is idempotent', async () => {
  const { dir, origin } = initRepoWithOrigin();
  const g = (args: string[]) => execFileSync('git', args, { cwd: dir });
  // Commit epic-only work, branch the epic off it, then commit MORE on the current (story) branch so
  // HEAD is strictly ahead of the epic branch. This proves pushBranch publishes the epic REF, not HEAD.
  writeFileSync(path.join(dir, 'epic.ts'), 'export const e = 1;\n');
  g(['add', '-A']);
  g(['commit', '-q', '-m', 'epic work']);
  g(['branch', 'feature/epic.1.x']);
  writeFileSync(path.join(dir, 'story.ts'), 'export const s = 2;\n');
  g(['add', '-A']);
  g(['commit', '-q', '-m', 'story work']); // story-branch HEAD now ahead of the epic branch
  await pushBranch({ workingDir: dir, branch: 'feature/epic.1.x' });
  const originLog = show(origin, ['log', '--oneline', 'feature/epic.1.x']);
  assert.ok(originLog.includes('epic work'), 'origin carries the epic branch tip');
  assert.ok(
    !originLog.includes('story work'),
    'origin epic ref must NOT include the story HEAD commit (the HEAD:<branch> trap)',
  );
  // No-op-safe repeat — the remote ref already matches → "Everything up-to-date", no throw.
  await assert.doesNotReject(() => pushBranch({ workingDir: dir, branch: 'feature/epic.1.x' }));
});

// ── task.18: opt-in `scope` allowlist staging (stop sweeping untracked loop artifacts) ───────────

test('stageChanges default mode (no scope) issues the unchanged `git add -A` denylist argv', async () => {
  const { run, calls } = fakeRunner({});
  await stageChanges({ workingDir: '/x', runGit: run });
  // Byte-identical to pre-task.18 behaviour — single denylist add.
  assert.deepEqual(calls, [['add', '-A', '--', '.', ':(exclude)*.implementation.*.md']]);
});

// task.114: converted from a fakeRunner test to a real temp git repo — the deletion-scope guard added
// by this task calls `existsSync` against the working dir, which always reports `false` for fakeRunner's
// synthetic `/x/...` paths, so `app.ts` (an out-of-scope tracked MODIFICATION, not a deletion) would be
// wrongly reclassified as a deletion and dropped, breaking this test's core "still stages" assertion.
// Scoping `app.ts` into `effectiveScope` instead would have been an invalid fix — it would remove the
// task.91 regression coverage this test exists to provide (see task.114 review, Q3).
test('stageChanges scope mode stages ALL tracked mods repo-wide (incl. out-of-scope) minus vendored, keeps new files scope-bound (task.91)', async () => {
  const { dir } = initRepoWithOrigin();
  const g = (args: string[]) => execFileSync('git', args, { cwd: dir });

  // Baseline: an in-scope tracked file, an out-of-scope tracked file, and a vendored tracked file.
  mkdirSync(path.join(dir, 'docs/tasks/task.18'), { recursive: true });
  mkdirSync(path.join(dir, '.agents'), { recursive: true });
  writeFileSync(path.join(dir, 'docs/tasks/task.18/a.ts'), 'export const a = 1;\n');
  writeFileSync(path.join(dir, 'app.ts'), 'export const x = 1;\n');
  writeFileSync(path.join(dir, '.agents/x.ts'), 'export const v = 1;\n');
  g(['add', '-A']);
  g(['commit', '-q', '-m', 'baseline']);

  // Modify all three tracked files, plus add a new untracked in-scope file.
  writeFileSync(path.join(dir, 'docs/tasks/task.18/a.ts'), 'export const a = 2;\n');
  writeFileSync(path.join(dir, 'app.ts'), 'export const x = 2;\n');
  writeFileSync(path.join(dir, '.agents/x.ts'), 'export const v = 2;\n');
  writeFileSync(path.join(dir, 'docs/tasks/task.18/new.ts'), 'export const n = 1;\n');

  await stageChanges({
    workingDir: dir,
    scope: ['docs/tasks/task.18', 'src/mastra/pipeline/tools/commit.ts'],
  });

  const staged = show(dir, ['diff', '--cached', '--name-only']);
  assert.ok(staged.includes('docs/tasks/task.18/a.ts'), 'in-scope tracked mod IS staged');
  assert.ok(staged.includes('app.ts'), 'task.91: the out-of-scope tracked mod IS still staged');
  assert.ok(
    !staged.includes('.agents/x.ts'),
    'vendored tracked mod is still NEVER added (backstop)',
  );
  assert.ok(staged.includes('docs/tasks/task.18/new.ts'), 'new in-scope file IS staged');
});

// ── task.56: stageFormatHeal — stage the Format Gate self-heal diff, EXCLUDING the work-item dir ──

test('stageFormatHeal stages the whole tree EXCEPT the report and the work-item dir (Risk #1), returns true when staged', async () => {
  const { run, calls } = fakeRunner({
    // `git diff --cached --name-only` after the add — a source file was staged (work-item artifacts excluded).
    'diff --cached': 'src/a.ts\nREADME.md\n',
  });
  const staged = await stageFormatHeal({
    workingDir: '/x',
    workItemDir: '/x/docs/tasks/task.56.deterministic-format-gate', // absolute → normalised clone-relative
    runGit: run,
  });
  // Whole-tree add with the report, the work-item dir (+ subtree), AND the vendored .agents/.claude trees
  // carved out — same `.` positive pathspec shape as the default denylist, so the :(exclude) magic
  // pathspecs behave (no subdir-zeroing). The vendored excludes are the task.39/task.42 leak backstop.
  assert.deepEqual(calls[0], [
    'add',
    '-A',
    '--',
    '.',
    ':(exclude)*.implementation.*.md',
    ':(exclude)docs/tasks/task.56.deterministic-format-gate',
    ':(exclude)docs/tasks/task.56.deterministic-format-gate/**',
    ':(exclude).agents',
    ':(exclude).agents/**',
    ':(exclude).claude',
    ':(exclude).claude/**',
  ]);
  assert.deepEqual(calls[1], ['diff', '--cached', '--name-only']);
  assert.equal(staged, true, 'returns true when the staged set is non-empty');
});

test('stageFormatHeal returns false when nothing was staged (only the excluded work-item dir changed) → caller skips commit', async () => {
  const { run } = fakeRunner({ 'diff --cached': '' });
  const staged = await stageFormatHeal({
    workingDir: '/x',
    workItemDir: '/x/docs/tasks/task.56.deterministic-format-gate',
    runGit: run,
  });
  assert.equal(
    staged,
    false,
    'empty staged set → false so commitAndPush (empty-stage throw) is skipped',
  );
});

test('stageFormatHeal with no workItemDir still carves out the report + vendored trees (no work-item exclude pathspec)', async () => {
  const { run, calls } = fakeRunner({ 'diff --cached': 'src/a.ts\n' });
  await stageFormatHeal({ workingDir: '/x', runGit: run });
  assert.deepEqual(calls[0], [
    'add',
    '-A',
    '--',
    '.',
    ':(exclude)*.implementation.*.md',
    ':(exclude).agents',
    ':(exclude).agents/**',
    ':(exclude).claude',
    ':(exclude).claude/**',
  ]);
});

// ── lockfile companion: a regenerated lockfile follows its in-scope manifest (dogfood develop-task) ──

test('lockfileCompanions: a tracked-modified package-lock.json joins scope when package.json is in scope', () => {
  const companions = lockfileCompanions(
    ['package.json', 'docs/tasks/task.1'],
    ['package.json', 'package-lock.json', 'src/unrelated.ts'],
  );
  assert.deepEqual(companions, ['package-lock.json']);
});

test('lockfileCompanions: no manifest in scope → no companions (a lockfile alone is not pulled in)', () => {
  assert.deepEqual(lockfileCompanions(['docs/tasks/task.1'], ['package-lock.json']), []);
});

test('lockfileCompanions: only lockfiles that are actually tracked-modified are returned', () => {
  // package.json in scope but the lockfile is NOT in the tracked-mod set → nothing to stage.
  assert.deepEqual(lockfileCompanions(['package.json'], ['package.json']), []);
});

test('lockfileCompanions: monorepo — a lockfile follows the manifest in its OWN dir, not a sibling package', () => {
  const companions = lockfileCompanions(
    ['apps/web/package.json'],
    ['apps/web/package-lock.json', 'apps/api/package-lock.json', 'package-lock.json'],
  );
  assert.deepEqual(companions, ['apps/web/package-lock.json']);
});

test('lockfileCompanions: recognises pnpm/yarn/shrinkwrap lockfiles, not arbitrary files', () => {
  const companions = lockfileCompanions(
    ['package.json'],
    ['pnpm-lock.yaml', 'yarn.lock', 'npm-shrinkwrap.json', 'bun.lockb'],
  );
  assert.deepEqual(companions, ['pnpm-lock.yaml', 'yarn.lock', 'npm-shrinkwrap.json']);
});

// task.114: converted from a fakeRunner test to a real temp git repo — same existsSync incompatibility
// as the test above (`src/unrelated.ts` is an out-of-scope tracked MODIFICATION under a synthetic `/x`
// path, which the new deletion-scope guard would misclassify as a deletion and drop). See that test's
// comment and the task.114 review (Q3) for the full rationale.
test('stageChanges scope mode pulls a regenerated package-lock.json into scope alongside package.json (it is staged, not dropped)', async () => {
  const { dir } = initRepoWithOrigin();
  const g = (args: string[]) => execFileSync('git', args, { cwd: dir });

  mkdirSync(path.join(dir, 'docs/tasks/task.1'), { recursive: true });
  mkdirSync(path.join(dir, 'src'), { recursive: true });
  writeFileSync(path.join(dir, 'package.json'), '{"name":"x","version":"1.0.0"}\n');
  writeFileSync(path.join(dir, 'package-lock.json'), '{"lockfileVersion":1}\n');
  writeFileSync(path.join(dir, 'src/unrelated.ts'), 'export const u = 1;\n');
  g(['add', '-A']);
  g(['commit', '-q', '-m', 'baseline']);

  // The manifest the agent recorded, the lockfile it did NOT (npm-regenerated), and an out-of-scope file.
  writeFileSync(path.join(dir, 'package.json'), '{"name":"x","version":"1.0.1"}\n');
  writeFileSync(path.join(dir, 'package-lock.json'), '{"lockfileVersion":2}\n');
  writeFileSync(path.join(dir, 'src/unrelated.ts'), 'export const u = 2;\n');

  const logged: string[] = [];
  await stageChanges({
    workingDir: dir,
    scope: ['package.json', 'docs/tasks/task.1'],
    log: (m) => logged.push(m),
  });

  // task.91: ALL tracked mods are staged repo-wide, so the lockfile AND the (previously out-of-scope)
  // `src/unrelated.ts` are both staged. The lockfile is committed regardless of whether the agent
  // recorded it, which is the completeness this and lockfileCompanions guarantee.
  const staged = show(dir, ['diff', '--cached', '--name-only']);
  assert.ok(staged.includes('package.json'), 'the recorded manifest IS staged');
  assert.ok(staged.includes('package-lock.json'), 'the regenerated lockfile companion IS staged');
  assert.ok(
    staged.includes('src/unrelated.ts'),
    'task.91: out-of-scope tracked mod is still staged',
  );
  // The under-scope drop guard must NOT flag the lockfile — it is staged.
  const dropLine = logged.find((m) => m.includes('staging drop'));
  assert.ok(
    !dropLine?.includes('package-lock.json'),
    'package-lock.json must not be reported as a dropped deliverable',
  );
});

test('stageChanges scope mode that explicitly targets a vendored tree CAN stage it (task.42 §4 — targeted vendored is allowed)', async () => {
  const { run, calls } = fakeRunner({
    // A new untracked file under the targeted vendored path (task.84: enumerated via `ls-files -o -z`, NUL-delimited).
    'ls-files -o': '.agents/skills/develop-task/SKILL.md\0',
  });
  await stageChanges({ workingDir: '/x', scope: ['.agents/skills/develop-task'], runGit: run });
  // No tracked mods in this fake → calls[0] is the tracked-mod probe, calls[1] is the new-files
  // enumeration (task.84 `ls-files -o`), calls[2] is the add of the enumerated new file.
  assert.deepEqual(calls[0], ['diff', '--name-only', '-z']);
  // The targeted vendored path is the positive pathspec, only the report glob excluded — so a task that
  // genuinely edits vendored tooling can still stage it (no blanket `.agents` exclusion).
  assert.deepEqual(calls[1], [
    'ls-files',
    '-o',
    '-z',
    '--exclude-standard',
    '--',
    '.agents/skills/develop-task',
    ':(exclude)*.implementation.*.md',
  ]);
  assert.deepEqual(calls[2], ['add', '--', '.agents/skills/develop-task/SKILL.md']);
});

test('stageChanges with empty scope falls back to the default `-A` denylist (no regression)', async () => {
  const { run, calls } = fakeRunner({});
  await stageChanges({ workingDir: '/x', scope: [], runGit: run });
  assert.deepEqual(calls, [['add', '-A', '--', '.', ':(exclude)*.implementation.*.md']]);
});

test('stageChanges with a non-empty scope that NORMALISES to empty falls back to the denylist (task.42 qa-fix — no no-positive-pathspec add)', async () => {
  // scope === workingDir → normaliseScope drops it (path.relative → '') → empty normScope. The branch
  // must fall through to the denylist, NOT run `git add -- :(exclude)<report>` with no positive pathspec.
  const { run, calls } = fakeRunner({});
  await stageChanges({ workingDir: '/x', scope: ['/x', '/x/'], runGit: run });
  assert.deepEqual(calls, [['add', '-A', '--', '.', ':(exclude)*.implementation.*.md']]);
  // Guard against the footgun: no scoped `git add --` with only an exclude pathspec ran.
  assert.ok(
    !calls.some((c) => c[0] === 'add' && c[1] === '--' && c[2]?.startsWith(':(exclude)')),
    'must not run a scoped add with no positive pathspec',
  );
});

test('stageChanges scope mode honours a custom reportPath as the in-scope exclusion', async () => {
  const { run, calls } = fakeRunner({});
  await stageChanges({
    workingDir: '/x',
    reportPath: 'docs/tasks/task.18/task.18.implementation.1.md',
    scope: ['docs/tasks/task.18'],
    runGit: run,
  });
  // The custom report path is carried as the `:(exclude)` pathspec on the new-files enumeration
  // (task.84: `ls-files -o`, so a stale scope entry can never fatal). No tracked mods + no `ls-files -o`
  // reply → calls[0] probe, calls[1] the enumeration.
  assert.deepEqual(calls[1], [
    'ls-files',
    '-o',
    '-z',
    '--exclude-standard',
    '--',
    'docs/tasks/task.18',
    ':(exclude)docs/tasks/task.18/task.18.implementation.1.md',
  ]);
});

test('scope allowlist integration (task.91): stages an OUT-of-scope tracked mod (completeness) + in-scope new files, still excludes the out-of-scope untracked file AND the in-scope report', async () => {
  const { dir } = initRepoWithOrigin();
  const g = (args: string[]) => execFileSync('git', args, { cwd: dir });

  // Baseline: a tracked file OUTSIDE the work-item dir, committed so a later edit is a tracked mod.
  writeFileSync(path.join(dir, 'app.ts'), 'export const x = 1;\n');
  g(['add', 'app.ts']);
  g(['commit', '-q', '-m', 'baseline tracked file']);

  const storyDir = 'docs/tasks/task.18';
  mkdirSync(path.join(dir, storyDir), { recursive: true });

  // (a) tracked modification OUTSIDE storyDir + absent from lastFilesModified → task.91: MUST now be
  //     staged + committed (the silent-drop this task fixes), so the committed diff equals the QA-tested tree.
  writeFileSync(path.join(dir, 'app.ts'), 'export const x = 2;\n');
  // (b) new file INSIDE storyDir → must be staged (named in scope).
  writeFileSync(path.join(dir, storyDir, 'feature.ts'), 'export const y = 3;\n');
  // (c) in-progress implementation report INSIDE storyDir → must stay EXCLUDED (report precedence).
  writeFileSync(path.join(dir, storyDir, 'task.18.implementation.1.md'), '# wip report\n');
  // (d) unrelated untracked artifact OUTSIDE scope → must NEVER be staged (untracked leak backstop intact).
  writeFileSync(path.join(dir, 'coverage-junk.txt'), 'loop artifact\n');

  const logged: string[] = [];
  await stageChanges({ workingDir: dir, scope: [storyDir], log: (m) => logged.push(m) });

  const staged = show(dir, ['diff', '--cached', '--name-only']);
  assert.ok(
    staged.includes('app.ts'),
    '(a) task.91: the out-of-scope tracked modification IS staged — completeness (was the silent drop)',
  );
  assert.ok(
    staged.includes('docs/tasks/task.18/feature.ts'),
    '(b) new file inside storyDir IS staged',
  );
  assert.ok(
    !staged.includes('implementation.1.md'),
    '(c) in-progress report is EXCLUDED even though it is a tracked/new file in scope',
  );
  assert.ok(!staged.includes('coverage-junk.txt'), '(d) out-of-scope untracked file is NOT staged');
  // No spurious drop warning for app.ts — it was staged, so the under-scope drop set is empty for it.
  assert.ok(
    !logged.some((m) => m.includes('staging drop') && m.includes('app.ts')),
    'the now-staged tracked mod is NOT reported as a drop',
  );

  // Prove it actually lands in a commit (not just the index).
  g(['commit', '-q', '-m', 'scoped commit']);
  const committed = show(dir, ['show', '--name-only', '--pretty=format:', 'HEAD']);
  assert.ok(
    committed.includes('app.ts'),
    'the out-of-scope tracked mod is in the commit (task.91)',
  );
  assert.ok(
    !committed.includes('implementation.1.md'),
    'the report never lands in the scoped commit',
  );
});

// task.114: a rename's old side is a tracked DELETION (unconstrained pre-task.114); the new side is an
// UNTRACKED addition (already scope-bounded). Before this task, an out-of-scope rename half-applied —
// the old path was deleted repo-wide while the new path stayed out of scope, so the commit deleted a
// file without its replacement. The deletion-scope guard makes an out-of-scope rename stage NEITHER side.
test('scope allowlist (task.114): an out-of-scope rename stages NEITHER side — no lone deletion', async () => {
  const { dir } = initRepoWithOrigin();
  const g = (args: string[]) => execFileSync('git', args, { cwd: dir });

  // Baseline tracked file OUTSIDE the work-item dir.
  mkdirSync(path.join(dir, 'src'), { recursive: true });
  mkdirSync(path.join(dir, 'docs/tasks/task.114'), { recursive: true });
  writeFileSync(path.join(dir, 'src/old.ts'), 'export const a = 1;\n');
  g(['add', '-A']);
  g(['commit', '-q', '-m', 'baseline tracked file']);

  // Rename it — both old and new paths are OUTSIDE the work-item scope. `git mv` stages the rename
  // immediately; `git reset` unstages it to simulate the pipeline's pre-stage working-tree state
  // (an agent's rename is unstaged until `stageChanges` runs) — matches the task.114 review's live
  // git rename experiment.
  g(['mv', 'src/old.ts', 'src/new.ts']);
  g(['reset']);

  await stageChanges({ workingDir: dir, scope: ['docs/tasks/task.114'] });

  const staged = show(dir, ['diff', '--cached', '--name-only']);
  assert.ok(!staged.includes('src/old.ts'), 'old-side deletion NOT staged (no lone deletion)');
  assert.ok(
    !staged.includes('src/new.ts'),
    'new untracked side NOT staged (still allowlist-bounded)',
  );
});

test('scope allowlist (task.114): an in-scope rename stages BOTH sides', async () => {
  const { dir } = initRepoWithOrigin();
  const g = (args: string[]) => execFileSync('git', args, { cwd: dir });

  const taskDir = 'docs/tasks/task.114';
  mkdirSync(path.join(dir, taskDir), { recursive: true });
  writeFileSync(path.join(dir, taskDir, 'old.ts'), 'export const a = 1;\n');
  g(['add', '-A']);
  g(['commit', '-q', '-m', 'baseline tracked file']);

  // Rename WITHIN the work-item scope — both old and new paths are in scope. `git mv` stages the
  // rename immediately; `git reset` unstages it to simulate the pre-stage working-tree state.
  g(['mv', `${taskDir}/old.ts`, `${taskDir}/new.ts`]);
  g(['reset']);

  await stageChanges({ workingDir: dir, scope: [taskDir] });

  // `--no-renames`: both sides are staged as a similarity-100% rename pair, which a rename-detecting
  // `git diff --cached --name-only` would collapse to a single (new-path-only) line — this must assert
  // BOTH underlying paths landed in the index, so rename detection is disabled for this check.
  const staged = show(dir, ['diff', '--cached', '--no-renames', '--name-only']);
  assert.ok(staged.includes(`${taskDir}/old.ts`), 'in-scope old-side deletion IS staged');
  assert.ok(staged.includes(`${taskDir}/new.ts`), 'in-scope new-side addition IS staged');
});

test('scope mode does NOT stage a tracked `.agents` modification even within the repo, and does NOT flag it as a drop (task.42 vendored backstop)', async () => {
  const { dir } = initRepoWithOrigin();
  const g = (args: string[]) => execFileSync('git', args, { cwd: dir });

  const taskDir = 'docs/tasks/task.42';
  mkdirSync(path.join(dir, '.agents', 'skills'), { recursive: true });
  mkdirSync(path.join(dir, taskDir), { recursive: true });
  // Baseline: a tracked vendored file + a tracked in-scope deliverable.
  writeFileSync(path.join(dir, '.agents', 'skills', 'vendored.ts'), 'export const a = 1;\n');
  writeFileSync(path.join(dir, taskDir, 'deliverable.ts'), 'export const b = 1;\n');
  g(['add', '-A']);
  g(['commit', '-q', '-m', 'baseline vendored + deliverable']);

  // Modify BOTH: the vendored tree (simulating `prettier --write .`) and the in-scope deliverable.
  writeFileSync(path.join(dir, '.agents', 'skills', 'vendored.ts'), 'export const a = 2;\n');
  writeFileSync(path.join(dir, taskDir, 'deliverable.ts'), 'export const b = 2;\n');

  const logged: string[] = [];
  await stageChanges({ workingDir: dir, scope: [taskDir], log: (m) => logged.push(m) });

  const staged = show(dir, ['diff', '--cached', '--name-only']);
  assert.ok(staged.includes('docs/tasks/task.42/deliverable.ts'), 'in-scope deliverable IS staged');
  assert.ok(
    !staged.includes('.agents/skills/vendored.ts'),
    'tracked `.agents` modification is NOT staged — the task.39 leak is closed',
  );
  // Vendored mods are an intentional skip, not a dropped deliverable → no drop warning for them.
  assert.ok(
    !logged.some((m) => m.includes('.agents/skills/vendored.ts')),
    'a vendored tracked mod is NOT reported as a drop',
  );
});

test('task.91: an UNTRACKED file under a vendored prefix is NOT staged even with repo-wide tracked staging (leak backstop intact)', async () => {
  const { dir } = initRepoWithOrigin();
  const g = (args: string[]) => execFileSync('git', args, { cwd: dir });

  const taskDir = 'docs/tasks/task.91';
  mkdirSync(path.join(dir, taskDir), { recursive: true });
  mkdirSync(path.join(dir, '.agents', 'skills'), { recursive: true });
  // Baseline in-scope tracked deliverable so there is a real tracked mod driving the repo-wide add below.
  writeFileSync(path.join(dir, taskDir, 'deliverable.ts'), 'export const b = 1;\n');
  g(['add', '-A']);
  g(['commit', '-q', '-m', 'baseline deliverable']);

  // A tracked mod (in scope) + an UNTRACKED file under the vendored tree (simulating a freshly generated
  // vendored artifact) + an out-of-scope tracked mod.
  writeFileSync(path.join(dir, taskDir, 'deliverable.ts'), 'export const b = 2;\n');
  writeFileSync(path.join(dir, '.agents', 'skills', 'new-untracked.ts'), 'export const v = 1;\n');

  await stageChanges({ workingDir: dir, scope: [taskDir] });

  const staged = show(dir, ['diff', '--cached', '--name-only']);
  assert.ok(
    staged.includes('docs/tasks/task.91/deliverable.ts'),
    'the in-scope tracked mod IS staged',
  );
  assert.ok(
    !staged.includes('.agents/skills/new-untracked.ts'),
    'an UNTRACKED vendored file is NEVER staged — repo-wide tracked staging (task.91) touches tracked paths only',
  );
});

// ── task.84: missing-path tolerance — a stale reported scope path can't crash the qa-fix commit ──────

test('task.84: stageChanges scope mode does NOT throw when a reported scope path is absent from the worktree; it stages the present in-scope files and logs the phantom as dropped', async () => {
  const { dir } = initRepoWithOrigin();

  const taskDir = 'docs/tasks/task.84';
  mkdirSync(path.join(dir, taskDir), { recursive: true });
  // Reality the agent produced: a real new flat-config file + an in-scope deliverable…
  writeFileSync(path.join(dir, 'eslint.config.js'), 'export default [];\n');
  writeFileSync(path.join(dir, taskDir, 'notes.ts'), 'export const n = 1;\n');
  // …but `lastFilesModified` still names `.eslintrc.cjs`, which the agent created-then-deleted: it is
  // NOT on disk. The pre-task.84 `git add -- … .eslintrc.cjs` fatally errored here ("pathspec did not
  // match any files") and halted the whole develop-task pipeline before finalise.
  const logged: string[] = [];
  await assert.doesNotReject(
    () =>
      stageChanges({
        workingDir: dir,
        scope: [taskDir, 'eslint.config.js', '.eslintrc.cjs'],
        log: (m) => logged.push(m),
      }),
    'a stale/renamed reported path must never fatal `git add` (task.84)',
  );

  const staged = show(dir, ['diff', '--cached', '--name-only']);
  assert.ok(staged.includes('eslint.config.js'), 'the real new flat-config file IS staged');
  assert.ok(staged.includes('docs/tasks/task.84/notes.ts'), 'the in-scope deliverable IS staged');
  assert.ok(!staged.includes('.eslintrc.cjs'), 'the phantom path is never staged');
  // The phantom is surfaced loudly (advisory), not silently swallowed.
  assert.ok(
    logged.some((m) => m.includes('.eslintrc.cjs') && m.includes('absent from the worktree')),
    'the dropped phantom path is logged',
  );
});

test('task.84: on a fully-consistent scope the new-files staging is an enumerate-then-add sequence (ls-files → add), never the old raw `git add -- …scope` (regression)', async () => {
  const { run, calls } = fakeRunner({
    'diff --name-only': 'docs/tasks/task.84/a.ts\0', // one in-scope tracked mod (NUL-delimited)
    'ls-files -o': 'docs/tasks/task.84/b.ts\0', // one in-scope new untracked file (NUL-delimited)
  });
  await stageChanges({ workingDir: '/x', scope: ['docs/tasks/task.84'], runGit: run });
  // Sequence: probe tracked mods → add the in-scope tracked mod → ENUMERATE new files → add them → guard.
  assert.deepEqual(calls[0], ['diff', '--name-only', '-z']);
  assert.deepEqual(calls[1], ['add', '--', 'docs/tasks/task.84/a.ts']);
  assert.deepEqual(calls[2], [
    'ls-files',
    '-o',
    '-z',
    '--exclude-standard',
    '--',
    'docs/tasks/task.84',
    ':(exclude)*.implementation.*.md',
  ]);
  assert.deepEqual(calls[3], ['add', '--', 'docs/tasks/task.84/b.ts']);
  assert.deepEqual(calls[4], ['diff', '--cached', '--name-only', '-z']);
  // The pre-task.84 raw pathspec add (`git add -- docs/tasks/task.84 :(exclude)…`) is GONE — the crash
  // site no longer exists, so a stale scope entry can never reach a fataling `git add`.
  assert.ok(
    !calls.some(
      (c) =>
        c[0] === 'add' &&
        c.includes('docs/tasks/task.84') &&
        c.some((a) => a.startsWith(':(exclude)')),
    ),
    'the raw `git add -- …scope :(exclude)report` new-files add must no longer be issued',
  );
});

// ── task.85: NUL-safe scoped staging — a non-ASCII/control-char filename must round-trip through the ──
// ── five scope-relevant reads without fataling `git add` or false-leaking the task.42 guard. Only real ──
// ── git reproduces `core.quotePath` C-quoting, so these use `initRepoWithOrigin()` (the fakeRunner ──
// ── returns whatever bytes it is given and cannot prove the round-trip). ──

test('task.85: an untracked non-ASCII in-scope file is staged without fataling `git add` OR the guard', async () => {
  const { dir } = initRepoWithOrigin();
  const taskDir = 'docs/tasks/task.85';
  mkdirSync(path.join(dir, taskDir), { recursive: true });
  // Without `-z`, git C-quotes this path (`"docs/tasks/task.85/caf\303\251.ts"`) in `ls-files -o` output;
  // the quoted literal then matches nothing in `git add -- <path>` and fatals, and the guard's own
  // `diff --cached --name-only` read would see the quoted path as out-of-scope and throw a false leak.
  writeFileSync(path.join(dir, taskDir, 'café.ts'), 'export const c = 1;\n');
  await assert.doesNotReject(
    () => stageChanges({ workingDir: dir, scope: [taskDir] }),
    'a non-ASCII new file must not fatal the new-files add OR the assertStagedWithinScope guard',
  );
  const staged = show(dir, ['diff', '--cached', '--name-only']); // display read (still C-quoted here)
  assert.ok(
    staged.includes('caf') && staged.trim().length > 0,
    `the non-ASCII new file IS staged (got: ${staged.trim()})`,
  );
});

test('task.85: a tracked-modified non-ASCII in-scope file is staged (not dropped) and not false-leaked', async () => {
  const { dir } = initRepoWithOrigin();
  const g = (a: string[]) => execFileSync('git', a, { cwd: dir });
  const taskDir = 'docs/tasks/task.85';
  mkdirSync(path.join(dir, taskDir), { recursive: true });
  writeFileSync(path.join(dir, taskDir, 'café.ts'), 'export const c = 1;\n');
  g(['add', '-A']);
  g(['commit', '-q', '-m', 'baseline non-ascii deliverable']);
  writeFileSync(path.join(dir, taskDir, 'café.ts'), 'export const c = 2;\n'); // now a tracked mod
  const logged: string[] = [];
  await assert.doesNotReject(
    () => stageChanges({ workingDir: dir, scope: [taskDir], log: (m) => logged.push(m) }),
    'a tracked-modified non-ASCII file stages via the -z tracked-mods read without throwing',
  );
  const staged = show(dir, ['diff', '--cached', '--name-only']);
  assert.ok(staged.includes('caf'), 'the tracked-modified non-ASCII file IS staged (not dropped)');
  assert.ok(
    !logged.some((m) => m.includes('staging drop') && m.includes('caf')),
    'the in-scope non-ASCII tracked mod must NOT be reported as a dropped deliverable',
  );
});

test('task.84: a reported tracked file the agent DELETED is staged as a deletion via the tracked-mods add; its now-absent worktree path is skipped by the new-files enumeration without error', async () => {
  const { dir } = initRepoWithOrigin();
  const g = (args: string[]) => execFileSync('git', args, { cwd: dir });

  const taskDir = 'docs/tasks/task.84';
  mkdirSync(path.join(dir, taskDir), { recursive: true });
  writeFileSync(path.join(dir, taskDir, 'legacy.ts'), 'export const l = 1;\n');
  g(['add', '-A']);
  g(['commit', '-q', '-m', 'baseline in-scope deliverable']);

  // The agent deletes (in the worktree only, unstaged) the tracked file it earlier reported.
  rmSync(path.join(dir, taskDir, 'legacy.ts'));

  const logged: string[] = [];
  await assert.doesNotReject(() =>
    stageChanges({
      workingDir: dir,
      scope: [taskDir, `${taskDir}/legacy.ts`],
      log: (m) => logged.push(m),
    }),
  );

  const staged = show(dir, ['diff', '--cached', '--name-only']);
  assert.ok(
    staged.includes('docs/tasks/task.84/legacy.ts'),
    'the deletion of the reported tracked file IS staged (via the tracked-mods add, not the new-files add)',
  );
  // task.84 CR-1: a staged deletion must NOT be false-flagged as a dropped/absent deliverable — the
  // drop-log excludes anything in the staged set, so the loud advisory stays trustworthy.
  assert.ok(
    !logged.some((m) => m.includes('absent from the worktree') && m.includes('legacy.ts')),
    'a reported tracked file staged as a deletion is NOT logged as dropped (drop set derives from git staged state, not raw fs)',
  );
});

// ── task.18: observability guard (reportOutOfScopeUntracked) — pure read, no mutation ────────────

test('reportOutOfScopeUntracked returns + logs only the untracked paths outside scope', async () => {
  const logged: string[] = [];
  const { run, calls } = fakeRunner({
    'status --porcelain':
      '?? coverage-junk.txt\n?? docs/tasks/task.18/feature.ts\n M app.ts\n?? docs/tasks/task.18\n',
  });
  const out = await reportOutOfScopeUntracked({
    workingDir: '/x',
    scope: ['docs/tasks/task.18'],
    runGit: run,
    log: (m) => logged.push(m),
  });
  // `feature.ts` is BENEATH the scope entry and `docs/tasks/task.18` equals it → both in scope.
  // ` M app.ts` is a tracked modification (not `??`) → ignored. Only `coverage-junk.txt` is out of scope.
  assert.deepEqual(out, ['coverage-junk.txt']);
  assert.equal(logged.length, 1);
  assert.ok(logged[0].includes('coverage-junk.txt'));
  // Pure read — only `git status`, never `git add`/`commit`.
  assert.ok(
    calls.every((c) => c[0] === 'status'),
    'observability must not stage or commit',
  );
});

test('reportOutOfScopeUntracked stays silent and returns [] when every untracked path is in scope', async () => {
  const logged: string[] = [];
  const { run } = fakeRunner({
    'status --porcelain': '?? docs/tasks/task.18/feature.ts\n',
  });
  const out = await reportOutOfScopeUntracked({
    workingDir: '/x',
    scope: ['docs/tasks/task.18'],
    runGit: run,
    log: (m) => logged.push(m),
  });
  assert.deepEqual(out, []);
  assert.equal(logged.length, 0);
});

test('reportOutOfScopeUntracked normalises an ABSOLUTE scope entry against workingDir (clone-relative match)', async () => {
  const logged: string[] = [];
  const { run } = fakeRunner({
    // git status paths are clone-RELATIVE; the scope entry below is an ABSOLUTE clone path
    // (as `state.workItemDir` is) — the in-scope report + a root deliverable must NOT be flagged.
    'status --porcelain':
      '?? docs/tasks/task.18/task.18.implementation.1.md\n?? .prettierrc.json\n?? coverage/lcov.info\n',
  });
  const out = await reportOutOfScopeUntracked({
    workingDir: '/x',
    // absolute workItemDir (with trailing slash) + a relative deliverable in lastFilesModified
    scope: ['/x/docs/tasks/task.18/', '.prettierrc.json'],
    runGit: run,
    log: (m) => logged.push(m),
  });
  // The report (beneath the absolute workItemDir) and `.prettierrc.json` (exact relative match) are in
  // scope; only the un-listed coverage artifact is out of scope.
  assert.deepEqual(out, ['coverage/lcov.info']);
  assert.equal(logged.length, 1);
  assert.ok(logged[0].includes('coverage/lcov.info'));
});

// ── task.42: scope normalisation + bidirectional staging guard ────────────────────────────────────

test('normaliseScope makes an absolute workItemDir clone-relative, strips trailing slash, keeps relative entries, drops empties', () => {
  assert.deepEqual(
    normaliseScope(
      ['/x/docs/tasks/task.42/', 'src/mastra/pipeline/tools/commit.ts', '/x', '/x/'],
      '/x',
    ),
    ['docs/tasks/task.42', 'src/mastra/pipeline/tools/commit.ts'],
  );
});

test('assertStagedWithinScope: a staged path INSIDE the (task.91-widened) scope does NOT throw; one OUTSIDE it still does', async () => {
  // task.91 — the real call site passes guardScope = effectiveScope + tracked mods, so a staged tracked
  // mod outside the declared work-item dir is now in scope and must NOT trip the leak throw.
  const widened = fakeRunner({
    'diff --cached': 'docs/tasks/task.42/ok.ts\0src/out-of-dir-mod.ts\0',
  });
  const clean = await assertStagedWithinScope({
    workingDir: '/x',
    scope: ['docs/tasks/task.42', 'src/out-of-dir-mod.ts'], // guardScope includes the tracked mod
    runGit: widened.run,
  });
  assert.deepEqual(clean.leaked, [], 'a staged path present in the widened scope is not a leak');

  // A staged path NOT in scope (a vendored/untracked leak — never added to guardScope) still throws.
  const { run } = fakeRunner({ 'diff --cached': 'docs/tasks/task.42/ok.ts\0.agents/leaked.ts\0' });
  await assert.rejects(
    () => assertStagedWithinScope({ workingDir: '/x', scope: ['docs/tasks/task.42'], runGit: run }),
    (err: unknown) => err instanceof CommitToolError && err.message.includes('.agents/leaked.ts'),
  );
});

test('assertStagedWithinScope warns + returns the dropped tracked mod (under-scope), ignores vendored, never throws', async () => {
  const logged: string[] = [];
  const { run } = fakeRunner({
    'diff --cached': 'docs/tasks/task.42/ok.ts\0', // everything staged is in scope → no leak (NUL-delimited)
    'diff --name-only': 'src/other.ts\0.agents/skills/x.ts\0', // tracked mods still unstaged (NUL-delimited)
  });
  const result = await assertStagedWithinScope({
    workingDir: '/x',
    scope: ['docs/tasks/task.42'],
    runGit: run,
    log: (m) => logged.push(m),
  });
  // `src/other.ts` is out of scope + non-vendored → a candidate drop; `.agents/skills/x.ts` is vendored
  // → an intentional skip, not flagged.
  assert.deepEqual(result.leaked, []);
  assert.deepEqual(result.dropped, ['src/other.ts']);
  assert.equal(logged.length, 1);
  assert.ok(logged[0].includes('src/other.ts'));
  assert.ok(!logged[0].includes('.agents/skills/x.ts'));
});

test('stageChanges scope mode: an out-of-scope TRACKED mod does NOT throw (task.91 guardScope), but a staged untracked/vendored leak still DOES (task.39 backstop)', async () => {
  // (1) A tracked mod outside the declared scope is staged (task.91). stageChanges widens the guard scope
  //     to include every tracked mod, so the over-scope leak check does NOT throw on it.
  const trackedOk = fakeRunner({
    'diff --name-only': 'unrelated/elsewhere.ts\0', // a tracked mod, outside the declared scope (NUL-delimited)
    'diff --cached': 'unrelated/elsewhere.ts\0', // …and it is what ends up staged (NUL-delimited)
  });
  await assert.doesNotReject(
    () => stageChanges({ workingDir: '/x', scope: ['docs/tasks/task.42'], runGit: trackedOk.run }),
    'task.91: a tracked mod outside the declared scope stages without throwing',
  );

  // (2) A staged path that is NOT a tracked mod (an untracked/vendored leak) is absent from guardScope, so
  //     the over-scope leak check still throws — the task.39 backstop is intact.
  const untrackedLeak = fakeRunner({
    'diff --name-only': '', // no tracked mods → guardScope stays == effectiveScope
    'diff --cached': '.agents/leaked.ts\0', // a vendored path leaked into the stage (NUL-delimited)
  });
  await assert.rejects(
    () =>
      stageChanges({ workingDir: '/x', scope: ['docs/tasks/task.42'], runGit: untrackedLeak.run }),
    CommitToolError,
  );
});
