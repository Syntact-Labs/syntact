---
epic: epic.15.develop-task-pipeline
epic_number: 15
story_number: 4
title: "Task agent fragments (generalized templates) + descriptor assembly + factory wiring + additive registration + cold-resume"
status: "accepted"
priority: "High"
pr_number: 195
completed_date: 2026-06-17
prd_source: "docs/prd/development/prd.develop-task-workflow/prd.develop-task-workflow.md"
story_type: "enhancement (descriptor assembly + factory wiring + additive registration; generalizes shared instruction-templates, resume-run branch read, and the dev-record doc tool — additive FR8/E4/FR9(b) escalations to epic.14)"
risk_level: "medium"
estimated_effort_hours: 8
created: 2026-06-16
updated: 2026-06-17
dependencies:
  - "epic.14 (createDevelopPipeline factory + WorkItemDescriptor contract + pipeline/ layer — merged to develop)"
  - "story.15.1 (developTaskStateSchema + factory stateSchema?/inputSchema? seam — 15.4 supplies both on the descriptor)"
  - "story.15.2 (developTaskInputSchema + taskBranchStrategy + generic workItemBranch field + resolveTaskStep — 15.4 assembles them)"
  - "story.15.3 (taskArtifactNaming + reshaped ArtifactNaming.report stem + reportBaseName/issueRef seams — 15.4 assembles taskArtifactNaming onto the descriptor)"
github_issue: 190
---

> Detailed implementation guide: [story.15.4.plan.task-descriptor-assembly-and-wiring.md](story.15.4.plan.task-descriptor-assembly-and-wiring.md)

# [Story 15.4] Task agent fragments, descriptor assembly, factory wiring & registration

| Field | Value |
|-------|-------|
| Parent Epic | [#170](https://github.com/Gamaroff/syntact/issues/170) |
| GitHub Issue | [#190](https://github.com/Gamaroff/syntact/issues/190) |

## Status

Accepted

## Definition of Done - PASSED ✅

**Status:** ACCEPTED · **Accepted:** 2026-06-17 · **PR:** #195

**QA Gate:** ✅ PASS (95/100) — [story.15.4.gate.1.task-descriptor-assembly-and-wiring.yml](./story.15.4.gate.1.task-descriptor-assembly-and-wiring.yml)

- ✅ **Acceptance Criteria:** 8/8 implemented and verified
- ✅ **Tests:** full suite 740 pass / 0 fail; `tsc --noEmit` clean; `mastra build` green; both workflows register
- ✅ **Security:** NFR8 preserved (ResumeError secret-free); no auth/API/crypto surface added
- ⚠️ **Compliance / Docs:** N/A — non-user-facing pipeline-internals change
- ✅ **NFR:** Security / Performance / Reliability / Maintainability all PASS

**Detailed Verification Log:** [story.15.4.dod.1.task-descriptor-assembly-and-wiring.md](./story.15.4.dod.1.task-descriptor-assembly-and-wiring.md)

**Review**: ✅ Critical/Important recommendations from `story.15.4.review.1.task-descriptor-assembly-and-wiring.md` implemented 2026-06-17 — see review report for details

## Story

**As a** pipeline maintainer,
**I want** review-task/qa-task agent fragments (built from the shared, now work-item-neutral instruction templates), the assembled `taskDescriptor`, `developTaskWorkflow = createDevelopPipeline(taskDescriptor)`, additive registration in `index.ts`, and a cold-resume entrypoint that reuses `resumeDevelopStoryRun`,
**so that** the develop-task pipeline is fully wired, runnable, and resumable exactly like develop-story — while `developStoryWorkflow` stays byte-identical and the epic.14 `pipeline/` layer is consumed unmodified.

## Drafting-time resolutions (decided 2026-06-16)

This is the convergence story: it assembles the pieces 15.1–15.3 delivered and wires the workflow. Reading
the **merged** epic.14 + the 15.1–15.3 seams surfaced three contract points that must be resolved before
implementation — each is an **additive, backward-compatible escalation to epic.14 (NFR7)**, never a local
fork/patch. They follow the exact philosophy of E1/E2/E3: a generic seam in the `pipeline/` layer, the
work-item specifics supplied by the descriptor, the story path byte-equivalent.

### FR8 resolution — generalize the shared instruction templates (chosen path, ratified with user)

> The epic AC asks for "task-specific agent fragments … for the roles that differ (review-task: success
> criteria + impl-phase verification + NFR assessment; qa-task: task DoD)" with develop/qaFix/finalise/
> commit reusing shared templates, **agent-output discriminated-union schemas unchanged**.

The merged 14.5 templates (`pipeline/agents/instruction-templates.ts`) are work-item-agnostic in
**structure** but story-flavoured in **prose**: they hardcode "story document", "Acceptance Criteria", "the
seven categories", and the five story-DoD dimensions. The only fragments a descriptor supplies today are
`pipelineLabel`, `writableSections`, and `artifactNaming.gateFilePattern` (`AgentInstructionFragments`) —
not enough to re-flavour review-task/qa-task without forking prose.

**Chosen mechanism — (b) generalize the shared templates (additive epic.14 finding):** extend
`AgentInstructionFragments` with the work-item-neutral nouns the prose needs (e.g. `workItemNoun`
'story'|'task', `criteriaLabel` 'Acceptance Criteria'|'Success Criteria', and any other
story-literal the review/qa/finalise builders interpolate), and parameterize those literals inside the
existing builders. `taskAgentFragments` then supplies the task values; `storyAgentFragments` supplies the
historical story values so **every story builder output is byte-identical** (proven by the existing
`instruction-templates.spec.ts` byte-equivalence baselines, which must stay green). The output schemas
(`reviewOutputSchema`/`qaAgentOutputSchema`/…) are **untouched** — only instruction prose is re-flavoured.

- **Why not (a) reuse as-is, fragments-only:** the prose would still say "story document" / "Acceptance
  Criteria" / "seven categories" for a task — under-delivering the epic AC's "roles that differ" and
  shipping misleading task-agent instructions.
- **Why not (c) new task-specific builders:** forking prose into the `pipelines/develop-task/` layer
  re-introduces the prose-drift the 14.5 template extraction removed (two copies of the same role prose to
  keep in sync); rejected for the same single-source reason E1/E3 rejected their forks.

The byte-equivalence baseline is **per-fragment**: the spec proves story output unchanged; new spec cases
prove the task fragments interpolate the task nouns. All six task agents are built from the shared builders
with `taskAgentFragments` — develop/qaFix/commit need only the label + (for commit) scope, qa/finalise pick
up `task.{id}.gate.*` via the gate-pattern fragment, and review/qa/finalise pick up the work-item nouns.

### E4 resolution — reuse `resumeDevelopStoryRun`, generalize the branch read (epic-ratified direction)

The epic pre-resolved E4: **reuse** `resumeDevelopStoryRun(developTaskWorkflow, …)` and generalize its
`snapshotState.storyBranch` read to the work-item-agnostic field. Reading the merged
`pipeline/workspace/resume-run.ts` + `resume-readiness.ts` shows the `storyBranch` dependency is in **three
places**, all of which must read the generic field 15.2 introduced (`workItemBranch`):

| Site | Story-shaped read | Generalization |
|------|-------------------|----------------|
| `resume-run.ts` | `const storyBranch = snapshotState.storyBranch!` | `snapshotState.workItemBranch ?? snapshotState.storyBranch` |
| `resume-readiness.ts` `validateResumeSnapshot` | `if (!state?.storyBranch) missing.push('storyBranch')` | accept `workItemBranch ?? storyBranch` |
| `re-materialize.ts` `isWorkingTreeReady({ storyBranch })` | branch arg passed from the above | passes the resolved branch (no signature change needed if the caller resolves first) |

A task snapshot populates `workItemBranch` (= `feature/task.{id}.{name}`, written by `resolveTaskStep` in
15.2) but never `storyBranch`; a story snapshot populates `storyBranch` and (post-15.2) `workItemBranch`
too — so `workItemBranch ?? storyBranch` is byte-equivalent for a story and correct for a task. The
`ResumeError` message ("Cannot resume develop-story run: …") is generalized to a work-item-neutral phrasing
(it is operator-facing, secret-free — NFR8 unaffected). **No new per-task `resume-run.ts` is authored.**

### FR9(b) finding — the generic doc tool cannot consume task `writableSections` unmodified → escalation

> FR9(b): "`taskDescriptor.writableSections` lists the task-doc writable headings (status, change log,
> implementation notes) and `statusLifecycle` carries the task lifecycle, applied by the deterministic
> task-doc/dev-record tool, with NFR7 escalation if the generic doc tool cannot consume them unmodified".

