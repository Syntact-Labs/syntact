---
id: task.127.plan
title: "Implementation Plan: Concurrency / load test harness"
type: plan
task-ref: task.127.concurrency-load-test-harness.md
---

# Implementation Plan: Concurrency / load test harness

> Requirements and success criteria: [task.127.concurrency-load-test-harness.md](task.127.concurrency-load-test-harness.md)

## Overview

Add a zero-token concurrency harness (N parallel file:// runs) + a light API/metrics load check, and derive a
safe-concurrency ceiling.

## Phase-by-Phase Implementation Guide

### Phase 1: Concurrent-run harness

**Files:** new harness under `scripts/e2e/` (build on `run-e2e-file.ts`).

- Launch N concurrent runs via `Promise.all` over the file:// runner; give each an isolated workspace/temp dir.
- Assert: every run reaches its expected terminal (reuse the baseline scenarios), no two runs share/overwrite a
  workspace, and per-run state (LibSQL) is isolated.
- With task.125's in-flight gauge, assert it peaks at N and returns to 0.

### Phase 2: API/metrics load

- Boot the built server; fire concurrent `/api` + `/metrics` requests with a lightweight tool (autocannon-style
  or a hand-rolled `Promise.all` load loop); record latency percentiles.

### Phase 3: Recommendation + docs

- `docs/testing/concurrency-load-<date>.md`: N vs outcome, latency, any collision found; recommend a safe ceiling
  and feed it to task.122's trigger concurrency cap.

## Key Patterns and References

- `scripts/e2e/run-e2e-file.ts` — the deterministic zero-token spine runner to parallelise.
- `src/mastra/pipeline/workspace/` — workspace provisioning (the isolation surface under test).
- task.125 in-flight gauge — the metric to assert under concurrency.
- task.122 trigger cap — consumes this task's ceiling.

## Testing Approach

- Small-N run is CI-safe (deterministic, zero-token); larger N for the pre-staging soak. Assert isolation +
  gauge correctness + latency.
