/**
 * Specs for the pure dogfood-remote core (task.71). Pin the PR-sweep blast radius
 * (`isPipelinePrHead`), the frontmatter status read the reset precondition depends on, and the
 * ls-remote parsing the branch sweep depends on. Runs under `node --experimental-strip-types`.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  configForKind,
  isPipelinePrHead,
  isTerminalWorkItemStatus,
  parseFrontmatterStatus,
  parseLsRemoteHeads,
  STORY_CONFIG,
  TASK_CONFIG,
} from './dogfood-remote-core.ts';

describe('isPipelinePrHead — the PR-sweep selection filter', () => {
  it('matches the three pipeline head families (dot-qualified)', () => {
    assert.equal(isPipelinePrHead('feature/task.1.eslint-prettier-config'), true);
    assert.equal(isPipelinePrHead('feature/story.1.1.add-and-list-tasks'), true);
    assert.equal(isPipelinePrHead('feature/epic.1.task-management'), true);
  });

  it('never matches human/non-pipeline heads', () => {
    assert.equal(isPipelinePrHead('develop'), false);
    assert.equal(isPipelinePrHead('main'), false);
    assert.equal(isPipelinePrHead('feature/my-experiment'), false);
    assert.equal(isPipelinePrHead('feature/taskforce-page'), false); // "task" but not dot-qualified
    assert.equal(isPipelinePrHead('feature/storybook-setup'), false);
    assert.equal(isPipelinePrHead('fix/task.1.hotfix'), false); // wrong prefix
    assert.equal(isPipelinePrHead('dependabot/npm_and_yarn/octokit-5.0.5'), false);
  });

  it('anchors at the start (no substring matches)', () => {
    assert.equal(isPipelinePrHead('users/feature/task.1.x'), false);
  });
});

describe('parseFrontmatterStatus', () => {
  it('reads a plain status value', () => {
    const md = '---\nid: task.1\nstatus: ready-for-development\n---\n\n# Task';
    assert.equal(parseFrontmatterStatus(md), 'ready-for-development');
  });

  it('strips quotes and trailing comments', () => {
    assert.equal(parseFrontmatterStatus('---\nstatus: "accepted"\n---'), 'accepted');
    assert.equal(
      parseFrontmatterStatus('---\nstatus: accepted # promoted by finalise\n---'),
      'accepted',
    );
  });

  it('returns null without frontmatter or status line', () => {
    assert.equal(parseFrontmatterStatus('# Just a doc\nstatus: nope'), null);
    assert.equal(parseFrontmatterStatus('---\nid: task.1\n---'), null);
    assert.equal(parseFrontmatterStatus('---\nstatus:\n---'), null);
  });
});

describe('isTerminalWorkItemStatus', () => {
  it('treats promoted statuses as terminal, case-insensitively', () => {
    for (const s of ['accepted', 'Accepted', 'completed', 'Done', 'cancelled']) {
      assert.equal(isTerminalWorkItemStatus(s), true, s);
    }
  });

  it('treats runnable/intermediate statuses as non-terminal', () => {
    for (const s of ['ready-for-development', 'in progress', 'planned', 'draft']) {
      assert.equal(isTerminalWorkItemStatus(s), false, s);
    }
  });
});

describe('parseLsRemoteHeads', () => {
  it('extracts bare branch names from ls-remote output', () => {
    const out = [
      'deadbeef\trefs/heads/feature/task.1.eslint-prettier-config',
      'cafebabe\trefs/heads/feature/epic.1.task-management',
      '',
    ].join('\n');
    assert.deepEqual(parseLsRemoteHeads(out), [
      'feature/task.1.eslint-prettier-config',
      'feature/epic.1.task-management',
    ]);
  });

  it('ignores malformed lines and non-head refs', () => {
    const out = ['garbage-line', 'aaaa\trefs/tags/v1.0.0', '\t', ''].join('\n');
    assert.deepEqual(parseLsRemoteHeads(out), []);
  });
});

describe('kind configs (contract pins for the reset/cycle)', () => {
  it('configForKind maps kinds to their configs', () => {
    assert.equal(configForKind('task'), TASK_CONFIG);
    assert.equal(configForKind('story'), STORY_CONFIG);
  });

  it('scenario ids and teardown globs match the live-runner contract', () => {
    assert.equal(TASK_CONFIG.scenario, 'dogfood-task1');
    assert.equal(STORY_CONFIG.scenario, 'dogfood-story1');
    // Invariant 4 gating requires "story" in the story scenario id (run-e2e-live contract).
    assert.match(STORY_CONFIG.scenario, /story/);
    assert.deepEqual(TASK_CONFIG.teardownGlobs, ['refs/heads/feature/task.1.*']);
    assert.deepEqual(STORY_CONFIG.teardownGlobs, [
      'refs/heads/feature/epic.1.*',
      'refs/heads/feature/story.1.*',
    ]);
    // Every teardown glob must itself be a pipeline head family — the sweep must never widen.
    for (const glob of [...TASK_CONFIG.teardownGlobs, ...STORY_CONFIG.teardownGlobs]) {
      assert.equal(isPipelinePrHead(glob.replace('refs/heads/', '').replace('*', 'x')), true, glob);
    }
  });
});
