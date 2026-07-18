# Epic Review Report: Epic 15 — Develop-Task Pipeline (Second Work-Item Descriptor)

**Review Date**: 2026-06-16
**Reviewer**: Claude (review-epic skill)
**Output Mode**: Report
**Epic File**: `docs/prd/development/prd.develop-task-workflow/epics/epic.15.develop-task-pipeline/epic.15.develop-task-pipeline.md`
**Review Branch**: `feature/epic.15.develop-task-pipeline`
**Prior Review**: `epic.15.review.1.develop-task-pipeline.md` (2026-06-13, scored 4.7 — see "What Changed Since review.1")

---

## Executive Summary

**Overall Score**: 4.0 / 5.0 — **Good**
**Critical Issues**: 0
**Major Issues**: 5
**Minor Issues**: 3
**Total Recommendations**: 8
**Story Writing Readiness**: ⚠️ **Fix First** — the foundational story (15.1) and the per-axis stories (15.2/15.3) describe a "descriptor-only" mechanism that the **now-delivered** epic.14 contract does not support as written. Reframe before development.

> **Implementation Status**: ✅ Approved fixes (M-D, M-E, and the M-A/M-B/M-C escalation subsection) applied — 2026-06-16

**Why the score dropped from review.1's 4.7**: review.1 was conducted on **2026-06-13, when epic.14 did not yet exist** — it correctly verified that `createDevelopPipeline`, `WorkItemDescriptor`, and the `pipeline/` layer were absent and that the epic was authored against a contract epic.14 *would* deliver. Since then **epic.14 has merged to `develop`** (PR #186; "story track complete"), so for the first time the **actual** contract can be checked against the epic's assumptions. It is story-shaped in several concrete places the stories treat as descriptor-parameterized. None of this makes the epic wrong — its Primary Risk and NFR7 escalation discipline anticipate *exactly* this — but the stories must now **name** the gaps so a developer doesn't hit a wall mid-implementation (or, worse, patch the `pipeline/` layer locally, which NFR7 forbids).

---

## What Changed Since review.1

