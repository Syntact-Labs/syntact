---
id: story.15.3.plan
title: "Implementation Plan: Task artifact naming + standalone tracker linkage"
type: plan
story-ref: story.15.3.task-artifact-naming-and-tracker-linkage.md
---

# Implementation Plan: Task artifact naming + standalone tracker linkage

> Requirements and acceptance criteria: [story.15.3.task-artifact-naming-and-tracker-linkage.md](story.15.3.task-artifact-naming-and-tracker-linkage.md)

## Overview

Two coupled threads, both pipeline-scoped and additive:

1. **E3 — report naming through the descriptor.** Reshape `ArtifactNaming.report` to a work-item-agnostic
   **stem**, define `taskArtifactNaming`, add a generic `reportBaseName` state field that `resolve-task-step`
   writes and the 7 report call sites read via a new optional `reportStem?` on `ensureReportForStory`. A task
   run then emits `task.{id}.implementation.{N}.md`; the story path is byte-equivalent (field absent).
2. **Standalone tracker linkage.** Generalize the `issueRef` source at the 3 tracker-hook call sites so a task
   signals/transitions/closes its own issue. Standalone issue *creation* stays in create-task (out of pipeline
   scope). No `TrackerAdapter` method added; transport untouched.

Sequencing: Task 1 (contract) → Task 2 (`taskArtifactNaming`) → Tasks 3-6 (report wiring) → Task 7 (issueRef)
→ Task 8 (specs) → Task 9 (gate). Tasks 1, 4, 7 are independent of 15.2; Task 6 edits the 15.2 resolve step.

## Task-by-Task Implementation Guide

### Task 1: Escalate `ArtifactNaming.report` to a work-item-agnostic stem

**Files to modify:**
- `src/mastra/pipeline/descriptor/work-item-descriptor.ts` — reshape the type (epic.14 finding, NFR7).
- `src/mastra/pipelines/develop-story/story-descriptor.ts` — return the stem.

**Exact changes (`work-item-descriptor.ts:28-34`):**
```ts
// BEFORE
export interface ArtifactNaming {
  report: (ids: { epicId: string; storyId: string }) => string;
}

// AFTER
/** Work-item identity for artifact naming — story (epic.story) or task (id). */
export type WorkItemReportIds =
  | { kind: 'story'; epicId: string; storyId: string }
  | { kind: 'task'; taskId: string };

export interface ArtifactNaming {
  /**
   * Report base STEM (NOT the full filename), e.g. story => 'story.10.1', task => 'task.8'.
   * The {N} run-number and the `.implementation.{N}.md` suffix are owned by
   * `ensureReportForStory`/`bootstrapReport` (tools/develop-story/implementation-report.ts) — the
   * descriptor abstracts only the stem. Currently consumed by the descriptor-supplied resolve step,
   * which writes the stem into `state.reportBaseName` (Story 15.3 / E3).
   */
  report: (ids: WorkItemReportIds) => string;
}
```

**`story-descriptor.ts:35-37`:**
```ts
// BEFORE
artifactNaming: {
  report: ({ epicId, storyId }) => `story.${epicId}.${storyId}.implementation.1.md`,
},
// AFTER (stem; behaviour-neutral — field is unconsumed on the story path)
artifactNaming: {
  report: ({ epicId, storyId }) => `story.${epicId}.${storyId}`,
},
```
Note: `storyArtifactNaming.report`'s `ids` arg now matches the `{ kind:'story'; epicId; storyId }` member; if
TS narrowing complains, type the literal as `WorkItemReportIds` or destructure after a `kind` check. Keep it a
plain `({ epicId, storyId }) =>` if the union member is structurally assignable.

### Task 2: `taskArtifactNaming` value

**Files to create:**
- `src/mastra/pipelines/develop-task/task-artifact-naming.ts`

```ts
import type { ArtifactNaming } from '../../pipeline/descriptor/work-item-descriptor';

/**
 * `taskArtifactNaming` — the `ArtifactNaming` slice of the (Story 15.4) `taskDescriptor`. Supplies the
 * implementation-report STEM only: `task.{id}` → `ensureReportForStory` appends `.implementation.{N}.md`
 * to produce `task.{id}.implementation.{N}.md` co-located in the task directory (FR3).
 *
 * NOT here:
 *  - the gate pattern `task.{id}.gate.*.yml` — supplied via Story 15.4's agent fragments
 *    (`AgentArtifactNaming.gateFilePattern`), not `descriptor.artifactNaming`.
 *  - `qa` / `bug` / `dod` / `review` `task.{id}.*` paths — permitted by the generic, already
 *    work-item-agnostic `pipeline/tools/workspace-path-guard.ts` (task.2 regression, CR4); no guard edit.
 *
 * [Source: develop-task skill step-0 §682 (task.{id}.implementation.{N}.md); step-7 §230 (task.{id}.dod)]
 */
export const taskArtifactNaming: ArtifactNaming = {
  report: ({ taskId }) => `task.${taskId}`,
};
```
The `report` callback receives `WorkItemReportIds`; narrow on `kind: 'task'` or destructure `taskId` from the
task member. If the union forces a `kind` check, write:
`report: (ids) => (ids.kind === 'task' ? \`task.${ids.taskId}\` : \`task.\`)` — but prefer a clean
task-only signature if the assembly site in 15.4 passes the task member directly.

