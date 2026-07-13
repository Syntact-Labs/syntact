---
id: story.15.5.plan
title: "Implementation Plan: Dogfood end-to-end proof (real task run)"
type: plan
story-ref: story.15.5.dogfood-end-to-end-proof.md
---

# Implementation Plan: Dogfood end-to-end proof (real task run)

> Requirements and acceptance criteria: [story.15.5.dogfood-end-to-end-proof.md](story.15.5.dogfood-end-to-end-proof.md)

## Overview

15.5 has two halves and **no `pipeline/` code**: (1) author one **deterministic** resume harness under
`pipelines/develop-task/` that round-trips warm + cold resume of a task snapshot (the durable, model-free
regression artifact); (2) **operationally run** `developTaskWorkflow` against the reserved `task.8`
resolve→commit, then **record** the run as the epic.14 abstraction eval. The harness proves the resume
mechanics in CI; the recorded run proves the model-backed pipeline works on a real task and confirms every
15.1–15.4 escalation resolved with no local fork (NFR7).

## Task-by-Task Implementation Guide

### Task 1: Confirm prerequisites + reserve `task.8`

**No files to modify** — this is a gate.

**Checks (in order):**
1. `grep -n developTaskWorkflow src/mastra/index.ts` → registered additively (15.4 AC5). If absent, **STOP — blocked on 15.4.**
2. Confirm exports exist: `developTaskWorkflow` (`pipelines/develop-task/develop-task-workflow.ts`),
   `resolveTaskStep`/`taskBranchStrategy` (15.2), `taskArtifactNaming` (15.3), `developTaskStateSchema` (15.1),
   `developTaskInputSchema` (15.2).
3. `git branch -a | grep 'task\.8'` → no merged `feature/task.8.*`; `grep 'task.8' docs/tasks/task-registry.md`
   → `📋 Planned`. If started, substitute `task.13` → `task.9` and note it in the report.
4. Dry-run resolution: drive `developTaskWorkflow`'s Phase-0 (or call `resolveTaskStep` directly in a scratch
   harness) against `task.8` → expect `taskId='8'`, task dir, `feature/task.8.per-role-model-config`.

### Task 2: Author `develop-task-resume.harness.ts`

**File to create:**
- `src/mastra/pipelines/develop-task/develop-task-resume.harness.ts`

**Template:** copy the structure of `src/mastra/workflows/develop-story/resume-represent.harness.ts` (lines
32–108 give the imports, the `seedColdOrigin`/`seedWorkingTree` fixtures, the `CRED_*_GIT_TOKEN` env, and the
`tmpRoot`/`cleanup` scaffolding). Adapt:

**Exact changes (relative to the develop-story template):**
```ts
// header: "Run: node --import tsx --test src/mastra/pipelines/develop-task/develop-task-resume.harness.ts"
import { developTaskWorkflow } from './develop-task-workflow';
import { developTaskStateSchema } from './state';                       // 15.1
import { resumeDevelopStoryRun } from '../../pipeline/workspace/resume-run';  // reused (E4)

// Synthetic fixture identity — independent of the live dogfood subject (AC1 may substitute task.13/task.9).
const TASK_ID = 'fixture';
const TASK_BRANCH = `feature/task.${TASK_ID}.resume-harness`;
const CREDENTIALS_REF = 'cred-ref-task-harness';
process.env.CRED_CRED_REF_TASK_HARNESS_GIT_TOKEN = 'glpat-HARNESS-FAKE-do-not-leak';

// seedColdOrigin(): bare file:// origin with `develop` (base) + TASK_BRANCH carrying a committed sentinel
// seedWorkingTree(label): per-run tree on TASK_BRANCH (deleted later to force the cold path)

// snapshotState for a TASK run (note: storyBranch UNSET — proves workItemBranch ?? storyBranch, E4):
const snapshotState = {
  workingDir, workItemBranch: TASK_BRANCH, repoUrl: coldOriginUrl,
  baseBranch: 'develop', repoHost: 'github', credentialsRef: CREDENTIALS_REF,
  taskId: TASK_ID, resolvedTaskFile: 'docs/tasks/task.fixture.resume-harness/task.fixture.resume-harness.md',
  // …remaining required WorkItemPipelineState fields per developTaskStateSchema
};
```

**Two assertions blocks:**
- **WARM** (tree intact): `await resumeDevelopStoryRun({ workflow: developTaskWorkflow, runId, snapshotState, outputOptions:{includeState:true} })`
  → assert re-attach (no re-clone; the working tree is reused), and `state.taskId/workItemBranch/resolvedTaskFile` survive.
- **COLD** (`rmSync(workingDir, {recursive:true,force:true})` first): resume again → `reMaterialize` re-clones from
  the `file://` origin; assert the sentinel is restored (FR12a), `workItemBranch === TASK_BRANCH`, and the fake
  token is **absent** from the serialized snapshot/state (NFR8 — `assert(!JSON.stringify(state).includes('glpat'))`).

