---
id: task.25.plan
title: "Implementation Plan: runTestRunnerGate() — Deterministic Test Execution Gate"
type: plan
task-ref: task.25.test-runner-gate.md
---

# Implementation Plan: `runTestRunnerGate()` — Deterministic Test Execution Gate

> Requirements and success criteria: [task.25.test-runner-gate.md](task.25.test-runner-gate.md)

## Overview

Three-file change: add one optional field to the state schema, create the gate function, create the spec. Phases 1 and 2 can proceed in parallel; Phase 3 requires Phase 2 to be complete.

## Phase-by-Phase Implementation Guide

### Phase 1: Add `testCommand` to `workItemStateExtensionSchema`

**File to modify:** `src/mastra/pipeline/state/work-item-extension.ts`

Find the last field in `workItemStateExtensionSchema` (currently `qaClarificationAnswers`, ending around line 148) and append:

```typescript
  /** Resolved test command segments written by the Phase-0 resolve step
   *  (e.g. ['node', '--import', 'tsx', '--test']). Absent = Test Runner Gate skipped. */
  testCommand: z
    .array(z.string())
    .optional()
    .describe(
      'Resolved test command segments for the Test Runner Gate. ' +
        'Written by resolveTaskStep / resolveStoryStep. Absent = gate skipped.',
    ),
```

**Where exactly to insert:** After `qaClarificationAnswers` (the current last field) and before the closing `});` of the `workItemStateExtensionSchema` object. Follow the additive-only rule — never reorder or remove existing fields.

**Verification after edit:**
```bash
npx tsc --noEmit                    # must be clean
grep "testCommand" src/mastra/pipeline/state/work-item-extension.ts  # must appear once
```

### Phase 2: Create `test-runner-gate.ts`

**File to create:** `src/mastra/pipeline/gates/test-runner-gate.ts`

> **review.1 correction:** executes via an **injected async runner** (never host `execFileSync`/`node:child_process` — NFR9), and **composes `classifyTestRun()`** rather than re-deriving pass/fail.

```typescript
import { z } from 'zod';
import { classifyTestRun } from '../tools/run-tests.ts';

export const TestRunnerVerdictSchema = z.object({
  status: z.enum(['PASS', 'FAIL', 'SKIP']),
  actionableFeedback: z.string(),
  rawOutput: z.string().optional(),
});
export type TestRunnerVerdict = z.infer<typeof TestRunnerVerdictSchema>;

/**
 * Execution seam. Structurally compatible with `runRepoCommand`'s `CommandResult`, so Task 26
 * injects `(cmd, args) => runRepoCommand(sandbox, cmd, args)` — the NFR9 sandbox seam. Unit tests
 * inject a fake. This file never touches `node:child_process` or `@mastra/core`.
 */
export interface TestRunner {
  (cmd: string, args: string[]): Promise<{ exitCode: number; stdout: string; stderr: string }>;
}

const MAX_OUTPUT_CHARS = 4000;

export async function runTestRunnerGate(
  runner: TestRunner,
  testCommand: string[] | undefined,
): Promise<TestRunnerVerdict> {
  if (!testCommand || testCommand.length === 0) {
    return {
      status: 'SKIP',
      actionableFeedback: 'No test command configured — Test Runner Gate skipped.',
    };
  }

  const result = await runner(testCommand[0], testCommand.slice(1));
  const summary = classifyTestRun({
    exitCode: result.exitCode,
    stdout: result.stdout,
    stderr: result.stderr,
  });

  if (summary.testStatus === 'none') {
    return { status: 'SKIP', actionableFeedback: 'No tests found in suite — Test Runner Gate skipped.' };
  }
  if (summary.testStatus === 'pass') {
    return { status: 'PASS', actionableFeedback: '' };
  }

  // testStatus === 'fail'
  const combined = summary.rawOutput;
  const truncated =
    combined.length > MAX_OUTPUT_CHARS
      ? combined.slice(0, MAX_OUTPUT_CHARS) + '\n... (output truncated)'
      : combined;
  return {
    status: 'FAIL',
    actionableFeedback:
      `Tests failed (deterministic gate — zero LLM tokens spent on this check). ` +
      `Pass the following literal output to the fix step:\n\`\`\`\n${truncated}\n\`\`\``,
    rawOutput: truncated,
  };
}
```

**Key decisions:**
- **Injected async runner** — execution routes through the caller's runner (production = `runRepoCommand`/sandbox, NFR9); the gate never spawns a host process.
- **Composes `classifyTestRun()`** — single source of truth for `pass`/`fail`/`none`; `none` (empty suite, via `looksLikeNoTests`) maps to SKIP.
- `MAX_OUTPUT_CHARS = 4000` prevents unbounded strings in the workflow state.
- Imports `zod` + `classifyTestRun` only — no `@mastra/core`, no `node:child_process`. Strip-types-safe.
- Timeout/isolation is the **runner's** responsibility (sandbox `ExecuteCommandOptions`), not the gate's.

### Phase 3: Create `test-runner-gate.spec.ts`

**File to create:** `src/mastra/pipeline/gates/test-runner-gate.spec.ts`

```typescript
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { runTestRunnerGate, TestRunnerVerdictSchema, type TestRunner } from './test-runner-gate.ts';

