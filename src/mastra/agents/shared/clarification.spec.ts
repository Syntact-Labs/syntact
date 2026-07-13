import { test } from 'node:test';
import assert from 'node:assert/strict';
import { clarificationSchema, isValidClarificationBatching } from './clarification.ts';

// --- clarificationSchema: per-item option-count guard ---

test('clarificationSchema: accepts a 2-option clarification', () => {
  const ok = clarificationSchema.parse({
    question: 'Which approach?',
    header: 'Approach',
    options: [
      { label: 'A', description: 'first' },
      { label: 'B', description: 'second' },
    ],
  });
  assert.equal(ok.options.length, 2);
});

test('clarificationSchema: accepts 4 options', () => {
  const ok = {
    question: 'q',
    header: 'h',
    options: Array.from({ length: 4 }, (_, i) => ({ label: `l${i}`, description: `d${i}` })),
  };
  assert.equal(clarificationSchema.safeParse(ok).success, true);
});

test('clarificationSchema: rejects < 2 options', () => {
  const bad = { question: 'q', header: 'h', options: [{ label: 'a', description: 'd' }] };
  assert.equal(clarificationSchema.safeParse(bad).success, false);
});

test('clarificationSchema: rejects > 4 options', () => {
  const bad = {
    question: 'q',
    header: 'h',
    options: Array.from({ length: 5 }, (_, i) => ({ label: `l${i}`, description: `d${i}` })),
  };
  assert.equal(clarificationSchema.safeParse(bad).success, false);
});

test('clarificationSchema: rejects missing required fields', () => {
  assert.equal(clarificationSchema.safeParse({ header: 'h', options: [] }).success, false);
});

// --- isValidClarificationBatching: ≤ 3 batches of 4 (≤ 12) ---

test('isValidClarificationBatching: accepts ≤ 12 and empty', () => {
  assert.equal(isValidClarificationBatching(new Array(12).fill(0)), true);
  assert.equal(isValidClarificationBatching([]), true);
});

test('isValidClarificationBatching: rejects > 12', () => {
  assert.equal(isValidClarificationBatching(new Array(13).fill(0)), false);
});

test('isValidClarificationBatching: honours custom batchSize/maxBatches', () => {
  assert.equal(isValidClarificationBatching(new Array(6).fill(0), 3, 2), true); // 3×2 = 6
  assert.equal(isValidClarificationBatching(new Array(7).fill(0), 3, 2), false);
});
