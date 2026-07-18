---
title: Develop-Task Workflow — Brownfield Enhancement PRD
domain: development
feature: develop-task-workflow
type: prd
status: ✅ Complete
mode: brownfield
version: 1.2
created: 2026-06-13
updated: 2026-06-18
author: gamaroff@gmail.com
stepsCompleted: [1, 2, 3, 4, 5, 6]
source-plan: docs/development/pipeline-review-remediation-plan.md
depends-on: "prd.pipeline-framework (registry epic.14 — the createDevelopPipeline factory)"
houses-epic: "Epic 1 (relative) → registry epic.15"
---

# Develop-Task Workflow — Brownfield Enhancement PRD

## Intro Project Analysis and Context

### Existing Project Overview

#### Analysis Source

IDE-based fresh analysis of the `syntact` repository, grounded in:

- The pipeline review remediation plan (`docs/development/pipeline-review-remediation-plan.md`),
  Phase 3 / **Epic 15** ("develop-task pipeline — second descriptor"), which this PRD frames.
- The **`/develop-task` skill** (`.claude/skills/develop-task/`) — the behavioural spec this PRD
  mines. It is structurally identical to `/develop-story` (same 8-step spine: create-branch →
  review-task → develop → create-pr → qa-task → qa-fix loop → finalise → commit-changes), differing
  only in work-item type, artifact naming, branch strategy, resolution source, tracker linkage, and
  review/QA agent wording.
- The **sibling PRD `prd.pipeline-framework`** (`prd.A`, registry epic.14), which delivers the
  `src/mastra/pipeline/` layer, the `WorkItemDescriptor` contract, and the
  `createDevelopPipeline(descriptor)` factory this PRD's pipeline is built from.
- Direct inspection of `src/mastra/` — the existing `developStoryWorkflow`, its cold-resume
  entrypoint (`workspace/develop-story/resume-run.ts`), additive `index.ts` registration, and the
  story descriptor axes (`workflows/develop-story/state.ts`,
  `workflows/develop-story/steps/resolve-story-step.ts`, `tools/develop-story/tracker/`).
- **ADR 0001** (lifecycle & side-effect ownership invariants) and the planned **ADR 0002**
  (skill→workflow porting map, authored by Task 7 — `task.7.adr-porting-map`) — the porting template
  epic.15 follows instead of re-deriving each decision.

No `document-existing-project` output exists; the architecture concept docs under
`docs/architecture/concepts/` (`coding-standards.md`, `tech-stack.md`, `source-tree.md`) are
populated and serve as the always-load context set.

#### Current Project State

`syntact` is a working Mastra application (ESM, Node ≥22.13, `@mastra/core ^1.38.0`, `zod ^4`, test
runner `node --experimental-strip-types`). It hosts one production pipeline today —
**`developStoryWorkflow`** — a deterministic Mastra port of the legacy `/develop-story` skill: full
spine (Phase -1 provision → Phase 0 resolve → Stages 1–8), bounded develop/QA loops (`MAX_ITER=5` /
`MAX_QA_CYCLES=5`), all four Epic 13 approval gates, resume / re-materialization, tracker adapters
(GitHub/Jira/Bitbucket), and lite-mode routing — covered by **56 co-located specs and 12 integration
harnesses**.

The remediation plan's structural arc is: **F10** (prd.A / epic.14) extracts the pipeline-generic
machinery into `src/mastra/pipeline/` and re-expresses `developStoryWorkflow` as
`createDevelopPipeline(storyDescriptor)`; **this PRD** (prd.B / epic.15) then validates that
abstraction by adding the **second consumer** — a `taskDescriptor` for standalone technical tasks
(refactoring, infra, cleanup) that live in `docs/tasks/`. The `/develop-task` skill already works as
the Claude Code pipeline; epic.15 ports it to Mastra as a descriptor, not a fork.

The substance of develop-task vs develop-story is small and entirely descriptor-shaped: the spine,
loops, gates, workspace, sandbox, tracker transport, and resume mechanics are **identical** and are
already shared (post-epic.14). What differs is **naming and resolution**, not machinery — which is
exactly the coupling the `WorkItemDescriptor` contract exists to absorb.

### Available Documentation Analysis

Using existing project analysis (no `document-existing-project` run needed — the repo is
well-documented for this scope):

- [x] Tech Stack Documentation — `docs/architecture/concepts/tech-stack.md`
- [x] Source Tree/Architecture — `docs/architecture/concepts/source-tree.md`
- [x] Coding Standards — `docs/architecture/concepts/coding-standards.md`
- [x] API Documentation — sibling PRDs (`prd.develop-story-workflow` Run-Input Contract & State
  Model; `prd.pipeline-framework` `WorkItemDescriptor` contract)
- [ ] External API Documentation — N/A (no new external integrations; reuses existing tracker SDKs)
- [ ] UX/UI Guidelines — N/A (no UI surface)
- [x] Technical Debt Documentation — `docs/development/pipeline-review-remediation-plan.md` (Epic 15)
- [x] Behavioural Spec — `.claude/skills/develop-task/SKILL.md` + `references/` (the pipeline to port)
- [x] Other — **ADR 0001** (invariants) and **ADR 0002** (porting map) are the load-bearing
  constraints the descriptor must honour.

### Enhancement Scope Definition

#### Enhancement Type

- [x] **New Feature Addition** (a second develop pipeline — `developTaskWorkflow`)
- [x] **Integration with Existing Systems** (consumes epic.14's `createDevelopPipeline` factory and
  the existing tracker/workspace/gate machinery)

#### Enhancement Description

