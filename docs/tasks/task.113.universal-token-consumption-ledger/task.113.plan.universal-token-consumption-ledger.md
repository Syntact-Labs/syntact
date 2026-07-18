---
id: task.113.plan
title: "Implementation Plan: Universal per-run + per-stage token consumption ledger"
type: plan
task-ref: task.113.universal-token-consumption-ledger.md
---

# Implementation Plan: Universal per-run + per-stage token consumption ledger

> Requirements and success criteria: [task.113.universal-token-consumption-ledger.md](task.113.universal-token-consumption-ledger.md)

## Overview

Introduce one shared token-recording seam that every live entrypoint funnels through, capturing per-run **and**
per-stage token consumption, writing a central committed JSONL in syntact and (mirrored) per-stage detail into
the target repo's existing `token-cost-ledger.md`. Build on the existing `usage-accounting.ts` accumulator —
do **not** re-invent token counting.

## Key patterns and references (read these first)

- `src/mastra/pipeline/agents/usage-accounting.ts` — the vendor-neutral accumulator. `RunTokenUsage` shape;
  `recordRunTokenUsage(store, usage)` folds a call; `readRunTokenUsage(store)` reads the running total; key
  `RUN_TOKEN_USAGE_KEY = 'pipelineTokenUsage'` on `requestContext`. **Reuse this — it is the single source of truth.**
- `src/mastra/evals/live-trend.ts` — the append idiom to mirror: `appendFileSync` + newline, zod row schema,
  **idempotent-by-`runId`** (re-append is a no-op), `@mastra/core`-free so it runs under `--experimental-strip-types`.
  The new `token-run-ledger.ts` should be a near-sibling of this file.
- `src/mastra/tools/develop-story/token-cost-ledger.ts` — the in-target-repo ledger (task.60): hidden
  `<!-- token-cost-ledger:data:v1 ... -->` data block, `parseLedger`/`renderLedger`/`upsertTokenCostLedger`,
  tolerant of malformed input, injectable I/O, relative-import-free. Per-stage enrichment extends this.
- `src/mastra/pipeline/steps/commit-step.ts:223-242` — the existing `upsertTokenCostLedger` call site
  (Stage-8 commit). Per-stage data threads through here.
- `scripts/e2e/run-e2e-live.ts` — the live runner (builds `RunReport`, `classifyRunOutcome`, teardown in `finally`).
- `scripts/e2e/dogfood-cycle.ts` — spawns the runner as a child process, then appends `live-trend.jsonl`
  (`appendLiveTrendRow`) — the model for where the central-ledger append is added.
- `scripts/pipeline.ts:307-312` — production run completion (`classifyRunOutcome`, `formatRunTokenUsage(state.tokenUsage)`).
- `src/mastra/pipeline/state/stage-events.ts` — **task.73's per-stage capture** (the fourth reused asset).
  `withStageEvent(state, stage, { tokensTotal })` records the cumulative token total at each stage boundary (46
  call sites); `stageTokenDeltas(events)` derives the ordered per-stage delta series; surfaced on
  `RunReport.volatile.stageEvents`. **Reuse this for the per-stage series — do NOT build a new snapshot primitive.**
- `src/mastra/evals/live-report.ts:492` — `aggregateByModel`; and `:646` already consumes `stageTokenDeltas` for
  per-stage `Δtokens` at read time (the read-time computation to make durable).

**Anti-reinvention:** counting/folding lives in `usage-accounting.ts`; the append idiom lives in `live-trend.ts`;
the upsert/idempotency idiom lives in `token-cost-ledger.ts`; **per-stage capture + delta derivation lives in
`stage-events.ts` (task.73)**. This task composes those FOUR — it must not add a second token counter, a second
append helper, or a second per-stage capture path.

## Phase-by-Phase Implementation Guide

### Phase 1 — Reuse task.73's per-stage series (thin adapter, no new primitive)

