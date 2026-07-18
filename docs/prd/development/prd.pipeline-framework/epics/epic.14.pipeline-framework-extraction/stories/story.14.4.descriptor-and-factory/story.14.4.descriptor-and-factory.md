---
epic: epic.14.pipeline-framework-extraction
epic_number: 14
story_number: 4
title: "Define WorkItemDescriptor + createDevelopPipeline factory; re-express develop-story"
status: "accepted"
priority: "High"
prd_source: "docs/prd/development/prd.pipeline-framework/prd.pipeline-framework.md"
story_type: "refactor (introduce abstraction + byte-equivalent re-expression; no behavioural change)"
risk_level: "high"
estimated_effort_hours: 8
created: 2026-06-13
updated: 2026-06-15
completed_date: 2026-06-15
pr_number: 181
dependencies: [story.14.1.extract-pipeline-state, story.14.2.extract-pipeline-workspace-tools, story.14.3.extract-pipeline-tracker-gates-loops, story.14.3.1.relocate-genericize-spine-steps]
github_issue: 168
---

# Story 14.4: Define `WorkItemDescriptor` + `createDevelopPipeline` factory; re-express develop-story

| Field | Value |
|-------|-------|
| GitHub Issue | [#168](https://github.com/Gamaroff/syntact/issues/168) |
| Parent Epic | [#163](https://github.com/Gamaroff/syntact/issues/163) — Pipeline Framework Extraction |
| PRD source | `docs/prd/development/prd.pipeline-framework/prd.pipeline-framework.md` (FR2/FR3/FR4, Story 1.4) |
| Remediation finding | F10 — ~183 of 189 `.ts` files live under `develop-story/` but are substantively generic |
| Governing ADRs | [ADR 0001](../../../../../../../architecture/decisions/adr.0001.pipeline-lifecycle-and-side-effect-ownership.md) — pipeline lifecycle & side-effect ownership; ADR 0002 — skill-to-workflow porting map (Story 14.6 / Task 7) |
| Position in code chain | 14.1 (state) → 14.2 (workspace/tools) → 14.3 (tracker/gates/loops) → **14.4 (descriptor + factory)** → 14.5 (agents) |
| Depends on | Stories 14.1 (`pipeline/state/` base schema + `.extend()`), 14.2 (`pipeline/workspace/` + `pipeline/tools/`), **and** 14.3 (`pipeline/tracker/` + `pipeline/gates/` + `pipeline/loops/`) — all merged |

> **Fourth code story of Epic 14 — the abstraction, not a move.** Stories 14.1–14.3 relocated every
> generic subsystem (state, workspace, tools, tracker, gates, loops) into `src/mastra/pipeline/`. This
> story introduces the two new abstractions that turn "the next pipeline is a fork" into "the next
> pipeline is a descriptor": the **`WorkItemDescriptor`** contract and the
> **`createDevelopPipeline(descriptor)`** factory. It then **re-expresses** the existing
> `developStoryWorkflow` as `createDevelopPipeline(storyDescriptor)` — proving the seam on the one
> consumer that exists before a second is added (the develop-task descriptor is deferred to prd.B /
> Epic 15). The hard constraint is unchanged from the move stories: **byte-equivalent runtime
> behaviour** (NFR4) — the 57 specs + 12 harnesses pass with assertions **unedited**, `tsc --noEmit`
> stays clean, and `index.ts` registers the same `developStoryWorkflow` handle (CR1/NFR5).
>
> Unlike 14.1–14.3 this is **not** a pure `git mv`: it adds new files (the contract + the factory + the
> story descriptor) and reshapes how the spine is *assembled*, while keeping every assembled step's
> runtime behaviour identical. The central design work is the **decomposition judgment** — what the
> factory builds generically vs. what the descriptor supplies (see Dev Notes § Decomposition).

## Status

Accepted

## Definition of Done - PASSED ✅

**Status:** ACCEPTED — 2026-06-15

**QA Gate:** ✅ PASS (100/100) — `story.14.4.gate.1.descriptor-and-factory.yml`

All Definition of Done criteria verified:

- ✅ **Acceptance Criteria:** AC1–AC3 + IV1–IV3 (6/6) — contract, factory, re-expression all implemented and traced.
- ✅ **Tests:** 667 spec cases + 12 harnesses pass with **assertions unedited**; `tsc --noEmit` clean.
- ✅ **PR:** #181 → epic branch (QA-gate-authorised; awaiting human review/merge).
- ✅ **Security:** ADR 0001 inv 2 intact (pure agents, no mutation tools); credentials ephemeral; no secrets/debug.
- ✅ **Compliance:** N/A scope (internal refactor); coding standards met; public workflow API unchanged (NFR5).
- ✅ **Documentation:** Change Log + File List (QA Handoff) + JSDoc; source-tree refresh out of scope.
- ✅ **Layering:** `pipeline/` → `pipelines/`/`workflows/develop-story` grep empty; no shim; workflow id `develop-story-workflow`.

**Detailed Verification Log:** `story.14.4.dod.1.descriptor-and-factory.md`

**Review**: ✅ All review recommendations from `story.14.4.review.2.descriptor-and-factory.md` implemented 2026-06-15 (unblocked after 14.3.1 acceptance; Task 3 reframed to narrow gate/resume-run typing from `WorkItemPipelineState` to base `PipelineState`; 14.3.1 D2/D3 deferred-debt handoff documented). Prior: review.1 recommendations also implemented (resume-run.ts added to Task 3; layering grep corrected; spec count 56→57; `[Source:]` line numbers refreshed).

**Unblocked 2026-06-15** — precursor **Story 14.3.1** (`relocate-genericize-spine-steps`) merged and
accepted (PR #180, DoD 100/100). 14.3.1 relocated the spine `createStep` wrappers into `pipeline/`
(17 relocated; `resolve-story-step` stays story-side as `descriptor.resolveStep`) via
`pipeline/state/work-item-extension.ts`'s `workItemPipelineStateSchema`, and **already removed the
`DevelopStoryState` import** from the two gate steps + `resume-run.ts`, retyping them onto the composed
`WorkItemPipelineState`. This story now reverts to its written scope (thin contract + factory +
re-express); **Task 3 is reframed** (review.2) — the `DevelopStoryState`→removal half is done, so the
remaining work is to narrow the gate steps from `WorkItemPipelineState` to the **base `PipelineState`**
(all five gate fields verified present in the base schema) so the gate machinery is generic over the base
state. See `story.14.4.implementation.1.descriptor-and-factory-initial-run.md` for the original blocking
analysis.

## Story

**As a** pipeline maintainer,
**I want** a `WorkItemDescriptor` contract and a `createDevelopPipeline(descriptor)` factory, with `developStoryWorkflow` re-expressed through it,
**so that** the next pipeline is a descriptor, and the abstraction is proven on the existing one first.

## Acceptance Criteria

1. **The `WorkItemDescriptor` contract is defined in full.** `WorkItemDescriptor` is defined with the
   complete shape `{ kind, artifactNaming, branchStrategy, statusLifecycle, writableSections,
   resolveStep, agents: { review, develop, qa, qaFix, finalise, commit } }`. The contract carries no
   import dependency on story-specific types or paths — it is generic over the work item (FR2). It is
   the only abstraction `pipeline/` exposes to the descriptor layer besides the factory; `storyDescriptor`
   is its sole consumer in this epic (a `taskDescriptor` is prd.B / Epic 15).
   [Source: prd FR2 lines 146-149; epic.14 §Story 14.4 AC]

2. **`createDevelopPipeline(descriptor)` assembles the full spine from a descriptor.** The factory
   composes the complete pipeline graph — Phase -1 provision (re-materialize gate → parse-repo →
   provision → bind-sandbox → resolve-credentials) → Phase 0 resolve (`descriptor.resolveStep` →
   lite-mode → resume-detector gate) → Stages 1–8 (create-branch via `descriptor.branchStrategy`,
   conditional review, bounded develop loop, create-pr, bounded QA loop, finalise, commit) — wiring the
   bounded develop/QA loops (`MAX_ITER=5`, `MAX_QA_CYCLES=5`), all four Epic 13 approval gates, and the
   resume/re-materialization machinery from `pipeline/`. The factory consumes `descriptor.agents` for the
   six pipeline roles and `descriptor.{artifactNaming,branchStrategy,statusLifecycle,writableSections}`
   for the work-item-specific data — so producing a new pipeline is supplying a descriptor, not authoring
   a workflow (FR3). The factory NEVER imports a story-specific module (the layering direction is
   `pipelines/` → factory → `pipeline/`, never the reverse).
   [Source: prd FR3 lines 150-153; epic.14 §Story 14.4 AC; system topology lines 257-300]

3. **`developStoryWorkflow = createDevelopPipeline(storyDescriptor)` with the public surface unchanged.**
   The `storyDescriptor` supplies the story-specific contract values (`kind: 'story'`, story branch/
   artifact naming, the Draft→…→Done status lifecycle, the FR6 write-surface sections, `resolveStoryStep`,
   and the six story agents). The re-expressed workflow keeps the **workflow id** (`develop-story-workflow`),
   the **input schema** (`developStoryInputSchema`), and the **run/resume API** identical (CR1), and
   `src/mastra/index.ts` registers the same `developStoryWorkflow` handle (NFR5).
   [Source: prd FR4 lines 154-156, CR1 lines 189-191, NFR5 lines 182-183; epic.14 §Story 14.4 AC]

**Integration Verification:**

- **IV1:** All 57 specs + 12 harnesses pass **unchanged** — assertions unedited — as the
  byte-equivalence proof (NFR4). No spec/harness is rewritten to accommodate the factory; only import
  paths to the relocated/new modules change. [Source: prd NFR1/NFR4 lines 172-181; epic.14 §IV1]
- **IV2:** `index.ts` registers the same `developStoryWorkflow` handle (NFR5); the Mastra server
  invokes it identically — same id, same input schema, same run/resume entrypoints. [Source: prd NFR5; CR1; epic.14 §IV2]
- **IV3:** An end-to-end harness run produces **identical artifacts, gate payloads, and loop/halt
  outcomes** vs. pre-extraction — same state transitions, same suspend/resume payloads (byte-identical),
  same `MAX_ITER`/`MAX_QA_CYCLES` bounds and HALT-with-snapshot behaviour. [Source: prd NFR3/NFR4; epic.14 §IV3]

## Tasks / Subtasks

> Detailed implementation guide: [story.14.4.plan.descriptor-and-factory.md](story.14.4.plan.descriptor-and-factory.md)
>
> **Scope reminder:** this story introduces two new abstractions and re-expresses one workflow through
> them — it is **not** a `git mv`. The proof bar is identical to the move stories: 57 specs + 12
> harnesses pass with **assertions unedited**, `tsc --noEmit` clean, `index.ts` handle unchanged. The
> one design judgment is the **Decomposition** (Dev Notes) — what the factory builds generically from
> `descriptor.agents`/config vs. what the `storyDescriptor` supplies. Where the source docs do not
> settle a sub-decision, the plan proposes an approach and the task is marked "confirm during
> implementation"; **do not invent** a contract field, file path, or behaviour not traceable to a source.

- [x] Task 1: Define the `WorkItemDescriptor` contract (AC: 1)
  - [x] Create `src/mastra/pipeline/descriptor/work-item-descriptor.ts` exporting the
        `WorkItemDescriptor` type (and any zod schema for the data fields) with the FR2 shape:
        `{ kind, artifactNaming, branchStrategy, statusLifecycle, writableSections, resolveStep,
        agents: { review, develop, qa, qaFix, finalise, commit } }` [Source: prd FR2 lines 146-149]
  - [x] Type each field against its current story-specific source so the contract is *abstraction of
        existing behaviour*, not invention: `artifactNaming` ⇐ `deriveStoryBranch` /
        `ensureReportForStory` naming; `branchStrategy` ⇐ epic/story branch derivation; `statusLifecycle`
        ⇐ the status vocabulary `normalizeStatus` recognises; `writableSections` ⇐ the FR6 write-surface
        rules; `resolveStep` ⇐ a workflow `Step`; `agents` ⇐ the six pipeline agent roles
        [Source: resolve-story.ts (deriveStoryBranch); tools/develop-story/story-status.ts (normalizeStatus); tools/develop-story/implementation-report.ts (ensureReportForStory)]
  - [x] Keep the contract module relative-import-free where it carries co-located unit assertions so it
        loads under `--experimental-strip-types` (project test-runner constraint)
        [Source: project memory — test-runner-strip-types-constraints]

- [x] Task 2: Build the `createDevelopPipeline(descriptor)` factory (AC: 2; IV3)
  - [x] Create `src/mastra/pipeline/factory/create-develop-pipeline.ts` exporting
        `createDevelopPipeline(descriptor: WorkItemDescriptor)` that returns a committed Mastra workflow
        assembling the exact spine currently inline in `develop-story-workflow.ts` (Phase -1 → Phase 0 →
        Stages 1–8 with `.branch` review + `.dountil` develop/QA loops) [Source: develop-story-workflow.ts:97-159]
  - [x] Source the **generic** steps from `pipeline/` (provision/sandbox/credentials from
        `pipeline/workspace/`, the gates from `pipeline/gates/`, the loop guards `shouldExitDevelopLoop`/
        `shouldExitQaLoop` + `MAX_ITER`/`MAX_QA_CYCLES` from `pipeline/loops/`) and the **work-item**
        pieces from the descriptor (`descriptor.resolveStep`; branch derivation via
        `descriptor.branchStrategy`; the develop/QA loop bodies parameterized by `descriptor.agents`)
        [Source: prd FR1 lines 140-145; FR3 lines 150-153; story.14.3 §Scope Partition]
  - [x] Preserve the `asLinkedStep` escape hatch for state-driven steps and the total-partition `.branch`
        predicates verbatim — the factory reproduces the *same* type-link relaxations, not new ones
        [Source: develop-story-workflow.ts:95-159 (asLinkedStep 95; .branch 131-149; .dountil 147,156)]
  - [x] Preserve the single `onFinish`/`onError` hook pair (report-finalisation composed before cleanup)
        — the factory wires the same additive composition [Source: develop-story-workflow.ts:55-69]
  - [x] Derive the workflow `id` so the story descriptor yields `develop-story-workflow` unchanged (CR1)
        — confirm the id-sourcing mechanism during implementation (descriptor-supplied vs. `kind`-mapped)
        [Source: develop-story-workflow.ts:97-98 (createWorkflow id); AC3; CR1]

- [x] Task 3: Narrow the gate/resume-run state typing from `WorkItemPipelineState` to base `PipelineState` (AC: 2; CR2/CR3)
  > **Reframed 2026-06-15 (review.2).** Story 14.3.1 already *removed* the `DevelopStoryState` import from
  > the two gate steps + `resume-run.ts` and retyped them onto the **composed** `WorkItemPipelineState`
  > (`pipeline/state/work-item-extension.ts`). So the `DevelopStoryState`→removal half of this task is
  > **done**; the remaining 14.4 work is to *narrow* that typing to the **base** `PipelineState` so the
  > gate machinery is genuinely generic over the base state (14.3 marked this "Resolves in 14.4 — factory
  > genericises state"). Verified: all five gate fields live in the base schema.
  - [x] Narrow `pipeline/gates/approval-gate-step.ts` and `pipeline/gates/on-halt-gate-step.ts` from
        `WorkItemPipelineState` (type-only import from `../state/work-item-extension`) onto the **base**
        `PipelineState` type from `pipeline/state/pipeline-state.ts` — the gate fields (`approvalGates`,
        `pendingApproval`, `approvalLog`, `suspendedFor`, `terminalReason`) are all confirmed present in
        the base `pipelineStateSchema` (lines 49,216,222,228,238), so the gate machinery becomes generic
        over the base state [Source: pipeline/state/pipeline-state.ts:49,216-253; story.14.3 §Transitional outbound seams — "Resolves in 14.4 (factory genericises state)"]
  - [x] Re-type `pipeline/workspace/resume-run.ts`'s `snapshotState` (currently `WorkItemPipelineState`,
        type-only import at line 11, used at line 69). **(confirm during implementation)** whether
        `snapshotState` narrows to base `PipelineState` or must stay generic over the descriptor's composed
        state — `snapshotState` carries the *full* run state for suspend/resume, so a base narrow may drop
        work-item fields at the type level. If a base narrow loses fields the resume path reads,
        parameterize resume-run over the state type instead (factory supplies the composed type). Whichever
        keeps suspend/resume payloads byte-identical (IV3) is correct [Source: pipeline/workspace/resume-run.ts:11,69; pipeline/state/pipeline-state.ts (PipelineState)]
  - [x] Confirm the base `pipelineStateSchema` (from 14.1) carries every field the generic gate/loop
        machinery reads; if a gate/loop field is still only in the work-item `.extend()`
        (`pipeline/state/work-item-extension.ts`), lift it to the base (additive-only, CR2) — do NOT drop
        or rename any work-item field [Source: story.14.1 §base-schema partition; pipeline/state/work-item-extension.ts; prd CR2 lines 192-194]
  - [x] Keep type-only imports type-only (`import type`) so the strip-types loader and relative-import-free
        property survive [Source: story.14.3 §Edge Cases — type-only vs runtime imports]

- [x] Task 4: Author the `storyDescriptor` (AC: 3)
  - [x] Create `src/mastra/pipelines/develop-story/story-descriptor.ts` exporting `storyDescriptor:
        WorkItemDescriptor` with `kind: 'story'`, the story branch/artifact naming, the Draft→…→Done
        `statusLifecycle`, the FR6 `writableSections`, `resolveStep: resolveStoryStep`, and
        `agents: { review: reviewAgent, develop: developAgent, qa: qaStoryAgent, qaFix: qaFixAgent,
        finalise: finaliseAgent, commit: commitAgent }` [Source: index.ts:13-25 (agent set); prd architecture lines 235-237]
  - [x] In 14.4 the descriptor's `agents` reference the **existing hand-authored** story agents
        (template-rebuilding is 14.5) — wire the agent OBJECTS, do not re-author their instructions
        [Source: epic.14 §Story 14.5; story.14.3 §Scope Partition — "14.5 parameterizes the agents they call"]
  - [x] The descriptor layer (`pipelines/develop-story/`) MAY import story-flavoured composition
        (resolve-story step, loop bodies, payload builders, story agents) at their current paths — this is
        the allowed direction; only `pipeline/` (generic) must never import `pipelines/`
        [Source: prd system topology lines 296-300]

- [x] Task 5: Re-express `developStoryWorkflow` through the factory (AC: 3; IV1, IV2)
  - [x] Replace the inline-assembled `developStoryWorkflow` with
        `export const developStoryWorkflow = createDevelopPipeline(storyDescriptor)` (in
        `pipelines/develop-story/`), preserving the exported symbol name, the `develop-story-workflow` id,
        `developStoryInputSchema`, the output schema, and `developStoryStateSchema` [Source: develop-story-workflow.ts:97-159; AC3]
  - [x] Update `src/mastra/index.ts` to import `developStoryWorkflow` from its new module path — the
        registered `workflows: { developStoryWorkflow }` entry, the agent set, and every other registration
        stay **byte-identical** (path-only edit; NFR5) [Source: index.ts:26 (import), 65 (registration)]
  - [x] Leave no re-export shim at the old `workflows/develop-story/develop-story-workflow.ts` path; update
        every importer to the new module [Source: prd §Integration Approach lines 240-242 — no shims]

- [x] Task 6: Verify the moved/re-pointed specs + harnesses run at the new paths (AC: 1, 2, 3; IV1, IV3)
  - [x] Confirm `develop-story-workflow.spec.ts` (strip-types-safe helper assertions — state schema,
        `deriveStoryBranch`, `decideLiteMode`) moves with the workflow and passes with assertions
        **unedited** (only its `./state`/`./steps/...` import paths change); confirm the 8 develop-story
        `*.harness.ts` exercise the factory-assembled workflow unchanged [Source: develop-story-workflow.spec.ts:1-76; epic.14 §Risk Mitigation]
  - [x] Confirm the gate harnesses (`approval-gate-step`, `on-halt-gate-step`, `approval-transport`,
        `pre-finalise-gate`, `deny-teardown`, `resume-represent`, review/qa-clarifications) run green
        against the now-base-state-typed gate machinery (Task 3) [Source: prd CR4 lines 199-204]
  - [x] Confirm the resume/re-materialize harnesses (`resume-run`, `resume-gate`) produce byte-identical
        suspend/resume payloads vs. pre-extraction (IV3) [Source: epic.14 §IV3]

- [x] Task 7: Full-suite + typecheck gate (AC: 1, 2, 3; IV1, IV2, IV3)
  - [x] `npm test` — all 57 specs + 12 harnesses pass with assertions unedited
  - [x] `npx tsc --noEmit` — clean (no stale path, no missing module, no dropped `.ts` extension, no
        state-type mismatch from Task 3)
  - [x] `git grep` proves: no re-export shim at the old workflow path; `pipeline/` (non-test production
        modules) carries no import of `pipelines/` or `workflows/develop-story` runtime/story agents
        (layering direction intact) —
        `git grep -nE "from '[^']*(pipelines/|workflows/develop-story)" -- 'src/mastra/pipeline/**/*.ts' ':!*.spec.ts' ':!*.harness.ts'`
        returns nothing; the gate steps are typed against base `PipelineState` (not `WorkItemPipelineState`),
        and `pipeline/workspace/resume-run.ts`'s `snapshotState` typing resolves per the Task 3
        narrow-vs-parameterize decision — neither imports `DevelopStoryState` (already removed by 14.3.1; Task 3)
  - [x] Spot-check an end-to-end harness run: identical artifacts, gate payloads, `MAX_ITER`/
        `MAX_QA_CYCLES`, and HALT outcomes vs. pre-extraction (IV3)

## Dev Notes

> **Reading guide:** this is the epic's pivot from "move" to "abstract." Two new files carry the
> abstraction (the descriptor contract; the factory) and one workflow is re-expressed through them. The
> proof bar is unchanged — **assertions unedited, `tsc` clean, handle unchanged** — but the *change shape*
> is new: the factory must reproduce the existing spine's wiring (including its deliberate
> `asLinkedStep`/`.branch`/`.dountil` type relaxations) exactly, only sourcing the work-item-specific
> pieces from the descriptor. The single design judgment is the **Decomposition** below.

### Previous Story Insights

- **Story 14.1** created `src/mastra/pipeline/state/` with a base `pipelineStateSchema` and
  `developStoryStateSchema = pipelineStateSchema.extend({ …story fields })`, deliberately keeping
  `workflows/develop-story/state.ts` re-exporting the composed schema. It flagged that
  `artifactNaming`/`branchStrategy` descriptor fields (14.4) parameterize the story-identity and
  story-branch state fields. **This story consumes that base schema** for the generic gate/loop machinery
  and the factory's state assembly. [Source: story.14.1 §base-schema partition, lines 189-190]
- **Story 14.2** relocated the workspace lifecycle + the six generic tools into `pipeline/workspace/` +
  `pipeline/tools/`. The factory's Phase -1 provision chain and the deterministic stage tools now come
  from there. [Source: story.14.2 AC]
- **Story 14.3** relocated the tracker seam, the approval-gate machinery, and the bounded-loop guards
  into `pipeline/tracker/`, `pipeline/gates/`, `pipeline/loops/`. It **explicitly deferred two state
  seams to this story**: `pipeline/gates/approval-gate-step.ts` and `on-halt-gate-step.ts` still
  type-import `DevelopStoryState` from `workflows/develop-story/state` — marked *"Resolves in 14.4
  (factory genericises state)."* **Task 3 resolves them.** 14.3 also kept the loop body steps and stage
  payload builders as story-flavoured composition with the note "→ 14.4 factory assembles the loops, 14.5
  parameterizes the agents they call." [Source: story.14.3 §Transitional outbound seams; §Scope Partition]
- **Story 14.3.1** (inserted + accepted 2026-06-15, PR #180) relocated the spine `createStep` wrappers
  into `pipeline/` (17 relocated; `resolve-story-step` stayed story-side as `descriptor.resolveStep`) and
  introduced `pipeline/state/work-item-extension.ts` (`workItemStateExtensionSchema` +
  `workItemPipelineStateSchema = pipelineStateSchema.extend(...)`). It **already removed** the
  `DevelopStoryState` import from the two gate steps + `resume-run.ts`, retyping them onto the composed
  `WorkItemPipelineState` — which **reframes Task 3** (the removal is done; 14.4 narrows to base
  `PipelineState`). It also **handed off deferred debt to this story / 14.5**: 7 relocated steps still
  import `agents/develop-story/*`, 9 import `tools/develop-story/*`, and `work-item-extension.ts:8`
  imports `qaGateSchema` from `agents/develop-story/qa-gate-output.ts` (zod-only). None of these trip the
  Task 7 grep (it matches only `pipelines/`/`workflows/develop-story`). 14.4 resolves the *agent* coupling
  via `descriptor.agents` and the *naming/tool* coupling via `descriptor.artifactNaming`; the remainder is
  14.5. [Source: story.14.3.1 §Known Debt (D2/D3); pipeline/state/work-item-extension.ts]

### Decomposition — what the factory builds generically vs. what the descriptor supplies

This is the design judgment of the story. The FR2 contract fixes *what the descriptor carries*; the open
work is *how the factory uses each field to reproduce the spine byte-equivalently*. The proposed mapping
below is grounded in the current code; sub-decisions the source docs do not settle are marked **(confirm
during implementation)** and detailed in the plan.

| Descriptor field | Current story-specific source | Factory consumes it to… |
|------------------|-------------------------------|-------------------------|
| `kind: 'story'` | n/a (new discriminant) | tag the descriptor; **(confirm)** whether the workflow `id` is `kind`-mapped or a separate descriptor value — must yield `develop-story-workflow` (CR1) |
| `artifactNaming` | `deriveStoryBranch` + `ensureReportForStory` (`story.{e}.{s}.implementation.1.md`) | name the implementation report + resolve co-located artifacts in the resume gate |
| `branchStrategy` | `create-branch-step` (`ensureBranches`) + `deriveStoryBranch` (`feature/epic.{n}.{name}`, `feature/story.{e}.{s}.{name}`) | derive epic/story branches in Stage 1 |
| `statusLifecycle` | the status vocabulary `normalizeStatus` recognises (Draft→Approved→…→Done) read by `shouldExitDevelopLoop` | parameterize the develop-loop exit/status audit. **(confirm)** whether this resolves `pipeline/loops/develop-loop-check.ts` → `tools/develop-story/story-status.ts` (a 14.3 "resolves later" seam) or that stays for a later pass |
| `writableSections` | the FR6 write-surface rules (story-doc sections agents may write; writes confined to `workingDir`) | parameterize the agent write surface. **Note:** the *enforcement* path (`workspace-path-guard`, file-edit/story-edit tools) is generic already; 14.5 sources the per-agent rule text from this field — in 14.4 it is **typed and populated**, behaviour unchanged |
| `resolveStep` | `resolveStoryStep` | the Phase 0 resolve step (story-ref → storyFile/storyDir/epicId/storyId/epicBranch) |
| `agents.{review,develop,qa,qaFix,finalise,commit}` | `reviewAgent`/`developAgent`/`qaStoryAgent`/`qaFixAgent`/`finaliseAgent`/`commitAgent` | the agent objects the (factory-assembled) loop bodies + review/finalise/commit stages call. **In 14.4 these are the existing hand-authored agents** — 14.5 rebuilds them from templates |

> **The loop bodies (the open decomposition).** The FR2 contract carries `agents` and `resolveStep` but
> **not** the loop body steps. So the factory must assemble the develop/QA loop bodies parameterized by
> `descriptor.agents`. Two designs were considered:
> - **(A) Generic body steps in `pipeline/loops/`** parameterized by `descriptor.agents` — the body
>   orchestration (surface-map, test-triage, status audit, HALT, file reconciliation, bug-report parity)
>   becomes generic and reads the agent from the descriptor. Matches "the factory assembles the loops."
> - **(B) Descriptor-side body steps in `pipelines/develop-story/`** that the factory wires into `.dountil`
>   — keeps the story-flavoured orchestration where 14.3 left it; the factory takes the *assembled* loop
>   step as descriptor-adjacent composition.
>
> **Recommended: (A)** for the iteration orchestration that is genuinely generic (cap/stall/HALT,
> reconciliation), with the *agent calls* sourced from `descriptor.agents`; the story-flavoured analysis
> helpers (`surfaceMapAgent`, `testTriageAgent`, `loopAuditAgent`, bug-report parity) stay where 14.3
> placed them (`loopAuditAgent` is already in `pipeline/loops/`). **Pressure-test against byte-equivalence
> first**: whichever design keeps the 57 specs + 12 harnesses green with assertions unedited and produces
> identical halt/loop outcomes is the correct one — confirm during implementation and record the decision
> in the QA Handoff. [Source: story.14.3 §Scope Partition; develop-loop-body-step.ts imports; qa-loop-body-step.ts imports]

### Layering invariant (the one rule the factory must not break)

The descriptor layer (`pipelines/`) depends on the generic layer (`pipeline/`) **only** through the
`createDevelopPipeline` factory and the `WorkItemDescriptor` contract — never the reverse. Concretely:

- ✅ `pipelines/develop-story/` (descriptor + re-expressed workflow) imports the factory, the contract,
  and its own story-flavoured steps/agents.
- ✅ `pipeline/factory/create-develop-pipeline.ts` imports `pipeline/{workspace,tracker,gates,loops,tools,state}`
  and the `WorkItemDescriptor` type — it receives all work-item specifics through the `descriptor` argument.
- ❌ Nothing in `pipeline/` may import `pipelines/` or `workflows/develop-story` runtime. The
  `DevelopStoryState` type seam the gate steps + `resume-run.ts` once carried is **already removed by
  14.3.1** (they now type against the composed `WorkItemPipelineState`); Task 3 *narrows* that to base
  `PipelineState`, completing the genericisation.
- ⚠️ **Inherited 14.3.1 debt (D2/D3), NOT caught by the Task 7 grep.** 14.3.1 relocated the spine steps
  into `pipeline/` but left **7 steps importing `agents/develop-story/*`**, **9 importing
  `tools/develop-story/*`**, and `pipeline/state/work-item-extension.ts:8` importing `qaGateSchema` from
  `agents/develop-story/qa-gate-output.ts`. The Task 7 grep matches only `pipelines/`/`workflows/develop-story`,
  so these `agents/`/`tools/` imports pass it silently. In 14.4 the **agent** coupling resolves via
  `descriptor.agents`; the **artifact-naming/tool** coupling via `descriptor.artifactNaming`. Any residual
  `tools/develop-story/story-status` (statusLifecycle) or `qaGateSchema` coupling that 14.4 does not
  cleanly absorb is **deferred to 14.5** — record what you defer in the QA Handoff so QA does not flag it
  as a violation. [Source: story.14.3.1 §Known Debt (D2/D3)]

`git grep` (correct regex — the path continues past `develop-story`, so do **not** anchor the closing
quote right after it) for non-test files only must return nothing after this story:

```bash
git grep -nE "from '[^']*(pipelines/|workflows/develop-story)" -- \
  'src/mastra/pipeline/**/*.ts' ':!*.spec.ts' ':!*.harness.ts'
# → no matches
```

**Note:** test-driver files (`*.spec.ts`, `*.harness.ts`) under `pipeline/` legitimately import story-state
fixtures (`developStoryStateSchema` / `DevelopStoryState`) and are intentionally excluded — the invariant
is about runtime/type imports in production modules, not test drivers (matches Task 7's "runtime/story
agents" scoping). [Source: prd system topology lines 296-300; FR1 line 145]

### File Locations

- **NEW** `src/mastra/pipeline/descriptor/work-item-descriptor.ts` — the `WorkItemDescriptor` contract
  (type + optional zod schema for data fields) (+spec if it carries unit assertions).
- **NEW** `src/mastra/pipeline/factory/create-develop-pipeline.ts` — the `createDevelopPipeline(descriptor)`
  factory (+spec).
- **NEW** `src/mastra/pipelines/develop-story/story-descriptor.ts` — the `storyDescriptor` value.
- **NEW/RELOCATED** `src/mastra/pipelines/develop-story/develop-story-workflow.ts` —
  `developStoryWorkflow = createDevelopPipeline(storyDescriptor)` (replaces
  `workflows/develop-story/develop-story-workflow.ts`; **(confirm)** exact new home — `pipelines/develop-story/`
  per the PRD layout). Its co-located `develop-story-workflow.spec.ts` moves with it.
- **MODIFIED (type-only)** `pipeline/gates/approval-gate-step.ts`, `pipeline/gates/on-halt-gate-step.ts`,
  `pipeline/workspace/resume-run.ts` — base `PipelineState` type instead of `DevelopStoryState` (Task 3).
- **MODIFIED (path-only)** `src/mastra/index.ts` — `developStoryWorkflow` import path; registration and
  agent set byte-identical (NFR5).
- **POSSIBLY MODIFIED** the develop/QA loop bodies — depending on the Decomposition (A/B) decision.
- **DELETED** the old `workflows/develop-story/develop-story-workflow.ts` (no shim).
- Naming: lower-`kebab-case` files, `camelCase` exports, **no file extensions on relative imports** except
  the deliberate `.ts` on runtime imports that must load under strip-types (preserve every existing one on
  any move). [Source: docs/architecture/concepts/coding-standards.md#naming]

> **Project-structure note:** `source-tree.md` documents `workflows/` as a *planned placeholder* and does
> not yet describe the as-built `pipeline/`/`pipelines/` layers (it predates Epic 14). A `source-tree.md`
> refresh is **out of scope** here (tracked under the docs-truth pass, task.4); do not edit it in this PR.
> [Source: docs/architecture/concepts/source-tree.md:16,37-57]

### Testing Requirements

- **Runner:** `npm test` = `node --experimental-strip-types --test "src/**/*.spec.ts"`. The new contract
  + factory modules and any module they pull in must stay loadable under strip-types — keep the contract
  relative-import-free where it carries co-located assertions. **The factory + the re-expressed workflow
  import `@mastra/core`, so — exactly like the current `develop-story-workflow.ts` — they are NOT loaded
  by a strip-types spec; their assembly is verified by `tsc --noEmit` + the harnesses.**
  [Source: package.json scripts; project memory — test-runner-strip-types-constraints; develop-story-workflow.spec.ts:3-7 — "the workflow + step files import @mastra/core and are verified by tsc --noEmit instead"]
- **What `develop-story-workflow.spec.ts` actually tests (and must keep passing):** it does NOT exercise
  the `createWorkflow(...)` chain — it asserts the **strip-types-safe helpers** co-located with the
  workflow: `developStoryStateSchema` parsing/defaults/round-trip, `deriveStoryBranch`, and
  `decideLiteMode`. After re-expression it **moves with the workflow** to `pipelines/develop-story/` and its
  imports (`./state`, `./steps/resolve-story`, `./steps/detect-lite-mode`) re-point to wherever those
  helpers now live — **assertions unedited**. [Source: develop-story-workflow.spec.ts:1-76]
- **Co-location:** the moved `develop-story-workflow.spec.ts` rides with the re-expressed workflow; no
  `__tests__/` dir is introduced. [Source: test-co-location convention]
- **Unedited assertions are the drift-proof:** the 57 specs + 12 harnesses pass **without editing a single
  assertion** — only `import` path strings change. If a harness needs a changed expectation to pass, the
  re-expression is NOT byte-equivalent and the change is wrong. [Source: epic.14 §Risk Mitigation; prd NFR1/NFR4]
- **Harnesses are the integration-seam oracle for the assembly** (the spec covers helpers, not the
  `createWorkflow` chain): the 8 develop-story harnesses + the resume/file-edit/bug-report harnesses must
  run green against the factory-assembled workflow. [Source: prd §Integration testing strategy lines 627-632]
- **Typecheck:** `npx tsc --noEmit` clean after the factory + Task 3 state re-typing — the canary for a
  state-type mismatch, a missed import, or a wrong `../` depth. [Source: prd NFR2 lines 175-176]

### Manual Testing Steps

> **No running app / UI.** This story introduces a contract + factory and re-expresses a deterministic
> workflow. "Manual testing" is the suite + typecheck + a grep proving the layering direction holds and
> no shim remains.

**Prerequisites:**

- Clean working tree; `node >= 22.13`; deps installed; Stories 14.1 (`pipeline/state/`), 14.2
  (`pipeline/workspace/` + `pipeline/tools/`), and 14.3 (`pipeline/tracker/` + `pipeline/gates/` +
  `pipeline/loops/`) all merged.

**Verification Steps:**

- **AC1:** Open `src/mastra/pipeline/descriptor/work-item-descriptor.ts` → expect the full FR2 shape
  `{ kind, artifactNaming, branchStrategy, statusLifecycle, writableSections, resolveStep, agents: {
  review, develop, qa, qaFix, finalise, commit } }` with no import of `pipelines/` or any story module.
- **AC2:** Open `src/mastra/pipeline/factory/create-develop-pipeline.ts` → expect it to assemble the same
  Phase -1 → Phase 0 → Stages 1–8 graph (the `.branch` review partition + the two `.dountil` loops), to
  source generic steps from `pipeline/`, and to receive all work-item specifics via `descriptor`.
  `git grep -nE "from '[^']*(pipelines/|workflows/develop-story)" -- 'src/mastra/pipeline/**/*.ts' ':!*.spec.ts' ':!*.harness.ts'` → **no matches**
  (non-test production modules only; test drivers legitimately import story-state fixtures).
- **AC3:** Open `src/mastra/pipelines/develop-story/` → expect `developStoryWorkflow =
  createDevelopPipeline(storyDescriptor)`; confirm the workflow `id` is still `develop-story-workflow`
  and the input schema is still `developStoryInputSchema`. `src/mastra/index.ts` change is the import path
  only; `workflows: { developStoryWorkflow }` and the agent set are byte-identical.
- **IV1 / AC (all):** `npm test` → all 57 specs + 12 harnesses green, **assertions unedited**.
  `npx tsc --noEmit` → clean. `git grep` for the old workflow path → only the new `pipelines/...` location
  (no shim).
- **IV2:** Start the Mastra server / inspect the registered workflow → `develop-story-workflow` resolves
  with the same input schema and run/resume entrypoints.
- **IV3:** Run an end-to-end develop-story harness → expect identical artifacts, gate suspend/resume
  payloads (byte-identical), `MAX_ITER`/`MAX_QA_CYCLES` bounds, and HALT outcomes vs. pre-extraction.

**Edge Cases / Key Risks:**

- **Workflow id drift** — `createDevelopPipeline` must yield `develop-story-workflow` for the story
  descriptor or every caller and the Mastra server break (CR1). Verify the id before running the suite.
- **State-type genericisation (Task 3)** — re-typing the gate steps onto the base state must keep every
  field they read present in the base schema; a field still only in the `.extend()` makes `tsc` fail (the
  canary) or, worse, narrows a payload silently. Diff the base vs. story schemas before re-typing.
- **The `asLinkedStep`/`.branch`/`.dountil` relaxations** — the factory must reproduce the *same* type
  relaxations the inline spine uses for state-driven steps; introducing a different relaxation (or
  dropping one) changes type-checking, not runtime, but can mask a real input-link break. Copy the
  patterns verbatim. [Source: develop-story-workflow.ts:95-159]
- **Layering leak** — the easiest mistake is the factory importing a story step/agent directly (instead
  of via the descriptor). The `git grep` in Task 7 is the guard.
- **Hook composition** — the single `onFinish`/`onError` pair (report-finalisation before cleanup) must be
  reproduced exactly; reordering them changes whether the audit report is finalised before `workingDir` is
  removed. [Source: develop-story-workflow.ts:55-69]

### Rollback Plan

- **What to revert:** a single PR adding `pipeline/descriptor/`, `pipeline/factory/`,
  `pipelines/develop-story/`, the Task 3 gate-step re-typing, and the `index.ts` import-path edit.
- **Revert steps:** revert the PR. The new contract/factory/descriptor files are removed, the
  re-expressed workflow reverts to the inline-assembled `workflows/develop-story/develop-story-workflow.ts`,
  the gate steps revert to the `DevelopStoryState` type import, and `index.ts` re-points to the old module.
  No durable state, migration, or data is touched (code-only) — the durable `stateSchema` is unchanged
  (base + `.extend()` is the same composed shape), so no suspended run is stranded by a revert (CR2).
- **Impact of rollback:** none at runtime — the re-expressed workflow is byte-equivalent to the inline one;
  reverting restores the inline assembly with identical behaviour.
- **Rollback complexity:** Simple (revert one PR; no migration, no data mutation). The *risk* is higher
  than a move (a new abstraction), but the *rollback* is the same single-PR revert.

### Technical Constraints

- **Byte-equivalent runtime (NFR4):** the re-expressed workflow must exhibit identical state transitions,
  artifacts, gate payloads, and loop/halt outcomes. The factory reproduces the spine; it does not redesign
  it. The 57 specs + 12 harnesses with **assertions unedited** are the proof. [Source: prd NFR4 lines 179-181; epic.14 §IV1/IV3]
- **CR1 — public surface unchanged:** workflow id `develop-story-workflow`, `developStoryInputSchema`, and
  the run/resume API are identical post-re-expression. [Source: prd CR1 lines 189-191]
- **CR2 — additive-only state:** any base-schema lift in Task 3 is additive; the composed
  `developStoryStateSchema` remains a superset of the pre-extraction schema so pre-extraction suspended
  runs resume cleanly. [Source: prd CR2 lines 192-194]
- **NFR5 — additive `index.ts`:** zero removal/rename of registered exports; the `developStoryWorkflow`
  handle is unchanged (path-only import edit). [Source: prd NFR5 lines 182-183]
- **ADR 0001 invariants restated (CR3):**
  - *inv 1 — engine owns lifecycle:* the factory assembles the workflow graph (`.then`/`.branch`/`.dountil`,
    loop bounds, HALT points, `terminalReason`) — the lifecycle stays engine-owned; no lifecycle side-effect
    migrates into the factory, a tool, or an agent.
  - *inv 2 — tools/agents pure, never agent-callable for commit/tracker:* `descriptor.agents` are pure
    reasoning nodes; the factory wires deterministic step code for tracker/commit side-effects — no
    tracker/commit tool is added to an agent's tool set.
  - *inv 4 — every mutating side-effect single-owned + idempotent on re-entry:* the factory preserves the
    single-owner commit/tracker stages and their idempotent re-entry (marker-keyed upsert, committed-but-
    unpushed → push) unchanged.
  [Source: adr.0001…md#decision (invariants 1,2,4)]
- **No re-export shim, full re-path:** the old `develop-story-workflow.ts` path is deleted and every
  importer (chiefly `index.ts`) is updated in the same PR. [Source: prd §Integration Approach lines 240-242]

## QA Handoff

**Completed**: 2026-06-15
**Developer**: develop-story pipeline (run 2)
**Branch**: feature/story.14.4.descriptor-and-factory
**PR**: (opened in pipeline Step 4)

### Summary of Changes

**Decomposition: (A) — generic agent-parameterized step factories, agent calls sourced from
`descriptor.agents`.** The five agent-backed steps (`develop-loop-body`, `qa-loop-body`, `review-story`,
`finalise`, `commit`) were converted from exported step *objects* to exported step *factories*
(`createDevelopLoopBodyStep(agent)`, `createQaLoopBodyStep(qa, qaFix)`, `createReviewStoryStep(agent)`,
`createFinaliseStep(agent)`, `createCommitStep(agent)`); the factory calls them with
`descriptor.agents.{develop,qa,qaFix,review,finalise,commit}`. The story-flavoured analysis helpers
(`surfaceMapAgent`, `testTriageAgent`, `loopAuditAgent`, `traceabilityMapperAgent`) and the output schemas
stay imported in those step files — Decomposition (A)'s "analysis helpers stay where 14.3 placed them"
(deferred to 14.5). **Byte-equivalence held** because only `develop-story-workflow.ts` ever imported these
five step objects (verified by `git grep`), so converting them to factories has zero blast radius beyond
the factory; the assembled step instances are identical (same `id`, same body) when the story agents are
supplied.

**Workflow id sourcing: `kind`-mapped (option b).** `createDevelopPipeline` maps `descriptor.kind` →
`kind === 'story' ? 'develop-story-workflow' : 'develop-task-workflow'` via `workflowIdFor`, keeping the
contract to the FR2 shape (no extra `workflowId` field). Confirmed at runtime: the registered workflow id
is `develop-story-workflow` (CR1/IV2).

**State schema:** the factory uses `workItemPipelineStateSchema` (from `pipeline/state/work-item-extension`,
the generic-layer composed schema introduced by 14.3.1) as `stateSchema` — byte-identical to the prior
`developStoryStateSchema`. **No base-schema lift was needed** in Task 3 — all five gate fields
(`approvalGates`, `pendingApproval`, `approvalLog`, `suspendedFor`, `terminalReason`) were already present
in the base `pipelineStateSchema` (CR2/CR3 untouched).

**Task 3 — gate machinery genericised over base `PipelineState`.** `approval-gate-step.ts` and
`on-halt-gate-step.ts` no longer import `WorkItemPipelineState`; their `ApprovalGateCtx`/`OnHaltCtx`
helpers (and `suspendForApproval`/`suspendOnHalt`/`OnHaltOutcome`) are now **generic over
`S extends PipelineState`** (default base). A *hard narrow* to base would break `setState`'s function-
property contravariance under `strictFunctionTypes` and the harnesses (which pass `DevelopStoryState`);
the generic approach reads only base gate fields, requires **zero call-site changes** (S is inferred), and
lets a caller's composed state flow through unchanged. `pipeline/workspace/resume-run.ts` was **left on the
composed `WorkItemPipelineState`** (imported from the generic `pipeline/state/work-item-extension`, NOT
`DevelopStoryState`/`workflows/`) — the story's sanctioned "stay generic over the composed state" branch,
because `snapshotState.storyBranch` is a work-item field a base narrow would drop. No layering violation
(the import is generic-layer-internal).

**Final homes:** contract → `pipeline/descriptor/work-item-descriptor.ts`; factory →
`pipeline/factory/create-develop-pipeline.ts`; descriptor → `pipelines/develop-story/story-descriptor.ts`;
re-expressed workflow → `pipelines/develop-story/develop-story-workflow.ts` (+ its spec moved alongside).
The old `workflows/develop-story/develop-story-workflow.ts` is **deleted (no shim)**; `index.ts` is a
**path-only** import edit (registration + agent set byte-identical). `workflows/develop-story/state.ts`
(35+ consumers) and `steps/resolve-story-step.ts` stay in place.

**The diff adds the contract + factory + descriptor + re-expressed workflow and re-points imports without
editing a single spec/harness assertion** — the only spec change is the moved spec's one `./state.ts`
import path (→ `../../workflows/develop-story/state.ts`); the other two spec imports and all harness files
are untouched.

### Testing Instructions for QA

1. `npx tsc --noEmit` → clean (verified TSC_EXIT=0).
2. Specs: `node --experimental-strip-types --test "src/**/*.spec.ts"` → **667 tests, 667 pass, 0 fail**
   (the story's "57 specs" = 57 spec *files*; 667 test cases). Assertions unedited.
3. Harnesses: **must use the tsx loader** (project memory `harness-runner-needs-tsx` — bare
   `--experimental-strip-types` cannot load `@mastra/core` and fails ALL harnesses):
   `node --import tsx --test "src/**/*.harness.ts"` → **12 tests, 12 pass, 0 fail** (incl. the gate +
   resume-run/resume-gate + deny-teardown + pre-finalise + review/qa-clarifications harnesses — the IV3
   byte-identical-suspend/resume oracle).
4. Layering grep (must be empty):
   `git grep -nE "from '[^']*(pipelines/|workflows/develop-story)" -- 'src/mastra/pipeline/**/*.ts' ':!*.spec.ts' ':!*.harness.ts'`
5. Gate decoupling: `git grep -nE "DevelopStoryState" -- 'src/mastra/pipeline/gates/*.ts'` → empty;
   gate steps import `PipelineState` from `../state/pipeline-state`.
6. No shim: `git grep -n "workflows/develop-story/develop-story-workflow" -- 'src/mastra/**/*.ts'` → empty;
   old file deleted.
7. Workflow id: load `pipelines/develop-story/develop-story-workflow.ts` → `developStoryWorkflow.id ===
   'develop-story-workflow'` (verified).
8. Lint/format: `biome lint` clean; `biome format` clean on all changed files.

### Areas Requiring Special Attention

- **Workflow-id sourcing (CR1):** `workflowIdFor(descriptor.kind)` in the factory; verified `develop-story-workflow` at runtime.
- **Task 3 gate genericisation:** the gates are generic over `S extends PipelineState` (NOT a hard narrow)
  — confirm this still reads only base gate fields and that no call site needed editing (it didn't). The
  internal `setState({...} as S)` casts are required for the generic spread under `strictFunctionTypes`.
- **Verbatim relaxations:** the `asLinkedStep` helper, the total-partition `.branch` predicates, the two
  `.dountil` conditions, and the `onFinish`/`onError` composition (report-finalisation BEFORE cleanup) are
  reproduced verbatim from the inline spine. The **one new** `asLinkedStep` application is on
  `descriptor.resolveStep` (the contract types it as the opaque `Step`) — a type-only cast, zero runtime
  effect (the resolve step is itself state-driven), so byte-equivalence holds (IV3).
- **Layering direction:** the factory + contract import zero story modules (grep empty).

### Known Limitations

- In 14.4 `descriptor.agents` are the **existing hand-authored** story agents — template-rebuilding is 14.5.
- `writableSections` is **typed + populated** on the descriptor but its per-agent rule text is consumed by
  14.5; the FR6 enforcement path (`workspace-path-guard`, file-edit/story-edit tools) is generic already
  and unchanged here.
- `statusLifecycle` is **typed + populated** but the `develop-loop-check` / status-audit code still reads
  the vocabulary via `tools/develop-story/story-status` (`normalizeStatus`) directly — the
  statusLifecycle→story-status rewiring is **deferred to 14.5** (story Decomposition "later pass"). Not a
  layering violation (it is an `agents/`/`tools/` coupling, not `pipelines/`/`workflows/`).

**Inherited 14.3.1 deferred debt (D2/D3) — resolution split:**
- **`agents/develop-story/*` role-agent coupling (the 6 pipeline roles):** **RESOLVED via `descriptor.agents`**
  in the five converted step factories — those steps no longer import the role agent *objects* (they still
  import the role *output schemas*, an output contract deferred to 14.5).
- **`agents/develop-story/*` analysis-helper coupling** (`surfaceMapAgent`, `testTriageAgent`,
  `traceabilityMapperAgent`; `loopAuditAgent` already in `pipeline/loops/`): **DEFERRED to 14.5** —
  Decomposition (A) keeps the analysis helpers where 14.3 placed them.
- **`tools/develop-story/*` coupling** (`implementation-report`, `story-status`, `bug-report`,
  `plan-freshness`, `always-load-context`, `branch`-via-pipeline): **mostly DEFERRED to 14.5**. 14.4
  resolved the **branch derivation** via `descriptor.branchStrategy` (`createCreateBranchStep` consumes it);
  `artifactNaming` is typed+populated but report-naming rewiring through it is deferred; the rest (status
  vocab, bug-report, plan-freshness, always-load) stay 14.5.
- **`pipeline/state/work-item-extension.ts:8` `qaGateSchema` import** (zod-only, from
  `agents/develop-story/qa-gate-output.ts`): **DEFERRED to 14.5** — untouched in 14.4.
- None of the above trip the Task 7 layering grep (it matches only `pipelines/`/`workflows/develop-story`).

### QA Prerequisites Checklist

- [x] AC1–AC3 + IV1–IV3 verified
- [x] All specs (667 cases / 57 files) + 12 harnesses pass with assertions unedited
- [x] `npx tsc --noEmit` clean
- [x] `WorkItemDescriptor` matches the full FR2 shape; no story-specific import in the contract or factory
- [x] `createDevelopPipeline(storyDescriptor)` yields workflow id `develop-story-workflow` (CR1)
- [x] `index.ts` change is path-only; registered set + `developStoryWorkflow` handle unchanged (NFR5)
- [x] Gate steps typed against base `PipelineState` (genericised over `S extends PipelineState`, not a hard narrow); `pipeline/workspace/resume-run.ts` `snapshotState` stays on the composed `WorkItemPipelineState` (generic-layer import) per Task 3; neither imports `DevelopStoryState`; no base-schema lift needed (CR2/CR3)
- [x] `git grep` (non-test production modules) shows no `pipeline/` → `pipelines/`/`workflows/develop-story` import and no shim at the old path
- [x] No tracker/commit mutation wired into any agent's `tools` (ADR 0001 inv 2 — descriptor.agents are pure reasoning nodes; the factory wires deterministic step code for side-effects)
- [x] No console.log / debugging code left in
- [ ] CI/CD pipeline passing (runs on PR)

## QA Report

## QA Testing Results

**QA Status**: ✅ PASS
**QA Engineer**: develop-story pipeline (cycle 1)
**Testing Date**: 2026-06-15
**Quality Score**: 100/100
**Gate Decision**: PASS

### QA Artifacts

- **Full Report**: [story.14.4.qa.1.descriptor-and-factory.md](./story.14.4.qa.1.descriptor-and-factory.md)
- **Gate File**: [story.14.4.gate.1.descriptor-and-factory.yml](./story.14.4.gate.1.descriptor-and-factory.yml)
- **Traceability Matrix**: [.summaries/qa-traceability-matrix.md](./.summaries/qa-traceability-matrix.md)

### Test Coverage Summary

- **Acceptance Criteria Verified**: AC1–AC3 + IV1–IV3 (6/6)
- **Tests Executed**: 667 spec cases + 12 harnesses — all pass, assertions unedited
- **Critical Issues**: 0
- **NFR Status**: Security PASS · Performance PASS · Reliability PASS · Maintainability PASS

### Key Findings

No issues. Byte-equivalent re-expression verified (`tsc` clean, layering grep empty, workflow id
`develop-story-workflow` confirmed). Inherited 14.3.1 D2/D3 debt explicitly deferred to 14.5 (documented in
QA Handoff) — non-blocking, does not trip the Task 7 layering gate.

## Bug Reports

### Open Bugs

[No open bugs]

### In QA Verification

[No bugs in verification]

### Closed Bugs

[No closed bugs]

## Change Log

| Date | Version | Description | Author |
|------|---------|-------------|--------|
| 2026-06-15 | 1.4 | **Implemented (run 2).** Added the `WorkItemDescriptor` contract (`pipeline/descriptor/`) + the `createDevelopPipeline` factory (`pipeline/factory/`), authored `storyDescriptor` + re-expressed `developStoryWorkflow = createDevelopPipeline(storyDescriptor)` (`pipelines/develop-story/`). Decomposition (A): converted the 5 agent-backed steps + create-branch to descriptor-parameterized step factories (factory consumes `descriptor.agents` + `resolveStep` + `branchStrategy`). Task 3: genericised the 2 gate steps over `S extends PipelineState` (removed `WorkItemPipelineState` coupling; no base-schema lift needed — all 5 gate fields already in base); resume-run kept on composed state (generic-layer import). Deleted old workflow (no shim); `index.ts` path-only. Workflow id confirmed `develop-story-workflow`. **667 specs + 12 harnesses pass, assertions unedited; tsc clean; layering grep empty.** Status → Ready for Review. | Develop pipeline |
| 2026-06-15 | 1.3 | Re-review (review.2) after blocker clearance — **unblocked**: precursor 14.3.1 merged + accepted (PR #180, DoD 100/100); status Blocked → Ready for Development. **Task 3 reframed**: 14.3.1 already removed the `DevelopStoryState` import (gate steps + resume-run now on composed `WorkItemPipelineState`), so the remaining work is narrowing to base `PipelineState` (gate fields verified in base); resume-run `snapshotState` narrow-vs-parameterize marked confirm-during-impl. Documented 14.3.1's inherited D2/D3 deferred debt (7 `agents/develop-story/*` + 9 `tools/develop-story/*` + `qaGateSchema` imports not caught by the Task 7 grep) and the 14.4/14.5 ownership split in Previous Story Insights, Layering invariant, and Known Limitations. No AC/scope change; byte-equivalence proof bar unchanged. | Review-Story |
| 2026-06-15 | 1.2 | Review passed (8.5/10, 0 critical) — status promoted Draft → Ready for Development. | Review-Story |
| 2026-06-15 | 1.1 | Review pass (review.1): added `pipeline/workspace/resume-run.ts` to Task 3 (type-only re-point onto base `PipelineState`) and corrected the "last such inbound seams" claim + File Locations + QA checklist; fixed the layering grep regex (trailing-quote bug) and scoped it to non-test production modules in Dev Notes/Manual Testing AC2/Task 7; corrected stale proof-bar count 56→57 specs; refreshed drifted `[Source:]` line numbers (workflow + index.ts). No AC/scope change; byte-equivalence proof bar unchanged. | Review-Story |
| 2026-06-13 | 1.0 | Initial draft created by Scrum Master — fourth code story of Epic 14, the pivot from move to abstraction: define the `WorkItemDescriptor` contract (FR2 shape) + the `createDevelopPipeline(descriptor)` factory (FR3), re-express `developStoryWorkflow = createDevelopPipeline(storyDescriptor)` byte-equivalently (FR4/CR1), and resolve 14.1/14.3's deferred state-genericisation seams (gate steps off `DevelopStoryState` onto base state). Decomposition design judgment, layering invariant, and the unchanged-assertions proof bar documented. Effort 8h, risk high. | SM Agent |
