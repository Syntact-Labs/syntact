# Story Review Report: Story 15.4 — Task agent fragments, descriptor assembly, factory wiring & registration

**Reviewed:** 2026-06-17
**Review Depth:** Standard (with thorough code-verification pass)
**Story Status:** Draft
**Overall Assessment:** GOOD (high quality; a few targeted revisions)

---

## Executive Summary

Story 15.4 is the convergence story for epic 15 — it assembles the 15.1–15.3 seams into `taskDescriptor`, builds the six task agents, wires `developTaskWorkflow = createDevelopPipeline(taskDescriptor)`, registers it additively, and generalizes three shared-layer surfaces (instruction templates / resume branch-read / dev-record write-surface) as additive epic.14 findings. A full anti-hallucination pass against the codebase confirms **every** technical claim and every 15.1/15.2/15.3 dependency actually exists as described. The remaining issues are a design-mechanism gap in the FR8 template generalization (resolved below), one concrete correctness gap (heading case-normalization in the dev-record guard), a title-format nit, and stale source line anchors.

**Critical Issues:** 0 🚨
**Important Issues:** 3 ⚠️
**Optional Improvements:** 3 💡

**User Clarifications:** 1 question asked and answered
**Implementation Readiness:** 8.4/10
**Recommendation:** READY TO IMPLEMENT (apply the Important revisions below first)

> **Implementation Status**: ✅ All three Important recommendations implemented in the story — 2026-06-17 (the three Optional nits left for the dev pass)

---

## User Decisions & Clarifications

### Unified Question Point

**Q1: FR8/AC2 tension — the noun-only template generalization is insufficient for the *review* builder's story-shaped dimensions ("Epic Alignment", "Previous Story Continuity"), which are also locked in the unchangeable seven-category `reviewOutputSchema`.**

- **User Decision:** **Extend fragments to re-label dimensions** — stay within the chosen option (b) (generalize-in-place, single source), but parameterize the review dimension *labels/descriptions* via new `AgentInstructionFragments` fields (not just `workItemNoun`/`criteriaLabel`), keeping the seven `reviewOutputSchema` discriminator **keys** fixed (only human-facing prose changes).
- **Impact:** AC1 and Task 1 must be expanded beyond "add `workItemNoun` + `criteriaLabel`" to also carry review-dimension label fragments (e.g. an `epicAlignmentLabel`/`continuityLabel` pair, or a small `reviewDimensionLabels` map). Task 1's "audit the prose" sub-step must explicitly enumerate the dimension-label literals. The byte-equivalence constraint still holds: `storyAgentFragments` supplies the historical story labels so the develop-story review prose is character-identical. The "do NOT parameterize the seven-category list" guidance in the plan (lines 38–40) needs a caveat: the category *count/keys* stay fixed (schema), but the *labels* become fragment-driven for the two story-shaped dimensions.

---

## 1. Template Structure Compliance

**Status:** ISSUES FOUND (one minor)

### Issues

#### Important

