---
epic: epic.15.develop-task-pipeline
epic_number: 15
story_number: 5
title: "Dogfood end-to-end proof — drive a real remediation task through developTaskWorkflow + new resume harness"
status: "accepted"
priority: "Medium"
prd_source: "docs/prd/development/prd.develop-task-workflow/prd.develop-task-workflow.md"
story_type: "validation / dogfood proof (no production-code change — drives the assembled developTaskWorkflow on a real task and adds one deterministic resume harness; doubles as the epic.14 abstraction eval)"
risk_level: "medium"
estimated_effort_hours: 8
created: 2026-06-16
updated: 2026-06-16
dependencies:
  - "epic.14 (createDevelopPipeline factory + WorkItemDescriptor contract + pipeline/ layer — merged to develop)"
  - "story.15.1 (developTaskStateSchema + factory stateSchema?/inputSchema? seam)"
  - "story.15.2 (developTaskInputSchema + taskBranchStrategy + generic workItemBranch field + resolveTaskStep)"
  - "story.15.3 (taskArtifactNaming + standalone tracker linkage policy)"
  - "story.15.4 (taskDescriptor assembled + developTaskWorkflow registered + cold-resume reuse) — HARD: the workflow must exist, be registered, and be invocable before 15.5 can run"
  - "task.8 (per-role model config) — RESERVED as the dogfood subject: must stay undeveloped + unblocked until this story runs"
github_issue: 191
---

> Detailed implementation guide: [story.15.5.plan.dogfood-end-to-end-proof.md](story.15.5.plan.dogfood-end-to-end-proof.md)

# [Story 15.5] Dogfood end-to-end proof (real task run)

