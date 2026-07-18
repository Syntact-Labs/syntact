---
id: task.68
title: "Closed-loop e2e for develop-story (MVP): net-new story fullspine harness + fixture, parameterise the file:// runner for story, story-happy baseline"
type: task
description: "The closed-loop e2e framework (task.64–67) is descriptor-agnostic but its zero-token runner is sourced from a develop-TASK fullspine fixture, and NO develop-story fullspine harness exists — the story path has only isolated per-gate/resume harnesses, never a real provision→commit spine run. This task builds develop-story-fullspine.harness.ts + develop-story-fullspine-fixture.ts (seeding an epic file + story doc, asserting the epic-branch→story-branch Stage-1 path and story-PR-targets-epic-branch), parameterises the shared run-e2e-file.ts by workflow id (story vs task), and commits a story-happy baseline. Reuses the task.64 RunReport schema + diff verbatim."
tags: [eval, e2e, testing, develop-story, pipeline, tooling]
category: infrastructure
status: accepted
priority: Medium
created: 2026-07-01
updated: 2026-07-02
completed_date: 2026-07-02
estimated_effort_hours: 8
risk_level: medium
epic: null
assignee: unassigned
github_issue: null
pr_number: 330
---

# Task 68 — develop-story closed-loop e2e (MVP): story fullspine harness + runner

**Status:** Accepted
**Review**: ✅ All review recommendations from `task.68.review.1.story-fullspine-runner.md` implemented 2026-07-02 — reviewed, no blocking issues; ready to develop.

> Depends on **task.64** (RunReport schema, `run-e2e-file.ts`, `diffRunReport`, the fixture-extraction
> pattern). Story-path sibling of task.64. Part of extending the closed-loop eval framework (plan
> `~/.claude/plans/what-remains-to-be-ticklish-bird.md`) to `develop-story`.

## 1. Overview

**One-sentence description.** Give the `develop-story` workflow the same zero-token, deterministic e2e
coverage the task path gets in task.64 — by building the **net-new** story fullspine harness + fixture
(none exists today), parameterising the shared `file://` runner by workflow id, and committing a
story-happy baseline that reuses the task.64 `RunReport` schema and diff verbatim.

**Scope (key deliverable).** `develop-story-fullspine.harness.ts` + `develop-story-fullspine-fixture.ts`,
a story-parameterised `run-e2e-file.ts`, and one committed `story-happy` baseline.

## 2. Motivation

**Problem.** develop-story and develop-task share the same factory spine
(`src/mastra/pipeline/factory/create-develop-pipeline.ts`), so the RunReport/diff/reporter/findings
infra (task.64–67) is descriptor-agnostic. But two things are develop-story-specific and missing:

1. **No story fullspine harness exists.** The task path has a ~39 KB
   `develop-task-fullspine.harness.ts` (plus a ~32 KB `develop-task-fullspine-fixture.ts`; both from
   task.37) running the REAL `createDevelopPipeline(taskDescriptor)`
   provision→commit against a `file://` origin with stubbed agents. The story path has only
   per-gate/resume harnesses (`review-clarifications-gate`, `qa-clarifications-gate`,
   `pre-finalise-gate`, `deny-teardown`, `resume-represent`) — each a **throwaway** workflow over
   synthetic state, none assembling or running the real spine, none provisioned. So there is no story
   fixture source for an e2e runner, and no deterministic proof of the assembled story spine at all.
2. task.64's fixture extraction targets `develop-task-fullspine-fixture.ts` specifically; the story seed
   (epic file + story doc + epic-branch path) is a genuine add.

**Benefit.** A deterministic, zero-token, secret-free story e2e run + a committed baseline — the first
whole-spine proof of develop-story, and the fixture source every later story e2e phase (task.69/70)
consumes.

## 3. Technical Background

