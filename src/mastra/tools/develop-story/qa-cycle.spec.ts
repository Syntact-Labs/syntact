import { test } from 'node:test';
import assert from 'node:assert/strict';
import { qaCycleCount } from './qa-cycle.ts';

const MULTI = [
  'story.7.4.qa.1.x.md',
  'story.7.4.qa.2.x.md',
  'story.7.4.gate.2.x.yml',
  'story.7.4.gate.1.x.md', // wrong ext for gate — must NOT count
  'unrelated.txt',
];

test('qaCycleCount: multi-cycle listing resolves cycleCount + per-type signals', () => {
  const r = qaCycleCount({ storyDirAbs: '/x', epic: '7', story: '4', readDir: () => MULTI });
  assert.equal(r.cycleCount, 2);
  assert.equal(r.qaCount, 2);
  assert.equal(r.qaLatest, 2);
  assert.equal(r.gateCount, 1); // only the .yml, not the stray .md
  assert.equal(r.gateLatest, 2);
});

test('qaCycleCount: empty listing resolves cycleCount 0 / all-null', () => {
  const r = qaCycleCount({ storyDirAbs: '/x', epic: '7', story: '4', readDir: () => [] });
  assert.equal(r.cycleCount, 0);
  assert.equal(r.qaLatest, null);
  assert.equal(r.qaCount, 0);
  assert.equal(r.gateLatest, null);
  assert.equal(r.gateCount, 0);
});

test('qaCycleCount: partial final cycle (qa.3 without gate.3) counts via max', () => {
  const r = qaCycleCount({
    storyDirAbs: '/x',
    epic: '7',
    story: '4',
    readDir: () => ['story.7.4.qa.1.x.md', 'story.7.4.gate.1.x.yml', 'story.7.4.qa.3.x.md'],
  });
  assert.equal(r.cycleCount, 3);
  assert.equal(r.qaLatest, 3);
  assert.equal(r.gateLatest, 1);
});

// ── task.61 F3 — kind-aware discovery: a TASK writes task.{id}.gate.{num}.qa-task.yml (the stem
// `gateFileName`/`buildWorkItemStem` emit). The old story-only anchor never matched these, so finalise's
// advisory nfr dimension saw zero gate files on every task run. ────────────────────────────────────────
const TASK_LISTING = [
  'task.1.qa.1.eslint.md',
  'task.1.gate.1.qa-task.yml',
  'story.7.4.gate.1.x.yml', // a story artifact in the same dir must NOT be miscounted for a task
];

test('qaCycleCount: kind=task matches task.{id}.gate/qa stems (was null under story-only regex)', () => {
  const r = qaCycleCount({
    storyDirAbs: '/x',
    epic: '',
    story: '1',
    kind: 'task',
    readDir: () => TASK_LISTING,
  });
  assert.equal(r.gateLatest, 1);
  assert.equal(r.gateCount, 1);
  assert.equal(r.qaLatest, 1);
  assert.equal(r.qaCount, 1);
  assert.equal(r.cycleCount, 1);
});

test('qaCycleCount: kind defaults to task when epic is empty (mirrors buildWorkItemStem fallback)', () => {
  const r = qaCycleCount({ storyDirAbs: '/x', epic: '', story: '1', readDir: () => TASK_LISTING });
  assert.equal(r.gateLatest, 1);
  assert.equal(r.qaLatest, 1);
});

test('qaCycleCount: kind=task does NOT match story.* artifacts (no cross-kind leakage)', () => {
  const r = qaCycleCount({
    storyDirAbs: '/x',
    epic: '',
    story: '1',
    kind: 'task',
    readDir: () => ['story.7.4.gate.1.x.yml', 'story.7.4.qa.1.x.md'],
  });
  assert.equal(r.gateLatest, null);
  assert.equal(r.qaLatest, null);
  assert.equal(r.cycleCount, 0);
});

test('qaCycleCount: story path unchanged when epic present (non-regression for kind default)', () => {
  const r = qaCycleCount({ storyDirAbs: '/x', epic: '7', story: '4', readDir: () => MULTI });
  assert.equal(r.gateLatest, 2); // identical to the multi-cycle story case above
  assert.equal(r.qaLatest, 2);
});