Reading the merged code: the dev-record write-surface guard is **hardcoded to story-doc section labels**.
`isWritableStorySection` (`agents/develop-story/develop-output.ts`) tests against a fixed `WRITABLE_SECTIONS`
set (`'tasks / subtasks'`, `'dev agent record'`, `'completion notes'`, `'change log'`, `'status'`, …), and
`dev-record.ts`'s `writeDevAgentRecord`/`appendChangeLog` use hardcoded **heading regexes**
(`/## Dev Agent Record/`, `/## Change Log/`). A **task** doc uses different headings — `## Implementation
Record` (≈ Dev Agent Record), `## Progress Tracking` (≈ Tasks/Subtasks), `## Change Log`, and a
`**Status:**` line. So the generic doc tool **cannot consume task `writableSections` unmodified** — the
FR9(b) escalation condition is **triggered**.

**Chosen mechanism (additive, descriptor-driven — NFR7 finding):** generalize the dev-record write surface
to be **section-label-driven from the descriptor** rather than a hardcoded story set:

1. `taskDescriptor.writableSections` enumerates the task-doc writable headings (the canonical task write
   surface — `Progress Tracking`, `Implementation Record`, `Change Log`, `Status`, plus the Dev-Record
   subsection labels the task doc carries). `taskWritableSections` is the single source (shared by
   `taskAgentFragments`, mirroring `storyWritableSections`).
2. The dev-record guard (`isWritableStorySection` / `assertWritable`) is generalized to accept the active
   work item's writable-section set (passed through from the descriptor / fragments) instead of the fixed
   `WRITABLE_SECTIONS` constant — `storyWritableSections` reproduces the exact current set so develop-story
   is byte-equivalent. The heading-target regexes in `dev-record.ts` are likewise sourced from the
   work-item section labels (story labels unchanged ⇒ byte-equivalent).
3. `statusLifecycle` for a task carries the **same** normalized triple as a story
   (`in-progress`/`ready-for-review`/`accepted` — `normalizeStatus` in `develop-loop-check` already maps the
   task status vocabulary, including emoji-prefixed forms, to these), so `taskDescriptor.statusLifecycle`
   reuses the story values; no deep status-vocabulary rewiring is required for tasks here. It is carried for
   contract completeness and asserted by spec.

> **Scope guard:** if review judges the dev-record generalization too broad for this story, the field +
> `taskWritableSections` + `statusLifecycle` MUST still be assembled onto the descriptor here (so the
> descriptor is complete), with the doc-tool generalization itself the only candidate to split — but the
> 15.5 dogfood run **requires** the develop/qa-fix agents to write the task doc, so the generalization
> cannot be deferred past 15.4 without blocking 15.5. Recommended: land it here.

> **NFR7 escalation log (all additive, backward-compatible, recorded as epic.14 findings, never a fork):**
> the `AgentInstructionFragments` work-item-noun extension + template parameterization (FR8); the
> `resume-run`/`resume-readiness` branch-read generalization + `ResumeError` message (E4); the dev-record
> write-surface generalization to consume descriptor `writableSections` (FR9(b)). The Story 15.5 dogfood is
> the eval that confirms each resolved cleanly with no local `pipeline/` behaviour patch.

## Acceptance Criteria

1. **Shared instruction templates generalized; `taskAgentFragments` defined (FR8 — epic.14 finding).**
   `AgentInstructionFragments` gains the work-item-neutral fields the review/qa/finalise/commit prose needs
   (at minimum `workItemNoun` and `criteriaLabel`; add any other story-literal the builders interpolate),
   and the builders in `pipeline/agents/instruction-templates.ts` interpolate those instead of hardcoded
   "story"/"Acceptance Criteria".
   **Review-dimension labels (review-build review decision, 2026-06-17):** the review builder's prose carries
   two *story-shaped dimensions* — "Epic Alignment" and "Previous Story Continuity" — that a `workItemNoun`/
   `criteriaLabel` swap alone does NOT re-flavour (they are also the discriminator **keys** of the unchanged
   seven-category `reviewOutputSchema`). To deliver the review-task framing without forking the builder or
   touching the schema, `AgentInstructionFragments` ALSO gains review-dimension **label** fields (e.g.
   `reviewDimensionLabels: { alignment, continuity }` — re-labelled for a task as scope/PRD-alignment and a
   nullable dependency-continuity), interpolated into the review builder's human-facing prose. The seven
   `reviewOutputSchema` discriminator **keys/count stay fixed** (no schema change — only the prose labels are
   fragment-driven); `storyAgentFragments` supplies the historical "Epic Alignment"/"Previous Story Continuity"
   labels so the develop-story review prose stays byte-identical. `pipelines/develop-task/task-agent-fragments.ts` exports
   `taskWritableSections` + `taskAgentFragments` (`pipelineLabel: 'develop-task'`, the task writable
   sections, `artifactNaming.gateFilePattern: 'task.{id}.gate.{num}.{name}.yml'`, and the task nouns).
   `storyAgentFragments` supplies the historical story values so **every story builder output is
   byte-identical** (the existing `instruction-templates.spec.ts` byte-equivalence baselines stay green).
   No agent-output schema changes.

2. **Six task agents built from the shared builders.** `pipelines/develop-task/` exports the six task
   role agents (review/develop/qa/qaFix/finalise/commit) constructed by calling the shared
   `build*Instructions(taskAgentFragments)` builders with the existing tools/model config (mirroring
   `agents/develop-story/*-agent.ts`), each re-exporting its unchanged structured-output schema. The
   review-task agent frames the work as success-criteria + impl-phase verification + NFR assessment and the
   qa-task agent as the task DoD **via the generalized prose** — not via forked builders and not via schema
   changes.

