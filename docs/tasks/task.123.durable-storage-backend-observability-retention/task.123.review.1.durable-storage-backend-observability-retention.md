# Task Review Report: Task 123 — Durable storage backend + observability retention

**Reviewed:** 2026-07-17
**Review Depth:** Standard (pipeline Step 2, autonomous)
**Task Status:** Planned → Ready for Development
**Overall Assessment:** GOOD

---

## Executive Summary

task.123 implements exactly what the already-shipped `docs/deployment/storage-state-contract.md` requires: a durable non-`local` `SYNTACT_STORAGE_BACKEND` for the `default` domain (Postgres) plus bounded/rotated observability. The task is accurate, well-scoped, grounded in real code (the `storage-backend.ts` seam from task.104 exists exactly as described), and additive/`local`-default-preserving. No hallucinations, no template gaps, no critical issues.

**Critical Issues:** 0 🚨
**Important Issues:** 0 ⚠️
**Optional Improvements:** 2 💡

**User Clarifications:** 0 (autonomous pipeline run)
**Implementation Readiness:** 8/10
**Recommendation:** READY TO IMPLEMENT

---

## Verification Against Real Code

All key claims were checked first-hand (not assumed):

| Claim | Verification | Result |
|---|---|---|
| `src/mastra/storage-backend.ts` exists with `resolveStorageBackend`/`createCompositeStorage`; non-`local` throws | Read file:1–69 | ✅ Confirmed — `switch(backend){ case 'local': …; default: throw }`; `local` builds `MastraCompositeStore` (LibSQL `default` `file:./mastra.db` + DuckDB `observability` `./observability.duckdb`) |
| Co-located spec pins the `local` default + the throw | Read `storage-backend.spec.ts:1–76` | ✅ Confirmed — 5 tests incl. `local` construction invariant (composite id, LibSQL/DuckDB per-domain) and non-local throw `/not wired in this build/` |
| Contract states the durable-backend requirements this task fulfils | Read `storage-state-contract.md` §1/§2/§4 | ✅ Aligned — §1 requires a relational store for `default`; §4 makes retention/rotation a hard requirement for `observability` |
| Observability DuckDB grows unbounded (motivation) | `ls -lh observability.duckdb` | ✅ Confirmed — **8.7 GB** file present in repo root right now (contract §4 cites ~5.7 GB) |
| Postgres store availability (feasibility) | `package.json` deps + `node_modules/@mastra/*` | ⚠️ `@mastra/pg` is **NOT installed** — Phase 2 must add it as a dependency (expected; see Optional #1) |

---

## 1. Template Structure Compliance — PASS

All required sections present (Overview, Motivation, Technical Background, Scope, Breaking Changes, Implementation Plan with 4 phases, Files Summary, Testing Strategy, Success Criteria, Risk Assessment, Rollback Plan, Change Log). Frontmatter conformant: `type: task` present, `description` present, `github_issue: 454` linked (verified OPEN). Filename follows `task.123.{name}.md` DOT convention. No placeholders/TBDs.

## 2. Technical Accuracy — ACCURATE (0 hallucinations)

Every technical reference resolves to real code: the seam module, its spec, the sandbox `resolveProvider` precedent it mirrors, the composition root `src/mastra/index.ts`, and the contract doc. Package references (`@mastra/core`, `@mastra/duckdb`, `@mastra/libsql`) match `package.json`. The `postgres` backend id already appears in the spec's env-read test, so the target key is consistent.

## 3. Implementation Plan Completeness — COMPLETE

Four phases with explicit risk levels and concrete file targets. Phase 1 (backend-need determination) correctly precedes wiring — the risk section flags that the "self-contained run + persisted observability only" assumption must be validated before committing to cross-process durable `default` state. Phase 2 (Postgres branch), Phase 3 (bounded observability), Phase 4 (contract + `.env.example`) are each actionable.

## 4. Consistency & Completeness — CONSISTENT

Scope, Files Summary, Testing Strategy, and Success Criteria are mutually consistent. Out-of-scope items are correctly drawn (provisioning managed Postgres = deployer; no data migration; no specific retention *number*). Success Criteria are measurable and CI-safe for the unit layer; the persistence-across-restart integration check uses a container Postgres (runnable locally).

## 5. Risk & Rollback — ADEQUATE

Instant config-level rollback (unset `SYNTACT_STORAGE_BACKEND` → `local`) is real and traces to the existing seam. Risks (self-contained-state assumption wrong; LibSQL↔Postgres composite-store API differences; retention deleting wanted data) each have a mitigation.

---

## Optional Improvements (non-blocking)

1. **💡 `@mastra/pg` dependency (feasibility note, not a task-doc defect):** Phase 2 will need `@mastra/pg` added — it is not currently in `package.json`/`node_modules`. Verify at implementation time that a `@mastra/pg` version compatible with `@mastra/core@^1.50.1` exists and that its `PostgresStore` satisfies the `MastraCompositeStore` `default`-domain contract (the task's own Phase-2/MEDIUM-risk "spike before wiring" already covers this). No task-doc change required.
2. **💡 Observability retention mechanism is left open** (plan: "bounded DuckDB rotation, or an external sink"). That flexibility is appropriate for a review-stage doc, but Step 3 should pick one concrete mechanism and pin it with a bounded-growth spec (the task already asks for a "retention/rotation spec").

### Implementation notes for Step 3 (verified against `@mastra/duckdb` typings)

- **DuckDB exposes no built-in retention knob.** `DuckDBStoreConfig` is only `{ id?, path? }`. The observability domain class (`ObservabilityStorageDuckDB`) exposes manual delete primitives — `dangerouslyClearAll()` and `batchDeleteTraces(args)` — so bounded growth must be **built on top of these** (a periodic/threshold-triggered prune or rotation job, or an external sink). There is no time/size-windowed policy to configure.
- **The `postgres` throw-test must be rewritten, not just extended.** `storage-backend.spec.ts:70–75` currently asserts `backend: 'postgres'` throws `/not wired in this build/`. Since `postgres` is the exact backend id Phase 2 implements, that test changes semantics — replace it (assert the branch builds a Postgres-backed `default` domain) and keep a *different* unknown-backend id for the throw case.
- **`@mastra/pg`** (npm latest 1.16.0) aligns with `@mastra/core@^1.50.1`; add it in Phase 2 and spike that its `PostgresStore` satisfies the `MastraCompositeStore` `default`-domain contract before wiring.

---

## Implementation Readiness Assessment

**Score:** 8/10

- Template Compliance: 10/10
- Technical Accuracy: 10/10
- Implementation Clarity: 8/10 (retention mechanism to be chosen at build time)
- Consistency: 9/10
- Risk Management: 8/10

**Confidence Level:** High

**Recommendation:** ✅ **READY TO IMPLEMENT** — score ≥ 8, no critical or important issues. The two optional notes are implementation-time concerns already anticipated by the task's own risk section.

---

## Review Metadata

- **Reviewer:** Claude (develop-task pipeline Step 2)
- **Review Date:** 2026-07-17
- **Task File:** docs/tasks/task.123.durable-storage-backend-observability-retention/task.123.durable-storage-backend-observability-retention.md
- **Docs/Code Consulted:** storage-backend.ts, storage-backend.spec.ts, docs/deployment/storage-state-contract.md, package.json, node_modules/@mastra/*
- **Outcome:** READY TO IMPLEMENT (0 critical / 0 important / 2 optional)
