# QA Report: Task 96 - Pipeline resilience to transient model-API transport errors

**Task**: [task.96.pipeline-transport-error-resilience.md](./task.96.pipeline-transport-error-resilience.md)
**Gate File**: [task.96.gate.1.transport-error-resilience.yml](./task.96.gate.1.transport-error-resilience.yml)
**QA Engineer**: QA Engineer
**Review Date**: 2026-07-10
**Gate Status**: CONCERNS

---

## Executive Summary

All six success criteria are implemented and fully covered by tests (full suite 1612/1612 + qa-loop harness 14/14 incl. the transport-injection scenario; `biome lint` clean; typecheck adds no errors). An adversarial diff code review confirmed every core correctness property holds, and surfaced one genuine (low-probability) correctness-robustness hole in the transport/validation classifier boundary (CR-1) plus a defensive guard (CR-2). No high-confidence blocking bug. Gate CONCERNS pending the two immediate fixes.

**Overall Assessment**: CONCERNS
**Deployment Recommendation**: CONDITIONAL (fix CR-1, CR-2 before merge)

---

## Testing Scope

### Review Methodology
Direct tools + one adversarial diff code-review Explore subagent (Step 3b, `code_review_blocking=true`). Standard mode. Traceability matrix pre-built (`.summaries/qa-traceability-matrix.md`) — all 6 SC map to implementation + tests with full coverage.

### Testing Approach
- [x] Automated Testing (unit, spec, harness)
- [x] Code Review (adversarial diff review)
- [x] Regression Testing (full suite)
- [x] NFR review (security, performance, reliability, maintainability)

---

## Implementation Verification

| Phase | Status | Test Result | Notes |
|-------|--------|-------------|-------|
| Phase 1 — `isTransportError` classifier | PASS | Verified | 7 unit tests incl. negatives |
| Phase 2 — `withTransportRetry` + `generateStructuredResilient`, 12 seams | PASS | Verified | fake-clock tests; all seams confirmed wrapped (no bare `generateStructured` model-call remains) |
| Phase 3 — `infra-error` terminal + enum + QA-loop boundary | PASS | Verified | enum-sync spec; boundary-catch invariants verified |
| Phase 4 — e2e pre-gate + `CYCLE_EXIT.inconclusive` + findings relabel | PASS | Verified | contract + relabel/de-dup tests |

**Overall Phase Completion**: 4/4 passed.

---

## Success Criteria Verification

| Criterion | Status | Notes |
|-----------|--------|-------|
| SC1 transport classification | PASS | `isTransportError`; negatives proven |
| SC2 bounded retry above the seam | PASS | wrapper + composition; 12 seams; latency bound documented |
| SC3 graceful `infra-error` terminal | PASS | enum-only third class; preserve-return; harness-proven |
| SC4 trend/regression inconclusive pre-gate | PASS | pre-gate branch + `CYCLE_EXIT.inconclusive` |
| SC5 findings stub relabel + de-dup | PASS | `isInfraTerminated` + `[...new Set]` |
| SC6 tests green + injection harness | PASS | 1612/1612 + harness scenario H |

---

## Breaking Changes Validation
None. Purely additive (new classifier, retry wrapper, one enum-only member, new pre-gate branch). No existing `accepted=false` / `non-acceptance` semantics change. N/A.

---

## Code Review (Step 3b — advisory; opted in via `code_review_blocking=true`)

**Correctness bugs (4 — all low/medium confidence; none high-confidence, so none force the gate):**
- [medium/low] `require-agent-object.ts:82` — **CR-1**: `isStructuredOutputValidationError` matches "structured output" (space) but `generateStructured`'s exhaustion throw (line 288) is "structured-output" (hyphen) → wrapped validation error unrecognised → `isTransportError` short-circuit hole. → broaden regex to `structured[- ]output`. **PROMOTED to gate top_issues.**
- [low/low] `require-agent-object.ts` — token usage may double-count on a transport retry (best-effort accounting; SC3 already labels tokenUsage best-effort). → advisory/future.
- [low/medium] `develop-loop-body-step.ts` — graceful infra-error TERMINAL is QA-loop-only; other stages retry (SC2) but a sustained blackout there still crashes. → intentional per SC3 scope + Non-goals; document. → advisory/future.
- [medium/low] `qa-loop-body-step.ts:1476` — outer transport retry re-runs tool-mutating qa-fix/develop agents (at-least-once side effects). → rare (post-maxRetries); document. → advisory/future.

**Cleanups (3):**
- `require-agent-object.ts` — `withTransportRetry` throws `undefined` if `attempts < 1` (unreachable). → **CR-2**, clamp `Math.max(1, attempts)`. **PROMOTED.**
- `dogfood-cycle-core.ts:166` — `EXIT_SEVERITY` same-tier tie (suspended/inconclusive) is order-dependent → add a clarifying comment. → advisory.
- `run-e2e-live.ts:376` — infra branch writes no fresh report; stale report could be read by aggregation → future. → advisory/future.

**Verified CORRECT by the reviewer (no finding):** backoff/attempt math, jitter non-negativity, cause-recursion depth-bound/loop-safety, boundary-catch (`resolved` assigned, `cycleNum` not used in catch, valid output shape, `.dountil` exit), `classifyRunOutcome` branch placement, enum sync, findings-stub regex/de-dup, CYCLE_EXIT uniqueness, full seam coverage.

---

## NFR Assessment
- **Security** — PASS. No new external surface; no credential handling touched.
- **Performance** — PASS. Bounded, documented added latency; happy path unchanged.
- **Reliability** — PASS. Replaces an unhandled crash with a graceful inconclusive terminal.
- **Maintainability** — PASS. One uniform seam API; enum-sync guard; comprehensive tests.

---

## Regression Testing
Full suite **1612/1612** pass, 0 failures. qa-loop-body harness **14/14**. `biome lint` exit 0. No regressions in adjacent pipeline code.

---

## Test Artifacts
### Test Commands Executed
```bash
node --experimental-strip-types --test "src/**/*.spec.ts" "scripts/**/*.spec.ts"   # 1612/1612
node --import tsx --experimental-test-module-mocks --test src/mastra/pipeline/loops/qa-loop-body-step.harness.ts  # 14/14
npm run lint    # exit 0
```

---

## Final Assessment
**Gate Status**: CONCERNS
**Rationale**: Feature complete and well-tested; one genuine (low-probability) classifier-boundary robustness hole (CR-1) + one defensive guard (CR-2) to fix before merge.
**Quality Score**: 90/100
**Deployment Recommendation**: CONDITIONAL — fix CR-1 and CR-2.

**Next Steps**: qa-fix applies CR-1 (regex + locking test) and CR-2 (attempts clamp) → re-review.
