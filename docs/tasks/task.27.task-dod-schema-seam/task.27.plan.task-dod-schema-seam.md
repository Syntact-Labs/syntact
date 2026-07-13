---
id: task.27.plan
title: "Implementation Plan: WorkItemDoD Schema-Driven Definition of Done Seam"
type: plan
task-ref: task.27.task-dod-schema-seam.md
---

# Implementation Plan: `WorkItemDoD` Schema-Driven Definition of Done Seam

> Requirements and success criteria: [task.27.task-dod-schema-seam.md](task.27.task-dod-schema-seam.md)

## Overview

Six-file change: two new files (schema + spec), four targeted modifications. Phases 1 and 2 are sequential; Phases 3a and 3b can run in parallel once Phase 2 is merged; Phase 4 requires Task 26 and Phases 3a+3b to be complete.

## Pre-implementation Verification

Before writing code, confirm two facts:

1. **`developStoryStateSchema` shape** — already confirmed (review I2): `develop-story/state.ts:21` is `export const developStoryStateSchema = workItemPipelineStateSchema`, a **direct alias** of the composed schema. The Phase-2 `workItemDod` field therefore appears on it automatically; no scratch script or re-export is required. A `tsc --noEmit` after Phase 3b is sufficient confirmation.

2. **`workingDir` is a real host path in both resolve steps** — Both steps call `repoRoot(requestContext)`, which returns the local clone root. Confirm this path exists on the host filesystem (not sandboxed) by checking the NFR9 seam documentation or adding a quick `existsSync(workingDir)` assertion.

## Phase-by-Phase Implementation Guide

### Phase 1: Create `work-item-dod.ts`

**File to create:** `src/mastra/pipeline/state/work-item-dod.ts`

```typescript
import { z } from 'zod';
import { existsSync, readFileSync } from 'node:fs';

export const WorkItemDoDSchema = z.object({
  deterministicConstraints: z
    .object({
      requiredDocSections: z.array(z.string()).default([]),
      requiredFiles: z.array(z.string()).default([]),
      testCommandOverride: z.array(z.string()).optional(),
    })
    .default({}),
  semanticProperties: z
    .array(z.object({ property: z.string(), condition: z.string() }))
    .default([]),
});
export type WorkItemDoD = z.infer<typeof WorkItemDoDSchema>;

/**
 * Parse a WorkItemDoD from the content of a task or story document.
 * Looks for a ```dod-json``` fenced block after the ## Success Criteria heading.
 * Returns null when no block is found or the block contains invalid JSON / fails schema validation.
 */
export function parseWorkItemDoD(docContent: string): WorkItemDoD | null {
  const criteriaMatch = docContent.match(/^##\s+Success Criteria/im);
  if (!criteriaMatch || criteriaMatch.index == null) return null;

  const afterCriteria = docContent.slice(criteriaMatch.index + criteriaMatch[0].length);
  const blockMatch = afterCriteria.match(/```dod-json\s*\n([\s\S]*?)```/m);
  if (!blockMatch) return null;

  const jsonText = blockMatch[1].trim();
  if (!jsonText) return null;

  try {
    const raw: unknown = JSON.parse(jsonText);
    return WorkItemDoDSchema.parse(raw);
  } catch {
    return null;
  }
}

/**
 * Filesystem-safe wrapper: reads the file at absFilePath and calls parseWorkItemDoD.
 * Returns null on any read error or parse failure — never throws.
 * Used by resolveTaskStep and resolveStoryStep so they cannot fail due to a missing/unreadable doc.
 */
export function safeParseWorkItemDoD(absFilePath: string): WorkItemDoD | null {
  if (!existsSync(absFilePath)) return null;
  try {
    const content = readFileSync(absFilePath, 'utf8');
    return parseWorkItemDoD(content);
  } catch {
    return null;
  }
}
```

### Phase 1: Create `work-item-dod.spec.ts`

**File to create:** `src/mastra/pipeline/state/work-item-dod.spec.ts`

```typescript
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { join, tmpdir } from 'node:path';
import { parseWorkItemDoD, safeParseWorkItemDoD, WorkItemDoDSchema } from './work-item-dod';

const DOC_WITH_BLOCK = `
## Overview

Some content.

## Success Criteria

\`\`\`dod-json
{
  "deterministicConstraints": {
    "requiredDocSections": ["Implementation Record", "Status"],
    "requiredFiles": ["src/my-module.ts"]
  },
  "semanticProperties": [
    { "property": "Voice", "condition": "Active voice" }
  ]
}
\`\`\`

- [ ] Tests pass
`;

