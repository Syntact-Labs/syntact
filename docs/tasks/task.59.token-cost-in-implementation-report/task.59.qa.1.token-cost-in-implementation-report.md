# QA Report: Task 59 — Document per-run token cost in the implementation report

**Task**: [Link to task document](./task.59.token-cost-in-implementation-report.md)
**Gate File**: [task.59.gate.1.token-cost-in-implementation-report.yml](./task.59.gate.1.token-cost-in-implementation-report.yml)
**QA Engineer**: QA Engineer
**Review Date**: 2026-06-30
**Testing Completed**: 2026-06-30
**Gate Status**: PASS

---

## Executive Summary

Task 59 adds a durable `Token Cost` row to the pipeline's generated implementation report, seeded `⏳ Pending` and stamped at every run terminal (success commit + failure/halt/abort/non-acceptance cleanup hook) by reusing the existing token-usage formatter. All four implementation phases are verified, the full unit suite passes, and an adversarial diff code review found no defects.

**Overall Assessment**: PASS
**Deployment Recommendation**: APPROVED

---

## Testing Scope

### Prerequisites Verified

- [x] Task document exists and complete
- [x] All implementation phases completed (4/4)
- [x] Tests passing
- [x] Breaking changes documented (none — API-stable, optional arg)
- [x] Code on feature branch with open PR (#303 → develop, OPEN)

### Testing Approach

- [x] Automated Testing (unit)
- [x] Regression Testing (harnesses)
- [x] Code Review (adversarial diff review, Step 3b)

### Review Methodology

Direct tools — low-risk, well-scoped change (string-formatting in report tooling, no behaviour change to accounting). Adaptive strategy: direct tools first; Step 3b diff code review dispatched as one read-only Explore subagent. Traceability matrix pre-built (7 SCs mapped) at `.summaries/qa-traceability-matrix.md`.

---

## Implementation Verification

| Phase | Status | Test Result | Notes |
| ----- | ------ | ----------- | ----- |
| Phase 1: Shared formatter (`formatRunTokenCost`) | PASS | Verified | Reuses `formatRunTokenUsage` minus the `Token usage: ` label; pipe-free, strip-types-safe, preserves the `unavailable` sentinel. |
| Phase 2: Report tooling (seed + stamp `Token Cost`) | PASS | Verified | `reportSkeleton` seeds `\| Token Cost \| ⏳ Pending \|`; `finaliseReport` gains optional `tokenCost?` + always-firing replace (defaults to `unavailable`); idempotent. |
| Phase 3: Wire both terminals | PASS | Verified | `commit-step.ts` (success) passes `formatRunTokenCost(readRunTokenUsage(requestContext))`; `cleanup.ts` hook (non-success) passes `formatRunTokenCost(info.state?.tokenUsage)`. |
| Phase 4: Tests | PASS | Verified | 3 co-located specs extended (usage-accounting, implementation-report, cleanup). |

**Overall Phase Completion**: 4/4 phases passed

---

## Success Criteria Verification

**Functional**

| Criterion | Target | Actual | Status |
| --------- | ------ | ------ | ------ |
| Populated `Token Cost` cell on every report (success + non-success) | Yes | Yes — stamped at both terminals | PASS |
| Success-path cell matches runner stdout total | Match | Same `requestContext` counter source | PASS |
| No-usage run shows `unavailable (no agent calls recorded)` | Yes | Yes (asserted in 2 specs) | PASS |

**Code Quality**

| Criterion | Target | Actual | Status |
| --------- | ------ | ------ | ------ |
| `tsc --noEmit` | 0 errors | clean | PASS |
| Unit suite | green | 1313/1313 | PASS |
| 3 affected specs | green | 53/53 | PASS |
| Lint | 0 errors | clean (pre-existing `noExplicitAny` warns only) | PASS |
| `implementation-report.ts` stays pure/strip-types-safe | Yes | Yes (relative-import-free) | PASS |

**Migration / Compatibility**

| Criterion | Target | Actual | Status |
| --------- | ------ | ------ | ------ |
| `finaliseReport` omitted-`tokenCost` unchanged | Yes | Resolves to `unavailable`; third caller unaffected | PASS |
| `assertReportFinalised` success gate unaffected | Yes | Scans only Finished/Final-Status/Pipeline-Progress; runs after `finaliseReport` | PASS |

---

## Breaking Changes Validation

None. `finaliseReport`'s new `tokenCost` arg is optional (omitted → `unavailable`); the seeded header row is additive. The pre-existing third caller (`implementation-report-tool.ts`) compiles and behaves unchanged.

---

## Issues Found

**Total Issues**: HIGH: 0, MEDIUM: 0, LOW: 0 — no issues identified.

---

## NFR Assessment

### Performance — PASS
Single string render at finalisation; no hot-path change.

### Reliability — PASS
Stamp always fires (defaults to `unavailable`), so the seeded row is never left as the `⏳ Pending` placeholder — required by the `doesNotMatch(/⏳ Pending/)` assertions. Anchored on the placeholder → idempotent (second call no-op). Covers all five `FinalStatus` terminals; absent usage degrades to `unavailable`.

### Security — PASS
No new input surface. The cell is numeric + fixed words (pipe-free), so it cannot corrupt the markdown table; no secrets.

### Maintainability — PASS
Reuses the existing formatter/counter (no new accounting); one tested place for the prefix strip; specs extended across all three affected modules. Import conventions match each file's local style (extension-less where the file uses that; explicit `.ts` for strip-types-safe modules).

---

## Code Review

From Step 3b (adversarial diff review, read-only Explore subagent over `origin/develop...HEAD` for `src/**`). Run-level `code_review_blocking=true` active.

**Correctness bugs (0):** None identified.

**Cleanups (0):** None identified.

The reviewer additionally verified: the third `finaliseReport` caller is backward-compatible (optional arg → `unavailable`); the `tokenUsage` state schema shape matches `RunTokenUsage`; the formatter always emits the `Token usage: ` prefix and the `unavailable` sentinel so the strip and sentinel-survival are sound; the success path returns `null` from `reportFinalStatus` so there is no double-stamp between commit-step and the cleanup hook.

No findings promoted to the gate (none to promote).

---

## Regression Testing

| Area | Result |
| ---- | ------ |
| Full unit suite (`src/**/*.spec.ts`, `scripts/**/*.spec.ts`) | PASS — 1313/1313 |
| `deny-teardown.harness.ts` (cleanup finalisation hook end-to-end) | PASS — 1/1 |
| `develop-task-fullspine.harness.ts` (full pipeline regression) | PASS — 16/16 |

No report-body assertions exist in any harness, so the change is contained to the three unit specs; the harness runs confirm no spine regression.

---

## Test Artifacts

### Files Reviewed
- `src/mastra/pipeline/agents/usage-accounting.ts` (+ spec)
- `src/mastra/tools/develop-story/implementation-report.ts` (+ spec)
- `src/mastra/pipeline/steps/commit-step.ts`
- `src/mastra/pipeline/workspace/cleanup.ts` (+ spec)

### Test Commands Executed
```bash
node --experimental-strip-types --test "src/**/*.spec.ts" "scripts/**/*.spec.ts"   # 1313/1313
node --experimental-strip-types --test <3 affected specs>                          # 53/53
tsc --noEmit                                                                        # clean
biome lint <changed files>                                                          # clean (pre-existing warns)
node --import tsx --experimental-test-module-mocks --test deny-teardown.harness.ts  # 1/1
node --import tsx --experimental-test-module-mocks --test develop-task-fullspine.harness.ts  # 16/16
```

### Coverage Report
Not separately instrumented; the three affected specs exercise the formatter (populated + undefined), the seeded skeleton row, the stamped/omitted-arg finalise, and both failure-terminal (present/absent usage) paths.

---

## Recommendations

### Immediate Actions (Blocking)
None.

### Short-term Actions (Non-Blocking)
1. Optional follow-up already scoped out of task.59: surface cost in the finalise DoD artifact / PR comment (`buildDodBody`) — an acceptance-only surface that misses failed/halted runs.

---

## Final Assessment

**Gate Status**: PASS
**Rationale**: All success criteria met; full regression green; adversarial code review clean; change is API-stable and contained to report presentation.
**Quality Score**: 100/100

**Deployment Recommendation**: APPROVED
**Conditions**: None

---

**QA Report**: co-located at `task.59.qa.1.token-cost-in-implementation-report.md`
**Gate File**: co-located at `task.59.gate.1.token-cost-in-implementation-report.yml`
**Next Steps**: Proceed to `/finalise` (DoD verification + accept).
