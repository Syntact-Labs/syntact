---
id: story.2.2.plan
title: "Implementation Plan: Add DuckDB observability-domain store (composite)"
type: plan
story-ref: story.2.2.duckdb-observability-composite.md
---

# Implementation Plan: Add DuckDB observability-domain store (composite)

> Requirements and acceptance criteria: [story.2.2.duckdb-observability-composite.md](story.2.2.duckdb-observability-composite.md)

## Overview

Install `@mastra/duckdb@latest`, then replace Story 2.1's bare `storage: new LibSQLStore({...})` in
`src/mastra/index.ts` with a `MastraCompositeStore` whose `default` is the *same* LibSQL config and
whose `domains.observability` is a `DuckDBStore(...).observability` bound to a `*.duckdb` file under
`src/mastra/public/`. The `agents` registration is left untouched. Verification is `tsc --noEmit` plus
a Studio load of the unchanged `weatherAgent`.

> **Verify-before-wire.** Every code shape below is transcribed from the embedded docs of the
> installed `@mastra/core`
> (`node_modules/@mastra/core/dist/docs/references/reference-storage-composite.md` and
> `reference-storage-duckdb.md`). After `npm install @mastra/duckdb@latest`, re-confirm the
> `DuckDBStore` import path + constructor (`{ path }`), the `.observability` accessor, and
> `MastraCompositeStore`'s `{ id, default, domains }` shape against the **installed** packages before
> committing — this mirrors the API-drift discipline that resolved Story 1.4's `createTool.execute`
> surprise.

> **Prerequisite — Story 2.1.** This plan assumes `src/mastra/index.ts` already registers the LibSQL
> default from Story 2.1. If 2.1 is not yet merged when you implement this, do its work first
> (`npm install @mastra/libsql@latest` + the LibSQL `default`), then wrap.

## Task-by-Task Implementation Guide

### Task 1: Install `@mastra/duckdb` at `@latest`

**Command:**

```bash
npm install @mastra/duckdb@latest
```

**Verify:**

- `package.json#dependencies` now lists `@mastra/duckdb` alongside `@mastra/core`, `@mastra/libsql`, `zod`.
- `package-lock.json` updated — stage and commit it with the change.
- `@mastra/duckdb` bundles a **native addon**; watch the install output for a build/download step and
  confirm it completes cleanly on `darwin`. A failure here is an environment issue, not an API change.
- Record the resolved version (`npm ls @mastra/duckdb`) in the story's **Completion Notes**.
  `tech-stack.md` documents `^1.4.0`; if `@latest` resolves to something else, that is a known,
  intentional divergence for the **Epic 5** reconciliation (FR16) — do not "fix" `tech-stack.md` here.

### Task 2: Wrap the LibSQL default + DuckDB observability domain in a `MastraCompositeStore`

**File to modify:**

- `src/mastra/index.ts` — add two imports, change one `storage` value. The `agents` line is untouched.

**Current state** (`src/mastra/index.ts`, post-Story-2.1):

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
  storage: new LibSQLStore({
    id: 'mastra-storage',
    url: 'file:./src/mastra/public/mastra.db',
  }),
});
```

**Target state** (the `agents` line unchanged; the LibSQL config moves into the composite `default`):

```typescript
import { Mastra } from '@mastra/core/mastra';
import { MastraCompositeStore } from '@mastra/core/storage';
import { LibSQLStore } from '@mastra/libsql';
import { DuckDBStore } from '@mastra/duckdb';
import { weatherAgent } from './agents/weather-agent';

