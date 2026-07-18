import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import type { z } from 'zod';
import {
  APPROVAL_GATE_NAMES,
  approvalGateEnum,
  GATE_REGISTRY,
  isGateActive,
  gatesForStage,
} from './approval-gates.ts';
import { developStoryStateSchema } from '../../pipelines/develop-story/state.ts';
import { developStoryInputSchema } from '../../pipelines/develop-story/input-schema.ts';

const CONTRACT = ['review-clarifications', 'qa-clarifications', 'pre-finalise', 'on-halt'];

// Helper: pull the enum option list out of an array field's element schema.
// VERIFIED against the installed zod ^4.4.3 — zod v4 exposes `.def` (not `._def`):
//   default-wrapped field → `.def.innerType`; array → `.def.element`; enum → `.options`.
const elementOptions = (schema: z.ZodTypeAny): string[] => {
  let s = schema as any;
  while (s?.def?.type === 'default') s = s.def.innerType; // unwrap .default([])
  const el = s.def.element; // ZodArray → element (the ZodEnum)
  return [...el.options];
};

describe('approval-gates registry — Story 13.1', () => {
  test('APPROVAL_GATE_NAMES matches the four-gate contract in order', () => {
    assert.deepEqual([...APPROVAL_GATE_NAMES], CONTRACT);
  });

  test('three-way enum parity: registry === state schema === input schema', () => {
    assert.deepEqual([...approvalGateEnum.options], CONTRACT);
    assert.deepEqual(
      elementOptions(developStoryStateSchema.shape.approvalGates).sort(),
      [...CONTRACT].sort(),
    );
    assert.deepEqual(
      elementOptions(developStoryInputSchema.shape.approvalGates).sort(),
      [...CONTRACT].sort(),
    );
  });

  test('GATE_REGISTRY has exactly one entry per gate with a non-empty stage', () => {
    assert.deepEqual(Object.keys(GATE_REGISTRY).sort(), [...CONTRACT].sort());
    for (const g of APPROVAL_GATE_NAMES) {
      assert.equal(typeof GATE_REGISTRY[g].stage, 'string');
      assert.ok(GATE_REGISTRY[g].stage.length > 0);
    }
  });

  test('isGateActive is the no-op guard: false for empty, true when opted-in (IV1)', () => {
    for (const g of APPROVAL_GATE_NAMES) {
      assert.equal(isGateActive([], g), false);
      assert.equal(isGateActive(undefined, g), false);
      assert.equal(isGateActive([g], g), true);
    }
  });

  test('gatesForStage returns stage-owned + cross-cutting active gates', () => {
    assert.deepEqual(gatesForStage('finalise', ['pre-finalise']), ['pre-finalise']);
    assert.deepEqual(gatesForStage('review-story', ['pre-finalise']), []); // wrong stage
    // on-halt is cross-cutting → returned for ANY stage when active
    assert.ok(gatesForStage('finalise', ['on-halt']).includes('on-halt'));
    assert.ok(gatesForStage('review-story', ['on-halt']).includes('on-halt'));
    assert.deepEqual(gatesForStage('finalise', []), []);
  });
});