### Task 3: generic `reportBaseName` state field

**Files to modify:**
- `src/mastra/pipeline/state/work-item-extension.ts` — add the field next to 15.2's `workItemBranch`.

```ts
reportBaseName: z
  .string()
  .optional()
  .describe(
    'Work-item report stem (e.g. "task.8"), written by a descriptor-supplied resolve step and read by ' +
      'the report-creation call sites as ensureReportForStory({ reportStem }). Absent ⇒ story.{epic}.{story} ' +
      'fallback (develop-story byte-equivalent). Additive; base pipelineStateSchema untouched (CR2, E3).',
  ),
```
After this, re-run **15.2's `state.spec.ts` four-field-delta canary** — `reportBaseName` rides the composed
base (appears on both `workItemPipelineStateSchema` and `developTaskStateSchema`), so the task-identity delta
is unchanged. If that spec pins an exact composed field count, bump it in lockstep.

### Task 4: generalize `ensureReportForStory`/`bootstrapReport` with `reportStem?`

**Files to modify:**
- `src/mastra/tools/develop-story/implementation-report.ts` (`ensureReportForStory` ~149-167, `bootstrapReport`
  ~110-140, `reportSkeleton` ~? title line).

**Exact changes:**
- Add `reportStem?: string` to both arg objects.
- In `bootstrapReport`, compute the base name:
  ```ts
  const stem = reportStem ?? `story.${epicId}.${storyId}`;
  const reportPath = joinPath(storyDirAbs, `${stem}.implementation.${reportNumber}.md`);
  ```
- In `reportSkeleton`, title line `# Implementation Report — ${stem}` (pass the stem in, or compute identically).
- `nextReportNumber` regex `/\.implementation\.(\d+)\.md$/` is name-suffix-based ⇒ **unchanged** (works for
  both `story.…` and `task.…`). existsSync resume reuse + `existingReportPath` `{N}` extraction unchanged.
- `ensureReportForStory` threads `reportStem` straight into `bootstrapReport`.

Byte-equivalence: when `reportStem` is `undefined` every derived string is identical to today's.

### Task 5: pass `reportStem` from the 7 report call sites

**Files to modify (one uniform additive arg each):**
- `src/mastra/pipeline/steps/review-story-step.ts:126`
- `src/mastra/pipeline/steps/skip-review-step.ts:29`
- `src/mastra/pipeline/steps/create-branch-step.ts:100`
- `src/mastra/pipeline/steps/create-pr-step.ts:103`
- `src/mastra/pipeline/steps/commit-step.ts:87`
- `src/mastra/pipeline/steps/finalise-step.ts:161`
- `src/mastra/pipeline/loops/develop-loop-body-step.ts:426`

(Line numbers verified 2026-06-17; prefer grepping `ensureReportForStory` over exact lines.)

Each call already passes `epicId: state.epicId ?? ''`, `storyId: state.storyId ?? ''`. Add:
```ts
reportStem: state.reportBaseName,
```
No other change. These steps declare `workItemPipelineStateSchema`, which now carries `reportBaseName` (read
is type-safe). No task concept enters the generic layer — `reportBaseName` is a generic string.

### Task 6: `resolve-task-step` writes `reportBaseName`

**Files to modify:**
- `src/mastra/pipelines/develop-task/resolve-task-step.ts` (created in Story 15.2).

On the success `setState` (the one that writes `resolvedTaskFile`/`taskId`/`taskDir`/`taskBranch`/`workItemBranch`
in 15.2 Task 3), add:
```ts
reportBaseName: taskArtifactNaming.report({ kind: 'task', taskId }),
```
Import `taskArtifactNaming` from `./task-artifact-naming`. This is the single place the descriptor's naming
authority is consumed — keeping the generic `pipeline/` layer descriptor-free. If 15.2 is unmerged, this is a
+1-key edit to its success branch, not a re-author.

### Task 7: generalize the tracker `issueRef` source

**Files to modify (line numbers verified 2026-06-17):**
- `src/mastra/pipeline/steps/create-branch-step.ts:95` (`signalStartHook`)
- `src/mastra/pipeline/steps/commit-step.ts:139` (`closeIssueHook`)
- `src/mastra/pipeline/steps/finalise-step.ts:100-101` (`postIssueCommentHook` — NOT `transitionStatus`; finalise-step performs no status transition)

```ts
// BEFORE (create-branch-step.ts:95)
await signalStartHook(adapter, undefined, { issueRef: state.storyId ?? resultBranch });
// AFTER
await signalStartHook(adapter, undefined, {
  issueRef: state.storyId ?? state.workItemBranch ?? resultBranch,
});
```
Per-site existing reads and fixes:
- **create-branch-step:95** — `state.storyId ?? resultBranch` → `state.storyId ?? state.workItemBranch ?? resultBranch`.
- **commit-step:139** — `state.storyId ?? storyBranch` → `state.storyId ?? state.workItemBranch ?? storyBranch`.
- **finalise-step:100-101** — the only `issueRef`-bearing hook is `postIssueCommentHook`, read through the
  `narrowed` alias (`narrowed = state as WorkItemPipelineState`, finalise-step:76): `narrowed.storyId ?? ''`
  → `narrowed.storyId ?? narrowed.workItemBranch ?? ''`. `narrowed` is the composed `WorkItemPipelineState`,
  so `workItemBranch` is type-visible.

