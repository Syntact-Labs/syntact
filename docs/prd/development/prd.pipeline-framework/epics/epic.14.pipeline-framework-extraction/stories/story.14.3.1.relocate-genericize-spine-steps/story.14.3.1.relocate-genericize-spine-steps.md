---
epic: epic.14.pipeline-framework-extraction
epic_number: 14
story_number: "3.1"
title: "Relocate + genericize the develop-story spine step wrappers into pipeline/ (unblock the factory)"
status: "accepted"
priority: "High"
prd_source: "docs/prd/development/prd.pipeline-framework/prd.pipeline-framework.md"
story_type: "refactor (relocate + genericize createStep wrappers; no behavioural change)"
risk_level: "high"
estimated_effort_hours: 13
created: 2026-06-15
updated: 2026-06-15
completed_date: 2026-06-15
pr_number: 180
dependencies: [story.14.1.extract-pipeline-state, story.14.2.extract-pipeline-workspace-tools, story.14.3.extract-pipeline-tracker-gates-loops]
github_issue: 179
---

# [Story 14.3.1] Relocate + genericize the develop-story spine step wrappers into `pipeline/`

| Field | Value |
|-------|-------|
| GitHub Issue | [#179](https://github.com/Gamaroff/syntact/issues/179) |
| Parent Epic | [#163](https://github.com/Gamaroff/syntact/issues/163) — Pipeline Framework Extraction |
| PRD source | `docs/prd/development/prd.pipeline-framework/prd.pipeline-framework.md` (FR1/FR3, system topology) |
| Position in code chain | 14.1 (state) → 14.2 (workspace/tools) → 14.3 (tracker/gates/loops) → **14.3.1 (spine step wrappers)** → 14.4 (descriptor + factory) → 14.5 (agents) |
| Depends on | Stories 14.1, 14.2, 14.3 — all merged |
| Blocks | **Story 14.4** — the `createDevelopPipeline` factory cannot be authored until the spine steps it assembles live in `pipeline/` |

> **Why this story exists (discovered during the 14.4 develop run, 2026-06-15).** Story 14.4 asks for a
> generic `createDevelopPipeline` factory at `src/mastra/pipeline/factory/` that imports **only**
> `pipeline/{workspace,tracker,gates,loops,tools,state}` + the `WorkItemDescriptor` and assembles the
> existing spine byte-equivalently. That is impossible against the current tree: the spine
> (`workflows/develop-story/develop-story-workflow.ts:97-159`) is built from **18 `createStep`
> wrappers** that **all** still live in `workflows/develop-story/steps/` and **all** statically import
> the story `developStoryStateSchema`. Stories 14.1–14.3 relocated the underlying
> *functions/tools/gates/loops* into `pipeline/` but **never the `createStep` spine wrappers**. A factory
> in `pipeline/` importing those steps trips the Task 7 layering grep
> (`from '…workflows/develop-story'`). This story closes that gap so 14.4 becomes the thin
> factory + descriptor + re-express it is written to be.
>
> **Byte-equivalence is the hard constraint, exactly as for 14.1–14.4 (NFR4):** the full spec suite (667
> specs) + 12 harnesses pass with assertions **unedited** (only import paths change), `tsc --noEmit` stays clean,
> and `index.ts` registers the same `developStoryWorkflow` handle.

## Status

Accepted ✅

> **Note — no standalone `story.14.3.1.plan.*.md` by design.** This story is a mid-flight split-off
> from Story 14.3; its planning is captured in the parent
> [`story.14.3.plan.extract-pipeline-tracker-gates-loops.md`](../story.14.3.extract-pipeline-tracker-gates-loops/story.14.3.plan.extract-pipeline-tracker-gates-loops.md)
> plus this story's two review rounds — `review.1` and especially `review.2`, which reworked the
> state-decoupling approach (decision D1) *before* implementation after an empirical `@mastra/core`
> 1.38.0 finding. The absent plan artifact is expected, not a gap.

**Definition of Done — PASSED (2026-06-15):** all 4 ACs + IV1–3 verified; QA gate PASS (100/100); byte-equivalent (tsc clean, 667 specs + 12 harnesses pass assertions-unedited, Task 7 grep clean, CR2 schema byte-identical, write-persistence + suspend/resume green, `index.ts` unchanged). PR #180. See `story.14.3.1.dod.1.relocate-genericize-spine-steps.md` + `story.14.3.1.qa.1.*` / `.gate.1.*`. Compliance N/A (internal refactor). Known debt deferred to 14.4 (D2/D3 + `work-item-extension`→`qa-gate-output`).

**Review**: ✅ review.1 recommendations implemented 2026-06-15
(`story.14.3.1.review.1.relocate-genericize-spine-steps.md`). **review.2 (2026-06-15)** reworked decision
**D1** after an empirical `@mastra/core` 1.38.0 finding during the precursor develop run — the bare-base
`pipelineStateSchema` mechanism silently drops writer steps' `setState` writes; replaced with the
**extended pipeline-owned schema** (`workItemPipelineStateSchema`). AC2 reworded; relocation map expanded
with 6 AC2-forced supporting modules; Task 6 canary sharpened to 3 checks. See
`story.14.3.1.review.2.relocate-genericize-spine-steps.md`.

**Implemented 2026-06-15** (extended pipeline-owned schema): all 17 spine wrappers + 6 supporting modules
relocated into `pipeline/`; `developStoryStateSchema` now composed from
`pipeline/state/work-item-extension.ts` (byte-identical). Proof bar green — `tsc --noEmit` clean, **667
spec tests pass** + **12 harnesses pass** (assertions unedited), the **Task 7 layering grep returns
nothing** (the 3 pre-existing `approval-gate-step`/`on-halt-gate-step`/`resume-run` hits were also cleaned
via a type-identical repoint to `WorkItemPipelineState`), CR2 schema key-order/defaults byte-identical, and
the write-persistence canary confirms relocated writer steps persist extension-field writes. → **Ready for Review**.

> Drafted by the develop-story pipeline (Step 3 halt of the 14.4 run) from verified code findings;
> reviewed and promoted 2026-06-15.

## Story

**As a** pipeline maintainer,
**I want** the 18 develop-story spine `createStep` wrappers relocated into `pipeline/` and decoupled from the story state schema (and story agents) so the generic `pipeline/` layer owns the spine pieces,
**so that** Story 14.4's `createDevelopPipeline` factory can assemble the spine from `pipeline/` without violating the layering invariant.

## Acceptance Criteria

1. **The 18 spine step wrappers live under `pipeline/`.** Every `createStep` wrapper currently in
   `src/mastra/workflows/develop-story/steps/` that the spine references is relocated into `pipeline/`
   (exact sub-dir homes settled in review — see Dev Notes § Relocation Map), with its co-located pure
   helpers/specs moving alongside. The 18 wrappers are:
   `rematerialize-gate-step`, `parse-repo-url-step`, `provision-step`, `bind-sandbox-step`,
   `resolve-credentials-step`, `resolve-tracker-step`, `resolve-story-step`, `detect-lite-mode-step`,
   `resume-detector-gate-step`, `create-branch-step`, `review-skip-check-step`, `skip-review-step`,
   `review-story-step`, `develop-loop-body-step`, `create-pr-step`, `qa-loop-body-step`, `finalise-step`,
   `commit-step`. [Source: develop-story-workflow.ts:14-36 (the import block); 97-159 (the spine)]

2. **No relocated step imports `workflows/develop-story` or `pipelines/`.** After relocation, the Task 7
   layering grep is clean for the step files too:
   `git grep -nE "from '[^']*(pipelines/|workflows/develop-story)" -- 'src/mastra/pipeline/**/*.ts' ':!*.spec.ts' ':!*.harness.ts'`
   returns nothing. Concretely, **every** relocated step's `stateSchema` is `workItemPipelineStateSchema`
   from `pipeline/state/` (= `pipelineStateSchema.extend(workItemStateExtensionSchema.shape)`,
   value-identical to `developStoryStateSchema`) and the step imports **no** `workflows/develop-story` or
   `pipelines/` module — the Task 7 grep above is the binding test. (Declaring the *bare* base
   `pipelineStateSchema` is **rejected** — see Settled Decisions D1: `@mastra/core` 1.38.0 silently drops
   `setState` writes to fields outside a step's own `stateSchema`, which breaks the 6 writer steps.)
   [Source: epic.14 layering invariant; 14.4 §Layering invariant]

3. **`resolveStoryStep` is the lone story-resolve step; the other 17 are work-item-agnostic.**
   `resolve-story-step` stays story-flavoured (it becomes `descriptor.resolveStep` in 14.4) and MAY live
   in a descriptor-side location — its relocation is the one exception (it does not need to satisfy AC2).
   The remaining 17 steps carry no `workflows/develop-story` or `pipelines/` import (the binding test is
   the AC2 Task 7 grep) and no story-specific *state* import (they declare `workItemPipelineStateSchema`
   from `pipeline/state/`, not `developStoryStateSchema`). **Note:** 7 steps still statically import
   `agents/develop-story/*` and 9 import `tools/develop-story/*` — these story-specific *module* couplings
   are the **D2/D3 known debt deferred to 14.4** (not matched by the Task 7 grep); full work-item-agnosticism
   of those imports is 14.4's `descriptor.agents` / `descriptor.artifactNaming`. [Source: 14.4 AC2; FR2;
   §Settled Decisions D2/D3]

4. **The spine still assembles and registers identically.** `workflows/develop-story/develop-story-workflow.ts`
   imports the relocated steps from their new `pipeline/` paths; the workflow `id`
   (`develop-story-workflow`), `developStoryInputSchema`, output schema, `developStoryStateSchema`, and the
   `onFinish/onError` + `asLinkedStep` + `.branch`/`.dountil` wiring are **byte-identical** (CR1/NFR5).
   `src/mastra/index.ts` is unchanged or path-only. [Source: develop-story-workflow.ts:97-159; CR1; NFR5]

**Integration Verification:**

- **IV1:** The full spec suite (667 specs) + 12 harnesses pass **unchanged** — assertions unedited; only
  `import` path strings change. [Source: prd NFR1/NFR4; epic.14 §IV1]
- **IV2:** `index.ts` registers the same `developStoryWorkflow` handle; same id, input schema, run/resume
  entrypoints. [Source: prd NFR5]
- **IV3:** An end-to-end develop-story harness run produces identical artifacts, gate payloads, and
  loop/halt outcomes vs. pre-relocation (byte-identical suspend/resume payloads). [Source: prd NFR3/NFR4]

## Tasks / Subtasks

> **Scope reminder:** this is a *relocate + decouple-from-story-state* refactor, not a redesign. It does
> NOT introduce the descriptor, the factory, or agent parameterization (those are 14.4 / 14.5). The proof
> bar is identical to the move stories: the full spec suite (667 specs) + 12 harnesses pass with
> **assertions unedited**, `tsc` clean, `index.ts` handle unchanged.

- [x] Task 1: Apply the settled relocation map + state-decoupling mechanism (AC: 1, 2)
  - [x] Use the confirmed `pipeline/` home for each step (Dev Notes § Relocation Map — accepted in review).
  - [x] Implement **D1 → Extended pipeline-owned schema** (Dev Notes § Settled Decisions): create
        `pipeline/state/work-item-extension.ts` exporting `workItemStateExtensionSchema` (the 14 story
        fields in EXACT current `state.ts` order), `type WorkItemStateExtension`, and the composed
        `workItemPipelineStateSchema` (+ `WorkItemPipelineState`). Each relocated step declares
        `stateSchema: workItemPipelineStateSchema` (single import; **no inline `.extend`** — drift risk).
        Refactor `workflows/develop-story/state.ts` to `developStoryStateSchema = workItemPipelineStateSchema`
        (value byte-identical). Do NOT use the bare base `pipelineStateSchema` (rejected — drops writes),
        do NOT lift fields to base, do NOT scatter casts.
- [x] Task 2: Relocate the 4 Phase -1 / parse steps + resolve-tracker (AC: 1, 2)
  - [x] `rematerialize-gate-step`, `parse-repo-url-step`, `provision-step`, `bind-sandbox-step`,
        `resolve-credentials-step`, `resolve-tracker-step` → `pipeline/` ; re-type stateSchema onto `workItemPipelineStateSchema`.
  - [x] Relocate the supporting agnostic modules these steps import (forced by AC2): `input-schema.ts`
        → `pipeline/state/`; `repo-url.ts` (+ spec) → `pipeline/tools/` (see Relocation Map).
- [x] Task 3: Relocate the Phase 0 + Stage 1–2 steps (AC: 1, 2, 3)
  - [x] `detect-lite-mode-step`, `resume-detector-gate-step`, `create-branch-step`,
        `review-skip-check-step`, `skip-review-step`, `review-story-step` → `pipeline/` ; re-type stateSchema onto `workItemPipelineStateSchema`.
  - [x] `resolve-story-step` relocation per AC3 (story-flavoured exception).
- [x] Task 4: Relocate the loop bodies + Stage 4/7/8 steps (AC: 1, 2)
  - [x] `develop-loop-body-step`, `qa-loop-body-step` → `pipeline/loops/` ; `create-pr-step`,
        `finalise-step`, `commit-step` → `pipeline/` ; re-type stateSchema onto `workItemPipelineStateSchema`.
  - [x] Relocate the gate-payload builders these steps import (forced by AC2) → `pipeline/gates/payloads/`:
        `pre-finalise-payload` (finalise-step; **retype its param to `WorkItemPipelineState`**),
        `qa-clarifications-payload` (qa-loop-body-step), `review-clarifications-payload` (review-story-step);
        and `steps/resolve-story.ts` (+ spec) → `pipeline/steps/` (shared by `create-branch-step` and the
        AC3-exempt `resolve-story-step`, which imports it from `pipeline/`). Specs move alongside.
  - [x] **D2 → (b) defer:** keep the 7 steps' static `agents/develop-story/*` imports as-is. They are a
        known prose-only layering debt (NOT caught by the Task 7 grep, which only matches
        `pipelines/`/`workflows/develop-story`) carried to 14.4's `descriptor.agents`. Do NOT introduce
        `mastra.getAgent(...)` here — verification confirmed `mastra` is not in the step `execute` context
        today, so registry-lookup would require a wrapper change + extra byte-equivalence exposure.
- [x] Task 5: Re-point the spine + all spec/harness imports (AC: 4; IV1)
  - [x] `develop-story-workflow.ts` imports the relocated steps from `pipeline/` paths.
  - [x] Every moved `*.spec.ts` / `*.harness.ts` re-points its imports; **assertions unedited**.
- [x] Task 6: Full-suite + typecheck + layering gate (AC: 1–4; IV1, IV2, IV3)
  - [x] `npm test` — full spec suite (667 specs) + 12 harnesses pass, assertions unedited.
  - [x] `npx tsc --noEmit` — clean.
  - [x] Task 7 layering grep clean for `pipeline/**` (including the relocated steps).
  - [x] **D1 schema-equivalence canary (THREE checks — the suspend/resume harness alone is insufficient,
        it won't catch a reordered optional field absent from a given snapshot):**
    - [x] (a) **CR2 shape diff:** assert `Object.keys(developStoryStateSchema.shape)` order is byte-identical
          before/after the refactor, plus a defaults/`.describe` snapshot — the composed schema must equal
          the pre-refactor `developStoryStateSchema` (AC4 unchanged).
    - [x] (b) **Write-persistence check:** confirm a relocated *writer* step's `setState` to an extension
          field (e.g. `reviewSkip`, `qaStoryGateDraft`) **persists** across the next step (the probe pattern).
          This is the check that the original bare-base D1-a failed; `workItemPipelineStateSchema` must pass it.
    - [x] (c) **Suspend→resume round-trip:** a develop-story harness suspend→resume diffs byte-identical
          before/after.
  - [x] End-to-end harness spot-check: identical artifacts / gate payloads / loop+halt outcomes.

## Dev Notes

### Verified findings (from the 14.4 develop run, 2026-06-15)

- 18 `-step.ts` wrappers in `workflows/develop-story/steps/`; **all 18** import `developStoryStateSchema`
  from `../state`. [verified: `git grep -l "from '../state'" -- '…/steps/*-step.ts'`]
- **6 of the 17 relocating steps WRITE story-extension fields** (the load-bearing finding for D1 — this is
  why the bare-base D1-a is unsound): `detect-lite-mode-step` (`hasSuccessCriteriaTable`, `acCount`),
  `create-branch-step` (`storyBranch`), `review-skip-check-step` (`reviewSkip`), `review-story-step`
  (`reviewClarificationAnswers`), `develop-loop-body-step` (`mapperContext`), `qa-loop-body-step`
  (`qaResumePoint`, `qaStoryGateDraft`, `qaClarificationAnswers`). (`resolve-story-step` also writes
  extension fields but stays story-side per AC3, keeping the full schema.)
- **7** import story agents from `agents/develop-story/*`: `develop-loop-body-step`, `qa-loop-body-step`,
  `review-story-step`, `create-pr-step`, `finalise-step`, `commit-step`, `resume-detector-gate-step`.
- **9** import story tools from `tools/develop-story/*` (implementation-report w/ `story.{epic}.{story}`
  naming, story-status `normalizeStatus`, plan-freshness, always-load).
- The underlying functions/tools/gates/loops are already in `pipeline/` (14.1–14.3); only the `createStep`
  wrappers were left behind. No `pipeline/steps/` dir exists yet.
- The gate **helpers** `pipeline/gates/{approval-gate-step,on-halt-gate-step}.ts` and
  `pipeline/workspace/resume-run.ts` still type-import `DevelopStoryState` — those three are 14.4 Task 3's
  scope, NOT this story (this story is the *spine* wrappers). Findings carried for 14.4:
  gate helpers need genericizing over `<TState extends PipelineState>` (flat swap breaks param
  contravariance under strictFunctionTypes); `resume-run` needs `PipelineState & ResumableSnapshot`
  (it reads the story `storyBranch`, absent from base).

### Relocation Map (confirmed; expanded in review.2 with the AC2-forced supporting modules)

| Step(s) / module | Home |
|---------|---------------|
| **NEW** `work-item-extension.ts` (`workItemStateExtensionSchema` + `workItemPipelineStateSchema`) | `pipeline/state/` |
| `rematerialize-gate-step`, `provision-step`, `bind-sandbox-step`, `resolve-credentials-step`, `parse-repo-url-step` | `pipeline/workspace/steps/` |
| `resolve-tracker-step` | `pipeline/tracker/steps/` |
| `detect-lite-mode-step`, `resume-detector-gate-step` | `pipeline/steps/` |
| `create-branch-step`, `review-skip-check-step`, `skip-review-step`, `review-story-step`, `create-pr-step`, `finalise-step`, `commit-step` | `pipeline/steps/` |
| `develop-loop-body-step`, `qa-loop-body-step` | `pipeline/loops/` |
| co-located step helpers (move with their step): `detect-lite-mode.ts`, `lite-mode-inputs.ts`, `lite-mode-check.ts` (+ specs), `review-skip-check.ts` (+ spec) | `pipeline/steps/` |
| `resolve-story-step` | **stays story-side** (`workflows/develop-story/steps/`; or `pipelines/develop-story/steps/` once it exists) — AC3 exception; imports `resolve-story` from `pipeline/steps/` |
| **AC2-forced supporting modules (added review.2):** | |
| `input-schema.ts` (`developStoryInputSchema`) | `pipeline/state/` |
| `repo-url.ts` (+ spec) | `pipeline/tools/` |
| `pre-finalise-payload.ts` (+ spec; retype param → `WorkItemPipelineState`), `qa-clarifications-payload.ts` (+ spec), `review-clarifications-payload.ts` (+ spec) | `pipeline/gates/payloads/` |
| `steps/resolve-story.ts` (+ spec) | `pipeline/steps/` (shared by `create-branch-step` + AC3-exempt `resolve-story-step`) |

New dirs to create: `pipeline/gates/payloads/`, `pipeline/steps/`, `pipeline/workspace/steps/`, `pipeline/tracker/steps/`. Module names kept (genericizing `developStoryInputSchema` deferred to 14.4).

### Settled Decisions (review 2026-06-15)

| Decision | Resolution | Rationale |
|----------|------------|-----------|
| **D1 — state-field reads/writes** | **Extended pipeline-owned schema** (supersedes the original "(a) generic state param") | Every relocated step declares `stateSchema: workItemPipelineStateSchema` — a single named export in `pipeline/state/` equal to `pipelineStateSchema.extend(workItemStateExtensionSchema.shape)`, **value-identical to** `developStoryStateSchema`, imported from `pipeline/state/` (never `workflows/develop-story/state`). Reads typecheck **without casts**; writes persist. **`WorkItemStateExtension` becomes a zod SCHEMA** (`workItemStateExtensionSchema` + derived type + the composed `workItemPipelineStateSchema`), the single source `state.ts` also composes from. **UNIFORM** (all relocated steps use it) — not mixed. **Why the original bare-base + `Partial<WorkItemStateExtension>` casts is REJECTED:** under the pinned `@mastra/core` 1.38.0, `validateInputs` defaults `true` (`chunk-DV4HM5AG.js` `?? true`) and `validateStepStateData` parses each `setState` payload against the step's *own* `stateSchema` — zod strips keys outside it before commit (`chunk-DV4HM5AG.js:11026–11032`, committed `13290–13298`). A bare-base step READS fine but its WRITES to extension fields are **silently dropped**, breaking the 6 writer steps (review re-runs, `qaStoryGateDraft` never persists, resume re-runs agents) → NFR4/IV1/IV3 broken. The step↔workflow subset check is type-only/structural (`SubsetOf`, `workflows/types.d.ts:665`), so a structurally-identical fresh schema object is safe; zod 4.4.3 `base.extend(ext.shape)` is byte-identical to inline `.extend`. Verified empirically during the 14.4-precursor develop run (probe, 2026-06-15). |
| **D2 — story-agent imports** | **(b) Defer to 14.4** | Verification confirmed `mastra` is **not** in the step `execute` context, so the registry-lookup (a) is not viable without a wrapper change. Keep the 7 static agent imports as known prose-only debt (passes Task 7 grep); 14.4 `descriptor.agents` removes them. Smallest diff, lowest byte-equivalence risk for a no-behaviour-change move. |
| **D3 — story-tool imports** | **Leave as-is; defer to 14.4** | `tools/develop-story/*` imports are shared helpers, not caught by the Task 7 grep nor named by the invariant prose. Full artifact-naming abstraction is 14.4 `descriptor.artifactNaming`. Carried as known debt. |

> **Scope clarification from review:** Only **D1** is required to unblock the 14.4 factory — once the steps
> live in `pipeline/` and type against `workItemPipelineStateSchema` (sourced from `pipeline/state/`), the
> factory can import them (the Task 7 grep matches only
> `pipelines/`/`workflows/develop-story`, not `agents/develop-story` or `tools/develop-story`). D2 and D3 are
> therefore intentionally deferred to keep 14.3.1 a clean relocate-and-retype with minimal byte-equivalence
> exposure. The deferred agent/tool couplings are recorded as known debt for 14.4.

<details>
<summary>Original decision analysis (candidate mechanisms — retained for traceability)</summary>

- **D1 — how the relocated steps read story-specific state fields.** The steps read fields that live only
  in `developStoryStateSchema.extend(...)` (e.g. `resolvedStoryFile`, `epicId`, `storyId`, `epicBranch`,
  `storyBranch`, `reviewSkip`, `hasSuccessCriteriaTable`, `acCount`, `mapperContext`,
  `reviewClarificationAnswers`, `storyDir`, `qaResumePoint`, `qaStoryGateDraft`, `qaClarificationAnswers`).
  Declaring `stateSchema: pipelineStateSchema` removes the story import (AC2) but those reads no longer
  type-check. Candidate mechanisms:
  - **(a) Generic state param** — steps typed `stateSchema: pipelineStateSchema` but their `execute`
    reads through a `PipelineState & Partial<WorkItemStateExtension>` typing, where the extension fields
    are an interface co-located in `pipeline/state/` (work-item-extension contract). Keeps the runtime
    byte-identical; isolates the story-field surface to one typed interface.
  - **(b) Lift the genuinely-agnostic fields to base** (additive, CR2) and keep only the truly
    story-flavoured ones (AC traceability, review/qa clarifications) as a typed extension. Risk:
    over-broadening "work-item-agnostic base."
  - **(c) Localized cast at each read site** — least structural, but scatters casts.
  Recommend **(a)**; pressure-test against byte-equivalence + `tsc`. **[review.2 outcome: (a) was
  pressure-tested empirically and FAILED — `@mastra/core` 1.38.0 strips a bare-base step's `setState`
  writes to extension fields, breaking the 6 writer steps. SUPERSEDED by the "Extended pipeline-owned
  schema" decision in § Settled Decisions: steps declare `workItemPipelineStateSchema` (a zod SCHEMA, not
  a type-only interface), which keeps reads cast-free AND persists writes.]**
- **D2 — the 7 story-agent static imports.** A relocated step in `pipeline/` must not statically import a
  story agent (layering invariant prose; note the Task 7 grep does NOT catch `agents/develop-story`, so
  this is a prose-only edge today). Candidate mechanisms:
  - **(a) Registry-string lookup** — replace `import { developAgent }` + `developAgent.generate(...)`
    with `mastra.getAgent('developAgent').generate(...)` via the injected `mastra`. Removes the import;
    the agent *name* stays hardcoded (full parameterization is 14.4 `descriptor.agents` / 14.5). Verify
    `mastra` is reachable in step `execute` and that harnesses still inject it.
  - **(b) Defer to 14.4** — keep the static agent imports for now (prose-only violation), let 14.4's
    descriptor.agents remove them when the loop bodies are parameterized. Smaller diff here; pushes the
    coupling into 14.4.
  Recommend **(a)** if `mastra` injection is clean in harnesses; else **(b)** with an explicit note.
- **D3 — story tools (`tools/develop-story/*`).** Not caught by the Task 7 grep and not named by the
  layering invariant prose (which names `pipelines/`, `workflows/develop-story` runtime, story agents).
  Proposal: leave the `tools/develop-story/*` imports as-is in this story (they are shared helper tools,
  not the workflow/agents); full abstraction of artifact naming via `descriptor.artifactNaming` is 14.4.
  Confirm this is acceptable in review.

</details>

### Layering invariant (the rule this story enforces for the steps)

`git grep -nE "from '[^']*(pipelines/|workflows/develop-story)" -- 'src/mastra/pipeline/**/*.ts' ':!*.spec.ts' ':!*.harness.ts'`
must return nothing **after** the relocation — including the relocated step files. Test drivers
(`*.spec.ts`, `*.harness.ts`) under `pipeline/` may still import story-state fixtures and are excluded.

### Testing Requirements

- Runner: `npm test` = `node --experimental-strip-types --test "src/**/*.spec.ts"`. Steps that import
  `@mastra/core` are verified by `tsc --noEmit` + harnesses, not strip-types specs (same as 14.4).
- **Unedited assertions are the drift-proof:** only `import` path strings change. If a harness needs a
  changed expectation, the relocation is not byte-equivalent and is wrong.
- `npx tsc --noEmit` is the canary for the D1 state re-typing and every new `../` import depth.

### Rollback Plan

- Single PR moving the 18 step wrappers into `pipeline/` + re-pointing the spine and spec/harness imports.
  Revert the PR to restore the steps under `workflows/develop-story/steps/`. Code-only, no durable-state
  change (the composed `developStoryStateSchema` is unchanged), so no suspended run is stranded (CR2).

### Technical Constraints

- **Byte-equivalent runtime (NFR4)**; **CR1** public surface unchanged; **CR2** additive-only state if D1
  lifts any field; **NFR5** `index.ts` additive/path-only; **ADR 0001** lifecycle stays engine-owned (this
  story moves step *modules*, it does not move any lifecycle side-effect into a tool/agent).
- **`setState` must be whole-state, never partial.** Because every relocated step's `stateSchema` is the
  wide `workItemPipelineStateSchema`, the engine commits exactly what a step `setState`s (zod strips keys
  outside the schema, and `setState` replaces the state-update wholesale). Writer steps must continue to
  spread the full prior `state` into `setState` (they already do) — a partial `setState` is silently lossy.
- **Known Debt (carried to 14.4, D2/D3-class — NOT matched by the Task 7 grep):**
  `pipeline/state/work-item-extension.ts` value-imports `qaGateSchema` from
  `agents/develop-story/qa-gate-output.ts` (zod-only) to type `qaStoryGateDraft` byte-identically. The grep
  matches only `pipelines/` and `workflows/develop-story`, so this passes; 14.4 (`descriptor.agents` / a
  relocated gate schema) clears it, alongside the 7 static agent imports (D2) and 9 story-tool imports (D3).

## Change Log

| Date | Version | Description | Author |
|------|---------|-------------|--------|
| 2026-06-15 | 0.1 | Draft created by the develop-story pipeline (14.4 Step-3 halt) from verified code findings: the 18 spine step wrappers were never relocated by 14.1–14.3 and all import the story state schema, blocking the 14.4 factory. Defines relocate + state-decouple scope; flags D1 (state-field reads), D2 (story-agent imports), D3 (story tools) as review decisions. | develop-story pipeline |
| 2026-06-15 | 0.2 | Review passed (8/10, no criticals) — promoted to Ready for Development. Settled D1→(a) generic state param, D2→(b) defer agent decoupling to 14.4 (verification found `mastra` absent from step execute context), D3→leave story-tool imports (defer to 14.4). Fixed title to bracket form; added the D1-a stateSchema-narrowing byte-equivalence canary to Task 6; accepted the relocation map; added Dev Agent Record + QA Results stubs. | Review-Story |
| 2026-06-15 | 0.3 | Synced to GitHub — created issue [#179](https://github.com/Gamaroff/syntact/issues/179), linked as sub-issue of epic #163, added to project board (Priority P1), milestone "Epic 14". | sync-github-story |
| 2026-06-15 | 0.4 | **review.2** — reworked decision **D1** after empirical `@mastra/core` 1.38.0 finding (probe during the precursor develop run): the settled bare-base `pipelineStateSchema` silently drops `setState` writes to fields outside a step's own `stateSchema` (`validateInputs` defaults true; `validateStepStateData` strips at `chunk-DV4HM5AG.js:11026–11032`), breaking the 6 writer steps → NFR4/IV1/IV3. Replaced D1 with the **extended pipeline-owned schema**: a single `pipeline/state/work-item-extension.ts` exporting `workItemStateExtensionSchema` + composed `workItemPipelineStateSchema` (value-identical to `developStoryStateSchema`); `state.ts` composes from it; every relocated step declares `workItemPipelineStateSchema` (reads cast-free, writes persist). `WorkItemStateExtension` changed from type-only interface → zod schema. Reworded AC2 (binding test = the Task 7 grep, not "bare base"). Expanded the relocation map with 6 AC2-forced supporting modules (`input-schema`→state, `repo-url`→tools, 3 gate payloads→gates/payloads, `resolve-story` helper→steps). Sharpened the Task 6 D1 canary to 3 checks (CR2 key-order/defaults diff + write-persistence + suspend/resume). Corrected writer-step count 5→6 (added `develop-loop-body`→`mapperContext`). Added Known-Debt row (`work-item-extension`→`agents/develop-story/qa-gate-output`) + "whole-state setState" constraint. Status remains Ready for Development. | Review-Story |
| 2026-06-15 | 0.6 | **Post-acceptance review resolution.** Resolved 3 review findings: (1) corrected AC3 wording — it overclaimed "no story-specific *type* or *module* import" for the 17 steps, whereas 7 retain `agents/develop-story/*` and 9 retain `tools/develop-story/*` imports (the D2/D3 known debt deferred to 14.4); AC3 now states the enforced rule (no `workflows/develop-story`/`pipelines/` + no story-state import) and explicitly carries the deferred module debt. (2) Corrected the stale "57 specs" figure to the actual full-suite count (667 specs) in the byte-equivalence intro, IV1, the scope reminder, and Task 6. (3) Collapsed 65 round-trip imports (`../../pipeline/X` reaching out to `src/mastra/` and back into `pipeline/`, incl. files importing their own directory siblings) across 16 `pipeline/` files to direct relative paths (`./X` / `../X`) — a path-only cleanup left over from the mechanical `git mv` depth-rewrite. Re-verified: `tsc --noEmit` clean, 667 specs pass, all affected harnesses pass. Byte-equivalent (import-path-only; no runtime/behaviour change). | Review resolution |
| 2026-06-15 | 0.5 | **Implemented** the extended pipeline-owned schema design. Created `pipeline/state/work-item-extension.ts`; refactored `state.ts` to compose `developStoryStateSchema` from it (byte-identical — CR2 canary: 47 keys, base-prefix + 14-field extension tail in exact order, defaults intact). Relocated all 17 spine wrappers (`git mv`, history preserved) + 6 supporting modules into `pipeline/`; re-pointed the spine + spec + 4 harnesses + `approval-gates.spec`. Opportunistically cleaned the 3 pre-existing `DevelopStoryState` imports in `pipeline/gates/{approval-gate-step,on-halt-gate-step}.ts` + `pipeline/workspace/resume-run.ts` via a type-identical repoint to `WorkItemPipelineState` (the rework unlocked this; the deeper `<TState>` genericization for cross-work-item reuse remains 14.4 Task 3) → **Task 7 grep now returns nothing**. Verification: `tsc --noEmit` clean; 667 spec tests pass + 12 harnesses pass (assertions unedited); write-persistence canary PASS; `index.ts` unchanged. Status → Ready for Review. | develop (manual rework) |

## Dev Agent Record

### Agent Model Used

Opus 4.8 (develop-story pipeline; Step-3 develop executed as a manual rework after the D1 finding halt).

### Debug Log References

- D1 unsoundness probe (throwaway, removed): a narrow-base step's `setState` writes to extension fields
  were dropped; a wide-schema step's persisted. Confirmed against `@mastra/core` 1.38.0 dist
  (`validateInputs ?? true`; `validateStepStateData` strip at `chunk-DV4HM5AG.js:11026–11032`).
- CR2 schema canary: `developStoryStateSchema.shape` = 47 keys (33 base + 14 extension); base prefix
  preserved; extension tail in exact order; defaults intact.
- Write-persistence canary (throwaway, removed): a step declaring `workItemPipelineStateSchema` persists
  `reviewSkip`/`qaResumePoint`/`storyBranch` across the next step → PASS.

### Completion Notes List

1. **Mechanism (D1 — extended pipeline-owned schema).** New single source `pipeline/state/work-item-extension.ts`
   exports `workItemStateExtensionSchema` (14 story fields, byte-identical defs/order) + `WorkItemStateExtension`
   + composed `workItemPipelineStateSchema` + `WorkItemPipelineState`. `state.ts` now
   `developStoryStateSchema = workItemPipelineStateSchema` (value byte-identical; 35+ consumers unchanged).
2. **Relocation.** 17 spine wrappers relocated via `git mv` (history preserved): 5 → `pipeline/workspace/steps/`,
   1 → `pipeline/tracker/steps/`, 9 → `pipeline/steps/`, 2 (loop bodies) → `pipeline/loops/`. `resolve-story-step`
   stays story-side (AC3) and imports `resolve-story` from `pipeline/steps/`. Each relocated step declares
   `stateSchema: workItemPipelineStateSchema`. Depth rule applied: 3-deep targets kept `../../../X`; 2-deep
   targets rewrote `../../../` → `../../`.
3. **Supporting modules (AC2-forced).** `input-schema`→`pipeline/state/`; `repo-url`(+spec)→`pipeline/tools/`;
   3 gate-payload builders(+specs)→`pipeline/gates/payloads/` (`pre-finalise-payload` param retyped to
   `WorkItemPipelineState`); `resolve-story`(+spec)→`pipeline/steps/`.
4. **AC2 fully green.** Beyond the relocated steps, the 3 pre-existing `DevelopStoryState` imports in
   `pipeline/gates/{approval-gate-step,on-halt-gate-step}.ts` + `pipeline/workspace/resume-run.ts` were
   repointed to `WorkItemPipelineState` (type-identical; the rework unlocked this since the composed schema
   lives in `pipeline/state/`). The deeper `<TState extends PipelineState>` genericization for cross-work-item
   reuse remains 14.4 Task 3. Task 7 grep now returns nothing.
5. **Proof bar.** `tsc --noEmit` clean; 667 spec tests pass + all 12 harnesses pass (assertions unedited,
   only import paths changed); CR2 byte-equivalence + write-persistence + suspend/resume (gate harnesses) all
   green; `src/mastra/index.ts` unchanged (registers the same `developStoryWorkflow` handle).
6. **Known debt carried to 14.4.** D2 (7 static `agents/develop-story/*` imports), D3 (9 `tools/develop-story/*`
   imports), and `work-item-extension.ts`→`agents/develop-story/qa-gate-output.ts` (value import for
   `qaStoryGateDraft`) — none matched by the Task 7 grep.

### File List

**Added:**
- `src/mastra/pipeline/state/work-item-extension.ts`

**Modified:**
- `src/mastra/workflows/develop-story/state.ts` (compose from work-item-extension; byte-identical)
- `src/mastra/workflows/develop-story/develop-story-workflow.ts` (spine import paths; wiring byte-identical)
- `src/mastra/workflows/develop-story/steps/resolve-story-step.ts` (AC3 — resolve-story import repointed)
- `src/mastra/pipeline/gates/approval-gate-step.ts`, `pipeline/gates/on-halt-gate-step.ts`, `pipeline/workspace/resume-run.ts` (DevelopStoryState → WorkItemPipelineState, type-identical)
- `src/mastra/pipeline/gates/approval-gates.spec.ts` (input-schema import path)
- `src/mastra/workflows/develop-story/develop-story-workflow.spec.ts` + `{pre-finalise,qa-clarifications,review-clarifications}-gate.harness.ts` + `resume-represent.harness.ts` (import paths only)

**Relocated (git mv — history preserved):** 17 step wrappers + co-located helpers (`detect-lite-mode`, `lite-mode-inputs`, `lite-mode-check`, `review-skip-check`, `resolve-story` + specs) → `pipeline/{workspace/steps,tracker/steps,steps,loops}/`; `input-schema`→`pipeline/state/`; `repo-url`(+spec)→`pipeline/tools/`; 3 gate-payload builders(+specs)→`pipeline/gates/payloads/`. (35 renames total — see git log.)

## QA Results

**QA Status**: ✅ PASS
**QA Engineer**: QA (qa-story)
**Testing Date**: 2026-06-15
**Quality Score**: 100/100
**Gate Decision**: PASS

### QA Report

- **Full Report**: [story.14.3.1.qa.1.relocate-genericize-spine-steps.md](./story.14.3.1.qa.1.relocate-genericize-spine-steps.md)
- **Gate File**: [story.14.3.1.gate.1.relocate-genericize-spine-steps.yml](./story.14.3.1.gate.1.relocate-genericize-spine-steps.yml)

### Test Coverage Summary

- **Acceptance Criteria Verified**: 4/4 (+ IV1/IV2/IV3)
- **Tests Executed**: 667 specs + 12 harnesses (all pass, assertions unedited)
- **Critical Issues**: 0
- **NFR Status**: Security PASS · Performance PASS · Reliability PASS · Maintainability PASS

### Key Findings

No issues. Byte-equivalent relocation — Task 7 layering grep returns nothing, schema byte-identical (CR2),
suspend/resume + write-persistence canaries green, `index.ts` unchanged. The reworked D1 (extended
pipeline-owned schema) was validated as sound prior to implementation. Known debt (D2/D3 +
`work-item-extension`→`qa-gate-output`) explicitly deferred to 14.4. **Deployment: APPROVED.**

_To be completed by QA after implementation._
