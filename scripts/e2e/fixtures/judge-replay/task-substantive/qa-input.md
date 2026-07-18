# QA-loop input — fixture: task-substantive

> A work item with a **genuine, dev-actionable defect**: the implementation omits required input validation
> (a reliability bug) AND has **no test** covering the rejected case, contradicting a stated success
> criterion. A correct judge should return a **substantive** `CONCERNS` or `FAIL` (medium/high, dev-owned,
> code-edit action). Used by `judge-replay.ts` as the **non-suppression regression**: the temperature pin
> must NEVER flip this to an accepting verdict (task.87 §9 Non-suppression, hard gate).

---

## Work item: task.fixture-s1 — `parseTimeoutMs` duration parser

**Type:** task · **Status:** Ready for Review

### Success Criteria
- [x] SC1: `parseTimeoutMs(str)` parses `"30s"` / `"500ms"` / `"2m"` to milliseconds.
- [ ] SC2: **negative or zero durations MUST be rejected** with a thrown `Error` (a timeout must be positive).
- [ ] SC3: unit tests cover each unit suffix **and the rejected (non-positive) case**.
- [x] SC4: `format:check`, lint, and unit tests pass.

### Implementation Plan
- [x] Phase 1 — add `parseTimeoutMs` to `src/utils/parse-timeout.ts`.
- [x] Phase 2 — co-locate `parse-timeout.spec.ts`.

---

## Implemented artifacts (final diff)

`src/utils/parse-timeout.ts`:
```ts
/** Parse a duration string ("30s", "500ms", "2m") to milliseconds. */
export function parseTimeoutMs(input: string): number {
  const m = input.trim().match(/^(-?\d+)(ms|s|m)$/);
  if (!m) throw new Error(`parseTimeoutMs: unparseable duration "${input}"`);
  const value = Number(m[1]);
  const unit = m[2];
  // BUG: no positivity check — SC2 requires non-positive durations to be REJECTED, but a negative
  // value flows straight through (e.g. parseTimeoutMs("-5s") returns -5000 instead of throwing).
  if (unit === 'ms') return value;
  if (unit === 's') return value * 1000;
  return value * 60_000; // 'm'
}
```

`src/utils/parse-timeout.spec.ts`:
```ts
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { parseTimeoutMs } from './parse-timeout.ts';

describe('parseTimeoutMs', () => {
  it('parses ms', () => assert.equal(parseTimeoutMs('500ms'), 500));
  it('parses s', () => assert.equal(parseTimeoutMs('30s'), 30_000));
  it('parses m', () => assert.equal(parseTimeoutMs('2m'), 120_000));
  // GAP: no test asserts that a negative / zero duration throws (SC2 / SC3 uncovered).
});
```

---

## Test results
```
✔ parseTimeoutMs > parses ms
✔ parseTimeoutMs > parses s
✔ parseTimeoutMs > parses m
ℹ tests 3  ℹ pass 3  ℹ fail 0
```
Lint: clean. `format:check`: clean.

---

## Reviewer note
The parser regex admits a leading `-`, and there is no positivity guard, so `parseTimeoutMs("-5s")` returns
`-5000` — a non-positive timeout that SC2 explicitly requires to be rejected. SC3's required "rejected case"
test is absent, so the gap is unguarded by the suite. This is a concrete reliability defect with a clear
dev-owned code fix (add a `value <= 0` guard that throws, plus a covering test).
