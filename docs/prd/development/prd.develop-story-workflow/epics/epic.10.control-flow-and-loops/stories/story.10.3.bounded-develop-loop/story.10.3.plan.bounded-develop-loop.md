---
id: story.10.3.plan
title: "Implementation Plan: Bounded develop loop (.dountil, MAX_ITER=5) + stall detection"
type: plan
story-ref: story.10.3.bounded-develop-loop.md
---

# Implementation Plan: Bounded develop loop (`.dountil`, MAX_ITER=5) + stall detection

> Requirements and acceptance criteria: [story.10.3.bounded-develop-loop.md](story.10.3.bounded-develop-loop.md)

## Overview

Replace the single-shot `developStep` call in the linear spine with a `.dountil(developLoopBodyStep, exitCondition)` construct. The loop body encapsulates one full develop iteration including the inner three-strikes test-failure escalation. The pure `develop-loop-check.ts` module holds the exit predicate so it can be spec-tested under the strip-types runner.

## Task-by-Task Implementation Guide

### Task 1: Extend `state.ts` with develop-loop fields

**File to modify:**
- `src/mastra/workflows/develop-story/state.ts`

**Exact changes — append inside the `z.object({...})` body (after the last existing field):**

```ts
  // --- Story 10.3: develop-loop progress tracking ---
  developIterCount: z.number().int().default(0)
    .describe('Outer develop-loop iteration counter; 0 = not yet started.'),
  lastCompleted: z.number().int().optional()
    .describe('Checkbox completed count after the previous iteration (R3-13 stall detection).'),
  lastCommitHash: z.string().nullable().optional()
    .describe('Most recent story-branch commit SHA after the previous iteration (R3-13); null = no commits yet.'),
  developStatus: z.string().optional()
    .describe('Verbatim story status written by developAgent after each iteration.'),
  developHalted: z.boolean().optional()
    .describe('true when the loop is terminated by cap / stall / three-strikes / unexpected status.'),
  reportPath: z.string().optional()
    .describe('Absolute clone-rooted path to the implementation report; initialized on first iteration.'),
```

Verify: `tsc --noEmit` must pass cleanly after the edit (no `{}` key collisions with existing fields).

---

### Task 2: Create `develop-loop-check.ts`

**File to create:**
- `src/mastra/workflows/develop-story/steps/develop-loop-check.ts`

**Full content:**

```ts
// `.ts` extension REQUIRED: this helper is runtime-loaded by its spec under
// `node --experimental-strip-types` (resolver does not add extensions). `normalizeStatus`
// is a pure export added to story-status.ts by Task 2a (Story 10.2 did NOT export it).
import { normalizeStatus } from '../../../tools/develop-story/story-status.ts';

export const MAX_ITER = 5;

/**
 * Pure exit predicate for the .dountil develop loop.
 * Returns true (exit) when the loop has reached a terminal state;
 * false when the loop should continue.
 *
 * Called as the exitCondition in:
 *   .dountil(developLoopBodyStep, (state) => shouldExitDevelopLoop(state))
 *
 * MUST remain side-effect-free — no state writes, no I/O.
 */
export function shouldExitDevelopLoop(state: {
  developStatus?: string;
  developHalted?: boolean;
}): boolean {
  const normalized = normalizeStatus(state.developStatus ?? null);
  if (normalized === 'ready-for-review' || normalized === 'accepted') return true;
  if (state.developHalted === true) return true;
  return false;
}
```

Notes:
- `normalizeStatus` is exported from `./review-skip-check` (Story 10.2 prerequisite). Verify it is exported before implementing this story.
- This file imports ONLY from `./review-skip-check` (pure) — safe under strip-types runner.

---

### Task 3: Create `develop-loop-check.spec.ts`

**File to create:**
- `src/mastra/workflows/develop-story/steps/develop-loop-check.spec.ts`

**Spec structure (Node built-in test runner pattern):**

