import { test } from 'node:test';
import assert from 'node:assert/strict';
// Strip-types runner requires the explicit `.ts` extension on this relative import (it loads the
// TypeScript source directly under `node --experimental-strip-types`). [Source: approval-decision.spec.ts:1-2;
// project memory — test-runner-strip-types-constraints]
import { onHaltResumeSchema, buildHaltPayload } from './on-halt-decision.ts';

test('onHaltResumeSchema accepts the on-halt decision subset (AC1)', () => {
  assert.deepEqual(onHaltResumeSchema.parse({ decision: 'continue' }), { decision: 'continue' });
  assert.deepEqual(onHaltResumeSchema.parse({ decision: 'override' }), { decision: 'override' });
  assert.deepEqual(onHaltResumeSchema.parse({ decision: 'abort', note: 'x' }), {
    decision: 'abort',
    note: 'x',
  });
});

test('onHaltResumeSchema rejects non-on-halt decisions and an empty object (AC1)', () => {
  // `deny`/`approve` belong to the pre-finalise/clarifications gates — not on-halt decisions.
  assert.throws(() => onHaltResumeSchema.parse({ decision: 'deny' }));
  assert.throws(() => onHaltResumeSchema.parse({ decision: 'approve' }));
  // No decision at all must never pass — a gate must not proceed on garbage.
  assert.throws(() => onHaltResumeSchema.parse({}));
});

test('buildHaltPayload echoes site/stage/escalation under gate:on-halt (AC2)', () => {
  const payload = buildHaltPayload({
    site: 'qa-cap',
    stage: 'qa-loop-body',
    escalation: 'Cycle cap reached (5)',
  });
  assert.equal(payload.gate, 'on-halt');
  assert.equal(payload.site, 'qa-cap');
  assert.equal(payload.stage, 'qa-loop-body');
  assert.equal(payload.escalation, 'Cycle cap reached (5)');
});

test('buildHaltPayload carries no secret-shaped key — structural NFR8 guard (AC2)', () => {
  const payload = buildHaltPayload({
    site: 'develop-cap',
    stage: 'develop-loop-body',
    escalation: 'cap-reached (MAX_ITER=5)',
  });
  const SECRET_SHAPED = /token|credential|secret|password/i;
  for (const key of Object.keys(payload)) {
    assert.ok(!SECRET_SHAPED.test(key), `payload must not carry a secret-shaped key: ${key}`);
  }
});
