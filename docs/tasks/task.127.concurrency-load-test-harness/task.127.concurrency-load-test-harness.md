---
id: task.127
title: "Concurrency / load test harness for parallel pipeline runs"
type: task
description: "Prove the server survives N simultaneous pipeline runs and measure /metrics and API latency under load, closing the untested-concurrency gap before a staging deployment that may run multiple pipelines at once."
tags: [testing, load, concurrency, performance, server, staging-readiness, p2]
category: testing
status: planned
priority: Medium
created: 2026-07-17
updated: 2026-07-17
assignee: TBD
estimated_effort_hours: 16
github_issue: 458
---

# Technical Task: Concurrency / load test harness for parallel pipeline runs

**Status:** Planned

**GitHub Issue**: [#458](https://github.com/Gamaroff/syntact/issues/458)

**Source:** Staging-readiness assessment 2026-07-17 (gap **P2-13**).

---

## 1. Overview

Every test today validates a **single** run: 123 unit specs, 24 harnesses, 17 zero-token e2e baselines, and a
live dogfood loop all drive **one** pipeline at a time. There is **no load, performance, or concurrency test** —
it is **untested whether the server survives N simultaneous pipeline runs**. This matters for staging: a
long-running server with an unattended trigger (task.122) will plausibly receive concurrent submissions, and
concurrent runs share the storage backend, the model endpoint, workspace provisioning, and the in-memory metrics
registry. Resource contention, workspace collisions, connection-pool limits, and gauge/counter races are all
unproven.

This task adds a concurrency/load harness that runs several pipelines simultaneously (against the zero-token
file:// substrate to keep it deterministic and cost-free) and measures server/API/`/metrics` behaviour under
load.

**Key deliverables:**
1. A harness that launches N concurrent pipeline runs (zero-token file:// substrate) and asserts they all reach a correct terminal.
2. Latency/throughput measurement of the API + `/metrics` under concurrent load.
3. A documented safe-concurrency recommendation (and any cap wired in task.122).

**Expected outcome:** a proven concurrency ceiling and evidence the server doesn't corrupt state, leak the
in-flight gauge, or deadlock under parallel runs.

## 2. Motivation

**Current problems:**
- Concurrency is completely untested; staging may run multiple pipelines at once.
- Shared resources (storage, workspace dirs, model connections, metrics registry) could collide under parallelism.
- No latency/throughput baseline for the server.

**Benefits:**
- A proven safe-concurrency ceiling to configure the trigger (task.122) and the orchestrator.
- Catches workspace-collision / gauge-race / connection-exhaustion bugs before staging.
- Establishes a performance baseline for regression tracking.

## 3. Technical Background

**Current:** `scripts/e2e/run-e2e-file.ts` drives the real spine against a `file://` origin with agents stubbed
(zero token, deterministic) — the ideal substrate for concurrency without cost. Workspace provisioning is under
`src/mastra/pipeline/workspace/`; the metrics registry + in-flight gauge (task.125) are per-process.

**Target:** a harness that spins up M concurrent file:// runs (and optionally boots the server and fires
concurrent submissions), collects per-run terminals + timing, and asserts isolation (no workspace/state
collisions) and metric correctness (in-flight gauge returns to 0). A lightweight load tool
(autocannon/k6-style) hits `/api` + `/metrics` for latency under load.

## 4. Scope

**In scope:**
- ✅ A concurrency harness: N simultaneous file:// pipeline runs, all reach correct terminals, no collisions.
- ✅ API + `/metrics` latency/throughput measurement under concurrent load.
- ✅ A documented safe-concurrency recommendation.

**Out of scope:**
- ❌ Live-token load (cost-prohibitive; the file:// substrate is the harness).
- ❌ Autoscaling / cluster-level load (deployer/orchestrator).
- ❌ Implementing the concurrency cap itself (task.122 owns the trigger cap; this task informs its value).

## 5. Breaking Changes

None — additive test harness + docs.

## 6. Implementation Plan

> Detailed implementation guide: [task.127.plan.concurrency-load-test-harness.md](task.127.plan.concurrency-load-test-harness.md)

**Phase 1 — Concurrent-run harness (Risk: Medium)**
- [ ] Launch N concurrent file:// runs; assert each reaches the expected terminal and workspaces don't collide.
- [ ] Assert the in-flight gauge (task.125) returns to 0 and per-run state is isolated.

**Phase 2 — API/metrics load (Risk: Low)**
- [ ] Measure `/api` + `/metrics` latency/throughput under concurrent requests (a lightweight load tool).

**Phase 3 — Recommendation + docs (Risk: Low)**
- [ ] Record a safe-concurrency ceiling + any resource limits; feed the trigger cap (task.122).

## 7. Files Summary

**Tests:** a new harness under `scripts/e2e/` (concurrent file:// runner) + optional load script under `scripts/`.
**Docs:** `docs/testing/concurrency-load-<date>.md` (new); a note in the deployment contract on safe concurrency.

## 8. Testing Strategy

- **Concurrency:** N parallel file:// runs → all correct terminals, isolated workspaces/state, gauge returns to 0.
- **Load:** API/`/metrics` latency percentiles under concurrent requests.
- **Regression:** the harness can run in CI at a small N (deterministic, zero-token).

## 9. Success Criteria

**Functional:**
- [ ] N concurrent file:// runs all reach correct terminals with no workspace/state collisions.
- [ ] The in-flight gauge is race-free (returns to 0 after all runs).
- [ ] `/api` + `/metrics` latency measured under load; no deadlock/timeout.

**Performance:**
- [ ] A documented safe-concurrency ceiling + latency baseline.

**Migration/Docs:**
- [ ] `docs/testing/concurrency-load-<date>.md` + a deployment-contract concurrency note.

## 10. Risk Assessment

**HIGH — concurrent runs collide on shared workspace/state.** Probability Med, Impact High. Mitigation: the harness surfaces this pre-staging; per-run workspace isolation is the expected fix (scoped follow-up if it fails).

**MEDIUM — the in-memory metrics registry races under parallelism.** Mitigation: assert gauge/counter correctness; coordinate with task.125.

**LOW — file:// substrate diverges from real load.** Mitigation: it proves structural concurrency (state/workspace/registry); real GPU/latency load is the orchestrator's separate concern.

## 11. Rollback Plan

Additive harness — nothing to roll back at runtime. **Trigger:** if concurrency defects are found, they become
scoped bug tasks and the safe-concurrency ceiling is set to 1 until fixed (documented). **Forward fix:** the
harness stays as the regression guard.

<!-- github-sync-changelog-start -->
## Change Log

| Date (UTC)       | Change                                |
|------------------|---------------------------------------|
| 2026-07-17 10:19 | Initial GitHub issue created (#458) |
<!-- github-sync-changelog-end -->
