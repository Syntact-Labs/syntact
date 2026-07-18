# QA Report: Task 105 - In-run cost/rate controls & observability metric contract

**Task**: [Link to task document](./task.105.in-run-cost-controls-metric-contract.md)
**Gate File**: [task.105.gate.1.in-run-cost-controls-metric-contract.yml](./task.105.gate.1.in-run-cost-controls-metric-contract.yml)
**QA Engineer**: QA Engineer
**Review Date**: 2026-07-13
**Testing Completed**: 2026-07-13
**Gate Status**: PASS

---

## Executive Summary

Task 105 delivers an in-spine, uncapped-by-default token/duration budget mechanism (roadmap A9) plus a provider-neutral observability metrics contract (A10), across three phases. All 14 success criteria are met, all three phases verified, and the full affected test surface passes (38 unit + 24 harness + 146 ripple). An adversarial diff review found zero correctness bugs. The change is additive and inert by default (no ceiling ⇒ today's behaviour), so there are no breaking changes for external consumers.

**Overall Assessment**: PASS
**Deployment Recommendation**: APPROVED

---

## Testing Scope

### Prerequisites Verified
- [x] Task document exists and complete
- [x] All implementation phases completed (3/3 checkboxes)
- [x] Tests passing
- [x] Breaking changes documented (None — additive, inert by default)
- [x] Code on feature branch with open PR (#424)

### Testing Approach
- [x] Automated Testing (unit + harness)
- [x] Regression Testing (ripple specs across the shared changed modules)
- [x] Security Review
- [x] Code Review (Step 3b — adversarial diff review)

### Review Methodology
Standard mode — direct tools + one adversarial diff-code-review Explore subagent (Step 3b). Traceability matrix (14 SCs) pre-built by the pipeline mapper. Rationale: multi-file change to shared spine modules warrants the full diff review; the pure predicate + terminal classifier are exhaustively unit-tested, and the checkpoint wiring is harness-tested.

---

## Implementation Verification

| Phase | Status | Test Result | Notes |
|-------|--------|-------------|-------|
| Phase 1: In-spine budget mechanism | PASS | Verified | `isRunOverBudget`/`resolveRunBudget`/`elapsedSinceStart` (usage-accounting.ts); `budget-exceeded` terminal (run-outcome.ts); enum + `runBudget` field (pipeline-state.ts); env seed (parse-repo-url-step.ts); checkpoints in both loop bodies |
| Phase 2: Metrics contract + alert conditions | PASS | Verified | `docs/deployment/observability-metrics-contract.md` §2–3 (names/types/labels + 3 alert conditions) |
| Phase 3: Exporter/sink ADR-note | PASS | Verified | §6 ADR-note (recommended `/metrics` route + emit points + scope decision); index.md row linked |

**Overall Phase Completion**: 3/3 phases passed.

---

## Success Criteria Verification

All 14 criteria met (traceability matrix: `.summaries/qa-traceability-matrix.md`).

| # | Criterion (abridged) | Status | Evidence |
|---|----------------------|--------|----------|
| F1 | Ceiling breach halts in-spine, before next agent call, clean non-interactive INCONCLUSIVE | PASS | Harness Scenario I (no suspend/bail; halts before judge) |
| F2 | Budget terminal is infra-error-class (setState+return, accepted:false, enum-only, out of NON_ACCEPT, branched first, tokenUsage stamped) | PASS | run-outcome.spec + harness assert terminalReason + stamp |
| F3 | Env-overridable, ships unset (uncapped) | PASS | resolveRunBudget tests (absent→uncapped) |
| F4 | Provider-neutral metrics contract + `/metrics` route + 3 alert conditions | PASS | contract doc §2 (4 metrics) + §3 (3 alerts) |
| F5 | Deployer ceiling-derivation guidance documented | PASS | doc §5 |
| F6 | Exporter/sink recommendation ADR-note | PASS | doc §6 |
| P1 | Worst-case bounded by ceiling; in-flight call runs to own timeout | PASS | checkpoint-only design; documented |
| P2 | O(1) budget check | PASS | reads maintained running total, no provider call |
| Q1 | Predicate pure/zero-import/strip-types-safe | PASS | loads under `--experimental-strip-types` spec |
| Q2 | Typecheck, lint, full suite pass | PASS | tsc clean; biome clean; tests green |
| Q3 | run-outcome ↔ pipeline-state enum sync preserved | PASS | drift-guard test extended for budget-exceeded |
| M1 | Older persisted state parses unchanged (optional field) | PASS | `runBudget` optional/additive |
| M2 | Metrics contract documented as stable spec | PASS | doc §2 "versioned interface" |
| M3 | production-roadmap A9/A10 updated; registry row | PASS | roadmap A9/A10/R4 + registry row updated |

---

## Breaking Changes Validation

### Breaking Change: None (two additive behavioural changes, inert by default)
Documented: Yes · Migration Path: N/A (additive) · Consumer Code Updated: N/A

With no ceiling set (the default) the new terminal path never fires and no metric is renamed/removed. Config is opt-in env only. **Overall Breaking Changes Assessment: PASS.**

---

## Issues Found

No HIGH or MEDIUM severity issues. Two LOW advisory cleanups from the diff review (see Code Review) — recorded as future recommendations; neither gates.

**Total Issues**: HIGH: 0, MEDIUM: 0, LOW: 2 (advisory cleanups)

---

## NFR Assessment

### Performance — PASS
O(1) per checkpoint (reads the already-maintained running total; no new accounting or provider call). Inert when uncapped, so default-path cost is unchanged.

### Reliability — PASS
Budget kill is a clean, non-interactive INCONCLUSIVE terminal (task.96 infra-error-class preserve-return; never suspends waiting on an operator). Resume-safe: ceiling captured once into durable `state.runBudget`; elapsed derived from durable `state.startedAt`. `budget-exceeded` kept out of `NON_ACCEPT_TERMINAL_REASONS`, so accept-rate/regression trends are unpolluted. Rollback = raise/unset env (no code deploy).

### Security — PASS
Env-read only via a pure resolver; malformed/non-positive values treated as unset (never a crash or a 0-ceiling that kills every run). No new secrets, no attack surface, observability/SensitiveDataFilter wiring unchanged.

### Maintainability — PASS
Mirrors the established infra-error terminal + enum-sync pattern exactly; predicate is pure/zero-import and unit-tested; enum-sync drift guard extended. The ~30-line checkpoint block is duplicated across the two loop bodies (CR-1) — an intentional mirror of the existing per-loop cap-check style; recorded as a future extraction, not a defect.

---

## Code Review

Step 3b — adversarial diff review (blocking mode, `code_review_blocking=true`). Reviewer verified findings against the actual source. **Zero correctness bugs.** Explicitly confirmed NOT bugs: `budget-exceeded` branch ordering (sibling of infra-error, before the accepted path); `isRunOverBudget` `typeof`/`Number.isFinite` guards and `>=` at-ceiling behaviour; the develop-loop reuse of `haltedInfraOutput()` and infra-error setState mirror; the QA-loop `resolved`-spread + sibling return shape; `state.runBudget ?? resolveRunBudget(process.env)` treating only pre-task.105 snapshots as needing re-resolve; resume-safety via durable `state.startedAt`; and that the QA budget check's first-pass-`else` placement faithfully mirrors the existing cap check (not a new gap).

**Correctness bugs (0):** none.

**Cleanups (2, advisory — do not gate):**
- `src/mastra/pipeline/loops/qa-loop-body-step.ts` / `develop-loop-body-step.ts` — CR-1: the ~30-line budget-check block is duplicated near-verbatim across both loops; extract a shared helper.
- `src/mastra/pipeline/agents/usage-accounting.ts` (`parsePositiveIntEnv`) — CR-2: `Number.isFinite(n)` is redundant with `Number.isInteger(n)`.

No finding was promoted to a gate `top_issues` entry (both are cleanups; only `category: bug` + `confidence: high` gate under the opt-in).

---

## Regression Testing

Ran the specs importing the changed shared modules (run-outcome / usage-accounting / pipeline-state): `approval-decision`, `resume-gate-decision`, `workspace/cleanup`, `evals/{run-report, run-report-diff, live-trend, live-report}` — **146 tests pass**. Plus `pipeline-state.spec` + loop-check specs (126) green earlier. No regressions.

---

## Test Artifacts

### Files Reviewed
usage-accounting.ts, run-outcome.ts, pipeline-state.ts, develop-loop-body-step.ts, qa-loop-body-step.ts, parse-repo-url-step.ts (+ 3 specs/harness); docs/deployment/observability-metrics-contract.md.

### Test Commands Executed
```bash
node --experimental-strip-types --test src/mastra/pipeline/agents/usage-accounting.spec.ts src/mastra/pipeline/agents/run-outcome.spec.ts   # 38 pass
RESUME_WARM_BUDGET_MS=15000 node --import tsx --experimental-test-module-mocks --test src/mastra/pipeline/loops/qa-loop-body-step.harness.ts  # 24 pass
node --experimental-strip-types --test <ripple specs>   # 146 pass
npm run typecheck   # clean
biome lint <changed>   # clean
```

### Coverage
Not measured numerically (project uses node:test, not coverage-instrumented); the new predicate + terminal classifier have exhaustive truth-table + classification unit tests, and both loop checkpoints have positive (budget-kill) and negative (uncapped-default) harness coverage.

---

## Recommendations

### Immediate Actions (Blocking)
None.

### Short-term Actions (Non-Blocking)
1. CR-1 — extract the duplicated checkpoint block into a shared helper.
2. CR-2 — drop the redundant `Number.isFinite` guard in `parsePositiveIntEnv`.

---

## Final Assessment

**Gate Status**: PASS
**Rationale**: All 14 success criteria met; 3/3 phases verified; zero correctness bugs; full test surface green; additive + inert-by-default with a documented rollback. Two LOW advisory cleanups do not gate.
**Quality Score**: 100/100

**Deployment Recommendation**: APPROVED
**Conditions**: None

---

**QA Report**: co-located at `task.105.qa.1.in-run-cost-controls-metric-contract.md`
**Gate File**: co-located at `task.105.gate.1.in-run-cost-controls-metric-contract.yml`
**Next Steps**: proceed to finalise (Definition of Done verification).
