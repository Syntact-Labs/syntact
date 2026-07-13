---
id: story.13.2.plan
title: "Implementation Plan: Step-suspend gate primitive"
type: plan
story-ref: story.13.2.step-suspend-gate-primitive.md
---

# Implementation Plan: Step-suspend gate primitive (`resumeSchema` + resume + deny→`bail`)

> Requirements and acceptance criteria: [story.13.2.step-suspend-gate-primitive.md](story.13.2.step-suspend-gate-primitive.md)

## Overview

Three new modules + one harness, all additive, no spine wiring: (1) a pure zod-only
`approval-decision.ts` (decision vocabulary, classifiers, `approvalLog`/`pendingApproval` reducers,
`resolveApprovalOutcome`) with a co-located `.spec.ts`; (2) a `@mastra/core`-importing
`approval-gate-step.ts` exporting the two-phase `suspendForApproval(ctx, opts)` wrapper a concrete gate
step delegates to; (3) an `approval-gate-step.harness.ts` proving approve + deny suspend/resume
round-trips against a real `Mastra` + `LibSQLStore`, mirroring `resume-run.harness.ts`. No gate is wired
into `developStoryWorkflow` — that is Stories 13.3/13.4/13.7/13.8.

## Design decision: pure helper + thin wrapper (not a `createStep` factory)

Mastra requires `suspend`/`bail`/`resumeSchema` to live on each *step's own* `execute` — a gate fires
at heterogeneous sites (a whole-step suspend for `pre-finalise`, a mid-step HALT for `on-halt`, a
Q&A-carrying suspend for the clarifications gates). A single rigid `createApprovalGateStep` factory
cannot model all four. So the primitive is split:

- **Pure decision logic** (`approval-decision.ts`) — testable under strip-types.
- **A thin orchestration helper** (`suspendForApproval`) the caller invokes inside its own `execute`,
  passing the live `{ state, setState, suspend, resumeData }` context. The caller keeps ownership of its
  `bail({ ok:false, ... })` output shape and the `gatesForStage` activation check (Story 13.1).

This keeps each downstream gate a genuinely *thin* application while the audited suspend/State/log
mechanics live in exactly one place.

## Task-by-Task Implementation Guide

### Task 1: `approval-decision.ts` (pure, zod-only)

**File to create:** `src/mastra/workflows/develop-story/approval-decision.ts`

