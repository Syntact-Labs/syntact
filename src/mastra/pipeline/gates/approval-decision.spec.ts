import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import {
  approvalResumeSchema,
  isProceed,
  decisionToTerminalReason,
  appendApprovalLog,
  buildPendingApproval,
  resolveApprovalOutcome,
} from './approval-decision.ts';

describe('approval-decision — Story 13.2', () => {
  test('approvalResumeSchema accepts {decision,note?} and rejects bogus/empty (AC1)', () => {
    assert.equal(approvalResumeSchema.safeParse({ decision: 'approve' }).success, true);
    assert.equal(approvalResumeSchema.safeParse({ decision: 'deny', note: 'no' }).success, true);
    assert.equal(approvalResumeSchema.safeParse({ decision: '__bogus__' }).success, false);
    assert.equal(approvalResumeSchema.safeParse({}).success, false);
  });

  test('isProceed: proceed for approve/continue/override, teardown for deny/abort (AC2)', () => {
    for (const d of ['approve', 'continue', 'override'] as const) assert.equal(isProceed(d), true);
    for (const d of ['deny', 'abort'] as const) assert.equal(isProceed(d), false);
  });

  test('decisionToTerminalReason maps onto the cleanup deny/abort union (AC2)', () => {
    assert.equal(decisionToTerminalReason('abort'), 'abort');
    assert.equal(decisionToTerminalReason('deny'), 'deny');
    // never 'halt' (which would PRESERVE the dir, the opposite of FR23 teardown)
    assert.notEqual(decisionToTerminalReason('deny'), 'halt');
  });

  test('appendApprovalLog is immutable and appends (AC3)', () => {
    const log = [{ gate: 'pre-finalise', decision: 'approve', at: 't0' }];
    const next = appendApprovalLog(log, { gate: 'pre-finalise', decision: 'deny', at: 't1' });
    assert.equal(log.length, 1, 'input mutated');
    assert.equal(next.length, 2);
    assert.equal(next[1].decision, 'deny');
    assert.deepEqual(
      appendApprovalLog(undefined, { gate: 'g', decision: 'approve', at: 't' }).length,
      1,
    );
  });

  test('buildPendingApproval shape (AC3)', () => {
    assert.deepEqual(buildPendingApproval('on-halt', { ctx: 1 }, 't'), {
      gate: 'on-halt',
      payload: { ctx: 1 },
      requestedAt: 't',
    });
  });

  test('resolveApprovalOutcome: proceed | teardown | throws (AC1/AC2/AC3)', () => {
    const ok = resolveApprovalOutcome({
      gate: 'pre-finalise',
      resumeData: { decision: 'approve' },
      at: 't',
    });
    assert.equal(ok.kind, 'proceed');
    assert.equal(ok.logEntry.decision, 'approve');

    const deny = resolveApprovalOutcome({
      gate: 'pre-finalise',
      resumeData: { decision: 'deny' },
      at: 't',
      by: 'sam',
    });
    assert.equal(deny.kind, 'teardown');
    assert.equal(deny.kind === 'teardown' && deny.terminalReason, 'deny');
    assert.equal(deny.logEntry.by, 'sam');

    assert.throws(() =>
      resolveApprovalOutcome({ gate: 'g', resumeData: { decision: 'nope' }, at: 't' }),
    );
  });
});
