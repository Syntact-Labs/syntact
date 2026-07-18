# QA Report: Task 86 - QA gate-reason capture

**Task**: [Link to task document](./task.86.qa-gate-reason-capture-and-determinism.md)
**Gate File**: [task.86.gate.1.qa-gate-reason-capture.yml](./task.86.gate.1.qa-gate-reason-capture.yml)
**QA Engineer**: QA Engineer (develop-task pipeline, Step 5 cycle 1)
**Review Date**: 2026-07-07
**Gate Status**: PASS

---

## Executive Summary

Task.86 adds additive, observability-only capture of the terminal QA gate's reason (`top_issues` roll-up) through `state → RunReport(volatile) → live-trend → findings → live-report`. All 3 phases are implemented and verified, every success criterion is met, and the full validation suite is green. An adversarial diff review found zero correctness bugs. The change is inert to gate routing, finalise, and the judge (determinism work is task.87).

**Overall Assessment**: PASS
**Deployment Recommendation**: APPROVED

---

## Testing Scope

### Prerequisites Verified
- [x] Task document exists and complete
- [x] All 3 implementation phases completed (checkboxes `[x]`)
- [x] Tests passing
- [x] Breaking changes documented (RunReport schema v5→v6, additive; migration = regenerate baselines + `.nullable().optional()`)
- [x] Code on feature branch `feature/task.86.qa-gate-reason-capture-and-determinism` with open PR #367

### Testing Approach
- [x] Automated Testing (unit + fullspine harness + e2e file-variant)
- [x] Regression Testing (e2e --check across all 17 scenarios)
- [x] Code Review (adversarial diff review, Step 3b)

### Review Methodology
Direct tools + one adversarial diff-review Explore subagent (Step 3b). Standard mode; `code_review_blocking=true` (pipeline run-level override). Traceability mapper subagent failed to emit a matrix — fell back to internal mapping (non-blocking).

---

## Implementation Verification

| Phase | Status | Test Result | Notes |
|-------|--------|-------------|-------|
| Phase 1 — Persist gate reason into state | PASS | Verified | `distilGateReason`/`GateReason` (qa-gate-output.ts) + `terminalGateReason` (pipeline-state.ts) + writes at all 6 `lastQaGate` setState sites in qa-loop-body-step.ts |
| Phase 2 — Surface in RunReport/live-trend/findings | PASS | Verified | schema v6 + `volatile.gateReason`; `projectGateReason`; `gateReason` on findings + stub; `concernsBreakdown` in live-report --json |
| Phase 3 — Validation & docs | PASS | Verified | 17 baselines → schema 6; doc comments; registry (task.86 + task.87 + Next → 88) |

**Overall Phase Completion**: 3/3 phases passed.

---

## Success Criteria Verification

**Functional**

| Criterion | Target | Actual | Status |
|-----------|--------|--------|--------|
| Non-accepted RunReport/live-trend/findings carry a non-null gateReason naming the cause | Yes | Yes — `story-concerns-unfixable` baseline carries `gateReason{verdict:CONCERNS, issueCount:1, topFindings:[…], severities:{low:1}, cosmetic:true}` | PASS |
| `live-report --json` reports cosmetic-vs-substantive CONCERNS breakdown per (scenario, model) | Yes | `concernsBreakdown{cosmetic,substantive}` on AggregateCore → scenario + byModel in --json | PASS |
| Pre-v6 reports still load (`gateReason: null`), no throw | Yes | Tested (`run-report.spec.ts` pre-v6 fixture) | PASS |

**Code Quality**

| Criterion | Target | Actual | Status |
|-----------|--------|--------|--------|
| format:check / lint / typecheck / unit tests pass | pass | typecheck 0; lint 0; changed files format-clean; `npm test` 1554/0 | PASS* |
| distilGateReason + projectGateReason unit-covered | Yes | 6 distilGateReason cases + 3 projectGateReason cases | PASS |

\* `format:check` reports **pre-existing** repo-wide drift in files NOT touched by task.86 (e.g. `develop-agent.ts`, `pipeline.ts` — unmodified in this diff). All 14 changed files are format-clean. CI gates typecheck+lint+test (per project convention), not format:check.

**Migration**

| Criterion | Target | Actual | Status |
|-----------|--------|--------|--------|
| Committed baselines regenerated for v6; pre-v6 → null back-compat tested | Yes | 17 baselines at meta.schema 6; e2e --check green; back-compat spec passes | PASS |
| RunReport/live-trend doc comments updated | Yes | task.86 notes on the version constant, volatile.gateReason, row field, projectGateReason | PASS |

---

## Breaking Changes Validation

