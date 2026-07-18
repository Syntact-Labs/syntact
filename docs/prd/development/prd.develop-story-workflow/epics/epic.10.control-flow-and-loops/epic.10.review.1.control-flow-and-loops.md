# Epic Review Report: Epic 10 — Control Flow & Loops

**Review Date**: 2026-06-05
**Reviewer**: Claude (review-epic skill)
**Output Mode**: Report
**Epic File**: `docs/prd/development/prd.develop-story-workflow/epics/epic.10.control-flow-and-loops/epic.10.control-flow-and-loops.md`

---

## Executive Summary

**Overall Score**: 4.5 / 5.0 — Good (one Major fix away from Excellent)
**Critical Issues**: 0
**Major Issues**: 1
**Minor Issues**: 3
**Total Recommendations**: 4
**Story Writing Readiness**: ⚠️ Fix First — resolve the stale cross-epic numbering before drafting Stories 10.1–10.5, so the story files don't inherit the wrong references.
> **Implementation Status**: ✅ All 4 recommendations implemented — 2026-06-05. With the numbering sweep applied, the epic is now **✅ Ready** for story work.

The epic's technical substance is excellent: every codebase claim (composition root, dependency versions, "zero workflows") and every PRD FR/NFR citation verified against the actual repo and PRD. The single material problem is **bookkeeping, not design** — the epic's cross-references were written before its sibling epics existed and were never refreshed when they were filed in the same commit.

---

## Score Card

| Dimension              | Score   | Notes                                                                                                       |
| ---------------------- | ------- | ----------------------------------------------------------------------------------------------------------- |
| Template Compliance    | 5/5     | All create-epic brownfield sections present, no placeholders, structurally identical to reviewed siblings.   |
| Registry Integrity     | 5/5     | Registry row 10 accurate (number, title, domain, status, path); number unique.                              |
| Architecture Alignment | 5/5     | Composition-root claims verified verbatim; additive-only; no agent-callable side-effect tools; deps correct. |
| Scope Clarity          | 5/5     | Crisp deliverables, explicit out-of-scope/IV, measurable success criteria.                                   |
| Dependency Accuracy    | 2/5     | Cross-refs call Epic 12/11/13 "not yet generated" (they exist); dual-meaning "Epic 6"/"Epic 7" collision.    |
| Story Coverage         | 5/5     | 5 deliverables → 5 stories, fully mapped; ACs trace to named PRD FRs.                                        |
| **Overall**            | **4.5/5** |                                                                                                           |

> Template compliance was assessed against the **de-facto create-epic brownfield format** that all eight sibling epics in this PRD follow. The path the skill nominally cites (`docs/templates/epic-template.md`) does not exist in this repo; the create-epic template is the operative standard, and Epic 10 conforms to it.

---

## Critical Issues (Must Fix Before Story Work)

None.

---

## Major Issues (High Priority Fixes)

### M1 — Stale relative-numbering: Epic 12 / 11 / 13 are described as "not yet generated"

**Issue**: The epic's numbering note and every downstream cross-reference describe the PRD's relative Epic 1 (Workflow Foundation), Epic 6 (Resume, Durability & Observability), and Epic 7 (Supervised Execution) as **"not yet generated"** and state they **"will take subsequent global numbers."** They have already been generated — in commit `cdc9d14`, the same commit that created Epic 10:

| PRD-relative | Global epic (verified) | Title                                  | github_issue |
| ------------ | ---------------------- | -------------------------------------- | ------------ |
| Epic 1       | **Epic 12**            | Workflow Foundation & State Model      | 48           |
| Epic 6       | **Epic 11**            | Resume, Durability & Observability     | 47           |
| Epic 7       | **Epic 13**            | Supervised Execution & Approvals       | 49           |

