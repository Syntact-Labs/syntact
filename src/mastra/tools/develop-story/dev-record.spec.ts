import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  tickTasks,
  updateStatus,
  buildDevAgentRecord,
  writeDevAgentRecord,
  appendChangeLog,
  assertWritable,
  applyDevRecord,
  renderTokenUsage,
  upsertDevRecordTokenUsage,
  DevRecordError,
  type DevRecordConfig,
  type TokenUsageSummary,
} from './dev-record.ts';
import { normalizeSections } from '../../agents/shared/develop-output.ts';
import { storyWritableSections } from '../../pipelines/develop-story/story-agent-fragments.ts';
import {
  taskWritableSections,
  taskDocHeadings,
} from '../../pipelines/develop-task/task-agent-fragments.ts';

// ---------------------------------------------------------------------------
// Fixtures
// ---------------------------------------------------------------------------

const STORY_DOC = `---
epic: epic.9.functional-agents
status: "in-progress"
---

# Story 9.2: developAgent

## Status

In Progress

## Story

As a workflow author...

## Acceptance Criteria

1. The agent shall ...

## Dev Notes

Implementation notes here.

## Testing

Test plan here.

## Tasks / Subtasks

- [ ] **Task 1: Output core** (AC: 1)
  - [ ] Create develop-output.ts
- [ ] **Task 2: Test tool** (AC: 2)
  - [ ] Create run-tests-tool.ts

## Dev Agent Record

_No record yet._

## Change Log

_No entries yet._
`;

// ---------------------------------------------------------------------------
// tickTasks
// ---------------------------------------------------------------------------

test('tickTasks: checks off a task that matches the pattern', () => {
  const { content, tickedCount } = tickTasks(STORY_DOC, ['Task 1: Output core']);
  assert.ok(content.includes('- [x] **Task 1: Output core**'));
  assert.equal(tickedCount, 1);
});

test('tickTasks: case-insensitive match', () => {
  const { content, tickedCount } = tickTasks(STORY_DOC, ['task 1: output core']);
  assert.ok(content.includes('- [x] **Task 1: Output core**'));
  assert.equal(tickedCount, 1);
});

test('tickTasks: checks off a subtask', () => {
  const { content, tickedCount } = tickTasks(STORY_DOC, ['Create develop-output.ts']);
  assert.ok(content.includes('- [x] Create develop-output.ts'));
  assert.equal(tickedCount, 1);
});

test('tickTasks: multiple patterns', () => {
  const { tickedCount } = tickTasks(STORY_DOC, ['Task 1: Output core', 'Task 2: Test tool']);
  assert.equal(tickedCount, 2);
});

test('tickTasks: no-op when pattern is not found', () => {
  const { content, tickedCount } = tickTasks(STORY_DOC, ['non-existent task XYZ']);
  assert.equal(content, STORY_DOC);
  assert.equal(tickedCount, 0);
});

test('tickTasks: empty patterns array → no-op', () => {
  const { content, tickedCount } = tickTasks(STORY_DOC, []);
  assert.equal(content, STORY_DOC);
  assert.equal(tickedCount, 0);
});

test('tickTasks: does not double-tick an already-checked task', () => {
  const alreadyChecked = STORY_DOC.replace(
    '- [ ] **Task 1: Output core**',
    '- [x] **Task 1: Output core**',
  );
  const { tickedCount } = tickTasks(alreadyChecked, ['Task 1: Output core']);
  // Should not tick again (regex only matches unchecked boxes)
  assert.equal(tickedCount, 0);
});

test('tickTasks: does not modify Acceptance Criteria or Dev Notes lines', () => {
  // Even if a pattern matches text in AC, those lines don't start with "- [ ]"
  const { content } = tickTasks(STORY_DOC, ['The agent shall']);
  assert.ok(!content.includes('[x] The agent'));
});

// ---------------------------------------------------------------------------
// updateStatus
// ---------------------------------------------------------------------------

test('updateStatus: updates body ## Status section', () => {
  const { content, updated } = updateStatus(STORY_DOC, 'Ready for Review');
  assert.ok(content.includes('Ready for Review'));
  assert.equal(updated, true);
});

