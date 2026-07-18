---
id: task.122.plan
title: "Implementation Plan: Unattended job-intake trigger"
type: plan
task-ref: task.122.unattended-job-intake-trigger.md
---

# Implementation Plan: Unattended job-intake trigger

> Requirements and success criteria: [task.122.unattended-job-intake-trigger.md](task.122.unattended-job-intake-trigger.md)

## Overview

Add an async submit → run-id → poll intake on top of Mastra's existing run lifecycle, decoupling submission
from execution, so runs can be triggered unattended. Reuse the existing `runId` and state store; do not build
a parallel store.

## Phase-by-Phase Implementation Guide

### Phase 1: Async submission surface

**Files:** new route module under `src/mastra/server/` (register via `server.apiRoutes`, like `metrics-route.ts`).

- Validate the body against `src/mastra/pipeline/state/input-schema.ts` (the REST contract).
- Start the workflow run in the background (kick off the Mastra run, do not await it on the request path) and
  return `{ runId }` with `202 Accepted`.
- Gate behind task.119 auth.

> **Mount path:** `registerApiRoute('/runs', …)` registers relative to the Mastra server mount (`metricsRoute`
> uses `'/metrics'`). Confirm the effective external path during implementation (Mastra may serve `apiRoutes`
> under an `/api` prefix, i.e. `/api/runs`) and document the *actual* path in the runbook/contract (Phase 4),
> not a bare `/runs` if that is not what is served.

### Phase 2: Status lookup

- `GET /runs/:id`: read the run's state (LibSQL `default` domain) → map to `{ status, terminalReason,
  tokenUsage }` via `classifyRunOutcome` (`src/mastra/pipeline/agents/run-outcome.ts`).

### Phase 3: Optional queue consumer

- Behind a broker-URL env (inert when unset), a consumer that pulls a run request and calls the same Phase-1
  submission helper. If reusing the task.118 broker, keep the concerns separate (job intake ≠ model transport).

### Phase 4: Contract + docs

- `docs/runbooks/trigger-develop-pipeline.md`: add the async submit/poll flow next to the existing sync + CLI paths.
- `docs/deployment/deployment-contract.md`: note the trigger surface + auth requirement.

## Key Patterns and References

- `src/mastra/server/metrics-route.ts` — the `registerApiRoute` + `server.apiRoutes` pattern.
- `scripts/pipeline.ts` — how a run is started/awaited today + the final `classifyRunOutcome` block to reuse.
- `src/mastra/pipeline/agents/run-outcome.ts` — `classifyRunOutcome` for the status mapping.
- `src/mastra/pipeline/state/input-schema.ts` — the run-input contract to validate against.
- task.123 durable state — required for resumable background runs across restarts.

## Testing Approach

- Unit: input validation, submission returns a run id, status maps correctly.
- Integration: submit → background run → poll to terminal against the file:// zero-token e2e harness.
- Resilience: dropped-connection tolerance; crash-mid-run leaves a resumable/queryable terminal.
