---
epic: epic.14.pipeline-framework-extraction
epic_number: 14
story_number: 1
title: "Extract pipeline/state — base schema + .extend() pattern"
status: "accepted"
priority: "High"
prd_source: "docs/prd/development/prd.pipeline-framework/prd.pipeline-framework.md"
story_type: "refactor (move-only extraction; additive-only state contract)"
risk_level: "medium"
estimated_effort_hours: 4
created: 2026-06-13
updated: 2026-06-14
completed_date: 2026-06-14
dependencies: []
github_issue: 165
pr_number: 176
---

# [Story 14.1] Extract `pipeline/state` (base schema + `.extend()` pattern)

| Field | Value |
|-------|-------|
| GitHub Issue | [#165](https://github.com/Gamaroff/syntact/issues/165) |
| Parent Epic | [#163](https://github.com/Gamaroff/syntact/issues/163) — Pipeline Framework Extraction |
| PRD source | `docs/prd/development/prd.pipeline-framework/prd.pipeline-framework.md` |
| Remediation finding | F10 — ~183 of 189 `.ts` files live under `develop-story/` but are substantively generic |
| Governing ADR | [ADR 0001](../../../../../../architecture/decisions/adr.0001.pipeline-lifecycle-and-side-effect-ownership.md) — pipeline lifecycle & side-effect ownership |
| First in code chain | 14.1 → 14.2 → 14.3 → 14.4 → 14.5 (see epic Story Flow) |

> **First code story of Epic 14.** It establishes the `src/mastra/pipeline/` layer with the
> lowest-coupling subsystem (durable state) and proves the **base-schema + `.extend()`** pattern that
> every later subsystem (workspace, tools, tracker, gates, loops) and ultimately the
> `WorkItemDescriptor` factory (14.4) builds on. Move-only: **no behavioural change**, byte-equivalent
> runtime state.

## Status

Accepted
**Review**: ✅ Critical/Important recommendations implemented 2026-06-14 — see `story.14.1.review.1.extract-pipeline-state.md`
**Development**: ✅ Implemented 2026-06-14 (move-only extraction, byte-equivalent; 667 tests pass, tsc clean)
**QA**: ✅ PASS (100/100) 2026-06-14 — see `story.14.1.gate.1.extract-pipeline-state.yml`
**Finalise**: ✅ Accepted 2026-06-14 — all DoD criteria verified; see `story.14.1.dod.1.extract-pipeline-state.md`

## Definition of Done - PASSED ✅

**Status:** ACCEPTED

### QA Report Summary

**QA Report**: `story.14.1.qa.1.extract-pipeline-state.md`
**Gate File**: `story.14.1.gate.1.extract-pipeline-state.yml`
**Gate Status**: ✅ PASS · **Quality Score**: 100/100

All Definition of Done criteria have been verified:

✅ **Acceptance Criteria:** 3/3 met (AC1–AC3) + IV1–IV3 verified
✅ **Tests:** 667 tests / 21 suites, 0 failures; composed-schema specs unedited
✅ **PR Review:** PR #176 → epic branch; `tsc --noEmit` clean; lint clean
✅ **Documentation:** Dev Agent Record / File List / Change Log updated (CHANGELOG N/A — internal refactor)
✅ **Security Review:** PASS — no secrets/attack surface; zod-only base module
✅ **Compliance Review:** N/A — internal pipeline-state refactor, no regulated surface
✅ **Byte-equivalence:** composed schema = 47 fields, 0 dropped/added (CR2 superset holds)

**Story marked as ACCEPTED on:** 2026-06-14

**Detailed Verification Log:** See `story.14.1.dod.1.extract-pipeline-state.md` for complete verification evidence.

## Story

**As a** pipeline maintainer,
**I want** the shared pipeline state fields factored into a base `pipelineStateSchema` that develop-story extends,
**so that** a new descriptor reuses the base state instead of copying the whole schema.

## Acceptance Criteria

1. **Base schema exists and is work-item-agnostic.** `src/mastra/pipeline/state/` holds a base
   `pipelineStateSchema` containing the work-item-agnostic fields — pipeline-progress
   (`provisioned`, `currentStage`, `pipelineMode`), terminal reason (`terminalReason`), loop counters
   (`developIterCount`, `qaCycleCount`, and their stall/cycle snapshot companions), gate state
   (`approvalGates`, `suspendedFor`, `pendingApproval`, `approvalLog`, `recommendedStage`,
   `deltasSincePause`, `resumeChoice`), and workspace/tracker handles (`repoUrl`/`repoHost`/
   `repoOwner`/`repoName`/`baseBranch`/`credentialsRef`/`workingDir`/`sandboxId`/`startedAt`,
   `tracker`/`trackerIssue`/`prUrl`).
2. **develop-story extends the base additively.** `developStoryStateSchema =
   pipelineStateSchema.extend({ ...story-specific fields })` with **no field dropped** — every field
   present in the pre-extraction `developStoryStateSchema` (and the inferred `DevelopStoryState` type)
   remains present, with identical zod types, defaults, and `.describe()` text. The extension carries
   only the story-specific fields (story-identity / branch naming, AC-traceability, review/QA
   clarification answers — see Dev Notes partition table).
3. **The state spec(s) relocate with the schema and pass unchanged.** The base fields gain a
   co-located `pipeline/state/*.spec.ts` that asserts base defaults/parsing; the existing
   develop-story specs that introspect the composed schema (`develop-story-workflow.spec.ts`,
   `approval-gates.spec.ts`, the lite-mode specs) pass **with their assertions unedited**.

**Integration Verification:**

- **IV1:** All 56 specs + 12 harnesses pass unchanged; `developStoryWorkflow` runs end-to-end in its
  harness with identical state transitions.
- **IV2:** A run suspended under the pre-extraction schema is still resumable (CR2 — superset check):
  a LibSQL snapshot serialized before the reshape deserializes cleanly against the composed
  `developStoryStateSchema` after it.
- **IV3:** No change to state size/serialization cost beyond the schema reshape; harness timings show
  no regression and `tsc --noEmit` stays clean.

## Tasks / Subtasks

> Detailed implementation guide: [story.14.1.plan.extract-pipeline-state.md](story.14.1.plan.extract-pipeline-state.md)
>
> **Scope reminder:** this is a *move-only* extraction. No field is renamed, retyped, or removed; no
> step logic changes; no import path of the 35 existing consumers changes (they keep importing
> `developStoryStateSchema` / `DevelopStoryState` from `workflows/develop-story/state`, which now
> composes the base). The only new directory is `src/mastra/pipeline/state/`.

- [x] Task 1: Create the `pipeline/state` base schema (AC: 1)
  - [x] Create `src/mastra/pipeline/state/pipeline-state.ts` exporting `pipelineStateSchema`
        (a `z.object({...})` of the work-item-agnostic fields) and `type PipelineState =
        z.infer<typeof pipelineStateSchema>` [Source: docs/architecture/concepts/coding-standards.md#schemas-zod]
  - [x] Define `approvalGateEnum` **locally** in the base module (a private const, exactly as
        `state.ts:10-15` does today) for the base gate fields. It does **not** need exporting — the
        parity spec imports its enum from `approval-gates.ts`, not from the state module, and only
        introspects `developStoryStateSchema.shape.approvalGates`
        [Source: src/mastra/workflows/develop-story/state.ts:10-15; approval-gates.spec.ts:4-6,32; approval-gates.ts:18]
  - [x] Reproduce each base field **verbatim** — same zod type, `.default()`, `.optional()`,
        `.nullable()`, and `.describe()` text as in the current `state.ts` (no edits to field shape)
        [Source: src/mastra/workflows/develop-story/state.ts:20-320]
  - [x] Keep the base module zod-only (no `@mastra/core` import) so it loads under
        `node --experimental-strip-types` [Source: project memory — test-runner-strip-types-constraints]

- [x] Task 2: Re-express develop-story state via `.extend()` (AC: 2)
  - [x] Rewrite `src/mastra/workflows/develop-story/state.ts` as `export const
        developStoryStateSchema = pipelineStateSchema.extend({ ...story-specific fields })`, importing
        the base from `../../pipeline/state/pipeline-state` (with `.ts` extension per strip-types runner)
  - [x] Move only the story-specific fields into the `.extend({...})` block (see Dev Notes partition
        table): `resolvedStoryFile`, `epicId`, `storyId`, `storyDir`, `storyBranch`, `epicBranch`,
        `reviewSkip`, `hasSuccessCriteriaTable`, `acCount`, `mapperContext`,
        `reviewClarificationAnswers`, `qaResumePoint`, `qaStoryGateDraft`, `qaClarificationAnswers`
  - [x] Delete `state.ts`'s now-private `approvalGateEnum` — none of the story-specific extension
        fields reference it (all gate fields move to the base); `state.ts` keeps only the `qaGateSchema`
        import [Source: src/mastra/workflows/develop-story/state.ts:10-15,265-291]
  - [x] Keep `export type DevelopStoryState = z.infer<typeof developStoryStateSchema>` so all 35
        consumers' `type DevelopStoryState` imports resolve unchanged
        [Source: grep — 35 importers of `develop-story/state`]
  - [x] Confirm `qaStoryGateDraft` still sources `qaGateSchema` from
        `../../agents/develop-story/qa-gate-output` (the import path is unchanged — `state.ts` stays
        in place) [Source: src/mastra/workflows/develop-story/state.ts:5]

- [x] Task 3: Verify schema introspection survives the extend (AC: 2, 3; IV1)
  - [x] Confirm `developStoryStateSchema.shape.approvalGates` still resolves after `.extend()` — the
        three-way enum-parity test reads `.shape.approvalGates`
        [Source: src/mastra/workflows/develop-story/approval-gates.spec.ts:34]
  - [x] Confirm `developStoryInputSchema.shape.approvalGates` parity is preserved (the input schema is
        not touched; only verify the assertion still passes)
        [Source: src/mastra/workflows/develop-story/approval-gates.spec.ts:31-39]
  - [x] Confirm the lite-mode default introspection still reads `pipelineMode`/`hasSuccessCriteriaTable`
        correctly from the composed schema
        [Source: src/mastra/workflows/develop-story/steps/detect-lite-mode.spec.ts, lite-mode-check.spec.ts]

- [x] Task 4: Add the co-located base-schema spec (AC: 3)
  - [x] Create `src/mastra/pipeline/state/pipeline-state.spec.ts` asserting base defaults
        (`provisioned`=false, `pipelineMode`='standard', `developIterCount`=0, `qaCycleCount`=0,
        `approvalGates`=[], `approvalLog`=[]) and round-trip of representative base fields
        [Source: src/mastra/workflows/develop-story/develop-story-workflow.spec.ts — existing state assertions]
  - [x] Assert the superset relationship in a spec: `pipelineStateSchema` parses successfully against a
        payload of base-only fields, and `developStoryStateSchema` parses a base+story payload (CR2 /
        IV2 evidence) [Source: epic.14 Story 14.1 IV2]
  - [x] Co-locate as `.spec.ts` next to source (no `__tests__/` dir)
        [Source: docs/architecture/concepts/coding-standards.md; test-co-location convention]

- [x] Task 5: Full-suite + typecheck gate (AC: 3; IV1, IV2, IV3)
  - [x] `npm test` — 667 tests across 21 suites pass, 0 failures, with composed-schema assertions unedited
  - [x] `npx tsc --noEmit` — clean
  - [x] Field-by-field diff confirms composed schema is byte-equivalent (47 fields, none dropped/added);
        pre-reshape base+story snapshot deserializes against the composed schema (IV2, covered by spec)

## Dev Notes

> **Reading guide:** this is the first code extraction of Epic 14. The job is mechanical and
> contained — split one zod object into a base + an `.extend()` — but it sets the pattern for 14.2–14.5.
> The single design judgment is **which fields are work-item-agnostic (base) vs story-specific
> (extension)**; the partition table below is the recommended split. The hard constraints are
> **byte-equivalence** of `developStoryStateSchema` and **additive-only** (CR2).

### Previous Story Insights

- This is the **first code story** in Epic 14. The only prior story (14.6) is doc-only and shares no
  code. [Source: epic.14.pipeline-framework-extraction.md#story-flow]
- The standalone tasks that preceded the epic (Task 2 workspace file-edit tools, Task 3 QA bug-report
  artifacts) are **Done** but touch `workspace/`/`tools/`/QA-loop — not the state schema. No carry-forward
  field is owed to this story. [Source: git log — `f82cbd9`, `ce8d540`]
- The state schema has grown **additively across Stories 10.1, 10.2, 10.3, 10.4, 10.5, 11.3, 12.1, 13.7,
  13.8 and Task 2 (F1)** — every addition tagged with its originating story and never renamed/removed.
  This story preserves that invariant: the reshape moves fields between modules, it does not alter any
  field. [Source: src/mastra/workflows/develop-story/state.ts:54-319]

### Data Models — the state schema being reshaped

The durable state currently lives entirely in `src/mastra/workflows/develop-story/state.ts`
(lines 20–320), passed to `createWorkflow({ stateSchema: developStoryStateSchema })` and declared on
every `createStep({ stateSchema: developStoryStateSchema })`.
[Source: src/mastra/workflows/develop-story/develop-story-workflow.ts:5; state.ts:20]

**Recommended field partition** (the one design judgment of this story — refine ambiguous rows during
implementation, but keep the byte-equivalence + additive-only constraints intact):

| Field | Current location (state.ts) | Base (`pipelineStateSchema`) | Story extension | Rationale |
|-------|------------------------------|:----------------------------:|:---------------:|-----------|
| `repoUrl`, `repoHost`, `repoOwner`, `repoName`, `baseBranch`, `credentialsRef` | 21–31 | ✅ | | Workspace handles — any work item clones a repo |
| `workingDir`, `provisioned`, `sandboxId` | 32–37 | ✅ | | Workspace/sandbox lifecycle (Phase -1) |
| `startedAt` | 247–249 | ✅ | | Run-timing, work-item-agnostic |
| `terminalReason` | 46–53 | ✅ | | Terminal/paused reason — engine lifecycle (ADR 0001 inv 1) |
| `pipelineMode`, `currentStage`, `provisioned` | 67–77 | ✅ | | Pipeline-progress fields |
| `developIterCount`, `lastCompleted`, `lastCommitHash`, `developStatus`, `developHalted`, `reportPath`, `lastFilesModified` | 89–139 | ✅ | | Bounded develop-loop counters/snapshots — generic loop machinery |
| `qaCycleCount`, `qaHalted`, `lastQaGate` | 143–164 | ✅ | | Bounded QA-loop counters — generic loop machinery |
| `prUrl` | 165–172 | ✅ | | PR handle — tracker-adjacent, work-item-agnostic |
| `recommendedStage`, `deltasSincePause`, `resumeChoice` | 202–225 | ✅ | | Resume/re-materialization signals — generic |
| `approvalGates`, `suspendedFor`, `pendingApproval`, `approvalLog` | 265–291 | ✅ | | Gate state (Epic 13) — generic supervised-execution |
| `tracker`, `trackerIssue` | 254–261 | ✅ | | Tracker handles (type + issue id) — generic |
| `resolvedStoryFile`, `epicId`, `storyId`, `storyDir` | 57–62, 242–245 | | ✅ | Story-identity / artifact resolution (descriptor `artifactNaming` parameterizes this in 14.4) |
| `storyBranch`, `epicBranch` | 38–45, 63–66 | | ✅ | Story-named branches (descriptor `branchStrategy` parameterizes this in 14.4) |
| `reviewSkip` | 79–85 | | ✅ | FR5 review-skip derived from story status+report — story-shaped |
| `hasSuccessCriteriaTable`, `acCount` | 176–190 | | ✅ | Acceptance-Criteria traceability — story artifact shape |
| `mapperContext` | 191–197 | | ✅ | Traceability-mapper output — story AC coverage |
| `reviewClarificationAnswers`, `qaResumePoint`, `qaStoryGateDraft`, `qaClarificationAnswers` | 232–235, 298–319 | | ✅ | Story review/QA clarification gate payloads |

> **Judgment-call rows** (defensible either way; the recommendation favours the epic AC wording
> "work-item-agnostic = base"): `prUrl`, the loop-snapshot companions (`lastCompleted`,
> `lastCommitHash`, `lastFilesModified`), and the clarification-answer fields. If a row's home is
> unclear, prefer **base** when the field is structurally identical for a future task pipeline, and
> **extension** when its semantics are tied to story artifacts (story file, AC table, review/QA
> reports). The factory work (14.4) and agent parameterization (14.5) consume this split — keep
> story-flavoured naming in the extension. [Source: epic.14 Story 14.1 AC; epic.14 Story 14.4 descriptor shape]

`approvalGateEnum` (state.ts:10-15) is a **private, non-exported** const in `state.ts` today, used
only by the base gate fields (`approvalGates`, `pendingApproval`, `approvalLog`). Since those fields
move to the base, the enum is **defined locally in the base module** (private const, same pattern) and
`state.ts`'s copy is deleted. Do **not** export it: the canonical exported enum already lives in
`approval-gates.ts:18`, which is what the parity spec imports — the spec separately introspects
`developStoryStateSchema.shape.approvalGates` (which now resolves through the `.extend()` to the base
field). [Source: src/mastra/workflows/develop-story/state.ts:10-15; approval-gates.ts:18; approval-gates.spec.ts:4-6,32]

### File Locations

- **NEW** base schema: `src/mastra/pipeline/state/pipeline-state.ts` (exports `pipelineStateSchema`,
  `type PipelineState` — `approvalGateEnum` is a **private const**, not exported)
- **NEW** base spec: `src/mastra/pipeline/state/pipeline-state.spec.ts`
- **MODIFIED** (in place — do not move): `src/mastra/workflows/develop-story/state.ts` → now
  `pipelineStateSchema.extend({...})`
- **UNCHANGED** import sites: the 35 files importing `developStoryStateSchema` / `DevelopStoryState`
  from `develop-story/state` keep their imports — `state.ts` stays where it is.
  [Source: grep — 35 importers; coding-standards.md#modules-imports — no extensions on relative imports]
- Naming: lower-`kebab-case`, exported symbols `camelCase`, no file extensions on relative imports.
  [Source: docs/architecture/concepts/coding-standards.md#naming]

> **Project-structure note:** `src/mastra/pipeline/` does not exist yet — this story creates it.
> The source tree currently documents `agents/`, `tools/`, `scorers/`, `workflows/` (planned) and the
> as-built `workflows/develop-story/`, `workspace/develop-story/`, `tools/develop-story/`. Adding
> `pipeline/` is additive and consistent with the source-tree "where things go" convention.
> [Source: docs/architecture/concepts/source-tree.md]

### Testing Requirements

- **Runner:** `npm test` = `node --experimental-strip-types --test "src/**/*.spec.ts"`. The base
  module **must** stay zod-only (no `@mastra/core`) so the strip-types runner can load it — `state.ts`
  already obeys this (its only non-zod import, `qaGateSchema`, is itself zod-only).
  [Source: package.json scripts; project memory — test-runner-strip-types-constraints; qa-gate-output.ts:1-11]
- **Co-location:** new spec is `pipeline-state.spec.ts` beside the source, not in a `__tests__/` dir.
  [Source: test-co-location convention]
- **Unedited assertions are the drift-proof:** the existing specs that introspect the composed schema
  (`develop-story-workflow.spec.ts`, `approval-gates.spec.ts`, `detect-lite-mode.spec.ts`,
  `lite-mode-check.spec.ts`) must pass **without editing a single assertion** — a relocated-but-rewritten
  test could hide drift, so do not touch their expectations. [Source: epic.14 Risk Mitigation]
- **Typecheck:** `npx tsc --noEmit` clean after the reshape (NFR2).

### Manual Testing Steps

> **No running app / UI.** This story touches only the durable state schema and its co-located specs.
> "Manual testing" is the suite + typecheck + a resume-snapshot superset check.

**Prerequisites:**

- Clean working tree; `node >= 22.13`; deps installed.

**Verification Steps:**

- **AC1:** Open `src/mastra/pipeline/state/pipeline-state.ts` → confirm `pipelineStateSchema` exists
  and contains the work-item-agnostic fields listed in the partition table → confirm it imports only
  `zod`.
- **AC2:** Open `src/mastra/workflows/develop-story/state.ts` → confirm it is
  `pipelineStateSchema.extend({...})`, the `.extend` block holds only the story-specific fields, and
  `DevelopStoryState` is still exported. Diff the inferred type surface against the pre-extraction one
  (e.g. transient `type _Check = DevelopStoryState` with a known field) → expect no field missing.
- **AC3 / IV1:** `npm test` → expect all specs + harnesses green with no assertion edits. `npx tsc
  --noEmit` → expect clean.
- **IV2 (CR2 superset):** Take a state object shaped like a pre-reshape suspended run (base + story
  fields) → `developStoryStateSchema.parse(snapshot)` → expect success (no field rejected, defaults
  intact).
- **IV3:** Re-run the develop-story end-to-end harness → expect identical state transitions and no
  timing regression.

**Edge Cases / Key Risks:**

- **`.shape` introspection after `.extend()`** — `approval-gates.spec.ts:34` reads
  `developStoryStateSchema.shape.approvalGates`; zod v4 `.extend()` must keep inherited fields on
  `.shape`. Verify this test passes; if `.shape` access regresses, the enum-parity assertion is the
  canary.
- **Default/`.describe()` drift** — copying fields by hand risks dropping a `.default()` or altering
  describe text. Move text verbatim; the suite + a field-by-field diff guard against it.
- **Accidental field home** — putting a story field (e.g. `resolvedStoryFile`) in the base, or a base
  field in the extension, still type-checks and still passes specs (the composed schema is identical
  either way). It only matters for 14.4's reuse — follow the partition table so the factory inherits a
  clean base.

### Rollback Plan

- **What to revert:** a single move-only PR — the new `src/mastra/pipeline/state/` directory and the
  `state.ts` reshape.
- **Revert steps:** revert the PR. `developStoryStateSchema` returns to its self-contained form; the 35
  importers are unaffected (their import path never changed); durable state is unchanged on the wire
  (the composed schema is byte-equivalent), so no suspended run is stranded by the revert.
- **Impact of rollback:** none at runtime — the schema shape is identical before and after; only the
  module layout differs.
- **Rollback complexity:** Simple (revert one PR; no migration, no data mutation — CR2 holds in both
  directions).

### Technical Constraints

- **Byte-equivalent state (NFR4 / CR2):** the composed `developStoryStateSchema` must be
  field-for-field identical to the pre-extraction schema — same fields, types, defaults, optionality,
  nullability, describe text. The durable LibSQL serialization must be unchanged; a pre-reshape
  snapshot must deserialize cleanly (additive-only superset). [Source: epic.14 §Compatibility Requirements CR2; §Definition of Done]
- **ADR 0001 invariants restated:** the engine owns lifecycle/step position via the typed
  `stateSchema` (inv 1) — keep `terminalReason` and the pipeline-progress fields in the base where the
  engine reasons over them; do **not** introduce any numeric `currentStep` counter (the as-built uses
  `currentStage` string + `recommendedStage` ordinal). [Source: adr.0001…md#decision; state.ts:71-77]
- **No re-export shim, no import churn:** because `state.ts` stays in place and re-exports the composed
  schema, no consumer import changes — keeping the blast radius to two files + one new spec.
  [Source: epic.14 §Risk Mitigation — one subsystem per story, bounded blast radius]
- **`tsc --noEmit` clean + additive `index.ts` (NFR2/NFR5):** no workflow registration change — this
  story adds no workflow and does not touch `src/mastra/index.ts`. [Source: epic.14 §Definition of Done]

## Dev Agent Record

### Implementation Notes

**Implementation Summary**: Split the 351-line `developStoryStateSchema` into a new work-item-agnostic
base `pipelineStateSchema` (`src/mastra/pipeline/state/pipeline-state.ts`, 33 fields) and re-expressed
`state.ts` as `pipelineStateSchema.extend({...14 story-specific fields...})`. Move-only; the composed
schema is field-for-field byte-equivalent (47 fields, none dropped/renamed/retyped). `state.ts` stays
in place so all consumers' imports are unchanged.

**Start Date**: 2026-06-14
**Completion Date**: 2026-06-14

**Implementation Approach**:
- **Base/extension partition** followed the Dev Notes recommended partition table exactly — **no
  deviation**. Base = the 33 work-item-agnostic fields (repo/workspace handles, pipeline-progress,
  develop/QA loop counters, `prUrl`, resume signals, `startedAt`, tracker handles, all four approval/
  gate fields). Extension = the 14 story-specific fields (`resolvedStoryFile`, `epicId`, `storyId`,
  `epicBranch`, `storyBranch`, `reviewSkip`, `hasSuccessCriteriaTable`, `acCount`, `mapperContext`,
  `reviewClarificationAnswers`, `storyDir`, `qaResumePoint`, `qaStoryGateDraft`, `qaClarificationAnswers`).
  The judgment-call rows (`prUrl`, loop-snapshot companions, clarification answers) were resolved per
  the table's guidance: `prUrl` + loop snapshots → base (structurally identical for a future task
  pipeline); clarification-answer payloads → extension (tied to story review/QA artifacts).
- **`approvalGateEnum`**: moved into the base module as a private (non-exported) const alongside the
  gate fields it serves; the old copy in `state.ts` was deleted. The canonical exported enum still
  lives in `approval-gates.ts` (unchanged) — the parity spec imports from there and introspects
  `developStoryStateSchema.shape.approvalGates`, which resolves through `.extend()` to the base field.
- **Verbatim copy**: every base field's zod type, `.default()`, `.optional()`, `.nullable()`, and
  `.describe()` text was copied byte-for-byte from the pre-extraction `state.ts`. Section comments were
  reorganized for the two-module layout but no field shape changed.
- **Import style**: used `.ts` extensions on the new relative imports (`state.ts` → base, base spec →
  both modules) to match the existing codebase convention required by the `--experimental-strip-types`
  test runner. The plan file's no-extension snippets were intentionally overridden — they would break
  the runner. [project memory — test-runner-strip-types-constraints]

**Testing Results**: `npm test` → 667 tests / 21 suites, **0 failures**. `npx tsc --noEmit` → clean.
`biome lint` on the 3 changed files → clean. Field-by-field diff: composed schema = 47 fields,
**0 dropped, 0 added** vs the pre-extraction field set. New `pipeline-state.spec.ts` covers base
defaults, representative round-trip, and the CR2/IV2 additive-superset + `.shape.approvalGates`
enum-parity canary. The three composed-schema specs (`develop-story-workflow.spec.ts`,
`approval-gates.spec.ts`, lite-mode specs) pass with assertions **unedited**.

**Deferred Work**: none — all 5 tasks complete.

**Notes**: Base field count is 33 (the original interleaved `storyBranch` between sandboxId and
terminalReason; it correctly lands in the extension, leaving 33 base fields, not 32). 14.4's
`WorkItemDescriptor` factory consumes this base — the partition was kept clean for that reuse.

### Completion Checklist

- [x] All tasks completed
- [x] `npm test` green (667 tests / 21 suites, 0 failures, assertions unedited)
- [x] `npx tsc --noEmit` clean
- [x] Pre-reshape snapshot deserializes against composed schema (CR2/IV2)
- [x] `developStoryStateSchema.shape.approvalGates` accessible after `.extend()` (enum-parity canary)
- [x] No field dropped / retyped / renamed in the composed schema

### Debug Log

No blockers. One deviation from the plan file: it showed no-extension relative imports
(`../../pipeline/state/pipeline-state`), but the codebase + `--experimental-strip-types` test runner
require `.ts` extensions on relative imports; used `.ts` to match the existing convention (verified
against `state.ts:5` which imports `qa-gate-output.ts` with the extension).

### File List

**Added:**
- `src/mastra/pipeline/state/pipeline-state.ts` — base `pipelineStateSchema` + `type PipelineState` (33 work-item-agnostic fields; private `approvalGateEnum`)
- `src/mastra/pipeline/state/pipeline-state.spec.ts` — co-located base spec (defaults, round-trip, CR2/IV2 superset, enum-parity canary)

**Modified:**
- `src/mastra/workflows/develop-story/state.ts` — re-expressed as `pipelineStateSchema.extend({...14 story fields...})`; deleted the private `approvalGateEnum`; added base import

---

## QA Handoff

**Completed**: [Date]
**Developer**: [Name]
**Branch**: [branch-name]
**PR**: [PR link]

### Summary of Changes

[Developer: describe the base/extension partition you landed on, especially any judgment-call rows you
moved differently from the recommended table, and confirm the byte-equivalence + additive-only
constraints held.]

### Testing Instructions for QA

[Developer: step-by-step to re-run `npm test`, `npx tsc --noEmit`, the develop-story harness, and the
pre-reshape snapshot deserialization check — see Manual Testing Steps.]

### Areas Requiring Special Attention

[Developer: the `.shape.approvalGates` introspection after `.extend()` (enum-parity canary), the
field-by-field verbatim copy of defaults/describe text, and the resume superset check (CR2/IV2).]

### Known Limitations

[Developer: note any judgment-call field whose base/extension home should be revisited when 14.4
defines the WorkItemDescriptor.]

### QA Prerequisites Checklist

- [x] AC1–AC3 + IV1–IV3 verified
- [x] All specs + harnesses pass with assertions unedited (667 tests / 21 suites, 0 failures — note: suite count has grown well beyond the "56 specs + 12 harnesses" baseline in the original story text)
- [x] `npx tsc --noEmit` clean
- [x] No import path changed for the 35 existing state consumers (state.ts stays in place)
- [x] Pre-reshape state snapshot deserializes against the composed schema (CR2)
- [x] No `src/mastra/index.ts` registration change (additive — NFR5)
- [x] No console.log / debugging code left in
- [x] CI/CD pipeline passing (local gates green; PR #176 open)

## QA Report

## QA Testing Results

**QA Status**: ✅ PASS
**QA Engineer**: QA Engineer
**Testing Date**: 2026-06-14
**Quality Score**: 100/100
**Gate Decision**: PASS

### QA Report

- **Full Report**: [story.14.1.qa.1.extract-pipeline-state.md](./story.14.1.qa.1.extract-pipeline-state.md)
- **Gate File**: [story.14.1.gate.1.extract-pipeline-state.yml](./story.14.1.gate.1.extract-pipeline-state.yml)

### Test Coverage Summary

- **Acceptance Criteria Tested**: 3/3 (+ IV1–IV3, all covered)
- **Tests Executed**: 667 (21 suites, 0 failures)
- **Critical Issues**: 0
- **NFR Status**: Security: PASS, Performance: PASS, Reliability: PASS, Maintainability: PASS

### Key Findings

No issues identified. Move-only extraction with byte-equivalent composed schema (47 fields, 0 dropped/added); all AC/IV criteria fully traced; full suite + tsc + lint green; `src/mastra/index.ts` untouched.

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
| 2026-06-13 | 1.0 | Initial draft created by Scrum Master — first code story of Epic 14: extract base `pipelineStateSchema` + `.extend()` pattern (move-only, byte-equivalent). Effort 4h, risk medium. | SM Agent |
| 2026-06-14 | 1.1 | Review passed — applied 3 fixes: (1) corrected `approvalGateEnum` exports list to private, (2) fixed heading to bracket form, (3) added Dev Agent Record section. Status promoted to Ready for Development. | Review-Story |
| 2026-06-14 | 1.2 | Implemented — created base `pipelineStateSchema` (33 fields) + `.extend()` reshape of `state.ts` (14 story fields); added co-located base spec. Move-only, byte-equivalent (47 fields, 0 dropped/added). 667 tests pass, tsc clean, lint clean. Status → Ready for Review. | Develop |
