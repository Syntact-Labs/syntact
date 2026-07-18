---
id: story.15.2.plan
title: "Implementation Plan: Task resolve step + branch-from-develop strategy"
type: plan
story-ref: story.15.2.task-resolve-and-branch-strategy.md
---

# Implementation Plan: Task resolve step + branch-from-`develop` strategy

> Requirements and acceptance criteria: [story.15.2.task-resolve-and-branch-strategy.md](story.15.2.task-resolve-and-branch-strategy.md)

## Overview

Deliver a work-item resolver for tasks (`resolve-task.ts` pure helper + `resolve-task-step.ts` `createStep`
wrapper, mirroring `resolve-story.ts`/`resolve-story-step.ts`) that locates a task from `docs/tasks/` +
`task-registry.md`, derives `feature/task.{id}.{name}` via `deriveTaskBranch`, and forks from `develop`
with **no parent epic**. Plus the **E2 escalation** to the epic.14 generic layer: a no-epic branch path
that `create-branch-step` and `create-pr-step` consume, gated by a new `BranchStrategy.hasParentBranch`
policy and a single additive generic `workItemBranch` state field — all additive and backward-compatible
so `developStoryWorkflow` stays byte-equivalent.

## E2 Resolution (decided here, per epic direction (b))

The epic pre-decided E2 = **(b)**: *"generalize `create-branch-step` to read a work-item-agnostic
branch/file field and drop its 'errors if `epicBranch` unset' guard for the no-epic case … rather than
dual-writing the task branch into the story-named fields."* This plan ratifies the concrete mechanism.

**The story-shaped surface (all error if `epicBranch` is unset — the task case):**

| File | Story-shaped read | Why it breaks for a task |
|------|-------------------|--------------------------|
| `pipeline/steps/create-branch-step.ts:48-59` | reads `state.epicBranch`; HALTs if unset; derives branch from `state.resolvedStoryFile` | a task has no epic branch and no `resolvedStoryFile` |
| `pipeline/steps/create-pr-step.ts:54-63,89` | PR `base = state.epicBranch`; HALTs if unset | a task PR targets `develop`, not an epic branch |
| `pipeline/tools/branch.ts:78-118` `ensureBranches` | guards `epicBranch` starts `feature/epic.`, `storyBranch` starts `feature/story.`; **always** cuts story from epic | a task branch is `feature/task.*` cut directly from `develop` |