Add the **develop-task pipeline** as a second `WorkItemDescriptor`. Author a `taskDescriptor`
(kind, `task.{id}.*` artifact naming, branch-from-`develop` strategy, task-registry resolution,
task status lifecycle, task writable surface, review-task/qa-task agent fragments) and wire
`developTaskWorkflow = createDevelopPipeline(taskDescriptor)`. The new workflow is registered
additively in `index.ts` and gets the same production-invocation parity as develop-story (a runnable
entrypoint + cold-resume). `developStoryWorkflow` is **untouched** — this PRD proves the epic.14
factory generalizes to a second consumer without forking.

#### Impact Assessment

- [x] **Moderate Impact (some new code, no architectural change)** — the architecture (the
  `pipeline/` layer, the descriptor contract, the factory) already exists from epic.14. epic.15 adds
  a new descriptor (~one descriptor module + task-specific resolve/state-extension/agent fragments +
  a cold-resume entrypoint + additive registration). It does **not** re-extract or restructure
  anything. The blast radius is confined to new `pipelines/develop-task/` files plus an additive
  `index.ts` line; the existing 56 specs + 12 harnesses must stay green (regression guard that
  develop-story is unaffected).

### Goals and Background Context

#### Goals

- Deliver `developTaskWorkflow` as `createDevelopPipeline(taskDescriptor)` — a descriptor, not a
  fork of the develop-story tree.
- Define a complete `taskDescriptor` covering every axis where a technical task differs from a story:
  artifact naming, branch strategy, resolution source, status lifecycle, writable surface, tracker
  linkage, and review/QA agent wording.
- Give develop-task the same production-invocation parity as develop-story: a runnable entrypoint, a
  cold-resume path (mirroring `resume-run.ts` / `resumeDevelopStoryRun`), and additive `index.ts`
  registration.
- Prove the pipeline end-to-end by running a **real technical task** through `developTaskWorkflow`
  (the dogfood acceptance proof) — candidates `task.8` / `task.9`.
- Validate the epic.14 `WorkItemDescriptor` contract against its second consumer: confirm it holds
  for tasks without rework, or surface the precise gap back to epic.14.
- Keep `developStoryWorkflow` byte-equivalent — the additive change introduces no story-pipeline
  regression (existing 56 specs + 12 harnesses pass unchanged).

#### Background Context

The develop-task pipeline already exists as a Claude Code skill (`.claude/skills/develop-task/`),
itself adapted from `/develop-story`. Porting it to Mastra naively would mean copying ~183 files
under a new `develop-task/` namespace — exactly the divergence ADR 0001 and the F10 extraction
(prd.A) were written to prevent. epic.14 removes that temptation by making the generic machinery
shared and the per-work-item surface a `WorkItemDescriptor`.

This PRD is therefore deliberately **small and validation-shaped**: epic.14 does the heavy lifting
(extraction + factory + first descriptor); epic.15 supplies the second descriptor and the dogfood
proof. The value is twofold — it ships the develop-task capability in Mastra, **and** it is the eval
that confirms epic.14's abstraction was correct (a contract proven by one consumer is a hypothesis;
proven by two, a pattern). The develop-task skill is itself the exact pipeline epic.15 ports, so
running these remediation tasks through it dogfoods the very mechanism being built.

> **Dependency note:** this PRD can be **authored** now (epic.14 in progress); epic.15
> **implementation** requires epic.14 complete (the `createDevelopPipeline` factory and `pipeline/`
> layer must exist to build against). See the Status Tracker dependency in the remediation plan.

### Change Log

| Change | Date | Version | Description | Author |
| --- | --- | --- | --- | --- |
| Initial draft | 2026-06-13 | 1.0 | PRD authored from remediation plan (Epic 15) and the `/develop-task` skill spec, modelled on the approved `prd.pipeline-framework`. Decisions confirmed (user): descriptor-only scope (develop-story untouched); full production-invocation parity (entrypoint + cold-resume + additive registration); dogfood target chosen at story time (candidates task.8/task.9); single epic, 5 stories. Grounded counts: existing 56 specs / 12 harnesses; descriptor axes verified against `state.ts`, `resolve-story-step.ts`, `tracker/`, task-template, and task-registry. | gamaroff@gmail.com |
| Review fixes applied | 2026-06-13 | 1.1 | Applied 4 recommendations from `prd.review.1.develop-task-workflow.md`: (Major) added Story 1.4 AC4 + IV4 enforcing FR9's writable-surface guard and status-lifecycle transitions (previously only field-presence was asserted); (Minor) corrected ADR 0002 attribution to standalone `task.7`; fixed `resolve-story-step.ts` path citation to `workflows/develop-story/steps/…`; widened Story 1.5 dogfood-candidate pool to any unblocked/undeveloped task. Skipped (optional): Mermaid metadata header — left to match sibling `prd.pipeline-framework` precedent. | gamaroff@gmail.com |
| FR9 grounded against code | 2026-06-13 | 1.2 | Codebase verification revealed the FR6 path-level write-surface guard (`workspace-path-guard.isWritableRepoPath`) is **already work-item-agnostic** — its spec already refuses `task.{id}.*` doc/artifact paths (delivered + accepted by task.2, in the baseline). Re-scoped FR9 and Story 1.4 AC4/IV4 to draw the line accurately: the path guard is **inherited unchanged** (regression assertion), and the only genuinely task-specific surface is the descriptor's `writableSections` (task-doc section allowlist) + `statusLifecycle`, parameterized via the epic.14 descriptor (Story 14.5) and escalated under NFR7 if the generic doc tool can't consume them unmodified. FR9 is now both correctly traced and codebase-grounded. | gamaroff@gmail.com |

---

## Requirements

### Functional

- **FR1:** A `taskDescriptor` of type `WorkItemDescriptor` (the epic.14 contract) MUST exist,
  fully parameterizing the develop-task pipeline:
  `{ kind: 'task', artifactNaming, branchStrategy, statusLifecycle, writableSections, resolveStep,
  agents: { review, develop, qa, qaFix, finalise, commit } }`.
