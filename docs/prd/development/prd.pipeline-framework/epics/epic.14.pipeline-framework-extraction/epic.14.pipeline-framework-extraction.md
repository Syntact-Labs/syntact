---
epic_number: 14
title: "Pipeline Framework Extraction & Work-Item Descriptor"
domain: "development"
status: "✅ Complete"
priority: "High"
estimated_stories: 7
created: 2026-06-13
target_completion: 2026-07-15
prd_source: "docs/prd/development/prd.pipeline-framework/prd.pipeline-framework.md"
github_issue: 163
last_reviewed: 2026-06-15
---

# [Epic 14] Pipeline Framework Extraction & Work-Item Descriptor - Brownfield Enhancement

## Epic Goal

Separate pipeline-generic machinery from story-specific composition so develop pipelines are
**descriptors, not forks** — delivering a `src/mastra/pipeline/` layer, a `WorkItemDescriptor`
contract plus `createDevelopPipeline` factory, and a `developStoryWorkflow` re-expressed through the
factory with **byte-equivalent** runtime behaviour. This is the precondition for the planned
`/develop-task` pipeline (Epic 15 / prd.B).

## Epic Description

**Source PRD**: [View document](https://github.com/Gamaroff/syntact/blob/develop/docs/prd/development/prd.pipeline-framework/prd.pipeline-framework.md)

**Existing System Context:**

- Current relevant functionality: `syntact` hosts the **`developStoryWorkflow`** — a deterministic
  Mastra port of the `/develop-story` skill pipeline (full spine Phase -1 → Phase 0 → Stages 1–8,
  bounded develop/QA loops `MAX_ITER=5` / `MAX_QA_CYCLES=5`, all four Epic 13 approval gates,
  resume/re-materialization, GitHub/Jira/Bitbucket tracker adapters, lite-mode routing). Covered by
  **57 co-located specs and 12 integration harnesses**.
- Technology stack: TypeScript (ESM, Node ≥22.13), Mastra `@mastra/core ^1.38.0`, `zod ^4`,
  LibSQL durable state + DuckDB observability, test runner `node --experimental-strip-types`.
- Integration points: per-run `Workspace` (`LocalFilesystem` + sandbox seam); tracker SDKs (octokit,
  jira.js, Bitbucket REST); git over `file://` and remote origins; `src/mastra/index.ts` composition
  root.

**Enhancement Details:**

- What's being added/changed: introduce a shared `src/mastra/pipeline/` layer (workspace, tracker,
  gates, loops, generic tools, base state) and a `WorkItemDescriptor` contract consumed by a
  `createDevelopPipeline(descriptor)` factory; re-express `developStoryWorkflow` as
  `createDevelopPipeline(storyDescriptor)`. Driven by remediation finding **F10**: ~183 of 189
  `.ts` files (95% of non-test source) live under `develop-story/` paths but are substantively
  generic.
- How it integrates: the descriptor layer (`pipelines/`) depends on the generic layer (`pipeline/`)
  only through the factory and the `WorkItemDescriptor` contract — never the reverse. `index.ts`
  registration stays additive; the `developStoryWorkflow` handle is unchanged (CR1/NFR5).
- Success criteria: **byte-equivalent** runtime behaviour — all 57 specs + 12 harnesses pass
  **unchanged** and `tsc --noEmit` stays clean after every story; the next pipeline becomes a
  ~150-line descriptor rather than a fork of 183 files.

## Stories Breakdown

**Epic Story Guidelines:**

- **User-Value First:** Organize by user value, not technical layers.
- **No Forward Dependencies:** Stories must NOT depend on future stories within the epic. Each must be independently completable.
- **Incremental Technical Setup:** Create database entities or infrastructure ONLY in the story that first needs them.

> **Execution order:** 14.6 (ADR, doc-only — may land first) → 14.1 (state) → 14.2 (workspace/tools)
> → 14.3 (tracker/gates/loops) → **14.3.1 (relocate + genericize the spine step wrappers)** → 14.4
> (descriptor + factory) → 14.5 (agents). The story numbering follows the dependency order; 14.6 is
> listed first because it is doc-only and may land at any time. **14.3.1 was inserted 2026-06-15** — a
> precursor discovered during the 14.4 develop run: 14.1–14.3 moved the underlying
> functions/tools/gates/loops into `pipeline/` but never the 18 `createStep` spine wrappers, which the
> 14.4 factory must import from `pipeline/`.
>
> **Note on scope:** this epic carries **7 stories** (above the usual 3-story brownfield guideline)
> because the source PRD's complexity assessment deliberately keeps the framework extraction as a
> single, sequenced, move-only refactor and defers the develop-task descriptor to its own PRD/epic
> (prd.B / Epic 15). Stories are sequenced so the tree builds at every step.

