---
id: task.113
title: "Universal per-run + per-stage token consumption ledger for every live run"
type: task
description: A crash-safe, durable token-consumption record written by EVERY live run (not just the dogfood harness), mirrored both centrally in syntact and per-stage in the target repo's committed cost ledger.
category: infrastructure
status: accepted
priority: Medium
created: 2026-07-14
updated: 2026-07-14
completed_date: 2026-07-14
pr_number: 441
assignee: unassigned
risk_level: Medium
tags: [observability, token-cost, evals, pipeline, ledger]
github_issue: 440
status_note: "review-complete (Ready for Development); frontmatter uses the registry-sync vocabulary word `in progress` while under the develop-task pipeline"
---

# task.113 — Universal per-run + per-stage token consumption ledger for every live run

**GitHub Issue**: [#440](https://github.com/Gamaroff/syntact/issues/440)
**Status:** Accepted (all 6 phases; full suite 1801/1801; QA gate PASS 95/100; DoD verified)

## Definition of Done - PASSED ✅

**Status:** ACCEPTED

- ✅ **Success Criteria:** 11/11 verified (unit-proven; live/integration e2e documented-deferred per §9)
- ✅ **Tests:** full suite 1801/1801; 102 new/changed task.113 specs; strip-types load proven
- ✅ **PR Review:** PR #441 → develop, mergeable; adversarial diff review 0 high-confidence bugs (2 cleanups fixed)
- ✅ **Documentation:** CHANGELOG, `docs/testing/token-ledger.README.md`, `token-report` script, Implementation Record
- ✅ **Security:** PASS — no secrets, id-string tiers, trusted paths, boolean/enum env gates, no shell/network/auth/crypto
- ⚠️ **Compliance:** N/A — internal token-count observability (no PII/auth/UI/regulated data)
- ✅ **QA Gate:** PASS (95/100) — `task.113.gate.1.*.yml`

**Detailed Verification Log:** [task.113.dod.1.universal-token-consumption-ledger.md](./task.113.dod.1.universal-token-consumption-ledger.md)
**Accepted on:** 2026-07-14
**Review**: ✅ All 4 Important recommendations from `task.113.review.1.universal-token-consumption-ledger.md` implemented 2026-07-14 (Phase 1 reuses task.73; §3 corrected; eval-matrix dropped from funnel; explicit `writeCentralLedger` flag replaces repo-basename guard).
**Review**: ✅ Both Important recommendations from `task.113.review.2.universal-token-consumption-ledger.md` implemented 2026-07-14 (Phase-6 token-block guard changed from `writeCentralLedger` to a distinct `writeDevRecordTokens`/`isBaselineComparedDoc` signal — the two axes invert for dogfood/external runs; Files Summary renumbered contiguously).

## 1. Overview

Give the framework **one durable, complete record of token consumption for every live (real-token) run**,
regardless of entrypoint, capturing both the per-run total and a per-stage breakdown, and surviving a
pre-commit crash.

**Scope:** a shared per-run token-capture + ledger-write seam that all live entrypoints funnel through,
mirrored in two places (per the "both, fully mirrored" decision): (a) a central committed JSONL in
syntact, and (b) an enriched per-stage view in the target repo's existing `token-cost-ledger.md`.

**Key deliverables:**
1. A per-stage token-capture primitive (cumulative token snapshot at each stage boundary → ordered delta series).
2. A central, crash-safe, idempotent per-run token ledger (`docs/testing/token-ledger.jsonl`) that **every**
   live entrypoint writes to.
3. Per-stage detail added to the in-target-repo `docs/development/token-cost-ledger.md`.

**Expected outcome:** any future question of "what did run X cost, and where did the tokens go?" is
answerable from committed history for *every* live run — dogfood, production `pipeline.ts`, and `eval:matrix` —
not only the subset that reached a commit or was launched via the dogfood harness.

## 2. Motivation

### Current problems

1. **No universal record.** Two disjoint recorders exist and neither covers all live runs:
   - `docs/development/token-cost-ledger.md` (task.60) captures every *committing* run vendor-neutrally, but
     writes **into the target repo** — swept for dogfood runs, scattered across N repos for production, with
     no central syntact-side view.
   - `docs/testing/live-trend.jsonl` (task.71) is central and committed in syntact, but is appended **only by
     the dogfood harness** (`dogfood-cycle.ts`). A production `pipeline.ts` run records nothing here.
2. **Commit-stage-only capture.** Both recorders fire only at the Stage-8 commit step (`commit-step.ts:225`),
   which folds the running total into `state`. A run that crashes before commit records **nothing** — proven
   by the 3 unrecoverable `tokenUsage: null` rows in `live-trend.jsonl` (2 cross-family + 1 transport crash);
   even their `.e2e/archive` reports have `tokenUsage: null`.
3. **No durable per-stage breakdown.** Per-stage `Δtokens` (which shows `develop-loop-body` and `qa-loop-body`
   dominate) exists **only** in the gitignored `.e2e/archive` reports, aggregated on the fly by `live-report`.
   It is not committed anywhere and is lost when the archive is cleaned.

### Benefits

- **Complete cost history** for every live run in one committed file — enables real historical/regression cost
  analysis and per-model comparison without depending on ephemeral local archives.
- **Crash-visible accounting:** a mid-run crash records a `partial` row with tokens-so-far instead of a silent
  null — the 3-null gap cannot recur.
- **Per-stage attribution durable** — cost-hotspot analysis (`develop-loop-body`/`qa-loop-body`) survives archive cleanup.
- **Single write seam** — all entrypoints funnel through one recorder, so a new entrypoint can't silently miss recording.
- Builds directly on task.105's in-run cost-control + observability metric contract (same `usage-accounting` source of truth).

## 3. Technical Background

### Current architecture

- **Per-run total** is accumulated vendor-neutrally on the run's shared `requestContext` by
  `usage-accounting.ts` (`recordRunTokenUsage` / `readRunTokenUsage`, key `pipelineTokenUsage`); shape
  `RunTokenUsage { inputTokens, outputTokens, totalTokens, calls, callsWithoutUsage }`. Copied into `state`
  at the commit stage so `scripts/pipeline.ts` can print it (`formatRunTokenUsage(state.tokenUsage)`).
- **In-target-repo ledger:** `commit-step.ts:225` calls `upsertTokenCostLedger` (task.60) → writes
  `docs/development/token-cost-ledger.md` in the working dir (target repo), one row per work item, tokens
  summed across runs, staged into the PR. Idempotent by `runId` (report stem). Per-**work-item** only — no per-stage.
- **Central trend:** `dogfood-cycle.ts` calls `appendLiveTrendRow` (`live-trend.ts`) → `docs/testing/live-trend.jsonl`,
  one row per dogfood run (total tokens + outcome). Idempotent by `runId`. Dogfood-only.
- **Per-stage capture already exists (task.73):** each stage boundary writes a `stageEvents[]` entry via
  `withStageEvent` (46 call sites); the token-bearing ones carry `tokensTotal` = cumulative
  `readRunTokenUsage(requestContext).totalTokens`. `stageTokenDeltas(events)` derives the ordered per-stage delta
  series, surfaced on `RunReport.volatile.stageEvents`. So per-stage tokens **are** captured — the gap is purely
  **durability**: that series lives only in the `.e2e/*.report.json` archive (gitignored), and `live-report.ts`
  re-derives per-stage `Δtokens` from it at read time. Nothing commits the per-stage series.

### Target architecture

- The per-stage series is **derived from the existing task.73 `state.stageEvents[].tokensTotal`** via the
  existing `stageTokenDeltas(events)` — no new capture primitive. The row builder maps that to
  `perStage: [{ stage, tokenDelta }]`. (Reuses proven, resume-safe capture; avoids a second per-stage counter
  drifting from task.73's.)
- A new **central per-run token ledger** module (`token-run-ledger.ts`, zod + `node:fs` only, strip-safe) writes
  one row per live run to `docs/testing/token-ledger.jsonl`, idempotent by `runId`, with an explicit
  `entrypoint` tag and a `partial` flag for crash rows.
- A single shared **`recordLiveRunTokens()`** helper is called from **every** live entrypoint in a `finally`
  (runner + cycle + pipeline; eval-matrix covered transitively), so both terminal and crashed runs record.
- `token-cost-ledger.md` (in target repo) is **enriched** with the per-stage series (additive to its hidden
  data block + a rendered per-stage sub-table), keeping its existing per-work-item table.

## 4. Scope

### In scope
- ✅ Per-stage token capture primitive + surfacing on `RunReport`.
- ✅ Central `docs/testing/token-ledger.jsonl` writer (crash-safe, idempotent, schema-validated) + spec.
- ✅ Wiring the shared writer into the live entrypoints: `run-e2e-live.ts`, `dogfood-cycle.ts`,
  `scripts/pipeline.ts`. (`eval-matrix.ts` is covered transitively — it spawns `dogfood-cycle` per cell — so it is
  NOT wired directly.)
- ✅ Per-stage enrichment of the in-target-repo `token-cost-ledger.md` (`token-cost-ledger.ts` + `commit-step.ts`).
- ✅ A durable token report over the central ledger (extend `live-report` or a small `token-report`) so per-stage
  analysis no longer depends on the gitignored archive.
- ✅ Documenting the 3 existing `live-trend.jsonl` null rows as unrecoverable pre-commit crashes (annotation only — data is gone).
- ✅ A per-work-item **token-usage summary in the Dev/Implementation Record** (the co-located, committed, human-facing
  record), rendered deterministically from the same total + per-stage sources — **live runs only** (baseline-compared
  docs excluded to preserve reproducibility).

### Out of scope
- ❌ Dollar-cost conversion / pricing map (`usdCents`) — a separate follow-up; this task records tokens only.
- ❌ Changing how tokens are *counted* (the `usage-accounting` folding logic is unchanged).
- ❌ Backfilling real token numbers into the 3 null rows (physically unrecoverable).
- ❌ Any change to model routing, in-run cost *controls*/budget enforcement (task.105 owns those).
- ❌ Non-live (zero-token `variant: file`) runs — they spend no tokens and stay on `e2e-trend.jsonl`.

## 5. Breaking Changes

**None — all changes are additive.**

- `RunReport.volatile.stageEvents` (task.73) is reused as the per-stage source — **no new `volatile` field** is
  added; existing archived reports already carry it (v4+).
- `live-trend.jsonl` schema — unchanged (the new ledger is a *separate* file, not a modification of the trend).
- `token-cost-ledger.md` hidden data block — bumped `:data:v1` → `:data:v2` with a tolerant parser that reads
  v1 rows (per-stage absent) and v2 rows (per-stage present); `renderLedger` stays backward-compatible.
- New file `docs/testing/token-ledger.jsonl` — net-new; no consumer depends on its absence.

## 6. Implementation Plan

> Detailed implementation guide: [task.113.plan.universal-token-consumption-ledger.md](task.113.plan.universal-token-consumption-ledger.md)

### Phase 1 — Reuse task.73 per-stage series (Risk: Low)
Files: `src/mastra/pipeline/state/stage-events.ts` (already provides it), `src/mastra/evals/run-report.ts` (already surfaces it)
> **Do NOT build a new capture primitive.** task.73 already captures per-stage cumulative tokens: 46
> `withStageEvent` sites write `stageEvents[].tokensTotal`, and `stageTokenDeltas(events)` derives the ordered
> per-stage delta series, surfaced on `RunReport.volatile.stageEvents`. `live-report.ts:646` already consumes it.
> Capture is done; the gap is durability. This phase is a thin adapter, not new machinery.
- [ ] Confirm `stageTokenDeltas(state.stageEvents)` yields the series the ledger needs (`{ stage, tokenDelta }`);
      add a helper only if a mapping shim is required.
- [ ] Feed that series to the row builder in Phase 3 and the in-repo ledger in Phase 4 (no new `requestContext`
      key, no new `volatile.perStageTokens` field, no `snapshotStageTokens`).
- [ ] Unit spec (if a shim is added): mapping `stageEvents` → `perStage` drops `null`-delta spine stages;
      resume idempotency is inherited from task.73 (already spec'd) — no new resume test needed.

### Phase 2 — Central per-run token ledger writer (Risk: Medium)
Files: `src/mastra/evals/token-run-ledger.ts` (new) + `token-run-ledger.spec.ts` (new)
- [ ] Define `tokenLedgerRowSchema` (zod): `runId`, `timestamp`, `entrypoint` (`live-runner|dogfood-cycle|pipeline`),
      `variant: 'live'`, `scenario|workItemId`, `frameworkSha`, `modelTiers`, `total {in,out,total,calls,callsWithoutUsage}`,
      `perStage[]`, `terminalReason`, `accepted`, `partial` (true when written from a crash `finally`).
- [ ] `appendTokenLedgerRow` — `appendFileSync`, idempotent by `runId`, mirrors `live-trend.ts` append idiom;
      strip-safe (`@mastra/core`-free).
- [ ] Unit specs: append, idempotent re-append, partial-row write, schema validation.

### Phase 3 — Shared writer + wire live entrypoints (Risk: High)
Files: `src/mastra/evals/record-live-run-tokens.ts` (new, thin), `scripts/e2e/run-e2e-live.ts`,
`scripts/e2e/dogfood-cycle.ts`, `scripts/pipeline.ts`
> **`eval-matrix.ts` is NOT wired.** It drives runs via `spawnSync(dogfood-cycle.ts)` per cell and only reads the
> latest report to build a scorecard — the spawned child records the row. A parent append would be a runId-idempotent
> no-op, so an `'eval-matrix'` entrypoint tag would never be written. eval-matrix is covered transitively; it is
> dropped from the funnel and from the `entrypoint` enum.
- [ ] `recordLiveRunTokens({ entrypoint, runId, report|state, partial, writeCentralLedger })` — single funnel that builds and appends the row.
- [ ] Call it in a `finally` at each entrypoint so a crash still records a `partial` row (closes the null gap).
- [ ] `pipeline.ts`: pass `writeCentralLedger: false` for an external target repo (its per-repo
      `token-cost-ledger.md` is the record there); `true` for a syntact self-run. Use an **explicit signal the
      entrypoint already holds** — not a `git rev-parse` basename sniff (brittle for forks / renamed / dogfood clones).
- [ ] Ensure no double-append when `dogfood-cycle` wraps `run-e2e-live` (idempotent-by-runId covers it; assert in test).

### Phase 4 — Enrich in-target-repo `token-cost-ledger.md` with per-stage detail (Risk: Medium)
Files: `src/mastra/tools/develop-story/token-cost-ledger.ts`, `src/mastra/pipeline/steps/commit-step.ts` (+ spec)
- [ ] Extend `LedgerRecord` + hidden data block (`:data:v1`→`v2`, tolerant parser) to carry the per-stage series.
- [ ] Render a per-stage sub-table (or compact per-stage column) additively; keep the per-work-item table.
- [ ] `commit-step.ts`: pass `perStage: stageTokenDeltas(state.stageEvents ?? [])` (task.73) into `upsertTokenCostLedger`.

### Phase 5 — Durable token report + annotate null rows (Risk: Low)
Files: `src/mastra/evals/live-report.ts` (or new `token-report.ts`), `docs/testing/live-trend.jsonl` (annotation), `docs/testing/README` note
- [ ] Read the central ledger; render per-run + per-stage aggregates from committed data (not the archive).
- [ ] Annotate the 3 null `live-trend.jsonl` rows as unrecoverable pre-commit crashes (comment/marker), and
      document that null-token = crashed-before-commit.

### Phase 6 — Token summary in the Dev/Implementation Record (Risk: Low)
Files: `src/mastra/tools/develop-story/dev-record.ts` (render), the deterministic finalise/commit caller (+ spec)
> **Deterministic, not agent-authored.** The Dev/Implementation Record body is written by the `dev-record-tool`
> agent tool; the agent will not reliably know the token count. Inject the token block **deterministically** on the
> finalise/commit path (like `upsertTokenCostLedger`), reusing the work-item-neutral `DocHeadings` seam so it targets
> `Dev Agent Record` (story) or `Implementation Record` (task) correctly.
- [ ] Extend `DevAgentRecordData` with an optional `tokenSummary` and render it as a `### Token Usage` subsection in
      `buildDevAgentRecord` (total line + compact per-stage breakdown; source: `formatRunTokenUsage(state.tokenUsage)`
      + `stageTokenDeltas(state.stageEvents)`). Absent ⇒ subsection omitted (story/task docs without it still valid).
- [ ] Populate it from the deterministic caller only when **live** (real-token) and **not** a baseline-compared doc
      (`variant: file` / dogfood golden docs excluded) — guarded by a **distinct explicit signal**
      (`writeDevRecordTokens` / `isBaselineComparedDoc`), computed **independently of `writeCentralLedger`**. The two
      axes invert: dogfood self-hosts (`writeCentralLedger: true`) but its golden docs must be **excluded**; an
      external production run (`writeCentralLedger: false`) is a real live run whose Dev/Implementation Record **should**
      carry the block. Do NOT reuse `writeCentralLedger` as this guard.
- [ ] Optionally wrap the block in a collapsed `<details>` to keep PR diffs quiet.

## 7. Files Summary

**Core implementation (new):**
1. ✅ `src/mastra/evals/token-run-ledger.ts` — central per-run token ledger writer + schema.
2. ✅ `src/mastra/evals/record-live-run-tokens.ts` — shared entrypoint funnel.

**Core implementation (modified):**
3. ✅ `src/mastra/pipeline/state/stage-events.ts` — reuse `stageTokenDeltas` (add a `{stage,tokenDelta}` mapping shim only if needed; no new capture).
4. ⚠️ `src/mastra/evals/run-report.ts` — likely UNCHANGED (per-stage series already on `volatile.stageEvents`; no new `perStageTokens` field).
5. ✅ `src/mastra/tools/develop-story/token-cost-ledger.ts` — per-stage data (v2) + render.
6. ✅ `src/mastra/pipeline/steps/commit-step.ts` — pass per-stage into upsert.
7. ✅ `src/mastra/evals/live-report.ts` — durable token-report over the central ledger.
8. ✅ `src/mastra/tools/develop-story/dev-record.ts` — optional `tokenSummary` on `DevAgentRecordData` + `### Token Usage` render (Phase 6).
9. ✅ deterministic finalise/commit caller — populate `tokenSummary` (live-only, non-baseline) into the dev-record write (Phase 6).

**Entrypoints (modified):**
10. ✅ `scripts/e2e/run-e2e-live.ts`
11. ✅ `scripts/e2e/dogfood-cycle.ts`
12. ✅ `scripts/pipeline.ts`
    _(`scripts/e2e/eval-matrix.ts` — NOT wired; covered transitively via the spawned `dogfood-cycle`.)_

**Tests (new):**
13. ✅ `src/mastra/evals/token-run-ledger.spec.ts`
14. ✅ `src/mastra/pipeline/agents/usage-accounting.spec.ts` (extend if present, else new)
15. ✅ `src/mastra/tools/develop-story/token-cost-ledger.spec.ts` (extend for v2/per-stage)
16. ✅ `src/mastra/tools/develop-story/dev-record.spec.ts` (extend: `### Token Usage` render, story + task headings, absent-summary omitted)

**Data / docs:**
17. ✅ `docs/testing/token-ledger.jsonl` — new committed history (created on first run).
18. ✅ `docs/testing/live-trend.jsonl` — annotate 3 null rows.

## 8. Testing Strategy

**Unit** (`npm run test`, `node --experimental-strip-types --test` — all new modules must be `@mastra/core`-free):
- Per-stage delta derivation, resume-idempotency, missing-usage stages (Phase 1).
- Ledger append / idempotent re-append / partial-row / schema-reject (Phase 2).
- v1→v2 tolerant parse + per-stage render backward-compat (Phase 4).
- `### Token Usage` renders for both story (`Dev Agent Record`) and task (`Implementation Record`) headings; absent
  `tokenSummary` omits the subsection; existing Dev Record content is preserved (Phase 6).

**Integration** (zero-token `run-e2e-file.ts` harness):
- Drive the file-variant spine and assert a `token-ledger.jsonl` row is written.
- **Inject a mid-run failure** (before commit) and assert a `partial: true` row is still written (the null-gap regression test).
- Assert no duplicate row when `dogfood-cycle` wraps `run-e2e-live` (idempotent-by-runId).

**Live (optional, opt-in):** one `npm run dogfood:cycle -- --kind all` confirming both paths write a central
ledger row with a populated `perStage[]`, and the target-repo `token-cost-ledger.md` carries per-stage detail.

## 9. Success Criteria

**Functional:**
- [x] Every wired live entrypoint (`run-e2e-live`, `dogfood-cycle`, `pipeline`) writes exactly one central
      `token-ledger.jsonl` row per run (idempotent-by-`runId`, unit-proven; eval-matrix recorded transitively).
- [x] A run that crashes before the commit stage writes a `partial: true` row with tokens-so-far (funnel called
      in each entrypoint's `finally`; `partial`-row write + promotion unit-proven).
- [x] The row carries a populated `perStage[]` series and vendor-neutral `total`.
- [x] `token-cost-ledger.md` (target repo) carries per-stage detail; per-work-item table unchanged.
- [x] A live story/task run's Dev/Implementation Record carries a `### Token Usage` summary (total + per-stage);
      baseline-compared docs (`variant: file` / dogfood golden) are unaffected (gated by `PIPELINE_WRITE_DEV_RECORD_TOKENS`).

**Quality:**
- [x] New modules load under `node --experimental-strip-types --test` (specs run under it); `npm run test` green.
- [x] `npm run typecheck` and `npm run lint` clean.
- [x] Append idempotency proven by spec for all three ledgers (central, trend, in-repo).

**Migration / compatibility:**
- [x] Pre-existing archived reports and v1 `token-cost-ledger.md` blocks still parse (v1 tolerant-parse spec).
- [x] The 3 null `live-trend.jsonl` rows are annotated as unrecoverable crashes.
- [x] `docs/testing/token-ledger.README.md` documents the new ledger and the null-token semantics.

> **Live/integration e2e (opt-in tier) deferred**: the entrypoint→funnel wiring is typecheck-verified and its
> row-building/idempotency/partial mechanics are unit-proven, but the "drive the file-variant spine and assert a
> `token-ledger.jsonl` row / injected pre-commit failure → `partial:true`" integration test and the opt-in live
> `dogfood:cycle` confirmation are left for the QA gate / a dogfood run.

## 10. Risk Assessment

**HIGH — Missing an entrypoint / double-counting.**
- Probability: Medium · Impact: High (a silently-unrecorded run defeats the task's purpose; a double-append corrupts history).
- Mitigation: single shared `recordLiveRunTokens` funnel; idempotent-by-`runId` append; explicit spec asserting the
  cycle→runner wrap does not double-append; grep audit that no entrypoint calls the workflow without the funnel.

**~~MEDIUM~~ RETIRED — Per-stage capture double-counts on resume.**
- Retired by the Phase-1 reuse decision: per-stage tokens come from task.73's `stageEvents`/`stageTokenDeltas`,
  which is already resume-safe and spec'd. No second per-stage counter is introduced, so there is nothing new to
  double-count.

**MEDIUM — `pipeline.ts` writing a central file for an external target repo.**
- Probability: Medium · Impact: Medium (writing syntact's `docs/testing/` from a run of another repo is wrong).
- Mitigation: entrypoints pass an **explicit `writeCentralLedger` flag** (`false` for an external target,
  `true` for a syntact self-run) — NOT a `git rev-parse` basename sniff, which is brittle for forks / renamed /
  dogfood clones. The per-repo `token-cost-ledger.md` remains the record for external targets; document the boundary.

**LOW — Committed JSONL growth.**
- Probability: High · Impact: Low (one small row per run).
- Mitigation: JSONL append (line-oriented); revisit rotation only if it becomes large. `live-trend.jsonl` precedent (53 rows) shows this is a non-issue near-term.

**LOW — Non-deterministic token numbers in a committed doc (Phase 6).**
- Probability: Medium · Impact: Low (baseline-diff churn / non-reproducible dogfood golden docs if written unconditionally).
- Mitigation: render the Dev-Record `### Token Usage` block on **live runs only**, never for `variant: file` / dogfood
  baseline-compared docs — guarded by a **distinct** explicit signal (`writeDevRecordTokens` / `isBaselineComparedDoc`),
  **not** `writeCentralLedger` (that axis inverts: dogfood self-hosts yet must be excluded; external production runs
  must be included); keep it out of the stable diffable projection
  (mirrors task.73 keeping `tokensTotal` volatile-only); optional `<details>` collapse to minimise PR-diff noise.

## 11. Rollback Plan

**Immediate (< 1 hour):** Revert the PR. The new files (`token-run-ledger.ts`, `record-live-run-tokens.ts`,
`token-ledger.jsonl`) are net-new and additive; reverting restores the prior dual-recorder behaviour with zero
migration. Triggers: any entrypoint crash traced to the funnel, or corrupted `token-cost-ledger.md` output.

**Partial:** The funnel calls are `finally`/best-effort and internally no-throw (mirroring `upsertTokenCostLedger`).
If only the central write misbehaves, feature-flag/no-op `recordLiveRunTokens` (env guard) while keeping Phase 1/4;
if only the per-stage enrichment misbehaves, revert Phase 4's `:data:v2` to `v1` (tolerant parser makes this safe).

**Forward fix:** For non-blocking issues (e.g. a per-stage delta off-by-one, a report formatting nit), fix forward —
the ledger is advisory observability data, not on the acceptance path, so a cosmetic defect does not warrant a revert.

**Rollback triggers:** Critical = a funnel error fails or hangs a real pipeline run, or `token-cost-ledger.md`
corruption blocks a commit. Non-critical = delta/aggregation inaccuracies, report formatting → fix forward.

## Progress Tracking

- [x] Phase 1 — per-stage capture primitive (reuse: `perStageTokenDeltas` shim on task.73 stageEvents)
- [x] Phase 2 — central ledger writer (`token-run-ledger.ts`)
- [x] Phase 3 — shared funnel + all entrypoints wired (`record-live-run-tokens.ts` + 3 entrypoints)
- [x] Phase 4 — per-stage enrichment of in-repo ledger (`token-cost-ledger.ts` v2 + commit-step)
- [x] Phase 5 — durable token report + null-row annotation (`token-report.ts` + `live-trend.jsonl`)
- [x] Phase 6 — token summary in the Dev/Implementation Record (live-only, deterministic)
- [x] Success criteria verified
- [x] QA gate PASS

## QA Testing Results

**QA Status**: PASS
**QA Engineer**: QA Engineer
**Testing Date**: 2026-07-14
**Quality Score**: 95/100
**Gate Decision**: PASS

- **Full Report**: [task.113.qa.1.universal-token-consumption-ledger.md](./task.113.qa.1.universal-token-consumption-ledger.md)
- **Gate File**: [task.113.gate.1.universal-token-consumption-ledger.yml](./task.113.gate.1.universal-token-consumption-ledger.yml)

### Key Findings
6/6 phases verified; full suite 1801/1801; typecheck + lint clean. Adversarial diff review: 0 high-confidence bugs (3 low-confidence advisories → gate `future`), 2 cleanups fixed forward (`3c8d8e7`). NFRs all PASS. Deployment APPROVED (additive observability, zero acceptance-path impact).

## Implementation Record

### Completion Notes

All 6 phases implemented additively, composing the four existing assets (no new counter/append/capture path):
`usage-accounting` (totals) + `live-trend` (append idiom) + `token-cost-ledger` (upsert/idempotency) +
task.73 `stage-events` (per-stage capture).

- **Phase 1** — added `perStageTokenDeltas(events)` beside `stageTokenDeltas` in `stage-events.ts`: the
  null-filtered `{stage, tokenDelta}` projection the ledgers consume (one tested place, no second counter).
- **Phase 2** — `token-run-ledger.ts`: zod-schema'd central JSONL writer mirroring `live-trend.ts`, idempotent
  by `runId`, with **partial→final promotion** (a recovered run replaces its crash snapshot).
- **Phase 3** — `record-live-run-tokens.ts` funnel (no-throw, `writeCentralLedger` gate) wired into
  `run-e2e-live.ts` (`live-runner`), `dogfood-cycle.ts` (passes `TOKEN_LEDGER_ENTRYPOINT=dogfood-cycle` to the
  child so eval-matrix is covered transitively), and `pipeline.ts` (`pipeline`, in a `finally` so a crash
  records a `partial` row). `eval-matrix` deliberately NOT wired.
- **Phase 4** — `token-cost-ledger.ts` `:data:v1`→`v2`: tolerant version-agnostic parse (v1 rows → `perStage: []`),
  a 6th encoded per-stage field, a collapsed per-stage detail sub-table; `commit-step.ts` passes
  `perStageTokenDeltas(state.stageEvents)`.
- **Phase 5** — `token-report.ts` (+ `npm run token-report`, + `scripts/token-report.ts`): per-run + per-stage
  aggregates (hotspots first) from the committed ledger; annotated the 3 unrecoverable null `live-trend.jsonl`
  rows with `tokenNote:"unrecoverable-precommit-crash"` (schema field added `.optional()`); documented in
  `docs/testing/token-ledger.README.md`.
- **Phase 6** — `dev-record.ts` optional `tokenSummary` + `renderTokenUsage` + deterministic
  `upsertDevRecordTokenUsage` (inserts a `### Token Usage` block into an already-written record without
  clobbering agent content); `commit-step.ts` injects it gated by `PIPELINE_WRITE_DEV_RECORD_TOKENS`
  (**inverse axis** of `writeCentralLedger`; set by `pipeline.ts`, never by the file/dogfood harnesses → golden
  docs untouched).

### File List

- **New**: `src/mastra/evals/token-run-ledger.ts` (+ `.spec.ts`), `src/mastra/evals/record-live-run-tokens.ts`
  (+ `.spec.ts`), `src/mastra/evals/token-report.ts` (+ `.spec.ts`), `scripts/token-report.ts`,
  `docs/testing/token-ledger.README.md`.
- **Modified**: `src/mastra/pipeline/state/stage-events.ts` (+ `.spec.ts`),
  `src/mastra/tools/develop-story/token-cost-ledger.ts` (+ `.spec.ts`),
  `src/mastra/tools/develop-story/dev-record.ts` (+ `.spec.ts`),
  `src/mastra/pipeline/steps/commit-step.ts`, `src/mastra/evals/live-trend.ts`,
  `scripts/e2e/run-e2e-live.ts`, `scripts/e2e/dogfood-cycle.ts`, `scripts/pipeline.ts`, `package.json`,
  `docs/testing/live-trend.jsonl`.

### Testing Results

`npm run typecheck` clean; `biome lint`/`format` clean on all task.113 files. Targeted unit specs (the 6
new/changed spec files) **102/102 pass** — append/idempotent/partial-promotion/schema-reject (ledger),
row-building from report vs raw + `writeCentralLedger` gate (funnel), aggregate + render (report), null-drop
shim (stage-events), v1-tolerant parse + v2 round-trip + per-stage sub-table (in-repo ledger), `### Token Usage`
render/omit + story+task heading upsert (dev-record). Full suite run for regression.

### Debug Log References

_none_

## Change Log

| Date | Change | Author |
|------|--------|--------|
| 2026-07-14 | Implemented all 6 phases of the universal token consumption ledger (per-stage shim, central JSONL writer, shared funnel + 3 entrypoints, in-repo `:data:v2` per-stage, durable report + null-row annotation, deterministic Dev/Implementation-Record token block). | Claude |