- **FR2:** `developTaskWorkflow` MUST be produced as `createDevelopPipeline(taskDescriptor)` —
  assembled from the epic.14 factory, **not** authored as a separate workflow or forked from
  `develop-story`. No pipeline-generic machinery (workspace, sandbox, tracker transport, gates,
  loops, generic tools) is re-implemented under `develop-task/`.
- **FR3:** The descriptor's **artifact naming** MUST follow the `task.{id}.*` canon co-located in the
  task directory (`docs/tasks/task.{id}.{name}/`): `task.{id}.review.{N}.*.md`,
  `task.{id}.gate.{N}.*.yml`, `task.{id}.qa.{N}.*.md`, `task.{id}.bug.{N}.*.md`,
  `task.{id}.dod.{N}.*.md`, `task.{id}.implementation.{N}.*.md` — replacing the story
  `story.{epic}.{story}.*` canon without any other change to artifact content or lifecycle.
- **FR4:** The descriptor's **branch strategy** MUST branch the task working branch
  (`feature/task.{id}.{name}`) directly from the integration branch (`develop`) — **no parent epic
  branch** — and target the PR at `develop`. (Contrast: story branches fork from
  `feature/epic.{n}.{name}` and PR into it.)
- **FR5:** The descriptor's **resolve step** MUST resolve the work item from `docs/tasks/` plus the
  task registry (`docs/tasks/task-registry.md`), deriving `taskId`, task directory, and task branch —
  the task analogue of `resolve-story-step.ts`, reusing the same pure file/frontmatter-resolution
  helpers where they are work-item-agnostic.
- **FR6:** The base pipeline state schema MUST be extended for tasks via the epic.14 `.extend()`
  pattern: `developTaskStateSchema = pipelineStateSchema.extend({ ...task-specific fields })`
  (e.g. `taskId`, `resolvedTaskFile`, `taskBranch`), preserving additive-only state discipline
  (ADR 0001 / CR2). No story-specific field is required by the task pipeline.
- **FR7:** The descriptor's **tracker linkage** MUST create/maintain a **standalone** tracker issue
  with **no parent-epic sub-issue link** — GitHub via the `ensure-task-github-issue` semantics
  (board add, Priority field, milestone default "Technical Tasks (standalone)"); Jira via the
  `sync-jira-task` semantics (backlog add, no Epic Link) — reusing the existing tracker adapters
  unchanged (transport is generic; only the linkage policy differs).
- **FR8:** The descriptor's **review and QA agents** MUST be assembled from the epic.14 shared prompt
  templates plus task-specific fragments expressing the technical-task framing (review-task: success
  criteria + implementation-phase verification + NFR assessment; qa-task: task DoD over technical
  outcomes) rather than the story framing (acceptance criteria + requirements traceability).
- **FR9:** The descriptor's **status lifecycle** and **writable surface** MUST follow the task
  template: lifecycle `📋 Planned → 🔄 In Progress → ⏸️ Paused → ✅ Completed → ❌ Cancelled`
  (with the `Ready for Development` pre-state from review-task), and `writableSections` listing the
  task-doc writable headings (status, change log, implementation notes) applied by the deterministic
  task-doc/dev-record tool. The **path-level write-surface guard is reused unchanged**: the generic
  `workspace-path-guard` (`isWritableRepoPath`) already refuses `task.{id}.*` doc and artifact paths
  while allowing working-dir source writes — delivered and accepted by **task.2** and already part of
  the existing baseline — so epic.15 supplies only the task **section allowlist** (`writableSections`)
  and **lifecycle values** through the descriptor, **not** a new guard. (This is the FR6 write-surface
  contract, now parameterized per work-item by `writableSections`; if the generic doc tool cannot
  consume the task `writableSections` unmodified, that is an epic.14 finding under NFR7, not a local
  patch.)
- **FR10:** `developTaskWorkflow` MUST have production-invocation parity with develop-story: a
  runnable entrypoint and a **cold-resume** path mirroring `resume-run.ts` /
  `resumeDevelopStoryRun` (re-clone, re-materialize, resume from per-step artifacts), plus
  **additive** registration in `src/mastra/index.ts`.
- **FR11:** The pipeline MUST be proven end-to-end by executing a **real technical task** (dogfood;
  candidates `task.8` / `task.9`) from resolve through commit, producing the full `task.{id}.*`
  artifact set on a branch with a `develop`-targeted PR.

### Non Functional

- **NFR1:** The existing **56** co-located specs and **12** integration harnesses MUST pass
  **unchanged** after every epic.15 story — the regression guard proving the additive change does not
  perturb `developStoryWorkflow`.
- **NFR2:** `tsc --noEmit` MUST remain clean (zero new type errors) after each story; the tree never
  lands in a non-type-checking state on `develop`.
- **NFR3:** `developTaskWorkflow` MUST reuse the shared loop bounds (`MAX_ITER=5`,
  `MAX_QA_CYCLES=5`), all four approval gates, and the suspend/resume semantics from the epic.14
  factory **without re-implementing them** — verified by the task pipeline exercising the same gate
  and loop code paths as the story pipeline.
- **NFR4:** New behaviour MUST be covered by **new co-located specs** for every task-specific unit
  (descriptor, task resolve step, task state extension, tracker-linkage policy, agent fragments) and
  **at least one new end-to-end harness** for the task pipeline — the develop-task analogue of the
  develop-story harness suite.
- **NFR5:** `src/mastra/index.ts` composition-root registration MUST remain additive: zero removal or
  rename of existing registered exports; `developStoryWorkflow` id/handle unchanged, `developTaskWorkflow`
  added alongside it.