```ts
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { shouldExitDevelopLoop, MAX_ITER } from './develop-loop-check.ts'; // .ts required under strip-types

describe('shouldExitDevelopLoop', () => {
  it('A: exits on ready-for-review (kebab)', () => {
    assert.equal(shouldExitDevelopLoop({ developStatus: 'ready-for-review' }), true);
  });
  it('B: exits on accepted (kebab)', () => {
    assert.equal(shouldExitDevelopLoop({ developStatus: 'accepted' }), true);
  });
  it('C: exits on Ready for Review (Title Case — normalized)', () => {
    assert.equal(shouldExitDevelopLoop({ developStatus: 'Ready for Review' }), true);
  });
  it('D: continues when in-progress and not halted', () => {
    assert.equal(shouldExitDevelopLoop({ developStatus: 'in-progress', developHalted: false }), false);
  });
  it('E: exits when developHalted=true regardless of status', () => {
    assert.equal(shouldExitDevelopLoop({ developStatus: 'in-progress', developHalted: true }), true);
  });
  it('F: continues when both fields are undefined (initial state)', () => {
    assert.equal(shouldExitDevelopLoop({}), false);
  });
  it('G: MAX_ITER is 5', () => {
    assert.equal(MAX_ITER, 5);
  });
});
```

---

### Task 4: Create `develop-loop-body-step.ts`

**File to create:**
- `src/mastra/workflows/develop-story/steps/develop-loop-body-step.ts`

**Imports:**

```ts
import path from 'node:path';
import { readFileSync, writeFileSync, appendFileSync, existsSync } from 'node:fs';
import { createStep } from '@mastra/core/workflows';
import { z } from 'zod';
import { developAgent, developOutputSchema } from '../../../agents/develop-story/develop-agent';
import { surfaceMapAgent, surfaceMapOutputSchema } from '../../../agents/develop-story/surface-map-agent';
import { loopAuditAgent, loopAuditOutputSchema } from '../../../agents/develop-story/loop-audit-agent';
import { testTriageAgent, testTriageOutputSchema } from '../../../agents/develop-story/test-triage-agent';
import { repoRoot } from '../../../tools/develop-story/repo-root';
import { runTestsTool } from '../../../tools/develop-story/run-tests-tool';
import { normalizeStatus } from '../../../tools/develop-story/story-status'; // no extension: this file is typecheck-only (imports @mastra/core)
import { shouldExitDevelopLoop, MAX_ITER } from './develop-loop-check';
```

> **Note (Task 2a prerequisite):** before `develop-loop-check.ts` will compile, add a pure
> `export function normalizeStatus(raw: string | null): string | null` to
> `src/mastra/tools/develop-story/story-status.ts` that returns the existing private
> `canonicalize(raw)` (Story 10.2 did NOT export one).

**inputSchema / outputSchema:**

```ts
const inputSchema = z.object({
  resolvedStoryFile: z.string(),
  epicId: z.string(),
  storyId: z.string(),
  pipelineMode: z.enum(['lite', 'standard']).default('standard'),
  developIterCount: z.number().int().default(0),
  lastCompleted: z.number().int().optional(),
  lastCommitHash: z.string().nullable().optional(),
  reportPath: z.string().optional(),
});

const outputSchema = z.object({
  developIterCount: z.number().int(),
  developStatus: z.string(),
  lastCompleted: z.number().int(),
  lastCommitHash: z.string().nullable(),
  developHalted: z.boolean(),
  reportPath: z.string(),
});
```

**execute pseudocode (translate faithfully to TypeScript):**