Story path byte-equivalent (`storyId` present ⇒ unchanged); for a task `storyId` is undefined ⇒ `workItemBranch`
(`feature/task.{id}.{name}`, written by 15.2's resolve step). (At create-branch/commit the existing fallback
already resolves to the task branch for a task — 15.2 dual-writes `storyBranch`/`workItemBranch` in create-branch —
so the explicit `workItemBranch` term mainly makes intent uniform; finalise's `''` fallback is where it matters.)

**Do NOT read `state.taskId`** — it is on the extended `developTaskStateSchema` only, NOT on the composed
`workItemPipelineStateSchema` these generic steps declare; reading it is a layering/setState-strip violation
(the precise reason 15.2 added the generic `workItemBranch`). `storyId` is on the composed base
(`work-item-extension.ts:35-36`), `workItemBranch` is added there by 15.2 (`:50-58`) — both visible to generic steps.

**Do NOT:** add any issue-creation or sub-issue-linkage method to `TrackerAdapter`; add any new descriptor
tracker field. Finding 2 — those are out of pipeline scope (create-task owns them).

### Task 8: co-located specs

**Files to create / modify:**
- `src/mastra/pipelines/develop-task/task-artifact-naming.spec.ts` (new):
  ```ts
  import { test } from 'node:test';
  import assert from 'node:assert/strict';
  import { taskArtifactNaming } from './task-artifact-naming';
  test('taskArtifactNaming.report returns the task stem', () => {
    assert.equal(taskArtifactNaming.report({ kind: 'task', taskId: '8' }), 'task.8');
  });
  ```
- `src/mastra/tools/develop-story/implementation-report.spec.ts` (extend): add `reportStem` cases —
  present ⇒ `task.8.implementation.1.md` skeleton + title; `{N}` increment when a prior `task.8.implementation.1.md`
  exists (in-memory `list`); existsSync resume returns the same path; absent ⇒ unchanged `story.{e}.{s}.…`.
  Reuse the existing in-memory `write`/`exists`/`list` injection. Existing cases stay byte-identical.

Do **NOT** import `create-branch-step`/`commit-step`/`finalise-step`/`resolve-task-step` from a strip-types
spec (`@mastra/core` fails to load — project memory). They are typecheck + develop-story-spec verified.

### Task 9: verification gate

```bash
npm test           # full suite green: 8 pipeline/tracker/*.spec.ts, implementation-report.spec.ts,
                   # develop-story-workflow.spec.ts, pipeline-state.spec.ts, 15.2 state.spec.ts canary
npm run typecheck  # clean
git diff --stat    # only the files listed in story §File Locations
```
Record the E3 escalation (report reshape + `reportBaseName` + `reportStem?` + generic `issueRef`) as an
epic.14 finding in the implementation report.

## Key Patterns and References

- **15.2's `workItemBranch` seam is the template** for both `reportBaseName` and the generic `issueRef`:
  generic optional field on `workItemStateExtensionSchema`, written by the task resolve step, read by generic
  steps as `<generic> ?? <story fallback>`. Story path byte-equivalent. [Source: story.15.2 AC2]
- **`report` is unconsumed today** ⇒ reshaping its signature/return is free (no develop-story behaviour
  change). [Source: create-develop-pipeline.ts:56-57]
- **Report `{N}`/resume/idempotency stays in the tool**, not the descriptor — `report` is stem-only.
  [Source: implementation-report.ts:149-167]
- **Tracker transport reuse (CR4)** — only the `issueRef` *argument* at the hook call sites changes; the
  adapter and its 8 specs are untouched. [Source: tracker-adapter.ts:48-129; tracker-hooks.ts]
- **`workspace-path-guard` already permits `task.{id}.*`** (work-item-agnostic, task.2 accepted) ⇒ no
  qa/bug/dod/review naming work in this story. [Source: pipeline/tools/workspace-path-guard.ts; epic E3 note]

## Testing Approach

- **Unit (strip-types):** `task-artifact-naming.spec.ts` + extended `implementation-report.spec.ts` — pure,
  zod/`node:`-only, in-memory FS injection. These carry AC5's required cases.
- **Type/regression:** `npm run typecheck` (reshaped `ArtifactNaming.report`, optional state field,
  `reportStem?`/generic-`issueRef` reads compose with `createWorkflow`/factory typing) + the full suite
  (`develop-story-workflow.spec.ts` proves the story path byte-equivalent; the 8 tracker specs prove transport
  untouched; 15.2's `state.spec.ts` canary proves the composed-schema delta unchanged).
- **No integration harness** in this story — runtime end-to-end is Story 15.5's dogfood.
