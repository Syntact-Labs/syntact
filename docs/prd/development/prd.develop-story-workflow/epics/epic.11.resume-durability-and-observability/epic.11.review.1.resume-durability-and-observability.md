# Epic Review Report: Epic 11 — Resume, Durability & Observability

**Review Date**: 2026-06-05
**Reviewer**: Claude (review-epic skill)
**Output Mode**: Report
**Epic File**: `docs/prd/development/prd.develop-story-workflow/epics/epic.11.resume-durability-and-observability/epic.11.resume-durability-and-observability.md`

---

## Executive Summary

**Overall Score**: 4.5 / 5.0 — Good (one Major fix away from Excellent)
**Critical Issues**: 0
**Major Issues**: 1
**Minor Issues**: 3
**Total Recommendations**: 4
**Story Writing Readiness**: ⚠️ Fix First — resolve the stale cross-epic numbering before drafting Stories 11.1–11.4, so the story files don't inherit the wrong references.
> **Implementation Status**: ✅ All 4 recommendations implemented — 2026-06-05. With the numbering sweep applied, the epic is now **✅ Ready** for story work.

The epic's technical substance is excellent: every codebase claim (composition root, dependency versions, "zero workflows", no `tools` key) and every PRD FR/NFR/CR citation (FR12a, FR13, R3-15, R3-16, R3-23, R3-26, D2/FR26, CR2/NFR6, NFR3) was verified against the actual repo and the `develop-story-workflow` PRD. The single material problem is **bookkeeping, not design** — like its sibling Epic 10, Epic 11's cross-references were written before its sibling epics (relative Epic 1 → global **12**; relative Epic 7 → global **13**) existed, and were never refreshed when those were filed in the **same commit** (`cdc9d14`).

---

## Score Card

| Dimension              | Score     | Notes                                                                                                          |
| ---------------------- | --------- | ------------------------------------------------------------------------------------------------------------- |
| Template Compliance    | 5/5       | All create-epic brownfield sections present, no placeholders, structurally identical to reviewed siblings.      |
| Registry Integrity     | 5/5       | Registry row 11 accurate (number, title, domain, status, path); number unique.                                 |
| Architecture Alignment | 5/5       | Composition-root claims verified verbatim; additive-only; no schema migration; deps correct.                   |
| Scope Clarity          | 5/5       | Crisp deliverables, explicit compatibility/IV, measurable success criteria.                                    |
| Dependency Accuracy    | 2/5       | Cross-refs call Epic 12/13 "not yet generated" (they exist); "Epic 7" used for two distinct epics (collision). |
| Story Coverage         | 5/5       | 4 deliverables → 4 stories, fully mapped; ACs trace to named PRD FRs.                                           |
| **Overall**            | **4.5/5** |                                                                                                               |

> Template compliance was assessed against the **de-facto create-epic brownfield format** that all eight sibling epics in this PRD follow. The path the skill nominally cites (`docs/templates/epic-template.md`) does not exist in this repo; the create-epic brownfield structure is the operative standard, and Epic 11 conforms to it.

---

## Critical Issues (Must Fix Before Story Work)

None.

---

## Major Issues (High Priority Fixes)

### M1 — Stale relative-numbering: Epic 12 / Epic 13 are described as "not yet generated"

**Issue**: The epic's numbering note and several downstream cross-references describe the PRD's relative Epic 1 (Workflow Foundation) and relative Epic 7 (Supervised Execution) as **"not-yet-generated"** and state they **"will take subsequent global numbers."** They have already been generated — in commit `cdc9d14`, the same commit that created Epic 11:

| PRD-relative | Global epic (verified) | Title                             | github_issue |
| ------------ | ---------------------- | --------------------------------- | ------------ |
| Epic 1       | **Epic 12**            | Workflow Foundation & State Model | 48           |
| Epic 7       | **Epic 13**            | Supervised Execution & Approvals  | 49           |

Worse than mere staleness, the chosen scheme creates a **name collision**: the cross-reference policy on line 30–31 lists **"Epic 7"** in *both* the "already-filed" set (meaning global Epic 7 — Deterministic Tool Layer) *and* the "not yet generated" set (meaning relative Epic 7 — Supervised Execution, = global Epic 13). The same token "Epic 7" denotes two different epics in one sentence. A reader cannot disambiguate without the registry open.