Worse than mere staleness, the chosen scheme creates a **name collision**: the document uses "Epic 6" to mean global Epic 6 (Workspace Provisioning) *and* relative Epic 6 (= global Epic 11), and "Epic 7" to mean global Epic 7 (Deterministic Tool Layer) *and* relative Epic 7 (= global Epic 13) — in the same prose (lines 27–30, 56–68). A reader cannot disambiguate without the registry open.

**Locations** (all in `epic.10.control-flow-and-loops.md`):
- Numbering note — lines 26–30 ("the not-yet-generated relative Epic 1 … will take subsequent global numbers"; the cross-reference policy itself).
- Integration points — lines 56–68 ("not-yet-generated relative Epic 1", "relative Epic 7 (Supervised Execution)", "relative Epic 6 (Resume, Durability …)").
- Stories Breakdown setup — line 104 ("relative Epic 1").
- Story Flow `assumptions` — lines 256–261.
- Mermaid nodes — `E1` (line 267), `Er6` (line 290), `Er7` (line 291), and the `S103/S104 -.HALT sites.-> Er7`, `S105 --> Er6` edges (lines 293–295).

**Severity**: Major

**Recommendation**: Replace every relative reference to the now-filed epics with its global number, and reword the numbering note to reflect that all sibling epics exist. Concretely:
- relative Epic 1 → **Epic 12** (Workflow Foundation & State Model)
- relative Epic 6 → **Epic 11** (Resume, Durability & Observability)
- relative Epic 7 → **Epic 13** (Supervised Execution & Approvals)
- In the numbering note, drop the "not-yet-generated … will take subsequent global numbers" framing; state that relative Stories 5.1–5.5 are filed as 10.1–10.5 and that all dependency/successor epics are now globally numbered (6, 7, 8, 9, 11, 12, 13). Keep the relative IDs in the Stories Overview `PRD ref` column for traceability (already present and correct).
- Update mermaid labels: `E1 → "Epic 12 — Workflow Foundation"`, `Er6 → "Epic 11 — Resume & Durability"`, `Er7 → "Epic 13 — Supervised Execution"`.

**Reference**: `docs/development/epic-registry.md` rows 11–13; sibling frontmatter `epic_number` fields; `prd.develop-story-workflow.md` line 629 ("**E10** depends on E7+E9 … E11 depends on E6+E12+E10") which already uses the global scheme.

---

## Minor Issues / Suggestions

### m1 — Formal "depends on" line uses stale relative IDs and omits the spine (Epic 12)

**Issue**: Line 68 reads "Per the PRD complexity assessment, **E5 depends on E2 + E4** (global Epic 7 + Epic 9)." The PRD (line 629) now expresses this as "**E10 depends on E7+E9**" — so the epic's formal dependency line uses the superseded relative IDs (E5/E2/E4). Separately, this E7+E9 summary omits Epic 12 — yet the same epic's prose (lines 56, 64, 104) correctly states it depends on the workflow skeleton + `stateSchema` of relative Epic 1 (= Epic 12). You cannot wire `.then`/`.branch`/`.dountil` onto a skeleton that doesn't exist, so Epic 12 is in fact this epic's hardest dependency.

**Location**: line 68 (and the omission is a PRD-inherited gap at PRD line 629).
**Severity**: Minor
**Recommendation**: Restate as "E10 depends on E7 + E9, and structurally on E12 (the workflow skeleton + `stateSchema` it wires)." Folds into the M1 numbering sweep.
**Reference**: `prd.develop-story-workflow.md` line 629.

### m2 — "one tool (`weather-tool`)" is agent-attached, not registered at the Mastra root

**Issue**: Line 47 lists the composition root as registering "one tool (`weather-tool`)." The actual `src/mastra/index.ts` has **no `tools` key** — the weather tool is attached to `weatherAgent`, not to the `Mastra({...})` constructor. The "1 tool" count is faithful to the PRD's *Current Project State*, so this is cosmetic, but the phrasing "the composition root … registers … one tool" slightly overstates where it lives.

