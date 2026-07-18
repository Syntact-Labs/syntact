---
id: task.123.plan
title: "Implementation Plan: Durable storage backend + observability retention"
type: plan
task-ref: task.123.durable-storage-backend-observability-retention.md
---

# Implementation Plan: Durable storage backend + observability retention

> Requirements and success criteria: [task.123.durable-storage-backend-observability-retention.md](task.123.durable-storage-backend-observability-retention.md)

## Overview

Add a `postgres` branch to the existing storage selection seam for the `default` domain and a bounded/rotated
observability sink, keeping `local` byte-for-byte unchanged.

## Phase-by-Phase Implementation Guide

### Phase 1: Backend determination

- Trace the run lifecycle: does the `default` domain (memory/workflows/scores) need to survive a process
  restart within one run, or is each run self-contained (clone → work → PR) so only observability needs to
  persist? Record the finding in the storage contract — it decides whether Postgres is required or just
  observability persistence.

### Phase 2: Postgres `default` backend

**File:** `src/mastra/storage-backend.ts`.

- Follow the existing `resolveStorageBackend` structure: add a `postgres` case that reads a connection string
  (via the `CRED_*`/secret contract) and binds the `default` domain to a Mastra Postgres-compatible store,
  leaving the `observability` domain and the `local` branch untouched.
- Spike first: confirm the Mastra Postgres store satisfies the `MastraCompositeStore` `default`-domain contract
  (same discipline as task.118/119 dependency spikes).
- Extend `storage-backend.spec.ts`: `postgres` selects the right store; `local`/unset stays byte-for-byte;
  unknown value still throws.

### Phase 3: Bounded observability sink

- Add retention/rotation for the `observability` domain — either a bounded DuckDB rotation (size/time window)
  or an external-sink option — so sustained writes don't grow unbounded. Deployer sets the window; ship a safe
  default + a documented archival hook.

### Phase 4: Contract + config

- `docs/deployment/storage-state-contract.md`: replace "a durable backend MUST provide…" prose with the
  implemented option + the Phase-1 determination.
- `.env.example`: connection-string env + retention config; note the volume story in `docker-compose.yml`.

## Key Patterns and References

- `src/mastra/storage-backend.ts` + `storage-backend.spec.ts` — the seam + the default-invariant spec.
- `src/mastra/index.ts` — `storage: createCompositeStorage()` composition point (unchanged).
- `docs/deployment/storage-state-contract.md` — the requirements this implements (§1 backend needs, §4 retention).
- `src/mastra/pipeline/workspace/sandbox.ts` — the resolve-seam precedent the storage seam already mirrors.

## Testing Approach

- Unit: selection + unchanged `local` default + unknown-throws.
- Integration: pipeline against a container Postgres; state survives a simulated restart.
- Retention: bounded-growth assertion under sustained observability writes.
