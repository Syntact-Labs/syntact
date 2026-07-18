---
id: task.123
title: "Durable storage backend + observability retention"
type: task
description: "Implement one non-local SYNTACT_STORAGE_BACKEND (Postgres for the default domain) and a bounded/rotated observability sink, so a long-running deployment has durable run state and does not lose or overflow observability data."
tags: [storage, state, observability, retention, deployment, staging-readiness, p0]
category: infrastructure
status: accepted
priority: High
created: 2026-07-17
updated: 2026-07-17
completed_date: 2026-07-17
pr_number: 466
assignee: TBD
estimated_effort_hours: 16
github_issue: 454
---

# Technical Task: Durable storage backend + observability retention

**Status:** Accepted

**Review**: ✅ Reviewed 2026-07-17 — READY TO IMPLEMENT (0 critical / 0 important / 2 optional), see `task.123.review.1.durable-storage-backend-observability-retention.md`. No task-doc fixes required.

## Definition of Done - PASSED ✅

**Status:** ACCEPTED

All Definition of Done criteria verified (QA gate.2 **PASS**, 100/100, 2 cycles):

- ✅ **Success Criteria:** all Functional/Quality/Migration-Docs met + evidenced (see §9).
- ✅ **Tests:** full suite 1859 (1857 pass / 0 fail / 2 opt-in skipped); typecheck 0; lint clean. Live-proven against Docker Postgres (durable-across-restart + `prune()` + `prune-storage --drain` smoke).
- ✅ **Documentation:** `storage-state-contract.md` + `.env.example` updated.
- ✅ **Security:** env-injected secrets, no logging, fail-fast — PASS. **Compliance:** N/A (internal infra).
- ✅ **NFR:** Security / Performance / Reliability / Maintainability all PASS.

