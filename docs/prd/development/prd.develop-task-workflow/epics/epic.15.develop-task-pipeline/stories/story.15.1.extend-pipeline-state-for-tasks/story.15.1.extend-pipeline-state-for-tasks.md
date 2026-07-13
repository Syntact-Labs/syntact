---
epic: epic.15.develop-task-pipeline
epic_number: 15
story_number: 1
title: "Extend pipeline state for tasks — developTaskStateSchema + minimal factory schema seam"
status: "accepted"
priority: "High"
prd_source: "docs/prd/development/prd.develop-task-workflow/prd.develop-task-workflow.md"
story_type: "enhancement (additive state contract + backward-compatible epic.14 factory seam)"
risk_level: "medium"
estimated_effort_hours: 4
created: 2026-06-16
updated: 2026-06-16
completed_date: 2026-06-16
pr_number: 192
dependencies: ["epic.14 (createDevelopPipeline factory + WorkItemDescriptor contract + pipeline/ layer — merged to develop)"]
github_issue: 187
---

> Detailed implementation guide: [story.15.1.plan.extend-pipeline-state-for-tasks.md](story.15.1.plan.extend-pipeline-state-for-tasks.md)

# [Story 15.1] Extend pipeline state for tasks (`developTaskStateSchema`)

| Field | Value |
|-------|-------|
| GitHub Issue | [#187](https://github.com/Gamaroff/syntact/issues/187) |
| Parent Epic | [#170](https://github.com/Gamaroff/syntact/issues/170) |

## Status

Accepted

**Review**: ✅ Critical/Important recommendations implemented 2026-06-16 (no critical/important issues found; 2 optional polish fixes applied) — see `story.15.1.review.1.extend-pipeline-state-for-tasks.md`

## Story

**As a** pipeline maintainer,
**I want** a `developTaskStateSchema` produced by `.extend()`-ing the composed `workItemPipelineStateSchema` with the task-specific identity fields, plus a minimal backward-compatible seam on the epic.14 factory so the task workflow can install that schema,
**so that** the task pipeline reuses the shared base + pipeline-mechanics state instead of copying or forking the story schema, and the develop-story pipeline stays byte-identical.

## E1 Resolution (decided at story-planning time — 2026-06-16)

> The epic's authored AC for this story (`developTaskStateSchema = pipelineStateSchema.extend({…})`, "a strict additive superset of **the base** with no story-specific field") is **not implementable against the merged epic.14 contract** — see **escalation E1** in the epic. The decision required before writing this story has been made:

**Chosen path: (b-refined) Additive extend of the _composed_ schema + a minimal, backward-compatible factory schema seam.**

- `developTaskStateSchema = workItemPipelineStateSchema.extend({ taskId, resolvedTaskFile, taskBranch, taskDir })` — the task pipeline reuses the **composed** schema (base + pipeline-mechanics + story-identity fields) and **adds** real task-identity fields. It does **not** extend the bare `pipelineStateSchema`, because every shared spine step declares `workItemPipelineStateSchema` and, under `@mastra/core` 1.38.0, a step commits `setState` writes only for fields present in its own `stateSchema` (unknown keys are stripped). Extending only the base would therefore **lack the pipeline-mechanics fields** (`reviewSkip`, `acCount`, `mapperContext`, `qaResumePoint`, …) the shared develop/QA loop bodies read and write.
- **Minimal epic.14 escalation (NFR7):** the factory hardcodes `stateSchema: workItemPipelineStateSchema` and `inputSchema: developStoryInputSchema` with **no descriptor seam**. We add two **optional** descriptor fields (`stateSchema?`, `inputSchema?`) and `??`-fallback them in `createDevelopPipeline`. This is **additive and backward-compatible**: `storyDescriptor` supplies neither, so `developStoryWorkflow` resolves to the exact same schemas it has today (byte-equivalent, CR1/CR2). This is an epic.14 _contract_ change made principally (not a local `pipeline/` patch/fork) and **recorded as an epic.14 finding** per NFR7.
- **Why not the alternatives:** (a) _reuse + map onto story-named fields_ was rejected for the semantic-mismatch debt (a field named `storyBranch` holding a task branch) and a near-empty deliverable; (c) _full mechanics-vs-identity split + generalize every shared step's stateSchema_ was rejected as the highest blast radius — it re-opens merged epic.14 substantially and risks perturbing `developStoryWorkflow`. (b-refined) is the lowest-blast-radius path that still gives real task-identity semantics.
- **Forward note (does not block this story):** the shared `create-branch-step` reads the story-named `state.epicBranch` / `state.resolvedStoryFile` (escalation **E2**, Story 15.2). Because `developTaskStateSchema` is a superset of `workItemPipelineStateSchema`, it carries **both** the real task fields **and** the inherited story-named fields — so it supports _either_ E2 resolution (15.2's resolve step dual-writing the story-named fields, **or** a later generalization of those reads) without re-shaping state. 15.1 delivers the schema + seam only; E2 is decided in 15.2.

## Acceptance Criteria

1. **Task state schema is an additive superset of the composed pipeline state.** `pipelines/develop-task/state.ts` defines `developTaskStateSchema = workItemPipelineStateSchema.extend({ taskId, resolvedTaskFile, taskBranch, taskDir })`, adding **only** the four task-identity fields and removing/altering **nothing** from the composed schema (CR2). No base or composed field is duplicated locally; the module is zod-only (no `@mastra/core`) so it loads under `node --experimental-strip-types`. The `workItemPipelineStateSchema`, `developStoryStateSchema`, and base `pipelineStateSchema` are **untouched**.

2. **Minimal, backward-compatible factory schema seam (epic.14 escalation E1).** `WorkItemDescriptor` gains two **optional** fields — `stateSchema?` and `inputSchema?` — and `createDevelopPipeline` installs `stateSchema: descriptor.stateSchema ?? workItemPipelineStateSchema` and `inputSchema: descriptor.inputSchema ?? developStoryInputSchema`. `storyDescriptor` supplies neither, so `developStoryWorkflow`'s id, input schema, and state schema are byte-equivalent to today (CR1). The change is recorded as an epic.14 finding (NFR7) — a principled additive contract extension, **not** a local fork/patch of the shared layer's behaviour.

3. **Co-located spec proves the superset + round-trip.** A new strip-types-safe spec `pipelines/develop-task/state.spec.ts` asserts: (a) a `workItemPipelineStateSchema`-shaped payload (incl. base + mechanics + story-identity fields and their defaults) parses cleanly against `developTaskStateSchema` with no field rejected (superset); (b) a representative **task** run-state — base fields + mechanics fields + the four task-identity fields — round-trips; (c) the four task fields are present on `developTaskStateSchema.shape` and absent from `workItemPipelineStateSchema.shape` (additive-delta canary).

4. **(IV) No regression; type-clean.** The full existing suite passes **unchanged** (`developStoryStateSchema`, `workItemPipelineStateSchema`, and `pipelineStateSchema` untouched; `pipeline-state.spec.ts` and the develop-story workflow spec stay green), `tsc --noEmit` is clean (the optional descriptor fields + `??` fallbacks compose with the factory's `createWorkflow` typing), and there is no runtime behaviour change to `developStoryWorkflow` (no `taskDescriptor` is wired yet — that is Story 15.4).

## Tasks / Subtasks

> Detailed implementation guide: [story.15.1.plan.extend-pipeline-state-for-tasks.md](story.15.1.plan.extend-pipeline-state-for-tasks.md)

- [x] **Task 1: Add the minimal factory schema seam to the epic.14 contract** (AC: 2) — escalation E1
  - [x] In `src/mastra/pipeline/descriptor/work-item-descriptor.ts`, import `z` (zod, **type-only** per the plan — keeps the generic contract dependency-light) for the optional schema fields and add to the `WorkItemDescriptor` interface: `stateSchema?: z.ZodTypeAny` and `inputSchema?: z.ZodTypeAny`, each with a `/** … */` JSDoc noting it defaults (in the factory) to the story schemas and is consumed by `createDevelopPipeline` [Source: src/mastra/pipeline/descriptor/work-item-descriptor.ts:71-96]
  - [x] In `src/mastra/pipeline/factory/create-develop-pipeline.ts`, change `stateSchema: workItemPipelineStateSchema` → `stateSchema: (descriptor.stateSchema ?? workItemPipelineStateSchema) as typeof workItemPipelineStateSchema` and `inputSchema: developStoryInputSchema` → `inputSchema: (descriptor.inputSchema ?? developStoryInputSchema) as typeof developStoryInputSchema` (keep both imports as the fallbacks). **Type-only cast added** — the bare `??` widens the workflow generic state/input type to `unknown` (descriptor fields are `z.ZodTypeAny`), breaking every downstream `.then`/`.branch`/`.dountil`; the cast restores `createWorkflow`'s concrete inference and is sound because `developTaskStateSchema` is an additive superset. [Source: src/mastra/pipeline/factory/create-develop-pipeline.ts:120-122]
  - [x] Add a JSDoc note on the factory (and a one-line escalation note) recording this as the epic.14 E1 seam: additive optional descriptor fields, story descriptor supplies neither ⇒ develop-story byte-equivalent (CR1/CR2/NFR7)
  - [x] Verify `developStoryWorkflow` is unaffected: `storyDescriptor` (`pipelines/develop-story/story-descriptor.ts`) sets neither field, so the `??` fallbacks select the historical schemas (confirmed: `story-descriptor.ts` untouched; `develop-story-workflow.spec.ts` green)

- [x] **Task 2: Define `developTaskStateSchema` by extending the composed schema** (AC: 1, 4) — escalation E1 resolution (b-refined)
  - [x] Create `src/mastra/pipelines/develop-task/state.ts` importing `workItemPipelineStateSchema` from `../../pipeline/state/work-item-extension.ts` (zod-only — keeps the module strip-types-safe; mirrors the develop-story re-export pattern) [Source: src/mastra/workflows/develop-story/state.ts:1-24]
  - [x] Define `developTaskStateSchema = workItemPipelineStateSchema.extend({ taskId, resolvedTaskFile, taskBranch, taskDir })` with each field `z.string().optional()` and a `.describe()` mirroring its story-identity sibling (`taskId`⇐`storyId`, `resolvedTaskFile`⇐`resolvedStoryFile`, `taskBranch`⇐`storyBranch`, `taskDir`⇐`storyDir`) [Source: src/mastra/pipeline/state/work-item-extension.ts:31-101]
  - [x] Export `export type DevelopTaskState = z.infer<typeof developTaskStateSchema>;`
  - [x] Add a module-header JSDoc citing E1 / the (b-refined) decision and the `@mastra/core` 1.38.0 setState-strip constraint (why it extends the **composed** schema, not the bare base)

- [x] **Task 3: Co-located spec — superset + round-trip + additive-delta canary** (AC: 3) — Testing Strategy
  - [x] Create `src/mastra/pipelines/develop-task/state.spec.ts` (strip-types-safe: import only `developTaskStateSchema` + `workItemPipelineStateSchema`, both zod) mirroring `pipeline/state/pipeline-state.spec.ts` structure [Source: src/mastra/pipeline/state/pipeline-state.spec.ts:1-116]
  - [x] Test (a) — superset: a composed-shaped payload (base + mechanics defaults + story-identity fields) parses against `developTaskStateSchema` with no field rejected; base/mechanics defaults survive
  - [x] Test (b) — round-trip: a representative **task** run-state (base fields + `provisioned`/`currentStage`/`developIterCount`/`qaCycleCount`/`approvalGates` mechanics + `taskId`/`resolvedTaskFile`/`taskBranch`/`taskDir`) parses and the task fields read back equal
  - [x] Test (c) — additive-delta canary: assert `developTaskStateSchema.shape.taskId` (etc.) exist and `workItemPipelineStateSchema.shape` has no `taskId` — proving the four fields are the only additions (`.shape` indexed via a `Record<string, unknown>` view to satisfy `noImplicitAny`)

- [x] **Task 4: Verification gate — full suite + typecheck unchanged** (AC: 4) — IV
  - [x] Run `npm test` (`node --experimental-strip-types --test "src/**/*.spec.ts"`) — the new spec passes (3/3) and the full existing suite stays green (678/678; incl. `pipeline-state.spec.ts` and `develop-story-workflow.spec.ts`)
  - [x] Run `npm run typecheck` (`tsc --noEmit`) — clean; the optional descriptor fields + `??` fallbacks + type-only casts compose with `createWorkflow`'s generic state/input typing
  - [x] Confirm `git diff` touches only: `pipelines/develop-task/state.ts` (new), `pipelines/develop-task/state.spec.ts` (new), `pipeline/descriptor/work-item-descriptor.ts` (+optional fields), `pipeline/factory/create-develop-pipeline.ts` (+`??` fallbacks + casts) — and that `pipeline/state/*` and `workflows/develop-story/state.ts` are untouched (verified via `git diff --name-only`)
  - [x] Record the epic.14 E1 seam in the implementation report as an escalation/finding (the dogfood run, Story 15.5, will confirm it was resolved cleanly with no local `pipeline/` behaviour patch)

## Dev Notes

### Previous Story Insights

This is the first story of epic.15; there is no prior epic.15 story. The directly relevant predecessor is **epic.14 Story 14.1** (`extract-pipeline-state`), which established the exact pattern this story reuses:
- The base, work-item-agnostic `pipelineStateSchema` lives in `pipeline/state/pipeline-state.ts`; the work-item extension + composed schema live in `pipeline/state/work-item-extension.ts`; `developStoryStateSchema` is re-exported (value-identical) from `workflows/develop-story/state.ts`.
- Story 14.1's spec (`pipeline-state.spec.ts`) is the template for the superset/round-trip assertions this story mirrors.
- 14.1's "Future Actions" note explicitly flagged "revisit judgment-call field homes when 14.4 defines the WorkItemDescriptor" — which is precisely the mechanics-vs-identity bundling that surfaced as escalation **E1** here. [Source: story.14.1 QA/DoD]

### Key reference: the `@mastra/core` 1.38.0 setState-strip constraint

This is the single most load-bearing fact for the E1 decision. From `pipeline/state/work-item-extension.ts:11-19`:

> "under `@mastra/core` 1.38.0 a step's `setState` writes are committed only for fields present in that step's own `stateSchema` (validateInputs defaults true; zod strips unknown keys before commit). Declaring the bare base schema on a relocated step would therefore silently DROP its writes to these fields."

Every shared spine step (create-branch, review, develop-loop body, create-pr, qa-loop body, finalise, commit) declares `workItemPipelineStateSchema`. Therefore:
- The task pipeline **must** carry the pipeline-mechanics fields the shared loop bodies write → extend the **composed** schema, not the bare base. [resolves the core of E1]
- The four new task-identity fields are written only by the **task resolve step** (Story 15.2, which will declare `developTaskStateSchema`); shared steps only **read** state (the full snapshot, including task fields, is visible to reads — `setState` stripping only constrains what a given step may **write**). So task fields written by the resolve step survive shared-step `setState` calls. [Source: src/mastra/pipeline/state/work-item-extension.ts:11-26]

### Data Models — the schema to define

`developTaskStateSchema` extends the composed `workItemPipelineStateSchema` with four optional string fields, each mirroring an existing story-identity sibling (so the task pipeline has a real, semantically-correct identity surface):

| New task field      | Mirrors (story-identity)        | `.describe()` intent                                                        |
| ------------------- | ------------------------------- | --------------------------------------------------------------------------- |
| `taskId`            | `storyId` (`work-item-extension.ts:35`) | Task number segment (e.g. "8"). No `epicId` sibling — tasks have no parent epic. |
| `resolvedTaskFile`  | `resolvedStoryFile` (`:31`)     | Clone-rooted path to the task doc after Phase-0 resolve (resolve-task step, 15.2). |
| `taskBranch`        | `storyBranch` (`:41`)           | Durable task branch `feature/task.{id}.{name}`; read by the re-materialize gate on resume. |
| `taskDir`           | `storyDir` (`:96`)              | Clone-rooted task directory; resolved INSIDE `workingDir`, never the framework cwd (FR21). |

- All four are `z.string().optional()` — additive-only, written by Phase-0 resolution (15.2), absent on a fresh parse so the schema accepts a bare composed-shaped payload (superset property).
- **No** `epicId` / `epicBranch` task siblings: tasks fork from `develop` (the base schema's `baseBranch`, default `'develop'`) with no parent epic. [Source: epic FR4/FR5; src/mastra/pipeline/state/pipeline-state.ts:30]
- The composed schema already carries `tracker` / `trackerIssue` for standalone task-issue linkage (Story 15.3) — no task-specific tracker field is needed here. [Source: src/mastra/pipeline/state/pipeline-state.ts:201-212]

### API Specifications — the factory seam (epic.14 escalation E1)

The delivered factory (`pipeline/factory/create-develop-pipeline.ts:117-124`) hardcodes both schemas:

```ts
createWorkflow({
  id: workflowIdFor(descriptor.kind),
  inputSchema: developStoryInputSchema,      // hardcoded
  outputSchema: developPipelineOutputSchema,
  stateSchema: workItemPipelineStateSchema,  // hardcoded
  options: { onFinish, onError },
})
```

The seam (this story) makes both descriptor-overridable with a `??` fallback:

```ts
inputSchema: descriptor.inputSchema ?? developStoryInputSchema,
stateSchema: descriptor.stateSchema ?? workItemPipelineStateSchema,
```

and adds the two optional fields to the `WorkItemDescriptor` interface (`pipeline/descriptor/work-item-descriptor.ts`):

```ts
/** Optional workflow-level state schema; defaults to workItemPipelineStateSchema (story). */
stateSchema?: z.ZodTypeAny;
/** Optional workflow-level input schema; defaults to developStoryInputSchema (story). */
inputSchema?: z.ZodTypeAny;
```

- **Backward-compat is the whole point:** `storyDescriptor` supplies neither, so `developStoryWorkflow` is byte-equivalent (CR1). The task pipeline supplies `stateSchema: developTaskStateSchema` (defined here) and, eventually, `inputSchema: developTaskInputSchema` — a `taskRef`-shaped input that is **defined in Story 15.2** (co-located with its first consumer, the resolve-task-step, which reads `taskRef` from init-data exactly as `resolveStoryStep` reads `storyRef`) and **supplied on the descriptor in Story 15.4** (assembly). This story only *opens* the `inputSchema?` seam; it neither defines nor supplies a task input schema. [Source: src/mastra/pipeline/state/input-schema.ts:3-39]
- **NFR7 discipline:** this is a change to the shared `pipeline/` _contract_, made as a principled additive extension and **logged as an epic.14 finding** — it is NOT a local fork or a behaviour patch of the shared layer. The dogfood (15.5) is the eval that confirms the escalation resolved cleanly.

### File Locations

[Source: src/mastra/pipeline/** and src/mastra/pipelines/** as confirmed by Step 4 structure walk]

- **New:** `src/mastra/pipelines/develop-task/state.ts` — `developTaskStateSchema` + `DevelopTaskState` (mirrors `pipelines/develop-story/` layout; the develop-task pipeline lives under `pipelines/develop-task/` per the epic).
- **New:** `src/mastra/pipelines/develop-task/state.spec.ts` — co-located spec (`.spec.ts` suffix, 1:1 with `state.ts`).
- **Edit (additive):** `src/mastra/pipeline/descriptor/work-item-descriptor.ts` — two optional fields + `z` import.
- **Edit (additive):** `src/mastra/pipeline/factory/create-develop-pipeline.ts` — two `??` fallbacks.
- **Must stay untouched:** `pipeline/state/pipeline-state.ts`, `pipeline/state/work-item-extension.ts`, `workflows/develop-story/state.ts`, `pipelines/develop-story/*`, `src/mastra/index.ts` (registration is 15.4).

### Project Structure Notes

The layering invariant holds: `pipelines/develop-task/state.ts` (a consumer layer) imports from the generic `pipeline/state/` layer — the allowed `pipelines/` → `pipeline/` direction. The factory/descriptor edits live in `pipeline/` (the generic layer) but are work-item-agnostic (an optional schema seam), consistent with the contract's purpose. No story-specific module is imported by `pipeline/`. [Source: src/mastra/pipeline/descriptor/work-item-descriptor.ts:11-14 — one-way layering]

### Testing

- **Test runner:** `npm test` → `node --experimental-strip-types --test "src/**/*.spec.ts"`. **Critical constraint:** `@mastra/core` does **not** load under `node --experimental-strip-types` (project memory: test-runner-strip-types-constraints). The schema modules are zod-only, so `state.spec.ts` is fully runnable. The **factory** (`create-develop-pipeline.ts`) imports `@mastra/core/workflows` and is therefore **not** unit-testable under strip-types — the seam's correctness is verified by `tsc --noEmit` (type composition) + the existing `develop-story-workflow.spec.ts` staying green (proving the fallback preserves develop-story). Do **not** add a strip-types spec that imports the factory. [Source: project memory; src/mastra/pipeline/factory/create-develop-pipeline.ts:1]
- **Test file location:** co-located, `pipelines/develop-task/state.spec.ts` (test-co-location-enforcer: `.spec.ts` beside source, no `__tests__/`).
- **Pattern to mirror:** `pipeline/state/pipeline-state.spec.ts` — `BASE_STATE` fixture, `describe`/`test` from `node:test`, `assert` from `node:assert/strict`, superset + round-trip + enum-canary structure. [Source: src/mastra/pipeline/state/pipeline-state.spec.ts:1-116]
- **Schema declarations:** every tool/step declares `inputSchema`/`outputSchema` with zod (coding-standards.md:28); this story declares a stateSchema-shaped zod object — same convention.
- **Coverage:** the three AC-3 assertions (superset, round-trip, additive-delta) are the required cases; no additional coverage threshold is specified for this story. [Source: docs/architecture/concepts/coding-standards.md]

### Manual Testing Steps

This is a non-user-facing schema/contract change (no app screen, no runtime behaviour change). "Manual" verification is the developer-run command gate, not a UI walkthrough.

**Prerequisites**:
- Repo on the story branch; deps installed (`npm install`).

**Verification Steps**:
- **AC1**: Open `src/mastra/pipelines/develop-task/state.ts` → confirm `developTaskStateSchema` extends `workItemPipelineStateSchema` and adds only `taskId`/`resolvedTaskFile`/`taskBranch`/`taskDir`; confirm no import of `@mastra/core`.
- **AC2**: `git diff src/mastra/pipeline/factory/create-develop-pipeline.ts` → confirm both schemas are `descriptor.X ?? <story default>`; `git diff src/mastra/pipeline/descriptor/work-item-descriptor.ts` → confirm two optional fields added. Confirm `storyDescriptor` sets neither.
- **AC3**: `node --experimental-strip-types --test src/mastra/pipelines/develop-task/state.spec.ts` → all three tests pass.
- **AC4**: `npm test` → full suite green (incl. `pipeline-state.spec.ts`, `develop-story-workflow.spec.ts`); `npm run typecheck` → clean.

**Edge Cases / Key Risks**:
- Forgetting to keep the `developStoryInputSchema` / `workItemPipelineStateSchema` imports as the `??` fallbacks (would break develop-story) — the typecheck + develop-story spec catch this.
- Accidentally extending the bare `pipelineStateSchema` instead of the composed `workItemPipelineStateSchema` (would drop mechanics fields) — the superset test (AC3a) catches a missing mechanics default.

### Rollback Plan

- **What to revert**: the single story PR (all changes are additive and confined to two new files + two additive edits).
- **Revert steps**: `git revert` the PR. No migration, no durable-state reshape (the seam is additive-optional; no run ever persisted a `developTaskStateSchema` snapshot until 15.4 wires the workflow).
- **Impact of rollback**: none on `developStoryWorkflow` (it never used the seam); the only loss is the not-yet-wired task schema + seam.
- **Rollback complexity**: **Simple** (revert PR). No database migration is involved (LibSQL snapshots are unaffected — develop-story state shape is unchanged).

### Technical Constraints

- **No new external dependency** (epic NFR). zod `^4` and the existing `@mastra/core ^1.38.0` only. [Source: epic Existing System Context]
- **Additive-only / CR2**: no field removed or altered on the base, composed, or develop-story schemas; in-flight develop-story runs stay resumable.
- **CR1**: `developStoryWorkflow`'s id / input schema / state schema unchanged (guaranteed by the `??` fallback + story descriptor supplying neither field).
- **NFR7**: the factory/descriptor seam is escalated as an epic.14 contract change (recorded as a finding), never a local fork/patch of shared-layer behaviour.
- **ADR 0001 inv. 1** (engine owns lifecycle via the typed `stateSchema`): this story only **types** state; no lifecycle/side-effect logic is added. [Source: docs/architecture/decisions/adr.0001.pipeline-lifecycle-and-side-effect-ownership.md:54]
- **Node ≥ 22.13**, TypeScript ESM, no build step for specs. [Source: epic Technology stack]

## Change Log

| Date       | Version | Description                                                                 | Author   |
| ---------- | ------- | --------------------------------------------------------------------------- | -------- |
| 2026-06-16 | 1.0     | Initial draft created by Scrum Master; E1 resolved to (b-refined) additive extend + minimal factory seam | SM Agent |
| 2026-06-16 | 1.1     | Review passed (9.5/10, READY) — 2 optional polish fixes applied (bracket-form heading, citation range); status → Ready for Development | Review-Story |
| 2026-06-16 | 1.2     | Implemented all 4 tasks: `developTaskStateSchema` + factory E1 seam (with type-only schema casts), co-located spec (3/3), full suite 678/678 + typecheck clean; status → Ready for Review | Dev Agent |

## Dev Agent Record

### Agent Model Used

Opus 4.8 (claude-opus-4-8) via `/develop-story` pipeline, 2026-06-16.

### Debug Log References

- Initial `tsc --noEmit` failed with 7 errors: bare `??` fallback on `stateSchema`/`inputSchema` (typed `z.ZodTypeAny`) widened `createWorkflow`'s generic state/input type to `unknown`, cascading into `.then(rematerializeGateStep)`, the `.branch` predicates, and both `.dountil` exit predicates; plus 2 `noImplicitAny` (TS7053) errors from string-indexing `.shape[f]` in the spec canary. Resolved with type-only casts on the factory schema args + a `Record<string, unknown>` view of `.shape` in the spec. Re-run: clean.

### Completion Notes List

- **AC1** — `developTaskStateSchema` defined in `pipelines/develop-task/state.ts` as `workItemPipelineStateSchema.extend({ taskId, resolvedTaskFile, taskBranch, taskDir })`; four `z.string().optional()` fields, each `.describe()`-mirroring its story-identity sibling. Module is zod-only (loads under `--experimental-strip-types`). Base/composed/develop-story schemas untouched.
- **AC2** — Factory seam added: `WorkItemDescriptor` gains optional `stateSchema?`/`inputSchema?` (`z.ZodTypeAny`, type-only `z` import); `createDevelopPipeline` installs `descriptor.X ?? <story default>`. **Implementation refinement (logged for QA / epic.14 finding):** the `??` alone does not typecheck — a TYPE-ONLY cast back to the story-default schema type is required to preserve `createWorkflow`'s concrete generic inference. Sound because `developTaskStateSchema` is an additive superset and the shared spine only reads composed fields. `storyDescriptor` supplies neither field ⇒ develop-story byte-equivalent (CR1).
- **AC3** — `state.spec.ts`: (a) superset parse of a composed-shaped payload, (b) task run-state round-trip, (c) additive-delta canary. 3/3 pass.
- **AC4 (IV)** — full suite 678/678 green (incl. `pipeline-state.spec.ts`, `develop-story-workflow.spec.ts`); `tsc --noEmit` clean; `git diff` limited to the 2 new files + 2 additive edits; `pipeline/state/*`, `workflows/develop-story/state.ts`, `pipelines/develop-story/`, `index.ts` all untouched.

### File List

- **Added**: `src/mastra/pipelines/develop-task/state.ts`
- **Added**: `src/mastra/pipelines/develop-task/state.spec.ts`
- **Modified**: `src/mastra/pipeline/descriptor/work-item-descriptor.ts` (+ `import type { z } from 'zod'`; + optional `stateSchema?`/`inputSchema?` fields)
- **Modified**: `src/mastra/pipeline/factory/create-develop-pipeline.ts` (+ `??` fallbacks with type-only casts; + E1-seam JSDoc)

## QA Handoff

**Completed**: 2026-06-16
**Developer**: Dev Agent (Opus 4.8, via /develop-story)
**Branch**: feature/story.15.1.extend-pipeline-state-for-tasks
**PR**: [to be added at Step 4]

### Summary of Changes

Two additive edits to the merged epic.14 `pipeline/` contract (the E1 seam) plus one new schema module + co-located spec:
- `pipelines/develop-task/state.ts` — `developTaskStateSchema = workItemPipelineStateSchema.extend({ taskId, resolvedTaskFile, taskBranch, taskDir })` (composed-schema superset, zod-only).
- `pipeline/descriptor/work-item-descriptor.ts` — optional `stateSchema?`/`inputSchema?` (type-only `z` import).
- `pipeline/factory/create-develop-pipeline.ts` — `descriptor.X ?? <story default>` with **type-only casts** so `createWorkflow`'s generic inference is preserved.
- `pipelines/develop-task/state.spec.ts` — superset + round-trip + additive-delta canary (3 tests).

Key implementation decision affecting testing: the bare `??` fallback does **not** typecheck (descriptor schema fields are `z.ZodTypeAny`, which widens the workflow state/input generic to `unknown`); a type-only cast to the story-default schema type was required. This is sound because the task schema is an additive superset and the shared spine only reads composed fields.

### Testing Instructions for QA

- **AC1**: open `src/mastra/pipelines/develop-task/state.ts` — confirm the four task fields are the only additions; no `@mastra/core` import.
- **AC2**: `git diff src/mastra/pipeline/factory/create-develop-pipeline.ts` and `…/descriptor/work-item-descriptor.ts` — confirm `?? <story default>` + optional fields; `storyDescriptor` sets neither.
- **AC3**: `node --experimental-strip-types --test src/mastra/pipelines/develop-task/state.spec.ts` → 3/3 pass.
- **AC4**: `npm test` → 678/678 green; `npm run typecheck` → clean.

### Areas Requiring Special Attention

- The **type-only cast** on the factory schema args is the highest-attention point: verify it is type-only (no runtime effect) and that `developStoryWorkflow` remains byte-equivalent (covered by `develop-story-workflow.spec.ts` staying green).
- No `taskDescriptor` is wired yet (that is Story 15.4) — the seam is opened but unused at runtime.

### Known Limitations

- `developTaskInputSchema` is **not** defined here (Story 15.2 defines it; 15.4 supplies it). This story only opens the `inputSchema?` seam.
- No durable-state reshape — additive-optional only; in-flight develop-story runs remain resumable.

### QA Prerequisites Checklist

- [ ] All acceptance criteria implemented
- [ ] Unit tests written and passing
- [ ] Integration tests passing (if applicable)
- [ ] Code review completed and approved
- [ ] PR merged to develop branch
- [ ] No console.log statements or debugging code left in
- [ ] CI/CD pipeline passing

## Definition of Done - PASSED ✅

**Status:** ACCEPTED

**QA Gate**: ✅ PASS (100/100) — `story.15.1.gate.1.extend-pipeline-state-for-tasks.yml`

All Definition of Done criteria have been verified:

✅ **Acceptance Criteria:** 4/4 full coverage (AC1 schema superset, AC2 factory E1 seam, AC3 co-located spec, AC4 no-regression/type-clean).
✅ **Tests:** new spec 3/3; full suite 678/678; `tsc --noEmit` clean.
✅ **PR:** #192 (base `feature/epic.15.develop-task-pipeline`).
✅ **Documentation:** Dev Agent Record, File List, Change Log, QA Handoff complete; module + factory JSDoc cite E1/setState-strip/type-only-cast rationale.
✅ **Security:** PASS — no security surface (zod schema + type-only seam; no secrets/IO/eval).
✅ **Compliance:** PASS — coding-standards met; GDPR/PCI/WCAG/HIPAA N/A.

**Detailed Verification Log:** See `story.15.1.dod.1.extend-pipeline-state-for-tasks.md`.

**Story marked as ACCEPTED on:** 2026-06-16

---

## QA Testing Results

**QA Status**: ✅ PASS
**QA Engineer**: QA Engineer (qa-story, develop-story pipeline)
**Testing Date**: 2026-06-16
**Quality Score**: 100/100
**Gate Decision**: PASS

### QA Report

- **Full Report**: [story.15.1.qa.1.extend-pipeline-state-for-tasks.md](./story.15.1.qa.1.extend-pipeline-state-for-tasks.md)
- **Gate File**: [story.15.1.gate.1.extend-pipeline-state-for-tasks.yml](./story.15.1.gate.1.extend-pipeline-state-for-tasks.yml)

### Test Coverage Summary

- **Acceptance Criteria Tested**: 4/4 (all full coverage)
- **Tests Executed**: new spec 3/3; full suite 678/678; `tsc --noEmit` clean
- **Critical Issues**: 0
- **NFR Status**: Security: PASS, Performance: PASS, Reliability: PASS, Maintainability: PASS

### Key Findings

No issues at any severity. The factory seam required a documented type-only cast (beyond the plan's bare `??`) to preserve `createWorkflow`'s generic inference — zero-runtime and sound. Additive, backward-compatible, no regression.

## Bug Reports

### Open Bugs

[No open bugs]

### In QA Verification

[No bugs in verification]

### Closed Bugs

[No closed bugs]