| Fact at review.1 (2026-06-13) | Reality now (2026-06-16) |
| --- | --- |
| `createDevelopPipeline`, `WorkItemDescriptor`, `pipelineStateSchema`, `pipeline/` layer **do not exist** | All present on `develop` — `src/mastra/pipeline/{descriptor,factory,state,steps,loops,gates,tracker,workspace,tools,agents}/` + `src/mastra/pipelines/develop-story/` |
| `developStoryWorkflow` is inline at `workflows/develop-story/develop-story-workflow.ts` | Re-expressed as `createDevelopPipeline(storyDescriptor)` at `src/mastra/pipelines/develop-story/develop-story-workflow.ts` |
| "56 specs + 12 harnesses" was accurate | **58 specs + 12 harnesses** on `develop` (epic.14's port added specs) |
| epic.14 dependency unbuilt; stories "developed only after the factory lands" | **Factory has landed** — epic.15 is materially unblocked |
| epic.14 registry status `📋 Planned` (matched reality) | epic.14 merged but registry still `📋 Planned`; epic.14 file says `🔄 In Progress` / "43%"; epic.15 body says "(epic.14 still 📋 Planned)" — all three now stale |

---

## Score Card

| Dimension              | Score     | Notes                                                                                                  |
| ---------------------- | --------- | ------------------------------------------------------------------------------------------------------ |
| Template Compliance    | 4.5/5     | Brownfield `create-epic` structure; all sections present, no placeholders. Out-of-Scope list added in review.1. Only the stale spec count dents it. |
| Registry Integrity     | 3.5/5     | epic.15's own row is accurate, but the epic.14 dependency row is now doubly stale (registry says Planned; epic.14 merged). epic.15 body's "epic.14 still Planned" also stale. (M-E) |
| Architecture Alignment | 3.5/5     | The descriptor-only premise collides with the **delivered** contract in ≥3 concrete places: hardcoded story state+input schema, `create-branch-step` requires `epicBranch`, story-named state read by shared machinery. (M-A/M-B/M-C) |
| Scope Clarity          | 4.0/5     | Deliverables and per-axis differences are crystal clear; the "consume unmodified / escalate to epic.14" boundary is sound but now has **named** escalation points the stories don't yet enumerate. |
| Dependency Accuracy    | 4.0/5     | The epic.14 dependency is real and now **satisfied**; only the doc framing ("not yet started", "still Planned") lags reality. |
| Story Coverage         | 4.5/5     | All 5 inline stories still map to deliverables and every Success Criterion is covered; but 15.1/15.2/15.3 ACs describe mechanisms the contract doesn't expose as-written. |
| **Overall**            | **4.0/5** |                                                                                                        |

---

## Critical Issues (Must Fix Before Story Work)

None. The epic remains structurally sound and authorable; the Major issues are reconciliation/accuracy fixes, not rework.

---

## Major Issues (High Priority Fixes)

### M-A — Story 15.1 / CR1: the factory hardcodes the state **and** input schema; the descriptor has no seam for either

**Issue**: Story 15.1's AC is `developTaskStateSchema = pipelineStateSchema.extend({ taskId, resolvedTaskFile, taskBranch, … })`, "a strict additive superset of **the base** … with **no story-specific field required**", wired into the factory. But the delivered factory hardcodes the state schema and input schema:

```ts
// src/mastra/pipeline/factory/create-develop-pipeline.ts:118-122
createWorkflow({
  id: workflowIdFor(descriptor.kind),
  inputSchema: developStoryInputSchema,            // hardcoded — not descriptor-supplied
  outputSchema: developPipelineOutputSchema,
  stateSchema: workItemPipelineStateSchema,        // hardcoded — not descriptor-supplied
  ...
})
```

`WorkItemDescriptor` carries **no `stateSchema` and no `inputSchema` field** (`work-item-descriptor.ts:71-96`). Moreover the composed `workItemPipelineStateSchema` is **not** "the base + only task fields" — it is `pipelineStateSchema.extend(workItemStateExtensionSchema.shape)`, and `workItemStateExtensionSchema` bundles both pipeline-mechanics fields (`reviewSkip`, `acCount`, `mapperContext`, `qaResumePoint`, `qaStoryGateDraft`, …) **and** story-identity fields (`resolvedStoryFile`, `epicId`, `storyId`, `epicBranch`, `storyBranch`, `storyDir`) in one schema (`state/work-item-extension.ts:27-130`). Under `@mastra/core` 1.38.0 a step commits `setState` writes only for fields present in **its own** `stateSchema` (zod strips unknown keys — documented in that file's own header), and every shared spine step declares `workItemPipelineStateSchema`. So a task schema built as `pipelineStateSchema.extend({task fields})` would **lack** the pipeline-mechanics fields the shared develop/QA loop bodies need, and there is no factory seam to install a different schema regardless.

**Location**: `epic.15.develop-task-pipeline.md` Story 15.1 (lines 92-104), CR1/CR2 (lines 198-203)
**Severity**: Major (borderline Critical — this is the foundational story; its stated mechanism is not implementable descriptor-only against the merged factory)
**Recommendation**: Reframe Story 15.1 to reckon with the **as-delivered** state model and record an explicit epic.14 escalation: either (a) the factory must accept a descriptor-supplied state (and input) schema, or (b) `workItemStateExtensionSchema` must be split into a work-item-agnostic *pipeline-mechanics* extension (reused) and a work-item-*identity* extension (task supplies its own). Per the user-confirmed approach, list this in the new **Anticipated epic.14 Contract Escalations** subsection rather than asserting a clean `.extend(base)`.
**Reference**: `src/mastra/pipeline/factory/create-develop-pipeline.ts:90-124`; `src/mastra/pipeline/state/work-item-extension.ts:10-141`; `src/mastra/pipeline/descriptor/work-item-descriptor.ts:71-96`

### M-B — Story 15.2: `BranchStrategy` carries only a name-deriver; `create-branch-step` requires a story `epicBranch`

**Issue**: Story 15.2 says the descriptor's `branchStrategy` "forks that branch from `develop` (no epic parent) and targets the PR at `develop`". The delivered `BranchStrategy` interface has a **single** field — `workItemBranch: (resolvedFile) => string | null` — which derives only the branch **name** (`work-item-descriptor.ts:37-46`). There is no "fork-from base" or "PR-target" field. The Stage-1 step that consumes it hard-requires a story epic branch:

```ts
// src/mastra/pipeline/steps/create-branch-step.ts (Stage 1)
const epicBranch = state.epicBranch;
const storyBranch = … (state.resolvedStoryFile ? branchStrategy.workItemBranch(state.resolvedStoryFile) : null);
if (!epicBranch || !storyBranch) { /* error: missing branch inputs */ }
ensureBranches({ epicBranch, …, baseBranch: state.baseBranch ?? 'develop' });
```

It reads the **story-named** `state.epicBranch` and `state.resolvedStoryFile`, and **errors if `epicBranch` is unset** — which is precisely the task case (no parent epic). So "branch from `develop`, no epic parent" is not achievable through `branchStrategy` alone: either the task resolve step must populate the story-named fields (`epicBranch ← develop`, `resolvedStoryFile ← the task file`), or `create-branch-step` needs a no-epic path (an epic.14 escalation).

**Location**: `epic.15.develop-task-pipeline.md` Story 15.2 (lines 106-118)
**Severity**: Major
**Recommendation**: Either (a) have the task resolve step set `epicBranch` to the base branch and reuse the story-named fields (workable, no epic.14 change — but document the field reuse), or (b) escalate to epic.14 to add a base-branch/PR-target policy to `BranchStrategy` and a no-epic path in `create-branch-step`. List the chosen path in the escalation subsection.
**Reference**: `src/mastra/pipeline/steps/create-branch-step.ts:48-65`; `src/mastra/pipeline/descriptor/work-item-descriptor.ts:37-46`

### M-C — Story 15.3: `artifactNaming` is `{epicId, storyId}`-shaped and covers only the implementation report

**Issue**: Story 15.3 says "the descriptor supplies `artifactNaming`" so artifacts follow the full `task.{id}.*` canon — `review`/`gate`/`qa`/`bug`/`dod`/`implementation`. The delivered `ArtifactNaming` interface has a **single** field — `report: (ids: { epicId: string; storyId: string }) => string` — abstracting **only** the implementation report, and keyed by **story** IDs (`epicId`/`storyId`), which a task does not have (`work-item-descriptor.ts:28-35`). The richer naming the QA/finalise prose actually consumes lives in a **separate** type, `AgentArtifactNaming { gateFilePattern: string }`, on the agent instruction fragments (`pipeline/agents/instruction-templates.ts:14-30`), not on `WorkItemDescriptor`. The gate/qa/bug/review artifact *paths* are protected by the work-item-agnostic `workspace-path-guard` regexes (which already accept `task.*`), not by the descriptor.

**Location**: `epic.15.develop-task-pipeline.md` Story 15.3 (lines 120-132)
**Severity**: Major
**Recommendation**: Split Story 15.3's naming claim: (a) the implementation-report base name is supplied via `descriptor.artifactNaming.report` — but its `{epicId, storyId}` signature is a contract gap for tasks (escalate: generalize to a `{ ids }` shape or add a `taskId` path); (b) the gate-file pattern (`task.{id}.gate.*`) is supplied via the **agent-fragment** `AgentArtifactNaming.gateFilePattern` in Story 15.4's task fragments, not via the descriptor; (c) the remaining artifact paths are already permitted by the generic path guard. Record (a) in the escalation subsection.
**Reference**: `src/mastra/pipeline/descriptor/work-item-descriptor.ts:28-35`; `src/mastra/pipeline/agents/instruction-templates.ts:14-30`; `src/mastra/pipeline/tools/workspace-path-guard.ts:30-54`

### M-D — Stale regression oracle: "56 specs + 12 harnesses" is now 58 + 12

**Issue**: The epic cites "**56 co-located specs + 12 integration harnesses** pass unchanged" as a precise acceptance threshold in every story's Integration Verification clause, the Existing-System-Context paragraph, the Risk Mitigation section, and the Definition of Done — ~8 occurrences. After epic.14's port the count on `develop` is **58 specs + 12 harnesses** (epic.14 added e.g. `pipeline-state.spec.ts`, `develop-story-workflow.spec.ts`, `resume-gate-decision.spec.ts`, `resume-readiness.spec.ts`, `workspace-path-guard.spec.ts`), and it will drift again as epic.15 itself adds specs.
**Location**: `epic.15.develop-task-pipeline.md` lines 37-39, 67, 104, 118, 132, 146, 159, 220, 232
**Severity**: Major (a repeated, now-incorrect, numeric acceptance gate)
**Recommendation** (user-approved): Replace the frozen integers with a **relative** oracle — "the full existing suite (all co-located specs + integration harnesses) passes unchanged" — plus a one-line note that the baseline is whatever exists when epic.15 development starts (post-epic.14, currently 58 + 12).
**Reference**: `find src -name '*.spec.ts' | wc -l` → 58; `find src -name '*.harness.ts' | wc -l` → 12 (verified 2026-06-16 on `develop`)

### M-E — Prerequisite/status reality: epic.14 has landed but every status pointer lags

**Issue**: epic.14's code is merged to `develop` and all deliverables exist, yet (a) `docs/development/epic-registry.md:43` still lists epic 14 as `📋 Planned`; (b) the epic.14 file's own frontmatter says `🔄 In Progress` and its Completion Tracking says "43% (3 of 7 stories accepted)" with 14.3.1/14.4/14.5 "Not Started/Blocked" — despite the merge commit "story.14.6 accepted → epic.14 story track complete" and the code proving 14.3.1/14.4/14.5/14.6 all landed; (c) epic.15's prerequisite note says "(epic.14 still 📋 Planned)" and frames stories as buildable only "after the factory lands". The factory **has** landed — epic.15 is materially unblocked.
**Location**: `epic.15.develop-task-pipeline.md` lines 11, 69-72, 191-194; `docs/development/epic-registry.md:43`
**Severity**: Major
**Recommendation** (user-approved): Update epic.15's prerequisite framing to "epic.14 delivered — factory/contract/`pipeline/` layer on `develop`; epic.15 unblocked", and update the epic-registry epic.14 row to `✅ Complete`. **Out-of-scope but flagged**: the epic.14 *file's* own frontmatter (`🔄 In Progress`) and Completion Tracking (`43%`) are independently stale and warrant a separate epic.14 truth-pass — not fixed here.
**Reference**: git log `ce5b72f` (PR #186 merged), `13bce92` ("epic.14 story track complete"); codebase presence of all epic.14 deliverables.

---

## Minor Issues / Suggestions

### m1 — `dod` is in Story 15.3's artifact canon but absent from the path-guard regex

**Issue**: Story 15.3 lists the `task.{id}.*` canon as `review`/`gate`/`qa`/`bug`/`dod`/`implementation`. The generic `workspace-path-guard` `DOC_ARTIFACT_RE` matches `(gate|qa|bug|implementation|review)` — **not `dod`** (`workspace-path-guard.ts:32`). If a standalone `task.{id}.dod.*` artifact is written, the guard won't treat it as a protected doc-artifact.
**Severity**: Minor
**Recommendation**: Confirm whether `dod` is a separate co-located file (it may be a section of the implementation report, not a standalone artifact). If standalone, escalate the missing `dod` alternation to epic.14's guard regex; if a report section, drop `dod` from the Story 15.3 artifact-canon list to avoid implying a file that the guard wouldn't protect.

### m2 — Cold-resume may not need a new per-task entrypoint

**Issue**: Story 15.4 plans `pipelines/develop-task/resume-run.ts` mirroring `resumeDevelopStoryRun`. But that function is already in the **generic** `pipeline/workspace/resume-run.ts` and is workflow-parameterized (`opts.workflow`) — though it still reads the story-named `snapshotState.storyBranch` (`resume-run.ts:99, +15`). The task path may **reuse** the generic entrypoint (passing `developTaskWorkflow`), needing only the `storyBranch` read generalized — which is itself an escalation candidate, not a new file.
**Severity**: Minor
**Recommendation**: In Story 15.4, change "new `resume-run.ts` mirroring `resumeDevelopStoryRun`" to "reuse the generic `resumeDevelopStoryRun(developTaskWorkflow, …)`; escalate the `snapshotState.storyBranch` read to a work-item-agnostic branch field if a task run can't populate it." Reduces new surface area.

### m3 — `resolve-story-step.ts` was **not** relocated; the agnostic helper is `deriveStoryBranch`

**Issue**: Story 15.2 says "mirroring `resolve-story-step.ts`". That step is still at `src/mastra/workflows/develop-story/steps/resolve-story-step.ts` (the story descriptor imports it from there) — so the reference is valid. The work-item-agnostic **branch-derivation** helper that the task should mirror is `deriveStoryBranch` in `src/mastra/pipeline/steps/resolve-story.ts`.
**Severity**: Minor
**Recommendation**: Add a parenthetical to Story 15.2 noting the new `deriveTaskBranch` should mirror `deriveStoryBranch` (`pipeline/steps/resolve-story.ts`), while `resolve-task-step.ts` mirrors the still-in-place `resolve-story-step.ts`.

---

## Conflict Analysis

### Registry Conflicts

No numbering or scope conflict. epic.15's row (line 44) matches its file title/domain/status. The **only** registry issue is the stale epic.14 dependency row (M-E) — epic 14 is merged but still listed `📋 Planned`.

### Codebase Duplication

No duplication. The epic builds **new** code under `pipelines/develop-task/` (verified absent today — `find src -type d -name develop-task` → none) and reuses the now-extracted generic seams. Verified present on `develop`:

- Factory → `src/mastra/pipeline/factory/create-develop-pipeline.ts` (consumes `descriptor.{kind,resolveStep,branchStrategy,agents}`; `workflowIdFor('task')` **already** maps to `'develop-task-workflow'`)
- Descriptor contract → `src/mastra/pipeline/descriptor/work-item-descriptor.ts`
- Base + composed state → `src/mastra/pipeline/state/{pipeline-state,work-item-extension}.ts`
- Develop-story port → `src/mastra/pipelines/develop-story/{develop-story-workflow,story-descriptor,story-agent-fragments}.ts`
- Path guard (now generic, refuses `task.*`) → `src/mastra/pipeline/tools/workspace-path-guard.ts`
- Cold resume → `src/mastra/pipeline/workspace/resume-run.ts` (`resumeDevelopStoryRun`)
- Composition root → `src/mastra/index.ts` (`workflows: { developStoryWorkflow }`; epic adds `developTaskWorkflow` additively)

### Architecture Violations

None against the architecture docs. The enhancement is additive and naming-consistent. The findings above are **contract-shape mismatches** between the epic's plan and the delivered epic.14 abstraction — not violations of `.claude/*.md` rules.

---

## Architecture Audit

| Doc                                          | Status | Notes                                                                                       |
| -------------------------------------------- | ------ | ------------------------------------------------------------------------------------------- |
| `.claude/backend-patterns.md`                | ✅     | No new endpoints/controllers; descriptor-only. Tool/pure-helper split + ADR 0001 asserted (CR3). |
| `.claude/database-redis.md`                  | ✅     | No DB/Redis changes — same LibSQL state store + DuckDB spans.                                 |
| `.claude/testing.md`                         | ⚠️     | Co-located `*.spec.ts` mandate holds; the cited regression count is stale (M-D — now 58 + 12). |
| `docs/architecture/routing-and-file-structure.md` | ✅ | N/A (no Expo routing surface); layout follows the `pipelines/develop-story/` precedent.       |
| `docs/standards/naming-conventions.md`       | ✅     | `task.{id}.*` / `feature/task.{id}.{name}` kebab + DOTS conventions consistent.               |

---

## Story Coverage Matrix

| Epic Deliverable (Enhancement axis)                              | Story              | Status                          |
| --------------------------------------------------------------- | ------------------ | ------------------------------- |
| Task-extended pipeline state (`developTaskStateSchema`)          | story 15.1         | ⚠️ Covered — mechanism needs reframe (M-A) |
| Task resolve (`docs/tasks/` + registry) + branch-from-`develop`  | story 15.2         | ⚠️ Covered — branch seam gap (M-B) |
| `task.{id}.*` artifact naming + standalone tracker linkage       | story 15.3         | ⚠️ Covered — naming surface split (M-C) |
| Agent fragments + descriptor + factory wiring + registration + resume | story 15.4    | ✅ Covered (factory's `workflowIdFor('task')` + agent-fragment layer support it) |
| Dogfood end-to-end proof (real task) + new harness               | story 15.5         | ✅ Covered                       |

All five deliverables map to a story; all are user-story format with Given/When/Then ACs + per-story IV. No unmapped deliverables, no scope creep. Three stories carry contract-shape risk (above). Stories are drafted **inline**; no `story.*.md` files exist yet, so Step 5 (existing-story drift) is N/A.

---

## Consistency Check

- **`estimated_stories` (5) vs stories defined (5)**: ✅ consistent.
- **Deliverables → stories**: ✅ each maps to exactly one story.
- **Success Criteria → story ACs**: ✅ run/resume, dogfood, suite-unchanged, `tsc --noEmit` all appear as ACs/IVs.
- **Out of Scope vs stories**: ✅ no story implements an excluded item.
- **Risk coverage**: ✅ the Primary Risk ("contract proving insufficient") is **realized** by M-A/M-B/M-C — the epic predicted the exact failure mode; the fix is to name the specific escalations.
- **Frontmatter Schema A**: ✅ `depends_on` + `estimated_stories`, internally consistent.
- **Title format**: ✅ H1 uses canonical `[Epic 15] …`; no `Epic N:` colon prefix.
- **`prd_source` resolves**: ✅ file exists.

---

## Recommended Actions (Prioritised)

1. ✅ **(Major, M-E)** Update epic.15 prerequisite framing to "epic.14 delivered/unblocked" + update epic-registry epic.14 row to `✅ Complete`. *[applied 2026-06-16]*
2. ✅ **(Major, M-D)** Reframe the "56 specs + 12 harnesses" oracle as the relative "full existing suite, unchanged" + baseline note. *[applied 2026-06-16]*
3. ✅ **(Major, M-A/M-B/M-C)** Add an **Anticipated epic.14 Contract Escalations** subsection enumerating the state/input-schema seam, the branch-strategy/epicBranch gap, and the artifact-naming shape; soften the affected story ACs from "descriptor-only" to "descriptor-only OR escalate per NFR7". *[applied 2026-06-16]*
4. ⏭️ **(Minor, m1)** Confirm `dod` is a standalone artifact; if so escalate the guard regex, else drop it from the canon. *[deferred — needs a factual check on the dod artifact]*
5. ⏭️ **(Minor, m2)** Reword Story 15.4 cold-resume to reuse the generic `resumeDevelopStoryRun`. *[deferred — minor wording]*
6. ⏭️ **(Minor, m3)** Add the `deriveTaskBranch`/`deriveStoryBranch` parenthetical to Story 15.2. *[deferred — minor wording]*
7. ⏭️ **(Cross-ref)** Separate epic.14 truth-pass: its file frontmatter (`🔄 In Progress`) and Completion Tracking (`43%`) are stale vs the merged code. *[out of epic.15 scope — flagged]*

---

## User Decisions Captured

- **Output mode**: Co-located report (this file).
- **Contract gaps (M-A/M-B/M-C)**: *Enumerate as epic.14 escalations* — add a subsection naming each gap and soften the affected ACs; do not silently defer to dev time.
- **Status reconciliation (M-E)**: *Update epic.15 + registry* (epic.14 row → Complete), after re-verifying epic.14's true status (done — code + merge commit confirm the story track is complete; epic.14's own file is separately stale).
- **Regression oracle (M-D)**: *Reframe as relative* ("full existing suite, unchanged" + baseline note).

---

## Epic Split Recommendation

Not needed. `estimated_stories` = 5 (≤ 8), single feature domain, shared infrastructure, no `estimated_sprints` overrun.

---

## Verdict

⚠️ **Fix First, then ready.** The epic is well-structured and its risk model correctly anticipated the contract-insufficiency that has now materialized. With M-A/M-B/M-C named as epic.14 escalations (applied), the stale oracle reframed (applied), and the prerequisite/registry status corrected (applied), epic.15 is ready for story development — the remaining work is to **resolve** the enumerated escalations (decide reuse-story-named-fields vs reopen epic.14) at story-planning time, before writing `story.15.1`.
