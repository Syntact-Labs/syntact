---
id: task.59.plan
title: "Implementation Plan: Token cost in the implementation report"
type: plan
task-ref: task.59.token-cost-in-implementation-report.md
---

# Implementation Plan: Token cost in the implementation report

> Requirements and success criteria: [task.59.token-cost-in-implementation-report.md](task.59.token-cost-in-implementation-report.md)

## Overview

Add a `Token Cost` row to the implementation report header table, seeded `⏳ Pending` and stamped at
finalisation — reusing `formatRunTokenUsage` / `readRunTokenUsage`. Four source edits + three spec
updates. All anchors below were verified against the current tree.

## Phase-by-Phase Implementation Guide

### Phase 1 — Shared cell formatter

**File:** `src/mastra/pipeline/agents/usage-accounting.ts` (after `formatRunTokenUsage`, ~line 120).

```ts
/** The Token Cost report-cell rendering: formatRunTokenUsage minus the "Token usage: " label. */
export function formatRunTokenCost(usage: RunTokenUsage | undefined): string {
  return formatRunTokenUsage(usage).replace(/^Token usage: /, '');
}
```

Why here: the module imports nothing from `@mastra/core`, so it stays strip-types-safe and importable
(with the `.ts` extension) from both `commit-step.ts` and `cleanup.ts`. One tested place for the prefix
strip. Output is pipe-free → markdown-table-safe; the `unavailable (no agent calls recorded)` sentinel
survives the strip.

### Phase 2 — Report tooling

**File:** `src/mastra/tools/develop-story/implementation-report.ts`.

(a) `reportSkeleton` (:55-81) — insert one line after the `Final Status` row (currently `:64`):
```ts
`| Final Status | ${PENDING} |`,
`| Token Cost | ${PENDING} |`,
```

(b) `finaliseReport` (:373-398) — add `tokenCost?: string` to the args object + destructure, then add a
third replace mirroring the existing Finished/Final-Status replaces, **before** the Pipeline-Progress
flip at `:396`:
```ts
content = content.replace(
  new RegExp(`(\\|\\s*Token Cost\\s*\\|\\s*)${escapeRegExp(PENDING)}(\\s*\\|)`),
  `$1${tokenCost ?? 'unavailable'}$2`,
);
```
The replace ALWAYS fires (defaults to `'unavailable'` when the arg is omitted) so the seeded row is never
left `⏳ Pending` — required because `implementation-report.spec.ts:283` and `cleanup.spec.ts:213` assert
`doesNotMatch(/⏳ Pending/)` after finalisation. Mirrors how leftover Pipeline-Progress rows flip to `n/a`
(`resolvePendingRowsInSection`). Idempotency holds (second call is a no-op — placeholder gone).
`assertReportFinalised` (:424) only scans Finished/Final-Status/Pipeline-Progress and runs AFTER
`finaliseReport` in commit-step, so the success-completion gate is unaffected.

### Phase 3 — Wire both terminals

**Success — `src/mastra/pipeline/steps/commit-step.ts:130-134`.** The block already imports
`readRunTokenUsage` (`:18`); add `formatRunTokenCost` to that import and pass it:
```ts
finaliseReport({
  reportPath,
  finalStatus: 'Completed',
  finishedAt: new Date().toISOString(),
  tokenCost: formatRunTokenCost(readRunTokenUsage(requestContext)),
});
```
`requestContext` is the live counter (same value copied to `state.tokenUsage` at `:210`) → the report
matches the runner's printed total exactly.

**Failure / halt / abort / non-acceptance — `src/mastra/pipeline/workspace/cleanup.ts:189`
(`createReportFinalisationHooks`).** Import `formatRunTokenCost` (+ the `RunTokenUsage` type) from
`'../agents/usage-accounting.ts'` (explicit `.ts`, matching the existing `implementation-report.ts`
import style at `:12-15`), and pass the cost from the hook's `info.state`:
```ts
finaliseReport({
  reportPath,
  finalStatus,
  finishedAt: now(),
  tokenCost: formatRunTokenCost(info.state?.tokenUsage as RunTokenUsage | undefined),
});
```
`info.state` is already available (the hook reads `reportPath`/`terminalReason` from it). `state.tokenUsage`
is written by the finalise non-acceptance bail (`finalise-step.ts:272`) and halt path (`:335`); when
genuinely absent (a hard HALT before any terminal wrote it), `formatRunTokenCost(undefined)` →
`unavailable (no agent calls recorded)` — the required unavailable handling, no extra branching.

**No `finalise-step.ts` change.** Verified: the non-acceptance bail already writes `state.tokenUsage`, and
the cleanup hook already finalises that run's report (`reportFinalStatus` default → `Failed`); it now also
stamps the cost. Hooks compose before cleanup in `factory/create-develop-pipeline.ts:113-123`, and a
`bail()` fires `onFinish`.

## Key Patterns and References

- `formatRunTokenUsage` / `readRunTokenUsage` / `RunTokenUsage` (`usage-accounting.ts`) — the existing
  counter + formatter to reuse.
- `finaliseReport` Finished/Final-Status replaces (`implementation-report.ts:388-395`) — the exact pattern
  the Token Cost replace mirrors; `escapeRegExp` + `PENDING` are already in scope.
- `resolvePendingRowsInSection` (`implementation-report.ts`) — precedent for "flip the placeholder at
  finalisation".
- `createReportFinalisationHooks` (`cleanup.ts:178-201`) — the non-success finaliser; already has
  `info.state`.

## Testing Approach

- `usage-accounting.spec.ts`: `formatRunTokenCost` — prefix stripped for a populated `RunTokenUsage`;
  `unavailable (no agent calls recorded)` for `undefined`.
- `implementation-report.spec.ts`: assert the skeleton seeds `| Token Cost | ⏳ Pending |`; new test
  `finaliseReport stamps a provided Token Cost`; confirm the existing omitted-arg finalise (:270-285) and
  idempotency (:287-311) tests stay green (row resolves to `unavailable`).
- `cleanup.spec.ts`: in a Halted/Failed fixture set `state.tokenUsage` and assert the stamped cell; assert
  `unavailable` when absent.
- Regression: `npm run typecheck`, `npm test`, `npm run harness` (or the develop-task fullspine harness in
  isolation) all green.
