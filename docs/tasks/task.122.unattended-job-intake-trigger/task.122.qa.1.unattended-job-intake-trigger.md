# QA Report: Task 122 — Unattended job-intake trigger

**Task**: [task.122.unattended-job-intake-trigger.md](./task.122.unattended-job-intake-trigger.md)
**Gate File**: [task.122.gate.1.unattended-job-intake-trigger.yml](./task.122.gate.1.unattended-job-intake-trigger.yml)
**QA Engineer**: QA Engineer
**Review Date**: 2026-07-17
**Gate Status**: FAIL

---

## Executive Summary

The implementation is well-structured, well-tested (23 co-located tests, full suite green, typecheck+lint clean) and correctly auth-gated. However, the **diff code review (Step 3b) found a high-confidence correctness bug** in the Phase-2 status read: `GET /api/runs/:id` reads run state through Mastra's workflow-level `getWorkflowRunById`, which **strips the `__state`** where the pipeline's `terminalReason`/`tokenUsage` actually live. As a result, a `bail()`ed non-acceptance would extract `terminalReason=null` and be reported as `accepted:true` — the exact false-success the endpoint exists to prevent. With `code_review_blocking=true`, this gates.

**Overall Assessment**: FAIL
**Deployment Recommendation**: BLOCKED (until CR-1 fixed)

---

## Review Methodology

Adaptive strategy: direct tools + mandatory Step 3b diff code review (single read-only Explore subagent). Standard mode.

---

## Implementation Verification

| Phase | Status | Test Result | Notes |
|-------|--------|-------------|-------|
| Phase 1: Async submission (`POST /api/runs`) | PASS | Verified | `submitRun` returns runId, detached start; 4 tests |
| Phase 2: Status lookup (`GET /api/runs/:id`) | CONCERNS | Partial | Logic correct but reads state from the wrong Mastra projection — CR-1 |
| Phase 3: Optional queue consumer | PASS | Verified | Inert-default seam, DI wiring; 8 tests |
| Phase 4: Contract + docs | PASS | Verified | Runbook, deployment-contract §3b, .env.example |

**Overall**: 3/4 phases clean; Phase 2 has a correctness defect.

---

## Success Criteria Verification

| Criterion | Status | Notes |
|-----------|--------|-------|
| POST /runs returns run id, background exec | PASS | `submit-run.spec.ts` |
| GET /runs/:id returns correct status + terminalReason | **FAIL** | terminalReason/tokenUsage read from stripped projection (CR-1/CR-2) |
| Optional queue consumer inert-default + wired | PASS | `queue-consumer.spec.ts` |
| Auth-gated; typecheck/lint/test green | PASS | inherits task.119 auth; 1882 tests, 0 fail |
| No parallel state store | PASS | reuses Mastra run state |
| Docs + .env.example | PASS | |

---

## Code Review (Step 3b)

**Correctness bugs (2):**
- [high/high] `src/mastra/pipeline/job-intake/run-status.ts:110` — `extractRunFields` scans `result`/`payload`/`initialState`/`state`, but `getWorkflowRunById` strips the workflow `__state` where `terminalReason` lives → a `bail()`ed non-acceptance extracts `terminalReason=null` → `classifyRunOutcome('success', undefined)` reports `accepted:true`. **Promoted to gate top_issues (CR-1) — code_review_blocking.** Verified against Mastra source (`chunk-OE4IEL7C.js`: `getWorkflowRunById` destructures out `__state`; `chunk-PIFDJ2RZ.js` storage-level `getWorkflowRunById` returns the raw `snapshot` with `context.__state` intact).
- [medium/high] `src/mastra/pipeline/job-intake/run-status.ts:126` — `tokenUsage` likewise never present in the scanned containers of a real result → always `null`. **Promoted to gate top_issues (CR-2).**

**Cleanups (0).**

Fix direction: read the raw snapshot via `mastra.getStorage()?.stores?.workflows?.getWorkflowRunById({ runId })` and source `status` from `snapshot.status`, `terminalReason`/`tokenUsage` from `snapshot.context.__state`. Update spec fixtures to the real snapshot shape.

---

## NFR Assessment

- **Security — PASS**: routes inherit task.119 auth (fail-closed); no secret logging; zod-validated bodies.
- **Performance — PASS**: non-blocking submission; single storage read for status.
- **Reliability — CONCERNS**: detached-run error handling is correct, but the status contract mis-reports non-accepted runs (CR-1) until fixed.
- **Maintainability — PASS**: pure strip-types helpers, thin route, 23 tests, thorough docs.

---

## Test Artifacts

- New tests: `submit-run.spec.ts` (4), `run-status.spec.ts` (11), `queue-consumer.spec.ts` (8) — all pass.
- Full suite: 1882 tests, 0 fail. `typecheck` clean; `biome lint` clean on new files.
- Caveat: `run-status.spec.ts` fixtures used synthetic `{ state }`/`{ result: { state } }` shapes that `getWorkflowRunById` does not actually produce — masking CR-1. Fixtures must match the real snapshot shape.

---

## Final Assessment

**Gate Status**: FAIL
**Rationale**: One high-confidence correctness bug (CR-1) in the status-read path, promoted to the gate under `code_review_blocking=true`.
**Quality Score**: 70/100
**Deployment Recommendation**: BLOCKED — fix CR-1/CR-2, then re-review.

**Next Steps**: qa-fix cycle 1 — read raw snapshot `context.__state` for terminalReason/tokenUsage; correct the spec fixtures; re-run QA.
