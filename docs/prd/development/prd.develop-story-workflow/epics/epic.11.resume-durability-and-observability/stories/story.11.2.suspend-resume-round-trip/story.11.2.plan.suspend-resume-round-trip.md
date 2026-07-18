---
id: story.11.2.plan
title: "Implementation Plan: suspend() / run.resume() round-trip"
type: plan
story-ref: story.11.2.suspend-resume-round-trip.md
---

# Implementation Plan: suspend() / run.resume() round-trip

> Requirements and acceptance criteria: [story.11.2.suspend-resume-round-trip.md](story.11.2.suspend-resume-round-trip.md)

## Overview

A **mechanics-first** story: Story 11.1 made snapshots persist; this story proves they are
**resumable**. The work is (1) verify how `@mastra/core 1.38.0` re-enters on `run.resume()`;
(2) implement the resume entrypoint that composes the Epic 6 re-materialize gate with
`run.resume()` so a cold-process resume rebuilds `workingDir` from `origin` **first** (FR12a);
(3) drive a verification-scoped suspend; (4) prove state survives intact and the run continues from
the correct stage; (5) prove warm resume is <2s. Expect **one small new helper** (the resume
entrypoint) plus a verification suspend trigger — or, if the gate-as-step-1 is proven to re-fire on
resume, a documented "no new entrypoint needed" outcome.

> **Load-bearing unknown (Task 1):** Mastra re-enters at the *suspended* step on `resume()`, so the
> `rematerializeGateStep` (workflow step 1) may **not** auto-run mid-pipeline. The caller-side
> re-materialize (mechanism A) is the expected resolution; mechanism B (engine replays the gate) is
> only valid if the live behaviour proves it. **Settle this before writing the entrypoint.**

## Task-by-Task Implementation Guide

### Task 1: Verify resume re-entry mechanics

**Files to inspect (no change):**
- `node_modules/@mastra/core/dist/workflows/workflow.d.ts:254-260` (`createRun` — async), `557-575`
  (`resume({ resumeData?, step?, label?, requestContext? })`), `590-612` (`resumeAsync`).
- `node_modules/@mastra/core/dist/workflows/step.d.ts` — `ExecuteFunctionParams` (`suspend`,
  `resumeData`, `resume`), `suspendSchema`, `resumeSchema`.
- `src/mastra/workflows/develop-story/develop-story-workflow.ts:82` — gate is step 1.
- `src/mastra/workflows/develop-story/steps/rematerialize-gate-step.ts:25-43` — JSDoc claims
  "Runs on resume, BEFORE the resume-detector".

**What to settle (record in Dev Agent Record):**
1. Does `run.resume()` replay from the top (re-running step 1, the gate) or re-enter only at the
   suspended step? Confirm empirically with a 2–3 step throwaway workflow that `suspend()`s in the
   middle and logs which steps execute on `resume()`.
2. Confirm `requestContext` is **not** part of the snapshot (it is ephemeral) — the resumed step
   must get `workingDir`/`sandbox`/`gitCredential` from a freshly supplied `requestContext`.
3. Pick mechanism **A** (caller re-materializes, passes `requestContext` to `resume()`) unless (1)
   proves the gate re-fires (mechanism **B**).

### Task 2: Resume entrypoint composing re-materialize → resume

**File to create (mechanism A):** `src/mastra/workspace/develop-story/resume-run.ts`

**Shape (illustrative — verify `resume()` param names against the lockfile before relying on them):**
```ts
import type { RequestContext } from '@mastra/core/...'; // confirm export path
import { isWorkingTreeReady, reMaterialize } from './re-materialize';
import { createRunSandbox } from './sandbox';
import { cloneRepo } from './provision';
import { resolveGitAuth } from '../../tools/develop-story/auth/git-auth';
import { resolveSecret } from '../../tools/develop-story/auth/secret-backend';

// `workflow` is the registered developStoryWorkflow; `snapshotState` is the persisted state for runId.
export async function resumeDevelopStoryRun({ workflow, runId, snapshotState, resumeData }) {
  const run = await workflow.createRun({ runId });

  const { workingDir, storyBranch, repoUrl, baseBranch, repoHost, credentialsRef } = snapshotState;
  const requestContext = /* new RequestContext() — confirm constructor/factory */;

  const git = /* same execFile-backed runner the gate uses */;
  if (await isWorkingTreeReady({ workingDir, storyBranch, git })) {
    // WARM: re-attach, no re-clone (NFR3 <2s)
    const sandbox = createRunSandbox({ workingDir });
    await sandbox.start?.();
    requestContext.set('workingDir', workingDir);
    requestContext.set('sandbox', sandbox);
  } else {
    // COLD: reconstruct from origin FIRST (FR12a)
    const credential = resolveGitAuth({ credentialsRef, repoHost, resolveSecret });
    const { sandbox } = await reMaterialize({
      repoUrl, baseBranch, storyBranch, workingDir, credential,
      cloneRepo, git, createRunSandbox,
    });
    requestContext.set('workingDir', workingDir);
    requestContext.set('sandbox', sandbox);
    requestContext.set('gitCredential', credential); // ephemeral — NEVER setState (NFR8)
  }

  return run.resume({ requestContext, resumeData });
}
```

