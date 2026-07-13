# Story Review Report: Story 12.1 — Workflow skeleton + state schema

**Reviewed:** 2026-06-11
**Review Depth:** Standard
**Story Status:** Draft
**Overall Assessment:** EXCELLENT

---

## Executive Summary

Story 12.1 is a tightly-scoped completion story: the `develop-story-workflow` spine, steps, and `input-schema.ts` already ship, and the only source change is adding 8 absent fields (plus one shared enum const) to the deliberately-partial `state.ts`. The review verified the story's many precise source-line citations against the actual code — the central claim (those 8 fields are genuinely absent; `currentStage`/`recommendedStage` present; no `currentStep`) is confirmed exactly, and the 34-field "already present" list matches `state.ts` verbatim. One inaccuracy was found: the story labels the Run-Input Contract a "9-field" schema in several places, but `input-schema.ts` has 8 input fields (the PRD's 9th row, `repoOwner`/`repoName`, is *derived* into state, not input) — and the story's own Manual Testing list enumerates exactly 8.

**Critical Issues:** 0 🚨
**Important Issues:** 1 ⚠️
**Optional Improvements:** 2 💡

**User Clarifications:** 0 (no genuine ambiguity required user input — the single inaccuracy is unambiguous against the code)
**Implementation Readiness:** 9/10
**Recommendation:** READY TO IMPLEMENT (apply the one Important relabel fix)

> **Implementation Status**: ✅ All recommendations implemented — 2026-06-11

---

## User Decisions & Clarifications

### Unified Question Point: Consolidated Clarifications