// A fake runner factory — no node:child_process, no module mocking.
const fakeRunner = (exitCode: number, stdout = '', stderr = ''): TestRunner =>
  async () => ({ exitCode, stdout, stderr });
const neverCalled: TestRunner = async () => {
  throw new Error('runner should not be invoked on SKIP');
};

describe('runTestRunnerGate — unit (fake runner)', () => {
  test('SKIP when testCommand is undefined (runner not invoked)', async () => {
    const result = await runTestRunnerGate(neverCalled, undefined);
    TestRunnerVerdictSchema.parse(result);
    assert.equal(result.status, 'SKIP');
  });

  test('SKIP when testCommand is empty array', async () => {
    const result = await runTestRunnerGate(neverCalled, []);
    TestRunnerVerdictSchema.parse(result);
    assert.equal(result.status, 'SKIP');
  });

  test('SKIP when suite is empty (classifyTestRun → none)', async () => {
    const result = await runTestRunnerGate(fakeRunner(0, 'no test files found'), ['npm', 'test']);
    TestRunnerVerdictSchema.parse(result);
    assert.equal(result.status, 'SKIP');
  });

  test('PASS when runner exits 0 with tests', async () => {
    const result = await runTestRunnerGate(fakeRunner(0, '12 passing'), ['npm', 'test']);
    TestRunnerVerdictSchema.parse(result);
    assert.equal(result.status, 'PASS');
    assert.equal(result.actionableFeedback, '');
  });

  test('FAIL with captured output when runner exits non-zero', async () => {
    const result = await runTestRunnerGate(
      fakeRunner(1, 'FAIL: test-a failed', 'Error: assertion failed'),
      ['npm', 'test'],
    );
    TestRunnerVerdictSchema.parse(result);
    assert.equal(result.status, 'FAIL');
    assert.ok(result.rawOutput?.includes('FAIL: test-a failed'));
    assert.ok(result.rawOutput?.includes('assertion failed'));
    assert.ok(result.actionableFeedback.includes('zero LLM tokens'));
  });

  test('FAIL output truncated to ~4000 chars', async () => {
    const result = await runTestRunnerGate(fakeRunner(1, 'x'.repeat(10_000)), ['npm', 'test']);
    assert.equal(result.status, 'FAIL');
    assert.ok((result.rawOutput?.length ?? 0) <= 4100); // 4000 + truncation message
  });

  test('runner invoked with (cmd, args.slice(1))', async () => {
    let seen: [string, string[]] | null = null;
    const spy: TestRunner = async (cmd, args) => {
      seen = [cmd, args];
      return { exitCode: 0, stdout: 'ok', stderr: '' };
    };
    await runTestRunnerGate(spy, ['node', '--import', 'tsx', '--test']);
    assert.deepEqual(seen, ['node', ['--import', 'tsx', '--test']]);
  });
});
```

**Run command (canonical):** `node --experimental-strip-types --test src/mastra/pipeline/gates/test-runner-gate.spec.ts` — must pass here because `npm test` uses strip-types.

**Optional real-sandbox harness:** if you want an end-to-end check against the production runner, add `test-runner-gate.harness.ts` that builds a `LocalSandbox` runner (`(c, a) => runRepoCommand(sandbox, c, a)`) and asserts PASS for `['node','--version']` / FAIL for `['node','-e','process.exit(1)']`. It imports `@mastra/core/workspace`, so it must be a `.harness.ts` (run via `npm run harness`), NOT the strip-types spec.

**No module mocking needed:** the injected-runner design removes the entire `execFileSync` / `node:test` `mock.method` ESM-binding concern from the original plan.

## Key Patterns and References

- **`qa-loop-diff.ts`** — closest existing pattern: pure helper with execution kept OUT (git runs in `qa-loop-body-step`, not the helper). Mirror that separation — `test-runner-gate.ts` owns verdict logic; the sandbox-backed runner is injected by the caller.
- **`run-tests.ts`** — **compose** `classifyTestRun()` / `looksLikeNoTests()` for the verdict (these are pure, zod-free, strip-types-safe — fine to import). Do NOT import `extractTestCommand()` here; the resolve step (Task 26) calls it and writes `state.testCommand`.
- **`workspace/sandbox.ts`** → `runRepoCommand` — the NFR9 execution seam the Task 26 caller wraps as the injected runner. Not imported by this file.
- **CR2 (additive-only schema)** — the `testCommand` field is the next additive extension to `workItemStateExtensionSchema`. Place it after all existing fields (currently last field `qaClarificationAnswers`, before the closing `});`), never between them.

## Testing Approach

- Unit tests inject a **fake async runner** returning fixed `{ exitCode, stdout, stderr }` — no `node:child_process`, no `node:test` module mocking, no external mock library.
- Schema validation (`TestRunnerVerdictSchema.parse(result)`) is called on every assertion to catch type drift early.
- The spec must load under `node --experimental-strip-types` (the `npm test` runner): import only the gate + `zod`. Any real-sandbox integration check (which pulls `@mastra/core/workspace`) belongs in a `.harness.ts`, not the spec.
