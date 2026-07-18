import { test, describe } from 'node:test';
import assert from 'node:assert/strict';

import {
  CLARIFICATION_REQUEST_MARKER,
  renderClarificationsComment,
  mapClarificationsToResume,
  type ClarificationsPayload,
  type ClarificationSelection,
} from './clarification-surface.ts';
import { APPROVAL_REQUEST_MARKER } from './approval-transport.ts';
import { reviewClarificationsResumeSchema } from './payloads/review-clarifications-payload.ts';
import { qaClarificationsResumeSchema } from './payloads/qa-clarifications-payload.ts';
import type { Clarification } from '../../agents/shared/clarification';

const reviewBatches: Clarification[] = [
  {
    question: 'Which auth strategy should the endpoint use?',
    header: 'Auth',
    options: [
      { label: 'JWT', description: 'Stateless bearer tokens' },
      { label: 'Session', description: 'Server-side session cookie' },
    ],
  },
  {
    question: 'Where should validation live?',
    header: 'Validation',
    options: [
      { label: 'DTO', description: 'class-validator on the DTO' },
      { label: 'Service', description: 'Imperative checks in the service' },
      { label: 'Both', description: 'DTO plus a service guard' },
    ],
  },
];

const reviewPayload: ClarificationsPayload = {
  gate: 'review-clarifications',
  questionCount: reviewBatches.length,
  batches: reviewBatches,
};

const qaPayload: ClarificationsPayload = {
  gate: 'qa-clarifications',
  questionCount: 1,
  point: 'qa-gate',
  gateVerdict: 'CONCERNS',
  batches: [
    {
      question: 'Is the missing integration test a blocker?',
      header: 'Coverage',
      options: [
        { label: 'Block', description: 'Treat as FAIL until covered' },
        { label: 'Waive', description: 'Accept with a documented waiver' },
      ],
    },
  ],
};

describe('renderClarificationsComment', () => {
  test('renders the marker first, every question block, every option, and the comment footer', () => {
    const body = renderClarificationsComment(reviewPayload, { footer: 'comment' });
    const lines = body.split('\n');

    // Marker is the first line so the adapter's marker-keyed upsert converges.
    assert.equal(lines[0], CLARIFICATION_REQUEST_MARKER);
    assert.match(body, /### ❓ Clarifications needed — `review-clarifications` \(2\)/);

    // Both numbered question blocks with their header chips passed through.
    assert.match(body, /#### 1\. Auth/);
    assert.match(body, /#### 2\. Validation/);
    assert.match(body, /Which auth strategy should the endpoint use\?/);
    assert.match(body, /Where should validation live\?/);

    // Every option rendered, numbered, with its description.
    assert.match(body, /1\. \*\*JWT\*\* — Stateless bearer tokens/);
    assert.match(body, /2\. \*\*Session\*\* — Server-side session cookie/);
    assert.match(body, /1\. \*\*DTO\*\* — class-validator on the DTO/);
    assert.match(body, /2\. \*\*Service\*\* — Imperative checks in the service/);
    assert.match(body, /3\. \*\*Both\*\* — DTO plus a service guard/);

    // Comment-surface footer.
    assert.match(body, /Reply with `N: <label>` per question, then resume the run\./);
  });

  test('surfaces QA point + gateVerdict context when present', () => {
    const body = renderClarificationsComment(qaPayload, { footer: 'comment' });
    assert.match(body, /> Source: `qa-gate` · verdict: CONCERNS/);
    assert.match(body, /#### 1\. Coverage/);
  });

  test('omits the QA context line for a review payload (no point)', () => {
    const body = renderClarificationsComment(reviewPayload);
    assert.doesNotMatch(body, /> Source:/);
  });

  test('emits a surface-specific footer for runner and skill', () => {
    assert.match(
      renderClarificationsComment(reviewPayload, { footer: 'runner' }),
      /Pick an option for each question in your terminal\./,
    );
    assert.match(
      renderClarificationsComment(reviewPayload, { footer: 'skill' }),
      /Answer the AskUserQuestion prompts above\./,
    );
  });

  test('renders a resumeLabel blockquote when supplied', () => {
    const body = renderClarificationsComment(reviewPayload, { resumeLabel: 'Resume review?' });
    assert.match(body, /> Resume review\?/);
  });

  test('throws on a structurally-invalid payload (defensive parse, not a blind cast)', () => {
    assert.throws(() =>
      renderClarificationsComment({ gate: 'x' } as unknown as ClarificationsPayload),
    );
  });
});

describe('mapClarificationsToResume', () => {
  test('maps option-label selections into a review-schema-valid resume object', () => {
    const selections: ClarificationSelection[] = [{ label: 'JWT' }, { label: 'Both' }];
    const resume = mapClarificationsToResume(
      reviewBatches,
      selections,
      reviewClarificationsResumeSchema,
    );

    assert.equal(resume.decision, 'approve');
    assert.equal(resume.answers.length, reviewBatches.length);
    assert.deepEqual(resume.answers, [
      { question: reviewBatches[0].question, answer: 'JWT' },
      { question: reviewBatches[1].question, answer: 'Both' },
    ]);
  });

  test('maps selections into a QA-schema-valid resume object (waiver omitted)', () => {
    const resume = mapClarificationsToResume(
      qaPayload.batches,
      [{ label: 'Block' }],
      qaClarificationsResumeSchema,
    );

    assert.equal(resume.decision, 'approve');
    assert.equal(resume.answers.length, 1);
    assert.equal(resume.answers[0].answer, 'Block');
    assert.equal(resume.waiver, undefined);
  });

  test('accepts a free-text answer (AskUserQuestion "Other" path) and carries it verbatim', () => {
    const selections: ClarificationSelection[] = [
      { text: 'Use OAuth2 via the gateway' },
      { label: 'DTO' },
    ];
    const resume = mapClarificationsToResume(
      reviewBatches,
      selections,
      reviewClarificationsResumeSchema,
    );

    assert.equal(resume.answers[0].answer, 'Use OAuth2 via the gateway');
    assert.equal(resume.answers[1].answer, 'DTO');
  });

  test('throws when the selection count does not match the batch count', () => {
    assert.throws(
      () =>
        mapClarificationsToResume(
          reviewBatches,
          [{ label: 'JWT' }],
          reviewClarificationsResumeSchema,
        ),
      /2 questions but 1 answers/,
    );
  });

  test('throws when a label is neither a known option nor free-text', () => {
    assert.throws(
      () =>
        mapClarificationsToResume(
          reviewBatches,
          [{ label: 'JWT' }, { label: 'Nonexistent' }],
          reviewClarificationsResumeSchema,
        ),
      /neither a known option nor free-text for "Validation"/,
    );
  });
});

describe('CLARIFICATION_REQUEST_MARKER', () => {
  test('uses the tracker: namespace and is distinct from the approval marker', () => {
    assert.equal(CLARIFICATION_REQUEST_MARKER, '<!-- tracker:clarification-requested -->');
    assert.notEqual(CLARIFICATION_REQUEST_MARKER, APPROVAL_REQUEST_MARKER);
  });
});
