# Bug Report: `review-skip-check` always false-negatives on task runs — genericization gap

**Task**: [task.53.dogfood-docs-format-gate-e2e-proof.md](./task.53.dogfood-docs-format-gate-e2e-proof.md)
**Bug ID**: TASK-53-BUG-2
**Severity**: MEDIUM
**Priority**: P2
**Status**: Fixed
**Found By**: Dogfood proof run (developTaskWorkflow → syntact-dogfood task.1)
**Date Found**: 2026-06-28
**Run**: PR #12 (`status=success`) — the symptom is non-fatal but appears on **every** task run

## Description

On every `developTaskWorkflow` run, the `review-skip-check` step (Stage 2a) returns
`ok:false` with the blocking-shaped diagnostic:

```
review-skip-check: resolvedStoryFile, epicId, storyId unset (Phase 0 did not resolve)
```

This is a **false negative**. Phase 0 *did* resolve — the immediately-preceding `create-branch`
step succeeded and produced `feature/task.1.eslint-prettier-config`, which is only derivable from
a resolved task. The diagnostic wrongly implies a Phase-0 failure.

## Root Cause

`src/mastra/pipeline/steps/review-skip-check-step.ts` reads the **story-named** state fields
directly and hard-requires all three:

```ts
const { resolvedStoryFile, epicId, storyId } = state;
if (!resolvedStoryFile || !epicId || !storyId) {
  return { ok: false, blockingIssues: ['review-skip-check: ... unset (Phase 0 did not resolve)'] };
}
```

But `resolve-task-step.ts` (the task Phase-0 resolver) **deliberately** writes only the generic
work-item fields — `resolvedWorkItemFile`, `workItemId`, `workItemDir`, `workItemKind` (plus the
typed `taskId`/`taskDir`) — and explicitly leaves `resolvedStoryFile` / `epicId` / `storyId`
**unwritten** (tasks have no parent epic). See `resolve-task-step.ts:100-103`.

So on a task run all three story-named fields are `undefined`, the guard always trips, and the
skip-matrix optimization (`computeReviewSkip`) never runs.

This step was **missed in the genericization** that updated its siblings. The other steps that
need the same identity read the neutral fallback:

| Step | Read |
|------|------|
| `skip-review-step.ts:36` | `storyId: state.workItemId ?? state.storyId ?? ''` |
| `review-story-step.ts:151` | `storyId: state.workItemId ?? state.storyId ?? ''` |
| `create-pr-step.ts:149` | `storyId: state.workItemId ?? state.storyId ?? ''` |
| **`review-skip-check-step.ts:38`** | **`const { resolvedStoryFile, epicId, storyId } = state;`** ← bare story fields |

The step's own code comment (lines 33-37) claims *"on a task run they hold the task doc path /
task id (see develop-task/state.ts: resolvedTaskFile ⇐ resolvedStoryFile)"* — but **no such
aliasing exists**. `resolve-task-step` never writes `resolvedStoryFile`, and `develop-task/state.ts`
defines `resolvedTaskFile` as a *separate* field (the `⇐` is a documentation mnemonic, not a
runtime alias). The comment is stale/incorrect and masks the bug.

## Steps to Reproduce

1. Run `developTaskWorkflow` against any task (e.g. `taskRef:"1"` on syntact-dogfood).
2. Watch the stream — `review-skip-check` emits `ok:false` with the "Phase 0 did not resolve"
   blocking issue, immediately after `create-branch` succeeds.

## Actual Behavior

- `review-skip-check` returns `ok:false` on every task run.
- `state.reviewSkip` is never set, so the FR5 skip matrix is **never evaluated for tasks** — a
  task that was already reviewed (review report present + appropriate status) is re-reviewed
  anyway, wasting an LLM review pass.
- A misleading `Phase 0 did not resolve` diagnostic is emitted into the stream/logs on every task
  run, polluting observability and falsely pointing at Phase 0.

(Non-fatal: the `.branch()` predicate `state.reviewSkip !== true` falls through to the safe
run-review arm, so the run still proceeds. The cost is wasted review compute + misleading logs,
not a HALT.)

## Expected Behavior

`review-skip-check` should evaluate the skip matrix on task runs using the generic work-item
identity, and never emit a false "Phase 0 did not resolve" when Phase 0 succeeded.

## Recommendation

Mirror the sibling steps' neutral read and drop the story-only `epicId` hard-requirement:

```ts
const resolvedFile = state.resolvedWorkItemFile ?? state.resolvedStoryFile;
const workItemId   = state.workItemId ?? state.storyId;
if (!resolvedFile || !workItemId) {
  return { ok: false, blockingIssues: ['review-skip-check: work-item file/id unset (Phase 0 did not resolve)'] };
}
const reviewSkip = computeReviewSkip({
  storyFileAbs: resolvedFile,
  storyDirAbs: path.dirname(resolvedFile),
  epicId: state.epicId ?? '',     // tasks have none; computeReviewSkip keys off the dir
  storyId: workItemId,
});
```

Then:
- Delete/repair the stale comment (lines 33-37) that claims a non-existent `resolvedStoryFile`
  aliasing.
- Add a **task-run** assertion to the develop-task full-spine harness: `review-skip-check`
  returns `ok:true` and the run takes the correct skip/run-review arm (it currently has no
  task-path coverage, which is why the gap shipped).

## Resolution

Fixed in `src/mastra/pipeline/steps/review-skip-check-step.ts`:

- The step now reads the generic work-item identity `resolvedWorkItemFile ?? resolvedStoryFile`
  and `workItemId ?? storyId`, and hard-requires only the file + id (not the story-only `epicId`).
  `epicId` is passed through as `state.epicId ?? ''` — exactly mirroring the already-genericized
  `resumeDetectorGateStep`, which reads `verifyArtifacts` the same way. On a task run the matrix now
  evaluates instead of false-negativing with `Phase 0 did not resolve`.
- The stale class-doc + inline comment claiming a non-existent `resolvedStoryFile ⇐ resolvedTaskFile`
  alias were rewritten to describe the actual generic-field read.
- Coverage: the develop-task full-spine harness happy-path test (which already drives a real task
  run) now asserts `state.reviewSkip === false` (proving the matrix was evaluated, not bailed) and
  `calls.review >= 1` (the correct run-review arm). Before the fix `reviewSkip` was left `undefined`.

**Out of scope (intentionally):** `computeReviewSkip`/`verifyArtifacts` still scans for
`story.{epic}.{story}.review.*` filenames, so the *skip* arm is not yet reachable for tasks (no
`task.{id}.review.*` match). This matches the accepted `resumeDetectorGateStep` behaviour and the
bug's own recommendation; genericizing the artifact regex is a separate change. The fix here removes
the false-negative diagnostic and makes the matrix evaluate on task runs, which is what was reported.

**Verification:** `tsc --noEmit` clean; `review-skip-check.spec.ts` (5/5) and the develop-task
full-spine harness (14/14) pass.
