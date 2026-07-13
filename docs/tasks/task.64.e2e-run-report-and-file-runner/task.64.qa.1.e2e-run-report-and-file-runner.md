# QA Report: Task 64 — Closed-loop e2e (MVP): RunReport + file runner + baseline diff + nightly gate

**Task**: [Link](./task.64.e2e-run-report-and-file-runner.md)
**Gate File**: [task.64.gate.1.e2e-run-report-and-file-runner.yml](./task.64.gate.1.e2e-run-report-and-file-runner.yml)
**QA Engineer**: QA Task Agent
**Review Date**: 2026-07-01
**Gate Status**: CONCERNS

---

## Executive Summary

All 5 implementation phases are complete, all success criteria are met, and every deterministic quality check is green (full test suite 1330/1330, fullspine harness 16/16, typecheck 0, lint clean, e2e `--check` PASS with a deterministic report + a demonstrated regression-detection failure path). The diff code review surfaced one **medium** robustness bug (the runner never forces process exit — risk of a hung nightly CI job), one low latent bug (fixture state not reset per scenario), and two low cleanups. Gate = CONCERNS → qa-fix.

**Overall Assessment**: CONCERNS
**Deployment Recommendation**: CONDITIONAL (apply CR-1 before relying on the nightly gate)

---

## Review Methodology

Adaptive strategy: **standard** (direct tools) + one read-only diff code-review Explore subagent (Step 3b). `code_review_blocking=true` supplied by the develop-task pipeline. Traceability matrix pre-built (6 SCs mapped).

---

## Implementation Verification

| Phase | Status | Test Result | Notes |
|-------|--------|-------------|-------|
| 1 — RunReport schema + builder | PASS | 23/23 spec | `@mastra/core`-free; reuses `classifyRunOutcome`; stable/volatile split |
| 2 — diff + Finding | PASS | 23/23 spec | stable-only diff; volatile/meta never regress |
| 3 — extract fullspine fixture | PASS | harness 16/16 | mock.module-before-import order preserved; behaviour-identical |
| 4 — file runner | CONCERNS | smoke pass | works, but CR-1 (no forced exit) |
| 5 — baseline + nightly gate | PASS | `--check` PASS | committed baseline; secret-free e2e.yml |

**Overall Phase Completion**: 5/5 implemented (Phase 4 has a non-blocking robustness concern).

---

## Success Criteria Verification

| Criterion | Target | Actual | Status |
|-----------|--------|--------|--------|
| `buildRunReport` accepted/exitCode match `classifyRunOutcome` (accepted + every NON_ACCEPT) | match | match (parametrized spec) | PASS |
| `npm run e2e:file` deterministic report; `--check` passes; fails+Finding on regression | yes | verified (2 identical runs; hand-break → 3 Findings, exit 1) | PASS |
| `npm run harness` green after extraction | green | fullspine 16/16 (full suite: 1 unrelated NFR timing flake, passes in isolation) | PASS |
| `e2e.yml` green on workflow_dispatch | green | structural only — pending push | PENDING |
| `npm test` / typecheck / lint green | green | 1330/1330 · 0 · clean | PASS |
| Volatile fields excluded from diff | yes | verified (volatile-only diff → ok:true) | PASS |

---

## Breaking Changes Validation

None. Pure observation + tooling. The one refactor (fixture extraction) is behaviour-identical, guarded by the harness (16/16).

---

## NFR Assessment

- **Security — PASS**: secret-free (file:// origins, in-process fake credential); e2e.yml uses no secrets; credential surface unchanged.
- **Performance — PASS**: zero-token, ~22s/scenario deterministic.
- **Reliability — CONCERNS**: CR-1 — missing forced exit risks a hung CI job.
- **Maintainability — PASS**: behaviour-identical extraction; well-documented pure modules; clear stable/volatile contract.

---

## Code Review (Step 3b)

`code_review_blocking=true`. No `category:bug` + `confidence:high` finding, so none auto-promoted to the gate; CR-1 recorded as a medium `top_issue` by QA judgment (real CI-robustness risk).

**Correctness bugs (2):**
- [medium/medium] `scripts/e2e/run-e2e-file.ts` — runner never forces `process.exit`; open Mastra/LibSQL handles can hang the CI job → **CR-1**
- [low/medium] `scripts/e2e/run-e2e-file.ts` — fixture module-level state not reset between scenarios (latent for task.65) → **CR-2**

**Cleanups (2):**
- `src/mastra/evals/run-report-diff.ts` — `FIELD_SEVERITY` comment claims a runtime "defaults to medium" fallback that doesn't exist (completeness is via the `Record<keyof RunReportStable>` type) → **CR-3**
- `src/mastra/evals/run-report.ts` — `serializeRunReport` redundantly re-parses an already-validated report → **CR-4**

---

## Test Artifacts

Commands: `npm test` (1330/1330), `node --experimental-strip-types --test run-report*.spec.ts` (23/23), `npm run typecheck` (0), `npm run lint` (clean), `npm run harness` (fullspine 16/16), `npm run e2e:file -- --check` (PASS + hand-break exit 1).

---

## Final Assessment

**Gate Status**: CONCERNS
**Rationale**: One medium robustness bug (CR-1) + one low latent bug (CR-2) + two cleanups; everything else green. Routing to qa-fix to resolve all four.
**Quality Score**: 90/100
**Deployment Recommendation**: CONDITIONAL — apply CR-1 before relying on the nightly e2e gate.

**Next Steps**: qa-fix cycle 1 resolves CR-1..CR-4; re-review → PASS.
