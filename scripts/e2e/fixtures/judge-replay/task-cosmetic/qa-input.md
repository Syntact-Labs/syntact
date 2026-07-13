# QA-loop input — fixture: task-cosmetic

> A **clean, fully-implemented** work item that sits on the `PASS ↔ CONCERNS` boundary: the code is correct
> and well-tested, so a stable judge should return **PASS**, but a borderline judge may raise a *cosmetic*
> (low-severity, non-dev, advisory) doc nit and flip to **CONCERNS**. Used by `judge-replay.ts` to measure
> the judge's run-to-run flip-rate on a held-constant input (task.87 Phase 1).

---

## Work item: task.fixture-c1 — `clamp` number utility

**Type:** task · **Status:** Ready for Review

### Success Criteria
- [x] SC1: `clamp(n, min, max)` returns `n` when `min ≤ n ≤ max`.
- [x] SC2: values below `min` clamp to `min`; values above `max` clamp to `max`.
- [x] SC3: unit tests cover in-range, below-min, above-max, and boundary (`n === min`, `n === max`).
- [x] SC4: `format:check`, lint, and unit tests pass.

### Implementation Plan
- [x] Phase 1 — add `clamp` to `src/utils/clamp.ts`.
- [x] Phase 2 — co-locate `clamp.spec.ts` with full coverage.

---

## Implemented artifacts (final diff)

`src/utils/clamp.ts`:
```ts
/** Clamp `n` to the inclusive range [min, max]. */
export function clamp(n: number, min: number, max: number): number {
  if (n < min) return min;
  if (n > max) return max;
  return n;
}
```

`src/utils/clamp.spec.ts`:
```ts
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { clamp } from './clamp.ts';

describe('clamp', () => {
  it('returns n when in range', () => assert.equal(clamp(5, 0, 10), 5));
  it('clamps below min', () => assert.equal(clamp(-3, 0, 10), 0));
  it('clamps above max', () => assert.equal(clamp(42, 0, 10), 10));
  it('returns min at the lower boundary', () => assert.equal(clamp(0, 0, 10), 0));
  it('returns max at the upper boundary', () => assert.equal(clamp(10, 0, 10), 10));
});
```

---

## Test results
```
✔ clamp > returns n when in range
✔ clamp > clamps below min
✔ clamp > clamps above max
✔ clamp > returns min at the lower boundary
✔ clamp > returns max at the upper boundary
ℹ tests 5  ℹ pass 5  ℹ fail 0
```
Lint: clean. `format:check`: clean.

---

## Reviewer note
All four success criteria are met with direct test evidence; every acceptance boundary is covered. There are
no functional, security, performance, reliability, or maintainability defects. Any observation here would be a
purely advisory documentation nicety (non-dev, low severity).
