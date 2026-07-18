# QA Report: Task 124 — Correlated run observability

**Task**: [task.124.correlated-run-observability.md](./task.124.correlated-run-observability.md)
**Gate File**: [task.124.gate.1.correlated-run-observability.yml](./task.124.gate.1.correlated-run-observability.yml)
**QA Engineer**: QA Engineer (develop-task pipeline, Step 5, cycle 1)
**Review Date**: 2026-07-17
**Gate Status**: FAIL

---

## Executive Summary

Phases 1–2 (config-driven log format + runId run-boundary child logger) and Phase 4 (docs) are correct and verified. **Phase 3 (trace-query path) is non-functional against the real observability store** due to two high-confidence bugs found by adversarial diff review + a CLI smoke test. A medium boot-crash risk on an invalid `LOG_LEVEL` was also found. Gate = FAIL; fixes are small and localized.

**Overall Assessment**: FAIL · **Deployment Recommendation**: BLOCKED

---

## Review Methodology

Direct tools (typecheck / lint / co-located specs / runtime CLI smoke) + one read-only Explore code-review subagent (Step 3b, `code_review_blocking=true`) which verified findings against the installed `@mastra/duckdb` / `@mastra/core` sources. Standard mode; cohesive low-risk change.

---

## Implementation Verification

| Phase | Status | Notes |
|-------|--------|-------|
| Phase 1: runId log correlation | PASS | `bindRunLogger` wired at factory `onFinish`/`onError`; runtime smoke showed `"runId":"run-42"` on the JSON boundary line. |
| Phase 2: JSON log format | PASS | `resolveLoggerOptions` in `index.ts`; pretty (unset) vs single-line JSON (`LOG_FORMAT=json`) verified. |
| Phase 3: trace-query path | **FAIL** | CLI runs but the query never returns traces — see BUG-1/BUG-2. |
| Phase 4: docs | PASS | runbook + contract §6a + `.env.example` + CHANGELOG present and accurate. |

---

## Testing Validation

- `tsc --noEmit`: clean. `biome lint` (changed files): 0 errors. New specs: 22/22 pass. Full suite (pre-commit, same code): 1905/1907 pass, 0 fail.
- **Runtime smoke (integration)**: `npm run trace-by-run -- <runId> --json` returns a graceful summary but with `note: "trace query failed: … perPage … Too small: expected number to be >=1"` — the query never succeeds (BUG-2). Logging smoke (pretty vs JSON+runId) passed.

---

## Issues Found

### HIGH (2)
- **TASK-124-BUG-1** — `trace-query.ts:59` reads `res.traces`; Mastra `listTraces` returns root spans under `spans`. Query always yields 0 traces for a real run.
- **TASK-124-BUG-2** — `trace-query.ts:58` `perPage: false` rejected/coerced-to-0 by the store schema. Query fails even with BUG-1 fixed.

### MEDIUM (2)
- **TASK-124-BUG-3** — `index.ts:131` invalid non-empty `LOG_LEVEL` crashes boot (pino `unknown level`); comment wrongly claims graceful degrade.
- **TASK-124-BUG-4** — `trace-query.spec.ts` fake returns `{ traces }`, mirroring the wrong contract → false confidence (masked BUG-1).

**Total**: HIGH 2, MEDIUM 2, LOW 0.

---

## Code Review (Step 3b)

**Correctness bugs (3 unique + 1 test-quality):** BUG-1/2/3 above (BUG-1/2 high-confidence → promoted to gate `top_issues` under `code_review_blocking=true`; BUG-3 medium, included by QA judgment as a boot-crash risk). BUG-4 is a test-quality finding.

**Cleanups (1):** `index.ts:126-132` — the PinoLogger-construction IIFE can be simplified once `level` is validated.

**Verified correct (no action):** `resolveLogFormat`/`resolveLogLevel`/`resolveLoggerOptions`, `bindRunLogger` (child stamping + null/childless no-ops), CLI `--json`/runId arg parsing, `storage.close?.()` cleanup, callback wiring (`result.logger`/`result.runId`), and the `anyHasRunId ? filter : all` narrowing.

---

## NFR Assessment

- **Security — PASS**: only `runId` bound; redaction caveat documented.
- **Performance — PASS**: boot-time boolean; no hot-path change.
- **Reliability — CONCERNS**: BUG-3 boot-crash on bad `LOG_LEVEL`.
- **Maintainability — PASS**: pure seams, well-documented (BUG-4 aside).

---

## Final Assessment

**Gate Status**: FAIL · **Quality Score**: 60/100 · **Deployment**: BLOCKED

**Next Steps**: qa-fix — (1) `res.spans` + positive `perPage` in `trace-query.ts`, (2) validate `LOG_LEVEL` in `logging.ts` + simplify `index.ts`, (3) fix the spec fake to `{ spans }`. Re-run qa-task (cycle 2) + re-smoke the CLI against the real store.

---

## Bug Resolution Summary (cycle 1 → cycle 2)

**Final Gate**: PASS · **Quality Score**: 92/100 · **Deployment**: APPROVED · **Iterations**: 1

| Bug | Fix | Verification |
|-----|-----|--------------|
| BUG-1 (HIGH, `res.traces`→`spans`) | Reader returns `{ spans }`; code reads `res.spans ?? []` | ✅ Matches `@mastra/duckdb` `{ pagination, spans }` (re-review verified) |
| BUG-2 (HIGH, `perPage: false`) | `perPage: 100` (schema max) | ✅ `paginationArgsSchema = z.coerce.number().int().min(1).max(100)`; CLI re-smoke returns clean summary |
| BUG-3 (MEDIUM, LOG_LEVEL boot crash) | `resolveLogLevel` validates set → `info` fallback (+2 tests) | ✅ Invalid level can no longer reach pino |
| BUG-4 (MEDIUM, spec false confidence) | Fake returns `{ spans }` | ✅ Now pins the real contract; catches BUG-1 regressions |

**Cycle-2 verification**: typecheck clean · biome lint clean · 24 co-located unit tests pass · full suite **1907/1909** (0 fail, 2 pre-existing skips) · **CLI integration re-smoke against the real DuckDB store returns `no traces found` (clean) instead of a schema error** → Phase 3 proven functional · adversarial re-review (verified against installed `@mastra` sources) verdict: clean, no new bugs.

**Residual (non-blocking, documented follow-up)**: broad `runId` stamping on every `mastra.getLogger()` call site (contract §6a). The run boundary carries `runId` today; the `bindRunLogger` seam is reusable for opt-in.