```ts
import { z } from 'zod';

/**
 * The decision vocabulary shared by the four shipped gates. approve/deny serve pre-finalise (13.3);
 * continue/abort/override serve on-halt (13.4); the clarifications gates (13.7/13.8) reuse approve/deny
 * and EXTEND the resume payload with answers (out of scope here). [story.13.2 AC1/AC2; epic.13 §13.3/13.4]
 */
export const approvalDecisionEnum = z.enum(['approve', 'continue', 'override', 'deny', 'abort']);
export type ApprovalDecision = z.infer<typeof approvalDecisionEnum>;

/** The canonical `{ decision, note? }` step resumeSchema (AC1). 13.7/13.8 extend, not replace, this. */
export const approvalResumeSchema = z.object({
  decision: approvalDecisionEnum,
  note: z.string().optional(),
});
export type ApprovalResume = z.infer<typeof approvalResumeSchema>;

const PROCEED_DECISIONS: ReadonlySet<ApprovalDecision> = new Set(['approve', 'continue', 'override']);

/** True ⇒ the run proceeds past the gate; false ⇒ teardown (deny/abort). Pure. */
export function isProceed(decision: ApprovalDecision): boolean {
  return PROCEED_DECISIONS.has(decision);
}

/**
 * Map a teardown decision onto the cleanup.ts TerminalReason deny/abort union — the discriminator
 * `classifyCleanup` reads to choose CLEANUP (rm working dir + sandbox, FR23). 'abort' → 'abort',
 * everything else that is not a proceed → 'deny'. NEVER returns 'halt' (that would PRESERVE the dir).
 * [story.13.2 AC2; cleanup.ts:20,31-41]
 */
export function decisionToTerminalReason(decision: ApprovalDecision): 'deny' | 'abort' {
  return decision === 'abort' ? 'abort' : 'deny';
}

export interface ApprovalLogEntry {
  gate: string;
  decision: string;
  at: string;
  by?: string;
}

/** Immutable append to state.approvalLog (FR24). Returns a NEW array; never mutates the input. */
export function appendApprovalLog(
  log: ApprovalLogEntry[] | undefined,
  entry: ApprovalLogEntry,
): ApprovalLogEntry[] {
  return [...(log ?? []), entry];
}

export interface PendingApproval {
  gate: string;
  payload: unknown;
  requestedAt: string;
}

/** Build the state.pendingApproval object (state.ts:247-254). payload carries gate context only — NFR8. */
export function buildPendingApproval(gate: string, payload: unknown, requestedAt: string): PendingApproval {
  return { gate, payload, requestedAt };
}

export type ApprovalOutcome =
  | { kind: 'proceed'; decision: ApprovalDecision; note?: string; logEntry: ApprovalLogEntry }
  | {
      kind: 'teardown';
      decision: ApprovalDecision;
      note?: string;
      terminalReason: 'deny' | 'abort';
      logEntry: ApprovalLogEntry;
    };

/**
 * Validate the resumeData against approvalResumeSchema (THROWS on a bogus/empty decision — a gate must
 * never proceed on garbage), then classify into proceed vs teardown and build the approvalLog row.
 * Pure — the step wrapper threads state mutations around it. [story.13.2 AC1/AC2/AC3]
 */
export function resolveApprovalOutcome(args: {
  gate: string;
  resumeData: unknown;
  at: string;
  by?: string;
}): ApprovalOutcome {
  const { decision, note } = approvalResumeSchema.parse(args.resumeData); // throws → caller stays suspended
  const logEntry: ApprovalLogEntry = {
    gate: args.gate,
    decision,
    at: args.at,
    ...(args.by ? { by: args.by } : {}),
  };
  if (isProceed(decision)) {
    return { kind: 'proceed', decision, note, logEntry };
  }
  return { kind: 'teardown', decision, note, terminalReason: decisionToTerminalReason(decision), logEntry };
}
```

**Notes:** zod-only import → loads under `node --experimental-strip-types`. Named exports, no default.

### Task 2: `approval-decision.spec.ts`

**File to create:** `src/mastra/workflows/develop-story/approval-decision.spec.ts`