3. **`taskDescriptor` assembled (FR1/FR2/NFR7).** `pipelines/develop-task/task-descriptor.ts` exports
   `taskDescriptor: WorkItemDescriptor` with: `kind: 'task'`; `artifactNaming: taskArtifactNaming` (15.3);
   `branchStrategy: taskBranchStrategy` (15.2, `hasParentBranch: false`); `statusLifecycle` (task triple,
   = story values); `writableSections: [...taskWritableSections]`; `resolveStep: resolveTaskStep` (15.2);
   `agents:` the six task agents (AC2); **and the 15.1 seam fields** `stateSchema: developTaskStateSchema`
   (15.1) + `inputSchema: developTaskInputSchema` (15.2). The descriptor imports only the allowed
   `pipelines/` → `pipeline/` direction; no `pipeline/` module imports a task concept.

4. **`developTaskWorkflow = createDevelopPipeline(taskDescriptor)` (FR1/FR4).**
   `pipelines/develop-task/develop-task-workflow.ts` exports `developTaskWorkflow` assembled purely by the
   factory (mirroring `develop-story-workflow.ts`). The factory consumes the descriptor's `stateSchema`/
   `inputSchema` seam (15.1) so the workflow's state is `developTaskStateSchema` and input is
   `developTaskInputSchema`; `workflowIdFor('task')` ⇒ id `develop-task-workflow`. No `pipeline/` layer
   code is modified by this story **except** the additive generalizations named in AC1/AC6/E4-FR9(b) (each
   an epic.14 finding); the shared loop bounds (`MAX_ITER`/`MAX_QA_CYCLES`), the four Epic-13 gates, and the
   suspend/resume code paths are **reused, not re-implemented** (NFR3).

5. **Additive registration + cold-resume (NFR5/FR10/E4).** `src/mastra/index.ts` registers
   `developTaskWorkflow` **additively** alongside `developStoryWorkflow` (`workflows: { developStoryWorkflow,
   developTaskWorkflow }`) — the `developStoryWorkflow` id/handle is untouched. Cold-resume is supported by
   **reusing** `resumeDevelopStoryRun(workflow: developTaskWorkflow, …)` after generalizing its
   `snapshotState.storyBranch` read (and `validateResumeSnapshot`) to `workItemBranch ?? storyBranch`, and
   neutralizing the `ResumeError` message wording (E4). No new per-task resume entrypoint is authored.

6. **FR9(b) enforced (not merely declared).** (a) **Regression** — the generic `workspace-path-guard`
   already refuses `task.{id}.*` doc/artifact paths (task.2 accepted; **no guard code added/modified** —
   CR4). (b) **New** — `taskDescriptor.writableSections` lists the task-doc writable headings and
   `statusLifecycle` carries the task lifecycle, and the deterministic dev-record/doc tool is generalized to
   consume the descriptor's writable-section set (and heading labels) instead of the hardcoded story
   `WRITABLE_SECTIONS`; `storyWritableSections` reproduces the current set so develop-story writes are
   byte-equivalent.

7. **New strip-types-safe specs cover assembly, fragments & registration intent.** New specs assert:
   `taskAgentFragments` values (label, gate pattern, task nouns, writable sections); the generalized
   builders interpolate task nouns for `taskAgentFragments` and (regression) story nouns for
   `storyAgentFragments` (byte-equivalence baselines unchanged); `taskDescriptor.kind === 'task'`, its
   `stateSchema`/`inputSchema` are the task schemas, `branchStrategy.hasParentBranch === false`,
   `statusLifecycle` triple, and `writableSections` equals `taskWritableSections`; the generalized
   dev-record guard accepts task sections and still accepts the story set. Per project memory, the
   `@mastra/core` modules (the agents, `develop-task-workflow.ts`, `index.ts`) are **type/regression-verified
   only** — NOT imported from a strip-types spec; workflow registration/invocation is verified by `tsc` +
   `mastra build` + the Mastra server, mirroring `develop-story-workflow.spec.ts` (which tests schema/pure
   helpers, never the workflow object).

8. **(IV) No regression; type-clean; server registers & invokes both.** The full existing suite passes
   **unchanged** — `developStoryWorkflow` id/handle, the byte-equivalence baselines in
   `instruction-templates.spec.ts`, `dev-record.spec.ts`, `develop-story-workflow.spec.ts`, and the shared
   `pipeline/` layer behaviour all green. `developTaskWorkflow` reuses the shared loop bounds, four gates,
   and suspend/resume code paths without re-implementation (NFR3); the Mastra server registers and invokes
   it alongside develop-story. `tsc --noEmit` is clean and `mastra build` is green.

## Tasks / Subtasks

> Detailed implementation guide: [story.15.4.plan.task-descriptor-assembly-and-wiring.md](story.15.4.plan.task-descriptor-assembly-and-wiring.md)

- [x] **Task 1: Generalize the shared instruction templates (FR8)** (AC: 1) — epic.14 finding (NFR7)
  - [x] Edit `src/mastra/pipeline/agents/instruction-templates.ts` — add the work-item-neutral fields to `AgentInstructionFragments` (`workItemNoun`, `criteriaLabel`, and any other story literal the review/qa/finalise builders interpolate — audit the prose); parameterize those literals in `buildReviewInstructions`/`buildQaInstructions`/`buildFinaliseInstructions` (and develop/qaFix/commit where they say "story") [Source: src/mastra/pipeline/agents/instruction-templates.ts:24-31,51-474]
  - [x] **Review-dimension labels (review decision 2026-06-17):** the audit MUST enumerate the review builder's story-shaped **dimension labels** ("Epic Alignment", "Previous Story Continuity") — not just plain nouns. Add review-dimension label fields to `AgentInstructionFragments` (e.g. `reviewDimensionLabels`) and interpolate them into the review prose; keep the seven `reviewOutputSchema` discriminator **keys** untouched (schema unchanged — only the human-facing labels are fragment-driven). QA & finalise generalize via `workItemNoun`/`criteriaLabel` alone (verified: their prose is already work-item-agnostic; finalise Dimension 1 only needs `criteriaLabel`). [Source: review-story Q1 decision; buildReviewInstructions dimension list]
  - [x] Edit `src/mastra/pipelines/develop-story/story-agent-fragments.ts` — add the story values for the new fragment fields (`workItemNoun: 'story'`, `criteriaLabel: 'Acceptance Criteria'`, the review-dimension labels `'Epic Alignment'`/`'Previous Story Continuity'`, …) so `storyAgentFragments` output is byte-identical [Source: src/mastra/pipelines/develop-story/story-agent-fragments.ts:42-46]
  - [x] Confirm the byte-equivalence baselines in `instruction-templates.spec.ts` still pass unchanged (the story fragment values reproduce the exact pre-extraction text)

- [x] **Task 2: `taskWritableSections` + `taskAgentFragments`** (AC: 1) — descriptor pieces
  - [x] Create `src/mastra/pipelines/develop-task/task-agent-fragments.ts` — export `taskWritableSections: readonly string[]` (the canonical task write surface: `Progress Tracking`, `Implementation Record`, Dev-Record subsections the task doc carries, `Change Log`, `Status`) and `taskAgentFragments: AgentInstructionFragments` (`pipelineLabel: 'develop-task'`, `writableSections: taskWritableSections`, `artifactNaming: { gateFilePattern: 'task.{id}.gate.{num}.{name}.yml' }`, task nouns) [Source: src/mastra/pipelines/develop-story/story-agent-fragments.ts:17-46; develop-task skill §Authorized Task Updates]
  - [x] Keep this module `@mastra/core`-free (so the assembly spec can import it under strip-types)

