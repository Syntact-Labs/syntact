---
epic: epic.12.workflow-foundation-and-state-model
epic_number: 12
story_number: 3
title: "Lite-mode detection tool"
status: "accepted"
priority: "Medium"
prd_source: "docs/prd/development/prd.develop-story-workflow/prd.develop-story-workflow.md (relative Story 1.3)"
story_type: "foundation / detection-tool completion"
risk_level: "low"
estimated_effort_hours: 4
created: 2026-06-11
updated: 2026-06-11
completed_date: 2026-06-11
pr_number: 130
dependencies: ["12.1", "12.5", "10.5"]
github_issue: 126
---

# Story 12.3: Lite-mode detection tool

| Field | Value |
|-------|-------|
| GitHub Issue | [#126](https://github.com/Gamaroff/syntact/issues/126) |
| Parent Epic | [#48](https://github.com/Gamaroff/syntact/issues/48) |

> **Completion story, not greenfield.** The lite-mode step is already wired into the spine
> (`develop-story-workflow.ts:104` → `detectLiteModeStep`, Phase 0, immediately after
> `resolveStoryStep`) and a **stub decision helper** exists (`steps/detect-lite-mode.ts` —
> `decideLiteMode(approvalGates)` returns `lite` ⟺ *no approval gates are configured*, which is **not**
> the FR3 rule). Story 10.5 already shipped the **R3-24 / FR17 signal** the step emits
> (`hasSuccessCriteriaTable` / `acCount`, parsed from the resolved story's Acceptance-Criteria section)
> and the downstream gate predicate (`shouldRunTraceabilityMapper`). **This story's remaining work is to
> replace the stub `decideLiteMode` with the deterministic FR3 three-condition rule** — `risk_level`
> low/absent **AND** `< 3` Tasks **AND** single-module scope — derived from the resolved story file, while
> leaving the Story-10.5 signal emission and the non-blocking `{ ok: true }` contract intact. No step
> graph is re-shaped; the change is confined to the decision helper, a small set of pure story-doc
> parsers, the wrapper step's `execute`, and a new co-located spec.
> [Source: epic §"Implementation-state reconciliation (2026-06-11, review #2)";
> src/mastra/workflows/develop-story/steps/detect-lite-mode.ts:12-19; prd §FR3 line 218]

## Status

Accepted

**Review**: ✅ All review recommendations from `story.12.3.review.1.lite-mode-detection.md` implemented 2026-06-11

## Definition of Done - PASSED ✅

**Status:** ACCEPTED

### QA Report Summary

**QA Report**: `story.12.3.qa.1.lite-mode-detection.md`
**Gate File**: `story.12.3.gate.1.lite-mode-detection.yml`
**Gate Status**: ✅ PASS
**Quality Score**: 100/100

All Definition of Done criteria have been verified:

- ✅ **Acceptance Criteria:** 6/6 met + IV1–IV3 (full test traceability)
- ✅ **Unit Tests:** 51 specs pass (39 new `detect-lite-mode.spec.ts` + 5 FR17 `lite-mode-check.spec.ts` + 7 workflow); `tsc --noEmit` clean
- ✅ **PR Review:** PR #130 → epic branch `feature/epic.12.workflow-foundation-and-state-model`
- ✅ **Documentation:** Story Change Log + Dev Agent Record complete (CHANGELOG N/A — internal workflow step)
- ✅ **Security Review:** PASS — pure read-only logic; no secrets/network/auth/crypto
- ✅ **Compliance Review:** N/A — headless internal step, no PII/UI/PCI surface
- ✅ **Maintainability:** PASS — isolated pure modules, named exports, ESM, no `any`/`@ts-ignore`/`console`

**Story marked as ACCEPTED on:** 2026-06-11

**Detailed Verification Log:** See `story.12.3.dod.1.lite-mode-detection.md` for complete verification evidence.

## Story

**As a** workflow author,
**I want** a deterministic tool that classifies a run as `lite` or `standard`,
**so that** downstream stages can route low-risk stories through the lighter path.

**Context:** lite mode trades **QA depth** for speed on low-risk work — in lite mode the QA stage uses
direct tools only (skips the parallel-agent fan-out) and the traceability mapper is skipped; **every
Step-7 finalise/commit side-effect still runs in full** (lite never trades away the audit trail or
tracker visibility). The classification is a **deterministic tool**, not an agent decision (PRD: "story-ref
resolution (Story 12.2) and lite-mode + always-load detection (Story 12.3) are deterministic **tools**…
*not* part of the seven-agent analysis roster"). It runs at **Phase 0**, immediately after resolve, so it
reads `state.resolvedStoryFile` (already an absolute clone-rooted path) and writes `state.pipelineMode`
before any stage routes on it.
[Source: prd §FR3 line 218; prd line 361; references/develop-pipeline-lite-mode.md]

## Acceptance Criteria

1. **Given** a resolved story file carrying a `risk_level` frontmatter field, a `## Tasks / Subtasks`
   section, and a Dev-Notes file-location set, **when** the detect-lite-mode tool runs, **then** it
   derives the three FR3 conditions from the story doc — (a) `risk_level` is `low` or absent, (b) the
   story defines **fewer than 3** top-level Tasks, (c) the story touches a **single module** (single app
   or lib) — and sets `state.pipelineMode = 'lite'` **only when all three hold**
   [Source: prd §FR3 line 218; references/develop-pipeline-lite-mode.md §Trigger Conditions].
2. **And** it sets `state.pipelineMode = 'standard'` (the default) when **any** condition fails — including
   the explicit boundary case where **exactly two of the three** conditions hold (two-of-three resolves to
   `standard`, never `lite`) [Source: prd §FR3 line 218 "If any condition fails, the mode is `standard`";
   epic §Story 12.3 Integration Verification].
3. **And** every condition is derived **deterministically** from the resolved story file with **no agent
   reasoning**: `risk_level` from frontmatter (reusing the established injectable-`FileReader`
   frontmatter-read pattern), Task count = number of **top-level** `- [ ] Task …` checkboxes under the
   `## Tasks / Subtasks` heading (subtasks excluded), and single-module scope = the distinct **module
   roots** referenced by the Dev-Notes **File Locations** paths resolving to **exactly one**
   [Source: references/develop-pipeline-step-0-resolve-and-prepare.md:152-155;
   docs/architecture/concepts/source-tree.md §"Top-level layout"; create-story effort-rubric §Signals
   ("count distinct file paths mentioned")].
4. **And** the stub rule `decideLiteMode(approvalGates)` (Story 10.1 — `lite` ⟺ no approval gates) is
   **replaced** by the FR3 three-condition rule; the `approvalGates` run-input no longer determines
   `pipelineMode` [Source: src/mastra/workflows/develop-story/steps/detect-lite-mode.ts:12-19].
5. **And** the step continues to emit the stored **`hasSuccessCriteriaTable` / `acCount`** signals
   (Story 10.5, R3-24) **unchanged** — parsed from the resolved story's `## Acceptance Criteria` section
   and consumed by the FR17 traceability-mapper gate (`shouldRunTraceabilityMapper`); this story is a
   **regression guard** for that signal, not a change to it
   [Source: detect-lite-mode-step.ts:39-55; steps/lite-mode-check.ts; prd §FR17 line 233].
6. **And** lite-mode detection is **non-blocking by construction** — the step always returns
   `{ ok: true }` and **never HALTs** (a story that fails all three conditions is `standard`, not an
   error) [Source: detect-lite-mode-step.ts:19,59].

**Integration Verification:**

- **IV1** — a **lite fixture** (`risk_level` low/absent **AND** `< 3` Tasks **AND** single-module
  File-Locations) resolves to `lite`; a **standard fixture** (any one condition failing) resolves to
  `standard`; a **two-of-three fixture** (e.g. low risk + 2 Tasks but File Locations spanning two module
  roots) resolves to `standard` [Source: epic §Story 12.3 Integration Verification].
- **IV2** — `node --experimental-strip-types --test "src/**/detect-lite-mode.spec.ts"` passes (the pure
  helper + injected parsers load without `@mastra/core`); `npx tsc --noEmit` is clean across the
  `develop-story` tree; the existing `weatherAgent` composition loads/runs unchanged (CR1 / NFR5)
  [Source: project memory — test-runner-strip-types-constraints; epic §Epic-wide IV].
- **IV3** — the Story-10.5 `hasSuccessCriteriaTable` / `acCount` emission and the
  `shouldRunTraceabilityMapper` gate behaviour are **unchanged** (a `> 2`-AC standard fixture still
  yields `hasSuccessCriteriaTable=true`, `acCount>2`; the FR17 gate still returns true only for
  `standard` + `>2` ACs) [Source: lite-mode-check.spec.ts; detect-lite-mode-step.ts:39-55].

**Rollback:** revert the changes to `steps/detect-lite-mode.ts` and `steps/detect-lite-mode-step.ts` and
delete the new `steps/detect-lite-mode.spec.ts` (and the parser helper file, if added). Reverting
restores the prior approval-gates stub — the pipeline still classifies (defaulting most runs to `lite`
when no gates are set) and the Story-10.5 signal is untouched. No graph re-shape, no `index.ts` line, no
store/migration touched. **Complexity: Simple.**

## Tasks / Subtasks

> Detailed implementation guide: [story.12.3.plan.lite-mode-detection.md](story.12.3.plan.lite-mode-detection.md)

- [x] **Task 1: Replace the stub `decideLiteMode` with the FR3 three-condition rule (AC: 1, 2, 4)**
  - [x] Re-shape `decideLiteMode` in `steps/detect-lite-mode.ts` to take a typed inputs object —
        `{ riskLevel?: string; taskCount: number; moduleCount: number }` — and return `'lite'` **only**
        when `(riskLevel undefined || riskLevel.toLowerCase() === 'low') && taskCount < 3 && moduleCount === 1`,
        else `'standard'` [Source: prd §FR3 line 218; references/develop-pipeline-lite-mode.md:13-15]
  - [x] Keep the helper pure and `@mastra/core`-free (no fs, no imports) so it stays strip-types-loadable
        [Source: detect-lite-mode.ts:1-8; project memory — test-runner-strip-types-constraints]
  - [x] Unit-test the full truth table in `detect-lite-mode.spec.ts`, including **every two-of-three
        combination → `standard`** and `risk_level` casing/absence variants (`low`/`Low`/absent → pass;
        `medium`/`high` → fail) (AC2)

- [x] **Task 2: Add deterministic, strip-types-safe story-doc parsers for the three conditions (AC: 3)**
  - [x] Add a small pure module (e.g. `steps/lite-mode-inputs.ts`) exporting `parseLiteModeInputs(content, { … })`
        that derives `riskLevel`, `taskCount`, and `moduleCount` from the raw story markdown; inject a
        `FileReader` (mirror `story-status.ts`'s `FileReader`/`defaultFileReader`) so the wrapper supplies
        `node:fs` and specs pass synthetic content [Source: src/mastra/tools/develop-story/story-status.ts:10-13,61-68;
        project memory — test-runner-strip-types-constraints]
  - [x] **`riskLevel`**: read the `risk_level:` frontmatter field (quoted or unquoted), lowercased; absent → `undefined`
        [Source: story-status.ts §frontmatter parse; references/develop-pipeline-step-0-resolve-and-prepare.md:153]
  - [x] **`taskCount`**: count **top-level** `- [ ] Task …`/`- [x] Task …` checkboxes under the
        `## Tasks / Subtasks` heading (match leading-`-` items only — exclude indented subtasks); slice the
        section at the next `## ` heading (same section-slicing idiom as the existing AC parser)
        [Source: detect-lite-mode-step.ts:45-52; references/develop-pipeline-step-0-resolve-and-prepare.md:154]
  - [x] **`moduleCount`**: extract source file paths from the Dev-Notes **File Locations** subsection,
        map each to its **module root** via a pure `moduleRoot(path)` (recognized prefixes in priority
        order: `apps/<name>` | `packages/<name>` | `libs/<name>` → 2-segment prefix; else the **3-segment**
        `src/<area>/<sub>` prefix — so `src/mastra/workflows` and `src/mastra/tools` are **distinct** roots —
        falling back to a 2-segment `src/<area>` only for shorter paths), and return the count of
        **distinct** roots; no File-Locations paths → treat as `1` (single, in-scope) [Source: docs/architecture/concepts/source-tree.md
        §"Where things go"; references/develop-pipeline-step-0-resolve-and-prepare.md:155; create-story effort-rubric §Signals]
  - [x] Unit-test each parser independently: risk casing/absence, top-level-vs-subtask Task counting,
        single-vs-multi module-root derivation, and the no-paths default

- [x] **Task 3: Wire the parsers + new rule into `detectLiteModeStep` (AC: 1, 4, 5, 6)**
  - [x] In `detect-lite-mode-step.ts`, read `state.resolvedStoryFile` (already absolute — do **not**
        re-join `repoRoot()`; same note as the existing AC-count read), `fs.readFileSync` it once, call
        `parseLiteModeInputs(content)`, then `decideLiteMode(inputs)` [Source: detect-lite-mode-step.ts:36-44]
  - [x] Replace the `getInitData<{ approvalGates }>()` → `decideLiteMode(input?.approvalGates)` call
        (lines 33-34) with the story-derived inputs; remove the now-unused `approvalGates` read if nothing
        else consumes it [Source: detect-lite-mode-step.ts:32-34]
  - [x] **Leave the Story-10.5 block untouched** — the `## Acceptance Criteria` parse that sets
        `hasSuccessCriteriaTable` / `acCount` (lines 43-55) and the `setState({ …, hasSuccessCriteriaTable,
        acCount, … })` write stay exactly as-is; reuse the single `content` read for both
        [Source: detect-lite-mode-step.ts:43-58]
  - [x] Keep the step **non-blocking** — `setState({ ...state, pipelineMode, …, currentStage: 'detect-lite-mode' })`
        then `return { ok: true as const, … }`; never `bail`/HALT (AC6) [Source: detect-lite-mode-step.ts:57-60]
  - [x] Guard the missing/unreadable `resolvedStoryFile` case (mirrors the existing `fs.existsSync` guard):
        absent/unreadable file → default `pipelineMode = 'standard'` (**fail-safe**: an undiagnosable story
        gets full QA depth, never the lighter path). Do **not** run the parsers on a missing file. **Document**
        this so it is a deliberate fail-safe default, not an accident [Source: review #1 Q2; detect-lite-mode-step.ts:43]

- [x] **Task 4: Preserve the FR17 traceability-mapper signal + gate (regression) (AC: 5; IV3)**
  - [x] Confirm `detectLiteModeOutputSchema` still carries `hasSuccessCriteriaTable` / `acCount` and the
        step still returns them; do not narrow the output contract [Source: detect-lite-mode-step.ts:7-13]
  - [x] Run the existing `lite-mode-check.spec.ts` unchanged to prove `shouldRunTraceabilityMapper` still
        gates on `standard` + `hasSuccessCriteriaTable` + `acCount > 2` [Source: steps/lite-mode-check.spec.ts]

- [x] **Task 5: Verify strip-types, type-check, and fixtures (AC: all; IV1-IV3)**
  - [x] `node --experimental-strip-types --test "src/**/detect-lite-mode.spec.ts"` passes — the pure
        helper + parsers load without `@mastra/core` (the `createStep` wrapper stays spec-free)
        [Source: project memory — test-runner-strip-types-constraints; detect-lite-mode.ts:1-8]
  - [x] `npx tsc --noEmit` is clean across `develop-story`; `detectLiteModeStep`'s object output still
        satisfies `.then(…)` in the spine (no graph re-shape) [Source: develop-story-workflow.ts:104,111-112]
  - [x] Confirm **no `.spec.ts` imports `@mastra/core`** — all decision logic is tested via the pure
        `detect-lite-mode.ts` + parser module; the wrapper step (which imports `@mastra/core/workflows`)
        has no spec [Source: detect-lite-mode-step.ts:1; detect-lite-mode.ts:4-6]

## Dev Notes

### Previous Story Insights

- **Story 10.1** committed the `detectLiteModeStep` wrapper and the **stub** `decideLiteMode(approvalGates)`
  helper, and wired the step into the spine at Phase 0 (`develop-story-workflow.ts:104`). The stub's own
  comment names **Epic 12.3** as the owner of the full AC-count / single-module rule
  [Source: detect-lite-mode.ts:12-15; detect-lite-mode-step.ts:16-24].
- **Story 10.5** extended the same wrapper step to parse the resolved story's `## Acceptance Criteria`
  section and emit `hasSuccessCriteriaTable` / `acCount` (R3-24), and added `shouldRunTraceabilityMapper`
  (`lite-mode-check.ts`) — the FR17 gate. **This story must preserve that emission verbatim**; it shares
  the single `fs.readFileSync(resolvedStoryFile)` the step already does [Source: detect-lite-mode-step.ts:21-24,43-58].
- **Story 12.1** (skeleton + state schema) owns `developStoryStateSchema`; `pipelineMode`,
  `hasSuccessCriteriaTable`, and `acCount` already exist on it — this story writes them, it does **not**
  add schema fields [Source: state.ts:63-66,160-174].
- **Story 12.2** (Phase-0 resolve) sets `state.resolvedStoryFile` to an **absolute clone-rooted** path; by
  the time lite-mode runs (the very next step) that field is populated and absolute — read it directly, do
  **not** re-root via `repoRoot()` [Source: detect-lite-mode-step.ts:36-39; develop-story-workflow.ts:103-104].
- **Story 10.2/10.3** built `story-status.ts`'s injectable `FileReader`/`defaultFileReader` pattern — the
  template this story's parsers follow to stay strip-types-loadable [Source: story-status.ts:10-13,61-68].

### Data Models

This story writes to the existing `developStoryStateSchema` (**no schema change** — 12.1 owns the schema):

- **`pipelineMode`** — `z.enum(['lite','standard']).default('standard')`; written by this step from the
  FR3 rule [Source: state.ts:63-66].
- **`hasSuccessCriteriaTable`** — `z.boolean().default(false)`; **unchanged** Story-10.5 emission (R3-24)
  [Source: state.ts:160-166].
- **`acCount`** — `z.number().int().default(0)`; **unchanged** Story-10.5 emission [Source: state.ts:167-174].
- **`currentStage`** — `z.string().optional()`; set to `'detect-lite-mode'` [Source: state.ts:70-73].

Pure return/IO contracts:

- **`PipelineMode`** = `'lite' | 'standard'` (exported from `detect-lite-mode.ts`) [Source: detect-lite-mode.ts:10].
- **`LiteModeInputs`** (new) = `{ riskLevel?: string; taskCount: number; moduleCount: number }` — the
  object `decideLiteMode` now takes (replacing the `approvalGates` array).
- **`FileReader`** = `(file: string) => string` with `defaultFileReader` = `readFileSync(file,'utf8')` —
  reused/mirrored from `story-status.ts` for the parser module [Source: story-status.ts:10-13].

### API Specifications

No REST/HTTP API — the detector is a structural workflow step. Relevant contracts:

- **`detectLiteModeStep`** — `createStep({ id:'detect-lite-mode', inputSchema: z.object({}).passthrough(),
  outputSchema: { ok:true, pipelineMode, hasSuccessCriteriaTable, acCount }, stateSchema })`; the output
  object **must keep all three** fields so the spine's passthrough chain and the FR17 gate stay intact
  [Source: detect-lite-mode-step.ts:7-13,26-31].
- **`decideLiteMode(inputs: LiteModeInputs): PipelineMode`** — pure; the **only** source of the
  lite/standard decision; no I/O [Source: detect-lite-mode.ts:17-19].
- **`shouldRunTraceabilityMapper(state)`** (read-only consumer, **not modified** here) — returns true ⟺
  `pipelineMode==='standard' && hasSuccessCriteriaTable && acCount > 2` [Source: lite-mode-check.ts].

### File Locations

- **Modify:** `src/mastra/workflows/develop-story/steps/detect-lite-mode.ts` — replace the stub
  `decideLiteMode` signature/body with the FR3 three-condition rule; keep import-free/pure
  [Source: detect-lite-mode.ts:1-19].
- **Modify:** `src/mastra/workflows/develop-story/steps/detect-lite-mode-step.ts` — call the new parsers +
  rule; **leave the Story-10.5 AC-count block and the FR17 output fields untouched**
  [Source: detect-lite-mode-step.ts:32-60].
- **Add:** `src/mastra/workflows/develop-story/steps/lite-mode-inputs.ts` — pure, node-only parsers
  (`parseLiteModeInputs`, `moduleRoot`) with injected `FileReader`; no `@mastra/core`
  [Source: story-status.ts pattern].
- **Add:** `src/mastra/workflows/develop-story/steps/detect-lite-mode.spec.ts` — co-located `node:test`
  spec for the rule truth-table + each parser; **`.ts` import extensions** (strip-types ESM resolver),
  `import { test } from 'node:test'` + `node:assert/strict` [Source: steps/lite-mode-check.spec.ts:1-3;
  steps/develop-loop-check.spec.ts:1-4].
- **Read-only (reuse, do not edit):** `state.ts` (schema), `lite-mode-check.ts` + its spec (FR17 gate),
  `develop-story-workflow.ts` (graph — unchanged), `story-status.ts` (`FileReader` pattern)
  [Source: state.ts; lite-mode-check.ts; develop-story-workflow.ts:104; story-status.ts].
- Naming/structure: lower-kebab filenames, named exports, `.ts` import extensions **in specs only**, no
  default exports, no CommonJS [Source: docs/architecture/concepts/coding-standards.md].

### Lite-mode Decision Flow

```mermaid
---
title: Phase-0 detect-lite-mode — FR3 three-condition classification + FR17 signal
---
flowchart TD
    A["state.resolvedStoryFile<br/>(absolute, clone-rooted)"] --> B{"file exists?"}
    B -- no --> D0["pipelineMode = 'standard'<br/>(fail-safe default — review #1 Q2)"]
    B -- yes --> P["read once → content"]
    P --> R["riskLevel = frontmatter risk_level (lc)"]
    P --> T["taskCount = top-level '- [ ] Task' under ## Tasks / Subtasks"]
    P --> M["moduleCount = distinct moduleRoot() over File-Locations paths"]
    P --> S["hasSuccessCriteriaTable / acCount<br/>(Story 10.5 — UNCHANGED)"]
    R & T & M --> C{"riskLevel ∈ low/absent<br/>AND taskCount < 3<br/>AND moduleCount == 1 ?"}
    C -- all true --> L["pipelineMode = 'lite'"]
    C -- any false --> ST["pipelineMode = 'standard'"]
    L & ST --> W["setState(pipelineMode, hasSuccessCriteriaTable,<br/>acCount, currentStage) → return { ok:true }"]
    D0 --> W
    S --> W
```

**Architectural assumptions:** the detector is purely read-only over a single `content` read and never
HALTs — a story failing all three conditions is `standard`, not an error (and an unreadable resolved file
fail-safes to `standard`, per review #1 Q2). The `moduleCount` gate counts **distinct `src/mastra/<area>`
roots** — `workflows`, `tools`, `agents`, `scorers` are each their own module — so a story whose File
Locations span two areas (e.g. `src/mastra/workflows` **and** `src/mastra/tools`) resolves to `standard`.
`moduleCount === 1` only when **every** File-Locations path shares one `src/mastra/<area>` root (or one
`apps/`|`packages/`|`libs/<name>` root in a future monorepo); risk-level and Task-count are the remaining
discriminators only for work confined to a single area. This maps the skill's "single app or lib" intent
to the `src/mastra/<area>` granularity chosen for this single-app repo (review #1 Q1).

### Testing

- **Framework / runner:** `node:test` + `node:assert/strict`, executed under
  `node --experimental-strip-types` (no Jest, no `@mastra/core` in the spec import graph)
  [Source: project memory — test-runner-strip-types-constraints; steps/lite-mode-check.spec.ts:1-3].
- **Test file location:** co-located `src/mastra/workflows/develop-story/steps/detect-lite-mode.spec.ts`
  (new), importing **only** the pure `./detect-lite-mode.ts` and `./lite-mode-inputs.ts` with `.ts` import
  extensions; the `createStep` wrapper (`detect-lite-mode-step.ts`) has **no** spec [Source: File Locations
  above; detect-lite-mode-step.ts:1].
- **Key scenarios:**
  - `decideLiteMode` full truth table — including **every two-of-three pair → `standard`** and
    `risk_level` casing/absence (`low`/`Low`/absent → pass; `medium`/`high` → fail) (AC1, AC2).
  - Each parser independently: `parseRiskLevel` (quoted/unquoted/absent/cased), `parseTaskCount`
    (top-level Tasks counted, indented subtasks excluded), `parseModuleCount` (single-vs-multi
    `src/mastra/<area>` roots; no-File-Locations → `1`), `moduleRoot` per prefix branch (AC3).
  - FR17 regression: `lite-mode-check.spec.ts` runs **unchanged**, proving `shouldRunTraceabilityMapper`
    still gates on `standard` + `hasSuccessCriteriaTable` + `acCount > 2` (AC5; IV3).
- **Gates (IV2):** `node --experimental-strip-types --test "src/**/detect-lite-mode.spec.ts"` passes;
  `npx tsc --noEmit` is clean across the `develop-story` tree; no `.spec.ts` imports `@mastra/core`.
- **Fixtures:** synthetic story-markdown **strings** passed directly to `parseLiteModeInputs` — no temp
  files (see Manual Testing Steps for the lite / standard / two-of-three fixture definitions).

### Manual Testing Steps

**Prerequisites**:
- Repo deps installed; Node ≥22.13; `@mastra/core` resolving to `1.38.0`. This is a **headless**
  workflow step — verification is via the spec runner + `tsc`, not an app screen.
- Synthetic story-markdown fixtures (passed as strings to `parseLiteModeInputs`, no temp files needed):
  a lite fixture (`risk_level: low`, 2 Tasks, File Locations under one module root), a standard fixture
  (`risk_level: high`, or `≥ 3` Tasks, or File Locations spanning two roots), and a two-of-three fixture.

**Navigation Path**:
1. Terminal → `node --experimental-strip-types --test "src/**/detect-lite-mode.spec.ts"` (logic gate).
2. Terminal → `node --experimental-strip-types --test "src/**/lite-mode-check.spec.ts"` (FR17 regression).
3. Terminal → `npx tsc --noEmit` (type-check gate).
4. Optional: `mastra dev` → Studio → run `develop-story-workflow` against a fixture `storyRef` and confirm
   the detect-lite-mode step renders and writes the expected `pipelineMode`.

**Verification Steps**:
- **AC1 (lite):** lite fixture → `decideLiteMode` returns `'lite'` and `state.pipelineMode === 'lite'`.
- **AC2 (standard / two-of-three):** each single-condition-failure fixture and the two-of-three fixture →
  `'standard'`.
- **AC3 (deterministic derivation):** `parseLiteModeInputs` yields the expected `riskLevel`/`taskCount`/
  `moduleCount` for each fixture; top-level Tasks counted, subtasks excluded.
- **AC4 (stub replaced):** `decideLiteMode` no longer references `approvalGates`; supplying approval gates
  has **no** effect on the mode.
- **AC5 / IV3 (FR17 preserved):** a `> 2`-AC standard fixture still emits `hasSuccessCriteriaTable=true`,
  `acCount>2`; `shouldRunTraceabilityMapper` still returns true only for `standard` + `>2` ACs.
- **AC6 (non-blocking):** every fixture (including all-conditions-fail) returns `{ ok: true }`; nothing HALTs.

**Edge Cases / Key Risks**:
- **Two-of-three is the headline trap** (matches the epic IV) — cover every pair explicitly; lite requires
  **all three**, so any single failure → `standard`.
- **Top-level vs subtask Task counting** — a story with 2 Tasks each having 4 subtasks must count as **2**,
  not 10; match only leading-`-` `Task` checkboxes, exclude indented subtasks.
- **`risk_level` casing/absence** — `Low`/`low`/absent all pass; `medium`/`high` fail. Normalize with
  `.toLowerCase()` and treat absent as `undefined` (pass).
- **FR17 regression** — the single most likely break is disturbing the Story-10.5 AC-count block while
  rewiring the mode logic; keep that block byte-for-byte and reuse the one `content` read.
- **strip-types boundary** — keep `detect-lite-mode.ts` and `lite-mode-inputs.ts` free of `@mastra/core`;
  the spec imports only those pure modules.

### Rollback Plan

- **What to revert:** the edits to `steps/detect-lite-mode.ts` and `steps/detect-lite-mode-step.ts`; delete
  the new `steps/lite-mode-inputs.ts` and `steps/detect-lite-mode.spec.ts`.
- **Revert steps:** `git checkout`/`git revert` the two modified files; delete the two added files.
  Reverting restores the prior approval-gates stub (still functional — classifies, defaults most runs to
  `lite`).
- **Impact of rollback:** the pipeline loses FR3-correct classification (it would key on approval gates
  instead of risk/tasks/module), so low-risk routing would be inaccurate. The Story-10.5 FR17 signal and
  the workflow graph are unaffected.
- **Rollback complexity:** **Simple** (revert two edits + delete two files). No data mutation, no
  migration, no graph re-shape, no `index.ts` change, no `state.ts` change.

### Technical Constraints

- **Read-only, non-blocking:** the step performs **no** writes/branches/tracker calls and never HALTs; the
  only state mutation is `setState` (pipelineMode + the unchanged FR17 fields + currentStage)
  [Source: epic §Compatibility Requirements; detect-lite-mode-step.ts:57-60].
- **`resolvedStoryFile` is already absolute** — read it directly; **no** `repoRoot()` re-join (the resolve
  step already rooted it at the clone, FR21) [Source: detect-lite-mode-step.ts:36-39].
- **Strip-types test runner:** `@mastra/core` does not load under `node --experimental-strip-types`; all
  unit-tested logic lives in the pure `detect-lite-mode.ts` + `lite-mode-inputs.ts` (node-only + injected
  `FileReader`); the `createStep` wrapper has no spec [Source: project memory — test-runner-strip-types-constraints].
- **No schema change:** `pipelineMode`/`hasSuccessCriteriaTable`/`acCount` already exist on
  `developStoryStateSchema` (Story 12.1 / 10.5); do not add or alter fields [Source: state.ts:63-66,160-174].
- **Version-pinned API:** `@mastra/core ^1.38.0`; `createStep`/`setState`/`getInitData` confirmed at this
  version (Story 12.5) [Source: docs/architecture/concepts/tech-stack.md; story.12.5].
- **ESM, ES2022, zod with `.describe()`; no default exports; no CommonJS; no relative-import extensions in
  source** (`.ts` extensions in specs only, for the strip-types ESM resolver) [Source: coding-standards.md;
  lite-mode-check.spec.ts:1-3].

### Project Structure Notes

- **No graph re-shape:** `detectLiteModeStep` is already at Phase 0 in the committed spine
  (`develop-story-workflow.ts:104`, after `resolveStoryStep`); this story only swaps the decision body and
  adds parsers. The `{ ok:true, pipelineMode, hasSuccessCriteriaTable, acCount }` output contract is
  preserved so the passthrough `.then(...)` chain still type-checks [Source: develop-story-workflow.ts:104,111-112].
- **Reuse over reinvention:** the `FileReader` injection pattern (`story-status.ts`) and the
  section-slicing idiom (the existing AC-count parser) already exist and MUST be reused — do not invent a
  new frontmatter parser or a new section walker [Source: story-status.ts:10-13; detect-lite-mode-step.ts:45-52].
- **No conflict with `unified-project-structure`/`source-tree`** — both modified files and both new files
  are at the established `src/mastra/workflows/develop-story/steps/` path [Source: source-tree.md;
  detect-lite-mode-step.ts].

## Change Log

| Date       | Version | Description                                                                                       | Author   |
| ---------- | ------- | ------------------------------------------------------------------------------------------------- | -------- |
| 2026-06-11 | 1.0     | Initial draft created by Scrum Master (completion story — replace lite-mode stub with FR3 rule)   | SM Agent |
| 2026-06-11 | 1.1     | Review #1: fixed moduleCount semantics (src/mastra/<area>=module), unreadable→standard fail-safe, plan slice; status → Ready for Development | Review-Story |
| 2026-06-11 | 1.2     | Review #1 optionals: corrected state.ts line citations; added Dev-Notes ### Testing subsection | Review-Story |
| 2026-06-11 | 1.3     | Implemented FR3 three-condition rule + parsers; rewired step; preserved Story-10.5/FR17 signal; 51 specs + tsc green; status → Ready for Review | Dev Agent |

## Dev Agent Record

### Agent Model Used

claude-opus-4-8[1m] (develop-story pipeline, Step 3 — single iteration)

### Debug Log References

- `node --experimental-strip-types --test "src/**/detect-lite-mode.spec.ts"` → 39 tests pass.
- `node --experimental-strip-types --test "src/**/lite-mode-check.spec.ts"` → 5 tests pass (FR17 regression, unchanged).
- `node --experimental-strip-types --test "src/**/develop-story-workflow.spec.ts"` → 7 tests pass.
- `npx tsc --noEmit` → exit 0, 0 errors across the project.

### Completion Notes

- **Task 1 (AC1/2/4):** Replaced the Story-10.1 stub `decideLiteMode(approvalGates)` with the FR3 rule
  `decideLiteMode(inputs: LiteModeInputs)` — `lite` ⟺ `riskLevel` undefined/`'low'` AND `taskCount < 3`
  AND `moduleCount === 1`. Added the exported `LiteModeInputs` interface. The helper stays pure/import-free.
- **Task 2 (AC3):** Added `steps/lite-mode-inputs.ts` — `parseRiskLevel`, `parseTaskCount`, `parseModuleCount`,
  `moduleRoot`, and the aggregator `parseLiteModeInputs`. Mirrors the `story-status.ts` injectable-`FileReader`
  pattern (optional `{ storyFileAbs, readFile }`); pure, no `@mastra/core`, no own fs. `parseModuleCount`
  uses `sliceSubsection` (stops at next `##`/`###`) so File Locations doesn't bleed into sibling Dev-Notes
  subsections.
- **Task 3 (AC1/4/5/6):** Rewired `detect-lite-mode-step.ts` — dropped `getInitData<{approvalGates}>()`,
  now computes `pipelineMode = decideLiteMode(parseLiteModeInputs(content))` inside the existing
  `fs.existsSync` branch, reusing the single `content` read. The Story-10.5 `## Acceptance Criteria` block
  (hasSuccessCriteriaTable/acCount) and the `setState` write are byte-for-byte unchanged. Fail-safe:
  absent/unreadable resolved story file → `pipelineMode = 'standard'` (parsers never run on a missing file).
  Step remains non-blocking (`{ ok: true }`).
- **Task 4 (AC5/IV3):** `detectLiteModeOutputSchema` unchanged (still carries hasSuccessCriteriaTable/acCount);
  `lite-mode-check.spec.ts` runs unchanged and passes — `shouldRunTraceabilityMapper` gate behaviour intact.
- **Task 5 (IV1-IV3):** strip-types specs + `tsc --noEmit` all green; the new spec and the parser module
  do not import `@mastra/core`. Also updated the stale `decideLiteMode` block in `develop-story-workflow.spec.ts`
  to the new typed signature (the old approvalGates assertions no longer compiled) — full truth table lives
  in the new co-located `detect-lite-mode.spec.ts`.
- **No graph/schema change:** `develop-story-workflow.ts:104` wiring and `state.ts` fields untouched.

### File List

**Modified:**
- `src/mastra/workflows/develop-story/steps/detect-lite-mode.ts` — replaced stub with FR3 rule; added `LiteModeInputs`.
- `src/mastra/workflows/develop-story/steps/detect-lite-mode-step.ts` — rewired to story-derived inputs; Story-10.5 block + setState preserved; fail-safe default documented.
- `src/mastra/workflows/develop-story/develop-story-workflow.spec.ts` — updated stale `decideLiteMode` smoke tests to the new typed signature.

**Added:**
- `src/mastra/workflows/develop-story/steps/lite-mode-inputs.ts` — pure story-doc parsers (injected `FileReader`).
- `src/mastra/workflows/develop-story/steps/detect-lite-mode.spec.ts` — truth table + per-parser + IV1 fixture coverage.

## QA Handoff

**Completed**: [Date]
**Developer**: [Name]
**Branch**: [branch-name]
**PR**: [PR link]

### Summary of Changes

[Developer: describe what was built and any implementation decisions that affect testing]

### Testing Instructions for QA

[Developer: step-by-step instructions to verify the acceptance criteria manually]

### Areas Requiring Special Attention

[Developer: edge cases, integration points, or regressions most likely to surface]

### Known Limitations

[Developer: constraints, workarounds, or descoped items the QA tester should know]

### QA Prerequisites Checklist

- [ ] All acceptance criteria implemented
- [ ] Unit tests written and passing
- [ ] Integration tests passing (if applicable)
- [ ] Code review completed and approved
- [ ] PR merged to develop branch
- [ ] No console.log statements or debugging code left in
- [ ] CI/CD pipeline passing

## QA Testing Results

**QA Status**: ✅ PASS
**QA Engineer**: QA Engineer
**Testing Date**: 2026-06-11
**Quality Score**: 100/100
**Gate Decision**: PASS

### QA Report

- **Full Report**: [story.12.3.qa.1.lite-mode-detection.md](./story.12.3.qa.1.lite-mode-detection.md)
- **Gate File**: [story.12.3.gate.1.lite-mode-detection.yml](./story.12.3.gate.1.lite-mode-detection.yml)

### Test Coverage Summary

- **Acceptance Criteria Tested**: 6/6 (+ IV1–IV3)
- **Tests Executed**: 51 (39 new + 5 FR17 regression + 7 workflow); `tsc --noEmit` clean
- **Critical Issues**: 0
- **NFR Status**: Security: PASS, Performance: PASS, Reliability: PASS, Maintainability: PASS

### Key Findings

No critical issues identified. FR3 rule + parsers fully implemented and traced; Story-10.5/FR17 signal preserved; fail-safe + non-blocking contract verified.

## QA Report

- **Full Report**: [story.12.3.qa.1.lite-mode-detection.md](./story.12.3.qa.1.lite-mode-detection.md)
- **Gate File**: [story.12.3.gate.1.lite-mode-detection.yml](./story.12.3.gate.1.lite-mode-detection.yml)

## Bug Reports

### Open Bugs

[No open bugs]

### In QA Verification

[No bugs in verification]

### Closed Bugs

[No closed bugs]
