# QA Report: Task 122 — Unattended job-intake trigger (cycle 2, re-review)

**Task**: [task.122.unattended-job-intake-trigger.md](./task.122.unattended-job-intake-trigger.md)
**Gate File**: [task.122.gate.2.unattended-job-intake-trigger.yml](./task.122.gate.2.unattended-job-intake-trigger.yml)
**QA Engineer**: QA Engineer
**Review Date**: 2026-07-17
**Gate Status**: PASS

---

## Re-Review Context

Cycle 1 gate was **FAIL** on CR-1 (HIGH) + CR-2 (MEDIUM). qa-fix cycle 1 (commit `e9cbba2`) addressed both. This re-review is scoped to the changed files (`run-status.ts`, `run-status.spec.ts`, `runs-route.ts`).

| Prior issue | Status | Verification |
|-------------|--------|--------------|
| CR-1 (HIGH) — GET /runs/:id read state via the `__state`-stripping projection → false accepted:true | **FIXED** | Handler now reads the raw snapshot via `getStorage().stores.workflows.getWorkflowRunById({ runId })`; `extractRunFields` reads `context.__state` first; CR-1 regression test asserts a `bail()`ed non-acceptance → `accepted:false`. Re-review confirmed. |
| CR-2 (MEDIUM) — `tokenUsage` always null | **FIXED** | `tokenUsage` read from the same `context.__state` (validated by `asTokenUsage`). |

---

## Executive Summary

The Phase-2 status-read defect is resolved and verified. GET /api/runs/:id now reads the pipeline's true terminal outcome from the raw persisted snapshot. Adversarial re-review found no new correctness bugs and confirmed the storage accessor resolves for both the LibSQL (local) and Postgres backends. Full suite green (1885 tests, 0 fail), typecheck + lint clean.

**Overall Assessment**: PASS
**Deployment Recommendation**: APPROVED

---

## Review Methodology

Re-review — direct tools + a scoped Step 3b diff code review (read-only Explore subagent) over the 3 changed files.

---

## Code Review (Step 3b, cycle 2)

Empty findings. Reviewer verdict: *"GET /api/runs/:id reads the raw storage-domain snapshot and sources terminalReason/tokenUsage from context.__state; CR-1 RESOLVED and CR-2 RESOLVED; no new correctness bugs found."* Verified the storage-domain `getWorkflowRunById({ runId })` filters by `run_id` when `workflowName` is omitted (workflow-agnostic), JSON-string snapshot parse is guarded, and storage-unavailable / not-found both map to 404.

---

## Success Criteria Verification

| Criterion | Status |
|-----------|--------|
| POST /runs returns run id, background exec | PASS |
| GET /runs/:id returns correct status + terminalReason | PASS (fixed) |
| Optional queue consumer inert-default + wired | PASS |
| Auth-gated; typecheck/lint/test green | PASS (1885 tests, 0 fail) |
| No parallel state store | PASS |
| Docs + .env.example | PASS |

---

## NFR Assessment

- **Security — PASS**, **Performance — PASS**, **Reliability — PASS** (status contract now correct), **Maintainability — PASS**.

---

## Test Artifacts

- `run-status.spec.ts` now 14 tests (real snapshot fixtures + CR-1 regression + defensive fallback); job-intake specs 25 tests total; full suite 1885/1885 (0 fail); typecheck clean; biome lint clean.

---

## Final Assessment

**Gate Status**: PASS
**Quality Score**: 100/100
**Deployment Recommendation**: APPROVED — proceed to finalise.
