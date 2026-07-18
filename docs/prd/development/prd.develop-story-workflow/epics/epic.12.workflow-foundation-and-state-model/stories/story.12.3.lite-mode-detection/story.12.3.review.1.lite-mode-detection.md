# Story Review Report: Story 12.3 — Lite-mode detection tool

**Reviewed:** 2026-06-11
**Review Depth:** Standard
**Story Status:** Draft
**Overall Assessment:** GOOD

---

## Executive Summary

Story 12.3 is an exceptionally well-grounded completion story: every source reference checked
(PRD FR3, epic Integration Verification, the `develop-pipeline-lite-mode.md` / `step-0-resolve` reference
docs, the effort rubric, and all cited source lines in `detect-lite-mode.ts`, `detect-lite-mode-step.ts`,
`lite-mode-check.ts`, `story-status.ts`, `state.ts`, and the spine) resolves accurately. Zero
hallucinations were found. The single material problem is an **internal contradiction in the `moduleCount`
discriminator** — the one underspecified part of an otherwise tight spec — plus a fail-safe-direction gap
in the unreadable-file default. Both were resolved with the user during review.

**Critical Issues:** 0 🚨
**Important Issues:** 4 ⚠️
**Optional Improvements:** 2 💡

**User Clarifications:** 2 questions asked and answered
**Implementation Readiness:** 8/10 → 9/10 after fixes
**Recommendation:** NEEDS REVISION (apply the consistency fixes below → READY)

> **Implementation Status**: ✅ All 4 Important + both Optional recommendations implemented — 2026-06-11.
> Story promoted to Ready for Development.

---

## User Decisions & Clarifications

### Unified Question Point

**Q1: What is a "module" for `moduleCount` in this single-app `src/mastra` repo?**

- **User Decision:** `src/mastra/<area>` = module (3-segment root — keep AC3 + the plan's `MODULE_PREFIXES`
  as-is). A story touching both `src/mastra/workflows` and `src/mastra/tools` therefore counts as **2
  modules → standard**.
- **Impact:** The rule and code stay. The **Dev Notes "Architectural assumptions" paragraph (line 281)** is
  now the wrong side of the contradiction and must be corrected; AC3's garbled "`src/<area>` … `src/mastra/<area>`"
  wording must be disambiguated to the 3-segment form.

**Q2: When the resolved story file is missing/unreadable, fail toward the lighter or safer path?**

- **User Decision:** Default to **`standard`** (fail-safe). An undiagnosable story should not silently
  receive *less* QA scrutiny.
- **Impact:** Task 3's documented "unreadable → `lite`" default, the plan's `pipelineMode = 'lite'`
  initializer, and the mermaid `D0` node must flip to `standard`.

---

## 1. Template Structure Compliance

**Status:** PASS

All required sections present: Status, Story (As-a/I-want/So-that), Acceptance Criteria (numbered),
Tasks/Subtasks (checkbox + AC mappings), Dev Notes, Manual Testing Steps, Change Log (table), Dev Agent
Record, QA Handoff, QA Report, Bug Reports. Filename follows `story.{epic}.{story}.{name}.md` with DOTS as
structural separators. GitHub issue linkage present and consistent (`github_issue: 126`; body cross-ref
`[#126]` → `/issues/126`; parent epic `[#48]`).

### Optional

- 💡 No standalone `### Testing` subsection under Dev Notes — test strategy is instead distributed across
  Task 5, IV2/IV3, and Manual Testing Steps (with concrete `node --experimental-strip-types` + `tsc`
  commands). Acceptable for a headless workflow step; noted only for completeness.

---

## 2. Epic Alignment

**Status:** ALIGNED

