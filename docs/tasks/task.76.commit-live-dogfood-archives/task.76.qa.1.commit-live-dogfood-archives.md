# QA Report: Task 76 - Commit live-dogfood archived RunReports + bring CI onto the cycle path

**Task**: [Link to task document](./task.76.commit-live-dogfood-archives.md)
**Gate File**: [task.76.gate.1.commit-live-dogfood-archives.yml](./task.76.gate.1.commit-live-dogfood-archives.yml)
**QA Engineer**: QA Engineer (qa-task, develop-task pipeline)
**Review Date**: 2026-07-04
**Gate Status**: FAIL

---

## Executive Summary

The task correctly switches CI onto `dogfood:cycle`/`dogfood:cycle:story` and adds a well-guarded archive-commit step mirroring `e2e.yml`. However, the diff code review surfaced a high-confidence **gate inversion**: the regression-condition rework makes the run step `continue-on-error` and only re-raises exit `2`/`3`, so a structural regression (exit `1`) now passes the job **green**. This defeats the invariant+budget gate the workflow exists to enforce and must be fixed before the change is trustworthy.

**Overall Assessment**: FAIL
**Deployment Recommendation**: BLOCKED (until CR-1 fixed)

---

## Testing Scope

### Prerequisites Verified
- [x] Task document exists and complete
- [x] All implementation phases completed
- [x] Tests passing (N/A — workflow-only, no unit tests)
- [x] Breaking changes documented (none)
- [x] Code on feature branch with open PR (#346)

### Testing Approach
- [x] Automated verification (YAML parse, registry sync, changed-file audit)
- [x] Code Review (Step 3b — adversarial diff review via Explore subagent)
- [ ] Manual/live workflow_dispatch (deferred to post-merge per Testing Strategy)

### Review Methodology
Adaptive strategy override: **direct tools** — small, low-risk, workflow-only change (2 code files). Step 3b diff code review ran as one read-only Explore subagent. Traceability matrix generated (8 criteria mapped).

---

## Implementation Verification

| Phase | Status | Test Result | Notes |
|-------|--------|-------------|-------|
| Phase 1: Switch CI run commands | PASS | Verified | Both jobs → dogfood:cycle / dogfood:cycle:story; ids unchanged |
| Phase 2: Guarded commit step + regression tightening | CONCERNS | Verified w/ defect | Commit step, permissions, exit-code capture correct; **but regression (exit 1) no longer fails the job (CR-1)** |
| Phase 3: Docs | PASS | Verified | Runbook Quick Reference / After-the-run / CI-variant updated |

**Overall Phase Completion**: 3/3 implemented; Phase 2 carries a blocking correctness defect.

---

## Success Criteria Verification

| Criterion | Status | Notes |
|-----------|--------|-------|
| Both jobs invoke dogfood:cycle/:story | PASS | Verified in diff |
| One commit with archive file + trend row (CI run) | PENDING | Deferred to live workflow_dispatch |
| No empty commit on no-change run | PASS (logic) | `git diff --cached --quiet` guard verified statically |
| live-report full analytics for CI run | PENDING | Deferred to live dispatch |
| Workflow YAML valid | PASS | yaml.safe_load OK; 10 steps/job |
| No application TypeScript changed | PASS | Only e2e-live.yml + runbook (+ task docs) |
| Runbook updated | PASS | Verified |
| No consumer code changes | PASS | Additive to CI only |

---

## Breaking Changes Validation
N/A — the task is API/schema-stable. No breaking changes to validate.

---

## Issues Found

### HIGH Severity Issues (1)

**Issue: Gate inversion — structural regression no longer fails CI (CR-1)**
- **Severity**: HIGH
- **Category**: Functional (CI gate correctness)
- **Observation**: The run step is now `continue-on-error: true` and the "Fail the job on a real (non-regression) usage/precondition error" step is gated on `exit_code != '0' && != '1'`. Exit `1` (a real structural/budget regression) therefore only prints a `::warning::` via the regression-hint step and the job goes **green**. Before this change, the raw runner had no `continue-on-error`, so exit 1 failed the job **red**.
- **Impact**: A nightly/manual live run that regresses would silently pass. The workflow header explicitly calls this "a genuine gate" on invariants + budget; the change defeats it. The task's stated intent (Risk §Medium #3) was only to fix the misleading "regression detected" *message* for exit 2/3 — never to make regressions non-fatal.
- **Recommendation**: Fail the job on exit `1` as well — broaden the fail step to any `exit_code != '0'` (keeping the regression-hint step informational, and the `always()` commit step running first so the regression run is still archived). Distinguish the error message by code.
- **Priority**: P1

### MEDIUM Severity Issues (0 blocking)
None gated. See Code Review CR-2 (advisory).

### LOW Severity Issues (0 blocking)
None gated. See Code Review CR-3 (advisory).

**Total Issues**: HIGH: 1, MEDIUM: 0 (1 advisory), LOW: 0 (1 advisory)

---

## NFR Assessment

### Performance — PASS
Durability/observability change; no runtime performance surface.

### Reliability — CONCERNS
CR-1 (gate inversion) is the primary defect (gated FAIL). CR-2 (advisory, low-confidence): both parallel jobs append to `docs/testing/live-trend.jsonl`; a rebase append-conflict triggers `git rebase --abort; break`, dropping that job's archive commit (warning only). This is the task's own **Medium Risk #1**, accepted with `needs:` serialization deferred — advisory here, worth confirming during first live dispatch.

### Security — PASS
The new commit step uses the job `GITHUB_TOKEN` via narrowly-scoped `permissions: contents: write`; no secret is echoed. Teardown token handling unchanged (`set +x`, authed URL never traced).

### Maintainability — CONCERNS
CR-3 (cleanup, low): the guarded force-add/commit/fetch-rebase-push block is duplicated verbatim across both jobs (and mirrors `e2e.yml`). Advisory — extract to a composite action / reusable workflow as a future follow-up.

---

## Code Review

From Step 3b (adversarial diff review, `code_review_blocking=true`). CR-1 promoted to gate `top_issues` (high-confidence bug).

**Correctness bugs (2):**
- [high/high] `.github/workflows/e2e-live.yml:65` (CR-1) — structural regression (exit 1) no longer fails the job; continue-on-error + fail-step gated on `!= '0' && != '1'` lets exit 1 go green → **gate top_issue**.
- [medium/low] `.github/workflows/e2e-live.yml:99` (CR-2) — parallel jobs append to `live-trend.jsonl`; rebase append-conflict aborts and drops the archive commit. Advisory (task's accepted Medium Risk #1).

**Cleanups (1):**
- `.github/workflows/e2e-live.yml:84` (CR-3) — commit-and-push block duplicated across both jobs; extract to a composite action / reusable workflow. Advisory.

---

## Regression Testing
No application code changed; no runtime regression surface. `sync-registry --check` green (registries in sync). CI YAML validated.

---

## Test Artifacts

### Files Reviewed
- `.github/workflows/e2e-live.yml` (both jobs)
- `.github/workflows/e2e.yml` (commit-pattern sibling, reference)
- `scripts/e2e/dogfood-cycle-core.ts` (exit-code contract)
- `docs/runbooks/live-e2e-dogfood-run.md`

### Test Commands Executed
```bash
python3 -c "import yaml; yaml.safe_load(open('.github/workflows/e2e-live.yml'))"
npm run sync-registry -- --check
git diff --name-only origin/develop...HEAD
```

### Coverage Report
N/A — workflow-only change.

---

## Recommendations

### Immediate Actions (Blocking)
1. **CR-1**: Fail the CI job on a structural regression (exit 1), not only on 2/3, preserving the informational regression-hint and the `always()` archive commit.

### Short-term Actions (Non-Blocking)
1. **CR-2**: Serialize the two jobs or replay the trend-row append after rebase (task Medium Risk #1).
2. **CR-3**: Extract the duplicated commit-and-push block to a composite action / reusable workflow.

---

## Final Assessment

**Gate Status**: FAIL
**Rationale**: One high-confidence correctness bug (CR-1) that inverts the workflow's core gate — a structural regression currently passes CI green.
**Quality Score**: 70/100

**Deployment Recommendation**: BLOCKED
**Conditions**: Fix CR-1 (regression must fail CI red).

---

**QA Report**: co-located at `task.76.qa.1.commit-live-dogfood-archives.md`
**Gate File**: co-located at `task.76.gate.1.commit-live-dogfood-archives.yml`
**Next Steps**: qa-fix cycle 1 — apply the CR-1 fix, re-review.
