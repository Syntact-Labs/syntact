import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  isWritableStorySection,
  resolveCoverageGate,
  developOutputSchema,
} from './develop-output.ts';

// ---------------------------------------------------------------------------
// isWritableStorySection — allowlist (writable surfaces)
// ---------------------------------------------------------------------------

test('isWritableStorySection: allows "Tasks / Subtasks"', () => {
  assert.equal(isWritableStorySection('Tasks / Subtasks'), true);
});

test('isWritableStorySection: allows "tasks/subtasks" (no spaces variant)', () => {
  assert.equal(isWritableStorySection('tasks/subtasks'), true);
});

test('isWritableStorySection: allows "Dev Agent Record"', () => {
  assert.equal(isWritableStorySection('Dev Agent Record'), true);
});

test('isWritableStorySection: allows "Debug Log References"', () => {
  assert.equal(isWritableStorySection('Debug Log References'), true);
});

test('isWritableStorySection: allows "Completion Notes"', () => {
  assert.equal(isWritableStorySection('Completion Notes'), true);
});

test('isWritableStorySection: allows "Completion Notes List"', () => {
  assert.equal(isWritableStorySection('Completion Notes List'), true);
});

test('isWritableStorySection: allows "File List"', () => {
  assert.equal(isWritableStorySection('File List'), true);
});

test('isWritableStorySection: allows "Change Log"', () => {
  assert.equal(isWritableStorySection('Change Log'), true);
});

test('isWritableStorySection: allows "Status"', () => {
  assert.equal(isWritableStorySection('Status'), true);
});

test('isWritableStorySection: is case-insensitive (upper)', () => {
  assert.equal(isWritableStorySection('FILE LIST'), true);
});

// ---------------------------------------------------------------------------
// isWritableStorySection — read-only sections must be rejected
// ---------------------------------------------------------------------------

test('isWritableStorySection: rejects "Acceptance Criteria"', () => {
  assert.equal(isWritableStorySection('Acceptance Criteria'), false);
});

test('isWritableStorySection: rejects "Dev Notes"', () => {
  assert.equal(isWritableStorySection('Dev Notes'), false);
});

test('isWritableStorySection: rejects "Testing"', () => {
  assert.equal(isWritableStorySection('Testing'), false);
});

test('isWritableStorySection: rejects "Story"', () => {
  assert.equal(isWritableStorySection('Story'), false);
});

test('isWritableStorySection: rejects unknown heading', () => {
  assert.equal(isWritableStorySection('Previous Story Insights'), false);
});

test('isWritableStorySection: rejects "API Specifications"', () => {
  assert.equal(isWritableStorySection('API Specifications'), false);
});

// ---------------------------------------------------------------------------
// resolveCoverageGate — threshold present in config
// ---------------------------------------------------------------------------

test('resolveCoverageGate: parses JSON "lines" threshold', () => {
  const r = resolveCoverageGate('{ "lines": 80, "branches": 70 }');
  assert.equal(r.source, 'repo-config');
  assert.equal(r.threshold, 80);
});

test('resolveCoverageGate: parses JS object literal lines threshold', () => {
  const r = resolveCoverageGate('module.exports = { lines: 90 }');
  assert.equal(r.source, 'repo-config');
  assert.equal(r.threshold, 90);
});

test('resolveCoverageGate: parses jest coverageThreshold format', () => {
  const config = `
    coverageThreshold: {
      global: {
        "lines": 85
      }
    }`;
  const r = resolveCoverageGate(config);
  assert.equal(r.source, 'repo-config');
  assert.equal(r.threshold, 85);
});

test('resolveCoverageGate: falls back to "branches" when no "lines"', () => {
  const r = resolveCoverageGate('{ "branches": 75 }');
  assert.equal(r.source, 'repo-config');
  assert.equal(r.threshold, 75);
});

// ---------------------------------------------------------------------------
// resolveCoverageGate — no threshold / empty input
// ---------------------------------------------------------------------------

test('resolveCoverageGate: empty string returns none/null', () => {
  const r = resolveCoverageGate('');
  assert.equal(r.source, 'none');
  assert.equal(r.threshold, null);
});

test('resolveCoverageGate: whitespace-only string returns none/null', () => {
  const r = resolveCoverageGate('   \n  ');
  assert.equal(r.source, 'none');
  assert.equal(r.threshold, null);
});

