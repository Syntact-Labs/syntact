---
id: story.13.5.plan
title: "Implementation Plan: Approval transport + audit"
type: plan
story-ref: story.13.5.approval-transport-and-audit.md
---

# Implementation Plan: Approval transport + audit

> Requirements and acceptance criteria:
> [story.13.5.approval-transport-and-audit.md](story.13.5.approval-transport-and-audit.md)

## Overview

Decorate the accepted Story 13.2 suspend/resolve primitive (`suspendForApproval`) with two **optional,
no-op-when-absent** callbacks — `onSuspend` (fire the non-blocking tracker comment) and `onResolve`
(append the decision to the implementation report). Ship the rendering helpers, the missing tracker hook,
the `## Approvals` report surface, and a proving harness. No spine wiring of concrete gates (that is
13.3/13.4); no behavioural change when the callbacks are absent, so FR19 holds bit-for-bit.

## Task-by-Task Implementation Guide

### Task 1: `approval-transport.ts` (pure render helpers)

**Files to add:**
- `src/mastra/workflows/develop-story/approval-transport.ts`
- `src/mastra/workflows/develop-story/approval-transport.spec.ts`

**Module-shape rule:** import `zod` + type-only `./approval-decision` + type-only `./state` ONLY. No
`@mastra/core`, no runtime sibling `.ts` resolution → strip-types-safe with a co-located spec (mirrors
`approval-decision.ts:1-11`).

**Exact shape:**

```ts
import type { ApprovalLogEntry, PendingApproval } from './approval-decision';

export const APPROVAL_REQUEST_MARKER = '<!-- tracker:approval-requested -->';

export interface ApprovalCommentOpts {
  resumeLabel?: string;
  /** Studio/CLI hint line; defaults to the MVP surface (Studio + run.resume()). */
  howToRespond?: string;
}

/** Pure: render the pending approval into a Markdown comment body. Gate context ONLY — never a token (NFR8). */
export function renderApprovalRequestComment(pending: PendingApproval, opts: ApprovalCommentOpts = {}): string {
  const lines = [
    `### 🔔 Approval required — \`${pending.gate}\``,
    '',
    `Requested at: ${pending.requestedAt}`,
    ...(opts.resumeLabel ? ['', `> ${opts.resumeLabel}`] : []),
    '',
    '<details><summary>Request context</summary>',
    '',
    '```json',
    JSON.stringify(pending.payload, null, 2), // payload is gate-context-only by the 13.2 buildPayload contract
    '```',
    '',
    '</details>',
    '',
    opts.howToRespond ??
      'Respond in Mastra Studio (suspended-run UI) or programmatically via `run.resume({ step, resumeData: { decision, note? } })`.',
  ];
  return lines.join('\n');
}

/** Pure: render approvalLog rows into report bullet lines. `by` only when present. */
export function renderApprovalDecisionRows(log: readonly ApprovalLogEntry[]): string[] {
  return log.map((e) => `- **${e.gate}** · ${e.decision} · ${e.at}${e.by ? ` · by ${e.by}` : ''}`);
}
```

> `PendingApproval` / `ApprovalLogEntry` are already exported from `approval-decision.ts:45-69` — import
> them type-only so this stays strip-safe.

**Spec (`approval-transport.spec.ts`):**
- comment includes the gate name + the resumeLabel; injecting a fake secret into a *separate* string and
  asserting it is **not** in the rendered comment proves the render has no token channel (the payload
  itself never carries one).
- `renderApprovalDecisionRows([{gate, decision:'approve', at, by:'alice'}])` includes `by alice`; without
  `by` the row omits the suffix.

### Task 2: `tracker-hooks.ts` (additive)

**File to modify:** `src/mastra/tools/develop-story/tracker/tracker-hooks.ts`

**Exact changes:**
- Add to `TRACKER_MARKERS`:
  ```ts
  approvalRequested: '<!-- tracker:approval-requested -->',
  ```
  (Keep it identical to `APPROVAL_REQUEST_MARKER` in `approval-transport.ts`, or import one from the
  other — prefer a single source: export the constant from `approval-transport.ts` and reference it here
  is cross-package, so simplest is to **duplicate the literal** with a comment pointing at the other, or
  add it only to `TRACKER_MARKERS` and import THAT into the gate closure. Decide during develop; both are
  one stable literal.)
- Add the issue-comment hook mirroring `postPRCommentHook` (`tracker-hooks.ts:59-64`):
  ```ts
  export const postIssueCommentHook = (
    adapter: TrackerAdapter,
    log: TrackerLogger | undefined,
    args: { issueRef: string; marker: string; body: string },
  ): Promise<void> =>
    nonBlocking<void>(() => adapter.postIssueComment(args), safeLog(log), 'postIssueComment', undefined);
  ```

`adapter.postIssueComment` already exists on the interface (`tracker-adapter.ts:90-95`) — this only wraps
it in the non-blocking guard.

### Task 3: `implementation-report.ts` (additive)

**File to modify:** `src/mastra/tools/develop-story/implementation-report.ts` (+ `implementation-report.spec.ts`)

**Exact changes:**
- In `reportSkeleton` (`:53-78`), add `## Approvals` to the trailing section list (after `## Issues`,
  before/after `## QA Cycle History` — pick before QA Cycle History):
  ```ts
    '## Issues',
    '',
    '## Approvals',
    '',
    '## QA Cycle History',
    '',
  ```
