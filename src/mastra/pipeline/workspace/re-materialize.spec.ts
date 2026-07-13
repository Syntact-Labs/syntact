import { test, after, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { execFile, execFileSync } from 'node:child_process';
import { promisify } from 'node:util';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync, existsSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  isWorkingTreeReady,
  reMaterialize,
  BranchAbsentError,
  RematerializeError,
  type CreateRunSandbox,
  type GitRunner,
} from './re-materialize.ts';
import { cloneRepo } from './provision.ts';
import type { WorkspaceSandbox } from '@mastra/core/workspace';

const execFileAsync = promisify(execFile);
const tmp = mkdtempSync(path.join(os.tmpdir(), 'syntact-rematerialize-'));
after(() => rmSync(tmp, { recursive: true, force: true }));

const STORY_BRANCH = 'feature/story.6.5.re-materialize-on-resume-gate';
const BASE_BRANCH = 'develop';

/** Real host git runner ({stdout,stderr}) injected into the helper — no network, file:// only. */
const git: GitRunner = async (args, cwd) => {
  const { stdout, stderr } = await execFileAsync('git', args, { cwd });
  return { stdout, stderr };
};

/**
 * Build a `file://` bare remote carrying baseBranch plus (when `withStoryBranch`) the story branch.
 * Returns the bare remote's `file://` URL. Offline, deterministic, hermetic.
 */
function seedRemote(name: string, withStoryBranch: boolean): string {
  const src = path.join(tmp, `${name}-src`);
  const bare = path.join(tmp, `${name}-bare.git`);
  mkdirSync(src, { recursive: true });
  const g = (args: string[]) => execFileSync('git', args, { cwd: src });
  g(['init', '-b', BASE_BRANCH]);
  g(['config', 'user.email', 't@t.dev']);
  g(['config', 'user.name', 'T']);
  mkdirSync(path.join(src, 'docs'));
  writeFileSync(path.join(src, 'docs', 'README.md'), '# docs');
  g(['add', '-A']);
  g(['commit', '-m', 'seed develop']);
  if (withStoryBranch) {
    g(['checkout', '-b', STORY_BRANCH]);
    writeFileSync(path.join(src, 'work.txt'), 'in-progress story work');
    g(['add', '-A']);
    g(['commit', '-m', 'story work']);
    g(['checkout', BASE_BRANCH]);
  }
  execFileSync('git', ['init', '--bare', bare]);
  g(['remote', 'add', 'origin', `file://${bare}`]);
  g(['push', 'origin', BASE_BRANCH]);
  if (withStoryBranch) g(['push', 'origin', STORY_BRANCH]);
  return `file://${bare}`;
}

/** Spy sandbox factory: records calls + returns a minimal real-enough WorkspaceSandbox. */
function spySandbox() {
  const calls: { workingDir: string }[] = [];
  const started: string[] = [];
  const sandboxes: WorkspaceSandbox[] = [];
  const factory: CreateRunSandbox = ({ workingDir }) => {
    calls.push({ workingDir });
    const sandbox = {
      id: `sb-${calls.length}`,
      name: 'spy',
      provider: 'local',
      status: 'stopped',
      start: async () => {
        started.push(workingDir);
      },
      destroy: async () => {},
    } as unknown as WorkspaceSandbox;
    sandboxes.push(sandbox);
    return sandbox;
  };
  return { calls, started, sandboxes, factory };
}

afterEach(async () => {
  // Defensive: destroy any sandboxes created in a test (spies are no-ops; real ones would clean up).
});

// ── IV1: cold reconstruct — missing workingDir → re-clone + fetch + checkout + bind ───────────
test('IV1 cold reconstruct: rebuilds the tree at the story branch and binds a sandbox', async () => {
  const repoUrl = seedRemote('iv1', true);
  const workingDir = path.join(tmp, 'iv1-clone', 'run-1'); // missing path
  assert.equal(existsSync(workingDir), false);
  const sb = spySandbox();

  const { sandbox } = await reMaterialize({
    repoUrl,
    baseBranch: BASE_BRANCH,
    storyBranch: STORY_BRANCH,
    workingDir,
    cloneRepo, // real 6.2 cloneRepo against the file:// remote
    git, // real host git
    createRunSandbox: sb.factory,
  });

  assert.ok(existsSync(path.join(workingDir, '.git')), 'clone present');
  const head = (await git(['rev-parse', '--abbrev-ref', 'HEAD'], workingDir)).stdout.trim();
  assert.equal(head, STORY_BRANCH, 'story branch checked out');
  assert.ok(existsSync(path.join(workingDir, 'work.txt')), 'story-branch content restored');
  assert.equal(sb.calls.length, 1, 'sandbox bound exactly once');
  assert.equal(sb.calls[0].workingDir, workingDir, 'sandbox bound to reconstructed workingDir');
  assert.deepEqual(sb.started, [workingDir], 'sandbox started');
  assert.equal(sandbox.id, 'sb-1');
});

