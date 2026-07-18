---
epic: epic.14.pipeline-framework-extraction
epic_number: 14
story_number: 5
title: "Parameterize agent instructions (shared templates + descriptor fragments)"
status: "accepted"
priority: "Medium"
prd_source: "docs/prd/development/prd.pipeline-framework/prd.pipeline-framework.md"
story_type: "refactor (extract shared prompt templates + descriptor fragments; behaviour-preserving, output schemas frozen)"
risk_level: "medium"
estimated_effort_hours: 4
created: 2026-06-13
updated: 2026-06-15
completed_date: 2026-06-15
pr_number: 182
dependencies: [story.14.4.descriptor-and-factory]
github_issue: 169
---

# [Story 14.5] Parameterize agent instructions (shared templates + descriptor fragments)

| Field | Value |
|-------|-------|
| GitHub Issue | [#169](https://github.com/Gamaroff/syntact/issues/169) |
| Parent Epic | [#163](https://github.com/Gamaroff/syntact/issues/163) — Pipeline Framework Extraction |
| PRD source | `docs/prd/development/prd.pipeline-framework/prd.pipeline-framework.md` (FR6, Story 1.5) |
| Remediation finding | F10 — ~183 of 189 `.ts` files live under `develop-story/` but are substantively generic |
| Governing ADRs | [ADR 0001](../../../../../../../architecture/decisions/adr.0001.pipeline-lifecycle-and-side-effect-ownership.md) — pipeline lifecycle & side-effect ownership; ADR 0002 — skill-to-workflow porting map (Story 14.6 / Task 7) |
| Position in code chain | 14.1 (state) → 14.2 (workspace/tools) → 14.3 (tracker/gates/loops) → 14.4 (descriptor + factory) → **14.5 (agents)** |
| Depends on | Story 14.4 (`WorkItemDescriptor` contract with `agents` + `writableSections` typed and populated; `storyDescriptor` wiring the six existing agents) — merged |

> **Fifth and final code story of Epic 14 — the last "fork → descriptor" seam.** Story 14.4 wired the
> **existing, hand-authored** story agents into `storyDescriptor.agents` and typed+populated
> `descriptor.writableSections`, explicitly deferring the *instruction* parameterization to this story.
> Today each of the six pipeline-role agents (`reviewAgent`, `developAgent`, `qaStoryAgent`, `qaFixAgent`,
> `finaliseAgent`, `commitAgent`) carries a 50–105-line **inline instruction string** authored
> per-pipeline. This story factors those instructions into **shared role templates** (the generic prose
> every `develop-*` pipeline shares per role) plus **descriptor-supplied fragments** (the work-item
> wording, write-surface section names, artifact naming) — so a future descriptor's agents are *rebuilt
> from templates*, not re-authored. The hard constraint is unchanged from the move/abstraction stories:
> **behaviour-preserving** (FR6/NFR4) — the **57 specs + 12 harnesses pass with assertions unedited**,
> `tsc --noEmit` stays clean, and the **agent-output schemas are byte-frozen** (the `*-output.ts` modules
> are not touched — AC3).
>
> This is **not** a `git mv` and not a new abstraction: it adds shared template modules and re-points the
> six agents' `instructions` field at an assembled string, while keeping the agent wiring (model, tools,
> output schema) and the structured outputs identical. The one design judgment is the **template/fragment
> partition** — what prose is role-generic (template) vs. work-item-specific (descriptor fragment) — see
> Dev Notes § Partition.

## Status

Accepted

**Review**: ✅ Critical/Important recommendations from `story.14.5.review.1.parameterize-agent-instructions.md` implemented 2026-06-15 (spec count 56→57, model-config.ts path/line, agent instruction line ranges, H1 bracket form).
**Implementation**: ✅ Six agents re-pointed at assembled instructions (templates + story fragments), byte-identical to captured baselines. 675 tests / 58 spec files + 12 harnesses green, `tsc --noEmit` clean, output schemas + enforcement path frozen. 2026-06-15.

## Story

**As a** pipeline maintainer,
**I want** pipeline agent instructions assembled from shared templates plus descriptor-supplied fragments,
**so that** a descriptor's agents are rebuilt from templates rather than hand-authored per pipeline.

## Acceptance Criteria

1. **Shared role templates exist for the six pipeline agent roles.** A shared prompt-template module set
   exists for `review`, `develop`, `qa`, `qaFix`, `finalise`, and `commit`, holding the **role-generic**
   instruction prose (the per-role algorithm, tool-usage protocol, FR6/FR10/NFR9/ADR-0001 write-surface
   *policy*, output-shape guidance) that is invariant across work items. The `storyDescriptor` supplies the
   **work-item-specific fragments** — story wording, the write-surface **section names** (from
   `descriptor.writableSections`, populated in 14.4), and artifact naming — that the templates interpolate.
   [Source: prd FR6 lines 160-162; epic.14 §Story 14.5 AC1; story.14.4 §Decomposition — `writableSections` "14.5 sources the per-agent rule text from this field"]

2. **The develop-story agents are rebuilt from templates + the story fragments and produce the same
   structured outputs.** Each of the six agents' `instructions` field is replaced by an assembled string
   (shared role template + story fragments) instead of the current inline literal; the agent's `model`
   (`agentModelConfig`), `tools`, and `outputSchema` wiring is otherwise unchanged. The assembled agents
   produce the **same structured outputs** — proven because every `*-output.ts` decision-logic spec and
   every develop-story harness passes unchanged.
   [Source: prd FR6 lines 160-162; epic.14 §Story 14.5 AC2; agents `src/mastra/agents/develop-story/*-agent.ts`]

3. **The agent-output discriminated-union schemas are unchanged.** No `*-output.ts` module is modified —
   `review-output.ts`, `develop-output.ts`, `qa-gate-output.ts` (which carries the discriminated union
   `qaGateSchema`), `qa-fix-output.ts`, `finalise-output.ts`, `commit-output.ts` are byte-frozen, along
   with the shared `clarification.ts` schema they re-export. Instruction assembly touches the prose only,
   never the structured-output contracts.
   [Source: prd FR6 line 162 / Story 1.5 AC3; epic.14 §Story 14.5 AC3; qa-gate-output.ts (qaGateSchema discriminated union)]

**Integration Verification:**

- **IV1:** All 57 specs + 12 harnesses pass **unchanged** — assertions unedited — as the behaviour
  proof (NFR1/NFR4). In particular the six `*-output.spec.ts` decision-logic suites prove identical
  structured results, and the develop-story harnesses prove the assembled agents drive the loops/gates
  identically. No spec/harness is rewritten to accommodate the template assembly. [Source: prd NFR1/NFR4 lines 172-181; epic.14 §IV1]
- **IV2:** The FR6 write-surface rules behave **identically** when the rule prose is sourced from
  descriptor fragments: story-doc paths are still refused and writes are still confined to `workingDir`.
  The *enforcement* path (the `isWritableStorySection` allowlist in `develop-output.ts`, the
  `storyEditTool`/`devRecordTool` tool guards, the workspace path guard) is **not** changed by this story —
  only the instruction prose that *describes* the surface is re-sourced. [Source: prd §Story 1.5 IV2 lines 550-551; epic.14 §IV2; develop-output.ts:21-31,41-43 (isWritableStorySection)]
- **IV3:** No change to the agent token/latency profile **beyond instruction assembly** — the assembled
  instructions are semantically equivalent to (ideally character-identical with) the pre-extraction inline
  text; harness runs show no regression. [Source: prd §Story 1.5 IV3 lines 552-553; epic.14 §IV3]

## Tasks / Subtasks

> Detailed implementation guide: [story.14.5.plan.parameterize-agent-instructions.md](story.14.5.plan.parameterize-agent-instructions.md)
>
> **Scope reminder:** this story extracts shared instruction templates and re-points six agents'
> `instructions` field — it does **not** touch any `*-output.ts` schema module (AC3), any tool, the
> `isWritableStorySection` enforcement allowlist, or the factory/descriptor data fields landed in 14.4.
> The proof bar is identical to the rest of the epic: 57 specs + 12 harnesses pass with **assertions
> unedited**, `tsc --noEmit` clean. The one design judgment is the **template/fragment partition** (Dev
> Notes § Partition). Where the source docs do not settle a sub-decision, the plan proposes an approach
> and the task is marked "confirm during implementation"; **do not invent** prose, a fragment field, or a
> write-surface rule not traceable to the current inline instructions.

- [x] Task 1: Capture the current instruction text as the equivalence baseline (AC: 2; IV3)
  - [x] For each of the six agents, record the exact current inline `instructions` string verbatim
        (`review-agent.ts:38-97`, `develop-agent.ts:40-112`, `qa-story-agent.ts:64-124`,
        `qa-fix-agent.ts:60-111`, `finalise-agent.ts:46-150`, `commit-agent.ts:36-86`) — this is the
        byte-equivalence oracle the assembled output must reproduce [Source: src/mastra/agents/develop-story/*-agent.ts]
  - [x] Diff the six strings pairwise to identify the **shared** fragments already duplicated verbatim
        (FR21 `workingDir` preamble, FR20 always-load-context note, the write-surface intro, the
        model-config footer comment) vs. the **role-specific** body vs. the **story-specific** wording —
        this diff *is* the partition (Dev Notes § Partition) [Source: Dev Notes § Partition]

- [x] Task 2: Create the shared role-template module(s) (AC: 1)
  - [x] Add a shared template module (proposed `src/mastra/pipeline/agents/instruction-templates.ts` —
        **confirm location** under `pipeline/`, the generic layer) exporting a per-role template builder for
        each of the six roles, holding the role-generic prose [Source: prd FR1 line 140 (generic layer); FR6 lines 160-162]
  - [x] Factor the cross-role shared fragments (FR21 `workingDir` preamble, FR20 always-load-context note,
        the autonomous/no-pause clause, the write-surface intro) into reusable sub-fragments the role
        templates compose — do not duplicate them per role [Source: Dev Notes § Partition; agents/*-agent.ts shared preambles]
  - [x] Keep the template module **relative-import-free** of `@mastra/core` so it loads under
        `--experimental-strip-types` (it is pure strings/string-builders) — this is what makes the optional
        assembly spec (Task 5) possible [Source: project memory — test-runner-strip-types-constraints]

- [x] Task 3: Define the story instruction fragments on the descriptor side (AC: 1; IV2)
  - [x] Supply the story-specific fragments from `pipelines/develop-story/` (proposed
        `story-agent-fragments.ts`), sourcing the **write-surface section names** from
        `storyDescriptor.writableSections` (typed+populated in 14.4) and the **artifact naming** from
        `storyDescriptor.artifactNaming` — do not re-hardcode the story section list where the descriptor
        already carries it [Source: story.14.4 §Decomposition (writableSections, artifactNaming); prd FR6 lines 160-162]
  - [x] Preserve the **per-role write-surface policy** in the role template (review = sanctioned section
        edits via `storyEditTool`; develop = Tasks/Subtasks + Dev Agent Record + Change Log + Status only;
        qa = no write tools; qaFix = Tasks/Dev-Record/Change-Log/Status, never `.gate.*.yml`; finalise =
        FR10 acceptance surface only; commit = no tools) — the descriptor fragment fills in the concrete
        **section names**, the template owns the **policy** [Source: review-agent.ts:62-68; develop-agent.ts:63-70; qa-story-agent.ts:110-113; qa-fix-agent.ts:89-93; finalise-agent.ts:144-147; commit-agent.ts (no tools)]
  - [x] Confirm `descriptor.writableSections`' shape carries enough to drive per-role section names; if 14.4
        landed it as a coarse flat list, **(confirm)** whether 14.5 reads it as-is or the role template maps
        it per policy — do not widen the contract without need [Source: story.14.4 plan §Task 1 (`writableSections: string[]` (confirm exact shape))]

- [x] Task 4: Re-point the six agents at the assembled instructions (AC: 2; IV1, IV2)
  - [x] In each `*-agent.ts`, replace the inline `instructions: \`…\`` literal with the assembled string
        (role template + story fragments), leaving `model: agentModelConfig`, `tools`, and `outputSchema`
        wiring byte-identical [Source: src/mastra/agents/develop-story/*-agent.ts; src/mastra/agents/model-config.ts:22 (agentModelConfig)]
  - [x] Verify the rendered instruction string for each role **equals the captured baseline** from Task 1
        (character-identical is the strongest drift-proof; if a deliberate, behaviour-neutral wording delta
        is unavoidable, record it in the QA Handoff and justify against IV3) [Source: prd §Story 1.5 IV3; epic.14 §IV3]
  - [x] Do **not** modify `*-output.ts`, `clarification.ts`, any tool, or `isWritableStorySection` — AC3 +
        IV2 freeze the output contracts and the enforcement path [Source: AC3; IV2; develop-output.ts:21-31,41-43]

- [x] Task 5: (Recommended, optional) Add a strip-types-safe assembly spec (AC: 1, 2; IV3)
  - [x] Add a new co-located `*.spec.ts` for the template module asserting each role's **assembled string
        equals the captured pre-extraction text** (a real automated byte-equivalence proof for the one
        surface the existing suite cannot cover, since no agent `*.spec.ts` exists) — this **adds** a spec;
        it does **not** edit any existing assertion [Source: epic.14 §Risk Mitigation; Dev Notes § Testing Requirements — "no agent .spec.ts exists"]
  - [x] Keep the spec pure (zod/node only, no `@mastra/core`) so it loads under strip-types [Source: project memory — test-runner-strip-types-constraints]

- [x] Task 6: Full-suite + typecheck + layering gate (AC: 1, 2, 3; IV1, IV2, IV3)
  - [x] `npm test` — all 57 specs + 12 harnesses pass with assertions unedited; the six `*-output.spec.ts`
        prove identical structured results [Source: prd NFR1/NFR4; epic.14 §IV1]
  - [x] `npx tsc --noEmit` — clean (no stale import, no dropped `.ts` extension, no type mismatch)
  - [x] `git diff --stat` proves no `*-output.ts`, `clarification.ts`, tool, or `isWritableStorySection`
        change (AC3 / IV2); `git grep` proves the shared template module under `pipeline/` carries no import
        of `pipelines/` or a story module (layering direction intact — `pipelines/` → `pipeline/`, never
        reverse) [Source: prd system topology lines 296-300; AC3; IV2]
  - [x] Spot-check a develop-story end-to-end harness: identical structured agent outputs and loop/gate
        outcomes vs. pre-extraction (IV1/IV3)

## Dev Notes

> **Reading guide:** this is the epic's last seam — turning six hand-authored instruction blobs into
> *template + fragment* assembly. There is no new runtime abstraction and no schema change; the entire
> change is in the `instructions` field of six `Agent` constructions plus the new template/fragment
> modules. The proof bar is unchanged — **assertions unedited, `tsc` clean, output schemas frozen** — and
> the strongest local proof is that each assembled string is **character-identical** to the captured
> baseline. The single design judgment is the **Partition** below.

### Previous Story Insights

- **Story 14.4** introduced the `WorkItemDescriptor` contract and the `createDevelopPipeline(descriptor)`
  factory, and wired `storyDescriptor.agents = { review: reviewAgent, … commit: commitAgent }` to the
  **existing hand-authored** agents — explicitly noting "template-rebuilding is 14.5." It also
  **typed and populated** `descriptor.writableSections` and `descriptor.artifactNaming`, recording that
  "14.5 sources the per-agent rule text from this field." **This story consumes those two descriptor
  fields** for the story fragments and leaves the factory/contract otherwise untouched.
  [Source: story.14.4 §Decomposition table (writableSections, artifactNaming rows); story.14.4 Task 4]
- **Story 14.4** also established that the agent objects are pure reasoning nodes with no tracker/commit
  tool (ADR 0001 inv 2) — this story preserves that: re-sourcing prose never adds a tool to an agent.
  [Source: story.14.4 §Technical Constraints (ADR 0001 inv 2)]
- **Stories 14.1–14.3** placed the generic subsystems under `src/mastra/pipeline/`; the shared role
  templates belong in that generic layer (they are role-generic, work-item-agnostic), while the story
  fragments live in the `pipelines/develop-story/` descriptor layer. [Source: story.14.1–14.3 AC; prd FR1 line 140]

### Partition — what is role-generic (template) vs. work-item-specific (descriptor fragment)

This is the design judgment of the story. FR6 fixes *that* instructions are assembled from a shared
template plus descriptor fragments; the open work is *where each line of the current inline text belongs*.
The mapping below is grounded in the current six instruction strings; sub-decisions the source docs do not
settle are marked **(confirm during implementation)** and detailed in the plan.

| Instruction content | Belongs to | Source in current code |
|---------------------|-----------|------------------------|
| "You are the develop-story pipeline's {Role} Agent…" opening | **template** (role) — the literal `develop-story` token comes from a **descriptor fragment** (work-item label) so a task pipeline reads "develop-task" | each `*-agent.ts` opening line |
| Autonomous / never-pause-for-human clause | **template** (shared sub-fragment, all roles) | review/develop/qa/qaFix/finalise/commit openings |
| FR21 `workingDir` / clone-relative-path preamble | **template** (shared sub-fragment) | review-agent.ts:41-44; develop-agent.ts:39-46; qa-story-agent.ts:67-72 |
| FR20 always-load-context note | **template** (shared sub-fragment) | review/develop/qa/qaFix/finalise INPUT sections |
| Per-role algorithm ("WHAT TO DO" steps, scoring rubric, gate logic) | **template** (role) | each agent's WHAT-TO-DO body |
| Write-surface **policy** (which classes of section each role may/can't write) | **template** (role) | review:62-68; develop:63-70; qa:110-113; qaFix:89-93; finalise:144-147 |
| Write-surface **section names** (the concrete story headings: "Tasks / Subtasks", "Dev Agent Record", "Change Log", "Status", "Acceptance Criteria", "Dev Notes", "Testing", + FR10 acceptance surface) | **descriptor fragment** (`writableSections` from 14.4) | develop-output.ts:21-31 (WRITABLE_SECTIONS); the agent prose lists |
| Artifact naming references (e.g. report / gate file names) | **descriptor fragment** (`artifactNaming` from 14.4) | finalise/qaFix gate-file references |
| Model-config footer comment | **template** (shared sub-fragment) | every agent's trailing comment |
| Clarification protocol (review/qa/qaFix only) | **template** (role) — the schema is unchanged (re-exported from `clarification.ts`) | review/qa/qaFix instructions |

> **The boundary that matters most (write surface).** The role template owns the **policy** (e.g. "the
> develop agent may write only Tasks/Subtasks, Dev Agent Record, Change Log, Status; AC/Dev Notes/Testing
> are read-only"); the descriptor supplies the **section labels** for this work item. For a story those
> labels are the story-doc headings; for a future task they would be the task-doc headings. This keeps the
> *policy* generic and the *labels* descriptor-driven. **(confirm)** whether `descriptor.writableSections`
> (as 14.4 shaped it) is a flat list the template maps per role, or already carries enough structure — do
> not widen the contract beyond what the assembly needs. [Source: story.14.4 plan §Task 1 (`writableSections` (confirm exact shape)); develop-output.ts:21-31]

### The byte-equivalence subtlety (why this story needs its own proof)

The epic's drift-proof is "the 57 specs + 12 harnesses pass with assertions unedited." But **no agent
`*.spec.ts` exists** — the agent files import `@mastra/core` and are excluded from the strip-types runner;
they are verified by `tsc --noEmit` + harnesses. So the *instruction string itself* is not asserted by any
existing test. That means a careless re-assembly could change the prose (and thus agent behaviour) without
tripping a red test — the harnesses exercise the agents but assert on **structured outputs**, not on the
prompt text. **Mitigation:** assemble templates+fragments so the rendered string is **character-identical**
to the captured baseline (Task 1), and add the optional strip-types-safe assembly spec (Task 5) that
asserts `buildInstructions(role, storyFragments) === <captured pre-extraction text>`. That spec is the one
genuine automated byte-equivalence proof this story adds — and it *adds* a spec without editing any existing
assertion. [Source: develop-story-workflow.spec.ts:3-7 (agents import @mastra/core, verified by tsc); epic.14 §Risk Mitigation; story.14.4 §Testing Requirements]

### File Locations

- **NEW** `src/mastra/pipeline/agents/instruction-templates.ts` — the shared role templates + cross-role
  sub-fragments (pure strings/string-builders, `@mastra/core`-free). **(confirm)** exact module name/dir
  under `pipeline/` (the generic layer). (+ optional `instruction-templates.spec.ts` per Task 5.)
- **NEW** `src/mastra/pipelines/develop-story/story-agent-fragments.ts` — the story-specific fragments
  (work-item label "develop-story", write-surface section labels from `storyDescriptor.writableSections`,
  artifact naming from `storyDescriptor.artifactNaming`).
- **MODIFIED (instructions field only)** `src/mastra/agents/develop-story/review-agent.ts`,
  `develop-agent.ts`, `qa-story-agent.ts`, `qa-fix-agent.ts`, `finalise-agent.ts`, `commit-agent.ts` —
  each `instructions:` literal replaced by the assembled string; `model`/`tools`/`outputSchema` unchanged.
- **UNCHANGED (frozen — AC3/IV2)** all six `*-output.ts` modules, `clarification.ts`, every tool, and
  `isWritableStorySection` (`develop-output.ts:21-31,41-43`).
- **POSSIBLY UNCHANGED** `storyDescriptor` / `work-item-descriptor.ts` — only touch if `writableSections`'
  14.4 shape needs a confirmed refinement to drive per-role section labels (Task 3 confirm).
- Naming: lower-`kebab-case` files, `camelCase` exports, no file extensions on relative imports **except**
  the deliberate `.ts` on runtime relative imports that must load under strip-types (preserve every
  existing one; e.g. the `*-output.ts` files import `./clarification.ts` with the extension).
  [Source: docs/architecture/concepts/coding-standards.md#naming; review-output.ts:18 (`'./clarification.ts'`)]

> **Project-structure note:** `source-tree.md` predates Epic 14 and does not yet describe the `pipeline/` /
> `pipelines/` layers; a refresh is **out of scope** here (tracked under the docs-truth pass, task.4). Do
> not edit `source-tree.md` in this PR. [Source: docs/architecture/concepts/source-tree.md (planned placeholder)]

### Testing Requirements

- **Runner:** `npm test` = `node --experimental-strip-types --test "src/**/*.spec.ts"`. The new template
  module must stay loadable under strip-types (pure strings, no `@mastra/core`). The six `*-agent.ts` files
  import `@mastra/core` and are **not** loaded by the spec runner — exactly as today — so the assembled
  agents are verified by `tsc --noEmit` + the harnesses, while the optional assembly spec (Task 5) covers
  the rendered-string equivalence. [Source: package.json scripts; project memory — test-runner-strip-types-constraints; develop-story-workflow.spec.ts:3-7]
- **The output-schema specs are the structured-output oracle (and must keep passing unedited):**
  `review-output.spec.ts`, `develop-output.spec.ts` (incl. `isWritableStorySection` allowlist),
  `qa-gate-output.spec.ts` (incl. the `qaGateSchema` discriminated union + `decideGate`),
  `qa-fix-output.spec.ts`, `finalise-output.spec.ts`, `commit-output.spec.ts` — these assert the decision
  logic and schema parse/reject; they pass **unchanged** because no `*-output.ts` module is touched (AC3).
  [Source: src/mastra/agents/develop-story/*-output.spec.ts]
- **Harnesses are the integration oracle for the assembled agents:** the develop-story harnesses
  (review/qa/finalise/develop loop, file-edit, bug-report) must run green with the assembled agents driving
  them — identical structured results and loop/gate outcomes. [Source: prd §Integration testing strategy; epic.14 §IV1]
- **Unedited assertions are the drift-proof:** the 57 specs + 12 harnesses pass **without editing a single
  assertion** — only the agents' `instructions` source changes. If a harness needs a changed expectation,
  the assembly is not behaviour-preserving and the change is wrong. [Source: epic.14 §Risk Mitigation; prd NFR1/NFR4]
- **Typecheck:** `npx tsc --noEmit` clean — the canary for a missed import, a wrong `../` depth, or a
  dropped `.ts` extension. [Source: prd NFR2 lines 175-176]
- **Co-location:** any new spec rides beside its module; no `__tests__/` dir. [Source: test-co-location convention]

### Manual Testing Steps

> **No running app / UI.** This story re-sources six agents' instruction text. "Manual testing" is the
> suite + typecheck + a `git diff` proving the output schemas and enforcement path are untouched + the
> rendered-string equivalence check.

**Prerequisites:**

- Clean working tree; `node >= 22.13`; deps installed; **Story 14.4 merged** (`WorkItemDescriptor` with
  `agents` + `writableSections` populated; `storyDescriptor` wiring the six agents).

**Verification Steps:**

- **AC1:** Open the new `src/mastra/pipeline/agents/instruction-templates.ts` → expect a per-role template
  for review/develop/qa/qaFix/finalise/commit holding role-generic prose, with work-item labels and
  write-surface section names interpolated from descriptor fragments (no story-specific literals baked into
  the generic template).
- **AC2:** Open each `src/mastra/agents/develop-story/*-agent.ts` → expect `instructions` set to the
  assembled string (template + story fragments), with `model: agentModelConfig`, `tools`, and
  `outputSchema` unchanged. Run the develop-story harnesses → identical structured agent outputs.
- **AC3:** `git diff --name-only` → **no** `*-output.ts` and **no** `clarification.ts` in the change set;
  `qaGateSchema` (qa-gate-output.ts) is untouched.
- **IV1 / AC (all):** `npm test` → all 57 specs + 12 harnesses green, **assertions unedited**;
  `npx tsc --noEmit` → clean.
- **IV2:** Confirm the write-surface enforcement is unchanged: `git diff` shows no edit to
  `isWritableStorySection` (`develop-output.ts:21-31,41-43`), `storyEditTool`/`devRecordTool`, or the workspace
  path guard; the develop/qaFix harnesses still refuse out-of-surface writes.
- **IV3:** (If Task 5 spec added) run it → each role's assembled string equals the captured baseline. Run a
  develop-story end-to-end harness → no behavioural regression.

**Edge Cases / Key Risks:**

- **Silent prose drift (the headline risk)** — because no agent `*.spec.ts` exists, a reworded template can
  change agent behaviour without a red test. Assemble to a **character-identical** rendered string and add
  the Task 5 equivalence spec. [Source: Dev Notes § byte-equivalence subtlety]
- **Accidentally touching an output schema** — editing a `*-output.ts` to "help" the assembly violates AC3
  and can ripple into the discriminated-union spec. Keep the change to `instructions` + new modules only.
- **Write-surface label/policy split error** — pushing the per-role *policy* into the descriptor (instead
  of the template) leaks story specifics into work-item-agnostic territory and breaks the layering for the
  future task pipeline; keep policy in the template, labels in the descriptor. [Source: Dev Notes § Partition]
- **Layering leak** — the shared template under `pipeline/` must not import `pipelines/` or a story module;
  the descriptor fragments flow *in* via the `storyDescriptor`, not via a reverse import.
  `git grep` is the guard. [Source: prd system topology lines 296-300]
- **Dropped `.ts` extension on a strip-types runtime import** — if the template or fragment module is pulled
  into a spec-loaded module, a missing `.ts` on a relative runtime import breaks the loader. Preserve the
  existing extension convention. [Source: review-output.ts:18 (`'./clarification.ts'`)]
- **Model-config wiring** — all six agents share `agentModelConfig` (`src/mastra/agents/model-config.ts:22`); re-sourcing
  instructions must not change the `model` field or the fallback chain (IV3 token/latency profile).

### Rollback Plan

- **What to revert:** a single PR adding `pipeline/agents/instruction-templates.ts` (+ optional spec) and
  `pipelines/develop-story/story-agent-fragments.ts`, and re-pointing the six agents' `instructions` field.
- **Revert steps:** revert the PR. The new template/fragment modules are removed and the six agents revert
  to their inline instruction literals. No `*-output.ts`, tool, descriptor data field, factory, durable
  state, or migration is touched (instructions-only) — so no suspended run is affected and no schema
  changes need reversing.
- **Impact of rollback:** none at runtime — the assembled instructions are behaviour-equivalent to the
  inline ones; reverting restores the inline text with identical behaviour.
- **Rollback complexity:** Simple (revert one PR; no migration, no data mutation, no schema change).

### Technical Constraints

- **Behaviour-preserving (NFR4):** the assembled agents must produce identical structured outputs and drive
  the loops/gates identically. The 57 specs + 12 harnesses with **assertions unedited** are the proof; the
  optional assembly spec adds the rendered-string proof. [Source: prd NFR4 lines 179-181; epic.14 §IV1/IV3]
- **AC3 — output schemas frozen:** no `*-output.ts` module (incl. the `qaGateSchema` discriminated union)
  and no `clarification.ts` change. Instruction assembly is prose-only. [Source: prd §Story 1.5 AC3; epic.14 §Story 14.5 AC3]
- **IV2 — enforcement path unchanged:** the FR6 write-surface *enforcement* (`isWritableStorySection`, tool
  guards, workspace path guard) is not modified — only the prose describing the surface is re-sourced.
  [Source: prd §Story 1.5 IV2; develop-output.ts:21-31,41-43]
- **Layering direction:** the shared template lives in `pipeline/` (generic) and must never import
  `pipelines/` or a story module; story fragments reach it through the `storyDescriptor`.
  [Source: prd system topology lines 296-300; FR1 line 145]
- **ADR 0001 invariants restated (CR3):**
  - *inv 1 — engine owns lifecycle:* re-sourcing prose adds no lifecycle side-effect to an agent.
  - *inv 2 — tools/agents pure, never agent-callable for commit/tracker:* the assembled agents keep their
    existing tool sets; no tracker/commit tool is added (`commitAgent` stays tool-less). [Source: commit-agent.ts (tools: {}); adr.0001…md#decision inv 2]
  - *inv 4 — every mutating side-effect single-owned + idempotent:* unaffected (no side-effect code changes).
  [Source: adr.0001.pipeline-lifecycle-and-side-effect-ownership.md#decision]
- **Strip-types constraint:** the template module stays `@mastra/core`-free (pure strings) so the optional
  assembly spec can load it; the agent files remain `@mastra/core`-importing and tsc/harness-verified.
  [Source: project memory — test-runner-strip-types-constraints]

## QA Handoff

**Completed**: 2026-06-15
**Developer**: Develop Agent (develop-story pipeline)
**Branch**: feature/story.14.5.parameterize-agent-instructions
**PR**: (opened in Step 4 — see Change Log / PR link)

### Summary of Changes

**Partition landed.** Two new `@mastra/core`-free modules + a re-point of the six agents' `instructions`
field (nothing else):

- **NEW `src/mastra/pipeline/agents/instruction-templates.ts`** (generic layer) — six role builders
  (`buildReviewInstructions` … `buildCommitInstructions`) holding the role-generic prose + the per-role
  write-surface **policy**. Cross-role byte-identical sub-fragments are factored once: the role opening
  (`You are the ${pipelineLabel} pipeline's …`) and the FR21 `CLONE_RELATIVE` working-dir preamble. A
  membership-checked `section(f, label)` helper sources concrete write-surface **labels** from the
  descriptor and throws if a referenced label is absent from `writableSections`.
- **NEW `src/mastra/pipeline/agents/instruction-baselines.ts`** (generic layer) — the verbatim
  pre-extraction instruction strings, programmatically captured from the six agent files at HEAD (not
  hand-typed), as the frozen oracle for the assembly spec.
- **NEW `src/mastra/pipelines/develop-story/story-agent-fragments.ts`** (descriptor layer,
  `@mastra/core`-free) — `storyAgentFragments` supplying `pipelineLabel: 'develop-story'`,
  `writableSections`, and `artifactNaming.gateFilePattern`. It also exports `storyWritableSections` as the
  **single source of truth** for the section list.

**Template vs. descriptor fragment.** Role-generic prose + write-surface policy + the role-formatted
section wording → **template**. Work-item-specific fragments → **descriptor**: `pipelineLabel` (interpolated
into every role opening — the one behaviourally-meaningful work-item parameter, proven by a test that a
`develop-task` label re-flavours all six openings); the concrete write-surface **section labels** (sourced
from `storyDescriptor.writableSections` via the `section()` helper in the develop FR6 block); and the QA
**gate-file pattern** (`artifactNaming.gateFilePattern`, interpolated into the qa-story prose). The
write-surface *policy* (which classes of section each role may write) stays template-owned; only the
*labels* are descriptor-driven — keeping policy generic and labels work-item-specific.

**Byte-equivalence.** Every assembled instruction string is **character-identical** to its captured
pre-extraction baseline — no deliberate prose delta. Proven by `instruction-templates.spec.ts`
(`buildX(storyAgentFragments) === instructionBaselines.X` for all six roles). The builders were *generated*
from the captured baselines with surgical substitutions, so equivalence holds by construction and is
double-checked by the spec.

**`descriptor.writableSections` shape.** Read as 14.4 shaped it (a flat `string[]`) — no contract widening.
One **confirmed refinement**: the 7-item list now lives once in `story-agent-fragments.ts`
(`storyWritableSections`) and `storyDescriptor.writableSections` imports it (`[...storyWritableSections]`),
so the prose labels and the contract surface cannot drift apart. This is the only change to
`story-descriptor.ts`; identical contents, no spec asserts on the field.

**Diff is instructions-only.** `git diff` confirms: no `*-output.ts`, no `clarification.ts`, no tool, no
`isWritableStorySection` change; `model`/`tools`/structured-output wiring on all six agents byte-identical;
no tracker/commit tool added (`commitAgent` stays tool-less — ADR 0001 inv 2).

### Testing Instructions for QA

1. `npm test` → **675 tests across 58 spec files, all pass** (57 pre-existing spec files unedited + the new
   `instruction-templates.spec.ts`).
2. `./node_modules/.bin/tsc --noEmit` → clean.
3. Run the assembly spec alone:
   `node --experimental-strip-types --test "src/mastra/pipeline/agents/instruction-templates.spec.ts"` →
   8 tests pass (6 byte-equivalence + label re-flavour + `section()` guard).
4. Run the 12 harnesses: `for h in $(find src -name '*.harness.ts'); do ./node_modules/.bin/tsx "$h"; done`
   → all 12 green (note: macOS has no `timeout`; invoke `tsx` directly).
5. `git diff --name-only` → no `*-output.ts`/`clarification.ts`/tool/`isWritableStorySection` in the set.
6. Layering: `grep -rnE "from '.*(pipelines/|workflows/develop-story)" src/mastra/pipeline/agents/
   --include='*.ts' --exclude='*.spec.ts'` → empty (the template module imports nothing from the descriptor
   layer; only the *spec* imports `storyAgentFragments`, which is the intended test composition).

### Areas Requiring Special Attention

- **Rendered-string equivalence** (the headline drift risk — no agent `*.spec.ts` exists): covered by the
  new `instruction-templates.spec.ts` asserting character-identity against `instruction-baselines.ts`.
- **Write-surface policy-vs-labels split**: policy in the role template, labels from the descriptor via
  `section()` — confirm the develop FR6 block reads its section names from `writableSections`.
- **Layering direction**: `instruction-templates.ts`/`instruction-baselines.ts` import nothing from
  `pipelines/`; fragments flow in via `storyAgentFragments`.
- **`model`/`tools`/`outputSchema` byte-identical** on every agent (only `instructions` + two imports
  changed).

### Known Limitations

- `descriptor.writableSections`' 14.4 shape needed no widening; the only refinement was sourcing the list
  from the shared `storyWritableSections` const (single source of truth) — recorded above.
- `artifactNaming` is carried on the `AgentInstructionFragments` contract and consumed by the qa-story
  prose (gate-file pattern); the other roles' artifact references are generic pattern strings and need no
  per-call interpolation.
- This is the **last code story of Epic 14** — after it, a new descriptor's agents are rebuilt from these
  templates (the develop-task descriptor is prd.B / Epic 15, out of scope here).

### QA Prerequisites Checklist

- [x] AC1–AC3 + IV1–IV3 verified
- [x] All 57 specs + 12 harnesses pass with assertions unedited
- [x] `npx tsc --noEmit` clean
- [x] Shared role templates exist for all six roles; story fragments sourced from `storyDescriptor`
- [x] Each agent's `instructions` is the assembled string; `model`/`tools`/`outputSchema` unchanged
- [x] No `*-output.ts` / `clarification.ts` change (AC3); `qaGateSchema` untouched
- [x] No `isWritableStorySection` / tool / workspace-path-guard change (IV2)
- [x] Rendered assembled string equals the captured baseline (or delta justified against IV3)
- [x] Shared template under `pipeline/` imports no `pipelines/` or story module (layering direction)
- [x] No tracker/commit tool added to any agent (ADR 0001 inv 2)
- [x] No console.log / debugging code left in
- [x] CI/CD pipeline passing

## QA Report

**QA Status**: ✅ PASS
**QA Engineer**: QA Story Agent
**Testing Date**: 2026-06-15
**Quality Score**: 100/100
**Gate Decision**: PASS

- **Full Report**: [story.14.5.qa.1.parameterize-agent-instructions.md](./story.14.5.qa.1.parameterize-agent-instructions.md)
- **Gate File**: [story.14.5.gate.1.parameterize-agent-instructions.yml](./story.14.5.gate.1.parameterize-agent-instructions.yml)

### Test Coverage Summary

- **Acceptance Criteria Tested**: 3/3 ACs + 3/3 IVs verified
- **Tests Executed**: 675 (58 spec files; 57 unedited + 1 added) + 12 harnesses
- **Critical Issues**: 0
- **NFR Status**: Security: PASS, Performance: PASS, Reliability: PASS, Maintainability: PASS

### Key Findings

No critical issues identified. Assembled instruction strings are character-identical to the captured
pre-extraction baselines (byte-equivalence proven by the new `instruction-templates.spec.ts`); output
schemas and the FR6 enforcement path are frozen (AC3/IV2).

## Definition of Done - PASSED ✅

**Status:** ACCEPTED

**QA Gate**: ✅ PASS (100/100) — `story.14.5.gate.1.parameterize-agent-instructions.yml`

All Definition of Done criteria verified:

✅ **Acceptance Criteria:** 3/3 ACs + 3/3 IVs met (templates exist; agents rebuilt with identical structured outputs; output schemas frozen).
✅ **Tests & PR:** PR #182 (→ epic branch); 675 tests across 58 spec files (57 unedited + 1 added) + 12 harnesses green; `tsc --noEmit` clean.
✅ **Documentation:** Story Change Log updated; no external docs/CHANGELOG required (internal `src/mastra` refactor).
✅ **Security Review:** PASS — prose-only re-sourcing; no tracker/commit tool added (ADR 0001 inv 2); no secrets.
✅ **Compliance Review:** N/A — internal refactor, no compliance artifact required.

**Story marked as ACCEPTED on:** 2026-06-15

**Detailed Verification Log:** See [story.14.5.dod.1.parameterize-agent-instructions.md](./story.14.5.dod.1.parameterize-agent-instructions.md) for complete evidence.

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
| 2026-06-15 | 1.2 | Implementation complete (Status → Ready for Review). Added `pipeline/agents/instruction-templates.ts` (six role builders + shared sub-fragments + `section()` label helper), `pipeline/agents/instruction-baselines.ts` (frozen pre-extraction oracle), and `pipelines/develop-story/story-agent-fragments.ts` (`storyAgentFragments` + single-source `storyWritableSections`). Re-pointed all six `*-agent.ts` `instructions` fields at the assembled string (`model`/`tools`/`outputSchema` byte-identical). `story-descriptor.ts` `writableSections` now sourced from the shared const (single source of truth — only change to that file). Each assembled string is **character-identical** to its captured baseline (new `instruction-templates.spec.ts`, 8 tests). Gate: 675 tests across 58 spec files (57 unedited + 1 added) + 12 harnesses green; `tsc --noEmit` clean; `git diff` proves no `*-output.ts`/`clarification.ts`/tool/`isWritableStorySection` change (AC3/IV2); template module imports nothing from `pipelines/` (layering). | Develop Agent |
| 2026-06-15 | 1.1 | Review (interactive) — applied accuracy fixes: corrected spec count 56→57 (actual=57; matches epic primary), `model-config.ts` reference to `src/mastra/agents/model-config.ts:22`, instruction line ranges (`develop-agent.ts:40-112`, `qa-fix-agent.ts:60-111`), H1 heading to canonical bracket form, and tightened `develop-output.ts:21-31,41-43` cite. All substantive technical claims verified against the live codebase; zero hallucinations, zero critical issues. Readiness 9/10 — READY TO IMPLEMENT. Status promoted Draft → Ready for Development. See `story.14.5.review.1.parameterize-agent-instructions.md`. | Review-Story |
| 2026-06-13 | 1.0 | Initial draft created by Scrum Master — fifth and final code story of Epic 14: parameterize the six pipeline-role agents' instructions into shared role templates (`pipeline/agents/`) + descriptor-supplied story fragments (`pipelines/develop-story/`), consuming the `writableSections`/`artifactNaming` descriptor fields populated in 14.4. Behaviour-preserving (FR6/NFR4): output schemas frozen (AC3), enforcement path unchanged (IV2), 57 specs + 12 harnesses pass with assertions unedited. Template/fragment Partition design judgment, the no-agent-spec byte-equivalence subtlety + recommended assembly spec, and the policy-vs-labels write-surface split documented. Effort 4h, risk medium. | SM Agent |