### Stories Overview

| Story  | Status         | Priority | Description                                                                          |
| ------ | -------------- | -------- | ------------------------------------------------------------------------------------ |
| 14.6   | ❌ Not Started | High     | ADR 0002: skill-to-workflow porting map (doc-only; may land first)                   |
| 14.1   | ✅ Complete    | High     | Extract `pipeline/state` — base schema + `.extend()` pattern                         |
| 14.2   | ✅ Complete    | High     | Extract `pipeline/workspace` + `pipeline/tools` (move-only)                          |
| 14.3   | ✅ Complete    | High     | Extract `pipeline/tracker` + `pipeline/gates` + `pipeline/loops`                     |
| 14.3.1 | ❌ Not Started | High     | Relocate + genericize the 18 spine `createStep` wrappers into `pipeline/` (Ready for Development — unblocks 14.4) |
| 14.4   | ⚠️ Blocked     | High     | Define `WorkItemDescriptor` + `createDevelopPipeline` factory; re-express develop-story (blocked by 14.3.1) |
| 14.5   | ❌ Not Started | Medium   | Parameterize agent instructions (shared templates + descriptor fragments)            |

### Story 14.6: ADR 0002 — skill-to-workflow porting map

> Sequenced first by convenience (doc-only, no code dependency); numbered to match the
> remediation plan's "porting-map ADR (can land first)".
>
> **Deliverable ownership:** the ADR file itself is **executed by standalone Task 7**
> (`docs/tasks/task.7.adr-porting-map/`). This story is the **requirement frame and acceptance
> gate** over that output — it does not re-author the ADR. Task 7 carries a reciprocal pointer back
> to this story. Neither should be worked twice.

As a **pipeline maintainer**,
I want **an ADR that records, per legacy skill mechanism, its pipeline-layer disposition (PORT / REPLACE / OMIT)**,
So that **future `/develop-*` ports follow a template instead of re-litigating every decision**.

**Acceptance Criteria:**

**Given** the develop-story pipeline was ported from the `/develop-story` skill,
**When** ADR 0002 is authored (by Task 7) and reviewed under this story,
**Then** `docs/architecture/decisions/adr.0002.skill-to-workflow-porting-map.md` exists, is
structured like ADR 0001, and is verified here against the criteria below (this story accepts Task
7's output; it does not re-author the ADR),
**And** each legacy skill mechanism is classified PORT / REPLACE / OMIT with its Mastra replacement
or deliberate omission (hooks/locks → durable state + suspend/resume; context hygiene → step
boundaries; Q3/high-risk gate → silent skip with the Epic 13 gate system as future home; bug reports
→ the Task 3 step side-effect; banners → observability spans; etc.),
**And** the ADR is usable as the porting template for the develop-task pipeline (prd.B / Epic 15).

**Integration Verification:**

- **IV1:** No source code changes — `src/mastra` is untouched; the full suite remains green.
- **IV2:** The ADR's PORT rows for already-shipped mechanisms (workspace file-edit tools per Task 2,
  bug-report side-effects per Task 3) match the implemented behaviour.
- **IV3:** N/A (doc-only; no runtime/performance surface).

### Story 14.1: Extract `pipeline/state` (base schema + `.extend()` pattern)

As a **pipeline maintainer**,
I want **the shared pipeline state fields factored into a base `pipelineStateSchema` that develop-story extends**,
So that **a new descriptor reuses the base state instead of copying the whole schema**.

**Acceptance Criteria:**

**Given** the durable `stateSchema` currently lives entirely under `develop-story/`,
**When** the shared fields are extracted,
**Then** `src/mastra/pipeline/state/` holds a base `pipelineStateSchema` containing the
work-item-agnostic fields (pipeline-progress, terminal reason, loop counters, gate state,
workspace/tracker handles),
**And** `developStoryStateSchema = pipelineStateSchema.extend({ ...story-specific fields })` with no
field dropped (additive-only),
**And** the state spec(s) relocate with the schema and pass unchanged.

