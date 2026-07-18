---
id: story.13.3.plan
title: "Implementation Plan: pre-finalise gate (FR25)"
type: plan
story-ref: story.13.3.pre-finalise-gate.md
---

# Implementation Plan: `pre-finalise` gate (FR25)

> Requirements and acceptance criteria: [story.13.3.pre-finalise-gate.md](story.13.3.pre-finalise-gate.md)

## Overview

Wire the first concrete approval gate into the **real finalise stage**. `finaliseStep` gains a thin
pre-flight branch at the top of `execute`: when `pre-finalise` is active it delegates to the Story-13.2
`suspendForApproval` primitive **before** running `finaliseAgent` (the accept-write), suspending with a
DoD-summary + PR-URL payload. Approve falls through to the unchanged finalise body; deny `bail()`s the run
(story un-accepted, tracker untouched). With the gate unset, the branch is skipped and the step is
byte-behaviour-identical to HEAD (FR19). New net code: one pure payload builder (+ spec), one gate branch,
one harness.

## Task-by-Task Implementation Guide

### Task 1: Pure `pre-finalise` payload builder

**Files to add:**
- `src/mastra/workflows/develop-story/pre-finalise-payload.ts` — zod + `./state` type-only import; no
  `@mastra/core`.

**Exact shape:**

```ts
import type { DevelopStoryState } from './state';

/**
 * Build the `pre-finalise` suspend payload from already-resolved State — NO agent run (suspending
 * before the accept-write). NFR8: gate context only, never a resolved secret/token. The agent's
 * computed `dodBody` is deliberately NOT used: it is produced by the same `.generate()` call that
 * writes `status: accepted`, so computing it here would violate "suspend BEFORE accept".
 */
export function buildPreFinalisePayload(state: DevelopStoryState): Record<string, unknown> {
  const qaGate = state.lastQaGate ?? 'NONE';
  const storyRef = [state.epicId, state.storyId].filter(Boolean).join('.') || 'story';
  return {
    gate: 'pre-finalise',
    epicId: state.epicId,
    storyId: state.storyId,
    prUrl: state.prUrl,
    qaGate,
    dodSummary: `Story ${storyRef} — QA gate: ${qaGate}. Approve to accept the story, comment the DoD on the PR, and close the tracker issue.`,
  };
}
```

- Tolerate `undefined` `prUrl`/`lastQaGate`/`epicId`/`storyId` (optional State fields) — never throw.
- Keys are gate context only — no `token`/`credential`/`secret`/`password`.

### Task 2: Co-located spec for the payload builder

**Files to add:**
- `src/mastra/workflows/develop-story/pre-finalise-payload.spec.ts` — `node:test` + `node:assert/strict`,
  import `./pre-finalise-payload.ts` WITH the `.ts` extension.

**Assertions:**
- `gate === 'pre-finalise'`; `prUrl` + `qaGate` echoed from a sample State; `dodSummary` is a non-empty
  string mentioning the gate verdict.
- Builds without throwing when `prUrl`/`lastQaGate` are absent (falls back to `'NONE'`).
- No secret-shaped key present (`Object.keys` ∩ {token, credential, secret, password} === ∅) — structural
  NFR8 guard.

### Task 3: Wire the gate into `finaliseStep`

**Files to modify:**
- `src/mastra/workflows/develop-story/steps/finalise-step.ts`.

**Exact changes:**

1. Imports (add):
```ts
import { gatesForStage } from '../approval-gates';
import { suspendForApproval } from '../approval-gate-step';
import { approvalResumeSchema, type ApprovalOutcome } from '../approval-decision';
import { buildPreFinalisePayload } from '../pre-finalise-payload';
```

2. Step config (add `suspendSchema` + `resumeSchema` — inert when the gate never fires):
```ts
export const finaliseStep = createStep({
  id: 'finalise',
  description: 'Stage 7: ... (pre-finalise gate may suspend before the accept-write).',
  inputSchema: z.object({}).passthrough(),
  outputSchema: finaliseStepOutputSchema,
  stateSchema: developStoryStateSchema,
  suspendSchema: z.object({}).passthrough(),
  resumeSchema: approvalResumeSchema,
  execute: async ({ state, setState, requestContext, suspend, resumeData, bail }) => {
    // ── pre-finalise gate (Story 13.3) — BEFORE accept / DoD-comment / tracker-close ──
    if (gatesForStage('finalise', state.approvalGates).includes('pre-finalise')) {
      const r = await suspendForApproval(
        { state, setState, resumeData, suspend },
        {
          gate: 'pre-finalise',
          buildPayload: () => buildPreFinalisePayload(state),
          resumeLabel: 'Approve finalise — accept story, comment DoD, close tracker?',
        },
      );
      if (resumeData === undefined) return r as never;     // first pass — propagate suspend sentinel
      const outcome = r as ApprovalOutcome;
      if (outcome.kind === 'teardown') {
        // deny/abort → primitive already set terminalReason + appended approvalLog[deny] (AC3/IV2)
        return { ok: false as const, blockingIssues: ['pre-finalise: denied — story left un-accepted; tracker untouched'] };
      }
      // proceed (approve) → fall through to the EXISTING finalise body, unchanged
    }

    // ── existing body (unchanged) ──
    if (!state.resolvedStoryFile) { /* ...as today... */ }
    // ...finaliseAgent.generate(...) accept-write + report transition...
  },
});
```

