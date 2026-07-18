# Token ledgers — what records what (task.113)

Three committed token records live under `docs/testing/` / `docs/development/`. This note explains which
covers what, and the meaning of a `null` token count.

## Files

| File | Scope | Written by | Granularity |
|------|-------|-----------|-------------|
| `docs/testing/token-ledger.jsonl` | **Every live run** (universal — task.113) | the shared `recordLiveRunTokens` funnel, from a `finally` at each live entrypoint | per-run total **+ per-stage deltas**, with an `entrypoint` tag and a `partial` crash flag |
| `docs/testing/live-trend.jsonl` | Dogfood harness runs only (task.71) | `dogfood-cycle.ts` (`appendLiveTrendRow`) | per-run outcome + plain total |
| `docs/development/token-cost-ledger.md` | Committing runs, **in the target repo** (task.60, per-stage added by task.113) | the Stage-8 commit step (`upsertTokenCostLedger`) | per-work-item total + a per-stage detail sub-table |

All three are **idempotent by `runId`** — re-appending an already-recorded run is a no-op. The universal
ledger additionally **promotes a `partial` crash row to the final row** when a run recovers and completes.

## Entrypoint tags (`token-ledger.jsonl`)

- `live-runner` — a standalone `npm run e2e:live`.
- `dogfood-cycle` — a run launched by `npm run dogfood:cycle` (the runner is spawned with
  `TOKEN_LEDGER_ENTRYPOINT=dogfood-cycle`). `eval:matrix` spawns `dogfood-cycle` per cell, so its runs are
  recorded transitively as `dogfood-cycle` too — `eval-matrix` is intentionally **not** wired directly.
- `pipeline` — a production `scripts/pipeline.ts` run. The central write is **opt-in** for a syntact
  self-run via `PIPELINE_WRITE_CENTRAL_LEDGER=1`; a production run of an **external** target repo leaves it
  unset (its own `docs/development/token-cost-ledger.md` is the record there).

## `partial: true`

A row written from a crash `finally` **before the run reached its terminal** — it carries tokens-so-far.
This closes the pre-commit null gap (below): a mid-run crash now leaves a visible partial row instead of a
silent null.

## Null-token rows in `live-trend.jsonl` — unrecoverable

Before task.113, tokens were folded into state **only at the Stage-8 commit**. A run that crashed before
commit recorded a `null` token count that is **physically unrecoverable** — the process died before the
running total was persisted. Three such rows exist and are annotated
`"tokenNote":"unrecoverable-precommit-crash"`:

- `d38229bd-ccf5-4f7e-9f07-1d5cb72b2541` (2026-07-09)
- `9866d1e9-58c3-42c5-9921-a3bc7366d085` (2026-07-12)
- `6f70658d-410f-499a-9a8e-dc7536954379` (2026-07-12)

They are **not** backfilled (the numbers are gone). Going forward, the universal ledger's `partial` row
records tokens-so-far from a `finally`, so `null token = crashed-before-commit` cannot silently recur.

## Reading it

`npm run token-report` renders per-run + per-stage aggregates (hotspots first) from the committed
`token-ledger.jsonl` — no dependency on the gitignored `.e2e/archive`.
