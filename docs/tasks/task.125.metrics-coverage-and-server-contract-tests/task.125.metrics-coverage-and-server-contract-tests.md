---
id: task.125
title: "Metrics coverage expansion + server-layer contract tests"
type: task
description: "Expand the /metrics surface with HTTP/latency/error-rate + in-flight-run + per-stage metrics, resolve the CLI-run metric-durability blind spot, and add HTTP-level contract tests enforcing the observability-metrics contract."
tags: [observability, metrics, prometheus, testing, server, staging-readiness, p1]
category: infrastructure
status: accepted
priority: Medium
created: 2026-07-17
updated: 2026-07-17
completed_date: 2026-07-17
pr_number: 469
assignee: TBD
estimated_effort_hours: 16
github_issue: 456
---

# Technical Task: Metrics coverage expansion + server-layer contract tests

**Status:** Accepted

**Review**: ✅ All review recommendations from `task.125.review.1.metrics-coverage-and-server-contract-tests.md` implemented 2026-07-17

## Definition of Done - PASSED ✅

**Status:** ACCEPTED

**QA Gate**: ✅ PASS (95/100, 2 cycles — [task.125.gate.1.*.yml](./task.125.gate.1.metrics-coverage-and-server-contract-tests.yml))

All Definition of Done criteria verified:
- ✅ **Success Criteria**: 6/6 met (code + test evidence; task.125 subset 40/40, full suite 1929 pass / 0 fail)
- ✅ **Tests & PR**: PR #469; tsc 0, biome lint clean; HTTP-layer contract tests added
- ✅ **Security**: auth boundary preserved + test-guarded; `route` label cardinality-bounded; exposition-injection defended; no secrets
- ⚠️ **Compliance**: N/A (infra/observability — no GDPR/PCI/WCAG surface)
- ✅ **Documentation**: observability-metrics-contract §2/§3/§6 + JSDoc + task Change Log + repo CHANGELOG.md entry

**Detailed Verification Log:** [task.125.dod.1.metrics-coverage-and-server-contract-tests.md](./task.125.dod.1.metrics-coverage-and-server-contract-tests.md)

**Task marked as ACCEPTED on:** 2026-07-17

