---
epic: epic.15.develop-task-pipeline
epic_number: 15
story_number: 3
title: "Task artifact naming (task.{id}.* report) + standalone tracker linkage (no epic parent)"
status: "accepted"
priority: "Medium"
prd_source: "docs/prd/development/prd.develop-task-workflow/prd.develop-task-workflow.md"
story_type: "enhancement (work-item-agnostic ArtifactNaming + report-stem wiring + generic issueRef — additive E3 escalation to epic.14)"
risk_level: "medium"
estimated_effort_hours: 8
created: 2026-06-16
updated: 2026-06-17
completed_date: 2026-06-17
pr_number: 194
dependencies:
  - "epic.14 (createDevelopPipeline factory + WorkItemDescriptor contract + pipeline/ layer — merged to develop)"
  - "story.15.1 (developTaskStateSchema + factory schema seam — provides the composed task state the new generic reportBaseName field rides)"
  - "story.15.2 (generic workItemBranch state field + work-item-agnostic read pattern — this story mirrors that seam for reportBaseName + issueRef)"
github_issue: 189
---

> Detailed implementation guide: [story.15.3.plan.task-artifact-naming-and-tracker-linkage.md](story.15.3.plan.task-artifact-naming-and-tracker-linkage.md)

# [Story 15.3] Task artifact naming + standalone tracker linkage

