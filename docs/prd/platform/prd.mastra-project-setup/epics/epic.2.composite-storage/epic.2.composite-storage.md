---
epic_number: 2
title: "Composite Storage"
domain: "platform"
status: "✅ Complete"
priority: "High"
estimated_stories: 2
completion_percentage: 100
dependencies: [1]
created: 2026-06-01
target_completion: 2026-06-22
last_reviewed: 2026-06-01
prd_source: "prd.mastra-project-setup.md"
github_issue: 203
---

# Epic 2: Composite Storage - Brownfield Enhancement

**Review**: ✅ All review recommendations from `epic.2.review.1.composite-storage.md` implemented 2026-06-01

## Epic Goal

Add the `MastraCompositeStore` (a LibSQL default store plus a DuckDB store bound to the `observability`
domain) that the architecture concept docs prescribe and the downstream `prd.develop-story-workflow`
PRD's snapshot persistence depends on — layered additively onto the green Epic 1 foundation and
re-verified in isolation, so the runtime gains durable, domain-routed storage without disturbing the
working example agent.

## Epic Description

**Existing System Context:**

- Current relevant functionality: after Epic 1, `syntact` is a runnable Mastra project — `src/mastra/`
  composition root with `index.ts` exporting a `mastra` instance, an example weather agent/tool,
  strict ESM/ES2022/bundler TypeScript, lifecycle scripts, and a green Studio smoke test. There is no
  storage configured on the instance yet; runtime state is not persisted.
- Technology stack: `@mastra/core` + `mastra` CLI + `zod@^4` (installed at `@latest`), Node ≥22.13.0,
  TypeScript (ESM/ES2022/bundler/strict). This epic adds `@mastra/libsql` and `@mastra/duckdb` at
  `@latest` (per the locked version policy; `tech-stack.md` versions are reconciled later in Epic 5).
- Integration points: `src/mastra/index.ts` is the single, additively-extended composition root — the
  store registers there via the `Mastra({ ... storage })` option without mutating the existing agent
  registration. Generated DB files materialize under `src/mastra/public/` and must be git-ignored per
  the `.gitignore` established in Epic 1 (FR9). Conventions are governed by `source-tree.md` /
  `tech-stack.md`.

**Enhancement Details:**

- What's being added/changed: a `LibSQLStore` (`file:./...` under `src/mastra/public/`) configured as
  the default store (FR12), then a `DuckDBStore` bound to the `observability` domain combined with the
  LibSQL default inside a `MastraCompositeStore` (FR12). Both packages are installed at `@latest`.
- How it integrates: purely additive — new deps plus an additive `storage` registration on the existing
  `mastra` instance. No existing instance entry is mutated (CR2); the example agent continues to load and
  run unchanged.
- Success criteria: the composite store loads cleanly in Studio, the example agent still loads and runs
  (NFR4), `tsc --noEmit` is clean (NFR1), and the generated `*.db` / `*.duckdb` files live under
  `src/mastra/public/` and are git-ignored (FR9).

**Out of Scope (handled by later epics):**

- **Observability exporters, filter, and logging.** This epic only *creates* the DuckDB store bound to
  the `observability` domain. Wiring the observability exporters that populate it (`MastraStorageExporter`,
  `MastraPlatformExporter`, `SensitiveDataFilter`) and the `PinoLogger` is **Epic 3** (FR13) — not Epic 2.
- **Memory and eval/scorer backing stores.** Per-agent `Memory` (`*-memory.db`) and evals are **Epic 4**
  (FR14/FR15).
- **Version reconciliation.** Aligning the `@latest`-installed `@mastra/libsql` / `@mastra/duckdb`
  versions (and the LibSQL connection path) back into `tech-stack.md` / `source-tree.md` is **Epic 5**
  (FR16/NFR8).

## Stories Breakdown

**Epic Story Guidelines:**

- **User-Value First:** Organize by user value, not technical layers.
- **No Forward Dependencies:** Stories must NOT depend on future stories within the epic. Each must be independently completable.
- **Incremental Technical Setup:** Create infrastructure ONLY in the story that first needs them.

### Stories Overview

| Story | Status      | Priority | Description                                                              |
| ----- | ----------- | -------- | ------------------------------------------------------------------------ |
| 2.1   | ✅ Complete | High     | Install & wire LibSQL default store — `LibSQLStore` as the default store (delivered by Story 2.2) |
| 2.2   | ✅ Complete | Medium   | Add DuckDB observability-domain store — combine into `MastraCompositeStore` |

### Story 2.1: Install & wire LibSQL default store

As a framework maintainer,
I want a LibSQL store configured as the Mastra instance's default store,
So that runtime state is durably persisted on a verified foundation.

**Acceptance Criteria:**

- **AC1:** `@mastra/libsql` installed at `@latest`; a `LibSQLStore` (`file:./...` under
  `src/mastra/public/`) is configured as the default store and registered on the instance. (FR12/FR10)
- **AC2:** `tsc --noEmit` clean (NFR1); the generated DB file is git-ignored — verify against the
  existing Epic 1 `.gitignore` (`src/mastra/public/*.db` already covered; no new entry needed). (FR9)

**Integration Verification:**