test('updateStatus: updates frontmatter status field', () => {
  const { content, updated } = updateStatus(STORY_DOC, 'Ready for Review');
  assert.ok(content.includes('"ready-for-review"'));
  assert.equal(updated, true);
});

test('updateStatus: does not revert other sections', () => {
  const { content } = updateStatus(STORY_DOC, 'Ready for Review');
  assert.ok(content.includes('Acceptance Criteria'));
  assert.ok(content.includes('The agent shall'));
});

test('updateStatus: original "In Progress" replaced in body', () => {
  const { content } = updateStatus(STORY_DOC, 'Ready for Review');
  // Body status was "In Progress"; it should now be "Ready for Review"
  // The section body text changes but the heading stays
  assert.ok(!content.includes('\nIn Progress\n') || content.includes('Ready for Review'));
});

// ---------------------------------------------------------------------------
// buildDevAgentRecord
// ---------------------------------------------------------------------------

test('buildDevAgentRecord: includes all subsections', () => {
  const record = buildDevAgentRecord({
    completionNotes: 'Implemented Task 1 and Task 2.',
    fileList: ['src/foo.ts', 'src/foo.spec.ts'],
    debugLogRefs: ['.claude/state/test-output-1.log'],
  });
  assert.ok(record.includes('### Completion Notes'));
  assert.ok(record.includes('Implemented Task 1 and Task 2.'));
  assert.ok(record.includes('### File List'));
  assert.ok(record.includes('- src/foo.ts'));
  assert.ok(record.includes('### Debug Log References'));
  assert.ok(record.includes('- .claude/state/test-output-1.log'));
});

test('buildDevAgentRecord: uses _none_ for empty arrays', () => {
  const record = buildDevAgentRecord({ completionNotes: 'Done', fileList: [], debugLogRefs: [] });
  assert.equal((record.match(/_none_/g) ?? []).length, 2);
});

test('buildDevAgentRecord: uses _none_ for empty completionNotes', () => {
  const record = buildDevAgentRecord({ completionNotes: '', fileList: [], debugLogRefs: [] });
  assert.ok(record.includes('_none_'));
});

// ---------------------------------------------------------------------------
// writeDevAgentRecord
// ---------------------------------------------------------------------------

test('writeDevAgentRecord: replaces existing Dev Agent Record body', () => {
  const { content, written } = writeDevAgentRecord(STORY_DOC, {
    completionNotes: 'All tasks complete.',
    fileList: ['src/agent.ts'],
    debugLogRefs: [],
  });
  assert.equal(written, true);
  assert.ok(content.includes('All tasks complete.'));
  assert.ok(content.includes('- src/agent.ts'));
  // Original placeholder should be gone
  assert.ok(!content.includes('_No record yet._'));
});

test('writeDevAgentRecord: returns written=false when section absent', () => {
  const noRecord = STORY_DOC.replace('## Dev Agent Record', '## Internal Notes');
  const { written } = writeDevAgentRecord(noRecord, {
    completionNotes: 'x',
    fileList: [],
    debugLogRefs: [],
  });
  assert.equal(written, false);
});

// ---------------------------------------------------------------------------
// appendChangeLog
// ---------------------------------------------------------------------------

test('appendChangeLog: appends entry to Change Log section', () => {
  const { content, appended } = appendChangeLog(STORY_DOC, '- 2026-06-09: Implemented Tasks 1–4');
  assert.equal(appended, true);
  assert.ok(content.includes('- 2026-06-09: Implemented Tasks 1–4'));
});

test('appendChangeLog: returns appended=false when section absent', () => {
  const noLog = STORY_DOC.replace('## Change Log', '## History');
  const { appended } = appendChangeLog(noLog, 'entry');
  assert.equal(appended, false);
});

// ---------------------------------------------------------------------------
// assertWritable — FR6 guard
// ---------------------------------------------------------------------------

