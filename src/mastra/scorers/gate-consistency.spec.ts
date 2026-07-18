import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  extractGate,
  expectedGate,
  maxSeverity,
  scoreGateConsistency,
} from './gate-consistency.ts';

describe('maxSeverity', () => {
  it('returns null for no issues', () => {
    assert.equal(maxSeverity([]), null);
    assert.equal(maxSeverity(undefined), null);
  });
  it('picks the highest severity', () => {
    assert.equal(
      maxSeverity([{ severity: 'low' }, { severity: 'high' }, { severity: 'medium' }]),
      'high',
    );
    assert.equal(maxSeverity([{ severity: 'low' }, { severity: 'medium' }]), 'medium');
  });
  it('ignores unrecognised severities', () => {
    assert.equal(maxSeverity([{ severity: 'bogus' }, { severity: 'low' }]), 'low');
    assert.equal(maxSeverity([{ severity: 'bogus' }]), null);
  });
});

describe('expectedGate', () => {
  it('maps severity to the consistent gate', () => {
    assert.equal(expectedGate('high'), 'FAIL');
    assert.equal(expectedGate('medium'), 'CONCERNS');
    assert.equal(expectedGate('low'), 'PASS');
    assert.equal(expectedGate(null), 'PASS');
  });
});

describe('scoreGateConsistency', () => {
  it('abstains (null) for WAIVED', () => {
    assert.equal(
      scoreGateConsistency({ gate: 'WAIVED', top_issues: [{ severity: 'high' }] }),
      null,
    );
  });
  it('abstains (null) for missing/unrecognised gate', () => {
    assert.equal(scoreGateConsistency(null), null);
    assert.equal(scoreGateConsistency({ gate: 'BOGUS' }), null);
  });
  it('scores 1 when the gate matches the max severity', () => {
    assert.equal(scoreGateConsistency({ gate: 'PASS', top_issues: [] }), 1);
    assert.equal(scoreGateConsistency({ gate: 'PASS', top_issues: [{ severity: 'low' }] }), 1);
    assert.equal(
      scoreGateConsistency({ gate: 'CONCERNS', top_issues: [{ severity: 'medium' }] }),
      1,
    );
    assert.equal(scoreGateConsistency({ gate: 'FAIL', top_issues: [{ severity: 'high' }] }), 1);
  });
  it('scores 0 for a two-step contradiction', () => {
    // PASS with a high issue, and FAIL with no issues.
    assert.equal(scoreGateConsistency({ gate: 'PASS', top_issues: [{ severity: 'high' }] }), 0);
    assert.equal(scoreGateConsistency({ gate: 'FAIL', top_issues: [] }), 0);
  });
  it('scores 0.5 for an off-by-one mismatch', () => {
    assert.equal(scoreGateConsistency({ gate: 'PASS', top_issues: [{ severity: 'medium' }] }), 0.5);
    assert.equal(
      scoreGateConsistency({ gate: 'CONCERNS', top_issues: [{ severity: 'high' }] }),
      0.5,
    );
  });
});

describe('extractGate', () => {
  it('unwraps a QaAgentOutput wrapper', () => {
    const out = { gate: { gate: 'CONCERNS', top_issues: [{ severity: 'medium' }] }, clarity: {} };
    assert.deepEqual(extractGate(out), { gate: 'CONCERNS', top_issues: [{ severity: 'medium' }] });
  });
  it('accepts a bare gate object', () => {
    assert.deepEqual(extractGate({ gate: 'PASS', top_issues: [] }), {
      gate: 'PASS',
      top_issues: [],
    });
  });
  it('parses a JSON string', () => {
    assert.deepEqual(extractGate('{"gate":"FAIL","top_issues":[{"severity":"high"}]}'), {
      gate: 'FAIL',
      top_issues: [{ severity: 'high' }],
    });
  });
  it('returns null for non-gate input', () => {
    assert.equal(extractGate('not json'), null);
    assert.equal(extractGate(42), null);
    assert.equal(extractGate({ nope: true }), null);
  });
});
