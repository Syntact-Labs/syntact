# QA Report: Task 125 — Metrics coverage expansion + server-layer contract tests

**Task**: [task.125.metrics-coverage-and-server-contract-tests.md](./task.125.metrics-coverage-and-server-contract-tests.md)
**Gate File**: [task.125.gate.1.metrics-coverage-and-server-contract-tests.yml](./task.125.gate.1.metrics-coverage-and-server-contract-tests.yml)
**QA Engineer**: QA Engineer
**Review Date**: 2026-07-17
**Gate Status**: CONCERNS

---

## Executive Summary

All four implementation phases are complete and the full suite is green (1929 pass / 0 fail / 2 pre-existing skips, tsc 0, lint clean). The metric surface, contract tests, and docs all landed. The blocking diff code review found one real correctness gap: the HTTP error-rate metric mislabels **uncaught** downstream 5xx as `status="200"` (a Hono onError-ordering issue), which undercuts the error-rate deliverable for its most important case. One low edge (sync-throw gauge leak) and three cleanups are advisory.

**Overall Assessment**: CONCERNS
**Deployment Recommendation**: CONDITIONAL (fix TASK-125-1)

---

## Testing Scope

### Review Methodology

Direct tools (standard mode, no traceability matrix — task uses checkbox criteria, not a table) + one adversarial diff code-review Explore subagent (Step 3b, `code_review_blocking=true`).

---

## Implementation Verification

| Phase | Status | Test Result | Notes |
|-------|--------|-------------|-------|
| Phase 1 — Server-layer contract tests | PASS | Verified | `metrics-route.spec.ts`, `runs-route.spec.ts`, `http-metrics-middleware.spec.ts` added; `.ts` import fix makes both routes strip-types-loadable |
| Phase 2 — Operational metrics | CONCERNS | Verified | Gauge + HTTP counter/histogram + per-stage timing all present and unit-tested; **but** error-status labeling gap (TASK-125-1) |
| Phase 3 — CLI-run durability | PASS | Verified | Decision documented in contract §6 (route staging through task.122); alternatives explicitly rejected |
| Phase 4 — Alert examples + docs | PASS | Verified | §2 table + §3 alert expressions + §6 resolution |

**Overall Phase Completion**: 4/4 phases implemented (Phase 2 has one CONCERNS finding).

---

## Success Criteria Verification

| Criterion | Target | Actual | Status |
|-----------|--------|--------|--------|
| `/metrics` exposes request/latency/error-rate + in-flight + per-stage | Yes | Metrics present; **error-rate mislabels thrown 5xx** | CONCERNS |
| CLI-run visibility resolved (impl or documented) | Yes | Documented (§6) | PASS |
| HTTP contract tests pass (exposition, requiresAuth:false, auth boundary) | Yes | Yes | PASS |
| Four §2 metrics keep stable names/labels; `npm test` green | Yes | Yes (render first, unchanged; 1929 pass) | PASS |
| In-flight gauge leak-free (returns to 0) | Yes | Yes (clamped, symmetric; low sync-throw edge) | PASS |
| Contract updated (metrics + alerts + §6) | Yes | Yes | PASS |

---

## Breaking Changes Validation

None — additive metrics + tests. The four §2 metrics are unchanged and render first (verified byte-compatible in `run-metrics.spec.ts`). N/A.

---

## Issues Found

### MEDIUM Severity (1)

**TASK-125-1 — HTTP error-rate undercounts uncaught 5xx**
- **Category**: Functional / correctness
- **Observation**: The middleware records in `finally` during rejection unwinding, before Hono's top-level `app.onError` assigns the 500. `c.res.status` reads the lazily-defaulted 200, so a thrown route error is booked `status="200"`. Explicit `c.json(body, 5xx)` responses are labeled correctly.
- **Impact**: `syntact_http_requests_total{status=~"5.."}` — the error-rate signal — misses thrown server errors, the exact case operators alert on.
- **Recommendation**: On the throw path, record status 500 explicitly; fix the masking unit test to drive a real throw rather than injecting `res.status:500`.

### LOW Severity (1)

**TASK-125-2 — sync-throw gauge leak edge**: if `run.start()` throws synchronously, `onRunEnd` never fires. Unlikely (start is contractually async) but the design claims leak-free "by construction". Cheap guard recommended.

---

## NFR Assessment

