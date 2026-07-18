---
id: story.11.4.plan
title: "Implementation Plan: Audit-trail report (committed file) + onError / onFinish"
type: plan
story-ref: story.11.4.audit-trail-report.md
---

# Implementation Plan: Audit-trail report (committed file) + onError / onFinish

> Requirements and acceptance criteria: [story.11.4.audit-trail-report.md](story.11.4.audit-trail-report.md)

## Overview

Introduce a deterministic, strip-types-safe implementation-report tool (pure helpers + a thin
`createTool` wrapper), route every existing ad-hoc report write through it, finalise the report on
**both** terminal paths (success in step code; failure via a composed lifecycle hook), gate completion
on a finalised report (R3-23), and commit the **finalised** report (FR11) while keeping the **partial**
report out of the create-pr commit (FR8 — already the default).

The single hardest design decision is **where finalisation runs**: the commit only happens on success,
but a finalised report must exist on a forced failure too. Resolution: finalise deterministically in the
success-path step code (so it can be asserted and committed), and finalise via the lifecycle hook only on
the failure/abort/halt path (where the run never reaches the commit stage). `finaliseReport` is idempotent
so the overlap is harmless.

## Task-by-Task Implementation Guide

### Task 1: The deterministic implementation-report tool

**Files to add:**
- `src/mastra/tools/develop-story/implementation-report.ts` — pure helpers, relative-import-free, injected I/O.
- `src/mastra/tools/develop-story/implementation-report.spec.ts` — `node:test` over the pure helpers.
- `src/mastra/tools/develop-story/implementation-report-tool.ts` — thin `createTool` wrapper (Studio visibility).

**Pattern to follow** — copy the module-shape constraints from `commit.ts:1-26` and `dev-record.ts:1-16`:
no `@mastra/core` import, local error class, injected `FileReader`/`FileWriter` (see `dev-record.ts`
`defaultFileReader`/`defaultFileWriter`) so the spec runs under `--experimental-strip-types`.

**Helper signatures (illustrative):**
```ts
export type FileReader = (file: string) => string;
export type FileWriter = (file: string, content: string) => void;

const PENDING = '⏳ Pending';

/** Picks the next free implementation-report number by scanning storyDirAbs (default 1). */
export function nextReportNumber(storyDirAbs: string, list?: (dir: string) => string[]): number;

export function bootstrapReport(args: {
  storyDirAbs: string; epicId: string; storyId: string; reportNumber?: number;
  startedAt: string; read?: FileReader; write?: FileWriter; exists?: (p: string) => boolean;
}): string; // returns reportPath; no-op if the file already exists

export function appendStageTransition(args: {
  reportPath: string; stage: string; decisions?: string[]; issues?: string[];
  progressNote?: string; read?: FileReader; write?: FileWriter;
}): void; // appends an entry; flips this stage's Pipeline-Progress row PENDING → ✅ (idempotent)

export function finaliseReport(args: {
  reportPath: string; finalStatus: 'Completed' | 'Accepted' | 'Failed' | 'Halted' | 'Aborted';
  finishedAt: string; read?: FileReader; write?: FileWriter;
}): void; // stamps Finished + Final Status, flips remaining PENDING rows; idempotent

/** R3-23 gate — pure, no I/O. Empty array = finalised. */
export function assertReportFinalised(reportText: string): string[];
```

**`assertReportFinalised` rules (the strip-types-safe core to unit-test hardest):**
- contains the placeholder `Finished: ⏳ Pending` (or no real ISO timestamp) → push `"report Finished timestamp is a placeholder"`.
- `Final Status` is not one of `Completed`/`Accepted` (or still `⏳ Pending`) → push `"report Final Status is not terminal"`.
- any `⏳ Pending` row remains in the `## Pipeline Progress` table → push `"report has N pending pipeline-progress rows"`.

