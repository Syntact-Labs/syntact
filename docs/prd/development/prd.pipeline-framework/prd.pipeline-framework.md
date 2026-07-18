---
title: Pipeline Framework Extraction — Brownfield Enhancement PRD
domain: development
feature: pipeline-framework
type: prd
status: ✅ Complete
mode: brownfield
version: 1.1
created: 2026-06-13
updated: 2026-06-18
author: gamaroff@gmail.com
stepsCompleted: [1, 2, 3, 4, 5, 6]
source-plan: docs/development/pipeline-review-remediation-plan.md
fixes-finding: F10
houses-epic: "Epic 1 (relative) → registry epic.14"
---

# Pipeline Framework Extraction — Brownfield Enhancement PRD

## Intro Project Analysis and Context

### Existing Project Overview

#### Analysis Source

IDE-based fresh analysis of the `syntact` repository, grounded in:

- The pipeline review remediation plan (`docs/development/pipeline-review-remediation-plan.md`),
  whose finding **F10** is the sole driver of this PRD.
- Direct inspection of `src/mastra/` (189 `.ts` files at time of writing — 121 non-test source +
  56 specs + 12 harnesses).
- The sibling PRD `prd.develop-story-workflow` (Epics 6–13), which delivered the machinery this
  PRD re-organizes, and **ADR 0001** (`docs/architecture/decisions/adr.0001.pipeline-lifecycle-and-side-effect-ownership.md`),
  whose four invariants must survive the extraction unchanged.

No `document-existing-project` output exists; the architecture concept docs under
`docs/architecture/concepts/` (`coding-standards.md`, `tech-stack.md`, `source-tree.md`) are
populated and serve as the always-load context set.

#### Current Project State

`syntact` is a working Mastra application (ESM, Node ≥22.13, `@mastra/core ^1.38.0`, `zod ^4`,
test runner `node --experimental-strip-types`). It hosts the **`developStoryWorkflow`** — a
deterministic Mastra port of the legacy `/develop-story` skill pipeline. The workflow is faithful
and mature: full spine (Phase -1 provision → Phase 0 resolve → Stages 1–8), bounded develop/QA
loops (`MAX_ITER=5` / `MAX_QA_CYCLES=5`), all four Epic 13 approval gates, resume /
re-materialization, tracker adapters (GitHub/Jira/Bitbucket), and lite-mode routing — covered by
**56 co-located specs and 12 integration harnesses**.

The structural problem this PRD addresses: **183 of the 189 `.ts` files** under `src/mastra/`
live beneath `*/develop-story/` paths (`tools/develop-story/`, `workflows/develop-story/`,
`workspace/develop-story/`, `agents/develop-story/`) — equivalently, **115 of the 121 non-test
source files** (95%). Most of that machinery — workspace
provisioning, sandbox, tracker adapters, approval gates, bounded loops, generic deterministic
tools, base state — is **pipeline-generic**, not story-specific. The story-specific coupling is
naming, not substance. This blocks cheap reuse for the planned `/develop-task` pipeline (and any
future `/develop-*`): without extraction, the second pipeline would be a **fork**, not a
descriptor.

### Available Documentation Analysis

Using existing project analysis (no `document-existing-project` run needed — the repo is
well-documented for this scope):

- [x] Tech Stack Documentation — `docs/architecture/concepts/tech-stack.md`
- [x] Source Tree/Architecture — `docs/architecture/concepts/source-tree.md`
- [x] Coding Standards — `docs/architecture/concepts/coding-standards.md`
- [x] API Documentation — sibling PRD `prd.develop-story-workflow` (Run-Input Contract, State Model)
- [ ] External API Documentation — N/A (no new external integrations)
- [ ] UX/UI Guidelines — N/A (no UI surface)
- [x] Technical Debt Documentation — `docs/development/pipeline-review-remediation-plan.md` (F10)
- [x] Other — **ADR 0001** (lifecycle & side-effect ownership invariants); these are the
  load-bearing constraints the extraction must not break.

### Enhancement Scope Definition

#### Enhancement Type

- [x] **Major Feature Modification** (structural refactor of an established subsystem)
- [x] **Integration with New Systems** (lays the seam future `/develop-*` pipelines integrate against)

#### Enhancement Description

Separate pipeline-generic machinery from story-specific composition so develop pipelines are
**descriptors, not forks**. Introduce a shared `src/mastra/pipeline/` layer and a
`WorkItemDescriptor` contract consumed by a `createDevelopPipeline(descriptor)` factory; re-express
the existing `developStoryWorkflow` as `createDevelopPipeline(storyDescriptor)` with byte-equivalent
runtime behaviour. This is a **move-only refactor plus one new abstraction** — no behavioural change.

