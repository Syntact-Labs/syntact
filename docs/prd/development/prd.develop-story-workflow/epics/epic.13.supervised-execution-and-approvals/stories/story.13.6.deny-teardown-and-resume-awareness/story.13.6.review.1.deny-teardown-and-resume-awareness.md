# Story Review Report: Story 13.6 — Deny/abort teardown + resume-detector awareness

**Reviewed:** 2026-06-12
**Review Depth:** Standard
**Story Status:** Draft
**Overall Assessment:** EXCELLENT

---

## Executive Summary

Story 13.6 is a high-quality, exceptionally well-sourced durability-composition story. All twelve technical
claims about the existing codebase were verified against the actual source and **confirmed**. The single
substantive issue is a factual inaccuracy in Dev Notes: `state.suspendedFor='approval'` is written by **two**
gate steps (`approval-gate-step.ts` *and* `on-halt-gate-step.ts`), not just one as the story asserts — which
means the new re-present branch will also (correctly) fire for on-halt suspends, a behaviour the story never
acknowledges.

**Critical Issues:** 0 🚨
**Important Issues:** 1 ⚠️
**Optional Improvements:** 2 💡

**User Clarifications:** 2 questions asked and answered
**Implementation Readiness:** 9/10
**Recommendation:** READY TO IMPLEMENT (after the one Important Dev Notes correction, which is being applied)

---

## User Decisions & Clarifications

### Unified Question Point: Consolidated Clarifications

**Q1: Output format?**
- **User Decision:** Comprehensive report
- **Impact:** This report saved to `story.13.6.review.1.deny-teardown-and-resume-awareness.md`.

**Q2: How to handle the on-halt co-writer of `suspendedFor='approval'`?**
- **User Decision:** Correct the notes and embrace on-halt — fix the false "only approval-gate writes it"
  claim and document that the discriminator intentionally re-presents BOTH approval and on-halt suspends
  (the desirable behaviour); optionally add an on-halt re-present assertion to the harness.
- **Impact:** Dev Notes "Previous Story Insights" + "Design decision" sections are corrected to name
  `on-halt-gate-step.ts` as a co-writer and to state that re-presenting on-halt suspends is intended. The
  discriminator design is unchanged (keying on `suspendedFor==='approval'` already covers both gates).

---

## 1. Template Structure Compliance

**Status:** PASS

All required sections present: Status, Story, Acceptance Criteria, Tasks/Subtasks, Dev Notes (with Testing,
Manual Testing Steps, Data Models, API Specifications, File Locations, Rollback Plan, Technical Constraints),
Change Log, Dev Agent Record, QA Handoff, QA Report, Bug Reports.

- Filename follows convention (`story.13.6.deny-teardown-and-resume-awareness.md`, DOTS as separators). ✅
- `github_issue: 141` present; body cross-reference links to `#141` and parent epic `#49` present. ✅
- Story Statement uses As a / I want / So that. ACs numbered. Tasks use checkboxes with AC tags. Change Log
  is a table. ✅
- `estimated_effort_hours: 8` present — consistent with rubric (5 ACs, 5 tasks, medium risk). ✅

No placeholders in core sections (the `_To be filled by the dev agent._` markers are template-correct for the
unfilled Dev Agent Record).

### Recommendations
None.

---

## 2. Epic Alignment

**Status:** ALIGNED

The story's ACs are a faithful, more-detailed expansion of the epic's Story 13.6 acceptance criteria
(epic.13 lines 257–273):

| Epic clause | Story AC |
|---|---|
| deny/abort → `bail()` + FR23 clean teardown (dir removed, sandbox torn down) | AC1 + IV1 |
| resume-detector distinguishes approval (`re-present`) vs durability (`continue`) | AC2 + IV2/IV4 |
| cold resume re-materializes then re-presents | AC3 + IV3 |
| existing workflows unaffected; `tsc --noEmit` clean | IV5 |

Scope is exactly one epic story item; no scope creep. Dependencies (`13.1`, `13.2`) are declared in
frontmatter and reflected throughout Dev Notes. Maps directly to epic Risk Mitigation (c): *"corrupts resume
by skipping a re-presented approval or leaking a working dir on deny."*

