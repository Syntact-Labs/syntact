# QA Report: Task 110 — `generateStructured` resilience to a transient empty structured output

**Task**: [task.110.review-agent-empty-object-resilience.md](./task.110.review-agent-empty-object-resilience.md)
**Gate File**: [task.110.gate.1.empty-object-resilience.yml](./task.110.gate.1.empty-object-resilience.yml)
**QA Engineer**: QA Engineer
**Review Date**: 2026-07-12
**Gate Status**: PASS

---

## Executive Summary

Task 110 makes a transient EMPTY structured-output flake at the fixed review tier survivable and, when
unrecoverable, degrades it to the `infra-error` inconclusive terminal instead of the `terminalReason=null`
crash. The change is tightly scoped to two source files, fully test-backed, and passed an adversarial diff
review with zero correctness bugs. All success criteria (SC1–SC3, SC5) are met; SC4 + the remaining seams
are correctly descoped to task.111.

**Overall Assessment**: PASS
**Deployment Recommendation**: APPROVED

---

## Testing Scope

### Prerequisites Verified
- [x] Task document exists and complete
- [x] All success criteria implemented (SC1–SC3, SC5; SC4 descoped; SC6 gates)
- [x] Tests passing
- [x] Breaking changes: none
- [x] Code on feature branch with open PR (#416)

### Testing Approach
- [x] Automated Testing (unit + harness)
- [x] Regression Testing (full suite)
- [x] Code Review (adversarial diff review, Step 3b)

### Review Methodology
Direct tools + one adversarial diff-review pass. Rationale: a focused 2-file change (medium risk) —
direct verification of the changed specs/harness + full-suite regression + a read-only Explore code-review
subagent is sufficient and proportionate. `code_review_blocking=true` (pipeline run-level override) active.

---

## Implementation Verification

| Success Criterion | Status | Evidence |
|---|---|---|
| SC1 — bounded empty-retry backoff (injected clock, empty branch only) | PASS | `require-agent-object.ts`; unit tests assert schedule `[500,1000]` and capped `[1000,2000,3000,3000]`; schema-invalid asserts no backoff |
| SC2 — classified `EmptyStructuredOutputError` + predicate; schema-invalid still fast-fails | PASS | class + `isEmptyStructuredOutputExhaustion`; tests confirm NOT matched by `isStructuredOutputValidationError`/`isTransportError`; schema-invalid exhaustion stays a validation error |
| SC3 — `review-story-step` catch → `infra-error` (not `terminalReason=null`) | PASS | new try/catch reusing `INFRA_ERROR_TERMINAL_REASON`; harness A asserts `terminalReason='infra-error'` + valid halted output; harness B asserts schema-invalid still fails fast |
| SC4 — fallback failover | N/A (descoped) | correctly deferred to task.111 (#415) |
| SC5 — happy-path + fence-recovery non-regression | PASS | SC5 unit test (first-attempt valid → no sleep); existing fence-recovery tests unchanged & green |
| SC6 — gates green | PASS | see below |

**Overall Phase Completion**: 5/5 verified (SC4 N/A by design).

---

## Success Criteria Verification

### Code Quality Criteria

| Criterion | Target | Actual | Status |
|---|---|---|---|
| Changed-spec suite | pass | `require-agent-object.spec.ts` 45/45 | PASS |
| Harness suite | pass | `review-story-step.harness.ts` 2/2 | PASS |
| Full test suite (regression) | 0 failures | 1724/1724 | PASS |
| TypeScript compilation | 0 errors | `tsc --noEmit` clean | PASS |
| Linting (changed files) | 0 errors | `biome check` clean on all 4 changed files | PASS |

> Repo-wide `biome check .` remains red on pre-existing files (documented, non-PR-gating); all files touched
> by this task are clean.

---

## Breaking Changes Validation

None. Internal pipeline resilience only. The happy path and the DeepSeek prose/fence-recovery path are
byte-behaviour-unchanged (no added latency on a first-attempt valid object — SC5).

---

## Issues Found

**Total Issues**: HIGH: 0, MEDIUM: 0, LOW: 0 (no bug reports required).

---

## NFR Assessment

### Performance — PASS
Empty-retry backoff is bounded (base 500ms, cap 8000ms, `attempts-1` waits) and injected-clock testable.
Happy path returns with no added sleep (SC5).

### Reliability — PASS
Core intent of the task: a transient empty-object flake now degrades to the inconclusive `infra-error`
terminal rather than crashing the run (`terminalReason=null`). Schema-invalid exhaustion still fails fast —
a genuine bad-shape bug is never masked. Rollback plan documented.

### Security — PASS
No auth/crypto/secret surface. The new error carries only an agent label + attempt count.

### Maintainability — PASS
Classified error + predicate mirror the task.96 `isTransportError` pattern; SC3 reuses task.96's
`INFRA_ERROR_TERMINAL_REASON`/`classifyRunOutcome` and models the boundary on the existing halt branch.
Well-tested. Three advisory cleanups noted below (non-blocking).

---

## Code Review

From Step 3b (adversarial read-only diff review). **Advisory** — all findings are cleanups; zero
correctness bugs, so none were promoted to the gate despite `code_review_blocking=true`.

**Correctness bugs (0):** none identified. The reviewer specifically verified: pure-empty backoff schedule
(no off-by-one), per-attempt `schemaInvalidThisAttempt` reset (mixed schema-invalid+empty exhausts as a
validation error, not empty), boundary-predicate non-cross-matching, `withTransportRetry` rethrows the new
error unretried, SC3 does not swallow non-empty errors, and the happy path adds no latency.

**Cleanups (3):**
- [cleanup/medium] `src/mastra/pipeline/agents/require-agent-object.ts` — the empty-retry backoff exponent uses the overall `attempt-1`, so the `emptyRetryBaseMs` JSDoc ("Base for the first empty retry") is imprecise for a MIXED schema-invalid+empty run (pure-empty runs, the actual target, are unaffected). → Clarify the JSDoc or drive off a dedicated empty-retry counter.
- [cleanup/low] `src/mastra/pipeline/agents/require-agent-object.ts` — the backoff formula is identical to `withTransportRetry`'s. → Optionally extract a shared `computeBackoff(...)` helper.
- [cleanup/low] `src/mastra/pipeline/steps/review-story-step.harness.ts` — Scenario A sleeps ~1.5s (real timer) because the production call site injects no clock. → Acceptable for a slow-path harness, or thread an injectable clock.

---

## Regression Testing

Full `npm test` (1724/1724, 160 suites) — no regressions in adjacent structured-output / transport-retry /
run-outcome logic. The pre-existing `withTransportRetry` and `isTransportError` tests are unchanged and green
(the new empty-retry layer is deliberately independent of the transport-retry layer, proven by the
two-separate-clocks test).

---

## Test Artifacts

### Files Reviewed
- `src/mastra/pipeline/agents/require-agent-object.ts` (SC1/SC2)
- `src/mastra/pipeline/agents/require-agent-object.spec.ts` (+9 tests)
- `src/mastra/pipeline/steps/review-story-step.ts` (SC3)
- `src/mastra/pipeline/steps/review-story-step.harness.ts` (new)

### Test Commands Executed
```bash
node --experimental-strip-types --test src/mastra/pipeline/agents/require-agent-object.spec.ts   # 45/45
node --import tsx --test src/mastra/pipeline/steps/review-story-step.harness.ts                  # 2/2
node --experimental-strip-types --test "src/**/*.spec.ts" "scripts/**/*.spec.ts"                 # 1724/1724
tsc --noEmit                                                                                       # clean
biome check <changed files>                                                                        # clean
```

---

## Recommendations

### Immediate Actions (Blocking)
None.

### Short-term Actions (Non-Blocking)
1. Tighten the `emptyRetryBaseMs` JSDoc (mixed-run nuance) — advisory.
2. Consider a shared `computeBackoff` helper (dedupe vs `withTransportRetry`) — advisory.
3. Land task.111 (#415) for the remaining pre-qa-loop seams + SC4 failover.

---

## Final Assessment

**Gate Status**: PASS
**Rationale**: All in-scope success criteria met and independently verified; zero correctness bugs; all NFRs
PASS. The 3 code-review findings are advisory cleanups.
**Quality Score**: 100/100

**Deployment Recommendation**: APPROVED
**Conditions**: None

---

**QA Report**: co-located `task.110.qa.1.empty-object-resilience.md`
**Gate File**: co-located `task.110.gate.1.empty-object-resilience.yml`
**Next Steps**: Proceed to finalise (Step 7).