#### Impact Assessment

- [x] **Major Impact (architectural changes required)** — introduces a new layering boundary and
  relocates ~183 files. The impact is structural (file location, import paths, a new factory seam),
  **not behavioural**: the proof bar is that all 56 specs and 12 harnesses pass *unchanged*.

### Goals and Background Context

#### Goals

- Establish a work-item-agnostic `src/mastra/pipeline/` layer (workspace, tracker, gates, loops,
  generic tools, base state) with zero story-specific coupling.
- Define a complete `WorkItemDescriptor` contract and a `createDevelopPipeline(descriptor)` factory
  that assembles the full pipeline spine from a descriptor.
- Re-express `developStoryWorkflow` through the factory with **byte-equivalent** runtime behaviour,
  proven by the existing 56 specs + 12 harnesses passing unchanged.
- Make the next pipeline (`/develop-task`, Epic 15 / prd.B) a ~150-line descriptor rather than a
  fork of 183 files.
- Record the skill→workflow porting decisions once (ADR 0002) so future ports do not re-litigate
  them.

#### Background Context

The develop-story pipeline was built epic-by-epic (Epics 6–13) directly under `develop-story/`
paths because it was the only consumer. The remediation review (finding **F10**) flagged that this
naming-level coupling now blocks the planned `/develop-task` work: ~96% of the `.ts` tree (and 95%
of non-test source) is nominally "develop-story" but substantively generic. Forking it for each new work-item type would
duplicate the workspace/sandbox/tracker/gate/loop machinery and let the copies drift — exactly the
kind of divergence ADR 0001 was written to prevent.

This PRD frames the extraction as a contained, low-behavioural-risk refactor: physically move the
generic machinery into `pipeline/`, define the descriptor contract, and re-base develop-story onto
the factory. It is the **precondition for Epic 15** (the develop-task pipeline, which gets its own
PRD `prd.B`) and the home for **registry epic.14**. The develop-task descriptor itself is
deliberately *out of scope here* — this PRD proves the factory with one descriptor (story) and
defers the second (task) so the abstraction is validated before it is multiplied.

### Change Log

| Change | Date | Version | Description | Author |
| --- | --- | --- | --- | --- |
| Initial draft | 2026-06-13 | 1.0 | PRD authored from remediation plan (F10, prd.A). Decisions confirmed: physical move (plan layout), specs+harnesses-green proof bar, full `WorkItemDescriptor` contract specified here with develop-task deferred to prd.B. Verified counts: 56 specs / 12 harnesses / 183 of 189 files coupled. | gamaroff@gmail.com |
| Review fixes applied | 2026-06-13 | 1.1 | Applied 5 recommendations from review-prd (`prd.review.1.pipeline-framework.md`): clarified 189 `.ts` vs 121 non-test source framing (M1); corrected "tracker harnesses" → tracker specs + gate/transport harnesses in CR4, Story 1.3 IV2, Architect Prompt (M2); status Draft→Approved (M3); made Story 1.6 ⇄ Task 7 ownership explicit (M4); added explicit execution-order line (M5). No `src/mastra` change. | Claude (review-prd) |

---

## Requirements

### Functional

- **FR1:** The codebase MUST provide a pipeline-generic layer at `src/mastra/pipeline/` containing
  the work-item-agnostic machinery — `workspace/` (provision, sandbox, re-materialize, resume,
  cleanup), `tracker/` (github/jira/bitbucket adapters, hooks, credentials, retry), `gates/`
  (approval-gate machinery, decisions, on-halt), `loops/` (bounded-loop checks, stall detection,
  caps), `tools/` (run-command, file-edit, run-tests, repo-root, commit, branch), and `state/`
  (base pipeline state schema) — with no import dependency on story-specific types or paths.
- **FR2:** A `WorkItemDescriptor` contract MUST exist that fully parameterizes a develop pipeline:
  `{ kind, artifactNaming, branchStrategy, statusLifecycle, writableSections, resolveStep,
  agents: { review, develop, qa, qaFix, finalise, commit } }`. The contract is defined in full by
  this PRD; `storyDescriptor` is its only consumer here (taskDescriptor is prd.B / Epic 15).
- **FR3:** A `createDevelopPipeline(descriptor)` factory MUST assemble the complete pipeline spine
  from a descriptor — Phase -1 provision → Phase 0 resolve → Stages 1–8, the bounded develop and QA
  loops, all four approval gates, and resume/re-materialization — so that producing a new pipeline
  is supplying a descriptor, not authoring a workflow.