- Add the append function (mirrors `appendStageTransition:192-218`):
  ```ts
  export function appendApprovalDecisions(args: {
    reportPath: string;
    rows: string[];                 // pre-rendered via renderApprovalDecisionRows — keeps this module @mastra-free + transport-free
    read?: FileReader;
    write?: FileWriter;
  }): void {
    const { reportPath, rows, read = defaultFileReader, write = defaultFileWriter } = args;
    if (!rows.length) return;
    const content = appendToSection(read(reportPath), 'Approvals', rows);
    write(reportPath, content);
  }
  ```
  Taking pre-rendered `rows: string[]` (not `ApprovalLogEntry[]`) keeps `implementation-report.ts` free of
  any approval-domain import — the gate closure renders via `renderApprovalDecisionRows` then calls this.
- `appendToSection` already no-ops when the section is missing (`:176`), so older reports are safe.

**Spec:** bootstrap a report, `appendApprovalDecisions({ reportPath, rows: ['- **pre-finalise** · approve · …'] })`,
assert the row lands under `## Approvals`; assert an empty `rows` is a no-op; assert a report missing the
section is left unchanged (no throw).

### Task 4: `approval-gate-step.ts` (additive optional callbacks)

**File to modify:** `src/mastra/workflows/develop-story/approval-gate-step.ts`

**Exact changes** — extend `ApprovalGateOpts` (`:28-37`):
```ts
export interface ApprovalGateOpts {
  // ...existing fields...
  /** Story 13.5 — fired on the first/suspend pass AFTER setState, with the just-built pendingApproval.
   *  Non-blocking transport (tracker comment). Absent ⇒ no-op (FR19 baseline preserved). */
  onSuspend?: (pending: PendingApproval) => Promise<void>;
  /** Story 13.5 — fired on the resume pass AFTER setState, with the resolved outcome. Audit-report append. */
  onResolve?: (outcome: ApprovalOutcome) => Promise<void>;
}
```
Then invoke them in `suspendForApproval` (`:50-85`):
```ts
  // first pass, after setState({ suspendedFor, pendingApproval }):
  const pending = buildPendingApproval(opts.gate, payload, requestedAt);
  await ctx.setState({ ...ctx.state, suspendedFor: 'approval', pendingApproval: pending as ... });
  if (opts.onSuspend) await opts.onSuspend(pending);     // ← non-blocking is the CALLER's responsibility
  return ctx.suspend(payload, opts.resumeLabel ? { resumeLabel: opts.resumeLabel } : undefined);

  // resume pass, after setState({ ...approvalLog }):
  if (opts.onResolve) await opts.onResolve(outcome);
  return outcome;
```
Import `PendingApproval` type from `./approval-decision` (already a named export). **Do not** make the
callbacks non-blocking inside the primitive — the *caller's* closure wraps the tracker call in the
`nonBlocking` hook, keeping the primitive's contract narrow. (The harness verifies a throwing `onSuspend`
closure is contained by the hook, not by the primitive.)

