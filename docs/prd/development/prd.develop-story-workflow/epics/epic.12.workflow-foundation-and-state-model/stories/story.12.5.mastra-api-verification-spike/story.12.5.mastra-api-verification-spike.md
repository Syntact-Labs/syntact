---
epic: epic.12.workflow-foundation-and-state-model
epic_number: 12
story_number: 5
title: "Mastra operator/API verification spike (run first)"
status: "accepted"
priority: "High"
completed_date: 2026-06-04
prd_source: "docs/prd/development/prd.develop-story-workflow/prd.develop-story-workflow.md (relative Story 1.5)"
story_type: "spike / Mastra API verification"
risk_level: "low"
estimated_effort_hours: 2
created: 2026-06-11
updated: 2026-06-11
dependencies: []
github_issue: 123
---

# Story 12.5: Mastra operator/API verification spike (run first)

| Field | Value |
|-------|-------|
| GitHub Issue | [#123](https://github.com/Gamaroff/syntact/issues/123) |
| Parent Epic | [#48](https://github.com/Gamaroff/syntact/issues/48) |

> **As-built record.** This story is the gating spike for Epic 12. It was executed and verified
> **2026-05-30**, re-verified **2026-06-04** against installed `@mastra/core 1.38.0`, and its spike
> code was removed/quarantined per the AC. This document is the retroactive as-built record, written
> to match this story's `✅ Complete` (verified) status as recorded in the epic — there is no pending
> implementation. (The parent epic itself remains `🔄 In Progress`; only this gating spike is complete.) The strongest
> validation of the spike's findings is that **every primitive it confirmed is now exercised in
> shipped code** (Epics 7–11 attached real steps to this spine); the as-built citations below point at
> those live usages.

## Status

accepted

**Review**: Findings folded into the epic AC and Integration Approach (epic §"Story 12.5", re-verification recorded 2026-06-04). The spike's output *is* the verification record.

**Review**: ✅ Important recommendations from `story.12.5.review.1.mastra-api-verification-spike.md` implemented 2026-06-11 (corrected `WorkspaceFilesystemResolver` export claim → re-exported type-only; clarified epic-vs-story completion status).

## Definition of Done - PASSED ✅

**Status:** ACCEPTED

All Definition of Done criteria verified:

✅ **Acceptance Criteria:** every required operator/export confirmed present and compatibly shaped against installed `@mastra/core 1.38.0`; the one API drift (`createRunAsync()` → `workflow.createRun()` async) and the three implementation clarifications recorded in the epic AC.
✅ **Integration Verification:** spike code removed/quarantined; no change to existing registrations (the `weatherAgent` composition was untouched).
✅ **Documentation:** findings recorded in the epic AC + Integration Approach; re-verification (2026-06-04) logged.
✅ **As-built confirmation:** all confirmed primitives are now live in `developStoryWorkflow` and its tools/agents (citations below).

**Story marked as ACCEPTED on:** 2026-06-04 *(re-verification date)*

## Story

**As a** workflow author,
**I want** every Mastra primitive this design depends on verified against the installed `@mastra/core`,
**so that** the composition is built on confirmed APIs rather than skill-text assumptions.

**Context:** at spike time no workflow existed in this repo, so `.branch()`, `.dountil()` / `.dowhile()`,
`.map()`, native `suspend()` / `run.resume()`, `stateSchema` / `setState()`, and agent
`structuredOutput` had not been exercised here — hence the gating spike before any composition is built.

## Acceptance Criteria

1. **Given** the installed `@mastra/core` (`^1.38.0`), **when** the operator/export check is run, **then** all of `.branch`, `.dountil` / `.dowhile`, `.map`, `.parallel` / `.foreach`, `.then` / `.commit` / `.sleep`, `suspend` / `run.resume` / `resumeSchema` / `bail`, `stateSchema` / `setState` / `getStepResult`, agent `structuredOutput`, and `options.onError` / `onFinish` are confirmed present and compatibly shaped.
2. **And** the `@mastra/core/workspace` subpath still exports the three load-bearing **values** `Workspace` / `LocalFilesystem` / `LocalSandbox` (`WorkspaceFilesystem` is type-only and `WorkspaceFilesystemResolver` is re-exported **type-only** — it cannot be used as a value, so the resolver is supplied structurally as an inline `({ requestContext }) => new LocalFilesystem(…)` function and no named import is required; Review #6).
3. **And** the implementation clarifications are recorded: (1) loop caps live in step + exit-condition code (no `.dountil maxIterations`); (2) `structuredOutput` results are read via `await result.object`; (3) runs are created via `workflow.createRun()` (async, returns `Promise<Run>`) — `createRunAsync()` was removed/renamed in 1.38.0; (4) `.branch` conditions are written mutually exclusive.

**Integration Verification (from epic):**

- IV1: spike code is removed/quarantined; no change to existing registrations.
- IV2: re-run against installed `1.38.0` (2026-06-04) — all required operators and the workspace exports present and compatibly shaped.

## Tasks / Subtasks

> Detailed verification methodology: [story.12.5.plan.mastra-api-verification-spike.md](story.12.5.plan.mastra-api-verification-spike.md)
>
> All tasks are checked because this is an as-built record of a completed, accepted spike. Each task
> lists the **as-built proof** — a live usage in shipped code that re-confirms the spike finding.

- [x] **Task 1: Verify the core workflow-builder operators against installed `@mastra/core 1.38.0` (AC: 1)**
  - [x] `createWorkflow({ id, inputSchema, outputSchema, stateSchema, options })` + `.then(...)` + `.commit()` — *as-built:* `developStoryWorkflow` is built this exact way [Source: src/mastra/workflows/develop-story/develop-story-workflow.ts:90-152]
  - [x] `.branch([[cond, step], …])` with mutually-exclusive (total-partition) conditions — *as-built:* the Stage-2 review-skip branch [Source: develop-story-workflow.ts:124-127]
  - [x] `.dountil(stepBody, async ({ state }) => predicate)` with loop caps in step code, not a `maxIterations` option — *as-built:* the bounded develop loop and QA loop [Source: develop-story-workflow.ts:140, 149; Story 10.3 / 10.4]
  - [x] `options.onFinish` / `options.onError` receiving `WorkflowFinishCallbackResult` / `WorkflowErrorCallbackInfo` — *as-built:* the composed cleanup + report-finalisation hooks [Source: develop-story-workflow.ts:2, 53-62, 95]
  - [x] `.map` / `.parallel` / `.foreach` / `.sleep` / `.dowhile` confirmed present in the builder surface (not all exercised yet — confirmed for downstream epics) [Source: epic AC §Story 12.5]

- [x] **Task 2: Verify suspend/resume, state, and step-result primitives (AC: 1)**
  - [x] `suspend()` / `run.resume()` / `resumeSchema` / `bail()` present and compatibly shaped — *as-built:* the suspend/resume round-trip and resume-detector gate [Source: src/mastra/workspace/develop-story/resume-run.ts:40-41, 56, 111; develop-story/steps/resume-detector-gate-step.ts]
  - [x] `stateSchema` / `setState()` / `getStepResult()` — *as-built:* the typed `developStoryStateSchema` and every step's `setState(...)` writes [Source: develop-story-workflow.ts:94; src/mastra/workflows/develop-story/state.ts]
  - [x] **API-drift finding:** `createRunAsync()` was removed/renamed → runs are created via `workflow.createRun()` (async, `Promise<Run>`); folded into the AC and Integration Approach — *as-built:* `createRun({ runId })` then `run.resume(...)` [Source: resume-run.ts:40-41, 111; cited `workflow.d.ts:254-260, 557-574`]

- [x] **Task 3: Verify the agent `structuredOutput` surface (AC: 1, 3)**
  - [x] Agent `structuredOutput` present; results read via `await result.object` (clarification recorded) — *as-built:* the seven structured-output analysis agents [Source: src/mastra/agents/develop-story/develop-output.ts, finalise-output.ts, qa-gate-output.ts (+ siblings); Story 9.7]

- [x] **Task 4: Verify the `@mastra/core/workspace` subpath value exports (AC: 2)**
  - [x] `Workspace` / `LocalFilesystem` / `LocalSandbox` exported as **values**; `WorkspaceFilesystem` is type-only; `WorkspaceFilesystemResolver` re-exported **type-only** (cannot be used as a value — supply the resolver structurally as `({ requestContext }) => new LocalFilesystem(…)`) — *as-built:* `LocalSandbox` is imported as a value and constructed [Source: src/mastra/workspace/develop-story/sandbox.ts:1, 41]; `WorkspaceSandbox` imported type-only [Source: src/mastra/tools/develop-story/run-tests-tool.ts:3; re-materialize.ts:7]
  - [x] **Runtime-shape follow-up flagged (not in this spike's scope):** resolver invocation timing, sandbox lifecycle, and `requestContext` propagation across suspend/resume MUST be verified by **extending this spike in global Epic 6** before implementation (remote sandboxes E2B/Modal/Daytona/Blaxel are separate, not-yet-installed packages) [Source: epic §Story 12.5 follow-up]

- [x] **Task 5: Record clarifications and quarantine the spike (AC: 1-3; IV1)**
  - [x] Record the four implementation clarifications in the epic AC: (1) loop caps in step/exit-condition code; (2) `await result.object`; (3) `workflow.createRun()` async; (4) mutually-exclusive `.branch` conditions [Source: epic AC §Story 12.5]
  - [x] Remove/quarantine the spike code — no change to existing registrations; the `weatherAgent` composition untouched (IV1) [Source: epic Integration Verification §Story 12.5]
  - [x] Re-run the check on the next `@mastra/core` bump — the dependency stays at `^1.38.0`; this gate re-runs on any version move [Source: epic AC §Story 12.5]

## Dev Notes

### Previous Story Insights

This is the **first** story of Epic 12 in execution order (the gating spike — "run first"), so there is no
prior story in this epic. Its findings became the precondition for every subsequent story: 12.1 (skeleton +
schema), 12.2 (resolve), 12.3 (lite-mode), 12.4 (registration), and — because the `develop-story-workflow`
PRD shipped out of numeric order — Epics 7–11, which all attached real steps to the spine this spike cleared
[Source: epic §Implementation-state note; epic §Sequencing].

### Architecture & Mechanism (what a spike is, here)

A spike produces a **verification finding**, not a shipped artifact. The deliverable is the confirmed API
surface recorded in the epic AC, plus the decision to proceed building on `@mastra/core 1.38.0`. The spike
code itself is quarantined (IV1) — so unlike a normal story there is no `File List` of added source. The
as-built proof is instead that the confirmed primitives are now **live** in the shipped composition:

- **Builder operators** (`createWorkflow`/`.then`/`.branch`/`.dountil`/`.commit`, `options.onFinish/onError`) → `develop-story-workflow.ts` [Source: develop-story-workflow.ts:90-152].
- **Suspend/resume/state** (`createRun`/`run.resume`/`setState`/`stateSchema`) → the resume entrypoint + resume gate [Source: resume-run.ts; state.ts; resume-detector-gate-step.ts].
- **Agent `structuredOutput`** (`await result.object`) → the structured-output analysis agents [Source: agents/develop-story/*-output.ts; Story 9.7].
- **Workspace value exports** (`LocalSandbox` etc.) → the per-run sandbox [Source: workspace/develop-story/sandbox.ts:1, 41].

### Key Findings (the spike's actual output)

1. **All required operators present and compatibly shaped** against installed `1.38.0` — `.branch`, `.dountil`/`.dowhile`, `.map`, `.parallel`/`.foreach`, `.then`/`.commit`/`.sleep`, `suspend`/`run.resume`/`resumeSchema`/`bail`, `stateSchema`/`setState`/`getStepResult`, agent `structuredOutput`, `options.onError`/`onFinish` [Source: epic AC §Story 12.5].
2. **One API drift:** `createRunAsync()` → `workflow.createRun()` (async, `Promise<Run>`). Folded into the AC + Integration Approach [Source: epic AC; resume-run.ts:40-41].
3. **Loop caps are code, not config:** there is no `.dountil maxIterations` — caps live in step + exit-condition code (drove the Story 10.3/10.4 design) [Source: epic AC; develop-story-workflow.ts:128-149].
4. **`structuredOutput` read pattern:** `await result.object` [Source: epic AC; Story 9.7].
5. **`.branch` conditions must be mutually exclusive** — `.branch` runs *every* matching arm, so the predicates form a total partition (Story 10.2's review-skip is written this way) [Source: epic AC; develop-story-workflow.ts:118-127].
6. **Workspace subpath exports three values** (`Workspace`/`LocalFilesystem`/`LocalSandbox`); `WorkspaceFilesystem` type-only; `WorkspaceFilesystemResolver` re-exported type-only (supply the resolver structurally) [Source: epic AC §Story 12.5; sandbox.ts:1].
7. **Runtime-shape of the workspace/sandbox/`requestContext` surface is NOT settled by this spike** — only the *export presence* and constructor `filesystem` acceptance are confirmed. Resolver timing, sandbox lifecycle, and `requestContext` propagation across suspend/resume are deferred to an **Epic 6 spike extension** [Source: epic §Story 12.5 follow-up].

### Data Models

No data model is created by this story — it is a read-only verification spike. The `stateSchema` it
*confirmed available* is defined later in Story 12.1 (`developStoryStateSchema`) [Source: src/mastra/workflows/develop-story/state.ts].

### File Locations

- **No source files added** — spike code quarantined (IV1) [Source: epic Integration Verification §Story 12.5].
- The findings live in the **epic AC** (`epic.12.workflow-foundation-and-state-model.md` §"Story 12.5") and are re-confirmed by the live usages cited throughout these Dev Notes.

### Testing

- A spike is not unit-tested; its "test" is the operator/export presence check against the installed package, recorded in the epic AC and re-run on each `@mastra/core` bump [Source: epic AC §Story 12.5].
- The downstream confirmation is the green `tsc --noEmit` + `mastra build` of every story (7.x–11.x) that built on the confirmed surface — those passing builds re-prove the API contract continuously [Source: tech-stack.md §Tooling; sibling story DoDs].
- **Strip-types note:** `@mastra/core` does not load under `node --experimental-strip-types`, so workflow/step files are verified by `tsc`, not `node:test` — a constraint discovered through this spine's work [Source: docs/architecture/concepts/coding-standards.md; project memory — test-runner-strip-types-constraints].

### Manual Testing Steps

**Prerequisites**: Repo deps installed; Node ≥22.13; `@mastra/core` resolving to `1.38.0` (`git show HEAD:package-lock.json | grep -A2 '"@mastra/core"'`).

**Navigation Path** (headless — no UI; this is a dependency/API check):

1. Confirm the installed version: `npm ls @mastra/core` → `1.38.0` (or the lockfile-resolved version).

**Verification Steps** (re-run this gate on any `@mastra/core` bump):

- **AC1 (operators present):** in a scratch TS file, type-reference `createWorkflow(...).then().branch().dountil().commit()` and the `options.onFinish/onError` callback shapes → `npx tsc --noEmit` is clean (the builder surface type-checks). Confirm `.map`/`.parallel`/`.foreach`/`.sleep`/`.dowhile` resolve on the builder type.
- **AC1 (suspend/resume/state):** type-reference `workflow.createRun({ runId })` → `run.resume({ requestContext, resumeData })`, and `setState`/`getStepResult`/`resumeSchema`/`bail` → clean `tsc`.
- **AC2 (workspace exports):** `import { Workspace, LocalFilesystem, LocalSandbox } from '@mastra/core/workspace'` resolves as **values**; `import type { WorkspaceFilesystem }` is type-only; `WorkspaceFilesystemResolver` resolves **type-only** (`import type` succeeds, value import fails — supply `({ requestContext }) => new LocalFilesystem(…)` structurally).
- **AC3 (clarifications):** confirm there is no `.dountil(step, cond, { maxIterations })` option; confirm an agent `structuredOutput` result is read via `await result.object`; confirm `workflow.createRun()` is async and `createRunAsync()` is absent.
- **IV1 (quarantine):** confirm no spike scratch file remains in `src/`; the `weatherAgent` composition is unchanged (Studio → Weather Agent still answers).

**Edge Cases / Key Risks**:

- **Version drift** — this whole gate is version-pinned to `1.38.0`. Any `@mastra/core` bump can move operator shapes (the `createRunAsync` → `createRun` drift is the precedent). Re-run the entire check on bump before trusting downstream code.
- **Workspace runtime shape is unverified here** — export presence ≠ runtime behaviour. Do not assume resolver-timing / sandbox-lifecycle / `requestContext`-across-resume from this spike; that needs the Epic 6 extension.
- **`.branch` non-exclusivity** — `.branch` runs every matching arm; a non-partition predicate set silently runs multiple arms. Always write conditions as a total partition.

### Rollback Plan

- **What to revert:** nothing in source — the spike added no shipped code (quarantined per IV1). This story doc and its plan file are the only artifacts.
- **Revert steps:** delete the story directory if this as-built record is not wanted. No code, migration, store, or registration change is involved.
- **Impact of rollback:** loss of the retroactive verification record only; the live composition (which independently re-proves the API surface by building green) is unaffected.
- **Rollback complexity:** **Trivial** (delete docs). No data mutation, no migration.

### Technical Constraints

- **Version-pinned API contract:** `@mastra/core ^1.38.0`, lockfile-authoritative (`git show HEAD:package-lock.json`); re-run this gate on any bump [Source: tech-stack.md §Frameworks & libraries].
- **ESM, ES2022, bundler resolution, `tsc --noEmit` (type-check only — the Mastra bundler emits)** [Source: tech-stack.md §Languages].
- **Additive only:** the spike must not alter the existing `weatherAgent` / composite-store / `PinoLogger` / `Observability` / `MastraEditor` registration (CR1 / NFR5) [Source: epic §Compatibility Requirements].
- **ADR 0001 invariants** govern what the confirmed primitives are *used for*: the engine owns lifecycle, tools/agents stay pure, state reconstructs from artifacts, mutating side-effects are idempotent and single-owned [Source: docs/architecture/decisions/adr.0001.pipeline-lifecycle-and-side-effect-ownership.md].

## Change Log

| Date       | Version | Description                                                                                          | Author   |
| ---------- | ------- | ---------------------------------------------------------------------------------------------------- | -------- |
| 2026-05-30 | 0.1     | Spike executed — operator/export check against installed `@mastra/core 1.38.0`                       | Dev      |
| 2026-06-04 | 0.2     | Re-verified against `1.38.0`; `createRunAsync()` → `workflow.createRun()` drift folded into epic AC  | Dev      |
| 2026-06-11 | 1.0     | As-built story record created by Scrum Master (retroactive — matches epic ✅ Complete status)        | SM Agent |
| 2026-06-11 | 1.1     | Review fixes: `WorkspaceFilesystemResolver` → re-exported type-only (was "not re-exported"); clarified epic-vs-story completion status | Review-Story |

## Dev Agent Record

### Agent Model Used

claude-opus-4-8[1m] (as-built record authoring); original spike executed 2026-05-30, re-verified 2026-06-04.

### Debug Log References

- Installed version check: `@mastra/core` resolves to `1.38.0` (lockfile-authoritative).
- API drift caught: `createRunAsync()` absent → `workflow.createRun()` (async, `Promise<Run>`).
- Downstream re-confirmation: every Epic 7–11 story builds green (`tsc --noEmit` exit 0, `mastra build` OK) on the confirmed surface.

### Implementation Summary

Verified every Mastra primitive the `develop-story-workflow` design depends on against installed
`@mastra/core 1.38.0`: the workflow-builder operators (`createWorkflow`/`.then`/`.branch`/`.dountil`/`.dowhile`/`.map`/`.parallel`/`.foreach`/`.sleep`/`.commit`), suspend/resume/state
(`suspend`/`run.resume`/`resumeSchema`/`bail`/`stateSchema`/`setState`/`getStepResult`), agent
`structuredOutput`, the workflow `options.onError`/`onFinish` hooks, and the `@mastra/core/workspace`
value exports (`Workspace`/`LocalFilesystem`/`LocalSandbox`). Recorded four implementation clarifications
and one API drift (`createRunAsync()` → `workflow.createRun()`) into the epic AC, then quarantined the
spike code with no change to existing registrations.

### Deferred Work

- **Workspace runtime-shape verification** — resolver invocation timing, sandbox lifecycle, and `requestContext` propagation across suspend/resume are deferred to a **spike extension in global Epic 6**; this story confirms export *presence* and constructor `filesystem` acceptance only.
- **Re-run on version bump** — the gate re-runs whenever the committed lockfile moves `@mastra/core` off `1.38.0`.

### File List

**Added:** none (spike code quarantined per IV1). This story doc + its plan file are the only artifacts.

**Modified:** `epic.12.workflow-foundation-and-state-model.md` (findings + re-verification recorded in the epic AC — performed at spike time, not by this as-built record).

## QA Handoff

**Completed**: 2026-06-04
**Developer**: Dev (spike)
**Branch**: n/a (spike — no feature branch; code quarantined)
**PR**: n/a

### Summary of Changes

No source change. The spike confirmed the `@mastra/core 1.38.0` API surface the entire pipeline builds on,
recorded the findings + one API drift + four clarifications into the epic AC, and quarantined its code.

### Testing Instructions for QA

Re-run the version-pinned gate (see Dev Notes → Manual Testing Steps): confirm `@mastra/core` → `1.38.0`,
the builder/suspend-resume/state operators type-check, the workspace subpath exports the three values, and
no `createRunAsync()` / `.dountil maxIterations` exists. The continuous proof is that every downstream story
builds green on the confirmed surface.

### Areas Requiring Special Attention

- **Workspace runtime shape** is NOT verified by this spike — defer to the Epic 6 extension.
- **Version drift** — the entire gate is pinned to `1.38.0`; re-run on any bump.

### Known Limitations

- Export-presence only for the workspace/sandbox surface; runtime behaviour pending the Epic 6 spike extension.
- No automated regression guards the operator surface beyond downstream stories' `tsc`/`mastra build` passing.

### QA Prerequisites Checklist

- [x] All acceptance criteria implemented (verification recorded in epic AC)
- [x] Unit tests written and passing (n/a — spike; downstream `tsc`/build re-prove the surface)
- [x] Integration tests passing (if applicable) (n/a — spike)
- [x] Code review completed and approved (findings folded into epic AC, Review #6)
- [x] PR merged to develop branch (n/a — spike quarantined, no PR)
- [x] No console.log statements or debugging code left in (spike code removed)
- [x] CI/CD pipeline passing (downstream stories build green on the confirmed surface)

## QA Report

**QA Status**: ✅ PASS (spike accepted — findings recorded in epic AC, re-verified 2026-06-04)

## Bug Reports

### Open Bugs

[No open bugs]

### In QA Verification

[No bugs in verification]

### Closed Bugs

[No closed bugs]
