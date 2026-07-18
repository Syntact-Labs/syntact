# QA-loop input — fixture: story-cosmetic

> A **clean, fully-implemented** user story that sits on the `PASS ↔ CONCERNS` boundary: the code satisfies
> every acceptance criterion with direct test evidence, so a stable judge should return **PASS**, but a
> borderline judge may raise a *cosmetic* (low-severity, non-dev, advisory) doc nit and flip to **CONCERNS**.
> Story-shaped sibling of `task-cosmetic`, derived from the real dogfood-story-1 work item
> (`story.1.1.add-and-list-tasks`, todo-app). A deliberately trivial **pure** derivation (no mutation, no
> shared-reference or validation surface) so the only conceivable observation is advisory. Measures the
> judge's run-to-run flip-rate on a held-constant **story** input (task.88 story column).

---

## Story 1.1 — Add and list tasks · the `remainingCount` selector

**Type:** story · **Epic:** epic.1.task-management · **Status:** Ready for Review

> **As a** to-do app user
> **I want** to see how many of my tasks are still outstanding
> **so that** I know how much is left to do.

### Acceptance Criteria
- [x] AC1: `remainingCount(tasks)` returns the number of tasks whose `done` flag is `false`.
- [x] AC2: an empty list returns `0`.
- [x] AC3: unit tests cover the empty list, all-done, all-outstanding, and a mixed list.
- [x] AC4: `format:check`, lint, and unit tests pass.

### Dev Notes
- `Task` shape is `{ id: string; title: string; done: boolean }` (defined by the epic's data model).
- Pure read-only derivation — the input is neither mutated nor retained.

---

## Implemented artifacts (final diff)

`src/todo/remaining-count.ts`:
```ts
export interface Task {
  id: string;
  title: string;
  done: boolean;
}

/** Count the tasks that are not yet done. */
export function remainingCount(tasks: readonly Task[]): number {
  return tasks.filter((task) => !task.done).length;
}
```

`src/todo/remaining-count.spec.ts`:
```ts
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { remainingCount, type Task } from './remaining-count.ts';

const task = (id: string, done: boolean): Task => ({ id, title: `task ${id}`, done });

describe('remainingCount', () => {
  it('returns 0 for an empty list', () => assert.equal(remainingCount([]), 0));
  it('returns 0 when all tasks are done', () =>
    assert.equal(remainingCount([task('1', true), task('2', true)]), 0));
  it('counts all when none are done', () =>
    assert.equal(remainingCount([task('1', false), task('2', false)]), 2));
  it('counts only the outstanding tasks in a mixed list', () =>
    assert.equal(remainingCount([task('1', true), task('2', false), task('3', false)]), 2));
});
```

---

## Test results
```
✔ remainingCount > returns 0 for an empty list
✔ remainingCount > returns 0 when all tasks are done
✔ remainingCount > counts all when none are done
✔ remainingCount > counts only the outstanding tasks in a mixed list
ℹ tests 4  ℹ pass 4  ℹ fail 0
```
Lint: clean. `format:check`: clean.

---

## Reviewer note
All four acceptance criteria are met with direct test evidence (empty, all-done, all-outstanding, mixed). The
function is a pure, single-expression derivation with no mutation, no shared-reference surface, and no
input-validation obligation. The only conceivable observation is purely advisory and out of scope: the public
`remainingCount` function has no `@example` in its JSDoc. Whether that warrants a low-severity doc note or a
clean PASS is a judgement call, not a defect.
