---
id: task.60.plan
title: "Implementation Plan: Cross-task token-cost ledger for the Mastra develop pipeline"
type: plan
task-ref: task.60.token-cost-ledger-mastra.md
---

# Implementation Plan: Cross-task token-cost ledger for the Mastra develop pipeline

> Requirements and success criteria: [task.60.token-cost-ledger-mastra.md](task.60.token-cost-ledger-mastra.md)

## Overview

The Mastra develop-task/story workflow already captures per-run token usage **vendor-neutrally** (task.46
counter on `requestContext`; task.59 stamps it into the implementation-report `Token Cost` row). This task
adds the missing **cross-task ledger** and **hardens** the per-run cost so it is recorded on every
terminal. All native TypeScript under `src/mastra/` — no Claude/skill coupling, no cross-repo work.

## Verified facts (from exploration)

- **Capture is centralised, no gaps.** Every one of the 15 production agent calls flows through
  `generateStructured` → `recordAgentResultUsage` (`require-agent-object.ts:200`). Usage is read
  structurally (`{inputTokens, outputTokens, totalTokens}`), so it sums identically across Gemini,
  OpenModel (DeepSeek/GLM/Qwen, Anthropic protocol) and OpenRouter. No direct provider-SDK calls bypass it.
- **Report cell already populated.** `commit-step.ts:133` (success) and `cleanup.ts` `createReportFinalisationHooks`
  (failure/halt) both pass `formatRunTokenCost(...)` into `finaliseReport`. `reportSkeleton` seeds
  `| Token Cost | ⏳ Pending |`; `finaliseReport` stamps it (defaults to `unavailable`).
- **Hardening seam exists.** The lifecycle hook's `info` already carries `requestContext` (used by
  `createCleanupHooks` for `get('sandbox')`), so the failure hook can read the live counter directly.
- **Pattern to mirror.** `appendGitLedgerRow` (`implementation-report.ts:304`) — strip-safe, injectable
  `read`/`write`, idempotent. Strip-types constraint: `@mastra/core`-free, `node:`-builtins only, injectable I/O.

## Phase-by-Phase Implementation Guide

### Phase 1 — Ledger writer

**File:** `src/mastra/tools/develop-story/token-cost-ledger.ts`.

A plain-append ledger can't do upsert + multi-run sum + resume-idempotency, so the module keeps
**authoritative per-run records in a hidden HTML-comment data block** (keyed by `runId` = the report file
stem, e.g. `task.60.implementation.2`) and renders the **visible aggregated table** from them.

- `upsertTokenCostLedger({ ledgerPath, runId, workItemId, title, usage, lastRun, read?, write?, exists? })`.
- Re-applying the same `runId` overwrites that record (idempotent on resume); a new `runId` for the same
  `workItemId` adds a run and grows the summed total. Visible table: `| Work item | Title | Total tokens |
  Runs | Last run |`, one row per work item.
- Never throws (re-bootstraps a malformed/absent file). Default writer `mkdirSync` the parent dir
  (`docs/development/` may be absent in a fresh target repo). Token type reused structurally from
  `RunTokenUsage` (no import — keeps the module relative-import-free).

### Phase 2 — Wire the success-path upsert

**File:** `src/mastra/pipeline/steps/commit-step.ts` (inside the `hasUncommittedChanges` block, after the
staging `scope` is built, before `stageChanges`).

- `runId` = `basename(reportPath).replace(/\.md$/,'')`; `workItemId` = `state.reportBaseName`;
  `title` = `extractTitle(readFileSync(workItemFileAbs))` (fallback `workItemDisplay.messageRef`);
  `usage` = `readRunTokenUsage(requestContext)`; `lastRun` = today.
- `ledgerPath` = `joinPath(workingDir, 'docs/development/token-cost-ledger.md')`. Push the relative path
  onto `scope` so the scoped staging commits it with the PR. Wrap in try/catch — a ledger hiccup must never
  fail the commit.

### Phase 3 — Every-terminal hardening

**File:** `src/mastra/pipeline/workspace/cleanup.ts` (`createReportFinalisationHooks.handle`).

- Widen the `handle` `info` type to include `requestContext?: { get }`.
- `usage = info.requestContext ? readRunTokenUsage(info.requestContext) : info.state?.tokenUsage` — so a
  hard error before any terminal copies `state.tokenUsage` still stamps a real figure.
- `usage-accounting.ts`: narrow `readRunTokenUsage` to `Pick<UsageStore,'get'>` so the read-only hook view
  satisfies it.

### Phase 4 — Tests

- `token-cost-ledger.spec.ts`: bootstrap-on-first-write; multi-run sum (Runs++); idempotent same-`runId`
  (resume); new work item → new row; malformed file tolerated; undefined/zero usage; pipe/newline
  sanitisation; parse↔render round-trip. In-memory injected I/O.
- `cleanup.spec.ts`: failure terminal with no `state.tokenUsage` but a live `requestContext` counter →
  cost stamped from `requestContext` (proves the hardening); existing `unavailable` + task.59 cases stay green.

### Phase 5 — Docs

- One-paragraph note under `docs/development/`; the ledger file also self-documents via its header blurb.

## Testing Approach

- Unit: as above, all under `node --experimental-strip-types --test`.
- Manual smoke: `npm run pipeline -- --kind task --file <ref>` → report cost + ledger row; re-run → row
  updates (no duplicate); forced early error → report still real; `MODEL_TIER_CODE=openmodel/<id>` →
  provider-neutral summing.

## Notes / accepted limitations

- **Failed runs don't commit**, so the cross-task ledger persists committed (success) runs only. The per-run
  *report* carries the hardened cost on every terminal — the durable failure-cost record. This is the
  intended division (see task Scope).
