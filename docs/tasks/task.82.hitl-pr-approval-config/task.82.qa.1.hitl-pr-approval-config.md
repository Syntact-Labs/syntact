# QA Report: Task 82 — Easy-to-configure HITL for PRs (reuse pre-finalise gate)

**Task**: [task.82.hitl-pr-approval-config.md](./task.82.hitl-pr-approval-config.md)
**Gate File**: [task.82.gate.1.hitl-pr-approval-config.yml](./task.82.gate.1.hitl-pr-approval-config.yml)
**QA Engineer**: QA Engineer
**Review Date**: 2026-07-05 (cycle 1) · 2026-07-05 (cycle 2 re-review)
**Gate Status**: PASS (cycle 2 — CR-1 fixed; was CONCERNS in cycle 1)

---

## Bug Resolution Summary (Cycle 2 Re-Review)

- **CR-1** (MEDIUM) — **CLOSED**. Fixed in `scripts/e2e/dogfood-cycle.ts` (commit `7ecef90`): `archiveAndAnalyse` is now skipped when `runnerCode === CYCLE_EXIT.suspended`, so a paused run no longer processes a stale/absent report. Dry-run path unchanged.
- **Re-verification**: `npm run typecheck` ✅ (0 errors), `npm run lint` ✅ (0 errors), `npm test` ✅ (1486/1486). Delta code review (the one-file guard) found no new issues.
- **Gate**: CONCERNS → **PASS**; quality score 90 → **100**; Reliability NFR CONCERNS → PASS; deployment readiness → APPROVED.

---

## Executive Summary

Task 82 is tightly-scoped, additive HITL plumbing over the existing (unchanged) approval-gate subsystem. Every success criterion that can be verified statically is met — typecheck, lint, and the full 1486-test suite are green, the new resolver has a dedicated 13-case spec, and the dogfood-cycle spec was extended for the new flags and exit-4 severity. The diff code review found **one real defect** in the new suspended path (CR-1): a paused (exit 4) dogfood run reprocesses a stale/absent report because `archiveAndAnalyse` is called unconditionally after the runner returns without emitting one.

**Overall Assessment**: CONCERNS
**Deployment Recommendation**: CONDITIONAL (fix CR-1)

---

## Testing Scope

