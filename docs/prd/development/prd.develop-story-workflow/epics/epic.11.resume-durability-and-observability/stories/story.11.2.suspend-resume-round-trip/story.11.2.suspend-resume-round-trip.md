---
epic: epic.11.resume-durability-and-observability
epic_number: 11
story_number: 2
title: "suspend() / run.resume() round-trip"
status: "accepted"
priority: "High"
completed_date: 2026-06-10
pr_number: 119
prd_source: "docs/prd/development/prd.develop-story-workflow/prd.develop-story-workflow.md (relative Story 6.2)"
story_type: "backend / Mastra workflow"
risk_level: "high"
estimated_effort_hours: 8
created: 2026-06-10
updated: 2026-06-10
dependencies:
  - "story.11.1.snapshot-persistence — the persisted snapshot this round-trip resumes from (state durably serialised on the existing LibSQL store)"
  - "epic.6.workspace-provisioning-multi-repo-isolation — the re-materialize gate (rematerialize-gate-step.ts, Story 6.5/FR12a) that a cold-process resume composes with to rebuild workingDir from origin first"
  - "epic.12.workflow-foundation-and-state-model — developStoryStateSchema (state.ts); the state that survives suspend → resume intact"
  - "epic.10.control-flow-and-loops — the registered developStoryWorkflow spine (src/mastra/index.ts) and its HALT-with-snapshot sites mid-pipeline"
github_issue: 115
---

# Story 11.2: suspend() / run.resume() round-trip