**Reuse verbatim from task.64 (descriptor-agnostic):**
- `RunReport` schema + `buildRunReport` (`src/mastra/evals/run-report.ts`) and `diffRunReport`
  (`src/mastra/evals/run-report-diff.ts`) — the runner sets `meta.kind = scenario.name`
  (`run-e2e-file.ts` L217), so the story scenario reports `meta.kind = 'story-happy'` (the scenario id),
  **not** `'story'`; no schema change.
- `classifyRunOutcome` (`src/mastra/pipeline/agents/run-outcome.ts`).
- The shared `run-e2e-file.ts` runner selects the workflow indirectly — each scenario's `runPipeline`
  (imported from its fixture) internally calls `createDevelopPipeline(<descriptor>)` +
  `mastra.getWorkflow(...).createRun()`. The runner itself references **no** workflow id today; adding
  story scenarios means giving each `Scenario` its own **fixture binding** (its `seedOrigin`/`runPipeline`/
  `buildStubDescriptor`/reset), because the task and story fixtures export identically-named functions with
  independent module-level mutable state.

**Story-specific machinery to seed/assert (the delta):**
- `src/mastra/pipelines/develop-story/story-descriptor.ts` — `branchStrategy.workItemBranch =
  deriveStoryBranch` (`feature/story.{e}.{s}.{name}`); **`hasParentBranch` omitted ⇒ epic-parent path**
  (task sets it `false`); `stateSchema` omitted ⇒ neutral `workItemPipelineStateSchema`;
  `artifactNaming.report = story.{epicId}.{storyId}`; six agents from `src/mastra/agents/develop-story/`.
