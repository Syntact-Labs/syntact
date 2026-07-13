---
id: story.13.6.plan
title: "Implementation Plan: Deny/abort teardown + resume-detector awareness"
type: plan
story-ref: story.13.6.deny-teardown-and-resume-awareness.md
---

# Implementation Plan: Deny/abort teardown + resume-detector awareness

> Requirements and acceptance criteria: [story.13.6.deny-teardown-and-resume-awareness.md](story.13.6.deny-teardown-and-resume-awareness.md)

## Overview

Two additive seams on the already-built Story-13.2 gate primitive, both composing existing Epic-11
machinery rather than re-implementing it:

1. **Deny/abort full teardown** — the 13.2 primitive already sets `state.terminalReason='deny'/'abort'`;
   this story proves the Epic-11 `createCleanupHooks` lifecycle path *actually* removes the working dir and
   destroys the sandbox (end-to-end, not just the pure `classifyCleanup` disposition the 13.2 harness
   asserted).
2. **Resume re-present** — a pure `classifyResumeSuspend(state.suspendedFor)` discriminator (`'approval'` →
   `'re-present'`, `'durability'`/absent → `'continue'`) plus a guard branch in the resume-detector gate, so
   a cold-resumed approval-suspend re-materializes (already done by `resumeDevelopStoryRun`) and then
   re-presents the pending approval instead of silently skipping it.

Net new code is small: one pure helper (+ spec), one additive gate branch, two `*.harness.ts` proofs. No
spine rewrite, no new store, no schema reshape; with no gate active the autonomous baseline (FR19) is
preserved bit-for-bit.

## Task-by-Task Implementation Guide

### Task 1: Pure resume-suspend discriminator

**Files to modify:**
- `src/mastra/workflows/develop-story/steps/resume-gate-decision.ts` — add the discriminator (this module
  is already `@mastra/core`-free: type-only `ArtifactReport` import, so it strips-and-loads).
- `src/mastra/workflows/develop-story/steps/resume-gate-decision.spec.ts` — add assertions.

**Exact changes** (append near `resolveResumeChoice`, mirroring its doc style):

```ts
/**
 * Story 13.6 — resume-suspend discriminator. A suspended-for-approval run must be RE-PRESENTED on resume
 * (never silently skipped); a durability suspend continues silently (the Epic-11 path). Keyed on
 * `state.suspendedFor` (NOT terminalReason — a suspended run has no terminalReason while paused). Pure.
 * [Source: state.ts:243-246 "drives resume-detector messaging"; epic.13 §Story 13.6 AC2]
 */
export function classifyResumeSuspend(
  suspendedFor: string | undefined,
): 're-present' | 'continue' {
  return suspendedFor === 'approval' ? 're-present' : 'continue';
}

/**
 * True only when the snapshot is an in-flight approval suspend — `suspendedFor==='approval'` AND a
 * `pendingApproval` is set. The precise condition the resume-detector re-presents on (a bare
 * `suspendedFor` with no pending request is not re-presentable). Type-only on state (no runtime import).
 */
export function isApprovalSuspend(state: {
  suspendedFor?: string;
  pendingApproval?: unknown;
}): boolean {
  return state.suspendedFor === 'approval' && state.pendingApproval != null;
}
```

**Spec additions** (`resume-gate-decision.spec.ts`, `node:test` + `node:assert/strict`, import with `.ts`):

```ts
test('classifyResumeSuspend: approval re-presents, durability/absent continue', () => {
  assert.equal(classifyResumeSuspend('approval'), 're-present');
  assert.equal(classifyResumeSuspend('durability'), 'continue');
  assert.equal(classifyResumeSuspend(undefined), 'continue');
});

test('isApprovalSuspend: true only with suspendedFor=approval AND a pendingApproval', () => {
  assert.equal(isApprovalSuspend({ suspendedFor: 'approval', pendingApproval: { gate: 'pre-finalise' } }), true);
  assert.equal(isApprovalSuspend({ suspendedFor: 'approval' }), false);        // no pending request
  assert.equal(isApprovalSuspend({ suspendedFor: 'durability', pendingApproval: {} }), false);
  assert.equal(isApprovalSuspend({}), false);
});
```

### Task 2: Make the resume-detector gate approval-aware

**Files to modify:**
- `src/mastra/workflows/develop-story/steps/resume-detector-gate-step.ts` — add an approval-aware branch.

**Exact changes** — import the new helpers and add a guard near the top of `execute`, after the signals are
assembled and BEFORE the fresh-run short-circuit / agent call (so an approval snapshot is never mistaken for
fresh or silently advanced):

