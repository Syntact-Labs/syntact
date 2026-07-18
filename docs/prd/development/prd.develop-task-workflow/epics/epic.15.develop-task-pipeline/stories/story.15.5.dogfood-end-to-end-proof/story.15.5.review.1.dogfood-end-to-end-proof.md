# Story Review Report: Story 15.5 — Dogfood end-to-end proof (real task run)

**Reviewed:** 2026-06-17
**Review Depth:** Standard
**Story Status:** Draft
**Overall Assessment:** GOOD (near-excellent — minor doc-polish only)

---

## Executive Summary

Story 15.5 is an exemplary, deeply-sourced validation/dogfood story whose prerequisites (15.1–15.4)
are all merged to the epic branch and verified in code: `developTaskWorkflow` is exported and registered
in `src/mastra/index.ts`, the E4 `workItemBranch ?? storyBranch` generalization is live in
`resume-run.ts:115`, and the dogfood subject `task.8` is confirmed undeveloped (`📋 Planned`, no
`feature/task.8.*` branch). The review found **no critical issues** and **two important** doc-accuracy
fixes — chiefly a `resumeDevelopStoryRun(...)` call-shape mismatch between the story body (positional) and
the real single-options-object signature (which the co-located plan and template harness already use
correctly).

**Critical Issues:** 0 🚨
**Important Issues:** 2 ⚠️
**Optional Improvements:** 3 💡

**User Clarifications:** 1 question asked and answered (output format)
**Implementation Readiness:** 9/10
**Recommendation:** READY TO IMPLEMENT (apply the two important doc fixes first — neither blocks the dev)

