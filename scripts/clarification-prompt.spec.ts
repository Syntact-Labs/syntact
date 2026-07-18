import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { Clarification } from '../src/mastra/agents/shared/clarification.ts';
import { parseClarificationAnswers } from './clarification-prompt.ts';

// Unit coverage for the runner's only non-glue logic (task.32). Strip-safe (`npm test`): imports only
// the type-only `Clarification` + the pure parser. The downstream `mapClarificationsToResume` mapping is
// task.30's concern (already spec'd there); here we only pin the raw-line → ClarificationSelection step.

const Q: Clarification[] = [
  {
    question: 'Which auth scope should the gate request?',
    header: 'Auth scope',
    options: [
      { label: 'read', description: 'Read-only access' },
      { label: 'write', description: 'Read + write access' },
    ],
  },
  {
    question: 'How should conflicts resolve?',
    header: 'Conflicts',
    options: [
      { label: 'ours', description: 'Prefer local' },
      { label: 'theirs', description: 'Prefer remote' },
      { label: 'manual', description: 'Stop and ask' },
    ],
  },
];

test('numeric picks map to the option label at that 1-based index', () => {
  const out = parseClarificationAnswers(['1', '3'], Q);
  assert.deepEqual(out, [{ label: 'read' }, { label: 'manual' }]);
});

test('label picks are case-insensitive and resolve to the canonical label', () => {
  const out = parseClarificationAnswers(['WRITE', 'Theirs'], Q);
  assert.deepEqual(out, [{ label: 'write' }, { label: 'theirs' }]);
});

test('"Other: <text>" maps to the free-text path { text }', () => {
  const out = parseClarificationAnswers(['Other: use the legacy scope', '2'], Q);
  assert.deepEqual(out, [{ text: 'use the legacy scope' }, { label: 'theirs' }]);
});

test('free-text answers may contain commas (one line per question)', () => {
  const out = parseClarificationAnswers(['other:  a, b, and c ', 'manual'], Q);
  assert.deepEqual(out, [{ text: 'a, b, and c' }, { label: 'manual' }]);
});

test('surrounding whitespace is trimmed before matching', () => {
  const out = parseClarificationAnswers(['  2 ', '  ours '], Q);
  assert.deepEqual(out, [{ label: 'write' }, { label: 'ours' }]);
});

test('count mismatch throws', () => {
  assert.throws(() => parseClarificationAnswers(['1'], Q), /expected 2 answers, got 1/);
});

test('empty free-text answer throws and names the batch', () => {
  assert.throws(
    () => parseClarificationAnswers(['Other:   ', '1'], Q),
    /empty free-text answer for "Auth scope"/,
  );
});

test('out-of-range option number throws and names the batch', () => {
  assert.throws(
    () => parseClarificationAnswers(['1', '4'], Q),
    /option 4 out of range for "Conflicts"/,
  );
});

test('option number 0 is out of range (1-based)', () => {
  assert.throws(
    () => parseClarificationAnswers(['0', '1'], Q),
    /option 0 out of range for "Auth scope"/,
  );
});

test('unknown label throws and names the batch', () => {
  assert.throws(
    () => parseClarificationAnswers(['delete', '1'], Q),
    /no option "delete" for "Auth scope"/,
  );
});

test('empty string (no answer) throws as an unknown label, not a silent index-0 pick', () => {
  assert.throws(() => parseClarificationAnswers(['', '1'], Q), /no option "" for "Auth scope"/);
});
