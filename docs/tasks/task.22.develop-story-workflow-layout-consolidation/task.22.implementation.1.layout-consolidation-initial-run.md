# Implementation Report: Consolidate develop-story under pipelines/ + neutralise the shared pipeline/ layer

**Task**: `task.22.develop-story-workflow-layout-consolidation.md`
**Run Number**: 1
**Started**: 2026-06-20 (initial run)
**Status**: In Progress

---

## Summary

Behaviour-preserving structural move: consolidate all develop-story workflow files under `src/mastra/pipelines/develop-story/` (mirroring `pipelines/develop-task/`) and relocate story-specific code out of the generic `pipeline/` layer, then sweep all importers.

---

## Pipeline Configuration

| Setting | Value |
|---------|-------|
| Feature branch base | develop |
| PR target | develop |
| qa-planning gate | skipped (auto) |
| Task risk level | medium |
| Pipeline mode | standard |
| Always-load files | 1 file — docs/architecture/concepts/coding-standards.md |
| Board status | In Progress ✅ |

---

## Pipeline Progress

| Step | Status | Required Artifacts | Notes | Subagent summary ref |
|------|--------|--------------------|-------|----------------------|
| 1. create-branch | ✅ Done | Branch `feature/task.22.*` exists in git | Pre-existing branch (tip 6d29802); pushed upstream; lock written; #220 → In Progress | — |
| 2. review-task | ✅ Done | `task.22.review.1.layout-consolidation.md` exists | Skipped — status Ready for Development + review.1 exists; skip notice posted to #220 | — |
| 3. develop | ✅ Done | Task status == `Ready for Review` | 1 iteration; behaviour-preserving move; typecheck/lint green, 935/935 tests, 12/12 touched harnesses pass; zero dangling imports | Explore blast-radius map (inline) |
| 4. create-pr | ✅ Done | PR URL; issue comment posted | PR #221 → develop; commit 36583a2; #220 commented + board → In Review; report held aside (Step 8 commits it) | — |
| 5–6. qa-task / qa-fix loop | ✅ Done | `task.22.qa.1.layout-consolidation.md`; `task.22.gate.1.layout-consolidation.yml`; PR comment posted | Cycle 1 → PASS (100/100); no qa-fix needed; PR + #220 commented | `.summaries/qa-traceability-matrix.md` (6 SCs) |
| 7. finalise | ✅ Done | `task.22.dod.1.layout-consolidation.md`; task `status: accepted` | DoD ACCEPTED; DoD body + canonical summary posted to PR #221; #220 closed + board → Done; sprint-review-summary created | DoD verification (inline, QA PASS) |
| 8. commit-changes | ✅ Done | All artifacts committed and pushed | Final commit: report + QA artifacts (gate/qa/dod/sprint-review) + task-doc acceptance; pushed to PR #221 | — |

> The `Subagent summary ref` column points to the JSON artifact described in `references/subagent-summary-artifact.md`. Use `—` for steps that don't dispatch a subagent.

---

## Decisions Log