```ts
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import {
  approvalResumeSchema,
  isProceed,
  decisionToTerminalReason,
  appendApprovalLog,
  buildPendingApproval,
  resolveApprovalOutcome,
} from './approval-decision.ts';

describe('approval-decision — Story 13.2', () => {
  test('approvalResumeSchema accepts {decision,note?} and rejects bogus/empty (AC1)', () => {
    assert.equal(approvalResumeSchema.safeParse({ decision: 'approve' }).success, true);
    assert.equal(approvalResumeSchema.safeParse({ decision: 'deny', note: 'no' }).success, true);
    assert.equal(approvalResumeSchema.safeParse({ decision: '__bogus__' }).success, false);
    assert.equal(approvalResumeSchema.safeParse({}).success, false);
  });

  test('isProceed: proceed for approve/continue/override, teardown for deny/abort (AC2)', () => {
    for (const d of ['approve', 'continue', 'override'] as const) assert.equal(isProceed(d), true);
    for (const d of ['deny', 'abort'] as const) assert.equal(isProceed(d), false);
  });

  test('decisionToTerminalReason maps onto the cleanup deny/abort union (AC2)', () => {
    assert.equal(decisionToTerminalReason('abort'), 'abort');
    assert.equal(decisionToTerminalReason('deny'), 'deny');
    // never 'halt' (which would PRESERVE the dir, the opposite of FR23 teardown)
    assert.notEqual(decisionToTerminalReason('deny'), 'halt');
  });

  test('appendApprovalLog is immutable and appends (AC3)', () => {
    const log = [{ gate: 'pre-finalise', decision: 'approve', at: 't0' }];
    const next = appendApprovalLog(log, { gate: 'pre-finalise', decision: 'deny', at: 't1' });
    assert.equal(log.length, 1, 'input mutated');
    assert.equal(next.length, 2);
    assert.equal(next[1].decision, 'deny');
    assert.deepEqual(appendApprovalLog(undefined, { gate: 'g', decision: 'approve', at: 't' }).length, 1);
  });

  test('buildPendingApproval shape (AC3)', () => {
    assert.deepEqual(buildPendingApproval('on-halt', { ctx: 1 }, 't'), {
      gate: 'on-halt',
      payload: { ctx: 1 },
      requestedAt: 't',
    });
  });

  test('resolveApprovalOutcome: proceed | teardown | throws (AC1/AC2/AC3)', () => {
    const ok = resolveApprovalOutcome({ gate: 'pre-finalise', resumeData: { decision: 'approve' }, at: 't' });
    assert.equal(ok.kind, 'proceed');
    assert.equal(ok.logEntry.decision, 'approve');

    const deny = resolveApprovalOutcome({ gate: 'pre-finalise', resumeData: { decision: 'deny' }, at: 't', by: 'sam' });
    assert.equal(deny.kind, 'teardown');
    assert.equal(deny.kind === 'teardown' && deny.terminalReason, 'deny');
    assert.equal(deny.logEntry.by, 'sam');

    assert.throws(() => resolveApprovalOutcome({ gate: 'g', resumeData: { decision: 'nope' }, at: 't' }));
  });
});
```

### Task 3: `approval-gate-step.ts` (the wrapper)

**File to create:** `src/mastra/workflows/develop-story/approval-gate-step.ts`

```ts
import type { DevelopStoryState } from './state';
import {
  appendApprovalLog,
  buildPendingApproval,
  resolveApprovalOutcome,
  type ApprovalOutcome,
} from './approval-decision';

/** The execute-context slice the wrapper needs (structurally typed — no @mastra/core generics). */
export interface ApprovalGateCtx {
  state: DevelopStoryState;
  setState: (s: DevelopStoryState) => Promise<void>;
  resumeData?: unknown;
  /** The engine's native suspend — returns the suspend sentinel the step must `return`. */
  suspend: (payload: unknown, options?: { resumeLabel?: string | string[] }) => unknown;
}

export interface ApprovalGateOpts {
  gate: string;
  /** Built lazily so a no-op (inactive) caller never pays for payload assembly. Gate context only — NFR8. */
  buildPayload: () => unknown;
  resumeLabel?: string;
  /** ISO clock injection (testability); defaults to Date.now-based ISO. */
  now?: () => string;
  /** Approver identity when the transport supplies it (Story 13.5); waiver enforcement is 13.8. */
  approver?: string;
}

/**
 * Two-phase suspend/resolve primitive. FIRST pass (no resumeData): mark state suspended-for-approval,
 * record the pending request, and return the engine's suspend sentinel. RESUME pass (resumeData present):
 * validate `{ decision, note? }`, append the decision to approvalLog, clear the pending markers, and —
 * on teardown — set terminalReason so classifyCleanup tears the run down (FR23). Returns the discriminated
 * ApprovalOutcome on resume so the caller continues (proceed) or `return bail(...)` (teardown). On the
 * first pass it returns the suspend sentinel, which the caller must `return`. [story.13.2 AC1/AC2/AC3]
 */
export async function suspendForApproval(
  ctx: ApprovalGateCtx,
  opts: ApprovalGateOpts,
): Promise<ApprovalOutcome | unknown> {
  const now = opts.now ?? (() => new Date().toISOString());

  // ── First pass — suspend ──
  if (ctx.resumeData === undefined) {
    const requestedAt = now();
    const payload = opts.buildPayload();
    await ctx.setState({
      ...ctx.state,
      suspendedFor: 'approval',
      pendingApproval: buildPendingApproval(opts.gate, payload, requestedAt),
    });
    return ctx.suspend(payload, opts.resumeLabel ? { resumeLabel: opts.resumeLabel } : undefined);
  }

  // ── Resume pass — resolve ──
  const outcome = resolveApprovalOutcome({
    gate: opts.gate,
    resumeData: ctx.resumeData,
    at: now(),
    by: opts.approver,
  });
  await ctx.setState({
    ...ctx.state,
    suspendedFor: undefined,
    pendingApproval: undefined,
    approvalLog: appendApprovalLog(ctx.state.approvalLog, outcome.logEntry),
    ...(outcome.kind === 'teardown' ? { terminalReason: outcome.terminalReason } : {}),
  });
  return outcome;
}
```

