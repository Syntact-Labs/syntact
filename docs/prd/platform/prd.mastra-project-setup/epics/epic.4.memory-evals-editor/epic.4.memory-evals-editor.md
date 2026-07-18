---
epic_number: 4
title: "Memory, Evals & Editor"
domain: "platform"
status: "✅ Complete"
priority: "Medium"
estimated_stories: 3
created: 2026-06-01
target_completion: 2026-06-22
prd_source: "prd.mastra-project-setup.md"
github_issue: 21
---

# Epic 4: Memory, Evals & Editor - Brownfield Enhancement

## Epic Goal

Complete the documented Mastra capability set — attach per-agent `Memory` to the example agent, add a
`@mastra/evals` scorer module, and wire the `MastraEditor` — so `syntact` matches the full stack its
architecture docs (`tech-stack.md`/`source-tree.md`) prescribe, layered additively onto the green Epic 1
foundation without disturbing the working example agent.

## Epic Description

**Existing System Context:**

- Current relevant functionality: after Epic 1, `syntact` is a runnable Mastra project — `src/mastra/`
  composition root with `index.ts` exporting a `mastra` instance, an example weather agent/tool, strict
  ESM/ES2022/bundler TypeScript, lifecycle scripts, and a green Studio smoke test. The instance has no
  memory, eval scorers, or editor configured yet. (Epic 4 depends only on Epic 1 and may run in parallel
  with Epics 2 and 3 — each capability here layers onto the foundation independently.)
- Technology stack: `@mastra/core` + `mastra` CLI + `zod@^4` (installed at `@latest`), Node ≥22.13.0,
  TypeScript (ESM/ES2022/bundler/strict). This epic adds `@mastra/memory`, `@mastra/evals`, and
  `@mastra/editor` at `@latest` (per the locked version policy; `tech-stack.md` versions are reconciled
  later in Epic 5).
- Integration points: `src/mastra/index.ts` is the single, additively-extended composition root —
  `Memory` attaches to the example agent (or via a documented pattern), a `src/mastra/scorers/` module is
  registered on the instance, and `MastraEditor` registers via the `Mastra({ ... })` options without
  mutating the existing agent registration. The memory backing store materializes under
  `src/mastra/public/` and is git-ignored per the `.gitignore` established in Epic 1 (FR9). Conventions
  are governed by `source-tree.md` / `tech-stack.md`.

**Enhancement Details:**

- What's being added/changed: per-agent `Memory` via `@mastra/memory` demonstrated on the example agent
  with its backing store git-ignored (FR14/FR9); an eval scorers module via `@mastra/evals` — a
  `src/mastra/scorers/<domain>-scorer.ts` file registered on the instance (FR15); and the `MastraEditor`
  from `@mastra/editor` configured on the instance (FR15). All three packages are installed at `@latest`.
- How it integrates: purely additive — new deps plus additive memory attachment, `scorers` registration,
  and `editor` registration on the existing `mastra` instance. No existing instance entry is mutated
  (CR2); the example agent continues to load and run unchanged.
- Success criteria: a multi-turn interaction in Studio demonstrates memory (FR14), the scorer is
  visible/runnable in Studio (FR15), the editor loads in Studio (FR15), the example agent still loads and
  runs (NFR4/NFR5), generated memory DBs are git-ignored (FR9), and `tsc --noEmit` is clean (NFR1).

## Stories Breakdown

**Epic Story Guidelines:**

- **User-Value First:** Organize by user value, not technical layers.
- **No Forward Dependencies:** Stories must NOT depend on future stories within the epic. Each must be independently completable.
- **Incremental Technical Setup:** Create infrastructure ONLY in the story that first needs them.

### Stories Overview

| Story | Status         | Priority | Description                                                              |
| ----- | -------------- | -------- | ------------------------------------------------------------------------ |
| 4.1   | ✅ Complete | High     | Per-agent `Memory` — multi-turn recall demonstrated, backing DB ignored  |
| 4.2   | ✅ Complete | Medium   | Evals/scorers module — `<domain>-scorer.ts` registered, runnable in Studio |
| 4.3   | ✅ Complete | Low      | `MastraEditor` — editor loads in Studio                                   |

### Story 4.1: Per-agent Memory

As a framework maintainer,
I want per-agent `Memory` attached to the example agent,
So that the runtime demonstrates multi-turn recall and the documented memory capability actually works.

**Acceptance Criteria:**

- **AC1:** `@mastra/memory` installed at `@latest`; `Memory` attached to the example agent (or a
  documented pattern), its backing store git-ignored. (FR14/FR9)
- **AC2:** a multi-turn interaction in Studio demonstrates memory; `tsc --noEmit` clean. (NFR1)

**Integration Verification:**

- **IV1:** the example agent still loads/runs; registration additive. (NFR5/CR2)

**Rollback:** detach memory + remove dep; `rm -f src/mastra/public/*-memory.db`.

### Story 4.2: Evals/scorers module