describe('parseWorkItemDoD', () => {
  test('returns null for empty content', () => {
    assert.equal(parseWorkItemDoD(''), null);
  });

  test('returns null when no ## Success Criteria section', () => {
    assert.equal(parseWorkItemDoD('## Overview\n\ncontent'), null);
  });

  test('returns null when section exists but no dod-json block', () => {
    assert.equal(
      parseWorkItemDoD('## Success Criteria\n\n- [ ] Tests pass\n'),
      null,
    );
  });

  test('returns parsed WorkItemDoD when dod-json block is valid', () => {
    const result = parseWorkItemDoD(DOC_WITH_BLOCK);
    assert.ok(result !== null);
    WorkItemDoDSchema.parse(result); // schema compliance
    assert.deepEqual(result.deterministicConstraints.requiredDocSections, [
      'Implementation Record',
      'Status',
    ]);
    assert.deepEqual(result.deterministicConstraints.requiredFiles, ['src/my-module.ts']);
    assert.equal(result.semanticProperties[0].property, 'Voice');
  });

  test('returns null for malformed JSON inside dod-json block', () => {
    const doc = '## Success Criteria\n\n```dod-json\n{ invalid json }\n```\n';
    assert.equal(parseWorkItemDoD(doc), null);
  });

  test('returns DoD with sub-field defaults for empty block {}', () => {
    const doc = '## Success Criteria\n\n```dod-json\n{}\n```\n';
    const result = parseWorkItemDoD(doc);
    assert.ok(result !== null);
    assert.deepEqual(result.deterministicConstraints.requiredDocSections, []);
    assert.deepEqual(result.deterministicConstraints.requiredFiles, []);
    assert.deepEqual(result.semanticProperties, []);
  });
});

describe('safeParseWorkItemDoD', () => {
  test('returns null for non-existent file path (no throw)', () => {
    assert.equal(safeParseWorkItemDoD('/nonexistent/path/doc.md'), null);
  });

  test('returns parsed DoD for a real file with a dod-json block', () => {
    const tmp = mkdtempSync(join(tmpdir(), 'dod-test-'));
    const docPath = join(tmp, 'task.md');
    writeFileSync(docPath, DOC_WITH_BLOCK);
    const result = safeParseWorkItemDoD(docPath);
    assert.ok(result !== null);
    assert.deepEqual(result.deterministicConstraints.requiredDocSections, [
      'Implementation Record',
      'Status',
    ]);
    rmSync(tmp, { recursive: true, force: true });
  });
});
```

**Run:** `node --import tsx --test src/mastra/pipeline/state/work-item-dod.spec.ts`

### Phase 2: Add `workItemDod` to `workItemStateExtensionSchema`

**File to modify:** `src/mastra/pipeline/state/work-item-extension.ts`

Add at the top of the imports block:
```typescript
import { WorkItemDoDSchema } from './work-item-dod';
```

Append to `workItemStateExtensionSchema` (after all existing fields — additive-only):
```typescript
  /** Schema-driven Definition of Done parsed from the work-item document's `## Success Criteria`
   *  `dod-json` block (task.27). Absent = Static Gate uses docHeadings / hardcoded defaults.
   *  Applies to both develop-task and develop-story pipelines. */
  workItemDod: WorkItemDoDSchema.optional(),
```

After editing, `developStoryStateSchema` includes this field automatically — it is a direct alias of `workItemPipelineStateSchema` (review I2). A `tsc --noEmit` check that the `setState({ ..., workItemDod })` in Phase 3b compiles is sufficient.

### Phase 3a: Wire into `resolveTaskStep`

**File to modify:** `src/mastra/pipelines/develop-task/resolve-task-step.ts`

Add to imports (no `import path` needed — review C1):
```typescript
import { safeParseWorkItemDoD } from '../../pipeline/state/work-item-dod';
```

In the `execute` function, immediately before the success-path `setState` call, insert:
```typescript
// resolved.taskFile is ALREADY absolute (resolvedAbs, resolve-task.ts:264) — no path.join (review C1)
const workItemDod = safeParseWorkItemDoD(resolved.taskFile) ?? undefined;
```

Add `workItemDod` to the `setState` spread:
```typescript
await setState({
  ...state,
  resolvedTaskFile: resolved.taskFile,   // existing
  taskId: resolved.taskId,               // existing
  // ... all existing fields ...
  workItemDod,                           // NEW — undefined when no dod-json block
  currentStage: 'resolve-task',
});
```

**Verification:** `tsc --noEmit` should confirm `workItemDod` is a valid field on `developTaskStateSchema` (which extends `workItemPipelineStateSchema` → `workItemStateExtensionSchema`).

### Phase 3b: Wire into `resolveStoryStep`

**File to modify:** `src/mastra/pipelines/develop-story/resolve-story-step.ts`

Identical addition — only the file path source differs:

```typescript
import { safeParseWorkItemDoD } from '../../pipeline/state/work-item-dod';
```

```typescript
// In execute(), before setState:
// resolved.storyFile is ALREADY absolute (resolvedAbs) — no path.join (review C1)
const workItemDod = safeParseWorkItemDoD(resolved.storyFile) ?? undefined;

