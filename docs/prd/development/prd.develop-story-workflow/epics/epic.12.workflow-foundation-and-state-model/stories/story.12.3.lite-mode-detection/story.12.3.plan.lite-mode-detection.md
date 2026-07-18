---
id: story.12.3.plan
title: "Implementation Plan: Lite-mode detection tool"
type: plan
story-ref: story.12.3.lite-mode-detection.md
---

# Implementation Plan: Lite-mode detection tool

> Requirements and acceptance criteria: [story.12.3.lite-mode-detection.md](story.12.3.lite-mode-detection.md)

## Overview

Replace the Story-10.1 stub `decideLiteMode(approvalGates)` with the deterministic FR3 three-condition
rule (`risk_level` low/absent **AND** `< 3` Tasks **AND** single-module scope), derived from the resolved
story file by a new pure, strip-types-safe parser module. The wrapper step is re-wired to feed those
derived inputs into the rule while leaving the Story-10.5 `hasSuccessCriteriaTable`/`acCount` emission and
the non-blocking `{ ok: true }` contract byte-for-byte intact. No graph re-shape, no schema change.

## Task-by-Task Implementation Guide

### Task 1: Replace the stub `decideLiteMode` with the FR3 rule

**Files to modify:**
- `src/mastra/workflows/develop-story/steps/detect-lite-mode.ts` — swap the signature + body.

**Exact changes** (current → new):

```ts
// CURRENT (Story 10.1 stub)
export function decideLiteMode(approvalGates: readonly unknown[] | undefined): PipelineMode {
  return (approvalGates?.length ?? 0) === 0 ? 'lite' : 'standard';
}
```

```ts
// NEW — FR3 three-condition rule. Pure, import-free (strip-types-safe).
export interface LiteModeInputs {
  /** lowercased `risk_level` frontmatter value; undefined when the field is absent. */
  riskLevel?: string;
  /** count of top-level Tasks under `## Tasks / Subtasks`. */
  taskCount: number;
  /** count of distinct module roots referenced by the Dev-Notes File Locations. */
  moduleCount: number;
}

/**
 * FR3 lite-mode rule: `lite` ⟺ risk_level low/absent AND <3 Tasks AND single-module scope.
 * Any condition failing → `standard` (the default). [Source: prd §FR3; develop-pipeline-lite-mode.md]
 */
export function decideLiteMode(inputs: LiteModeInputs): PipelineMode {
  const riskOk = inputs.riskLevel === undefined || inputs.riskLevel.toLowerCase() === 'low';
  const tasksOk = inputs.taskCount < 3;
  const moduleOk = inputs.moduleCount === 1;
  return riskOk && tasksOk && moduleOk ? 'lite' : 'standard';
}
```

Keep `export type PipelineMode = 'lite' | 'standard';` and the file's no-import / no-fs property.

### Task 2: Deterministic story-doc parsers

**Files to add:**
- `src/mastra/workflows/develop-story/steps/lite-mode-inputs.ts` — pure parsers, injected `FileReader`.

**Shape:**

```ts
import type { LiteModeInputs } from './detect-lite-mode';

export type FileReader = (file: string) => string;

