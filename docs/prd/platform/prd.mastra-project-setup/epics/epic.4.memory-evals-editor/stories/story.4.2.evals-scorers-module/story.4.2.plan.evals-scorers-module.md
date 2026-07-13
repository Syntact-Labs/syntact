---
id: story.4.2.plan
title: "Implementation Plan: Evals/Scorers Module"
type: plan
story-ref: story.4.2.evals-scorers-module.md
---

# Implementation Plan: Evals/Scorers Module

> Requirements and acceptance criteria: [story.4.2.evals-scorers-module.md](story.4.2.evals-scorers-module.md)

## Overview

Install `@mastra/evals@latest`, verify the installed API surface, create `src/mastra/scorers/weather-scorer.ts` using the `createScorer` fluent builder, and register the scorer on the `Mastra` instance additively in `src/mastra/index.ts`. Gate on `tsc --noEmit` + Studio visibility.

## Task-by-Task Implementation Guide

### Task 1: Install `@mastra/evals`

**Command:**
```bash
npm install @mastra/evals@latest
```

**Verify:**
```bash
# Confirm the dep is in package.json dependencies (not devDependencies)
grep "@mastra/evals" package.json

# Note the installed version for the Dev Agent Record / FR16 divergence tracking
node -e "console.log(require('./node_modules/@mastra/evals/package.json').version)"
```

**Expected outcome:** `@mastra/evals` appears in `package.json#dependencies`; `package-lock.json` updated.

---

### Task 2: Verify the installed API

**File to read first:**
```bash
# Find the primary types entry
node -e "const p = require('./node_modules/@mastra/evals/package.json'); console.log(JSON.stringify(p.exports, null, 2))"

# Then read the types file indicated by exports['.'].types (or '.'):
cat node_modules/@mastra/evals/dist/index.d.ts
```

**Decision tree:**

1. **Does `@mastra/evals` export `createScorer`?**
   - Yes → use `import { createScorer } from '@mastra/evals'`
   - No → use `import { createScorer } from '@mastra/core/evals'` (already confirmed available)

2. **Does `@mastra/evals` (or `@mastra/scorers`) export pre-built scorer classes?**
   - The installed `@mastra/core@1.37.1` JSDoc imports pre-built scorers (`HelpfulnessScorer`, `AccuracyScorer`, `RelevanceScorer`) from **`@mastra/scorers`**, not `@mastra/evals`. If you want a pre-built scorer, look in `@mastra/scorers`.
   - If a fitting pre-built scorer exists, consider using it instead of a custom heuristic.
   - If not, implement the heuristic shown in Task 3 below. (The custom heuristic needs only `createScorer` from `@mastra/core/evals`, so neither pre-built package is strictly required for this story.)

3. **Does the `Mastra({ scorers: ... })` type accept `MastraScorer` directly or only via `{ scorer: MastraScorer }`?**
   - Confirmed from installed `@mastra/core@1.37.1`: the constructor field is `scorers?: TScorers` with `TScorers extends Record<string, MastraScorer<any,any,any,any>>` — it accepts **bare `MastraScorer` instances directly**.
   - Register WITHOUT a wrapper: `{ weatherScorer }`. Do NOT use `{ weatherScorer: { scorer: weatherScorer } }` — that fails `tsc --noEmit`.
   - The `MastraScorerEntry = { scorer; sampling? }` type exists in `@mastra/core/evals/base.d.ts` but is consumed by `mastra.addScorer()` / the runtime scorer cache — it is NOT the constructor's `scorers` map shape. [Source: node_modules/@mastra/core/dist/mastra/index.d.ts#line-68,#line-170,#listScorers-JSDoc]

**Document findings** in the Dev Agent Record before proceeding.

---

### Task 3: Create `src/mastra/scorers/weather-scorer.ts`

**New file:** `src/mastra/scorers/weather-scorer.ts`

The `scorers/` directory does not yet exist — the file creation will create it.

**Template (adjust import path based on Task 2 findings):**

```typescript
import { createScorer } from '@mastra/core/evals'; // or '@mastra/evals' — per Task 2

export const weatherScorer = createScorer({
  id: 'weather-scorer',
  description: 'Scores weather agent responses for content completeness and domain relevance',
}).generateScore(({ run }) => {
  const text = typeof run.output === 'string'
    ? run.output
    : JSON.stringify(run.output ?? '');

  const hasContent = text.length > 20;
  const hasWeather = /weather|temperature|forecast|degrees|rain|sun|cloud|humid|wind/i.test(text);

  if (hasContent && hasWeather) return 1;
  if (hasContent) return 0.5;
  return 0;
});
```