**Report skeleton written by `bootstrapReport`:**
```markdown
# Implementation Report — story.{epic}.{story}

| Field | Value |
|-------|-------|
| Started | {startedAt} |
| Finished | ⏳ Pending |
| Final Status | ⏳ Pending |

## Pipeline Progress

| Stage | Status | Notes |
|-------|--------|-------|
| create-branch | ⏳ Pending | |
| review | ⏳ Pending | |
| develop | ⏳ Pending | |
| create-pr | ⏳ Pending | |
| qa | ⏳ Pending | |
| finalise | ⏳ Pending | |
| commit | ⏳ Pending | |

## Decisions

## Issues

## QA Cycle History
```

**Wrapper (`implementation-report-tool.ts`):** mirror `commit-push-tool.ts` — a `createTool({ id, description, inputSchema, outputSchema, execute })` that calls the helpers. Steps call the **helpers directly** (the v1.38.0 `Tool.execute` type needs a full `ToolExecutionContext` unavailable in step scope — same seam noted in `commit-step.ts:23-26`).

### Task 2: Route stage transitions through the tool

**Files to modify:**
- `steps/develop-loop-body-step.ts` — replace the inline bootstrap/append (lines ~137-160, ~319-340) with `bootstrapReport` (guarded by `existsSync`) + `appendStageTransition`. Keep the existing `reportPath` resolution (`path.join(storyDirAbs, 'story.{epic}.{story}.implementation.1.md')`) and the `setState({ ..., reportPath })` write.
- `steps/qa-loop-body-step.ts` — replace the private `appendToReport()` (lines ~82-90) with `appendStageTransition({ stage: 'qa', ... })`; map gate verdict + cycle count → a `## QA Cycle History` row.
- `steps/commit-step.ts`, `steps/finalise-step.ts`, `steps/create-pr-step.ts`, `steps/create-branch-step.ts`, `steps/review-story-step.ts`/`skip-review-step.ts` — at the existing `setState({ ..., currentStage })` sites, add an `appendStageTransition` alongside the state write (rides with, not instead of).

**Bootstrap-on-first-append:** make `bootstrapReport` a no-op when the file exists, and call it from the first `appendStageTransition` site so a run that HALTs before the develop loop still leaves a report (the existing code only bootstraps inside the develop loop — widen it).

### Task 3: Compose report-finalisation into the lifecycle hooks

**Files to modify:**
- `src/mastra/workspace/develop-story/cleanup.ts` — add `createReportFinalisationHooks({ rm?, logger? })` returning `{ onFinish, onError }`. Each handler mirrors `createCleanupHooks`' `handle()`: read `info.state.reportPath`, `info.status`, `info.state.terminalReason`; map outcome → final status (`success` → already finalised in step code, skip or no-op; `failed`/`bailed`+halt/absent → `Halted`/`Failed`; deny/abort → `Aborted`); call `finaliseReport` wrapped in try/catch that only `logger.warn`s (NFR8 — never crash teardown).
- `src/mastra/workflows/develop-story/develop-story-workflow.ts` — compose both factories at lines 47/80:
```ts
const cleanup = createCleanupHooks();
const report  = createReportFinalisationHooks();
const onFinish = async (r) => { await report.onFinish(r); await cleanup.onFinish(r); };
const onError  = async (e) => { await report.onError(e);  await cleanup.onError(e);  };
// ...
options: { onFinish, onError },
```
**Ordering is load-bearing:** report-finalisation runs **before** `cleanupRun` (which removes `workingDir` on a cleanup disposition). On success the report is already committed/pushed, so the local delete is harmless; on a preserve disposition cleanup is a no-op and the finalised report survives on disk (IV1).

### Task 4: Finalise + assert + commit on the success path