No clarifying questions were asked. Every finding was resolvable against the source code and PRD without user input — the lone Important issue is a verifiable miscount (story says "9", code and the story's own enumeration say "8"), not an ambiguity with multiple valid resolutions.

---

## 1. Template Structure Compliance

**Status:** PASS

All required sections present: Status, Story (As-a/I-want/So-that), Acceptance Criteria (numbered, with IV1–IV3), Tasks/Subtasks (checkboxes with AC mappings), Dev Notes (with Testing + Manual Testing subsections), Change Log (table), Dev Agent Record, QA Handoff, QA Report, Bug Reports.

- Filename follows `story.{epic}.{story}.{descriptive-name}.md` convention (dots structural, hyphens in name). ✅
- No unfilled placeholders in core sections (the `_To be filled by the dev agent._` / `[Date]` markers in Dev Agent Record and QA Handoff are expected pre-implementation template stubs, not gaps). ✅
- **Tracker linkage:** `github_issue: 124` present in frontmatter; body cross-reference table links `[#124]` and parent epic `[#48]`. Verified live: issue #124 is OPEN, title `[Story 12.1] Workflow skeleton + state schema`, labels `story` + `priority:high`, milestone `Epic 12 — Workflow Foundation & State Model`; epic #48 OPEN. ✅

### Issues
None.

---

## 2. Epic Alignment

**Status:** ALIGNED

Verified against `epic.12.workflow-foundation-and-state-model.md`:

- The epic's "Implementation-state reconciliation (2026-06-11, review #2)" and "Story Completion" sections confirm the story's framing exactly: `developStoryWorkflow` is already registered (`index.ts:48`, via Story 10.1), the skeleton + partial `state.ts` exist, and Story 12.1's job is to "complete the `stateSchema` to carry every State-Model field." ✅
- The "no `current_step` counter" decision (AC3) is explicitly confirmed in the epic (ADR 0001 reference) and in the ADR itself. ✅
- The dependency on Story 12.5 (gating spike) is confirmed in the epic AC preamble and flowchart (`S125 --> S121`). ✅
- The out-of-order build (relative Epics 2–6 / globals 7–11 shipped first and stubbed the foundation) is documented in the epic's numbering note. ✅

### Issues

#### Optional
- The epic states Story 12.1's ACs as narrative "Then" clauses and does not enumerate the 8 field names; the story numbers them AC1–AC4 and lists the fields. This is additive story-level detail, not a conflict — no action required.

---

## 3. Technical Accuracy

**Status:** ISSUES FOUND (1 minor)
**Hallucinations Detected:** 0

The story is exceptionally well-sourced; nearly every claim carries a `[Source: …]` reference with line numbers. Verification results:

| Claim | Verdict |
|---|---|
| `state.ts` lacks `storyDir`, `startedAt`, `tracker`, `trackerIssue`, `approvalGates`, `suspendedFor`, `pendingApproval`, `approvalLog` | ✅ CONFIRMED — none present |
| `currentStage` (string, line 57) + `recommendedStage` (number, line 173) present; no `currentStep` | ✅ CONFIRMED |
| 34-field "already present" list (Dev Notes lines 166–168) | ✅ CONFIRMED — exact match to `state.ts` |
| `develop-story-workflow.ts:90-152` — `createWorkflow({id,inputSchema,outputSchema,stateSchema,options:{onFinish,onError}})` + `.commit()` at 152; all Phase -1 / Phase 0 / Stage 1–8 steps chained | ✅ CONFIRMED |
| `resolve-tracker-step.ts:22-26` routes the live adapter to `requestContext`, not `setState` | ✅ CONFIRMED |
| `index.ts:48` registers `developStoryWorkflow`; `weatherAgent` + composite-store/PinoLogger/Observability/MastraEditor compose unchanged | ✅ CONFIRMED |
| `adr.0001` exists; engine owns step position; manual `current_step` counter is retired non-portable scaffolding | ✅ CONFIRMED |
| `input-schema.ts` `approvalGates` enum = `['review-clarifications','qa-clarifications','pre-finalise','on-halt']` | ✅ CONFIRMED — exact |
| Run-Input Contract is **"9-field"** | ⚠️ INACCURATE — `input-schema.ts` has **8** fields |

#### Important
- **"9-field Run-Input Contract" miscount.** The story states (lines 26-context, 31, 47, AC1 Task 1, Dev Notes lines 202–206) that `inputSchema` carries "the full 9-field Run-Input Contract." The actual `input-schema.ts` defines **8** fields: `repoUrl`, `storyRef`, `credentialsRef`, `baseBranch`, `jiraBaseUrl`, `trackerOverride`, `repoHost`, `approvalGates`. The PRD Run-Input Contract table has 9 *rows*, but one row (`repoOwner` / `repoName`) holds two **derived** fields that the `parse-repo-url` step writes to *state*, not input. This is a labeling miscount, **not** a missing field — and the story does not modify `input-schema.ts` (Task 1 is read-only verification), so it does not block implementation.
  - **Recommendation:** Replace "9-field" with "8-field" everywhere it appears, OR clarify as "8 input fields (+ 2 derived repo fields written to state)." Affected: the opening Context note, AC1 Task 1 third sub-bullet, Dev Notes §API Specifications, and the Manual Testing AC1/AC4 step.

---

## 4. Completeness & Gaps

**Status:** COMPLETE

- **AC→Task mapping:** All four ACs are covered. AC1/AC4 → Task 1 + Task 6; AC2 → Tasks 2, 3, 4; AC3 → Task 5; IV1–IV3 → Task 6. No orphaned ACs. ✅
- **Dev Notes:** Complete — Previous Story Insights, Data Models (with the exact field-additions table and types), API Specifications, File Locations (one file to modify, three read-only), Testing (with justified no-spec rationale), Manual Testing Steps, Rollback Plan, Technical Constraints, Project Structure Notes. ✅
- **File locations:** Concrete and specific (`src/mastra/workflows/develop-story/state.ts`). ✅
- **Testing:** Clear and justified — no `.spec.ts` because `@mastra/core` won't load under `node --experimental-strip-types`; `tsc --noEmit` + Studio is the gate. Matches the project's documented strip-types constraint. ✅
- **Manual Testing Steps:** Present with Prerequisites, Navigation Path, per-AC Verification Steps, and Edge Cases. (This is a headless workflow, not a UI story, but the section is appropriately included for the Studio-render verification.) ✅
- **Effort estimate:** `estimated_effort_hours: 4` present. Reasonable for an 8-field additive edit to one file plus verification; within rubric tolerance — no action.

### Issues
None blocking. (The Manual Testing AC1/AC4 step inherits the "9 fields" wording from §3 — fixing it there fixes it here.)

---

## 5. Consistency & Conflicts

**Status:** CONFLICTS FOUND (1, internal)

#### Important (folded into §3)
- **Internal self-contradiction on field count.** The Manual Testing AC1/AC4 step (story lines 247–250) says the form "shows the **9** Run-Input fields" and then enumerates exactly **8** (`repoUrl / storyRef / credentialsRef / baseBranch / jiraBaseUrl / trackerOverride / repoHost / approvalGates`). A QA tester following this step would count 8 in the Studio form and see the "expect 9" instruction fail. Same root cause and fix as the §3 Important finding.

Everything else is internally consistent: field types in the AC2 narrative, the Dev Notes additions table, and the plan file's code block all agree; `.default([])` vs `.optional()` choices are stated consistently against the State-Model table.

---

## 6. Quality & Clarity

**Clarity Scores:**

- Story Statement: 9/10
- Acceptance Criteria: 9/10 (specific, measurable, each sourced)
- Tasks/Subtasks: 10/10 (actionable, AC-mapped, line-cited)
- Dev Notes: 10/10
- Testing Guidance: 9/10

**Overall Clarity:** 9/10

The story is unusually precise — exact field types, lock-origin aliases, additive-only discipline, and a co-located plan file with the exact code to append. Scope is small and bounded (one file, 8 additive fields); no split recommendation. No embedded Mermaid diagram is needed (the change is a flat schema addition; prose and the additions table convey it fully). No UI/wireframe applicable (headless workflow).

### Issues

#### Optional
- The `pendingApproval.payload: z.unknown()` choice is well-justified in the plan but only implicitly in the story; a one-line note in AC2/Task 4 that the payload is intentionally unconstrained (Epic 13's `resumeSchema` validates per-gate) would pre-empt a reviewer question. Nice-to-have.

---

## 7. Previous Story Context

**Status:** CONSISTENT

The story's "Previous Story Insights" accurately reflect the additive-only convention established by Stories 10.1–11.4 — the labelled `// ── Story N.M ──` blocks are present in `state.ts` at the cited lines (40, 61, 69, 111, 144, 169), and the story commits to the identical pattern for its own `// ── Story 12.1 ──` block. Story 12.5's confirmation of the `stateSchema`/`setState` surface at `@mastra/core 1.38.0` is correctly cited as the precondition. ✅

---

## 8. Summary of Recommendations

### Must Fix (Critical) — 0
None.

### Should Fix (Important) — 1

1. ✅ **Corrected the "9-field" Run-Input Contract miscount → "8-field".** Applied in the opening Context note, the Context paragraph under the Story statement, AC1 Task 1, Dev Notes §API Specifications, and the Manual Testing AC1/AC4 verification step — each now reads "8 (+ 2 derived repo fields in state)".

### Consider (Optional) — 2

1. ✅ Added a one-line note that `pendingApproval.payload` is intentionally `z.unknown()` (validated per-gate by Epic 13's `resumeSchema`) to Task 4.
2. No epic-side action needed for the AC-numbering format difference; noting only for completeness.

---

## Implementation Readiness Assessment

**Score:** 9/10

**Scoring Breakdown:**

- Template Compliance: 10/10
- Epic Alignment: 9/10
- Technical Accuracy: 8/10
- Completeness: 10/10
- Consistency: 8/10
- Quality & Clarity: 9/10
- Previous Story Continuity: 10/10

**Floor gate:** Not triggered (Technical Accuracy 8 ≥ 6, Completeness 10 ≥ 6).

**Confidence Level for Successful Implementation:** High

**Recommendation:** ✅ **READY TO IMPLEMENT**

**Justification:** Zero critical issues, score 9/10, and the sole Important finding is a cosmetic relabel that does not affect the actual implementation (the story doesn't touch `input-schema.ts`). The core technical claim — which 8 fields are absent and must be added — was verified exactly against `state.ts`.

---

## Next Steps

Story is ready for implementation. Before/at develop time:

1. Apply the "9-field" → "8-field" relabel (Important fix above) so the Task-1 checklist and Manual Testing AC1/AC4 step read truthfully.
2. Proceed with the plan file's exact `state.ts` additions (8 fields + `approvalGateEnum` const + `currentStage` supersession comment), additive-only.
3. Verify via `npx tsc --noEmit` (IV2) and `mastra dev` Studio render + Weather Agent (IV1/IV3).

---

## Review Metadata

- **Reviewer:** review-story (interactive)
- **Review Date:** 2026-06-11
- **Review Depth:** Standard
- **Story File:** docs/prd/development/prd.develop-story-workflow/epics/epic.12.workflow-foundation-and-state-model/stories/story.12.1.workflow-skeleton-and-state-schema/story.12.1.workflow-skeleton-and-state-schema.md
- **Parent Epic:** docs/prd/development/prd.develop-story-workflow/epics/epic.12.workflow-foundation-and-state-model/epic.12.workflow-foundation-and-state-model.md
- **Architecture Docs Consulted:** docs/architecture/decisions/adr.0001.pipeline-lifecycle-and-side-effect-ownership.md; PRD §State Model / §Run-Input Contract
- **Code Verified:** state.ts, develop-story-workflow.ts, input-schema.ts, resolve-tracker-step.ts, index.ts
