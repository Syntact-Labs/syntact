import { test } from 'node:test';
import assert from 'node:assert/strict';
// `.ts` extension required under the strip-types runner (resolver does not add extensions).
import { shouldExitDevelopLoop, MAX_ITER } from './develop-loop-check.ts';

// Scenario A — kebab 'ready-for-review' → exit (success path).
test('shouldExitDevelopLoop: A — ready-for-review → true', () => {
  assert.equal(shouldExitDevelopLoop({ developStatus: 'ready-for-review' }), true);
});

// Scenario B — kebab 'accepted' → exit (terminal; finalise re-runs regardless).
test('shouldExitDevelopLoop: B — accepted → true', () => {
  assert.equal(shouldExitDevelopLoop({ developStatus: 'accepted' }), true);
});

// Scenario C — Title-Case 'Ready for Review' → exit (exercises normalizeStatus; raw would not match).
test('shouldExitDevelopLoop: C — Title-Case "Ready for Review" → true', () => {
  assert.equal(shouldExitDevelopLoop({ developStatus: 'Ready for Review' }), true);
});

// Scenario D — in-progress and not halted → continue.
test('shouldExitDevelopLoop: D — in-progress, not halted → false', () => {
  assert.equal(
    shouldExitDevelopLoop({ developStatus: 'in-progress', developHalted: false }),
    false,
  );
});

// Scenario E — developHalted=true overrides a non-terminal status → exit.
test('shouldExitDevelopLoop: E — developHalted=true (status in-progress) → true', () => {
  assert.equal(shouldExitDevelopLoop({ developStatus: 'in-progress', developHalted: true }), true);
});

// Scenario F — both fields undefined (initial state before first iteration) → continue.
test('shouldExitDevelopLoop: F — undefined status & halted → false', () => {
  assert.equal(shouldExitDevelopLoop({}), false);
});

// Scenario G — MAX_ITER exported constant equals 5 (NFR1).
test('MAX_ITER: G — equals 5', () => {
  assert.equal(MAX_ITER, 5);
});