- **NFR6:** Each story MUST be independently mergeable and revertible; no story leaves the tree in a
  non-building or spec-red state, and no story modifies `pipeline/` (epic.14's layer) — task-specific
  code lives under `pipelines/develop-task/`.
- **NFR7:** The `taskDescriptor` MUST consume the epic.14 `WorkItemDescriptor` contract **without
  modifying it**. If the second consumer reveals a genuine contract gap, the change is escalated to
  epic.14's surface (logged as a finding), not patched locally — keeping the contract single-sourced
  (scope guard for the user-confirmed "descriptor only" decision).

### Compatibility Requirements

- **CR1:** **Existing API compatibility** — `developStoryWorkflow`'s public entrypoint (workflow id,
  input schema, run/resume API) MUST remain unchanged; `developTaskWorkflow` is added with its own
  id and an input schema consistent with the shared run-input contract.
- **CR2:** **State schema compatibility** — `developTaskStateSchema` MUST be a `.extend()` of the
  shared base `pipelineStateSchema` (additive-only); the task pipeline introduces no change to the
  base or to `developStoryStateSchema`, so any in-flight story run remains resumable.
- **CR3:** **Code consistency** — task-pipeline code MUST follow existing conventions: tool/pure-helper
  split, `requestContext` request-scoped handles, discriminated-union agent outputs, type-strip-safe
  helpers, and all four ADR 0001 invariants; the porting decisions follow ADR 0002 rather than being
  re-derived.
- **CR4:** **Integration compatibility** — the tracker adapters (GitHub/Jira/Bitbucket), the
  sandbox/workspace seam, and credential resolution MUST be reused **unmodified** by the task
  pipeline; only the task-specific *linkage policy* (standalone issue, no epic parent) and *naming*
  differ, layered on top of the unchanged transport — proven by the existing 8 tracker specs staying
  green and new task-linkage specs asserting the standalone-issue policy.

---

## Technical Constraints and Integration Requirements

### Existing Technology Stack

**Languages**: TypeScript (ESM, `"type": "module"`), targeting Node ≥22.13.
**Frameworks**: Mastra (`@mastra/core ^1.38.0`) — workflows, agents, tools, workspace primitives;
the epic.14 `createDevelopPipeline` factory and `pipeline/` layer.
**Validation/Schema**: `zod ^4` (the `stateSchema` and all tool/agent I/O contracts).
**Database/State**: Mastra durable workflow state (LibSQL `default` store); DuckDB `observability`
domain for spans.
**Infrastructure**: per-run `Workspace` (`LocalFilesystem` + sandbox seam); tracker SDKs (octokit,
jira.js, Bitbucket REST). Test runner: `node --experimental-strip-types` (no build step for specs).
**External Dependencies**: GitHub/Jira/Bitbucket tracker APIs; git over `file://` and remote
origins. **No new external dependency** is introduced by this enhancement — it reuses the
develop-story stack entirely.

### Integration Approach

**Descriptor Strategy** (confirmed: descriptor-only, develop-story untouched). The task pipeline is
authored under a new `pipelines/develop-task/` home that consumes the shared `pipeline/` layer
through the factory and the `WorkItemDescriptor` contract:

```
src/mastra/
├── pipeline/                  # shared, work-item-agnostic (from epic.14 — REUSED, unchanged)
│   ├── workspace/  tracker/  gates/  loops/  tools/  state/
├── pipelines/
│   ├── develop-story/         # storyDescriptor + story agents (from epic.14 — unchanged)
│   └── develop-task/          # NEW: taskDescriptor + task resolve/state-extension + task agents
│       ├── task-descriptor.ts         # the WorkItemDescriptor instance
│       ├── state.ts                   # pipelineStateSchema.extend({ ...task fields })
│       ├── resolve-task-step.ts       # docs/tasks + task-registry resolution
│       ├── agents/                    # review-task / qa-task instruction fragments
│       └── resume-run.ts              # cold-resume entrypoint (mirrors develop-story)
└── index.ts                   # composition root — ADD developTaskWorkflow (additive)
```

**Factory Integration Strategy**: `developTaskWorkflow = createDevelopPipeline(taskDescriptor)`.
The factory, the spine, the gates, and the loops come entirely from epic.14; epic.15 supplies only
the descriptor and its task-specific fragments.

**State Integration Strategy**: `developTaskStateSchema = pipelineStateSchema.extend({ taskId,
resolvedTaskFile, taskBranch, ... })` (CR2, additive-only). The base schema is not modified.