### Pipeline Startup — 2026-06-20
- Feature branch base: develop — standalone refactoring task; branch already forks from develop (user-confirmed)
- PR target branch: develop — standard target for feature/* task branches (user-confirmed)
- qa-planning gate: skipped (auto — no prompt)
- Phase 0 agents dispatched: tracker poller (✅ issue #220 OPEN, Backlog), lite-mode detector (✅ standard mode). Resolver skipped (file path supplied directly).
- Pipeline mode: standard — risk_level=medium fails the `risk ∈ {low,absent}` gate; phase_count=4; single_module=false. Boolean recompute agrees with CLI.
- Always-load files resolved: 1 file — docs/architecture/concepts/coding-standards.md (from skills-config.yaml devLoadAlwaysFiles; verified on disk)

### Step 2 — review-task — 2026-06-20
- review-task skipped — task status is `Ready for Development` and review report exists at `task.22.review.1.layout-consolidation.md`. Skip notice posted to GitHub issue #220.

### Step 3 — develop — 2026-06-20
- No plan file found (task.22.plan.*.md absent) — proceeding without one.
- Pre-develop surface map: ~24 files in `src/mastra/{workflows,pipelines,pipeline}/develop-story` + generic layer. Key facts from Explore blast-radius map:
  - Move targets: `workflows/develop-story/{state.ts, steps/resolve-story-step.ts, 5×*.harness.ts}` → `pipelines/develop-story/` (flatten `steps/`); then remove `workflows/develop-story/`.
  - Move `pipeline/steps/resolve-story.ts` + `resolve-story.spec.ts` → `pipelines/develop-story/`.
  - `state.ts` importers (8 need path rewire `workflows/`→`pipelines/`): `pipeline/gates/{approval-gate-step.harness,approval-gates.spec,approval-transport.harness,on-halt-gate-step.harness}.ts`, `pipeline/gates/payloads/pre-finalise-payload.spec.ts`, `pipeline/state/pipeline-state.spec.ts`, `pipeline/workspace/resume-run.harness.ts`; + `develop-story-workflow.spec.ts` (→ co-located `./state`).
  - `resolve-story.ts` importers (5 in develop-task + the moved step + 2 in develop-story): `pipelines/develop-task/{resolve-task-step.ts,resolve-task.spec.ts,resolve-task.ts}` (→ `../develop-story/resolve-story`), `develop-story-workflow.spec.ts` + `story-descriptor.ts` (→ `./resolve-story`).
  - `resolve-story-step` importer: `story-descriptor.ts` (→ `./resolve-story-step`). Moved step's internal imports rewire `../state`→`./state`, `../../../pipeline/...`→`../../pipeline/...`, `../../../pipeline/steps/resolve-story`→`./resolve-story`.
  - `index.ts:27` already imports workflow from `pipelines/develop-story/` — no change.
  - **NUANCE (input-schema neutralisation):** generic layer DOES depend on `developStoryInputSchema`/`DevelopStoryInput` — 7 importers incl. generic workspace steps (`parse-repo-url-step`, `provision-step`, `resolve-credentials-step`, `resolve-tracker-step`), `phase-spine-input.harness.ts`, `create-develop-pipeline.ts`, `approval-gates.spec.ts`. Per task Risk #2: must keep a neutral input default in the generic layer (the common fields, no `storyRef`) and have generic steps type against it; move the story-shaped schema to `pipelines/develop-story/input-schema.ts`. Generic steps reference only shared fields, never `.storyRef`.
- Always-load file (coding-standards.md) read: ESM, no default exports, named exports, additive registration. NOTE: relative-import extension convention is mixed in this subtree (harnesses use `.ts`; some prod files omit) — preserve each file's existing convention; this is a path-only move.
- **Implementation decision (input-schema neutralisation):** the generic layer depended on `developStoryInputSchema`/`DevelopStoryInput` (7 importers). Chosen approach (lowest-risk, byte-equivalent): introduced a work-item-neutral `pipelineInputSchema`/`PipelineInput` in `pipeline/state/input-schema.ts` (common fields, no work-item ref); generic Phase -1/0 steps now type `getInitData()` against `PipelineInput`; the factory `??`-fallback is the neutral schema; the moved self-contained `developStoryInputSchema` (`pipelines/develop-story/input-schema.ts`) is now supplied explicitly on `storyDescriptor.inputSchema` (mirrors `taskDescriptor`), so the assembled `developStoryWorkflow` keeps the SAME runtime input schema → byte-equivalent (CR1). Generic-layer TEST fixtures (`approval-gates.spec.ts`, `phase-spine-input.harness.ts`) had their import paths rewired to the moved `developStoryInputSchema` (sanctioned per task §9).
- Caught (not in Explore map): comprehensive grep found `resume-readiness.ts`/`resume-run.ts` reference `developStoryStateSchema` only in COMMENTS (false positives — `resume-run.ts` imports neutral `WorkItemPipelineState`); and `detect-lite-mode.spec.ts` held `workflows/develop-story/steps/...` as test-data STRING LITERALS (not imports) — updated to `pipelines/develop-story/` with matching `moduleRoot` expected output.
- Untouched per byte-equivalence guardrail: `pipeline/state/work-item-extension.ts` (durable composed state) — its historical `workflows/develop-story` comment refs remain by design; remaining grep hits are only historical/comment refs, never imports.
- Step 3 complete — task status set to `Ready for Review`; Progress Tracking + Success Criteria checkboxes ticked; Change Log entry added. `/finalise` NOT invoked (pipeline Step 7 owns it).

### Step 4 — create-pr — 2026-06-20
- SCOPE_PATHS: `docs/tasks/task.22.develop-story-workflow-layout-consolidation`, `src/mastra`. Implementation report held aside (excluded from PR commit; committed in Step 8). No out-of-scope untracked files.
- Commit `36583a2` (refactor(pipeline): … (#220)) — scope-mode staging: 34 files (6 renames, new input-schema.ts, modifications). Leak check: report absent, all paths in scope.
- PR created: #221 → develop — https://github.com/Gamaroff/syntact/pull/221 (state OPEN). `Closes #220` in body.
- GitHub issue #220 commented (PR link) + board → In Review. Lock pr_url updated. Held report restored.
- Post-PR state check: PR #221 state = OPEN.

### Step 5–6 — QA loop — 2026-06-20
- GitHub board: already In Review (set Step 4) — QA-start re-assert no-op.
- Traceability mapper dispatched (standard + Success Criteria table): mapped 6 SCs → `.summaries/qa-traceability-matrix.md`.
- QA Cycle 1 → PASS (100/100). No qa-fix needed (clean PASS exits loop). Gate + QA report co-located. PR #221 + issue #220 commented. Security spot-check on credential steps: type-only changes, no secret leakage.

### Step 7 — finalise — 2026-06-20
- Task completed — DoD ACCEPTED. DoD summary: `task.22.dod.1.layout-consolidation.md`.
- DoD body posted to PR #221; canonical pipeline summary comment posted (marker-idempotent).
- Document link re-point: unchanged (no feature-branch ref in issue body).
- GitHub Issue #220 — close: CLOSED ✅ (verified). Board: Done ✅.
- Sprint Review summary: `sprint-review-summary.md`.
- DoD checklist: all items verified (CHANGELOG N/A — internal refactor; Compliance N/A — internal tooling).

---

## Issues Log

*Problems encountered and how they were resolved or escalated.*

---

## QA Iteration History

### QA Cycle 1 — 2026-06-20
**Gate Result**: PASS (quality score 100/100)
**Issues Found**: none
**Action**: Proceeding to finalise — clean PASS on first cycle, no qa-fix needed.
**Verification**: durable state untouched; zero dangling imports; 935/935 tests + 12/12 touched harnesses; NFRs all PASS; develop-task byte-equivalent. Traceability matrix mapped 6 SCs. Gate + QA report co-located; PR #221 + issue #220 commented.

---

## Completion

**Finished:** 2026-06-20
**Final Status:** Completed
**Branch:** feature/task.22.develop-story-workflow-layout-consolidation
**PR:** #221 — https://github.com/Gamaroff/syntact/pull/221
**QA Iterations:** 1 (clean PASS on cycle 1 — no qa-fix)
**DoD Summary:** docs/tasks/task.22.develop-story-workflow-layout-consolidation/task.22.dod.1.layout-consolidation.md

## Completion Summary

Implemented task.22 as a behaviour-preserving structural refactor in a single develop loop iteration. Consolidated the develop-story workflow into `src/mastra/pipelines/develop-story/` (mirroring `pipelines/develop-task/`) and neutralised the shared `src/mastra/pipeline/` layer: relocated `resolve-story.ts` + its spec and replaced the story-shaped input default with a work-item-neutral `pipelineInputSchema`/`PipelineInput`, with the story schema moved to a self-contained co-located file supplied via the descriptor `inputSchema?` seam (keeping `developStoryWorkflow`'s runtime input schema byte-identical). Swept all importers; zero dangling imports. **Notable decision:** the comprehensive Phase-1 grep caught two production files and test-data literals the initial Explore map missed, and surfaced that the generic layer genuinely depended on the story input symbol — resolved by introducing a neutral base rather than deleting the default (per Risk #2). Verification: typecheck + lint green, `npm test` 935/935, 12/12 touched pipeline harnesses, develop-task path byte-equivalent. QA: clean PASS (100/100) on cycle 1; DoD accepted. 1 QA iteration. Durable state schema untouched.