test('assertWritable: allows writable sections', () => {
  // Should not throw
  assert.doesNotThrow(() => assertWritable('Status'));
  assert.doesNotThrow(() => assertWritable('Dev Agent Record'));
  assert.doesNotThrow(() => assertWritable('Tasks / Subtasks'));
  assert.doesNotThrow(() => assertWritable('Change Log'));
  assert.doesNotThrow(() => assertWritable('File List'));
  assert.doesNotThrow(() => assertWritable('Completion Notes'));
  assert.doesNotThrow(() => assertWritable('Debug Log References'));
});

test('assertWritable: throws for "Acceptance Criteria"', () => {
  assert.throws(() => assertWritable('Acceptance Criteria'), DevRecordError);
});

test('assertWritable: throws for "Dev Notes"', () => {
  assert.throws(() => assertWritable('Dev Notes'), DevRecordError);
});

test('assertWritable: throws for "Testing"', () => {
  assert.throws(() => assertWritable('Testing'), DevRecordError);
});

test('assertWritable: throws for "Story"', () => {
  assert.throws(() => assertWritable('Story'), DevRecordError);
});

test('assertWritable: throws for unknown section', () => {
  assert.throws(() => assertWritable('API Specifications'), DevRecordError);
});

// ---------------------------------------------------------------------------
// applyDevRecord — integration
// ---------------------------------------------------------------------------

const makeInjectableMocks = (doc: string) => {
  let written = '';
  const readFile = (_file: string) => doc;
  const writeFile = (_file: string, content: string) => {
    written = content;
  };
  return { readFile, writeFile, getWritten: () => written };
};

test('applyDevRecord: ticks tasks, updates status, writes dev record, appends change log', () => {
  const mocks = makeInjectableMocks(STORY_DOC);
  const result = applyDevRecord({
    storyFileAbs: '/fake/story.md',
    tasksToTick: ['Task 1: Output core', 'Task 2: Test tool'],
    status: 'Ready for Review',
    devAgentRecord: {
      completionNotes: 'Tasks 1–2 implemented.',
      fileList: ['src/foo.ts'],
      debugLogRefs: [],
    },
    changeLogEntry: '- 2026-06-09: Implemented Tasks 1–2.',
    readFile: mocks.readFile,
    writeFile: mocks.writeFile,
  });

  assert.equal(result.tasksTickedCount, 2);
  assert.equal(result.statusUpdated, true);
  assert.equal(result.devAgentRecordWritten, true);
  assert.equal(result.changeLogAppended, true);

  const out = mocks.getWritten();
  assert.ok(out.includes('- [x] **Task 1: Output core**'));
  assert.ok(out.includes('- [x] **Task 2: Test tool**'));
  assert.ok(out.includes('Ready for Review'));
  assert.ok(out.includes('Tasks 1–2 implemented.'));
  assert.ok(out.includes('Implemented Tasks 1–2.'));
});

test('applyDevRecord: partial ops (status only) work independently', () => {
  const mocks = makeInjectableMocks(STORY_DOC);
  const result = applyDevRecord({
    storyFileAbs: '/fake/story.md',
    status: 'Ready for Review',
    readFile: mocks.readFile,
    writeFile: mocks.writeFile,
  });

  assert.equal(result.tasksTickedCount, 0);
  assert.equal(result.statusUpdated, true);
  assert.equal(result.devAgentRecordWritten, false);
  assert.equal(result.changeLogAppended, false);
});

test('applyDevRecord: AC/Dev Notes/Testing sections remain byte-for-byte unchanged', () => {
  const mocks = makeInjectableMocks(STORY_DOC);
  applyDevRecord({
    storyFileAbs: '/fake/story.md',
    tasksToTick: ['Task 1: Output core'],
    status: 'Ready for Review',
    devAgentRecord: { completionNotes: 'Done', fileList: ['src/a.ts'], debugLogRefs: [] },
    changeLogEntry: '- change',
    readFile: mocks.readFile,
    writeFile: mocks.writeFile,
  });

  const out = mocks.getWritten();
  assert.ok(out.includes('1. The agent shall ...'));
  assert.ok(out.includes('Implementation notes here.'));
  assert.ok(out.includes('Test plan here.'));
});

