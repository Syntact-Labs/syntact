# Implementation Report: Relocate + genericize the develop-story spine step wrappers into `pipeline/`

**Story**: `story.14.3.1.relocate-genericize-spine-steps.md`
**Run Number**: 1
**Started**: 2026-06-15 12:15

**Status**: Completed

---

## Summary

Relocate the 18 develop-story spine `createStep` wrappers from `workflows/develop-story/steps/` into `pipeline/`, re-typing each onto base `pipelineStateSchema` (D1-a generic state param), so Story 14.4's `createDevelopPipeline` factory can assemble the spine from `pipeline/` without violating the layering invariant. Byte-equivalent runtime; assertions unedited.

---

## Pipeline Configuration

| Setting             | Value                         |
| ------------------- | ----------------------------- |
| Epic branch         | feature/epic.14.pipeline-framework-extraction (exists) |
| Feature branch base | feature/epic.14.pipeline-framework-extraction |
| PR target           | feature/epic.14.pipeline-framework-extraction |
| qa-planning gate    | skipped (auto)                |
| Story risk level    | high                          |
| Pipeline mode       | standard                      |
| Always-load files   | 1 file — docs/architecture/concepts/coding-standards.md |
| Board status        | In Progress ✅                |

---

## Pipeline Progress

| Step | Status | Required Artifacts | Notes | Subagent summary ref |
| ---- | ------ | ------------------ | ----- | -------------------- |
| 1a. create-epic-branch      | ✅ Done | Branch `feature/epic.14.*` exists in git | Epic branch already exists | — |
| 1b. create-story-branch     | ✅ Done | Branch `feature/story.14.3.1.*` exists in git | Created from epic branch at `086fc81`; pushed to origin; issue #179 commented + board → In Progress | — |
| 2. review-story             | ✅ Done (skipped) | `story.14.3.1.review.1.relocate-genericize-spine-steps.md` exists | Skipped per gate — status `Ready for Development` + review.1 report exists; skip notice posted to #179 | — |
| 3. develop                  | ✅ Done | Story status == `Ready for Review` | Initial halt (D1 unsound) → resolved via review.2 rework; extended pipeline-owned schema implemented; tsc clean, 667 specs + 12 harnesses pass, Task 7 grep clean | — |
| 4. create-pr                | ✅ Done | PR URL targets epic branch; issue/tracker comment posted | PR #180 → `feature/epic.14.pipeline-framework-extraction`; commented on #179 | — |
| 5–6. qa-story / qa-fix loop | ✅ Done | `story.14.3.1.qa.1.*.md`; `story.14.3.1.gate.1.*.yml`; PR comment posted | Gate PASS (100/100); 0 fix cycles; PR #180 + #179 commented | — |
| 7. finalise                 | ✅ Done | `story.14.3.1.dod.1.*.md`; story `status: accepted` | DoD PASSED; canonical PR comment; issue #179 closed + board → Done; sprint-review-summary created | — |
| 8. commit-changes           | ✅ Done | All artifacts committed and pushed | Final commit + push | — |

> The `Subagent summary ref` column points to the JSON artifact described in `references/subagent-summary-artifact.md`.

---

## Decisions Log

### Pipeline Startup — 2026-06-15

- Epic branch: feature/epic.14.pipeline-framework-extraction — already exists (local + remote)
- Feature branch base: feature/epic.14.pipeline-framework-extraction — epic branch (confirmed by user)
- PR target branch: feature/epic.14.pipeline-framework-extraction — epic branch (confirmed by user)
- qa-planning gate: skipped (auto — no prompt)
- Pipeline mode: standard (risk_level=high; 6 tasks; multi-module scope)
- Always-load files resolved: 1 file — docs/architecture/concepts/coding-standards.md (from skills-config.yaml devLoadAlwaysFiles)
- Phase 0a-parallel: tracker poller + lite-mode detector dispatched; resolver skipped (file provided directly). No failures.
- Halt snapshot present (`develop-pipeline.last-halt.json`) belongs to story **14.4** (halted Step 3 — discovered the 14.3.1 gap). Left intact for the future 14.4 resume; irrelevant to this 14.3.1 fresh run.

### Step 2 — review-story — 2026-06-15

- review-story **skipped** — story status is `Ready for Development` and review report exists at `story.14.3.1.review.1.relocate-genericize-spine-steps.md` (review.1 scored 8/10, applied critical/important fixes, settled D1/D2/D3, promoted to Ready for Development on 2026-06-15). Skip notice posted to GitHub issue #179.

### Step 3 — develop — 2026-06-15