**Notes:**
- The deny exit MUST be `return bail({ ok:false, blockingIssues:[...] })` — **not** a plain
  `return { ok:false, ... }`. The spine is `….then(finaliseStep).then(commitStep)` — an UNCONDITIONAL
  chain (`develop-story-workflow.ts:150-151`), and `commitStep.execute` ignores `inputData` (destructures
  only `{ state, setState, requestContext }` — `commit-step.ts:50`), so it runs `closeIssueHook` (tracker
  close) + commit/push REGARDLESS of finalise's `{ ok:false }` output. A plain `return` from the deny
  branch would therefore let Stage 8 fire on deny — closing the tracker and pushing the commit, the exact
  side-effects AC3/IV2 forbid. Only `bail()` early-finishes the run and prevents `commitStep` from
  executing. `bail()` also leaves `terminalReason='deny'` set by the primitive so `classifyCleanup` tears
  the dir down (FR23). Confirm the `bail` ctx + teardown shape against `approval-gate-step.harness.ts:96`.
- The branch is the FIRST statement in `execute`; the `!state.resolvedStoryFile` guard and the
  `finaliseAgent` call follow unchanged on the proceed/inactive path.
- Do NOT add the gate to `develop-story-workflow.ts` — it lives inside the existing `finaliseStep`; the
  spine shape is unchanged (IV3).

### Task 4: Suspend/resume round-trip harness

**Files to add:**
- `src/mastra/workflows/develop-story/pre-finalise-gate.harness.ts` — mirror `approval-gate-step.harness.ts`.

**Structure (copy the 13.2 harness scaffold, swap the gate body):**
- Throwaway workflow: `gateStep` (replicates `finaliseStep`'s gate branch, calling `suspendForApproval`
  with `buildPreFinalisePayload`) `.then(finaliseBodyStub)` — where `finaliseBodyStub` pushes
  `'accept-ran'` to `execLog` (the accept proxy) and a `closeTrackerStub` pushes `'tracker-closed'`.
- `stateSchema = developStoryStateSchema`; real `Mastra` + `LibSQLStore`; resume via
  `resumeDevelopStoryRun`.
- Seed `buildInitialState` with `currentStage:'finalise'`, `prUrl:'https://example.test/pr/1'`,
  `lastQaGate:'PASS'`, and `approvalGates:['pre-finalise']` for the suspend scenarios (or `[]` for the
  gate-unset scenario).

**Scenarios:**
1. **Approve (IV1/AC1/AC2):** `start` → `status==='suspended'`; assert `suspendedFor==='approval'`,
   `pendingApproval.gate==='pre-finalise'`, and the suspended payload (read from
   `pendingApproval.payload`) carries `prUrl` + a non-empty `dodSummary`. Resume `{ decision:'approve' }`
   → `status==='success'`, `execLog` includes `'accept-ran'` + `'tracker-closed'`, `approvalLog` has one
   `approve` entry, pending markers cleared.
2. **Deny (IV2/AC3):** resume `{ decision:'deny', note:'hold' }` → `execLog` does NOT include
   `'accept-ran'` (un-accepted) or `'tracker-closed'` (untouched); `terminalReason==='deny'`;
   `approvalLog` has a `deny` entry; assert `classifyCleanup({status:'bailed', terminalReason:'deny'})
   === 'cleanup'` as a pure call.
3. **Gate-unset baseline (IV3):** `start` with `approvalGates:[]` → status is terminal, never
   `'suspended'`; `execLog` includes `'accept-ran'` directly (no suspend); `approvalLog` empty.

### Task 5: Verify

- `npm test` (new spec passes; existing unaffected).
- `node_modules/.bin/tsx src/mastra/workflows/develop-story/pre-finalise-gate.harness.ts` → PASS banner.
- `npx tsc --noEmit` → exit 0.
- `git diff src/mastra/index.ts` empty; `develop-story-workflow.ts` unchanged.

## Key Patterns and References

- **13.2 primitive** — `src/mastra/workflows/develop-story/approval-gate-step.ts` (`suspendForApproval`)
  and `approval-decision.ts` (`approvalResumeSchema`, `ApprovalOutcome`, `resolveApprovalOutcome`).
- **13.1 registry** — `approval-gates.ts` (`gatesForStage`, `GATE_REGISTRY['pre-finalise'].stage ===
  'finalise'`).
- **Harness template** — `approval-gate-step.harness.ts` (throwaway workflow + stub steps + warm tree +
  `resumeDevelopStoryRun`). Copy its scaffold verbatim; only the gate body + scenarios differ.
- **State fields** — `state.prUrl` (`create-pr-step.ts:103`), `state.lastQaGate` (`qa-loop-body-step`),
  approval fields (`state.ts:239-265`).
- **Side-effect map** — accept = `finalise-agent.ts` Step 5a; tracker-close = `commit-step.ts:119-121`;
  DoD comment = `tracker-hooks.ts` `postPRCommentHook` (not yet spine-wired).

## Testing Approach

- **Unit (strip-types `.spec.ts`):** `pre-finalise-payload.spec.ts` — payload shape, fallback, NFR8
  no-secret guard.
- **Integration (`*.harness.ts`, `tsx`):** approve / deny / gate-unset round-trips against a real
  `Mastra` + `LibSQLStore`, using a stub finalise body (no model call).
- **Typecheck:** `tsc --noEmit` covers `finalise-step.ts` (no spec — imports `@mastra/core`).
- **Baseline:** the gate-unset harness scenario + an empty `git diff src/mastra/index.ts` prove FR19.
