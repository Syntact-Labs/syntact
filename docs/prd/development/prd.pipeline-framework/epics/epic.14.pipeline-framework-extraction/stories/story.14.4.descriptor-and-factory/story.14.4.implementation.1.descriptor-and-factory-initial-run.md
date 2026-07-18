# Implementation Report: Define `WorkItemDescriptor` + `createDevelopPipeline` factory; re-express develop-story

**Story**: `story.14.4.descriptor-and-factory.md`
**Run Number**: 1
**Started**: 2026-06-15 (pipeline start)
**Status**: In Progress

---

## Summary

Introduce the `WorkItemDescriptor` contract + `createDevelopPipeline(descriptor)` factory, re-express `developStoryWorkflow = createDevelopPipeline(storyDescriptor)` byte-equivalently, and resolve the 14.1/14.3 deferred state-genericisation seams (gate steps + resume-run off `DevelopStoryState` onto base `PipelineState`).

---

## Pipeline Configuration

| Setting             | Value                         |
| ------------------- | ----------------------------- |
| Epic branch         | feature/epic.14.pipeline-framework-extraction (exists) |
| Feature branch base | feature/epic.14.pipeline-framework-extraction |
| PR target           | feature/epic.14.pipeline-framework-extraction |
| qa-planning gate    | skipped (auto)                |
| Story risk level    | high                          |
| Pipeline mode       | standard                      |
| Always-load files   | 1 file — docs/architecture/concepts/coding-standards.md |
| Board status        | In Progress ✅                |

---

## Pipeline Progress

| Step | Status | Required Artifacts | Notes | Subagent summary ref |
| ---- | ------ | ------------------ | ----- | -------------------- |
| 1a. create-epic-branch      | ✅ Done | Branch `feature/epic.14.*` exists in git | Pre-existing (local+remote), synced | — |
| 1b. create-story-branch     | ✅ Done | Branch `feature/story.14.4.*` exists in git | `feature/story.14.4.descriptor-and-factory` created from epic at `014d3a7`, pushed; issue #168 comment + board In Progress | — |
| 2. review-story             | ✅ Done | `story.14.4.review.1.descriptor-and-factory.md` exists | Skipped — status `Ready for Development` + review report exists (8.5/10, 0 critical, recs applied); skip notice posted to #168 | — |
| 3. develop                  | ⚠️ Needs Attention | Story status == `Ready for Review` | **HALTED** — blocking architecture gap (see Issues Log): generic factory in `pipeline/` cannot assemble a spine whose 18 step wrappers all live in `workflows/develop-story/` and statically import the story state schema. Story under-scoped. | — |
| 4. create-pr                | ⏳ Pending | PR URL targets epic branch; issue comment posted | | — |
| 5–6. qa-story / qa-fix loop | ⏳ Pending | `story.14.4.qa.{N}.*.md`; `story.14.4.gate.{N}.*.yml`; PR comment posted | | — |
| 7. finalise                 | ⏳ Pending | `story.14.4.dod.{N}.*.md`; story `status: accepted` | | — |
| 8. commit-changes           | ⏳ Pending | All artifacts committed and pushed | | — |

> The `Subagent summary ref` column points to the JSON artifact described in `references/subagent-summary-artifact.md`.

---

## Decisions Log

### Pipeline Startup — 2026-06-15

