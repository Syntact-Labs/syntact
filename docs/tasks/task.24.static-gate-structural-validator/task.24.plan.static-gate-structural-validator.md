---
id: task.24.plan
title: "Implementation Plan: runStaticGate() — Zero-Token Structural Validator"
type: plan
task-ref: task.24.static-gate-structural-validator.md
---

# Implementation Plan: `runStaticGate()` — Zero-Token Structural Validator

> Requirements and success criteria: [task.24.static-gate-structural-validator.md](task.24.static-gate-structural-validator.md)

## Overview

Create two new co-located files in `src/mastra/pipeline/gates/`. No existing file is touched. The entire implementation is a single pure function with a zod schema and 6 unit tests.

## Phase-by-Phase Implementation Guide

### Phase 1: Create `static-gate.ts`

**File to create:** `src/mastra/pipeline/gates/static-gate.ts`

**Exact implementation:**

```typescript
import { z } from 'zod';
import { existsSync, readFileSync } from 'node:fs';

export const StaticGateVerdictSchema = z.object({
  status: z.enum(['PASS', 'FAIL']),
  failedCheck: z.string().optional(),
  actionableFeedback: z.string(),
});
export type StaticGateVerdict = z.infer<typeof StaticGateVerdictSchema>;

export interface StaticGateConstraints {
  /** Markdown headings (## or ###) that must be present in the document. */
  requiredDocSections: string[];
  /** Absolute file paths that must exist on disk. */
  requiredFiles?: string[];
}

export function runStaticGate(
  docPath: string,
  constraints: StaticGateConstraints,
): StaticGateVerdict {
  if (!existsSync(docPath)) {
    return {
      status: 'FAIL',
      failedCheck: 'doc-exists',
      actionableFeedback: `Work-item document not found at path: ${docPath}. The document must exist before QA can proceed.`,
    };
  }

  const content = readFileSync(docPath, 'utf8');

  for (const heading of constraints.requiredDocSections) {
    // Match ## Heading or ### Heading — case-insensitive, at line start (multiline)
    const re = new RegExp(`^#{2,3}\\s+${escapeRegExp(heading)}`, 'im');
    if (!re.test(content)) {
      return {
        status: 'FAIL',
        failedCheck: `missing-section:${heading}`,
        actionableFeedback: `Required section "${heading}" is absent from the task document at ${docPath}. Add the section before QA can proceed.`,
      };
    }
  }

  for (const filePath of constraints.requiredFiles ?? []) {
    if (!existsSync(filePath)) {
      return {
        status: 'FAIL',
        failedCheck: `missing-file:${filePath}`,
        actionableFeedback: `Required output file is missing: ${filePath}. The implementation step must create this file.`,
      };
    }
  }

  return { status: 'PASS', actionableFeedback: '' };
}

function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}
```

**Notes:**
- `escapeRegExp` is defined locally as a private (not exported) helper. `resolve-work-item-common.ts` does export an `escapeRegExp`, but `static-gate.ts` deliberately does **not** import it: the task constraint is that the gate imports from `node:fs` and `zod` only, keeping this pure gate decoupled from the steps layer. The one-line duplication is intentional.
- No `@mastra/core` import — verified by the grep check in the spec.

### Phase 2: Create `static-gate.spec.ts`

**File to create:** `src/mastra/pipeline/gates/static-gate.spec.ts`

**Exact implementation:**

```typescript
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { runStaticGate, StaticGateVerdictSchema } from './static-gate';

