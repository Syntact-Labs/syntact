# Story Review Report: Story 10.1 — Linear `.then()` wiring of Phase -1 → Phase 0 → stages 1→8

**Reviewed:** 2026-06-10
**Review Depth:** Standard (with thorough anti-hallucination verification against the live codebase)
**Story Status:** Draft
**Overall Assessment:** EXCELLENT

> **Implementation Status**: ✅ All recommendations implemented — 2026-06-10

---

## Executive Summary

Story 10.1 wires the full `develop-story` pipeline as a linear `.then()` spine. It is an unusually well-grounded story: every one of its 25 concrete claims about existing files, exports, tool signatures, agent output schemas, and the `@mastra/core` workflow API was verified against the actual codebase and `node_modules`. Only one factual inaccuracy was found (a wrong symbol name in a reference table), and it is already contradicted by the correct usage in the actionable task. No blocking hallucinations.

**Critical Issues:** 0 🚨
**Important Issues:** 2 ⚠️ (both applied)
**Optional Improvements:** 2 💡 (both applied)

**User Clarifications:** 2 questions asked (output format; apply-fixes scope) — no design ambiguity required user input.
**Implementation Readiness:** 9/10
**Recommendation:** ✅ READY TO IMPLEMENT

---

## User Decisions & Clarifications

### Unified Question Point: Consolidated Clarifications

**Q1: Output format?**
- **User Decision:** Comprehensive report file.
- **Impact:** This report saved; story marked with Review status line.