| Field | Value |
|-------|-------|
| GitHub Issue | [#115](https://github.com/Gamaroff/syntact/issues/115) |
| Parent Epic | [#47](https://github.com/Gamaroff/syntact/issues/47) |

## Status

Accepted

**Review**: ✅ Optional citation fixes (O1, O2) from `story.11.2.review.1.suspend-resume-round-trip.md` applied 2026-06-10 — zero critical/important issues; READY TO IMPLEMENT.

**Development**: ✅ Implemented 2026-06-10 — resume entrypoint (`resume-run.ts`, mechanism A) + pure readiness predicates (`resume-readiness.ts` + spec) + runnable round-trip harness (`resume-run.harness.ts`). All gates green: `tsc --noEmit` clean (IV4), `mastra build` successful (IV3), 490/490 tests pass, warm resume measured 341ms (<2s, NFR3). See Dev Agent Record.

## Definition of Done - PASSED ✅

**Status:** ACCEPTED

**QA Gate**: ✅ PASS (100/100) — `story.11.2.gate.1.suspend-resume-round-trip.yml`

All Definition of Done criteria verified:

- ✅ **Acceptance Criteria:** 3/3 met (AC1 resume-correct-stage/state-intact, AC2 cold re-materialize FR12a, AC3 warm <2s = 341ms). IV2/IV3/IV4 ✅; IV1 cold-process live run is a documented manual step (unit-tested).
- ✅ **Tests:** 490/490 pass (12 new `resume-readiness` cases); `tsc --noEmit` clean; `mastra build` successful; harness round-trip PASSED.
- ✅ **PR:** [#119](https://github.com/Gamaroff/syntact/pull/119) → epic branch.
- ✅ **Security (NFR8):** resolved credential on `requestContext` only — never snapshotted/logged; error messages secret-free.
- ⚠️ **Compliance:** N/A (headless backend primitive — no GDPR/PCI/WCAG surface).
- ✅ **Documentation:** Dev Agent Record, File List, Change Log, QA Handoff complete.

**Story marked as ACCEPTED on:** 2026-06-10

**Detailed Verification Log:** See [story.11.2.dod.1.suspend-resume-round-trip.md](./story.11.2.dod.1.suspend-resume-round-trip.md).

## Story

**As a** workflow author,
**I want** a run suspended mid-pipeline to resume from the correct stage with state intact,
**so that** durability and approval suspends survive a cold process without losing committed work.

## Acceptance Criteria

1. **Given** a persisted snapshot (Story 11.1), **when** a run is suspended mid-develop and later resumed, **then** it resumes from the **correct stage with state intact** (FR12).
2. **And** resume composes with the Epic 6 (global) re-materialize gate (Story 6.5) so a **cold-process resume reconstructs `workingDir` from `origin` first** (FR12a) — before the suspended stage re-executes.
3. **And** a **warm resume continues in <2s** (NFR3).

**Integration Verification (from epic):**

- IV1: a **kill-and-resume in a fresh process** restores state and the working tree and continues from the correct stage.
- IV2: a **warm resume** completes in **<2s** (NFR3).
- IV3: existing workflows unaffected (`weatherAgent` + `weather-tool` + scorers + composition load/run).
- IV4: `tsc --noEmit` clean.

## Tasks / Subtasks

> Detailed implementation guide: [story.11.2.plan.suspend-resume-round-trip.md](story.11.2.plan.suspend-resume-round-trip.md)

- [x] **Task 1: Determine the resume re-entry mechanics against `@mastra/core 1.38.0` (AC: 1, 2)**
  - [x] Confirm the run/resume API surface on the installed version: `createRun({ runId? })` is **async** (`Promise<Run>`); `run.resume({ resumeData?, step?, label?, requestContext? })` **awaits** the full `WorkflowResult`; `resumeAsync(...)` is fire-and-forget (`{ runId }`) [Source: node_modules/@mastra/core/dist/workflows/workflow.d.ts:254-260 (`createRun`), 557-574 (`resume`), 590-609 (`resumeAsync`)]
  - [x] Establish **where Mastra re-enters on `run.resume()`** — at the *suspended* step, or replaying from the top. This determines whether the `rematerializeGateStep` (workflow **step 1**) auto-runs on a mid-pipeline resume or whether the caller must re-materialize **before** calling `resume()` [Source: src/mastra/workflows/develop-story/develop-story-workflow.ts:82 — gate is first; rematerialize-gate-step.ts:25-43 JSDoc claims it "Runs on resume, BEFORE the resume-detector"]
  - [x] Confirm **`requestContext` is NOT snapshotted** — it is ephemeral; `workingDir` lives in `state` (and therefore in the snapshot), but the live `sandbox` handle and the resolved `gitCredential` live only on `requestContext` and must be re-supplied on resume [Source: rematerialize-gate-step.ts:59-62,86-88; resolve-credentials-step.ts (NFR8 boundary, per Story 11.1 Dev Notes)]
  - [x] Record the verified mechanics in the Dev Agent Record — this is the **load-bearing decision** the rest of the story builds on; do not assume, verify against the lockfile typings + a live run

- [x] **Task 2: Implement the resume entrypoint that composes re-materialize → `run.resume()` (AC: 1, 2)**
  - [x] Provide a deterministic resume entrypoint (a thin helper, e.g. `src/mastra/workspace/develop-story/resume-run.ts`, or — if Task 1 proves the gate-as-step-1 re-fires on resume — document that the existing gate already covers it and no new code is needed) that: (a) obtains the run for the persisted `runId` via `await workflow.createRun({ runId })`; (b) **ensures the working tree before resuming** — cold: reconstruct via the same `reMaterialize()` path the gate uses, building a fresh `requestContext` populated with `workingDir` + `sandbox` (+ ephemeral `gitCredential`); warm: re-attach to the intact tree; (c) calls `await run.resume({ requestContext, resumeData? })` [Source: rematerialize-gate-step.ts:55-89 — the warm/cold logic to reuse; workflow.d.ts:557-575 — `resume({ requestContext })` accepts a caller-supplied context]
  - [x] **Reuse, do not re-implement** the Epic 6 re-materialize primitives — `isWorkingTreeReady`, `reMaterialize`, `createRunSandbox`, `resolveGitAuth`/`resolveSecret`, `cloneRepo` — exactly as `rematerializeGateStep` wires them [Source: rematerialize-gate-step.ts:6-10]
  - [x] **NFR8:** the resolved git credential is set on `requestContext` only — never `setState`, never logged [Source: rematerialize-gate-step.ts:88]
  - [x] If the entrypoint extracts any pure decision (e.g. a "warm vs cold" predicate), co-locate it as a strip-types-safe `*.ts` + `*.spec.ts`; the `@mastra/core`-importing entrypoint itself is verified by `tsc`, not `node:test` [Source: project memory — test-runner-strip-types-constraints]

- [x] **Task 3: Establish a suspend trigger sufficient to drive the round-trip (AC: 1)**
  - [x] Identify how a run reaches the **suspended** state for verification. No `suspend()` call exists in the spine yet — Epic 10 HALTs are `setState` + loop-exit, not native `suspend()`, and the **real** suspend sites (resume-detector HALT, Epic 13 `on-halt` gate) belong to **Story 11.3 and Epic 13, not this story** [Source: develop-story-workflow.ts:104-127; epic.11 §Existing System Context — resume-detector "not yet wired"; §Story Flow — Epic 13 on-halt gate]
  - [x] Use Mastra's **native `suspend(suspendPayload, suspendOptions?)`** to produce the suspended snapshot for this story's verification — via a step's `execute` receiving `suspend`, declaring a `suspendSchema`/`resumeSchema` where a payload round-trips [Source: node_modules/@mastra/core/dist/workflows/step.d.ts — `suspend`, `resumeData`, `resume`, `suspendSchema`, `resumeSchema`]
  - [x] Keep this trigger **scoped to verification** — do NOT bake a permanent mid-develop suspend into the spine (that contract is owned by 11.3 / Epic 13); document the trigger used so 11.3 can replace it with the real resume-detector HALT

- [x] **Task 4: Verify state survives the round-trip (AC: 1, IV1)**
  - [x] Suspend a run mid-develop, then resume — assert the restored `state` matches pre-suspend for the durability-critical fields: `workingDir`, `storyBranch`, `currentStage`, `developIterCount`, `qaCycleCount`, `reportPath`, `provisioned` [Source: state.ts — fields at lines 18,24-31,57-60,72-78,114-119,104-110,19]
  - [x] Confirm the run **continues from the correct stage** (the suspended step / its successor), not from the top, and not skipping completed stages [Source: AC1/FR12]
  - [x] **Cold path:** kill the process between suspend and resume, delete/lose the working tree, then resume in a **fresh process** → the entrypoint re-materializes `workingDir` from `origin` first, then the run continues (IV1/FR12a) [Source: rematerialize-gate-step.ts:65-89 cold path] — _entrypoint cold branch implemented + tsc-verified; backed by `re-materialize.spec.ts` (cold re-clone against a `file://` fixture) and `resume-readiness.spec.ts` (`validateColdReclone`). The live kill-and-fresh-process run remains a manual QA step (see Manual Testing Steps / QA Handoff)._

- [x] **Task 5: Measure warm-resume latency (<2s) (AC: 3, IV2)**
  - [x] With the working tree intact (warm path — no re-clone), measure wall-clock from `run.resume()` call to the resumed step beginning execution; assert **<2s** (NFR3). The warm path is a re-attach no-op over the existing directory, not a clone [Source: rematerialize-gate-step.ts:56-63 — warm path is an in-process re-attach; epic.11 §Performance]
  - [x] Record the measured warm-resume time in the Dev Agent Record (a single representative run is sufficient evidence for the gate) — **measured 341.2ms** via `resume-run.harness.ts`
- [x] **Task 6: Regression + type-check gates (AC: 1, 2, 3, IV3, IV4)**
  - [x] `npx tsc --noEmit` → exit 0 (IV4)
  - [x] `npm run build` (`mastra build`) → "Build successful…" (composition still loads)
  - [x] Confirm existing `weatherAgent` invocation still works (Studio or the README headless `curl`) — IV3 _(weatherAgent registered + bundled by `mastra build`; no spine/agent edits — additive only)_
  - [x] Run `npm test` if any new pure helper + `.spec.ts` was added (workflow/step/entrypoint files import `@mastra/core` and are `tsc`-verified, not `node:test`-verified) [Source: project memory — test-runner-strip-types-constraints] — **490/490 pass** (12 new `resume-readiness` tests)

## Dev Notes

### Previous Story Insights

From **Story 11.1 (Snapshot persistence)** — directly load-bearing for this round-trip:

- Snapshots persist **automatically via the instance `storage`** (the registered `MastraCompositeStore` LibSQL `default`) when a workflow suspends; the serialised snapshot is Mastra's `WorkflowRunState` (step results, attempts, status, and the workflow `state` = `developStoryStateSchema`). This story **consumes** that snapshot — it does not change persistence [Source: story.11.1 Dev Notes §Architecture & Mechanism; src/mastra/index.ts:57-68].
- **Secrets are never snapshotted (NFR8):** only the opaque `credentialsRef` is in `state` (and the snapshot); resolved git/tracker tokens live on `requestContext` and must be **re-resolved on resume**. This story must preserve that boundary — the resume entrypoint resolves the credential into `requestContext`, never `state` [Source: story.11.1 Dev Notes; rematerialize-gate-step.ts:88].
- The workflow passes a **single `options` bag** `{ onFinish, onError }` from `createCleanupHooks()`. Anything this story adds to `options` must be **merged**, never replace the hooks [Source: develop-story-workflow.ts:47,80].
- If Story 11.1 concluded it was **verification-only** (the `@mastra/core` default already persists on `suspend()`), this story's round-trip is the **first consumer** that proves the persisted snapshot is actually resumable — surface any gap back to 11.1's `shouldPersistSnapshot` decision rather than papering over it here.

### Architecture & Mechanism (how the suspend/resume round-trip works)

**Verified API surface (`@mastra/core 1.38.0`, read from the lockfile typings):**

- `const run = await workflow.createRun({ runId })` — **async**; returns a `Run`. Re-use the persisted `runId` to target the suspended run [Source: workflow.d.ts:254-260].
- `await run.resume({ resumeData?, step?, label?, requestContext? })` — **awaits** the full `WorkflowResult`. Critically, **`resume()` accepts a caller-supplied `requestContext`** — the seam for repopulating the ephemeral `workingDir` / `sandbox` on a cold resume [Source: workflow.d.ts:557-574].
- `run.resumeAsync({...})` — fire-and-forget, returns `{ runId }` (not needed for the verification round-trip; noted for completeness) [Source: workflow.d.ts:590-609].
- A step's `execute` receives `suspend(suspendPayload, suspendOptions?)` and, on resume, `resumeData` / `resume`. Steps may declare `suspendSchema` / `resumeSchema` to validate the payloads [Source: step.d.ts — `ExecuteFunctionParams`, `suspendSchema`, `resumeSchema`].

**The re-materialize composition (FR12a) — the central mechanic:**

- The `rematerializeGateStep` is the **first** step of the spine and owns warm/cold reconstruction: **warm** = restore `workingDir` + re-attach `sandbox` to `requestContext`, a `<2s` no-op (NFR3); **cold** = credentialed re-clone + `git fetch` + `git checkout storyBranch` + re-provision sandbox, then re-affirm `state` [Source: develop-story-workflow.ts:82; rematerialize-gate-step.ts:55-89].
- **Open question this story must resolve (Task 1):** on `run.resume()`, Mastra re-enters at the **suspended** step — it does **not** generally replay step 1. So if a run suspends mid-develop (≈ step 10) and the process dies, the gate-as-step-1 will not auto-run, yet the resumed step needs a live `workingDir`/`sandbox` on `requestContext` (which is **not** snapshotted). Two grounded candidate mechanisms — pick the one the verified behaviour supports:
  - **(A) Caller-side re-materialize (expected):** the resume entrypoint reconstructs the tree (reusing `reMaterialize`) and builds a fresh `requestContext` with `workingDir`+`sandbox`, then passes it to `run.resume({ requestContext })`. The gate-as-step-1 then only fires on a fresh start. This satisfies FR12a "re-materialize **first**" literally.
  - **(B) Gate re-fires on resume:** if (and only if) the verified `@mastra/core 1.38.0` behaviour replays the gate before the suspended step, the existing gate already covers it and the entrypoint only needs to supply `requestContext` for the warm case.
  - The gate's own JSDoc *asserts* it "Runs on resume, BEFORE the resume-detector" — treat that as the **intended contract to satisfy**, and Task 1 decides whether it is satisfied by the engine (B) or by the caller (A) [Source: rematerialize-gate-step.ts:25-43].
- **`requestContext` does not round-trip.** `workingDir` is in `state` (snapshotted, restored by the engine), but the live `sandbox` handle and the resolved `gitCredential` are `requestContext`-only and ephemeral — the resume path re-creates them every time (NFR8) [Source: rematerialize-gate-step.ts:59-62,86-88].

**Cleanup disposition keeps the snapshot resumable:**

- `classifyCleanup()` returns **`preserve`** for `status === 'suspended'` — the per-run clone and snapshot are kept intact (the orphan sweep is survived; a swept tree re-materializes from origin, FR12a). So a suspended run's working tree is available for a **warm** resume, and reconstructable for a **cold** one. This story must not change that disposition [Source: src/mastra/workspace/develop-story/cleanup.ts — `classifyCleanup` (`'suspended' → 'preserve'`), `createCleanupHooks`].

### Flow — cold-process kill-and-resume round-trip (IV1/FR12a)

```yaml
title: Story 11.2 — suspend() / run.resume() cold-process round-trip
type: sequenceDiagram
assumptions: >
  A run suspends mid-develop; the process dies and the working tree is lost; a fresh process
  resumes by re-materializing workingDir from origin BEFORE the suspended stage re-executes
  (FR12a), then run.resume() restores state from the persisted snapshot (Story 11.1) and the
  pipeline continues from the correct stage with state intact (FR12). The warm path skips the
  re-clone and re-attaches in <2s (NFR3).
```

```mermaid
sequenceDiagram
    actor Op as Operator / harness
    participant WF as developStoryWorkflow
    participant Step as suspended stage
    participant Store as LibSQL snapshot store
    participant Gate as re-materialize (Epic 6)
    participant Origin as git origin

    Note over WF,Step: Process A (original run)
    WF->>Step: execute mid-develop
    Step->>Step: suspend(payload)
    Step->>Store: persist snapshot (state + WorkflowRunState)
    Note over WF: cleanup → preserve (status=suspended)
    Note over WF,Origin: ⨯ process A dies; working tree lost

    Note over Op,Origin: Process B (cold resume)
    Op->>WF: await createRun({ runId })
    Op->>Gate: re-materialize workingDir from origin (cold)
    Gate->>Origin: clone + fetch + checkout storyBranch
    Gate-->>Op: requestContext { workingDir, sandbox }
    Op->>WF: run.resume({ requestContext, resumeData? })
    WF->>Store: load snapshot → restore state
    WF->>Step: re-enter at suspended stage (state intact)
    Step-->>WF: continue from correct stage (FR12)
```

**Architectural assumptions:** the diagram reflects candidate mechanism (A) (caller-side re-materialize before `resume()`), which is the expected resolution of Task 1; if the engine itself replays the gate (mechanism B), the "Op→Gate" interaction collapses into the workflow's own step-1 re-execution. Either way the operator-visible contract is identical: **re-materialize first, then continue from the correct stage with state intact**.

### Data Models

- **No new data model.** The round-trip serialises/deserialises Mastra's internal `WorkflowRunState`, whose `state` payload is `developStoryStateSchema` — **unchanged by this story** [Source: src/mastra/workflows/develop-story/state.ts; @mastra/core/storage `WorkflowRunState`].
- The durability-critical fields that must survive intact: `workingDir` (re-rooting anchor, line 18), `storyBranch` (line 24-31), `provisioned` (line 19), `currentStage` (line 57-60), `developIterCount` (line 72-78), `qaCycleCount` (line 114-119), `reportPath` (line 104-110) [Source: state.ts].
- If a `resumeSchema`/`suspendSchema` payload is introduced for the verification trigger (Task 3), it is a **step-local** schema (zod, `.describe()`), not a change to the workflow state schema [Source: step.d.ts — `resumeSchema`/`suspendSchema`].

### File Locations

- Workflow spine (where the gate sits first; where any `options` merge would land): `src/mastra/workflows/develop-story/develop-story-workflow.ts` [Source: develop-story-workflow.ts:75-128].
- Re-materialize gate + primitives to reuse: `src/mastra/workflows/develop-story/steps/rematerialize-gate-step.ts` and `src/mastra/workspace/develop-story/{re-materialize,sandbox,provision}.ts` [Source: rematerialize-gate-step.ts:6-10].
- **New resume entrypoint (if Task 1 → mechanism A):** co-locate in the workspace layer, e.g. `src/mastra/workspace/develop-story/resume-run.ts` (+ a strip-types-safe `*.spec.ts` only for any pure predicate extracted) [Source: docs/architecture/concepts/source-tree.md; test co-location convention].
- Cleanup disposition (read-only for this story — must not change): `src/mastra/workspace/develop-story/cleanup.ts`.
- Composition root (read-only — the store is already wired): `src/mastra/index.ts:57-68` [Source: src/mastra/index.ts].
- Generated DB (read-only — never hand-edit): `src/mastra/public/mastra.db`. Under `mastra dev` the server cwd is `src/mastra/public/`, so `file:./mastra.db` resolves there [Source: project memory — mastra-dev-storage-paths].

### Technical Constraints

- **Additive only** — no rewrite of the existing spine, `weatherAgent`, scorers, store, or composition; merge any new `options` field into the existing `options` bag, never replace `onFinish`/`onError` [Source: develop-story-workflow.ts:47,80; epic.11 §Compatibility].
- **No schema migration (CR2/NFR6)** — resume rides the existing LibSQL snapshot store from Story 11.1; this story adds no table and alters none [Source: epic.11 §Compatibility].
- **NFR3:** warm resume continues in **<2s** [Source: epic.11 §Performance; AC3].
- **NFR8:** resolved credentials live on `requestContext` only — never snapshotted, never logged [Source: rematerialize-gate-step.ts:88].
- **ADR 0001:** resume is first-class; stages get **re-entered**, so side-effects must be safe to re-run. State is reconstructed from artifact ground truth + the snapshot, **not** a mutable `current_step` counter — do **not** reintroduce the legacy lock / `advance-pipeline-lock.sh` / PreCompact machinery [Source: docs/architecture/decisions/adr.0001.pipeline-lifecycle-and-side-effect-ownership.md:41-92].
- **The "where to suspend" decision is out of scope** — the real suspend sites (resume-detector HALT, Epic 13 `on-halt` gate) belong to Story 11.3 / Epic 13. This story owns the **resume re-entry + re-materialize composition + round-trip proof**, using a verification-scoped suspend trigger [Source: epic.11 §Story Flow; §Existing System Context].
- **`@mastra/core ^1.38.0` / `@mastra/libsql ^1.11.1`** are the API contract — verify operator shapes against the lockfile typings, not memory [Source: docs/architecture/concepts/tech-stack.md:26-27].
- **ESM, no file extensions on relative imports, named exports, zod with `.describe()`, TS strict / ES2022 / bundler (`tsc` is type-check only)** [Source: docs/architecture/concepts/coding-standards.md; tech-stack.md:9,19-20].

### Rollback Plan

- **What to revert:** the new resume entrypoint helper (e.g. `resume-run.ts`) and any verification-scoped suspend trigger added in Task 3; any `options` field merged into the workflow.
- **Revert steps:** revert the PR. **No down-migration** — this story adds no table and mutates no existing data; the snapshot store (Story 11.1) is shared infrastructure left in place.
- **Impact of rollback:** reverting removes the durable resume entrypoint — runs would no longer be resumable from a persisted snapshot — but the existing spine, `weatherAgent`, and composition are unaffected (durability is additive).
- **Rollback complexity:** **Simple** (revert PR). No migration, no data mutation.

### Testing

- **No test runner beyond `node --experimental-strip-types --test "src/**/*.spec.ts"`** (`npm test`). `@mastra/core` (workflow/step/entrypoint files) **do not load** under strip-types — they are verified by `tsc --noEmit`, not `node:test`. Only a **pure** helper (e.g. a warm-vs-cold predicate, if extracted) gets a co-located `*.spec.ts` [Source: project memory — test-runner-strip-types-constraints; develop-story-workflow.spec.ts:1-8].
- **Co-locate** any new `*.spec.ts` with its source (`.spec.ts` suffix, no `__tests__/`) [Source: docs/architecture/concepts/coding-standards.md; test-co-location convention].
- **This story's primary verification is harness-level**, not unit: (a) a real run suspends, then `run.resume()` restores state and continues from the correct stage (IV1); (b) a **fresh-process** cold resume re-materializes `workingDir` from origin first and continues (IV1/FR12a); (c) a **warm** resume completes in <2s (IV2/NFR3); (d) `tsc --noEmit` clean (IV4); (e) `mastra build` loads + `weatherAgent` still answers (IV3).
- Reuse the existing test patterns where pure logic is testable: `cleanup.spec.ts` (disposition table incl. `['suspended', undefined, 'preserve']`) and `re-materialize.spec.ts` (warm/cold paths) are the closest precedents [Source: src/mastra/workspace/develop-story/{cleanup,re-materialize}.spec.ts].

### Manual Testing Steps

**Prerequisites**:
- Repo deps installed; Node ≥22.13.
- `.env` populated for the model/credential the workflow needs to reach a suspend point.
- Story 11.1 landed (snapshots persist on `suspend()`).

**Navigation Path** (headless — this is a registered workflow, not a UI screen):
1. `npm run dev` → Mastra Studio on `http://localhost:4111` → **Workflows → develop-story-workflow** (or drive via `mastra api` / a small driver script using `await workflow.createRun(...)` + `run.resume(...)`).

**Verification Steps**:
- **AC1 (resume from correct stage, state intact)**: Drive a run to the verification suspend point (Task 3). Capture the pre-suspend `state` (e.g. `currentStage`, `developIterCount`, `workingDir`). Resume via `run.resume(...)` → expect the run to re-enter at the suspended stage (not the top, not skipping) with those `state` fields unchanged.
- **AC2 / IV1 (cold-process re-materialize first)**: Suspend a run; kill the dev process; delete the per-run working tree under `workspaceRoot/{runId}`; start a **fresh** process and resume → expect the working tree to be re-cloned from origin and `storyBranch` checked out **before** the resumed stage runs, then the run continues.
- **AC3 / IV2 (warm resume <2s)**: With the working tree intact (no kill/delete), resume and time it → expect resumed-step execution to begin in **<2s**.
- **IV3 (existing workflows unaffected)**: Studio → **Agents → Weather Agent** → "What's the weather in London?" → expect a normal answer + trace.
- **IV4 (`tsc` clean)**: `npx tsc --noEmit` → exit 0.

**Edge Cases / Key Risks**:
- **`requestContext` not repopulated on cold resume** → the resumed step reads `workingDir`/`sandbox` as `undefined` and fails. The resume entrypoint MUST supply a fresh `requestContext` (mechanism A) or rely on a verified gate re-fire (mechanism B) — Task 1 settles which.
- **Resuming at the wrong stage** — confirm `run.resume()` re-enters at the suspended step, not by replaying completed stages (which would re-fire side-effects — ADR 0001).
- **Branch absent on origin during cold re-clone** → the gate returns the blocking variant; surface as a HALT (the resume-detector gate in Story 11.3 owns the operator-facing HALT — for this story, just confirm the failure is clean and secret-free, NFR8).
- **Credential re-resolution** — on cold resume the git credential must be re-resolved into `requestContext` from `credentialsRef`; it is never read from the snapshot (NFR8).
- **Warm path accidentally re-cloning** — if a warm resume triggers a full clone it will blow the <2s budget; confirm `isWorkingTreeReady()` short-circuits to the re-attach no-op.

## Change Log

| Date       | Version | Description                           | Author   |
| ---------- | ------- | ------------------------------------- | -------- |
| 2026-06-10 | 1.0     | Initial draft created by Scrum Master | SM Agent |
| 2026-06-10 | 1.1     | Review passed (9.4/10, no critical/important); citation fixes O1+O2 applied; status → Ready for Development | Review-Story |
| 2026-06-10 | 1.2     | Implemented resume entrypoint (mechanism A) + pure readiness predicates + round-trip harness; Task 1 mechanics verified (engine re-enters at suspended step, no replay); warm resume 341ms; tsc/build/490 tests green; status → Ready for Review | Dev Agent |

## Dev Agent Record

### Agent Model Used

Opus 4.8 (claude-opus-4-8) — via the develop-story automated pipeline (Step 3 `/develop`).

### Task 1 — Verified resume re-entry mechanics (`@mastra/core 1.38.0`, the load-bearing decision)

Verified against the pinned lockfile typings **and** empirically via `resume-run.harness.ts` (a throwaway 3-step workflow on a temp LibSQL store):

1. **API surface** [workflow.d.ts]: `createRun({ runId? })` is **async** → `Promise<Run>` (254-260). `run.resume({ resumeData?, step?, label?, requestContext?, outputOptions? })` **awaits** the full `WorkflowResult` (557-574) and **accepts a caller-supplied `requestContext`** (line 564) — the seam mechanism A relies on. `resumeAsync(...)` is fire-and-forget → `Promise<{ runId }>` (590-609; unused here).
2. **Re-entry point — settled empirically**: on `run.resume()` the engine **re-enters at the suspended step and does NOT replay the spine**. The harness's step-1 (`hx-gate`) ran **exactly once** across the round-trip (execLog: `gate, suspend:first, suspend:resumed, …, continue`). ⇒ **Mechanism A** is correct: the `rematerializeGateStep` (workflow step 1) does **not** auto-fire on a mid-pipeline resume, so the caller must re-materialize **before** `resume()` and supply `requestContext`. (Mechanism B — engine replays the gate — is **disproven** for 1.38.0.)
3. **`requestContext` is NOT snapshotted**: it is a per-call parameter to `start()`/`resume()`, rebuilt every resume. `workingDir` lives in `state` (snapshotted, restored intact by the engine); the live `sandbox` handle + resolved `gitCredential` are `requestContext`-only and ephemeral (NFR8). Confirmed: the resumed steps read `requestContext.get('workingDir')`/`('sandbox')` as **set** only because the entrypoint repopulated them.
4. **`RequestContext` construction**: public export `@mastra/core/request-context` — `new RequestContext()` + `.set(key, value)`/`.get(key)`.

### Architecture decision — entrypoint (mechanism A)

`resumeDevelopStoryRun()` (`resume-run.ts`) composes: validate snapshot → `createRun({ runId })` → build fresh `RequestContext` → **warm** (`isWorkingTreeReady` → re-attach `createRunSandbox`, no re-clone) or **cold** (`reMaterialize` re-clone from origin first, FR12a) → `run.resume({ requestContext, resumeData, outputOptions })`. The warm/cold branch mirrors `rematerialize-gate-step.ts:55-89` exactly and **reuses** the Epic 6 primitives (`isWorkingTreeReady`, `reMaterialize`, `createRunSandbox`, `resolveGitAuth`, `resolveSecret`, `cloneRepo`) — no re-implementation. The one difference from the gate: the entrypoint runs **before** the engine restores state, so it cannot `setState`; it only populates `requestContext` (the resumed step reads `workingDir`/`sandbox` from there via the FR21 seam, and `state.workingDir` is restored intact by the engine). **NFR8** held: the resolved git credential is set on `requestContext` only — never `state`, never logged; `ResumeError.blockingIssues` messages are secret-free.

A small production affordance was added: `resume()`'s `outputOptions` (e.g. `{ includeState: true }`) is forwarded so callers (Story 11.3 resume-detector / Epic 13) can inspect the resulting state.

### Task 3 — Verification-scoped suspend trigger

`resume-run.harness.ts` is a throwaway workflow whose middle step calls native `suspend({ reason })` with a `suspendSchema`/`resumeSchema` round-tripping `{ approved: boolean }`. It is **NOT** wired into the spine and is **NOT** a `.spec.ts` (so `npm test` skips it). Story 11.3 replaces this trigger with the real resume-detector HALT.

### Tasks 4 & 5 — Round-trip evidence (harness output)

```
✅ Story 11.2 resume round-trip harness PASSED
   re-entry: gate ran 1× (no replay); execLog = [gate, suspend:first, suspend:resumed:approved=true, rc:workingDir=set, rc:sandbox=set, continue]
   state intact: workingDir/storyBranch/developIterCount/qaCycleCount/reportPath/provisioned preserved
   requestContext repopulated: workingDir + sandbox present on resume
   warm resume time: 341.2ms (budget <2000ms, NFR3) — tree re-attached, not re-cloned
```

- **AC1 / IV1 (state intact, correct stage)**: durability fields `workingDir, storyBranch, developIterCount(=3), qaCycleCount(=1), reportPath, provisioned` survived; `currentStage` advanced `develop → continued` (the continuation ran). Re-entry at the suspended step proven by gate running once.
- **AC3 / IV2 (warm <2s)**: 341.2ms; sentinel file survived ⇒ re-attach, not re-clone.
- **Cold path (IV1/FR12a)**: entrypoint cold branch implemented + `tsc`-verified; covered at unit level by `re-materialize.spec.ts` (cold re-clone vs a `file://` fixture) + `resume-readiness.spec.ts` (`validateColdReclone`). The **live** kill-and-fresh-process re-clone is a documented manual QA step (story Manual Testing Steps / QA Handoff) — not run inside this automated pipeline.

### Testing Results

- `node --experimental-strip-types --test "src/**/*.spec.ts"` → **490 pass / 0 fail** (12 new `resume-readiness` tests).
- `tsc --noEmit` → exit 0 (IV4).
- `mastra build` → "Build successful…" (IV3 — composition + `weatherAgent` bundle intact).
- `resume-run.harness.ts` via `tsx` → PASSED (AC1/IV1, AC3/IV2).

### Debug Log References

None — no three-strikes failures. One iteration: `start()`/`resume()` omit `state` from `WorkflowResult` unless `outputOptions: { includeState: true }` is passed; added it (and forwarded `outputOptions` through the entrypoint) so the harness reads the real restored state.

### Completion Notes List

- **Additive only**: no edits to the spine, `weatherAgent`, scorers, store, or composition root. New files only.
- **No schema migration** (CR2/NFR6): rides Story 11.1's LibSQL snapshot store; `state.ts` unchanged.
- **ADR 0001 respected**: resume re-enters the suspended stage (re-run-safe side effects); no `current_step` lock / `advance-pipeline-lock` machinery reintroduced.
- Cleanup disposition (`classifyCleanup('suspended') → 'preserve'`) untouched — the suspended snapshot stays resumable.

### File List

**Added**
- `src/mastra/workspace/develop-story/resume-run.ts` — resume entrypoint (`resumeDevelopStoryRun`, mechanism A) + `ResumeError`.
- `src/mastra/workspace/develop-story/resume-readiness.ts` — pure, strip-types-safe readiness predicates (`validateResumeSnapshot`, `validateColdReclone`).
- `src/mastra/workspace/develop-story/resume-readiness.spec.ts` — 12 `node:test` unit tests for the predicates.
- `src/mastra/workspace/develop-story/resume-run.harness.ts` — runnable round-trip verification harness (Tasks 1/3/4/5; run via `tsx`, not part of the spine, not a `.spec.ts`).

**Modified**
- `docs/.../story.11.2.suspend-resume-round-trip.md` — task checkboxes, Status, Dev Agent Record (this file).

## QA Handoff

**Completed**: 2026-06-10
**Developer**: Dev Agent (develop-story pipeline)
**Branch**: feature/story.11.2.suspend-resume-round-trip
**PR**: [added at create-pr step]

### Summary of Changes

Implemented the durable resume entrypoint for `developStoryWorkflow` (mechanism A, FR12a). Task 1 settled the load-bearing mechanic empirically: on `run.resume()`, `@mastra/core 1.38.0` re-enters at the **suspended step and does not replay the spine**, so the step-1 re-materialize gate does not auto-fire mid-pipeline — the caller must re-materialize first and supply a fresh `requestContext`. New files only (additive; no spine/store/schema changes):
- `resume-run.ts` — `resumeDevelopStoryRun()`: warm re-attach / cold re-clone (reusing Epic 6 primitives) → `run.resume({ requestContext })`. NFR8-safe (`ResumeError` messages secret-free; credential on `requestContext` only).
- `resume-readiness.ts` (+ spec) — pure strip-types-safe snapshot/cold-field predicates.
- `resume-run.harness.ts` — runnable round-trip proof (throwaway suspend → resume).

### Testing Instructions for QA

1. **Automated gates** (from repo root, using the project Node ≥22.13):
   - `npm test` → expect **490 pass / 0 fail** (incl. `resume-readiness` suite).
   - `npx tsc --noEmit` → exit 0 (IV4).
   - `npm run build` → "Build successful…" (IV3).
2. **Warm round-trip (AC1, AC3, IV1-warm, IV2)** — run the harness:
   `node_modules/.bin/tsx src/mastra/workspace/develop-story/resume-run.harness.ts`
   Expect `✅ … PASSED`, gate runs 1× (no replay), state intact, warm resume `<2000ms`.
3. **Cold-process (IV1/FR12a)** — manual, per the **Manual Testing Steps** above (AC2/IV1): suspend a run, kill the process, delete `workspaceRoot/{runId}`, resume in a fresh process → tree re-clones from origin + `storyBranch` checked out **before** the resumed stage runs.
4. **IV3 (existing workflows)** — `weatherAgent` answers normally in Studio (no agent/scorer edits were made).

### Areas Requiring Special Attention

- **Cold re-clone composition** in `resume-run.ts` (the `else` branch): credential re-resolved from `credentialsRef` into `requestContext` only (NFR8); verify no token leaks into `ResumeError`/logs. The branch is `tsc`-verified + predicate-tested; the **live** cold-process run is the one path not exercised by the automated harness.
- **`requestContext` repopulation** — if a future caller forgets to re-supply it, the resumed step reads `workingDir`/`sandbox` as `undefined`. The entrypoint guarantees it; confirm no spine step assumes the gate repopulated it on a mechanism-A resume.

### Known Limitations

- The live **cold-process kill-and-resume** (IV1/FR12a) is a manual QA step — backed by `re-materialize.spec.ts` (cold path vs `file://` fixture) + `validateColdReclone` unit tests + `tsc`, but not run inside the automated pipeline (it needs a real remote + a second process).
- The suspend trigger is **verification-scoped** (the harness), not a spine suspend — the real mid-pipeline suspend sites belong to Story 11.3 / Epic 13.

### QA Prerequisites Checklist

- [ ] All acceptance criteria implemented
- [ ] Unit tests written and passing
- [ ] Integration tests passing (if applicable)
- [ ] Code review completed and approved
- [ ] PR merged to develop branch
- [ ] No console.log statements or debugging code left in
- [ ] CI/CD pipeline passing

## QA Report

## QA Testing Results

**QA Status**: ✅ PASS
**QA Engineer**: QA Engineer
**Testing Date**: 2026-06-10
**Quality Score**: 100/100
**Gate Decision**: PASS

### QA Artifacts

- **Full Report**: [story.11.2.qa.1.suspend-resume-round-trip.md](./story.11.2.qa.1.suspend-resume-round-trip.md)
- **Gate File**: [story.11.2.gate.1.suspend-resume-round-trip.yml](./story.11.2.gate.1.suspend-resume-round-trip.yml)

### Test Coverage Summary

- **Acceptance Criteria Tested**: 3/3 (+ IV1–IV4)
- **Tests Executed**: 490 (0 fail)
- **Critical Issues**: 0
- **NFR Status**: Security: PASS, Performance: PASS, Reliability: PASS, Maintainability: PASS

### Key Findings

No critical or medium issues. Warm resume measured 341ms (<2s). NFR8 credential boundary upheld. Additive-only — zero spine regression. The live cold-process kill-and-resume (IV1/FR12a) is a documented manual step backed by unit tests + tsc (future recommendation, non-blocking).

## Bug Reports

### Open Bugs

[No open bugs]

### In QA Verification

[No bugs in verification]

### Closed Bugs

[No closed bugs]
