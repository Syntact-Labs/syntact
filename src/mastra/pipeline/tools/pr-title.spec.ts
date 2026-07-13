import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  branchToName,
  buildPrTitle,
  resolveWorkItemDisplay,
  resolveWorkItemKind,
} from './pr-title.ts';

// ── resolveWorkItemKind ────────────────────────────────────────────────────────────────────────

test('resolveWorkItemKind prefers the explicit discriminant', () => {
  assert.equal(resolveWorkItemKind({ workItemKind: 'task', epicId: '10' }), 'task');
  assert.equal(resolveWorkItemKind({ workItemKind: 'story' }), 'story');
});

test('resolveWorkItemKind falls back on epicId presence for a pre-genericization snapshot', () => {
  // Neutral field unset: a story always has an epicId, a standalone task never does.
  assert.equal(resolveWorkItemKind({ epicId: '14' }), 'story');
  assert.equal(resolveWorkItemKind({}), 'task');
});

// ── resolveWorkItemDisplay (task.46 — Stage-8 commit-step epic-less id) ──────────────────────────

test('resolveWorkItemDisplay renders a task as `task.{id}` with no `?.` prefix and no "story"', () => {
  const d = resolveWorkItemDisplay({ workItemKind: 'task', workItemId: '1' });
  assert.deepEqual(d, { kind: 'task', logId: 'task.1', messageRef: 'task.1' });
});

test('resolveWorkItemDisplay renders a story as `{epicId}.{id}` and keeps the "story" prose word', () => {
  const d = resolveWorkItemDisplay({ workItemKind: 'story', epicId: '10', workItemId: '1' });
  assert.deepEqual(d, { kind: 'story', logId: '10.1', messageRef: 'story 10.1' });
});

test('resolveWorkItemDisplay infers kind from epicId when workItemKind is absent (snapshot fallback)', () => {
  // Standalone task: no epicId → task form.
  assert.deepEqual(resolveWorkItemDisplay({ workItemId: '8' }), {
    kind: 'task',
    logId: 'task.8',
    messageRef: 'task.8',
  });
  // Story: epicId present → story form.
  assert.deepEqual(resolveWorkItemDisplay({ epicId: '14', workItemId: '3' }), {
    kind: 'story',
    logId: '14.3',
    messageRef: 'story 14.3',
  });
});

test('resolveWorkItemDisplay falls back to `?` only when the id is genuinely missing', () => {
  // Task with no id: `task.?` — still no bare `?.` epic prefix (the task.46 defect).
  assert.equal(resolveWorkItemDisplay({ workItemKind: 'task' }).logId, 'task.?');
  // Story with no epic/id: placeholdered but well-formed.
  assert.deepEqual(resolveWorkItemDisplay({ workItemKind: 'story' }), {
    kind: 'story',
    logId: '?.?',
    messageRef: 'story ?.?',
  });
});

// ── branchToName ───────────────────────────────────────────────────────────────────────────────

test('branchToName strips a story branch prefix and de-kebabs', () => {
  assert.equal(branchToName('feature/story.10.1.eslint-prettier-config'), 'eslint prettier config');
});

test('branchToName strips a task branch prefix and de-kebabs', () => {
  // The bug: the old story-only regex left `feature/task.1.` in the title.
  assert.equal(branchToName('feature/task.1.eslint-prettier-config'), 'eslint prettier config');
});

test('branchToName leaves a non-matching branch de-kebabbed but otherwise intact', () => {
  assert.equal(branchToName('hotfix/urgent-thing'), 'hotfix/urgent thing');
});

// ── buildPrTitle ───────────────────────────────────────────────────────────────────────────────

test('buildPrTitle renders a story as `Story {epic}.{id}: …`', () => {
  const r = buildPrTitle({
    workItemKind: 'story',
    epicId: '10',
    workItemId: '1',
    headBranch: 'feature/story.10.1.eslint-prettier-config',
  });
  assert.deepEqual(r, {
    kind: 'story',
    number: '10.1',
    title: 'Story 10.1: eslint prettier config',
  });
});

test('buildPrTitle renders a task as `Task {id}: …` with no epic placeholder (regression)', () => {
  const r = buildPrTitle({
    workItemKind: 'task',
    workItemId: '1',
    headBranch: 'feature/task.1.eslint-prettier-config',
  });
  assert.deepEqual(r, { kind: 'task', number: '1', title: 'Task 1: eslint prettier config' });
});

test('buildPrTitle infers kind from epicId when workItemKind is absent (snapshot fallback)', () => {
  const task = buildPrTitle({ workItemId: '8', headBranch: 'feature/task.8.refactor-thing' });
  assert.equal(task.title, 'Task 8: refactor thing');

  const story = buildPrTitle({
    epicId: '14',
    workItemId: '3',
    headBranch: 'feature/story.14.3.add-stuff',
  });
  assert.equal(story.title, 'Story 14.3: add stuff');
});

test('buildPrTitle uses `?` placeholders only when the ids are genuinely missing', () => {
  // Defensive: a story with no epicId/workItemId still produces a well-formed (if placeholdered) title.
  const r = buildPrTitle({ workItemKind: 'story', headBranch: 'feature/story.0.0.x' });
  assert.equal(r.title, 'Story ?.?: x');
});