**Integration Verification:**

- **IV1:** All 57 specs + 12 harnesses pass unchanged; `developStoryWorkflow` runs end-to-end in its
  harness with identical state transitions.
- **IV2:** A run suspended under the pre-extraction schema is still resumable (CR2 — superset check).
- **IV3:** No change to state size/serialization cost beyond the schema reshape; harness timings show
  no regression.

### Story 14.2: Extract `pipeline/workspace` + `pipeline/tools` (move-only)

As a **pipeline maintainer**,
I want **the workspace lifecycle and generic deterministic tools moved into `pipeline/`**,
So that **all descriptors share one provisioning/sandbox/tooling implementation**.

**Acceptance Criteria:**

**Given** the workspace lifecycle and generic tools live under `develop-story/`,
**When** they are relocated one subsystem per the move,
**Then** `pipeline/workspace/` contains provision, sandbox, re-materialize, resume, cleanup, and
`pipeline/tools/` contains run-command, file-edit, run-tests, repo-root, commit, branch — each with
its tool/pure-helper split intact,
**And** all import paths are updated, spec files relocated alongside source, with no re-export shim
left behind,
**And** the tools retain their ADR 0001 properties (pure, single-purpose, never agent-callable for
commit/tracker).

**Integration Verification:**

- **IV1:** All 57 specs + 12 harnesses pass unchanged; the file-edit and workspace harnesses
  exercise the moved code.
- **IV2:** Sandbox/filesystem provider selection (`SYNTACT_SANDBOX_PROVIDER`) and the FR6 path guard
  behave identically.
- **IV3:** `tsc --noEmit` clean; no behavioural change in commit/push re-entry semantics (ADR 0001
  inv 4).

### Story 14.3: Extract `pipeline/tracker` + `pipeline/gates` + `pipeline/loops`

As a **pipeline maintainer**,
I want **the tracker adapters, approval-gate machinery, and bounded-loop logic moved into `pipeline/`**,
So that **the integration seams and control-flow guards are shared, single-owned, and idempotent across descriptors**.

**Acceptance Criteria:**

**Given** the tracker, gate, and loop machinery live under `develop-story/`,
**When** they are relocated,
**Then** `pipeline/tracker/` (github/jira/bitbucket adapters, hooks, creds, retry),
`pipeline/gates/` (approval gates, decisions, on-halt), and `pipeline/loops/` (bounded-loop checks,
stall detection, caps) exist with imports updated and specs relocated,
**And** the four Epic 13 approval gates and both bounded loops (`MAX_ITER`, `MAX_QA_CYCLES`) are
unchanged in behaviour,
**And** tracker side-effects remain idempotent and single-owned (ADR 0001 inv 4).

**Integration Verification:**

- **IV1:** All 57 specs + 12 harnesses pass unchanged — especially the approval-gate,
  approval-transport, on-halt, resume, and deny-teardown harnesses.
- **IV2:** GitHub/Jira/Bitbucket adapter behaviour identical (marker-keyed upsert, no-op transitions,
  board-move warnings) — proven by the 8 tracker specs plus the gate/transport harnesses that
  exercise the adapters (CR4).
- **IV3:** Gate suspend/resume payloads byte-identical; loop bounds and HALT-with-snapshot unchanged.

### Story 14.3.1: Relocate + genericize the develop-story spine step wrappers into `pipeline/`

> **Inserted 2026-06-15** as a precursor discovered during the 14.4 develop run. Stories 14.1–14.3
> relocated the underlying functions/tools/gates/loops into `pipeline/` but never the **18 `createStep`
> spine wrappers** (all of which still live in `workflows/develop-story/steps/` and import
> `developStoryStateSchema`). The 14.4 factory must assemble the spine from `pipeline/`, which is
> impossible while the wrappers live in `workflows/develop-story`. This story closes that gap so 14.4
> becomes the thin factory + descriptor it is written to be. Decisions D1/D2/D3 settled in review
> (D1→generic state param; D2/D3→agent + tool decoupling deferred to 14.4).

As a **pipeline maintainer**,
I want **the 18 develop-story spine `createStep` wrappers relocated into `pipeline/` and decoupled from the story state schema**,
So that **Story 14.4's `createDevelopPipeline` factory can assemble the spine from `pipeline/` without violating the layering invariant**.