**Chosen mechanism (minimal, additive, layering-clean — mirrors E1's principled-minimal philosophy):**

1. **One generic state field** `workItemBranch?: string` added to the **work-item extension**
   (`pipeline/state/work-item-extension.ts`), so it rides the composed `workItemPipelineStateSchema`
   every generic step already declares. This is the single "work-item-agnostic branch field" the epic's
   E2 **and** E4 reference (E4's `resume-run.ts:109` `snapshotState.storyBranch!` read generalizes to the
   same field in 15.4). The base `pipelineStateSchema` is **untouched** (CR2 re base).
2. **One descriptor policy flag** `BranchStrategy.hasParentBranch?: boolean` (defaults to story behaviour
   when omitted/true). `taskBranchStrategy` sets `false`.
3. **A neutral no-epic git helper** `ensureStandaloneBranch({ branch, baseBranch, workingDir })` added to
   `branch.ts` — cuts a `feature/*` branch directly from base, no parent. `ensureBranches` is left
   **untouched** so the 8 branch specs stay green; the no-epic path is a *new sibling*, not a mutation.
4. `create-branch-step` and `create-pr-step` read `state.workItemBranch ?? state.storyBranch` (story →
   `storyBranch`, byte-equivalent) and treat `epicBranch` absence as the no-epic case.

**Why not the alternatives:** dual-writing `storyBranch`/`epicBranch` with task values (epic option (a))
re-introduces the exact semantic-mismatch debt E1 avoided and was rejected by the epic; mutating
`ensureBranches` to a dual-mode function risks the 8 green branch specs and the "story branches NEVER
based on develop" invariant; a TS cast to read `state.taskBranch` from a generic step couples the generic
`pipeline/` layer to task semantics (layering violation).

> **Ratify during implementation / review-story.** Items 1-4 are an **epic.14 contract escalation**
> (NFR7), recorded as findings, not a local fork. If review prefers to defer `create-pr-step`'s
> generalization (item 4, PR-target half) to Story 15.4's wiring pass, that is acceptable — but the
> branch field + policy + `ensureStandaloneBranch` (items 1-3) and `create-branch-step` MUST land here so
> 15.4 only assembles.

## Task-by-Task Implementation Guide

### Task 1: `resolve-task.ts` — pure resolver + `deriveTaskBranch` (mirror `resolve-story.ts`)

**New file:** `src/mastra/pipelines/develop-task/resolve-task.ts`

Mirror `pipeline/steps/resolve-story.ts` structure (pure, `@mastra/core`-free, `ResolveFsOps`-injected
filesystem) but for tasks:

- **`classifyTaskRef(taskRef)`** → `'abs-path' | 'rel-path' | 'dir' | 'bare-id' | 'bare' | 'gh-issue' | 'jira-key'`.
  Reuse the `resolve-story.ts` regexes for gh-issue/jira-key/path; add a `bare-id` form for a plain
  number (`/^\d+$/` → task id) and a `dir`/`bare` form for `task.{id}.{name}` (mirror
  `/^story\.\d+\.\d+\./` → `/^task\.\d+\./`).
- **`isCanonicalTaskFile(abs)`** → `/^task\.\d+\./.test(base) && !/\.(qa|gate|bug|implementation|review|plan|dod)\./.test(base)`
  (note the extra `dod` exclusion vs story — tasks emit `task.{id}.dod.*`).
- **`resolveTaskRef(taskRef, workingDir, fsOps)`** → `ResolveTaskResult` discriminated union
  `{ ok: true; taskFile; taskDir; taskId; taskBranch } | { ok: false; blockingIssues }`:
  1. `docsRoot = path.join(workingDir, 'docs', 'tasks')` (tasks live under `docs/tasks/`, not `docs/prd`).
  2. Resolve to a single canonical task file inside the clone (abs/rel/dir/bare/gh-issue/jira-key forms,
     same FR21 out-of-clone guard as `resolveStoryRef`). For `bare-id` (e.g. `"8"`), glob
     `task.{id}.*.md` under `docsRoot` filtered by `isCanonicalTaskFile`; **registry cross-check** — if
     the glob is empty/ambiguous, parse `docs/tasks/task-registry.md` for the row with that ID to confirm
     the title slug, then re-glob (see Task 2 for the registry parser). Found / ambiguous / not-found each
     map to a `blockingIssues` HALT, mirroring `resolveStoryRef`.
  3. Parse `taskId` from `/^task\.(\d+)\./`.
  4. **No `epic:` requirement, no parent-epic lookup** — tasks are standalone (`epic: null`). Skip
     `resolve-story.ts` steps 2-3 entirely.
  5. **Status gating** — read the task doc's frontmatter `status:` (emoji-prefixed, e.g. `📋 Planned`),
     normalize, and gate: `TERMINAL_TASK_STATUS = {ready-for-review, accepted, completed, cancelled}` →
     HALT; `RECOGNIZED_TASK_STATUS = {planned, ready-for-development, in-progress, ready-for-review,
     accepted, completed, cancelled}` else unexpected → HALT (R3-2); proceed otherwise. Absent status ⇒
     treat as `planned` (proceed). [Source: develop-task skill Phase 0c §develop-task status table]
  6. `taskBranch = deriveTaskBranch(taskFile)`.
- **`normalizeTaskStatus(raw)`** (small inline helper): strip a leading emoji + whitespace
  (`raw.replace(/^[^A-Za-z]+/, '')`), dequote, lowercase, collapse whitespace → hyphens. Map
  `completed`/`complete`/`done` → `completed`. Keep self-contained (no import of `story-status.ts`,
  whose synonym map is story-specific) so the module stays strip-types-safe.
- **`deriveTaskBranch(resolvedTaskFile)`** (mirror `deriveStoryBranch`):
  ```ts
  export function deriveTaskBranch(resolvedTaskFile: string): string | null {
    const base = path.basename(resolvedTaskFile).replace(/\.md$/, '');
    const m = /^task\.(\d+)\.(.+)$/.exec(base);
    if (!m) return null;
    return `feature/task.${m[1]}.${m[2]}`;
  }
  ```

Reuse `globToRegExp`/`matchGlob` — import from `../../pipeline/steps/resolve-story.ts` (pure, exported) to
avoid duplicating the glob engine.

### Task 2: task-registry parser (resolve-task helper)

The epic AC requires "handling the task-registry shape (`Next Available Task Number`, ID/title/status
rows)". Add a small pure function in `resolve-task.ts`:

- **`parseTaskRegistry(content)`** → `{ nextAvailable: number | null; rows: Array<{ id: string; title: string; status: string }> }`.
  Parse the `**Next Available Task Number**: N` line and the markdown table rows
  (`| ID | Title | Category | Priority | Status | Created | Issue |`). Skip the header + separator rows.
- Used by `resolveTaskRef` only as a **secondary** resolution aid (bare-id → title slug) and a status
  fallback; the task **doc frontmatter is the source of truth** for status (mirrors story resolution,
  where the doc — not an index — is authoritative).

### Task 3: `resolve-task-step.ts` — `createStep` wrapper + `developTaskInputSchema`

**New file:** `src/mastra/pipelines/develop-task/input-schema.ts` (mirror `pipeline/state/input-schema.ts`):
```ts
import { z } from 'zod';
export const developTaskInputSchema = z.object({
  repoUrl: z.string().url().describe(/* same as story */),
  taskRef: z.string().describe('Task reference (path / dir / bare filename / bare id / GH issue / Jira key), relative to the clone.'),
  credentialsRef: z.string().describe(/* same as story */),
  baseBranch: z.string().default('develop').describe('Branch the task branch forks from AND the PR targets (no epic parent).'),
  jiraBaseUrl: z.string().url().optional().describe(/* same */),
  trackerOverride: z.enum(['github', 'jira', 'bitbucket']).optional(),
  repoHost: z.enum(['github', 'bitbucket']).optional(),
  approvalGates: z.array(z.enum(['review-clarifications','qa-clarifications','pre-finalise','on-halt'])).default([]),
});
export type DevelopTaskInput = z.infer<typeof developTaskInputSchema>;
```
> Identical to `developStoryInputSchema` except `storyRef` → `taskRef` and the `baseBranch` describe. This
> story **defines** it (co-located with its first consumer, the resolve step); 15.4 **supplies** it on the
> descriptor via the E1 `inputSchema?` seam opened in 15.1.

**New file:** `src/mastra/pipelines/develop-task/resolve-task-step.ts` (mirror `resolve-story-step.ts`):
- `createStep({ id: 'resolve-task', inputSchema: z.object({}).passthrough(), outputSchema: <task union>, stateSchema: developTaskStateSchema, … })`.
- `getInitData<{ taskRef?: string }>()` → missing ⇒ `setState({ terminalReason:'halt', currentStage:'resolve-task' })` then `bail`.
- `workingDir = repoRoot(requestContext)` (FR21 seam).
- `resolved = resolveTaskRef(taskRef, workingDir, realFsOps)` (copy the `realFsOps`/`walk`/`escapeRegExp`
  block from `resolve-story-step.ts`, but the `grepFrontmatter` task-file filter becomes
  `/^task\.\d+\./`).