- [x] **Task 3: Six task role agents** (AC: 2) — built from the shared builders
  - [x] Create `src/mastra/pipelines/develop-task/agents/` (or co-located) — `review-task-agent.ts`, `develop-task-agent.ts`, `qa-task-agent.ts`, `qa-fix-task-agent.ts`, `finalise-task-agent.ts`, `commit-task-agent.ts`, each `new Agent({ instructions: build*Instructions(taskAgentFragments), model: agentModelConfig, tools: {…} })` mirroring `agents/develop-story/*-agent.ts` and re-exporting the unchanged output schema [Source: src/mastra/agents/develop-story/review-agent.ts:1-47; qa-story-agent.ts; finalise-agent.ts; commit-agent.ts]
  - [x] Reuse the exact tool sets per role from the develop-story agents (the tools are work-item-agnostic — they resolve paths via `requestContext`/`repoRoot`)

- [x] **Task 4: Assemble `taskDescriptor`** (AC: 3) — the convergence point
  - [x] Create `src/mastra/pipelines/develop-task/task-descriptor.ts` — `taskDescriptor: WorkItemDescriptor = { kind: 'task', artifactNaming: taskArtifactNaming, branchStrategy: taskBranchStrategy, statusLifecycle: { inProgress: 'in-progress', readyForReview: 'ready-for-review', accepted: 'accepted' }, writableSections: [...taskWritableSections], resolveStep: resolveTaskStep as Step, agents: { … six task agents }, stateSchema: developTaskStateSchema, inputSchema: developTaskInputSchema }` [Source: src/mastra/pipelines/develop-story/story-descriptor.ts:33-61; story.15.1 AC2 seam; story.15.2 AC2-3; story.15.3 AC2]
  - [x] Verify imports are `pipelines/` → `pipeline/` only (no `pipeline/` module imports a task concept)

- [x] **Task 5: `developTaskWorkflow` + additive registration** (AC: 4, 5) — wiring
  - [x] Create `src/mastra/pipelines/develop-task/develop-task-workflow.ts` — `export const developTaskWorkflow = createDevelopPipeline(taskDescriptor)` (mirrors `develop-story-workflow.ts`) [Source: src/mastra/pipelines/develop-story/develop-story-workflow.ts:1-22]
  - [x] Edit `src/mastra/index.ts` — import `developTaskWorkflow`; change `workflows: { developStoryWorkflow }` → `workflows: { developStoryWorkflow, developTaskWorkflow }` (additive; `developStoryWorkflow` handle untouched) [Source: src/mastra/index.ts:26,65]
  - [x] Confirm `workflowIdFor('task')` ⇒ `'develop-task-workflow'` (factory `create-develop-pipeline.ts:86-88`) — no factory edit needed beyond the 15.1 seam

- [x] **Task 6: Cold-resume — reuse `resumeDevelopStoryRun`, generalize the branch read (E4)** (AC: 5) — epic.14 finding
  - [x] Edit `src/mastra/pipeline/workspace/resume-run.ts` — `const branch = snapshotState.workItemBranch ?? snapshotState.storyBranch!` (pass `branch` to `isWorkingTreeReady`/`reMaterialize`); neutralize `ResumeError` message to a work-item-agnostic phrasing (secret-free, NFR8) [Source: src/mastra/pipeline/workspace/resume-run.ts:38-43,150-156]
  - [x] Edit `src/mastra/pipeline/workspace/resume-readiness.ts` — `validateResumeSnapshot` accepts `state.workItemBranch ?? state.storyBranch`; add `workItemBranch?` to `ResumableSnapshot` [Source: src/mastra/pipeline/workspace/resume-readiness.ts:14-45]
  - [x] Confirm `isWorkingTreeReady({ storyBranch })` is fed the resolved branch (rename the arg to a neutral `branch` if it clarifies; behaviour-neutral) [Source: src/mastra/pipeline/workspace/re-materialize.ts:75-85]
  - [x] Do NOT author a new per-task resume entrypoint — the generic `resumeDevelopStoryRun(developTaskWorkflow, …)` resumes the task run

- [x] **Task 7: Generalize the dev-record write surface to the descriptor sections (FR9(b))** (AC: 6) — epic.14 finding
  - [x] Edit `src/mastra/agents/develop-story/develop-output.ts` — generalize `isWritableStorySection` to test against a supplied writable-section set (default = the current `WRITABLE_SECTIONS` so story is byte-equivalent); export a way to evaluate against `descriptor.writableSections` [Source: src/mastra/agents/develop-story/develop-output.ts:21-31,41-43]
  - [x] **Case-normalize BOTH sides (load-bearing — review finding 2026-06-17):** the existing guard compares `heading.toLowerCase().trim()` against a **pre-lowercased** `WRITABLE_SECTIONS` constant, but `descriptor.writableSections` (`storyWritableSections` / `taskWritableSections`) is **Title-Case** (`'Dev Agent Record'`, `'Status'`). When the guard consumes the descriptor set it MUST lowercase/trim the allowed-set entries too (e.g. build the comparison Set from `entries.map(e => e.toLowerCase().trim())`) — otherwise Title-Case `storyWritableSections` matches nothing and the live develop-story write path breaks. Add a spec case asserting Title-Case `storyWritableSections` AND `taskWritableSections` entries still match their (lowercased) headings.
  - [x] Edit `src/mastra/tools/develop-story/dev-record.ts` + `dev-record-tool.ts` — source the heading-target labels (Dev-Record / Change Log / Tasks-equivalent / Status) from the active work-item section set rather than hardcoded `## Dev Agent Record` / `## Change Log` regexes; story labels reproduce the current behaviour byte-for-byte [Source: src/mastra/tools/develop-story/dev-record.ts:77-213; dev-record-tool.ts:1-61]
  - [x] Confirm `assertWritable`'s error message + the FR6 guard semantics are preserved for the story path; verify the task labels (`Implementation Record`, `Progress Tracking`, …) pass for a task and the read-only sections (Acceptance Criteria/Dev Notes/Testing) still throw

