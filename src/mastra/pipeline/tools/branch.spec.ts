import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  ensureBranches,
  ensureStandaloneBranch,
  epicBranchName,
  storyBranchName,
  BranchToolError,
} from './branch.ts';

const EPIC = 'feature/epic.7.deterministic-tool-layer';
const STORY = 'feature/story.7.1.branch-tool';
const TASK = 'feature/task.8.per-role-model-config';

function newRepo(): string {
  const dir = mkdtempSync(path.join(os.tmpdir(), 'branch-spec-'));
  const g = (args: string[]) => execFileSync('git', args, { cwd: dir });
  g(['init', '-q']);
  g(['config', 'user.email', 't@t']);
  g(['config', 'user.name', 't']);
  g(['commit', '-q', '--allow-empty', '-m', 'init']);
  g(['branch', '-M', 'develop']);
  return dir;
}

const branches = (dir: string) =>
  execFileSync('git', ['branch', '--format=%(refname:short)'], { cwd: dir })
    .toString()
    .split('\n')
    .filter(Boolean);

const currentBranch = (dir: string) =>
  execFileSync('git', ['rev-parse', '--abbrev-ref', 'HEAD'], { cwd: dir }).toString().trim();

test('creates epic from base and story from epic', async () => {
  const dir = newRepo();
  const r = await ensureBranches({
    epicBranch: EPIC,
    storyBranch: STORY,
    baseBranch: 'develop',
    workingDir: dir,
  });
  assert.equal(r.createdEpicBranch, true);
  assert.equal(r.createdStoryBranch, true);
  assert.ok(branches(dir).includes(EPIC) && branches(dir).includes(STORY));
  // current checkout is the story branch (AC3/AC5).
  assert.equal(currentBranch(dir), STORY);
  // AC4: story descends from epic, not develop (throws if not an ancestor).
  execFileSync('git', ['merge-base', '--is-ancestor', EPIC, STORY], { cwd: dir });
});

test('re-run is a no-op (IV1)', async () => {
  const dir = newRepo();
  await ensureBranches({
    epicBranch: EPIC,
    storyBranch: STORY,
    baseBranch: 'develop',
    workingDir: dir,
  });
  const before = branches(dir).sort();
  const r = await ensureBranches({
    epicBranch: EPIC,
    storyBranch: STORY,
    baseBranch: 'develop',
    workingDir: dir,
  });
  assert.equal(r.createdEpicBranch, false);
  assert.equal(r.createdStoryBranch, false);
  assert.deepEqual(branches(dir).sort(), before);
});

test('reuses a pre-existing epic branch, still creates story from it', async () => {
  const dir = newRepo();
  // Pre-create the epic branch out of band so only the story branch is new.
  execFileSync('git', ['branch', EPIC, 'develop'], { cwd: dir });
  const r = await ensureBranches({
    epicBranch: EPIC,
    storyBranch: STORY,
    baseBranch: 'develop',
    workingDir: dir,
  });
  assert.equal(r.createdEpicBranch, false);
  assert.equal(r.createdStoryBranch, true);
  execFileSync('git', ['merge-base', '--is-ancestor', EPIC, STORY], { cwd: dir });
});

test('rejects legacy epic/ prefix (IV2)', async () => {
  const dir = newRepo();
  await assert.rejects(
    () =>
      ensureBranches({
        epicBranch: 'epic/epic.7.x',
        storyBranch: STORY,
        baseBranch: 'develop',
        workingDir: dir,
      }),
    BranchToolError,
  );
});

test('rejects a story branch with a non-story prefix (IV2)', async () => {
  const dir = newRepo();
  await assert.rejects(
    () =>
      ensureBranches({
        epicBranch: EPIC,
        storyBranch: 'story/7.1.x',
        baseBranch: 'develop',
        workingDir: dir,
      }),
    BranchToolError,
  );
});

test('rejects an empty baseBranch (no hard-coded develop)', async () => {
  const dir = newRepo();
  await assert.rejects(
    () => ensureBranches({ epicBranch: EPIC, storyBranch: STORY, baseBranch: '', workingDir: dir }),
    BranchToolError,
  );
});

test('name constructors', () => {
  assert.equal(epicBranchName({ epic: 7, name: 'deterministic-tool-layer' }), EPIC);
  assert.equal(storyBranchName({ epic: 7, story: 1, name: 'branch-tool' }), STORY);
});

// ── ensureStandaloneBranch (Story 15.2, E2) — the no-epic task/hotfix sibling of ensureBranches ──

test('ensureStandaloneBranch creates the branch directly from base when absent', async () => {
  const dir = newRepo();
  const r = await ensureStandaloneBranch({ branch: TASK, baseBranch: 'develop', workingDir: dir });
  assert.equal(r.created, true);
  assert.ok(branches(dir).includes(TASK));
  // current checkout is the task branch.
  assert.equal(currentBranch(dir), TASK);
  // task branch descends DIRECTLY from develop, with no epic parent (throws if not an ancestor).
  execFileSync('git', ['merge-base', '--is-ancestor', 'develop', TASK], { cwd: dir });
});

test('ensureStandaloneBranch checks out a pre-existing branch (idempotent)', async () => {
  const dir = newRepo();
  execFileSync('git', ['branch', TASK, 'develop'], { cwd: dir }); // pre-create out of band
  const r = await ensureStandaloneBranch({ branch: TASK, baseBranch: 'develop', workingDir: dir });
  assert.equal(r.created, false);
  assert.equal(currentBranch(dir), TASK);
});

test('ensureStandaloneBranch rejects a non-feature/ branch', async () => {
  const dir = newRepo();
  await assert.rejects(
    () => ensureStandaloneBranch({ branch: 'task/8.x', baseBranch: 'develop', workingDir: dir }),
    BranchToolError,
  );
});

test('ensureStandaloneBranch rejects an empty baseBranch', async () => {
  const dir = newRepo();
  await assert.rejects(
    () => ensureStandaloneBranch({ branch: TASK, baseBranch: '', workingDir: dir }),
    BranchToolError,
  );
});