**Conventions to follow:**
- Named export (`export const`), not default export [Source: coding-standards.md#naming]
- Extension-less relative imports if any are added later [Source: coding-standards.md#modules--imports]
- File name: `weather-scorer.ts` (kebab-case, `-scorer.ts` suffix) [Source: coding-standards.md#naming]

**If `@mastra/evals` provides a pre-built scorer that fits** (e.g. a keyword or output-length scorer), prefer it:
```typescript
import { SomePreBuiltScorer } from '@mastra/evals'; // adjust to actual export name

export const weatherScorer = new SomePreBuiltScorer({
  id: 'weather-scorer',
  description: '...',
  // ... per pre-built scorer config shape
});
```

Document the chosen approach in the Dev Agent Record.

---

### Task 4: Register on the Mastra instance

**File to modify:** `src/mastra/index.ts`

**Current state of `index.ts` imports** (as of the develop branch, pre-story-4.2):
```typescript
import { Mastra } from '@mastra/core/mastra';
import { MastraCompositeStore } from '@mastra/core/storage';
import { LibSQLStore } from '@mastra/libsql';
import { DuckDBStore } from '@mastra/duckdb';
import { Observability, MastraStorageExporter, MastraPlatformExporter } from '@mastra/observability';
import { PinoLogger } from '@mastra/loggers';
import { weatherAgent } from './agents/weather-agent';
// (possibly: import { Memory } from '@mastra/memory' if Story 4.1 landed)
```

**Add** (after existing imports):
```typescript
import { weatherScorer } from './scorers/weather-scorer';
```

**Current `Mastra({...})` call** has: `agents`, `storage`, `logger`, `observability`.

**Add `scorers` additively** — the `Mastra({...})` call after the change:
```typescript
export const mastra = new Mastra({
  agents: { weatherAgent },               // unchanged
  storage: new MastraCompositeStore({ ... }), // unchanged
  logger: new PinoLogger({ ... }),        // unchanged
  observability: new Observability({ ... }), // unchanged
  // (memory: { ... } if Story 4.1 landed — unchanged)
  scorers: {                              // NEW — additive only
    weatherScorer,                        // bare MastraScorer instance (NOT { scorer: ... })
  },
});
```

**Do NOT touch** any of the existing keys. The `scorers:` entry is purely additive.

---

### Task 5: Verify type-check and Studio visibility

**Step 1 — type-check:**
```bash
npx tsc --noEmit
```
Expected: zero errors. If TypeScript errors appear, re-read the installed `@mastra/evals` and `@mastra/core` types — most likely the import path or `MastraScorerEntry` shape is off.

**Step 2 — boot Studio:**
```bash
npm run dev
```
Open `http://localhost:4111`. Confirm:
- No boot error in the terminal
- All previously-wired entries still work (agents, storage, logger, observability; memory if Story 4.1 landed)
- The Evals or Scorers section in Studio shows `weather-scorer` with its description

**Step 3 — update Dev Agent Record:**
- Record installed `@mastra/evals` version
- Confirm whether version matches `tech-stack.md`'s `^1.2.2` — if not, flag for Epic 5 (FR16)
- Note the actual import path used for `createScorer`
- Note whether a pre-built scorer or custom heuristic was used

## Key Patterns and References

**Install-verify-wire-gate pattern** (established in Stories 3.1 and 3.2):
1. `npm install <pkg>@latest`
2. Read `node_modules/<pkg>/dist/index.d.ts` for actual API shape
3. Wire using the confirmed API (never from memory)
4. `npx tsc --noEmit` + Studio load before declaring done

**Additive registration** (source-tree.md#registration):
- `src/mastra/index.ts` is the single composition root
- New scorers are registered on the `Mastra({...})` instance under the `scorers:` key
- Never modify existing `agents`, `storage`, `logger`, `observability` entries

**Instance `scorers` shape** (from installed `@mastra/core@1.37.1`):
```typescript
// Constructor field — register BARE scorers:
scorers?: Record<string, MastraScorer<any, any, any, any>>
// e.g. new Mastra({ scorers: { weatherScorer } })
```
The `MastraScorerEntry = { scorer; sampling? }` type also exists in `@mastra/core/evals`, but it is used by `mastra.addScorer()` / the runtime scorer cache — NOT the `Mastra({ scorers })` constructor map.

**`createScorer` fluent builder** (minimum viable scorer):
```typescript
createScorer({ id: 'foo', description: 'bar' })
  .generateScore(({ run }) => { /* return number */ })
```

## Testing Approach

- No test runner is configured in this project. All verification is manual.
- Type-check: `npx tsc --noEmit` → zero errors
- Manual Studio check: scorer visible in Evals/Scorers panel, no boot error, no regression
- `git status` is not needed for this story (no runtime DBs are created by scorers)
