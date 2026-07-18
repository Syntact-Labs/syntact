---
epic_number: 3
title: "Observability & Logging"
domain: "platform"
status: "✅ Complete"
priority: "High"
estimated_stories: 2
completion_percentage: 100
dependencies: [1, 2]
created: 2026-06-01
target_completion: 2026-06-22
last_reviewed: 2026-06-02
prd_source: "prd.mastra-project-setup.md"
github_issue: 204
---

# Epic 3: Observability & Logging - Brownfield Enhancement

## Epic Goal

Make runtime activity observable and auditable — configure `@mastra/observability` exporters with a
`SensitiveDataFilter` plus a `PinoLogger` so the example agent's step/agent traces are visible in Studio
and structured logs appear on `mastra dev`, satisfying the traces NFR7 and the audit trail the
downstream `prd.develop-story-workflow` PRD relies on — layered additively onto the green Epic 1 + Epic 2
(composite storage) foundation without disturbing the working example agent.

## Epic Description

**Existing System Context:**

- Current relevant functionality: after Epic 1, `syntact` is a runnable Mastra project — `src/mastra/`
  composition root with `index.ts` exporting a `mastra` instance, an example weather agent/tool, strict
  ESM/ES2022/bundler TypeScript, lifecycle scripts, and a green Studio smoke test. The instance has no
  observability or logging configured yet; agent invocations emit no captured traces and produce no
  structured logs. (Epic 3 depends on Epic 1 and Epic 2: Story 3.1's `MastraStorageExporter` writes to
  the DuckDB `observability` domain store delivered by Epic 2, so that store must be registered first.
  Epic 2 is complete.)
- Technology stack: `@mastra/core` + `mastra` CLI + `zod@^4` (installed at `@latest`), Node ≥22.13.0,
  TypeScript (ESM/ES2022/bundler/strict). This epic adds `@mastra/observability` and `@mastra/loggers`
  at `@latest` (per the locked version policy; `tech-stack.md` versions are reconciled later in Epic 5).
- Integration points: `src/mastra/index.ts` is the single, additively-extended composition root —
  `Observability` and `PinoLogger` register there via the `Mastra({ ... observability, logger })`
  options without mutating the existing agent registration. The `MastraPlatformExporter` is gated on the
  optional `MASTRA_PLATFORM_ACCESS_TOKEN` env var (read from the `.env`/`.env.example` established in
  Epic 1). Conventions are governed by `source-tree.md` / `tech-stack.md`.

**Enhancement Details:**

- What's being added/changed: `Observability` configured with a `MastraStorageExporter` (and a
  `MastraPlatformExporter` gated on `MASTRA_PLATFORM_ACCESS_TOKEN`) and a `SensitiveDataFilter` that
  redacts secrets from spans (FR13), then a `PinoLogger` from `@mastra/loggers` for structured logging
  (FR13). Both packages are installed at `@latest`.
- How it integrates: purely additive — new deps plus additive `observability` and `logger` registrations
  on the existing `mastra` instance. No existing instance entry is mutated (CR2); the example agent
  continues to load and run unchanged.
- Success criteria: invoking the example agent emits step/agent traces visible in Studio / the exporter
  (NFR7), no secret appears in any span (SensitiveDataFilter verified, NFR6), structured logs appear on
  `mastra dev`, the example agent still loads and runs (NFR4/NFR5), and `tsc --noEmit` is clean (NFR1).

## Stories Breakdown

**Epic Story Guidelines:**

- **User-Value First:** Organize by user value, not technical layers.
- **No Forward Dependencies:** Stories must NOT depend on future stories within the epic. Each must be independently completable.
- **Incremental Technical Setup:** Create infrastructure ONLY in the story that first needs them.

### Stories Overview

| Story | Status         | Priority | Description                                                                       |
| ----- | -------------- | -------- | --------------------------------------------------------------------------------- |
| 3.1   | ✅ Complete | High     | Observability exporters + `SensitiveDataFilter` — traces visible, secrets redacted |
| 3.2   | ✅ Complete | Medium   | `PinoLogger` — structured logs on `mastra dev`                                    |

### Story 3.1: Observability exporters + SensitiveDataFilter

As a framework maintainer,
I want the Mastra instance configured with observability exporters and a secret-redacting filter,
So that invoking the example agent emits auditable step/agent traces without leaking secrets.

**Acceptance Criteria:**

- **AC1:** `@mastra/observability` installed at `@latest`; `Observability` configured with a
  `MastraStorageExporter` (and a `MastraPlatformExporter` gated on `MASTRA_PLATFORM_ACCESS_TOKEN`) and a
  `SensitiveDataFilter`, registered on the instance. (FR13)
- **AC2:** invoking the example agent emits step/agent traces visible in Studio / the exporter. (NFR7)
- **AC3:** no secret appears in any span (SensitiveDataFilter verified). (NFR6)
- **AC4:** `MASTRA_PLATFORM_ACCESS_TOKEN` is documented (optional / commented) in `.env.example`, so
  every env var the runtime reads is captured and the platform exporter degrades gracefully when absent. (FR8/NFR6)