**Acceptance Criteria:**

**Given** the 18 spine `createStep` wrappers still live under `workflows/develop-story/steps/` and all
import `developStoryStateSchema`,
**When** they are relocated into `pipeline/` (per the confirmed relocation map) and re-typed onto base
state,
**Then** every relocated step declares `stateSchema: pipelineStateSchema` and reads story-specific
fields through `PipelineState & Partial<WorkItemStateExtension>` (D1→a), `resolveStoryStep` stays the
lone story-flavoured step (becomes `descriptor.resolveStep` in 14.4), and the Task 7 layering grep is
clean for `pipeline/**` step files,
**And** the spine still assembles + registers byte-identically — workflow id `develop-story-workflow`,
input/output/state schemas and `.branch`/`.dountil`/`asLinkedStep` wiring unchanged; `index.ts`
path-only.

**Integration Verification:**

- **IV1:** All 57 specs + 12 harnesses pass **unchanged** — assertions unedited, only import paths
  change (NFR1/NFR4).
- **IV2:** `index.ts` registers the same `developStoryWorkflow` handle (NFR5).
- **IV3:** End-to-end harness run produces identical artifacts, gate payloads, and loop/halt outcomes;
  suspend/resume payloads byte-identical (the D1-a stateSchema-narrowing canary).

### Story 14.4: Define `WorkItemDescriptor` + `createDevelopPipeline` factory; re-express develop-story

As a **pipeline maintainer**,
I want **a `WorkItemDescriptor` contract and a `createDevelopPipeline(descriptor)` factory, with `developStoryWorkflow` re-expressed through it**,
So that **the next pipeline is a descriptor, and the abstraction is proven on the existing one first**.

**Acceptance Criteria:**

**Given** the generic subsystems are now in `pipeline/`,
**When** the descriptor contract and factory are introduced,
**Then** `WorkItemDescriptor` is defined with the full shape `{ kind, artifactNaming, branchStrategy,
statusLifecycle, writableSections, resolveStep, agents: { review, develop, qa, qaFix, finalise,
commit } }`,
**And** `createDevelopPipeline(descriptor)` assembles the full spine (provision → resolve → Stages
1–8, develop/QA loops, four gates, resume/re-materialize) from a descriptor,
**And** `developStoryWorkflow = createDevelopPipeline(storyDescriptor)` with the workflow id, input
schema, and run/resume API unchanged (CR1).

**Integration Verification:**

- **IV1:** All 57 specs + 12 harnesses pass **unchanged** — the byte-equivalence proof (NFR4).
- **IV2:** `index.ts` registers the same `developStoryWorkflow` handle (NFR5); the Mastra server
  invokes it identically.
- **IV3:** End-to-end harness run produces identical artifacts, gate payloads, and loop/halt outcomes
  vs. pre-extraction.

### Story 14.5: Parameterize agent instructions (shared templates + descriptor fragments)

As a **pipeline maintainer**,
I want **pipeline agent instructions assembled from shared templates plus descriptor-supplied fragments**,
So that **a descriptor's agents are rebuilt from templates rather than hand-authored per pipeline**.

**Acceptance Criteria:**

**Given** the develop-story agents currently carry hand-authored instructions,
**When** instruction assembly is parameterized,
**Then** shared prompt templates exist for the pipeline agent roles (review, develop, qa, qaFix,
finalise, commit) and the `storyDescriptor` supplies the story-specific fragments (wording,
write-surface rules, artifact naming),
**And** the develop-story agents are rebuilt from templates + the story fragments and produce the
same structured outputs,
**And** the agent-output discriminated-union schemas are unchanged.

**Integration Verification:**

- **IV1:** All 57 specs + 12 harnesses pass unchanged — agent-output specs prove identical structured
  results.
- **IV2:** The FR6 write-surface rules (story-doc paths refused; writes confined to `workingDir`)
  behave identically when sourced from descriptor fragments.
- **IV3:** No change to agent token/latency profile beyond instruction assembly; harness runs show no
  regression.

**Status Indicators**:

- ❌ Not Started
- 🔄 In Progress
- ⚠️ Blocked
- ✅ Complete

## Story Flow

