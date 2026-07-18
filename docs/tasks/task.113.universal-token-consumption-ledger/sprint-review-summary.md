# Sprint Review Summary — task.113

**Title:** Universal per-run + per-stage token consumption ledger for every live run
**Status:** ✅ Accepted (2026-07-14) · **PR:** [#441](https://github.com/Gamaroff/syntact/pull/441) → develop · **Issue:** [#440](https://github.com/Gamaroff/syntact/issues/440)
**QA Gate:** PASS (95/100) · **Tests:** 1801/1801

## Summary

The framework now has one durable, crash-safe token-consumption record for **every** live run — not just the dogfood harness — capturing both the per-run total and a per-stage breakdown, and surviving a pre-commit crash. It composes four existing assets (`usage-accounting`, `live-trend`, `token-cost-ledger`, task.73 `stage-events`) with no new counter/append/capture path.

## Key features delivered

- **Central `docs/testing/token-ledger.jsonl`** — one schema-validated row per live run, idempotent-by-`runId`, with an `entrypoint` tag, a per-stage delta series, and a `partial` flag; a pre-commit crash records tokens-so-far (a recovered run promotes its partial row to final). Closes the 3-null `live-trend.jsonl` gap going forward.
- **Shared `recordLiveRunTokens` funnel** wired into `run-e2e-live`, `dogfood-cycle`, and `pipeline` (in a `finally`); `eval-matrix` covered transitively. `writeCentralLedger` is an explicit per-entrypoint flag (no git-basename sniff).
- **In-repo `token-cost-ledger.md`** gains a per-stage detail sub-table via a tolerant `:data:v1`→`v2` bump (reads v1).
- **Dev/Implementation Record `### Token Usage`** block, injected deterministically at commit, gated by `PIPELINE_WRITE_DEV_RECORD_TOKENS` (the inverse axis of `writeCentralLedger`) so baseline-compared golden docs stay untouched.
- **`npm run token-report`** — per-run + per-stage cost aggregates (hotspots first) from committed history, independent of the gitignored archive. The 3 unrecoverable null trend rows are annotated; `docs/testing/token-ledger.README.md` documents the semantics.

## Testing & QA

- Full suite **1801/1801** (+29 net new); typecheck + lint clean; new evals modules load under `--experimental-strip-types`.
- 102 new/changed unit tests. Adversarial diff code-review found **0 high-confidence bugs**; 2 flagged cleanups fixed forward (`3c8d8e7`).
- NFRs all PASS. Additive, zero acceptance-path impact.

## Known limitations / future work (tracked in gate `future`)

- Integration test (drive the zero-token file spine → assert a row + injected pre-commit failure → `partial:true`) and the opt-in live `dogfood:cycle` confirmation are deferred to the next dogfood run (documented in the task's Success Criteria).
- 3 low-confidence advisories: atomic temp+rename for the partial→final rewrite; per-line tolerance in `loadTokenLedger`; document unsetting `PIPELINE_WRITE_DEV_RECORD_TOKENS` for manual golden-doc resumes.
- Dollar-cost conversion (`usdCents`) is a separate follow-up (out of scope).