**Location**: lines 46–50.
**Severity**: Minor
**Recommendation**: Reword to "one agent (`weatherAgent`, which carries the `weather-tool`), two scorers, …" — or leave as-is if matching the PRD wording is preferred. Non-blocking.
**Reference**: `src/mastra/index.ts` (constructor has `agents`, `scorers`, `storage`, `logger`, `observability`, `editor` — no `tools`).

### m3 — No `last_reviewed` frontmatter field

**Issue**: Epic 10's frontmatter lacks `last_reviewed`, which reviewed siblings (Epic 9, Epic 12) carry as `2026-06-05`.
**Location**: frontmatter, lines 2–12.
**Severity**: Minor
**Recommendation**: Add `last_reviewed: 2026-06-05` (offered in the post-review status step).

---

## Conflict Analysis

### Registry Conflicts

No conflicts. `epic-registry.md` row 10 — `| 10 | Control Flow & Loops | development | 📋 Planned | …/epic.10.control-flow-and-loops/ |` — matches the epic file's number, title, domain, status, and path exactly. Epic number 10 is unique across the registry. All cross-referenced epics (6, 7, 8, 9, 11, 12, 13) exist as registry rows 26–33.

### Codebase Duplication

No duplication. `src/mastra/workflows/` does not exist; there are **zero** registered workflows in `src/mastra/index.ts`. This epic is correctly the first to introduce the `developStoryWorkflow` control flow. "No existing implementation found" for the spine, the loops, or the review-skip branch.

### Architecture Violations

None. Every architecture-relevant claim verified:
- Composition root registers `weatherAgent` (1 agent), `weatherScorer` + `answerRelevancyScorer` (2 scorers), composite LibSQL+DuckDB store, `PinoLogger`, `Observability`, `MastraEditor`, zero workflows — **exact match** to the epic's "Existing System Context."
- `@mastra/core ^1.38.0`, `zod ^4.4.3`, `node >=22.13.0` in `package.json` — match the epic's stated stack.
- The "purely additive to `src/mastra/index.ts`" and "no agent given deterministic tracker/commit tools as agent-callable" constraints align with the composition-root design (additive registration, side-effects in step code).
- FR21 working-dir re-root (`state.workingDir`, never `process.cwd()`) is correctly carried into Story 10.1's AC.

---

## Architecture Audit

| Doc                                          | Status | Notes                                                                                          |
| -------------------------------------------- | ------ | ----------------------------------------------------------------------------------------------- |
| `src/mastra/index.ts` (composition root)     | ✅     | Existing-system-context description matches the file verbatim; additive-only wiring is feasible. |
| `package.json` (stack/versions)              | ✅     | `@mastra/core ^1.38.0`, `zod ^4.4.3`, Node ≥22.13.0 all confirmed.                              |
| `prd.develop-story-workflow.md` (FR/NFR)     | ⚠️     | All cited FRs/NFRs exist and match; but dependency expressed in stale relative IDs (see M1/m1).  |
| `docs/development/epic-registry.md`          | ✅     | Row 10 accurate; all cross-referenced epics present.                                            |
| `docs/templates/epic-template.md`            | ⚪     | Not present in repo; compliance assessed against the de-facto create-epic format (siblings).     |

---

## PRD Requirements Traceability (spot-verified)

Every FR/NFR the epic cites was located in `prd.develop-story-workflow.md` and matches the epic's usage:

| Citation | PRD line | Verdict                                                                                  |
| -------- | -------- | ---------------------------------------------------------------------------------------- |
| FR3      | 218      | ✅ Lite-mode three-condition rule + `hasSuccessCriteriaTable` signal — matches Story 10.5. |
| FR5      | 220      | ✅ Review skip-vs-run matrix (status × report) — matches Story 10.2.                       |
| FR6      | 221      | ✅ Bounded develop loop ≤5, stall detection, surface-map/plan/always-load — Story 10.3.    |
| FR7      | 222      | ✅ Three-strikes test-failure escalation — Story 10.3.                                     |
| FR9      | 224      | ✅ Bounded QA loop, PASS+empty `top_issues`/WAIVED exit, R3-5/R3-8 — Story 10.4.           |
| FR17     | 233      | ✅ Traceability mapper only standard + >2 ACs — Story 10.5.                                |
| FR20     | 221      | ✅ Always-load context set — Story 10.3 first-iteration injection.                         |
| FR21     | 237      | ✅ Re-root at `state.workingDir` — Story 10.1 AC.                                          |
| NFR1     | 222/242  | ✅ Loop bounds intact — Stories 10.3/10.4 halt-at-5.                                       |