**Tracker Integration Strategy**: the generic adapters/transport are reused unmodified; the
descriptor supplies the **linkage policy** (standalone issue, no epic parent, milestone "Technical
Tasks (standalone)" / Jira backlog no-Epic-Link) — the task analogue of the story sub-issue linkage.

**Testing Integration Strategy**: new co-located specs cover every task-specific unit; at least one
new end-to-end harness exercises the task pipeline; the existing 56 specs + 12 harnesses remain the
regression guard (NFR1). Each story runs the full suite + `tsc --noEmit` green before merge.

### System Topology

```mermaid
---
title: develop-task as the second WorkItemDescriptor on the shared pipeline factory
---
flowchart TB
  subgraph CR["Composition root"]
    IDX["src/mastra/index.ts<br/>(additive: developStoryWorkflow + developTaskWorkflow)"]
  end

  subgraph DESC["pipelines/ — work-item descriptors"]
    SD["develop-story/<br/>storyDescriptor (epic.14 — unchanged)"]
    TD["develop-task/<br/>taskDescriptor + task resolve/state/agents (NEW — epic.15)"]
  end

  FAC["createDevelopPipeline(descriptor)<br/>(epic.14 factory — REUSED, unchanged)"]

  subgraph PIPE["pipeline/ — shared, work-item-agnostic (epic.14 — REUSED)"]
    ST["state/ — base pipelineStateSchema (.extend)"]
    WS["workspace/ — provision · sandbox · re-materialize · resume · cleanup"]
    TR["tracker/ — github · jira · bitbucket · creds · retry"]
    GA["gates/ — approval gates · decisions · on-halt"]
    LO["loops/ — bounded checks · stall detection · caps"]
    TO["tools/ — run-command · file-edit · run-tests · repo-root · commit · branch"]
  end

  IDX --> SD
  IDX --> TD
  SD --> FAC
  TD --> FAC
  FAC --> ST
  FAC --> WS
  FAC --> TR
  FAC --> GA
  FAC --> LO
  FAC --> TO

  classDef new stroke:#2a7,stroke-width:2px;
  class TD new;
```

**Architectural assumptions:** epic.15 adds only the green `develop-task/` descriptor node and an
additive `index.ts` edge; everything below the factory is epic.14's shared layer, reused unmodified.
The descriptor differs from `storyDescriptor` only in naming, resolution source, branch/tracker
linkage policy, status lifecycle/writable surface, and agent wording — the exact axes the
`WorkItemDescriptor` contract was designed to absorb. If the contract cannot express a task need,
that is an epic.14 finding (NFR7), not a local patch.

### Code Organization and Standards

**File Structure Approach**: a new `pipelines/develop-task/` sibling to `pipelines/develop-story/`;
co-located `.spec.ts` next to each new source file; a new `.harness.ts` for the task pipeline.
**Naming Conventions**: existing repo canon — kebab-case files, `*-tool.ts` + bare-helper pure-logic
split, `*-step.ts` workflow steps, `*-agent.ts` agents; on-disk artifacts follow the `task.{id}.*`
canon (`docs/architecture/concepts/` + naming-conventions).
**Coding Standards**: `docs/architecture/concepts/coding-standards.md`; ADR 0001 invariants are
load-bearing and restated per-story in acceptance criteria; ADR 0002 is the porting reference.
**Documentation Standards**: stories cite the specific develop-story files their task analogue
mirrors (`resolve-story-step.ts`, `state.ts`, `tracker/`, `resume-run.ts`); this PRD is the
requirements frame.

### Deployment and Operations

**Build Process Integration**: no build step for specs (`node --experimental-strip-types`);
`mastra build` and `tsc --noEmit` stay green (NFR2). If Task 6 (CI) has landed, the per-PR
`typecheck + lint + test` gate guards each story automatically.
**Deployment Strategy**: incremental, one concern per PR onto `develop`; `developTaskWorkflow` is
registered additively and is runnable via the Mastra server alongside `developStoryWorkflow`.
**Monitoring and Logging**: unchanged — the task pipeline emits the same DuckDB `observability`
spans and persists to the same LibSQL state store as develop-story (shared infrastructure).
**Configuration Management**: unchanged — no new env vars; the task pipeline inherits
`SYNTACT_SANDBOX_PROVIDER` and credential resolution from the shared workspace layer.

### Risk Assessment and Mitigation

**Technical Risks**: the `WorkItemDescriptor` contract may prove insufficient for a real task need
(a field missing or mis-shaped), tempting a local fork or a quiet contract patch that re-introduces
the F10 coupling.
**Integration Risks**: task tracker linkage (standalone issue, no epic parent) is the one genuinely
new policy path; a regression here could mis-link task issues or break story sub-issue linkage if the
adapters are touched.
**Deployment Risks**: an additive change that accidentally perturbs `developStoryWorkflow` (shared
state base, shared `index.ts`) would surface as story-pipeline regression.

**Mitigation Strategies**:
- **Descriptor-only discipline, contract single-sourced** (NFR7) — task needs are expressed through
  the existing contract; a true gap is escalated to epic.14 as a finding, never patched locally.
- **Existing 56 specs + 12 harnesses green, unchanged, after every story** (NFR1) — the regression
  oracle proving develop-story is unaffected.
- **New specs + a new end-to-end harness for task behaviour** (NFR4) — the task pipeline gets its own
  proof, including the standalone-tracker-linkage policy.
- **`tsc --noEmit` + full suite gate before merge** (NFR2) — no non-building intermediate state.
- **Tracker adapters reused unmodified** (CR4) — only the descriptor's linkage policy differs; the 8
  tracker specs stay green to prove transport is untouched.
- **Dogfood the real pipeline** (FR11) — run an actual remediation task end-to-end; the strongest
  available eval of both the task pipeline and the epic.14 abstraction.

---

## Epic and Story Structure

### Complexity Assessment — 1/6 signals → single epic (justified)

| Signal | Present? | Notes |
| --- | --- | --- |
| Domain breadth (2+ functional areas) | **No** | One functional area: the develop-task descriptor + its dogfood proof. |
| Parallelism opportunity | **Partial** | A few stories (resolve, tracker, agents) are loosely independent, but all converge on one descriptor and depend on epic.14; not worth a multi-epic split. |
| Story volume (8+) | **No** | 5 stories — within the 3–6 target. |
| Dependency isolation | **No** | Stories share one descriptor and the epic.14 factory; the dogfood story depends on all others. |
| Risk isolation | **No** | Risk is contained by descriptor-only discipline and the unchanged-specs guard, not by epic boundaries. |
| Timeline variance | **No** | One coherent deliverable with a single objective (ship + prove the task pipeline). |

**Score: 1/6 → a single epic is appropriate.** This is not an artificial collapse: the natural
sibling functional area (the framework extraction) is already its own PRD/epic (prd.A / epic.14).
prd.B houses exactly one epic — the develop-task descriptor.

### Epic Approach

**Epic Structure Decision**: **single epic** — "Develop-Task Pipeline (Second Work-Item Descriptor)"
(relative **Epic 1**; will claim **registry epic.15** at `/create-epic` time). Rationale: one
coherent, sequenced deliverable — author the `taskDescriptor`, wire it through the epic.14 factory,
give it production-invocation parity, and prove it with a real task. The framework it builds on is a
separate epic (epic.14); the develop-task consumer is this one.

> **Epic numbering note:** referred to here as "Epic 1" (relative). The actual epic file will claim
> the next globally-unique number from `docs/development/epic-registry.md` (expected **15**) at
> `/create-epic` time.

---

## Epic Details

### Epic 1 — Develop-Task Pipeline (Second Work-Item Descriptor)

**Epic Goal**: Deliver `developTaskWorkflow` as `createDevelopPipeline(taskDescriptor)` — a second
`WorkItemDescriptor` consuming the epic.14 factory — with full production-invocation parity, and
prove both the pipeline and the epic.14 abstraction by running a real technical task end-to-end.

**Integration Requirements**: every story is additive and develop-story-preserving; the existing 56
specs + 12 harnesses pass unchanged and `tsc --noEmit` is clean after each; new task behaviour is
covered by new co-located specs + a new harness; `index.ts` registration stays additive; the epic.14
`WorkItemDescriptor` contract is consumed unmodified (gaps escalated, not patched); ADR 0001
invariants and CR1–CR4 hold throughout.

> **Prerequisite:** epic.15 implementation requires **epic.14 complete** (the `pipeline/` layer +
> `createDevelopPipeline` factory + `WorkItemDescriptor` contract must exist). This PRD may be
> authored and the epic created while epic.14 is in progress, but stories should not be *developed*
> until the factory has landed.
>
> **Execution order:** 1.1 (task state `.extend`) → 1.2 (task resolve + branch strategy) → 1.3 (task
> artifact naming + standalone tracker linkage) → 1.4 (task agent fragments + descriptor assembly +
> factory wiring + additive registration + cold-resume entrypoint) → 1.5 (dogfood end-to-end proof).
>
> **Story sequencing confirmation:** state and resolution come first (they have no dependency beyond
> the base schema), then the tracker-linkage policy, then the descriptor that assembles all the
> pieces and wires the workflow, and finally the dogfood proof that exercises the whole thing. Does
> this order make sense given the dependency graph and the epic.14 prerequisite?

---

#### Story 1.1 — Extend pipeline state for tasks (`developTaskStateSchema`)

As a **pipeline maintainer**,
I want **a `developTaskStateSchema` produced by `.extend()`-ing the shared base `pipelineStateSchema` with the task-specific fields**,
so that **the task pipeline reuses the base state instead of copying or forking the story schema**.

**Acceptance Criteria**
1. `pipelines/develop-task/state.ts` defines `developTaskStateSchema = pipelineStateSchema.extend({
   ...task fields })` — `taskId`, `resolvedTaskFile`, `taskBranch`, and any other task-only fields —
   adding nothing to and removing nothing from the base schema (additive-only, CR2).
2. No story-specific field is required by the task schema; no base-schema field is duplicated locally.
3. A new co-located spec asserts the task schema is a superset of the base and round-trips a
   representative task run-state.

**Integration Verification**
- **IV1:** All 56 specs + 12 harnesses pass unchanged; `developStoryStateSchema` and the base schema
  are untouched.
- **IV2:** `tsc --noEmit` clean; the task schema composes with the factory's state typing.
- **IV3:** N/A (no runtime behaviour yet — schema only).

---

#### Story 1.2 — Task resolve step + branch strategy

As a **pipeline maintainer**,
I want **a `resolve-task-step` that resolves the work item from `docs/tasks/` + the task registry, plus a branch strategy that forks from `develop`**,
so that **the task pipeline locates its work item and branches correctly without a parent epic**.

**Acceptance Criteria**
1. `pipelines/develop-task/resolve-task-step.ts` resolves a task from `docs/tasks/` and
   `docs/tasks/task-registry.md`, deriving `taskId`, task directory, and `feature/task.{id}.{name}`
   branch — mirroring `resolve-story-step.ts` and reusing the work-item-agnostic resolution helpers
   (FR5).
2. The descriptor's `branchStrategy` branches `feature/task.{id}.{name}` from `develop` (no epic
   parent) and targets the PR at `develop` (FR4).
