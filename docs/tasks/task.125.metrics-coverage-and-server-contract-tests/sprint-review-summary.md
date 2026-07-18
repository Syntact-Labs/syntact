# Sprint Review Summary — Task 125

**Task:** Metrics coverage expansion + server-layer contract tests
**Status:** ✅ Accepted (2026-07-17)
**PR:** [#469](https://github.com/Gamaroff/syntact/pull/469) → `develop`
**Issue:** [#456](https://github.com/Gamaroff/syntact/issues/456)
**QA Gate:** PASS (95/100, 2 cycles)

## Summary

Closed staging-readiness gaps P1-8 and P2-14: expanded the `/metrics` surface from four run-terminal metrics to a full operational set, resolved the CLI-run metric-durability blind spot by routing decision, and added the first HTTP-layer contract tests for `src/mastra/server/`.

## Key features

- **In-flight-run gauge** `syntact_pipeline_runs_in_flight` — leak-free (symmetric inc/dec around the server-hosted run + a 0-clamp; verified for resolve/reject/synchronous-throw).
- **HTTP request/latency metrics** `syntact_http_requests_total{method,route,status}` + `syntact_http_request_duration_seconds` via a `server.middleware`. Error-rate = the `status=~"5.."` share (Prometheus-idiomatic). Route label bounded to matched patterns (no cardinality blowup).
- **Per-stage timing** `syntact_pipeline_stage_duration_seconds{kind,stage}` — exported at the terminal from the existing `stageDurations` helper.
- **HTTP contract tests** — exposition format, `requiresAuth:false` scrape exemption, and the `/api/*` auth boundary (runs routes inherit the task.119 provider).
- **CLI-run durability** — resolved by documented routing (staging runs go through the task.122 `POST /api/runs` server surface); push-gateway / persisted-registry considered and deliberately not built.

## Technical details

- **Core:** `run-metrics.ts` (new registry primitives — gauge, HTTP counter/histogram, stage histogram; generic renderers; §2 metrics render first, byte-stable), `metrics-hooks.ts` (per-stage fold), `submit-run.ts` + `runs-route.ts` (gauge seam), `http-metrics-middleware.ts` (new), `index.ts` (middleware wiring).
- **Tests:** `metrics-route.spec.ts`, `runs-route.spec.ts`, `http-metrics-middleware.spec.ts` (new); extended `run-metrics.spec.ts`, `submit-run.spec.ts`, `metrics-hooks.harness.ts`.
- **Docs:** `observability-metrics-contract.md` (§2/§3/§6), repo `CHANGELOG.md`.

## Testing & QA

- Full suite: 1929 pass / 0 fail / 2 pre-existing skips; tsc 0; biome lint clean; composition-root runtime smoke verified.
- QA: 2 cycles — cycle 1 CONCERNS (error-rate mislabeled uncaught 5xx as 200) → qa-fix `0b6815c` → cycle 2 PASS (adversarially verified).

## Known limitations

- A handler that *throws* a 4xx `HTTPException` is coarsely booked as 500 (the eventual `onError` status is not visible in the middleware `finally`). Accepted trade-off — uncaught throws are overwhelmingly server errors; explicit 4xx are returned as responses and labeled correctly. Documented in code.

## Impact

Operators can now alert on request latency, HTTP error-rate, and stuck/leaking in-flight load, and the metric contract is test-enforced against silent drift.
