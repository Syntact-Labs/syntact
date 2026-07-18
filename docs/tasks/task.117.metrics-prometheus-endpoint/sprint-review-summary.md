# Sprint Review Summary — Task 117: Wire a GET /metrics Prometheus endpoint

**Status:** ✅ Accepted · **Date:** 2026-07-16 · **PR:** [#448](https://github.com/Gamaroff/syntact/pull/448) · **Issue:** [#447](https://github.com/Gamaroff/syntact/issues/447)

## Summary

Wired `GET /metrics` serving the four §2 observability-contract metrics as hand-written Prometheus text
exposition — **no new dependency** — closing the A10 Phase-3 scope decision that had deferred wiring. Also
repaired the long-unwritten `state.startedAt`, which revived the dormant `PIPELINE_MAX_DURATION_MS` cost
control.

## Key Features Delivered

- **`GET /metrics`** (`requiresAuth: false`, additive `server.apiRoutes`) serving `syntact_pipeline_run_tokens_total`, `syntact_pipeline_run_duration_seconds`, `syntact_pipeline_qa_cycles`, `syntact_pipeline_run_terminal_total`.
- **Pure registry + formatter** (`run-metrics.ts`, `@mastra/core`-free) — counters + cumulative-bucket histograms; nullable inputs skip observation (never a synthetic `0`); defensive label escaping.
- **Terminal-emit hook** (`metrics-hooks.ts`) composed first into the factory's existing `onFinish`/`onError`; allowlists terminal statuses, reads tokens from `requestContext`, NFR8-safe.
- **`state.startedAt` writer** (`parse-repo-url-step.ts`, preserve-on-replay) — reives `PIPELINE_MAX_DURATION_MS`.

## Technical Details

- **Files:** 6 source created/modified, 3 test files, 4 docs. `package.json` untouched.
- **Tests:** `npm test` 1829/1829; harness — metrics-hooks 11/11, parse-repo-url 2/2, both fullspine suites green; typecheck + lint clean.
- **Path:** `/metrics` (root; Mastra reserves `/api` for built-ins).

## QA & Compliance

- **QA Gate:** PASS (100/100). One advisory code-review finding (CR-1, low/low) proactively fixed (commit 83d5e99).
- **NFRs:** Security / Performance / Reliability / Maintainability — all PASS.
- **Compliance:** no new dependency; additive + reversible.

## Breaking Change (deploy-time)

**`PIPELINE_MAX_DURATION_MS` is now enforced** (was inert — depended on the unwritten `startedAt`). Deployers who already set it will begin seeing `budget-exceeded` terminals (INCONCLUSIVE, re-runnable). Audit/re-derive or unset before deploying — see CHANGELOG `Changed` and contract §5.

## Known Limitations / Follow-ups

- Metrics are per-serving-process — CLI-triggered runs are not scrapeable (documented deployment constraint, contract §6).
- Live `curl /metrics` smoke check deferred (path confirmed from framework docs).
- Deployer must apply a NetworkPolicy ingress rule scoping `/metrics` to the Prometheus scraper.
