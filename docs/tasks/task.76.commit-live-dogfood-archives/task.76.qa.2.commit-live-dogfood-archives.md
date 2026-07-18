# QA Report: Task 76 - Commit live-dogfood archived RunReports + bring CI onto the cycle path (Re-Review)

**Task**: [Link to task document](./task.76.commit-live-dogfood-archives.md)
**Gate File**: [task.76.gate.2.commit-live-dogfood-archives.yml](./task.76.gate.2.commit-live-dogfood-archives.yml)
**QA Engineer**: QA Engineer (qa-task re-review, develop-task pipeline)
**Review Date**: 2026-07-04
**Gate Status**: PASS

---

## Re-Review Context

Cycle 2 re-review after qa-fix cycle 1 addressed the cycle-1 blocking finding. Scoped to the fix commit `a82c9d3`.

| Prev Issue | Severity | Current Status |
|------------|----------|----------------|
| CR-1 — gate inversion (structural regression exit 1 passed CI green) | HIGH | ✅ FIXED — both jobs reordered; unified fail step on `exit_code != '0'` turns the job red on exit 1/2/3 |
| CR-2 — concurrent-push trend-row race dropping an archive commit | MEDIUM (low-conf) | ADVISORY / DEFERRED — task's own accepted Medium Risk #1 (retry-loop mitigation; `needs:` serialization deferred) |
| CR-3 — commit block duplicated across both jobs | LOW (cleanup) | ADVISORY / FUTURE — extract to composite action |

---

## Executive Summary

The CR-1 gate inversion is fixed: both `e2e-live.yml` jobs now run → `always()` archive commit → informational regression-hint → a unified "Fail the job on any cycle failure" step gated on `exit_code != '0'`, so a structural regression (exit 1) turns the job **red** again — restoring the invariant+budget gate — while the archive + trend row still commit first. No new issues were introduced by the reorder. The only remaining findings are the task's own explicitly-accepted/deferred items.

**Overall Assessment**: PASS
**Deployment Recommendation**: APPROVED

---

## Verification of the Fix

**Exit-code behavior (both jobs):**

| Cycle exit | Commit step (always) | Regression hint (==1) | Fail step (!=0) | Job result |
|------------|----------------------|------------------------|-----------------|------------|
| 0 (ok) | runs (guarded no-op if nothing new) | skipped | skipped | ✅ green |
| 1 (regression) | runs — archive committed | prints ::warning:: + findings hint | fires → exit 1 | 🔴 red (correct — was green pre-fix) |
| 2 (usage) | runs (likely no-op) | skipped | fires → exit 1 | 🔴 red |
| 3 (precondition) | runs (likely no-op) | skipped | fires → exit 1 | 🔴 red |

- The `always()` commit runs **before** the fail step, so a regression run's archive + trend row are committed before the job is failed red.
- The fail step is also gated on `RUN_E2E_LIVE == 'true'`, so a skipped run (var unset → run step skipped, `exit_code` empty) does not spuriously fail.
- `Upload` and `Teardown` (both `always()`) still run after the fail step, so artifacts/teardown are unaffected by the red result.

**Methodology**: Re-review — direct tools, focused scope. YAML parse (yaml.safe_load) + step-ordering + exit-code-semantics review of commit `a82c9d3`.

---

## NFR Assessment

### Performance — PASS
No runtime performance surface.

### Reliability — PASS
CR-1 fixed; the invariant+budget gate is restored. CR-2 (concurrent-push race) remains but is the task's own **accepted** Medium Risk #1 (mitigation: fetch+rebase retry; `needs:` serialization deferred) and was low-confidence — advisory, non-blocking.

### Security — PASS
Commit step uses the narrowly-scoped job `GITHUB_TOKEN`; no secret echoed. Teardown token handling unchanged.

### Maintainability — PASS
CR-3 (duplicated commit block across both jobs) is a low advisory cleanup — future follow-up (composite action / reusable workflow). Not blocking.

---

## Code Review (re-review)
The cycle-2 change is a targeted reorder + condition broadening directly addressing CR-1. Reviewed inline: no new correctness bugs; the empty-`exit_code` edge case is handled by the `RUN_E2E_LIVE` guard on the fail step. Advisory CR-2/CR-3 unchanged (deferred).

---

## Final Assessment

**Gate Status**: PASS
**Rationale**: The sole blocking issue (CR-1) is fixed and verified; remaining findings are task-accepted/deferred advisories.
**Quality Score**: 95/100

**Deployment Recommendation**: APPROVED
**Conditions**: None. (Live `workflow_dispatch` end-to-end confirmation remains a documented post-merge manual step per the Testing Strategy.)

---

**QA Report**: co-located at `task.76.qa.2.commit-live-dogfood-archives.md`
**Gate File**: co-located at `task.76.gate.2.commit-live-dogfood-archives.yml`
**Next Steps**: Proceed to finalise.
