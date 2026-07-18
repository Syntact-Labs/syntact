import { test } from 'node:test';
import assert from 'node:assert/strict';
import { taskBranchStrategy } from './task-branch-strategy.ts';
import { taskArtifactNaming } from './task-artifact-naming.ts';
import { taskWritableSections } from './task-agent-fragments.ts';

// `task-descriptor.ts` itself imports `@mastra/core` (via the six Agent objects + the resolveStep), so it
// is NOT spec-loadable under `node --experimental-strip-types` (project memory). This spec therefore
// asserts the descriptor's NON-`@mastra/core` facts via the leaf modules it composes; the full
// `taskDescriptor` object (kind, statusLifecycle, agents, stateSchema/inputSchema wiring) is
// type/build-verified by `tsc --noEmit` + `mastra build` + the server-invoke IV. [Story 15.4 AC7 / Task 8]

test('taskBranchStrategy.hasParentBranch === false (a task forks from develop, no parent epic)', () => {
  assert.equal(taskBranchStrategy.hasParentBranch, false);
});

test('taskBranchStrategy derives a feature/task.{id}.{name} branch', () => {
  assert.equal(
    taskBranchStrategy.workItemBranch('/clone/docs/tasks/task.8.foo/task.8.foo.md'),
    'feature/task.8.foo',
  );
});

test('taskArtifactNaming.report yields the task report stem (task.{id})', () => {
  assert.equal(taskArtifactNaming.report({ kind: 'task', taskId: '8' }), 'task.8');
});

test('taskDescriptor.writableSections (via taskWritableSections) is the task write surface', () => {
  assert.ok(taskWritableSections.includes('Progress Tracking'));
  assert.ok(taskWritableSections.includes('Implementation Record'));
  assert.ok(taskWritableSections.includes('Status'));
  // Read-only spec sections must NOT be in the write surface.
  assert.ok(!taskWritableSections.includes('Success Criteria'));
  assert.ok(!taskWritableSections.includes('Acceptance Criteria'));
});

// NOTE: taskDescriptor.kind === 'task', its statusLifecycle triple
// (in-progress/ready-for-review/accepted), and its stateSchema/inputSchema = the task schemas are
// verified by `tsc --noEmit` + `mastra build` + the server-invoke IV (the descriptor pulls @mastra/core
// and cannot be imported here under --experimental-strip-types). [Story 15.4 AC7 / Task 8]
