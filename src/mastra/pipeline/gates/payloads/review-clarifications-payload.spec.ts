import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildReviewClarificationsPayload,
  reviewClarificationsResumeSchema,
  extractAnswers,
} from './review-clarifications-payload.ts';
import type { Clarification } from '../../../agents/shared/clarification.ts';

/**
 * Story 13.7 — co-located unit spec for the pure review-clarifications payload + resume helpers.
 *
 * Strip-types-safe: the module under test imports `zod` + the zod-only `approval-decision` + the
 * `Clarification` type-only (no `@mastra/core`), so this runs under `node --experimental-strip-types`.
 * Import sibling modules WITH the `.ts` extension for the runner.
 * [Source: approval-decision.spec.ts:1-10 import-extension pattern; pre-finalise-payload.spec.ts]
 */

const Q: Clarification[] = [
  {
    question: 'Which auth scope should the gate request?',
    header: 'Auth',
    options: [
      { label: 'read', description: 'read-only access' },
      { label: 'write', description: 'read + write access' },
    ],
  },
];

const SECRET_SHAPED = ['token', 'credential', 'secret', 'password'];

describe('buildReviewClarificationsPayload — Story 13.7', () => {
  test('echoes gate + questionCount + batches (AC1)', () => {
    const p = buildReviewClarificationsPayload(Q);
    assert.equal(p.gate, 'review-clarifications');
    assert.equal(p.questionCount, 1);
    assert.deepEqual(p.batches, Q);
  });

  test('questionCount tracks the input length for an empty list', () => {
    const p = buildReviewClarificationsPayload([]);
    assert.equal(p.questionCount, 0);
    assert.deepEqual(p.batches, []);
  });

  test('carries no secret-shaped key — structural NFR8 guard', () => {
    const p = buildReviewClarificationsPayload(Q);
    const keys = Object.keys(p).map((k) => k.toLowerCase());
    for (const banned of SECRET_SHAPED) {
      assert.ok(!keys.includes(banned), `payload must not carry a '${banned}' key (NFR8)`);
    }
    // Defensive: also reject any key that merely *contains* a secret-shaped token.
    for (const k of Object.keys(p)) {
      assert.ok(!/token|credential|secret|password/i.test(k), `unexpected secret-shaped key: ${k}`);
    }
  });
});

describe('reviewClarificationsResumeSchema — Story 13.7', () => {
  test('accepts { decision, answers } and strips unknown keys (AC2)', () => {
    const r = reviewClarificationsResumeSchema.parse({
      decision: 'approve',
      answers: [{ question: 'q', answer: 'a' }],
      extra: 1,
    });
    assert.equal(r.decision, 'approve');
    assert.deepEqual(r.answers, [{ question: 'q', answer: 'a' }]);
    assert.equal((r as Record<string, unknown>).extra, undefined, 'unknown keys must be stripped');
  });

  test('defaults answers to [] when absent', () => {
    const r = reviewClarificationsResumeSchema.parse({ decision: 'approve' });
    assert.deepEqual(r.answers, []);
  });

  test('a bogus decision throws — the gate must not proceed on garbage', () => {
    assert.throws(() => reviewClarificationsResumeSchema.parse({ decision: 'nope' }));
  });
});

describe('extractAnswers — Story 13.7', () => {
  test('returns the answers for a populated payload (AC2)', () => {
    assert.deepEqual(
      extractAnswers({ decision: 'approve', answers: [{ question: 'q', answer: 'a' }] }),
      [{ question: 'q', answer: 'a' }],
    );
  });

  test('returns [] for a bare { decision } payload', () => {
    assert.deepEqual(extractAnswers({ decision: 'approve' }), []);
  });

  test('returns [] (does not throw) for a garbage payload', () => {
    assert.deepEqual(extractAnswers({ decision: 'nope' }), []);
    assert.deepEqual(extractAnswers(undefined), []);
  });
});