| Field | Value |
|-------|-------|
| Parent Epic | [#170](https://github.com/Gamaroff/syntact/issues/170) |
| GitHub Issue | [#189](https://github.com/Gamaroff/syntact/issues/189) |

## Status

Accepted

**Review**: ✅ Critical/Important + optional recommendations from `story.15.3.review.1.task-artifact-naming-and-tracker-linkage.md` implemented 2026-06-17 — tracker-hook citations corrected (AC4/Task 7/Dev Notes), H1 heading normalized, report call-site line numbers refreshed.

## Story

**As a** pipeline maintainer,
**I want** the descriptor's `task.{id}.*` artifact naming (the implementation report, wired through the descriptor) and a pipeline-scoped standalone tracker-linkage policy (a work-item-agnostic `issueRef` so tracker hooks act on the task issue, no parent-epic linkage),
**so that** task runs produce correctly-named artifacts and signal/transition/close the standalone task issue — while `developStoryWorkflow` stays byte-identical.

## E3 Resolution (decided at story-drafting time — 2026-06-16)

> The epic left **escalation E3** explicitly **open** ("E3 remains open — resolve when drafting 15.3",
> epic line 19). The epic's E3 note assumed the work was a thin signature change. Reading the **merged**
> epic.14 code surfaced two facts that widen the resolution — both ratified with the user at drafting time
> (pipeline-scoped minimal direction):

### Finding 1 — `descriptor.artifactNaming.report` is typed-but-UNCONSUMED

`ArtifactNaming.report` is keyed by `{ epicId: string; storyId: string }`
(`pipeline/descriptor/work-item-descriptor.ts:30-34`) but **no code calls it**. All seven report-using
steps call `ensureReportForStory({ epicId: state.epicId ?? '', storyId: state.storyId ?? '', … })`
**directly** — the factory explicitly defers the "deeper deterministic-step rewiring" of `artifactNaming`
to a later pass (`pipeline/factory/create-develop-pipeline.ts:56-57`). A task has **no** `epicId`/`storyId`
(15.1 added real `taskId`/`taskDir`/… instead of mapping onto the story-named fields), so a task run would
emit `story..implementation.1.md` (empty segments). **Therefore E3 must both (a) escalate the `report`
signature to a work-item-agnostic shape AND (b) actually wire the report path to consume it.**

**Chosen mechanism (ratified — "resolve-step writes report stem", mirrors 15.2's `workItemBranch` seam):**

1. **Reshape `ArtifactNaming.report`** to return the work-item **stem** (`'story.10.1'` / `'task.8'`),
   not the full `…implementation.1.md` filename, keyed by a work-item-agnostic id shape. The `{N}` run-
   number + `.implementation.{N}.md` suffix stay owned by `ensureReportForStory`/`bootstrapReport` (the
   existing contract: "the descriptor abstracts the base shape; ensureReportForStory derives `{N}`"). This
   reshape is **free of behaviour change** because `report` is currently unconsumed.
2. **One generic optional state field** `reportBaseName?: string` on the **work-item extension**
   (`work-item-extension.ts`, rides the composed `workItemPipelineStateSchema` every generic step
   declares — exactly like 15.2's `workItemBranch`). Base `pipelineStateSchema` is **untouched** (CR2).
3. **`resolve-task-step` writes** `reportBaseName: taskArtifactNaming.report({ taskId })` (= `'task.{id}'`)
   into state on success. The story resolve step **does not** write it ⇒ the field is `undefined` on the
   story path ⇒ byte-equivalent fallback. (resolveStep is descriptor-supplied and co-located with
   `taskArtifactNaming`, so it consumes the descriptor's naming authority without threading the descriptor
   into the generic `pipeline/` layer.)
4. **Generalize `ensureReportForStory`/`bootstrapReport`** to accept an optional `reportStem?: string`:
   when present ⇒ `{reportStem}.implementation.{N}.md` + a stem-titled skeleton; when absent ⇒ the existing
   `story.{epicId}.{storyId}.implementation.{N}.md` (byte-equivalent). The **seven** generic call sites
   each add one uniform additive arg `reportStem: state.reportBaseName` (a 1-line additive edit per site —
   **not** a signature reshape, and no `descriptor` import into the generic layer).

The full `ArtifactNaming.report` factory-threading alternative (passing the descriptor's report fn into all
seven steps) was **rejected** for importing the descriptor into seven generic steps; the chosen path keeps
the generic layer descriptor-free and the change additive.

### Finding 2 — the pipeline tracker layer NEVER creates or sub-issue-links issues

The pipeline's `TrackerAdapter` (`pipeline/tracker/tracker-adapter.ts:48-129`) exposes only
`signalStart` / `transitionStatus` / `setPriority` / `openPR` / `postPRComment` / `postIssueComment` /
`closeIssue` / `moveBoard` — all keyed on a **pre-existing** `issueRef`. There is **no** issue-creation and
**no** sub-issue-linkage method. The story pipeline does **not** create or link its issue either — it acts
on `issueRef: state.storyId ?? storyBranch` (`create-branch-step.ts:71`, `commit-step.ts:139`,
`finalise-step.ts:101`). The epic AC's "standalone issue **created** per `ensure-task-github-issue` /
`sync-jira-task` (board add, Priority, milestone, no Epic Link)" is a **create-task *skill*** concern that
runs **before** the pipeline (those skills are already implemented) — it is **not** a pipeline descriptor
field.

**Chosen scope (ratified — pipeline-scoped, minimal):** at the pipeline layer, "standalone tracker linkage
policy" reduces to **generalizing the `issueRef` source** to a work-item-agnostic field so the existing
tracker hooks operate on the **task** issue, and explicitly scoping standalone issue **creation** /
no-Epic-Link / board / milestone to **create-task time** (documented as out-of-pipeline-scope). No
issue-ensure/linkage seam is added to `TrackerAdapter` (rejected as a large, asymmetric escalation — the
story pipeline doesn't create/link issues, so the task pipeline shouldn't diverge). **Transport untouched ⇒
the 8 tracker specs stay green (CR4).**

> **NFR7 escalation log:** the `ArtifactNaming.report` reshape, the generic `reportBaseName` field, the
> `ensureReportForStory` `reportStem?` generalization, and the `issueRef`-source generalization are
> recorded as **epic.14 contract findings** — additive, backward-compatible, never a local fork/patch of
> shared-layer behaviour. The dogfood run (Story 15.5) is the eval that confirms they resolved cleanly.

## Acceptance Criteria

1. **`ArtifactNaming.report` escalated to a work-item-agnostic stem (E3, epic.14 finding).** The contract
   field is reshaped to return the report **stem** (`'story.{epicId}.{storyId}'` / `'task.{taskId}'`) keyed
   by a work-item-agnostic id shape (e.g. a `{ kind:'story'; epicId; storyId } | { kind:'task'; taskId }`
   discriminated union, or an equivalent generic id bag). `storyArtifactNaming.report` is updated to return
   the **stem** (`'story.{e}.{s}'`) — a no-op behaviour change because the field is currently unconsumed
   (`create-develop-pipeline.ts:56-57`). `developStoryWorkflow` stays byte-identical.

2. **`taskArtifactNaming` defined + the `task.{id}.*` report canon.** `pipelines/develop-task/task-artifact-naming.ts`
   exports `taskArtifactNaming: ArtifactNaming = { report: ({ taskId }) => 'task.' + taskId }` for Story
   15.4 to assemble onto the descriptor. The wired report file is `task.{id}.implementation.{N}.md`,
   co-located in the task directory (FR3). The **gate** pattern (`task.{id}.gate.*.yml`) is supplied via
   Story 15.4's agent fragments (`AgentArtifactNaming.gateFilePattern`) — **not** `descriptor.artifactNaming`;
   the `qa` / `bug` / `dod` / `review` `task.{id}.*` paths are permitted by the generic, already
   work-item-agnostic `workspace-path-guard` (no guard code added/modified — task.2 regression, CR4).

3. **Report-naming wired through the descriptor (E3 (b) — the deferred rewiring).** A generic optional
   `reportBaseName?: string` is added to `workItemStateExtensionSchema` (composed schema; base
   `pipelineStateSchema` untouched — CR2). `resolve-task-step` writes `reportBaseName:
   taskArtifactNaming.report({ taskId })` on success; `ensureReportForStory`/`bootstrapReport` accept an
   optional `reportStem?` and the seven generic report-using steps each pass `reportStem:
   state.reportBaseName`. With the stem present a task run emits `task.{id}.implementation.{N}.md`; with it
   absent the output is byte-identical to today's `story.{epicId}.{storyId}.implementation.{N}.md` (the
   `{N}` run-number + resume/append idempotency are unchanged).

4. **Standalone tracker linkage — pipeline-scoped (FR7).** A work-item-agnostic `issueRef` is read by the
   tracker hook call sites (`create-branch-step` signalStart, `commit-step` closeIssue, `finalise-step`
   postIssueComment) as `state.storyId ?? state.workItemBranch ?? <existing fallback>` — note the generic source
   is `storyId`/`workItemBranch` (both on the **composed** `workItemPipelineStateSchema` the generic steps
   declare), **not** `state.taskId` (which 15.1 added only to the **extended** `developTaskStateSchema`, so
   generic steps cannot read it under the setState-strip rule — the same reason 15.2 used the generic
   `workItemBranch` rather than `taskBranch`). For a task, `workItemBranch` (`feature/task.{id}.{name}`,
   written by `resolve-task-step` in 15.2) is the visible work-item identity. So a task run
   signals/transitions/closes the **task** issue with **no parent-epic linkage** (there is no
   sub-issue-linkage code to diverge from — Finding 2). The descriptor carries **no** new tracker field
   beyond what is needed to source the `issueRef`; standalone issue **creation** (board add, Priority,
   milestone "Technical Tasks (standalone)", no Epic Link) is **out of pipeline scope** — owned by
   create-task (`ensure-task-github-issue` / `sync-jira-task`) before the run, and documented as such. The
   tracker **transport** is untouched.

5. **New specs assert the naming canon + the generalizations; the 8 tracker specs stay green.** New
   strip-types-safe specs assert: `taskArtifactNaming.report({taskId})` ⇒ `'task.{id}'`; `ensureReportForStory`
   with `reportStem` ⇒ `task.{id}.implementation.{N}.md` (and `{N}` increment + existsSync resume reuse) vs
   absent ⇒ `story.{e}.{s}.implementation.{N}.md`; `storyArtifactNaming.report` ⇒ stem. The 8 existing
   `pipeline/tracker/*.spec.ts` and `implementation-report.spec.ts`'s existing cases stay **unchanged and
   green** (the `reportStem?` path is additive). Per project memory, the `@mastra/core` steps
   (`create-branch-step` etc.) are **type/regression-verified only** (not imported from a strip-types spec).

6. **(IV) No regression; type-clean.** The full existing suite passes **unchanged** — `develop-story`
   report names (`story.{e}.{s}.implementation.{N}.md`), tracker behaviour (`issueRef = storyId` path),
   `develop-story-workflow.spec.ts`, `implementation-report.spec.ts`, and the 8 tracker specs all green —
   `tsc --noEmit` is clean (the reshaped `ArtifactNaming.report`, the optional state field, the
   `reportStem?`/generic-`issueRef` reads compose with the factory/`createWorkflow` typing), and there is
   **no** runtime behaviour change to `developStoryWorkflow` (no `taskDescriptor` is wired yet — that is
   Story 15.4).

## Tasks / Subtasks

> Detailed implementation guide: [story.15.3.plan.task-artifact-naming-and-tracker-linkage.md](story.15.3.plan.task-artifact-naming-and-tracker-linkage.md)

- [x] **Task 1: Escalate `ArtifactNaming.report` to a work-item-agnostic stem** (AC: 1) — epic.14 finding (NFR7)
  - [x] Edit `src/mastra/pipeline/descriptor/work-item-descriptor.ts` — reshape `ArtifactNaming.report` to a work-item-agnostic id shape returning the **stem** (`'story.{e}.{s}'` / `'task.{id}'`); update the JSDoc to note the `{N}`/`.implementation.` suffix stays in `ensureReportForStory` [Source: src/mastra/pipeline/descriptor/work-item-descriptor.ts:28-34]
  - [x] Edit `src/mastra/pipelines/develop-story/story-descriptor.ts` — `report: ({epicId, storyId}) => 'story.' + epicId + '.' + storyId` (stem, not full filename); behaviour-neutral (field unconsumed) [Source: src/mastra/pipelines/develop-story/story-descriptor.ts:35-37]

- [x] **Task 2: `taskArtifactNaming` value** (AC: 2) — descriptor piece for 15.4 to assemble
  - [x] Create `src/mastra/pipelines/develop-task/task-artifact-naming.ts` — `export const taskArtifactNaming: ArtifactNaming = { report: ({ taskId }) => 'task.' + taskId }` with JSDoc citing the `task.{id}.*` canon [Source: .claude/skills/develop-task/references/develop-pipeline-step-0-resolve-and-prepare.md:682; develop-pipeline-step-7-finalise.md:230]
  - [x] Confirm gate/qa/bug/dod/review `task.{id}.*` paths are NOT this story (gate ⇒ 15.4 agent fragments; rest ⇒ workspace-path-guard) — add a JSDoc note to that effect

- [x] **Task 3: generic `reportBaseName` state field** (AC: 3) — E3 (b) wiring (NFR7 finding)
  - [x] Edit `src/mastra/pipeline/state/work-item-extension.ts` — add `reportBaseName: z.string().optional().describe(…)` to `workItemStateExtensionSchema` (additive, next to 15.2's `workItemBranch`); base `pipelineStateSchema` untouched [Source: src/mastra/pipeline/state/work-item-extension.ts]
  - [x] Confirm `developStoryStateSchema` (composed by value) gains only the optional field (old LibSQL snapshots deserialize — CR2)

- [x] **Task 4: generalize `ensureReportForStory`/`bootstrapReport` with `reportStem?`** (AC: 3) — report tool
  - [x] Edit `src/mastra/tools/develop-story/implementation-report.ts` — add optional `reportStem?: string` to `ensureReportForStory` + `bootstrapReport`; when present, base name `${reportStem}.implementation.${N}.md` + stem-titled skeleton; else existing `story.{e}.{s}` (byte-equivalent). `nextReportNumber`/existsSync resume logic unchanged [Source: src/mastra/tools/develop-story/implementation-report.ts:96-187]

- [x] **Task 5: pass `reportStem` from the 7 generic report call sites** (AC: 3) — uniform additive edit
  - [x] Add `reportStem: state.reportBaseName` to each `ensureReportForStory({...})` call: `steps/review-story-step.ts:126`, `steps/skip-review-step.ts:29`, `steps/create-branch-step.ts:100`, `steps/create-pr-step.ts:103`, `steps/commit-step.ts:87`, `steps/finalise-step.ts:161`, `loops/develop-loop-body-step.ts:426` (line numbers verified 2026-06-17; prefer grepping `ensureReportForStory` over trusting exact lines) [Source: grep ensureReportForStory consumers]
  - [x] Verify each site still reads the full snapshot generically (no task concept imported into `pipeline/`)

- [x] **Task 6: `resolve-task-step` writes `reportBaseName`** (AC: 3) — consume the naming authority
  - [x] Edit `src/mastra/pipelines/develop-task/resolve-task-step.ts` (created in 15.2) — on the success `setState`, add `reportBaseName: taskArtifactNaming.report({ taskId })` alongside the task fields written in 15.2 [Source: story.15.2 Task 3 success setState]
  - [x] If 15.2 is not yet merged at implementation time, coordinate the single success-`setState` edit (additive key) — do not re-author the step

- [x] **Task 7: generalize the tracker `issueRef` source** (AC: 4) — pipeline-scoped standalone linkage
  - [x] Edit `steps/create-branch-step.ts:95` (`signalStartHook`), `steps/commit-step.ts:139` (`closeIssueHook`), `steps/finalise-step.ts:100-101` (`postIssueCommentHook`) — read `issueRef` as `<storyId> ?? state.workItemBranch ?? <existing fallback>` so a task signals/closes/comments on its own issue via `workItemBranch`; story path byte-equivalent (`storyId` present ⇒ unchanged). Per-site exact reads: create-branch is `state.storyId ?? resultBranch`; commit is `state.storyId ?? storyBranch`; **finalise reads through the `narrowed` alias** (`narrowed = state as WorkItemPipelineState`, finalise-step:76) as `narrowed.storyId ?? ''`, so its fix is `narrowed.storyId ?? narrowed.workItemBranch ?? ''` (`narrowed` is the composed `WorkItemPipelineState`, so `workItemBranch` is type-visible). **NB:** finalise-step performs **no** `transitionStatus` — its only `issueRef`-bearing hook is `postIssueCommentHook`. **Do NOT read `state.taskId`** — it is on the extended `developTaskStateSchema` only, invisible to these generic steps (setState-strip / layering, the 15.2 lesson) [Source: src/mastra/pipeline/steps/create-branch-step.ts:95; commit-step.ts:139; finalise-step.ts:100-101 (postIssueCommentHook, `narrowed` alias at :76); work-item-extension.ts:35-36 storyId on composed base]
  - [x] Add NO issue-creation / sub-issue-linkage method to `TrackerAdapter` (Finding 2 — out of scope); add NO new descriptor tracker field beyond the `issueRef` source

- [x] **Task 8: co-located specs** (AC: 5) — Testing Strategy
  - [x] Create `src/mastra/pipelines/develop-task/task-artifact-naming.spec.ts` (strip-types-safe; zod/no-`@mastra/core`): `taskArtifactNaming.report({taskId:'8'}) === 'task.8'`
  - [x] Edit `src/mastra/tools/develop-story/implementation-report.spec.ts` — add `reportStem` cases (present ⇒ `task.{id}.implementation.{N}.md`; `{N}` increment; existsSync resume reuse; absent ⇒ unchanged `story.{e}.{s}.…`); existing cases stay green [Source: src/mastra/tools/develop-story/implementation-report.spec.ts]
  - [x] Do **NOT** add a strip-types spec importing `create-branch-step`/`commit-step`/`finalise-step` (`@mastra/core` doesn't load under strip-types) — verified by typecheck + develop-story spec [Source: project memory — test-runner-strip-types-constraints]

- [x] **Task 9: verification gate — full suite + typecheck unchanged** (AC: 6) — IV
  - [x] `npm test` — new specs pass; full suite green (esp. the 8 `pipeline/tracker/*.spec.ts`, `implementation-report.spec.ts`, `develop-story-workflow.spec.ts`, `pipeline-state.spec.ts`)
  - [x] `npm run typecheck` — clean
  - [x] `git diff` confirms only the new `pipelines/develop-task/*` files + the additive edits to `work-item-descriptor.ts`, `story-descriptor.ts`, `work-item-extension.ts`, `implementation-report.ts`, the 7 report call sites, the 3 issueRef sites, and `resolve-task-step.ts`; `developStoryStateSchema` / `resolve-story.ts` / `index.ts` / tracker transport untouched
  - [x] Record the E3 escalation (report reshape + `reportBaseName` field + `reportStem?` + generic `issueRef`) as an epic.14 finding in the implementation report (Story 15.5 confirms clean resolution)

## Dev Notes

### Previous Story Insights

- **Story 15.1** delivers `developTaskStateSchema = workItemPipelineStateSchema.extend({ taskId, resolvedTaskFile, taskBranch, taskDir })` + the factory `inputSchema?`/`stateSchema?` seam. This story rides the **composed** `workItemPipelineStateSchema` for the new generic `reportBaseName` field, and `resolve-task-step` (declares `developTaskStateSchema`) writes it. [Source: story.15.1 AC1-AC2]
- **Story 15.2** establishes the exact seam pattern this story mirrors twice: a **generic optional field** on `workItemStateExtensionSchema` (`workItemBranch`) read by generic steps as `workItemBranch ?? storyBranch`, written only by the task resolve step so the story path is byte-equivalent. `reportBaseName` (E3) and the generic `issueRef` source follow the same `?? <story fallback>` discipline. **15.2 also adds the canary in `state.spec.ts`** asserting the four task-identity fields are the only delta vs the composed base — `reportBaseName` is added to the **composed base** (appears on both schemas) so the four-field delta is unchanged; re-run that canary after Task 3. [Source: story.15.2 AC2, Dev Notes "Cross-story (15.1)" line 294]
- **setState-strip constraint (load-bearing):** under `@mastra/core` 1.38.0 a step commits `setState` writes only for fields on its own `stateSchema`. Generic steps declare `workItemPipelineStateSchema` and only **read** state, so they can read `reportBaseName`/the generic `issueRef` once added to the composed schema. `resolve-task-step` declares `developTaskStateSchema` (superset) so its `reportBaseName` write commits. [Source: src/mastra/pipeline/state/work-item-extension.ts:11-26; story.15.2 Dev Notes line 188]

### Data Models — the contract reshape + the new generic field

`ArtifactNaming.report` (E3 escalation — returns the **stem**, work-item-agnostic ids):
```ts
// work-item-descriptor.ts (escalated)
export type WorkItemReportIds =
  | { kind: 'story'; epicId: string; storyId: string }
  | { kind: 'task'; taskId: string };

export interface ArtifactNaming {
  /** Report base STEM, e.g. ('10','1') => 'story.10.1'; ('8') => 'task.8'. The {N} run-number and
   *  `.implementation.{N}.md` suffix are owned by ensureReportForStory/bootstrapReport. */
  report: (ids: WorkItemReportIds) => string;
}
```
[Source: src/mastra/pipeline/descriptor/work-item-descriptor.ts:28-34]

New generic field on `workItemStateExtensionSchema` (composed schema):

| Field | Type | Written by | Read by |
|-------|------|-----------|---------|
| `reportBaseName` | `z.string().optional()` | resolve-task-step (= `taskArtifactNaming.report({taskId})` = `'task.{id}'`) | the 7 report call sites, as `reportStem: state.reportBaseName` |

- Additive-only; develop-story never writes it (story resolve writes only `epicId`/`storyId`) ⇒ `reportStem` is `undefined` on the story path ⇒ `ensureReportForStory` falls back to `story.{e}.{s}` (byte-equivalent), and old LibSQL snapshots deserialize (CR2). [Source: work-item-extension.ts; story-descriptor.ts:35-37]

### API Specifications — the report-tool generalization

`ensureReportForStory`/`bootstrapReport` gain one optional arg; the body branches on it:
```ts
// implementation-report.ts (generalized)
ensureReportForStory({ storyFileAbs, epicId, storyId, startedAt, existingReportPath, reportStem, … })
// base name = reportStem ? `${reportStem}.implementation.${N}.md`
//                        : `story.${epicId}.${storyId}.implementation.${N}.md`
// skeleton title likewise; nextReportNumber({N}) + existsSync resume reuse UNCHANGED.
```
- The seven call sites add a single uniform `reportStem: state.reportBaseName` arg. No `descriptor` import enters the generic `pipeline/` layer (the descriptor's naming authority is consumed only in `resolve-task-step`, co-located with `taskArtifactNaming`). [Source: src/mastra/tools/develop-story/implementation-report.ts:96-187; create-develop-pipeline.ts:56-57]

### Tracker linkage — what the pipeline DOES vs what create-task does (Finding 2)

| Concern | Owner | This story |
|---------|-------|-----------|
| Issue **creation**, board add, Priority field, milestone, **no Epic Link** | **create-task skill** (`ensure-task-github-issue` / `sync-jira-task`) — runs **before** the pipeline | **out of scope** (documented) |
| Sub-issue linkage to a parent epic | (story-side) **create-story skill** `ensure-story-github-issue` — also not the pipeline | n/a (pipeline has no such code to diverge) |
| Signal-start / status transition / PR comment / close / board-move on the **resolved** `issueRef` | **pipeline** tracker hooks (`tracker-hooks.ts`) | **generalize the `issueRef` source** so it targets the task issue |

- The pipeline `TrackerAdapter` has **no** create/link method (`tracker-adapter.ts:48-129`); issue creation +
  standalone-vs-sub-issue linkage lives entirely in the create-* skills. So "standalone linkage policy" at
  the pipeline layer = a work-item-agnostic `issueRef`, nothing more. Adapter **transport** is reused
  unmodified (CR4) ⇒ the 8 tracker specs stay green. [Source: src/mastra/pipeline/tracker/tracker-adapter.ts:48-129; tracker-hooks.ts; create-branch-step.ts:71; commit-step.ts:139; finalise-step.ts:101]
- `issueRef` today is read per-site as: create-branch-step:95 `state.storyId ?? resultBranch`; commit-step:139 `state.storyId ?? storyBranch`; finalise-step:100-101 (`postIssueCommentHook`, via the `narrowed` alias) `narrowed.storyId ?? ''`. The generic form `<storyId> ?? <workItemBranch> ?? <existing fallback>` is byte-equivalent for a story (`storyId` present) and targets the task issue via `workItemBranch` (`feature/task.{id}.{name}`) for a task. (Note: at create-branch/commit the existing fallback already resolves to the task branch for a task, since 15.2's create-branch dual-writes `storyBranch`/`workItemBranch`; the explicit `workItemBranch` term makes the intent uniform.) **`state.taskId` is deliberately NOT read** — it lives on the extended `developTaskStateSchema`, not the composed `workItemPipelineStateSchema` these generic steps declare, so reading it is a layering/strip violation (the exact reason 15.2 introduced the generic `workItemBranch`). The Jira `setPriority` deliberate no-op (R3-3) and all idempotency contracts (ADR 0001 inv. 4) are unchanged. [Source: src/mastra/pipeline/tracker/tracker-adapter.ts:70-74; create-branch-step.ts:95; commit-step.ts:139; finalise-step.ts:100-101; work-item-extension.ts:35-36, 50-58]

### File Locations

[Source: src/mastra/pipeline/** and src/mastra/pipelines/** as confirmed by the Step 4 structure walk]

- **New:** `src/mastra/pipelines/develop-task/task-artifact-naming.ts` — `taskArtifactNaming`.
- **New spec:** `src/mastra/pipelines/develop-task/task-artifact-naming.spec.ts`.
- **Edit (additive):** `pipeline/descriptor/work-item-descriptor.ts` (report reshape), `pipelines/develop-story/story-descriptor.ts` (stem return), `pipeline/state/work-item-extension.ts` (`reportBaseName`), `tools/develop-story/implementation-report.ts` (+ `implementation-report.spec.ts`), the 7 report call sites, the 3 `issueRef` sites, `pipelines/develop-task/resolve-task-step.ts` (success setState +1 key).
- **Must stay untouched:** `pipeline/state/pipeline-state.ts` (base), `workflows/develop-story/state.ts`, `pipeline/steps/resolve-story.ts`, `pipeline/tracker/*` transport (the 8 specs green), `src/mastra/index.ts` (registration is 15.4), `pipelines/develop-story/*` (except the one-line `report`-stem edit in `story-descriptor.ts`).

### Project Structure Notes

Layering invariant holds: `pipelines/develop-task/*` (consumer layer) imports the generic `pipeline/`
layer + the reshaped `ArtifactNaming` type (allowed `pipelines/` → `pipeline/`). The E3 edits in the
generic layer are **work-item-agnostic** (a generic stem field, an optional `reportStem?` arg, a generic
`issueRef` chain) — no `pipeline/` module imports a task concept. The descriptor's naming authority is
consumed only in `resolve-task-step` (consumer layer). [Source: src/mastra/pipeline/descriptor/work-item-descriptor.ts:11-14 — one-way layering]

### Testing

- **Runner:** `npm test` → `node --experimental-strip-types --test "src/**/*.spec.ts"`. `@mastra/core`
  does NOT load under strip-types (project memory). `task-artifact-naming.ts` and
  `implementation-report.ts` are zod/`node:`-only ⇒ fully unit-testable. The `@mastra/core` steps
  (`create-branch-step`/`commit-step`/`finalise-step`/`resolve-task-step`) are **type/regression-verified
  only** (tsc + develop-story spec green). Do NOT import them from a strip-types spec. [Source: project memory — test-runner-strip-types-constraints]
- **Pattern to mirror:** `tools/develop-story/implementation-report.spec.ts` — in-memory `write`/`exists`/`list`
  injection, base-name assertions, `{N}` increment + resume reuse cases. [Source: src/mastra/tools/develop-story/implementation-report.spec.ts]
- **Co-location:** `.spec.ts` beside source, no `__tests__/` (test-co-location-enforcer).
- **Schema declarations:** every step declares `inputSchema`/`outputSchema` with zod (coding-standards.md §Schemas).
- **Coverage:** the AC-5 cases (task stem, `reportStem` present/absent + `{N}` + resume, story stem) are the
  required set; no additional threshold specified. [Source: docs/architecture/concepts/coding-standards.md]

### Manual Testing Steps

This is a non-user-facing pipeline-internals change (no app screen; the task workflow is not wired until
15.4). "Manual" verification is the developer-run command gate, not a UI walkthrough.

**Prerequisites**: repo on the story branch; deps installed (`npm install`); stories 15.1 + 15.2 merged (or their state/resolve seams present).

**Verification Steps**:
- **AC1/AC2**: `node --experimental-strip-types --test src/mastra/pipelines/develop-task/task-artifact-naming.spec.ts` → `taskArtifactNaming.report({taskId:'8'}) === 'task.8'`; `git diff src/mastra/pipeline/descriptor/work-item-descriptor.ts` → `report` returns the stem with the work-item-agnostic id shape.
- **AC3**: `node --experimental-strip-types --test src/mastra/tools/develop-story/implementation-report.spec.ts` → `reportStem` present ⇒ `task.{id}.implementation.{N}.md`; absent ⇒ `story.{e}.{s}.implementation.{N}.md`; `git diff` shows `reportStem: state.reportBaseName` added at all 7 call sites and `reportBaseName` written in `resolve-task-step`.
- **AC4**: `git diff src/mastra/pipeline/steps/create-branch-step.ts src/mastra/pipeline/steps/commit-step.ts src/mastra/pipeline/steps/finalise-step.ts` → `issueRef` reads the generic chain; no create/link method added to `TrackerAdapter`.
- **AC6**: `npm test` → full suite green (esp. the 8 `pipeline/tracker/*.spec.ts`, `implementation-report.spec.ts`, `develop-story-workflow.spec.ts`); `npm run typecheck` → clean.

**Edge Cases / Key Risks**:
- Forgetting a call site in Task 5 ⇒ on a resume where that stage runs first and `reportPath` isn't yet in state, a task could bootstrap `story..implementation.1.md`. Mitigation: edit all 7 uniformly; create-branch (Stage 1) is the primary fresh-run bootstrapper.
- Changing `report` to return the full filename instead of the stem (would double-append `.implementation.`); the contract is **stem-only** — the suffix is owned by `ensureReportForStory`.
- Touching tracker **transport** (would break the 8 tracker specs) — only the `issueRef` *source* (the call-site argument) changes, never the adapter.
- Writing `reportBaseName` from a step that declares only `workItemPipelineStateSchema` (the write would be stripped) — it is written by `resolve-task-step` (declares `developTaskStateSchema`), read by generic steps.
- **Cross-story (15.2):** adding `reportBaseName` to the composed schema must not break 15.2's `state.spec.ts` four-field-delta canary — it's added to the **composed base** (appears on both `workItemPipelineStateSchema` and `developTaskStateSchema`), leaving the four task-identity delta unchanged; re-run that canary after Task 3.

### Rollback Plan

- **What to revert**: the single story PR (new `pipelines/develop-task/task-artifact-naming.{ts,spec.ts}` + the additive edits to `work-item-descriptor.ts`, `story-descriptor.ts`, `work-item-extension.ts`, `implementation-report.ts`, the 7 report call sites, the 3 `issueRef` sites, `resolve-task-step.ts`).
- **Revert steps**: `git revert` the PR. No migration, no durable-state reshape — `reportBaseName` is additive-optional and no run persists a task snapshot until 15.4 wires the workflow.
- **Impact of rollback**: none on `developStoryWorkflow` (report names + the `issueRef = storyId` path unchanged; it never writes `reportBaseName`, and `storyId` is always present so the generic `issueRef` chain resolves identically); the only loss is the not-yet-wired task naming + generic `issueRef` fallback.
- **Rollback complexity**: **Simple** (revert PR). No database migration (LibSQL snapshots gain only an optional field, removed cleanly on revert).

### Technical Constraints

- **No new external dependency** (epic NFR). zod `^4` + existing `@mastra/core ^1.38.0` only. [Source: epic Existing System Context]
- **Additive-only / CR2**: base `pipelineStateSchema` untouched; composed schema gains one optional field; in-flight develop-story runs stay resumable.
- **CR1**: `developStoryWorkflow` id / input schema / report names / tracker `issueRef` behaviour unchanged (story path byte-equivalent via the `reportStem` absence + `?? storyId`/`?? storyBranch` fallbacks).
- **CR4**: tracker adapters / transport reused unmodified — only the `issueRef` *source* changes; the 8 tracker specs stay green. No `TrackerAdapter` method added.
- **NFR7**: the `ArtifactNaming.report` reshape + `reportBaseName` field + `reportStem?` generalization + generic `issueRef` are escalated as epic.14 contract findings (recorded in the implementation report), never a local fork/patch.
- **FR3**: artifacts co-located in the task directory (`task.{id}.implementation.{N}.md`).
- **FR7**: standalone task issue (no parent-epic link) — pipeline acts on the task `issueRef`; creation/no-Epic-Link is create-task's responsibility (Finding 2).
- **ADR 0001 inv. 4** (idempotent, single-owned tracker mutations): unchanged — only the `issueRef` source generalizes; the adapter's verify-then-retry convergence is untouched. [Source: docs/architecture/decisions/adr.0001.pipeline-lifecycle-and-side-effect-ownership.md]
- **ADR 0001 inv. 1** (engine owns lifecycle via the typed `stateSchema`): `reportBaseName` written via `setState` on the task schema; no new lifecycle/loop logic.
- **Node ≥ 22.13**, TypeScript ESM, no build step for specs. [Source: epic Technology stack]

## Definition of Done - PASSED ✅

**Status:** ACCEPTED

### QA Report Summary

**QA Report**: `story.15.3.qa.1.initial-review.md`
**Gate File**: `story.15.3.gate.1.initial-review.yml`
**Gate Status**: ✅ PASS
**Quality Score**: 100/100

All Definition of Done criteria have been verified:

✅ **Acceptance Criteria:** All 6 met (AC2/AC3/AC5 unit-tested; AC1/AC4 type+regression-verified; AC6 integration)
✅ **Unit Tests:** `task-artifact-naming.spec.ts` (2) + `implementation-report.spec.ts` (+5 reportStem cases); full suite **712/712 pass**, `tsc --noEmit` clean
✅ **PR Review:** PR #194 → epic branch; CI/full-suite green
✅ **Documentation:** Dev Agent Record, File List, Change Log complete (CHANGELOG.md N/A — internal pipeline refactor, no public behaviour change)
✅ **Security Review:** PASS — no secrets/auth/input surface; tracker transport untouched
⚠️ **Compliance Review:** N/A — internal developer-tooling change, no regulated/user-data surface

**Story marked as ACCEPTED on:** 2026-06-17

**Detailed Verification Log:** See [story.15.3.dod.1.task-artifact-naming-and-tracker-linkage.md](./story.15.3.dod.1.task-artifact-naming-and-tracker-linkage.md) for complete verification evidence.

## Change Log

| Date       | Version | Description                                                                                          | Author   |
| ---------- | ------- | -------------------------------------------------------------------------------------------------- | -------- |
| 2026-06-16 | 1.0     | Initial draft created by Scrum Master; E3 resolved at drafting time — `ArtifactNaming.report` reshaped to a work-item-agnostic stem + wired via a generic `reportBaseName` field (resolve-step writes, 7 call sites read), and tracker linkage scoped to the pipeline (`issueRef` source generalized; standalone creation scoped to create-task time). Two findings surfaced against merged epic.14: `report` typed-but-unconsumed; tracker layer has no issue-creation/linkage. | SM Agent |
| 2026-06-17 | 1.1     | Review passed (9/10, READY) — citation drift corrected after 15.2 merge: tracker-hook sites (create-branch :95/`resultBranch`, finalise :100-101 `postIssueCommentHook`/`narrowed` alias — not a status transition) in AC4/Task 7/Dev Notes; report call-site line numbers refreshed (create-branch :100, create-pr :103); H1 heading normalized to bracket form. Status → Ready for Development. | Review-Story |
| 2026-06-17 | 1.2     | Implemented Tasks 1–9: reshaped `ArtifactNaming.report` → work-item-agnostic `WorkItemReportIds` stem union; added `taskArtifactNaming`; added generic `reportBaseName` state field; generalized `ensureReportForStory`/`bootstrapReport`/`reportSkeleton` with optional `reportStem`; threaded `reportStem: state.reportBaseName` through all 7 report call sites; `resolve-task-step` writes `reportBaseName`; generalized the `issueRef` source at the 3 tracker-hook sites (`?? state.workItemBranch`); added `task-artifact-naming.spec.ts` + 5 `reportStem` cases in `implementation-report.spec.ts`. Typecheck clean; full suite 712/712 green. Status → Ready for Review. | Dev Agent |

## Dev Agent Record

### Agent Model Used

claude-opus-4-8 (develop-story pipeline, Step 3 `/develop`)

### Implementation Summary

E3 resolved in two additive, pipeline-scoped threads, both mirroring 15.2's `workItemBranch` seam:

1. **Report naming through the descriptor (E3 a+b).** `ArtifactNaming.report` reshaped from a story-shaped
   `{ epicId; storyId }` param to a work-item-agnostic discriminated union `WorkItemReportIds`
   (`{ kind:'story'; epicId; storyId } | { kind:'task'; taskId }`) returning the **stem** only
   (`story.{e}.{s}` / `task.{id}`). `taskArtifactNaming` supplies the task stem. A new optional generic
   `reportBaseName` state field is written by `resolve-task-step` (`taskArtifactNaming.report({ kind:'task', taskId })`)
   and read by all 7 report call sites as `ensureReportForStory({ reportStem })`. The tool computes
   `stem = reportStem ?? story.{e}.{s}` so a task emits `task.{id}.implementation.{N}.md` while the story
   path stays byte-equivalent (field absent ⇒ identical strings).
2. **Standalone tracker linkage (E3).** The `issueRef` source at the 3 tracker-hook sites
   (`signalStartHook`/`closeIssueHook`/`postIssueCommentHook`) generalized to
   `storyId ?? workItemBranch ?? <existing fallback>` so a task signals/closes/comments on its own issue
   via `workItemBranch`. No `TrackerAdapter` method added; transport untouched (Finding 2 — standalone
   issue creation stays in create-task).

### Implementation Approach

- **Task 1**: `work-item-descriptor.ts` — added `WorkItemReportIds` union; `report: (ids: WorkItemReportIds) => string`. `story-descriptor.ts` returns the stem via a `kind` narrow.
- **Task 2**: new `pipelines/develop-task/task-artifact-naming.ts` — `report: (ids) => ids.kind === 'task' ? \`task.${ids.taskId}\` : ''`.
- **Task 3**: `work-item-extension.ts` — added optional `reportBaseName` next to 15.2's `workItemBranch` on `workItemStateExtensionSchema` (base `pipelineStateSchema` untouched; rides the composed schemas).
- **Task 4**: `implementation-report.ts` — optional `reportStem?` on `bootstrapReport`/`ensureReportForStory`; `reportSkeleton(stem, startedAt)` now stem-titled; `nextReportNumber` regex unchanged (works for `task.*` and `story.*`).
- **Task 5**: `reportStem: state.reportBaseName` added to all 7 call sites (review-story, skip-review, create-branch, create-pr, commit, finalise steps + develop-loop-body loop).
- **Task 6**: `resolve-task-step.ts` — `reportBaseName: taskArtifactNaming.report({ kind:'task', taskId: resolved.taskId })` on the success `setState` (single descriptor-consumption site; generic layer stays descriptor-free).
- **Task 7**: 3 issueRef sites generalized (create-branch `?? state.workItemBranch ?? resultBranch`; commit `?? state.workItemBranch ?? storyBranch`; finalise `narrowed.storyId ?? narrowed.workItemBranch ?? ''`). Did NOT read `state.taskId` (off the composed base — setState-strip/layering).
- **Task 8**: new `task-artifact-naming.spec.ts` (strip-types-safe, value import uses `.ts` extension); extended `implementation-report.spec.ts` with 5 `reportStem` cases (stem-titled skeleton, fresh `{N}`, `{N}` increment, existsSync resume reuse, byte-equivalent absent-stem path).

### Testing Results

- `tsc --noEmit`: clean.
- `npm test` (full suite, `node --experimental-strip-types --test`): **712/712 pass, 0 fail, 22 suites.** Includes the 8 `pipeline/tracker/*.spec.ts`, `implementation-report.spec.ts` (+5 new), `develop-story-workflow.spec.ts` (story path byte-equivalent), `pipeline-state.spec.ts`, and 15.2's `state.spec.ts` four-field-delta canary — all green (canary unaffected: `reportBaseName` rides the composed base, not the task-identity delta).
- Strip-types constraint honoured: no spec imports `@mastra/core`-backed steps; step changes are typecheck + `develop-story-workflow.spec.ts` verified.

### epic.14 Finding (E3 escalation record)

`descriptor.artifactNaming.report` was typed-but-UNCONSUMED in merged epic.14 (factory deferred deterministic-step rewiring); the tracker layer had no issue-creation/linkage method. E3 resolved by (a) reshaping `report` to the work-item-agnostic stem, (b) actually wiring it via `reportBaseName` + `reportStem?`, and (c) generalizing the `issueRef` source. Story 15.5 confirms clean end-to-end resolution.

### Debug Log References

Initial full-suite run failed only on `task-artifact-naming.spec.ts` with `ERR_MODULE_NOT_FOUND` — relative **value** imports need the `.ts` extension under `node --experimental-strip-types` (matches `implementation-report.spec.ts`'s `./implementation-report.ts` import). Fixed; re-ran green.

### Completion Notes List

- All 9 tasks complete; `developStoryStateSchema` / `resolve-story.ts` / `index.ts` / tracker transport untouched (CR1/CR4 preserved).
- Story-path byte-equivalence verified by `develop-story-workflow.spec.ts` + the absent-`reportStem` byte-identity spec.

### File List

**Modified:**
- `src/mastra/pipeline/descriptor/work-item-descriptor.ts`
- `src/mastra/pipelines/develop-story/story-descriptor.ts`
- `src/mastra/pipeline/state/work-item-extension.ts`
- `src/mastra/tools/develop-story/implementation-report.ts`
- `src/mastra/pipeline/steps/review-story-step.ts`
- `src/mastra/pipeline/steps/skip-review-step.ts`
- `src/mastra/pipeline/steps/create-branch-step.ts`
- `src/mastra/pipeline/steps/create-pr-step.ts`
- `src/mastra/pipeline/steps/commit-step.ts`
- `src/mastra/pipeline/steps/finalise-step.ts`
- `src/mastra/pipeline/loops/develop-loop-body-step.ts`
- `src/mastra/pipelines/develop-task/resolve-task-step.ts`
- `src/mastra/tools/develop-story/implementation-report.spec.ts`

**Created:**
- `src/mastra/pipelines/develop-task/task-artifact-naming.ts`
- `src/mastra/pipelines/develop-task/task-artifact-naming.spec.ts`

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

## QA Testing Results

**QA Status**: ✅ PASS
**QA Engineer**: QA Engineer
**Testing Date**: 2026-06-17
**Quality Score**: 100/100
**Gate Decision**: PASS

### QA Report

- **Full Report**: [story.15.3.qa.1.initial-review.md](./story.15.3.qa.1.initial-review.md)
- **Gate File**: [story.15.3.gate.1.initial-review.yml](./story.15.3.gate.1.initial-review.yml)

### Test Coverage Summary

- **Acceptance Criteria Tested**: 6/6 (3 full, 2 type/regression, 1 integration)
- **Tests Executed**: 712 (0 failures, 22 suites); `tsc --noEmit` clean
- **Critical Issues**: 0
- **NFR Status**: Security: PASS, Performance: PASS, Reliability: PASS, Maintainability: PASS

### Key Findings

No critical issues identified. Additive change keeps `developStoryWorkflow` byte-identical (CR1) and the tracker transport untouched (CR4). AC1/AC4 are type/regression-verified (strip-types cannot import `@mastra/core` steps) — the story's documented strategy, not a coverage gap.

## QA Report

- **Full Report**: [story.15.3.qa.1.initial-review.md](./story.15.3.qa.1.initial-review.md)
- **Gate File**: [story.15.3.gate.1.initial-review.yml](./story.15.3.gate.1.initial-review.yml)

## Bug Reports

### Open Bugs

[No open bugs]

### In QA Verification

[No bugs in verification]

### Closed Bugs

[No closed bugs]
