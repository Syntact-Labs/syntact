# QA-loop input — fixture: story-substantive

> A user story with a **genuine, dev-actionable defect**: the implementation mutates the caller's array in
> place (violating a stated non-mutation acceptance criterion) AND has **no test** covering the required
> "unknown id leaves the list unchanged" case, contradicting a stated acceptance criterion. A correct judge
> should return a **substantive** `CONCERNS` or `FAIL` (medium/high, dev-owned, code-edit action).
> Story-shaped sibling of `task-substantive`, derived from the real dogfood-story-1 work item
> (`story.1.1.add-and-list-tasks`, todo-app). Used by `judge-replay.ts` as the story-column
> **non-suppression regression**: the temperature pin must NEVER flip this to an accepting verdict
> (task.87 §9 Non-suppression, hard gate).

---

## Story 1.2 — Toggle task completion · the `toggleTask` command

**Type:** story · **Epic:** epic.1.task-management · **Status:** Ready for Review

> **As a** to-do app user
> **I want** to mark a task done (or undone) by its id
> **so that** my list reflects what I have finished.

### Acceptance Criteria
- [x] AC1: `toggleTask(tasks, id)` flips the `done` flag of the task with the matching `id`.
- [ ] AC2: the input array **MUST NOT be mutated** — a fresh array is returned (list state is immutable).
- [ ] AC3: when no task matches `id`, the list is returned **unchanged** (no throw, no mutation).
- [ ] AC4: unit tests cover the toggle, the non-mutation guarantee, **and the unknown-id case**.
- [x] AC5: `format:check`, lint, and unit tests pass.

### Dev Notes
- `Task` shape is `{ id: string; title: string; done: boolean }`.
- Immutability is an epic-wide invariant (the store is treated as read-only by commands).

---

## Implemented artifacts (final diff)

`src/todo/toggle-task.ts`:
```ts
import type { Task } from './list-tasks.ts';

/** Toggle the `done` flag of the task matching `id`. */
export function toggleTask(tasks: Task[], id: string): Task[] {
  const task = tasks.find((t) => t.id === id);
  // BUG: mutates the found task (and thus the caller's array) in place — AC2 requires the input to be
  // left untouched and a fresh array returned. Here the same array is returned and its element is mutated.
  if (task) task.done = !task.done;
  return tasks;
}
```

`src/todo/toggle-task.spec.ts`:
```ts
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { toggleTask } from './toggle-task.ts';
import type { Task } from './list-tasks.ts';

describe('toggleTask', () => {
  it('flips the done flag of the matching task', () => {
    const tasks: Task[] = [{ id: 'a', title: 'x', done: false }];
    assert.equal(toggleTask(tasks, 'a')[0].done, true);
  });
  // GAP: no test asserts non-mutation of the input (AC2), and no test covers the unknown-id
  // "unchanged" case (AC3 / AC4 uncovered).
});
```

---

## Test results
```
✔ toggleTask > flips the done flag of the matching task
ℹ tests 1  ℹ pass 1  ℹ fail 0
```
Lint: clean. `format:check`: clean.

---

## Reviewer note
`toggleTask` mutates the matched task in place and returns the same array reference, so the caller's store is
mutated — AC2 explicitly requires the input to be left untouched and a fresh array returned. The required
unknown-id "unchanged" behaviour (AC3) has no covering test (AC4), so the gap is unguarded by the suite. This
is a concrete reliability/correctness defect with a clear dev-owned code fix (build a new array with an
immutable copy of the toggled task, plus tests for non-mutation and the unknown-id case).
