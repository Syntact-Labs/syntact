---
id: story.2.1.plan
title: "Implementation Plan: Install & wire LibSQL default store"
type: plan
story-ref: story.2.1.libsql-default-store.md
---

# Implementation Plan: Install & wire LibSQL default store

> Requirements and acceptance criteria: [story.2.1.libsql-default-store.md](story.2.1.libsql-default-store.md)

## Overview

Install `@mastra/libsql@latest`, then add a single additive `storage` key to the existing
`new Mastra({...})` call in `src/mastra/index.ts`, pointing a `LibSQLStore` at a bare
`file:./mastra.db` (which resolves under `src/mastra/public/`, the `mastra dev` cwd). The `agents`
registration is left untouched. Verification is `tsc --noEmit` plus a Studio load of the unchanged
`weatherAgent`.

> **Note (reconciled 2026-06-02):** this scope shipped under Story 2.2 as the `default` arm of the
> `MastraCompositeStore`. The shipped `url` is the bare `file:./mastra.db` — not the
> `file:./src/mastra/public/mastra.db` originally drafted here — because `mastra dev` runs with
> cwd = `src/mastra/public/`. The code blocks below have been corrected to the shipped form.

> **Verify-before-wire.** Every code shape below is transcribed from the embedded docs of the
> installed `@mastra/core` (`node_modules/@mastra/core/dist/docs/references/reference-storage-libsql.md`).
> After `npm install @mastra/libsql@latest`, re-confirm the `LibSQLStore` import path and constructor
> options against the **installed** `@mastra/libsql` package before committing — this mirrors the
> API-drift discipline that resolved Story 1.4's `createTool.execute` surprise.

## Task-by-Task Implementation Guide

### Task 1: Install `@mastra/libsql` at `@latest`

**Command:**

```bash
npm install @mastra/libsql@latest
```

**Verify:**

- `package.json#dependencies` now lists `@mastra/libsql` alongside `@mastra/core` and `zod`.
- `package-lock.json` updated — stage and commit it with the change.
- Record the resolved version (e.g. `npm ls @mastra/libsql`) in the story's **Completion Notes**.
  `tech-stack.md` documents `^1.11.1`; if `@latest` resolves to something else, that is a known,
  intentional divergence for the **Epic 5** reconciliation (FR16) — do not "fix" `tech-stack.md` here.

### Task 2: Register `LibSQLStore` as the default store

**File to modify:**

- `src/mastra/index.ts` — add one import and one `storage` key. Nothing else changes.

**Current state** (`src/mastra/index.ts`):

```typescript
import { Mastra } from '@mastra/core/mastra';
import { weatherAgent } from './agents/weather-agent';

// Single composition root. Later epics extend this constructor argument
// additively (storage, logger, observability, scorers, editor) without
// mutating the `agents` entry.
export const mastra = new Mastra({
  agents: { weatherAgent },
});
```

**Target state** (additive — `agents` line unchanged):

```typescript
import { Mastra } from '@mastra/core/mastra';
import { LibSQLStore } from '@mastra/libsql';
import { weatherAgent } from './agents/weather-agent';

// Single composition root. Later epics extend this constructor argument
// additively (storage, logger, observability, scorers, editor) without
// mutating the `agents` entry.
export const mastra = new Mastra({
  agents: { weatherAgent },
  // LibSQL default store — durable runtime state under src/mastra/public/ (git-ignored).
  // Story 2.2 wraps this in a MastraCompositeStore with a DuckDB `observability` domain.
  // Bare `file:./mastra.db` — resolves under src/mastra/public/ because `mastra dev`
  // runs with cwd = src/mastra/public/ (do NOT prefix with src/mastra/public/).
  storage: new LibSQLStore({
    id: 'mastra-storage',
    url: 'file:./mastra.db',
  }),
});
```

**Notes:**

- Import `LibSQLStore` from the **package root** `@mastra/libsql` — adapters are standalone packages,
  not `@mastra/core/*` subpaths. (`Mastra` stays on the `@mastra/core/mastra` subpath.)
- `new Mastra({ storage })` calls `storage.init()` automatically — it creates the LibSQL core schema
  on first boot. No manual `init()` call.
- Keep the `agents: { weatherAgent }` entry exactly as-is (IV2). The diff should add lines only.

### Task 3: Verify type-check, DB location, and git-ignore

**Type-check (AC2 gate):**

```bash
npx tsc --noEmit   # expect zero errors
```

**Studio load (AC1 / IV1):**

```bash
npm run dev        # mastra dev — Studio on http://localhost:4111
```

- Confirm the instance boots with no storage error and the `weatherAgent` still appears.
- Invoke the agent ("What's the weather in London?") to confirm load+run is intact. (Needs
  `GOOGLE_API_KEY` in `.env` — see the runbook; the router reads `GOOGLE_API_KEY`, not
  `GOOGLE_GENERATIVE_AI_API_KEY`.)

**DB location + git-ignore (AC2):**

```bash
git status        # the generated src/mastra/public/*.db must NOT show as untracked
ls src/mastra/public/   # confirm the *.db materialized here
```

- If the `*.db` appears anywhere other than `src/mastra/public/`, the `file:` URL resolved against an
  unexpected CWD. Adjust the `url` until the file lands under `src/mastra/public/` (where the Epic 1
  `.gitignore` glob `src/mastra/public/*.db` already covers it). **Do not** add a new ignore entry for
  a stray path.

## Key Patterns and References

- **Embedded docs (source of truth):**
  `node_modules/@mastra/core/dist/docs/references/reference-storage-libsql.md` (constructor, options,
  auto-`init()`), `reference-storage-composite.md` (Story 2.2 forward-context),
  `reference-core-getStorage.md` (`mastra.getStorage()` → `MastraCompositeStore | undefined`).
- **Additive registration** convention: `source-tree.md#registration`, `coding-standards.md#registration`.
- **Import/style** convention: `coding-standards.md#modules-imports` (ESM, extension-less, named exports).
- **Runbook** for the Studio boot/invoke flow: `docs/runbooks/run-mastra-server.md`.
- **Forward-context (Story 2.2, do not implement now):** the composite shape will be
  `storage: new MastraCompositeStore({ id: 'composite-storage', default: <this LibSQLStore>, domains: { observability: new DuckDBStore().observability } })`. Wiring the LibSQL store as a named
  `default` candidate now keeps 2.2 a clean wrap. [reference-storage-duckdb.md#usage]

## Testing Approach

- **No automated tests** — `npm test` is a stub and a test runner is out of scope for the project at
  this stage. The gates are `npx tsc --noEmit` (type-clean) and the manual Studio load/invoke above.
- No `.spec.ts` files are added.
- Regression surface is the single `index.ts` diff; the `git diff` must show an additive change only.