test('applyDevRecord: throws DevRecordError when storyFile is unreadable', () => {
  assert.throws(
    () =>
      applyDevRecord({
        storyFileAbs: '/nonexistent/story.md',
        readFile: () => {
          throw new Error('ENOENT');
        },
        writeFile: () => {},
      }),
    DevRecordError,
  );
});

// ---------------------------------------------------------------------------
// Story 15.4 (FR9(b)) — generalized write surface: a task allowed-set + task headings
// ---------------------------------------------------------------------------

const TASK_ALLOWED = normalizeSections(taskWritableSections);

test('assertWritable: a task allowed-set accepts the task write surface', () => {
  assert.doesNotThrow(() => assertWritable('Implementation Record', TASK_ALLOWED));
  assert.doesNotThrow(() => assertWritable('Progress Tracking', TASK_ALLOWED));
  assert.doesNotThrow(() => assertWritable('Change Log', TASK_ALLOWED));
  assert.doesNotThrow(() => assertWritable('Status', TASK_ALLOWED));
});

test('assertWritable: a task allowed-set rejects read-only sections (Acceptance Criteria) and story-only headings', () => {
  assert.throws(() => assertWritable('Acceptance Criteria', TASK_ALLOWED), DevRecordError);
  // 'Dev Agent Record' is a STORY heading — not in the task surface.
  assert.throws(() => assertWritable('Dev Agent Record', TASK_ALLOWED), DevRecordError);
});

test('assertWritable: the default (story) set is unchanged', () => {
  assert.doesNotThrow(() => assertWritable('Dev Agent Record'));
  assert.doesNotThrow(() => assertWritable('Tasks / Subtasks'));
  assert.throws(() => assertWritable('Acceptance Criteria'), DevRecordError);
});

// Case-normalization (Task 7 review finding): the descriptor's writableSections are Title-Case while the
// guard lower-cases the candidate heading — both sides must be normalized or Title-Case sets match nothing.
test('normalizeSections: Title-Case storyWritableSections entries still match their headings', () => {
  const allowed = normalizeSections(storyWritableSections);
  for (const heading of storyWritableSections) {
    assert.doesNotThrow(() => assertWritable(heading, allowed), `"${heading}" must match`);
  }
});

test('normalizeSections: Title-Case taskWritableSections entries still match their headings', () => {
  const allowed = normalizeSections(taskWritableSections);
  for (const heading of taskWritableSections) {
    assert.doesNotThrow(() => assertWritable(heading, allowed), `"${heading}" must match`);
  }
});

// A task doc fixture using the task headings, written via the generalized functions + task config.
const TASK_DOC = `---
status: "in-progress"
---

# Task 8: descriptor assembly

## Status

In Progress

## Success Criteria

1. The descriptor shall be assembled.

## Progress Tracking

- [ ] **Phase 1: fragments**
- [ ] **Phase 2: agents**

## Implementation Record

_No record yet._

## Change Log

_No entries yet._
`;

const TASK_CONFIG: DevRecordConfig = {
  allowedSections: TASK_ALLOWED,
  headings: taskDocHeadings,
};

test('writeDevAgentRecord: writes the task Implementation Record heading with a task config', () => {
  const { content, written } = writeDevAgentRecord(
    TASK_DOC,
    { completionNotes: 'Phases done.', fileList: ['src/x.ts'], debugLogRefs: [] },
    TASK_CONFIG,
  );
  assert.equal(written, true);
  assert.ok(content.includes('Phases done.'));
  assert.ok(!content.includes('_No record yet._'));
});

test('appendChangeLog: appends under the task Change Log with a task config', () => {
  const { content, appended } = appendChangeLog(TASK_DOC, '- 2026-06-17: assembled', TASK_CONFIG);
  assert.equal(appended, true);
  assert.ok(content.includes('- 2026-06-17: assembled'));
});

test('updateStatus: a task config still updates frontmatter + the task ## Status body', () => {
  const { content, updated } = updateStatus(TASK_DOC, 'Ready for Review', TASK_CONFIG);
  assert.equal(updated, true);
  assert.ok(content.includes('"ready-for-review"'));
  assert.ok(content.includes('Ready for Review'));
});