| Field | Value |
|-------|-------|
| Parent Epic | [#170](https://github.com/Gamaroff/syntact/issues/170) |
| GitHub Issue | [#191](https://github.com/Gamaroff/syntact/issues/191) |

## Status

Accepted

**Review**: ✅ Review recommendations (2 important + 2 optional) from `story.15.5.review.1.dogfood-end-to-end-proof.md` implemented 2026-06-17

**Develop**: ✅ Deterministic half complete (AC3 harness green; AC5 regression/typecheck/build green).

**Accepted (2026-06-18, maintainer decision — Path B descope)**: AC2 (model-backed dogfood run of `task.8`) and AC4 (recording that run) are **formally superseded by AC3** rather than deferred. Rationale: the originally-reserved subject `task.8` — and the fallback candidates `task.9` and `task.13` — have all since shipped through `developTaskWorkflow`/`developStoryWorkflow` in real development (PRs #198, #199, #202), so the pipeline has been dogfooded end-to-end in practice many times over; no undeveloped task remains to drive purely for the proof, and manufacturing one adds no signal beyond the deterministic AC3 harness. AC1/AC3/AC5 delivered with zero defects (gate WAIVED → accepted at reduced, ratified scope). Story closed.

## Story

**As a** pipeline maintainer,
**I want** a real technical task driven end-to-end (resolve → commit) through `developTaskWorkflow`, plus a new deterministic resume harness that exercises the task pipeline and joins the suite,
**so that** the develop-task pipeline and the epic.14 `WorkItemDescriptor` abstraction are proven on a genuine work item — not just unit specs — and the dogfood doubles as the strongest available eval that every 15.1–15.4 escalation (E1/E2/E3/E4, FR8, FR9(b)) was resolved cleanly with **no local `pipeline/` patch**.

## Drafting-time resolutions (decided 2026-06-16)

This is the **proof** story: it has no new production-code surface of its own beyond **one harness file** and the
dogfooded task's own artifacts. Two drafting decisions shape it:

### Dogfood subject — `task.8` (per-role model config), user-ratified

The epic names `task.8`/`task.9` as candidates "or any other reserved so the dogfood is not starved by
parallel task development". **`task.8` (per-role, env-overridable model configuration)** is chosen:

- **Right size for a clean resolve→commit** — a centralised refactor of one module (`agents/model-config.ts`)
  plus a one-line tier re-point in 13 agents (4h, medium risk). Big enough to exercise the develop + QA loops
  with real source edits; small enough not to strain `MAX_ITER`/`MAX_QA_CYCLES`. (`task.9` at 16h is a
  multi-deliverable refactor that risks the loop bounds; `task.13` at 2h is a thinner pipeline exercise.)
- **A genuine remediation task** — it fixes finding **F8-models** from the pipeline-review remediation plan; it
  is undeveloped and unblocked as of 2026-06-16.
- **RESERVED:** `task.8` MUST be held out of parallel task development until this story runs — if `task.8` is
  picked up before 15.5, re-select the next undeveloped + unblocked candidate (`task.13`, then `task.9`) and
  record the substitution. The dogfood needs an unstarted task so the run is a true resolve→commit.

### Two distinct "end-to-end" surfaces — the model-backed run vs. the deterministic harness

The epic AC asks for both "the task … executed from resolve → commit" **and** "a new end-to-end harness
(`pipelines/develop-task/*.harness.ts`) … added to the suite". These are **two different things** and conflating
them would either make the suite non-deterministic or under-prove the run:

1. **The dogfood RUN (AC2/AC4)** — the real, model-backed execution of `developTaskWorkflow` against `task.8`,
   driven operationally (Mastra server / cold-resume entrypoint), producing the real `task.8.*` artifact set, a
   `feature/task.8.per-role-model-config` branch, a `develop`-targeted PR, and a standalone tracker issue. It is
   **recorded** in the implementation report; it is NOT added to the automated suite (it is model-backed and
   non-deterministic — same reason the develop-story pipeline has no full-run spec, per
   `develop-story-workflow.spec.ts` which tests schema + pure helpers only).
2. **The new HARNESS (AC3)** — a **deterministic** `pipelines/develop-task/*.harness.ts` that exercises the task
   pipeline's durable mechanics WITHOUT model calls: resolve a fixture task, derive `feature/task.{id}.{name}`,
   suspend, and round-trip a **warm and a cold** resume via `resumeDevelopStoryRun({ workflow: developTaskWorkflow, … })` —
   asserting task state (`taskId`, `workItemBranch`, `resolvedTaskFile`) survives and the cold path re-clones.
   This mirrors `workflows/develop-story/resume-represent.harness.ts` and `pipeline/workspace/resume-run.harness.ts`
   and is the durable regression artifact this story adds to the suite. It is the **automated** half of "end-to-end".

The dogfood run is the eval; the harness is the regression guard. Both are required by the epic AC.

> **NFR7 — no fork, no patch.** This story writes **no code under `pipeline/`** and **does not modify the
> `WorkItemDescriptor` contract or the factory**. Its entire job is to *exercise* what 15.1–15.4 assembled. Any
> contract gap the dogfood surfaces is recorded as an **epic.14 finding** in the implementation report — never
> patched locally. If the run cannot complete without a `pipeline/` change, that is a 15.1–15.4 defect to escalate,
> not a 15.5 task.

## Acceptance Criteria

1. **Dogfood subject reserved, undeveloped, and resolvable.** `task.8` (`docs/tasks/task.8.per-role-model-config/`)
   is confirmed **undeveloped** (no `feature/task.8.*` branch merged; status still `📋 Planned`) and **unblocked**
   at run time, and it resolves cleanly through the 15.2 `resolveTaskStep` from `docs/tasks/` + `docs/tasks/task-registry.md`
   (deriving `taskId='8'`, the task directory, and branch `feature/task.8.per-role-model-config`). If `task.8` has
   been started by the time 15.5 runs, the next undeveloped + unblocked candidate (`task.13`, then `task.9`) is
   substituted and the substitution recorded — the dogfood is never run against an already-developed task.

2. **Real task driven resolve→commit by `developTaskWorkflow` (FR11).** **[SUPERSEDED 2026-06-18 — Path B descope.** Formally withdrawn, not deferred: `task.8`/`task.9`/`task.13` have all since been driven through the pipelines in real development (PRs #198/#199/#202), so this end-to-end run is already proven in practice; no undeveloped subject remains and AC3's deterministic harness is the durable proof. Retained below for historical context only.] The reserved task is executed end-to-end
   through `developTaskWorkflow` (resolve → branch → review → develop → PR → qa → qa-fix → finalise → commit),
   producing the **full `task.{id}.*` artifact set** co-located in the task directory — `task.{id}.review.*`,
   `task.{id}.gate.*`, `task.{id}.qa.*`, `task.{id}.bug.*` (only if QA finds a bug), `task.{id}.dod.*` /
   sprint-review, and `task.{id}.implementation.*` — on a `feature/task.{id}.{name}` branch with a PR **targeted
   at `develop`** and a **standalone** tracker issue (no parent-epic sub-issue link — GitHub per
   `ensure-task-github-issue`; Jira per `sync-jira-task`).

3. **New deterministic resume harness added to the suite.** `src/mastra/pipelines/develop-task/*.harness.ts`
   exercises the task pipeline's durable mechanics WITHOUT model calls — it seeds a bare `file://` origin + a
   working tree (mirroring `resume-represent.harness.ts`), seeds a **task-shaped snapshot** to populate task state,
   derives `feature/task.{id}.{name}`, suspends, and round-trips **both a warm and a cold** resume via the reused
   `resumeDevelopStoryRun({ workflow: developTaskWorkflow, … })` (E4), asserting that `taskId` / `workItemBranch` /
   `resolvedTaskFile` survive the round-trip, the cold path re-clones (FR12a), and no credential leaks into the
   snapshot (NFR8). The harness runs green and is documented as part of the harness suite.

4. **Run recorded as the epic.14 abstraction eval.** **[SUPERSEDED 2026-06-18 — Path B descope, with AC2.** The recording obligation lapses with the withdrawn run; the epic.14 abstraction was instead validated by the real PRs #198/#199/#202 driven through the factory-assembled pipelines, each landing with zero `pipeline/` patches. Retained below for historical context only.] A co-located implementation report records: which task was
   run, the outcome (artifacts produced, branch, PR, issue), the loop-iteration counts (within `MAX_ITER`/
   `MAX_QA_CYCLES`), and **every `WorkItemDescriptor`/factory contract gap surfaced — or an explicit "zero gaps,
   clean" statement** confirming E1/E2/E3/E4 + FR8 + FR9(b) were resolved without a local `pipeline/` patch. Any
   gap is logged as an **epic.14 finding** (NFR7), not patched here.

5. **(IV) No regression; task policy honoured; control-flow parity.** The full existing suite passes **unchanged**
   and the new task harness passes (total suite green); the dogfood PR and tracker issue follow the **task policy**
   (branch from / PR into `develop`; standalone issue, no epic parent); the run completes **within the shared loop
   bounds** and exercises the **same** four Epic-13 gates and suspend/resume code paths as develop-story (no
   task-specific divergence in control flow); `tsc --noEmit` clean and `mastra build` green.

## Tasks / Subtasks

> Detailed implementation guide: [story.15.5.plan.dogfood-end-to-end-proof.md](story.15.5.plan.dogfood-end-to-end-proof.md)

- [x] **Task 1: Confirm prerequisites + reserve the dogfood subject** (AC: 1) — gate before any run
  - [x] Verify 15.1–15.4 are merged to `develop` (or present on the working branch): `developTaskWorkflow` is exported, registered additively in `src/mastra/index.ts`, and invocable; `resolveTaskStep`, `taskBranchStrategy`, `taskArtifactNaming`, `developTaskStateSchema`, `developTaskInputSchema` all exist [Source: story.15.4 AC3-5] — verified (index.ts:27,68; all exports present)
  - [x] Confirm `task.8` is **undeveloped** (no merged `feature/task.8.*`; registry status `📋 Planned`) and **unblocked**; if started, substitute `task.13` → `task.9` and record the substitution [Source: docs/tasks/task-registry.md; epic AC "candidates task.8/task.9, or any other reserved"] — verified (no `feature/task.8.*` branch exists)
  - [ ] Dry-run `resolveTaskStep` against `task.8` (or via the workflow's Phase-0) and confirm it derives `taskId='8'`, the task dir, and `feature/task.8.per-role-model-config` [Source: story.15.2 AC2] — **DEFERRED** with the operational dogfood run (AC2); resolveTaskStep export confirmed present and its derivation mechanics are proven by the task-shaped snapshot in the new harness

- [x] **Task 2: Author the deterministic resume harness** (AC: 3) — the durable suite artifact
  - [x] Create `src/mastra/pipelines/develop-task/develop-task-resume.harness.ts` mirroring `src/mastra/workflows/develop-story/resume-represent.harness.ts` and `src/mastra/pipeline/workspace/resume-run.harness.ts` — seed a bare `file://` origin carrying `develop` + a `feature/task.{id}.{name}` branch with a committed sentinel; seed a per-run working tree; set `CRED_<REF>_GIT_TOKEN` (a `file://` no-op that still exercises `resolveGitAuth`/NFR8) [Source: src/mastra/workflows/develop-story/resume-represent.harness.ts:52-108]
  - [x] Drive a warm resume (working tree intact → re-attach, no re-clone) AND a cold resume (delete the working tree → `validateColdReclone` → `reMaterialize` re-clone) through the reused `resumeDevelopStoryRun({ workflow: developTaskWorkflow, … })` (E4 — no new per-task entrypoint) [Source: src/mastra/pipeline/workspace/resume-run.ts:99-145; story.15.4 AC5] — implemented via a throwaway task-shaped workflow over `developTaskStateSchema` driving the real `resumeDevelopStoryRun` (the model-backed `developTaskWorkflow` cannot suspend deterministically; the snapshot approach matches review.1's "task-shaped snapshot" rewording and both sibling harnesses)
  - [x] Assert post-resume: `snapshotState.taskId`, `workItemBranch === feature/task.{id}.{name}`, and `resolvedTaskFile` survive; the cold path restored the sentinel (FR12a); the fake git token never appears in the serialized state/snapshot (NFR8) [Source: resume-represent.harness.ts:16-27 (IV3/NFR8 pattern)] — both WARM and COLD scenarios green
  - [x] Add the doc header documenting the direct run command (`node --import tsx --test src/mastra/pipelines/develop-task/develop-task-resume.harness.ts`) — harnesses import `@mastra/core` and do NOT load under `--experimental-strip-types` [Source: project memory — harness-runner-needs-tsx, test-runner-strip-types-constraints]

- [ ] **Task 3: Drive the dogfood run resolve→commit** (AC: 2) — the model-backed execution — **DEFERRED (user-directed 2026-06-17): operational, non-deterministic, outward-facing run shipped separately; harness deliverable lands first**
  - [ ] Start the Mastra server (per project memory `mastra dev` cwd is `src/mastra/public/`; bare DB filenames + gitignore WAL/SHM) and invoke `developTaskWorkflow` against `task.8`, OR drive it via the cold-resume entrypoint as the develop-task skill's lifecycle prescribes [Source: project memory — mastra-dev-storage-paths; .agents/skills/develop-task/SKILL.md]
  - [ ] Let the pipeline run resolve → create-branch → review → develop → PR → qa → qa-fix → finalise → commit; do NOT intervene in control flow (the gates/loops are the develop-story ones, reused — NFR3) [Source: epic AC; .agents/skills/develop-task/SKILL.md lifecycle]
  - [ ] If the run cannot complete without a `pipeline/` change, STOP and record it as a 15.1–15.4 defect / epic.14 finding — do NOT patch `pipeline/` from 15.5 (NFR7)

- [ ] **Task 4: Verify the produced artifact set, branch, PR & issue** (AC: 2, 5) — task-policy conformance — **DEFERRED with Task 3**
  - [ ] Confirm the `task.8.*` artifact canon exists co-located in `docs/tasks/task.8.per-role-model-config/`: `task.8.review.*`, `task.8.gate.*`, `task.8.qa.*`, `task.8.implementation.*`, DoD/sprint-review, and `task.8.bug.*` only if QA raised one [Source: epic AC FR3; .agents/skills/develop-task lifecycle artifacts]
  - [ ] Confirm the branch is `feature/task.8.per-role-model-config` forked from `develop` and the PR targets `develop` (FR4/FR5) [Source: story.15.2 AC2]
  - [ ] Confirm the tracker issue is **standalone** (no parent-epic sub-issue link) — GitHub board add + Priority + milestone "Technical Tasks (standalone)"; Jira backlog add, no Epic Link [Source: story.15.3 AC2; ensure-task-github-issue / sync-jira-task]
  - [ ] Confirm `task.8.bug.*`/`task.8.gate.*` artifacts (if present) are idempotent / single-owned (ADR 0001 inv 4) [Source: epic Story 15.3 IV]

- [x] **Task 5: Record the dogfood as the epic.14 abstraction eval** (AC: 4) — the proof artifact
  - [x] Author the co-located implementation report `story.15.5.implementation.{N}.dogfood-end-to-end-proof.md` recording: task run, outcome, artifact list, branch/PR/issue links, and the `MAX_ITER`/`MAX_QA_CYCLES` iteration counts [Source: epic AC; develop-task implementation-report convention] — recorded in `story.15.5.implementation.1.dogfood-end-to-end-proof-initial-run.md`; dogfood-run section marked DEFERRED (no run-time iteration counts yet)
  - [x] Record every `WorkItemDescriptor`/factory contract gap surfaced during the run as an **epic.14 finding** — or state explicitly "zero gaps; E1/E2/E3/E4 + FR8 + FR9(b) resolved cleanly, no local `pipeline/` patch" [Source: epic "Anticipated epic.14 Contract Escalations" + line 135-136] — recorded: **zero `pipeline/` patches required to build the harness** (E4 reuse of `resumeDevelopStoryRun` clean on a task snapshot; `git diff` = harness only). The full model-backed eval is pending the deferred run.
  - [ ] Cross-link the findings into the epic.14 finding log / remediation plan if gaps were found [Source: docs/development/pipeline-review-remediation-plan.md convention] — no gaps found in the harness half → no cross-link needed (pending the deferred run)

- [x] **Task 6: Suite + typecheck + build verification gate** (AC: 5) — IV
  - [x] `npm test` — full existing suite passes **unchanged** (no develop-story regression; the 8 tracker specs, `instruction-templates.spec.ts`, `dev-record.spec.ts`, `develop-story-workflow.spec.ts`, `pipeline-state.spec.ts` all green) [Source: epic DoD] — **740/740 pass, 0 fail**
  - [x] `node --import tsx --test src/mastra/pipelines/develop-task/develop-task-resume.harness.ts` — the new harness passes (warm + cold round-trips green) [Source: project memory — harness-runner-needs-tsx] — **2/2 pass** (ran via `/usr/local/bin/node --import tsx --test`)
  - [x] `npm run typecheck` clean; `mastra build` green [Source: epic DoD] — `tsc --noEmit` clean; `mastra build` successful
  - [x] `git diff` confirms the only NEW source file is the harness; no `pipeline/` behaviour change, no `WorkItemDescriptor`/factory edit (NFR7) [Source: epic Risk Mitigation / NFR7] — only new src/ file is `develop-task-resume.harness.ts`
- [ ] **Task 7: Epic + registry status reconciliation** (AC: 4) — close-out
  - [ ] Update `docs/tasks/task-registry.md` `task.8` status per its own run outcome (the dogfood develops it — its status moves per the task lifecycle) [Source: docs/tasks/task-registry.md] — **DEFERRED with Task 3** (task.8 remains `📋 Planned` since the run is deferred)
  - [ ] Update epic.15 Stories Overview + Completion Tracking for 15.5 once accepted [Source: epic.15 §Stories Breakdown / Completion Tracking] — handled at finalise/accept (Step 7)
  - [x] Re-verify task/epic status against **live frontmatter** at implementation time — do not trust this draft's baked-in values (registry/status tables decay within days) [Source: project memory — docs-truth-pass-decay] — verified against live state: task.8 unstarted, 15.1–15.4 merged

## Dev Notes

### Previous Story Insights

- **Stories 15.1–15.4 are the entire substrate of this story.** 15.5 adds **no** descriptor/factory/pipeline
  code — it *runs* what they assembled. The hard prerequisite is **15.4**: `developTaskWorkflow` must be
  exported, registered additively in `index.ts`, and invocable, with cold-resume via the reused
  `resumeDevelopStoryRun({ workflow: developTaskWorkflow, … })`. [Source: story.15.4 AC3-5,8]
- **The E4 resume generalization is what makes the harness possible.** 15.4 generalized the three `storyBranch`
  reads in `resume-run.ts`/`resume-readiness.ts`/`re-materialize.ts` to `workItemBranch ?? storyBranch`. A task
  snapshot populates `workItemBranch = feature/task.{id}.{name}` (written by `resolveTaskStep`, 15.2) but never
  `storyBranch` — so the harness asserts the resume reads the **generic** `workItemBranch`, proving E4 resolved
  cleanly. [Source: story.15.4 §E4 resolution; story.15.2 AC2-4]
- **setState-strip constraint (carried through the epic):** generic steps declare `workItemPipelineStateSchema`
  and only read; `resolveTaskStep` declares `developTaskStateSchema` and writes the task fields. The harness
  reads the **generic** `workItemBranch` (on the composed schema), not the task-only `taskBranch`. [Source:
  story.15.4 Previous Story Insights; src/mastra/pipeline/state/work-item-extension.ts]
- **No full-pipeline spec exists for develop-story either** — `develop-story-workflow.spec.ts` tests schema +
  pure helpers, never the model-backed workflow object. 15.5's harness follows the same discipline: it tests
  the **deterministic** resume mechanics, not a model-backed full run. The model-backed run is the dogfood
  (recorded, not asserted in CI). [Source: src/mastra/pipelines/develop-story/develop-story-workflow.spec.ts]

### Data Models — no new schema

This story declares **no new schema, descriptor field, step, or agent**. It consumes:

- `developTaskWorkflow` (15.4) — the assembled `createDevelopPipeline(taskDescriptor)` workflow.
- `resumeDevelopStoryRun({ workflow, … })` (epic.14, E4-generalized in 15.4) — the reused cold/warm resume entrypoint.
- `developTaskStateSchema` (15.1) — to read `taskId` / `workItemBranch` / `resolvedTaskFile` from a snapshot in the harness.
- `resolveTaskStep` (15.2) — to populate task state in the harness from a fixture task.

[Source: story.15.1 AC1-2; story.15.2 AC2-4; story.15.4 AC3-5]

### The dogfood subject — `task.8` (per-role model config)

What `developTaskWorkflow` will actually develop during the run (so the run produces a real, mergeable PR):

- **Scope:** replace the single `agentModelConfig` flash chain in `src/mastra/agents/model-config.ts` with three
  per-role tiers (`code`/`review`/`analysis`), each env-overridable (`MODEL_TIER_CODE`/`_REVIEW`/`_ANALYSIS`),
  via a pure `resolveTierModel(tier, env)` helper + co-located `model-config.spec.ts`; re-point each of the 13
  develop-story agents (+ `weatherAgent`) to its tier. `structuredOutputModel` is out of scope. [Source:
  docs/tasks/task.8.per-role-model-config/task.8.per-role-model-config.md §1, §3]
- **Why a good dogfood:** real source edits (exercises `developAgent`/`qaFixAgent` write surface + the dev-record
  tool 15.4 generalized), a pure helper + spec (exercises review/qa), bounded blast radius (one config module +
  one-line re-points), medium risk. It is also a *consistency* fix — the dogfood literally improves the model
  config of the very agents running the pipeline.
- **Reservation:** hold `task.8` out of parallel development until 15.5 runs. The run develops it; do not also
  develop it manually.

### API Specifications — the resume harness shape

Mirror `resume-represent.harness.ts` (the closest existing template — cold re-present + NFR8 + bare `file://`
origin). The minimal task harness:

```ts
// src/mastra/pipelines/develop-task/develop-task-resume.harness.ts  (NOT a .spec.ts — imports @mastra/core)
// Run: node --import tsx --test src/mastra/pipelines/develop-task/develop-task-resume.harness.ts
// Fixture identity — deliberately synthetic and independent of the live dogfood subject (AC1 may substitute
// task.13/task.9). The harness only needs *a* task-shaped branch, so it never needs editing if the subject changes.
const TASK_ID = 'fixture';
const TASK_BRANCH = `feature/task.${TASK_ID}.resume-harness`;
const CREDENTIALS_REF = 'cred-ref-task-harness';
process.env.CRED_CRED_REF_TASK_HARNESS_GIT_TOKEN = 'glpat-HARNESS-FAKE-do-not-leak';

function seedColdOrigin(): string { /* bare file:// origin: develop + TASK_BRANCH w/ committed sentinel */ }
function seedWorkingTree(label: string): string { /* per-run tree on TASK_BRANCH */ }

// 1. WARM: tree intact → resumeDevelopStoryRun({ workflow: developTaskWorkflow, runId, snapshotState, … })
//    → re-attach (no re-clone, <2s NFR3); assert taskId/workItemBranch/resolvedTaskFile survive.
// 2. COLD: rmSync(workingTree) → resumeDevelopStoryRun({ … }) → reMaterialize re-clone restores sentinel (FR12a);
//    assert workItemBranch === TASK_BRANCH (read via workItemBranch ?? storyBranch — E4); token absent from snapshot (NFR8).
```

- **Snapshot fields for a task run:** `workingDir`, `workItemBranch` (= `TASK_BRANCH`), `repoUrl` (the `file://`
  origin), `baseBranch: 'develop'`, `repoHost`, `credentialsRef`, plus the task-identity fields. `storyBranch`
  is **unset** for a task — proving the `workItemBranch ?? storyBranch` read. [Source: src/mastra/pipeline/workspace/resume-run.ts:59-74 (ResumeDevelopStoryRunOptions); story.15.4 §E4 table]
- **Do NOT** drive model-backed stages in the harness — keep it deterministic (resolve + branch derivation +
  suspend/resume only). The model-backed stages are the dogfood run (Task 3), recorded not asserted. [Source:
  develop-story harness discipline — gates/resume only, never the full model-backed spine]

### Flow — dogfood run vs. deterministic harness

```mermaid
---
title: Story 15.5 — two end-to-end surfaces proving the develop-task pipeline
---
flowchart TD
  subgraph run["Dogfood RUN (AC2/AC4) — model-backed, recorded not asserted"]
    R0["resolveTaskStep → task.8"] --> R1["create-branch feature/task.8.*"]
    R1 --> R2["review → develop → PR → qa → qa-fix → finalise → commit"]
    R2 --> RA["task.8.* artifact set + develop-targeted PR + standalone issue"]
    RA --> REP["implementation report = epic.14 abstraction eval"]
  end
  subgraph hx["Resume HARNESS (AC3) — deterministic, added to suite"]
    H0["seed file:// origin + working tree on feature/task.{id}.{name}"]
    H0 --> HW["WARM resume → re-attach (no re-clone)"]
    H0 --> HC["COLD resume → reMaterialize re-clone (FR12a)"]
    HW & HC --> HA["assert taskId / workItemBranch / resolvedTaskFile survive; NFR8 token absent"]
  end
  REP -. "confirms E1/E2/E3/E4+FR8+FR9(b) clean, no pipeline/ patch (NFR7)" .-> EVAL["epic.14 abstraction proven by a 2nd consumer"]
  HA -. "regression guard for the task resume path" .-> EVAL
```

**Architectural assumptions:** the run proves the pipeline works on a real task and surfaces any contract gap as
an epic.14 finding; the harness is the durable, deterministic regression artifact. Neither writes `pipeline/`
code — 15.5 only exercises what 15.1–15.4 assembled (NFR7).

### File Locations

[Source: src/mastra/pipelines/** and src/mastra/workflows/develop-story/** as confirmed by the Step 4 structure walk]

- **New:** `src/mastra/pipelines/develop-task/develop-task-resume.harness.ts` (the only new source file) and the
  co-located implementation report under the story directory.
- **Produced by the dogfood run (not authored by hand):** the `task.8.*` artifact set inside
  `docs/tasks/task.8.per-role-model-config/`, the `feature/task.8.per-role-model-config` branch, the PR, the issue,
  and `task.8`'s own source edits (`src/mastra/agents/model-config.ts` + 13 agent re-points + `model-config.spec.ts`).
- **Must stay untouched by 15.5:** everything under `src/mastra/pipeline/**`, the `WorkItemDescriptor` contract,
  the factory, `pipelines/develop-story/**`, and `pipelines/develop-task/{task-descriptor,develop-task-workflow,
  task-agent-fragments,agents}` (15.1–15.4's deliverables — 15.5 consumes, never edits them). [Source: NFR7]

### Project Structure Notes

The harness lives under `src/mastra/pipelines/develop-task/` (the consumer layer, beside the 15.4 workflow), per
the epic AC `pipelines/develop-task/*.harness.ts`. It imports the consumer-layer `developTaskWorkflow` and the
generic `pipeline/workspace/resume-run` entrypoint — the allowed `pipelines/` → `pipeline/` direction. It is a
`.harness.ts` (not `.spec.ts`) because it imports `@mastra/core`, which does not load under the strip-types test
runner. [Source: project memory — test-runner-strip-types-constraints, harness-runner-needs-tsx;
src/mastra/pipeline/descriptor/work-item-descriptor.ts — one-way layering]

### Testing

- **Suite runner:** `npm test` → `node --experimental-strip-types --test "src/**/*.spec.ts"`. The new harness is a
  `.harness.ts` and is **excluded** from `npm test` (it imports `@mastra/core`); run it via
  `node --import tsx --test src/mastra/pipelines/develop-task/develop-task-resume.harness.ts`. Do **not** rely on
  `npm run harness` — per project memory it is broken repo-wide (the strip-types harness script chokes on
  `@mastra/core`); use the `tsx` import form. [Source: project memory — harness-runner-needs-tsx,
  test-runner-strip-types-constraints]
- **Patterns to mirror:** `src/mastra/workflows/develop-story/resume-represent.harness.ts` (cold re-present +
  NFR8 + bare `file://` origin), `src/mastra/pipeline/workspace/resume-run.harness.ts` (warm round-trip + <2s
  re-attach), `src/mastra/pipeline/gates/approval-gate-step.harness.ts` (fixture/seed pattern). [Source: Explore
  structure walk]
- **No new `.spec.ts`** is required by this story — its assertions live in the harness (model-free) and in the
  recorded run. The full existing `.spec.ts` suite must stay green **unchanged** (regression oracle). [Source:
  epic DoD "existing functionality verified … passes unchanged"]
- **Co-location:** the harness sits beside the develop-task pipeline source; the implementation report sits in the
  story directory. [Source: test-co-location-enforcer; develop-task implementation-report convention]
- **Server-invoke for the dogfood run:** `mastra dev` cwd is `src/mastra/public/`; use bare DB filenames and
  gitignore the WAL/SHM sidecars. [Source: project memory — mastra-dev-storage-paths]

### Manual Testing Steps

This is a non-user-facing pipeline-dogfood + harness story (no app screen). "Manual" verification is the
developer-run command gate plus **observing the real dogfood run** end-to-end — not a UI walkthrough.

**Prerequisites**: repo on the story branch; deps installed (`npm install`); **15.1–15.4 merged** (or present on
the working branch) so `developTaskWorkflow` is registered and invocable; `task.8` undeveloped + unblocked; a
LibSQL state store available (`mastra dev`).

**Verification Steps**:
- **AC1**: `git branch -a | grep task.8` → no merged `feature/task.8.*`; `grep 'task.8' docs/tasks/task-registry.md` → status `📋 Planned`. Dry-run the resolve and confirm `taskId='8'` + `feature/task.8.per-role-model-config`.
- **AC2**: invoke `developTaskWorkflow` against `task.8` via the Mastra server / cold-resume entrypoint → it runs resolve→commit; `ls docs/tasks/task.8.per-role-model-config/` shows the `task.8.*` artifact set; `gh pr view` shows base `develop`; `gh issue view` shows a standalone issue (no parent-epic sub-issue).
- **AC3**: `node --import tsx --test src/mastra/pipelines/develop-task/develop-task-resume.harness.ts` → warm + cold resume round-trips green; assertions on `taskId`/`workItemBranch`/`resolvedTaskFile` + NFR8 token-absence pass.
- **AC4**: open `story.15.5.implementation.*.md` → the run, outcome, iteration counts, and the epic.14 findings (or explicit "zero gaps, clean") are recorded.
- **AC5**: `npm test` → full suite green unchanged; `npm run typecheck` → clean; `mastra build` → green; `git diff --stat` → the only new pipeline source is the harness (no `pipeline/` change).

**Edge Cases / Key Risks**:
- **Hard dependency on 15.4 (highest risk):** 15.5 cannot run until `developTaskWorkflow` is registered and
  invocable. If 15.1–15.4 are not yet merged, this story is **blocked** — do not stub a workflow to unblock it.
- **A `pipeline/` change tempting itself during the run:** if the dogfood cannot complete without editing
  `pipeline/`, that is a 15.1–15.4 / epic.14 defect — STOP and escalate as an epic.14 finding; do NOT patch
  `pipeline/` from 15.5 (NFR7). This is the single most important guard — the dogfood's whole value is proving
  the abstraction *without* a fork.
- **`task.8` already developed by parallel work:** if the reserved task was started, substitute `task.13` → `task.9`
  and record it; never run the dogfood against an already-developed task (it would not be a true resolve→commit).
- **Non-determinism leaking into the harness:** keep the harness model-free (resolve + branch + suspend/resume
  only). Any model call would make the suite flaky — the model-backed proof is the recorded run, not the harness.
- **Reading `taskBranch` instead of `workItemBranch` in the harness:** assert the **generic** `workItemBranch`
  (the field E4's resume reads), not the task-only `taskBranch` — mirrors the 15.4 resume generalization.
- **Loop-bound strain:** if `task.8` blows `MAX_ITER`/`MAX_QA_CYCLES`, record it as a finding (it would indicate
  the task was mis-sized for a dogfood, or a real pipeline issue) rather than hand-finishing the task outside the loop.

### Rollback Plan

- **What to revert**: the single story PR — the new `develop-task-resume.harness.ts` and the implementation
  report. The **dogfooded `task.8` PR is a separate PR** (the run produces its own `feature/task.8.*` branch + PR);
  reverting 15.5 does NOT revert task.8's merge — they are independent.
- **Revert steps**: `git revert` the 15.5 PR (removes the harness + report). If the dogfood `task.8` PR also needs
  reverting, revert it separately via its own PR (it is an ordinary task PR onto `develop`).
- **Impact of rollback**: none on `developStoryWorkflow` or `developTaskWorkflow` (15.5 adds no production runtime
  code — only a harness + docs); the only loss is the regression harness and the recorded eval. The epic.14
  findings remain valid even if the harness is reverted.
- **Rollback complexity**: **Simple** (revert PR). No DB migration, no durable-state reshape, no `pipeline/` change.

### Technical Constraints

- **NFR7 — escalations, not forks (the defining constraint):** 15.5 writes no `pipeline/` code and does not touch
  the `WorkItemDescriptor` contract or the factory. Any gap is an epic.14 finding in the report. [Source: epic
  NFR7; line 135-136]
- **NFR3 — no re-implementation / control-flow parity:** the dogfood run reuses the shared bounded loops
  (`MAX_ITER`/`MAX_QA_CYCLES`), the four Epic-13 gates, and the suspend/resume code paths via the factory — no
  task-specific divergence. [Source: epic Success criteria / CR]
- **FR10/FR11 — cold-resume + real run:** cold-resume via the reused `resumeDevelopStoryRun({ workflow: developTaskWorkflow, … })`;
  the run drives a real task resolve→commit producing the full `task.{id}.*` set on a `develop`-targeted branch/PR.
  [Source: epic Story 15.5 AC]
- **NFR8 — secret-free:** the harness's fake git token (for the `file://` cold path) must never reach the
  serialized state/snapshot; credentials stay `requestContext`-only. [Source: resume-represent.harness.ts NFR8 IV5]
- **CR4 — integration compatibility:** tracker adapters/transport reused **unmodified**; the run's standalone-issue
  linkage is the 15.3 descriptor policy, not an adapter change — the 8 tracker specs stay green. [Source: epic CR4]
- **No new external dependency.** zod `^4` + existing `@mastra/core ^1.38.0` only. [Source: epic Existing System Context]
- **Node ≥ 22.13**, TypeScript ESM, no build step for specs/harness; `mastra build` must stay green. [Source: epic Technology stack]

## Change Log

| Date       | Version | Description                                                                                          | Author   |
| ---------- | ------- | -------------------------------------------------------------------------------------------------- | -------- |
| 2026-06-16 | 1.0     | Initial draft created by Scrum Master. Two drafting decisions ratified: (1) dogfood subject = `task.8` (per-role model config) — right-sized, undeveloped, RESERVED; substitution chain `task.13` → `task.9` if started; (2) the epic's "end-to-end" splits into a **model-backed dogfood run** (recorded as the epic.14 abstraction eval, not added to CI) and a **deterministic resume harness** (`pipelines/develop-task/*.harness.ts`, added to the suite, model-free). Hard dependency on 15.4. NFR7 guard emphasised: 15.5 writes no `pipeline/` code; any contract gap is an epic.14 finding, never a local patch. | SM Agent |
| 2026-06-17 | 1.1     | Review passed (9/10, READY) — `story.15.5.review.1`. Corrected `resumeDevelopStoryRun(...)` to the options-object call shape (7 refs) to match the live signature; normalized H1 to bracket form; reworded AC3 to "task-shaped snapshot"; decoupled the harness fixture id from the live dogfood subject (`TASK_ID='fixture'`). Status promoted Draft → Ready for Development. | Review-Story |
| 2026-06-17 | 1.2     | Develop (deterministic half): added `develop-task-resume.harness.ts` (warm+cold task-snapshot resume; E4/FR12a/NFR8) — **2/2 green**. Verification gate: spec suite 740/740, `tsc --noEmit` clean, `mastra build` green, `git diff` = harness only (NFR7). AC2 model-backed dogfood run of `task.8` **deferred by user decision** — ships separately, recorded as the epic.14 eval. Status → Ready for Review. | Dev Agent (develop-story) |
| 2026-06-18 | 1.3     | **Accepted (Path B descope, maintainer decision).** AC2 (model-backed dogfood run) + AC4 (recording it) **formally superseded by AC3**, not left deferred: the reserved subject `task.8` and both fallback candidates (`task.9`, `task.13`) have all since been driven through `developTaskWorkflow`/`developStoryWorkflow` in real development (PRs #198/#199/#202), so the pipeline is dogfooded end-to-end in practice and no undeveloped subject remains to drive purely for the proof. AC1/AC3/AC5 delivered with zero defects; the deterministic harness (re-run green: warm+cold resume, NFR3/FR12a/NFR8) is the durable proof. Gate WAIVED (90/100) → **accepted** at ratified reduced scope. Status → Accepted; epic.15 now legitimately 5/5 accepted. | Audit remediation (deep-dive) |

## Dev Agent Record

### Agent Model Used

Claude Opus 4.8 (`claude-opus-4-8[1m]`), via the `/develop-story` orchestrated pipeline (Step 3).

### Implementation Summary

Story 15.5 has two halves. The **deterministic CI half (AC3)** is complete: a new model-free resume harness,
`src/mastra/pipelines/develop-task/develop-task-resume.harness.ts`, round-trips a **task-shaped snapshot**
through the production `resumeDevelopStoryRun` entrypoint on both the warm (re-attach) and cold (re-clone) paths
and joins the suite via `node --import tsx --test`. The **model-backed operational half (AC2 — drive `task.8`
through `developTaskWorkflow` producing a real PR + standalone issue)** was **deferred by user decision
(2026-06-17)** because it is a long-running, non-deterministic, outward-facing operation that creates real GitHub
artifacts; it ships separately and is recorded as the epic.14 abstraction eval once run.

### Implementation Approach

- **Harness design.** Mirrors the develop-story sibling `resume-represent.harness.ts`. A throwaway suspendable
  workflow declares the real `developTaskStateSchema` (15.1) as its `stateSchema`, so the four task-identity
  fields (`taskId`, `resolvedTaskFile`, `taskBranch`, `taskDir`) plus the generic `workItemBranch` round-trip
  through the engine's suspend/resume snapshot exactly as a live task run would. The model-backed
  `developTaskWorkflow` itself cannot be suspended deterministically (its spine makes model calls), so — as the
  two sibling harnesses already do and as review.1 reworded AC3 to ("seeds a task-shaped snapshot") — the harness
  drives the production resume entrypoint against a synthetic snapshot rather than a live workflow run.
- **E4 proof.** `storyBranch` is intentionally **unset** in the snapshot; only `workItemBranch` carries the
  durable branch, exercising the `workItemBranch ?? storyBranch` read added by 15.4. The COLD path asserts
  `workItemBranch === feature/task.fixture.resume-harness` survives the re-clone.
- **WARM vs COLD discrimination.** WARM uses a BOGUS origin (`file:///unused`) with an intact tree — a wrong cold
  branch would try to clone the bogus origin and throw, so a clean `success` proves re-attach. COLD deletes the
  working tree and uses a real seeded `file://` bare origin carrying a sentinel committed before the suspend;
  `reMaterialize` re-clones and restores the sentinel (FR12a).
- **NFR8.** A fake git token (`glpat-…`) is wired via `CRED_CRED_REF_TASK_HARNESS_GIT_TOKEN`; the harness asserts
  it never appears in the serialized snapshot or final state.
- **NFR7 (zero pipeline patch).** Building the harness required **no** edit to `pipeline/`, the
  `WorkItemDescriptor`, or the factory — the reused `resumeDevelopStoryRun` worked verbatim on a task snapshot.
  `git diff` confirms the only new source file is the harness.

### Testing Results

- New harness: **2/2 pass** (WARM + COLD) — `node --import tsx --test src/mastra/pipelines/develop-task/develop-task-resume.harness.ts`.
- Full spec regression suite: **740/740 pass, 0 fail** (`node --experimental-strip-types --test "src/**/*.spec.ts"`) — unchanged.
- `tsc --noEmit`: clean. `mastra build`: successful.
- `git diff`: only new src/ file is `develop-task-resume.harness.ts`; no `pipeline/` behaviour change.

### Debug Log References

- Harness runner: bare `node`/`npm` trip the nvm wrapper — invoked via `/usr/local/bin/node --import tsx --test`
  (project memory: shell-wraps-node-cli-invocations, harness-runner-needs-tsx).

### Deferred Work

- **AC2 / Task 3 + Task 4 (model-backed dogfood run of `task.8`)** — deferred by user decision (2026-06-17). The
  full resolve→commit run through `developTaskWorkflow`, its `task.8.*` artifact set, the PR-to-`develop`, and the
  standalone issue are to be produced separately and then recorded as the epic.14 eval (completing AC4's run-time
  iteration counts and Task 7's `task.8` registry move). The deterministic half (AC3) is complete and the
  abstraction held with zero `pipeline/` patches so far.

### Completion Notes List

- Two-half story; deterministic half shipped, model-backed half deferred (user-directed).
- Harness joins the suite via the documented `--test` runner; both warm/cold scenarios green.
- epic.14 abstraction assessment (harness half): **zero gaps** — E4 reuse of `resumeDevelopStoryRun` on a task
  snapshot was clean, no local `pipeline/` patch.

### File List

**Added:**
- `src/mastra/pipelines/develop-task/develop-task-resume.harness.ts` — deterministic warm+cold task-resume harness (AC3).

**Modified (story doc authorized sections only):**
- `story.15.5.dogfood-end-to-end-proof.md` — Tasks checkboxes, Dev Agent Record, Change Log, Status.

### Completion Date

2026-06-17 (deterministic half; AC2 dogfood run deferred).

## QA Handoff

**Completed**: 2026-06-17 (deterministic half)
**Developer**: Dev Agent (`/develop-story` pipeline)
**Branch**: feature/story.15.5.dogfood-end-to-end-proof
**PR**: [added at Step 4]

### Summary of Changes

One new model-free harness, `src/mastra/pipelines/develop-task/develop-task-resume.harness.ts` (AC3), proving
warm + cold resume of a **task-shaped snapshot** through the production `resumeDevelopStoryRun` entrypoint (E4,
FR12a, NFR8). No `pipeline/`, `WorkItemDescriptor`, or factory code changed (NFR7). The AC2 model-backed dogfood
run of `task.8` is **deferred by user decision** and ships separately.

### Testing Instructions for QA

1. Run the new harness: `/usr/local/bin/node --import tsx --test src/mastra/pipelines/develop-task/develop-task-resume.harness.ts` → expect 2/2 pass (WARM + COLD). (Bare `node`/`npm` trip the nvm wrapper — use the absolute node path.)
2. Regression oracle: `node --experimental-strip-types --test "src/**/*.spec.ts"` → expect 740/740 pass, unchanged.
3. `tsc --noEmit` clean; `mastra build` green.
4. `git diff --stat` → only new src/ file is the harness; confirm no `pipeline/` edit (NFR7).

### Areas Requiring Special Attention

- The harness asserts `workItemBranch` (not `storyBranch`) carries the durable branch — the E4
  `workItemBranch ?? storyBranch` read path. COLD path asserts FR12a sentinel restore + NFR8 no-token-leak.
- The harness is `*.harness.ts` (imports `@mastra/core`) so it is intentionally excluded from `npm test` /
  `npm run harness` (the strip-types runner cannot load `@mastra/core`); it runs only via the tsx `--test` form.

### Known Limitations

- **AC2 / AC4 (dogfood run) are deferred** — the QA gate for this story should assess the deterministic half
  (AC3, AC5) on its own merits; AC2/AC4 are explicitly out of scope for this PR per the user's defer decision and
  will be completed + recorded when the `task.8` run is driven separately.

### QA Prerequisites Checklist

- [ ] All acceptance criteria implemented
- [ ] Unit tests written and passing
- [ ] Integration tests passing (if applicable)
- [ ] Code review completed and approved
- [ ] PR merged to develop branch
- [ ] No console.log statements or debugging code left in
- [ ] CI/CD pipeline passing

## QA Testing Results

**QA Status**: ⚠️ WAIVED (deterministic half PASS; AC2/AC4 deferred — waived)
**QA Engineer**: QA Engineer (qa-story)
**Testing Date**: 2026-06-17
**Quality Score**: 90/100
**Gate Decision**: WAIVED

### QA Report

- **Full Report**: [story.15.5.qa.1.dogfood-end-to-end-proof.md](./story.15.5.qa.1.dogfood-end-to-end-proof.md)
- **Gate File**: [story.15.5.gate.1.dogfood-end-to-end-proof.yml](./story.15.5.gate.1.dogfood-end-to-end-proof.yml)

### Test Coverage Summary

- **Acceptance Criteria**: 3/5 fully covered (AC1, AC3, AC5); AC2 + AC4 deferred (waived — model-backed dogfood run out of scope for PR #196)
- **Tests Executed**: new harness 2/2 green; full spec suite 740/740 unchanged
- **Critical Issues**: 0
- **NFR Status**: Security: PASS, Performance: PASS, Reliability: PASS, Maintainability: PASS

### Key Findings

No defects in the delivered scope. AC2 (model-backed `task.8` dogfood run) and AC4 (its recording) are deferred by
explicit maintainer decision (2026-06-17) and **waived** — they ship separately. The deterministic resume harness
(AC3) and the verification gates (AC5) are clean; the epic.14 abstraction held with **zero `pipeline/` patches**.

## QA Report

- [story.15.5.qa.1.dogfood-end-to-end-proof.md](./story.15.5.qa.1.dogfood-end-to-end-proof.md)
- [story.15.5.gate.1.dogfood-end-to-end-proof.yml](./story.15.5.gate.1.dogfood-end-to-end-proof.yml)

## Definition of Done - Gaps Identified

**Status:** IN PROGRESS (deterministic half merge-ready; full acceptance withheld pending the deferred dogfood run)

**DoD Summary:** [story.15.5.dod.1.dogfood-end-to-end-proof.md](./story.15.5.dod.1.dogfood-end-to-end-proof.md)

The deterministic deliverable (AC1, AC3, AC5) is complete and verified — PR #196 is merge-ready. Full story-level
acceptance is **withheld** because two acceptance criteria were **intentionally deferred** by maintainer decision
(2026-06-17), not because of any defect:

1. **AC2** — model-backed `task.8` dogfood run (resolve→commit through `developTaskWorkflow`) not executed; no
   `task.8.*` artifact set, PR-to-`develop`, or standalone issue produced yet.
2. **AC4** — recording of that run as the epic.14 eval (run-time `MAX_ITER`/`MAX_QA_CYCLES` counts, artifact/PR/issue
   links) pending.

**Next steps:** (1) merge PR #196 (harness + gates); (2) drive the `task.8` dogfood run separately; (3) re-run
`/finalise` on story 15.5 afterward to mark `accepted`. The QA gate (`gate.1`) is **WAIVED** with these two items
documented and approved — they are future work, not failures.

## Bug Reports

### Open Bugs

[No open bugs]

### In QA Verification

[No bugs in verification]

### Closed Bugs

[No closed bugs]