- On `{ ok:false }` ⇒ `setState({ terminalReason:'halt', currentStage:'resolve-task' })` then `bail(resolved)`.
- On success ⇒ `setState({ ...state, resolvedTaskFile, taskId, taskDir, taskBranch, workItemBranch: taskBranch, currentStage:'resolve-task' })` — **note the dual write of `workItemBranch`** (the generic field create-branch/create-pr read) **and** `taskBranch` (the typed task field). `developTaskStateSchema` carries both. Do **not** write `epicBranch`/`storyBranch`/`resolvedStoryFile` (no dual-write into story-named fields — epic E2 (b)).

### Task 4: `BranchStrategy.hasParentBranch` + `taskBranchStrategy` (E2 escalation)

**Edit:** `src/mastra/pipeline/descriptor/work-item-descriptor.ts` — add to `BranchStrategy`:
```ts
export interface BranchStrategy {
  workItemBranch: (resolvedFile: string) => string | null;
  /**
   * Whether the work-item branch is cut from a parent (epic) branch (story) or directly from
   * `baseBranch` with no parent (task). Defaults to `true` (story) when omitted ⇒ develop-story
   * byte-equivalent. The task descriptor sets `false`. [E2 escalation — Story 15.2]
   */
  hasParentBranch?: boolean;
}
```
**New file:** `src/mastra/pipelines/develop-task/task-branch-strategy.ts`:
```ts
import type { BranchStrategy } from '../../pipeline/descriptor/work-item-descriptor';
import { deriveTaskBranch } from './resolve-task';
export const taskBranchStrategy: BranchStrategy = {
  workItemBranch: deriveTaskBranch,
  hasParentBranch: false,
};
```
> `storyDescriptor` is **untouched** — omitting `hasParentBranch` selects the story path (byte-equivalent).

### Task 5: generic `workItemBranch` state field (E2 escalation)

**Edit:** `src/mastra/pipeline/state/work-item-extension.ts` — add ONE optional field to
`workItemStateExtensionSchema` (additive, next to `storyBranch`):
```ts
workItemBranch: z
  .string()
  .optional()
  .describe(
    'Work-item-agnostic durable branch (feature/story.* OR feature/task.*). Written by the work-item ' +
    'resolve step; read by create-branch / create-pr / resume-run as `workItemBranch ?? storyBranch`. ' +
    'Optional + additive — develop-story never writes it (falls back to storyBranch), so a pre-reshape ' +
    'LibSQL snapshot deserializes cleanly (CR2). [E2 escalation — Story 15.2]',
  ),
```
> Base `pipelineStateSchema` stays untouched; `developStoryStateSchema` (= composed schema by value)
> gains the optional field but stays backward-compatible. Record as an epic.14 finding (NFR7).

### Task 6: `ensureStandaloneBranch` + generalize `create-branch-step` (E2)