- Pre-develop surface map: ~30 files identified across `workflows/develop-story/steps/` (18 wrappers), `pipeline/{state,workspace,tracker,gates,loops,tools}`. Key facts confirmed:
  - All 18 step wrappers import `developStoryStateSchema` from `../state`. None have co-located step `.spec.ts`/`.harness.ts` (only helpers like resolve-story.ts, detect-lite-mode.ts, review-skip-check.ts have specs — those move alongside).
  - Base schema `pipelineStateSchema` / `PipelineState` at `src/mastra/pipeline/state/pipeline-state.ts`. `WorkItemStateExtension` does NOT exist yet — must be created there (D1-a). Story extension `developStoryStateSchema` at `workflows/develop-story/state.ts` extends base with: resolvedStoryFile, epicId, storyId, epicBranch, storyBranch, reviewSkip, hasSuccessCriteriaTable, acCount, mapperContext, reviewClarificationAnswers, storyDir, qaResumePoint, qaStoryGateDraft, qaClarificationAnswers.
  - Target dirs to CREATE: `pipeline/workspace/steps/` (5), `pipeline/tracker/steps/` (1), `pipeline/steps/` (9). `pipeline/loops/` exists (2 loop-body steps go there). resolve-story-step is the AC3 exception (story-flavoured).
  - Spine import block at `develop-story-workflow.ts:10-36`; spine wiring 97-159 (byte-identical wiring required, only import paths change).
  - 7 steps import story agents (D2 — defer), 9 import story tools (D3 — leave as-is). Both kept as known debt for 14.4; not caught by Task 7 grep.
- Plan file: none found (optional — proceeding without).
- Always-load files: read `docs/architecture/concepts/coding-standards.md` (88 lines) — prepended to /develop context.

---

## Issues Log

### 🛑 BLOCKING — Step 3 (develop): settled decision D1-a is empirically unsound for writer steps (2026-06-15)

**Finding.** The story's settled decision **D1-a** ("each relocated step declares `stateSchema: pipelineStateSchema`") is unsound for the relocated steps that **write** story-extension fields, under the pinned `@mastra/core` 1.38.0.

**Evidence (throwaway probe, now removed — `pipeline/state/d1a-probe.harness.ts`).** A minimal workflow whose state = base + `ext`, with a downstream step declaring **only** the narrow base schema that reads & writes `ext`:

| Step's declared `stateSchema` | Reads `state.ext` | `setState({...,ext})` persists? |
|---|---|---|
| narrow base (no `ext`) | ✅ sees `"EXT-VALUE"` (reads NOT stripped) | ❌ **dropped** — next step still saw `"EXT-VALUE"`, not the narrow write |
| wide (includes `ext`) | ✅ | ✅ persists `"EXT-WRITTEN-BY-WIDE"` |

Root cause in `@mastra/core/dist/chunk-DV4HM5AG.js`: `validateInputs` defaults to **`true`** (`engine.options?.validateInputs ?? true`; no override anywhere in this repo), and the engine commits a step's `setState` only for fields present in that step's own `stateSchema` (zod strips unknown keys). Reads receive the full workflow state regardless; **writes** to undeclared fields are silently dropped.

**Impact.** 5 of the 17 relocated steps WRITE extension fields and would have their writes dropped → behaviour breaks (review always re-runs; `qaStoryGateDraft` never persists so resume re-runs the QA agent; `reviewSkip`/`hasSuccessCriteriaTable`/`acCount`/`mapperContext`/`qaResumePoint`/`qaClarificationAnswers`/`storyBranch` lost). This **fails NFR4/IV1/IV3 byte-equivalence**. Steps affected: `detect-lite-mode-step`, `review-skip-check-step`, `review-story-step`, `qa-loop-body-step`, `create-branch-step` (writes `storyBranch`).

**The story anticipated this.** Task 6 D1-a canary: "If a payload changes, D1-a is not byte-equivalent for that step and must be reworked." Confirmed via probe → rework required.