3. New co-located specs cover resolution (found / ambiguous / not-found) and branch derivation.

**Integration Verification**
- **IV1:** All 56 specs + 12 harnesses pass unchanged; the develop-story resolve/branch paths are
  unaffected.
- **IV2:** Resolution handles the task-registry shape (`Next Available Task Number`, ID/title/status
  rows) and refuses a missing/ambiguous task with blocking issues, identical in shape to story
  resolution.
- **IV3:** `tsc --noEmit` clean; the resolve step's output schema composes with the factory spine.

---

#### Story 1.3 — Task artifact naming + standalone tracker linkage

As a **pipeline maintainer**,
I want **the descriptor's `task.{id}.*` artifact naming and a standalone tracker-linkage policy (no epic parent)**,
so that **task runs produce correctly-named artifacts and create standalone issues like the `/develop-task` skill**.

**Acceptance Criteria**
1. The descriptor's `artifactNaming` yields the `task.{id}.*` canon for review/gate/qa/bug/dod/
   implementation files, co-located in the task directory (FR3).
2. The descriptor's tracker linkage creates/maintains a **standalone** issue with no parent-epic
   sub-issue: GitHub per `ensure-task-github-issue` semantics (board add, Priority, milestone default
   "Technical Tasks (standalone)"); Jira per `sync-jira-task` (backlog add, no Epic Link) — reusing
   the existing adapters **unmodified** (FR7, CR4).