- **FR4:** `developStoryWorkflow` MUST be re-expressed as `createDevelopPipeline(storyDescriptor)`
  and exhibit runtime behaviour equivalent to the pre-extraction workflow (same state transitions,
  same artifacts, same gate payloads, same loop/halt outcomes).
- **FR5:** The base pipeline state schema MUST be extensible via a `.extend()` pattern such that
  develop-story state = base state + story-specific fields, preserving the additive-only state
  discipline (ADR 0001, Epic 12).
- **FR6:** Pipeline agent instructions MUST be assembled from shared prompt templates plus
  descriptor-supplied fragments (work-item wording, write-surface rules), so a descriptor's agents
  are rebuilt from templates rather than hand-authored per pipeline.
- **FR7:** The pipeline-generic deterministic tools (`run-command`, file-edit, `run-tests`,
  `repo-root`, `commit`, `branch`) MUST be relocated to `pipeline/tools/` and consumed by all
  descriptors without story-specific coupling, retaining their ADR 0001 tool/pure-helper split.
- **FR8:** A porting-map ADR (`adr.0002.skill-to-workflow-porting-map.md`) MUST record, for each
  legacy skill mechanism, its pipeline-layer disposition — PORT / REPLACE / OMIT — as the reusable
  template that future `/develop-*` ports follow instead of re-deriving each decision.

### Non Functional

- **NFR1:** All **56** co-located specs and **12** integration harnesses MUST pass **unchanged**
  (assertions unmodified; spec files relocate alongside their source) after each extraction story —
  this is the primary behaviour-preservation proof.
- **NFR2:** `tsc --noEmit` MUST remain clean (zero new type errors) after each story; the tree never
  lands in a non-type-checking state on `develop`.
- **NFR3:** The re-expressed `developStoryWorkflow` MUST preserve the loop bounds (`MAX_ITER=5`,
  `MAX_QA_CYCLES=5`) and all four Epic 13 approval gates with identical suspend/resume semantics.
- **NFR4:** Runtime behaviour MUST be byte-equivalent — identical state transitions, artifact
  outputs, and gate payloads — with the existing harness suite as the regression oracle; no new
  behavioural regression is introduced by relocation.
- **NFR5:** `src/mastra/index.ts` composition-root registration MUST remain additive: zero removal
  or rename of existing registered exports (`developStoryWorkflow` id/handle unchanged).
- **NFR6:** Each extraction story MUST be independently mergeable and revertible (one subsystem per
  PR, move-only); no story leaves the tree in a non-building or spec-red state.

### Compatibility Requirements

- **CR1:** **Existing API compatibility** — the `developStoryWorkflow` public entrypoint (workflow
  id, input schema, run/resume API) MUST remain unchanged so existing callers and the Mastra server
  invoke it identically after extraction.
- **CR2:** **State schema compatibility** — the durable `stateSchema` MUST remain a superset
  (additive-only) of the pre-extraction schema, so any run persisted/suspended before the change
  remains resumable after it.
- **CR3:** **Code consistency** — pipeline-layer code MUST follow the existing conventions:
  tool/pure-helper split, `requestContext` request-scoped handles, discriminated-union agent
  outputs, type-strip-safe helpers, and all four ADR 0001 invariants (engine-owned lifecycle, pure
  tools/agents, artifact-ground-truth state, idempotent single-owned side-effects).
- **CR4:** **Integration compatibility** — the tracker adapters (GitHub/Jira/Bitbucket), the
  sandbox/workspace seam, and credential resolution MUST behave identically post-extraction, proven
  by the integration-point oracle passing unchanged: the 8 tracker specs
  (`github-adapter`/`jira-adapter`/`bitbucket-adapter`/`publish-tracker-adapter`/`resolve-tracker`/`tracker-hooks`/`creds`/`with-retry`)
  plus the gate/transport harnesses that exercise the adapters (`approval-transport`,
  `on-halt-gate-step`, `pre-finalise-gate`).

---

## Technical Constraints and Integration Requirements

### Existing Technology Stack

**Languages**: TypeScript (ESM, `"type": "module"`), targeting Node ≥22.13.
**Frameworks**: Mastra (`@mastra/core ^1.38.0`) — workflows, agents, tools, workspace primitives.
**Validation/Schema**: `zod ^4` (the `stateSchema` and all tool/agent I/O contracts).
**Database/State**: Mastra durable workflow state (LibSQL `default` store); DuckDB `observability`
domain for spans.
**Infrastructure**: per-run `Workspace` (`LocalFilesystem` + sandbox seam); tracker SDKs (octokit,
jira.js, Bitbucket REST). Test runner: `node --experimental-strip-types` (no build step for specs).
**External Dependencies**: GitHub/Jira/Bitbucket tracker APIs; git over `file://` and remote
origins; no new external dependency is introduced by this enhancement.

