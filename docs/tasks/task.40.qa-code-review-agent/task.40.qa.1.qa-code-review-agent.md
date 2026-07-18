# QA Report: Task 40 — Diff-level code-review agent in the Mastra QA loop

**Task**: [task.40.qa-code-review-agent.md](./task.40.qa-code-review-agent.md)
**Gate File**: [task.40.gate.1.qa-code-review-agent.yml](./task.40.gate.1.qa-code-review-agent.yml)
**QA Engineer**: QA Engineer (develop-task pipeline, Step 5)
**Review Date**: 2026-06-25
**Gate Status**: FAIL

---

## Executive Summary

The implementation is structurally excellent — it faithfully mirrors the `traceabilityMapperAgent` integration, the deterministic gates are byte-unchanged, the default advisory path is byte-equivalent to prior behaviour, and the test suite (typecheck/biome/unit/harness) is green. However, an adversarial review of the change diff (dogfooding the exact lens this task adds) surfaced **one HIGH-severity correctness bug**: under the opt-in `codeReviewBlocking` path, cached cycle-1 findings re-block on later cycles, so the opt-in blocking loop does not converge after a successful fix.

**Overall Assessment**: FAIL
**Deployment Recommendation**: BLOCKED (pending REL-1 fix)

---

## Testing Scope

### Review Methodology

Direct tools + an adversarial Explore code-review subagent over `git diff develop...HEAD` (the change is itself a code-review feature, so the diff was reviewed with the same lens it implements). Traceability matrix consumed from `.summaries/qa-traceability-matrix.md` (9 success criteria mapped).

### Testing Approach

- [x] Automated testing (unit + integration harness)
- [x] Code review (adversarial diff review)
- [x] NFR review
- [ ] Manual runtime testing (n/a — pipeline-internal change, covered by the full-spine harness)

---

## Implementation Verification

| Phase | Status | Test Result | Notes |
|-------|--------|-------------|-------|
| 1. Agent + output schema | PASS | Verified | `qaCodeReviewOutputSchema` + agent mirror `traceabilityMapperAgent`; registered additively. |
| 2. Opt-in policy + predicate | PASS | Verified | `codeReviewBlocking` + `resolveCodeReviewPolicy` (mirror `failOnLint`); `shouldRunCodeReview` standard-only. |
| 3. QA-loop wiring | CONCERNS | Partial | Wiring correct EXCEPT the cache-reuse interaction with opt-in blocking (REL-1). |
| 4. Test-system parity | PASS | Verified | 6th mock + CR1/CR2 scenarios + lite-skip; unit specs. (Missing: a multi-cycle blocking regression — added with the fix.) |
| 5. Validation | PASS | Verified | typecheck 0, biome clean, npm test pass, harness full-spine 8/8. |

**Overall Phase Completion**: 5/5 implemented; 1 phase (3) carries the REL-1 defect.

---

## Success Criteria Verification

Per the traceability matrix, all functional / determinism / code-quality / migration criteria map to implementing code + tests, with one exception:

| Criterion | Status | Notes |
|-----------|--------|-------|
| Advisory by default byte-equivalent | PASS | Proven by harness CR2. |
| Opt-in blocking routes high-confidence bug to qa-fix | CONCERNS | Routes correctly on cycle 1 (CR1) but **re-blocks stale findings on cycle 2+** (REL-1) → does not converge. |
| Deterministic gates byte-unchanged | PASS | Existing test/lint/static harness scenarios pass unchanged. |
| Cycles ≥2 reuse `codeReviewContext` | PASS (but is the root of REL-1) | Cache reuse is correct for cost, but the blocking append must not act on cached findings. |
| typecheck/biome/test/harness green | PASS | Confirmed on the committed branch. |

---

## Issues Found

### HIGH Severity Issues (1)

**Issue: Stale code-review findings re-block across qa-fix cycles**
- **Severity**: HIGH · **Confidence**: HIGH · **Category**: Functional / Reliability
- **Bug Report**: [task.40.bug.1.stale-code-review-reblock.md](./task.40.bug.1.stale-code-review-reblock.md)
- **Observation**: The cache-reuse condition copied from the document-anchored mapper is applied to a diff-anchored reviewer; under `codeReviewBlocking` the post-judge append re-appends cycle-1 findings on later cycles.
- **Impact**: opt-in blocking loop never converges after a successful fix (churns to cap / unfixable HALT). Default advisory path unaffected.
- **Recommendation**: block only on a code-review run that happened **this cycle** (fresh evidence).

### MEDIUM / LOW: none.

**Total Issues**: HIGH: 1, MEDIUM: 0, LOW: 0

---

## NFR Assessment

- **Security — PASS**: pure reasoning node (`tools:{}`), diff injected as content, no secrets, harness proves zero outbound calls.
- **Performance — PASS**: gated to standard mode, diff scoped + capped, agent cached.
- **Reliability — FAIL**: opt-in blocking loop non-convergence (REL-1). Failure paths in the code-review block are otherwise non-fatal.
- **Maintainability — PASS**: mirrors established patterns; pure helpers unit-tested; canonical-source pointer documented.

---

## Test Artifacts

### Test Commands Executed
```bash
tsc --noEmit                          # 0 errors
biome lint <changed files>            # clean
node --experimental-strip-types --test <code-review specs>   # 69/69 pass
npm run harness                       # full-spine 8/8 (CR1/CR2); 1 unrelated resume-run NFR3 timing flake (passes in isolation)
```

---

## Final Assessment

**Gate Status**: FAIL
**Rationale**: One HIGH-severity correctness bug breaks the opt-in blocking deliverable's convergence. The fix is small and well-understood.
**Quality Score**: 80/100

**Deployment Recommendation**: BLOCKED → fix REL-1, then re-review.
**Next Steps**: qa-fix applies the `codeReviewRanThisCycle` guard + a multi-cycle regression scenario; re-run qa-task.
