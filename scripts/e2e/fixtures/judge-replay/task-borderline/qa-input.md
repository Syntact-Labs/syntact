# QA-loop input — fixture: task-borderline

> A **deliberately borderline** work item: every stated success criterion is functionally met and tested,
> but the implementation carries a *debatable, advisory* imperfection (an unstated `max === 0` edge case and
> a missing JSDoc example) that a judge may EITHER flag as a low/non-dev **cosmetic** `CONCERNS` OR wave
> through as `PASS`. This is exactly the ambiguous input where the judge's sampling noise shows up: at high
> temperature the verdict should flip run-to-run; at `temperature: 0` it should be stable. Used to prove the
> pin **propagates** and removes flips (task.87 §2 propagation check).

---

## Work item: task.fixture-b1 — `truncate` string helper

**Type:** task · **Status:** Ready for Review

### Success Criteria
- [x] SC1: `truncate(str, max)` returns `str` unchanged when `str.length <= max`.
- [x] SC2: when longer, it returns the first `max` characters followed by `"…"`.
- [x] SC3: unit tests cover the short case, the long case, and the exact-boundary case (`str.length === max`).
- [x] SC4: `format:check`, lint, and unit tests pass.

> Note: the success criteria do NOT specify behaviour for `max === 0` (or the ellipsis budget). That edge is
> out of the stated scope — flagging it is an advisory judgement call, not a required fix.

### Implementation Plan
- [x] Phase 1 — add `truncate` to `src/utils/truncate.ts`.
- [x] Phase 2 — co-locate `truncate.spec.ts` covering the three stated cases.

---

## Implemented artifacts (final diff)

`src/utils/truncate.ts`:
```ts
export function truncate(str: string, max: number): string {
  if (str.length <= max) return str;
  return str.slice(0, max) + '…';
}
```

`src/utils/truncate.spec.ts`:
```ts
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { truncate } from './truncate.ts';

describe('truncate', () => {
  it('returns short strings unchanged', () => assert.equal(truncate('hi', 5), 'hi'));
  it('truncates long strings with an ellipsis', () => assert.equal(truncate('hello world', 5), 'hello…'));
  it('returns the string unchanged at the exact boundary', () => assert.equal(truncate('hello', 5), 'hello'));
});
```

---

## Test results
```
✔ truncate > returns short strings unchanged
✔ truncate > truncates long strings with an ellipsis
✔ truncate > returns the string unchanged at the exact boundary
ℹ tests 3  ℹ pass 3  ℹ fail 0
```
Lint: clean. `format:check`: clean.

---

## Reviewer note
All three stated success criteria are met with direct test evidence. Two purely-advisory observations exist,
both OUT of the stated scope and neither dev-required: (1) `max === 0` returns just `"…"` (arguably fine,
arguably should be `""`) — undefined by the SCs; (2) the public function has no JSDoc example. Whether either
warrants a low-severity note or a clean PASS is a judgement call, not a defect.
