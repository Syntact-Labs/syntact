---
id: task.124.plan
title: "Implementation Plan: Correlated run observability"
type: plan
task-ref: task.124.correlated-run-observability.md
---

# Implementation Plan: Correlated run observability

> Requirements and success criteria: [task.124.correlated-run-observability.md](task.124.correlated-run-observability.md)

## Overview

Make one run traceable across logs, traces, and metrics: runId on log lines, JSON logs in prod, and a supported
trace-query path.

## Phase-by-Phase Implementation Guide

### Phase 1: runId log correlation

- At the run entry (the workflow start / factory `onStart` choke point), derive a child logger bound with
  `{ runId }` (Pino `logger.child({ runId })`) and thread it through the run, OR stamp `runId` via the Mastra
  request context so `getLogger()` lines include it. Prefer the child-logger approach at the run boundary.
- Verify `runId` is available where the pipeline already reads it (~44 refs; the ledger dedupe key).

### Phase 2: Structured JSON logs + sink

**File:** `src/mastra/index.ts` logger construction.

- Drive `prettyPrint` off env: `LOG_FORMAT=json` or `NODE_ENV=production` → JSON (prettyPrint false); dev → pretty.
- Document stdout→aggregator shipping (the deployer owns the sink; syntact emits parseable lines).

### Phase 3: Trace-query path

- Option A: a small read helper/CLI under `scripts/` that queries the DuckDB `observability` store for a run's
  spans by `runId` (DuckDB client read-only).
- Option B: document enabling `MASTRA_PLATFORM_ACCESS_TOKEN` (Mastra Cloud) as the supported staging trace UI.
- Record the chosen path in the observability contract.

### Phase 4: Docs

- New runbook section: "troubleshoot a run by runId" — grep JSON logs for the id → pull its trace → read its
  metric contribution.

## Key Patterns and References

- `src/mastra/index.ts` — `PinoLogger` construction + observability exporters.
- The `runId` threading (~44 refs) + `token-run-ledger.ts` (uses runId as dedupe key) — the id source.
- `src/mastra/storage-backend.ts` — the DuckDB `observability` store the trace helper reads.
- `docs/deployment/observability-metrics-contract.md` — where the trace-path decision is recorded.

## Testing Approach

- Unit: env→format selection; runId-context helper stamps the field.
- Integration: file:// e2e run → assert log lines carry runId; trace helper resolves spans by id.
