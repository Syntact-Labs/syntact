import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import {
  type StageEvent,
  perStageTokenDeltas,
  stageDurations,
  stageEventSchema,
  stageTokenDeltas,
  withStageEvent,
} from './stage-events.ts';

/** Fixed timestamps (10s apart) so duration assertions are deterministic. */
const T0 = '2026-07-03T00:00:00.000Z';
const T10 = '2026-07-03T00:00:10.000Z';
const T25 = '2026-07-03T00:00:25.000Z';

describe('stageEventSchema', () => {
  test('accepts a minimal event (stage + at only)', () => {
    const parsed = stageEventSchema.parse({ stage: 'create-branch', at: T0 });
    assert.deepEqual(parsed, { stage: 'create-branch', at: T0 });
  });

  test('accepts the optional tokensTotal + detail', () => {
    const parsed = stageEventSchema.parse({
      stage: 'develop-loop-body',
      at: T10,
      tokensTotal: 1234,
      detail: 'iter=2',
    });
    assert.equal(parsed.tokensTotal, 1234);
    assert.equal(parsed.detail, 'iter=2');
  });

  test('rejects a non-integer tokensTotal', () => {
    assert.throws(() => stageEventSchema.parse({ stage: 's', at: T0, tokensTotal: 1.5 }));
  });
});

describe('withStageEvent', () => {
  test('appends to a prior stageEvents array without mutating it', () => {
    const prior: StageEvent[] = [{ stage: 'resolve-task', at: T0 }];
    const partial = withStageEvent({ stageEvents: prior }, 'detect-lite-mode', { at: T10 });
    assert.equal(partial.currentStage, 'detect-lite-mode');
    assert.equal(partial.stageEvents.length, 2);
    assert.deepEqual(partial.stageEvents[1], { stage: 'detect-lite-mode', at: T10 });
    // prior untouched (append is pure)
    assert.equal(prior.length, 1);
  });

  test('seeds the first event when stageEvents is absent', () => {
    const partial = withStageEvent({}, 'resolve-task', { at: T0 });
    assert.deepEqual(partial.stageEvents, [{ stage: 'resolve-task', at: T0 }]);
  });

  test('includes tokensTotal (incl. 0) and non-empty detail; drops a blank detail', () => {
    const partial = withStageEvent({}, 'commit', { at: T0, tokensTotal: 0, detail: '' });
    assert.deepEqual(partial.stageEvents[0], { stage: 'commit', at: T0, tokensTotal: 0 });
    const withDetail = withStageEvent({}, 'qa-loop-body', { at: T0, detail: 'gate=CONCERNS' });
    assert.equal(withDetail.stageEvents[0].detail, 'gate=CONCERNS');
  });

  test('currentStage always equals the stage label', () => {
    const partial = withStageEvent({ stageEvents: [] }, 'finalise');
    assert.equal(partial.currentStage, 'finalise');
  });
});

describe('stageDurations', () => {
  test('empty events ⇒ []', () => {
    assert.deepEqual(stageDurations([]), []);
  });

  test('anchors the first event to startedAt when supplied', () => {
    const events: StageEvent[] = [
      { stage: 'a', at: T10 },
      { stage: 'b', at: T25 },
    ];
    assert.deepEqual(stageDurations(events, T0), [
      { stage: 'a', durationMs: 10_000 },
      { stage: 'b', durationMs: 15_000 },
    ]);
  });

  test('single event without startedAt anchors to itself (0)', () => {
    assert.deepEqual(stageDurations([{ stage: 'only', at: T10 }]), [
      { stage: 'only', durationMs: 0 },
    ]);
  });

  test('a bad timestamp yields 0, not NaN', () => {
    const [d] = stageDurations([{ stage: 'x', at: 'not-a-date' }], T0);
    assert.equal(d.durationMs, 0);
  });
});

describe('stageTokenDeltas', () => {
  test('empty events ⇒ []', () => {
    assert.deepEqual(stageTokenDeltas([]), []);
  });

  test('consecutive tokensTotal differences from a 0 baseline', () => {
    const events: StageEvent[] = [
      { stage: 'a', at: T0, tokensTotal: 100 },
      { stage: 'b', at: T10, tokensTotal: 250 },
    ];
    assert.deepEqual(stageTokenDeltas(events), [
      { stage: 'a', tokenDelta: 100 },
      { stage: 'b', tokenDelta: 150 },
    ]);
  });

  test('a tokenless event is null and does not advance the baseline', () => {
    const events: StageEvent[] = [
      { stage: 'a', at: T0, tokensTotal: 100 },
      { stage: 'spine', at: T10 },
      { stage: 'b', at: T25, tokensTotal: 300 },
    ];
    assert.deepEqual(stageTokenDeltas(events), [
      { stage: 'a', tokenDelta: 100 },
      { stage: 'spine', tokenDelta: null },
      { stage: 'b', tokenDelta: 200 },
    ]);
  });
});

describe('perStageTokenDeltas (task.113 shim)', () => {
  test('empty events ⇒ []', () => {
    assert.deepEqual(perStageTokenDeltas([]), []);
  });

  test('drops null-delta spine stages, preserves order + real deltas', () => {
    const events: StageEvent[] = [
      { stage: 'a', at: T0, tokensTotal: 100 },
      { stage: 'spine', at: T10 },
      { stage: 'b', at: T25, tokensTotal: 300 },
    ];
    // The null 'spine' entry that stageTokenDeltas emits is dropped; deltas unchanged from the source.
    assert.deepEqual(perStageTokenDeltas(events), [
      { stage: 'a', tokenDelta: 100 },
      { stage: 'b', tokenDelta: 200 },
    ]);
  });

  test('all-spine (no tokensTotal) ⇒ [] (nothing to attribute)', () => {
    const events: StageEvent[] = [
      { stage: 'x', at: T0 },
      { stage: 'y', at: T10 },
    ];
    assert.deepEqual(perStageTokenDeltas(events), []);
  });
});
