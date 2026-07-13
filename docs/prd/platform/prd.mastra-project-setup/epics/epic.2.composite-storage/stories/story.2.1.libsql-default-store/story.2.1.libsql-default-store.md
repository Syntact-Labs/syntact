---
epic_number: 2
story_number: 1
title: "Install & wire LibSQL default store"
status: "accepted"
priority: "High"
estimated_effort_hours: 4
created: 2026-06-01
updated: 2026-06-02
completed_date: 2026-06-02
pr_number: 15
github_issue: 16
prd_source: "prd.mastra-project-setup.md"
story_type: "feature"
risk_level: "low"
---

# Story 2.1: Install & wire LibSQL default store

## Status

✅ Accepted

**GitHub Issue**: [#16](https://github.com/Gamaroff/syntact/issues/16) (closed — completed by Story 2.2)

**Review**: ✅ All review recommendations from `story.2.1.review.1.libsql-default-store.md` implemented 2026-06-02 — `url` path corrected to the shipped value; status reconciled to Accepted.

> **Scope delivered by Story 2.2.** This story's entire deliverable — `@mastra/libsql` installed and a `LibSQLStore` registered as the Mastra default store — was implemented and merged as the `default` arm of the `MastraCompositeStore` in the **accepted** [Story 2.2](../story.2.2.duckdb-observability-composite/story.2.2.duckdb-observability-composite.md) (PR #15, commit `5b38a5d`). Story 2.1 was never developed as a separate branch; it is reconciled to Accepted here for an accurate audit trail. See the Dev Agent Record below.
>
> **No separate `story.2.1.implementation.1.*.md` or `story.2.1.dod.1.*.md` by design.** Because the scope was developed and merged under Story 2.2, the implementation of record is PR #15 / commit `5b38a5d` (see Story 2.2's implementation report + DoD); none was fabricated for 2.1. The absent artifacts are expected, not a gap — see `sprint-review-summary.md` ("Note on Delivery").

## Story

**As a** framework maintainer,
**I want** a LibSQL store configured as the Mastra instance's default store,
**so that** runtime state is durably persisted on a verified foundation.

## Acceptance Criteria

1. **AC1:** `@mastra/libsql` installed at `@latest`; a `LibSQLStore` (bare `url: 'file:./mastra.db'`, which resolves under `src/mastra/public/` because `mastra dev` runs with cwd = `src/mastra/public/`) is configured as the default store and registered on the `mastra` instance via the `storage` option. (FR12/FR10)
2. **AC2:** `tsc --noEmit` clean (NFR1); the generated DB file is git-ignored — verify against the existing Epic 1 `.gitignore` (`src/mastra/public/*.db` already covered; no new entry needed). (FR9)

**Integration Verification:**

- **IV1:** the example `weatherAgent` still loads and runs in Studio with the store attached (NFR4) — registration is additive. (CR2)
- **IV2:** no existing instance entry is mutated — the `agents` registration is untouched (additive `storage` registration only). (CR2)

## Tasks / Subtasks

> Detailed implementation guide: [story.2.1.plan.libsql-default-store.md](story.2.1.plan.libsql-default-store.md)

- [ ] **Task 1: Install `@mastra/libsql` at `@latest`** (AC: 1)
  - [ ] Run `npm install @mastra/libsql@latest` — adds the storage adapter package [Source: epic.2.composite-storage.md#enhancement-details] [Source: node_modules/@mastra/core/dist/docs/references/reference-storage-libsql.md#installation]
  - [ ] Confirm `package.json` records the new dependency and `package-lock.json` is updated and committed [Source: epic.2.composite-storage.md#compatibility-requirements] [Source: tech-stack.md#tooling--ops]
  - [ ] **Note the installed version** in the Dev Agent Record — `tech-stack.md` lists `@mastra/libsql ^1.11.1`; any divergence from the `@latest`-installed version is captured for the Epic 5 reconciliation (FR16), not fixed here [Source: tech-stack.md#frameworks--libraries] [Source: epic.2.composite-storage.md#out-of-scope-handled-by-later-epics]
- [ ] **Task 2: Register `LibSQLStore` as the default store in the composition root** (AC: 1; IV2)
  - [ ] In `src/mastra/index.ts`, import `LibSQLStore` from `@mastra/libsql` (package root import — adapters are not under `@mastra/core` subpaths) [Source: node_modules/@mastra/core/dist/docs/references/reference-storage-libsql.md#usage] [Source: coding-standards.md#modules-imports]
  - [ ] Add a `storage: new LibSQLStore({ id: 'mastra-storage', url: 'file:./mastra.db' })` entry to the existing `new Mastra({ ... })` call — **additively**, without touching the `agents: { weatherAgent }` entry. Use the **bare** `file:./mastra.db` (not `file:./src/mastra/public/mastra.db`) — `mastra dev` runs with cwd = `src/mastra/public/`, so the bare path resolves there and is caught by the existing `.gitignore` glob. [Source: source-tree.md#registration] [Source: coding-standards.md#registration] [Source: node_modules/@mastra/core/dist/docs/references/reference-storage-libsql.md#initialization]
  - [ ] Keep relative imports extension-less / ESM-only / named-export style, consistent with the existing root [Source: coding-standards.md#modules-imports] [Source: coding-standards.md#patterns-to-avoid]
- [ ] **Task 3: Verify type-check, generated-DB location, and git-ignore** (AC: 2; IV1)
  - [ ] Run `npx tsc --noEmit` — expect zero errors (the Mastra bundler emits; `tsc` is type-check only) [Source: prd.mastra-project-setup.md#NFR1] [Source: tech-stack.md#languages]
  - [ ] Boot Studio (`npm run dev`, `http://localhost:4111`) per the Mastra server runbook; confirm the instance loads with the store attached and the `weatherAgent` still appears and runs [Source: docs/runbooks/run-mastra-server.md] [Source: epic.2.composite-storage.md#story-2.1]
  - [ ] Confirm the generated `*.db` materializes **under `src/mastra/public/`** and is caught by the existing `.gitignore` glob (`git status` shows no new tracked DB file) — if the file lands elsewhere, adjust the `url` so it resolves under `src/mastra/public/` [Source: source-tree.md#top-level-layout] [Source: epic.2.composite-storage.md#story-2.1]

## Dev Notes

### Previous Story Insights

- **The composition root already exists and is built for this.** Epic 1 Story 1.4 created `src/mastra/index.ts` as `export const mastra = new Mastra({ agents: { weatherAgent } })`, deliberately "structured so later epics add `storage`/`logger`/`observability`/`scorers`/`editor` without mutating the `agents` entry." This story adds exactly the `storage` key. [Source: epic.1.../story.1.4.composition-root-example-agent.md#completion-notes-list] [Source: src/mastra/index.ts]
- **Verify the API against the installed package, not memory.** Story 1.4's key risk was `@mastra/core` API drift (the installed `1.37.1` differed from the docs' `1.36.0` in the `createTool.execute` signature). Apply the same discipline: after `npm install`, confirm the `LibSQLStore` constructor and import path against the installed `@mastra/libsql` package (`node_modules/@mastra/libsql/dist/docs/` or its `.d.ts`) before relying on the shapes quoted here. [Source: epic.1.../story.1.4...md#completion-notes-list] [Source: coding-standards.md#patterns-to-avoid]
- **The example agent is the regression canary.** Story 1.6's Studio smoke test signed off the Epic 1 foundation with the `weatherAgent` on model `google/gemini-2.5-flash`. IV1 here re-runs that same Studio load with the store attached. [Source: src/mastra/agents/weather-agent.ts] [Source: docs/runbooks/run-mastra-server.md]

### Data Models

- **LibSQL core schema is created automatically.** When a `LibSQLStore` is passed to `new Mastra({ storage })`, its `init()` is called automatically to create the core schema (threads, messages, workflow snapshots, scores, traces). No manual schema work in this story. [Source: node_modules/@mastra/core/dist/docs/references/reference-storage-libsql.md#initialization]
- This story configures **storage only** — it does not add per-agent `Memory` (Epic 4) or wire any observability exporter that would write traces (Epic 3). The store exists and is durable; population of specific domains comes later. [Source: epic.2.composite-storage.md#out-of-scope-handled-by-later-epics]

### API Specifications

- **No HTTP API.** The runtime surface is Mastra Studio + the `mastra api` CLI; the configured store is reachable via `mastra.getStorage()` (returns `MastraCompositeStore | undefined`). [Source: prd.mastra-project-setup.md#FR10] [Source: node_modules/@mastra/core/dist/docs/references/reference-core-getStorage.md]
- **`LibSQLStore` constructor** (verified against the installed `@mastra/core` embedded docs):

  ```typescript
  import { LibSQLStore } from '@mastra/libsql';
  import { Mastra } from '@mastra/core/mastra';

  new LibSQLStore({
    id: 'mastra-storage',   // unique storage instance id
    url: 'file:./mastra.db', // bare file: path → resolves under src/mastra/public/ (mastra dev cwd)
    // authToken?: string   // only for remote libsql:// (Turso) URLs — not used here
  });
  ```

  `url` accepts `:memory:`, `file:<path>.db`, or a `libsql://` connection string. This story uses a local `file:` path; remote/Turso and in-memory forms are out of scope. [Source: node_modules/@mastra/core/dist/docs/references/reference-storage-libsql.md#options] [Source: node_modules/@mastra/core/dist/docs/references/reference-storage-libsql.md#usage]

### Component Specifications

- N/A — no UI component. The only change is the additive `storage` registration on the existing `Mastra` instance. [Source: source-tree.md#registration]

### File Locations

- `src/mastra/index.ts` — the single composition root; add the `storage` key to the existing `new Mastra({...})` call. **This is the only source file edited.** [Source: source-tree.md#registration]
- `src/mastra/public/mastra.db` — the generated LibSQL file (runtime artifact, **never authored**, git-ignored). Produced by the bare `url: 'file:./mastra.db'` resolving against the `mastra dev` cwd (`src/mastra/public/`). [Source: source-tree.md#top-level-layout]
- Import the adapter from the **package root** `@mastra/libsql` (storage adapters are separate packages, not `@mastra/core` subpaths). [Source: node_modules/@mastra/core/dist/docs/references/reference-storage-libsql.md#usage] [Source: coding-standards.md#modules-imports]

### Testing Requirements

- **No test runner is configured** (`npm test` is a stub) — this is out of scope for the project at this stage. Verification is `npx tsc --noEmit` (type-clean gate, NFR1) plus a manual Studio load of the example agent (IV1). [Source: tech-stack.md#tooling--ops] [Source: prd.mastra-project-setup.md#NFR1]
- No `.spec.ts` files are added for this story. [Source: tech-stack.md#tooling--ops]

### Manual Testing Steps

**Prerequisites:**

- Node ≥ 22.13.0; `npm install` run (now including `@mastra/libsql`). [Source: docs/runbooks/run-mastra-server.md#prerequisites]
- A local `.env` with `GOOGLE_API_KEY` set (the `weatherAgent` model is `google/gemini-2.5-flash`; the router reads `GOOGLE_API_KEY`, **not** `GOOGLE_GENERATIVE_AI_API_KEY`). Needed only to *invoke* the agent; the instance boots without it. [Source: docs/runbooks/run-mastra-server.md#environment-setup] [Source: src/mastra/agents/weather-agent.ts]

**Navigation Path:**

1. Terminal → `npx tsc --noEmit` (type-check gate).
2. Terminal → `npm run dev` → open `http://localhost:4111` (Mastra Studio). [Source: docs/runbooks/run-mastra-server.md#build-and-boot]

**Verification Steps:**

- **AC1:** Open `src/mastra/index.ts` → confirm `storage: new LibSQLStore({ id, url: 'file:./mastra.db' })` is present on the `Mastra` instance (in the shipped code, as the `default` arm of the `MastraCompositeStore`) and the `agents` entry is unchanged. In Studio, confirm the instance loads cleanly with storage attached (no boot error).
- **AC2:** `npx tsc --noEmit` → zero errors. After booting Studio, run `git status` → the generated `src/mastra/public/*.db` does **not** appear as untracked (already covered by `.gitignore`).
- **IV1:** In Studio, open the `weatherAgent`, confirm it still appears, and run a prompt (e.g. "What's the weather in London?") → it responds (proves the store attach did not break agent load/run).
- **IV2:** `git diff src/mastra/index.ts` → the only change is the **added** `storage` key; the `agents: { weatherAgent }` line is byte-for-byte unchanged.

**Edge Cases / Key Risks:**

- **DB file lands in the wrong directory.** The `file:` URL is resolved relative to the runtime's working directory, which can differ between `mastra dev` and `mastra build`/`mastra start`. If the `*.db` does not appear under `src/mastra/public/` (and therefore isn't caught by the existing `.gitignore` glob), adjust the `url` until it resolves there — do **not** add a new `.gitignore` entry for a stray location. [Source: epic.2.composite-storage.md#story-2.1] [Source: source-tree.md#top-level-layout]
- **API drift on `@mastra/libsql@latest`.** The constructor option names (`id`, `url`) or import path could differ from the embedded-docs shape quoted here. Verify against the installed package before wiring. [Source: epic.2.composite-storage.md#risk-mitigation] [Source: coding-standards.md#patterns-to-avoid]
- **Accidentally committing the generated DB.** Never `git add -f` the `*.db`; it is a runtime artifact. [Source: source-tree.md#where-things-go]

### Rollback Plan

- **What to revert:** the `storage` key added to `src/mastra/index.ts` and the `@mastra/libsql` dependency.
- **Revert steps:** remove the `storage: new LibSQLStore({...})` entry and the import from `index.ts`; `npm uninstall @mastra/libsql`; `rm -f src/mastra/public/*.db`. (Or revert the PR commit.) [Source: epic.2.composite-storage.md#story-2.1] [Source: epic.2.composite-storage.md#risk-mitigation]
- **Impact of rollback:** the instance returns to its Epic 1 (no-storage) shape — runtime state is no longer persisted; the example agent is otherwise unaffected.
- **Rollback complexity:** **Simple** — additive dep + additive registration; no migration, no mutated data. The generated DB file is disposable.

### Technical Constraints

- **`@mastra/core` is pinned to `1.36.0`** as the API contract; the **installed** package (currently `1.37.1`) is the source of truth — verify against it, not memory. `MastraCompositeStore` (used in Story 2.2) ships inside `@mastra/core` under the `@mastra/core/storage` subpath; this story does not need it. [Source: tech-stack.md#frameworks--libraries] [Source: coding-standards.md#patterns-to-avoid]
- **Install at `@latest`** per the epic's locked-version policy; `tech-stack.md` version numbers are reconciled in Epic 5 (FR16/NFR8), not here. [Source: epic.2.composite-storage.md#existing-system-context] [Source: epic.2.composite-storage.md#out-of-scope-handled-by-later-epics]
- **ESM-only, extension-less relative imports, named exports**; framework subpath imports (`@mastra/core/mastra`); adapter packages imported from their root (`@mastra/libsql`). [Source: coding-standards.md#modules-imports]
- **Additive registration** in `index.ts`; never alter or remove the existing `agents` entry. [Source: source-tree.md#registration] [Source: coding-standards.md#registration]
- **Type-clean** (`tsc --noEmit`, NFR1). [Source: prd.mastra-project-setup.md#NFR1]
- **Performance:** local file-backed store; no hosted dependency, negligible impact. [Source: epic.2.composite-storage.md#compatibility-requirements]

### Project Structure Notes

- No structural deviation. The change is confined to `src/mastra/index.ts` (the single composition root) and a generated DB under `src/mastra/public/` — both exactly as `source-tree.md` prescribes. The `.gitignore` from Epic 1 (Story 1.3) already covers `src/mastra/public/*.db`, so AC2 needs **no** new ignore entry. [Source: source-tree.md#top-level-layout] [Source: source-tree.md#registration]

## Change Log

| Date       | Version | Description                            | Author   |
| ---------- | ------- | -------------------------------------- | -------- |
| 2026-06-01 | 1.0     | Initial draft created by Scrum Master  | SM Agent |
| 2026-06-02 | 1.1     | Review: scope confirmed delivered by Story 2.2; `url` corrected to shipped `file:./mastra.db`; status → Accepted; Dev Agent Record filled; GitHub issue created + closed | Review-Story |
| 2026-06-02 | 1.2     | QA pass (PASS, 100/100): AC1/AC2 verified, tsc clean, DB git-ignored, additive registration. Co-located qa.1 + gate.1 artifacts (reconciliation review, no PR comment) | QA Engineer |

## Dev Agent Record

### Agent Model Used

Delivered as part of Story 2.2 (PR #15, commit `5b38a5d`) — see that story's Dev Agent Record for the model details.

### Debug Log References

None specific to 2.1. See Story 2.2's record for the composite-store wiring debug notes.

### Completion Notes List

- **Scope shipped under Story 2.2.** The LibSQL default store (this story's entire deliverable) was implemented as the `default` arm of the `MastraCompositeStore` in `src/mastra/index.ts`. Story 2.1 was never developed on its own branch.
- **Installed `@mastra/libsql` version:** `^1.11.1` — matches `tech-stack.md`'s documented `^1.11.1`. **No divergence**, so nothing is carried to the Epic 5 reconciliation (FR16) for this package.
- **Path correction vs. original draft:** the shipped `url` is the bare `file:./mastra.db`, not the originally-drafted `file:./src/mastra/public/mastra.db`. `mastra dev` runs with cwd = `src/mastra/public/`, so the bare path resolves there and is caught by the existing `.gitignore` glob (`src/mastra/public/*.db`). The story document was reconciled to the shipped value during review on 2026-06-02.

### File List

- `src/mastra/index.ts` — `storage` key added (as the `default` arm of the composite store)
- `package.json` — `@mastra/libsql` dependency added (`^1.11.1`)
- `package-lock.json` — lockfile updated

(All committed under Story 2.2, commit `5b38a5d`.)

## QA Handoff

**Completed**: [Date]
**Developer**: [Name]
**Branch**: [branch-name]
**PR**: [PR link]

### Summary of Changes

[Developer: describe what was built and any implementation decisions that affect testing]

### Testing Instructions for QA

[Developer: step-by-step instructions to verify the acceptance criteria manually]

### Areas Requiring Special Attention

[Developer: edge cases, integration points, or regressions most likely to surface]

### Known Limitations

[Developer: constraints, workarounds, or descoped items the QA tester should know]

### QA Prerequisites Checklist

- [ ] All acceptance criteria implemented
- [ ] Unit tests written and passing
- [ ] Integration tests passing (if applicable)
- [ ] Code review completed and approved
- [ ] PR merged to develop branch
- [ ] No console.log statements or debugging code left in
- [ ] CI/CD pipeline passing

## QA Testing Results

**QA Status**: ✅ PASS
**QA Engineer**: QA Engineer
**Testing Date**: 2026-06-02
**Quality Score**: 100/100
**Gate Decision**: PASS

### QA Report

- **Full Report**: [story.2.1.qa.1.libsql-default-store.md](./story.2.1.qa.1.libsql-default-store.md)
- **Gate File**: [story.2.1.gate.1.libsql-default-store.yml](./story.2.1.gate.1.libsql-default-store.yml)

### Test Coverage Summary

- **Acceptance Criteria Tested**: 2/2 (AC1, AC2) — both PASS
- **Integration Verifications**: IV2 PASS; IV1 PASS (code-level + delegated to Story 2.2 QA)
- **Tests Executed**: `npx tsc --noEmit` (exit 0); version + git-ignore verification
- **Critical Issues**: 0
- **NFR Status**: Security: PASS, Performance: PASS, Reliability: PASS, Maintainability: PASS

### Key Findings

No critical issues identified. The LibSQL default store is live and merged (as the `default` arm of the `MastraCompositeStore` under Story 2.2, PR #15, commit `5b38a5d`): `@mastra/libsql@1.11.1` installed, `LibSQLStore` registered additively via the `storage` option with the bare `url: 'file:./mastra.db'`, `tsc --noEmit` clean, generated DB caught by the existing `.gitignore` glob. One LOW note: IV1 (Studio manual run) was confirmed at code level and relied on Story 2.2's QA rather than independently re-executed this pass — does not block.

> **Note**: This is a reconciliation QA pass — co-located artifacts only, no PR comment (the only relevant PR, #15, is merged and belongs to Story 2.2; the current epic branch has no PR).

## QA Report

- **Full Report**: [story.2.1.qa.1.libsql-default-store.md](./story.2.1.qa.1.libsql-default-store.md)
- **Gate File**: [story.2.1.gate.1.libsql-default-store.yml](./story.2.1.gate.1.libsql-default-store.yml)

## Bug Reports

### Open Bugs

[No open bugs]

### In QA Verification

[No bugs in verification]

### Closed Bugs

[No closed bugs]