### Breaking Change: RunReport schema version bump v5 → v6 (additive `volatile.gateReason`)
- Documented: Yes (§5 of task doc)
- Migration Path Provided: Yes — bump the constant + regenerate committed baselines (`npm run e2e:file -- --update-baselines`); `.nullable().optional()` field so pre-v6 deserialises with `gateReason: null`
- Migration Tested: Yes — 17 baselines regenerated; pre-v6 back-compat spec (`run-report.spec.ts`) passes; `run-report-diff.ts` unchanged (volatile never diffed)
- Consumer Code Updated: N/A — additive volatile field; no consumer API change

**Overall Breaking Changes Assessment:** PASS

---

## Issues Found

HIGH: 0, MEDIUM: 0, LOW: 0 (no defects). One advisory cleanup — see Code Review.

---

## NFR Assessment

### Performance — PASS
`distilGateReason` is O(top_issues) with a ≤3/≤160 cap; `concernsBreakdown` is one O(rows) pass over trend rows. No hot-path cost; state/report growth bounded.

### Reliability — PASS
Purely additive and inert: `terminalGateReason` is never read by gates/routing/finalise. Pre-v6 back-compat proven. Pre-gate halt sites correctly write `null` via the `gate as QaGate | undefined` guard.

### Security — PASS
Observability-only; no new inputs, no auth surface, no secrets. Distilled judge text is bounded.

### Maintainability — PASS
Mirrors the `volatile.modelTiers`/`projectModelTiers` (task.74) precedents 1:1; pure strip-types-safe helpers; cosmetic classifier single-sourced (`isNonActionableConcerns`). Unit-covered.

---

## Code Review

Adversarial diff review (Step 3b, read-only Explore subagent) over the branch diff vs `origin/develop` (baselines excluded as mechanically-regenerated data). `code_review_blocking=true`.

**Correctness bugs (0):** None. Reviewer explicitly verified: the `g = gate as QaGate | undefined` guard yields `null` at pre-gate halts and distils correctly post-gate; all 6 `lastQaGate` setState sites also write `terminalGateReason`; `distilGateReason` bounding (≤3 cap, 160 truncation, full issueCount); `concernsBreakdown` `cosmetic + substantive == total CONCERNS`; the `{verdict, issueCount, topFindings, severities, cosmetic}` shape is consistent across all five modules; both `run-report-diff.ts` finding-construction sites populate `gateReason`.

**Cleanups (1, advisory):**
- `src/mastra/evals/live-trend.ts:85` (also `finding.ts`) — [cleanup/medium] the `gateReason` `z.object` shape is re-declared inline, duplicating the exported `gateReasonReportSchema` in `run-report.ts` → CR-1. Suggested: import/reuse the exported schema (no import cycle). Advisory — does not gate; recorded in the gate `future` recommendations.

No finding was promoted to `top_issues` (CR-1 is `cleanup`/`medium`, not `bug`/`high`).

---

## Regression Testing

- `npm test` — 1554 pass / 0 fail (full unit suite, includes new task.86 specs)
- `npm run harness` — 61 pass / 0 fail (fullspine pipeline integration, exercises qa-loop-body-step.ts state writes end-to-end)
- `npm run e2e:file -- --check` — green; "No structural regressions — stable fields match the baseline" across all 17 scenarios

No regressions in adjacent areas.

---

## Test Artifacts

### Test Commands Executed
```bash
npm run typecheck                       # exit 0
npm test                                # 1554 pass / 0 fail
npm run harness                         # 61 pass / 0 fail
npm run lint                            # exit 0
npm run e2e:file -- --update-baselines  # 17 baselines → schema 6
npm run e2e:file -- --check             # green
```

### Coverage
Not a coverage-instrumented run; the new pure helpers (`distilGateReason`, `projectGateReason`) and the v6/back-compat/`concernsBreakdown` paths are each directly unit-covered.

---

## Recommendations

### Immediate Actions (Blocking)
None.

### Short-term Actions (Non-Blocking)
1. CR-1 — reuse `gateReasonReportSchema` in `finding.ts`/`live-trend.ts` to prevent shape drift.

---

## Final Assessment

**Gate Status**: PASS
**Rationale**: All phases + success criteria verified; full validation suite green; end-to-end capture proven on a non-accepted fixture; zero correctness bugs; only one advisory cleanup.
**Quality Score**: 100/100

**Deployment Recommendation**: APPROVED
**Conditions**: None

---

**QA Report**: co-located at `task.86.qa.1.qa-gate-reason-capture.md`
**Gate File**: co-located at `task.86.gate.1.qa-gate-reason-capture.yml`
**Next Steps**: Proceed to finalise (Step 7).