> Re-verify the existing `approval-gate-step.harness.ts` still PASSes (callbacks optional ⇒ unchanged
> behaviour). This is IV5's "byte-compatible 13.2 behaviour" guard.

### Task 5: `approval-transport.harness.ts`

**File to add:** `src/mastra/workflows/develop-story/approval-transport.harness.ts`

Clone `approval-gate-step.harness.ts:1-69` (warm-tree seed, throwaway workflow on the real
`developStoryStateSchema`, real `Mastra` + `LibSQLStore`, resume via `resumeDevelopStoryRun`). The gate
step's `execute` calls `suspendForApproval(ctx, { gate, buildPayload, resumeLabel, onSuspend, onResolve })`
where:
- a **stub TrackerAdapter** records `postPRComment`/`postIssueComment` calls into a module-level array;
  `onSuspend` = `(p) => postPRCommentHook(stub, log, { pr, marker: TRACKER_MARKERS.approvalRequested, body: renderApprovalRequestComment(p, { resumeLabel }) })`.
- `onResolve` = `(o) => appendApprovalDecisions({ reportPath: tmpReport, rows: renderApprovalDecisionRows(state.approvalLog.concat(o.logEntry)) })` (or simply render `[o.logEntry]`).

**Assertions:**
- **IV1:** start → `status:'suspended'`, `pendingApproval` set; approve resume → `status:'success'`.
- **IV2:** exactly one stub comment after suspend; a second pass with the same marker upserts (stub keyed
  by marker); a **throwing** stub adapter (via the `postPRCommentHook` non-blocking wrap) still leaves the
  first pass suspended.
- **IV3:** the temp report contains a `## Approvals` row after resume; `approvalLog` has the entry.
- **IV4:** thread a fake secret (e.g. `requestContext.set('gitCredential', { token: 'SECRET-XYZ' })` style,
  or just a const) through the run and assert `'SECRET-XYZ'` is absent from `JSON.stringify(finalState)`,
  the snapshot, the recorded comment body, and the report text.
- **IV5:** a second harness scenario with `approvalGates: []` (gate inactive — the gate step's
  `gatesForStage` guard short-circuits, so `suspendForApproval` is never called) writes no comment and no
  rows.

Run: `node_modules/.bin/tsx src/mastra/workflows/develop-story/approval-transport.harness.ts`.

### Task 6: Baseline + spine untouched

- `git diff --stat origin/feature/epic.13... HEAD` — confirm only the six files above changed and
  `src/mastra/index.ts` + every `steps/*.ts` are unchanged.
- `npx tsc --noEmit` → 0; `npm test` → green (new + extended specs picked up by the strip-types runner).

## Key Patterns and References

- **Pure-module + harness split** — `approval-decision.ts` (pure, spec'd) vs `approval-gate-step.harness.ts`
  (`@mastra/core`, tsx-run). Story 13.5 repeats it: `approval-transport.ts` (pure, spec'd) +
  `approval-transport.harness.ts`. [test-runner-strip-types-constraints memory]
- **Non-blocking tracker seam** — every adapter call through `nonBlocking(fn, log, ctx, fallback)`;
  marker-keyed upsert for idempotency. [tracker-hooks.ts; with-retry.ts:43-55]
- **Audit-append discipline** — `appendToSection` skips a missing section instead of throwing; callers
  pass only new rows. [implementation-report.ts:171-184]
- **Optional-callback seam** — additive optional opts on an accepted primitive, no-op when absent, to
  preserve the autonomous baseline. [approval-gate-step.ts:28-85]

## Testing Approach

- **Unit (`npm test`, strip-types):** `approval-transport.spec.ts` (render helpers, no-secret render) +
  extended `implementation-report.spec.ts` (`## Approvals` append, empty/missing-section no-ops).
- **Harness (`tsx`):** `approval-transport.harness.ts` — IV1-IV5 end-to-end on a real Mastra +
  LibSQLStore, including the no-leak assertion and the non-blocking throwing-adapter case.
- **Type/baseline:** `tsc --noEmit` 0; `index.ts` + spine byte-identical to HEAD.