3. New specs assert the naming canon and the standalone-linkage policy; the 8 existing tracker specs
   stay green (transport untouched).

**Integration Verification**
- **IV1:** All 56 specs + 12 harnesses pass unchanged — especially the tracker specs and the
  gate/transport harnesses that import the adapters.
- **IV2:** Task issues are created without a parent-epic link; story sub-issue linkage is unaffected
  (the linkage policy is descriptor-supplied, not adapter-baked).
- **IV3:** Bug-report and gate artifacts use the `task.{id}.*` names and remain idempotent /
  single-owned (ADR 0001 inv 4).

---

#### Story 1.4 — Task agent fragments, descriptor assembly, factory wiring & registration

As a **pipeline maintainer**,
I want **review-task/qa-task agent fragments, the assembled `taskDescriptor`, `developTaskWorkflow = createDevelopPipeline(taskDescriptor)`, additive registration, and a cold-resume entrypoint**,
so that **the develop-task pipeline is fully wired, runnable, and resumable like develop-story**.

**Acceptance Criteria**
1. Task-specific agent fragments are supplied to the epic.14 shared templates for the roles that
   differ (review-task: success criteria + impl-phase verification + NFR assessment; qa-task: task
   DoD), with develop/qaFix/finalise/commit reusing the shared templates (FR8); agent-output
   discriminated-union schemas are unchanged.
2. `taskDescriptor` is assembled with the full `WorkItemDescriptor` shape (kind, artifactNaming,
   branchStrategy, statusLifecycle, writableSections, resolveStep, agents) consuming the epic.14
   contract **unmodified** (FR1, NFR7); `developTaskWorkflow = createDevelopPipeline(taskDescriptor)`
   (FR2).
3. `developTaskWorkflow` is registered **additively** in `index.ts` alongside `developStoryWorkflow`
   (NFR5), and a cold-resume entrypoint (`pipelines/develop-task/resume-run.ts`) mirrors
   `resume-run.ts` / `resumeDevelopStoryRun` (FR10). New specs cover descriptor assembly, agent
   fragments, and registration.
4. FR9 is **enforced, not merely declared** — with the inherited substrate distinguished from the new
   descriptor surface:
   - **(a) Inherited (regression assertion, no new code):** the existing generic `workspace-path-guard`
     (`isWritableRepoPath`, from task.2 — accepted, already in the baseline) already refuses writes to
     `docs/tasks/task.{id}.*` doc and artifact (`gate`/`qa`/`bug`/`implementation`/`review`) paths
     while allowing working-dir source writes. A spec asserts this still holds when driven through the
     task pipeline; **no guard code is added or modified** (CR4).
   - **(b) New (task descriptor):** `taskDescriptor.writableSections` lists the task-doc writable
     headings (status, change log, implementation notes) and `statusLifecycle` carries the task
     lifecycle (`Ready for Development → 🔄 In Progress → ⏸️ Paused → ✅ Completed / ❌ Cancelled`); a
     spec asserts the deterministic task-doc/dev-record tool applies the **task** `writableSections`
     (not the hardcoded story-section allowlist) and the task lifecycle. If the generic doc tool
     cannot consume the task `writableSections` unmodified, it is logged as an epic.14 finding (NFR7),
     not patched locally.

**Integration Verification**
- **IV1:** All 56 specs + 12 harnesses pass unchanged; `developStoryWorkflow` id/handle and the
  shared `pipeline/` layer are untouched.
- **IV2:** `developTaskWorkflow` reuses the shared loop bounds, four gates, and suspend/resume code
  paths without re-implementation (NFR3); the Mastra server registers and invokes it.
- **IV3:** `tsc --noEmit` clean; if any task need cannot be expressed through the contract, it is
  logged as an epic.14 finding rather than patched locally (NFR7).
- **IV4:** The task write surface does not perturb develop-story — `workspace-path-guard` and the
  story-section allowlist (`isWritableStorySection` in `develop-output.ts`) are unchanged; the story
  dev-record/story-edit tools and `developStoryStateSchema` status handling are untouched (the task
  surface is descriptor-supplied, no shared tool edited).

---

#### Story 1.5 — Dogfood end-to-end proof (real task run)

As a **pipeline maintainer**,
I want **a real technical task run end-to-end through `developTaskWorkflow`, with a new harness capturing it**,
so that **the task pipeline and the epic.14 abstraction are proven on a genuine work item, not just unit specs**.

**Acceptance Criteria**
1. A real remediation task (candidate `task.8` or `task.9` — or any other unblocked, **undeveloped**
   remediation task available at story-development time, reserved so the dogfood is not starved by
   parallel task development — chosen when one is unblocked and design-bearing) is executed from
   resolve → commit by `developTaskWorkflow`, producing the full `task.{id}.*` artifact set on a
   `feature/task.{id}.{name}` branch with a `develop`-targeted PR (FR11).
2. A new end-to-end harness (`pipelines/develop-task/*.harness.ts`) exercises the task pipeline —
   the develop-task analogue of the develop-story harness — and is added to the harness suite.
3. The run is recorded (which task, outcome, any contract gaps surfaced to epic.14) so the dogfood
   doubles as the epic.14 abstraction eval.

**Integration Verification**
- **IV1:** All 56 existing specs + 12 harnesses pass unchanged; the new task harness passes; total
  suite green.
- **IV2:** The dogfood task's resulting PR and tracker issue follow the task policy (branch from /
  PR into `develop`; standalone issue, no epic parent).
- **IV3:** The end-to-end run completes within the shared loop bounds and exercises the same gate /
  resume code paths as develop-story (no task-specific divergence in control flow).

---

## Checklist Results

### Executive Summary

- **PRD type:** Brownfield enhancement (new feature — second pipeline descriptor — on existing
  architecture).
