import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  taskAgentFragments,
  taskWritableSections,
  taskDocHeadings,
} from './task-agent-fragments.ts';
import { storyAgentFragments } from '../develop-story/story-agent-fragments.ts';

// Strip-types-safe: task-agent-fragments.ts is zod/string-only (no `@mastra/core`), so it loads under
// `node --experimental-strip-types`. [Story 15.4 AC7 / Task 8]

test('taskAgentFragments.pipelineLabel is develop-task', () => {
  assert.equal(taskAgentFragments.pipelineLabel, 'develop-task');
});

test('taskAgentFragments gate pattern is task-flavoured', () => {
  assert.equal(
    taskAgentFragments.artifactNaming.gateFilePattern,
    'task.{id}.gate.{num}.{name}.yml',
  );
});

// task.44 — the descriptor is the documented source of truth for the bug-file shape the QA loop emits.
test('taskAgentFragments bug pattern is task-flavoured', () => {
  assert.equal(taskAgentFragments.artifactNaming.bugFilePattern, 'task.{id}.bug.{num}.{slug}.md');
});

// develop-story regression guard (task.44 §9): the shared descriptor must keep the story-flavoured shapes.
test('storyAgentFragments keeps story-flavoured gate + bug patterns (no regression)', () => {
  assert.equal(
    storyAgentFragments.artifactNaming.gateFilePattern,
    'story.{epic}.{story}.gate.{num}.{name}.yml',
  );
  assert.equal(
    storyAgentFragments.artifactNaming.bugFilePattern,
    'story.{epic}.{story}.bug.{num}.{slug}.md',
  );
});

test('taskAgentFragments carries the task work-item nouns', () => {
  assert.equal(taskAgentFragments.workItemNoun, 'task');
  assert.equal(taskAgentFragments.criteriaLabel, 'Success Criteria');
});

test('taskAgentFragments re-labels the two review dimensions for a task', () => {
  assert.equal(taskAgentFragments.reviewDimensionLabels.alignment, 'PRD / Scope Alignment');
  assert.equal(taskAgentFragments.reviewDimensionLabels.continuity, 'Dependency Continuity');
});

test('taskAgentFragments.writableSections === taskWritableSections', () => {
  assert.equal(taskAgentFragments.writableSections, taskWritableSections);
});

test('taskWritableSections carries the task doc headings', () => {
  assert.ok(taskWritableSections.includes('Progress Tracking'));
  assert.ok(taskWritableSections.includes('Implementation Record'));
  assert.ok(taskWritableSections.includes('Change Log'));
  assert.ok(taskWritableSections.includes('Status'));
});

test('taskWritableSections does NOT carry the story-shaped tick/record headings', () => {
  assert.ok(!taskWritableSections.includes('Tasks / Subtasks'));
  assert.ok(!taskWritableSections.includes('Dev Agent Record'));
});

// The four sectionLabels the develop builder validates against writableSections MUST all be present —
// otherwise buildDevelopInstructions(taskAgentFragments) throws via the section() guard.
test('every sectionLabel is present in taskWritableSections', () => {
  const labels = taskAgentFragments.sectionLabels;
  for (const label of [labels.tasks, labels.devAgentRecord, labels.changeLog, labels.status]) {
    assert.ok(
      taskWritableSections.includes(label),
      `sectionLabel "${label}" must be in taskWritableSections`,
    );
  }
});

test('taskDocHeadings re-flavours the dev-record target headings for a task', () => {
  assert.equal(taskDocHeadings.tasks, 'Progress Tracking');
  assert.equal(taskDocHeadings.devAgentRecord, 'Implementation Record');
  assert.equal(taskDocHeadings.changeLog, 'Change Log');
  assert.equal(taskDocHeadings.status, 'Status');
});