**PR:** [#466](https://github.com/Gamaroff/syntact/pull/466) (base `develop`, Closes #454).
**DoD detail:** `task.123.dod.1.durable-storage-backend-observability-retention.md`.
**Accepted on:** 2026-07-17.

**GitHub Issue**: [#454](https://github.com/Gamaroff/syntact/issues/454)

**Source:** Staging-readiness assessment 2026-07-17 (gap **P0-5**); roadmap Track A **A5**; `docs/deployment/storage-state-contract.md`.

---

## 1. Overview

syntact's storage is a composite: LibSQL `mastra.db` (`default` domain — memory/workflows/scores) + DuckDB
`observability.duckdb` (`observability` domain), both **local files** written relative to the working dir. The
`storage-backend.ts` selection seam ships **only the `local` backend** — any non-`local`
`SYNTACT_STORAGE_BACKEND` value **throws** (deliberately, so the deployer wires a durable store). Two concrete
problems for staging: (1) run state on an ephemeral pod filesystem is **lost on restart**; (2) the DuckDB
observability file **grows unbounded** — a **9.3 GB** `observability.duckdb` is present in the repo root right
now — with **no shipped retention policy**, so a persistent volume will eventually fill.

This task implements a durable backend for the `default` domain (Postgres, from the platform-provided set) and
a **bounded/rotated** observability sink, closing A5.

**Key deliverables:**
1. A non-`local` `SYNTACT_STORAGE_BACKEND` implementation binding the `default` domain to Postgres.
2. A bounded/rotated observability sink (retention window / rotation) so growth is capped.
3. A "backends required + why" determination (does a run need durable cross-process state, or is each run self-contained with only observability persisting?).

**Expected outcome:** run state survives restarts, observability growth is bounded, and the storage contract
names a concrete, implemented durable option.

## 2. Motivation

**Current problems:**
- Non-`local` storage throws — there is no implemented durable backend.
- Run state on an ephemeral filesystem is lost on restart (breaks resumable/background runs — task.122).
- The observability DuckDB grows unbounded and ships no retention → fills the volume or is lost.

**Benefits:**
- Durable run state enables resumable/unattended runs across restarts and replicas.
- Bounded observability prevents disk exhaustion in a long-running deployment.
- Answers RAPP-550/T14 ("which data backends does it need?") with an implemented option, not just a contract.

## 3. Technical Background

**Current:** `src/mastra/storage-backend.ts` `createCompositeStorage()` / `resolveStorageBackend()` selects by
`SYNTACT_STORAGE_BACKEND` (default `local`); `local` builds LibSQL(`file:./mastra.db`) + DuckDB
(`./observability.duckdb`) into a `MastraCompositeStore`; any other value throws a clear error. A co-located
spec pins the `local` default. `docs/deployment/storage-state-contract.md` states the requirements a durable
backend must satisfy (relational store for `default`; retention/rotation for `observability`).

**Target:** add a `postgres` (or similarly-named) branch that binds the `default` domain to a Mastra
Postgres-compatible store using a deploy-injected connection string, plus an observability sink with bounded
growth (rotation/retention or an external store). Keep `local` byte-for-byte unchanged (the default invariant).

## 4. Scope

**In scope:**
- ✅ One durable `default`-domain backend (Postgres) selectable via `SYNTACT_STORAGE_BACKEND`.
- ✅ Connection-detail injection via the existing secret contract (env/mounted-file, 1:1).
- ✅ A bounded/rotated observability sink (retention window or rotation), or a documented external-sink wiring.
- ✅ The "backends required + why" determination written into the storage contract.
- ✅ Co-located tests pinning selection + the unchanged `local` default.

**Out of scope:**
- ❌ Provisioning the managed Postgres / choosing the cluster topology (deployer).
- ❌ Migrating existing local `mastra.db` data (fresh deploy assumed; note if migration is needed).
- ❌ A specific retention *number* (deployer sets the window; this task ships the mechanism).

## 5. Breaking Changes

None by default — `local` stays the default and byte-for-byte identical. Selecting `postgres` is opt-in via
env. Rollback is instant (unset the env). If any composite-store API differs between LibSQL and Postgres
adapters, that reconciliation is internal, not a consumer-facing break.

## 6. Implementation Plan

> Detailed implementation guide: [task.123.plan.durable-storage-backend-observability-retention.md](task.123.plan.durable-storage-backend-observability-retention.md)

**Phase 1 — Backend determination (Risk: Low)**
- [x] Determine whether a run needs durable cross-process `default` state or is self-contained (clone→work→PR) with only observability persisting; record the answer. → **Both domains need durability**: the pipeline persists workflow snapshots + resumes interrupted runs across restarts (durable `default` required), and observability must persist bounded. Recorded in `storage-state-contract.md` §1 "Backends required + why".

**Phase 2 — Postgres `default` backend (Risk: Medium)**
- [x] Add a `postgres` branch to `resolveStorageBackend`/`createCompositeStorage` binding the `default` domain to a Mastra Postgres store via an injected connection string. → `@mastra/pg@^1.15.1` (peer-compatible with core 1.50.x) `PostgresStore` backs both domains; connection from `SYNTACT_STORAGE_POSTGRES_URL` (throws if unset).
- [x] Preserve the `local` default byte-for-byte; extend the co-located spec. → retention threaded only when present; spec pins the unchanged local engines + the new postgres/retention/prune paths (20 unit tests).

**Phase 3 — Bounded observability sink (Risk: Medium)**
- [x] Add retention/rotation for the `observability` domain (bounded DuckDB rotation, or an external sink), so growth is capped. → framework-native table-granular retention (`SYNTACT_STORAGE_RETENTION` JSON → `RetentionConfig`) + `pruneStorage()`/`npm run prune-storage` cron entry point. Under `postgres` the observability domain is retention-capable and pruned; DuckDB `local` has no native retention (documented caveat — bounded observability requires `postgres`).

**Phase 4 — Contract + config (Risk: Low)**
- [x] Update `storage-state-contract.md` (implemented option + the backends determination) and `.env.example` (connection env + retention config).

## 7. Files Summary

**Modified:**
- `src/mastra/storage-backend.ts` — added the `postgres` branch (`@mastra/pg` `PostgresStore`, both domains), `resolvePostgresConnectionString`, `resolveRetention`, `pruneStorage`; threaded `retention` into both branches (additive — `local` unchanged when unset).
- `src/mastra/storage-backend.spec.ts` — extended to 20 unit tests (selection, connection-string/retention resolution, postgres lazy build, unchanged local, no-op + positive `prune()` bounded-growth proof on in-memory LibSQL).
- `docs/deployment/storage-state-contract.md` — §1 implemented `postgres` option + "Backends required + why" determination; §2 new env vars + `postgres` shipped; §4 retention is now a shipped mechanism + the DuckDB-`local` caveat; References.
- `.env.example` — documented `SYNTACT_STORAGE_BACKEND` / `SYNTACT_STORAGE_POSTGRES_URL` / `SYNTACT_STORAGE_RETENTION`.
- `package.json` — added `@mastra/pg@^1.15.1` dependency + the `prune-storage` script.
- `package-lock.json` — `@mastra/pg` + transitive `pg` deps.

**Added:**
- `src/mastra/storage-backend.postgres.spec.ts` — opt-in (`RUN_STORAGE_LIVE=1` + `SYNTACT_STORAGE_POSTGRES_URL`) integration proof: durable-across-restart + `prune()` bounds growth on real Postgres (CI-skipped).
- `scripts/prune-storage.ts` — the cron/rotation entry point (`npm run prune-storage`, `--drain`).

---

## Dev Agent Record

**Implementation Summary:** Implemented the `postgres` durable storage backend and framework-native, opt-in retention, closing roadmap A5. `postgres` binds a single `@mastra/pg` `PostgresStore` to both the `default` (run-state) and `observability` domains — run state survives restarts and observability becomes retention-capable. Retention is declared via `SYNTACT_STORAGE_RETENTION` (JSON `RetentionConfig`) and applied by `pruneStorage()` / `npm run prune-storage` (a bounded, resumable cron entry point). The `local` default is byte-for-byte unchanged when no retention is configured.

**Start / Completion Date:** 2026-07-17.

**Implementation Approach:**
- **API verification first (coding-standard: lockfile is truth).** Inspected the installed `@mastra/core` storage typings and discovered `MastraCompositeStoreConfig` ships a native `retention` field + `MastraCompositeStore.prune()` (batched/resumable) — chose that over hand-rolling on DuckDB's manual `batchDeleteTraces`. Confirmed LibSQL implements retention for `observability` + growth tables, DuckDB implements none. Pinned `@mastra/pg@^1.15.1` (peer `@mastra/core >=1.50.0`, matching the installed `@mastra/libsql@1.15.1`; `1.16.0` requires core ≥1.51.0 — rejected). Verified `PostgresStore` constructs lazily (no eager connect) so the branch is unit-testable with a dummy URL.
- **`postgres` branch** returns `new PostgresStore({ id:'composite-storage', connectionString, ...retention })` — same composite id so `storage.id` stays backend-agnostic.
- **Retention** is env-gated and default-off, spread into the config only when present, so the retention-less `local` construction is byte-for-byte the historical one (spec-pinned).
- **Bounded-growth determinism:** proved the mechanism CI-safe with an in-memory LibSQL composite (`retention.memory.threads.maxAge:'0ms'` → `prune()` deletes an aged thread), and end-to-end against a real Dockerised Postgres in the opt-in spec.

**Testing Results:**
- Unit: `storage-backend.spec.ts` — **20/20 pass** (native strip-types runner), incl. the network-free `prune()` bounded-growth proof.
- Integration (opt-in): `storage-backend.postgres.spec.ts` — **2/2 pass** against a live `postgres:16-alpine` container (durable-across-restart + `prune()` bounds growth); **skipped** without `RUN_STORAGE_LIVE` (CI-safe).
- `npm run typecheck` 0 errors; `npm run lint` clean on all 4 touched files; full `npm test` (see Completion).

**Deferred / Notes:** DuckDB (`local` observability) has no native retention — bounded observability requires the `postgres` backend (documented in the contract §4 caveat). Provisioning managed Postgres and choosing the retention window/cadence remain deployer decisions (out of scope).

## 8. Testing Strategy

- **Unit:** selection precedence, `local` default unchanged, `postgres` branch builds the store, unknown value still throws.
- **Integration:** run the pipeline against a Postgres-backed `default` domain (a container Postgres) — state persists across a simulated restart.
- **Retention:** observability rotation caps size under sustained writes (a bounded-growth assertion).

## 9. Success Criteria

**Functional:**
- [x] `SYNTACT_STORAGE_BACKEND=postgres` (+ connection env) runs the pipeline with durable state that survives a restart. → live-proven against Docker `postgres:16-alpine`: a thread written by store A is readable by a fresh store B (`storage-backend.postgres.spec.ts`).
- [x] Unset/`local` behaves byte-for-byte as today (spec-pinned). → `storage-backend.spec.ts` pins the composite id + LibSQL/DuckDB per-domain engines; retention threaded only when present; full suite 1856/0.
- [x] The observability sink is bounded — size does not grow without limit under sustained runs. → native `retention` + `prune()` bounds the retention-capable `postgres` observability domain (live-proven); DuckDB-`local` caveat documented (bounded observability ⇒ select `postgres`).

**Quality:**
- [x] `npm run typecheck`/`lint`/`test` green; new specs pass. → typecheck 0 errors; lint clean on all touched files; `npm test` 1858 tests, 1856 pass, 0 fail, 2 skipped (opt-in live).
- [x] The clear-throw on unknown backends is preserved. → an unknown id (`redis`) still throws `/not wired in this build/`; `postgres` without a URL throws too.

**Migration/Docs:**
- [x] Storage contract names the implemented durable option + the backends determination; `.env.example` documents connection + retention env. → `storage-state-contract.md` §1/§2/§4 updated + "Backends required + why"; `.env.example` documents all three env vars.

## 10. Risk Assessment

**HIGH — a run genuinely needs durable cross-process state and the self-contained assumption is wrong.** Probability Low–Med, Impact Med. Mitigation: Phase-1 determination before wiring; default to self-contained runs + persisted observability if state is per-run.

**MEDIUM — composite-store API differences between LibSQL and Postgres adapters.** Mitigation: verify the Mastra Postgres store satisfies the `default`-domain contract with a spike before Phase 2.

**LOW — retention deletes data an operator wanted.** Mitigation: retention is deployer-configured with a safe default window; document archival hooks.

## 11. Rollback Plan

**Immediate (<1h):** unset `SYNTACT_STORAGE_BACKEND` (→ `local`) → the exact prior LibSQL+DuckDB construction is
rebuilt, no code change (the seam's documented instant rollback). **Trigger:** Postgres connectivity issues,
state-shape errors.
**Partial:** keep the Postgres `default` backend but disable observability rotation (revert to unbounded local) if rotation misbehaves.
**Forward fix:** adjust the Postgres/rotation branch; `local` remains the always-safe fallback.

<!-- github-sync-changelog-start -->
## Change Log

| Date (UTC)       | Change                                |
|------------------|---------------------------------------|
| 2026-07-17 10:19 | Initial GitHub issue created (#454) |
| 2026-07-17       | Reviewed (READY TO IMPLEMENT, 8/10) → status Ready for Development. |
| 2026-07-17       | Implemented: `postgres` durable backend (`@mastra/pg`), native retention (`SYNTACT_STORAGE_RETENTION` + `prune-storage`), contract + `.env.example`. 20 unit tests + opt-in live Postgres proof (durable-across-restart + prune). All 4 phases complete. |
<!-- github-sync-changelog-end -->