**Note:** mirror `resume-run.ts` `ResumeDevelopStoryRunOptions` (lines 59–74) for the exact option shape; the
harness creates its own `Mastra` + `LibSQLStore` + `RequestContext` exactly like `resume-represent.harness.ts:37-50`.

### Task 3: Drive the dogfood run (`task.8`, resolve→commit)

**No files authored by hand** — `developTaskWorkflow` writes `task.8`'s artifacts + source.

**Steps:**
1. `mastra dev` from `src/mastra/public/` (project memory — storage paths); confirm both `develop-story-workflow`
   and `develop-task-workflow` register.
2. Invoke `developTaskWorkflow` with the `task.8` ref (input per `developTaskInputSchema`). Let it run the full
   spine; honour suspends/approvals exactly as develop-story (the gates are shared).
3. If a stage cannot proceed without a `pipeline/` edit → **STOP**, capture the gap, record as an epic.14 finding;
   do not patch (NFR7).

### Task 4: Verify artifacts, branch, PR, issue

**Verification only:**
- `ls docs/tasks/task.8.per-role-model-config/` → `task.8.review.*`, `task.8.gate.*`, `task.8.qa.*`,
  `task.8.implementation.*`, DoD/sprint-review; `task.8.bug.*` only if QA raised one.
- `gh pr view <n>` → base = `develop`, head = `feature/task.8.per-role-model-config`.
- `gh issue view <n>` → standalone (no parent-epic sub-issue), board + Priority + milestone "Technical Tasks (standalone)".
- gate/bug artifacts idempotent / single-owned (ADR 0001 inv 4).

### Task 5: Record the dogfood eval

**File to create:**
- `docs/prd/.../stories/story.15.5.dogfood-end-to-end-proof/story.15.5.implementation.1.dogfood-end-to-end-proof.md`

**Content:** task run + outcome, artifact list, branch/PR/issue links, `MAX_ITER`/`MAX_QA_CYCLES` counts, and the
**epic.14 findings section** — each surfaced `WorkItemDescriptor`/factory gap, or an explicit "zero gaps; E1–E4 +
FR8 + FR9(b) resolved cleanly, no local `pipeline/` patch". Cross-link findings into
`docs/development/pipeline-review-remediation-plan.md` if any.

### Task 6: Suite + typecheck + build gate

```bash
npm test                 # full .spec.ts suite green UNCHANGED (regression oracle)
node --import tsx --test src/mastra/pipelines/develop-task/develop-task-resume.harness.ts   # new harness green
npm run typecheck        # clean
mastra build             # green
git diff --stat          # only new pipeline source = the harness; no pipeline/ behaviour change (NFR7)
```

### Task 7: Status reconciliation

- `task.8` registry status moves per its own run lifecycle (the dogfood develops it).
- epic.15 Stories Overview + Completion Tracking → 15.5 once accepted.
- Re-verify all status against **live frontmatter** at implementation time (registry tables decay — project memory).

## Key Patterns and References

- **Harness fixture pattern:** `src/mastra/workflows/develop-story/resume-represent.harness.ts:52-108`
  (bare `file://` origin + working tree + `CRED_*_GIT_TOKEN`); `src/mastra/pipeline/workspace/resume-run.harness.ts`
  (warm round-trip + <2s re-attach NFR3).
- **Reused resume entrypoint:** `src/mastra/pipeline/workspace/resume-run.ts:59-145` (`ResumeDevelopStoryRunOptions`
  + warm/cold branching) — generalized to `workItemBranch ?? storyBranch` by 15.4 (E4).
- **No full-pipeline spec discipline:** `src/mastra/pipelines/develop-story/develop-story-workflow.spec.ts`
  (tests schema + pure helpers, never the model-backed workflow) — 15.5's harness follows the same rule.
- **Runner:** `node --import tsx --test …` for harnesses (project memory — `npm run harness` is broken repo-wide).

## Testing Approach

- **Automated (CI):** the new `develop-task-resume.harness.ts` (warm + cold) + the unchanged full `.spec.ts` suite.
  No new `.spec.ts` is required — 15.1–15.4 own the unit coverage; 15.5's automated proof is the resume harness.
- **Manual / operational:** the dogfood run (Task 3) observed end-to-end; its artifacts + PR + issue verified
  (Task 4) and recorded (Task 5). This is the model-backed half — recorded, not asserted in CI (non-deterministic).
- **NFR8 spot-check inside the harness:** assert the fake git token never appears in the serialized snapshot/state.
- **The decisive eval:** the run completing resolve→commit with **zero `pipeline/` edits** is the proof the epic.14
  abstraction holds for a second consumer. A non-empty findings list is a *successful* eval too — it found a real
  contract gap to escalate.
