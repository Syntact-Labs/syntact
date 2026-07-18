---
id: story.10.2.plan
title: "Implementation Plan: Conditional review-skip via .branch()"
type: plan
story-ref: story.10.2.review-skip-branch.md
---

# Implementation Plan: Conditional review-skip via `.branch()`

> Requirements and acceptance criteria: [story.10.2.review-skip-branch.md](story.10.2.review-skip-branch.md)

## Overview

Insert a `reviewSkipCheckStep` immediately before the review stage that evaluates the FR5 status × report-existence matrix and writes a `reviewSkip: boolean` to state. Then replace the plain `.then(reviewStoryStep)` in `develop-story-workflow.ts` with a `.branch()` keyed on that boolean — two mutually-exclusive predicates guaranteeing exactly one branch runs.

New files: `review-skip-check.ts` (pure helper), `review-skip-check.spec.ts` (5 scenarios), `review-skip-check-step.ts` (step wrapper), `skip-review-step.ts` (pass-through). One state field added (`reviewSkip`). One workflow chain line changed.

## Verify Before Starting

```bash
# Confirm Story 10.1 state fields exist (prerequisite)
grep -n "resolvedStoryFile\|epicId\|storyId" src/mastra/workflows/develop-story/state.ts

# Confirm reviewStoryStep exists (created by Story 10.1)
ls src/mastra/workflows/develop-story/steps/review-story-step.ts

# Confirm readStoryStatus export
grep -n "export function readStoryStatus" src/mastra/tools/develop-story/story-status.ts

# Confirm verifyArtifacts export
grep -n "export function verifyArtifacts" src/mastra/tools/develop-story/artifacts.ts

# Confirm .branch() API shape in installed @mastra/core
grep -n "branch" node_modules/@mastra/core/dist/workflows/index.d.ts | head -10
```

## Task-by-Task Implementation Guide

### Task 1: Extend `state.ts` additively

**File to modify:**
- `src/mastra/workflows/develop-story/state.ts`

**Exact change** — add after the `terminalReason` field (or after whatever is the last field Story 10.1 adds):

```ts
  reviewSkip: z
    .boolean()
    .optional()
    .describe(
      'Written by review-skip-check-step. true = skip the reviewStoryStep; false = run it. ' +
      'Derived from the FR5 matrix: (status is promoted) AND (review report exists).',
    ),
```

Run `tsc --noEmit` after saving.

---

### Task 2: Create `review-skip-check.ts` (pure helper)

**File to create:**
- `src/mastra/workflows/develop-story/steps/review-skip-check.ts`

```ts
import { readStoryStatus, type FileReader } from '../../../tools/develop-story/story-status';
import { verifyArtifacts, type DirReader } from '../../../tools/develop-story/artifacts';

const DEPRECATED_STATUS_MAP: Record<string, string> = {
  'Ready for QA': 'Ready for Review',
  'Completed': 'Accepted',
  'Ready for Done': 'Accepted',
  'ready-for-dev': 'ready-for-development',
};

export function normalizeStatus(raw: string | null): string | null {
  if (!raw) return null;
  return DEPRECATED_STATUS_MAP[raw] ?? raw;
}

export interface ReviewSkipCheckOpts {
  storyFileAbs: string;
  storyDirAbs: string;
  epicId: string;
  storyId: string;
  readFile?: FileReader;
  readDir?: DirReader;
}

export function computeReviewSkip(opts: ReviewSkipCheckOpts): boolean {
  const { storyFileAbs, storyDirAbs, epicId, storyId, readFile, readDir } = opts;

  const { status: rawStatus } = readStoryStatus({ storyFileAbs, readFile });
  const normalizedStatus = normalizeStatus(rawStatus);

  const isAlreadyPromoted =
    normalizedStatus === 'ready-for-development' || normalizedStatus === 'in-progress';

  if (!isAlreadyPromoted) return false;

  const report = verifyArtifacts({ storyDirAbs, epic: epicId, story: storyId, readDir });
  return report.review.exists;
}
```

**Key points**:
- No `@mastra/core` import anywhere — this file loads under `node --experimental-strip-types`
- `FileReader` and `DirReader` are re-exported types from the tool helpers; verify the type is exported from those modules before importing
- The short-circuit `if (!isAlreadyPromoted) return false` avoids the dir scan for Draft/Planned stories