**Integration Verification:**

- **IV1:** the example agent and stores keep working unchanged; registration is additive. (NFR5/CR2)

**Rollback:** remove the observability registration + dep.

### Story 3.2: PinoLogger

As a framework maintainer,
I want a PinoLogger configured on the Mastra instance,
So that structured logs appear during local development for debugging and audit.

**Acceptance Criteria:**

- **AC1:** `@mastra/loggers` installed at `@latest`; a `PinoLogger` is configured on the instance. (FR13)
- **AC2:** structured logs appear on `mastra dev`; `tsc --noEmit` clean. (NFR1)

**Integration Verification:**

- **IV1:** prior behavior unchanged — the example agent and the Story 3.1 observability keep working;
  registration is additive. (NFR5/CR2)

**Rollback:** remove the logger registration + dep.

**Status Indicators**:

- ❌ Not Started
- 🔄 In Progress
- ⚠️ Blocked
- ✅ Complete

## Compatibility Requirements

- [ ] Existing APIs remain unchanged — `src/mastra/index.ts` registration is additive; the example agent
      registration is not mutated (CR2)
- [ ] Observability/logging are backward compatible — net-new `observability` / `logger` options on the
      `Mastra({...})` instance; no existing data or behavior altered
- [ ] Secret hygiene preserved — the `SensitiveDataFilter` redacts secrets from spans; the platform
      exporter is gated on the optional `MASTRA_PLATFORM_ACCESS_TOKEN` and degrades gracefully when absent
      (FR13/NFR6)
- [ ] New files follow `source-tree.md` conventions; any generated artifacts respect `.gitignore` (FR9/CR2)
- [ ] `@mastra/observability`/`@mastra/loggers` installed at `@latest`; `package-lock.json` committed
      (NFR5/NFR8)
- [ ] Performance impact minimal — local exporters/logging; no required hosted dependency
- [ ] Branches/commits/PR conform to `git-strategy.md` (Gitflow v3.0) + Conventional Commits (CR4/NFR9)

## Risk Mitigation

- **Primary Risk:** the `@latest` `@mastra/observability`/`@mastra/loggers` API (exporter constructors,
  the `SensitiveDataFilter` shape, or the `Mastra({ observability, logger })` composition) could diverge
  from the shapes the architecture docs assume, breaking the instance load or the example agent — or the
  `SensitiveDataFilter` could fail to redact a secret, leaking it into a span (NFR6).
- **Mitigation:** observability and logging are added in two isolated, independently-verifiable stories,
  each gated on `tsc --noEmit` (NFR1) and a Studio load + invocation of the example agent (NFR4/NFR7).
  The exact API is verified against the installed package's embedded docs before wiring; Story 3.1
  explicitly verifies no secret appears in any span (AC3/NFR6); any divergence from `tech-stack.md` is
  captured for the Epic 5 reconciliation (FR16). The platform exporter is gated on
  `MASTRA_PLATFORM_ACCESS_TOKEN` so the absence of a hosted token never breaks the local runtime.
- **Rollback Plan:** each story is a net-new dep plus an additive registration — revert the
  `observability` / `logger` registration and remove the dep; Story 3.2 reverts cleanly to the Story 3.1
  state (observability only), and reverting both returns the instance to its Epic 1 (no observability /
  logging) shape.

## Definition of Done

- [ ] Both stories completed with acceptance criteria met
- [ ] `Observability` (storage exporter + token-gated platform exporter + `SensitiveDataFilter`) and a
      `PinoLogger` registered on the instance (FR13)
- [ ] Invoking the example agent emits step/agent traces visible in Studio / the exporter (NFR7)
- [ ] No secret appears in any span (SensitiveDataFilter verified) (NFR6)
- [ ] Structured logs appear on `mastra dev` (FR13)
- [ ] `tsc --noEmit` reports zero errors (NFR1)
- [ ] The example agent still loads + runs on `localhost:4111` unchanged (NFR4/NFR5)
- [ ] `package-lock.json` committed; deps installed at `@latest` (NFR5)
- [ ] No regression in the Epic 1 foundation (example agent unchanged; registration additive) (CR2)
- [ ] Branches/commits/PR conform to Gitflow + Conventional Commits (CR4/NFR9)

## Completion Tracking

**Review**: ✅ All review recommendations from `epic.3.review.1.observability-and-logging.md` implemented 2026-06-02

**Epic Progress**: [100%] (Update as stories complete)

**Timeline**:

- **Started**: TBD
- **Target**: 2026-06-22
- **Completed**: TBD

**Story Completion**:

- Story 3.1: ✅ Complete
- Story 3.2: ✅ Complete

**Update Progress**: Calculate as (completed stories / total stories) × 100