**Recommended rework (document-sanctioned).** Make the work-item extension a pipeline-owned **zod schema** `workItemStateExtensionSchema` in `pipeline/state/` (byte-identical to `developStoryStateSchema`'s extension fields), and have relocated steps declare `stateSchema: pipelineStateSchema.extend(workItemStateExtensionSchema.shape)` — value-identical to `developStoryStateSchema` (strongest byte-equivalence) but sourced from `pipeline/state/`, NOT `workflows/develop-story/state`. This passes the AC2 grep (no `workflows/develop-story` import) and unblocks the 14.4 factory, but **deviates from AC2's literal wording** ("stateSchema IS the base `pipelineStateSchema`").

### ✅ RESOLVED (2026-06-15)

User approved the rework (plan mode → ExitPlanMode). Resolution:
1. **review.2** (ownership routed to `/review-story`) amended the story: reworked D1 → extended pipeline-owned schema; reworded AC2; expanded the relocation map with the 6 supporting modules; sharpened the Task 6 canary; corrected writer count 5→6; added Known Debt + whole-state-setState constraint. Story re-confirmed Ready for Development. Committed `32161c7`; review.2 report written.
2. **Develop (manual rework, this run)** implemented the corrected design. Created `pipeline/state/work-item-extension.ts` (single source, exporting the composed `workItemPipelineStateSchema`); refactored `state.ts` to compose from it (byte-identical). Relocated 17 wrappers + 6 supporting modules via `git mv`. Re-pointed the spine + spec + 4 harnesses + `approval-gates.spec`. Opportunistically cleaned the 3 pre-existing `DevelopStoryState` imports (`approval-gate-step`, `on-halt-gate-step`, `resume-run`) via a type-identical repoint → **Task 7 grep now returns nothing**.
3. **Verification all green:** `tsc --noEmit` clean; 667 spec tests pass + 12 harnesses pass (assertions unedited); CR2 key-order/defaults byte-identical; write-persistence canary PASS; `index.ts` unchanged. Story status → **Ready for Review**.

### Scope finding — 5 supporting modules must also relocate to satisfy AC2 (not in the story's relocation map)

Relocated steps transitively import parent-level `workflows/develop-story/` modules that would trip the AC2 grep after the move. To satisfy AC2 these must also move:
- `input-schema.ts` (`developStoryInputSchema`, agnostic) → `pipeline/state/`; spine + `pipeline/gates/approval-gates.spec.ts` re-point.
- `repo-url.ts` (+ spec, pure) → `pipeline/workspace/`.
- `pre-finalise-payload.ts` (+ spec; needs D1-a retype), `qa-clarifications-payload.ts` (+ spec), `review-clarifications-payload.ts` (+ spec) → `pipeline/gates/`; the 3 `*-gate.harness.ts` re-point.
- `resolve-story.ts` (+ spec) → `pipeline/steps/` — shared by `create-branch-step` (moves) AND the AC3-exempt `resolve-story-step` (stays story-side, imports it from pipeline/).

### Other carried context (verified)

- repo-root/agents/tools imports: steps moving to `pipeline/workspace/steps/` and `pipeline/tracker/steps/` are still 3 dirs under `src/mastra/`, so their `../../../X` absolute-style imports stay valid unchanged. Steps moving to `pipeline/steps/` and `pipeline/loops/` are 2 dirs under `src/mastra/` → `../../../` must become `../../`.
- D2/D3 unchanged: 7 steps keep `agents/develop-story/*` imports, 9 keep `tools/develop-story/*` (not caught by the grep).

---

## QA Iteration History

- **Cycle 1 (2026-06-15):** qa-story direct-tools review → Gate **PASS** (100/100). 0 issues, 0 bug reports, 0 fix cycles. AC1–4 + IV1–3 covered; NFRs all PASS.

---

## Completion

**Finished**: 2026-06-15
**Final Status**: Completed
**Branch**: feature/story.14.3.1.relocate-genericize-spine-steps
**PR**: #180 — https://github.com/Gamaroff/syntact/pull/180 (targets `feature/epic.14.pipeline-framework-extraction`)
**QA Iterations**: 1 (PASS, no fix cycles)
**DoD Summary**: `story.14.3.1.dod.1.relocate-genericize-spine-steps.md`

### Completion Summary

The 14.3.1 develop-story pipeline halted at Step 3 on a load-bearing discovery: the settled decision **D1-a**
(bare `pipelineStateSchema` per relocated step) is unsound under `@mastra/core` 1.38.0 — `setState` writes to
fields outside a step's own `stateSchema` are silently stripped, which would break the 6 writer steps. Per the
user, the rework was designed (plan mode), the story-doc corrections were routed through **/review-story
(review.2)**, and the corrected design — an **extended pipeline-owned schema** (`workItemPipelineStateSchema`)
— was implemented: 17 spine wrappers + 6 supporting modules relocated into `pipeline/`, the 3 pre-existing
`DevelopStoryState` gate/resume imports cleaned, and the Task 7 layering grep is now fully clean. Proof bar:
`tsc --noEmit` clean; 667 specs + 12 harnesses pass (assertions unedited); CR2 schema byte-identical;
write-persistence + suspend/resume byte-identical; `index.ts` unchanged. QA gate PASS (100/100); finalise DoD
PASSED; PR #180 open; issue #179 closed + board → Done. **Story accepted.** Known debt (D2/D3 +
`work-item-extension`→`qa-gate-output` + gate-helper `<TState>` genericization) explicitly deferred to 14.4.