```
async execute({ inputData, requestContext, setState }) {
  const iterNum = inputData.developIterCount + 1;
  setState({ developIterCount: iterNum });

  // Step 2 — cap check BEFORE running agent
  if (iterNum > MAX_ITER) {
    setState({ developHalted: true, terminalReason: 'halt' });
    await appendToReport(inputData.reportPath, iterNum, 'cap-breach', 'none', 0, 0, null);
    return { developIterCount: iterNum, developStatus: inputData.developStatus ?? '', lastCompleted: inputData.lastCompleted ?? 0, lastCommitHash: inputData.lastCommitHash ?? null, developHalted: true, reportPath: inputData.reportPath ?? '' };
  }

  // Step 3 — context assembly
  let developPrompt: string;
  if (iterNum === 1) {
    const workingDir = repoRoot(requestContext);
    // Run surfaceMapAgent
    const dirListing = readdirSync(workingDir, { recursive: true, withFileTypes: false }).join('\n'); // simplified — adjust to string list
    const storyText = readFileSync(inputData.resolvedStoryFile, 'utf8');
    const acSection = extractAcSection(storyText); // extract ## Acceptance Criteria block
    const surfaceResult = await surfaceMapAgent.generate(
      `Directory listing:\n${dirListing}\n\nAcceptance Criteria:\n${acSection}`,
      { requestContext, structuredOutput: { schema: surfaceMapOutputSchema, jsonPromptInjection: true } }
    );
    const surfaceMap = surfaceResult.object; // SurfaceMapOutput

    // Plan freshness — import planFreshnessTool or comparePlanFreshness directly
    const storyDirAbs = path.dirname(inputData.resolvedStoryFile);
    const { planFile, isStale } = comparePlanFreshness({ storyDirAbs, storyFileAbs: inputData.resolvedStoryFile, epic: inputData.epicId, story: inputData.storyId });
    let resolvedPlanContents = '';
    if (isStale) {
      // Re-run surface map once (R3-22) — re-use existing result for simplicity; log warning if still stale
      log('warn', 'plan file is stale — proceeding with latest plan (R3-22)');
    }
    if (planFile) {
      resolvedPlanContents = readFileSync(path.join(storyDirAbs, planFile), 'utf8');
    }

    // Always-load context (FR20)
    const alwaysLoad = resolveAlwaysLoad({ cloneRoot: workingDir });
    const alwaysLoadText = alwaysLoad.files.map(f => `### ${f.path}\n${f.contents}`).join('\n\n');

    developPrompt = [
      `Story file: ${inputData.resolvedStoryFile}`,
      `## Surface Map\n${surfaceMap.files.map(f => `${f.path}: ${f.relevance}`).join('\n')}`,
      planFile ? `## Plan File (${planFile})\n${resolvedPlanContents}` : '',
      `## Always-Load Context\n${alwaysLoadText}`,
    ].filter(Boolean).join('\n\n');
  } else {
    // Resume context: story path + prior iteration progress
    developPrompt = [
      `Story file: ${inputData.resolvedStoryFile}`,
      `## Resume Context`,
      `Prior iteration: ${inputData.lastCompleted ?? 0} tasks completed; last commit: ${inputData.lastCommitHash ?? 'none'}`,
    ].join('\n\n');
  }

  // Step 4 — inner three-strikes loop
  let strikeCount = 0;
  let developOut = null;
  let lastTriageNextFile: string | null = null;

  while (strikeCount < 3) {
    const prompt = strikeCount === 0 ? developPrompt
      : `${developPrompt}\n\n## Test-Failure Triage\nRe-examine approach. Focus file: ${lastTriageNextFile ?? 'see triage output'}`;
    const result = await developAgent.generate(prompt, {
      requestContext,
      structuredOutput: { schema: developOutputSchema, jsonPromptInjection: true },
    });
    developOut = result.object;

    if (developOut.blocker.halted) {
      setState({ developHalted: true, terminalReason: 'halt' });
      break;
    }
    if (developOut.testStatus !== 'fail') break; // pass or none — proceed

    // Test failure: re-run tests via the sandbox tool to capture raw stdout/stderr (developAgent
    // surfaces only testStatus). runTestsTool routes through runRepoCommand → NFR9-compliant.
    const testRun = await runTestsTool.execute(
      { /* repo-relative test invocation; cwd resolved via requestContext */ },
      { requestContext }
    );
    const rawOutput = testRun.rawOutput; // concatenated stdout + stderr

    // Triage: the agent's INPUT is the test runner output itself.
    const triageResult = await testTriageAgent.generate(
      rawOutput,
      { requestContext, structuredOutput: { schema: testTriageOutputSchema, jsonPromptInjection: true } }
    );
    const triage = triageResult.object;
    lastTriageNextFile = triage.next_file;
    strikeCount++;

    if (strikeCount >= 3) {
      setState({ developHalted: true, terminalReason: 'halt' });
      break;
    }
  }

  // Step 5 — stall detection via loopAuditAgent
  const storyText = readFileSync(inputData.resolvedStoryFile, 'utf8');
  let auditCompleted = 0;
  let auditTotal = 0;
  let auditLastCommitHash: string | null = null;
  let auditStatus: 'progressing' | 'stalled' | 'complete' = 'progressing';

  // Git log: read-only git command run from step code (not sandbox-required — purely reading history).
  // Use execSync from node:child_process directly; workingDir is the clone root (FR21).
  const gitLog = (() => {
    try {
      const { execSync } = await import('node:child_process'); // top-level import preferred
      return execSync('git log --oneline -15', { cwd: workingDir, encoding: 'utf8' }).trim();
    } catch { return '(git log unavailable)'; }
  })();

  const prevHashCtx = inputData.lastCommitHash ? `previous hash: ${inputData.lastCommitHash}` : '';
  const prevComplCtx = inputData.lastCompleted != null ? `previous completed: ${inputData.lastCompleted}` : '';
  const auditPrompt = `${storyText}\n\nGit log (story branch, recent first):\n${gitLog}\n${prevHashCtx}\n${prevComplCtx}`;

  try {
    const auditResult = await loopAuditAgent.generate(auditPrompt, {
      requestContext,
      structuredOutput: { schema: loopAuditOutputSchema, jsonPromptInjection: true },
    });
    if (!auditResult.object && iterNum === 1) {
      // Initial fallback: deterministic inline counting
      const lines = storyText.split('\n');
      auditCompleted = lines.filter(l => /^\s*-\s+\[x\]/i.test(l)).length;
      // lastCommitHash: read from git log via requestContext (not available without tool — use null for initial)
    } else if (!auditResult.object && iterNum > 1) {
      setState({ developHalted: true, terminalReason: 'halt' });
    } else {
      auditCompleted = auditResult.object.completed;
      auditTotal = auditResult.object.total;
      auditLastCommitHash = auditResult.object.lastCommitHash;
      auditStatus = auditResult.object.status;
    }
  } catch (e) {
    if (iterNum > 1) {
      setState({ developHalted: true, terminalReason: 'halt' });
    }
  }

  // Stall check (skip on iteration 1 — no prior snapshot)
  if (iterNum > 1 && !inputData.developHalted) {
    const noNewCheckboxes = auditCompleted <= (inputData.lastCompleted ?? -1);
    const noNewCommit = auditLastCommitHash === (inputData.lastCommitHash ?? null);
    if (noNewCheckboxes && noNewCommit) {
      setState({ developHalted: true, terminalReason: 'halt' });
    }
  }

  // Step 6 — status audit (R3-1)
  const rawStatus = developOut?.storyStatusWritten ?? '';
  // Use normalizeStatus (from story-status.ts) — NOT `.toLowerCase().trim()`, which leaves internal
  // spaces so 'Ready for Review' → 'ready for review' would never match and would falsely HALT.
  const normalizedForAudit = normalizeStatus(rawStatus); // 'Ready for Review' → 'ready-for-review'
  if (normalizedForAudit && !['in-progress', 'ready-for-review', 'accepted'].includes(normalizedForAudit) && !inputData.developHalted) {
    setState({ developHalted: true, terminalReason: 'halt' });
    log('warn', `develop-loop: unexpected status '${rawStatus}' — halting (R3-1)`);
  }

  // Step 7 — implementation report (R3-25 minimal bootstrap)
  const storyDirAbsFinal = path.dirname(inputData.resolvedStoryFile);
  let resolvedReportPath = inputData.reportPath;
  if (!resolvedReportPath) {
    resolvedReportPath = path.join(storyDirAbsFinal, `story.${inputData.epicId}.${inputData.storyId}.implementation.1.md`);
    writeFileSync(resolvedReportPath, `# Implementation Report\nstory.${inputData.epicId}.${inputData.storyId}\n\n`);
    setState({ reportPath: resolvedReportPath });
  }
  // auditTotal: captured from loopAuditAgent output (audit.total), or fallback inline count
  appendFileSync(
    resolvedReportPath,
    `## Develop iteration ${iterNum}\nStatus: ${rawStatus} | Progress: ${auditCompleted}/${auditTotal} | Commit: ${auditLastCommitHash ?? 'none'}\n\n`
  );

  // Step 8 — write stall-detection snapshot
  setState({
    lastCompleted: auditCompleted,
    lastCommitHash: auditLastCommitHash,
    developStatus: rawStatus,
  });

  return {
    developIterCount: iterNum,
    developStatus: rawStatus,
    lastCompleted: auditCompleted,
    lastCommitHash: auditLastCommitHash,
    developHalted: /* read from state after all setState calls */ false,
    reportPath: resolvedReportPath,
  };
}
```

**Important notes for the implementer:**
- Replace the pseudocode's `/* resolved by step */` comment in the audit prompt with real git log reading — use `runCommandTool.execute({ command: `git log --oneline -15`, cwd: workingDir }, { requestContext })` or read from state if stored
- `extractAcSection(storyText)` is a simple substring extractor — find `## Acceptance Criteria` heading and return text until the next `##`
- `log('warn', ...)` should use `requestContext.logger` or `console.warn` (matching the pattern of other step files)
- Avoid importing `@mastra/core` for anything beyond `createStep` — this is an additive step file only