---

### Task 3: Create `review-skip-check.spec.ts`

**File to create:**
- `src/mastra/workflows/develop-story/steps/review-skip-check.spec.ts`

```ts
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { computeReviewSkip, normalizeStatus } from './review-skip-check.ts';

// --- normalizeStatus ---
describe('normalizeStatus', () => {
  it('maps ready-for-dev to ready-for-development', () => {
    assert.equal(normalizeStatus('ready-for-dev'), 'ready-for-development');
  });
  it('returns unknown values unchanged', () => {
    assert.equal(normalizeStatus('Draft'), 'Draft');
  });
  it('returns null for null', () => {
    assert.equal(normalizeStatus(null), null);
  });
});

// --- computeReviewSkip ---
const DRAFT_FILE = '---\nstatus: Draft\n---\n## Status\nDraft\n';
const PROMOTED_FILE = '---\nstatus: ready-for-development\n---\n';
const IN_PROGRESS_FILE = '---\nstatus: in-progress\n---\n';
const PLANNED_FILE = '---\nstatus: Planned\n---\n';

const noReport: { readDir: () => string[] } = { readDir: () => [] };
const withReport: { readDir: () => string[] } = {
  readDir: () => ['story.10.2.review.1.test.md'],
};

const BASE_OPTS = { storyDirAbs: '/clone/story', epicId: '10', storyId: '2' };

describe('computeReviewSkip', () => {
  it('Scenario A — Draft + no report → false (run review)', () => {
    const result = computeReviewSkip({
      ...BASE_OPTS,
      storyFileAbs: '/clone/story/story.10.2.test.md',
      readFile: () => DRAFT_FILE,
      ...noReport,
    });
    assert.equal(result, false);
  });

  it('Scenario B — ready-for-development + report → true (skip)', () => {
    const result = computeReviewSkip({
      ...BASE_OPTS,
      storyFileAbs: '/clone/story/story.10.2.test.md',
      readFile: () => PROMOTED_FILE,
      ...withReport,
    });
    assert.equal(result, true);
  });

  it('Scenario C — in-progress + report → true (skip)', () => {
    const result = computeReviewSkip({
      ...BASE_OPTS,
      storyFileAbs: '/clone/story/story.10.2.test.md',
      readFile: () => IN_PROGRESS_FILE,
      ...withReport,
    });
    assert.equal(result, true);
  });

  it('Scenario D — ready-for-development + NO report → false (run review)', () => {
    const result = computeReviewSkip({
      ...BASE_OPTS,
      storyFileAbs: '/clone/story/story.10.2.test.md',
      readFile: () => PROMOTED_FILE,
      ...noReport,
    });
    assert.equal(result, false);
  });

  it('Scenario E — Planned + no report → false (run review; Planned treated like Draft)', () => {
    const result = computeReviewSkip({
      ...BASE_OPTS,
      storyFileAbs: '/clone/story/story.10.2.test.md',
      readFile: () => PLANNED_FILE,
      ...noReport,
    });
    assert.equal(result, false);
  });
});
```

**Note**: Verify the injectable `readFile`/`readDir` parameter signatures against the actual types in `story-status.ts` and `artifacts.ts` before finalizing the spec.

---

### Task 4: Create `review-skip-check-step.ts`

**File to create:**
- `src/mastra/workflows/develop-story/steps/review-skip-check-step.ts`

```ts
import { createStep } from '@mastra/core/workflows';
import path from 'node:path';
import { z } from 'zod';
import { computeReviewSkip } from './review-skip-check';

export const reviewSkipCheckStep = createStep({
  id: 'review-skip-check',
  description: 'Evaluates the FR5 status × review-report matrix and writes reviewSkip to state',
  inputSchema: z.object({
    resolvedStoryFile: z.string().describe('Absolute clone-rooted path to the story file (FR21)'),
    epicId: z.string().describe('Epic number as a string, e.g. "10"'),
    storyId: z.string().describe('Story number as a string, e.g. "2"'),
  }),
  outputSchema: z.object({
    reviewSkip: z.boolean().describe('true = skip reviewStoryStep; false = run it'),
  }),
  execute: async ({ inputData, setState }) => {
    const { resolvedStoryFile, epicId, storyId } = inputData;

    if (!resolvedStoryFile) {
      throw new Error(
        'review-skip-check-step: resolvedStoryFile missing from state — Story 10.1 resolveStoryStep must run first',
      );
    }

    const storyDirAbs = path.dirname(resolvedStoryFile);
    const reviewSkip = computeReviewSkip({ storyFileAbs: resolvedStoryFile, storyDirAbs, epicId, storyId });

    await setState({ reviewSkip });
    return { reviewSkip };
  },
});
```