```ts
import { verifyStages, earlierStageBlockers, isFreshRun, resolveResumeChoice,
         classifyResumeSuspend, isApprovalSuspend } from './resume-gate-decision';
// ...
// Story 13.6 (AC2/AC3): an approval suspend is re-presented, never silently skipped. The native
// run.resume() path re-enters the suspended gate step directly (where 13.2's no-decision re-suspend
// already re-presents, after resumeDevelopStoryRun re-materialized). THIS guard covers the
// re-invocation-over-snapshot path (Phase 0): do not advance past a pending approval.
if (classifyResumeSuspend(state.suspendedFor) === 're-present' && isApprovalSuspend(state)) {
  appendToReport(
    state.reportPath,
    `### ⏸️ Resume re-present — pending approval for gate '${state.pendingApproval?.gate}' ` +
      `(suspendedFor=approval) — re-presenting rather than skipping (FR13/Story 13.6).`,
  );
  // Leave suspendedFor + pendingApproval INTACT — only a real decision (suspendForApproval resume pass)
  // clears them. Persist currentStage for traceability; do not recommend a downstream skip stage.
  await setState({ ...state, currentStage: 'resume-detector-gate' });
  return { ok: true as const, recommendedStage: state.recommendedStage ?? 0 };
}
```

**Notes:**
- This is purely additive — the existing fresh-run short-circuit, agent call, and HALT contract are
  unchanged for the `'continue'` (durability/absent) case.
- `recommendedStage` falls back to `0` (or the stored value) — the owning gate's own stage is where the
  re-suspend will fire; we are not recommending a *skip-ahead*.
- The report note carries `state.pendingApproval?.gate` only (gate name) — never the payload's contents and
  never a secret (NFR8). `appendToReport` is the existing local helper (`resume-detector-gate-step.ts:64`).

**Design decision to settle while implementing:** confirm whether the production resume flow on a
re-invocation actually re-enters Phase 0 for an approval snapshot, or whether the native `run.resume()`
path (handled by `resumeDevelopStoryRun` → re-enter suspended step) is the only live path. If the latter is
the only path that production uses for approval resumes, the Phase-0 guard is a belt-and-braces safety net
(still correct, still tested) and the *primary* re-present proof is the cold-resume harness in Task 4. Record
the finding in the implementation report.

### Task 3: Deny/abort full-teardown harness

**Files to create:**
- `src/mastra/workflows/develop-story/deny-teardown.harness.ts`

**Structure** (mirror `approval-gate-step.harness.ts:1-69` for the workflow scaffold; add the cleanup-hook
drive):

```ts
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { RequestContext } from '@mastra/core/request-context';
import { createCleanupHooks } from '../../workspace/develop-story/cleanup';
// ... reuse the throwaway-workflow + warm-tree seeding from approval-gate-step.harness.ts ...

// Stub sandbox that records destroy() (the assertion target for the sandbox teardown).
function makeStubSandbox() {
  let destroyed = false;
  return { sandbox: { start: async () => {}, destroy: async () => { destroyed = true; } },
           wasDestroyed: () => destroyed };
}

async function denyTeardownScenario(decision: 'deny' | 'abort') {
  const { workingDir, runId, snapshotState, resumeWith } = await seedSuspendedGateRun(/* ... */);
  const { sandbox, wasDestroyed } = makeStubSandbox();

  // Resume with the teardown decision → 13.2 sets terminalReason.
  const result = await resumeWith({ decision });
  const finalState = /* read includeState */;
  assert.equal(finalState.terminalReason, decision, `${decision}: terminalReason set (AC1)`);

  // Drive the PRODUCTION lifecycle hook exactly as the engine would on finish.
  const rc = new RequestContext();
  rc.set('sandbox', sandbox);
  const { onFinish } = createCleanupHooks();
  await onFinish({ status: result.status, state: finalState, requestContext: rc } as any);

  assert.equal(existsSync(workingDir), false, `${decision}: working dir removed (FR23/IV1)`);
  assert.equal(wasDestroyed(), true, `${decision}: sandbox.destroy() called (IV1)`);
}