- **Overall readiness:** High. Scope, requirements, and story sequence are grounded in the
  remediation plan (Epic 15), the `/develop-task` skill spec, and the live develop-story tree.
- **Scope clarity:** Strong — single epic, descriptor-only, develop-story untouched, contract
  single-sourced (gaps escalated to epic.14).
- **Primary residual risk:** the epic.14 `WorkItemDescriptor` contract proving insufficient for a
  real task need; mitigated by NFR7 (escalate, don't patch) and the dogfood proof (FR11/Story 1.5).
- **Key dependency:** epic.14 must be complete before epic.15 stories are developed.

### Category Analysis

| Category | Status | Notes |
| --- | --- | --- |
| Problem & scope | PASS | Epic 15 is the single driver; scope is the task descriptor + dogfood. |
| Requirements (FR/NFR) | PASS | 11 FRs (capability-focused), 7 NFRs (all with measurable bars). |
| Compatibility (CR1–CR4) | PASS | API/state/consistency/integration all covered; tracker reused unmodified. |
| Technical constraints | PASS | Stack, layout, integration approach, risks all grounded in the existing tree. |
| Epic/story structure | PASS | 5 stories, each with AC + IV; sequenced for buildable intermediate states. |
| Brownfield safety | PASS | Additive-only, revertible, develop-story-preserving; ADR 0001 invariants restated per-story. |

### Brownfield Requirement-Quality Checks

- **Check 1 — Measurability:** PASS. NFRs carry concrete bars (56 specs, 12 harnesses + new task
  specs/harness, `tsc --noEmit` clean, additive-only, contract-unmodified). No vague adjectives in
  FRs/NFRs.
- **Check 2 — Implementation Leakage:** PASS. Technology names present (Mastra, zod, octokit,
  jira.js) are the *capability* (the existing stack the enhancement integrates with), not
  prescriptions of new implementation choices.
- **Check 3 — Traceability:** PASS. Every FR traces to a stated Goal (the descriptor, factory
  wiring, production parity, dogfood proof, contract validation).
- **Check 4 — NFR SMART:** PASS. Each NFR is specific, measured, achievable (grounded in the
  existing suite + epic.14 factory), relevant, and condition-bound ("after each story").

**Quality checks: 4/4 passed.**

### Final Decision

**READY FOR EPIC CREATION** (pending epic.14 completion before story *development*). This PRD is the
requirements frame for registry epic.15. Proceed to `/create-epic` to claim the epic number and
author the epic file; then `/create-story` for the five stories above.

---

## Next Steps

### Architect Prompt (integration-focused)

> **Context:** `docs/prd/development/prd.develop-task-workflow/prd.develop-task-workflow.md` (this
> PRD), `docs/development/pipeline-review-remediation-plan.md` (Epic 15), and the sibling
> `prd.pipeline-framework` (epic.14 — the factory this builds on). ADR 0001 (invariants) and ADR
> 0002 (porting map) are load-bearing. The `/develop-task` skill (`.claude/skills/develop-task/`) is
> the behavioural spec.
>
> **Task:** Validate the develop-task descriptor design before Epic 15 stories are authored.
> Specifically:
> 1. Confirm the `taskDescriptor` axes (kind, `task.{id}.*` naming, branch-from-`develop`,
>    task-registry resolve, task status lifecycle/writable surface, standalone tracker linkage,
>    review-task/qa-task agent fragments) are **complete and sufficient** — does the epic.14
>    `WorkItemDescriptor` contract express all of them without modification?
> 2. Identify any contract gap the task consumer reveals (a field missing or mis-shaped) — and
>    confirm the right response is to escalate it to epic.14's surface (NFR7), not patch locally.
> 3. Confirm the standalone tracker-linkage policy (no epic parent) can be expressed as a
>    descriptor-supplied policy over the **unmodified** adapters, so story sub-issue linkage and the
>    8 tracker specs are unaffected.
> 4. Confirm production-invocation parity (cold-resume entrypoint mirroring `resume-run.ts` +
>    additive `index.ts` registration) is the right surface, and advise on story sequencing for
>    minimal risk.
>
> **Constraints:** descriptor-only (develop-story untouched, `pipeline/` layer unmodified); existing
> 56 specs + 12 harnesses must pass unchanged; new task specs + a new harness for new behaviour;
> `index.ts` registration additive (CR1/NFR5); ADR 0001's four invariants must hold; the
> `WorkItemDescriptor` contract consumed unmodified (NFR7).
>
> **Integration testing strategy:** new co-located specs cover the descriptor, task resolve step,
> task state extension, standalone-linkage policy, and agent fragments; at least one new end-to-end
> harness exercises the task pipeline; the existing 8 tracker specs + the gate/transport harnesses
> are the guard that the reused adapters are untouched. Each story runs the full suite + `tsc
> --noEmit` green before merge. The dogfood task run (Story 1.5) is the end-to-end proof.
>
> **Rollback:** additive, one concern per PR — any story is revertible by reverting its single PR;
> develop-story, the shared `pipeline/` layer, and durable state remain compatible throughout.

### Handoff

This PRD is **documentation-only** and complete. To proceed (as separate steps):

1. `/create-epic` — claim **epic.15** from the registry and author the epic file under
   `docs/prd/development/prd.develop-task-workflow/epics/epic.15.develop-task-pipeline/`, using the
   Epic 1 detail above. (Author now if desired; develop stories only after epic.14 lands.)
2. `/review-epic` — structural/duplication/conflict check before stories.
3. `/create-story` ×5 — author the five stories (1.1–1.5) with the AC + IV above.
4. `/develop-story` (or `/develop-task` once it exists) each — dogfood through the pipeline where
   practical; Story 1.5 is itself a dogfood of develop-task.

> **No UX Expert prompt** — this enhancement has no UI surface.