---

### Task 5: Update `develop-story-workflow.ts`

**File to modify:**
- `src/mastra/workflows/develop-story/develop-story-workflow.ts`

**Exact change — find and replace the `.then(developStep)` line:**

```ts
// BEFORE (Story 10.1/10.2):
.branch([
  [(state) => state.reviewSkip === true,  skipReviewStep],
  [(state) => state.reviewSkip === false, reviewStoryStep],
])
.then(developStep)       // <-- REPLACE THIS LINE
.then(createPrStep)
```

```ts
// AFTER (Story 10.3):
.branch([
  [(state) => state.reviewSkip === true,  skipReviewStep],
  [(state) => state.reviewSkip === false, reviewStoryStep],
])
.dountil(developLoopBodyStep, (state) => shouldExitDevelopLoop(state))
.then(createPrStep)
```

**Add these two imports at the top of the file:**

```ts
import { developLoopBodyStep } from './steps/develop-loop-body-step';
import { shouldExitDevelopLoop } from './steps/develop-loop-check';
```

The import for `developStep` can remain (the shell file still exists) or be removed if the shell file is deleted — do NOT delete the shell file without checking if it is referenced elsewhere.

---

### Task 6: Fixture verification

The fixture tests exercise the step logic through dependency injection on the pure helpers rather than full end-to-end. The three integration scenarios:

