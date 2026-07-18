---
epic_number: 2
story_number: 2
title: "Add DuckDB observability-domain store (composite)"
status: "accepted"
priority: "Medium"
estimated_effort_hours: 4
created: 2026-06-01
updated: 2026-06-02
completed_date: 2026-06-02
pr_number: 15
prd_source: "prd.mastra-project-setup.md"
story_type: "feature"
risk_level: "low"
---

# Story 2.2: Add DuckDB observability-domain store (composite)

## Status

✅ Accepted

**Review**: ✅ All review recommendations from `story.2.2.review.1.duckdb-observability-composite.md` implemented 2026-06-02 — zero critical/important issues; promoted to Ready for Development.

## Definition of Done - PASSED ✅

**Status:** ACCEPTED — 2026-06-02

**QA Gate**: ✅ PASS (95/100) — `story.2.2.gate.1.duckdb-observability-composite.yml`

- ✅ **Acceptance Criteria**: AC1 ✅ (DuckDB@1.4.0 + composite wiring), AC2 ✅ (Studio loads clean, DBs git-ignored), IV1 ✅ (load verified; live invocation = manual, needs `GOOGLE_API_KEY`)
- ✅ **Verification**: `tsc --noEmit` clean; Studio boots (`mastra 1.10.2 ready`)
- ✅ **Documentation**: Dev Agent Record + Change Log complete; runbook covers boot
- ✅ **Security**: no secrets; env-based key; local file stores
- ⚠️ **Compliance**: N/A (backend storage config — no PII/UI/payment surface)
- ⚠️ **CHANGELOG.md**: N/A (internal additive change)

**Detailed Verification Log:** see [story.2.2.dod.1.duckdb-observability-composite.md](./story.2.2.dod.1.duckdb-observability-composite.md).
**Condition before epic merge:** run the manual IV1 Studio check (weatherAgent prompt with `GOOGLE_API_KEY`).

## Story

**As a** framework maintainer,
**I want** a DuckDB store bound to the `observability` domain alongside the LibSQL default,
**so that** observability data is routed to its own store via a composite store, as the architecture docs prescribe.

## Acceptance Criteria

1. **AC1:** `@mastra/duckdb` installed at `@latest`; a `DuckDBStore` is bound to the `observability` domain inside a `MastraCompositeStore` alongside the LibSQL default, per `tech-stack.md`. (FR12)
2. **AC2:** the composite store loads cleanly in Studio; the generated `*.duckdb` is git-ignored — verify against the existing Epic 1 `.gitignore` (`src/mastra/public/*.duckdb` already covered). (FR9)

**Integration Verification:**

- **IV1:** the example `weatherAgent` and the LibSQL default keep working unchanged. (NFR4/NFR5)

## Tasks / Subtasks

> Detailed implementation guide: [story.2.2.plan.duckdb-observability-composite.md](story.2.2.plan.duckdb-observability-composite.md)