> **Implementation Status**: ✅ All recommendations implemented (2 important + 2 optional) — 2026-06-17. Applied to the story doc and, for consistency, the co-located plan. (Optional item #3 — re-confirm line anchors at impl time — is advisory, no edit.)

---

## User Decisions & Clarifications

### Unified Question Point: Consolidated Clarifications

No findings required a substantive product/technical *decision* from the user — all are objective
corrections or optional clarity improvements. The only interactive prompt was the Step 0 output-format gate.

**Q1: Output format for this review?**

- **User Decision:** Comprehensive report
- **Impact:** This report is saved to the story directory; the Step 9.5 apply-fixes offer follows.

---

## 1. Template Structure Compliance

**Status:** ISSUES FOUND (one minor)

All required sections are present and correctly structured: Status, Story (As a/I want/So that),
Acceptance Criteria (numbered), Tasks/Subtasks (checkboxes with AC mappings), Dev Notes (with Testing +
Manual Testing Steps subsections), Change Log (table), Dev Agent Record, QA Handoff, QA Report, Bug Reports.
File naming is canonical (`story.15.5.dogfood-end-to-end-proof.md`, dots as structural separators).
Tracker linkage is healthy: `github_issue: 191`, body cross-reference links to `#191` and parent epic `#170`;
issue #191 confirmed OPEN with the correct canonical title `[Story 15.5] …`.

### Issues

#### Critical
- None.

#### Important
- **H1 heading uses the colon form, not the canonical bracket form.** Line 26: `# Story 15.5: Dogfood
  end-to-end proof (real task run)` matches `^\s*Story\s+[\d.\-]+\s*:` — the form `sync-jira-story`'s
  `normaliseStorySummary` strips on push. Blast radius is small here: the GitHub issue title is already
  canonical (`[Story 15.5] …`) and the `title:` frontmatter is the bare descriptive form, so only the local
  H1 is non-conformant. Per the title-format rule this is flagged **Major**; practically it is cosmetic.
  - **Fix:** change the H1 to bracket form, e.g. `# [Story 15.5] Dogfood end-to-end proof (real task run)`.

#### Optional
- None.

### Recommendations

1. **Normalize the H1 to `# [Story 15.5] …`** — keeps the local doc consistent with the already-correct
   tracker title.

---

## 2. Epic Alignment

**Status:** ALIGNED

The story faithfully implements the Epic 15 Story-15.5 AC (epic lines 212–223): an unblocked/undeveloped
remediation task driven resolve→commit through `developTaskWorkflow`, a new
`pipelines/develop-task/*.harness.ts` added to the suite, the run recorded with contract gaps logged as
epic.14 findings (NFR7), and the IV set (suite green unchanged, standalone task-policy issue, shared loop
bounds + gates). The story's central interpretive move — splitting the epic's single "end-to-end" phrase
into a **model-backed dogfood run** (recorded, not in CI) and a **deterministic resume harness** (added to
the suite) — is well-justified against `develop-story-workflow.spec.ts`'s precedent of testing schema +
pure helpers only, and is documented explicitly (story §"Two distinct end-to-end surfaces").

### Issues

- None (no scope expansion beyond the epic; dependencies on 15.1–15.4 + task.8 reservation are documented).

### Recommendations

1. None required.

---

## 3. Technical Accuracy

**Status:** ISSUES FOUND
**Hallucinations Detected:** 0 (no invented APIs/libraries — every named symbol exists in the codebase)

All referenced symbols were verified present: `developTaskWorkflow`, `developTaskStateSchema`,
`developTaskInputSchema`, `resolveTaskStep`, `taskBranchStrategy`, `taskArtifactNaming` (all under
`src/mastra/pipelines/develop-task/`), the three template harnesses, and `resumeDevelopStoryRun` with the
live E4 read at `resume-run.ts:115`. The one real inaccuracy is a call-shape mismatch.

### Issues

#### Critical
- None.

#### Important
- **`resumeDevelopStoryRun(...)` is described positionally throughout the story body, but the actual
  signature takes a single options object.** The real entrypoint is
  `resumeDevelopStoryRun<TResult>(opts: ResumeDevelopStoryRunOptions)` where `workflow` is a *field*
  (`resume-run.ts:61-76, 101-104`), and the template harness calls it as
  `await resumeDevelopStoryRun({ … })` (`resume-represent.harness.ts:253, 349`). The story body uses the
  positional shorthand `resumeDevelopStoryRun(developTaskWorkflow, …)` in **7 places** — lines 77, 111, 138,
  176, 196, and the Dev-Notes harness snippet at 234 (`resumeDevelopStoryRun(developTaskWorkflow, {runId, snapshotState, …})`)
  and 368. The co-located **plan** already uses the correct object form (`plan` Task 2:
  `resumeDevelopStoryRun({ workflow: developTaskWorkflow, runId, snapshotState, outputOptions:{includeState:true} })`).
  - **Risk:** a developer copying the line-234 snippet verbatim writes a call that fails `tsc`.
  - **Fix:** rewrite the body references to the object form, e.g.
    `resumeDevelopStoryRun({ workflow: developTaskWorkflow, runId, snapshotState, … })`. The line-234 snippet
    is the highest priority since it reads as copy-paste source.

#### Optional
- **Line-reference precision (non-blocking).** Citations such as `resume-represent.harness.ts:16-27 / :32-108
  / :52-108` and `resume-run.ts:59-74 / :99-145` are plausible (files are 501 and ~151 lines) and the
  `resume-run.ts` ranges were spot-verified as valid. No action required; re-confirm at implementation time
  if exact anchors matter (project memory: line refs decay).

### Recommendations

1. **Replace the 7 positional `resumeDevelopStoryRun(...)` occurrences with the options-object form**, mirroring
   `resume-represent.harness.ts` and the plan.

---

## 4. Completeness & Gaps

**Status:** COMPLETE (exemplary)

Every AC maps to at least one task (AC1→T1, AC2→T3/T4, AC3→T2, AC4→T5, AC5→T6/T7), tasks carry `(AC: n)`
annotations, file locations are concrete (`src/mastra/pipelines/develop-task/develop-task-resume.harness.ts`),
the Testing section specifies the exact runner (`node --import tsx --test …`) and why (`@mastra/core` won't
load under strip-types), Manual Testing Steps map each AC to a command, and a full Rollback Plan + Technical
Constraints (NFR3/7/8, CR4) are present. `estimated_effort_hours: 8` is set and reasonable for harness +
driven-run + report.

### Issues

#### Critical / Important
- None.

#### Optional
- **AC3 says "resolves a *fixture* task to populate task state," but the concrete harness snippet hardcodes a
  task-shaped snapshot** (`TASK_ID='8'`, `resolvedTaskFile: 'docs/tasks/task.8…'`) without invoking
  `resolveTaskStep` against a fixture task directory — which matches the `resume-represent.harness.ts` pattern
  of seeding the snapshot directly. The wording "resolves a fixture task" overstates what the snippet does.
  - **Recommendation:** reword AC3/Task-2 to "seeds a task-shaped snapshot" (or, if a live resolve is genuinely
    wanted, add a subtask to call `resolveTaskStep` against a committed fixture task dir). The direct-seed
    approach is preferable for determinism + template fidelity.

### Recommendations

1. Optionally align AC3 prose with the direct-seed harness approach.

---

## 5. Consistency & Conflicts

**Status:** CONFLICTS FOUND (minor, doc-only)

### Issues

#### Critical
- None.

#### Important
- **Story body vs. plan disagree on the `resumeDevelopStoryRun` call shape** (see §3). The plan is correct;
  the body should be brought into line.

#### Optional
- **The deterministic harness pins its fixture identity to the *real* dogfood subject (`TASK_ID='8'`,
  `feature/task.8.per-role-model-config`).** AC1 allows substituting `task.13`→`task.9` if `task.8` is started.
  If that substitution happens, the harness's `'8'` constant becomes a stale reference even though the harness
  fixture is logically independent of which task the dogfood develops.
  - **Recommendation:** consider a clearly-synthetic fixture id (e.g. `TASK_ID='harness'`,
    `feature/task.harness.fixture`) so the deterministic harness never needs editing if the dogfood subject
    changes. Low priority — the harness only needs *a* task-shaped branch, not the live one.

### Recommendations

1. Fix the call-shape drift (ties into §3).
2. Optionally decouple the harness fixture id from the live dogfood subject.

---

## 6. Quality & Clarity

**Clarity Scores:**

- Story Statement: 10/10
- Acceptance Criteria: 9/10 (all measurable; AC3 "fixture" wording the only soft spot)
- Tasks/Subtasks: 10/10
- Dev Notes: 9/10 (rich and sourced; the positional API snippet is the one inaccuracy)
- Testing Guidance: 10/10

**Overall Clarity:** 9.5/10

The story is unusually clear: it states what it does *not* build (NFR7 guard), distinguishes the recorded
run from the asserted harness, embeds a correct two-surface mermaid flowchart, and carries a precise
"single most important guard" (no `pipeline/` patch). Scope is appropriately bounded (one harness file +
report); no split is warranted.

### Issues

#### Critical / Important
- None beyond those already captured in §3/§5.

#### Optional
- None additional.

### Recommendations

1. None beyond §3/§5.

---

## 7. Previous Story Context

**Status:** CONSISTENT

15.4's insights are well-incorporated: the E4 `workItemBranch ?? storyBranch` generalization is the
explicit pivot the harness asserts against; the "no full-pipeline spec exists for develop-story either"
discipline is cited to justify the recorded-run/asserted-harness split; the setState-strip constraint
(generic steps read `workItemPipelineStateSchema`, `resolveTaskStep` writes task fields) is carried forward
accurately.

### Issues

- None.

### Recommendations

1. None.

---

## 8. Summary of Recommendations

### Must Fix (Critical) — 0 issues
- None.

### Should Fix (Important) — 2 issues

1. ✅ **Rewrite the 7 positional `resumeDevelopStoryRun(developTaskWorkflow, …)` references to the
   options-object form** `resumeDevelopStoryRun({ workflow: developTaskWorkflow, runId, snapshotState, … })`
   (lines 77, 111, 138, 176, 196, 234, 368) — prioritise the line-234 snippet. Matches `resume-run.ts:101-104`,
   the template harness, and the plan.
2. ✅ **Normalize the H1 heading to bracket form** `# [Story 15.5] Dogfood end-to-end proof (real task run)`
   (line 26).

### Consider (Optional) — 3 items

1. ✅ Reword AC3/Task-2 from "resolves a fixture task" to "seeds a task-shaped snapshot" to match the
   direct-seed harness approach.
2. ✅ Decouple the harness fixture id from the live dogfood subject (`TASK_ID='fixture'`,
   `feature/task.fixture.resume-harness`) so substitution (AC1) never forces a harness edit. Applied to both
   the story snippet and the plan snippet (incl. the snapshot `resolvedTaskFile` fixture path).
3. ⏭️ Re-confirm cited line anchors at implementation time (they decay) — advisory, no edit.

---

## Implementation Readiness Assessment

**Score:** 9/10

**Scoring Breakdown:**

- Template Compliance: 9/10
- Epic Alignment: 10/10
- Technical Accuracy: 8/10
- Completeness: 10/10
- Consistency: 8/10
- Quality & Clarity: 10/10
- Previous Story Continuity: 10/10

**Floor Gate:** Not triggered (Technical Accuracy 8 ≥ 6, Completeness 10 ≥ 6).

**Confidence Level for Successful Implementation:** High

**Recommendation:**

- ✅ **READY TO IMPLEMENT** — score 9/10, zero critical issues. The two important findings are
  documentation-accuracy fixes (call-shape notation + H1 form); neither blocks the developer, because the
  co-located plan and the template harness both carry the correct `resumeDevelopStoryRun({ … })` form. Apply
  them for cleanliness before kicking off.

**Justification:** All structural, alignment, completeness, and continuity dimensions are strong and the
prerequisites are verified live in code; the only deductions are a body-vs-plan API-notation drift and a
cosmetic heading form.

---

## Next Steps

Story is ready for implementation once the two important fixes are applied. The developer should:

1. Apply the `resumeDevelopStoryRun({ … })` object-form correction (esp. the line-234 snippet) and the H1
   bracket-form fix.
2. Re-verify at run time (AC1): `task.8` still `📋 Planned` / no merged `feature/task.8.*`; substitute
   `task.13`→`task.9` and record if started.
3. Author the deterministic harness mirroring `resume-represent.harness.ts` (warm + cold round-trip), then
   drive the model-backed dogfood run resolve→commit and record it as the epic.14 abstraction eval.

---

## Review Metadata

- **Reviewer:** review-story (interactive)
- **Review Date:** 2026-06-17
- **Review Depth:** Standard
- **Story File:** docs/prd/development/prd.develop-task-workflow/epics/epic.15.develop-task-pipeline/stories/story.15.5.dogfood-end-to-end-proof/story.15.5.dogfood-end-to-end-proof.md
- **Parent Epic:** docs/prd/development/prd.develop-task-workflow/epics/epic.15.develop-task-pipeline/epic.15.develop-task-pipeline.md
- **Architecture/Source Consulted:** src/mastra/pipeline/workspace/resume-run.ts; src/mastra/workflows/develop-story/resume-represent.harness.ts; src/mastra/pipelines/develop-task/* (workflow, state, input-schema, resolve-task-step, task-branch-strategy, task-artifact-naming); src/mastra/agents/model-config.ts; docs/tasks/task-registry.md; story.15.5.plan
- **Review Duration:** ~standard