- `src/mastra/pipelines/develop-story/resolve-story.ts` (over shared
  `src/mastra/pipeline/steps/resolve-work-item-common.ts`) — resolves under `workingDir/docs`,
  **enforces `epic:` frontmatter + parent-epic file lookup**, writes `epicId`/`storyId`/**`epicBranch`
  (`feature/epic.{epicId}.{name}`)**. So the fixture clone MUST contain an epic file (with `epic:`
  frontmatter) and a story doc referencing it.
- `src/mastra/pipeline/steps/create-branch-step.ts` — with `hasParentBranch` unset, cuts
  `feature/epic.{N}.{name}` from base, then the story branch from the epic branch; the story PR targets
  the epic branch (not `develop`). This is the Stage-1 path the task fullspine never exercises.
- **Agent-stub pattern** — mirror the task fullspine: descriptor-inject the six story agents as stubs
  (`{ ...storyDescriptor, agents: <stubs> }`) and `mock.module` the five analysis helpers
  (needs `--experimental-test-module-mocks`, run under `--import tsx`). Scorers are irrelevant here
  (all role agents stubbed → scorers never fire).
- **Bug-report artifacts** — `src/mastra/tools/develop-story/bug-report.ts` is imported by the SHARED
  `src/mastra/pipeline/loops/qa-loop-body-step.ts`, so it runs on both paths (reuse, not a delta); the
  happy path need not trigger it (task.69 covers the HIGH/MEDIUM `top_issues` bug-emission scenario).

**Constraints:** pure eval modules stay `@mastra/core`-free (reused, unchanged); the harness + runner
load `@mastra/core` under `--import tsx`; ADR 0001 preserved (diff gates in CI, not via agent failure).

## 4. Scope

**In scope.**
- ✅ `develop-story-fullspine-fixture.ts` — `seedStoryOrigin` (epic file + `epic:` frontmatter + story
  doc), `buildStoryStubDescriptor` (story descriptor + stub agents), `runStoryPipeline`
  (`createDevelopPipeline(storyDescriptor)` → `createRun().start({ includeState:true })`).
- ✅ `develop-story-fullspine.harness.ts` — happy-path assertion: real spine provision → epic-branch →
  story-branch → develop → PR(→epic branch) → QA PASS → finalise accept → commit, at zero token cost.
- ✅ Give `run-e2e-file.ts` a per-scenario fixture binding (each `Scenario` carries its own
  `seedOrigin`/`runPipeline`/`buildStubDescriptor`/reset) so task and story fixtures coexist in one
  process without colliding on their same-named module-level state; add a `story-happy` scenario.
- ✅ Commit `src/mastra/evals/e2e/story-happy.baseline.json`.

**Out of scope.**
- ❌ Full story scenario matrix + baselines (epic-branch/clarifications/bug-report) → task.69.
- ❌ Live real-token story variant → task.70.
- ❌ Any change to the shared RunReport/diff/reporter/findings modules (the story scenario reuses them
  unchanged; the runner change is confined to the per-scenario fixture binding).
- ❌ Any pipeline/descriptor/agent behaviour change.

## 5. Breaking Changes
None to the pipeline. The `run-e2e-file.ts` change is additive (kind parameter; task path default
unchanged). The new story harness is additive to the nightly `harness` suite.

## 6. Implementation Plan

### Phase 1 — story fullspine fixture (Risk: Medium — net-new)
Files: `src/mastra/pipelines/develop-story/develop-story-fullspine-fixture.ts`
- [x] `seedStoryOrigin(opts)` — seed a `file://` origin containing an epic file (`epic.{N}` +
      `epic:` frontmatter) and a story doc under `docs/` that resolve-story accepts.
- [x] `buildStoryStubDescriptor(opts?)` — `{ ...storyDescriptor, agents: <six stubs> }`; mirror the task
      fullspine's mutable `codeReviewObject`/gate stubs so scenarios can pick verdicts.
- [x] `runStoryPipeline(descriptor, …)` — `createDevelopPipeline(descriptor)` +
      `mastra.getWorkflow(...).createRun().start({ outputOptions: { includeState: true } })`.
- [x] `mock.module` the five analysis helpers (copy the task fullspine's stub set — six mocks incl. code-review).

### Phase 2 — story fullspine harness (Risk: Medium)
Files: `src/mastra/pipelines/develop-story/develop-story-fullspine.harness.ts`
- [x] Happy-path test asserting the real spine reaches `accepted` and, specifically, the
      **epic-branch → story-branch** Stage-1 path (`feature/epic.{N}` then `feature/story.{N}.{M}`) and
      that the PR targets the epic branch (via `state.epicBranch`, the create-pr base). Zero live model calls.
- [x] `npm run harness` green (new harness + the existing 19 unaffected — 20 total). ✅ full suite: 58 tests, 0 fail.

### Phase 3 — parameterise the file runner (Risk: Low)
Files: `scripts/e2e/run-e2e-file.ts`, `src/mastra/evals/e2e/story-happy.baseline.json`
- [x] Give each `Scenario` a fixture binding (its own `seedOrigin`/`runPipeline`/`buildStubDescriptor`
      + per-scenario reset), import the story fixture alongside the task fixture, and register the
      `story-happy` scenario against the story fixture. Extend the per-scenario reset loop to reset the
      active scenario's fixture; tear down both fixtures in the `finally`.
- [x] `npm run e2e:file` emits `./.e2e/story-happy.report.json` (`meta.kind='story-happy'` — the runner
      sets `meta.kind = scenario.name`); generate + commit the baseline; `-- --check` passes. ✅ `--check PASSED`;
      committed `story-happy.baseline.json`; all 10 task scenarios unchanged (no runner-refactor regression).

## 7. Files Summary
1. `src/mastra/pipelines/develop-story/develop-story-fullspine-fixture.ts` — story seed/stub/run (new).
2. `src/mastra/pipelines/develop-story/develop-story-fullspine.harness.ts` — story spine happy proof (new).
3. `scripts/e2e/run-e2e-file.ts` — kind/workflow-id parameter + story fixture wiring (modify).
4. `src/mastra/evals/e2e/story-happy.baseline.json` — committed story baseline (new).

## 8. Testing Strategy
- **Harness (`npm run harness`):** new story fullspine happy test green; existing 19 harnesses unaffected.
- **Runner smoke:** `npm run e2e:file` produces a deterministic `story-happy.report.json`; `-- --check`
  exits 0 vs baseline; hand-break a story stage stub → non-zero + a `Finding`.
- **Unit (`npm test`):** unchanged shared eval specs still green (no schema change).

## 9. Success Criteria

**Functional.**
- [x] `develop-story-fullspine.harness.ts` runs the REAL story spine to `accepted` at zero token cost and
      asserts the epic-branch→story-branch Stage-1 path + story-PR-targets-epic-branch (via `state.epicBranch`,
      the create-pr base). Console confirms `create-pr — feature/story.910.1.… → feature/epic.910.…`.
- [x] `npm run e2e:file` emits a deterministic `story-happy` RunReport (`meta.kind='story-happy'`) whose
      stable fields match the committed baseline; `-- --check` PASSED. (A story stable-field regression fails
      `-- --check` with a `Finding` — same diff/`serializeFindings` path proven for task scenarios in task.67.)
- [x] `npm run harness` fully green (20 files: 58 tests, 0 fail).

**Quality.**
- [x] `npm test` (exit 0), `npm run typecheck` (exit 0), `npm run lint`/biome (clean) green. RunReport/diff modules reused unchanged.

**Migration.** None.

## 10. Risk Assessment
**MEDIUM — net-new story fullspine harness.** The harness/fixture are new code (not an extraction), so
the risk is getting the story seed (epic+story fixture, `epic:` precondition) and the epic-branch path
right. Mitigation: model closely on `develop-task-fullspine.harness.ts`; gate on `npm run harness` green;
the shared eval modules are untouched.

## 11. Rollback Plan
Revert the PR; the new story harness/fixture/baseline and the `run-e2e-file.ts` kind-parameter revert
together. No pipeline or shared-module state changed.

## QA Testing Results

**QA Status**: PASS
**QA Engineer**: QA Engineer (qa-task)
**Testing Date**: 2026-07-02
**Quality Score**: 95/100
**Gate Decision**: PASS

### QA Report
- **Full Report**: [task.68.qa.1.story-fullspine.md](./task.68.qa.1.story-fullspine.md)
- **Gate File**: [task.68.gate.1.story-fullspine.yml](./task.68.gate.1.story-fullspine.yml)

### Test Coverage Summary
- **Tests Executed**: 3 suites — `npm run harness` (58/58), `npm run e2e:file -- --check` (PASSED), `npm test` (exit 0); + `typecheck` (0), biome (clean)
- **Phases Verified**: 3/3
- **Critical Issues**: 0
- **NFR Status**: Security: PASS, Performance: PASS, Reliability: PASS, Maintainability: PASS

### Key Findings
Zero correctness bugs. Design independently verified against the real spine (epic→story Stage-1 path, story-PR-targets-epic base, task-first mock ownership). 3 low-severity advisory cleanups (stub duplication; a task.69-only standard-mode latent trap already documented in-code; a workspace-root doc note) recorded as future work — none blocking.

## Definition of Done - PASSED ✅

**Status:** ACCEPTED

**QA Gate:** ✅ PASS (95/100) — `task.68.gate.1.story-fullspine.yml`

All Definition of Done criteria verified:

✅ **Success Criteria:** 4/4 (3 Functional + 1 Quality) — story spine reaches `accepted` at zero token, asserts epic→story Stage-1 + PR-targets-epic; deterministic `story-happy` RunReport matches baseline; harness + e2e `--check` + typecheck + npm test + biome all green.
✅ **Tests & PR:** PR #330 → develop; `npm run harness` 58/58, `npm run e2e:file -- --check` PASSED, `npm test` exit 0.
✅ **Documentation:** task doc + thorough in-code headers (CHANGELOG N/A — internal test infra).
✅ **Security:** PASS — test-only; fake `file://` token is a URL no-op, no auth/crypto/secret surface.
✅ **Compliance:** N/A — internal developer tooling.

**Detailed Verification Log:** See [`task.68.dod.1.story-fullspine.md`](./task.68.dod.1.story-fullspine.md).

**Task marked as ACCEPTED on:** 2026-07-02
