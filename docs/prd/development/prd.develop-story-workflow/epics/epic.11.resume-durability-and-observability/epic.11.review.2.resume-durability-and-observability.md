# Epic Review Report: Epic 11 — Resume, Durability & Observability

**Review Date**: 2026-06-10
**Reviewer**: Claude (review-epic skill)
**Output Mode**: Report
**Epic File**: `docs/prd/development/prd.develop-story-workflow/epics/epic.11.resume-durability-and-observability/epic.11.resume-durability-and-observability.md`
**Prior Review**: `epic.11.review.1.resume-durability-and-observability.md` (2026-06-05, all 4 recommendations implemented)

---

## Executive Summary

**Overall Score**: 4.8 / 5.0 — Excellent (one Major doc-refresh away from clean)
**Critical Issues**: 0
**Major Issues**: 1
**Minor Issues**: 2
**Total Recommendations**: 3
**Story Writing Readiness**: ⚠️ Fix First — refresh the now-stale "Existing System Context" baseline before Story authors write 11.1–11.4 against it, so they target the real current composition root (which already registers the workflow + the scaffolds this epic builds on).
> **Implementation Status**: ✅ All 3 recommendations implemented — 2026-06-10. Baseline refreshed to current code reality; scaffold anchors + Story 11.3/11.4 integration notes added. The epic is now **✅ Ready** for story work.

Since review.1 (2026-06-05) the **codebase has advanced materially**: the `developStoryWorkflow` spine and its sibling epics (6, 7, 9, 10) have landed. review.1 verified "`src/mastra/workflows/` does not exist; **zero** registered workflows" — that is **no longer true**. The workflow now exists (~35 step/support files) and is registered at `src/mastra/index.ts:48` (`workflows: { developStoryWorkflow }`), alongside 13 new `develop-story` agents.

The good news for this epic: **none of Epic 11's own deliverables are implemented yet** — there is no duplication. `suspend()` / `run.resume()` is absent from the workflow; there is no resume-detector *gate step*; there is no audit-trail tool; the report-finalisation `onError`/`onFinish` is not built. The codebase even carries a forward-pointer: `state.ts:109` reads *"Epic 11 will replace with the full audit-trail tool."* The epic remains genuinely pending and correctly scoped.

The single material problem is that the epic's **stated baseline ("Existing System Context") is now factually stale** — like the numbering staleness review.1 fixed, this is bookkeeping, not design. Story authors reading the current epic would believe they are layering onto a system with zero workflows; in reality the spine and most dependency scaffolds (the FR12a re-materialize gate, the `resumeDetectorAgent`, the `reportPath` placeholder, cleanup `onError`/`onFinish` hooks) already exist and should be cited as verified anchors.

---

## Score Card

| Dimension              | Score     | Notes                                                                                                                          |
| ---------------------- | --------- | ------------------------------------------------------------------------------------------------------------------------------ |
| Template Compliance    | 5/5       | All create-epic brownfield sections present, no placeholders; structurally identical to reviewed siblings.                     |
| Registry Integrity     | 5/5       | Registry row 11 accurate (number, title, domain, status, path); number unique; all cross-referenced epics (6–13) present.      |
| Architecture Alignment | 4/5       | Design is sound and additive, but a verified codebase claim is now false: "zero workflows" — the workflow is registered.       |
| Scope Clarity          | 5/5       | Deliverables crisp; explicit compatibility/IV; measurable success criteria; no duplication of own deliverables.               |
| Dependency Accuracy    | 5/5       | review.1's M1 numbering sweep holds; all refs global, verified against `epic-registry.md` rows 6–13 and PRD line 629.          |
| Story Coverage         | 5/5       | 4 deliverables → 4 stories, fully mapped; ACs trace to named PRD FRs/NFRs/CRs.                                                  |
| **Overall**            | **4.8/5** |                                                                                                                                |

> Template compliance assessed against the de-facto create-epic brownfield format all eight sibling epics follow; `docs/templates/epic-template.md` does not exist in this repo (confirmed again this run), so that structure is the operative standard. `prd_source` resolves to a real file (`docs/prd/development/prd.develop-story-workflow/prd.develop-story-workflow.md`); the `(relative Epic 6)` annotation is a traceability note, not part of the path.

---

## Critical Issues (Must Fix Before Story Work)

None.

---

