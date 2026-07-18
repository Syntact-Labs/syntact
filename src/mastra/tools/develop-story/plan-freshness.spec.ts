import { test } from 'node:test';
import assert from 'node:assert/strict';
import { comparePlanFreshness, findPlanFile, ToolError } from './plan-freshness.ts';

const PLAN = 'story.7.4.plan.x.md';
const STORY = 'story.7.4.qa-cycle-plan-freshness-tools.md';
const dir = () => [STORY, PLAN];

// statFile keyed by basename suffix so we can set plan vs story mtimes independently.
const statWith = (planMtime: number, storyMtime: number) => (file: string) => ({
  mtimeMs: file.endsWith(PLAN) ? planMtime : storyMtime,
});

test('comparePlanFreshness: plan older than story ⇒ stale', () => {
  const r = comparePlanFreshness({
    storyDirAbs: '/x',
    storyFileAbs: `/x/${STORY}`,
    epic: '7',
    story: '4',
    readDir: dir,
    statFile: statWith(100, 200),
  });
  assert.equal(r.planExists, true);
  assert.equal(r.isStale, true);
});

test('comparePlanFreshness: plan newer than story ⇒ fresh', () => {
  const r = comparePlanFreshness({
    storyDirAbs: '/x',
    storyFileAbs: `/x/${STORY}`,
    epic: '7',
    story: '4',
    readDir: dir,
    statFile: statWith(300, 200),
  });
  assert.equal(r.isStale, false);
});

test('comparePlanFreshness: equal mtime ⇒ fresh', () => {
  const r = comparePlanFreshness({
    storyDirAbs: '/x',
    storyFileAbs: `/x/${STORY}`,
    epic: '7',
    story: '4',
    readDir: dir,
    statFile: statWith(200, 200),
  });
  assert.equal(r.isStale, false);
});

test('comparePlanFreshness: no plan ⇒ planExists false, not stale', () => {
  const r = comparePlanFreshness({
    storyDirAbs: '/x',
    storyFileAbs: `/x/${STORY}`,
    epic: '7',
    story: '4',
    readDir: () => [STORY],
    statFile: () => ({ mtimeMs: 200 }),
  });
  assert.equal(r.planExists, false);
  assert.equal(r.planFile, null);
  assert.equal(r.isStale, false);
});

test('comparePlanFreshness: missing story file throws ToolError', () => {
  assert.throws(
    () =>
      comparePlanFreshness({
        storyDirAbs: '/x',
        storyFileAbs: '/x/nope.md',
        epic: '7',
        story: '4',
        readDir: dir,
        statFile: () => {
          throw new Error('ENOENT');
        },
      }),
    ToolError,
  );
});

test('findPlanFile: returns null when none match', () => {
  assert.equal(
    findPlanFile({ storyDirAbs: '/x', epic: '7', story: '4', readDir: () => [STORY] }),
    null,
  );
});