**GitHub Issue**: [#456](https://github.com/Gamaroff/syntact/issues/456)

**Source:** Staging-readiness assessment 2026-07-17 (gaps **P1-8, P2-14**).

---

## 1. Overview

`GET /metrics` (task.117) serves **four run-terminal metrics** from an **in-memory, per-process** registry. Two
problems for operating in staging: (1) the metrics cover *only* run-terminal outcomes — there is **no** HTTP
request-rate/latency, error-rate, in-flight/concurrent-run count, queue depth, per-stage timing (the data exists
in `stageEvents` but is not exported), or process-health signal; and (2) the registry **resets on restart and
CLI-triggered runs bypass it entirely** (they run in a short-lived process with no `/metrics` surface), so the
whole harness ecosystem's runs are invisible. Additionally, `src/mastra/server/` has **no HTTP-layer contract
specs** (only `auth-backend.spec.ts`, a unit spec of the auth resolver) — the `/metrics` HTTP handler, Prometheus
exposition format, and `requiresAuth:false` wiring are **untested at the HTTP layer**, and the
observability-metrics contract has no enforcing test.

This task expands the metric surface to what an operator needs, resolves the CLI-run durability blind spot, and
adds server-layer contract tests.

**Key deliverables:**
1. Additional metrics: HTTP request/latency/error-rate, in-flight-run gauge, and per-stage timing.
2. A resolution for CLI-run metric durability (push-gateway, persisted registry, or route staging runs through the server — decide + document).
3. HTTP-level contract tests for `/metrics` (exposition format, `requiresAuth:false`) and the auth boundary (task.119).

**Expected outcome:** an operator can alert on latency/error-rate/stuck-loops, and the metric contract is
test-enforced.

## 2. Motivation

**Current problems:**
- Only 4 run-terminal metrics — no liveness/latency/error-rate/in-flight signal for monitoring.
- CLI runs are invisible to `/metrics`; the registry resets on restart.
- Per-stage timing exists in state but isn't exported.
- No HTTP-level test guards the contract or the `requiresAuth:false` posture.

**Benefits:**
- Real monitoring (latency, error-rate, stuck QA loops, in-flight load) for on-call.
- The metric contract becomes test-enforced (no silent drift).
- Closes the CLI-invisibility blind spot documented in the observability contract §6.

## 3. Technical Background

**Current:** `src/mastra/server/metrics-route.ts` renders `run-metrics.ts`'s in-memory registry, incremented by
`factory/metrics-hooks.ts` at each terminal. Four metrics per `observability-metrics-contract.md §2`. Per-stage
data lives on `state.stageEvents[]` (`stage-events.ts`) with pure `stageDurations`/`perStageTokenDeltas` helpers
— available but not exported as metrics. No HTTP-layer server specs (only `auth-backend.spec.ts`, a unit test).

**Dependencies (both LANDED as of 2026-07-17):** task.119 (auth boundary) is wired into `src/mastra/server/index.ts`
via `auth-backend.ts` (`resolveApiAuth`, `SYNTACT_API_AUTH_MODE=none|static-token`, default `none` = open by
design) — so the `/api/*` auth-boundary assertion is directly writable, not pending. task.122 (server-routed runs)
ships `runs-route.ts` (`POST /runs`, `GET /runs/:id`) — so the preferred CLI-durability path (route staging runs
through the server) is available now.

**Target:** add HTTP middleware/metrics for request rate/latency/error-rate + an in-flight-run gauge; export
per-stage timing (from the existing helpers); decide+document CLI-run durability; add HTTP contract tests that
boot the route and assert the exposition format + auth behaviour.

## 4. Scope

**In scope:**
- ✅ HTTP request/latency/error-rate metrics + an in-flight-run gauge + per-stage timing export.
- ✅ A decision + implementation/documentation for CLI-run metric durability.
- ✅ HTTP-level contract tests for `/metrics` + the task.119 auth boundary.
- ✅ Starter alert-rule examples in the observability contract (deployer-tunable).

**Out of scope:**
- ❌ Shipping a Grafana dashboard / Alertmanager config (deployer).
- ❌ Adding `runId` as a metric label (cardinality — correlation is via task.124).

## 5. Breaking Changes

None — additive metrics + tests. The four existing §2 metrics keep their stable names/labels (the contract
treats them as a versioned interface); new metrics are added alongside.

## 6. Implementation Plan

> Detailed implementation guide: [task.125.plan.metrics-coverage-and-server-contract-tests.md](task.125.plan.metrics-coverage-and-server-contract-tests.md)

**Phase 1 — Server-layer contract tests (Risk: Low)**
- [x] Add HTTP-level tests: boot the metrics route, assert Prometheus exposition format + content type, and `requiresAuth:false`; assert the task.119 auth boundary on `/api/*`.

**Phase 2 — Operational metrics (Risk: Medium)**
- [x] Add HTTP request-count/latency-histogram/error-rate + an in-flight-run gauge (increment at run start, decrement at terminal).
- [x] Export per-stage timing from the existing `stageDurations`/`perStageTokenDeltas` helpers.

**Phase 3 — CLI-run durability (Risk: Medium)**
- [x] Decide: push-gateway, a persisted registry, or "route staging runs through the server (task.122) so they're visible". Implement/document the chosen path; update contract §6.

**Phase 4 — Alert examples + docs (Risk: Low)**
- [x] Add starter alert-rule examples + the new metrics to `observability-metrics-contract.md`.

## 7. Files Summary

**Core:** `src/mastra/pipeline/agents/run-metrics.ts` (new metrics), `factory/metrics-hooks.ts` (in-flight gauge + per-stage), `src/mastra/server/metrics-route.ts` (HTTP metrics/middleware).
**Tests:** `src/mastra/server/metrics-route.spec.ts` (new — HTTP contract), `run-metrics.spec.ts` (extend).
**Docs:** `docs/deployment/observability-metrics-contract.md` (new metrics + alert examples + §6 durability resolution).

## 8. Testing Strategy

- **Unit:** registry increments (in-flight gauge, latency buckets, per-stage), exposition rendering.
- **HTTP contract:** boot the route; assert format/content-type/`requiresAuth:false`; auth boundary on `/api/*`.
- **Integration:** a file:// e2e run populates the new metrics; the in-flight gauge returns to 0 at terminal.

## 9. Success Criteria

**Functional:**
- [x] `/metrics` exposes request/latency/error-rate + in-flight-run + per-stage timing alongside the four §2 metrics.
- [x] CLI-run visibility is resolved (implemented or explicitly documented) — no silent blind spot.
- [x] HTTP contract tests pass (exposition format, `requiresAuth:false`, auth boundary).

**Quality:**
- [x] The four §2 metrics keep stable names/labels; `npm test` green.
- [x] In-flight gauge is leak-free (returns to 0).

**Migration/Docs:**
- [x] Contract updated with new metrics + starter alert rules + the §6 durability resolution.

## 10. Risk Assessment

**MEDIUM — in-flight gauge leaks on abnormal terminals.** Mitigation: decrement in the same terminal choke point that increments run-terminal counters (`metrics-hooks.ts`), covering error/abort paths; assert return-to-0.

**MEDIUM — CLI-durability decision has cost/complexity trade-offs.** Mitigation: prefer "route staging runs through the server" (task.122) as the low-cost path; document rather than over-build.

**LOW — HTTP test flakiness booting the server.** Mitigation: test the route handler/registry directly where possible; a minimal boot for the exposition assertion.

## 11. Rollback Plan

**Immediate (<1h):** the new metrics are additive — revert the emit sites if a metric misbehaves; the four §2
metrics + route are untouched. **Trigger:** gauge leak, latency-metric overhead.
**Partial:** keep the contract tests; disable a specific new metric.
**Forward fix:** correct the emit site rather than reverting the whole surface.

## QA Testing Results

**QA Status**: PASS (cycle 2 — after qa-fix cycle 1)
**QA Engineer**: QA Engineer
**Testing Date**: 2026-07-17
**Quality Score**: 95/100
**Gate Decision**: PASS

### QA Report
- **Full Report**: [task.125.qa.1.metrics-coverage-and-server-contract-tests.md](./task.125.qa.1.metrics-coverage-and-server-contract-tests.md)
- **Gate File**: [task.125.gate.1.metrics-coverage-and-server-contract-tests.yml](./task.125.gate.1.metrics-coverage-and-server-contract-tests.yml)

### Test Coverage Summary
- **Tests Executed**: 1931 (1929 pass / 0 fail / 2 skip)
- **Phases Verified**: 4/4
- **Critical Issues**: 0 (both cycle-1 findings fixed in `0b6815c`)
- **NFR Status**: Security: PASS, Performance: PASS, Reliability: PASS, Maintainability: PASS

### Key Findings
Cycle 1 found the error-rate metric mislabeled uncaught 5xx as `status="200"` (Hono onError ordering); qa-fix cycle 1 resolved it (record 500 on the throw path) plus a low sync-throw gauge edge and 3 cleanups. Re-review (cycle 2) verified PASS — full suite green, adversarially confirmed no regressions.

<!-- github-sync-changelog-start -->
## Change Log

| Date (UTC)       | Change                                |
|------------------|---------------------------------------|
| 2026-07-17 10:19 | Initial GitHub issue created (#456) |
| 2026-07-17 19:20 | Implemented all 4 phases: in-flight gauge (leak-free, server-scoped), HTTP request/latency metrics + middleware, per-stage-timing export, HTTP-layer contract tests (`/metrics` + runs auth boundary), CLI-durability resolution + alert examples in the contract. `npm test` green (1929 pass). Status → Ready for Review. |
<!-- github-sync-changelog-end -->
