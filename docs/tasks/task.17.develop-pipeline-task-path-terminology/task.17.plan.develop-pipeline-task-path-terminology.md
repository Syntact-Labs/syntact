---
id: task.17.plan
title: "Implementation Plan: Reduce story-centric terminology on the task path"
type: plan
task-ref: task.17.develop-pipeline-task-path-terminology.md
---

# Implementation Plan: Reduce story-centric terminology on the task path

> Requirements and success criteria: [task.17.develop-pipeline-task-path-terminology.md](task.17.develop-pipeline-task-path-terminology.md)

## Overview

A safe, byte-equivalent clarity pass over the generic `pipeline/` layer: comments + local-identifier
renames so the shared steps read as work-item-generic, while explicitly **deferring** any rename of the
durable `resolvedStoryFile` state field (which would break develop-story byte-equivalence and the
persisted-state shape).

## Phase-by-Phase Implementation Guide

### Phase 1: Audit & decide

**No file edits — produce the inventory and the decision.**

Commands:
```bash
grep -rn "resolvedStoryFile\|storyBranch\|storyDir\|storyId" src/mastra/pipeline --include="*.ts" | grep -v spec
```
For each hit, classify:
- **Tier A (safe):** a comment, a local `const`/`let`, a display label, or prose.
- **Tier B (durable):** the `resolvedStoryFile` field in `state/work-item-extension.ts` and any schema
  field read across resume — DO NOT rename by default.

Record in the implementation report: the Tier-A list, and a go/no-go on the Tier-B rename. Default
recommendation: **defer Tier B** unless a state-migration + byte-equivalence re-baseline is explicitly
approved (it would invalidate the Epic-14/15 `??`-fallback byte-equivalence guard, CR1/CR2).

### Phase 2: Tier A clarity pass

**Files to modify (comments + local identifiers only):** the generic step modules that read the
work-item path/branch — `detect-lite-mode-step.ts`, `create-pr-step.ts`, `finalise-step.ts`,
`commit-step.ts`, `qa-loop-body-step.ts`, `develop-loop-body-step.ts`, `resolve-story.ts`,
`review-skip-check-step.ts`, `review-story-step.ts`, `create-branch-step.ts`, `resume-detector-gate-step.ts`.

**Pattern:** at each read site, add a short comment, e.g.:
```ts
// `resolvedStoryFile` is the GENERIC work-item doc path — on a task run it holds the task doc
// (see develop-task/state.ts: resolvedTaskFile ⇐ resolvedStoryFile). Field name kept for state
// byte-equivalence (CR1); read it as "resolved work-item file".
const workItemFileAbs = state.resolvedStoryFile;
```
- Where a function introduces a NEW local from the field, name the local neutrally (`workItemFileAbs`)
  — the state field reference stays `state.resolvedStoryFile`.
- Do NOT touch the Zod schema field names in `state/work-item-extension.ts`.

### Phase 3: Verify

```bash
npm test
npx tsc --noEmit
git diff -- src/mastra/pipeline/state/work-item-extension.ts   # MUST be empty (no field rename)
```
Confirm no spec referenced a renamed local, and the state schema file is unchanged.

## Key Patterns and References

- Durable state field: `src/mastra/pipeline/state/work-item-extension.ts:31` (`resolvedStoryFile`).
- Task aliasing already documented: `src/mastra/pipelines/develop-task/state.ts:16,29`
  (`resolvedTaskFile ⇐ resolvedStoryFile`, `taskBranch ⇐ storyBranch`).
- Byte-equivalence invariant: `create-develop-pipeline.ts` `??`-fallback JSDoc (CR1/CR2).
- This cleanup directly de-risks the class of bug fixed in task 14.

## Testing Approach

- `npm test` + `tsc --noEmit` are the guard — Tier A is zero-behaviour-change by construction.
- Explicit check that `work-item-extension.ts` has no diff (no durable rename slipped in).
- No new tests in default scope.
