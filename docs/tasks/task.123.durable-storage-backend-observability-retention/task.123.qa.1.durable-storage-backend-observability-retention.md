# QA Report: Task 123 - Durable storage backend + observability retention

**Task**: [task.123.durable-storage-backend-observability-retention.md](./task.123.durable-storage-backend-observability-retention.md)
**Gate File**: [task.123.gate.1.durable-storage-backend-observability-retention.yml](./task.123.gate.1.durable-storage-backend-observability-retention.yml)
**QA Engineer**: QA Engineer (develop-task pipeline, cycle 1)
**Review Date**: 2026-07-17
**Gate Status**: CONCERNS

---

## Executive Summary

The core task is correctly and durably implemented: the `postgres` backend binds `@mastra/pg` `PostgresStore` to both domains (durable-across-restart + `prune()`-bounded, live-proven against a real Postgres), native retention is wired, and the `local` default is byte-for-byte unchanged. Two localized **maintainability** defects in the peripheral `prune-storage.ts` cron script and `resolveRetention` warrant one qa-fix cycle before merge.

**Overall Assessment**: CONCERNS
**Deployment Recommendation**: CONDITIONAL (resolve the two medium issues)

---

## Review Methodology

Direct-tools review (contained single-module change) + Step 3b adversarial diff code-review via one read-only Explore subagent (`code_review_blocking=true`). Full test suite + typecheck + lint were already run green during development; not re-run (no claim required it).

---

## Implementation Verification

| Phase | Status | Test Result | Notes |
|-------|--------|-------------|-------|
| 1. Backend determination | PASS | N/A | Recorded in contract §1 "Backends required + why" — both domains need durability. |
| 2. Postgres `default` backend | PASS | Verified | `@mastra/pg@^1.15.1` PostgresStore, both domains; lazy build; unit + live proof. |
| 3. Bounded observability sink | CONCERNS | Verified (mechanism) | Native retention + `prune()` proven; but `prune-storage.ts` drain loop is dead code (see Issues). |
| 4. Contract + config | PASS | Verified | contract §1/§2/§4 + `.env.example` updated. |

**Overall Phase Completion**: 4/4 implemented; Phase 3's cron wrapper needs cleanup.

---

## Success Criteria Verification

| Criterion | Status | Evidence |
|-----------|--------|----------|
| `postgres` durable state survives restart | PASS | `storage-backend.postgres.spec.ts` — thread written by store A read by fresh store B, live Docker Postgres. |
| Unset/`local` byte-for-byte | PASS | `storage-backend.spec.ts` pins composite id + LibSQL/DuckDB engines; retention threaded only when present; suite 1856/0. |
| Observability sink bounded | PASS (mechanism) | Native `retention` + `prune()` bounds the retention-capable postgres observability domain (live-proven); DuckDB-`local` caveat documented. |
| typecheck/lint/test green | PASS | typecheck 0; lint clean (touched files); test 1858 (1856/0/2-skip). |
| Clear-throw on unknown backend preserved | PASS | `redis` throws `/not wired in this build/`; postgres-without-URL throws. |
| Contract + `.env.example` | PASS | Updated with implemented option, backends determination, retention mechanism, DuckDB caveat. |

---

## Issues Found

### MEDIUM Severity Issues (2)

**TASK-123-QA-1 — Dead `--drain` loop + inaccurate cron docs in `prune-storage.ts`**
- **Category**: Quality/Maintainability
- **Observation**: `prune()` invoked with no `PruneOptions` fully drains every table in one call (`done:true` always, confirmed against `@mastra/libsql`+`@mastra/core` internals), so `moreRemaining` is always false. The `for(;;)` loop, `MAX_PASSES`, `--drain` flag, and safety-cap branch are unreachable; the "one bounded pass / re-invoked next tick" header comment is inaccurate.
- **Recommendation**: Pass bounded `PruneOptions` (e.g. `maxBatches`/`pauseMs`) so a single pass is bounded and `--drain` genuinely loops (preferred — matches the framework's PruneOptions design), or remove the drain machinery and correct the docs.

**TASK-123-QA-2 — `resolveRetention` lacks an object-shape guard**
- **Category**: Robustness
- **Observation**: `JSON.parse(raw)` is cast straight to `RetentionConfig`. Valid-JSON scalars/arrays (`'[]'`, `'123'`) become a truthy bogus config; `'null'`/`'0'`/`'false'` are silently treated as no-retention rather than flagged.
- **Recommendation**: After parsing, assert a non-null non-array object; throw the same actionable error otherwise. Add a spec case.

### LOW Severity (advisory)
- Unit tests build `PostgresStore`/local stores without closing pools (harmless — lazy; close in `t.after`/`finally` for hygiene).
- `prune-storage.ts` re-parses `SYNTACT_STORAGE_RETENTION` (once in the guard, once in `createCompositeStorage`) — pass the parsed value through.

**Total Issues**: HIGH: 0, MEDIUM: 2, LOW: 2

---

## NFR Assessment

- **Security — PASS**: env-injected connection string + retention (no hardcoded secrets); no secret logging; fail-fast on missing URL.
- **Performance — PASS**: lazy Postgres construction; bounded/batched/resumable prune; `local` hot path unchanged.
- **Reliability — PASS**: fail-fast on missing URL + invalid retention JSON; instant env rollback; prune skips-and-continues; pool closed in `finally`.
- **Maintainability — CONCERNS**: dead `--drain` loop + inaccurate docs; missing retention shape guard.

---

## Code Review (Step 3b)

Adversarial diff review (advisory except high-confidence bugs; `code_review_blocking=true`). Confirmed correct: `PostgresStore` config field names, `PruneResult`/`PruneOptions` shapes, `withCleanEnv` sync+async env restore, and that the network-free growth test genuinely asserts deletion.

**Correctness bugs (1):**
- [bug/medium] `scripts/prune-storage.ts:38` — `prune()` with no options drains fully in one call → the "bounded pass / resumable next tick" contract is inaccurate. (→ TASK-123-QA-1)

**Cleanups (4):**
- [high] `scripts/prune-storage.ts:36` — `--drain` loop / `MAX_PASSES` / safety-cap branch are unreachable dead code given the above. (→ TASK-123-QA-1)
- [low] `src/mastra/storage-backend.ts:71` — `resolveRetention` no shape check for non-object JSON. (→ TASK-123-QA-2)
- [low] `scripts/prune-storage.ts:27` — double JSON.parse of the retention env.
- [low] `src/mastra/storage-backend.spec.ts:320` — constructed stores not closed in tests.

No high-confidence correctness bug → no automatic gate `top_issues`; the CONCERNS gate is driven by the Maintainability NFR (dead code) + robustness (shape guard), promoted to two medium `top_issues` for the qa-fix loop.

---

## Final Assessment

**Gate Status**: CONCERNS
**Quality Score**: 80/100
**Deployment Recommendation**: CONDITIONAL — resolve TASK-123-QA-1 and TASK-123-QA-2 via qa-fix, then re-QA.

**Next Steps**: qa-fix the two medium issues (bounded prune-storage semantics + retention shape guard, with specs), re-run tests, re-QA.
