# Story Review Report: Story 14.4 — Define `WorkItemDescriptor` + `createDevelopPipeline` factory; re-express develop-story

**Reviewed:** 2026-06-15
**Review Depth:** Standard (re-review #2; re-review after blocker clearance)
**Story Status:** Blocked (was: Ready for Development) → **Ready for Development** (this review unblocks)
**Overall Assessment:** GOOD (sound design; documentation staleness introduced by precursor 14.3.1 landing)

> **Implementation Status**: ✅ All recommendations implemented — 2026-06-15

---

## Executive Summary

Story 14.4 was previously reviewed (review.1, 8.5/10, promoted to Ready for Development) then **Blocked**
on 2026-06-15 by a newly-discovered precursor, Story 14.3.1 (`relocate-genericize-spine-steps`). This
re-review confirms **14.3.1 is merged and accepted** (PR #180, DoD 100/100) and **fully clears the
blocker**: all spine `createStep` wrappers were relocated into `pipeline/`, and the two gate steps +
`resume-run.ts` already had their `DevelopStoryState` import removed. Story 14.4's own deliverables
(the descriptor contract, the factory, the `pipelines/develop-story/` layer) genuinely do **not** exist
yet, so it is correctly un-implemented and ready to resume.

The blocker's clearance, however, **moved the ground under Task 3**. 14.3.1 retyped the gate steps +
`resume-run.ts` onto the **composed `WorkItemPipelineState`**, not the **base `PipelineState`** that
Task 3 targets. So Task 3's import-removal half is already done while its genericisation goal is unmet —
and the story text now contradicts the as-built code. 14.3.1 also explicitly handed off deferred debt
(D2/D3: 7 steps importing `agents/develop-story/*`, 9 importing `tools/develop-story/*`, plus
`work-item-extension.ts`'s `qaGateSchema` import) that 14.4's scope did not enumerate.

**Critical Issues:** 0 🚨
**Important Issues:** 3 ⚠️
**Optional Improvements:** 2 💡

**User Clarifications:** 3 questions asked and answered
**Implementation Readiness:** 8.5/10 (post-fix)
**Recommendation:** ✅ READY TO IMPLEMENT (after the documentation fixes applied by this review)

---

## User Decisions & Clarifications

### Unified Question Point: Consolidated Clarifications

**Q1: How should Task 3 be reframed now that 14.3.1 removed the `DevelopStoryState` import and retyped onto the composed `WorkItemPipelineState` (not base `PipelineState`)?**

- **User Decision**: **Narrow to base `PipelineState`** — keep 14.4's original design intent.
- **Impact**: Task 3 rewritten to (a) record that the `DevelopStoryState`→removal half is done, and
  (b) make the remaining work the narrowing of the two gate steps from `WorkItemPipelineState` to base
  `PipelineState` (all five gate fields verified present in base). resume-run's `snapshotState` narrow is
  marked "confirm during implementation" because it carries the full composed state.

**Q2: Story 14.3.1 is merged + accepted — unblock 14.4?**

- **User Decision**: **Revert to Ready for Development.**
- **Impact**: Frontmatter `status` and the `## Status` section updated; Blocked note rewritten as an
  Unblocked note recording the 14.3.1 clearance; Change Log entry added.

**Q3: Should 14.4 document 14.3.1's deferred D2/D3 debt and the 14.4-vs-14.5 ownership split?**

- **User Decision**: **Add to scope + Known Limitations.**
- **Impact**: A "Story 14.3.1" bullet added to Previous Story Insights; the Layering invariant section
  notes the inherited `agents/develop-story/*` + `tools/develop-story/*` imports that the Task 7 grep does
  not catch; Known Limitations enumerates what 14.4 resolves via `descriptor.agents`/`artifactNaming` vs.
  what stays for 14.5.

---

## 1. Template Structure Compliance

**Status:** PASS

All required sections present (Status, Story, AC, Tasks, Dev Notes, Testing, Manual Testing, Change Log,
Dev Agent Record placeholders via QA Handoff, QA Report, Bug Reports). File naming follows
`story.14.4.descriptor-and-factory.md` (dots as structural separators, hyphens within name). Title uses
the canonical bracket form. GitHub issue linkage present and consistent (`github_issue: 168`, body link
`[#168]`, parent epic `[#163]`). No unfilled placeholders in core sections (QA Handoff template brackets
are expected pre-implementation).

### Issues
None.

---

## 2. Epic Alignment

**Status:** ALIGNED

Epic 14 correctly lists Story 14.4 (descriptor + factory + re-express develop-story), now shows it Blocked
by 14.3.1, and records the 14.3.1 insertion in its execution-order note. The story frontmatter dependency
list correctly includes `story.14.3.1.relocate-genericize-spine-steps`. ACs and IV items match the epic's
Story 14.4 section.

### Issues
None blocking. (Status will move to "Ready for Development" via this review; epic table may want a matching
status nudge in a later docs-truth pass — out of scope here.)

---

## 3. Technical Accuracy

**Status:** ISSUES FOUND (1 important)
**Hallucinations Detected:** 0

All PRD citations verified accurate against the source: FR2 contract shape (lines 146–149), FR3 factory
(150–153), FR4 re-expression (154–156), CR1 (189–191), CR2 (192–194), NFR4 (179–181), NFR5 (182–183), and
the system-topology layering (257–300, 296–300) all match. No invented contract fields, paths, or
behaviours. The layering grep regex (review.1's fix) is correct.

### Issues

#### Important

- **⚠️ ISSUE-1 (Important): Task 3 description contradicts the as-built code.** Task 3 instructs the
  developer to "re-point gate steps + `resume-run.ts` off `DevelopStoryState` onto the base
  `PipelineState`." But on the current branch (post-14.3.1) those three files **already** import
  `WorkItemPipelineState` (the composed schema) from `../state/work-item-extension` — the `DevelopStoryState`
  import is gone. A developer following Task 3 verbatim would find step 1 already done and step 2's "base
  PipelineState" target inconsistent with what 14.3.1 actually chose.
  - **Location:** Task 3 (lines 157–173); echoed in Task 7 grep bullet (219–220), Layering invariant
    (297–299), and QA checklist (501).
  - **Evidence:** `approval-gate-step.ts:1`, `on-halt-gate-step.ts:1`, `resume-run.ts:11` all
    `import type { WorkItemPipelineState } from '../state/work-item-extension'`.
  - **Recommendation:** Reframe per Q1 — record the removal half as done; make the remaining work the
    narrow from `WorkItemPipelineState` → base `PipelineState` (gate fields confirmed in base). **(applied)**

#### Optional

- **💡 ISSUE-4 (Optional): Spec count — PRD says 56, story says 57.** The story's 57 is correct (verified:
  57 `*.spec.ts` files on the branch). The PRD baseline is stale at 56. This is a PRD-side documentation
  drift, not a story defect; out of scope for this story but worth a note in the docs-truth pass.
  - **Recommendation:** No story change. Flag PRD for the docs-truth pass.

---

## 4. Completeness & Gaps

**Status:** GAPS FOUND (1 important)

Dev Notes are exceptionally complete: Decomposition table, the open loop-body decision (A vs B), the
layering invariant with the grep, File Locations, Testing Requirements, Manual Testing, Edge Cases,
Rollback, Technical Constraints, ADR-0001 invariants. AC→task mapping is sound (every AC referenced by
tasks; IVs mapped to Tasks 6–7).

### Issues

#### Important

- **⚠️ ISSUE-2 (Important): 14.3.1's deferred D2/D3 debt is not enumerated in 14.4's scope.** 14.3.1
  relocated the spine steps into `pipeline/` but left **7 steps importing `agents/develop-story/*`**,
  **9 importing `tools/develop-story/*`**, and `pipeline/state/work-item-extension.ts:8` importing
  `qaGateSchema` from `agents/develop-story/qa-gate-output.ts`. These are story→generic-layer imports that
  the Task 7 grep does **not** catch (it matches only `pipelines/` and `workflows/develop-story`). 14.4
  resolves the *agent* coupling via `descriptor.agents` and the *naming/tool* coupling via
  `descriptor.artifactNaming`, but the story does not state the inherited starting point or the
  14.4-vs-14.5 split, so a developer (or QA) could either miss the seams or wrongly flag them as
  violations.
  - **Location:** Dev Notes (Previous Story Insights ~233–250; Layering invariant ~288–313); QA Handoff
    Known Limitations (~486–491).
  - **Recommendation:** Per Q3 — add a 14.3.1 insight bullet, a note in the Layering invariant that the
    inherited `agents/develop-story/*` + `tools/develop-story/*` imports exist and are not grep-caught,
    and a Known Limitations entry on the 14.4/14.5 split. **(applied)**

---

## 5. Consistency & Conflicts

**Status:** CONFLICTS FOUND (1 important — same root as ISSUE-1)

### Issues

#### Important

- **⚠️ ISSUE-3 (Important): Status says "Blocked" but the blocker is cleared.** Status section and
  frontmatter mark the story Blocked by 14.3.1, which is merged + accepted. The Blocked note describes
  the pre-14.3.1 world ("all 18 spine wrappers still live in `workflows/develop-story/steps/`") that no
  longer holds.
  - **Location:** Frontmatter `status: "Blocked"` (line 6); `## Status` (46–60).
  - **Recommendation:** Per Q2 — revert to "Ready for Development"; rewrite the Blocked note as an
    Unblocked note recording the 14.3.1 clearance and the Task 3 reframe. **(applied)**

Internal consistency is otherwise strong: ACs ↔ Story Statement ↔ tasks ↔ Dev Notes align; file paths
consistent; layering invariant coherent.

---

## 6. Quality & Clarity

**Clarity Scores:**

- Story Statement: 9/10
- Acceptance Criteria: 9/10 (specific, measurable, source-traced)
- Tasks/Subtasks: 8/10 (Task 3 was stale pre-fix; now reframed)
- Dev Notes: 9/10 (thorough; Decomposition judgment well-framed)
- Testing Guidance: 9/10 (proof bar explicit; strip-types constraint correctly handled)

**Overall Clarity:** 9/10

No ambiguous/unmeasurable ACs. Scope is bounded and not oversized (7 tasks, single PR, code-only). No
split recommended. No UI → no wireframe/diagram needed (Steps 6.5/6.6 N/A: this is a deterministic
workflow refactor with no embedded Mermaid and no UI).

---

## 7. Previous Story Context

**Status:** ISSUES FOUND (continuity update needed — folded into ISSUE-2)

The story correctly carries 14.1/14.2/14.3 insights but predated 14.3.1's landing. Continuity now requires
a 14.3.1 bullet (what it delivered; the D2/D3 handoff; the `WorkItemPipelineState` retyping that reframes
Task 3). **(applied)**

---

## 8. Summary of Recommendations

### Must Fix (Critical) — 0
None.

### Should Fix (Important) — 3
1. **ISSUE-1** — Reframe Task 3: removal half done; remaining work is narrow `WorkItemPipelineState` →
   base `PipelineState`. **✅ applied**
2. **ISSUE-2** — Document 14.3.1's D2/D3 deferred debt + the 14.4/14.5 split. **✅ applied**
3. **ISSUE-3** — Unblock: status → Ready for Development; rewrite Blocked note; Change Log entry.
   **✅ applied**

### Consider (Optional) — 2
1. **ISSUE-4** — PRD spec count 56→57 (PRD-side; docs-truth pass). ⏭️ out of scope (noted only).
2. Epic 14 status table could mirror the unblock in a later docs-truth pass. ⏭️ out of scope.

---

## Implementation Readiness Assessment

**Score:** 8.5/10

**Scoring Breakdown:**

- Template Compliance: 10/10
- Epic Alignment: 9/10
- Technical Accuracy: 8/10 (Task 3 contradicted as-built code pre-fix)
- Completeness: 8/10 (D2/D3 handoff undocumented pre-fix)
- Consistency: 8/10 (Blocked vs cleared blocker pre-fix)
- Quality & Clarity: 9/10
- Previous Story Continuity: 9/10

**Floor gate:** Not triggered (Technical Accuracy 8 ≥ 6; Completeness 8 ≥ 6).

**Confidence Level for Successful Implementation:** High

**Recommendation:** ✅ **READY TO IMPLEMENT** — after the three Important documentation fixes (all applied
by this review). The design is sound, all PRD claims verified, the blocker is cleared, and the as-built
seam state is now accurately reflected.

**Justification:** No critical issues; the only material problems were documentation staleness introduced
by 14.3.1 landing, which this review corrected. The factory/descriptor/re-expression design is unchanged
and well-specified.

---

## Next Steps

1. Story is unblocked and Ready for Development. Run `/develop-story` (or resume the prior run) to build
   the contract + factory + `storyDescriptor` and re-express `developStoryWorkflow`.
2. Honour the reframed Task 3: narrow the two gate steps to base `PipelineState`; confirm the resume-run
   `snapshotState` narrow-vs-parameterize decision against byte-identical suspend/resume payloads (IV3).
3. Track the inherited D2/D3 seams — resolve agent coupling via `descriptor.agents`; resolve naming/tool
   coupling via `descriptor.artifactNaming`; leave the rest for 14.5 per Known Limitations.

---

## Review Metadata

- **Reviewer:** review-story (interactive, re-review #2)
- **Review Date:** 2026-06-15
- **Review Depth:** Standard
- **Story File:** `story.14.4.descriptor-and-factory.md`
- **Parent Epic:** `epic.14.pipeline-framework-extraction.md`
- **Precursor verified:** `story.14.3.1.relocate-genericize-spine-steps` (accepted, PR #180)
- **Architecture Docs Consulted:** PRD `prd.pipeline-framework.md` (FR2–FR4, CR1–CR2, NFR4–NFR5, topology);
  `pipeline/state/pipeline-state.ts`, `pipeline/state/work-item-extension.ts`, the gate steps,
  `pipeline/workspace/resume-run.ts`.
