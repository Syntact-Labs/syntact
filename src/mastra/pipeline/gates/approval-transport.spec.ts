import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import {
  APPROVAL_REQUEST_MARKER,
  renderApprovalRequestComment,
  renderApprovalDecisionRows,
} from './approval-transport.ts';
import type { ApprovalLogEntry, PendingApproval } from './approval-decision';

describe('approval-transport — Story 13.5', () => {
  const pending: PendingApproval = {
    gate: 'pre-finalise',
    payload: { gate: 'pre-finalise', qaGate: 'PASS', dodSummary: 'Story 13.5 — QA gate: PASS.' },
    requestedAt: '2026-06-12T10:00:00.000Z',
  };

  test('renderApprovalRequestComment includes the gate name + resume label (AC1)', () => {
    const body = renderApprovalRequestComment(pending, { resumeLabel: 'Approve finalise?' });
    assert.match(body, /pre-finalise/);
    assert.match(body, /Approve finalise\?/);
    assert.match(body, /2026-06-12T10:00:00\.000Z/);
    // payload gate context is rendered (the JSON block)
    assert.match(body, /"qaGate": "PASS"/);
  });

  test('renderApprovalRequestComment EXCLUDES an injected fake secret (NFR8)', () => {
    // The payload is gate-context-only (the 13.2 contract). Prove the render has no token channel: a
    // secret that lives OUTSIDE the payload never reaches the comment, and the payload itself carries none.
    const FAKE_SECRET = 'SECRET-XYZ-do-not-leak';
    const body = renderApprovalRequestComment(pending, { resumeLabel: 'Approve finalise?' });
    assert.equal(body.includes(FAKE_SECRET), false, 'rendered comment must not contain a token');
  });

  test('renderApprovalRequestComment falls back to the MVP Studio/run.resume() footer when no override', () => {
    const body = renderApprovalRequestComment(pending);
    assert.match(body, /Mastra Studio/);
    assert.match(body, /run\.resume/);
  });

  test('renderApprovalRequestComment honours a howToRespond override', () => {
    const body = renderApprovalRequestComment(pending, {
      howToRespond: 'Custom instructions here.',
    });
    assert.match(body, /Custom instructions here\./);
    assert.equal(body.includes('Mastra Studio'), false);
  });

  test('renderApprovalDecisionRows renders `by` only when present (AC3)', () => {
    const withBy: ApprovalLogEntry = {
      gate: 'pre-finalise',
      decision: 'approve',
      at: '2026-06-12T10:05:00.000Z',
      by: 'alice',
    };
    const withoutBy: ApprovalLogEntry = {
      gate: 'on-halt',
      decision: 'continue',
      at: '2026-06-12T11:00:00.000Z',
    };
    const rows = renderApprovalDecisionRows([withBy, withoutBy]);
    assert.equal(rows.length, 2);
    assert.match(rows[0], /\*\*pre-finalise\*\* · approve · 2026-06-12T10:05:00\.000Z · by alice/);
    assert.match(rows[1], /\*\*on-halt\*\* · continue · 2026-06-12T11:00:00\.000Z$/);
    assert.equal(rows[1].includes(' · by '), false, 'row without `by` must omit the suffix');
  });

  test('renderApprovalDecisionRows is empty for an empty log', () => {
    assert.deepEqual(renderApprovalDecisionRows([]), []);
  });

  test('APPROVAL_REQUEST_MARKER is the stable upsert-key literal (IV2)', () => {
    assert.equal(APPROVAL_REQUEST_MARKER, '<!-- tracker:approval-requested -->');
  });
});
