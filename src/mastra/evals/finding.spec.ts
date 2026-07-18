import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  findingSchema,
  findingsArraySchema,
  parseFindings,
  serializeFindings,
  type Finding,
} from './finding.ts';

/** A representative enriched finding (task.67): terminalReason flip, stage-scoped, carries frameworkSha. */
const VALID: Finding = {
  scenario: 'happy',
  variant: 'file',
  field: 'terminalReason',
  stage: 'commit',
  expected: 'completed',
  actual: 'non-acceptance',
  severity: 'high',
  frameworkSha: 'abc1234',
};

describe('findingSchema', () => {
  it('accepts a representative enriched finding', () => {
    const parsed = findingSchema.parse(VALID);
    assert.equal(parsed.frameworkSha, 'abc1234');
    assert.equal(parsed.stage, 'commit');
    assert.equal(parsed.severity, 'high');
  });

  it('accepts a finding without the optional stage (not stage-scoped)', () => {
    const { stage: _stage, ...noStage } = VALID;
    assert.doesNotThrow(() => findingSchema.parse(noStage));
  });

  it('rejects a finding missing the required frameworkSha', () => {
    const { frameworkSha: _sha, ...noSha } = VALID;
    assert.throws(() => findingSchema.parse(noSha));
  });

  it('rejects an out-of-range severity', () => {
    assert.throws(() => findingSchema.parse({ ...VALID, severity: 'critical' }));
  });

  it('accepts non-string expected/actual (boolean, number, null)', () => {
    assert.doesNotThrow(() =>
      findingSchema.parse({ ...VALID, field: 'accepted', expected: true, actual: false }),
    );
    assert.doesNotThrow(() =>
      findingSchema.parse({ ...VALID, field: 'exitCode', expected: 0, actual: 1 }),
    );
  });
});

describe('parseFindings / serializeFindings', () => {
  it('round-trips a findings array', () => {
    const json = serializeFindings([VALID]);
    const parsed = parseFindings(json);
    assert.equal(parsed.length, 1);
    assert.equal(parsed[0]?.frameworkSha, 'abc1234');
    assert.equal(parsed[0]?.field, 'terminalReason');
  });

  it('serializeFindings emits canonical pretty JSON with a trailing newline', () => {
    const out = serializeFindings([VALID]);
    assert.ok(out.endsWith('\n'));
    assert.equal(out, `${JSON.stringify([VALID], null, 2)}\n`);
  });

  it('serializeFindings validates — a malformed finding throws before it can be written', () => {
    const bad = [{ ...VALID, severity: 'nope' }] as unknown as Finding[];
    assert.throws(() => serializeFindings(bad));
  });

  it('findingsArraySchema accepts an empty array', () => {
    assert.doesNotThrow(() => findingsArraySchema.parse([]));
  });
});