### Prerequisites Verified
- [x] Task document exists and complete
- [x] All 4 implementation phases completed
- [x] Tests passing (1486/1486)
- [x] Breaking changes documented (none — additive, opt-in)
- [x] Code on feature branch with open PR (#349)

### Testing Approach
- [x] Automated Testing (unit — full suite)
- [x] Code Review (adversarial diff, Step 3b)
- [x] Regression Testing (autonomous-parity reasoning + mapCycleExits spec)

### Review Methodology
Direct tools (standard mode; low-risk single-domain plumbing) + one read-only Explore code-review subagent (Step 3b, `code_review_blocking=true`). Traceability matrix pre-built (8 SCs mapped).

---

## Implementation Verification

| Phase | Status | Test Result | Notes |
|-------|--------|-------------|-------|
| Phase 1: Shared resolver + pipeline.ts wiring | PASS | Verified | `resolveApprovalGates` + 13-case spec; pipeline.ts derives gates through it |
| Phase 2: Drive pre-finalise / on-halt (interactive) | PASS | Verified (typecheck) | readline loop routes by gate; clarification path preserved |
| Phase 3: Dogfood cycle gates + keep-open teardown | CONCERNS | Verified w/ CR-1 | flags + env forwarding + suspended handling + conditional teardown; CR-1 in the archive path |
| Phase 4: Docs | PASS | Verified | runbook knobs, exit 4, pause-and-leave-open narrative |

**Overall Phase Completion**: 4/4 implemented (Phase 3 carries CR-1).

---

## Success Criteria Verification

| Criterion | Target | Actual | Status |
|-----------|--------|--------|--------|
| resolveApprovalGates parses/validates; unknown throws | Yes | 13-case spec green | PASS |
| Interactive approve AND deny path | Manual live | Code path implemented + typechecks | DEFERRED (manual real-token) |
| dogfood `--keep-branches` leaves PR OPEN | Manual live | Code path implemented + typechecks | DEFERRED (manual real-token) |
| Autonomous default unchanged | Byte-identical | Resolver []-baseline + mapCycleExits parity spec | PASS |
| typecheck / lint / test green | All green | 0 / 0 / 1486-pass | PASS |
| Resolver dedicated spec; dogfood spec extended | Yes | Both present | PASS |
| Runbook documents knobs + semantics | Yes | Done | PASS |
| Teardown contradiction resolved | Yes | Done | PASS |

---

## Breaking Changes Validation

None. All new config is opt-in; unset ⇒ `[]` ⇒ fully autonomous (byte-identical). The additive `CYCLE_EXIT.suspended = 4` does not change existing 0/1/2/3 semantics. **Assessment: PASS.**

---

## Issues Found

### MEDIUM Severity Issues (1)

**Issue: Suspended run reprocesses a stale/absent cycle report (CR-1)**
- **Severity**: MEDIUM (promoted from the code review's low — it degrades the headline suspended/keep-open feature's observability in the dogfood cycle, whose console/trend output is its product)
- **Category**: Correctness / Reliability
- **Observation**: `run-e2e-live.ts` returns at line 358 on `result.status === 'suspended'` *before* the `writeFileSync(reportPath, …)` at 383, so a suspended run emits no `.e2e/live.<scenario>.report.json`. `dogfood-cycle.ts` then calls `archiveAndAnalyse(kind, args)` unconditionally after `spawnLiveRunner`, which either warns "the runner crashed before emitting one" (inaccurate — it suspended) or archives + trend-appends a **stale prior-run report** as if it belonged to this run.
- **Impact**: Misleading cycle output on a gated run; potential stale-report re-processing (idempotency by runId limits data corruption, but the reported archive/analytics lines don't belong to the suspended run).
- **Recommendation**: Skip `archiveAndAnalyse` when `runnerCode === CYCLE_EXIT.suspended`.
- **Priority**: P2

**Total Issues**: HIGH: 0, MEDIUM: 1, LOW: 0

---

## NFR Assessment

### Performance — PASS
Pure plumbing; no hot path touched. `resolveApprovalGates` is O(n) over a ≤4-element gate list.

### Reliability — CONCERNS
CR-1: the suspended path reprocesses a stale/absent report in the cycle's observability step. Autonomous parity otherwise preserved (resolver `[]` baseline; `mapCycleExits` regression cases green).

### Security — PASS
No secret handling changed; gate payload carries context only (NFR8, unchanged). Gate names validated against `approvalGateEnum`; an unknown name throws (fail-loud, no silent misconfig). No new auth/crypto surface.

### Maintainability — PASS
Single shared resolver (no divergent parsing); explicit, documented `EXIT_SEVERITY`; dedicated + extended specs. The `.ts` import extension on the new resolver matches the established strip-types runtime-import convention (226 existing sites).

---

## Code Review

From Step 3b (adversarial diff review, `code_review_blocking=true`).

**Correctness bugs (1):**
- [medium/medium] `scripts/e2e/dogfood-cycle.ts:~204` — suspended (exit 4) run calls `archiveAndAnalyse` although the runner wrote no report → misleading warning or stale-report reprocessing → guard on `runnerCode === CYCLE_EXIT.suspended`. **Promoted to gate `top_issues` (CR-1).**

**Cleanups (0):** none.

Verified against `approval-decision.ts`, `approval-gate-step.ts`, `pre-finalise-payload.ts`, `approval-gates.ts`. No issues found in: `resolveApprovalGates` precedence/dedup, the `pipeline.ts` `'batches' in payload` narrowing (clarification path byte-equivalent), the `run-e2e-live.ts` shadowed `state`/exitCode propagation, or the severity-aware `mapCycleExits` (suspended correctly ranks below regression).

---

## Regression Testing

- Full suite: 1486/1486 pass (0 fail) on HEAD `87a8e27`.
- `mapCycleExits` parity: existing precondition/usage/regression/ok cases still green; new suspended cases assert it ranks below regression.
- Autonomous default: resolver returns `[]` when env unset ⇒ runner passes `approvalGates: []` exactly as before; the suspended branch is unreachable without an active gate.

---

## Test Artifacts

### Test Commands Executed
```bash
npm run typecheck   # exit 0, 0 errors
npm run lint        # exit 0, 0 errors
npm test            # 1486/1486 pass
```

### Coverage
Not measured (repo uses `node --test` without a coverage gate); new resolver has a dedicated 13-case spec and the dogfood-cycle core spec was extended (11 tests).

---

## Recommendations

### Immediate Actions (Blocking)
1. Fix CR-1 — guard `archiveAndAnalyse` behind `runnerCode !== CYCLE_EXIT.suspended` in `dogfood-cycle.ts`.

### Short-term Actions (Non-Blocking)
1. Manual real-token verification of the interactive approve/deny and dogfood `--keep-branches` PR-open paths (deferred `[~]` success criteria).

---

## Final Assessment

**Gate Status**: CONCERNS
**Rationale**: All statically-verifiable criteria met and the full suite is green, but the diff review found one real MEDIUM defect (CR-1) in the new suspended path.
**Quality Score**: 90/100

**Deployment Recommendation**: CONDITIONAL — fix CR-1 before merge.

---

**QA Report**: co-located at `task.82.qa.1.hitl-pr-approval-config.md`
**Gate File**: co-located at `task.82.gate.1.hitl-pr-approval-config.yml`
**Next Steps**: qa-fix CR-1 → re-review.