## Major Issues (High Priority Fixes)

### M1 — "Existing System Context" baseline is stale: the workflow now exists and is registered

**Issue**: The epic's Existing System Context (lines 47–53) describes the composition root as registering "one agent (`weatherAgent`…), two scorers, a composite LibSQL+DuckDB store, `PinoLogger`, `Observability`, and `MastraEditor` — and **zero workflows**," and frames `developStoryWorkflow` as the spine that "the upstream epics build and wire" (future tense). All of this was true at review.1 (2026-06-05) and is now false.

> **⚠️ Superseded (2026-06-18 audit).** This review's "14 agents" figure was accurate at the time but
> is now a pre-gating snapshot. Since task.4 (F9), `weatherAgent` is registered only behind the
> `ENABLE_REFERENCE_AGENTS` flag, so `src/mastra/index.ts` registers **13 agents by default**
> (12 `develop-story` agents + `loopAuditAgent`). Retained as a historical record; the current count of
> record is in `docs/architecture/concepts/source-tree.md`.

**Verified current reality** (`src/mastra/index.ts`):
- Line 48 registers `workflows: { developStoryWorkflow }`.
- Lines 8–21 import 14 agents — `weatherAgent` plus 13 `develop-story` agents (`reviewAgent`, `developAgent`, `qaStoryAgent`, `qaFixAgent`, `finaliseAgent`, `commitAgent`, `surfaceMapAgent`, `loopAuditAgent`, `testTriageAgent`, `traceabilityMapperAgent`, `trackerPollAgent`, `resumeDetectorAgent`, `prBodySummariserAgent`).
- `src/mastra/workflows/develop-story/` exists with ~35 files (`develop-story-workflow.ts`, `state.ts`, `input-schema.ts`, and ~25 step modules).
- `docs/development/epic-registry.md` and git history confirm Epic 10 (Control Flow & Loops) is merged; Epics 6, 7, 9 have landed substantial code. The PRD-relative ordering (resume is sequenced last) still holds, but the upstream epics are no longer hypothetical.

**Why it matters**: Story authors for 11.1–11.4 read the Existing System Context as their starting baseline. Believing there are "zero workflows" would lead them to mis-scope — e.g. proposing to create the workflow, or missing that the FR12a gate / resume-detector agent / `reportPath` placeholder they must integrate with already exist.

**Location**: `epic.11.resume-durability-and-observability.md` lines 47–53 (Existing System Context, first bullet).

**Severity**: Major

