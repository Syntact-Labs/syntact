---
id: task.125.plan
title: "Implementation Plan: Metrics coverage + server contract tests"
type: plan
task-ref: task.125.metrics-coverage-and-server-contract-tests.md
---

# Implementation Plan: Metrics coverage + server contract tests

> Requirements and success criteria: [task.125.metrics-coverage-and-server-contract-tests.md](task.125.metrics-coverage-and-server-contract-tests.md)

## Overview

Extend the in-memory metrics registry with operational metrics, resolve the CLI-invisibility blind spot, and add
the missing HTTP-level contract tests for the server surface.

## Phase-by-Phase Implementation Guide

### Phase 1: Server-layer contract tests

**Files:** `src/mastra/server/metrics-route.spec.ts` (new).

- Exercise the route handler (and/or a booted server) to assert: Prometheus text exposition shape for the four
  §2 metrics, `Content-Type: text/plain; version=0.0.4`, and `requiresAuth:false`. task.119 has LANDED
  (`src/mastra/server/auth-backend.ts` wired in `index.ts`) — assert `/api/*` is fail-closed under
  `SYNTACT_API_AUTH_MODE=static-token` (the default `none` mode is open by design, so the test must set the mode).
  Note: `runs-route.ts` (task.122) currently has no spec either — cover it here.

### Phase 2: Operational metrics

**Files:** `src/mastra/pipeline/agents/run-metrics.ts`, `src/mastra/pipeline/factory/metrics-hooks.ts`, `src/mastra/server/metrics-route.ts`.

- Add: `syntact_http_requests_total` + a latency histogram + error-rate (route middleware), an
  `syntact_pipeline_runs_in_flight` gauge, and per-stage timing from `stageDurations`/`perStageTokenDeltas`
  (`stage-events.ts`).
- **In-flight gauge — emit sites (important):** `metrics-hooks.ts` fires ONLY at terminals (`onFinish`/`onError`,
  gated by `isTerminalStatus`), so it is the natural **decrement** site. The **increment at run start** needs a
  NEW emit site — there is no run-start hook in `metrics-hooks.ts` today. Add the gauge as a first-class registry
  primitive (`recordRunStart`/`recordRunEnd` or inc/dec) in `run-metrics.ts` and wire the increment at run
  dispatch; decrement in the existing terminal choke point so error/abort/tripwire paths all decrement (assert
  return-to-0).

### Phase 3: CLI-run durability

- Decide among: (a) route all staging runs through the server API (task.122) so `/metrics` sees them — lowest
  cost; (b) a Prometheus push-gateway for CLI runs; (c) a persisted registry. Implement or document the choice;
  rewrite observability-metrics-contract §6 accordingly.

### Phase 4: Alert examples + docs

- Add starter alert-rule expressions (failure rate, p90 qa-cycles, cost spike, error-rate, latency) as
  deployer-tunable examples in the contract.

## Key Patterns and References

- `src/mastra/server/metrics-route.ts`, `run-metrics.ts`, `factory/metrics-hooks.ts` — the metrics surface.
- `src/mastra/pipeline/state/stage-events.ts` — `stageDurations`/`perStageTokenDeltas` helpers to export.
- `docs/deployment/observability-metrics-contract.md` §2/§3/§6 — the contract to extend + enforce.
- task.119 (auth boundary) + task.122 (server-routed runs) — dependencies for the auth test + CLI durability.

## Testing Approach

- Unit for registry math + exposition; HTTP contract for format/auth; integration for the in-flight gauge lifecycle.
