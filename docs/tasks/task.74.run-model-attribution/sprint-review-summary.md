# Sprint Review Summary — Task 74: Model attribution for live e2e runs

**Status:** ✅ ACCEPTED · **Date:** 2026-07-03 · **PR:** [#342](https://github.com/Gamaroff/syntact/pull/342) · **Issue:** #340

## Summary

Live e2e runs now automatically capture which models they used — the effective per-tier config (`code`/`review`/`analysis` + `structuredOutput`) — in their own artifacts, and `live-report` groups results per model config. Multi-LLM comparison dogfood cycles are attributable with zero manual bookkeeping; the runbook's hand-kept model log is retired.

## Key Features Delivered

- **Secret-safe `modelTierIds()`** (`model-config.ts`) — canonical pre-gateway model-id strings per tier; never serializes the resolved config object, so provider `url`/`apiKey`/options can't leak.
- **RunReport v5** — additive `volatile.modelTiers`, runner-supplied; pre-v5 archives still parse.
- **Trend projection** — per-tier primaries in each committed `live-trend.jsonl` row.
- **`live-report` byModel breakdown** — per-model-config accept rate + duration/token averages; anomaly rows carry the model fingerprint; pre-v5 runs in an explicit `unknown` bucket. Grouping on primaries only (fallback churn never regroups history).

## Testing & QA

- QA Gate: **PASS** (100/100, zero issues) — `task.74.gate.1.run-model-attribution.yml`
- Independent adversarial diff review: **0 bugs**; secret-safety + back-compat verified end-to-end.
- 258 specs green (112 new-module + 146 eval/e2e); `e2e:file --check` PASSED (17 baselines → schema v5); typecheck + lint clean.

## Files Modified

`src/mastra/agents/model-config.ts` (+spec), `src/mastra/evals/{run-report,live-trend,live-report}.ts` (+specs), `scripts/e2e/run-e2e-live.ts`, 17 `src/mastra/evals/e2e/*.baseline.json`, `docs/runbooks/live-e2e-dogfood-run.md`.

## Known Limitations / Future Work

- Per-call / mid-run-fallback attribution is out of scope (documented fidelity caveat — recorded config is the effective chain at run start).
- 3 advisory cleanups noted in the gate (generic `groupBy`, sort-once, dual `unknown` token) — non-blocking follow-up.