As a framework maintainer,
I want an eval scorers module registered on the Mastra instance,
So that agent/step output can be scored and the documented evals capability is realized.

**Acceptance Criteria:**

- **AC1:** `@mastra/evals` installed at `@latest`; a `src/mastra/scorers/<domain>-scorer.ts` module
  exists and is registered on the instance, per `source-tree.md` naming. (FR15)
- **AC2:** the scorer is visible/runnable in Studio; `tsc --noEmit` clean. (NFR1)

**Integration Verification:**

- **IV1:** prior behavior unchanged — the example agent and Story 4.1 memory keep working; registration
  is additive. (NFR5/CR2)

**Rollback:** remove the scorer module + registration + dep.

### Story 4.3: MastraEditor

As a framework maintainer,
I want the `MastraEditor` configured on the Mastra instance,
So that the documented editor capability is available in Studio, completing the prescribed stack.

**Acceptance Criteria:**

- **AC1:** `@mastra/editor` installed at `@latest`; `MastraEditor` configured on the instance. (FR15)
- **AC2:** the editor loads in Studio; `tsc --noEmit` clean. (NFR1)

**Integration Verification:**

- **IV1:** prior behavior unchanged — the example agent, Story 4.1 memory, and Story 4.2 scorer keep
  working; registration is additive. (NFR5/CR2)

**Rollback:** remove the editor registration + dep.

**Status Indicators**:

- ❌ Not Started
- 🔄 In Progress
- ⚠️ Blocked
- ✅ Complete

## Compatibility Requirements

- [ ] Existing APIs remain unchanged — `src/mastra/index.ts` registration is additive; the example agent
      registration is not mutated (CR2)
- [ ] Memory/evals/editor are backward compatible — net-new memory attachment plus `scorers` / `editor`
      options on the `Mastra({...})` instance; no existing data or behavior altered
- [ ] New files follow `source-tree.md` conventions — kebab-case `<domain>-scorer.ts` under
      `src/mastra/scorers/`, named exports; generated memory DBs respect `.gitignore` (FR9/CR2)
- [ ] `@mastra/memory`/`@mastra/evals`/`@mastra/editor` installed at `@latest`; `package-lock.json`
      committed (NFR5/NFR8)
- [ ] Performance impact minimal — local memory store/scorers/editor; no required hosted dependency
- [ ] Branches/commits/PR conform to `git-strategy.md` (Gitflow v3.0) + Conventional Commits (CR4/NFR9)

## Risk Mitigation

- **Primary Risk:** the `@latest` `@mastra/memory`/`@mastra/evals`/`@mastra/editor` API (the `Memory`
  constructor and agent attachment shape, the scorer/`createScorer` shape, or the `Mastra({ scorers,
  editor })` composition) could diverge from the shapes the architecture docs assume, breaking the
  instance load or the example agent — or the memory backing DB could materialize outside
  `src/mastra/public/` and escape `.gitignore` (FR9).
- **Mitigation:** memory, evals, and editor are added in three isolated, independently-verifiable
  stories, each gated on `tsc --noEmit` (NFR1) and a Studio load + invocation of the example agent
  (NFR4). The exact API is verified against the installed package's embedded docs before wiring; Story
  4.1 explicitly confirms the memory DB is git-ignored (AC1/FR9); any divergence from `tech-stack.md` is
  captured for the Epic 5 reconciliation (FR16).
- **Rollback Plan:** each story is a net-new dep plus an additive registration — revert the memory
  attachment / `scorers` / `editor` registration and remove the dep (and `rm -f
  src/mastra/public/*-memory.db` for Story 4.1). Reverting any single story returns the instance to the
  prior story's state; reverting all three returns the instance to its Epic 1 (no memory / evals /
  editor) shape.

## Definition of Done

- [ ] All three stories completed with acceptance criteria met
- [ ] `Memory` attached to the example agent with its backing store git-ignored (FR14/FR9)
- [ ] A `src/mastra/scorers/<domain>-scorer.ts` module exists and is registered on the instance (FR15)
- [ ] `MastraEditor` configured on the instance (FR15)
- [ ] A multi-turn interaction in Studio demonstrates memory; the scorer and editor are
      visible/loadable in Studio (FR14/FR15)
- [ ] `tsc --noEmit` reports zero errors (NFR1)
- [ ] The example agent still loads + runs on `localhost:4111` unchanged (NFR4/NFR5)
- [ ] `package-lock.json` committed; deps installed at `@latest` (NFR5)
- [ ] No regression in the Epic 1 foundation (example agent unchanged; registration additive) (CR2)
- [ ] Branches/commits/PR conform to Gitflow + Conventional Commits (CR4/NFR9)

## Completion Tracking

**Epic Progress**: [100%] (Update as stories complete)

**Timeline**:

- **Started**: TBD
- **Target**: 2026-06-22
- **Completed**: TBD

**Story Completion**:

- Story 4.1: ✅ Complete
- Story 4.2: ✅ Complete
- Story 4.3: ✅ Complete

**Update Progress**: Calculate as (completed stories / total stories) × 100