**Files:** `src/mastra/pipeline/state/stage-events.ts` (source of truth — already exists),
`src/mastra/evals/run-report.ts` (already surfaces `volatile.stageEvents`)

**Do NOT build `snapshotStageTokens` / `RUN_STAGE_TOKENS_KEY` / `StageTokenSnapshot` / `readStageTokens` /
`volatile.perStageTokens`.** task.73 already gives you everything:

```ts
// stage-events.ts (EXISTING — task.73)
// Captured at 46 withStageEvent sites: state.stageEvents[].tokensTotal = cumulative
//   readRunTokenUsage(requestContext).totalTokens at each stage boundary.
export function stageTokenDeltas(events: readonly StageEvent[]): StageTokenDelta[]; // { stage, tokenDelta|null }
```

- The ledger row's `perStage` is `stageTokenDeltas(state.stageEvents ?? [])`, filtered to drop `null`-delta spine
  stages, mapped to `{ stage, tokenDelta }`. This is the SAME derivation `live-report.ts:646` already does — Phase 5
  makes it durable, this phase just feeds the row builder.
- `run-report.ts` already exposes `volatile.stageEvents`; **no new field**. If a `{stage,tokenDelta}` mapping shim is
  wanted, put it beside `stageTokenDeltas` in `stage-events.ts` (stays `@mastra/core`-free), NOT on the `UsageStore`.