// ── IV2: warm no-op — intact tree → no re-clone (spy cloneRepo asserts zero calls) ────────────
test('IV2 warm no-op: isWorkingTreeReady is true and the cold path is not taken', async () => {
  const repoUrl = seedRemote('iv2', true);
  const workingDir = path.join(tmp, 'iv2-clone', 'run-1');
  // Pre-build an intact, checked-out tree (the warm-process state).
  await cloneRepo({ repoUrl, baseBranch: BASE_BRANCH, workingDir });
  await git(['fetch', 'origin', STORY_BRANCH], workingDir);
  await git(['checkout', '-B', STORY_BRANCH, 'FETCH_HEAD'], workingDir);

  assert.equal(await isWorkingTreeReady({ workingDir, storyBranch: STORY_BRANCH, git }), true);

  // If the warm path were taken, reMaterialize would NOT run — prove the gate decision by asserting
  // that a re-clone would only happen via the cold path. A spy cloneRepo records zero calls.
  let cloneCalls = 0;
  const spyClone = async () => {
    cloneCalls += 1;
  };
  const ready = await isWorkingTreeReady({ workingDir, storyBranch: STORY_BRANCH, git });
  if (!ready) {
    await reMaterialize({
      repoUrl,
      baseBranch: BASE_BRANCH,
      storyBranch: STORY_BRANCH,
      workingDir,
      cloneRepo: spyClone,
      git,
      createRunSandbox: spySandbox().factory,
    });
  }
  assert.equal(cloneCalls, 0, 'warm tree → cloneRepo never invoked');
});

// ── IV2 sub-case: incomplete tree (wrong branch) → NOT ready → cold path ──────────────────────
test('incomplete tree: wrong branch checked out → isWorkingTreeReady is false', async () => {
  const repoUrl = seedRemote('incomplete', true);
  const workingDir = path.join(tmp, 'incomplete-clone', 'run-1');
  await cloneRepo({ repoUrl, baseBranch: BASE_BRANCH, workingDir }); // sits on develop, not storyBranch
  assert.equal(
    await isWorkingTreeReady({ workingDir, storyBranch: STORY_BRANCH, git }),
    false,
    'wrong branch → not ready',
  );
});

test('incomplete tree: missing .git directory → isWorkingTreeReady is false', async () => {
  const workingDir = path.join(tmp, 'no-git');
  mkdirSync(workingDir, { recursive: true });
  writeFileSync(path.join(workingDir, 'file.txt'), 'x'); // dir exists but no clone
  assert.equal(await isWorkingTreeReady({ workingDir, storyBranch: STORY_BRANCH, git }), false);
});

// ── IV3: branch absent on origin → BranchAbsentError naming the branch (R3-14 HALT) ───────────
test('IV3 branch absent: reMaterialize throws BranchAbsentError naming the branch', async () => {
  const repoUrl = seedRemote('iv3', false); // remote has ONLY develop, no story branch
  const workingDir = path.join(tmp, 'iv3-clone', 'run-1');
  const sb = spySandbox();

  await assert.rejects(
    () =>
      reMaterialize({
        repoUrl,
        baseBranch: BASE_BRANCH,
        storyBranch: STORY_BRANCH,
        workingDir,
        cloneRepo,
        git,
        createRunSandbox: sb.factory,
      }),
    (err: unknown) => {
      assert.ok(err instanceof BranchAbsentError, 'BranchAbsentError thrown');
      assert.ok(err instanceof RematerializeError, 'subclass of RematerializeError');
      assert.equal(err.branch, STORY_BRANCH, 'error carries the branch name');
      assert.ok(err.message.includes(STORY_BRANCH), 'message names the missing branch');
      assert.ok(!err.message.includes('file://'), 'message is secret/URL-free');
      return true;
    },
  );
  assert.equal(sb.calls.length, 0, 'sandbox never bound when checkout fails');
});

// ── re-materialize clears a stale partial dir before cloning (cold-resume edge case) ──────────
test('cold reconstruct clears a stale non-empty workingDir before re-cloning', async () => {
  const repoUrl = seedRemote('stale', true);
  const workingDir = path.join(tmp, 'stale-clone', 'run-1');
  mkdirSync(workingDir, { recursive: true });
  writeFileSync(path.join(workingDir, 'leftover.txt'), 'partial junk'); // non-empty → git clone would refuse

  const sb = spySandbox();
  await reMaterialize({
    repoUrl,
    baseBranch: BASE_BRANCH,
    storyBranch: STORY_BRANCH,
    workingDir,
    cloneRepo,
    git,
    createRunSandbox: sb.factory,
  });

  assert.ok(existsSync(path.join(workingDir, '.git')), 'clone succeeded into the cleared dir');
  assert.equal(existsSync(path.join(workingDir, 'leftover.txt')), false, 'stale file removed');
  const head = (await git(['rev-parse', '--abbrev-ref', 'HEAD'], workingDir)).stdout.trim();
  assert.equal(head, STORY_BRANCH);
});