### Integration Approach

**Reorganization Strategy** (confirmed: physical move per the plan's target layout):

```
src/mastra/
├── pipeline/                  # shared, work-item-agnostic (NEW home)
│   ├── workspace/             # provision, sandbox, re-materialize, resume, cleanup
│   ├── tracker/               # adapters (github/jira/bitbucket), hooks, creds, retry
│   ├── gates/                 # approval-gate machinery, decisions, on-halt
│   ├── loops/                 # bounded-loop checks, stall detection, caps
│   ├── tools/                 # run-command, file-edit, run-tests, repo-root, commit, branch
│   └── state/                 # base pipelineStateSchema (shared fields)
├── pipelines/
│   └── develop-story/         # descriptor + thin step compositions + story agents
└── index.ts                   # composition root — registration stays additive
```

Files are moved into their new home **one subsystem per story**; spec files relocate alongside the
source they cover; import paths are updated in the same PR; `index.ts` re-points its imports. No
re-export shims and no transitional double-home — the move is complete per subsystem.

**Factory Integration Strategy**: a `createDevelopPipeline(descriptor)` factory composes the spine
from a `WorkItemDescriptor`. `developStoryWorkflow` becomes `createDevelopPipeline(storyDescriptor)`;
the workflow id and public surface are unchanged (CR1).

**State Integration Strategy**: a base `pipelineStateSchema` in `pipeline/state/` holds shared
fields; `developStoryStateSchema = base.extend({ ...story fields })` (CR2, additive-only).

**Testing Integration Strategy**: specs move with their source and are **not rewritten**; the 56
specs + 12 harnesses are the regression oracle (NFR1, NFR4). Each story runs the full suite + `tsc
--noEmit` green before merge (NFR2, NFR6).

### System Topology

```mermaid
---
title: Pipeline framework layering — pipeline/ (generic) vs pipelines/ (descriptors)
---
flowchart TB
  subgraph CR["Composition root"]
    IDX["src/mastra/index.ts<br/>(additive registration — CR1/NFR5)"]
  end

  subgraph DESC["pipelines/ — work-item descriptors"]
    SD["develop-story/<br/>storyDescriptor + story agents"]
    TD["develop-task/<br/>taskDescriptor<br/>(prd.B / Epic 15 — deferred)"]
  end

  FAC["createDevelopPipeline(descriptor)<br/>assembles the spine"]

  subgraph PIPE["pipeline/ — shared, work-item-agnostic"]
    ST["state/ — base pipelineStateSchema (.extend)"]
    WS["workspace/ — provision · sandbox · re-materialize · resume · cleanup"]
    TR["tracker/ — github · jira · bitbucket · creds · retry"]
    GA["gates/ — approval gates · decisions · on-halt"]
    LO["loops/ — bounded checks · stall detection · caps"]
    TO["tools/ — run-command · file-edit · run-tests · repo-root · commit · branch"]
  end

  IDX --> SD
  SD --> FAC
  TD -.deferred.-> FAC
  FAC --> ST
  FAC --> WS
  FAC --> TR
  FAC --> GA
  FAC --> LO
  FAC --> TO

  classDef deferred stroke-dasharray: 5 5,opacity:0.6;
  class TD deferred;
```

**Architectural assumptions:** the descriptor layer (`pipelines/`) depends on the generic layer
(`pipeline/`) only through the `createDevelopPipeline` factory and the `WorkItemDescriptor` contract
— never the reverse — so the generic layer carries no knowledge of any specific work item. The
develop-task descriptor is shown deferred (prd.B / Epic 15): this PRD validates the seam with one
consumer before a second is added.

### Code Organization and Standards

**File Structure Approach**: the `pipeline/` ⊕ `pipelines/` split above; co-located `.spec.ts` next
to each source file; `.harness.ts` integration harnesses retained alongside the code they exercise.
**Naming Conventions**: existing repo canon — kebab-case file names, `*-tool.ts` (Mastra tool
wrapper) + bare helper (`*.ts`) pure-logic split, `*-step.ts` for workflow steps, `*-agent.ts` for
agents.
**Coding Standards**: `docs/architecture/concepts/coding-standards.md`; ADR 0001 invariants are
load-bearing and enforced per-story in acceptance criteria.
**Documentation Standards**: ADR 0002 records the porting map; the epic's stories cite the specific
files they relocate; this PRD is the requirements frame.

### Deployment and Operations

**Build Process Integration**: no build step for specs (`node --experimental-strip-types`);
`mastra build` and `tsc --noEmit` must stay green (NFR2). If Task 6 (CI) has landed, the per-PR
`typecheck + lint + test` gate guards each extraction story automatically.
**Deployment Strategy**: incremental, one subsystem per PR onto `develop`; the Mastra server keeps
registering the same `developStoryWorkflow` handle throughout (CR1, NFR5).
**Monitoring and Logging**: unchanged — the DuckDB `observability` spans and LibSQL state store are
generic infrastructure already; relocating their callers does not change emitted telemetry.
**Configuration Management**: unchanged — no new env vars; sandbox/filesystem provider selection
(`SYNTACT_SANDBOX_PROVIDER`) is part of the generic workspace layer being moved.

### Risk Assessment and Mitigation

**Technical Risks**: a move-only refactor of 183 files risks silent import-path breakage or an
accidental behavioural change masked by a relocated-but-not-rerun spec.
**Integration Risks**: the tracker/sandbox/credential seams are the highest-value integration
points; a subtle change there would not surface in unit specs alone.
**Deployment Risks**: a half-extracted tree (some callers on old paths, some on new) landing on
`develop` would break the build for other work.

**Mitigation Strategies**:
- **One subsystem per story/PR, move-only** (NFR6) — bounded blast radius, trivially revertible.
- **Specs + harnesses green, unchanged, after every story** (NFR1) — assertions are not edited, so a
  behavioural drift cannot hide behind a rewritten test; the 12 harnesses specifically guard the
  integration seams (CR4).
- **`tsc --noEmit` + full suite gate before merge** (NFR2) — no non-building intermediate state.
- **ADR 0001 invariants restated in each story's AC** (CR3) — reviewers check one invariant set, not
  re-reason per file.
- **Byte-equivalence framed as the proof in every story** (NFR4) — "move-only; no behavioural change;
  proof = existing specs + harnesses pass unchanged."
- **Dogfood** — run these stories through the develop-story pipeline itself where practical (the best
  available eval of the very machinery being moved).

---

## Epic and Story Structure

### Complexity Assessment — 1/6 signals → single epic (justified)

| Signal | Present? | Notes |
| --- | --- | --- |
| Domain breadth (2+ functional areas) | **No** | One functional area: framework extraction. |
| Parallelism opportunity | **No** | Move-only refactors are tightly sequenced (each story depends on the prior layout). |
| Story volume (8+) | **No** | ~6 stories — within the 3–6 target. |
| Dependency isolation | **No** | Stories share one tree and one factory seam; not independently shippable in arbitrary order. |
| Risk isolation | **Partial** | Risk is contained by the move-only discipline, not by epic boundaries. |
| Timeline variance | **No** | One coherent refactor with a single delivery objective. |

**Score: 1/6 → a single epic is appropriate.** This is *not* an artificial collapse: the natural
second functional area — the **develop-task pipeline** — is deliberately split out to its own PRD
(`prd.B`) and epic (registry epic.15), per the remediation plan's portfolio structure. prd.A houses
exactly one epic: the framework extraction.

### Epic Approach

**Epic Structure Decision**: **single epic** — "Pipeline Framework Extraction & Work-Item
Descriptor" (relative **Epic 1**; will claim **registry epic.14** at `/create-epic` time). Rationale:
a single, sequenced, move-only refactor of one subsystem plus one new abstraction (the descriptor +
factory). The develop-task consumer is a separate PRD/epic to keep this one focused on validating the
seam with a single descriptor before multiplying it.

> **Epic numbering note:** referred to here as "Epic 1" (relative). The actual epic file will claim
> the next globally-unique number from `docs/development/epic-registry.md` (currently **14**) at
> `/create-epic` time.

---

## Epic Details

### Epic 1 — Pipeline Framework Extraction & Work-Item Descriptor

**Epic Goal**: Separate pipeline-generic machinery from story-specific composition so develop
pipelines are descriptors, not forks — delivering a `src/mastra/pipeline/` layer, a
`WorkItemDescriptor` contract + `createDevelopPipeline` factory, and a `developStoryWorkflow`
re-expressed through the factory with byte-equivalent behaviour.

**Integration Requirements**: every story is move-only and behaviour-preserving; all 56 specs + 12
harnesses pass unchanged and `tsc --noEmit` is clean after each; `index.ts` registration stays
additive; ADR 0001 invariants and CR1–CR4 hold throughout. Stories are sequenced so the tree builds
at every step.

> **Execution order:** 1.6 (ADR, doc-only — may land first) → 1.1 (state) → 1.2 (workspace/tools)
> → 1.3 (tracker/gates/loops) → 1.4 (descriptor + factory) → 1.5 (agents). Stories are listed
> below with 1.6 first to reflect this; the numbering otherwise follows the dependency order.
>
> **Story sequencing confirmation:** this order is designed to extract the lowest-coupling
> foundations first (state, then workspace/tools, then tracker/gates/loops), introduce the factory
> only once its dependencies are in `pipeline/`, and parameterize agents last. The ADR (Story 1.6)
> may land first since it is doc-only. Does this order make sense given the dependency graph?

---

#### Story 1.6 — ADR 0002: skill-to-workflow porting map

> Sequenced first by convenience (doc-only, no code dependency); numbered 1.6 to match the
> remediation plan's "porting-map ADR (can land first)".
>
> **Deliverable ownership (confirmed):** the ADR file itself is **executed by standalone Task 7**
> (`docs/tasks/task.7.adr-porting-map/`). This story is the **requirement frame and acceptance
> gate** over that output — it does not re-author the ADR. Task 7 carries a reciprocal pointer back
> to this story. The two are intentionally retained (Task 7 = executable vehicle, Story 1.6 = PRD
> requirement); neither should be worked twice.

As a **pipeline maintainer**,
I want **an ADR that records, per legacy skill mechanism, its pipeline-layer disposition (PORT / REPLACE / OMIT)**,
so that **future `/develop-*` ports follow a template instead of re-litigating every decision**.

**Acceptance Criteria**
1. `docs/architecture/decisions/adr.0002.skill-to-workflow-porting-map.md` exists (authored by
   Task 7) and is verified here against the criteria below — this story accepts Task 7's output, it
   does not re-author the ADR. The ADR is structured like ADR 0001.
2. Each legacy skill mechanism is classified PORT / REPLACE / OMIT with its Mastra replacement or
   deliberate omission (hooks/locks → durable state + suspend/resume; context hygiene → step
   boundaries; Q3/high-risk gate → silent skip with the Epic 13 gate system as future home; bug
   reports → the Task 3 step side-effect; banners → observability spans; etc.).
3. The ADR is usable as the porting template for the develop-task pipeline (prd.B / Epic 15).

**Integration Verification**
- **IV1:** No source code changes — `src/mastra` is untouched; the full suite remains green.
- **IV2:** The ADR's PORT rows for the already-shipped mechanisms (workspace file-edit tools per
  Task 2, bug-report side-effects per Task 3) match the implemented behaviour.
