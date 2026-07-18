import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  categoryCoverage,
  hasDecision,
  parseReviewOutput,
  scoreReviewCompleteness,
} from './review-completeness.ts';

const allSeven = {
  templateCompliance: 9,
  epicAlignment: 8,
  technicalAccuracy: 9,
  completeness: 8,
  consistency: 9,
  qualityClarity: 8,
  previousStoryContinuity: null, // first story in an epic — explicit N/A counts as addressed
};

describe('categoryCoverage', () => {
  it('counts numeric and explicit-null categories as covered', () => {
    assert.equal(categoryCoverage(allSeven), 1);
  });
  it('returns a fraction for partial coverage', () => {
    assert.equal(categoryCoverage({ templateCompliance: 9, epicAlignment: 8 }), 2 / 7);
  });
  it('returns 0 for missing categories', () => {
    assert.equal(categoryCoverage(undefined), 0);
    assert.equal(categoryCoverage({}), 0);
  });
});

describe('hasDecision', () => {
  it('recognises the three verdicts', () => {
    assert.equal(hasDecision('GO'), true);
    assert.equal(hasDecision('NO-GO (Revision)'), true);
    assert.equal(hasDecision('NO-GO (Rework)'), true);
  });
  it('rejects anything else', () => {
    assert.equal(hasDecision(undefined), false);
    assert.equal(hasDecision('MAYBE'), false);
  });
});

describe('scoreReviewCompleteness', () => {
  it('scores 1 for full coverage + a present decision', () => {
    assert.equal(scoreReviewCompleteness({ verdict: 'GO', categories: allSeven }), 1);
  });
  it('caps at 0.5 when the decision is absent, even with full coverage', () => {
    assert.equal(scoreReviewCompleteness({ categories: allSeven }), 0.5);
  });
  it('scores proportional coverage when a decision is present', () => {
    assert.equal(
      scoreReviewCompleteness({
        verdict: 'GO',
        categories: { templateCompliance: 9, epicAlignment: 8 },
      }),
      2 / 7,
    );
  });
  it('returns 0 for empty/missing output', () => {
    assert.equal(scoreReviewCompleteness(null), 0);
    assert.equal(scoreReviewCompleteness({}), 0);
  });
});

describe('parseReviewOutput', () => {
  it('reads an object', () => {
    assert.deepEqual(parseReviewOutput({ verdict: 'GO', categories: { templateCompliance: 9 } }), {
      verdict: 'GO',
      categories: { templateCompliance: 9 },
    });
  });
  it('parses a JSON string', () => {
    assert.deepEqual(parseReviewOutput('{"verdict":"NO-GO (Rework)"}'), {
      verdict: 'NO-GO (Rework)',
      categories: undefined,
    });
  });
  it('returns null for non-review input', () => {
    assert.equal(parseReviewOutput('nope'), null);
    assert.equal(parseReviewOutput({ unrelated: 1 }), null);
  });
});