**Recommendation** (per user decision — refresh to current reality, mirroring review.1's M1 pattern): Rewrite the first Existing System Context bullet to state that the `developStoryWorkflow` spine and Epics 6/7/9/10 have **landed**, and that Epic 11 layers durability onto a **registered, working** pipeline. Concretely:
- Replace "and **zero workflows**" with an accurate count: the root now registers `developStoryWorkflow` (`src/mastra/index.ts:48`) and 14 agents.
- Change "the `developStoryWorkflow` spine that the upstream epics build and wire" from future framing to present: "the registered `developStoryWorkflow` spine that Epics 6, 7, 9, and 10 have built and wired."
- Keep the "sequenced last" rationale — it is still correct and useful.

**Reference**: `src/mastra/index.ts:8–48`; `src/mastra/workflows/develop-story/` tree; `docs/development/epic-registry.md` rows 6–13; recent git log (`535566b docs(epic.10): mark epic complete`).

---

## Minor Issues / Suggestions

### m1 — Cite the existing dependency scaffolds as verified anchors (strengthens story readiness)

**Issue**: Three of Epic 11's dependencies already exist in code and could be cited concretely, turning abstract "depends on Epic 6/9" prose into verifiable file anchors for the story authors:
- **FR12a re-materialize gate** — `src/mastra/workflows/develop-story/steps/rematerialize-gate-step.ts` exists and already documents (line 26) *"Runs on resume, BEFORE the resume-detector."* Story 11.2/11.3 compose with this exact step.
- **`resumeDetectorAgent`** — `src/mastra/agents/develop-story/resume-detector-agent.ts` exists (built by **Story 9.7**, a "PURE REASONING NODE … HALT CONTRACT … ENFORCED BY THE CALLING STEP, not by this agent"). It is **not yet used by any step**. So Story 11.3 builds the *calling gate step around an already-existing agent* — it does not build the agent. The epic currently reads as though 11.3 introduces "the resume-detector"; it actually introduces the **gate/step** that enforces the agent's HALT contract.
- **`reportPath` placeholder** — `src/mastra/workflows/develop-story/state.ts:104–109` already carries `reportPath` and says *"Initialized by the loop body on first iteration; Epic 11 will replace with the full audit-trail tool."* A precise anchor for Story 11.4.

**Location**: Integration points (lines 62–69) and the Story 11.3 / 11.4 narratives.
**Severity**: Minor
**Recommendation**: In Integration points and/or the relevant story descriptions, add the verified file references above; clarify that Story 11.3 wires a gate around the **existing** `resumeDetectorAgent` (Story 9.7) rather than building the detector itself. Non-blocking; folds naturally into the M1 baseline refresh.
**Reference**: the three files cited above.

### m2 — Story 11.4's `onError`/`onFinish` must compose with existing cleanup hooks (Epic 6)

**Issue**: Story 11.4 plans `onError` / `onFinish` lifecycle callbacks to finalise the audit report's terminal status. The workflow already has lifecycle hooks for a different purpose: `src/mastra/workspace/develop-story/cleanup.ts:113–136` defines `createCleanupHooks()` returning `{ onFinish, onError }` for `createWorkflow(..., { onFinish, onError })` (Epic 6 workspace cleanup — reclaiming per-run working dirs). Story 11.4's report-finalisation hooks must **compose with** (not replace) these, since a workflow takes a single `onError`/`onFinish` pair. The epic doesn't mention this existing hook surface.
**Location**: Story 11.4 (lines 203–227) and Integration points.
**Severity**: Minor
**Recommendation**: Add an integration note to Story 11.4: report-finalisation `onError`/`onFinish` must be composed with the existing `createCleanupHooks()` pair from `cleanup.ts` (Epic 6), so finalisation and workspace cleanup both run. Non-blocking but prevents a wiring collision at implementation time.
**Reference**: `src/mastra/workspace/develop-story/cleanup.ts:113–136`.

---

## Conflict Analysis

### Registry Conflicts

No conflicts. `epic-registry.md` row 11 (`| 11 | Resume, Durability & Observability | development | 📋 Planned | …/epic.11.resume-durability-and-observability/ |`) matches the epic file's number, title, domain, status, and path exactly. Number 11 is unique. All cross-referenced epics — 6, 7, 8, 9, 10, 12, 13 — exist as registry rows with the titles the epic uses.

### Codebase Duplication

**No duplication of Epic 11's own deliverables** (verified this run):
- **Story 11.1 (snapshot persistence)** — the composite LibSQL store is registered; no bespoke snapshot-persistence code exists yet. Mastra-native persistence; pending.
- **Story 11.2 (`suspend()` / `run.resume()` round-trip)** — **absent**. No `suspend(`, `run.resume(`, `resumeSchema`, or `createRunAsync(` anywhere under `src/mastra/workflows/`. "No existing implementation found."
- **Story 11.3 (resume-detector + re-verification gate)** — the `resumeDetectorAgent` exists (Story 9.7) but is **not wired into any step**; no resume-detector gate step exists; the FR12a `rematerialize-gate-step.ts` exists (Epic 6) and is resume-aware but does not enforce the detector's HALT contract. The gate is pending.
- **Story 11.4 (audit-trail report + `onError`/`onFinish`)** — no audit-trail tool exists; `reportPath` is a placeholder explicitly flagged for Epic 11 to replace (`state.ts:109`); report-finalisation lifecycle hooks not built (the only `onError`/`onFinish` are Epic 6's cleanup hooks). Pending.

### Architecture Violations

None. The epic remains purely additive to `src/mastra/index.ts`; declares no schema migration (CR2/NFR6); keeps consequential side-effects (report commit) in deterministic step code; restores completed analysis outputs from the snapshot rather than re-dispatching (R3-26). The only architecture-dimension defect is the **stale baseline claim** captured in M1 (a verified codebase fact is now false), not a design violation.

---

## Architecture Audit

| Doc                                               | Status | Notes                                                                                                              |
| ------------------------------------------------- | ------ | ------------------------------------------------------------------------------------------------------------------ |
| `.claude/backend-patterns.md`                     | ✅     | N/A to this Mastra/TS epic; no NestJS endpoints. No violation.                                                     |
| `.claude/database-redis.md`                       | ✅     | No schema migration; reuses existing LibSQL composite store (CR2/NFR6). No destructive DB change.                  |
| `.claude/testing.md`                              | ✅     | Each story carries harness-verifiable IV (`tsc --noEmit` clean, kill-and-resume fixtures); siblings co-locate `.spec.ts`. |
| `docs/architecture/routing-and-file-structure.md` | ✅     | Headless workflow; no routing. Additive registration only.                                                         |
| `docs/standards/naming-conventions.md`            | ✅     | Artifact names (`story.{epic}.{story}.implementation.{N}.md`, `.review.{n}.{name}.md`) follow CR6 pattern.         |

> Composition-root facts re-verified directly against `src/mastra/index.ts` this run (not inferred). `docs/templates/epic-template.md` confirmed absent; the create-epic brownfield format is the operative baseline.

---

## Story Coverage Matrix

| Epic Deliverable                                      | Story  | Status      | Codebase status (this run)                                  |
| ----------------------------------------------------- | ------ | ----------- | ----------------------------------------------------------- |
| Snapshot persistence on existing LibSQL store         | 11.1   | ✅ Covered  | ❌ Not implemented (store registered; no snapshot code)     |
| `suspend()` / `run.resume()` round-trip               | 11.2   | ✅ Covered  | ❌ Not implemented (no suspend/resume in workflow)          |
| Resume-detector + artifact re-verification gate       | 11.3   | ✅ Covered  | ❌ Gate not wired (agent exists from 9.7; no calling step)  |
| Audit-trail report (committed) + `onError`/`onFinish` | 11.4   | ✅ Covered  | ❌ Not implemented (`reportPath` placeholder; no tool/hooks) |

All four primary deliverables map 1:1 to a story; all nine Success Criteria (lines 89–95) trace to a story's ACs. No scope creep, no unmapped deliverable, no out-of-scope item implemented. No stories have been drafted yet (Stories Overview all "❌ Not Started"), so there is no story-drift to assess.

---

## Mermaid Diagram Validation

The Story Flow `flowchart TD` is syntactically valid and logically sound. review.1's label fixes hold: `E1` reads "Epic 12 — Workflow Foundation" (line 263) and `Er7` reads "Epic 13 — Supervised Execution" (line 282). Each story node `S111`–`S114` maps to a real story; dependency nodes (`E1`/Epic 12, `E10`, `E6`, `E7`) and the successor node `Er7`/Epic 13 are correct; the dotted "re-materialize first" / "commit tools" / "preserved-halt snapshot" edges accurately reflect the prose. The diagram adds sequencing information beyond the table and should be kept. No separate `mermaid-architect` pass needed.

---

## Recommended Actions (Prioritised)

1. ✅ **M1** (Major) — Refreshed the "Existing System Context" baseline: states the `developStoryWorkflow` spine + Epics 6/7/9/10 have landed and the workflow is registered (`src/mastra/index.ts:48`); replaced "zero workflows" with the accurate count. *(Done — 2026-06-10.)*
2. ✅ **m1** (Minor) — Added a "Verified scaffolds already present" bullet citing `rematerialize-gate-step.ts`, `resumeDetectorAgent` (Story 9.7), and the `reportPath` placeholder; clarified Story 11.3 builds the calling gate around the existing agent. *(Done — 2026-06-10.)*
3. ✅ **m2** (Minor) — Folded into the same bullet: Story 11.4's report-finalisation `onError`/`onFinish` must compose with the existing `createCleanupHooks()` pair (Epic 6). *(Done — 2026-06-10.)*

---

## User Decisions Captured

- **Output Mode**: Co-located report (this file, `review.2`).
- **Branch**: Stay on `develop` — matching review.1's choice and the in-progress batch-review workflow (no epic branch created).
- **Stale baseline**: Refresh to current reality (Major), mirroring review.1's M1 numbering refresh — not preserve PRD-fidelity wording.

---

## Epic Split Recommendation

None. 4 stories (one above the create-epic 1–3 guideline) but faithfully transcribed from the already-approved multi-epic PRD; the epic's own Scope note (lines 113–117) pre-empts this. Single coherent domain (durability/resume/audit); `estimated_stories: 4` is well under the split thresholds. No split warranted.