Ruling codes referenced by the epic (R3-1, R3-5, R3-8, R3-12, R3-13, R3-19, R3-22, R3-24, R3-25) all appear in the corresponding PRD FR text. No hallucinated requirements found.

---

## Story Coverage Matrix

| Epic Deliverable                                          | Story    | Status     |
| -------------------------------------------------------- | -------- | ---------- |
| Linear `.then()` spine (Phase -1 → Phase 0 → stages 1→8) | 10.1     | ✅ Covered |
| Conditional review-skip `.branch()`                      | 10.2     | ✅ Covered |
| Bounded develop loop (`.dountil` MAX_ITER=5) + 3-strikes | 10.3     | ✅ Covered |
| Bounded QA loop (`.dountil` ≤5 cycles)                   | 10.4     | ✅ Covered |
| Lite-vs-standard routing (traceability-mapper gate)      | 10.5     | ✅ Covered |

Five deliverables, five stories, no gaps and no scope creep. The "Epic-wide IV" and per-story Integration Verification blocks consistently assert additive-only behaviour + `tsc --noEmit` clean.

---

## Mermaid Diagram Validation (Step 5.5)

**Verdict: pass with notes.**
- Syntax is valid `flowchart TD`; the dependency nodes (E6/E7/E8/E9) feed S101, the five story nodes chain S101→S105 matching the Stories Overview order, and the HALT-site / successor edges are logically sound.
- Every story node (S101–S105) maps to a real story; no orphan nodes, no story missing from the diagram. No table-vs-diagram drift.
- **Note (rolls up into M1)**: nodes `E1`, `Er6`, `Er7` carry the stale relative-numbering labels ("relative Epic 1 / 6 / 7"). Relabel to Epic 12 / 11 / 13 when applying the M1 fix. No standalone diagram action otherwise — it is not redundant with the table and should be kept.

---

## Epic Split Assessment

The epic carries **5 stories**, above the create-epic 1–3 guideline, but this is explicitly justified (scope note, lines 108–111): it is a faithful transcription of an approved multi-epic PRD, not a fresh small enhancement. Deliverables span a **single** feature domain (workflow control flow), there is no `estimated_sprints` overrun signal, and the stories layer in a clean risk-minimizing order. **No split recommended.**

---

## Recommended Actions (Prioritised)

1. ✅ **[Major] M1** — Swept the document: relative Epic 1/6/7 → global Epic 12/11/13; numbering note reworded to state all siblings exist and that cross-refs use global numbers; redundant "(global)" tags removed; mermaid nodes `E1`/`Er6`/`Er7` relabelled to Epic 12/11/13. Dual-meaning "Epic 6"/"Epic 7" collision resolved.
2. ✅ **[Minor] m1** — Restated the dependency to "E10 depends on E7 + E9, and structurally on E12 (the workflow skeleton + `stateSchema` it wires onto)."
3. ✅ **[Minor] m3** — Added `last_reviewed: 2026-06-05` to frontmatter.
4. ✅ **[Minor] m2** — Clarified that `weather-tool` is carried by `weatherAgent`, not registered at the Mastra root.

---

## User Decisions Captured

- **QP (Output Mode)**: Co-located report — this file.
- **QP (Branch Setup)**: Stay on `develop`; no epic branch created for the review.

---

## Epic Split Recommendation

Not applicable — single-domain, PRD-faithful 5-story epic. See Epic Split Assessment.