### Recommendations
None.

---

## 3. Technical Accuracy

**Status:** ISSUES FOUND (1 Important, 1 Optional)
**Hallucinations Detected:** 0 (no invented APIs, libraries, or files)

A full anti-hallucination sweep verified all 12 cited code anchors against the actual source. Every file,
function signature, and behaviour claim is accurate. Source discipline is exemplary.

### Important

- **False provenance claim — `suspendedFor` is written by two gates, not one.** Dev Notes › Previous Story
  Insights states: *"No code reads `state.suspendedFor` outside the gate primitive today (verified: only
  `approval-gate-step.ts` writes it … This story is the **first reader**)."*
  - **Evidence:** `src/mastra/workflows/develop-story/on-halt-gate-step.ts:92` sets `suspendedFor: 'approval'`
    and `:95` sets `pendingApproval` (Story 13.4's on-halt gate) — the *same* markers the approval gate sets.
    Its resume pass clears both at `:110–111`.
  - **Impact:** The new `classifyResumeSuspend`/`isApprovalSuspend` discriminator keys on
    `suspendedFor==='approval' && pendingApproval`, so the re-present branch will **also fire for on-halt
    suspends**. This is the correct, desirable outcome (you don't want to silently skip a re-presented
    on-halt escalation either) — but the story frames the seam as approval-gate-only and never mentions
    on-halt as a co-writer, which could mislead the dev agent about the discriminator's true scope.
  - **Recommendation (per Q2 decision):** Correct the claim and document that on-halt is a co-writer of
    `suspendedFor='approval'` and is intentionally covered by the same re-present branch. Optionally add an
    on-halt re-present assertion to `resume-represent.harness.ts`.

### Optional

- **Minor cited line drift** (non-blocking; the anchors still resolve to the right symbols):
  - `approval-gate-step.ts:82` is cited as where `terminalReason` is set; the actual resume-pass set is at
    `:99` (the function spans `63–104`; `suspendedFor='approval'` is set at `:76`).
  - `approval-gate-step.harness.ts:200-221` for the cleanup assertions; the actual `classifyCleanup`
    assertion block is `218–221`.
  - These are cosmetic and don't affect implementation.

### Recommendations
1. Apply the Q2 Dev Notes correction (Important).
2. (Optional) Tighten the two drifted line references during implementation.

---

## 4. Completeness & Gaps

**Status:** COMPLETE (1 minor gap)

- **AC ↔ Task ↔ IV mapping is complete.** AC1→Task 3/IV1; AC2→Task 1+2/IV2,IV4; AC3→Task 2+4/IV3; NFR8 +
  baseline→Task 5/IV5. No orphaned ACs.
- **Dev Notes are implementation-grade** — exact file paths, the new function signatures, the composed
  (already-built) operators with line anchors, the strip-types boundary, and a Rollback Plan. A developer
  could implement without external doc reads.
- **Testing section is specific** — dual strategy (spec under `npm test`, harnesses under `tsx`), per-IV
  assertions, NFR8 secret-leak check, `tsc --noEmit` gate.
- **Manual Testing Steps present and appropriate** — correctly reframed for a headless workflow (running the
  harnesses + `tsc`, with an optional Studio live check).

### Minor gap (Optional)
- **on-halt re-present is untested.** Given on-halt also sets `suspendedFor='approval'`, an explicit harness
  assertion that an on-halt cold-resume also re-presents would close the coverage the corrected scope opens.
  Per Q2 this is offered as optional.

### Recommendations
1. (Optional) Add an on-halt re-present assertion to `resume-represent.harness.ts`.

---

## 5. Consistency & Conflicts

**Status:** CONSISTENT

- Internal consistency is strong: ACs ↔ tasks ↔ IVs ↔ Data Models ↔ File Locations all agree on names,
  paths, and the additive-only contract (`index.ts` untouched, no schema reshape).
- The "re-present = preserve-and-re-suspend, never re-dispatch" design is stated consistently across the
  Design Decision section, Task 2, the Flow, and Edge Cases.
- The only consistency wrinkle is the same on-halt omission flagged in §3 — the "first reader / single
  writer" mental model is internally consistent but factually incomplete. Corrected per Q2.

### Recommendations
None beyond the §3 fix.

---

## 6. Quality & Clarity

**Clarity Scores:**
- Story Statement: 9/10
- Acceptance Criteria: 10/10 (Given/When/Then, each AC paired with a concrete IV)
- Tasks/Subtasks: 9/10 (specific files, exact signatures, source anchors)
- Dev Notes: 9/10 (docked one point for the on-halt inaccuracy)
- Testing Guidance: 9/10

**Overall Clarity:** 9/10

- The embedded Mermaid flowchart is present, syntactically sound, and matches the prose (deny/abort
  teardown branch + cold-resume re-present branch + autonomous baseline). No diagram issues.
- Not a UI story — no wireframe needed.
- Scope is right-sized for one story (5 tasks, all additive, single feat commit). No split recommended.

### Recommendations
None.

---

## 7. Previous Story Context

**Status:** CONSISTENT (with the §3 correction)

The story explicitly composes Stories 13.1/13.2 (gate primitive), 13.4 (on-halt gate), 13.5 (transport +
audit), and Epic-11 cleanup/resume machinery. It correctly carries forward the 13.2 learnings (`bail()`
finishes as `status:'success'` in `@mastra/core 1.38.0`; assert the teardown *effect*, not the status label).
The one continuity miss is not recognising that **Story 13.4's on-halt gate** is a second writer of the very
field this story keys on — corrected per Q2.

---

## 8. Summary of Recommendations

### Must Fix (Critical) — 0
None.

### Should Fix (Important) — 1
1. Correct the Dev Notes provenance claim: `on-halt-gate-step.ts` also writes `suspendedFor='approval'` +
   `pendingApproval`; document that the discriminator intentionally re-presents both approval and on-halt
   suspends.

### Consider (Optional) — 2
1. Add an on-halt re-present assertion to `resume-represent.harness.ts`.
2. Tighten the two drifted line citations (`approval-gate-step.ts:82`→`:99`; harness `200-221`→`218-221`).

---

## Implementation Readiness Assessment

**Score:** 9/10

**Scoring Breakdown:**
- Template Compliance: 10/10
- Epic Alignment: 10/10
- Technical Accuracy: 8/10
- Completeness: 9/10
- Consistency: 9/10
- Quality & Clarity: 9/10
- Previous Story Continuity: 9/10

**Confidence Level for Successful Implementation:** High

**Recommendation:** ✅ **READY TO IMPLEMENT**

**Justification:** Score ≥ 8 with zero critical issues and verified source discipline across all 12 cited
anchors. The single Important issue is a documentation accuracy correction (being applied), not an
implementation blocker — the discriminator design already handles the on-halt case correctly.

---

## Next Steps

Story is ready for implementation. Developer should:
1. Read Dev Notes thoroughly (now including the on-halt co-writer note).
2. Follow Tasks 1→5 in order; keep the `index.ts`/spine byte-identical except the additive branch + helper.
3. Treat the on-halt re-present coverage (optional harness assertion) as a nice-to-have.

---

## Review Metadata

- **Reviewer:** Claude (review-story, interactive)
- **Review Date:** 2026-06-12
- **Review Depth:** Standard
- **Story File:** docs/prd/development/prd.develop-story-workflow/epics/epic.13.supervised-execution-and-approvals/stories/story.13.6.deny-teardown-and-resume-awareness/story.13.6.deny-teardown-and-resume-awareness.md
- **Parent Epic:** epic.13.supervised-execution-and-approvals.md
- **Architecture Docs Consulted:** src/mastra/workflows/develop-story/{resume-gate-decision,resume-detector-gate-step,approval-gate-step,on-halt-gate-step,state}.ts; src/mastra/workspace/develop-story/{cleanup,resume-run,re-materialize}.ts; src/mastra/index.ts