```mermaid
---
title: Epic 14 value stream — extraction sequence (move-only, buildable at every step)
---
flowchart LR
  S6["Story 14.6<br/>ADR 0002 porting map<br/>(doc-only — may land first)"]
  S1["Story 14.1<br/>pipeline/state<br/>(base schema + .extend)"]
  S2["Story 14.2<br/>pipeline/workspace + tools"]
  S3["Story 14.3<br/>pipeline/tracker + gates + loops"]
  S31["Story 14.3.1<br/>relocate + genericize<br/>spine step wrappers"]
  S4["Story 14.4<br/>WorkItemDescriptor + factory<br/>(re-express develop-story)"]
  S5["Story 14.5<br/>parameterize agent instructions"]

  S1 --> S2 --> S3 --> S31 --> S4 --> S5
  S6 -.independent / anytime.-> S4

  classDef doc stroke-dasharray: 5 5,opacity:0.7;
  class S6 doc;
```

**Architectural assumptions:** the code stories form a strict dependency chain — extract the
lowest-coupling foundations first (state → workspace/tools → tracker/gates/loops), **relocate the
spine step wrappers into `pipeline/` (14.3.1)** so the factory can import them, introduce the factory
(14.4) only once all its dependencies live in `pipeline/`, and parameterize agents last (14.5).
Story 14.6 (ADR) is doc-only with no code dependency and may land at any time; it informs the
porting decisions the factory work (14.4) relies on.

## Compatibility Requirements

- [ ] Existing APIs remain unchanged — `developStoryWorkflow` workflow id, input schema, and
  run/resume API stay identical (CR1).
- [ ] Database schema changes backward compatible — durable `stateSchema` remains an additive-only
  superset; pre-extraction suspended runs stay resumable (CR2).
- [ ] Code consistency — pipeline-layer code follows existing conventions: tool/pure-helper split,
  `requestContext` request-scoped handles, discriminated-union agent outputs, type-strip-safe
  helpers, and all four ADR 0001 invariants (CR3).
- [ ] Integration compatibility — tracker adapters, sandbox/workspace seam, and credential
  resolution behave identically, proven by the 8 tracker specs plus the gate/transport harnesses
  (CR4).
- [ ] Performance impact minimal — no regression in harness timings; `tsc --noEmit` stays clean
  (NFR2).

## Risk Mitigation

- **Primary Risk:** silent behavioural drift during a large (183-file) move-only refactor — either an
  import-path break or an accidental change masked by a relocated-but-not-rerun spec.
- **Mitigation:** one subsystem per story/PR, move-only (bounded blast radius); the 57 specs + 12
  harnesses pass **unchanged** after every story (assertions never edited, so drift cannot hide
  behind a rewritten test); `tsc --noEmit` + full suite gate before each merge; ADR 0001 invariants
  restated in every story's AC; byte-equivalence framed as the proof in every story.
- **Rollback Plan:** each story is a single move-only PR — revert that PR to undo it; the
  `developStoryWorkflow` handle and durable state remain compatible throughout, so no run is
  stranded by a revert.

## Definition of Done

- [ ] All 7 stories completed with acceptance criteria and integration verification met.
- [ ] Existing functionality verified — all 57 specs + 12 harnesses pass **unchanged** after each
  story (NFR1, NFR4).
- [ ] Integration points working correctly — tracker/sandbox/credential seams proven by the
  integration-point oracle (CR4).
- [ ] `tsc --noEmit` clean and `index.ts` registration additive after every story (NFR2, NFR5).
- [ ] ADR 0002 authored (Task 7) and accepted under Story 14.6.
- [ ] No regression in existing features — `developStoryWorkflow` exhibits byte-equivalent runtime
  behaviour.

## Completion Tracking

**Review**: ✅ Critical/Major recommendations from `epic.14.review.1.pipeline-framework-extraction.md` implemented 2026-06-13 — see review report for details.

**Epic Progress**: [43%] (3 of 7 stories accepted: 14.1, 14.2, 14.3)

**Timeline**:

- **Started**: [Date]
- **Target**: 2026-07-15
- **Completed**: [Date]

**Story Completion**:

- Story 14.6: ❌ Not Started
- Story 14.1: ✅ Complete
- Story 14.2: ✅ Complete
- Story 14.3: ✅ Complete
- Story 14.3.1: ❌ Not Started (Ready for Development — unblocks 14.4)
- Story 14.4: ⚠️ Blocked (by 14.3.1)
- Story 14.5: ❌ Not Started

**Update Progress**: Calculate as (completed stories / total stories) × 100
