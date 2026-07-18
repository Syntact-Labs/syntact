# QA Report: Task 60 — Cross-task token-cost ledger for the Mastra develop pipeline

**Task**: [task.60.token-cost-ledger-mastra.md](./task.60.token-cost-ledger-mastra.md)
**Gate File**: [task.60.gate.1.token-cost-ledger-mastra.yml](./task.60.gate.1.token-cost-ledger-mastra.yml)
**QA Engineer**: QA Engineer
**Review Date**: 2026-06-30
**Gate Status**: PASS

---

## Executive Summary

Task 60 adds a committed cross-task token-cost ledger and hardens the per-run report so every terminal
records a real cost figure. The full unit suite passes (1322/1322), `tsc --noEmit` is clean, and lint is
warnings-only. All five implementation phases are verified against the merged change-set, and the
hardening seam was confirmed regression-free. **Gate: PASS (95/100)** with one non-blocking future
recommendation.

**Overall Assessment**: PASS
**Deployment Recommendation**: APPROVED

> **Ordering note**: PR #305 was **already merged** to `develop` before this QA ran — the normal
> review → QA → merge order was inverted (the merge happened earlier in the session at the user's
> direction). This review was therefore performed **post-merge** against the merged change-set diff
> (`be433c7^1..be433c7`). No defects were found that would have blocked the merge.

---

## Testing Scope

### Prerequisites Verified
- [x] Task document exists and complete
- [x] All 5 implementation phases completed (checkboxes `[x]`)
- [x] Tests passing
- [x] Breaking changes documented (None — additive)
- [x] Code merged via PR #305 (post-merge review)

### Testing Approach
- [x] Automated Testing (full unit suite)
- [x] Static analysis (tsc, biome lint)
- [x] Code Review (adversarial diff review)
- [x] Regression check (hardening seam behaviour)

### Review Methodology
Adaptive strategy: **direct tools** (small, low-risk, single-subsystem task) + one adversarial diff
code-review pass. The code-review subagent returned without reading the diff (0 tool calls); the review
was completed directly by the reviewer, who already held full file context from the preceding
`/review-task` pass.

---

## Implementation Verification

| Phase | Status | Test Result | Notes |
|-------|--------|-------------|-------|
| Phase 1: Ledger writer (`token-cost-ledger.ts`) | PASS | 8/8 spec | Hidden-data-block design; idempotent keyed upsert; no-throw parse |
| Phase 2: Success-path upsert (`commit-step.ts`) | PASS | Verified | Best-effort try/catch; relative ledger path pushed onto staging `scope` |
| Phase 3: Every-terminal hardening (`cleanup.ts`) | PASS | 1 new spec | Reads live `requestContext` counter; `state.tokenUsage` fallback |
| Phase 4: Tests | PASS | Verified | Ledger spec + requestContext-hardening case |
| Phase 5: Docs (`pipeline-runner.md`) | PASS | Verified | "Token cost" section added |

**Overall Phase Completion**: 5/5 passed.

---

## Success Criteria Verification

### Functional
| Criterion | Target | Actual | Status |
|-----------|--------|--------|--------|
| One ledger row per work item; total summed across runs | Yes | Yes (`renderLedger` aggregates) | PASS |
| Re-run upserts (no dup row); resumed commit no double-count | Yes | Yes (keyed by report stem) | PASS |
| Every non-success terminal stamps a real figure when tracked | Yes | Yes (reads `requestContext`) | PASS |

### Code Quality
| Criterion | Target | Actual | Status |
|-----------|--------|--------|--------|
| Strip-safe module (`@mastra/core`-free, injectable I/O) | Yes | Yes | PASS |
| Full unit suite green | 1322 | **1322/1322** | PASS |
| `tsc --noEmit` | 0 errors | **0 errors** | PASS |
| Lint | 0 errors | 0 errors (14 `noExplicitAny` warnings, kept-at-warn, pre-existing pattern) | PASS |

---

## Breaking Changes Validation