- **Title heading uses the colon form.** Line 24: `# Story 15.4: Task agent fragments, …`. The canonical form is the bracket form `[Story 15.4] …`. (`sync-github-story` prepends `[Story 15.4]` to the GitHub issue title from the descriptive `title:` frontmatter, so this is a local-doc consistency issue rather than a tracker-breaking one — but it is on the skill's explicit checklist.)
  - **Fix:** change the H1 to `# [Story 15.4] Task agent fragments, descriptor assembly, factory wiring & registration` (or a bare descriptive name).

#### Optional

- `Dev Agent Record`, `QA Handoff`, `File List`, etc. carry `[To be populated by dev agent]` placeholders — expected and correct for a Draft story; **not** flagged as gaps.

### Verified clean

- File naming `story.15.4.task-descriptor-assembly-and-wiring.md` ✓ (dots as structural separators, hyphens within the name).
- All required sections present: Status, Story, Acceptance Criteria, Tasks/Subtasks, Dev Notes, Testing, Manual Testing Steps, Change Log, Dev Agent Record, QA Handoff, QA Report, Bug Reports.
- Story Statement uses As-a / I-want / So-that. ACs numbered. Tasks use checkbox + subtask format. Change Log is a table.
- **Tracker linkage verified:** `github_issue: 190` present; GitHub issue **#190 exists and is OPEN** (`[Story 15.4] Task agent fragments, …`). Body cross-reference `| GitHub Issue | [#190](…) |` and `| Parent Epic | [#170](…) |` are consistent with frontmatter.

---

## 2. Epic Alignment

**Status:** ALIGNED (one interpretation gap — see Technical Accuracy §3)

- All eight ACs trace to the epic's Story 15.4 AC block (FR1/FR2/FR8/FR9(b)/FR10/NFR3/NFR5/NFR7 + E4). The four epic.14 escalations (E1 seam consumed; E2 branch field read; E3 gate pattern via fragments; E4 resume read) are correctly inherited and the story faithfully implements the epic's **ratified directions**.
- Scope is one epic story item (the convergence/wiring story). No scope expansion beyond the epic; the one candidate for splitting (the FR9(b) dev-record generalization) is explicitly addressed with a scope guard that correctly concludes "land it here" because 15.5 needs it.
- Dependencies on 15.1/15.2/15.3 are documented in frontmatter and Dev Notes, and **all are verified present** in the codebase (see §7).

The single tension is the epic AC's description of review-task dimensions vs the chosen mechanism — see §3, now resolved by Q1.

---

## 3. Technical Accuracy

**Status:** ACCURATE — claims verified against source
**Hallucinations Detected:** 0

A file-by-file verification pass confirmed every cited contract point exists:

| Story claim | Verified |
|---|---|
| `AgentInstructionFragments` with `pipelineLabel`/`writableSections`/`artifactNaming.gateFilePattern`; story-literal prose in the builders; byte-equivalence note | ✓ (`instruction-templates.ts`) |
| `resume-run.ts` `snapshotState.storyBranch!` read + `ResumeError("Cannot resume develop-story run: …")` | ✓ (read at L109; error at L27–34) |
| `resume-readiness.ts` `validateResumeSnapshot` pushes `'storyBranch'`; `ResumableSnapshot` type | ✓ |
| `re-materialize.ts` `isWorkingTreeReady({ workingDir, storyBranch, git })` | ✓ |
| factory `stateSchema ?? workItemPipelineStateSchema` / `inputSchema ?? developStoryInputSchema` seam + `workflowIdFor('task') ⇒ 'develop-task-workflow'` | ✓ (L126–136, L93–94) |
| `develop-output.ts` `isWritableStorySection` + `WRITABLE_SECTIONS` set | ✓ (set is **lowercased** — see Important #2) |
| `dev-record.ts` hardcoded heading regexes `/## Dev Agent Record/`, `/## Change Log/` | ✓ (L154, L186) |
| `WorkItemDescriptor` with kind/artifactNaming/branchStrategy/statusLifecycle/writableSections/resolveStep/agents + optional `stateSchema?`/`inputSchema?` (15.1 seam) | ✓ |
| 15.1 `developTaskStateSchema`, 15.2 `developTaskInputSchema`/`taskBranchStrategy`/`resolveTaskStep`/`workItemBranch`/`hasParentBranch`, 15.3 `taskArtifactNaming`/reshaped `ArtifactNaming.report` | ✓ all present |

### Issues

#### Important

- **FR8 noun-swap is insufficient for the review builder (resolved by Q1).** A code reading of `buildReviewInstructions`/`buildQaInstructions`/`buildFinaliseInstructions` shows:
  - **QA builder** — generic; already framed as implementation-phase verification + NFR assessment (test architecture/coverage, the four NFRs, risk-driven gate rule). A `workItemNoun` swap + role-name parameterization yields a sensible task DoD. ✓
  - **Finalise builder** — five dimensions are generic; Dimension 1 hardcodes "Acceptance Criteria" (→ `criteriaLabel`) and "## Definition of Done" (tasks also use `## Definition of Done`, confirmed in task.3). Noun/criteria swap suffices. ✓
  - **Review builder** — **carries story-specific *dimensions*** "Epic Alignment" and "Previous Story Continuity" (hardcoded in prose **and** locked as discriminator keys in the unchangeable seven-category `reviewOutputSchema`). A pure noun-swap leaves review-task scoring a standalone task on those dimensions — the exact "under-delivery" critique the story leveled at option (a).
  - **Resolution (per Q1):** expand AC1/Task 1 to add review-dimension *label* fragments and re-label the two story-shaped dimensions for tasks (keys fixed, prose parameterized). See User Decisions.

#### Optional

- **Stale `[Source: file:line]` anchors.** The line ranges have drifted (the files evolved through the 15.1–15.3 merges). Substance is correct, but a developer following the refs lands in the wrong place. Examples:
  - `resume-run.ts` cited `38-43,150-156` → actual read at **L109**, `ResumeError` at **L27–34**.
  - `work-item-descriptor.ts` cited `71-96` → actual `WorkItemDescriptor` at **L94–134**.
  - `develop-output.ts` cited `21-43` → `WRITABLE_SECTIONS` at **L21–31**, `isWritableStorySection` at **L41–43**.
  - `instruction-templates.ts` byte-equivalence note cited `11-12` → actual **L10–11**.
  - **Fix:** refresh the anchors (low priority; substance unaffected).

---

## 4. Completeness & Gaps

**Status:** COMPLETE (one concrete correctness gap)

### Issues

#### Important

- **Dev-record guard case-normalization is unaddressed (FR9(b) / Task 7).** `develop-output.ts`'s `WRITABLE_SECTIONS` is **lowercased** (`'dev agent record'`, `'status'`) and the guard compares `heading.toLowerCase().trim()`. But the descriptor's writable-section set — `storyWritableSections` (`'Dev Agent Record'`, `'Status'`, …) and `taskWritableSections` — is **Title-Case**. The plan's generalized snippet (`allowed.has(heading.toLowerCase().trim())`) lowercases only the *candidate* heading, **not** the allowed-set entries. So the moment the guard is fed `descriptor.writableSections` (Title-Case, per AC6) instead of the pre-lowercased constant, **every write would be rejected** and develop-story's live write path would break — defeating the byte-equivalence guarantee.
  - **Fix:** when generalizing `isWritableStorySection` to consume the descriptor set, normalize **both** sides — lowercase/trim the allowed-set entries at construction (or compare `entry.toLowerCase().trim()`). Add a spec case asserting Title-Case `storyWritableSections` still matches the lowercased headings (and the same for `taskWritableSections`). Call this out in Task 7's subtasks and the Edge Cases list.

#### Optional

- `estimated_effort_hours: 8` looks light for a convergence story that touches the **live** develop-story write path + template byte-equivalence baselines, builds six agents, generalizes resume across three files, and adds five spec files. A rubric pass (8 ACs, 9 tasks, medium risk, ~10 edited files with cross-cutting byte-equivalence constraints) trends toward ~12–16h. Non-blocking; confirm or adjust.

### Verified strong

- AC→Task mapping is explicit (`(AC: n)` on every task). Testing strategy is detailed and correctly applies the strip-types constraint (no `@mastra/core` in specs; agents/workflow/index verified by `tsc` + `mastra build` + server-invoke). Manual Testing Steps correctly framed as a developer command-gate (non-UI). Rollback plan, Edge Cases / Key Risks, and Technical Constraints are thorough and accurate.

---

## 5. Consistency & Conflicts

**Status:** CONSISTENT (one minor story/plan discrepancy)

### Issues

#### Optional

- **`taskWritableSections` differs between story body and plan.** The story body (lines 228, 332) treats `Completion Notes` / `File List` / `Debug Log` as **subsections of** `Implementation Record`; the plan (lines 87–95) lists them as **flat top-level** entries. The story body's framing matches the real dogfood doc: **task.3** has top-level `## Progress Tracking` (L294), `## Implementation Record` (L304), `## Change Log` (L331), `**Status:**` (L339) — with Completion Notes/File List/Debug Log as sub-content, not top-level headings. (Note: the older hand-authored **task.1** lacks these sections — use task.3 / the `create-task` template, which the story correctly cites, as the canon.)
  - **Fix:** reconcile the plan's flat list with the story body; pin `taskWritableSections` to the task.3 / `create-task` top-level headings and treat dev-record subsections separately. The story's existing "confirm exact headings at implementation time" note already anticipates this — this just resolves it now.

---

## 6. Quality & Clarity

**Clarity Scores:**

- Story Statement: 9/10
- Acceptance Criteria: 8/10 (AC2's review-task framing claim needs the Q1 caveat)
- Tasks/Subtasks: 9/10
- Dev Notes: 9/10 (exceptionally well-sourced; data-model tables, flow diagram, edge cases, rollback)
- Testing Guidance: 9/10

**Overall Clarity:** 9/10

- **Diagrams (Step 6.5):** two Mermaid flowcharts (Dev Notes assembly flow + epic story-flow) — syntactically valid, add genuine clarity. No issues, no additions recommended. No UI/wireframe opportunity (Step 6.6 N/A — pipeline-internals story).
- **Split (Step 7):** 9 tasks but tightly coupled by design (convergence story). No split recommended; the one separable piece (FR9(b) dev-record) is correctly reasoned to land here.

---

## 7. Previous Story Context

**Status:** CONSISTENT — exemplary

The "Previous Story Insights" section explicitly carries forward the 15.1 (state schema + factory seam), 15.2 (input schema / branch strategy / `workItemBranch` / `resolveTaskStep`), and 15.3 (artifact naming) deliverables — and a code-verification pass confirms **all 14** are present and shaped as claimed (e.g. `developTaskStateSchema` extends the composed base; `taskBranchStrategy = { workItemBranch: deriveTaskBranch, hasParentBranch: false }`; `taskArtifactNaming.report` yields `task.${taskId}`). The load-bearing setState-strip constraint (read generic `workItemBranch`, not task-only `taskBranch`) is correctly threaded into E4.

---

## 8. Summary of Recommendations

### Must Fix (Critical) — 0

_None._

### Should Fix (Important) — 3

✅ **All three applied to the story 2026-06-17.**

1. ✅ **Expand AC1 + Task 1 for the Q1 decision.** Add review-dimension *label* fragments to `AgentInstructionFragments` (re-label "Epic Alignment"/"Previous Story Continuity" for tasks via fragments; keys fixed). Update the "audit the prose" sub-step to enumerate dimension-label literals, and add the byte-equivalence caveat to the plan's "do NOT parameterize the seven-category list" line (count/keys fixed, labels fragment-driven).
2. ✅ **Add the dev-record guard case-normalization to Task 7 + Edge Cases.** Normalize *both* the candidate heading and the descriptor's writable-section entries to `toLowerCase().trim()` (descriptor set is Title-Case; current guard only lowercases the candidate). Add a Title-Case spec case for both `storyWritableSections` and `taskWritableSections`.
3. ✅ **Fix the title heading** to the bracket form `# [Story 15.4] …`.

### Consider (Optional) — 3

1. Reconcile `taskWritableSections` between story body and plan; pin to task.3 / `create-task` top-level headings (Progress Tracking, Implementation Record, Change Log, Status).
2. Refresh stale `[Source: file:line]` anchors (resume-run, work-item-descriptor, develop-output, instruction-templates).
3. Reconsider `estimated_effort_hours` (8 → ~12–16h) for the live-write-path + byte-equivalence surface area.

---

## Implementation Readiness Assessment

**Score:** 8.4/10

**Scoring Breakdown:**

- Template Compliance: 9/10 (colon-form heading)
- Epic Alignment: 8/10 (faithful; the AC2 review-framing interpretation gap)
- Technical Accuracy: 9/10 (all claims verified; stale anchors + noun-swap optimism)
- Completeness: 8/10 (case-normalization gap)
- Consistency: 8/10 (story/plan `taskWritableSections` discrepancy)
- Quality & Clarity: 9/10
- Previous Story Continuity: 9/10

**Floor gate:** not triggered (Technical Accuracy 9 ≥ 6, Completeness 8 ≥ 6).

**Confidence Level for Successful Implementation:** High

**Recommendation:** ✅ **READY TO IMPLEMENT** — score ≥ 8, zero Critical issues. Apply the three Important revisions first; the FR8 fragment expansion (per Q1) and the dev-record case-normalization are the two that materially affect what "done" means for AC1/AC6.

**Justification:** The story is unusually well-grounded — every contract claim and seam dependency was verified against the actual code, the architecture (descriptor-only, additive, byte-equivalent defaults) is sound, and the risk analysis is thorough. The issues are targeted refinements, not structural problems.

---

## Next Steps

Address the three Important revisions (expand AC1/Task 1 per Q1; add the dev-record case-normalization to Task 7; fix the title), optionally apply the three nits, then proceed to `/develop` (or let the develop-task pipeline run it).

---

## Review Metadata

- **Reviewer:** review-story (interactive)
- **Review Date:** 2026-06-17
- **Review Depth:** Standard + thorough code verification
- **Story File:** `docs/prd/development/prd.develop-task-workflow/epics/epic.15.develop-task-pipeline/stories/story.15.4.task-descriptor-assembly-and-wiring/story.15.4.task-descriptor-assembly-and-wiring.md`
- **Parent Epic:** `epic.15.develop-task-pipeline.md` (GitHub #170)
- **Tracker:** GitHub issue #190 (OPEN, verified)
- **Architecture / source consulted:** `pipeline/agents/instruction-templates.ts`, `pipeline/workspace/{resume-run,resume-readiness,re-materialize}.ts`, `pipeline/factory/create-develop-pipeline.ts`, `pipeline/descriptor/work-item-descriptor.ts`, `pipeline/state/work-item-extension.ts`, `agents/develop-story/develop-output.ts`, `tools/develop-story/dev-record.ts`, `pipelines/develop-story/{story-agent-fragments,story-descriptor,develop-story-workflow}.ts`, `pipelines/develop-task/{state,input-schema,task-branch-strategy,resolve-task-step,task-artifact-naming}.ts`, `src/mastra/index.ts`, `docs/tasks/task.3.*`, `create-task` template.
