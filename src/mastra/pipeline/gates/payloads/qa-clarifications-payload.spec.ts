import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildQaClarificationsPayload,
  qaClarificationsResumeSchema,
  extractAnswers,
  applyWaiverDecision,
} from './qa-clarifications-payload.ts';
import { isQaGateExit } from '../../loops/qa-loop-check.ts';
import type { Clarification } from '../../../agents/shared/clarification';
import type { QaGate } from '../../../agents/shared/qa-gate-output';

const Q: Clarification[] = [
  {
    question: 'Waive the high-sev finding?',
    header: 'Waiver',
    options: [
      { label: 'waive', description: 'accept the risk' },
      { label: 'fix', description: 'address it' },
    ],
  },
];

// Minimal FAIL gate fixture (only the fields applyWaiverDecision / isQaGateExit read are meaningful).
const failGate: QaGate = {
  schema: 1,
  story: '13.8',
  story_title: 't',
  gate: 'FAIL',
  status_reason: 'r',
  reviewer: 'QA',
  updated: 'now',
  top_issues: [
    { id: 'SEC-1', severity: 'high', finding: 'f', suggested_action: 'a', suggested_owner: 'dev' },
  ],
  waiver: { active: false, reason: null, approved_by: null },
  quality_score: 60,
  evidence: { tests_reviewed: 1, risks_identified: 1, trace: { ac_covered: [1], ac_gaps: [] } },
  nfr_validation: {
    security: { status: 'CONCERNS', notes: '' },
    performance: { status: 'PASS', notes: '' },
    reliability: { status: 'PASS', notes: '' },
    maintainability: { status: 'PASS', notes: '' },
  },
};

test('payload echoes gate + point + questionCount + batches + gateVerdict (AC1)', () => {
  const p = buildQaClarificationsPayload('qa-gate', Q, { gateVerdict: 'FAIL' });
  assert.equal(p.gate, 'qa-clarifications');
  assert.equal(p.point, 'qa-gate');
  assert.equal(p.questionCount, 1);
  assert.equal(p.gateVerdict, 'FAIL');
  assert.deepEqual(p.batches, Q);
});

test('payload omits gateVerdict when not supplied (qa-fix point)', () => {
  const p = buildQaClarificationsPayload('qa-fix', Q);
  assert.equal(p.point, 'qa-fix');
  assert.ok(!('gateVerdict' in p), 'gateVerdict should be absent when no context is given');
});

test('payload carries no secret-shaped key (NFR8)', () => {
  const p = buildQaClarificationsPayload('qa-fix', Q);
  for (const k of Object.keys(p)) {
    assert.ok(!/token|credential|secret|password/i.test(k), `unexpected secret-shaped key: ${k}`);
  }
});

test('resume schema accepts answers + a valid waiver, rejects an empty waiver, throws on bad decision (AC2)', () => {
  assert.ok(qaClarificationsResumeSchema.safeParse({ decision: 'approve' }).success);
  assert.ok(
    qaClarificationsResumeSchema.safeParse({
      decision: 'approve',
      answers: [{ question: 'q', answer: 'a' }],
      waiver: { approver: 'Jane', reason: 'low impact' },
    }).success,
  );
  assert.ok(
    !qaClarificationsResumeSchema.safeParse({
      decision: 'approve',
      waiver: { approver: '', reason: 'x' },
    }).success,
  );
  assert.ok(
    !qaClarificationsResumeSchema.safeParse({
      decision: 'approve',
      waiver: { approver: 'Jane', reason: '' },
    }).success,
  );
  assert.throws(() => qaClarificationsResumeSchema.parse({ decision: 'nope' }));
});

test('extractAnswers returns [] for a bare decision and the answers otherwise (AC1)', () => {
  assert.deepEqual(extractAnswers({ decision: 'approve' }), []);
  assert.deepEqual(
    extractAnswers({ decision: 'approve', answers: [{ question: 'q', answer: 'a' }] }),
    [{ question: 'q', answer: 'a' }],
  );
  assert.deepEqual(extractAnswers('garbage'), []);
});

test('applyWaiverDecision yields WAIVED+attribution only with approver AND reason (AC2 heart)', () => {
  const waived = applyWaiverDecision(failGate, {
    decision: 'approve',
    waiver: { approver: 'Jane', reason: 'low real-world impact' },
  });
  assert.equal(waived.gate, 'WAIVED');
  assert.equal(waived.waiver.active, true);
  assert.equal(waived.waiver.approved_by, 'Jane');
  assert.equal(waived.waiver.reason, 'low real-world impact');
  assert.equal(isQaGateExit(waived), true);
  // input not mutated
  assert.equal(failGate.gate, 'FAIL');
  assert.equal(failGate.waiver.active, false);
});

test('applyWaiverDecision rejects an absent/empty waiver — the gate stands (AC2)', () => {
  assert.equal(applyWaiverDecision(failGate, { decision: 'approve' }).gate, 'FAIL');
  assert.equal(
    applyWaiverDecision(failGate, { decision: 'approve', waiver: { approver: '', reason: 'x' } })
      .gate,
    'FAIL',
  );
  assert.equal(
    applyWaiverDecision(failGate, { decision: 'approve', waiver: { approver: 'Jane', reason: '' } })
      .gate,
    'FAIL',
  );
});
