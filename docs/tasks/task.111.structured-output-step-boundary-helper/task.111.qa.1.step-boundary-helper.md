# QA Report: Task 111 — Shared step-boundary helper for graceful `infra-error` terminals

**Task**: [task.111.structured-output-step-boundary-helper.md](./task.111.structured-output-step-boundary-helper.md)
**Gate File**: [task.111.gate.1.step-boundary-helper.yml](./task.111.gate.1.step-boundary-helper.yml)
**QA Engineer**: QA Engineer
**Review Date**: 2026-07-12
**Gate Status**: PASS

---

## Executive Summary

task.111 extracts the inline qa-loop-body/review-story catch-and-set pattern into a single shared `withStepInfraBoundary` helper and wires it at every pre-qa-loop model-calling seam, so an exhausted empty- or transport-structured-output miss degrades to the inconclusive `infra-error` terminal rather than an uncaught throw (`terminalReason=null`). All six success criteria are satisfied (SC4 is a documented descope decision, not a gap). The full gate suite is green, the adversarial diff code review returned zero findings, and the change strictly improves pipeline reliability.

**Overall Assessment**: PASS
**Deployment Recommendation**: APPROVED

---

## Testing Scope

### Prerequisites Verified
- [x] Task document exists and complete
- [x] All implementation phases (SC1–SC6) completed
- [x] Tests passing
- [x] Breaking changes documented (none — intentional SC2 widening covered by new tests)
- [x] Code on feature branch `feature/task.111.structured-output-step-boundary-helper` with open PR #418

### Testing Approach
- [x] Automated Testing (unit + harness)
- [x] Regression Testing (full suite)
- [x] Code Review (adversarial diff)

### Review Methodology
Direct tools + Step 3b diff code review (standard mode; `code_review_blocking=true`). A single read-only Explore subagent reviewed the whole branch diff vs `develop`.

---

## Implementation Verification

| Phase | Status | Test Result | Notes |
|-------|--------|-------------|-------|
| SC1 — shared helper + unit tests | PASS | Verified | `withStepInfraBoundary` (3 branches) + `computeBackoff` unit-tested in `require-agent-object.spec.ts` |
| SC2 — refactor + widen 2 boundaries | PASS | Verified | qa-loop-body + review-story onto shared helper; 2 new widening tests (H2 empty→infra, C transport→infra) |
| SC3 — wire 5 seams | PASS | Verified | finalise/create-pr/commit/resume-detector/develop-loop(×3); `finalise-step.harness` proves both pipelines |
| SC4 — tier fallback decision | PASS | Verified | Descoped with documented rationale (Google shares empty-object failure mode; not cheap) |
| SC5 — no regression | PASS | Verified | `npm test` 1732/1732, typecheck + biome clean |
| SC6 — fold task.110 cleanups | PASS | Verified | `computeBackoff` dedup + `emptyRetryBaseMs` JSDoc fix; slow-path harness documented |

**Overall Phase Completion**: 6/6

---

## Success Criteria Verification

| Criterion | Target | Actual | Status |
|-----------|--------|--------|--------|
| Shared helper maps both classes → infra-error, else rethrow | Yes | Yes (unit-tested) | PASS |
| Both boundaries refactored + widened + new tests | Yes | Yes | PASS |
| 5 seams degrade to infra-error, harness-proven both pipelines | Yes | Yes | PASS |
| SC4 implemented-if-cheap OR documented | Decide | Documented descope | PASS |
| No happy/fence/substantive/schema-invalid regression | 0 | 0 | PASS |
| Gates clean | 0 errors | 0 errors | PASS |

---

## Breaking Changes Validation

No external/API breaking changes. The one intentional behaviour change is SC2's boundary widening (each existing boundary now catches both exhaustion classes instead of one) — explicitly covered by the two new widening tests (qa-loop-body↔empty, review-story↔transport). N/A for migration.

---

## Issues Found

**Total Issues**: HIGH: 0, MEDIUM: 0, LOW: 0. No bug reports created.

---

## NFR Assessment

### Performance — PASS
The boundary is a thin `try/catch` around the existing model call — zero added cost on the happy path. `computeBackoff` de-duplicates two byte-identical inline formulae (no schedule change). No new model calls on the success path.

### Reliability — PASS
This is the task's core value: it closes the `terminalReason=null` crash class at 7 seams (2 refactored + 5 newly wired), degrading every exhausted provider blip to a re-runnable `infra-error` inconclusive terminal. The rethrow-everything-else invariant is preserved and proven by the schema-invalid/substantive unit + harness cases.

### Security — PASS
No secrets, credentials, or auth surface touched. Degrade messages carry only the classifier kind + the underlying error message (no sensitive data). The helper stays `@mastra/core`-free pure logic.

### Maintainability — PASS
Collapses two divergent inline boundaries and two duplicated backoff formulae into single shared implementations; adds 8 unit tests + 3 widening/SC3 harness tests; corrects the `emptyRetryBaseMs` JSDoc.

---

## Code Review

Adversarial diff review (Step 3b, blocking) over the full branch diff vs `develop` — **zero findings** (0 bugs, 0 cleanups). The reviewer explicitly verified: both refactored boundaries preserve prior setState/return behaviour and correctly widen; all 5 new seams construct schema-valid halted outputs with `terminalReason='infra-error'`; resume-detector correctly uses `bail()`; develop-loop's `haltedInfraOutput`/`degradeInfra` capture `reportPath`/`iterNum` correctly; and `computeBackoff` is byte-equivalent to the two formulae it replaced.

---

## Regression Testing

Full `npm test` — 1732/1732 pass. `npm run typecheck` clean. `biome check` clean. Boundary/finalise harnesses (qa-loop-body, review-story, finalise-step) — 27 tests pass, including the pre-existing task.96/task.110 scenarios (behaviour preserved) plus the new task.111 widening + SC3 cases.

---

## Test Artifacts

### Test Commands Executed
```bash
npm test                     # 1732/1732 pass
npm run typecheck            # clean
./node_modules/.bin/biome check <changed files>   # clean
node --import tsx --test <qa-loop-body|review-story|finalise>.harness.ts   # 27 pass
```

---

## Final Assessment

**Gate Status**: PASS
**Rationale**: All success criteria satisfied; adversarial code review clean; full gates green; the change strictly reduces a crash class and preserves all other behaviour.
**Quality Score**: 100/100

**Deployment Recommendation**: APPROVED

---

**Next Steps**: Proceed to `/finalise` (DoD verification + accept).