- AC1/AC2 reproduce PRD FR3 verbatim ("all three … AND … AND … ; if any condition fails, the mode is
  `standard`") — confirmed against `prd.develop-story-workflow.md` FR3 and
  `references/develop-pipeline-lite-mode.md §Trigger Conditions`.
- IV1's lite / standard / **two-of-three** fixtures match the epic's Story 12.3 Integration Verification,
  including the explicit two-of-three → `standard` boundary.
- Dependencies `["12.1", "12.5", "10.5"]` are coherent: 12.1 owns the state schema, 12.5 the API spike,
  10.5 the FR17 signal this story regression-guards. The 10.x references (10.1 stub origin, 10.2/10.3
  FileReader) are correctly framed by the epic's "implemented out of numeric order" reconciliation note —
  they are stub *sources*, not intra-epic dependencies.

No deviations.

---

## 3. Technical Accuracy

**Status:** ACCURATE
**Hallucinations Detected:** 0

Every technical claim is traceable and correct:

- `detect-lite-mode.ts` — stub `decideLiteMode(approvalGates)` returning `lite ⟺ no gates` exists exactly
  as cited (lines 17-19). ✓
- `detect-lite-mode-step.ts` — `getInitData<{ approvalGates }>()` → `decideLiteMode` (lines 32-34); the
  Story-10.5 AC-count block (45-54) setting `hasSuccessCriteriaTable`/`acCount`; single
  `fs.readFileSync` + `fs.existsSync` guard; `{ ok: true }` non-blocking return — all verified. ✓
- `lite-mode-check.ts` — `shouldRunTraceabilityMapper` returns true ⟺ `standard && hasSuccessCriteriaTable
  && acCount > 2`, matching the story's description. ✓
- `story-status.ts` — injectable `FileReader` / `defaultFileReader` pattern at lines 10-13. ✓
- `state.ts` — `pipelineMode` enum default `standard`, `currentStage`, `hasSuccessCriteriaTable`, `acCount`
  all present; no schema change required. ✓
- Spine — `develop-story-workflow.ts:104` `.then(detectLiteModeStep) // Phase 0`, immediately after
  `resolveStoryStep`. ✓
- Reference docs (`develop-pipeline-lite-mode.md`, `develop-pipeline-step-0-resolve-and-prepare.md:152-155`)
  and the create-story effort rubric §Signals ("count distinct file paths", "missing/unreadable → treat as
  zero/absent") all exist and match. ✓

### Optional

- 💡 **Line-citation drift in Data Models.** Dev Notes cites `state.ts:53-56` for `pipelineMode`, but that
  range is actually `resolvedStoryFile`; `pipelineMode` lives at `state.ts:63-66`. Likewise
  `hasSuccessCriteriaTable` is at ~160 (cited `147-153`). Content is correct, only the line numbers drifted.

---

## 4. Completeness & Gaps

**Status:** COMPLETE (one resolved design gap)

- AC→Task coverage is total: AC1→T1; AC2→T1; AC3→T2; AC4→T1,T3; AC5→T3,T4; AC6→T3; IV1–IV3 mapped to
  fixtures + Task 5. File Locations are concrete; the rollback plan and complexity rating are present.

### Important

- ⚠️ **Unreadable-file default direction was unspecified-by-omission and pointed the wrong way.** Task 3
  (lines 162-165) and the plan default an unreadable resolved story to `lite` — the *lighter* QA path.
  **Resolved (Q2): default to `standard`** (fail-safe). Apply to Task 3, the plan initializer, and the
  mermaid `D0` node.

---

## 5. Consistency & Conflicts

**Status:** CONFLICTS FOUND

### Important

- ⚠️ **`moduleCount` semantics contradict themselves.** AC3 (lines 76-78) + Task 2 (lines 141-145) + the
  plan's `MODULE_PREFIXES` define the `src/` module root as **3-segment `src/mastra/<area>`** (so
  `src/mastra/workflows` ≠ `src/mastra/tools`). But Dev Notes "Architectural assumptions" (line 281) asserts
  the **opposite**: *"In a single-app repo the moduleCount gate resolves to `1` for any in-`src/mastra`
  work."* These cannot both hold — and this very story's File Locations span both `workflows/` and `tools/`
  (→ 2 under the spec'd rule). **Resolved (Q1): keep the 3-segment rule; fix line 281.**

- ⚠️ **AC3 module-root wording is internally garbled.** "*else `src/<area>` e.g. `src/mastra` → the
  `src/mastra/<area>` segment*" names both the 2-segment (`src/mastra`) and 3-segment (`src/mastra/<area>`)
  forms in one clause. Disambiguate to the agreed 3-segment form.

- ⚠️ **Plan's `parseModuleCount` slices the wrong section boundary.** The reference implementation
  (`story.12.3.plan…:102-110`) feeds File Locations through the level-2-only `sliceSection` (stops at next
  `## `). File Locations is a `###` subsection of `## Dev Notes`, so this **over-captures** paths from every
  later Dev-Notes subsection (the mermaid diagram, "Read-only (reuse)" list, Manual Testing Steps), inflating
  `moduleCount` and wrongly forcing `standard`. The plan's own note (lines 131-135) flags this and prescribes
  a `sliceSubsection` stopping at the next `^###` **or** `^##` — but the code sample still calls
  `sliceSection`. With the 3-segment rule (Q1), getting this slice right is now load-bearing. Align the code
  sample with the note.

---

## 6. Quality & Clarity

**Clarity Scores:**

- Story Statement: 9/10
- Acceptance Criteria: 9/10 (measurable, Given/When/Then; only AC3's module-root clause is ambiguous)
- Tasks/Subtasks: 9/10 (well-granulated, AC-tagged, 5 top-level tasks)
- Dev Notes: 8/10 (rich and sourced; the architectural-assumptions paragraph carries the contradiction)
- Testing Guidance: 9/10 (concrete commands, full truth table, two-of-three coverage)

**Overall Clarity:** 9/10

Scope is appropriate for one story (5 tasks, "Simple" complexity, no graph re-shape, no schema change); no
split recommended. The mermaid diagram is well-formed and accurately models the flow (it needs the `D0`
default flipped per Q2).

---

## 7. Previous Story Context

**Status:** CONSISTENT

"Previous Story Insights" correctly attributes the stub (10.1), the FR17 signal (10.5), the state schema
(12.1), the absolute `resolvedStoryFile` (12.2), and the FileReader pattern (10.2/10.3). The regression-guard
framing of the Story-10.5 emission is accurate and reinforced by AC5/IV3.

---

## 8. Summary of Recommendations

### Must Fix (Critical) — 0

_None._

### Should Fix (Important) — 4

1. ✅ **Fixed the `moduleCount` contradiction (Q1).** Dev Notes "Architectural assumptions" rewritten —
   each `src/mastra/<area>` is a distinct module root; a story spanning two areas → `standard`;
   `moduleCount === 1` only when all File-Locations paths share one root.
2. ✅ **Disambiguated the module-root clause** (Task 2 `moduleCount` subtask) to the 3-segment
   `src/mastra/<area>` form.
3. ✅ **Flipped the unreadable-file default to `standard` (Q2)** in Task 3, the plan's `pipelineMode`
   initializer + note, and the mermaid `D0` node.
4. ✅ **Aligned the plan's `parseModuleCount`** to a new `sliceSubsection` helper (stops at next `###`/`##`),
   matching the plan's own note.

### Consider (Optional) — 2

1. ✅ **Corrected the `state.ts` line citations** in Data Models + the two composite refs (`pipelineMode` →
   63-66, `currentStage` → 70-73, `hasSuccessCriteriaTable` → 160-166, `acCount` → 167-174).
2. ✅ **Added a `### Testing` subsection** under Dev Notes (framework, spec location, key scenarios, IV2
   gates, fixtures) for template symmetry.

---

## Implementation Readiness Assessment

**Score:** 8/10

**Scoring Breakdown:**

- Template Compliance: 9/10
- Epic Alignment: 10/10
- Technical Accuracy: 9/10
- Completeness: 9/10
- Consistency: 6/10
- Quality & Clarity: 9/10
- Previous Story Continuity: 9/10

(Floor gate not triggered — Technical Accuracy and Completeness both ≥ 6.)

**Confidence Level for Successful Implementation:** High (after the four Important fixes)

**Recommendation:** ⚠️ **NEEDS REVISION** — no critical issues, but the `moduleCount` contradiction sits in
a core discriminator of a foundation routing tool and should be resolved before implementation. With the
four fixes applied (all mechanical, decisions already made), the story is READY.

---

## Next Steps

1. Apply the four Important fixes (offered automatically below).
2. Re-confirm with `/review-story --validate` if a clean GO gate is desired.
3. Then `/develop` — the implementation guide (plan file) is otherwise accurate and complete.

---

## Review Metadata

- **Reviewer:** review-story (interactive)
- **Review Date:** 2026-06-11
- **Review Depth:** Standard
- **Story File:** story.12.3.lite-mode-detection.md
- **Parent Epic:** epic.12.workflow-foundation-and-state-model.md
- **Architecture Docs Consulted:** source-tree.md, coding-standards.md, develop-pipeline-lite-mode.md,
  develop-pipeline-step-0-resolve-and-prepare.md, create-story effort-estimation-rubric.md, prd FR3/FR17
