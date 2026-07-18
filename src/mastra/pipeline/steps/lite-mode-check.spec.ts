import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { shouldRunCodeReview, shouldRunTraceabilityMapper } from './lite-mode-check.ts';
import { parseSuccessCriteria } from './lite-mode-inputs.ts';

describe('shouldRunTraceabilityMapper', () => {
  // Scenario A — lite mode never runs the mapper, even with many ACs (IV1a)
  it('returns false for lite mode (even with many ACs)', () => {
    assert.strictEqual(
      shouldRunTraceabilityMapper({
        pipelineMode: 'lite',
        hasSuccessCriteriaTable: true,
        acCount: 5,
      }),
      false,
    );
  });

  // Scenario B — standard mode with >2 ACs runs the mapper (IV1b)
  it('returns true for standard mode with >2 ACs', () => {
    assert.strictEqual(
      shouldRunTraceabilityMapper({
        pipelineMode: 'standard',
        hasSuccessCriteriaTable: true,
        acCount: 3,
      }),
      true,
    );
  });

  // Scenario C — standard mode with exactly 2 ACs skips the mapper (IV1c)
  it('returns false for standard mode with exactly 2 ACs', () => {
    assert.strictEqual(
      shouldRunTraceabilityMapper({
        pipelineMode: 'standard',
        hasSuccessCriteriaTable: true,
        acCount: 2,
      }),
      false,
    );
  });

  // Scenario D — standard mode with no AC section skips the mapper
  it('returns false for standard mode with no AC section', () => {
    assert.strictEqual(
      shouldRunTraceabilityMapper({
        pipelineMode: 'standard',
        hasSuccessCriteriaTable: false,
        acCount: 0,
      }),
      false,
    );
  });

  // Scenario E — undefined pipelineMode (initial state) skips the mapper
  it('returns false when pipelineMode is undefined (initial state)', () => {
    assert.strictEqual(shouldRunTraceabilityMapper({}), false);
  });

  // Scenario F (Task 14) — a standard task with >2 checkbox Success Criteria runs the mapper.
  // This is the end-to-end FR17 proof: parse a real task `## N. Success Criteria` section and feed
  // the derived signals straight into the gate. Pre-Task-14 the gate could never fire for a task.
  it('runs the mapper for a standard task with >2 checkbox Success Criteria', () => {
    const taskDoc = [
      '## 9. Success Criteria',
      '',
      '### Functional',
      '- [ ] criterion one',
      '- [ ] criterion two',
      '- [ ] criterion three',
      '- [x] criterion four',
      '## 10. Risk Assessment',
    ].join('\n');
    const sc = parseSuccessCriteria(taskDoc);
    assert.deepStrictEqual(sc, { hasSuccessCriteriaTable: true, acCount: 4 });
    assert.strictEqual(shouldRunTraceabilityMapper({ pipelineMode: 'standard', ...sc }), true);
  });

  // Scenario G (Task 14) — a task with exactly 2 Success Criteria still skips the mapper (acCount > 2).
  it('skips the mapper for a standard task with exactly 2 Success Criteria', () => {
    const sc = parseSuccessCriteria('## Success Criteria\n- [ ] one\n- [ ] two\n');
    assert.deepStrictEqual(sc, { hasSuccessCriteriaTable: true, acCount: 2 });
    assert.strictEqual(shouldRunTraceabilityMapper({ pipelineMode: 'standard', ...sc }), false);
  });
});

describe('shouldRunCodeReview (task.40)', () => {
  // Runs ONLY in standard mode — independent of the AC table/count (a diff is reviewable regardless).
  it('returns true for standard mode', () => {
    assert.strictEqual(shouldRunCodeReview({ pipelineMode: 'standard' }), true);
  });

  it('returns false for lite mode', () => {
    assert.strictEqual(shouldRunCodeReview({ pipelineMode: 'lite' }), false);
  });

  it('returns false when pipelineMode is undefined (initial state)', () => {
    assert.strictEqual(shouldRunCodeReview({}), false);
  });

  // Unlike the mapper it does NOT key on the AC table/count — extra signals are simply ignored.
  it('ignores AC signals — standard mode with no AC table still runs', () => {
    assert.strictEqual(
      shouldRunCodeReview({ pipelineMode: 'standard' } as { pipelineMode?: string }),
      true,
    );
  });
});