- Epic branch: feature/epic.14.pipeline-framework-extraction — already exists (local + remote); currently checked out
- Feature branch base: feature/epic.14.pipeline-framework-extraction — epic branch (user-confirmed)
- PR target branch: feature/epic.14.pipeline-framework-extraction — epic branch (user-confirmed)
- qa-planning gate: skipped (auto — no prompt)
- Phase 0 fan-out: dispatched lite-mode detector (Agent 3); tracker poller folded into direct `gh issue view` (issue #168 OPEN); resolver not needed (direct file path input)
- PIPELINE_MODE: standard (risk_level=high; 7 tasks; multi-module)
- Always-load files resolved: 1 file — docs/architecture/concepts/coding-standards.md (from skills-config.yaml devLoadAlwaysFiles)
- Story status at start: Ready for Development — proceed normally
- Note: story file has uncommitted edits + untracked review.1 file from the prior review pass; these will be carried onto the story branch

### Step 2 — review-story (skipped) — 2026-06-15

- review-story skipped — story status is `Ready for Development` and review report exists at `story.14.4.review.1.descriptor-and-factory.md` (per Skip/Run table). Skip notice posted to GitHub issue #168.

### Step 3 — develop — 2026-06-15

- Pre-develop surface map: 20 files identified across `pipeline/{state,gates,loops,workspace,tools}`, `workflows/develop-story/{,steps}`, `agents/develop-story/`, `index.ts`. Key seams: spine `develop-story-workflow.ts:60-159` (asLinkedStep, `.branch` review partition, two `.dountil` loops, onFinish/onError pair, id line 98); base `pipelineStateSchema` (pipeline-state.ts) already carries approval fields (approvalGates/pendingApproval/approvalLog/suspendedFor) + terminalReason — gate steps' lift may be a no-op; `DevelopStoryState` type-only imports in `gates/approval-gate-step.ts:1`, `gates/on-halt-gate-step.ts:1`, `workspace/resume-run.ts:11`; loop checks already generic (no story import). `src/mastra/pipelines/` (plural) does NOT yet exist. Counts: 57 spec + 12 harness files.
- Plan file found: `story.14.4.plan.descriptor-and-factory.md` — included as implementation context for /develop (detailed task-by-task guide with code skeletons; note plan says "56 specs" but actual is 57 — story corrected this).
- Initial develop-loop audit: 0/7 tasks complete, last commit `014d3a7`. ITER=1, MAX_ITER=5 (inline audit — deterministic checkbox count).

---

## Issues Log

### Step 3 HALT — blocking architecture gap (2026-06-15)

**Severity:** Blocking. Escalated to user.

**What the story asks (fixed constraints):**
- AC2 / File Locations / Layering invariant: the factory lives at `src/mastra/pipeline/factory/create-develop-pipeline.ts` (the *generic* `pipeline/` layer) and imports only `pipeline/{workspace,tracker,gates,loops,tools,state}` + the `WorkItemDescriptor` type. It must **never** import `pipelines/` or `workflows/develop-story` (Task 7 grep is the gate).
- AC1: the `WorkItemDescriptor` shape is *fixed* — `{ kind, artifactNaming, branchStrategy, statusLifecycle, writableSections, resolveStep, agents:{review,develop,qa,qaFix,finalise,commit} }`. It carries exactly one `Step` (`resolveStep`) and six agents — no slot for the other ~17 spine steps.
- NFR4/CR1: byte-equivalent; 57 specs + 12 harnesses pass with assertions **unedited**.

**What the code actually is (verified this run):**
- The spine (`workflows/develop-story/develop-story-workflow.ts:97-159`) is assembled from **18 `createStep` wrappers** that all live in `workflows/develop-story/steps/`.
- **All 18** statically import the story `developStoryStateSchema` from `../state`.
- **7** also statically import story agents (`agents/develop-story/*`): `develop-loop-body-step`, `qa-loop-body-step`, `review-story-step`, `create-pr-step`, `finalise-step`, `commit-step`, `resume-detector-gate-step`.
- **9** import story tools (`tools/develop-story/*`: implementation-report w/ `story.{epic}.{story}` naming, story-status `normalizeStatus`, plan-freshness, always-load).
- 14.1–14.3 relocated the underlying *functions/tools/gates/loops* into `pipeline/`, but **not** the `createStep` spine wrappers. No `pipeline/steps/` dir exists; no generic `pipeline/` module fetches agents by registry string.

**Why it can't be done as scoped:** a generic factory in `pipeline/` cannot reference those 18 steps —
- importing them (from `workflows/develop-story/steps/` or a future `pipelines/develop-story/steps/`) trips the Task 7 layering grep (`workflows/develop-story` / `pipelines/`); and
- the steps can't be moved into `pipeline/` as-is (they'd import story agents/state/tools → reverse-layering); and
- the FR2/AC1 descriptor has no slot to pass 18 step objects in.
Closing the gap = relocate **and genericize all 18 step wrappers** (swap `developStoryStateSchema`→base, parameterize the 7 agent-coupled steps via `descriptor.agents`, abstract the 9 story-tool couplings via `descriptor.artifactNaming/statusLifecycle`). That is a large multi-file rewrite with high byte-equivalence exposure — well beyond this story's stated "two new files + re-express, 8h, assertions-unedited" framing. Root cause: the story's "Previous Story Insights" assume 14.1–14.3 left the steps generic; they did not (cf. project memory: docs-truth-pass decay).

**Task 3 sub-findings (for whoever picks this up):**
- Gate steps (`approval-gate-step.ts`, `on-halt-gate-step.ts`) use `DevelopStoryState` only structurally (index `['pendingApproval']`/`['approvalLog']`, all base fields). Clean re-point needs **genericizing over `<TState extends PipelineState>`** (not a flat swap) — callers pass `DevelopStoryState`-typed `setState`, so a flat `setState:(s:PipelineState)=>…` breaks param-contravariance under `strictFunctionTypes`.
- `resume-run.ts:69` reads `snapshotState.storyBranch` — a **story** field absent from base `PipelineState`. A flat re-point to `PipelineState` fails tsc. Fix: type `snapshotState` as `PipelineState & ResumableSnapshot` (the local structural type already in `resume-readiness.ts` supplies `storyBranch`). `validateResumeSnapshot`/`re-materialize`/`branch.ts` are already decoupled (take `storyBranch` as plain params).

No code was written; only the implementation report (this file) records the analysis. Working tree otherwise carries the pre-existing story.md edit + review.1 from the prior review pass.

---

## QA Iteration History

_Track each QA review/fix cycle._

---

## Completion

**Finished**: 2026-06-15 (halted at Step 3)
**Final Status**: Escalated — blocking architecture gap (story under-scoped; see Issues Log)
**Branch**: feature/story.14.4.descriptor-and-factory
**PR**: not created (halted before Step 4)
**QA Iterations**: 0
**DoD Summary**: n/a (halted)
