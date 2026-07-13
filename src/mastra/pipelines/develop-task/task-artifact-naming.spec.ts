import { test } from 'node:test';
import assert from 'node:assert/strict';
import { taskArtifactNaming } from './task-artifact-naming.ts';

test('taskArtifactNaming.report returns the task stem (no .implementation suffix)', () => {
  assert.equal(taskArtifactNaming.report({ kind: 'task', taskId: '8' }), 'task.8');
});

test('taskArtifactNaming.report composes the task id verbatim', () => {
  assert.equal(taskArtifactNaming.report({ kind: 'task', taskId: '123' }), 'task.123');
});