**Verify**: check whether `setState` is a named param in the `execute` callback or accessed differently — inspect `createStep` type signature in `node_modules/@mastra/core/dist/workflows/index.d.ts` and mirror the pattern used in the Phase -1 steps (e.g. `bind-sandbox-step.ts`).

---

### Task 5: Create `skip-review-step.ts`

**File to create:**
- `src/mastra/workflows/develop-story/steps/skip-review-step.ts`

```ts
import { createStep } from '@mastra/core/workflows';
import { z } from 'zod';

export const skipReviewStep = createStep({
  id: 'skip-review',
  description: 'Pass-through step for the skip-review branch — story already promoted with a review report',
  inputSchema: z.object({}),
  outputSchema: z.object({
    skipped: z.boolean(),
  }),
  execute: async () => {
    return { skipped: true };
  },
});
```

This step intentionally has no side effects and no state writes.

---

### Task 6: Update `develop-story-workflow.ts`

**File to modify:**
- `src/mastra/workflows/develop-story/develop-story-workflow.ts`

**Before** (Story 10.1 chain excerpt):
```ts
  .then(createBranchStep)      // Stage 1
  .then(reviewStoryStep)       // Stage 2
  .then(developStep)           // Stage 3
```

**After** (Story 10.2 change):
```ts
  .then(createBranchStep)            // Stage 1
  .then(reviewSkipCheckStep)         // Stage 2a — evaluate skip matrix
  .branch([
    [(state) => state.reviewSkip === true,  skipReviewStep],   // skip path
    [(state) => state.reviewSkip === false, reviewStoryStep],  // run-review path
  ])
  .then(developStep)                 // Stage 3 (both branches converge here)
```

**Add imports** at the top:
```ts
import { reviewSkipCheckStep } from './steps/review-skip-check-step';
import { skipReviewStep } from './steps/skip-review-step';
```

**Critical check**: Verify that `.branch()` followed by `.then()` is valid in the `@mastra/core 1.38.0` workflow fluent API — check the type signature of the `.branch()` return value. If `.branch()` returns the same chainable workflow type, `.then(developStep)` chains on seamlessly.

---

## Key Patterns and References

**Pure helper / step-wrapper split**: mirrors `story-status.ts` / `story-status-tool.ts` and `branch.ts` / `branch-tool.ts` patterns. The helper holds all testable logic; the step wrapper holds only `createStep` boilerplate and `setState`.

**Injectable readers**: `readFile?: FileReader` and `readDir?: DirReader` — optional parameters that default to real `node:fs` calls. Pass fake implementations in specs. This is established throughout `src/mastra/tools/develop-story/`.

**`setState` call**: confirmed in Story 10.1 plan as the mechanism for writing to workflow state from a step's `execute`. Mirror the exact pattern from an existing Phase -1 step (e.g. `bind-sandbox-step.ts`) to get the call signature right.

## Testing Approach

**Unit spec** (`review-skip-check.spec.ts`):
- 5 scenarios covering all matrix cells reachable at this stage
- Uses inline strings as `readFile` return values (no filesystem)
- Uses inline arrays as `readDir` return values (no filesystem)
- All assertions use `node:assert/strict`

**Type-check only** (no spec):
- `review-skip-check-step.ts` — imports `@mastra/core/workflows`
- `skip-review-step.ts` — imports `@mastra/core/workflows`
- `develop-story-workflow.ts` — updated chain

**Manual fixture check** (IV1):
- Skip fixture: `status: ready-for-development` + `story.10.2.review.1.test.md` present → Studio path shows `skip-review`
- Run fixture: `status: Draft` + no artifact → Studio path shows `review-story`