**Locations** (all in `epic.11.resume-durability-and-observability.md`):
- Numbering note — lines 28–31 ("the not-yet-generated relative Epic 1 (Workflow Foundation) and relative Epic 7 (Supervised Execution & Approvals) will take subsequent global numbers"; and the cross-reference policy listing "Epic 1, Epic 7" as not generated).
- Integration points — line 58 ("the not-yet-generated **relative Epic 1** (Workflow Foundation)"), line 67 ("the optional `on-halt` gate of **relative Epic 7** (Supervised Execution) later suspends on").
- Formal depends-on line — lines 63–64 ("**E6 depends on E0 + E1 + E5** (global Epic 6 + **relative Epic 1** + global Epic 10)").
- Story Flow `assumptions` — line 246 ("the optional on-halt gate of **relative Epic 7** later suspends on").
- Mermaid nodes — `E1` label "relative Epic 1 — Workflow Foundation" (line 252) and `Er7` label "relative Epic 7 — Supervised Execution" (line 271).

**Severity**: Major

**Recommendation**: Replace every relative reference to the now-filed epics with its global number, and reword the numbering note to reflect that all sibling epics exist. Concretely:
- relative Epic 1 → **Epic 12** (Workflow Foundation & State Model)
- relative Epic 7 → **Epic 13** (Supervised Execution & Approvals)
- In the numbering note, drop the "not-yet-generated … will take subsequent global numbers" framing; state that all dependency/successor epics are now globally numbered (6, 7, 8, 9, 10, 12, 13). Keep the relative IDs in the Stories Overview `PRD ref` column for traceability (already present and correct).
- Fix the line 30–31 cross-reference policy so "Epic 7" appears only once (as global Epic 7 — Deterministic Tool Layer); refer to Supervised Execution as **Epic 13** thereafter.
- Update mermaid labels: `E1 → "Epic 12 — Workflow Foundation"`, `Er7 → "Epic 13 — Supervised Execution"`.

**Reference**: `docs/development/epic-registry.md` rows 12–13; sibling frontmatter `epic_number` fields (Epic 12 issue 48, Epic 13 issue 49); `prd.develop-story-workflow.md` line 629 ("**E11** depends on E6+E12+E10") which already uses the global scheme; the established fix in `epic.10.review.1.control-flow-and-loops.md` (M1).

---

## Minor Issues / Suggestions

### m1 — Formal "depends on" line uses stale relative IDs

**Issue**: Lines 63–64 read "Per the PRD complexity assessment, **E6 depends on E0 + E1 + E5** (global Epic 6 + relative Epic 1 + global Epic 10)." Here "E6" means *relative* Epic 6 (= this epic, global Epic 11), which reads as if it meant global Epic 6 (Workspace Provisioning). The PRD (line 629) now expresses this dependency in the global scheme as "**E11** depends on E6+E12+E10."

**Location**: lines 63–64.
**Severity**: Minor
**Recommendation**: Restate as "Per the PRD complexity assessment (PRD line 629), **Epic 11 depends on Epic 6 + Epic 12 + Epic 10**." Folds into the M1 numbering sweep.
**Reference**: `prd.develop-story-workflow.md` line 629.

### m2 — "one tool (`weather-tool`)" is agent-attached, not registered at the Mastra root

**Issue**: Lines 47–48 list the composition root as registering "one tool (`weather-tool`)." The actual `src/mastra/index.ts` constructor has **no `tools` key** — the weather tool is carried by `weatherAgent`, not registered on the `Mastra({...})` root. The "1 tool" count is faithful to the PRD's *Current Project State*, so this is cosmetic, but the phrasing slightly overstates where the tool lives.

**Location**: lines 46–48.
**Severity**: Minor
**Recommendation**: Reword to "one agent (`weatherAgent`, which carries the `weather-tool`), two scorers, …" — or leave as-is if matching the PRD wording is preferred. Non-blocking.
**Reference**: `src/mastra/index.ts` (constructor has `agents`, `scorers`, `storage`, `logger`, `observability`, `editor` — no `tools`).

### m3 — No `last_reviewed` frontmatter field

**Issue**: Epic 11's frontmatter lacks `last_reviewed`, which reviewed siblings (Epic 9, Epic 12) carry as `2026-06-05`.
**Location**: frontmatter, lines 2–12.
**Severity**: Minor
**Recommendation**: Add `last_reviewed: 2026-06-05` (offered in the post-review status step).

---

## Conflict Analysis

### Registry Conflicts

No conflicts. `epic-registry.md` row 11 — `| 11 | Resume, Durability & Observability | development | 📋 Planned | …/epic.11.resume-durability-and-observability/ |` — matches the epic file's number, title, domain, status, and path exactly. Epic number 11 is unique across the registry. All cross-referenced epics (6, 7, 8, 9, 10, 12, 13) exist as registry rows.

### Codebase Duplication