None. The ledger is a new generated file; the hardening only changes which source the failure hook reads
the (already-rendered) cost cell from; `readRunTokenUsage` narrowing to `Pick<UsageStore,'get'>` is
additive. **Assessment: PASS (N/A).**

---

## Issues Found

**HIGH**: 0 · **MEDIUM**: 0 · **LOW**: 1 (advisory, documented below).

No bug report files created (no HIGH/MEDIUM issues).

---

## NFR Assessment

### Performance — PASS
One small file read+write at the commit terminal only; `O(records)` render. No hot-path impact.

### Reliability — PASS
Idempotent upsert keyed by the report stem prevents resume double-counting; `parseLedger` re-bootstraps on
a malformed/absent file. The sole caller (`commit-step.ts`) wraps the upsert in try/catch, so a ledger
hiccup never fails the commit. **Regression check**: the hardening's empty-counter path (`requestContext`
present but no agent call recorded) degrades to `"unavailable"` via `formatRunTokenUsage`'s `calls === 0`
guard — identical to the prior `state.tokenUsage === undefined` behaviour. No regression.

### Security — PASS
No secrets/tokens touched. The ledger persists token **counts** only (never prompt content).
`sanitizeCell` strips pipes/newlines, so a hostile work-item title cannot corrupt or inject into the
markdown table or the hidden `|`-delimited data block.

### Maintainability — PASS
Mirrors the established `appendGitLedgerRow` strip-safe/injectable-I/O pattern; well-commented; 8 focused
unit tests including a parse↔render round-trip.

---

## Code Review

Adversarial review of the merged source diff (`src/mastra/**`, 534 lines). **0 correctness bugs.**

**Correctness bugs (0):** none.

**Cleanups (1, LOW / advisory):**
- `src/mastra/tools/develop-story/token-cost-ledger.ts:197` — `upsertTokenCostLedger`'s internal
  try/catch covers only the `read`/`parse` path; the `write(...)` call is not wrapped. The module's
  "never throws on finalisation" guarantee therefore depends on the caller wrapping the call. The sole
  caller (`commit-step.ts:168`) does wrap it, so there is no live defect — but wrapping the write
  internally would make the no-throw guarantee self-contained for any future caller. → Non-blocking
  future recommendation.

Verified clean (no findings): `parseInt10` comma/negative handling; lexical ISO-date `lastRun`
comparison; pipe-sanitisation before data-block write; idempotent `findIndex(runId)` overwrite;
mixed relative/absolute `scope` staging (normalised by `normaliseScope`, so no over-scope leak).

---

## Regression Testing

| Area | Result |
|------|--------|
| Per-run report cost cell (task.59 behaviour) | PASS — `unavailable` sentinel preserved for zero-call runs |
| Existing `cleanup.spec.ts` cases | PASS — all 18 green |
| Full pipeline unit surface | PASS — 1322/1322 |

---

## Test Artifacts

### Test Commands Executed
```bash
npm test                 # 1322 tests, 1322 pass, 0 fail
npx tsc --noEmit         # 0 errors
npx biome lint <changed> # 14 warnings (noExplicitAny), 0 errors
```

### Files Reviewed
`token-cost-ledger.ts`, `token-cost-ledger.spec.ts`, `commit-step.ts`, `cleanup.ts`, `cleanup.spec.ts`,
`usage-accounting.ts`, plus `commit.ts` (`stageChanges`/`normaliseScope`) for the staging-path check.

---

## Final Assessment

**Gate Status**: PASS
**Rationale**: All success criteria met; full suite green; static analysis clean; no correctness bugs;
NFRs all PASS. The one LOW finding is a defense-in-depth cleanup, not a defect.
**Quality Score**: 95/100 (−5 for one LOW advisory)

**Deployment Recommendation**: APPROVED (already merged)

---

**Next Steps**: Proceed to `/finalise` (DoD verification → accepted). Optionally action the future
recommendation (internal write no-throw) in a later touch-up.
