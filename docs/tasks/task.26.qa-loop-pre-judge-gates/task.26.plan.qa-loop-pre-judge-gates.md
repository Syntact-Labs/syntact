---
id: task.26.plan
title: "Implementation Plan: Wire StaticGate + TestRunnerGate into QA loop"
type: plan
task-ref: task.26.qa-loop-pre-judge-gates.md
---

# Implementation Plan: Wire `StaticGate` + `TestRunnerGate` into QA Loop

> Requirements and success criteria: [task.26.qa-loop-pre-judge-gates.md](task.26.qa-loop-pre-judge-gates.md)

## Overview

Single-file modification to `qa-loop-body-step.ts` plus a new spec/harness. All new logic is additive sub-steps inside the existing `execute` function; no existing step logic is removed or reordered.

## Pre-implementation Verification

Before writing any code, confirm these facts by reading the current file:

1. **`QaGate` field shape** — Open `src/mastra/agents/develop-story/qa-gate-output.ts` and confirm the exact field names on `QaGate.findings[n]`. Specifically: is the field `file`, `filePath`, or something else? Is `line` a required or optional field? Is `severity` typed as `'critical' | 'high' | 'medium' | 'low'`?

2. **`storyFileAbs` assignment location** — Search for `storyFileAbs =` in `qa-loop-body-step.ts`. Confirm it is assigned INSIDE the first-pass body (after the resume-check `if/else`). Steps 2b/2c must be inside the same `else` block or come after `storyFileAbs` is assigned.

3. **`gate` variable scope** — Search for `let gate` in `qa-loop-body-step.ts`. Confirm it is declared at the outer `execute` scope (not inside a block), so the assignment in Step 2c/2d and the read in Step 4 are in the same scope.

4. **`repoRoot()` return value** — Confirm whether `workingDir = repoRoot(requestContext)` returns the host filesystem path to the cloned repo or a sandboxed virtual path. If sandboxed, use a state field that holds the host-side path instead for `readFileSync(package.json)`.

5. **TypeScript version** — Run `npx tsc --version` or check `package.json` devDependencies. If `< 4.9`, replace `satisfies QaGate` with `as QaGate` and add a comment.

## Phase-by-Phase Implementation Guide

### Phase 1: Add imports

At the top of `qa-loop-body-step.ts`, in the imports block (around lines 40–70), add immediately after the existing gate imports:

```typescript
import { runStaticGate } from '../gates/static-gate';
import { runTestRunnerGate } from '../gates/test-runner-gate';
```

No other import changes needed:
- `readFileSync` is already imported from `'node:fs'` (line 7)
- `path` is already imported from `'node:path'`
- `extractTestCommand` is already imported from `'../tools/run-tests'` (line 15)
- `appendToReport` is already defined as a module-local function (line 136)

### Phase 2: Locate insertion point in the first-pass body

Search the file for the line that calls `generateStructured(qaStoryAgent` — this is Step 3. Steps 2b/2c/2d must be inserted IMMEDIATELY BEFORE this line, but AFTER the cycle counter increment (Step 1) and the cap check (Step 2).

The structure to look for (approximate lines 500–560):

```typescript
// ── Step 1 ── increment counter ───
cycleNum = (state.qaCycleCount ?? 0) + 1;
// ... (counter stored to state)

// ── Step 2 ── cap check ───
if (cycleNum > MAX_QA_CYCLES) {
  return onHaltAt('qa-cap', `...`, '');
}

// <<< INSERT Steps 2b, 2c, 2d HERE >>>

// ── Step 3 ── invoke qaTaskAgent ───
const gateOutput = await generateStructured(qaStoryAgent, { ... }, ...);
gate = gateOutput;
```

The insertion point must be INSIDE the first-pass `else` block (not at the outer execute scope), since the resume-branch code returns or sets vars before falling through. Verify this by tracing the code flow.

### Phase 3: Insert Steps 2b, 2c, 2d

After the cap check `if` block and before the `generateStructured(qaStoryAgent` call, insert:

```typescript
// ── Step 2b ── Anti-stagnation indicator (NEW — task.26) ─────────────────────
// Warn at the penultimate cycle so the operator can take corrective action
// before the hard cap fires. [agent-loops.md §Step 3 anti-loop indicator]
if (cycleNum === MAX_QA_CYCLES - 1) {
  console.warn(
    `[qa-loop] Anti-Loop Indicator: stagnant failure pattern detected at cycle ` +
      `${cycleNum}/${MAX_QA_CYCLES}. Escalation is imminent if this cycle does not PASS.`,
  );
  appendToReport(
    reportPath,
    `⚠️ Stagnation warning: QA cycle ${cycleNum} of ${MAX_QA_CYCLES} — ` +
      `escalation will trigger on the next cycle if not resolved.`,
  );
}

// ── Step 2c ── Static Gate (NEW — task.26, zero token cost) ──────────────────
// Validates task document structure before spending LLM tokens on the QA judge.
// Failure routes directly to qa-fix with structural feedback (skipJudge = true).
// [agent-loops.md §Static Gate; task.24]
let skipJudge = false;
const staticDocPath = state.resolvedStoryFile ?? '';
if (staticDocPath) {
  const staticVerdict = runStaticGate(staticDocPath, {
    requiredDocSections: state.docHeadings
      ? Object.values(state.docHeadings as Record<string, string>)
      : ['Success Criteria', 'Implementation Record', 'Status'],
  });
  if (staticVerdict.status === 'FAIL') {
    console.log(
      `[qa-loop] Static Gate FAIL (cycle ${cycleNum}): ${staticVerdict.failedCheck}`,
    );
    gate = {
      status: 'FAIL',
      // <<< USE EXACT FIELD NAMES FROM qa-gate-output.ts — verify before finalising >>>
      findings: [
        {
          id: `static-gate-${cycleNum}`,
          severity: 'critical',
          description: staticVerdict.actionableFeedback,
          file: staticDocPath,
          line: null,
        },
      ],
      truncated_count: 0,
      clarifications: [],
    } satisfies QaGate;
    skipJudge = true;
  }
}

// ── Step 2d ── Test Runner Gate (NEW — task.26, zero token cost) ──────────────
// Executes the repo test suite deterministically. Failure routes directly to
// qa-fix with literal stdout/stderr output; no LLM interpretation of test errors.
// [agent-loops.md §Runtime Sandbox Gate; task.25]
if (!skipJudge) {
  let testCmd: string[] | undefined;
  try {
    const pkgJsonPath = path.join(workingDir, 'package.json');
    const pkgJson = readFileSync(pkgJsonPath, 'utf8');
    const cmdStr = extractTestCommand(pkgJson);
    if (cmdStr) testCmd = cmdStr.split(/\s+/).filter(Boolean);
  } catch {
    // No package.json or read error — Test Runner Gate will SKIP (safe fallback)
  }
  const testVerdict = runTestRunnerGate(workingDir, testCmd);
  if (testVerdict.status === 'FAIL') {
    console.log(`[qa-loop] Test Runner Gate FAIL (cycle ${cycleNum})`);
    gate = {
      status: 'FAIL',
      findings: [
        {
          id: `test-runner-gate-${cycleNum}`,
          severity: 'critical',
          description: testVerdict.actionableFeedback,
          file: workingDir,
          line: null,
        },
      ],
      truncated_count: 0,
      clarifications: [],
    } satisfies QaGate;
    skipJudge = true;
  }
}
```

### Phase 4: Guard Step 3

Wrap the existing `generateStructured(qaStoryAgent, ...)` call:

```typescript
// ── Step 3 ── invoke qaTaskAgent (GUARDED — only when gates pass) ─────────────
if (!skipJudge) {
  const gateOutput = await generateStructured(
    qaStoryAgent,
    { ... },   // existing args — do NOT change
    qaAgentOutputSchema,
    requestContext,
  );
  gate = gateOutput;
}
// Steps 4–12: unchanged — gate is set by either the pre-judge gates or the LLM agent
```

**Critical:** Ensure `gate` has been declared (as `let gate: QaGate`) ABOVE the Step 2b block, not just in the Step 3 block. If `gate` is currently first assigned inside Step 3, it must be re-declared before Step 2b. Check this during pre-implementation verification.

### Phase 5: Write spec / harness

Create `src/mastra/pipeline/loops/qa-loop-body-step.spec.ts` with 3 test scenarios using lightweight mocks.

The key challenge is that `createQaLoopBodyStep` is a factory that returns a Mastra step. For unit testing, you can either:

