import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  decideOutcome,
  promotionEdits,
  isValidClarificationBatching,
  reviewOutputSchema,
  clarificationSchema,
} from './review-output.ts';

// --- decideOutcome ---

test('decideOutcome: GO at score 8, 0 critical', () => {
  const r = decideOutcome({ score: 8, criticalCount: 0, technicalAccuracy: 9, completeness: 9 });
  assert.equal(r.verdict, 'GO');
  assert.equal(r.promote, true);
  assert.equal(r.effectiveScore, 8);
});

test('decideOutcome: GO at score 10, 0 critical', () => {
  const r = decideOutcome({ score: 10, criticalCount: 0, technicalAccuracy: 10, completeness: 10 });
  assert.equal(r.verdict, 'GO');
  assert.equal(r.promote, true);
});

test('decideOutcome: score 7 ⇒ NO-GO (Revision), no promote', () => {
  const r = decideOutcome({ score: 7, criticalCount: 0, technicalAccuracy: 8, completeness: 8 });
  assert.equal(r.verdict, 'NO-GO (Revision)');
  assert.equal(r.promote, false);
});

test('decideOutcome: any critical ⇒ NO-GO (Rework), no promote (even at score 10)', () => {
  const r = decideOutcome({ score: 10, criticalCount: 1, technicalAccuracy: 9, completeness: 9 });
  assert.equal(r.verdict, 'NO-GO (Rework)');
  assert.equal(r.promote, false);
});

test('decideOutcome: score < 5 ⇒ NO-GO (Rework)', () => {
  const r = decideOutcome({ score: 3, criticalCount: 0, technicalAccuracy: 8, completeness: 8 });
  assert.equal(r.verdict, 'NO-GO (Rework)');
  assert.equal(r.promote, false);
});

test('decideOutcome: score-cap when Technical Accuracy < 6 forces NO-GO', () => {
  const r = decideOutcome({ score: 9, criticalCount: 0, technicalAccuracy: 5, completeness: 9 });
  assert.equal(r.effectiveScore, 5);
  assert.equal(r.verdict, 'NO-GO (Revision)');
  assert.equal(r.promote, false);
});

test('decideOutcome: score-cap when Completeness < 6 forces NO-GO', () => {
  const r = decideOutcome({ score: 9, criticalCount: 0, technicalAccuracy: 9, completeness: 4 });
  assert.equal(r.effectiveScore, 5);
  assert.equal(r.promote, false);
});

// --- promotionEdits ---

test('promotionEdits: dual-field strings (kebab frontmatter + Title Case body)', () => {
  const e = promotionEdits();
  assert.equal(e.frontmatter.key, 'status');
  assert.equal(e.frontmatter.value, 'ready-for-development');
  assert.equal(e.body.heading, 'Status');
  assert.equal(e.body.value, 'Ready for Development');
});

// --- isValidClarificationBatching ---

test('isValidClarificationBatching: accepts ≤ 12 (3 batches of 4)', () => {
  assert.equal(isValidClarificationBatching(new Array(12).fill(0)), true);
  assert.equal(isValidClarificationBatching([]), true);
});

test('isValidClarificationBatching: rejects > 12', () => {
  assert.equal(isValidClarificationBatching(new Array(13).fill(0)), false);
});

// --- schema parse accept/reject ---

test('reviewOutputSchema: accepts a well-formed GO object', () => {
  const ok = reviewOutputSchema.parse({
    verdict: 'GO',
    score: 9,
    criticalCount: 0,
    importantCount: 0,
    categories: {
      templateCompliance: 10,
      epicAlignment: 10,
      technicalAccuracy: 9,
      completeness: 9,
      consistency: 9,
      qualityClarity: 10,
      previousStoryContinuity: null,
    },
    summary: 'Looks good.',
    appliedCorrections: [],
    promotion: { promote: true, fromStatus: 'Draft', toStatus: 'Ready for Development' },
    clarifications: [],
    halt: { shouldHalt: false, reason: null },
  });
  assert.equal(ok.verdict, 'GO');
});

test('reviewOutputSchema: rejects out-of-range score', () => {
  assert.throws(() =>
    reviewOutputSchema.parse({
      verdict: 'GO',
      score: 11,
      criticalCount: 0,
      importantCount: 0,
      categories: {
        templateCompliance: 10,
        epicAlignment: 10,
        technicalAccuracy: 9,
        completeness: 9,
        consistency: 9,
        qualityClarity: 10,
        previousStoryContinuity: null,
      },
      summary: 's',
      appliedCorrections: [],
      promotion: { promote: true, fromStatus: 'Draft', toStatus: 'Ready for Development' },
      clarifications: [],
      halt: { shouldHalt: false, reason: null },
    }),
  );
});

test('reviewOutputSchema: rejects invalid verdict enum', () => {
  assert.throws(() =>
    reviewOutputSchema.parse({
      verdict: 'MAYBE',
      score: 8,
      criticalCount: 0,
      importantCount: 0,
      categories: {
        templateCompliance: 10,
        epicAlignment: 10,
        technicalAccuracy: 9,
        completeness: 9,
        consistency: 9,
        qualityClarity: 10,
        previousStoryContinuity: null,
      },
      summary: 's',
      appliedCorrections: [],
      promotion: { promote: false, fromStatus: 'Draft', toStatus: 'Draft' },
      clarifications: [],
      halt: { shouldHalt: true, reason: 'x' },
    }),
  );
});

// --- clarificationSchema parse accept/reject ---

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

test('clarificationSchema: rejects < 2 options', () => {
  assert.throws(() =>
    clarificationSchema.parse({
      question: 'q',
      header: 'h',
      options: [{ label: 'a', description: 'd' }],
    }),
  );
});

test('clarificationSchema: rejects > 4 options', () => {
  assert.throws(() =>
    clarificationSchema.parse({
      question: 'q',
      header: 'h',
      options: [
        { label: 'a', description: 'd' },
        { label: 'b', description: 'd' },
        { label: 'c', description: 'd' },
        { label: 'd', description: 'd' },
        { label: 'e', description: 'd' },
      ],
    }),
  );
});