await setState({
  ...state,
  resolvedStoryFile: resolved.storyFile,   // existing
  storyDir: resolved.storyDir,             // existing
  epicId: resolved.epicId,                 // existing
  storyId: resolved.storyId,              // existing
  epicBranch: resolved.epicBranch,         // existing
  storyBranch,                             // existing
  currentStage: 'resolve-story',           // existing
  workItemDod,                             // NEW
});
```

**Verification:** After editing, run `tsc --noEmit`. `developStoryStateSchema` is a direct alias of `workItemPipelineStateSchema` (`develop-story/state.ts:21`, review I2), so `workItemDod` is present automatically and `setState({ ..., workItemDod })` compiles without any change to `state.ts`.

### Phase 4: Update Step 2c in `qa-loop-body-step.ts`

**File to modify:** `src/mastra/pipeline/loops/qa-loop-body-step.ts`

In Step 2c, find the existing inline `runStaticGate` call at `qa-loop-body-step.ts:556-560` and **prepend** a `workItemDod` priority. Key corrections vs. the original plan draft:
- `docHeadings` is a **request-context** read (`requestContext.get('docHeadings')`), NOT `state.docHeadings` (which does not exist — review C2).
- There is no `state.taskDod` to "replace" — Task 26 added no DoD field (review C3).
- The doc-path variable is `storyFileAbs`, not `staticDocPath` (review I3).
- `requiredFiles` are resolved clone-rooted against `workingDir` (review I1).

```typescript
// Before (actual Task 26 code at qa-loop-body-step.ts:556-560):
const docHeadings = requestContext.get('docHeadings') as Record<string, string> | undefined;
const staticVerdict = runStaticGate(storyFileAbs, {
  requiredDocSections: docHeadings
    ? Object.values(docHeadings)
    : ['Success Criteria', 'Implementation Record', 'Status'],
});

// After (Task 27 — workItemDod takes priority; fallback byte-identical to Task 26):
const docHeadings = requestContext.get('docHeadings') as Record<string, string> | undefined;
const fallbackConstraints = {
  requiredDocSections: docHeadings
    ? Object.values(docHeadings)
    : ['Success Criteria', 'Implementation Record', 'Status'],
};
const dodConstraints = state.workItemDod?.deterministicConstraints;
const staticConstraints = dodConstraints
  ? {
      requiredDocSections: dodConstraints.requiredDocSections,
      requiredFiles: dodConstraints.requiredFiles.map((f) =>
        path.isAbsolute(f) ? f : path.join(workingDir, f),
      ),
    }
  : fallbackConstraints;
const staticVerdict = runStaticGate(storyFileAbs, staticConstraints);
```

The fallback (when `state.workItemDod` is `undefined`) is byte-equivalent to the Task 26 implementation — `requestContext.get('docHeadings')` is preserved. `path` and `workingDir` are already in scope at this site.

**New spec case (review I1):** assert that a relative `requiredFiles` entry (e.g. `src/foo.ts`) is resolved against `workingDir` before the `existsSync` check — `static-gate.ts:44` checks the raw path, and a relative path would otherwise resolve against the server cwd and falsely FAIL into a terminal HALT.

## Key Patterns and References

- **Naming:** `WorkItemDoD` follows the established naming convention: `workItem` prefix for shared layer constructs that apply to both task and story (cf. `workItemPipelineStateSchema`, `workItemStateExtensionSchema`, `WorkItemDescriptor`, `workItemBranch`).
- **`safeParseWorkItemDoD`** — the fs-wrapper pattern is a new export. Both resolve steps call this wrapper (not `parseWorkItemDoD` directly) to keep filesystem I/O errors contained.
- **Additive state field ordering** — `workItemDod` must be the last field in `workItemStateExtensionSchema`. Never insert between existing fields (CR2 — existing snapshot deserialization order must be preserved).
- **Task 23 pattern** — Pure, type-strip-safe module with co-located spec. `work-item-dod.ts` follows the same established pattern as `resolve-work-item-common.ts`.
- **`z.object({}).default({})`** — Critical for `deterministicConstraints`. Without `.default({})`, `WorkItemDoDSchema.parse({})` would fail to populate the nested sub-fields. With it, an empty `dod-json` block `{}` produces a fully valid `WorkItemDoD` with all arrays defaulted to `[]`.

## Testing Approach

- **Phase 1 spec** — 8 tests total (6 `parseWorkItemDoD` + 2 `safeParseWorkItemDoD`). All run in < 200ms. Real temp files used for `safeParseWorkItemDoD` integration cases.
- **Phase 3b regression** — Run `resolveStoryStep`'s existing harness (if any) after the edit. The existing tests assert on other state fields; `workItemDod` being `undefined` (no dod-json block in test fixture) is correct and should not affect them.
- **Full suite** — `npm test` after Phase 4 is the final gate. Watch for any snapshot-deserialization test that might check `workItemStateExtensionSchema` field count or shape.
