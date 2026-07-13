---
id: story.13.4.plan
title: "Implementation Plan: on-halt gate (FR26)"
type: plan
story-ref: story.13.4.on-halt-gate.md
---

# Implementation Plan: `on-halt` gate (FR26)

> Requirements and acceptance criteria: [story.13.4.on-halt-gate.md](story.13.4.on-halt-gate.md)

## Overview

Wire the cross-cutting `on-halt` gate into the two bounded loop bodies. A new `suspendOnHalt` helper
(built on the Story-13.2 reducers) is delegated to at each terminal-HALT site **after** the escalation
report entry is written: when `on-halt` is inactive it returns `kind:'halt'` and the site runs its existing
D2 preserve path unchanged; when active it suspends for a `continue`/`override`/`abort` decision. New net
code: one pure decision/payload module (+ spec), one wrapper, one harness, and a uniform 4-branch edit at
each HALT site in the two loop bodies.

## Task-by-Task Implementation Guide

### Task 1 + 2: Pure on-halt decision/escalation module (+ spec)

**Files to add:**
- `src/mastra/workflows/develop-story/on-halt-decision.ts` (zod + `./approval-decision` only)
- `src/mastra/workflows/develop-story/on-halt-decision.spec.ts`

```ts
// on-halt-decision.ts
import { z } from 'zod';

export const onHaltResumeSchema = z.object({
  decision: z.enum(['continue', 'override', 'abort']),
  note: z.string().optional(),
});
export type OnHaltResume = z.infer<typeof onHaltResumeSchema>;

/** Escalation context only — NFR8: never a resolved secret/token. */
export function buildHaltPayload(args: { site: string; escalation: string; stage: string }): Record<string, unknown> {
  return { gate: 'on-halt', site: args.site, stage: args.stage, escalation: args.escalation };
}
```

Spec assertions: schema accepts `continue`/`override`/`abort` (+ optional note), rejects `deny`/`approve`/`{}`;
`buildHaltPayload` echoes `site`/`stage`/`escalation` under `gate:'on-halt'` with no secret-shaped key.

### Task 3: `suspendOnHalt` wrapper

**Files to add:**
- `src/mastra/workflows/develop-story/on-halt-gate-step.ts` (imports `@mastra/core` types + pure helpers + `gatesForStage`).

```ts
import type { DevelopStoryState } from './state';
import { gatesForStage } from './approval-gates';
import { appendApprovalLog, buildPendingApproval, type ApprovalLogEntry } from './approval-decision';
import { onHaltResumeSchema, buildHaltPayload } from './on-halt-decision';

export interface OnHaltCtx {
  state: DevelopStoryState;
  setState: (s: DevelopStoryState) => Promise<void>;
  resumeData?: unknown;
  suspend: (payload: Record<string, unknown>, options?: { resumeLabel?: string | string[] }) => unknown;
}
export type OnHaltOutcome =
  | { kind: 'halt' }
  | { kind: 'suspend'; suspend: unknown }
  | { kind: 'proceed'; decision: 'continue' | 'override' }
  | { kind: 'teardown'; decision: 'abort' };

export async function suspendOnHalt(
  ctx: OnHaltCtx,
  opts: { stage: string; site: string; escalation: string; resumeLabel?: string; now?: () => string },
): Promise<OnHaltOutcome> {
  // Inactive → caller runs its existing D2 halt path unchanged (AC3, no latency).
  if (!gatesForStage(opts.stage, ctx.state.approvalGates).includes('on-halt')) {
    return { kind: 'halt' };
  }
  const now = opts.now ?? (() => new Date().toISOString());

  // First pass — suspend.
  if (ctx.resumeData === undefined) {
    const payload = buildHaltPayload({ site: opts.site, escalation: opts.escalation, stage: opts.stage });
    await ctx.setState({
      ...ctx.state,
      suspendedFor: 'approval',
      pendingApproval: buildPendingApproval('on-halt', payload, now()) as DevelopStoryState['pendingApproval'],
    });
    return { kind: 'suspend', suspend: ctx.suspend(payload, opts.resumeLabel ? { resumeLabel: opts.resumeLabel } : undefined) };
  }

  // Resume pass — resolve.
  const { decision, note } = onHaltResumeSchema.parse(ctx.resumeData);
  const entry: ApprovalLogEntry = { gate: 'on-halt', decision, at: now() };
  await ctx.setState({
    ...ctx.state,
    suspendedFor: undefined,
    pendingApproval: undefined,
    approvalLog: appendApprovalLog(ctx.state.approvalLog, entry) as DevelopStoryState['approvalLog'],
    ...(decision === 'abort' ? { terminalReason: 'abort' as const } : {}),
  });
  void note;
  return decision === 'abort' ? { kind: 'teardown', decision } : { kind: 'proceed', decision };
}
```

> Reuse note: this mirrors `suspendForApproval` but pins the on-halt decision subset and adds the
> `gatesForStage` no-op short-circuit + the `kind:'halt'` branch (so the caller's existing D2 path stays
> the default). If preferred, refactor `suspendForApproval` to share the suspend/append core — but keep the
> on-halt vocabulary and the `kind:'halt'` short-circuit distinct.

### Task 4: Wire into the loop bodies

**Files to modify:** `steps/develop-loop-body-step.ts`, `steps/qa-loop-body-step.ts`.

**Uniform per-site edit** (replace `setState({...halted, terminalReason:'halt'}) + return haltedOutput`):