// Single composition root. Later epics extend this constructor argument
// additively (storage, logger, observability, scorers, editor) without
// mutating the `agents` entry.
export const mastra = new Mastra({
  agents: { weatherAgent },
  // Composite store: LibSQL handles memory/workflows/scores/agents (the `default`);
  // DuckDB handles the `observability` domain. Both files live under src/mastra/public/
  // (git-ignored). Exporters that populate the DuckDB store are Epic 3 (FR13) — not here.
  storage: new MastraCompositeStore({
    id: 'composite-storage',
    default: new LibSQLStore({
      id: 'mastra-storage',
      url: 'file:./src/mastra/public/mastra.db',
    }),
    domains: {
      observability: new DuckDBStore({
        path: './src/mastra/public/observability.duckdb',
      }).observability,
    },
  }),
});
```

**Notes:**

- `MastraCompositeStore` is a `@mastra/core` subpath import (`@mastra/core/storage`); `DuckDBStore`
  is a package-root import (`@mastra/duckdb`), like `LibSQLStore` from `@mastra/libsql`.
- **Pass an explicit `path`.** `DuckDBStore`'s default is `'mastra.duckdb'`, which resolves at CWD and
  would land *outside* `src/mastra/public/` (and so outside the `.gitignore` glob). Bind it to
  `./src/mastra/public/observability.duckdb`.
- **Use `.observability`.** DuckDB implements only the observability domain; `new DuckDBStore({...}).observability`
  returns the domain store the composite's `domains.observability` slot expects.
- `new Mastra({ storage })` calls `storage.init()` automatically — each composite domain initializes
  independently. No manual `init()`.
- **Do NOT** add `observability: new Observability({ ... exporters })` from the docs' fuller example —
  that is Epic 3 (FR13). Stop at *creating* the store.
- Keep the `agents: { weatherAgent }` entry exactly as-is (IV1). The diff changes the `storage` value
  and adds two imports — nothing else.

### Task 3: Verify type-check, DB location, and git-ignore

**Type-check (AC2 gate):**

```bash
npx tsc --noEmit   # expect zero errors
```

**Studio load (AC1 / IV1):**

```bash
npm run dev        # mastra dev — Studio on http://localhost:4111
```

- Confirm the instance boots with no composite-store error and the `weatherAgent` still appears.
- Invoke the agent ("What's the weather in London?") to confirm load+run is intact. (Needs
  `GOOGLE_API_KEY` in `.env` — see the runbook; the router reads `GOOGLE_API_KEY`, not
  `GOOGLE_GENERATIVE_AI_API_KEY`.)

**DB location + git-ignore (AC2):**

```bash
git status              # neither src/mastra/public/*.db nor *.duckdb should show as untracked
ls src/mastra/public/   # confirm both mastra.db and observability.duckdb materialized here
```

- If `observability.duckdb` appears anywhere other than `src/mastra/public/`, the `path` resolved
  against an unexpected CWD. Adjust the `path` until the file lands under `src/mastra/public/` (where
  the Epic 1 `.gitignore` glob `src/mastra/public/*.duckdb` already covers it). **Do not** add a new
  ignore entry for a stray path.

## Key Patterns and References

- **Embedded docs (source of truth):**
  `node_modules/@mastra/core/dist/docs/references/reference-storage-composite.md` (`{ id, default, domains }`,
  auto-`init()`, domain table), `reference-storage-duckdb.md` (the canonical composite example,
  `DuckDBStore({ path })`, `.observability` accessor, `observability`-only domain support),
  `reference-core-getStorage.md` (`mastra.getStorage()` → `MastraCompositeStore | undefined`).
- **Additive registration** convention: `source-tree.md#registration`, `coding-standards.md#registration`.
- **Import/style** convention: `coding-standards.md#modules-imports` (ESM, extension-less, named
  exports; `@mastra/core/storage` subpath; adapters from their package roots).
- **Runbook** for the Studio boot/invoke flow: `docs/runbooks/run-mastra-server.md`.
- **Out of scope (Epic 3, do not implement now):** the `Observability` / `MastraStorageExporter` /
  `SensitiveDataFilter` exporter wiring that populates the DuckDB store. This story creates the store
  only. [reference-storage-duckdb.md#as-the-observability-domain-in-a-composite-store]

## Testing Approach

- **No automated tests** — `npm test` is a stub and a test runner is out of scope at this stage. The
  gates are `npx tsc --noEmit` (type-clean) and the manual Studio load/invoke above.
- No `.spec.ts` files are added.
- Regression surface is the single `index.ts` diff; the `git diff` must change only the `storage` value
  and add the two new imports — the `agents` entry is byte-for-byte unchanged.
