---
epic: epic.6.workspace-provisioning-multi-repo-isolation
epic_number: 6
story_number: 6
title: "Working-dir / sandbox cleanup + orphan GC"
status: "accepted"
priority: "Medium"
estimated_effort_hours: 8
created: 2026-06-06
updated: 2026-06-06
completed_date: 2026-06-06
pr_number: 61
prd_source: "prd.develop-story-workflow.md (relative Story 0.6)"
story_type: "backend / framework substrate"
risk_level: "medium"
dependencies:
  - "story.6.2.phase-minus-1-provisioning"
  - "story.6.3.pluggable-per-run-sandbox"
  - "story.6.5.re-materialize-on-resume-gate"
github_issue: 56
---

# Story 6.6: Working-dir / sandbox cleanup + orphan GC

> **GitHub Issue:** [#56](https://github.com/Gamaroff/syntact/issues/56) · **Parent epic:** [#42](https://github.com/Gamaroff/syntact/issues/42) · **Builds on:** Story 6.2 (`workingDir` / `workingDirFor` / workspace root), Story 6.3 (`createRunSandbox` / `sandboxId` / `WorkspaceSandbox.destroy()`), Story 6.5 (re-materialize-on-resume — the gate that depends on a HALT/suspend leaving its working dir intact) · **Consumed by:** Story 12.x workflow assembly (`createWorkflow(...).commit()` + `options.onFinish`/`onError` wiring) and Story 13.6 (deny/abort teardown)

## Status

Accepted

**Review**: ✅ All review recommendations from `story.6.6.review.1.cleanup-orphan-gc.md` implemented 2026-06-06

## Definition of Done - PASSED ✅

**Status:** ACCEPTED

### QA Report Summary

**QA Report**: `story.6.6.qa.1.cleanup-orphan-gc.md`
**Gate File**: `story.6.6.gate.1.cleanup-orphan-gc.yml`
**Gate Status**: ✅ PASS
**Quality Score**: 100/100

All Definition of Done criteria have been verified:

✅ **Acceptance Criteria:** AC1–AC4 met; IV1–IV7 verified
✅ **Unit Tests:** 11 new `node:test` cases (61/61 full suite pass)
✅ **PR:** #61 (OPEN) targets the epic.6 branch; `Closes #56`
✅ **Documentation:** Dev Agent Record + Change Log complete; root CHANGELOG N/A (internal substrate, no index.ts wiring)
✅ **Security Review:** PASS — secret-free logging (NFR8), scope-guarded sweep (FR21), no credential read/stored
✅ **Compliance Review:** Coding standards PASS; GDPR/PCI/WCAG/HIPAA N/A (headless module)
✅ **NFR:** Security / Performance / Reliability / Maintainability all PASS

**Story marked as ACCEPTED on:** 2026-06-06

**Detailed Verification Log:** See `story.6.6.dod.1.cleanup-orphan-gc.md` for complete verification evidence.

## Story

**As a** framework operator,
**I want** per-run working dirs and sandboxes torn down on completion but preserved on suspend/HALT,
**so that** resources are reclaimed without destroying a resumable run's recovery anchor.

## Acceptance Criteria

1. **A deterministic cleanup disposition is computed from the run's terminal status (decision D2).** A pure,
   side-effect-free predicate classifies a run's terminal/paused outcome into **clean up** vs **preserve**:
   `success` (clean completion) and a gate **deny / abort** clean up; `suspended` / `paused` (durability **or**
   approval suspend, FR12 / NFR10) and a terminal **HALT / escalation** (D2) preserve. An unexpected `failed` /
   `tripwire` crash preserves by default (conservative — leaves the working dir for diagnosis / TTL sweep). The
   predicate consumes the Mastra `WorkflowRunStatus` plus an additive `state.terminalReason` discriminator and
   takes **no** filesystem action itself.
   [Source: prd.develop-story-workflow.md#FR23]
   [Source: prd.develop-story-workflow.md#change-log (decision D2 — preserve the halt snapshot)]
   [Source: node_modules/@mastra/core/dist/workflows/types.d.ts (WorkflowRunStatus)]

2. **On a clean-up disposition, `cleanupRun` removes the per-run working dir and tears down the bound
   sandbox.** A `cleanupRun({ workingDir, sandbox? })` helper calls `await sandbox?.destroy?.()` then removes
   `workingDir` recursively (`force`, idempotent). It is wired into `options.onFinish` (clean completion) and
   `options.onError` / the deny-abort path (gate deny/abort) by the assembled workflow — never on **suspend**
   or on **HALT/escalation** (AC1). Teardown is best-effort and secret-free: a failed `destroy()` or `rm` logs
   a warning and continues (it must not crash the lifecycle callback).
   [Source: prd.develop-story-workflow.md#FR23]
   [Source: node_modules/@mastra/core/dist/workspace/sandbox/sandbox.d.ts (destroy() — terminate instance)]

3. **Suspend and HALT leave the working dir and snapshot intact for re-materialization / resume.** On a
   **preserve** disposition the cleanup path is a no-op against the filesystem: the per-run working dir is left
   on disk and the Mastra workflow **snapshot** is preserved (the resume anchor, D2). This is the invariant
   Story 6.5's re-materialize gate relies on — a preserved run is resumable from its halt step, and a
   TTL-swept working dir is reconstructed from `origin` on resume (FR12a). No cleanup code deletes a snapshot.
   [Source: prd.develop-story-workflow.md#FR23]
   [Source: ../story.6.5.re-materialize-on-resume-gate/story.6.5.re-materialize-on-resume-gate.md (the re-materialize gate consumes this guarantee)]
   [Source: prd.develop-story-workflow.md#FR26 (preserved-but-passive halt is resumable-from-halt-step)]

4. **An out-of-band TTL sweeper GCs orphaned working dirs / sandboxes left by hard kills, without deleting a
   preserved snapshot before its retention TTL.** Because a hard kill skips `onError`, a `sweepOrphans({
   workspaceRoot, ttlMs, now })` sweeper enumerates per-run dirs under the workspace root and removes those
   whose age exceeds `ttlMs` — **skipping** any run that is still **in-flight** (`isActive(runId)`) so a live
   run's clone is never swept mid-run. The sweeper operates **strictly within `workspaceRoot`** (the
   filesystem) and **never touches the LibSQL snapshot store** — so a preserved HALT/suspend snapshot survives
   the filesystem sweep (its working dir, if swept, re-materializes from `origin`; snapshot retention is the
   store's own concern, out of scope here). It returns the list of swept run dirs.
   [Source: prd.develop-story-workflow.md#FR23 (out-of-band GC by TTL; reclaims the filesystem, not the snapshot)]
   [Source: prd.develop-story-workflow.md#deployment-and-operations (per-run working dirs are ephemeral and GC'd)]
   [Source: prd.develop-story-workflow.md#risk-assessment-and-mitigation (Resource-leak risk)]

**Integration Verification:**

- **IV1 (clean completion → swept):** Given a temp `workingDir` and a spy `WorkspaceSandbox`, `cleanupRun`
  under a `success` disposition (`shouldCleanup` → `true`) calls `sandbox.destroy()` exactly once and the
  working dir no longer exists on disk.
- **IV2 (deny/abort → swept):** A `bailed` status with `state.terminalReason === 'deny'` (and `'abort'`)
  classifies as **clean up**; `cleanupRun` removes the working dir and tears down the sandbox.
- **IV3 (suspend → preserved):** A `suspended` (and `paused`) disposition classifies as **preserve**;
  `shouldCleanup` → `false`, the working dir is left intact, and `cleanupRun` is **not** invoked (no
  `destroy()`, dir still on disk).
- **IV4 (HALT → preserved):** A `bailed` status with `state.terminalReason === 'halt'` (and a `failed`
  crash) classifies as **preserve** (D2) — the working dir and snapshot survive for re-materialization.
- **IV5 (orphan swept, live + snapshot survive):** Given a workspace root with one **aged** orphan dir, one
  **fresh** dir, and one **aged-but-active** dir, `sweepOrphans` removes only the aged orphan; the fresh and
  the active dirs remain; the sweep touches no path outside `workspaceRoot` (a stand-in "snapshot store" file
  outside the root is untouched).
- **IV6:** Existing workflows/registrations are unaffected — `src/mastra/index.ts` is **not** modified in this
  story; the `weatherAgent` / composite-store / `PinoLogger` / `Observability` / `MastraEditor` composition
  loads and runs unchanged.
- **IV7:** `npx tsc --noEmit` is clean.

## Tasks / Subtasks

> Detailed implementation guide: [story.6.6.plan.cleanup-orphan-gc.md](story.6.6.plan.cleanup-orphan-gc.md)

- [x] **Task 1: Implement the cleanup-disposition predicate (pure, node:test-runnable)** (AC: 1)
  - [x] Create `src/mastra/workspace/develop-story/cleanup.ts` exporting a `CleanupDisposition = 'cleanup' |
        'preserve'` type and `classifyCleanup({ status, terminalReason? })` → `CleanupDisposition`, plus a
        boolean convenience `shouldCleanup(args)` (`=== 'cleanup'`) [Source: prd.develop-story-workflow.md#FR23]
  - [x] Mapping (D2): `success` → `cleanup`; `bailed` + `terminalReason ∈ {'deny','abort'}` → `cleanup`;
        `suspended` / `paused` / `waiting` → `preserve`; `bailed` + `terminalReason === 'halt'` (or absent) →
        `preserve`; `failed` / `tripwire` → `preserve`; any other → `preserve`
        [Source: prd.develop-story-workflow.md#change-log (decision D2)]
  - [x] Type `status` against the installed `WorkflowRunStatus` union (type-only import from
        `@mastra/core/workflows`); keep the module free of **relative** imports so it stays node:test-runnable
        [Source: architecture/concepts/coding-standards.md#modules-imports]

- [x] **Task 2: Implement `cleanupRun` (sandbox teardown + working-dir removal)** (AC: 2)
  - [x] Add `cleanupRun({ workingDir, sandbox?, rm?, logger? })` to `cleanup.ts`:
        `await sandbox?.destroy?.()` then `await (rm ?? fsRm)(workingDir, { recursive: true, force: true })`
        [Source: node_modules/@mastra/core/dist/workspace/sandbox/sandbox.d.ts]
  - [x] Best-effort + secret-free: wrap `destroy()` and `rm` so a failure logs a warning (no secrets) and does
        not throw — the lifecycle callback must never crash the run teardown
        [Source: prd.develop-story-workflow.md#NFR8]
  - [x] Inject `rm` (default `node:fs/promises` `rm`) so node:test stubs/asserts it without touching disk;
        accept the live `WorkspaceSandbox` handle directly (from `requestContext.get('sandbox')`)
        [Source: ../story.6.3.pluggable-per-run-sandbox/story.6.3.pluggable-per-run-sandbox.md (sandbox handle on requestContext)]

- [x] **Task 3: Implement the out-of-band TTL orphan sweeper** (AC: 4)
  - [x] Add `sweepOrphans({ workspaceRoot, ttlMs, now, isActive?, readdir?, stat?, rm? })` →
        `Promise<string[]>` (the swept dir names): enumerate immediate children of `workspaceRoot`, `stat`
        each, sweep those with `now - mtimeMs > ttlMs` **and** not `isActive(name)`; return swept names
        [Source: prd.develop-story-workflow.md#FR23]
  - [x] Guard: every removal target MUST be a direct child of `workspaceRoot` (reject `..`, absolute paths, or
        anything resolving outside the root) — the sweeper never touches the snapshot store or any path outside
        the workspace filesystem [Source: prd.develop-story-workflow.md#FR23 (must NOT delete a preserved snapshot)]
  - [x] Inject `readdir` / `stat` / `rm` (defaults from `node:fs/promises`) and `now` (a number) +
        `isActive` (default `() => false`) so the sweep is deterministic and node:test-covered without real
        time or disk races [Source: architecture/concepts/coding-standards.md#modules-imports]

- [x] **Task 4: Provide the lifecycle-hook factory (thin, tsc-checked)** (AC: 2, 3)
  - [x] Add `createCleanupHooks({ rm?, logger? })` → `{ onFinish, onError }` to `cleanup.ts`: each callback
        reads `result.status` + `result.state.terminalReason`, calls `classifyCleanup(...)`, and on `'cleanup'`
        calls `cleanupRun({ workingDir: result.state.workingDir, sandbox: result.requestContext.get('sandbox'),
        rm, logger })`; on `'preserve'` it is a no-op [Source: node_modules/@mastra/core/dist/workflows/types.d.ts (WorkflowFinishCallbackResult / WorkflowErrorCallbackInfo)]
  - [x] Type the callback args **structurally / type-only** (`WorkflowFinishCallbackResult`,
        `WorkflowErrorCallbackInfo` from `@mastra/core/workflows`) — no relative imports, so `cleanup.ts`
        stays node:test-runnable end-to-end; the assembled workflow (Epic 12) passes these into
        `createWorkflow(..., { onFinish, onError })` [Source: prd.develop-story-workflow.md#integration-approach (cleanup hangs off onError/onFinish)]
  - [x] Document that **wiring** these hooks into a registered workflow + emitting `terminalReason` on
        deny/abort vs halt is the assembly epic's job (this story ships the importable factory only)
        [Source: epic.6.workspace-provisioning-multi-repo-isolation.md#stories-breakdown]

- [x] **Task 5: Extend the state schema additively with `terminalReason`** (AC: 1)
  - [x] In `src/mastra/workflows/develop-story/state.ts` add
        `terminalReason: z.enum(['completed','deny','abort','halt']).optional().describe('Why the run reached a terminal/paused state; drives the FR23/D2 cleanup-vs-preserve decision. Written by the deny/abort path (Epic 13.6) and the HALT/escalation path; first read here by the cleanup hooks. Absent ⇒ preserve (conservative).')`
        [Source: prd.develop-story-workflow.md#FR23] [Source: prd.develop-story-workflow.md#change-log (D2)]
  - [x] Keep the "intentionally partial — extended by later stories" header comment accurate; note the writer
        is a later epic and this story is its first **reader** [Source: prd.develop-story-workflow.md#state-model]

- [x] **Task 6: Author fixtures + tests with the Node built-in test runner** (AC: 1–4; IV1–IV5, IV7)
  - [x] Create co-located `src/mastra/workspace/develop-story/cleanup.spec.ts` (`node:test` +
        `node:assert/strict`) [Source: architecture/concepts/tech-stack.md#tooling-ops]
  - [x] **classify** (AC1/IV2–IV4): table-test `classifyCleanup` for every `(status, terminalReason)` pair →
        expected disposition (`success`→cleanup; `bailed`+deny/abort→cleanup; `suspended`/`paused`→preserve;
        `bailed`+halt / absent→preserve; `failed`→preserve)
  - [x] **cleanupRun** (AC2/IV1): a spy `WorkspaceSandbox` (`destroy` records calls) + a real temp `workingDir`
        (`fs.mkdtemp`) → assert `destroy()` called once and the dir is gone (`existsSync` false); a second case
        with a throwing `destroy`/`rm` asserts `cleanupRun` swallows the error (no throw) and logs a warning
  - [x] **preserve no-op** (IV3/IV4): assert the hook factory under a `suspended` / `bailed`+halt result does
        **not** call `cleanupRun` (spy `rm` zero calls; dir intact)
  - [x] **sweepOrphans** (AC4/IV5): build a temp `workspaceRoot` with three child dirs (aged orphan, fresh,
        aged-but-`isActive`) using injected `now`/`stat` or real backdated mtimes; assert only the aged orphan
        is swept, and a sentinel file **outside** `workspaceRoot` is untouched
  - [x] Spec imports sources with explicit `.ts` extension (the tsconfig-enabled spec-only exception —
        `allowImportingTsExtensions: true` set by 6.1; de-facto convention across the 6.x specs, not written
        in coding-standards.md); clean up temp dirs in `after`/`afterEach`
        [Source: architecture/concepts/coding-standards.md#modules-imports]
  - [x] Confirm `npm test` passes and `npx tsc --noEmit` is clean (IV7); confirm `src/mastra/index.ts`
        unchanged (IV6)

## Dev Notes

### Scope decision (read first)

Like 6.1–6.5, this story delivers **importable modules + tests only** — it does **not** assemble or register a
`createWorkflow(...).commit()` pipeline, and does **not** modify `src/mastra/index.ts` (IV6). The cleanup
helpers (`cleanup.ts` — `classifyCleanup` / `cleanupRun` / `sweepOrphans` / `createCleanupHooks`) and the
additive `terminalReason` state field are produced as standalone modules. The actual `options.onFinish` /
`onError` **wiring** into a registered workflow, and the scheduling of the TTL sweeper (a cron / interval / CLI
entry), belong to the **Workflow Foundation** epic (global Epic 12) and the deny/abort wiring to Epic 13.6.
This honours the epic guidance that "the `Workspace`, sandbox, and credential resolver are introduced only in
the story that first needs them," and is the **final** story closing out the provisioning lifecycle (contract →
clone → sandbox → auth → re-materialize → **cleanup**).
[Source: epic.6.workspace-provisioning-multi-repo-isolation.md#stories-breakdown]

**Deliberate scope boundaries (each owned by a sibling / later epic):**

- **`onFinish`/`onError` wiring + workflow registration → Epic 12 (Workflow Foundation).** This story exports a
  `createCleanupHooks()` factory returning the two callbacks; passing them into `createWorkflow(..., { onFinish,
  onError })` and registering the workflow in `src/mastra/index.ts` is Epic 12. The callbacks are fully covered
  here via direct invocation with synthetic result objects. [Source: prd.develop-story-workflow.md#integration-approach]
- **Setting `state.terminalReason` (`deny`/`abort` vs `halt`) → Epics 12 / 13.** This story adds the field and
  **reads** it; the deny/abort path (Story 13.6 `bail()` + FR23 teardown) and the HALT/escalation path
  (FR26 / D2) are the **writers**. Absent the field, the predicate **preserves** (the safe default), so a
  half-wired assembly never destroys a recovery anchor. [Source: prd.develop-story-workflow.md#story-13.6]
- **Snapshot retention TTL (the LibSQL side) → store config, not here.** FR23 says the GC "MUST NOT delete a
  preserved HALT/suspend snapshot before its own retention TTL." Snapshots live in the existing LibSQL
  run/snapshot store, swept by the store's own retention — a different subsystem. This story's `sweepOrphans`
  is a **filesystem** sweeper scoped strictly to the workspace root; it is structurally incapable of touching a
  snapshot, which is exactly why "the snapshot survives the filesystem sweep" (IV5).
  [Source: prd.develop-story-workflow.md#FR23] [Source: prd.develop-story-workflow.md#deployment-and-operations]
- **Re-materialize-on-resume → Story 6.5 (already drafted).** This story *preserves* (or TTL-sweeps) a working
  dir; reconstructing one from `origin` on resume is 6.5. The two compose: 6.6 is allowed to sweep a preserved
  suspend/HALT working dir precisely **because** 6.5 can rebuild it.
  [Source: ../story.6.5.re-materialize-on-resume-gate/story.6.5.re-materialize-on-resume-gate.md]

### Dependency note (read second)

This story is the **teardown half of Phase -1** and **composes three sibling stories**:

- **Story 6.2** — `workingDirFor(runId, workspaceRoot?)` and the workspace-root resolution
  (`process.env.SYNTACT_WORKSPACE_ROOT` else `os.tmpdir()/syntact-workspaces`), plus the `state.workingDir`
  field the cleanup path removes.
- **Story 6.3** — `createRunSandbox(...)` / the `WorkspaceSandbox` interface (`destroy()` lifecycle) and the
  `state.sandboxId` field; the live sandbox handle the cleanup tears down lives on `requestContext` (6.3 sets
  `requestContext.set('sandbox', sandbox)`).
- **Story 6.5** — the re-materialize gate that **requires** a HALT/suspend to leave its working dir intact;
  this story's `preserve` disposition is the other side of that contract.

At the time of drafting, **6.2, 6.3, and 6.5 are all `Draft` (not yet implemented)** — their modules are not on
disk. The cleanup **helpers + tests** are independently buildable: `cleanup.ts` takes the sandbox handle and
all fs operations as parameters (dependency injection), so node:test covers it with spies — no real 6.2/6.3/6.5
module is imported. Only the `terminalReason` field (Task 5) touches the shared `state.ts`. Wiring the hooks +
sweeper into a live workflow is the assembly epic's job. [Source: epic.6.workspace-provisioning-multi-repo-isolation.md#story-flow]

> **`state.terminalReason` is a cross-epic field.** The cleanup hooks read it, but **no epic-6 story writes
> it** — it is set by the deny/abort path (Epic 13.6) and the HALT/escalation path (FR26). This story adds it
> **additively as optional** (Task 5) and documents the writers. If a run reaches `onFinish`/`onError` with
> `terminalReason` unset, the predicate treats it as **preserve** (never destroys a possibly-recoverable run).
> [Source: prd.develop-story-workflow.md#FR23] [Source: prd.develop-story-workflow.md#change-log (D2)]

### Previous Story Insights

From Story 6.1 (accepted, PR #51) and Stories 6.2/6.3/6.5 (drafted) — carry these forward:

- **Self-contained, injected-deps helper for node:test coverage.** 6.2/6.3/6.4/6.5 kept their core logic in a
  relative-import-free module (inject `cloneRepo` / `git` / `createRunSandbox` / `resolveSecret`) so Node's
  `--test` strip-and-run covers it; the thin step / wiring (relative imports) is `tsc --noEmit`-covered only.
  **Mitigation here:** `cleanup.ts` imports only `node:*` + **type-only** `@mastra/core/workflows` /
  `@mastra/core/workspace`, and injects `rm` / `readdir` / `stat` / `now` / `isActive` — so the **entire**
  module (predicate, IO helper, sweeper, hook factory) is node:test-covered. There is **no** separate
  tsc-only step in this story. [Source: ../story.6.5.re-materialize-on-resume-gate/story.6.5.re-materialize-on-resume-gate.md (Previous Story Insights)]
- **`execute`/lifecycle context shape (verified against `@mastra/core@1.38.0`).** The sandbox handle is read
  from `requestContext.get('sandbox')` (6.3 writes it); `onFinish`/`onError` receive a result object carrying
  `status`, `state`, `requestContext`, `runId`, `logger` — no `setState` in the cleanup path (it is terminal).
  [Source: node_modules/@mastra/core/dist/workflows/types.d.ts]
  [Source: ../story.6.3.pluggable-per-run-sandbox/story.6.3.pluggable-per-run-sandbox.md (Task 3)]
- **Discriminated-`outputSchema` halt pattern — N/A here.** 6.1–6.5 are `createStep`s with a discriminated
  success/blocking `outputSchema`. This story ships **no new step** — cleanup is a lifecycle callback, not a
  pipeline step — so there is no `outputSchema` to mirror. The predicate returns a plain `CleanupDisposition`
  union instead. [Source: ../story.6.1.run-input-contract-repo-url-parsing/story.6.1.run-input-contract-repo-url-parsing.md]
- `allowImportingTsExtensions: true` is already in `tsconfig.json` (added by 6.1) — no tsconfig change needed.
  [Source: ../story.6.1.run-input-contract-repo-url-parsing/story.6.1.implementation.1.run-input-contract-repo-url-parsing-initial-run.md]

### Data Models

The state field **added** by this story (additive to the 6.1/6.2/6.3/6.5 partial schema):

| State field | Type | Source |
| --- | --- | --- |
| `terminalReason` | `enum('completed','deny','abort','halt')?` (optional) | why the run ended/paused; drives the FR23/D2 cleanup-vs-preserve decision; **written by the deny/abort path (Epic 13.6) and the HALT/escalation path, first read here** |

[Source: prd.develop-story-workflow.md#FR23] [Source: prd.develop-story-workflow.md#change-log (D2)]

Existing fields **read** by this story (all unchanged): `workingDir` (6.2 — the cleanup target),
`sandboxId` (6.3 — torn down; the live handle is on `requestContext`). `terminalReason` is not separately
named in the PRD State Model table — it is the **minimal additive discriminator** backing the FR23/D2
cleanup decision (the PRD's `suspendedFor` only distinguishes durability-vs-approval suspend, both of which
**preserve**, so it cannot disambiguate a `bailed` deny/abort from a `bailed` HALT). Analogous to 6.5's
`re-materialize.ts` being the MVP module the PRD code-org block does not separately name.
[Source: prd.develop-story-workflow.md#state-model] [Source: prd.develop-story-workflow.md#FR23]

**NOT added to state (by design):** the live `WorkspaceSandbox` handle (it lives on `requestContext`, 6.3) and
any filesystem paths beyond the existing `workingDir`. No secret is read or stored in this story (NFR8).

### API Specifications

No tracker/external HTTP API in this story. The external surfaces are the **Node filesystem**
(`node:fs/promises` `rm` / `readdir` / `stat`) and the **`WorkspaceSandbox` lifecycle** (`destroy()`) — both
exercised against **temp dirs + spy sandboxes** in tests (no network, no auth, no real workflow run).

**Mastra `@mastra/core` — verified against the installed `1.38.0` dist:**

- **Lifecycle callbacks (`@mastra/core/workflows`):** `WorkflowFinishCallbackResult` (passed to `onFinish`)
  carries `{ status: WorkflowRunStatus, state: Record<string,any>, requestContext: RequestContext, runId,
  workflowId, logger, error?, steps, getInitData, … }`. `WorkflowErrorCallbackInfo` (passed to `onError`)
  carries `{ status: 'failed' | 'tripwire', state, requestContext, error?, … }`.
  [Source: node_modules/@mastra/core/dist/workflows/types.d.ts (lines 288–347)]
- **`WorkflowRunStatus` union:** `'running' | 'success' | 'failed' | 'tripwire' | 'suspended' | 'waiting' |
  'pending' | 'canceled' | 'bailed' | 'paused'` — the cleanup predicate switches on this. A gate `bail()`
  surfaces as `'bailed'`; a durability/approval `suspend()` as `'suspended'`/`'paused'`.
  [Source: node_modules/@mastra/core/dist/workflows/types.d.ts:196]
- **`WorkspaceSandbox.destroy()`** — optional lifecycle method, "Clean up resources (terminate instance)";
  6.6 calls it via `sandbox?.destroy?.()`. `RequestContext.get('sandbox')` returns the live handle 6.3 set.
  [Source: node_modules/@mastra/core/dist/workspace/sandbox/sandbox.d.ts]
  [Source: node_modules/@mastra/core/dist/request-context/index.d.ts]

> **API grounding rule:** verify every `@mastra/core` shape (`WorkflowFinishCallbackResult`,
> `WorkflowRunStatus`, `WorkspaceSandbox.destroy`, `RequestContext.get`) against the installed `1.38.0` before
> coding — do not rely on memory. [Source: prd.develop-story-workflow.md#risk-assessment-and-mitigation]

### Component Specifications

No UI. Headless backend/framework modules. Mastra Studio renders the assembled workflow's form in a later
epic — out of scope here.

### File Locations

New files (all additive; nothing existing is modified except the additive `state.ts` field):

```
src/mastra/
├── workflows/develop-story/
│   └── state.ts                              # MODIFIED — add terminalReason field
└── workspace/develop-story/                  # created by 6.2; this story adds:
    ├── cleanup.ts                            # NEW — classifyCleanup / shouldCleanup / cleanupRun / sweepOrphans / createCleanupHooks (injected deps)
    └── cleanup.spec.ts                       # NEW — node:test (classify table / cleanup / preserve no-op / orphan sweep)
```

- `cleanup.ts` is the PRD code-org's planned `workspace/develop-story/cleanup.ts` ("terminal-state teardown +
  orphan-dir TTL GC (FR23)") — this story creates it, completing the `workspace/develop-story/` directory
  ({workspace, provision, sandbox, re-materialize, cleanup}). [Source: prd.develop-story-workflow.md#code-organization-and-standards]
- Naming: lower-`kebab-case` files, named exports, `camelCase` symbols, `PascalCase` types
  (`CleanupDisposition`). [Source: architecture/concepts/coding-standards.md#naming]
- **No new step file** — unlike 6.2/6.3/6.5, this story adds no `steps/*.ts` (cleanup is a lifecycle callback,
  not a pipeline step), so `src/mastra/workflows/develop-story/steps/` is untouched except indirectly.

### Testing

- **Framework:** Node's built-in test runner (`node:test` + `node:assert/strict`) — no new dependency (Node
  `>=22.13`). Reuse the `npm test` script wired by 6.1
  (`node --experimental-strip-types --test "src/**/*.spec.ts"`). Note: this runner is **already in
  `package.json`** (wired by 6.1) but `tech-stack.md#tooling-ops` is stale ("npm test is a stub") — the
  authoritative source is the 6.1 implementation, not the arch doc.
  [Source: ../story.6.1.run-input-contract-repo-url-parsing/story.6.1.implementation.1.run-input-contract-repo-url-parsing-initial-run.md (npm test wired)]
  [Source: architecture/concepts/tech-stack.md#tooling-ops (stale — pending update)]
- **Location:** co-located `cleanup.spec.ts` beside `cleanup.ts`.
- **Fixture strategy (offline, deterministic, hermetic):** no git, no network — pure filesystem + spies.
  `fs.mkdtemp(os.tmpdir()/'syntact-cleanup-')` for `cleanupRun`/`sweepOrphans` targets; a spy `WorkspaceSandbox`
  (`{ id, name, provider, destroy: recordingFn }`) for teardown; **inject** `now` (a fixed number) and/or
  backdate child-dir mtimes (`fs.utimes`) so the TTL sweep is deterministic with no real clock. A sentinel file
  created **outside** `workspaceRoot` proves the sweeper's scope guard. Clean up all temp dirs in
  `after`/`afterEach`.
- **Full-module node:test coverage:** because `cleanup.ts` is relative-import-free (only `node:*` + type-only
  `@mastra/core/*` + injected deps), **every** export — including `createCleanupHooks` — is unit-run by
  node:test using synthetic `WorkflowFinishCallbackResult` / `WorkflowErrorCallbackInfo` objects (a minimal
  literal satisfying the read fields: `status`, `state`, `requestContext`). This story has **no** tsc-only
  module. [Source: ../story.6.5.re-materialize-on-resume-gate/story.6.5.re-materialize-on-resume-gate.md (Testing)]
- **Spec-only `.ts`-extension exception:** spec imports sources with explicit `.ts`
  (`import { classifyCleanup } from './cleanup.ts'`); production modules keep extensionless imports. This is a
  tsconfig-enabled convention (`allowImportingTsExtensions: true`, set by 6.1) established de-facto across the
  6.x specs — it is **not** written in coding-standards.md (which documents only the extensionless
  production-import rule). [Source: architecture/concepts/coding-standards.md#modules-imports]
  [Source: ../story.6.1.run-input-contract-repo-url-parsing/story.6.1.implementation.1.run-input-contract-repo-url-parsing-initial-run.md (test runner + allowImportingTsExtensions wired)]
- **Coverage:** no `testing-strategy.md` exists; the PRD scopes coverage thresholds as *target-repo policy, not
  framework constants* — verification = the fixtures pass + `tsc --noEmit` clean.
  [Source: prd.develop-story-workflow.md#FR6]

### Manual Testing Steps

**Prerequisites**:
- Repo cloned; `npm install` done; Node `>=22.13` active.
- No app server needed — headless modules verified via the test runner + type-checker. No real tokens, no git
  remote, no workflow run required (the lifecycle callbacks are tested with synthetic result objects).

**Navigation Path**:
1. Terminal at repo root → run the type-check and the test suite (no UI/Studio surface; the workflow is not yet
   assembled or registered).

**Verification Steps**:
- **AC1 / IV2 / IV3 / IV4 (disposition)**: `npm test` → `cleanup.spec.ts` table-tests `classifyCleanup`:
  `success`→`cleanup`; `bailed`+`deny`/`abort`→`cleanup`; `suspended`/`paused`→`preserve`; `bailed`+`halt`
  (and absent `terminalReason`)→`preserve`; `failed`/`tripwire`→`preserve`.
- **AC2 / IV1 (cleanup)**: the cleanup test asserts `cleanupRun` calls the spy `sandbox.destroy()` once and the
  temp `workingDir` is gone; the throwing-`destroy`/`rm` case asserts no throw + a warning logged.
- **AC3 / IV3 / IV4 (preserve)**: the hook test asserts a `suspended` and a `bailed`+`halt` result leave the
  working dir intact and never call `cleanupRun` (spy `rm` zero calls).
- **AC4 / IV5 (orphan sweep)**: the sweep test asserts only the aged-orphan dir is removed; the fresh and the
  aged-but-`isActive` dirs survive; a sentinel file outside `workspaceRoot` is untouched.
- **AC1 (state)**: open `state.ts` → confirm `terminalReason` field present, optional, with `.describe(...)`
  noting "written by deny/abort (Epic 13.6) + HALT path; first read by the cleanup hooks; absent ⇒ preserve".
- **IV6**: `git status` shows `src/mastra/index.ts` unchanged; `npm run dev` still boots the existing
  composition (optional spot-check).
- **IV7**: `npx tsc --noEmit` → exits 0.

**Edge Cases / Key Risks**:
- **Ambiguous `bailed`** — a `bailed` status alone cannot tell deny/abort (clean up) from HALT (preserve). The
  predicate **must** consult `terminalReason`; absent it, **preserve** (never destroy a possibly-recoverable
  run). Test the absent-`terminalReason` + `bailed` case explicitly → `preserve`.
- **`destroy()` / `rm` failure mid-teardown** — a failed sandbox `destroy()` must not abort the working-dir
  removal, and a failed `rm` must not crash the lifecycle callback. Both are best-effort; warn (secret-free)
  and continue. Test a throwing `destroy` and a throwing `rm`.
- **Sweeper scope escape** — `sweepOrphans` must remove **only** direct children of `workspaceRoot`. A child
  name containing `..`, an absolute path, or a symlink escaping the root must be rejected, not followed — the
  snapshot store and the framework repo must be unreachable from the sweep. Test the scope guard.
- **Sweeping a live run** — an in-flight run's dir can legitimately be older than the TTL if the run is
  long-running; `isActive(runId)` must protect it. Test an aged-but-active dir is **not** swept.
- **Idempotency / double-fire** — `onFinish` and a manual sweep may both target the same dir; `rm({ force:
  true })` makes removal idempotent (no throw on already-gone). Re-invoking `cleanupRun` on an already-cleaned
  run is a no-op.
- **Snapshot must outlive the working dir** — sweeping/removing a working dir for a preserved suspend/HALT is
  acceptable (6.5 re-materializes), but the **snapshot** (LibSQL) must never be deleted by this story. The
  sweeper touching only `workspaceRoot` guarantees this structurally — assert no path outside the root is
  touched.

### Rollback Plan

- **What to revert**: the new files `src/mastra/workspace/develop-story/cleanup.ts` (+ `cleanup.spec.ts`) and
  the additive `terminalReason` field in `state.ts`.
- **Revert steps**: `git revert` the story PR (or delete the new file and remove the one state field).
- **Impact of rollback**: none on existing functionality — the module is not imported by `src/mastra/index.ts`
  or any running workflow yet; removing it changes no runtime behaviour. No secrets are stored; no working dirs
  are mutated outside tests (which clean up after themselves and operate only in `os.tmpdir()`).
- **Rollback complexity**: **Simple** (revert PR). No database migration, no schema migration, no data
  mutation. Any spy sandbox is synthetic; temp dirs are removed in the test hooks.
  [Source: epic.6.workspace-provisioning-multi-repo-isolation.md#risk-mitigation]

### Technical Constraints

- **Runtime / modules**: native ESM (`type: module`); `import`/`export` only; relative imports extensionless in
  production modules (`moduleResolution: bundler`). [Source: architecture/concepts/tech-stack.md#runtime]
- **TypeScript**: `^6.0.3`, `strict: true`, ES2022, `noEmit: true` (tsc is type-check only).
  [Source: architecture/concepts/tech-stack.md#languages]
- **Schemas**: `zod ^4.4.3`; `.describe(...)` on Studio-/LLM-visible fields. This story adds **one** schema
  field (`terminalReason`) and **no** step (so no new `inputSchema`/`outputSchema`).
  [Source: architecture/concepts/coding-standards.md#schemas-zod]
- **Imports**: type-only `WorkflowFinishCallbackResult` / `WorkflowErrorCallbackInfo` / `WorkflowRunStatus`
  from `@mastra/core/workflows`; type-only `WorkspaceSandbox` from `@mastra/core/workspace`; fs via
  `node:fs/promises`. No new runtime dependency. [Source: architecture/concepts/coding-standards.md#modules-imports]
- **No `process.cwd()`**: the cleanup removes `state.workingDir` and sweeps the configured workspace root,
  never `process.cwd()` (FR21). [Source: prd.develop-story-workflow.md#FR21]
- **Security / secrets**: cleanup logging MUST be secret-free; no credential is read or stored in this story —
  the only inputs are a path, a sandbox handle, and a status (NFR8).
  [Source: prd.develop-story-workflow.md#NFR8]
- **Decision D2 (the heart of this story)**: a HALT/escalation **preserves** its snapshot + working dir (so it
  is resumable-from-halt-step); only clean completion and gate deny/abort tear down. The TTL GC reclaims the
  *filesystem* but never a snapshot within its retention TTL. [Source: prd.develop-story-workflow.md#FR23]
  [Source: prd.develop-story-workflow.md#change-log (D2)]
- **Error handling**: teardown + sweep are **best-effort** — failures warn (secret-free) and continue; the
  lifecycle callback never throws (a throw there could mask the run's real terminal status).
  [Source: architecture/concepts/coding-standards.md#tools]

### Git History Insights

- Story 6.1 (commits `cdb5ebe`…`7a38756`, PR #51) broke ground on `src/mastra/workflows/develop-story/`
  (`input-schema.ts`, `state.ts`, `repo-url.ts`, `steps/parse-repo-url-step.ts`). This story extends `state.ts`
  and the 6.2 `workspace/develop-story/` directory — mirror the exemplars (named-const exports,
  injected-deps helpers, `node:test` fixtures). [Source: `git log --oneline -15`]
- The injected-dependency pattern for node:test coverage (6.4 injects `resolveSecret`; 6.5 injects
  `cloneRepo`/`git`/`createRunSandbox`) is reused here (inject `rm`/`readdir`/`stat`/`now`/`isActive`) so
  `cleanup.ts` is fully node:test-covered with **no** tsc-only step.
  [Source: ../story.6.5.re-materialize-on-resume-gate/story.6.5.re-materialize-on-resume-gate.md (Git History Insights)]
- The composition root `src/mastra/index.ts` is additive-only and was untouched by 6.1–6.5 — this story keeps
  that discipline (scope decision above). [Source: architecture/concepts/source-tree.md#registration]

### Flow

```yaml
---
title: Story 6.6 — terminal-state cleanup (complete | deny/abort | suspend | HALT) + out-of-band TTL orphan sweep
type: Flowchart (decision flow)
assumptions: >
  Cleanup is a lifecycle callback (options.onFinish / onError), not a pipeline step. On a terminal/paused
  outcome, classifyCleanup maps the Mastra WorkflowRunStatus + state.terminalReason to cleanup-or-preserve
  (decision D2): clean completion (success) and a gate deny/abort tear down the working dir + sandbox;
  suspend (durability/approval) and HALT/escalation preserve the working dir AND the snapshot (the resume
  anchor 6.5 re-materializes from). Separately, an out-of-band TTL sweeper reclaims orphaned working dirs
  left by hard kills (which skip onError), strictly within the workspace root, never touching the LibSQL
  snapshot store. terminalReason is written by Epics 12/13; absent ⇒ preserve (safe default).
---
```

```mermaid
flowchart TD
    Term["Run reaches terminal/paused state<br/>(onFinish / onError fires)"]
    Classify{"classifyCleanup(status, terminalReason)"}
    Term --> Classify

    Classify -->|"success (clean completion)"| Clean
    Classify -->|"bailed + deny/abort gate"| Clean
    Classify -->|"suspended / paused"| Preserve
    Classify -->|"bailed + halt (D2) / terminalReason absent"| Preserve
    Classify -->|"failed / tripwire (conservative)"| Preserve

    Clean["cleanupRun: sandbox.destroy() →<br/>rm(workingDir, recursive, force)<br/>(best-effort, secret-free)"]
    Preserve["no-op: leave workingDir on disk<br/>+ preserve snapshot (resume anchor)"]

    Preserve -.->|"resume later"| ReMat["Story 6.5 re-materialize<br/>from origin"]

    subgraph OOB["out-of-band TTL sweeper (hard-kill orphans)"]
      Sweep["sweepOrphans(workspaceRoot, ttlMs, now)"]
      SweepDecide{"age > ttl AND not isActive(runId)?"}
      Sweep --> SweepDecide
      SweepDecide -->|yes| RmDir["rm child dir<br/>(strictly within workspaceRoot)"]
      SweepDecide -->|no| Keep["keep (fresh or live run)"]
    end

    Note["snapshot store (LibSQL) is never touched by the filesystem sweep —<br/>snapshot survives; its retention TTL is the store's own concern"]
    OOB -.- Note
```

**Architectural assumptions:** cleanup is the resume-time counterpart's *teardown* sibling — it runs from the
workflow lifecycle callbacks, not as a step. The D2 decision is the load-bearing rule: only clean completion
and gate deny/abort destroy the working dir + sandbox; suspend and HALT preserve both the working dir and the
snapshot so the run stays resumable (6.5 reconstructs a TTL-swept working dir from `origin`). The out-of-band
TTL sweeper is the backstop for hard kills that skip `onError`; it is scoped strictly to the workspace
filesystem and is structurally incapable of deleting a snapshot. `terminalReason` is the minimal additive
discriminator the cleanup decision needs; written by later epics, it defaults to **preserve** when unset.

## Dev Agent Record

**Start Date**: 2026-06-06
**Completion Date**: 2026-06-06

### Implementation Summary

Shipped the FR23/D2 terminal-state cleanup as a single relative-import-free module
(`src/mastra/workspace/develop-story/cleanup.ts`) plus one additive optional state field
(`terminalReason`). The module exports a pure disposition predicate (`classifyCleanup` /
`shouldCleanup`), a best-effort teardown helper (`cleanupRun`), an out-of-band TTL orphan
sweeper (`sweepOrphans`), and a lifecycle-hook factory (`createCleanupHooks` → `{ onFinish,
onError }`). Everything is dependency-injected (sandbox handle, `rm`/`readdir`/`stat`, `now`,
`isActive`) so the **entire** module is `node:test`-covered with no tsc-only step. No workflow
wiring or `src/mastra/index.ts` change (IV6) — that is the assembly epic's job.

### Implementation Approach

- **`cleanup.ts`** — `classifyCleanup({status, terminalReason})` implements decision D2: `success`
  → `cleanup`; `bailed` + `terminalReason ∈ {deny, abort}` → `cleanup`; everything else
  (`suspended`/`paused`/`waiting`, `bailed`+`halt`/absent, `failed`/`tripwire`, and any other
  status) → `preserve` (conservative default never destroys a recoverable run). `shouldCleanup` is
  the boolean convenience. `cleanupRun` does `await sandbox?.destroy?.()` then
  `rm(workingDir, {recursive, force})`, each wrapped in try/catch that logs a secret-free warning
  and never throws (best-effort lifecycle teardown, NFR8). `sweepOrphans` enumerates direct
  children of `workspaceRoot`, applies a scope guard (rejects `.`/`..`, path separators, absolute
  names), and removes dirs older than `ttlMs` that are not `isActive` — returning swept names; it
  touches nothing outside the root, so the LibSQL snapshot store is structurally unreachable.
  `createCleanupHooks` is the thin factory wiring `onFinish`/`onError` to the predicate + `cleanupRun`,
  reading `state.terminalReason`, `state.workingDir`, and the live sandbox from
  `requestContext.get('sandbox')`.
- **`state.ts`** — added the additive optional `terminalReason: z.enum(['completed','deny','abort','halt'])`
  with a `.describe(...)` documenting its writers (Epics 12/13) and the absent ⇒ preserve default.
- **`cleanup.spec.ts`** — `node:test` + `node:assert/strict`, object-literal spies, `fs.mkdtemp`
  temp dirs cleaned in `afterEach`, injected `now` + backdated `utimes` mtimes for deterministic TTL,
  and a sentinel outside the root proving the sweep scope guard.

### Deviations from the plan (verified against the real modules on disk)

None of substance. The plan's exact code shapes were followed. Minor additive test coverage beyond
the plan's enumerated cases: extra `classifyCleanup` rows (`waiting`, `canceled`, `running`, and a
`bailed`+`completed` non-deny/abort reason), an async-`isActive` case, a no-`workingDir` cleanup
no-op, and a non-directory-entry skip case — all to harden the D2 predicate and sweeper guards.
`TerminalReason` is deliberately duplicated between `cleanup.ts` and `state.ts` (no relative import,
per the node:test-runnable constraint), documented in both files.

### Testing Results

- `npm test`: ✅ 61/61 tests pass, 0 fail (11 new tests in `cleanup.spec.ts` covering AC1–AC4 / IV1–IV5).
- `npx tsc --noEmit`: ✅ exit 0 — clean (IV7).
- `src/mastra/index.ts`: ✅ unchanged (IV6) — confirmed via `git status`.

### File List

- **Added**: `src/mastra/workspace/develop-story/cleanup.ts`
- **Added**: `src/mastra/workspace/develop-story/cleanup.spec.ts`
- **Modified**: `src/mastra/workflows/develop-story/state.ts` (additive optional `terminalReason` field)

## QA Handoff

**Completed**: 2026-06-06
**Developer**: Dev Agent (develop-story pipeline)
**Branch**: feature/story.6.6.cleanup-orphan-gc
**PR**: [PR link — added in Step 4]

### Summary of Changes

Three files: new `cleanup.ts` (pure D2 predicate + best-effort teardown + TTL orphan sweeper +
lifecycle-hook factory, all dependency-injected), additive optional `terminalReason` field in
`state.ts`, and new `cleanup.spec.ts` (node:test, 11 tests). No workflow assembly, no
`src/mastra/index.ts` change (IV6). The module is pure/injected, so QA can run it offline with no
git remote, tokens, or real workflow run.

### Testing Instructions for QA

1. `npm test` → expect 61/61 pass; the 11 `cleanup.spec.ts` cases cover AC1–AC4 / IV1–IV5.
2. `npx tsc --noEmit` (or `./node_modules/.bin/tsc --noEmit`) → expect exit 0 (IV7).
3. `git status src/mastra/index.ts` → expect no change (IV6).
4. Read `cleanup.ts` `classifyCleanup` and confirm the D2 mapping; read `state.ts` and confirm the
   `terminalReason` optional enum with its `.describe(...)`.

### Areas Requiring Special Attention

- **D2 ambiguity**: a bare `bailed` (no `terminalReason`) must classify as **preserve** — the most
  load-bearing rule. Covered by the classify table.
- **Sweeper scope escape**: `sweepOrphans` must never remove a path outside `workspaceRoot`. Covered
  by the scope-guard test (hostile `..`/`../escape`/`nested/child` dirents) and the out-of-root
  sentinel in the happy-path test.
- **Best-effort teardown**: throwing `destroy()`/`rm` must warn (secret-free) and not throw.

### Known Limitations

- This story ships **importable modules only** — no `onFinish`/`onError` wiring into a registered
  workflow and no sweeper scheduler (cron/interval/CLI). Wiring is Epic 12; writing `terminalReason`
  (deny/abort vs halt) is Epics 12/13. Snapshot-retention TTL (LibSQL side) is the store's own
  concern, out of scope here.
- `TerminalReason` is intentionally duplicated in `cleanup.ts` and `state.ts` (no relative import,
  to keep the module node:test-runnable); drift is caught by `tsc` on the assembly epic's wiring.

### QA Prerequisites Checklist

- [ ] All acceptance criteria implemented
- [ ] Unit tests written and passing
- [ ] Integration tests passing (if applicable)
- [ ] Code review completed and approved
- [ ] PR merged to develop branch
- [ ] No console.log statements or debugging code left in
- [ ] CI/CD pipeline passing

## QA Report

**QA Status**: ✅ PASS
**QA Engineer**: QA Engineer (qa-story, develop-story pipeline)
**Testing Date**: 2026-06-06
**Quality Score**: 100/100
**Gate Decision**: PASS

- **Full Report**: [story.6.6.qa.1.cleanup-orphan-gc.md](./story.6.6.qa.1.cleanup-orphan-gc.md)
- **Gate File**: [story.6.6.gate.1.cleanup-orphan-gc.yml](./story.6.6.gate.1.cleanup-orphan-gc.yml)

### Test Coverage Summary

- **Acceptance Criteria Tested**: 4/4 (+ IV1–IV7)
- **Tests Executed**: 11 new (61/61 full suite)
- **Critical Issues**: 0
- **NFR Status**: Security: PASS, Performance: PASS, Reliability: PASS, Maintainability: PASS

### Key Findings

No critical issues identified. One informational note: `TerminalReason` is intentionally duplicated between `cleanup.ts` and `state.ts` (node:test-runnable constraint), documented in both and tsc-guarded.

## Bug Reports

### Open Bugs

[No open bugs]

### In QA Verification

[No bugs in verification]

### Closed Bugs

[No closed bugs]

## Change Log

| Date | Version | Description | Author |
| --- | --- | --- | --- |
| 2026-06-06 | 1.0 | Initial draft created by Scrum Master | SM Agent |
| 2026-06-06 | 1.1 | Review #1 pass (9/10) — added Dev Agent Record stub, clarified spec `.ts`-exception + stale test-runner citation; status → Ready for Development | Review-Story |
| 2026-06-06 | 1.2 | Implemented cleanup.ts (classifyCleanup/shouldCleanup/cleanupRun/sweepOrphans/createCleanupHooks) + additive `terminalReason` state field + cleanup.spec.ts (11 tests). 61/61 tests pass, tsc clean (IV7), index.ts unchanged (IV6); status → Ready for Review | Dev Agent |