describe('runStaticGate', () => {
  // ── helper ──────────────────────────────────────────────────────────────────
  let tmpDir: string;

  function setup(): { docPath: string } {
    tmpDir = mkdtempSync(join(tmpdir(), 'static-gate-test-'));
    const docPath = join(tmpDir, 'task.md');
    return { docPath };
  }

  function teardown() {
    rmSync(tmpDir, { recursive: true, force: true });
  }

  // ── Test a: doc not found ──────────────────────────────────────────────────
  test('returns FAIL/doc-exists when document path does not exist', () => {
    const result = runStaticGate('/nonexistent/path/task.md', { requiredDocSections: [] });
    StaticGateVerdictSchema.parse(result);  // confirms schema
    assert.equal(result.status, 'FAIL');
    assert.equal(result.failedCheck, 'doc-exists');
    assert.ok(result.actionableFeedback.length > 0);
    assert.ok(result.actionableFeedback.includes('/nonexistent/path/task.md'));
  });

  // ── Test b: missing section heading ───────────────────────────────────────
  test('returns FAIL/missing-section when required heading is absent', () => {
    const { docPath } = setup();
    writeFileSync(docPath, '## Overview\n\nsome content\n');
    const result = runStaticGate(docPath, { requiredDocSections: ['Implementation Record'] });
    StaticGateVerdictSchema.parse(result);
    assert.equal(result.status, 'FAIL');
    assert.equal(result.failedCheck, 'missing-section:Implementation Record');
    assert.ok(result.actionableFeedback.includes('Implementation Record'));
    teardown();
  });

  // ── Test c: missing required file ─────────────────────────────────────────
  test('returns FAIL/missing-file when required output file is absent', () => {
    const { docPath } = setup();
    writeFileSync(docPath, '## Overview\n\n## Implementation Record\n\n## Status\n');
    const missingFile = join(tmpDir, 'output.ts');
    const result = runStaticGate(docPath, {
      requiredDocSections: ['Overview', 'Implementation Record', 'Status'],
      requiredFiles: [missingFile],
    });
    StaticGateVerdictSchema.parse(result);
    assert.equal(result.status, 'FAIL');
    assert.equal(result.failedCheck, `missing-file:${missingFile}`);
    teardown();
  });

  // ── Test d: all constraints satisfied ─────────────────────────────────────
  test('returns PASS when all constraints are satisfied', () => {
    const { docPath } = setup();
    const outputFile = join(tmpDir, 'output.ts');
    writeFileSync(docPath, '## Overview\n\n## Implementation Record\n\n## Status\n');
    writeFileSync(outputFile, 'export const x = 1;\n');
    const result = runStaticGate(docPath, {
      requiredDocSections: ['Overview', 'Implementation Record', 'Status'],
      requiredFiles: [outputFile],
    });
    StaticGateVerdictSchema.parse(result);
    assert.equal(result.status, 'PASS');
    assert.equal(result.actionableFeedback, '');
    teardown();
  });

  // ── Test e: empty constraints → always PASS ───────────────────────────────
  test('returns PASS for any existing document when constraints are empty', () => {
    const { docPath } = setup();
    writeFileSync(docPath, 'completely empty content\n');
    const result = runStaticGate(docPath, { requiredDocSections: [] });
    StaticGateVerdictSchema.parse(result);
    assert.equal(result.status, 'PASS');
    teardown();
  });

  // ── Test f: case-insensitive heading match ────────────────────────────────
  test('heading match is case-insensitive', () => {
    const { docPath } = setup();
    writeFileSync(docPath, '## IMPLEMENTATION RECORD\n\nsome content\n');
    const result = runStaticGate(docPath, { requiredDocSections: ['implementation record'] });
    StaticGateVerdictSchema.parse(result);
    assert.equal(result.status, 'PASS');
    teardown();
  });
});
```

**Run command:** `node --import tsx --test src/mastra/pipeline/gates/static-gate.spec.ts`

## Key Patterns and References

- **Co-location convention** — new gate files live alongside `on-halt-gate-step.ts` and `approval-gate-step.ts` in `src/mastra/pipeline/gates/`
- **Type-strip-safe module** — mirrors `resolve-work-item-common.ts` (Task 23): pure Node.js + zod, no `@mastra/core` imports, runnable with `node --import tsx --test`
- **`escapeRegExp`** — defined locally as a private helper. Not imported from `resolve-work-item-common.ts` (even though that module exports one), to keep `static-gate.ts` limited to `node:fs` + `zod` imports per the task constraint.
- **Schema validation in tests** — call `StaticGateVerdictSchema.parse(result)` on every assertion block to confirm the return value matches the exported schema (catches type drift)

## Testing Approach

All 6 tests are pure unit tests using `node:test` + `node:assert/strict`. No mocking needed — `existsSync`/`readFileSync` operate on real temp files created in each test. Teardown uses `rmSync({ recursive: true, force: true })` to clean up.

**Anti-Hallucination Check:** The heading regex `/^#{2,3}\s+.../im` uses the multiline (`m`) flag so `^` matches line starts within the file content string, not just the string's very start. Without `m`, only the first line would be checked. Verify this is correct by testing a document where the heading is not on the first line.