```ts
// destructure the engine ctx: ({ state, setState, requestContext, suspend, resumeData, bail })
// ...write the escalation report entry exactly as today (appendToReport / appendStageTransition)...
const HALTED_OUTPUT = { /* the site's existing halted output shape */ };
const r = await suspendOnHalt(
  { state, setState, resumeData, suspend },
  { stage: 'qa-loop-body' /* or 'develop-loop-body' */, site: 'qa-cap', escalation: escalationReason,
    resumeLabel: 'Stuck run — continue / override / abort?' },
);
if (r.kind === 'halt') {
  // EXISTING D2 path, unchanged: preserve snapshot + exit loop.
  await setState({ ...state, qaCycleCount: cycleNum, qaHalted: true, lastQaGate: gate.gate, terminalReason: 'halt' });
  return { ...HALTED_OUTPUT };
}
if (r.kind === 'suspend') return r.suspend as never;          // first pass — suspend sentinel
if (r.kind === 'teardown') {                                   // abort
  return bail({ ...HALTED_OUTPUT });                           // terminalReason='abort' already set by helper
}
// proceed (continue / override) — EXIT the loop, advance the run, NO terminalReason='halt' (NFR1 intact)
await setState({ ...state, qaCycleCount: cycleNum, qaHalted: true, lastQaGate: gate.gate });
return { ...HALTED_OUTPUT };
```

> Note the proceed branch sets the loop-exit flag (`qaHalted`/`developHalted`) so `.dountil` exits, but
> OMITS `terminalReason:'halt'` so the lifecycle does not preserve-and-classify it as a halt — the run
> advances to the next stage. The bounded body is NOT re-entered (the cap counter is untouched) — NFR1.

**develop-loop-body-step.ts sites:** the cap return (lines ~154-168) and the Step-8 persist (lines
~348-359, the `halted` branch). Add `suspendSchema: z.object({}).passthrough()` + `resumeSchema:
onHaltResumeSchema` to the step config.

**qa-loop-body-step.ts sites:** cap (~202-205 and ~211-214), truncated (~279-286), empty-diff-unfixable
(~298-301), qa-fix-blocker (~313-322), PR-diverged (~344-352). Add the same schemas.

**Do NOT touch:** `isQaGateExit` success exit (~290) or the develop ready-for-review exit — not HALTs.

**FR19:** add a code comment that no alignment-mismatch/high-risk HALT exists in HEAD (develop-agent
FR19 gate is a non-halting proceed) — helper ready if one lands. Do not invent a site.

### Task 5: Harness

**Files to add:** `src/mastra/workflows/develop-story/on-halt-gate-step.harness.ts` (mirror
`approval-gate-step.harness.ts`).

- Build a throwaway `.dountil` workflow whose body forces the cap and delegates to `suspendOnHalt`
  (`stage:'qa-loop-body'`, `site:'qa-cap'`, a fixed `escalation` string). A continuation stub records
  `'advanced'`.
- **continue (active):** `approvalGates:['on-halt']`; start → suspended (assert `pendingApproval.gate==='on-halt'`,
  payload `escalation` present); resume `{decision:'continue'}` → `'advanced'` recorded, `approvalLog[continue]`.
- **abort (active):** resume `{decision:'abort'}` → bail, `terminalReason==='abort'`, `approvalLog[abort]`,
  `classifyCleanup({status:'bailed', terminalReason:'abort'})==='cleanup'` (pure call).
- **gate-unset:** `approvalGates:[]` → never suspended, `terminalReason==='halt'`, `qaHalted===true`,
  `approvalLog` empty.

### Task 6: Verify

- `npm test` (new spec passes); `tsx …/on-halt-gate-step.harness.ts` PASS banner; `npx tsc --noEmit` exit 0;
  `git diff src/mastra/index.ts` empty.

## Key Patterns and References

- **13.2 reducers** — `approval-decision.ts` (`buildPendingApproval`, `appendApprovalLog`, `isProceed`).
- **13.1 registry** — `approval-gates.ts` (`gatesForStage`; `on-halt` is `crossCutting:true`, `stage:'*'`).
- **HALT sites** — `develop-loop-body-step.ts:144-169,348-359`; `qa-loop-body-step.ts:202-214,279-352`.
- **Exit predicates (do not change)** — `develop-loop-check.ts` (`shouldExitDevelopLoop`, `MAX_ITER`),
  `qa-loop-check.ts` (`shouldExitQaLoop`, `isQaGateExit`, `MAX_QA_CYCLES`).
- **Cleanup** — `cleanup.ts:31-41` (`classifyCleanup`: abort→cleanup, halt→preserve).
- **Harness template** — `approval-gate-step.harness.ts` (throwaway workflow + `resumeDevelopStoryRun`).

## Testing Approach

- **Unit (strip-types `.spec.ts`):** `on-halt-decision.spec.ts` — resume schema accept/reject + payload
  shape + NFR8 no-secret guard.
- **Integration (`*.harness.ts`, `tsx`):** continue / abort / gate-unset round-trips against a real
  `Mastra` + `LibSQLStore` `.dountil` workflow with a stub cap-forcing body (no model call).
- **Typecheck:** `tsc --noEmit` covers the wrapper + both loop bodies (no spec — import `@mastra/core`).
- **Baseline:** the gate-unset scenario + empty `git diff src/mastra/index.ts` prove FR19; assert the cap
  counter is never exceeded (NFR1) on the proceed path.