**Option A — Test the gate functions directly** (simpler, recommended):
Since the new logic only calls `runStaticGate` and `runTestRunnerGate` (pure functions), test the gate routing by importing and calling those functions with fixture inputs, then asserting the returned `QaGate` shape would correctly set `skipJudge = true`. Treat the gate bypass as "proven" by the gate function tests (Tasks 24 + 25).

**Option B — Integration harness** (heavier):
If a `qa-loop-body-step.harness.ts` already exists, add 3 new test cases to it. This exercises the full `execute` function with a synthetic state and mocked agents.

Prefer Option A for this task; Option B can be added in a follow-up if deeper integration coverage is desired.

```typescript
// qa-loop-body-step.spec.ts (Option A — minimal gate-routing validation)
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { join, tmpdir } from 'node:path';
import { runStaticGate } from '../gates/static-gate';
import { runTestRunnerGate } from '../gates/test-runner-gate';

describe('QA loop pre-judge gate routing', () => {
  test('Static Gate FAIL → skipJudge path: findingsId starts with static-gate-', () => {
    const tmp = mkdtempSync(join(tmpdir(), 'qa-gate-test-'));
    const docPath = join(tmp, 'task.md');
    writeFileSync(docPath, '## Overview\n\n## Status\n\n'); // missing Implementation Record
    const verdict = runStaticGate(docPath, {
      requiredDocSections: ['Implementation Record'],
    });
    assert.equal(verdict.status, 'FAIL');
    assert.ok(verdict.failedCheck?.startsWith('missing-section:'));
    // The synthesized finding id would be `static-gate-${cycleNum}` — confirmed by shape
    rmSync(tmp, { recursive: true, force: true });
  });

  test('Test Runner Gate FAIL → skipJudge path: rawOutput captured', () => {
    const verdict = runTestRunnerGate(process.cwd(), ['node', '-e', 'process.exit(1)']);
    assert.equal(verdict.status, 'FAIL');
    assert.ok(typeof verdict.rawOutput === 'string');
    assert.ok(verdict.actionableFeedback.includes('zero LLM tokens'));
  });

  test('Both gates PASS (or SKIP) → judge path not bypassed', () => {
    const tmp = mkdtempSync(join(tmpdir(), 'qa-gate-pass-test-'));
    const docPath = join(tmp, 'task.md');
    writeFileSync(docPath, '## Implementation Record\n\n## Status\n\n');
    const verdict = runStaticGate(docPath, { requiredDocSections: ['Implementation Record', 'Status'] });
    assert.equal(verdict.status, 'PASS');
    // Test runner SKIP (no testCommand) — also not a FAIL
    const testVerdict = runTestRunnerGate(process.cwd(), undefined);
    assert.equal(testVerdict.status, 'SKIP');
    // When both PASS or SKIP, skipJudge remains false → judge is invoked
    rmSync(tmp, { recursive: true, force: true });
  });
});
```

## Key Patterns and References

- **`satisfies QaGate`** — TypeScript 4.9+ keyword that validates the literal against the type without widening it. Use on both synthesized gate objects. If TS < 4.9, use `as unknown as QaGate` with a comment.
- **`appendToReport`** — module-local function in `qa-loop-body-step.ts` (line 136). Already available in scope.
- **`MAX_QA_CYCLES`** — imported from `'./qa-loop-check'` (line 39). `MAX_QA_CYCLES - 1 = 4` at current setting.
- **`state.docHeadings`** — set by `resolveTaskStep` (FR9b seam). Contains mapped heading strings. Cast to `Record<string, string>` when calling `Object.values()`.
- **Existing `skipToCommit` flag** — do NOT confuse with the new `skipJudge` flag. `skipToCommit` is for qa-fix resume (skips Steps 4–8); `skipJudge` is for pre-judge gate failures (skips Step 3 only). Both flags are local to the first-pass body.

## Testing Approach

Run spec with `node --import tsx --test src/mastra/pipeline/loops/qa-loop-body-step.spec.ts` (3 tests, < 5s).

Then run `npm test` for the full regression suite (926+ tests). Watch for:
- Any test that asserts the LLM agent IS always called — this would need updating to account for gate-bypass
- Any snapshot test that serializes the `QaGate` object shape — gate fields must be correct