**Reuse, do not duplicate:** the warm/cold branch above is the **same logic** as
`rematerialize-gate-step.ts:55-89`. If practical, extract that body into a shared
`reMaterializeIntoRequestContext(...)` helper imported by **both** the gate step and the entrypoint —
single source of truth. Keep it `@mastra/core`-free where possible so a pure portion is `.spec.ts`-able.

> If Task 1 → mechanism **B**, skip the entrypoint; document that the gate-as-step-1 re-fires on
> resume and the only caller obligation is supplying `requestContext` for the warm case.

### Task 3: Verification-scoped suspend trigger

**No permanent spine change.** Produce a suspended snapshot via Mastra's native `suspend()` for
verification only. Options (pick the least invasive):
- a throwaway/driver test step that calls `suspend({...}, { resumeLabel })` mid-pipeline, or
- a temporary, clearly-marked suspend in a copy of the loop body used only by the harness.

Declare a `suspendSchema`/`resumeSchema` if a payload round-trips. **Document** the trigger so
Story 11.3 replaces it with the real resume-detector HALT. Do **not** leave a suspend baked into
`develop-story-workflow.ts`.

### Task 4: State-survives-round-trip verification

```
1. Drive run → suspend mid-develop. Capture snapshotState (workingDir, storyBranch, currentStage,
   developIterCount, qaCycleCount, reportPath, provisioned).
2. WARM: resumeDevelopStoryRun({...}) → assert resumed state === captured for those fields, and the
   run re-enters at the suspended stage (not the top).
3. COLD: kill process; `rm -rf $workspaceRoot/$runId`; fresh process; resumeDevelopStoryRun({...})
   → assert tree re-cloned + storyBranch checked out BEFORE the stage runs, then continues.
```

### Task 5: Warm-resume latency (<2s)

```
const t0 = performance.now();
await resumeDevelopStoryRun({ workflow, runId, snapshotState });  // warm path
const dt = performance.now() - t0;   // assert dt < 2000 (to first resumed-step execution)
```
Record the measured time in the Dev Agent Record. The warm path must hit the `isWorkingTreeReady`
re-attach no-op, not a clone (`rematerialize-gate-step.ts:56-63`).

### Task 6: Regression + type-check gates

```bash
npx tsc --noEmit          # IV4 — exit 0
npm run build             # composition still loads
# IV3 — existing weatherAgent still answers:
curl -s -X POST http://localhost:4111/api/agents/weather-agent/generate \
  -H "Content-Type: application/json" \
  -d '{"messages":[{"role":"user","content":"What is the weather in London?"}]}'
npm test                  # only if a new pure helper + .spec.ts was added
```

## Key Patterns and References

- **`resume({ requestContext })` is the seam** — `requestContext` is not snapshotted; the caller
  repopulates `workingDir`/`sandbox`/`gitCredential` (`workflow.d.ts:557-575`).
- **Re-materialize primitives** live in `workspace/develop-story/{re-materialize,sandbox,provision}.ts`
  and `tools/develop-story/auth/{git-auth,secret-backend}.ts` — wire them exactly as
  `rematerialize-gate-step.ts:6-10,74-88`.
- **Cleanup preserves the suspended snapshot** — `classifyCleanup('suspended') → 'preserve'`
  (`cleanup.ts`); do not alter.
- **NFR8** — credential on `requestContext` only, never `setState`/logs (`rematerialize-gate-step.ts:88`).
- **ADR 0001** — resume re-enters stages; side-effects must be re-run-safe; no `current_step` lock or
  self-advancing side file (`adr.0001...md:41-92`).
- **Strip-types boundary** — entrypoint imports `@mastra/core` → `tsc`-verified; only a pure predicate
  gets `.spec.ts` (project memory `test-runner-strip-types-constraints`).

## Testing Approach

- **Primary:** harness — suspend → resume restores state + continues from correct stage (warm and
  cold), warm <2s, `tsc --noEmit` clean, `mastra build` loads, `weatherAgent` unaffected.
- **Unit:** only if a pure warm-vs-cold predicate or a shared `reMaterializeIntoRequestContext` pure
  portion is extracted — co-located strip-types-safe `*.spec.ts`. Model on `re-materialize.spec.ts`
  and `cleanup.spec.ts`.
- **No migration test** — there is no migration; resume rides Story 11.1's snapshot store.