> **Caller contract (documented for 13.3+):** inside a gate step's `execute`, after a Story-13.1
> `gatesForStage(stage, state.approvalGates)` activation check returns the gate, do:
> ```ts
> const r = await suspendForApproval({ state, setState, resumeData, suspend }, { gate, buildPayload, resumeLabel });
> if (r === undefined || isSuspendSentinel(r)) return r;   // first pass — propagate the suspend
> const outcome = r as ApprovalOutcome;
> if (outcome.kind === 'teardown') return bail({ ok: false as const, blockingIssues: [`${gate} ${outcome.decision}`] });
> // proceed → continue the stage's real work
> ```
> In practice the first-pass `return ctx.suspend(...)` value IS the engine sentinel, so a caller can
> simply `return` whatever `suspendForApproval` yields when `resumeData` was absent. The harness (Task 4)
> demonstrates the exact shape.

**Import-extension note:** this file is bundled (mastra), not strip-types-run, so relative imports are
extensionless (`./state`, `./approval-decision`) — matching `resume-detector-gate-step.ts`. Only files in
the strip-types spec graph carry `.ts` (the spec in Task 2).

### Task 4: `approval-gate-step.harness.ts`

**File to create:** `src/mastra/workflows/develop-story/approval-gate-step.harness.ts`

Mirror `src/mastra/workspace/develop-story/resume-run.harness.ts` structure. Key differences:

- The throwaway middle step's `execute` delegates to `suspendForApproval` instead of a bare `suspend`:

```ts
const gateStep = createStep({
  id: 'hx-approval-gate',
  inputSchema: passthrough,
  outputSchema: z.discriminatedUnion('ok', [
    z.object({ ok: z.literal(true) }),
    z.object({ ok: z.literal(false), blockingIssues: z.array(z.string()) }),
  ]),
  stateSchema: developStoryStateSchema,
  suspendSchema: z.object({ gate: z.string() }).passthrough(),
  resumeSchema: approvalResumeSchema, // { decision, note? }
  execute: async ({ state, setState, resumeData, suspend, bail }) => {
    const r = await suspendForApproval(
      { state, setState, resumeData, suspend },
      { gate: 'pre-finalise', buildPayload: () => ({ summary: 'DoD ok', prUrl: 'https://…' }), resumeLabel: 'Approve finalise?' },
    );
    if (resumeData === undefined) return r;            // first pass — propagate suspend sentinel
    const outcome = r as ApprovalOutcome;
    if (outcome.kind === 'teardown') {
      execLog.push(`teardown:${outcome.decision}`);
      return bail({ ok: false as const, blockingIssues: [`pre-finalise ${outcome.decision}`] });
    }
    execLog.push(`proceed:${outcome.decision}`);
    return { ok: true as const };
  },
});
```