- **IV3:** N/A (doc-only; no runtime/performance surface).

---

#### Story 1.1 — Extract `pipeline/state` (base schema + `.extend()` pattern)

As a **pipeline maintainer**,
I want **the shared pipeline state fields factored into a base `pipelineStateSchema` that develop-story extends**,
so that **a new descriptor reuses the base state instead of copying the whole schema**.

**Acceptance Criteria**
1. `src/mastra/pipeline/state/` holds a base `pipelineStateSchema` containing the work-item-agnostic
   fields (pipeline-progress, terminal reason, loop counters, gate state, workspace/tracker handles).
2. `developStoryStateSchema = pipelineStateSchema.extend({ ...story-specific fields })`; no field is
   dropped (additive-only).
3. State spec(s) relocate with the schema and pass unchanged.

**Integration Verification**
- **IV1:** All 56 specs + 12 harnesses pass unchanged; `developStoryWorkflow` runs end-to-end in its
  harness with identical state transitions.
- **IV2:** A run suspended under the pre-extraction schema is still resumable (CR2 — superset check).
- **IV3:** No change to state size/serialization cost beyond the schema reshape; harness timings show
  no regression.

---

#### Story 1.2 — Extract `pipeline/workspace` + `pipeline/tools` (move-only)

As a **pipeline maintainer**,
I want **the workspace lifecycle and generic deterministic tools moved into `pipeline/`**,
so that **all descriptors share one provisioning/sandbox/tooling implementation**.