- **IV1:** the example agent still loads and runs in Studio with the store attached (NFR4) —
  registration is additive. (CR2)
- **IV2:** no existing instance entry is mutated (additive registration). (CR2)

**Rollback:** remove the store registration + dep; `rm -f src/mastra/public/*.db`.

### Story 2.2: Add DuckDB observability-domain store (composite)

As a framework maintainer,
I want a DuckDB store bound to the `observability` domain alongside the LibSQL default,
So that observability data is routed to its own store via a composite store, as the architecture docs prescribe.

**Acceptance Criteria:**

- **AC1:** `@mastra/duckdb` installed at `@latest`; a `DuckDBStore` is bound to the `observability`
  domain inside a `MastraCompositeStore` alongside the LibSQL default, per `tech-stack.md`. (FR12)
- **AC2:** the composite store loads cleanly in Studio; the generated `*.duckdb` is git-ignored — verify
  against the existing Epic 1 `.gitignore` (`src/mastra/public/*.duckdb` already covered). (FR9)

**Integration Verification:**

- **IV1:** the example agent and the LibSQL default keep working unchanged. (NFR4/NFR5)

**Rollback:** revert to the LibSQL-only store (Story 2.1 state).

**Status Indicators**:

- ❌ Not Started
- 🔄 In Progress
- ⚠️ Blocked
- ✅ Complete

## Story Flow

```mermaid
---
title: "Epic 2 — Composite Storage: Value Stream"
config:
  theme: neutral
---
flowchart TD
    S1["2.1 Install & wire LibSQL default store<br/>(LibSQLStore as default — file:./src/mastra/public/)"]
    S2["2.2 Add DuckDB observability-domain store<br/>(combine into MastraCompositeStore)"]

    S1 --> S2
```

**Architectural assumptions:** Story 2.1 (LibSQL as the default store) is the hard prerequisite for
Story 2.2 — the `MastraCompositeStore` combines the LibSQL default with the DuckDB `observability` domain,
so the default must exist and be verified first. The two stories are strictly sequential; 2.2 reverts
cleanly to the 2.1 LibSQL-only state. Both layer additively on the green Epic 1 foundation.

## Compatibility Requirements

- [ ] Existing APIs remain unchanged — `src/mastra/index.ts` registration is additive; the example agent
      registration is not mutated (CR2)
- [ ] Storage is backward compatible — net-new `storage` option on the `Mastra({...})` instance; no
      existing data or behavior altered
- [ ] New files follow `source-tree.md` conventions — generated DBs live under `src/mastra/public/`,
      never authored, always git-ignored (FR9/CR2)
- [ ] `@mastra/libsql`/`@mastra/duckdb` installed at `@latest`; `package-lock.json` committed (NFR5/NFR8)
- [ ] Performance impact minimal — local file-backed stores; no hosted dependency
- [ ] Branches/commits/PR conform to `git-strategy.md` (Gitflow v3.0) + Conventional Commits (CR4/NFR9)

## Risk Mitigation

- **Primary Risk:** the composite-store wiring (`MastraCompositeStore` + domain binding) or the
  `@latest` `@mastra/libsql`/`@mastra/duckdb` API could diverge from the shapes the architecture docs
  assume (e.g. a renamed constructor option or a changed domain-binding API), breaking the instance load
  or the example agent.
- **Mitigation:** the store is added in two isolated, independently-verifiable stories (LibSQL default
  first, DuckDB composite second), each gated on `tsc --noEmit` (NFR1) and a Studio load of the example
  agent (NFR4). The exact API is verified against the installed package's embedded docs before wiring;
  any divergence from `tech-stack.md` is captured for the Epic 5 reconciliation (FR16).
- **Rollback Plan:** each story is a net-new dep plus an additive `storage` registration — revert the
  registration and dep and `rm -f src/mastra/public/*.db src/mastra/public/*.duckdb`; Story 2.2 reverts
  cleanly to the Story 2.1 LibSQL-only state, returning the instance to its Epic 1 (no-storage) shape.

## Definition of Done

- [ ] Both stories completed with acceptance criteria met
- [ ] `MastraCompositeStore` (LibSQL default + DuckDB `observability` domain) registered on the instance
      (FR12)
- [ ] `tsc --noEmit` reports zero errors (NFR1)
- [ ] The composite store loads in Studio and the example agent still loads + runs on `localhost:4111`
      (NFR4/NFR5)
- [ ] Generated `*.db` / `*.duckdb` files live under `src/mastra/public/` and are git-ignored (FR9)
- [ ] `package-lock.json` committed; deps installed at `@latest` (NFR5)
- [ ] No regression in the Epic 1 foundation (example agent unchanged; registration additive) (CR2)
- [ ] Branches/commits/PR conform to Gitflow + Conventional Commits (CR4/NFR9)

## Completion Tracking

**Epic Progress**: [100%] (Update as stories complete)

**Timeline**:

- **Started**: 2026-06-01
- **Target**: 2026-06-22
- **Completed**: 2026-06-02

**Story Completion**:

- Story 2.1: ✅ Complete (delivered by Story 2.2 — PR #15)
- Story 2.2: ✅ Complete (PR #15)

**Update Progress**: Calculate as (completed stories / total stories) × 100