**Q2: Apply the 4 minor doc fixes now?**
- **User Decision:** Apply all 4 fixes.
- **Impact:** All findings (#1–#4) corrected in the story document; Change Log entry added (v1.1).

_No content-level clarifying questions were needed — all findings were mechanical doc corrections with a single correct answer verifiable against the codebase._

---

## 1. Template Structure Compliance

**Status:** PASS

All required sections present: Status, Story (As a / I want / So that), Acceptance Criteria (Given/When/Then + IV1–IV4), Tasks/Subtasks (checkbox format, AC-tagged), Dev Notes (with Testing + Manual Testing Steps subsections), QA Handoff, QA Report, Bug Reports, Change Log. Frontmatter complete (`epic`, `epic_number`, `story_number`, `title`, `status`, `priority`, `risk_level`, `estimated_effort_hours: 16`, `dependencies`, `github_issue: 103`). File naming follows `story.10.1.<name>.md` with DOTS as structural separators. No unfilled placeholders in core sections (QA Handoff `[Date]`/`[Name]` placeholders are expected pre-implementation).

### Issues
None.

---

## 2. Epic Alignment

**Status:** ALIGNED

The story maps to Epic 10's relative Story 5.1 (`prd_source` documents the PRD-relative→story renumbering 5.1–5.5 → 10.1–10.5). Epic 10's objective — "Wire the `developStoryWorkflow` spine: sequence Phase -1 → Phase 0 → the eight numbered stages with typed state carried between them" — is exactly this story's scope. The conditional review-skip branch and the two bounded loops are explicitly deferred to Stories 10.2/10.3/10.4 (called out in Task notes), so scope is correctly bounded to the linear spine. Dependencies on Epics 6/7/8/9/12 are enumerated in frontmatter and verified present.

### Issues
None.

---

## 3. Technical Accuracy

**Status:** ACCURATE
**Hallucinations Detected:** 0 (1 wrong symbol name, self-corrected within the story)

Verified against the live codebase and `node_modules/@mastra/core`:

- **Existing files** — all confirmed with correct step ids: `parse-repo-url`, `provision`, `bind-sandbox`, `resolve-credentials`, `rematerialize-gate`, `resolve-tracker`; `createCleanupHooks()` returns `{ onFinish, onError }`.
- **Tool signatures** — `branchTool` input `{ epicBranch, storyBranch, baseBranch }` ✓; `commitPushTool` input `{ type, scope?, description, branch, reportPath?, dryRun }` ✓; `openPRHook(adapter, log, { head, base, title, body })` ✓; `closeIssueHook(adapter, log, { issueRef })` ✓; `signalStartHook(adapter, log, { issueRef })` ✓.
- **Agent output schemas** — `reviewOutputSchema.halt.{ shouldHalt, reason }` ✓; `developOutputSchema.blocker.{ halted, reason }` ✓; `finaliseOutputSchema.blocker` ✓; `qaFixOutputSchema` ✓; `commitOutputSchema` ✓; `prBodyOutputSchema = z.object({ prBody: z.string() })` ✓; `review-agent.ts` and `pr-body-summariser-agent.ts` re-export their schemas ✓.
- **FR21 seam** — `repoRoot(requestContext)` is the real export in `tools/develop-story/repo-root.ts` (function form, not a method); `noTrackerAdapter` exists in `tracker/resolve-tracker.ts` ✓.
- **Workflow API** — `@mastra/core@^1.38.0` ✓; `.then` / `.branch` / `.dountil` / `.dowhile` / `.commit` all defined in `workflows/workflow.d.ts` (lines 183/224/229/228) ✓; no `maxIterations` on `.dountil` (story correctly states this) ✓; `onFinish`/`onError` constructor callbacks exist ✓.
- **Registration** — `index.ts` currently has no `workflows:` key; `developStoryWorkflow` not yet registered → additive registration in Task 14 is correct ✓.
- **state.ts** — currently has `storyBranch`, `terminalReason`, `workingDir`, etc.; lacks the 6 new fields → Task 4's additive extension is correct ✓.

### Issues

#### Important (applied)
- **Wrong symbol name in reference table** — Dev Notes "What already exists" table listed `qa-gate-output.ts | qaGateOutputSchema`. The actual export is **`qaAgentOutputSchema`** (the file also exports a nested `qaGateSchema`, but not `qaGateOutputSchema`). Task 9 already imported the correct `qaAgentOutputSchema`, so this was an internal contradiction confined to the table.
  - **Fix applied:** table entry corrected to `qaAgentOutputSchema (agent-output wrapper; also exports nested qaGateSchema)`.

#### Optional (applied)
- **`repoRoot` form** — table described `branchTool` as `ensureBranches() via requestContext.repoRoot()` (method form); the real seam is the function `repoRoot(requestContext)`.
  - **Fix applied:** reworded to "via the `repoRoot(requestContext)` seam".

---

## 4. Completeness & Gaps

**Status:** COMPLETE

- **AC → task mapping** — `main`, `IV1`, `IV2`, `IV3`, `IV4` each covered: IV1 → Tasks 8 & 15; IV2 → Tasks 1 & 14; IV3 → Tasks 1/4/13/14; IV4 → Tasks 1 & 13. No orphaned criteria.
- **File locations** — all new and existing paths are concrete and absolute-from-repo-root; "What exists / What does NOT exist" inventory is explicit.
- **Testing** — strip-types runner constraint documented; testable surface (state schema round-trip, `resolveStoryRef` pure helper) separated from `tsc --noEmit`-only modules; co-located spec path specified.
- **Manual Testing Steps** — present with Prerequisites, Navigation Path (Studio), per-IV Verification Steps, and Edge Cases/Key Risks. Appropriate for a backend/Studio story.
- **Rollback Plan & Compatibility Constraints** — both present and accurate (additive registration, no DB/schema/dependency changes).

### Issues
None blocking. `estimated_effort_hours: 16` is present and consistent with 15 tasks at high risk.

---

## 5. Consistency & Conflicts

**Status:** CONSISTENT (after fixes)

### Issues

#### Important (applied)
- **Contradictory construction guidance** — the "`createWorkflow` construction pattern" Dev Notes block contained a stream-of-consciousness `Wait — …` self-correction presenting two different construction forms (bare-step-first vs `createWorkflow({...}).then(...)`). This risked a developer copying the wrong (first) form.
  - **Fix applied:** replaced with a single authoritative description of the verified Option A pattern (`createWorkflow({...}).then(step)…commit()`), with a pointer to the real `workflows/workflow.d.ts` for signature re-confirmation. This now matches the plan file's Task 1 and Task 13 chain.

#### Optional (applied)
- **`.branch` operator wording** — line described conditions as "mutually exclusive — branch runs EVERY matching branch", which is self-contradictory. Not exercised by 10.1 (linear only) but inherited by 10.2.
  - **Fix applied:** clarified that conditions are evaluated independently, every match runs, and authors must keep conditions disjoint for single-path routing.

---

## 6. Quality & Clarity

**Clarity Scores:**
- Story Statement: 10/10
- Acceptance Criteria: 9/10 (Given/When/Then + IVs are specific and testable)
- Tasks/Subtasks: 10/10 (granular, AC-tagged, each with file path + verification)
- Dev Notes: 9/10 (excellent grounding; the two doc inconsistencies above were the only detractors, now fixed)
- Testing Guidance: 9/10

**Overall Clarity:** 9/10

The story is self-contained: a competent developer can implement it from the Dev Notes + co-located plan without external reading. Scope is single-purpose (linear spine) and bounded at ~15 tasks — large but cohesive and not a split candidate (all tasks ship one workflow registration together).

### Issues
None remaining.

---

## 7. Previous Story Context

**Status:** CONSISTENT

The "Previous Story Insights" section correctly carries Story 9.7's conventions: 7 analysis agents registered as named exports; pure `*-output.ts` schema modules free of `@mastra/core` imports for the strip-types runner; `structuredOutput` as a `.generate()` execution option (not a constructor field); agent files cannot have co-located `.spec.ts`. These match the verified codebase state.

---

## 8. Summary of Recommendations

### Must Fix (Critical) — 0
None.

### Should Fix (Important) — 2 ✅ applied
1. ✅ Correct `qaGateOutputSchema` → `qaAgentOutputSchema` in the Dev Notes "What already exists" table.
2. ✅ Replace the contradictory `Wait —` `createWorkflow` construction passage with the single verified Option A pattern.

### Consider (Optional) — 2 ✅ applied
1. ✅ Fix the `requestContext.repoRoot()` → `repoRoot(requestContext)` description (line 224).
2. ✅ Clarify the `.branch` "mutually exclusive" wording.

---

## Implementation Readiness Assessment

**Score:** 9/10

**Scoring Breakdown:**
- Template Compliance: 10/10
- Epic Alignment: 10/10
- Technical Accuracy: 9/10
- Completeness: 9/10
- Consistency: 9/10 (post-fix)
- Quality & Clarity: 9/10
- Previous Story Continuity: 10/10

**Confidence Level for Successful Implementation:** High

**Recommendation:** ✅ READY TO IMPLEMENT — score ≥ 8, zero critical issues, all findings applied.

**Justification:** Every external claim was verified against the live codebase; the lone factual error was a reference-table symbol name already contradicted by the correct task instruction, and it has been corrected. The story is complete, internally consistent, correctly scoped to the linear spine, and well-grounded in the actual `@mastra/core@1.38.0` API.

---

## Next Steps

Story is ready for implementation:
1. Read Dev Notes + the co-located plan (`story.10.1.plan.linear-then-spine.md`) before starting.
2. Begin with Task 1 (composition file) → Task 4 (state extension) → Tasks 2/3 (Phase-0 stubs) → Tasks 5–12 (stage shells) → Task 13 (assemble chain) → Task 14 (register) → Task 15 (specs).
3. Re-confirm the `createWorkflow` call-site field names against `node_modules/@mastra/core/dist/workflows/workflow.d.ts` (per the cleaned Dev Notes), as the spike confirmed operators but not exact constructor field names.

---

## Review Metadata

- **Reviewer:** /review-story (interactive)
- **Review Date:** 2026-06-10
- **Review Depth:** Standard + thorough codebase verification
- **Story File:** story.10.1.linear-then-spine.md
- **Parent Epic:** epic.10.control-flow-and-loops.md (GitHub #46)
- **Architecture Docs Consulted:** live codebase (`src/mastra/workflows/develop-story/`, `tools/develop-story/`, `agents/develop-story/`), `node_modules/@mastra/core@1.38.0` workflow `.d.ts`, `package.json`
- **Linked Issue:** GitHub #103