**Acceptance Criteria**
1. `pipeline/workspace/` contains provision, sandbox, re-materialize, resume, cleanup; `pipeline/tools/`
   contains run-command, file-edit, run-tests, repo-root, commit, branch — each with its
   tool/pure-helper split intact.
2. All import paths updated; spec files relocated alongside source; no re-export shim left behind.
3. The tools retain their ADR 0001 properties (pure, single-purpose, never agent-callable for
   commit/tracker).

**Integration Verification**
- **IV1:** All 56 specs + 12 harnesses pass unchanged; the file-edit and workspace harnesses
  exercise the moved code.
- **IV2:** Sandbox/filesystem provider selection (`SYNTACT_SANDBOX_PROVIDER`) and the FR6 path guard
  behave identically.
- **IV3:** `tsc --noEmit` clean; no behavioural change in commit/push re-entry semantics (ADR 0001 inv 4).

---

#### Story 1.3 — Extract `pipeline/tracker` + `pipeline/gates` + `pipeline/loops`

As a **pipeline maintainer**,
I want **the tracker adapters, approval-gate machinery, and bounded-loop logic moved into `pipeline/`**,
so that **the integration seams and control-flow guards are shared, single-owned, and idempotent across descriptors**.

**Acceptance Criteria**
1. `pipeline/tracker/` (github/jira/bitbucket adapters, hooks, creds, retry), `pipeline/gates/`
   (approval gates, decisions, on-halt), and `pipeline/loops/` (bounded-loop checks, stall
   detection, caps) exist with imports updated and specs relocated.