**Never-completing fixture** (verifies cap at exactly 5):
```ts
// Set up state: developIterCount = 0
// Stub: developAgent always returns storyStatusWritten: 'In Progress', testStatus: 'pass', blocker.halted: false
// Stub: loopAuditAgent always returns { status: 'stalled', completed: 0, total: 5, lastCommitHash: null }
// Run loop body 5 times and assert:
assert.equal(state.developIterCount, 5);
assert.equal(state.developHalted, true);
// On the 6th call (iter 6 > MAX_ITER=5), cap check fires before agent
```

**Three-strikes fixture** (verifies inner escalation):
```ts
// Set up state: developIterCount = 0
// Stub: developAgent always returns testStatus: 'fail', blocker.halted: false
// Stub: testTriageAgent returns next_file: 'some-file.ts'
// Run loop body once and assert:
assert.equal(state.developHalted, true);
// Expect 3 calls to developAgent.generate() within one body execution
```

**First-iteration context fixture**:
```ts
// Assert: surfaceMapAgent.generate() called once when developIterCount=0 (pre-increment = iteration 1)
// Assert: surfaceMapAgent.generate() NOT called when developIterCount=1 (iteration 2)
```

---

## Key Patterns and References

- `normalizeStatus` pattern: import from `./review-skip-check` (Story 10.2) — not re-implemented
- `.dountil` API: verified against `@mastra/core 1.38.0` in Story 12.5 spike — `(step, exitCondition)` only; no `maxIterations` param
- Strip-types runner constraint: pure helpers (`develop-loop-check.ts`) get spec files; step wrappers (`develop-loop-body-step.ts`) are type-check only
- State writes via `setState`: all state mutations go through `setState` so downstream steps see updated values; step `return` value is separate from state

## Testing Approach

| Target | Approach |
|--------|----------|
| `shouldExitDevelopLoop` | 7 unit tests in `develop-loop-check.spec.ts` (strip-types safe) |
| `MAX_ITER` constant | asserted to equal 5 in spec |
| `develop-loop-body-step.ts` | `tsc --noEmit` type-check only |
| Updated `develop-story-workflow.ts` | `tsc --noEmit` type-check only |
| Integration (cap, three-strikes, first-iteration) | Manual Studio fixtures (see Manual Testing Steps in story doc) |