// ── risk_level ──────────────────────────────────────────────────────────────
export function parseRiskLevel(content: string): string | undefined {
  // frontmatter line: risk_level: "low"  |  risk_level: low
  const m = content.match(/^\s*risk_level:\s*["']?([A-Za-z]+)["']?\s*$/m);
  return m ? m[1].toLowerCase() : undefined;
}

// ── top-level Task count ─────────────────────────────────────────────────────
export function parseTaskCount(content: string): number {
  const section = sliceSection(content, /^##\s+tasks\s*\/\s*subtasks\s*$/im);
  if (!section) return 0;
  // top-level checkboxes only: line begins with "- [ ] Task" or "- [x] Task"
  // (subtasks are indented "  - [ ]" — the leading "- " anchor excludes them).
  const matches = section.match(/^- \[[ xX]\]\s+\*?\*?Task\b/gm);
  return matches?.length ?? 0;
}

// ── module breadth ───────────────────────────────────────────────────────────
const MODULE_PREFIXES = [/^(apps\/[^/]+)/, /^(packages\/[^/]+)/, /^(libs\/[^/]+)/, /^(src\/[^/]+\/[^/]+)/, /^(src\/[^/]+)/];

export function moduleRoot(path: string): string {
  const p = path.replace(/^\.?\//, '');
  for (const re of MODULE_PREFIXES) {
    const m = p.match(re);
    if (m) return m[1];
  }
  return p; // fallback: the path itself (counts as its own module)
}

export function parseModuleCount(content: string): number {
  // File Locations is a ### subsection of ## Dev Notes — slice at the next ### OR ## (NOT ## only,
  // which would over-capture paths from later Dev-Notes subsections and inflate the count).
  const section = sliceSubsection(content, /^###\s+file locations\s*$/im);
  if (!section) return 1; // no File-Locations subsection → treat as single (in-scope)
  // extract code-spanned paths like `src/mastra/.../foo.ts`
  const paths = [...section.matchAll(/`([^`]+\.[a-z]{1,4})`/gi)].map((m) => m[1]).filter((s) => s.includes('/'));
  if (paths.length === 0) return 1;
  const roots = new Set(paths.map(moduleRoot));
  return roots.size;
}

// ── helpers ──────────────────────────────────────────────────────────────────
function sliceSection(content: string, header: RegExp): string | undefined {
  const m = content.match(header);
  if (!m) return undefined;
  const start = content.indexOf(m[0]) + m[0].length;
  const rest = content.slice(start);
  const next = rest.match(/^##\s/m); // stop at the next level-2 heading
  return next ? rest.slice(0, next.index) : rest;
}

// Like sliceSection but stops at the next ### OR ## — use for ### subsections (e.g. File Locations)
// so the slice does not bleed into sibling Dev-Notes subsections.
function sliceSubsection(content: string, header: RegExp): string | undefined {
  const m = content.match(header);
  if (!m) return undefined;
  const start = content.indexOf(m[0]) + m[0].length;
  const rest = content.slice(start);
  const next = rest.match(/^#{2,3}\s/m); // stop at the next ## or ### heading
  return next ? rest.slice(0, next.index) : rest;
}

export function parseLiteModeInputs(content: string): LiteModeInputs {
  return {
    riskLevel: parseRiskLevel(content),
    taskCount: parseTaskCount(content),
    moduleCount: parseModuleCount(content),
  };
}
```

> **Note on slicing for File Locations (resolved — review #1):** File Locations is a `###` subsection of
> `## Dev Notes`, so slicing at the next `##` would over-capture paths from later Dev-Notes subsections
> (the mermaid diagram, the "Read-only (reuse)" list, Manual Testing Steps) and inflate `moduleCount`.
> `parseModuleCount` therefore uses `sliceSubsection` (stops at the next `^###` **or** `^##`), defined in
> the helpers block above. Task counting keeps the `## `-only `sliceSection` (Tasks is a level-2 section).

### Task 3: Wire into `detectLiteModeStep`

**Files to modify:**
- `src/mastra/workflows/develop-story/steps/detect-lite-mode-step.ts`

**Exact changes** — replace lines 32-34 (the `getInitData`/approval-gates read) and feed the new inputs;
**keep lines 43-58 (Story-10.5 block + setState) intact**, reusing the one `content` read:

```ts
import { parseLiteModeInputs } from './lite-mode-inputs';
// ...
execute: async ({ state, setState }) => {
  const storyFileAbs = state.resolvedStoryFile;
  let hasSuccessCriteriaTable = false;
  let acCount = 0;
  let pipelineMode: 'lite' | 'standard' = 'standard'; // unreadable-file default: fail-safe (review #1 Q2)

  if (storyFileAbs && fs.existsSync(storyFileAbs)) {
    const content = fs.readFileSync(storyFileAbs, 'utf8');

    // FR3 three-condition classification (Story 12.3)
    pipelineMode = decideLiteMode(parseLiteModeInputs(content));

    // Story 10.5 — UNCHANGED AC-count signal (R3-24 / FR17)
    const acHeaderMatch = content.match(/^##\s+acceptance criteria\s*$/im);
    if (acHeaderMatch) {
      // ... existing lines 47-54 verbatim ...
    }
  }

  await setState({ ...state, pipelineMode, hasSuccessCriteriaTable, acCount, currentStage: 'detect-lite-mode' });
  return { ok: true as const, pipelineMode, hasSuccessCriteriaTable, acCount };
},
```

- Drop the `getInitData<{ approvalGates }>()` line and the `inputSchema` `approvalGates` expectation if
  nothing else reads it (the `z.object({}).passthrough()` inputSchema already tolerates extra keys, so no
  schema edit is required).
- The unreadable-file branch defaults `pipelineMode='standard'` (**fail-safe**: an undiagnosable story gets
  full QA depth, never the lighter path). The parsers run only inside the `fs.existsSync` branch — do not
  call `parseLiteModeInputs` on a missing file. Document it as a deliberate fail-safe. [review #1 Q2]

### Task 4: FR17 regression

No code change beyond Task 3's "leave the block intact". Re-run `lite-mode-check.spec.ts` and assert the
step output schema still carries `hasSuccessCriteriaTable`/`acCount`.

### Task 5: Verify

```bash
node --experimental-strip-types --test "src/**/detect-lite-mode.spec.ts"
node --experimental-strip-types --test "src/**/lite-mode-check.spec.ts"
npx tsc --noEmit
```

## Key Patterns and References

- **Injectable `FileReader`** — `src/mastra/tools/develop-story/story-status.ts:10-13,61-68` (the parsers
  follow this so the wrapper supplies `node:fs` and specs pass synthetic strings).
- **Section-slicing idiom** — the existing AC-count parser in `detect-lite-mode-step.ts:45-52` (match a
  heading, slice to the next heading, regex the body).
- **Pure-predicate + co-located spec** — `steps/lite-mode-check.ts` + `steps/lite-mode-check.spec.ts`,
  `steps/develop-loop-check.ts` + `.spec.ts` (single exported fn, `.ts` import extension, `node:test`).
- **Module taxonomy** — `docs/architecture/concepts/source-tree.md` (`src/mastra/{agents,tools,scorers,workflows}`;
  monorepo `apps`/`packages`/`libs` for portability).

## Testing Approach

Co-locate `steps/detect-lite-mode.spec.ts` (`node:test` + `node:assert/strict`, `.ts` imports). Cover:

**`decideLiteMode` truth table** (table-driven):

| riskLevel | taskCount | moduleCount | expected |
|-----------|-----------|-------------|----------|
| undefined | 2 | 1 | lite |
| 'low' | 0 | 1 | lite |
| 'Low' | 2 | 1 | lite |
| 'medium' | 2 | 1 | standard |
| 'high' | 1 | 1 | standard |
| undefined | 3 | 1 | standard |
| undefined | 5 | 1 | standard |
| 'low' | 2 | 2 | standard |
| 'medium' | 3 | 1 | standard (≥2 fail) |
| 'low' | 1 | 1 | lite |

Plus **every two-of-three pair → standard** (explicit per epic IV).

**Parsers** (synthetic markdown strings):
- `parseRiskLevel`: quoted/unquoted/absent/cased.
- `parseTaskCount`: 2 Tasks with 4 subtasks each → 2 (subtasks excluded); `**Task N:**` bold form; 0 when
  no Tasks section.
- `parseModuleCount`: all paths under `src/mastra/workflows/develop-story/steps/` → 1; paths spanning
  `src/mastra/agents` + `src/mastra/tools` → 2; `apps/a` + `libs/b` → 2; no File-Locations → 1.
- `moduleRoot`: unit-test each prefix branch.

**Constraint:** the spec imports only `./detect-lite-mode.ts` and `./lite-mode-inputs.ts` — never the
`createStep` wrapper (which pulls `@mastra/core` and breaks strip-types).