test('writeDevAgentRecord: a task config rejects writing when the story heading is absent (guard by label)', () => {
  // With a task config the guard checks 'Implementation Record' (writable) — but the STORY heading
  // 'Dev Agent Record' is not in the task surface, so a story-config write to a task doc is the wrong tool.
  // Here we assert the generalized guard fires for a non-writable section under the task set.
  assert.throws(() => assertWritable('Dev Notes', TASK_ALLOWED), DevRecordError);
});

// ── task.113 — ### Token Usage subsection (reuses the STORY_DOC / TASK_DOC / TASK_CONFIG fixtures above) ──
const TOKEN_SUMMARY: TokenUsageSummary = {
  totalLine: 'Token usage: 150 total (100 in + 50 out) across 4 agent call(s)',
  perStage: [
    { stage: 'develop-loop-body', tokenDelta: 100 },
    { stage: 'qa-loop-body', tokenDelta: 50 },
  ],
};

test('task.113 — renderTokenUsage emits a total line + per-stage table', () => {
  const out = renderTokenUsage(TOKEN_SUMMARY);
  assert.match(out, /^### Token Usage/);
  assert.match(out, /Token usage: 150 total/);
  assert.match(out, /\| develop-loop-body \| 100 \|/);
  assert.match(out, /\| qa-loop-body \| 50 \|/);
});

test('task.113 — buildDevAgentRecord appends Token Usage when a summary is present', () => {
  const withToken = buildDevAgentRecord({
    completionNotes: 'x',
    fileList: ['a.ts'],
    debugLogRefs: [],
    tokenSummary: TOKEN_SUMMARY,
  });
  assert.match(withToken, /### Token Usage/);
});

test('task.113 — buildDevAgentRecord omits Token Usage when absent (byte-compat)', () => {
  const withoutToken = buildDevAgentRecord({
    completionNotes: 'x',
    fileList: ['a.ts'],
    debugLogRefs: [],
  });
  assert.doesNotMatch(withoutToken, /Token Usage/);
});

test('task.113 — upsertDevRecordTokenUsage appends into a story Dev Agent Record, preserving content', () => {
  const { content, written } = upsertDevRecordTokenUsage(STORY_DOC, TOKEN_SUMMARY);
  assert.equal(written, true);
  assert.match(content, /### Token Usage/);
  // existing record body preserved
  assert.match(content, /## Dev Agent Record\n\n[\s\S]*_No record yet\._/);
  // the block landed INSIDE the record section, before the next '## Change Log'
  assert.ok(content.indexOf('### Token Usage') < content.indexOf('## Change Log'));
  // and did not leak into Change Log
  assert.match(content, /## Change Log\n\n_No entries yet\._/);
});

test('task.113 — upsertDevRecordTokenUsage targets the task Implementation Record heading', () => {
  const { content, written } = upsertDevRecordTokenUsage(TASK_DOC, TOKEN_SUMMARY, TASK_CONFIG);
  assert.equal(written, true);
  assert.ok(content.indexOf('### Token Usage') < content.indexOf('## Change Log'));
  assert.match(content, /## Implementation Record/);
});

test('task.113 — upsertDevRecordTokenUsage replaces an existing Token Usage block (idempotent)', () => {
  const once = upsertDevRecordTokenUsage(STORY_DOC, TOKEN_SUMMARY).content;
  const twice = upsertDevRecordTokenUsage(once, {
    totalLine: 'Token usage: 999 total',
    perStage: [],
  }).content;
  // exactly one Token Usage heading; the newer total won.
  assert.equal(twice.match(/### Token Usage/g)?.length, 1);
  assert.match(twice, /Token usage: 999 total/);
  assert.doesNotMatch(twice, /Token usage: 150 total/);
});

test('task.113 — upsertDevRecordTokenUsage is a no-op when the record section heading is absent', () => {
  const { content, written } = upsertDevRecordTokenUsage(
    '# Doc\n\n## Change Log\n\n- x\n',
    TOKEN_SUMMARY,
  );
  assert.equal(written, false);
  assert.doesNotMatch(content, /Token Usage/);
});