- [x] **Task 8: Co-located strip-types-safe specs** (AC: 7) — Testing Strategy
  - [x] Create `src/mastra/pipelines/develop-task/task-agent-fragments.spec.ts` — assert `taskAgentFragments.pipelineLabel === 'develop-task'`, `artifactNaming.gateFilePattern === 'task.{id}.gate.{num}.{name}.yml'`, task nouns, `taskWritableSections` membership
  - [x] Edit `src/mastra/pipeline/agents/instruction-templates.spec.ts` — add cases asserting `build*Instructions(taskAgentFragments)` interpolate the task nouns (`develop-task`, `task`, `Success Criteria`); the existing **story** byte-equivalence baselines stay unchanged + green [Source: src/mastra/pipeline/agents/instruction-templates.spec.ts]
  - [x] Create `src/mastra/pipelines/develop-task/task-descriptor.spec.ts` — a strip-types-safe spec that asserts the **non-`@mastra/core`** descriptor facts it can reach (kind, statusLifecycle triple, `writableSections` === `taskWritableSections`, `branchStrategy.hasParentBranch === false`); if importing `task-descriptor.ts` pulls in `@mastra/core` via the agents/resolveStep, assert these via the fragment/strategy modules instead and verify the descriptor by typecheck [Source: project memory — test-runner-strip-types-constraints]
  - [x] Edit `src/mastra/tools/develop-story/dev-record.spec.ts` (or `develop-output` spec) — add cases: a task writable-section set accepts `Implementation Record`/`Progress Tracking`/`Change Log`/`Status` and rejects `Acceptance Criteria`; the default story set is unchanged + green; **and a case proving Title-Case `storyWritableSections`/`taskWritableSections` entries still match their headings (case-normalization, Task 7)** [Source: src/mastra/tools/develop-story/dev-record.spec.ts]
  - [x] Do **NOT** add a strip-types spec importing the task agents, `develop-task-workflow.ts`, or `index.ts` (`@mastra/core` doesn't load under strip-types) — verified by typecheck + `mastra build` [Source: project memory — test-runner-strip-types-constraints]

- [x] **Task 9: Verification gate — full suite + typecheck + build + server invoke** (AC: 8) — IV
  - [x] `npm test` — new specs pass; full suite green (esp. `instruction-templates.spec.ts` baselines, `dev-record.spec.ts`, `develop-story-workflow.spec.ts`, `pipeline-state.spec.ts`, the 8 tracker specs, `branch.spec.ts`)
  - [x] `npm run typecheck` — clean (the new fragment fields, the descriptor `stateSchema`/`inputSchema` seam, the generalized guard, the resume branch read all compose with `createWorkflow`/factory typing)
  - [x] `mastra build` green; start the Mastra server and confirm BOTH `develop-story-workflow` and `develop-task-workflow` register and are invocable (the runnable/resumable IV) — see project memory on `mastra dev` storage paths
  - [x] `git diff` confirms: new `pipelines/develop-task/*` files + the **additive** edits to `instruction-templates.ts`, `story-agent-fragments.ts`, `resume-run.ts`, `resume-readiness.ts`, `re-materialize.ts` (arg name), `develop-output.ts`, `dev-record.ts`/`dev-record-tool.ts`, and the one `index.ts` registration line — and that `developStoryWorkflow`'s id, the factory spine, the four gates, and the shared loop bounds are untouched
  - [x] Record the FR8 / E4 / FR9(b) escalations as epic.14 findings in the implementation report (Story 15.5 confirms clean resolution)

## Dev Notes

### Previous Story Insights

- **Story 15.1** delivers `developTaskStateSchema` and the factory `stateSchema?`/`inputSchema?` seam
  (`WorkItemDescriptor` gained two optional schema fields; `createDevelopPipeline` `??`-falls-back to the
  story schemas). 15.4 **supplies both** on `taskDescriptor` so `developTaskWorkflow`'s state is
  `developTaskStateSchema` and input is `developTaskInputSchema`. [Source: story.15.1 AC1-AC2]
- **Story 15.2** delivers `developTaskInputSchema`, `taskBranchStrategy` (`{ workItemBranch: deriveTaskBranch,
  hasParentBranch: false }`), the generic `workItemBranch` state field (written by `resolveTaskStep`), the
  `resolveTaskStep` Phase-0 step, and the `BranchStrategy.hasParentBranch` policy + `create-branch`/
  `create-pr` generalizations. 15.4 **assembles** `taskBranchStrategy`, `resolveTaskStep`, and
  `developTaskInputSchema`. The generic `workItemBranch` field is the SAME field E4's resume generalization
  reads. [Source: story.15.2 AC2-4]
- **Story 15.3** delivers `taskArtifactNaming` (`report: ({taskId}) => 'task.'+taskId`), the reshaped
  work-item-agnostic `ArtifactNaming.report` stem, and the `reportBaseName`/generic-`issueRef` seams. 15.4
  **assembles** `taskArtifactNaming` onto `taskDescriptor.artifactNaming`; the gate-file pattern
  (`task.{id}.gate.*`) is supplied here via `taskAgentFragments.artifactNaming.gateFilePattern` (NOT
  `descriptor.artifactNaming`), exactly as 15.3 scoped it. [Source: story.15.3 AC2; epic E3 note line 125]
- **setState-strip constraint (load-bearing, carried from 15.1/15.2/15.3):** generic steps declare
  `workItemPipelineStateSchema` and only **read** state; `resolveTaskStep` declares `developTaskStateSchema`
  and writes the task fields. This is why E4 reads the **generic** `workItemBranch` (on the composed
  schema), not `taskBranch` (task-only). [Source: src/mastra/pipeline/state/work-item-extension.ts:11-26]

### Data Models — the descriptor + the generalized fragments

`taskDescriptor` assembled from 15.1–15.3 pieces + the AC1/AC2 fragments:

```ts
// pipelines/develop-task/task-descriptor.ts
export const taskDescriptor: WorkItemDescriptor = {
  kind: 'task',
  artifactNaming: taskArtifactNaming,              // 15.3 (report stem 'task.{id}')
  branchStrategy: taskBranchStrategy,              // 15.2 ({ deriveTaskBranch, hasParentBranch:false })
  statusLifecycle: { inProgress: 'in-progress', readyForReview: 'ready-for-review', accepted: 'accepted' },
  writableSections: [...taskWritableSections],     // FR9(b) task write surface
  resolveStep: resolveTaskStep as Step,            // 15.2
  agents: { review, develop, qa, qaFix, finalise, commit },  // six task agents (AC2)
  stateSchema: developTaskStateSchema,             // 15.1 seam
  inputSchema: developTaskInputSchema,             // 15.1 seam + 15.2 definition
};
```
[Source: src/mastra/pipeline/descriptor/work-item-descriptor.ts:71-96 (+15.1 seam fields); story-descriptor.ts:33-61]

Generalized `AgentInstructionFragments` (FR8 — additive epic.14 finding). Add the work-item nouns the prose
needs; the exact set is determined by auditing the literals in the review/qa/finalise builders:

| New fragment field | Story value | Task value | Interpolated in |
|--------------------|-------------|-----------|-----------------|
| `workItemNoun` | `'story'` | `'task'` | review/develop/qa/qaFix/finalise prose ("a single {noun} document") |
| `criteriaLabel` | `'Acceptance Criteria'` | `'Success Criteria'` | review (scoring), finalise (AC traceability dim) |
| `pipelineLabel` (existing) | `'develop-story'` | `'develop-task'` | every role opening |
| `artifactNaming.gateFilePattern` (existing) | `story.{epic}.{story}.gate.{num}.{name}.yml` | `task.{id}.gate.{num}.{name}.yml` | qa/finalise gate references |

- **Byte-equivalence is per-fragment:** `storyAgentFragments` supplies the story values ⇒
  `build*Instructions(storyAgentFragments)` output is character-identical (the `instruction-templates.spec.ts`
  baselines prove it). New spec cases prove the task fragments interpolate the task nouns. Output schemas
  unchanged. [Source: src/mastra/pipeline/agents/instruction-templates.ts:11-12 (byte-equivalence note); spec]

`taskWritableSections` (FR9(b) — mirrors `storyWritableSections`, single source for fragments + descriptor):

- The canonical task write surface (the dev/qa-fix agents' FR6 writes): `Progress Tracking` (subtask ticks),
  `Implementation Record` (≈ Dev Agent Record + Completion Notes / File List / Debug Log), `Change Log`,
  `Status`. Confirm exact headings against the real dogfood task doc at implementation time (the task-doc
  template; create-task output). [Source: docs/tasks/task.3.*/task.3.*.md headings; develop-task skill §Step 3]

### API Specifications — factory seam, resume generalization, dev-record generalization

**Factory wiring (no factory edit beyond 15.1's seam):** `createDevelopPipeline(taskDescriptor)` installs
`stateSchema: descriptor.stateSchema ?? workItemPipelineStateSchema` and `inputSchema: descriptor.inputSchema
?? developStoryInputSchema` (the 15.1 `??` seam). `taskDescriptor` supplies both ⇒ task schemas selected;
`workflowIdFor('task')` ⇒ `'develop-task-workflow'`. The spine (Phase -1 → Phase 0 → Stages 1–8), the four
gates, and the bounded loops are reused verbatim. [Source: src/mastra/pipeline/factory/create-develop-pipeline.ts:86-153 + story.15.1 seam]

**Resume generalization (E4):** the three `storyBranch` reads become `workItemBranch ?? storyBranch`. For a
story, `workItemBranch` is present post-15.2 (and `storyBranch` always was) ⇒ byte-equivalent; for a task,
`workItemBranch = feature/task.{id}.{name}` and `storyBranch` is unset ⇒ resolves to the task branch. The
cold/warm reconstruction logic, the credential handling (NFR8), and the `RequestContext` rebuild are all
unchanged — only the branch SOURCE generalizes. [Source: src/mastra/pipeline/workspace/resume-run.ts:38-43,150-185; resume-readiness.ts:32-45]

**Dev-record generalization (FR9(b)):** `isWritableStorySection`/`assertWritable` test against the active
work item's writable-section set (default = today's `WRITABLE_SECTIONS` ⇒ story byte-equivalent), and the
heading-target regexes in `dev-record.ts` source their labels from that set. The story labels are unchanged,
so develop-story's write path is byte-for-byte preserved; the task labels (`Implementation Record`,
`Progress Tracking`, …) unlock the task write surface. The tool's `repoRoot(requestContext)` / FR21 rooting
and the FR6 read-only rejection (Acceptance Criteria / Dev Notes / Testing) are unchanged. [Source: src/mastra/agents/develop-story/develop-output.ts:21-43; tools/develop-story/dev-record.ts:77-213]

### Flow — descriptor assembly → factory → registration → resume

```mermaid
---
title: Story 15.4 — assembling the develop-task pipeline from the 15.1–15.3 seams
---
flowchart TD
  subgraph pieces["Delivered by 15.1–15.3 + this story's fragments"]
    SS["developTaskStateSchema (15.1)"]
    IS["developTaskInputSchema (15.2)"]
    BS["taskBranchStrategy (15.2)"]
    RS["resolveTaskStep (15.2)"]
    AN["taskArtifactNaming (15.3)"]
    AF["taskAgentFragments<br/>+ generalized templates (15.4 / FR8)"]
    AG["six task agents (15.4)"]
  end
  AF --> AG
  SS & IS & BS & RS & AN & AG --> TD["taskDescriptor (15.4 / FR1-2)"]
  TD --> F["createDevelopPipeline(taskDescriptor)<br/>via 15.1 stateSchema?/inputSchema? seam"]
  F --> WF["developTaskWorkflow<br/>id = develop-task-workflow"]
  WF --> REG["index.ts: workflows { developStoryWorkflow, developTaskWorkflow }<br/>(additive — NFR5)"]
  WF --> RES["resumeDevelopStoryRun(developTaskWorkflow, …)<br/>workItemBranch ?? storyBranch (E4)"]
```

**Architectural assumptions:** the factory + `pipeline/` spine are consumed unmodified except the three
additive generalizations (templates / resume read / dev-record surface), each an epic.14 finding. The
develop-story path is byte-equivalent because every generalization defaults to the historical story value.

### File Locations

[Source: src/mastra/pipeline/** and src/mastra/pipelines/** as confirmed by the Step 4 structure walk]

- **New:** `pipelines/develop-task/task-agent-fragments.ts`, `task-descriptor.ts`,
  `develop-task-workflow.ts`, the six task agent modules (co-located under `pipelines/develop-task/agents/`
  or alongside), and their specs.
- **Edit (additive):** `pipeline/agents/instruction-templates.ts` (work-item nouns),
  `pipelines/develop-story/story-agent-fragments.ts` (story values for the new fields),
  `pipeline/workspace/resume-run.ts` + `resume-readiness.ts` + `re-materialize.ts` (branch read),
  `agents/develop-story/develop-output.ts` + `tools/develop-story/dev-record.ts` + `dev-record-tool.ts`
  (writable-section generalization), `src/mastra/index.ts` (one additive registration line).
- **Must stay untouched:** `pipeline/factory/create-develop-pipeline.ts` (the 15.1 seam already lands the
  schema override; no further edit), the spine steps/gates/loops, `pipelines/develop-story/story-descriptor.ts`
  + `develop-story-workflow.ts` (except the additive fragment-value edit in `story-agent-fragments.ts`),
  the agent-output schemas, the tracker transport.

### Project Structure Notes

Layering invariant holds: `pipelines/develop-task/*` (consumer layer) imports the generic `pipeline/` layer
(factory, descriptor type, instruction-template builders, `developTaskStateSchema`) — the allowed
`pipelines/` → `pipeline/` direction. The FR8 / E4 / FR9(b) edits in the generic layer are
**work-item-agnostic** (neutral fragment fields, a `workItemBranch ?? storyBranch` chain, a
descriptor-driven writable-section set) — no `pipeline/` or `tools/`/`agents/develop-story/` module imports a
task concept. The dev-record tool lives under `tools/develop-story/` (a known 14.x naming home); its
generalization is work-item-neutral and the directory name is not re-homed by this story. [Source: src/mastra/pipeline/descriptor/work-item-descriptor.ts:11-14 — one-way layering]

### Testing

- **Runner:** `npm test` → `node --experimental-strip-types --test "src/**/*.spec.ts"`. `@mastra/core` does
  NOT load under strip-types (project memory) — so `task-agent-fragments.ts`, `instruction-templates.ts`,
  `develop-output.ts`, and `dev-record.ts` are spec-loadable (zod/string-only), but the **agents**,
  `task-descriptor.ts` (imports agents + resolveStep), `develop-task-workflow.ts`, and `index.ts` are
  **type/regression-verified only** (`tsc` + `mastra build` + server invoke). Mirror
  `develop-story-workflow.spec.ts`, which tests schema + pure helpers (`deriveStoryBranch`, `decideLiteMode`)
  and never imports the workflow object. [Source: project memory — test-runner-strip-types-constraints; src/mastra/pipelines/develop-story/develop-story-workflow.spec.ts:1-80]
- **Patterns to mirror:** `instruction-templates.spec.ts` (byte-equivalence baselines — keep story cases
  green, add task-noun cases); `dev-record.spec.ts` (writable-surface accept/reject cases); the descriptor
  facts assertable without `@mastra/core` (kind, statusLifecycle, writableSections, hasParentBranch).
- **Co-location:** `.spec.ts` beside source, no `__tests__/` (test-co-location-enforcer).
- **Schema declarations:** any new step/agent declares its schemas with zod (coding-standards §Schemas) —
  but no new step is added here (resolveStep is 15.2; agents reuse existing output schemas).
- **Server-invoke IV:** start `mastra dev` and confirm both workflows register/invoke. Per project memory,
  `mastra dev` cwd is `src/mastra/public/`; use bare DB filenames + gitignore WAL/SHM sidecars.

### Manual Testing Steps

This is a non-user-facing pipeline-internals + wiring change (no app screen). "Manual" verification is the
developer-run command gate plus the Mastra-server registration check, not a UI walkthrough.

**Prerequisites**: repo on the story branch; deps installed (`npm install`); stories 15.1 + 15.2 + 15.3
merged (or their schema/resolve/naming seams present).

**Verification Steps**:
- **AC1/AC2**: `node --experimental-strip-types --test src/mastra/pipeline/agents/instruction-templates.spec.ts src/mastra/pipelines/develop-task/task-agent-fragments.spec.ts` → story baselines green; task-noun cases pass; `taskAgentFragments` values correct.
- **AC3/AC4**: `npm run typecheck` → clean; `git diff src/mastra/pipelines/develop-task/task-descriptor.ts` → assembles the 15.1–15.3 pieces + the six agents + the `stateSchema`/`inputSchema` seam; `develop-task-workflow.ts` is one factory call.
- **AC5**: `git diff src/mastra/index.ts` → one additive `developTaskWorkflow` entry; `git diff src/mastra/pipeline/workspace/resume-run.ts resume-readiness.ts` → `workItemBranch ?? storyBranch`; `mastra build` green; start `mastra dev` and confirm both `develop-story-workflow` and `develop-task-workflow` are listed/invocable.
- **AC6**: `node --experimental-strip-types --test src/mastra/tools/develop-story/dev-record.spec.ts` → task sections accepted, read-only sections rejected, story set unchanged.
- **AC8**: `npm test` → full suite green (esp. `instruction-templates.spec.ts`, `dev-record.spec.ts`, `develop-story-workflow.spec.ts`, the 8 tracker specs); `npm run typecheck` → clean.

**Edge Cases / Key Risks**:
- **Byte-equivalence drift (highest risk):** the FR8 template generalization must leave `storyAgentFragments`
  output character-identical — a missed literal or a default that differs from `'story'` breaks the
  `instruction-templates.spec.ts` baselines (and silently changes the live develop-story agents). Mitigation:
  every new fragment field defaults to / is supplied the exact current story literal; run the baseline spec.
- **Dev-record generalization touches develop-story's live write path:** the FR9(b) change is the riskiest —
  the story labels MUST reproduce the current `WRITABLE_SECTIONS` set + heading regexes exactly. Mitigation:
  default the section set to today's constant; assert the story cases in `dev-record.spec.ts` stay green.
- **Case mismatch when feeding the descriptor set to the guard (concrete trap):** `WRITABLE_SECTIONS` is
  lowercased and the guard lowercases only the *candidate* heading, but `descriptor.writableSections` is
  Title-Case — passing it through unnormalized rejects every write. Mitigation: lowercase/trim BOTH sides
  when constructing the comparison set; cover with a Title-Case spec case (see Task 7).
- **Reading `taskBranch` instead of `workItemBranch` in resume** (would be a layering/strip violation and
  unset on the generic snapshot) — read the generic `workItemBranch` (the 15.2 field), `?? storyBranch`.
- **Non-additive `index.ts` edit** (re-ordering or renaming `developStoryWorkflow`) — append only; the
  develop-story id/handle is immutable (NFR5/CR1).
- **Forking the templates (option c) instead of generalizing** — re-introduces prose drift; the ratified
  path is generalize-in-place (option b).
- **Cross-story (15.2/15.3):** the descriptor relies on `workItemBranch`, `reportBaseName`, the reshaped
  `ArtifactNaming.report`, and `BranchStrategy.hasParentBranch` already existing — if 15.2/15.3 are not yet
  merged at implementation time, coordinate (do not re-author those seams here; this story only assembles).

### Rollback Plan

- **What to revert**: the single story PR (new `pipelines/develop-task/*` files: `task-agent-fragments.ts`,
  `task-descriptor.ts`, `develop-task-workflow.ts`, the six task agents + specs; the additive edits to
  `instruction-templates.ts`, `story-agent-fragments.ts`, `resume-run.ts`, `resume-readiness.ts`,
  `re-materialize.ts`, `develop-output.ts`, `dev-record.ts`/`dev-record-tool.ts`, and the one `index.ts`
  registration line).
- **Revert steps**: `git revert` the PR. No migration, no durable-state reshape — no run persists a task
  snapshot until this story wires the workflow (and `developTaskWorkflow` is purely additive). After revert,
  the Mastra server registers only `developStoryWorkflow` again.
- **Impact of rollback**: none on `developStoryWorkflow` (its id/handle, instructions byte-equivalence, write
  surface, and resume path are unchanged by design); the only loss is the not-yet-dogfooded
  `develop-task-workflow` registration.
- **Rollback complexity**: **Simple** (revert PR). No DB migration. The generalizations default to the story
  values, so reverting them cannot leave develop-story in a broken intermediate state.

### Technical Constraints

- **No new external dependency** (epic NFR). zod `^4` + existing `@mastra/core ^1.38.0` only. [Source: epic Existing System Context]
- **Additive-only / CR1/CR2**: `developStoryWorkflow` id/handle, input schema, state schema, agent
  instructions (byte-equivalent), and write surface unchanged; in-flight develop-story runs stay resumable
  (the resume generalization is `?? storyBranch`).
- **CR3 — code consistency**: tool/pure-helper split, request-scoped handles, discriminated-union agent
  outputs (unchanged), type-strip-safe helpers, ADR 0001 invariants; the assembly follows the
  `storyDescriptor`/`develop-story-workflow.ts` pattern.
- **CR4 — integration compatibility**: tracker adapters/transport, sandbox/workspace seam, credential
  resolution reused **unmodified**; the `workspace-path-guard` is NOT modified (it already refuses
  `task.{id}.*` — task.2). The 8 tracker specs stay green.
- **NFR3 — no re-implementation**: `developTaskWorkflow` reuses the shared bounded loops (`MAX_ITER`/
  `MAX_QA_CYCLES`), the four Epic-13 gates, and the suspend/resume code paths via the factory — no
  task-specific control-flow divergence.
- **NFR5 — additive registration**: `index.ts` gains one workflow entry; nothing is removed/renamed.
- **NFR7 — escalations, not forks**: FR8 template generalization, E4 resume branch read, FR9(b) dev-record
  generalization are recorded as epic.14 contract findings (in the implementation report), each additive and
  backward-compatible — never a local fork/patch of shared-layer behaviour.
- **NFR8 — secret-free**: the `ResumeError` message stays operator-facing and never contains a token or
  authenticated URL; credentials remain `requestContext`-only.
- **FR10 — cold-resume**: supported by reusing `resumeDevelopStoryRun(developTaskWorkflow, …)` (no new
  entrypoint).
- **Node ≥ 22.13**, TypeScript ESM, no build step for specs; `mastra build` must stay green. [Source: epic Technology stack]

## Change Log

| Date       | Version | Description                                                                                          | Author   |
| ---------- | ------- | -------------------------------------------------------------------------------------------------- | -------- |
| 2026-06-16 | 1.0     | Initial draft created by Scrum Master; three drafting-time resolutions ratified — FR8 (generalize the shared instruction templates with work-item nouns, supply `taskAgentFragments`; story output byte-equivalent), E4 (reuse `resumeDevelopStoryRun`, generalize the `storyBranch` read to `workItemBranch ?? storyBranch` across resume-run/resume-readiness), and FR9(b) (the hardcoded story `WRITABLE_SECTIONS` cannot consume task sections → generalize the dev-record write surface to descriptor-driven labels). All three are additive epic.14 findings, not forks. | SM Agent |
| 2026-06-17 | 1.1     | Review pass (review-story, READY 8.4/10) — applied Important fixes: AC1/Task 1 expanded with review-dimension **label** fragments (re-label "Epic Alignment"/"Previous Story Continuity" for tasks; seven `reviewOutputSchema` keys stay fixed) per the FR8 review decision; Task 7/Task 8/Edge Cases gained the dev-record guard **case-normalization** requirement (descriptor `writableSections` is Title-Case, guard set is lowercased — normalize both sides); title heading corrected to bracket form. | Review-Story |
| 2026-06-17 | 1.2     | Review passed — status promoted Draft → Ready for Development. | Review-Story |
| 2026-06-17 | 1.3     | Implementation complete (develop-story pipeline, /develop). All 9 tasks done: FR8 template generalization (work-item nouns + criteria label + review-dimension labels + section labels; story output byte-identical), `taskAgentFragments`/`taskWritableSections`, six task agents, `taskDescriptor`, `developTaskWorkflow` + additive `index.ts` registration, E4 resume branch-read generalization, FR9(b) dev-record write-surface generalization (descriptor-driven + requestContext seam, case-normalized). 740 tests green, `tsc --noEmit` clean, `mastra build` green, both workflows register/resolve. Status → Ready for Review. | Dev Agent |

## Dev Agent Record

### Agent Model Used

claude-opus-4-8 (Claude Code, `/develop` under the `/develop-story` pipeline)

### Debug Log References

- Byte-equivalence guard (`instruction-templates.spec.ts`): all 6 story baselines stayed character-identical after the FR8 generalization (verified twice — after the noun/label parameterization and again after adding `sectionLabels`).
- Full suite: 740 tests, 0 failures (`node --experimental-strip-types --test "src/**/*.spec.ts"`).
- No retained failure logs (all green; `.claude/state/test-output-*.log` removed on pass).

### Completion Notes List

- **FR8 (Task 1):** Extended `AgentInstructionFragments` with `workItemNoun`, `criteriaLabel`, `reviewDimensionLabels`, and `sectionLabels` (the last was required because the develop builder's `section()` calls validate write-surface labels against `writableSections` — a task with different headings would throw without fragment-driven labels). `storyAgentFragments` supplies the exact pre-extraction literals ⇒ byte-equivalent.
- **Tasks 2–5:** `task-agent-fragments.ts` (+ `taskWritableSections`, `taskDocHeadings`), six task agents (distinct `*-task-agent` ids, reused tool sets, re-exported unchanged output schemas), `task-descriptor.ts`, `develop-task-workflow.ts`, additive `index.ts` registration. `workflowIdFor('task')` ⇒ `develop-task-workflow` (no factory edit).
- **E4 (Task 6):** `resume-run.ts` reads `workItemBranch ?? storyBranch`; `resume-readiness.ts` accepts either + adds `workItemBranch?`; `ResumeError` message neutralized. `re-materialize.ts` param name kept (behaviour-neutral). A new resume-readiness spec case covers the task-branch path.
- **FR9(b) (Task 7):** `develop-output.ts` generalized to `isWritableSection(heading, allowed?)` + `normalizeSections()` (default = story set ⇒ byte-equivalent); `dev-record.ts` functions thread an optional `DevRecordConfig` (allowed set + heading labels, default story); `dev-record-tool.ts` reads work-item-neutral `docWritableSections`/`docHeadings` from `requestContext` (default story); `resolveTaskStep` publishes the task set/headings on `requestContext`. Tool stays work-item-agnostic (no task import → layering preserved).
- **Verification (Task 9):** full suite + typecheck + build green; both `develop-story-workflow` and `develop-task-workflow` resolve from the live mastra instance with correct ids.
- **Resume-path note (epic.14 finding):** the FR9(b) task headings flow via `requestContext` set in `resolveTaskStep` (forward run). On a cold resume the engine re-enters at the suspended step (resolveTaskStep does not re-run), so the requestContext keys would be absent and the dev-record tool would default to story headings for a task. This does not affect 15.4 (forward dogfood) but should be hardened in 15.5 by re-publishing the work-item write surface from a durable source on resume.

### File List

**New:**
- `src/mastra/pipelines/develop-task/task-agent-fragments.ts` (+ `.spec.ts`)
- `src/mastra/pipelines/develop-task/task-descriptor.ts` (+ `.spec.ts`)
- `src/mastra/pipelines/develop-task/develop-task-workflow.ts`
- `src/mastra/pipelines/develop-task/agents/{review,develop,qa,qa-fix,finalise,commit}-task-agent.ts`

**Modified (additive):**
- `src/mastra/pipeline/agents/instruction-templates.ts` (+ `.spec.ts`)
- `src/mastra/pipelines/develop-story/story-agent-fragments.ts`
- `src/mastra/pipeline/workspace/resume-run.ts`, `resume-readiness.ts` (+ `.spec.ts`)
- `src/mastra/agents/develop-story/develop-output.ts`
- `src/mastra/tools/develop-story/dev-record.ts` (+ `.spec.ts`), `dev-record-tool.ts`
- `src/mastra/pipelines/develop-task/resolve-task-step.ts`
- `src/mastra/index.ts`

**Untouched (verified):** `pipeline/factory/create-develop-pipeline.ts`, the spine steps/gates/loops, `pipelines/develop-story/story-descriptor.ts` + `develop-story-workflow.ts`, `re-materialize.ts`, the agent-output schemas.

## QA Handoff

**Completed**: [Date]
**Developer**: [Name]
**Branch**: [branch-name]
**PR**: [PR link]

### Summary of Changes

[Developer: describe what was built and any implementation decisions that affect testing]

### Testing Instructions for QA

[Developer: step-by-step instructions to verify the acceptance criteria manually]

### Areas Requiring Special Attention

[Developer: edge cases, integration points, or regressions most likely to surface]

### Known Limitations

[Developer: constraints, workarounds, or descoped items the QA tester should know]

### QA Prerequisites Checklist

- [ ] All acceptance criteria implemented
- [ ] Unit tests written and passing
- [ ] Integration tests passing (if applicable)
- [ ] Code review completed and approved
- [ ] PR merged to develop branch
- [ ] No console.log statements or debugging code left in
- [ ] CI/CD pipeline passing

## QA Report

**QA Status**: ✅ PASS · **Quality Score**: 95/100 · **Gate**: [story.15.4.gate.1.task-descriptor-assembly-and-wiring.yml](./story.15.4.gate.1.task-descriptor-assembly-and-wiring.yml)

- **Full Report**: [story.15.4.qa.1.task-descriptor-assembly-and-wiring.md](./story.15.4.qa.1.task-descriptor-assembly-and-wiring.md)
- **AC Coverage**: 8/8 · **Tests**: 740 pass / 0 fail · **NFR**: Security/Performance/Reliability/Maintainability all PASS
- **Key findings**: No critical issues. One non-blocking forward item (FR9(b) cold-resume write surface) scoped to 15.5.

## Bug Reports

### Open Bugs

[No open bugs]

### In QA Verification

[No bugs in verification]

### Closed Bugs

[No closed bugs]