No duplication. `src/mastra/workflows/` does not exist; there are **zero** registered workflows in `src/mastra/index.ts`. This epic correctly layers durability onto the `developStoryWorkflow` spine that upstream epics build; it introduces no store and no schema migration, reusing the existing composite LibSQL store. "No existing implementation found" for snapshot persistence, the suspend/resume round-trip, the resume-detector, or the audit-report tool.

### Architecture Violations

None. The epic is purely additive to `src/mastra/index.ts` (verified: the constructor is a single composition root explicitly designed for additive extension). It declares **no schema migration** (CR2/NFR6 — verified in PRD lines 262/253), keeps consequential side-effects (report commit) in deterministic step code, and restores completed analysis outputs from the snapshot rather than re-dispatching (R3-26, PRD line 229). No agent-callable side-effect tools are introduced.

---

## Architecture Audit

| Doc                                          | Status | Notes                                                                                                          |
| -------------------------------------------- | ------ | ------------------------------------------------------------------------------------------------------------- |
| `.claude/backend-patterns.md`                | ✅     | N/A to this Mastra/TS epic; no NestJS endpoints. No violation.                                                |
| `.claude/database-redis.md`                  | ✅     | No schema migration; reuses existing LibSQL composite store (CR2/NFR6). No destructive DB change.             |
| `.claude/testing.md`                         | ✅     | Each story carries harness-verifiable Integration Verification (`tsc --noEmit` clean, kill-and-resume fixtures). |
| `docs/architecture/routing-and-file-structure.md` | ✅ | Headless workflow; no routing. Additive registration only.                                                    |
| `docs/standards/naming-conventions.md`       | ✅     | Artifact names (`story.{epic}.{story}.implementation.{N}.md`, `.review.{n}.{name}.md`) follow CR6 pattern.    |

> Composition-root facts verified directly against `src/mastra/index.ts`, not inferred. Where a `.claude/*.md` doc was not directly applicable to this Mastra/TypeScript epic, that is noted rather than scored as a violation.

---

## Story Coverage Matrix

| Epic Deliverable                                    | Story  | Status      |
| --------------------------------------------------- | ------ | ----------- |
| Snapshot persistence on existing LibSQL store       | 11.1   | ✅ Covered  |
| `suspend()` / `run.resume()` round-trip             | 11.2   | ✅ Covered  |
| Resume-detector + artifact re-verification gate     | 11.3   | ✅ Covered  |
| Audit-trail report (committed) + `onError`/`onFinish` | 11.4 | ✅ Covered  |

All four primary deliverables map 1:1 to a story; all nine Success Criteria (lines 89–95) trace to a story's ACs. No scope creep, no unmapped deliverable, no out-of-scope item implemented by a story.

---

## Mermaid Diagram Validation

The Story Flow `flowchart TD` is syntactically valid and logically sound: each story node (`S111`–`S114`) maps to a real story, dependency nodes (`E1`, `E10`, `E6`, `E7`) and the successor node (`Er7`) are correct in *structure*, and the dotted "re-materialize first" / "commit tools" / "preserved-halt snapshot" edges accurately reflect the prose. The only defect is the **stale labels** on `E1` ("relative Epic 1") and `Er7` ("relative Epic 7") — folded into **M1**. No separate `mermaid-architect` pass needed; the diagram adds sequencing information beyond the table and should be kept (with labels updated).

---

## Recommended Actions (Prioritised)

1. ✅ **M1** — Swept all stale relative-numbering references to global numbers (Epic 12, Epic 13), resolved the "Epic 7" collision, and updated the numbering note + the two mermaid labels (`E1`, `Er7`). *(Major — done.)*
2. ✅ **m1** — Restated the formal depends-on line as "Epic 11 depends on Epic 6 + Epic 12 + Epic 10" (PRD line 629). *(Minor — done.)*
3. ✅ **m2** — Reworded the composition-root line to "`weatherAgent`, which carries the `weather-tool`" (tool is agent-attached, not root-registered). *(Minor — done.)*
4. ✅ **m3** — Added `last_reviewed: 2026-06-05` to frontmatter. *(Minor — done.)*

---

## User Decisions Captured

- **Output Mode**: Co-located report (this file).
- **Branch**: Stay on `develop` — review report written alongside the other epics' review reports, matching the in-progress batch-review workflow (no epic branch created).

---

## Epic Split Recommendation

None. The epic carries 4 stories (one above the create-epic 1–3 guideline) but is faithfully transcribed from the already-approved multi-epic PRD, which sized the work — the epic's own Scope note (lines 112–115) pre-empts this correctly. Single coherent domain (durability/resume/audit); `estimated_stories: 4` is well under the split thresholds. No split warranted.