2. The four Epic 13 approval gates and both bounded loops (`MAX_ITER`, `MAX_QA_CYCLES`) are
   unchanged in behaviour.
3. Tracker side-effects remain idempotent and single-owned (ADR 0001 inv 4).

**Integration Verification**
- **IV1:** All 56 specs + 12 harnesses pass unchanged — especially the approval-gate,
  approval-transport, on-halt, resume, and deny-teardown harnesses.
- **IV2:** GitHub/Jira/Bitbucket adapter behaviour identical (marker-keyed upsert, no-op transitions,
  board-move warnings) — proven by the 8 tracker specs plus the gate/transport harnesses that
  exercise the adapters (CR4).
- **IV3:** Gate suspend/resume payloads byte-identical; loop bounds and HALT-with-snapshot unchanged.

---

#### Story 1.4 — Define `WorkItemDescriptor` + `createDevelopPipeline` factory; re-express develop-story

As a **pipeline maintainer**,
I want **a `WorkItemDescriptor` contract and a `createDevelopPipeline(descriptor)` factory, with `developStoryWorkflow` re-expressed through it**,
so that **the next pipeline is a descriptor, and the abstraction is proven on the existing one first**.

**Acceptance Criteria**
1. `WorkItemDescriptor` is defined with the full shape: `{ kind, artifactNaming, branchStrategy,
   statusLifecycle, writableSections, resolveStep, agents: { review, develop, qa, qaFix, finalise,
   commit } }`.
2. `createDevelopPipeline(descriptor)` assembles the full spine (provision → resolve → Stages 1–8,
   develop/QA loops, four gates, resume/re-materialize) from a descriptor.
3. `developStoryWorkflow = createDevelopPipeline(storyDescriptor)`; the workflow id, input schema,
   and run/resume API are unchanged (CR1).

**Integration Verification**
- **IV1:** All 56 specs + 12 harnesses pass **unchanged** — the byte-equivalence proof (NFR4).
- **IV2:** `index.ts` registers the same `developStoryWorkflow` handle (NFR5); the Mastra server
  invokes it identically.
- **IV3:** End-to-end harness run produces identical artifacts, gate payloads, and loop/halt outcomes
  vs. pre-extraction.

---

#### Story 1.5 — Parameterize agent instructions (shared templates + descriptor fragments)

As a **pipeline maintainer**,
I want **pipeline agent instructions assembled from shared templates plus descriptor-supplied fragments**,
so that **a descriptor's agents are rebuilt from templates rather than hand-authored per pipeline**.

**Acceptance Criteria**
1. Shared prompt templates exist for the pipeline agent roles (review, develop, qa, qaFix, finalise,
   commit); the `storyDescriptor` supplies the story-specific fragments (wording, write-surface
   rules, artifact naming).
2. The develop-story agents are rebuilt from templates + the story fragments and produce the same
   structured outputs.
3. The agent-output discriminated-union schemas are unchanged.

**Integration Verification**
- **IV1:** All 56 specs + 12 harnesses pass unchanged — agent-output specs prove identical structured
  results.
- **IV2:** The FR6 write-surface rules (story-doc paths refused; writes confined to `workingDir`)
  behave identically when sourced from descriptor fragments.
- **IV3:** No change to agent token/latency profile beyond instruction assembly; harness runs show no
  regression.

---

## Checklist Results

### Executive Summary

- **PRD type:** Brownfield enhancement (structural refactor + one new abstraction).
- **Overall readiness:** High. Scope, requirements, and story sequence are tightly grounded in the
  remediation plan and verified against the live tree (183/189 coupled files; 56 specs; 12
  harnesses).
- **Scope clarity:** Strong — single epic, deliberate deferral of the develop-task descriptor to
  prd.B.
- **Primary residual risk:** silent behavioural drift during a large move; mitigated by the
  unchanged-specs/harnesses proof bar and one-subsystem-per-PR discipline.