test('resolveCoverageGate: config with no threshold returns none/null', () => {
  const r = resolveCoverageGate('{ "testMatch": ["**/*.spec.ts"], "preset": "ts-jest" }');
  assert.equal(r.source, 'none');
  assert.equal(r.threshold, null);
});

// ---------------------------------------------------------------------------
// resolveCoverageGate — no hard-coded fallback (FR6 critical constraint)
// ---------------------------------------------------------------------------

test('resolveCoverageGate: never returns hard-coded 80 when config is empty', () => {
  const r = resolveCoverageGate('');
  assert.notEqual(r.threshold, 80);
  assert.equal(r.threshold, null);
});

test('resolveCoverageGate: never returns hard-coded 95 when config is empty', () => {
  const r = resolveCoverageGate('');
  assert.notEqual(r.threshold, 95);
  assert.equal(r.threshold, null);
});

// ---------------------------------------------------------------------------
// developOutputSchema — valid parse (accept)
// ---------------------------------------------------------------------------

test('developOutputSchema: parses a valid passing output', () => {
  const out = developOutputSchema.parse({
    storyStatusWritten: 'Ready for Review',
    tasks: { completed: 3, total: 3 },
    testStatus: 'pass',
    coverage: { source: 'repo-config', threshold: 85, met: true },
    filesModified: ['src/foo.ts', 'src/foo.spec.ts'],
    devAgentRecord: {
      completionNotes: 'Implemented and tested all tasks.',
      fileList: ['src/foo.ts', 'src/foo.spec.ts'],
      debugLogRefs: [],
    },
    blocker: { halted: false, reason: null },
  });
  assert.equal(out.testStatus, 'pass');
  assert.equal(out.blocker.halted, false);
  assert.equal(out.blocker.reason, null);
});

test('developOutputSchema: parses a blocker (three-strikes) output', () => {
  const out = developOutputSchema.parse({
    storyStatusWritten: 'In Progress',
    tasks: { completed: 1, total: 3 },
    testStatus: 'fail',
    coverage: { source: 'none', threshold: null, met: null },
    filesModified: [],
    devAgentRecord: {
      completionNotes: '',
      fileList: [],
      debugLogRefs: ['.claude/state/test-output-3-1234567890.log'],
    },
    blocker: { halted: true, reason: 'Three-strikes exhausted — see debug log' },
  });
  assert.equal(out.blocker.halted, true);
  assert.ok(out.blocker.reason !== null);
  assert.equal(out.testStatus, 'fail');
});

test('developOutputSchema: parses testStatus "none"', () => {
  const out = developOutputSchema.parse({
    storyStatusWritten: 'In Progress',
    tasks: { completed: 0, total: 2 },
    testStatus: 'none',
    coverage: { source: 'none', threshold: null, met: null },
    filesModified: ['src/bar.ts'],
    devAgentRecord: { completionNotes: '', fileList: ['src/bar.ts'], debugLogRefs: [] },
    blocker: { halted: false, reason: null },
  });
  assert.equal(out.testStatus, 'none');
});

// ---------------------------------------------------------------------------
// developOutputSchema — invalid input (reject)
// ---------------------------------------------------------------------------

test('developOutputSchema: rejects invalid testStatus value', () => {
  assert.throws(() =>
    developOutputSchema.parse({
      storyStatusWritten: 'In Progress',
      tasks: { completed: 0, total: 0 },
      testStatus: 'unknown',
      coverage: { source: 'none', threshold: null, met: null },
      filesModified: [],
      devAgentRecord: { completionNotes: '', fileList: [], debugLogRefs: [] },
      blocker: { halted: false, reason: null },
    }),
  );
});

test('developOutputSchema: rejects missing required field', () => {
  assert.throws(() =>
    developOutputSchema.parse({
      storyStatusWritten: 'In Progress',
      tasks: { completed: 0, total: 0 },
      // testStatus missing
      coverage: { source: 'none', threshold: null, met: null },
      filesModified: [],
      devAgentRecord: { completionNotes: '', fileList: [], debugLogRefs: [] },
      blocker: { halted: false, reason: null },
    }),
  );
});

test('developOutputSchema: rejects invalid coverage source', () => {
  assert.throws(() =>
    developOutputSchema.parse({
      storyStatusWritten: 'In Progress',
      tasks: { completed: 0, total: 0 },
      testStatus: 'none',
      coverage: { source: 'hard-coded', threshold: 80, met: true },
      filesModified: [],
      devAgentRecord: { completionNotes: '', fileList: [], debugLogRefs: [] },
      blocker: { halted: false, reason: null },
    }),
  );
});