**Files to modify:**
- `steps/finalise-step.ts` (Stage 7) **or** the head of `steps/commit-step.ts` (Stage 8) — call `finaliseReport({ reportPath: state.reportPath, finalStatus: 'Completed', finishedAt: <iso> })` deterministically (prefer the head of `commitStep`, immediately after resolving `workingDir`, so the report is finalised right before the assertion+commit).
- `steps/commit-step.ts` — before `return { ok: true }`:
```ts
const issues = assertReportFinalised(readFileSync(reportAbs, 'utf8'));
if (issues.length) return { ok: false as const, blockingIssues: issues }; // R3-23 / IV2
await stageChanges({ workingDir });            // default pathspec excludes *.implementation.*.md (FR8 preserved)
await stageReport({ workingDir, reportPath });  // FR11 — explicitly add the finalised report
await commitAndPush({ workingDir, message, branch: storyBranch, credential });
```
- `src/mastra/tools/develop-story/commit.ts` — add a small helper:
```ts
/** Stage the finalised implementation report into the commit (FR11) — overrides the default exclude. */
export async function stageReport(args: { workingDir: string; reportPath: string; runGit?: GitRunner }) {
  const { workingDir, reportPath, runGit = defaultGitRunner } = args;
  await runGit(['add', '--', reportPath], workingDir);
}
```
Confirm `git diff --cached --name-only` includes the report before `commitAndPush`.

- `steps/create-pr-step.ts` — **verify only**: it must keep `stageChanges({ workingDir })` with the **default** pathspec and add **no** `stageReport` call (FR8 — partial report stays out of the PR-open commit).

### Task 5: Assert no per-iteration scratch (R3-28)

In `commit-step.ts`'s pre-completion block, add an assert-and-document no-op: under Mastra step-scoped
state there is no per-iteration `test-output` scratch file (the legacy skill's side file is replaced by
state). Document this explicitly in the Dev Agent Record; do not implement a deletion.

### Task 6 & 7: Harness verification + gates

- Forced-failure run → report finalised + preserved (IV1); successful run → finalised report in the final
  commit (FR11) and absent from the create-pr commit (FR8); synthetic unfinalised report blocked at commit
  (IV2).
- `npx tsc --noEmit` (IV3) · `npm test` (new spec) · `npm run build` · `weatherAgent` smoke (existing unaffected).

## Key Patterns and References

- **Strip-types-safe helper module:** `src/mastra/tools/develop-story/commit.ts:1-26` and `dev-record.ts:1-16` (injected I/O, local error class, no `@mastra/core`).
- **Tool wrapper over helpers:** `src/mastra/tools/develop-story/commit-push-tool.ts` (steps call helpers directly — `commit-step.ts:23-26`).
- **Lifecycle-hook factory + best-effort contract:** `cleanup.ts:113-138` (`createCleanupHooks` `handle()`), `cleanupRun` NFR8 try/catch (`cleanup.ts:62-78`).
- **Hook composition point:** `develop-story-workflow.ts:47, 75-81` (single `options: { onFinish, onError }`).
- **FR8 default exclusion:** `commit.ts:28-29, 79-87` (`DEFAULT_REPORT_PATHSPEC = '*.implementation.*.md'`).
- **Existing ad-hoc report writes to subsume:** `develop-loop-body-step.ts:319-340`, `qa-loop-body-step.ts:82-90`.
- **`reportPath` anchor:** `state.ts:104-110`.

## Testing Approach

- **Unit (`node --experimental-strip-types --test`)** — `implementation-report.spec.ts`:
  - `assertReportFinalised`: placeholder timestamp / non-terminal status / a `⏳ Pending` row each → non-empty; a fully finalised report → `[]`.
  - `finaliseReport` idempotency: two calls produce one Finished stamp, no double row flips.
  - `appendStageTransition` idempotency: re-appending the same stage does not duplicate the progress-row flip (resume safety).
  - `bootstrapReport`: no-op when file exists; writes skeleton when absent (assert via injected writer).
- **Harness (manual / `mastra api`)** — the two-path finalisation, FR8/FR11 commit-file-list checks, and the R3-23 completion gate (Task 6). The step/hook/workflow files are type-checked (`tsc --noEmit`), not unit-tested, because they import `@mastra/core`.