### Category Analysis

| Category | Status | Notes |
| --- | --- | --- |
| Problem & scope | PASS | F10 is the single driver; scope is the extraction only. |
| Requirements (FR/NFR) | PASS | 8 FRs (capability-focused), 6 NFRs (all with measurable bars). |
| Compatibility (CR1–CR4) | PASS | API/state/consistency/integration all covered. |
| Technical constraints | PASS | Stack, layout, integration approach, risks all grounded. |
| Epic/story structure | PASS | 6 stories, each with AC + IV; sequenced for buildable intermediate states. |
| Brownfield safety | PASS | Move-only, revertible, behaviour-preserving; ADR 0001 invariants restated per-story. |

### Brownfield Requirement-Quality Checks

- **Check 1 — Measurability:** PASS. NFRs carry concrete bars (56 specs, 12 harnesses, `tsc
  --noEmit` clean, additive-only). No vague adjectives in FRs/NFRs.
- **Check 2 — Implementation Leakage:** PASS. Technology names present (Mastra, zod, LibSQL) are the
  *capability* (the existing stack the enhancement must integrate with), not prescriptions of new
  implementation choices.
- **Check 3 — Traceability:** PASS. Every FR traces to a stated Goal (the `pipeline/` layer, the
  descriptor/factory, byte-equivalent re-expression, the ADR).
- **Check 4 — NFR SMART:** PASS. Each NFR is specific, measured, achievable (grounded in the existing
  suite), relevant, and condition-bound ("after each story").

**Quality checks: 4/4 passed.**

### Final Decision

**READY FOR EPIC CREATION.** This PRD is the requirements frame for registry epic.14. Proceed to
`/create-epic` to claim the epic number and author the epic file; then `/create-story` for the six
stories above.

---

## Next Steps

### Architect Prompt (integration-focused)

> **Context:** `docs/prd/development/prd.pipeline-framework/prd.pipeline-framework.md` (this PRD) and
> `docs/development/pipeline-review-remediation-plan.md` (finding F10). ADR 0001
> (`docs/architecture/decisions/adr.0001...md`) is load-bearing.
>
> **Task:** Validate the extraction design before Epic 14 stories are authored. Specifically:
> 1. Confirm the `pipeline/` ⊕ `pipelines/` boundary is the right cut — that the six proposed
>    `pipeline/` subsystems (state, workspace, tracker, gates, loops, tools) are genuinely
>    work-item-agnostic, and nothing story-specific leaks down.
> 2. Pressure-test the `WorkItemDescriptor` shape `{ kind, artifactNaming, branchStrategy,
>    statusLifecycle, writableSections, resolveStep, agents{...} }` against both the story pipeline
>    (proven here) and the *anticipated* task pipeline (prd.B) — does the contract hold for the
>    second consumer without rework, or is a field missing/over-specified?
> 3. Confirm the base-state `.extend()` pattern preserves additive-only state and resume
>    compatibility (CR2).
> 4. Advise on story sequencing for minimal risk: is state → workspace/tools → tracker/gates/loops →
>    factory → agents the lowest-churn order, with the ADR landing first?
>
> **Constraints:** move-only, byte-equivalent behaviour; all 56 specs + 12 harnesses must pass
> unchanged; `index.ts` registration additive (CR1/NFR5); ADR 0001's four invariants must survive.
>
> **Integration testing strategy:** the 12 harnesses are the integration-seam oracle (file-edit,
> approval-gate/transport, on-halt, resume-gate/represent/run, deny-teardown, qa- and
> review-clarifications gates, pre-finalise, bug-report). Tracker adapters are covered by the 8
> tracker specs plus the gate/transport harnesses that import them (`approval-transport`,
> `on-halt-gate-step`, `pre-finalise-gate`). Each story runs the full 56-spec + 12-harness suite +
> `tsc --noEmit` green before merge.
>
> **Rollback:** one subsystem per PR, move-only — any story is revertible by reverting its single PR;
> the workflow handle and durable state remain compatible throughout.

### Handoff

This PRD is **documentation-only** and complete. To proceed (as separate steps):

1. `/create-epic` — claim **epic.14** from the registry and author the epic file under
   `docs/prd/development/prd.pipeline-framework/epics/epic.14.pipeline-framework-extraction/`,
   using the Epic 1 detail above.
2. `/review-epic` — structural/duplication/conflict check before stories.
3. `/create-story` ×6 — author the six stories (1.1–1.6) with the AC + IV above.
4. `/develop-story` each — dogfood through the develop-story pipeline where practical.

> **No UX Expert prompt** — this enhancement has no UI surface.