**Edit:** `src/mastra/pipeline/tools/branch.ts` — add a neutral no-epic helper (leave `ensureBranches`
untouched):
```ts
const WORKITEM_PREFIX = 'feature/';
/** Cut a work-item branch directly from base — no parent epic (task / hotfix-style). Idempotent. */
export async function ensureStandaloneBranch({
  branch, baseBranch, workingDir, runGit = defaultGitRunner,
}: { branch: string; baseBranch: string; workingDir: string; runGit?: GitRunner }): Promise<{ branch: string; baseBranch: string; created: boolean }> {
  if (!branch.startsWith(WORKITEM_PREFIX)) throw new BranchToolError(`branch must start with "${WORKITEM_PREFIX}" (got "${branch}")`);
  if (!baseBranch) throw new BranchToolError('baseBranch is required');
  if (await branchExists(branch, workingDir, runGit)) { await runGit(['checkout', branch], workingDir); return { branch, baseBranch, created: false }; }
  await runGit(['checkout', '-b', branch, baseBranch], workingDir);
  return { branch, baseBranch, created: true };
}
```
**Edit:** `src/mastra/pipeline/steps/create-branch-step.ts` `execute`:
```ts
const epicBranch = state.epicBranch;
const workItemBranch =
  state.workItemBranch ?? state.storyBranch ??
  (state.resolvedStoryFile ? branchStrategy.workItemBranch(state.resolvedStoryFile) : null);
if (!workItemBranch) return { ok:false, blockingIssues:[`create-branch: cannot derive work-item branch`] };

let resultBranch: string;
if (branchStrategy.hasParentBranch === false) {           // task — no epic parent
  const r = await ensureStandaloneBranch({ branch: workItemBranch, baseBranch: state.baseBranch ?? 'develop', workingDir });
  resultBranch = r.branch;
} else {                                                   // story — existing epic→story (byte-equivalent)
  if (!epicBranch) return { ok:false, blockingIssues:[`create-branch: missing branch inputs (epicBranch=unset, workItemBranch=${workItemBranch})`] };
  const r = await ensureBranches({ epicBranch, storyBranch: workItemBranch, baseBranch: state.baseBranch ?? 'develop', workingDir });
  resultBranch = r.storyBranch;
}
// signalStartHook + report bootstrap unchanged
await setState({ ...state, storyBranch: resultBranch, workItemBranch: resultBranch, currentStage:'create-branch', reportPath });
return { ok:true, storyBranch: resultBranch };
```
> Keep writing `storyBranch` (output-schema field name + downstream readers) AND `workItemBranch`.
> Output schema field name `storyBranch` is left as-is to avoid rippling the discriminated union /
> downstream chain (byte-equivalence). The story path is unchanged: `hasParentBranch` omitted ⇒ the
> `else` branch ⇒ identical `ensureBranches` call as today.

### Task 7: generalize `create-pr-step` for the no-epic PR target (E2)

**Edit:** `src/mastra/pipeline/steps/create-pr-step.ts` `execute`:
```ts
const headBranch = state.workItemBranch ?? state.storyBranch;
const baseBranch = state.epicBranch ?? state.baseBranch ?? 'develop';   // story → epicBranch; task → develop
if (!headBranch) return { ok:false, blockingIssues:[`create-pr: missing head branch`] };
// … title/body: derive from headBranch; for tasks the `feature/story.*` regex no-ops gracefully
// openPRHook({ head: headBranch, base: baseBranch, … });
```
> For a story, `epicBranch` is set ⇒ `base = epicBranch` (byte-equivalent). For a task, `epicBranch` is
> unset ⇒ `base = develop`. The title regex `^feature\/story\.…` simply won't match a task branch (leaves
> the name intact) — acceptable; 15.4's agent fragments refine task PR titling.

### Task 8: specs

- **New:** `src/mastra/pipelines/develop-task/resolve-task.spec.ts` (strip-types-safe; in-memory
  `ResolveFsOps` fixture mirroring `resolve-story.spec.ts`):
  - `classifyTaskRef` recognizes every form (abs/rel/dir/bare-id/bare/gh-issue/jira-key).
  - `deriveTaskBranch` → `feature/task.{id}.{name}`; null for a non-task basename.
  - AC: a task ref (abs / rel / dir / bare-id `"8"` / gh-issue) resolves to the same file + `taskId` +
    `taskBranch` + `taskDir`.
  - HALT cases: not-found, ambiguous (two task dirs match), terminal status (`✅ Accepted`,
    `✅ Completed`, `Cancelled`, `Ready for Review`), unexpected status.
  - Proceed cases: `📋 Planned`, `Ready for Development`, `🔄 In Progress`, absent status.
  - Emoji-prefixed status normalization (`📋 Planned` → `planned`).
  - `parseTaskRegistry` parses `Next Available Task Number` + ID/title/status rows.
- **New:** `src/mastra/pipelines/develop-task/input-schema.spec.ts` (optional, light) — `developTaskInputSchema`
  parses a `taskRef`-shaped payload and defaults `baseBranch` to `develop`.