**Spec (only if a shim is added):** mapping `stageEvents` → `perStage` drops `null`-delta stages and preserves order.
Resume-idempotency is inherited from task.73 (`stageEvents` is append-on-state, already spec'd) — no new resume test.

### Phase 2 — Central per-run token ledger writer

**Files (new):** `src/mastra/evals/token-run-ledger.ts`, `src/mastra/evals/token-run-ledger.spec.ts`

```ts
export const TOKEN_LEDGER_PATH = 'docs/testing/token-ledger.jsonl';

export const tokenLedgerRowSchema = z.object({
  timestamp: z.string(),
  runId: z.string().nullable(),
  entrypoint: z.enum(['live-runner', 'dogfood-cycle', 'pipeline']), // eval-matrix NOT wired (spawns dogfood-cycle → covered transitively)
  variant: z.literal('live'),
  workItem: z.string().nullable(),         // scenario id OR workItemId
  frameworkSha: z.string(),
  modelTiers: z.object({ code: z.string(), review: z.string(), analysis: z.string() }).nullable(),
  total: z.object({
    inputTokens: z.number(), outputTokens: z.number(), totalTokens: z.number(),
    calls: z.number(), callsWithoutUsage: z.number(),
  }).nullable(),                            // null only when the accumulator was never initialised
  perStage: z.array(/* StageTokenSnapshot shape */).default([]),
  terminalReason: z.string().nullable(),
  accepted: z.boolean().nullable(),
  partial: z.boolean().default(false),      // true ⇒ written from a crash `finally`, tokens-so-far
});

export function appendTokenLedgerRow(row: TokenLedgerRow, opts?: { path?: string }): void { /* appendFileSync, idempotent by runId */ }
```

- Mirror `live-trend.ts` exactly for the append + idempotency + strip-safety.
- Idempotency: if a row with this `runId` already exists, no-op (so cycle→runner wrapping and resume re-entry are safe).
  Exception: a later **non-partial** row for a `runId` that currently has only a **partial** row should REPLACE it
  (the run recovered and completed) — encode this in `appendTokenLedgerRow` (read-existing, decide, rewrite-or-append).

**Spec:** append; idempotent re-append; partial→final replacement; schema-reject on a malformed row.

### Phase 3 — Shared funnel + wire the live entrypoints

**Files (new):** `src/mastra/evals/record-live-run-tokens.ts`; **modified:** the three wired entrypoints.
(`eval-matrix.ts` is NOT modified — see the note below.)

```ts
// record-live-run-tokens.ts — thin; imports token-run-ledger + run-report types only
export function recordLiveRunTokens(args: {
  entrypoint: TokenLedgerRow['entrypoint'];
  runId: string | null;
  report?: RunReport;                 // preferred (carries stageEvents + total + tiers + outcome)
  usage?: RunTokenUsage;              // fallback when no report was built (early crash)
  stageEvents?: StageEvent[];         // task.73 events; row builder derives perStage via stageTokenDeltas()
  workItem: string | null;
  frameworkSha: string;
  terminalReason?: string | null;
  accepted?: boolean | null;
  partial: boolean;
  writeCentralLedger: boolean;        // explicit; entrypoint decides (false ⇒ external target repo)
  ledgerPath?: string;                // default TOKEN_LEDGER_PATH
}): void { /* build row (perStage = stageTokenDeltas(stageEvents)), appendTokenLedgerRow, best-effort no-throw */ }
```

Wire in a `finally` at each entrypoint so crashes still record:

- **`run-e2e-live.ts`** — in the existing teardown `finally`, call `recordLiveRunTokens({ entrypoint: 'live-runner', ... , writeCentralLedger: true, partial: !terminalReached })`.
- **`dogfood-cycle.ts`** — after (or instead of duplicating) the `appendLiveTrendRow` call; `runId` idempotency
  means the runner's own append is not double-written. Prefer: runner records; cycle relies on it. Add a spec assertion.
- **`scripts/pipeline.ts`** — after `classifyRunOutcome` (`~:307`), in a `finally` around the run: build usage from
  `state.tokenUsage` / `readRunTokenUsage`. Pass **`writeCentralLedger`** from an **explicit signal the entrypoint
  already holds** (a self-run of syntact ⇒ `true`; a production run of an external target repo ⇒ `false`, where the
  per-repo `token-cost-ledger.md` is the record). Do NOT sniff `git rev-parse --show-toplevel` basename — brittle for
  forks / renamed / dogfood clones.
- **`eval-matrix.ts`** — **NOT wired.** It drives each cell via `spawnSync(dogfood-cycle.ts)` and only reads the
  latest report to build a scorecard; the spawned child records the row. A parent append would be a runId-idempotent
  no-op, so an `'eval-matrix'` tag would never be written. Covered transitively — leave it alone.

Audit: `rg 'createRun\(|\.start\(\{' scripts src` to confirm no live entrypoint reaches the workflow without the funnel.

### Phase 4 — Per-stage enrichment of the in-target-repo ledger

**Files:** `src/mastra/tools/develop-story/token-cost-ledger.ts`, `src/mastra/pipeline/steps/commit-step.ts` (+ spec)

- Bump `DATA_OPEN` `:data:v1` → keep reading v1, **write** v2. Extend the record line with an encoded per-stage
  segment (e.g. append `#stage:tokens,stage:tokens` after the existing 5 pipe-fields, or a second data block
  `token-cost-ledger:stages:v2`). Keep `parseLedger` tolerant: a v1 line (no per-stage) parses with `perStage: []`.
- `renderLedger`: keep the per-work-item table; add a per-stage sub-table (collapsed under a `<details>` or a
  second `## Per-stage` table) rendered from the most recent run's per-stage series per work item.
- `LedgerRecord` gains `perStage?: { stage: string; tokens: number }[]`.
- `upsertTokenCostLedger` args gain `perStage?`; `commit-step.ts:225` passes
  `perStage: stageTokenDeltas(state.stageEvents ?? [])` (task.73; mapped to `{ stage, tokens: tokenDelta }`,
  `null`-delta spine stages dropped).

**Spec:** v1 line parses (per-stage empty); v2 round-trips per-stage; render includes the sub-table; resume overwrite unchanged.

### Phase 5 — Durable token report + null-row annotation

**Files:** `src/mastra/evals/live-report.ts` (or new `token-report.ts`), `docs/testing/live-trend.jsonl`

- Add a mode/report that reads `docs/testing/token-ledger.jsonl` and prints per-run + per-stage aggregates from
  **committed** data (so `develop-loop-body`/`qa-loop-body` hotspots are visible without the gitignored archive).
  Reuse `aggregateByModel`-style grouping.
- Annotate the 3 null `live-trend.jsonl` rows (runIds `d38229bd…`, `9866d1e9…`, `6f70658d…`) — since JSONL has no
  comment syntax, either (a) add an explicit `"tokenNote": "unrecoverable-precommit-crash"` field to those three
  rows (schema already tolerates additive optional fields — add it to `liveTrendRowSchema` as `.optional()`), or
  (b) record the fact in a `docs/testing/README`/note. Prefer (a) so it is machine-visible.

### Phase 6 — Token summary in the Dev/Implementation Record

**Files:** `src/mastra/tools/develop-story/dev-record.ts` (render), the deterministic finalise/commit caller (+ spec)

Key references:
- `src/mastra/tools/develop-story/dev-record.ts` — `DevAgentRecordData { completionNotes, fileList, debugLogRefs }`,
  `buildDevAgentRecord`, and the `DocHeadings` seam (`STORY_HEADINGS.devAgentRecord = 'Dev Agent Record'`; the task
  path supplies `Implementation Record` via `taskDocHeadings` / `resolve-task-step.ts`). `Dev Agent Record` /
  `Implementation Record` is a writable section under the FR6 guard.
- `src/mastra/tools/develop-story/dev-record-tool.ts` — the **agent** tool that writes the record. **Do not** route
  token numbers through the agent; inject them deterministically (below).

Steps:
- Extend `DevAgentRecordData` with `tokenSummary?: string` (pre-rendered) or a small `{ total, perStage[] }` struct;
  `buildDevAgentRecord` renders a `### Token Usage` subsection when present, omits it when absent (keeps existing
  story/task docs valid). Prefer rendering from a struct inside `buildDevAgentRecord` so the format lives in one place.
- Populate it from a **deterministic caller on the finalise/commit path** (the same place `upsertTokenCostLedger`
  runs — `commit-step.ts:225`), sourcing `formatRunTokenUsage(state.tokenUsage)` + `stageTokenDeltas(state.stageEvents)`.
  This mirrors the ledger write; it does not depend on the agent's tool call.
- **Guard:** write the block only when the run is **live** and the doc is **not** baseline-compared — via a
  **distinct** explicit signal (`writeDevRecordTokens` / `isBaselineComparedDoc`), computed **independently of
  `writeCentralLedger`** (no filesystem sniff). The two axes invert: dogfood self-hosts (`writeCentralLedger: true`)
  yet its golden docs must be **excluded**; an external production run (`writeCentralLedger: false`) is a real live
  run whose Dev/Implementation Record **should** carry the block. Optionally wrap in `<details>` to keep diffs quiet.
- Reuse the `DocHeadings` config so the block lands under `Dev Agent Record` (story) or `Implementation Record` (task).

**Spec (`dev-record.spec.ts`, extend):** `### Token Usage` renders with a struct and omits when absent; both the
story and task heading configs are exercised; existing Completion Notes / File List / Debug Log content is preserved
(the token block is additive, not a replacement).

## Testing approach

- **Unit:** co-located `.spec.ts` for every new/changed module, all `@mastra/core`-free (run under
  `node --experimental-strip-types --test` via `npm run test`). Cover: per-stage deltas + resume idempotency;
  ledger append/idempotent/partial→final; v1↔v2 ledger parse/render.
- **Integration (zero-token):** extend a `run-e2e-file.ts`-driven harness test to assert (1) one `token-ledger.jsonl`
  row per run, (2) a `partial:true` row on an injected pre-commit failure — the direct regression test for the 3-null gap,
  (3) no duplicate row when the cycle wraps the runner.
- **Live (opt-in):** one `npm run dogfood:cycle -- --kind all` to confirm end-to-end population of `perStage[]`
  centrally, per-stage detail in the target repo ledger, and a `### Token Usage` block in the live run's
  Dev/Implementation Record (and its absence in the baseline-compared file-variant docs).
