---
id: story.4.3.plan
title: "Implementation Plan: MastraEditor"
type: plan
story-ref: story.4.3.mastra-editor.md
---

# Implementation Plan: MastraEditor

> Requirements and acceptance criteria: [story.4.3.mastra-editor.md](story.4.3.mastra-editor.md)

## Overview

Install `@mastra/editor` at `@latest`, verify its exported `MastraEditor` class against the installed
type definitions, then add a single additive `editor: new MastraEditor()` key to `src/mastra/index.ts`.
Gate on `npx tsc --noEmit` + Studio load. This is the smallest change in Epic 4: no new directory, no
new source file — just one import line and one constructor key.

## Task-by-Task Implementation Guide

### Task 1: Install `@mastra/editor` at `@latest`

**Files to modify:**
- `package.json` — `@mastra/editor` added under `dependencies`
- `package-lock.json` — updated automatically by npm

**Exact command:**
```bash
npm install @mastra/editor@latest
```

**After install:**
- Run `cat package.json | grep @mastra/editor` to confirm the entry and note the installed semver.
- Record the installed version in the Dev Agent Record — `tech-stack.md` targets `^0.9.0`; flag any
  major/minor divergence for Epic 5 (FR16).

---

### Task 2: Verify the installed API before wiring

This task exists because the epic's Primary Risk is API drift. Do not skip it.

**Files to read (post-install):**

1. Locate the package entry point:
   ```bash
   cat node_modules/@mastra/editor/package.json | grep -E '"exports"|"main"|"types"'
   ```
2. Read the primary type file (typically `dist/index.d.ts`):
   ```bash
   cat node_modules/@mastra/editor/dist/index.d.ts
   ```

**What to confirm:**

| Check | Expected | Action if wrong |
|-------|----------|-----------------|
| `MastraEditor` is a named export | `export declare class MastraEditor ...` or re-export | Find the correct export name/path |
| `MastraEditor` accepts zero-arg constructor | All config fields optional | Add minimal required config |
| `MastraEditor` implements `IMastraEditor` | Class declaration or `implements IMastraEditor` | Note divergence, check if `editor:` field still type-checks |
| Import path | `@mastra/editor` (package root) | Adjust to subpath if needed |

**Pre-read reference** (already confirmed in installed `@mastra/core@1.37.1`):
- `IMastraEditor` interface lives in `@mastra/core/editor`
- `Mastra` constructor has `editor?: IMastraEditor`
- `MastraEditorConfig` — all fields optional

---

### Task 3: Wire `MastraEditor` on the Mastra instance

**File to modify:** `src/mastra/index.ts`

**Current state of the file** (as of Epic 3 completion):
```typescript
import { Mastra } from '@mastra/core/mastra';
import { MastraCompositeStore } from '@mastra/core/storage';
import { LibSQLStore } from '@mastra/libsql';
import { DuckDBStore } from '@mastra/duckdb';
import { Observability, MastraStorageExporter, MastraPlatformExporter } from '@mastra/observability';
import { PinoLogger } from '@mastra/loggers';
import { weatherAgent } from './agents/weather-agent';

export const mastra = new Mastra({
  agents: { weatherAgent },
  storage: new MastraCompositeStore({ ... }),
  logger: new PinoLogger({ ... }),
  observability: new Observability({ ... }),
});
```

**If Stories 4.1 and/or 4.2 have also landed**, the file will additionally have imports and keys for
`Memory`/`weatherScorer`. The pattern is the same regardless — append the new import line and key.

**Change — add import line** (after the last existing import):
```typescript
import { MastraEditor } from '@mastra/editor'; // adjust path if Task 2 reveals a subpath
```

**Change — add `editor:` key** (inside the `new Mastra({ ... })` call, after the last existing key):
```typescript
  editor: new MastraEditor(),
```

**Full resulting constructor shape** (Epic 3 baseline + this story):
```typescript
export const mastra = new Mastra({
  agents: { weatherAgent },
  storage: new MastraCompositeStore({
    id: 'composite-storage',
    default: new LibSQLStore({ id: 'mastra-storage', url: 'file:./mastra.db' }),
    domains: {
      observability: new DuckDBStore({ path: './observability.duckdb' }).observability,
    },
  }),
  logger: new PinoLogger({ name: 'Mastra', level: 'info' }),
  observability: new Observability({ configs: { default: { serviceName: 'syntact', exporters: [...] } } }),
  // Story 4.1 memory key here if landed
  // Story 4.2 scorers key here if landed
  editor: new MastraEditor(),           // ← this story's additive key
});
```

**CRITICAL — do NOT mutate existing keys.** Only append the new import and constructor key.

**If `MastraEditor` requires a config argument** (discovered in Task 2):
- Pass the minimal valid object, e.g. `new MastraEditor({})` or with the one required field.
- Document the required field in the Dev Agent Record.

---

### Task 4: Gate — type-check, Studio, regression

**Step 4a — type-check:**
```bash
npx tsc --noEmit
```
Expected: zero errors. If there are errors, re-read `node_modules/@mastra/editor/dist/index.d.ts` and
correct the import path or constructor call — do NOT suppress errors with `@ts-ignore`.

**Step 4b — Studio boot:**
```bash
npm run dev
```
Expected: server starts at `http://localhost:4111` with no crash. In the terminal output, look for any
`[MastraEditor]` error lines.

**Step 4c — Studio UI:**
- Open `http://localhost:4111`
- Navigate to the Editor or Workspaces section in the left sidebar
- Confirm the editor panel renders (no "editor not configured" message; no 500 error)

**Step 4d — regression check:**
- Confirm `weatherAgent` appears in Studio's Agents list and can be invoked
- Confirm the composite store, logger, observability are intact (no boot errors from prior registrations)
- If Stories 4.1/4.2 are landed: confirm memory multi-turn and scorer panel still work

## Key Patterns and References

- **Install-verify-wire-gate cycle**: established in Story 3.1 (`@mastra/observability`) and reinforced
  in Story 4.1 (`@mastra/memory`) and Story 4.2 (`@mastra/evals`). Always read installed types before
  wiring. [Source: git log 6dd5cc8, 74f85bc]
- **Additive-only registration**: `index.ts` uses `new Mastra({ ... })` as a single composition root.
  Adding `editor:` must not change any existing key. [Source: source-tree.md#registration]
- **Version recording**: note the actual `@latest` version in the Dev Agent Record; `tech-stack.md`
  targets `^0.9.0`. Major/minor divergence → Epic 5 FR16 item. [Source: tech-stack.md#frameworks--libraries]

## Testing Approach

No automated test runner is configured. Verification is:

1. `npx tsc --noEmit` — type-clean gate (AC2/NFR1)
2. Studio boot and manual UI check — editor loads, no regression (AC2/IV1)

No `.spec.ts` files are added for this story.

## Version Divergence Escalation

If the installed `@mastra/editor@latest` version differs significantly from `^0.9.0`:
- Note the actual version in Dev Agent Record
- Note any API differences found in Task 2
- Do NOT attempt to reconcile `tech-stack.md` here — that is Epic 5 (FR16)
- Complete the story if the wiring compiles and Studio loads; flag the divergence as an Epic 5 item