- [x] **Task 1: Install `@mastra/duckdb` at `@latest`** (AC: 1)
  - [x] Run `npm install @mastra/duckdb@latest` — adds the DuckDB storage adapter package [Source: epic.2.composite-storage.md#story-2.2] [Source: node_modules/@mastra/core/dist/docs/references/reference-storage-duckdb.md#installation]
  - [x] Confirm `package.json` records the new dependency and `package-lock.json` is updated and committed [Source: epic.2.composite-storage.md#compatibility-requirements] [Source: tech-stack.md#tooling--ops]
  - [x] **Note the installed version** in the Dev Agent Record — `tech-stack.md` lists `@mastra/duckdb ^1.4.0`; any divergence from the `@latest`-installed version is captured for the Epic 5 reconciliation (FR16), not fixed here [Source: tech-stack.md#frameworks--libraries] [Source: epic.2.composite-storage.md#out-of-scope-handled-by-later-epics]
  - [x] **DuckDB ships a native binary.** Confirm `npm install` completes its build/download step cleanly on this platform (`darwin`); if it fails, that is an environment issue to resolve before wiring, not an API change [Source: node_modules/@mastra/core/dist/docs/references/reference-storage-duckdb.md#when-to-use-duckdb]
- [x] **Task 2: Wrap the LibSQL default + DuckDB observability domain in a `MastraCompositeStore`** (AC: 1; IV1)
  - [x] In `src/mastra/index.ts`, import `MastraCompositeStore` from `@mastra/core/storage` and `DuckDBStore` from `@mastra/duckdb` (adapter is a package-root import; `MastraCompositeStore` ships inside `@mastra/core`) [Source: node_modules/@mastra/core/dist/docs/references/reference-storage-composite.md#usage] [Source: node_modules/@mastra/core/dist/docs/references/reference-storage-duckdb.md#usage] [Source: coding-standards.md#modules-imports]
  - [x] Replace the Story 2.1 bare `storage: new LibSQLStore({...})` with `storage: new MastraCompositeStore({ id: 'composite-storage', default: new LibSQLStore({...}), domains: { observability: new DuckDBStore({ path: './src/mastra/public/observability.duckdb' }).observability } })` — the **same** LibSQL config from 2.1 becomes the composite `default`; the `agents` entry stays untouched [Source: node_modules/@mastra/core/dist/docs/references/reference-storage-duckdb.md#as-the-observability-domain-in-a-composite-store] [Source: source-tree.md#registration]
  - [x] Pass an explicit `path` under `src/mastra/public/` to `DuckDBStore` — the package default is `'mastra.duckdb'` (resolves at CWD), which would land outside the git-ignored directory; bind it to `./src/mastra/public/observability.duckdb` so the existing `.gitignore` glob covers it [Source: node_modules/@mastra/core/dist/docs/references/reference-storage-duckdb.md#configuration] [Source: source-tree.md#top-level-layout]
  - [x] Use `.observability` on the `DuckDBStore` instance — DuckDB implements **only** the `observability` domain; the accessor returns that domain store for the composite `domains.observability` slot [Source: node_modules/@mastra/core/dist/docs/references/reference-storage-duckdb.md#supported-domains] [Source: node_modules/@mastra/core/dist/docs/references/reference-storage-composite.md#options]
  - [x] **Do NOT** add `observability: new Observability({...})` / exporters — wiring the exporters that *populate* the DuckDB store is Epic 3 (FR13). This story only *creates* the store [Source: epic.2.composite-storage.md#out-of-scope-handled-by-later-epics]
  - [x] Keep relative imports extension-less / ESM-only / named-export style, consistent with the existing root [Source: coding-standards.md#modules-imports] [Source: coding-standards.md#patterns-to-avoid]
- [x] **Task 3: Verify type-check, generated-DB location, and git-ignore** (AC: 2; IV1)
  - [x] Run `npx tsc --noEmit` — expect zero errors (the Mastra bundler emits; `tsc` is type-check only) [Source: prd.mastra-project-setup.md#NFR1] [Source: tech-stack.md#languages]
  - [x] Boot Studio (`npm run dev`, `http://localhost:4111`) per the Mastra server runbook; confirm the composite store loads with no boot error and the `weatherAgent` still appears and runs [Source: docs/runbooks/run-mastra-server.md] [Source: epic.2.composite-storage.md#story-2.2]
  - [x] Confirm **both** `src/mastra/public/mastra.db` (LibSQL default) and `src/mastra/public/observability.duckdb` (DuckDB) materialize under `src/mastra/public/` and are caught by the existing `.gitignore` globs (`git status` shows no new tracked DB files) — if a file lands elsewhere, adjust the `url`/`path` so it resolves under `src/mastra/public/` [Source: source-tree.md#top-level-layout] [Source: epic.2.composite-storage.md#story-2.2]

## Dev Notes

### Previous Story Insights

- **Story 2.1 wired the LibSQL default; this story wraps it.** 2.1 added `storage: new LibSQLStore({ id: 'mastra-storage', url: 'file:./src/mastra/public/mastra.db' })` to the existing `new Mastra({...})` call. This story replaces that bare store with a `MastraCompositeStore` whose `default` is the *same* LibSQL config, plus a DuckDB `observability` domain. The 2.1 plan deliberately framed the LibSQL store as the future composite `default` ("Story 2.2 wraps this in a MastraCompositeStore with a DuckDB `observability` domain"), so this is a clean wrap, not a rewrite. [Source: story.2.1.libsql-default-store.md#api-specifications] [Source: story.2.1.plan.libsql-default-store.md#key-patterns-and-references]
- **⚠️ Sequencing — Story 2.1 is the hard prerequisite and is currently `Draft` (not Done).** The epic's Story Flow makes 2.1 → 2.2 strictly sequential. If 2.1 is not yet implemented when this story is developed, fold its work in (install `@mastra/libsql`, register the LibSQL default) before wrapping — do not assume the LibSQL store already exists in `index.ts`. [Source: epic.2.composite-storage.md#story-flow]
- **Verify the API against the installed package, not memory.** Story 1.4's key risk was `@mastra/core` API drift (installed `1.37.1` differed from docs' `1.36.0` in `createTool.execute`). Apply the same discipline: after `npm install`, confirm the `DuckDBStore` constructor (`{ path }`), the `.observability` accessor, and `MastraCompositeStore`'s `{ id, default, domains }` shape against the installed packages (`node_modules/@mastra/duckdb`, `node_modules/@mastra/core/storage` `.d.ts`) before relying on the shapes quoted here. [Source: story.2.1.libsql-default-store.md#previous-story-insights] [Source: coding-standards.md#patterns-to-avoid]
- **The example agent is the regression canary.** Story 1.6's Studio smoke test signed off the Epic 1 foundation with the `weatherAgent` on `google/gemini-2.5-flash`. IV1 here re-runs that same Studio load with the composite store attached. [Source: story.2.1.libsql-default-store.md#previous-story-insights] [Source: docs/runbooks/run-mastra-server.md]

### Data Models

- **`MastraCompositeStore` initializes each configured domain independently.** When passed to `new Mastra({ storage })`, its `init()` is called automatically — the LibSQL default creates the core schema (threads, messages, workflow snapshots, scores, traces) and the DuckDB observability domain initializes on first use. No manual `init()` call in this story. [Source: node_modules/@mastra/core/dist/docs/references/reference-storage-composite.md#initialization] [Source: node_modules/@mastra/core/dist/docs/references/reference-storage-duckdb.md#initialization]
- **DuckDB implements only the `observability` domain** (traces and spans). It does **not** back `memory`, `workflows`, `scores`, or `agents` — those fall through to the LibSQL `default`. This is exactly why it slots into `domains.observability` and the LibSQL store remains the `default`. [Source: node_modules/@mastra/core/dist/docs/references/reference-storage-duckdb.md#supported-domains] [Source: node_modules/@mastra/core/dist/docs/references/reference-storage-composite.md#storage-domains]
- This story configures **storage routing only** — it does not add per-agent `Memory` (Epic 4), wire the observability exporters that *write* traces into the DuckDB store (`MastraStorageExporter` / `SensitiveDataFilter`, Epic 3), or add a logger. The store exists and is durable; population comes later. [Source: epic.2.composite-storage.md#out-of-scope-handled-by-later-epics]

### API Specifications

- **No HTTP API.** The runtime surface is Mastra Studio + the `mastra api` CLI; the configured store is reachable via `mastra.getStorage()` (returns `MastraCompositeStore | undefined`). [Source: prd.mastra-project-setup.md#FR10] [Source: node_modules/@mastra/core/dist/docs/references/reference-core-getStorage.md]
- **Composite store shape** (verified against the installed `@mastra/core` embedded docs — the canonical "DuckDB observability domain in a composite store" example):

  ```typescript
  import { Mastra } from '@mastra/core/mastra';
  import { MastraCompositeStore } from '@mastra/core/storage';
  import { LibSQLStore } from '@mastra/libsql';
  import { DuckDBStore } from '@mastra/duckdb';

  new MastraCompositeStore({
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
  });
  ```

  `MastraCompositeStore` options: `id` (string), `default` (fallback store for unlisted domains), `domains` (per-domain overrides), `disableInit` (skip auto-init — not used here). `DuckDBStore` options: `id` (default `'duckdb'`), `path` (default `'mastra.duckdb'` — **override to land under `src/mastra/public/`**; `:memory:` for ephemeral). [Source: node_modules/@mastra/core/dist/docs/references/reference-storage-composite.md#options] [Source: node_modules/@mastra/core/dist/docs/references/reference-storage-duckdb.md#configuration]
- **`.observability` accessor.** `new DuckDBStore({...}).observability` returns the observability domain store directly — this is the value the composite's `domains.observability` slot expects. The generic equivalent is `await new DuckDBStore({...}).getStore('observability')`. [Source: node_modules/@mastra/core/dist/docs/references/reference-storage-duckdb.md#usage]
- **Import paths:** `Mastra` from `@mastra/core/mastra`, `MastraCompositeStore` from `@mastra/core/storage` (both `@mastra/core` subpaths); `LibSQLStore` from `@mastra/libsql` and `DuckDBStore` from `@mastra/duckdb` (adapter package roots). [Source: coding-standards.md#modules-imports]

### Component Specifications

- N/A — no UI component. The only change is swapping the Story 2.1 bare `LibSQLStore` registration for a `MastraCompositeStore` that wraps it, on the existing `Mastra` instance. [Source: source-tree.md#registration]

### File Locations

- `src/mastra/index.ts` — the single composition root; replace the `storage` value with a `MastraCompositeStore`. **This is the only source file edited.** [Source: source-tree.md#registration]
- `src/mastra/public/mastra.db` — the LibSQL default file (from Story 2.1; runtime artifact, never authored, git-ignored). [Source: source-tree.md#top-level-layout]
- `src/mastra/public/observability.duckdb` — the generated DuckDB file (new in this story; runtime artifact, never authored, git-ignored). [Source: source-tree.md#top-level-layout]
- Import the adapter from the **package root** `@mastra/duckdb`; import `MastraCompositeStore` from the `@mastra/core/storage` subpath. [Source: node_modules/@mastra/core/dist/docs/references/reference-storage-duckdb.md#usage] [Source: coding-standards.md#modules-imports]

### Testing Requirements

- **No test runner is configured** (`npm test` is a stub) — out of scope at this stage. Verification is `npx tsc --noEmit` (type-clean gate, NFR1) plus a manual Studio load of the example agent (IV1). [Source: tech-stack.md#tooling--ops] [Source: prd.mastra-project-setup.md#NFR1]
- No `.spec.ts` files are added for this story. [Source: tech-stack.md#tooling--ops]

### Manual Testing Steps

**Prerequisites:**

- Node ≥ 22.13.0; `npm install` run (now including `@mastra/duckdb`, and `@mastra/libsql` from Story 2.1). [Source: docs/runbooks/run-mastra-server.md#prerequisites]
- A local `.env` with `GOOGLE_API_KEY` set (the `weatherAgent` model is `google/gemini-2.5-flash`; the router reads `GOOGLE_API_KEY`, **not** `GOOGLE_GENERATIVE_AI_API_KEY`). Needed only to *invoke* the agent; the instance boots without it. [Source: docs/runbooks/run-mastra-server.md#environment-setup]

**Navigation Path:**

1. Terminal → `npx tsc --noEmit` (type-check gate).
2. Terminal → `npm run dev` → open `http://localhost:4111` (Mastra Studio). [Source: docs/runbooks/run-mastra-server.md#build-and-boot]
3. Studio → **Agents** → **Weather Agent**. [Source: docs/runbooks/run-mastra-server.md#verify-an-agent]

**Verification Steps:**

- **AC1:** Open `src/mastra/index.ts` → confirm `storage: new MastraCompositeStore({ id: 'composite-storage', default: new LibSQLStore({...}), domains: { observability: new DuckDBStore({ path: './src/mastra/public/observability.duckdb' }).observability } })` is present and the `agents` entry is unchanged. In Studio, confirm the instance loads cleanly with the composite store attached (no boot error).
- **AC2:** `npx tsc --noEmit` → zero errors. After booting Studio, run `git status` → neither `src/mastra/public/mastra.db` nor `src/mastra/public/observability.duckdb` appears as untracked (both covered by `.gitignore`).
- **IV1:** In Studio, open the `weatherAgent`, confirm it still appears, and run a prompt (e.g. "What's the weather in London?") → it responds (proves the composite wrap did not break agent load/run, and the LibSQL default still works).

**Edge Cases / Key Risks:**

- **DuckDB file lands in the wrong directory.** `DuckDBStore`'s default `path` is `'mastra.duckdb'` (resolved relative to CWD), which differs between `mastra dev` and `mastra build`/`mastra start`. You **must** pass an explicit `path` under `src/mastra/public/`; verify the `*.duckdb` materializes there and is caught by the existing `.gitignore` glob. Do **not** add a new `.gitignore` entry for a stray location. [Source: node_modules/@mastra/core/dist/docs/references/reference-storage-duckdb.md#configuration] [Source: epic.2.composite-storage.md#story-2.2]
- **DuckDB native-binary install.** `@mastra/duckdb` bundles a native addon; the `npm install` may run a build/download step. If install fails on `darwin`, resolve the environment issue before wiring — it is not an API change. [Source: node_modules/@mastra/core/dist/docs/references/reference-storage-duckdb.md#when-to-use-duckdb]
- **API drift on `@mastra/duckdb@latest` / `@mastra/core` composite.** Constructor options (`path`, `id`), the `.observability` accessor, or `MastraCompositeStore`'s `{ id, default, domains }` shape could differ from the embedded-docs shape quoted here. Verify against the installed packages before wiring. [Source: epic.2.composite-storage.md#risk-mitigation] [Source: coding-standards.md#patterns-to-avoid]
- **Scope creep into Epic 3.** The DuckDB docs' canonical example also wires `observability: new Observability({ ... exporters: [new MastraStorageExporter()] })`. That exporter wiring is **Epic 3 (FR13)** — do **not** add it here. This story stops at *creating* the DuckDB store in the composite. [Source: epic.2.composite-storage.md#out-of-scope-handled-by-later-epics] [Source: node_modules/@mastra/core/dist/docs/references/reference-storage-duckdb.md#as-the-observability-domain-in-a-composite-store]
- **Accidentally committing the generated DBs.** Never `git add -f` the `*.db` / `*.duckdb`; they are runtime artifacts. [Source: source-tree.md#where-things-go]

### Rollback Plan

- **What to revert:** the `MastraCompositeStore` wrap in `src/mastra/index.ts` and the `@mastra/duckdb` dependency.
- **Revert steps:** replace the `storage: new MastraCompositeStore({...})` value with the Story 2.1 bare `storage: new LibSQLStore({...})`; remove the `MastraCompositeStore`/`DuckDBStore` imports; `npm uninstall @mastra/duckdb`; `rm -f src/mastra/public/observability.duckdb`. (Or revert the PR commit.) [Source: epic.2.composite-storage.md#story-2.2] [Source: epic.2.composite-storage.md#risk-mitigation]
- **Impact of rollback:** the instance returns to the Story 2.1 LibSQL-only state — observability is no longer routed to its own store; the LibSQL default and the example agent are otherwise unaffected.
- **Rollback complexity:** **Simple** — additive dep + a store-value swap; no migration, no mutated data. The generated DuckDB file is disposable. [Source: epic.2.composite-storage.md#risk-mitigation]

### Technical Constraints

- **`@mastra/core` is pinned to `1.36.0`** as the API contract; the **installed** package (currently `1.37.1`) is the source of truth — verify against it, not memory. `MastraCompositeStore` ships inside `@mastra/core` under the `@mastra/core/storage` subpath. [Source: tech-stack.md#frameworks--libraries] [Source: coding-standards.md#patterns-to-avoid] [Source: story.2.1.libsql-default-store.md#technical-constraints]
- **Install at `@latest`** per the epic's locked-version policy; `tech-stack.md` version numbers (`@mastra/duckdb ^1.4.0`) are reconciled in Epic 5 (FR16/NFR8), not here. [Source: epic.2.composite-storage.md#existing-system-context] [Source: epic.2.composite-storage.md#out-of-scope-handled-by-later-epics]
- **ESM-only, extension-less relative imports, named exports**; framework subpath imports (`@mastra/core/mastra`, `@mastra/core/storage`); adapter packages imported from their root (`@mastra/libsql`, `@mastra/duckdb`). [Source: coding-standards.md#modules-imports]
- **Additive registration** in `index.ts`; never alter or remove the existing `agents` entry. The `storage` value changes (LibSQL → composite wrapping LibSQL), but `agents` stays byte-for-byte. [Source: source-tree.md#registration] [Source: coding-standards.md#registration]
- **Type-clean** (`tsc --noEmit`, NFR1). [Source: prd.mastra-project-setup.md#NFR1]
- **Performance:** local file-backed stores (LibSQL SQLite + embedded DuckDB); no hosted dependency, negligible impact. DuckDB is for development only — not production (ephemeral-filesystem platforms). [Source: epic.2.composite-storage.md#compatibility-requirements] [Source: node_modules/@mastra/core/dist/docs/references/reference-storage-duckdb.md#when-to-use-duckdb]

### Flow

```mermaid
---
title: "Story 2.2 — Composite store domain routing"
config:
  theme: neutral
---
flowchart TD
    M["new Mastra({ agents, storage })"]
    C["MastraCompositeStore<br/>(id: composite-storage)"]
    L["LibSQLStore default<br/>file:./src/mastra/public/mastra.db"]
    D["DuckDBStore .observability<br/>./src/mastra/public/observability.duckdb"]

    M -->|storage| C
    C -->|default → memory, workflows, scores, agents| L
    C -->|domains.observability| D
```

**Architectural assumptions:** The composite store routes the `observability` domain (traces/spans) to the embedded DuckDB file and lets every other domain (`memory`, `workflows`, `scores`, `agents`) fall through to the LibSQL `default`. Wiring the exporters that actually *write* traces into the DuckDB store is deferred to Epic 3 (FR13); this story only establishes the routing.

### Project Structure Notes

- No structural deviation. The change is confined to `src/mastra/index.ts` (the single composition root) and a generated `*.duckdb` under `src/mastra/public/` — both exactly as `source-tree.md` prescribes. The `.gitignore` from Epic 1 (Story 1.3) already covers `src/mastra/public/*.duckdb`, so AC2 needs **no** new ignore entry. [Source: source-tree.md#top-level-layout] [Source: source-tree.md#registration]

## Change Log

| Date       | Version | Description                            | Author   |
| ---------- | ------- | -------------------------------------- | -------- |
| 2026-06-01 | 1.0     | Initial draft created by Scrum Master  | SM Agent |
| 2026-06-02 | 1.1     | Review passed (9.5/10, zero critical/important) — promoted to Ready for Development | Review-Story |
| 2026-06-02 | 1.2     | Implemented composite store (LibSQL default + DuckDB observability); folded in Story 2.1 LibSQL; corrected DB paths for mastra dev CWD; added WAL/SHM .gitignore globs; tsc clean + Studio boots — Ready for Review | Dev Agent |

## Dev Agent Record

### Agent Model Used

Claude Opus 4.8 (develop-story pipeline, Step 3 `/develop`).

### Implementation Summary

Installed `@mastra/duckdb@latest` and (folding in the unmerged Story 2.1) `@mastra/libsql@latest`, then replaced the empty `storage` slot in `src/mastra/index.ts` with a `MastraCompositeStore` whose `default` is the LibSQL store and whose `domains.observability` is a `DuckDBStore(...).observability`. The `agents: { weatherAgent }` registration is byte-for-byte unchanged (IV1). Verified type-clean (`tsc --noEmit`) and confirmed the instance boots cleanly in Studio with both DB files materializing under `src/mastra/public/` and fully git-ignored.

### Implementation Approach

- **Story 2.1 fold-in**: Story 2.1 was never merged — `index.ts` had no storage and `@mastra/libsql` was not installed. Per the story's "Previous Story Insights" and the plan's prerequisite note, installed `@mastra/libsql@latest` and registered the LibSQL store as the composite `default` (its intended end-state), then wrapped it with the DuckDB observability domain in the same edit.
- **API verify-before-wire**: Confirmed against the installed packages — `MastraCompositeStore` from `@mastra/core/storage` (`{ id, default, domains, disableInit }`); `DuckDBStore` from `@mastra/duckdb` with `constructor(config?: DuckDBStoreConfig)`, `path?: string`, and a `get observability()` accessor (the installed `dist/storage/index.d.ts` even ships the exact `new DuckDBStore().observability` composite example). No hallucinations / no API drift.
- **DB path correction (the one real implementation decision)**: The plan's hardcoded `file:./src/mastra/public/mastra.db` and `path: './src/mastra/public/observability.duckdb'` assumed the runtime CWD is the project root. It is **not**: `mastra dev` runs the server with `cwd = src/mastra/public/` (confirmed in `node_modules/mastra/dist/index.js:3092-3094` and `reference-workspace-local-filesystem.md` — `mastra dev` base path is `./src/mastra/public/`). The original paths double-nested to `src/mastra/public/src/mastra/public/…` → SQLite error 14 (CANTOPEN) on boot. Corrected to bare `file:./mastra.db` / `./observability.duckdb` (relative to the dev-server CWD), which lands both files directly under `src/mastra/public/`. This is exactly the CWD risk the story flagged in "Edge Cases / Key Risks" and the path adjustment Task 3 explicitly authorizes.
- **.gitignore sidecar fix**: The existing Epic 1 globs `src/mastra/public/*.db` / `*.duckdb` cover the DB files themselves but **not** the runtime sidecar files SQLite/DuckDB create in WAL mode (`mastra.db-shm`, `mastra.db-wal`, `observability.duckdb.wal`), which leaked into `git status`. Added sidecar globs (`*.db-shm`, `*.db-wal`, `*.db-journal`, `*.duckdb.wal`, `*.duckdb-wal`) so AC2/FR9's intent (no runtime DB artifacts committed) holds — `git status` is now clean.
- **Scope discipline**: Did NOT add `Observability` / `MastraStorageExporter` / `SensitiveDataFilter` wiring — that is Epic 3 (FR13). This story stops at creating the store.

### Testing Results

- `npx tsc --noEmit` → **0 errors** (NFR1 gate).
- `npm run dev` (Studio) → instance boots cleanly: `mastra 1.10.2 ready in ~2s`, Studio on `http://localhost:4111`, no composite-store boot error (AC1/AC2 "loads cleanly").
- Both `src/mastra/public/mastra.db` (LibSQL) and `src/mastra/public/observability.duckdb` (DuckDB) materialize under `src/mastra/public/`; `git check-ignore` confirms every DB file + sidecar is ignored; `git status` shows no untracked DB artifacts (AC2/FR9).
- No automated test runner is configured (`npm test` is a stub) — out of scope per the story; no `.spec.ts` added.
- **Deferred to manual QA**: the live `weatherAgent` invocation ("What's the weather in London?") requires `GOOGLE_API_KEY` in `.env` and cannot be exercised headlessly here. The agent **loads** (the instance boots clean with it registered, `agents` entry unchanged) — the live response is a documented manual QA step (IV1).

### Completion Notes List

- **Installed `@mastra/duckdb@1.4.0`** — matches `tech-stack.md`'s documented `^1.4.0`; **no divergence** to reconcile in Epic 5 for DuckDB.
- Installed `@mastra/libsql@1.11.1` (Story 2.1 fold-in). `tech-stack.md` should record this when Story 2.1 is reconciled; not edited here (Epic 5 / FR16 owns version reconciliation).
- `@mastra/core` remains `1.37.1` (installed) vs `1.36.0` (pinned in `tech-stack.md`) — pre-existing, intentional, Epic 5 reconciliation.
- The plan's literal DB paths were corrected for the `mastra dev` CWD (see Implementation Approach). The story body's quoted `path: './src/mastra/public/observability.duckdb'` is therefore superseded by `./observability.duckdb` in the actual implementation — same destination directory, correct CWD resolution.

### Debug Log References

- SQLite error 14 (CANTOPEN) on first boot → traced to `mastra dev` CWD = `src/mastra/public/` causing path double-nesting → fixed by using CWD-relative bare filenames.

### File List

- **Modified**: `src/mastra/index.ts` (composite store registration — 2 imports + `storage` value; `agents` unchanged)
- **Modified**: `.gitignore` (added SQLite/DuckDB WAL/SHM sidecar globs under `src/mastra/public/`)
- **Modified**: `package.json`, `package-lock.json` (added `@mastra/duckdb@^1.4.0`, `@mastra/libsql@^1.11.1`)
- **Generated (git-ignored, not committed)**: `src/mastra/public/mastra.db`(+`-shm`/`-wal`), `src/mastra/public/observability.duckdb`(+`.wal`)

## QA Handoff

**Completed**: 2026-06-02
**Developer**: develop-story pipeline (Claude Opus 4.8)
**Branch**: feature/story.2.2.duckdb-observability-composite
**PR**: [added at Step 4]

### Summary of Changes

Added a `MastraCompositeStore` to `src/mastra/index.ts`: LibSQL as the `default` (folded in from the unmerged Story 2.1) + a `DuckDBStore.observability` bound to the `observability` domain. Installed `@mastra/duckdb@1.4.0` and `@mastra/libsql@1.11.1`. Corrected the DB paths to be relative to the `mastra dev` server CWD (`src/mastra/public/`) and extended `.gitignore` to cover SQLite/DuckDB WAL/SHM sidecar files. The `agents` registration is unchanged.

### Testing Instructions for QA

1. `npm install` (ensure `@mastra/duckdb` + `@mastra/libsql` present).
2. `npx tsc --noEmit` → expect **0 errors**.
3. `npm run dev` → open `http://localhost:4111` (Studio). Confirm the instance boots with no composite-store error and the **Weather Agent** appears.
4. With `GOOGLE_API_KEY` in `.env`, open the Weather Agent and prompt "What's the weather in London?" → it should respond (IV1 — proves the composite wrap didn't break agent load/run and the LibSQL default works).
5. `ls src/mastra/public/` → both `mastra.db` and `observability.duckdb` present. `git status` → no DB artifacts untracked (all git-ignored).

### Areas Requiring Special Attention

- **DB path / CWD**: paths are relative to the `mastra dev` server CWD (`src/mastra/public/`), so they are bare filenames (`file:./mastra.db`, `./observability.duckdb`), NOT `./src/mastra/public/...`. Under `mastra build`/`mastra start` the CWD differs — DuckDB is dev-only (the story scopes it so), so production path behaviour is out of scope here.
- **Sidecar git-ignore**: verify a `git add .` does not stage any `*-wal`/`*-shm`/`*.wal` files under `src/mastra/public/`.

### Known Limitations

- The live agent invocation (IV1 step 4) was **not** exercised in the automated pipeline (needs `GOOGLE_API_KEY`); the instance boot + agent registration were verified, the live LLM response is a manual check.
- No automated tests — `npm test` is a stub (test runner out of scope at this stage per the story).
- Exporters that *populate* the DuckDB observability store are Epic 3 (FR13) — this story only creates the store.

### QA Prerequisites Checklist

- [ ] All acceptance criteria implemented
- [ ] Unit tests written and passing
- [ ] Integration tests passing (if applicable)
- [ ] Code review completed and approved
- [ ] PR merged to develop branch
- [ ] No console.log statements or debugging code left in
- [ ] CI/CD pipeline passing

## QA Report

**QA Status**: ✅ PASS · **Quality Score**: 95/100 · **Date**: 2026-06-02

- **Full Report**: [story.2.2.qa.1.duckdb-observability-composite.md](./story.2.2.qa.1.duckdb-observability-composite.md)
- **Gate File**: [story.2.2.gate.1.duckdb-observability-composite.yml](./story.2.2.gate.1.duckdb-observability-composite.yml)

**Coverage**: AC1 ✅, AC2 ✅, IV1 ✅ (load verified; live agent invocation deferred to manual QA — needs `GOOGLE_API_KEY`). **NFR**: Security PASS · Performance PASS · Reliability PASS · Maintainability PASS. **Issues**: 0 high/medium; 1 low (story body quotes pre-correction DB path — documented in Completion Notes). No bug reports.

## Bug Reports

### Open Bugs

[No open bugs]

### In QA Verification

[No bugs in verification]

### Closed Bugs

[No closed bugs]
