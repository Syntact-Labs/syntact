---
epic: epic.15.develop-task-pipeline
epic_number: 15
story_number: 2
title: "Task resolve step (docs/tasks + registry) + branch-from-develop strategy"
status: "accepted"
priority: "High"
prd_source: "docs/prd/development/prd.develop-task-workflow/prd.develop-task-workflow.md"
story_type: "enhancement (new task resolver + additive E2 no-epic branch/PR escalation to epic.14)"
risk_level: "medium"
estimated_effort_hours: 8
created: 2026-06-16
updated: 2026-06-17
completed_date: 2026-06-17
pr_number: 193
dependencies:
  - "epic.14 (createDevelopPipeline factory + WorkItemDescriptor contract + pipeline/ layer — merged to develop)"
  - "story.15.1 (developTaskStateSchema + factory schema seam — provides taskId/resolvedTaskFile/taskBranch/taskDir + inputSchema? seam)"
github_issue: 188
---

> Detailed implementation guide: [story.15.2.plan.task-resolve-and-branch-strategy.md](story.15.2.plan.task-resolve-and-branch-strategy.md)

# Story 15.2: Task resolve step + branch-from-`develop` strategy

| Field | Value |
|-------|-------|
| Parent Epic | [#170](https://github.com/Gamaroff/syntact/issues/170) |
| GitHub Issue | [#188](https://github.com/Gamaroff/syntact/issues/188) |

## Status

Accepted

**Review**: ✅ Critical/Important recommendations from `story.15.2.review.1.task-resolve-and-branch-strategy.md` implemented 2026-06-17 (I-1 recursive glob, I-2 bare-id precedence; minor notes added).

**Implementation**: ✅ All 9 tasks complete 2026-06-17 — `npm test` 705/705 green (incl. 34 new task specs + 4 `ensureStandaloneBranch` cases), `npm run typecheck` clean, diff scoped to the 6 new `pipelines/develop-task/*` files + the 5 additive generic edits (story path byte-equivalent).

## Story

**As a** pipeline maintainer,
**I want** a `resolve-task-step` that resolves the work item from `docs/tasks/` + the task registry, plus a branch strategy that forks from `develop` with no parent epic,
**so that** the task pipeline locates its work item and branches correctly without a parent epic, while `developStoryWorkflow` stays byte-identical.

## E2 Resolution (decided at story-planning time — 2026-06-16)

> The epic pre-decided **escalation E2** as direction **(b)**: *"generalize `create-branch-step` to read a
> work-item-agnostic branch/file field and drop its 'errors if `epicBranch` unset' guard for the no-epic
> case (a small additive epic.14 escalation), rather than dual-writing the task branch into the
> story-named fields."* This story **ratifies the concrete mechanism**. Dual-writing into `storyBranch`/
> `epicBranch` (epic option (a)) was rejected for re-introducing the exact semantic-mismatch debt E1
> avoided.

**E2 surface is broader than one step.** Three generic files are story-shaped and each errors (or
mis-targets) when `epicBranch` is unset — the task case:

| File | Story-shaped behaviour | Breaks for a task because… |
|------|------------------------|----------------------------|
| `pipeline/steps/create-branch-step.ts` | reads `state.epicBranch`, HALTs if unset; derives branch from `resolvedStoryFile` | a task has no epic branch and no `resolvedStoryFile` |
| `pipeline/steps/create-pr-step.ts` | PR `base = state.epicBranch`, HALTs if unset | a task PR targets `develop`, not an epic branch |
| `pipeline/tools/branch.ts` `ensureBranches` | guards `feature/epic.`/`feature/story.` prefixes; **always** cuts the work-item branch from the epic | a task branch is `feature/task.*` cut directly from `develop` |

**Chosen mechanism (minimal, additive, layering-clean — mirrors E1's principled-minimal philosophy):**

1. **One generic state field** `workItemBranch?: string` on the **work-item extension** (rides the composed
   `workItemPipelineStateSchema` every generic step already declares). This is the single
   "work-item-agnostic branch field" that E2 (create-branch read) **and** E4 (resume-run's
   `snapshotState.storyBranch!` read, generalized in 15.4) both reference. The base `pipelineStateSchema`
   is **untouched**.
2. **One descriptor policy flag** `BranchStrategy.hasParentBranch?: boolean` — omitted/`true` ⇒ story
   (epic→story, byte-equivalent); `taskBranchStrategy` sets `false` ⇒ fork directly from `baseBranch`.
3. **A neutral no-epic git helper** `ensureStandaloneBranch({ branch, baseBranch, workingDir })` added
   alongside `ensureBranches` (which is **left untouched** so the 8 branch specs stay green).
4. `create-branch-step` + `create-pr-step` read `state.workItemBranch ?? state.storyBranch` and treat
   `epicBranch` absence as the no-epic case.

Items 1–4 are an **epic.14 contract escalation (NFR7)** — additive and backward-compatible, recorded as
findings, **not** a local fork/patch of shared-layer behaviour. The dogfood run (Story 15.5) is the eval
that confirms they resolved cleanly. **Ratification note:** if review prefers to defer `create-pr-step`'s
PR-target half (item 4, PR side) to Story 15.4's wiring pass, that is acceptable — but the field + policy +
`ensureStandaloneBranch` + `create-branch-step` MUST land here so 15.4 only assembles.

## Acceptance Criteria

1. **Task resolution from `docs/tasks/` + registry.** `pipelines/develop-task/resolve-task.ts` defines a
   pure, `@mastra/core`-free `resolveTaskRef(taskRef, workingDir, fsOps)` (mirroring `resolveStoryRef`)
   that classifies every supported `taskRef` form (absolute / clone-relative path, directory, bare
   filename, **bare task id** e.g. `"8"`, GitHub issue `#N`-or-URL, Jira key), resolves it to a single
   canonical task file **inside `workingDir`** (FR21) under `docs/tasks/`, and derives `taskId` and the
   task directory. **Classifier precedence (load-bearing):** a **plain number resolves as a task id**, not
   a GitHub issue — `classifyTaskRef` tests the `bare-id` form (`/^\d+$/`) **before** the `gh-issue` form,
   and the `gh-issue` form is tightened to `/^#\d+$/` or an `…/issues/{n}` URL (drop the optional `#` the
   story classifier allows) so a bare number can never be shadowed into the github-issue grep path.
   **Glob recursion (load-bearing):** tasks live in **per-task subdirectories** (`docs/tasks/task.{id}.{name}/task.{id}.{name}.md`),
   so the bare-id and bare-name forms glob **recursively** — `**/task.{id}.*.md` (bare-id) and `**/task.*.md`
   (bare) under `docsRoot = workingDir/docs/tasks` (mirroring `resolveStoryRef`'s `**/story.*.md` bare form),
   then `taskDir = path.dirname(resolvedTaskFile)` yields the per-task subdir. A non-recursive glob at the
   top of `docs/tasks/` (which holds only `task-registry.md` + subdirectories) would match nothing. A `parseTaskRegistry(content)` helper parses the `task-registry.md` shape (`Next
   Available Task Number` + ID/title/status rows) and is consulted as a **secondary** bare-id → title
   resolution aid; the task-doc frontmatter remains the source of truth. **Unlike story resolution, there
   is NO `epic:` frontmatter requirement and NO parent-epic lookup** — tasks are standalone (`epic:
   null`).

2. **Branch-from-`develop` derivation (no epic parent).** `deriveTaskBranch(resolvedTaskFile)` (mirroring
   `deriveStoryBranch`) derives `feature/task.{id}.{name}`, returning `null` for a non-task basename, and
   `taskBranchStrategy: BranchStrategy = { workItemBranch: deriveTaskBranch, hasParentBranch: false }` is
   exported for Story 15.4 to assemble onto the descriptor. The task branch forks from `develop` (the base
   schema's `baseBranch`, default `'develop'`) with no parent epic, and the run's PR targets `develop`
   (FR4/FR5). **(E2 ratification)** A generic `workItemBranch?: string` field is added to the composed
   pipeline state; `BranchStrategy.hasParentBranch?: boolean` is added to the descriptor contract;
   `ensureStandaloneBranch` is added to `branch.ts`; and `create-branch-step` (+ `create-pr-step` for the
   PR target) are generalized to the no-epic path — all additive, with `storyDescriptor` unchanged so the
   story path is byte-equivalent.

3. **`developTaskInputSchema` defined (taskRef-shaped).** `pipelines/develop-task/input-schema.ts` defines
   `developTaskInputSchema` — identical to `developStoryInputSchema` except `storyRef` → `taskRef` and
   `baseBranch`'s describe (forks-from / PR-targets, no epic). This story **defines** it (co-located with
   its first consumer, the resolve step); Story 15.4 **supplies** it on the descriptor via the
   `inputSchema?` seam opened in Story 15.1.

4. **`resolve-task-step` wires the resolver into a Phase-0 step.** `pipelines/develop-task/resolve-task-step.ts`
   defines `resolveTaskStep = createStep({ stateSchema: developTaskStateSchema, … })` that reads `taskRef`
   from run init-data, resolves via `resolveTaskRef` over real `node:fs` (`ResolveFsOps`), and on success
   writes `resolvedTaskFile`, `taskId`, `taskDir`, `taskBranch`, the generic `workItemBranch`, and
   `currentStage:'resolve-task'` to state
   (**no dual-write into `storyBranch`/`epicBranch`/`resolvedStoryFile`** — E2 (b)). On any `{ ok:false }`
   (unresolved / ambiguous / terminal status / unexpected status) it realises the settled HALT —
   `setState({ terminalReason:'halt' })` FIRST so cleanup preserves the snapshot (D2), then `bail` so no
   branch/tracker side-effect runs.

5. **Co-located specs cover resolution + branch derivation + registry shape.** New strip-types-safe specs
   assert: resolution (found / ambiguous / not-found, refusing missing/ambiguous with blocking issues),
   task status gating (emoji-prefixed `📋 Planned` / `🔄 In Progress` / `Ready for Development` / absent →
   proceed; `✅ Accepted` / `✅ Completed` / `Cancelled` / `Ready for Review` → HALT terminal; unrecognized
   → HALT unexpected), `deriveTaskBranch`, the registry-shape parse, and `ensureStandaloneBranch`
   (creates-from-base / checks-out-existing / rejects non-`feature/`). The 8 existing `ensureBranches`
   specs stay **unchanged and green**.

6. **(IV) No regression; type-clean.** The full existing suite passes **unchanged** — develop-story
   resolve/branch/PR paths unaffected (`hasParentBranch` omitted ⇒ the `ensureBranches` epic→story path
   and `base = epicBranch` are byte-equivalent), `resolve-story.spec.ts`, `branch.spec.ts`,
   `develop-story-workflow.spec.ts`, and `pipeline-state.spec.ts` stay green — `tsc --noEmit` is clean (the
   resolve step's output schema composes with the factory spine; the optional field + `hasParentBranch?` +
   `?? baseBranch` reads compose with `createWorkflow` typing), and there is no runtime behaviour change to
   `developStoryWorkflow` (no `taskDescriptor` is wired yet — that is Story 15.4).

## Tasks / Subtasks

> Detailed implementation guide: [story.15.2.plan.task-resolve-and-branch-strategy.md](story.15.2.plan.task-resolve-and-branch-strategy.md)

- [x] **Task 1: `resolve-task.ts` — pure resolver + `deriveTaskBranch`** (AC: 1, 2) — mirrors `resolve-story.ts`
  - [x] Create `src/mastra/pipelines/develop-task/resolve-task.ts` (pure, `@mastra/core`-free, `ResolveFsOps`-injected) reusing `globToRegExp`/`matchGlob` from `../../pipeline/steps/resolve-story.ts` [Source: src/mastra/pipeline/steps/resolve-story.ts:62-94]
  - [x] `classifyTaskRef` — abs-path / rel-path / dir / **bare-id** (`/^\d+$/`) / bare / gh-issue / jira-key (reuse the resolve-story regexes; `/^story\.\d+\.\d+\./` → `/^task\.\d+\./`). **Test `bare-id` BEFORE `gh-issue`** and tighten `gh-issue` to `/^#\d+$/` | issue-URL (drop the optional `#`) so a plain number resolves as a **task id**, never a GitHub issue [Source: resolve-story.ts:112-120; review Q1 decision]
  - [x] `isCanonicalTaskFile` — `/^task\.\d+\./` AND not `.(qa|gate|bug|implementation|review|plan|dod).` (extra `dod` vs story) [Source: resolve-story.ts:100-105]
  - [x] `resolveTaskRef` over `docsRoot = workingDir/docs/tasks`; resolve all forms with the FR21 out-of-clone guard; HALT on found≠1 (not-found / ambiguous). **Bare-id/bare forms glob recursively** (`**/task.{id}.*.md` / `**/task.*.md`) because tasks are nested in per-task subdirs; `taskDir = path.dirname(taskFile)` [Source: resolve-story.ts:142-212,186]
  - [x] Status gating with `normalizeTaskStatus` (strip leading emoji, dequote, lowercase-hyphenate; map `completed`/`done`): `TERMINAL_TASK_STATUS={ready-for-review,accepted,completed,cancelled}` → HALT; `RECOGNIZED_TASK_STATUS` else unexpected → HALT (R3-2); absent ⇒ `planned` (proceed) [Source: develop-task skill Phase 0c §develop-task status table; resolve-story.ts:48-58,256-280]
  - [x] `deriveTaskBranch` → `feature/task.{id}.{name}`; `null` for non-task basename [Source: resolve-story.ts:288-293]
  - [x] **No** `epic:` precondition and **no** parent-epic-file lookup (skip resolve-story.ts steps 2-3 entirely — tasks are standalone)

- [x] **Task 2: task-registry parser** (AC: 1) — registry shape handling
  - [x] `parseTaskRegistry(content)` → `{ nextAvailable, rows:[{id,title,status}] }`, parsing the `**Next Available Task Number**: N` line + the markdown table rows [Source: docs/tasks/task-registry.md]
  - [x] Wire it into `resolveTaskRef` as a **secondary** bare-id → title resolution aid + status fallback only (doc frontmatter authoritative)

- [x] **Task 3: `developTaskInputSchema` + `resolve-task-step`** (AC: 3, 4) — co-located with first consumer
  - [x] Create `src/mastra/pipelines/develop-task/input-schema.ts` — `developTaskInputSchema` (= story input with `storyRef`→`taskRef`, `baseBranch` describe updated) [Source: src/mastra/pipeline/state/input-schema.ts:3-39; story.15.1 forward note line 150]
  - [x] Create `src/mastra/pipelines/develop-task/resolve-task-step.ts` — `createStep({ stateSchema: developTaskStateSchema })`, copy the `realFsOps`/`walk`/`escapeRegExp` block from `resolve-story-step.ts` (task-file filter `/^task\.\d+\./`) [Source: src/mastra/workflows/develop-story/steps/resolve-story-step.ts:21-124]
  - [x] `getInitData<{taskRef?}>()` missing ⇒ `setState(terminalReason:'halt')` + `bail`; on `{ok:false}` ⇒ `setState(terminalReason:'halt')` FIRST then `bail(resolved)` [Source: resolve-story-step.ts:84-101]
  - [x] On success ⇒ `setState({...state, resolvedTaskFile, taskId, taskDir, taskBranch, workItemBranch: taskBranch, currentStage:'resolve-task'})` — dual write `workItemBranch` (generic) + `taskBranch` (typed); **never** write `storyBranch`/`epicBranch`/`resolvedStoryFile`

- [x] **Task 4: `BranchStrategy.hasParentBranch` + `taskBranchStrategy`** (AC: 2) — E2 escalation
  - [x] Edit `src/mastra/pipeline/descriptor/work-item-descriptor.ts` — add optional `hasParentBranch?: boolean` to `BranchStrategy` with JSDoc (defaults story; task=false) [Source: src/mastra/pipeline/descriptor/work-item-descriptor.ts:37-46]
  - [x] Create `src/mastra/pipelines/develop-task/task-branch-strategy.ts` — `taskBranchStrategy = { workItemBranch: deriveTaskBranch, hasParentBranch: false }`

- [x] **Task 5: generic `workItemBranch` state field** (AC: 2) — E2 escalation (NFR7 finding)
  - [x] Edit `src/mastra/pipeline/state/work-item-extension.ts` — add `workItemBranch: z.string().optional().describe(…)` to `workItemStateExtensionSchema` (additive, next to `storyBranch`); base `pipelineStateSchema` untouched [Source: src/mastra/pipeline/state/work-item-extension.ts:41-48]
  - [x] Confirm `developStoryStateSchema` (= composed by value) gains only the optional field (backward-compatible; old LibSQL snapshots deserialize, CR2)

- [x] **Task 6: `ensureStandaloneBranch` + generalize `create-branch-step`** (AC: 2) — E2 escalation
  - [x] Edit `src/mastra/pipeline/tools/branch.ts` — add `ensureStandaloneBranch({branch,baseBranch,workingDir,runGit})` (guards `feature/` prefix; cuts directly from base; idempotent checkout); leave `ensureBranches` untouched [Source: src/mastra/pipeline/tools/branch.ts:74-118]
  - [x] Edit `src/mastra/pipeline/steps/create-branch-step.ts` — read `workItemBranch ?? storyBranch ?? branchStrategy.workItemBranch(resolvedStoryFile)`; branch on `branchStrategy.hasParentBranch === false` → `ensureStandaloneBranch`, else existing `ensureBranches`; write back `storyBranch` + `workItemBranch` [Source: src/mastra/pipeline/steps/create-branch-step.ts:47-93]

- [x] **Task 7: generalize `create-pr-step` no-epic PR target** (AC: 2) — E2 escalation (defer-to-15.4 optional, see ratification note)
  - [x] Edit `src/mastra/pipeline/steps/create-pr-step.ts` — `head = workItemBranch ?? storyBranch`; `base = epicBranch ?? baseBranch ?? 'develop'`; drop the epicBranch-required HALT (story path byte-equivalent) [Source: src/mastra/pipeline/steps/create-pr-step.ts:53-94]

- [x] **Task 8: co-located specs** (AC: 5) — Testing Strategy
  - [x] Create `src/mastra/pipelines/develop-task/resolve-task.spec.ts` (strip-types-safe; in-memory `ResolveFsOps` mirroring `resolve-story.spec.ts`): classify, derive, AC resolution (abs/rel/dir/bare-id/gh-issue → same file+ids), HALT (not-found/ambiguous/terminal/unexpected), proceed (planned/in-progress/ready-for-development/absent), emoji normalization, `parseTaskRegistry` [Source: src/mastra/pipeline/steps/resolve-story.spec.ts:1-193]
  - [x] Edit `src/mastra/pipeline/tools/branch.spec.ts` — add `ensureStandaloneBranch` cases (create-from-base / checkout-existing / reject non-`feature/`); the 8 `ensureBranches` cases stay unchanged + green [Source: src/mastra/pipeline/tools/branch.spec.ts]
  - [x] (optional) `input-schema.spec.ts` — `developTaskInputSchema` parses `taskRef` payload + defaults `baseBranch='develop'`
  - [x] Do **NOT** add a strip-types spec importing `create-branch-step`/`create-pr-step` (`@mastra/core` doesn't load under strip-types) — they are verified by typecheck + develop-story spec [Source: project memory — test-runner-strip-types-constraints]

- [x] **Task 9: verification gate — full suite + typecheck unchanged** (AC: 6) — IV
  - [x] `npm test` — new specs pass; full suite green (esp. `branch.spec.ts`, `resolve-story.spec.ts`, `develop-story-workflow.spec.ts`, `pipeline-state.spec.ts`)
  - [x] `npm run typecheck` — clean
  - [x] `git diff` confirms only the new `pipelines/develop-task/*` files + the additive edits to the five generic files listed in the plan; `developStoryStateSchema`/`story-descriptor.ts`/`resolve-story.ts`/`index.ts` untouched
  - [x] Record the E2 escalation (field + policy + `ensureStandaloneBranch` + generalized create-branch/create-pr) as an epic.14 finding in the implementation report (Story 15.5 confirms clean resolution)

## Dev Notes

### Previous Story Insights

- **Story 15.1** delivers `developTaskStateSchema = workItemPipelineStateSchema.extend({ taskId, resolvedTaskFile, taskBranch, taskDir })` and the factory `inputSchema?`/`stateSchema?` seam. **This story consumes both:** `resolve-task-step` declares `developTaskStateSchema` (so its writes to the four task fields commit under the @mastra/core 1.38.0 setState-strip rule), and `developTaskInputSchema` (defined here) will be supplied via the `inputSchema?` seam in 15.4. [Source: story.15.1 AC1-AC2; story.15.1 Dev Notes line 150]
- **Story 15.1 forward note (line 46):** "the shared `create-branch-step` reads the story-named `state.epicBranch`/`resolvedStoryFile` (escalation E2). Because `developTaskStateSchema` is a superset … it supports _either_ E2 resolution (dual-writing the story-named fields, **or** a later generalization of those reads) without re-shaping state. 15.1 delivers the schema + seam only; E2 is decided in 15.2." → **This story chooses the generalization path (b)**, not dual-writing. [Source: story.15.1 line 46]
- **setState-strip constraint (load-bearing):** under `@mastra/core` 1.38.0 a step commits `setState` writes only for fields on its own `stateSchema`; unknown keys are stripped. Generic steps declare `workItemPipelineStateSchema` and only **read** state (full snapshot visible, incl. task fields), so they can read `workItemBranch` once it is added to the composed schema; they cannot type-safely read `taskBranch` (task-only field) — hence the **generic** `workItemBranch` field. [Source: src/mastra/pipeline/state/work-item-extension.ts:11-26]

### Data Models — the resolver result + the new generic field

`ResolveTaskResult` (discriminated union, mirrors `ResolveStoryResult` minus epic fields):
```ts
type ResolveTaskResult =
  | { ok: true; taskFile: string; taskDir: string; taskId: string; taskBranch: string }
  | { ok: false; blockingIssues: string[] };
```
[Source: src/mastra/pipeline/steps/resolve-story.ts:21-30]

New generic field on `workItemStateExtensionSchema` (composed schema):

| Field | Type | Written by | Read by |
|-------|------|-----------|---------|
| `workItemBranch` | `z.string().optional()` | resolve-task-step (= `taskBranch`); create-branch-step (= confirmed branch) | create-branch-step, create-pr-step, resume-run (E4, 15.4) — as `workItemBranch ?? storyBranch` |

- Additive-only; develop-story never writes it (resolveStoryStep keeps writing `storyBranch` only) so the story path is byte-equivalent and old LibSQL snapshots deserialize (CR2). [Source: work-item-extension.ts:25-48]
- The composed schema already carries `tracker`/`trackerIssue` for standalone task-issue linkage (Story 15.3) and `baseBranch` (default `'develop'`) for the task fork base — **no** task-specific tracker/base field is needed here. [Source: src/mastra/pipeline/state/pipeline-state.ts:30,201-212]

### Task status vocabulary (differs from story)

Task docs use emoji-prefixed frontmatter (`status: 📋 Planned`) and the registry uses `📋 Planned` /
`✅ Completed` / `✅ Accepted` / `🔄 In Progress`. `normalizeTaskStatus` strips the leading emoji before
canonicalizing. Gating (from the develop-task skill Phase 0c table):

| Normalized status | Action |
|-------------------|--------|
| `planned` / `ready-for-development` / `in-progress` / absent | **proceed** |
| `ready-for-review` / `accepted` / `completed` | **HALT** (terminal — past development) |
| `cancelled` | **HALT** (cancelled) |
| anything else | **HALT** (unexpected, R3-2) |

> **Refinement note:** the skill table routes any status outside `{Ready for Review, accepted, Cancelled}`
> to "unexpected → HALT"; this story instead maps `completed` to the **terminal** bucket (the registry uses
> `✅ Completed`). Both HALT, so behaviour is equivalent — this is an intentional refinement, not a
> contradiction.

[Source: .claude/skills/develop-task/references/develop-pipeline-step-0-resolve-and-prepare.md:296-304]

> **Note:** do NOT reuse `tools/develop-story/story-status.ts`'s synonym map (`Ready for QA` → …) — it is
> story-specific and does not strip emoji. `normalizeTaskStatus` is self-contained in `resolve-task.ts` to
> keep the module zod/`node:path`-only (strip-types-safe). [Source: src/mastra/tools/develop-story/story-status.ts]

### API Specifications — the E2 generic-layer changes (escalation, NFR7)

`BranchStrategy` (contract) gains one optional field:
```ts
export interface BranchStrategy {
  workItemBranch: (resolvedFile: string) => string | null;
  /** Cut from a parent (epic) branch (story, default) vs directly from baseBranch (task, false). */
  hasParentBranch?: boolean;
}
```
`create-branch-step` branches on it; `create-pr-step` infers no-epic from `epicBranch` absence
(`base = epicBranch ?? baseBranch`). `storyDescriptor` is **unchanged** (omits `hasParentBranch` ⇒ story
path). All recorded as epic.14 findings; the dogfood (15.5) confirms no local fork. [Source: src/mastra/pipeline/descriptor/work-item-descriptor.ts:37-46; create-branch-step.ts:47-93; create-pr-step.ts:53-94]

### File Locations

[Source: src/mastra/pipeline/** and src/mastra/pipelines/** as confirmed by Step 4 structure walk]

- **New:** `src/mastra/pipelines/develop-task/resolve-task.ts` — pure resolver + `deriveTaskBranch` + `parseTaskRegistry` + `normalizeTaskStatus`.
- **New:** `src/mastra/pipelines/develop-task/resolve-task-step.ts` — `resolveTaskStep` (`createStep`, declares `developTaskStateSchema`).
- **New:** `src/mastra/pipelines/develop-task/input-schema.ts` — `developTaskInputSchema`.
- **New:** `src/mastra/pipelines/develop-task/task-branch-strategy.ts` — `taskBranchStrategy`.
- **New specs:** `resolve-task.spec.ts` (+ optional `input-schema.spec.ts`) co-located.
- **Edit (additive):** `pipeline/descriptor/work-item-descriptor.ts`, `pipeline/state/work-item-extension.ts`, `pipeline/tools/branch.ts` (+ `branch.spec.ts`), `pipeline/steps/create-branch-step.ts`, `pipeline/steps/create-pr-step.ts`.
- **Must stay untouched:** `pipeline/state/pipeline-state.ts` (base), `workflows/develop-story/state.ts`, `pipeline/steps/resolve-story.ts`, `pipelines/develop-story/*`, `src/mastra/index.ts` (registration is 15.4), `pipeline/tools/branch.ts` `ensureBranches` body.

### Project Structure Notes

Layering invariant holds: `pipelines/develop-task/*` (consumer layer) imports from the generic
`pipeline/` layer (allowed `pipelines/` → `pipeline/` direction) — incl. `resolve-story.ts`'s pure
`globToRegExp`/`matchGlob` and the `BranchStrategy` type. The E2 edits live in the generic `pipeline/`
layer but are **work-item-agnostic** (a generic branch field, a policy flag, a neutral no-epic helper,
`?? baseBranch` reads) — no `pipeline/` module imports a task concept. [Source: src/mastra/pipeline/descriptor/work-item-descriptor.ts:11-14 — one-way layering]

### Testing

- **Runner:** `npm test` → `node --experimental-strip-types --test "src/**/*.spec.ts"`. `@mastra/core`
  does NOT load under strip-types (project memory). `resolve-task.ts` / `input-schema.ts` /
  `task-branch-strategy.ts` / `branch.ts` are zod/`node:path`-only ⇒ fully unit-testable. The two generic
  `@mastra/core` steps (`create-branch-step`, `create-pr-step`) are **type/regression-verified only** (tsc
  + develop-story spec green). Do NOT import them from a strip-types spec. [Source: project memory — test-runner-strip-types-constraints]
- **Pattern to mirror:** `pipeline/steps/resolve-story.spec.ts` — in-memory `makeFs({absPath:contents})`
  `ResolveFsOps`, `ok()`/`halt()` helpers, per-form + per-status table tests. [Source: src/mastra/pipeline/steps/resolve-story.spec.ts:14-193]
- **Co-location:** `.spec.ts` beside source, no `__tests__/` (test-co-location-enforcer).
- **Schema declarations:** every step declares `inputSchema`/`outputSchema` with zod (coding-standards.md:28).
- **Coverage:** the AC-5 cases (found/ambiguous/not-found, status gating, branch derivation, registry
  parse, `ensureStandaloneBranch`) are the required set; no additional threshold specified. [Source: docs/architecture/concepts/coding-standards.md]

### Manual Testing Steps

This is a non-user-facing pipeline-internals change (no app screen; the task workflow is not wired until
15.4). "Manual" verification is the developer-run command gate, not a UI walkthrough.

**Prerequisites**: repo on the story branch; deps installed (`npm install`).

**Verification Steps**:
- **AC1/AC2**: `node --experimental-strip-types --test src/mastra/pipelines/develop-task/resolve-task.spec.ts` → resolution + `deriveTaskBranch` + registry-parse tests pass.
- **AC2 (E2)**: `git diff src/mastra/pipeline/steps/create-branch-step.ts src/mastra/pipeline/steps/create-pr-step.ts` → both read `workItemBranch ?? storyBranch` and handle the no-epic case; `git diff src/mastra/pipeline/state/work-item-extension.ts` → one optional `workItemBranch` field added; `git diff src/mastra/pipeline/tools/branch.ts` → `ensureStandaloneBranch` added, `ensureBranches` untouched.
- **AC3/AC4**: confirm `developTaskInputSchema` (taskRef) and `resolveTaskStep` (declares `developTaskStateSchema`, writes the four task fields + `workItemBranch`, never the story-named fields).
- **AC6**: `npm test` → full suite green (esp. `branch.spec.ts`, `resolve-story.spec.ts`, `develop-story-workflow.spec.ts`); `npm run typecheck` → clean.

**Edge Cases / Key Risks**:
- Accidentally mutating `ensureBranches` (would break the 8 branch specs + the "story branches never from develop" invariant) — use the **sibling** `ensureStandaloneBranch`.
- Forgetting `storyDescriptor` must remain free of `hasParentBranch` (its presence/`false` would flip the story path to standalone, breaking develop-story) — the develop-story workflow spec catches this.
- Reading `state.taskBranch` from a generic step (TS error / layering violation) instead of the generic `workItemBranch`.
- Dual-writing `storyBranch`/`epicBranch` with task values in the resolve step (the rejected E2 option (a)).
- **Cross-story (15.1):** adding `workItemBranch` to the composed `workItemPipelineStateSchema` must not break Story 15.1's `state.spec.ts` superset/additive-delta canary — it asserts the four **task-identity** fields are the only delta vs the composed base, and `workItemBranch` is added to the **composed base** (so it appears on BOTH `workItemPipelineStateSchema.shape` and `developTaskStateSchema.shape`, leaving the four-field delta unchanged). Re-run 15.1's spec after Task 5; if it pins an exact composed-schema field count, update it in lockstep (15.1 is a hard dependency of this story).

### Rollback Plan

- **What to revert**: the single story PR (new `pipelines/develop-task/*` files + the five additive generic-layer edits).
- **Revert steps**: `git revert` the PR. No migration, no durable-state reshape — `workItemBranch` is additive-optional and no run persists a task snapshot until 15.4 wires the workflow.
- **Impact of rollback**: none on `developStoryWorkflow` (story path untouched; it never reads/writes `workItemBranch`); the only loss is the not-yet-wired task resolver + branch policy.
- **Rollback complexity**: **Simple** (revert PR). No database migration (LibSQL snapshots unaffected — develop-story state shape gains only an optional field, removed cleanly on revert).

### Technical Constraints

- **No new external dependency** (epic NFR). zod `^4` + existing `@mastra/core ^1.38.0` only. [Source: epic Existing System Context]
- **Additive-only / CR2**: base `pipelineStateSchema` untouched; the composed schema gains one optional field; in-flight develop-story runs stay resumable.
- **CR1**: `developStoryWorkflow` id / input schema / state schema / branch + PR behaviour unchanged (story path byte-equivalent via the `hasParentBranch`-omitted + `?? storyBranch`/`?? epicBranch` fallbacks).
- **CR4**: tracker adapters / transport reused unmodified — this story changes no tracker code (linkage is Story 15.3).
- **NFR7**: the E2 generic-layer changes (field + policy + helper + generalized steps) are escalated as epic.14 contract changes (recorded as findings), never a local fork/patch of shared-layer behaviour.
- **FR21**: all resolution reads happen INSIDE `workingDir` via the `repoRoot(requestContext)` seam — never the framework cwd.
- **ADR 0001 inv. 1** (engine owns lifecycle via the typed `stateSchema`): resolve-task-step writes identity state + bails on HALT; no new lifecycle/loop logic. [Source: docs/architecture/decisions/adr.0001.pipeline-lifecycle-and-side-effect-ownership.md]
- **Node ≥ 22.13**, TypeScript ESM, no build step for specs. [Source: epic Technology stack]

## Change Log

| Date       | Version | Description                                                                                          | Author   |
| ---------- | ------- | -------------------------------------------------------------------------------------------------- | -------- |
| 2026-06-16 | 1.0     | Initial draft created by Scrum Master; E2 ratified to direction (b) — generic `workItemBranch` field + `hasParentBranch` policy + `ensureStandaloneBranch` + generalized create-branch/create-pr | SM Agent |
| 2026-06-17 | 1.1     | Review pass: I-1 (recursive `**/task.{id}.*.md` glob — tasks nested in per-task subdirs) + I-2 (bare-id classified before gh-issue; plain number = task id) applied to AC1/Task 1; `currentStage` added to AC4, `completed`-status refinement note added; status → Ready for Development (readiness 8.5/10) | Review-Story |
| 2026-06-17 | 1.1     | Synced updated description (AC1 classifier precedence + recursive glob; AC4 `currentStage`) to GitHub issue [#188](https://github.com/Gamaroff/syntact/issues/188) | sync-github-story |
| 2026-06-17 | 1.2     | Implementation complete (all 9 tasks): pure `resolveTaskRef` + `deriveTaskBranch` + `parseTaskRegistry` + `normalizeTaskStatus`; `developTaskInputSchema`; `resolveTaskStep`; E2 escalation (`BranchStrategy.hasParentBranch`, generic `workItemBranch` state field, `ensureStandaloneBranch`, generalized create-branch/create-pr); 34 new specs + 4 `ensureStandaloneBranch` cases; suite 705/705 green, typecheck clean; status → Ready for Review | Dev Agent |

## Dev Agent Record

### Agent Model Used

claude-opus-4-8 (develop-story pipeline, Step 3 / iteration 1)

### Debug Log References

- `npm test` (`node --experimental-strip-types --test "src/**/*.spec.ts"`): 705 tests / 705 pass / 0 fail.
- `npm run typecheck` (`tsc --noEmit`): clean (exit 0).
- Targeted run of `resolve-task.spec.ts` + `input-schema.spec.ts` + `branch.spec.ts`: 34 pass / 0 fail.

### Completion Notes List

- **Task 1–2 (resolve-task.ts):** pure, `@mastra/core`-free resolver mirroring `resolve-story.ts`. `classifyTaskRef` tests `bare-id` (`/^\d+$/`) BEFORE `gh-issue` (tightened to `/^#\d+$/` | issue-URL) so a plain number is always a task id (I-2). Bare-id/bare forms glob **recursively** (`**/task.{id}.*.md` / `**/task.*.md`) for the per-task subdir layout (I-1). `parseTaskRegistry` wired in as a secondary bare-id→title disambiguation aid only (frontmatter authoritative). `normalizeTaskStatus` is self-contained (strips emoji, dequotes; maps `completed`/`done`→`completed`). NO `epic:` precondition / parent-epic lookup. `ResolveFsOps` imported type-only from `resolve-story.ts` (erased under strip-types).
- **Task 3 (input-schema + resolve-task-step):** `developTaskInputSchema` = story input with `storyRef`→`taskRef` + `baseBranch` describe. `resolveTaskStep` declares `developTaskStateSchema`; on success writes `resolvedTaskFile/taskId/taskDir/taskBranch/workItemBranch(=taskBranch)/currentStage`; HALT path sets `terminalReason:'halt'` FIRST then `bail`. Never writes `storyBranch/epicBranch/resolvedStoryFile` (E2 (b)).
- **Task 4–7 (E2 escalation — epic.14 contract change, NFR7):** `BranchStrategy.hasParentBranch?: boolean` (defaults story); `taskBranchStrategy = { workItemBranch: deriveTaskBranch, hasParentBranch: false }`; generic optional `workItemBranch` field added to `workItemStateExtensionSchema` (base `pipelineStateSchema` untouched); `ensureStandaloneBranch` added as a sibling (`ensureBranches` body untouched); `create-branch-step` branches on `hasParentBranch === false` → `ensureStandaloneBranch` else `ensureBranches`, writes back `storyBranch` + `workItemBranch`; `create-pr-step` reads `head = workItemBranch ?? storyBranch`, `base = epicBranch ?? baseBranch ?? 'develop'`, dropped the epicBranch-required HALT. **Story path is byte-equivalent** (`storyDescriptor` omits `hasParentBranch` ⇒ epic→story `ensureBranches` + `base = epicBranch`).
- **Task 8–9 (specs + gate):** `resolve-task.spec.ts` (classify/derive/normalize, AC resolution for abs/rel/dir/bare-id/bare/gh-issue/jira-key, not-found/ambiguous/FR21, terminal/unexpected/proceed status incl. emoji, `parseTaskRegistry`); 4 `ensureStandaloneBranch` cases added to `branch.spec.ts` (the existing `ensureBranches` cases unchanged + green); optional `input-schema.spec.ts`. Verified `developStoryStateSchema`/`story-descriptor.ts`/`resolve-story.ts`/`index.ts`/`develop-task/state.ts` untouched.
- **E2 escalation finding (epic.14, NFR7):** the field + policy flag + `ensureStandaloneBranch` + the two generalized steps are additive, backward-compatible epic.14 contract changes — recorded here as findings, not a local fork. Story 15.5 (dogfood) confirms clean resolution.

### File List

**New** (`src/mastra/pipelines/develop-task/`):
- `resolve-task.ts` — pure resolver + `deriveTaskBranch` + `parseTaskRegistry` + `normalizeTaskStatus`
- `resolve-task.spec.ts` — co-located strip-types-safe specs
- `resolve-task-step.ts` — `resolveTaskStep` (`createStep`, declares `developTaskStateSchema`)
- `input-schema.ts` — `developTaskInputSchema`
- `input-schema.spec.ts` — input-schema specs
- `task-branch-strategy.ts` — `taskBranchStrategy`

**Edited (additive, generic `pipeline/` layer — E2 escalation):**
- `src/mastra/pipeline/descriptor/work-item-descriptor.ts` — `BranchStrategy.hasParentBranch?`
- `src/mastra/pipeline/state/work-item-extension.ts` — optional `workItemBranch` field
- `src/mastra/pipeline/tools/branch.ts` — `ensureStandaloneBranch` (sibling; `ensureBranches` untouched)
- `src/mastra/pipeline/tools/branch.spec.ts` — `ensureStandaloneBranch` cases
- `src/mastra/pipeline/steps/create-branch-step.ts` — generalized no-epic path
- `src/mastra/pipeline/steps/create-pr-step.ts` — generalized no-epic PR target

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

## Definition of Done - PASSED ✅

**Status:** ACCEPTED

### QA Report Summary

**QA Report**: `story.15.2.qa.1.task-resolve-and-branch-strategy.md`
**Gate File**: `story.15.2.gate.1.task-resolve-and-branch-strategy.yml`
**Gate Status**: ✅ PASS — **Quality Score**: 100/100

All Definition of Done criteria have been verified:

✅ **Acceptance Criteria:** All 6 ACs met (full code + test coverage; 6/6 on the traceability matrix)
✅ **Tests:** `npm test` 705/705 pass (34 new task specs + 4 `ensureStandaloneBranch` cases; 8 `ensureBranches` cases unchanged + green)
✅ **Typecheck:** `npm run typecheck` clean
✅ **PR:** #193 → `feature/epic.15.develop-task-pipeline` (Closes #188)
✅ **Documentation:** Story doc + Change Log updated (non-user-facing internal change — no CHANGELOG entry required)
✅ **Security:** PASS — no secrets, FR21 out-of-clone guard, regex-escaped frontmatter grep, argv-array git, no eval/unsafe deserialization
✅ **Compliance / Standards:** PASS — coding standards followed; additive-only/CR2; story path byte-equivalent; GDPR/PCI/WCAG/HIPAA N/A

**Detailed Verification Log:** See `story.15.2.dod.1.task-resolve-and-branch-strategy.md`.

**Story marked as ACCEPTED on:** 2026-06-17

## QA Testing Results

**QA Status**: ✅ PASS
**QA Engineer**: QA Engineer
**Testing Date**: 2026-06-17
**Quality Score**: 100/100
**Gate Decision**: PASS

### QA Report

- **Full Report**: [story.15.2.qa.1.task-resolve-and-branch-strategy.md](./story.15.2.qa.1.task-resolve-and-branch-strategy.md)
- **Gate File**: [story.15.2.gate.1.task-resolve-and-branch-strategy.yml](./story.15.2.gate.1.task-resolve-and-branch-strategy.yml)

### Test Coverage Summary

- **Acceptance Criteria Tested**: 6/6 (all full coverage)
- **Tests Executed**: 705 (705 pass / 0 fail)
- **Critical Issues**: 0
- **NFR Status**: Security: PASS, Performance: PASS, Reliability: PASS, Maintainability: PASS

### Key Findings

No issues identified. All 6 ACs fully implemented and test-covered; full suite green; typecheck clean; diff scoped to new task files + additive generic edits with the develop-story path byte-equivalent.

## QA Report

[Link to QA report will be added here when QA testing is complete]

## Bug Reports

### Open Bugs

[No open bugs]

### In QA Verification

[No bugs in verification]

### Closed Bugs

[No closed bugs]