- **Approve run** — `start` → assert `status==='suspended'`; read `startResult.state` →
  `suspendedFor==='approval'`, `pendingApproval.gate==='pre-finalise'`. Resume via
  `resumeDevelopStoryRun({ workflow, runId, snapshotState, resumeData: { decision: 'approve' } })` →
  assert `status==='success'`, `state.approvalLog` length 1 with `decision==='approve'`,
  `state.suspendedFor` cleared, and the seeded sentinel file still exists (warm re-attach).
- **Deny run** — a SECOND run; resume with `{ decision: 'deny' }` → assert the run bailed,
  `state.terminalReason==='deny'`, `approvalLog` has a `deny` entry, and
  `classifyCleanup({ status: 'bailed', terminalReason: 'deny' }) === 'cleanup'`
  (import from `../../workspace/develop-story/cleanup`).
- **Invalid-resume guard** — resume with `{ decision: '__bogus__' }` → expect the resume to reject
  (the `resolveApprovalOutcome` parse throws inside the step); assert the run did NOT reach
  `proceed:`/`teardown:` in execLog.
- Reuse `seedWarmTree()` + the `initialState` builder from `resume-run.harness.ts` (copy, don't import —
  harnesses are standalone). Print a PASS banner; set `process.exitCode = 1` on failure.

### Task 5: Verify

```bash
npm test                                                              # approval-decision.spec passes; existing green
node_modules/.bin/tsx src/mastra/workflows/develop-story/approval-gate-step.harness.ts   # approve+deny PASS banner
npx tsc --noEmit                                                      # exit 0 (IV4)
git diff --stat src/mastra/index.ts                                  # empty — no registration (IV3)
git status --porcelain src/mastra/workflows/develop-story/steps/     # empty — no spine step changed (IV3)
```

## Key Patterns and References

- **Pure-logic + thin-wrapper split:** mirror `resume-gate-decision.ts` (pure, spec'd) ↔
  `resume-detector-gate-step.ts` (wires it to setState/bail). `approval-decision.ts` ↔
  `approval-gate-step.ts` is the same shape. [Source: resume-gate-decision.ts:1-6;
  resume-detector-gate-step.ts:98]
- **Suspend/resume round-trip:** `resume-run.harness.ts` is the verified template — real `Mastra` +
  `LibSQLStore`, drive to `suspended`, resume via `resumeDevelopStoryRun`, assert no spine replay + state
  intact + warm re-attach. [Source: resume-run.harness.ts:104-198]
- **Teardown discriminator:** `classifyCleanup` returns `cleanup` only for `bailed` +
  `terminalReason ∈ {deny, abort}`; a suspend (`suspendedFor` set) is always `preserve`. This is exactly
  the approve-preserves / deny-tears-down split. [Source: cleanup.ts:27,31-46]
- **Suspend signature:** `suspend(payload, { resumeLabel })` — `SuspendOptions = { resumeLabel?: string |
  string[] } & Record<string, any>`. [Source: node_modules/@mastra/core/dist/workflows/step.d.ts:12-14,33]
- **Named exports, no default; extensionless relative imports in bundled files, `.ts` in strip-types
  spec graph.** [Source: coding-standards.md; cleanup.ts:9-12]

## Testing Approach

- One co-located `node:test` spec for the pure module (tuple/schema/classifier/reducer/resolver
  coverage). The wrapper + round-trip are covered by `tsc` + the `*.harness.ts` (real engine), because
  both import `@mastra/core` and cannot load under strip-types.
- Harness asserts the full IV set: suspended status + pendingApproval (IV1), approve proceeds +
  approvalLog (IV1/AC3), deny bails + terminalReason + cleanup disposition (IV1/AC2), sentinel survives
  the pause (IV2/AC4), bogus resume rejected (AC1).
- No spine/registration change → IV3 is a `git diff` assertion, not a behavioural test.