await denyTeardownScenario('deny');
await denyTeardownScenario('abort');
console.log('✅ deny-teardown.harness: deny + abort → dir removed + sandbox destroyed');
```

**Key references:**
- `createCleanupHooks().onFinish` reads `info.state.terminalReason` + `info.status`, classifies, and on
  `'cleanup'` runs `cleanupRun({ workingDir: state.workingDir, sandbox: requestContext.get('sandbox') })`.
  [`cleanup.ts:121-142`]
- The 13.2 harness's deny scenario (`approval-gate-step.harness.ts:200-221`) is the template for the resume
  leg; this harness *adds* the actual onFinish drive + on-disk assertions (the 13.2 harness stopped at the
  pure `classifyCleanup` call).
- Because `bail()` finishes as `status:'success'` in 1.38.0, `classifyCleanup` disposes `'cleanup'` either
  way — assert the *effect* (rm + destroy), not the status label.

### Task 4: Resume re-present + durability-passthrough harness

**Files to create:**
- `src/mastra/workflows/develop-story/resume-represent.harness.ts`

**Cold re-present (IV3):**

```ts
// 1. Seed a warm git tree with a COMMITTED sentinel; start the gate run → suspend.
//    (Commit the sentinel so it survives the cold re-clone — only committed work survives, re-materialize.ts.)
// 2. Force the cold path: rm -rf the working dir after the suspend.
// 3. Resume via the PRODUCTION entrypoint with NO decision:
const result = await resumeDevelopStoryRun({
  workflow, runId, snapshotState, resumeData: undefined, outputOptions: { includeState: true },
});
// 4. Assertions:
assert.ok(existsSync(join(workingDir, sentinelRelPath)), 'cold re-clone restored the committed sentinel (FR12a)');
assert.equal(result.status, 'suspended', 're-presented, not skipped (IV3)');
assert.equal(state.suspendedFor, 'approval', 'suspendedFor preserved on re-present');
assert.deepEqual(state.pendingApproval?.gate, ORIGINAL_GATE, 'same pending approval re-presented (not re-dispatched)');
```

- `resumeDevelopStoryRun` does the warm/cold branch itself; deleting the dir forces `isWorkingTreeReady`
  false → `reMaterialize` cold re-clone. [`resume-run.ts:117-142`, `re-materialize.ts:94-123`]
- The no-decision resume re-suspends inherently via `suspendForApproval` (`ctx.resumeData === undefined` ⇒
  first pass). [`approval-gate-step.ts:56-68`]

**Durability passthrough (IV4):**

```ts
// A second throwaway gate step that suspends with suspendedFor='durability' (not via suspendForApproval —
// just a plain durability suspend) resumes and CONTINUES (status 'success'/proceeds), no re-present.
assert.notEqual(result2.status, 'suspended', 'durability suspend continues silently (IV4 regression guard)');
```

This guards that approval-awareness did not change the Epic-11 durability resume path.

### Task 5: NFR8 no-leak + autonomous-baseline guard

**In both harnesses**, thread a fake secret (e.g. `const FAKE='ghp_HARNESS_FAKE_SECRET'`) into the run
(e.g. via a state field / request context that is NOT the payload) and assert:

```ts
const serialized = JSON.stringify(finalState);
assert.equal(serialized.includes(FAKE), false, 'NFR8: secret absent from state/snapshot');
assert.equal(JSON.stringify(state.pendingApproval).includes(FAKE), false, 'NFR8: secret absent from re-presented payload');
// cleanupRun logs only error messages (cleanup.ts:65,70) — capture the logger and assert no FAKE in warnings.
```

**Then run the gates:**
- `npx tsc --noEmit` → exit 0 (IV5).
- `npm test` → the extended `resume-gate-decision.spec.ts` passes; existing specs unaffected.
- `node_modules/.bin/tsx .../deny-teardown.harness.ts` and `.../resume-represent.harness.ts` → both PASS.
- `git diff --stat src/mastra/index.ts` empty; only `resume-detector-gate-step.ts` +
  `resume-gate-decision.ts(+spec)` changed among non-new files (IV5).

## Key Patterns and References

- **Compose, don't re-implement.** `classifyCleanup` / `cleanupRun` / `createCleanupHooks` (`cleanup.ts`),
  `reMaterialize` / `isWorkingTreeReady` (`re-materialize.ts`), `resumeDevelopStoryRun` (`resume-run.ts`),
  and `suspendForApproval` (`approval-gate-step.ts`) are all built and accepted — this story wires + proves
  them, adding only the pure discriminator and the gate guard.
- **Pure-decision / thin-step split (ADR 0001 §3).** The discriminator is a pure function in
  `resume-gate-decision.ts` (strip-types-safe, unit-tested); the gate step is the deterministic caller that
  wires it to `setState`/route. Same shape as `resolveResumeChoice` + `resume-detector-gate-step.ts`.
- **Strip-types boundary.** Pure module + spec under `npm test`; `@mastra/core`-importing harnesses via
  `tsx`. [project memory — test-runner-strip-types-constraints]
- **`bail()` early-finish (`@mastra/core 1.38.0`).** Finishes as `status:'success'`; assert teardown effect,
  not status label. [story.13.2 implementation report]

## Testing Approach

- **Unit (`resume-gate-decision.spec.ts`):** the discriminator + `isApprovalSuspend` truth table.
- **Harness `deny-teardown.harness.ts` (IV1):** deny + abort → `terminalReason` set → drive
  `createCleanupHooks.onFinish` → dir removed (on-disk assert) + stub `sandbox.destroy()` recorded.
- **Harness `resume-represent.harness.ts` (IV3/IV4):** cold re-clone restores the committed sentinel then
  re-presents (suspended, markers intact); durability suspend continues silently.
- **NFR8 (IV5):** injected fake secret absent from state/snapshot/re-presented payload/teardown logs.
- **Typecheck/baseline (IV5):** `tsc --noEmit` clean; `src/mastra/index.ts` + spine byte-identical except the
  additive resume-detector branch + the new helper.