- **Edit:** `src/mastra/pipeline/tools/branch.spec.ts` — add `ensureStandaloneBranch` cases (creates from
  base when absent; checks out when present; rejects a non-`feature/` branch) using the injected
  `GitRunner` fake. The 8 existing `ensureBranches` cases stay **unchanged + green**.
- `create-branch-step.ts` / `create-pr-step.ts` import `@mastra/core/workflows` ⇒ **not** strip-types
  unit-testable. Their correctness is verified by `tsc --noEmit` + the existing
  `develop-story-workflow.spec.ts` staying green (story path byte-equivalent). Do **not** add a
  strip-types spec importing those steps. [Source: project memory — test-runner-strip-types-constraints]

### Task 9: verification gate

- `npm test` — new specs pass; full existing suite green (esp. `branch.spec.ts`, `resolve-story.spec.ts`,
  `develop-story-workflow.spec.ts`, `pipeline-state.spec.ts`).
- `npm run typecheck` — clean (the optional field + `hasParentBranch?` + `?? baseBranch` reads compose
  with `createWorkflow` typing; resolve-task-step's output schema composes with the factory spine).
- `git diff` touches only: new `pipelines/develop-task/{resolve-task,resolve-task-step,input-schema,task-branch-strategy}.ts`
  + their specs; additive edits to `pipeline/descriptor/work-item-descriptor.ts`,
  `pipeline/state/work-item-extension.ts`, `pipeline/tools/branch.ts`,
  `pipeline/steps/create-branch-step.ts`, `pipeline/steps/create-pr-step.ts`, `pipeline/tools/branch.spec.ts`.
  `developStoryStateSchema`/`story-descriptor.ts`/`resolve-story.ts`/`index.ts` are **untouched**.
- Record the E2 escalation (field + policy + `ensureStandaloneBranch` + the two generalized steps) as an
  epic.14 finding in the implementation report.

## Key Patterns and References

- **Pure-helper + step-wrapper split** — `resolve-story.ts` (pure, `ResolveFsOps`-injected, strip-types-safe)
  vs `resolve-story-step.ts` (`@mastra/core` `createStep`, real `node:fs`). Mirror exactly. [Source:
  resolve-story.ts:1-19; resolve-story-step.ts:39-63]
- **setState strip rule** — the resolve step declares `developTaskStateSchema` so its writes to
  `taskId`/`resolvedTaskFile`/`taskBranch`/`taskDir`/`workItemBranch` commit. Generic steps declare the
  composed schema and only **read** the full snapshot (so they see `workItemBranch`). [Source:
  story.15.1 Dev Notes §setState-strip; work-item-extension.ts:11-19]
- **HALT-before-side-effect** — `setState({ terminalReason:'halt' })` FIRST (cleanup preserves snapshot,
  D2), then `bail`. [Source: resolve-story-step.ts:84-101]
- **`ensureBranches` invariant** — story branches NEVER from develop (epic→story); `ensureStandaloneBranch`
  is the *inverted* task invariant (task→develop), a sibling not a mutation. [Source: branch.ts:74-118]
- **Byte-equivalence levers** — story descriptor omits `hasParentBranch`; resolveStoryStep keeps writing
  `storyBranch` only; the two generic steps fall back to `storyBranch`/`epicBranch`. [Source:
  story-descriptor.ts:39-41; create-pr-step.ts:54-63]

## Testing Approach

- Runner: `node --experimental-strip-types --test "src/**/*.spec.ts"` (`npm test`). All new resolve/branch
  helpers are zod/`node:path`-only ⇒ fully unit-testable. The two generic `@mastra/core` steps are
  type/regression-verified only.
- Mirror `resolve-story.spec.ts`'s in-memory `ResolveFsOps` fixture (`makeFs({ absPath: contents })`) and
  `ok()`/`halt()` assertion helpers verbatim for `resolve-task.spec.ts`.
- Coverage target: the AC-named cases (found/ambiguous/not-found, terminal/recognized/unexpected status,
  branch derivation, registry-shape parse). No additional threshold specified.