- **Security — PASS**: auth boundary preserved and now test-guarded; no secrets; middleware is read-only.
- **Performance — PASS**: O(1) folds, cardinality-bounded labels, additive.
- **Reliability — CONCERNS**: gauge + per-stage fold are robust, but the error-status mislabel makes the error-rate signal itself unreliable for thrown 5xx.
- **Maintainability — PASS**: pure, documented, well-tested; generics removed old casts.

---

## Code Review (Step 3b — `code_review_blocking=true`)

**Correctness bugs (2):**
- [medium/medium] `http-metrics-middleware.ts:42` — thrown 5xx booked as status="200" (onError ordering) → record 500 on throw. **Promoted to gate top_issues (TASK-125-1).**
- [low/low] `submit-run.ts:76` — sync `start()` throw leaks the gauge → guard the dispatch. **Promoted (TASK-125-2).**

**Cleanups (3, advisory):**
- `run-metrics.ts` `normalizeRouteLabel` — redundant `/` special-casing; simplify to `if (!r || r==='/*' || r==='*') return fallback; return r;`.
- `http-metrics-middleware.ts` route ternary → `normalizeRouteLabel(c.req.routePath ?? c.req.path)`.
- `runs-route.spec.ts` — strengthen `notEqual(requiresAuth, false)` to `=== undefined` for a precise inherit-posture assertion.

Reviewer confirmed the positives: Prometheus math sound (cumulative buckets, +Inf == _count), gauge clamp/touched-render correct, §2 render-order byte-compatible, generics preserved output, `.ts` import changes carry no runtime risk, and the route-label cardinality guard holds in real Hono (`app.use("*")` → `routePath` is the matched pattern / `*` for unmatched).

---

## Regression Testing

Full suite `npm test` = 1931 tests, 1929 pass, 0 fail, 2 pre-existing skips. `metrics-hooks.harness.ts` extended + passing. No regression in the four §2 metrics (dedicated stability tests pass). Composition-root runtime smoke passed.

---

## Test Artifacts

### Test Commands Executed
```bash
node --experimental-strip-types --test "src/**/*.spec.ts" "scripts/**/*.spec.ts"   # 1929 pass / 0 fail
./node_modules/.bin/tsc --noEmit                                                    # 0 errors
./node_modules/.bin/biome lint src/                                                 # clean
node --import tsx --test src/mastra/pipeline/factory/metrics-hooks.harness.ts       # 13 pass
```

---

## Final Assessment

**Gate Status**: CONCERNS
**Rationale**: Feature-complete and green, but a real correctness gap in the error-rate metric (a headline deliverable) must be fixed before the error-rate alert can be trusted.
**Quality Score**: 85/100

**Deployment Recommendation**: CONDITIONAL — fix TASK-125-1.

---

**Next Steps**: qa-fix cycle 1 — fix the error-status labeling (+ masking test), harden the sync-throw edge, and apply the three cleanups; then re-QA.

---

## Bug Resolution Summary (Cycle 2 re-review — 2026-07-17)

Both cycle-1 findings resolved in commit `0b6815c`; **gate updated CONCERNS → PASS (95/100)**.

| Bug | Fix | Verification |
|-----|-----|-------------|
| TASK-125-1 (medium) — error-rate mislabels uncaught 5xx as 200 | Middleware records `status=500` on the throw path; `httpRequestObservationFrom` gains `statusOverride`; masking test replaced with a real throw-path assertion (500, not 200) | Adversarial re-review subagent confirmed resolved; new regression test would fail against pre-fix code |
| TASK-125-2 (low) — sync `start()` throw could leak the gauge | try/catch fires `onRunEnd` on a sync throw before re-throwing; covering spec asserts `['start','end']` | Verified; `.finally` and sync-catch are mutually exclusive (no double-decrement) |
| Cleanups (×3) | `normalizeRouteLabel` simplified; middleware `routePath ?? path`; runs-route auth assertion `=== undefined` | Behavior-preserving (all inputs), suite green |

**Re-review method**: focused adversarial verification subagent (verdict PASS, no regressions) + full suite (1931 pass / 0 fail) + tsc 0 + lint clean.

**Residual (non-blocking, documented in code)**: a thrown 4xx `HTTPException` is coarsely booked as 500 (the eventual onError status is not visible in the middleware `finally`). Accepted trade-off — uncaught throws are overwhelmingly server errors; explicit 4xx are returned as responses and labeled correctly.

**Final Gate**: PASS (95/100) — deployment APPROVED.
