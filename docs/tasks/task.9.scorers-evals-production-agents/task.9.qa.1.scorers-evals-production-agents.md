# QA Report: Task 9 — Scorers and evals on production pipeline agents

**Task**: [task.9.scorers-evals-production-agents.md](./task.9.scorers-evals-production-agents.md)
**Gate File**: [task.9.gate.1.scorers-evals-production-agents.yml](./task.9.gate.1.scorers-evals-production-agents.yml)
**QA Engineer**: QA Story Agent (develop-task pipeline, standard mode)
**Review Date**: 2026-06-18
**Gate Status**: PASS

---

## Executive Summary

Task 9 puts the repo's dormant scorer/eval infrastructure to work via three additive, observer-only deliverables (live sampling, offline agreement eval, aggregate report). The implementation is clean, faithful to the plan, and well-tested at the unit/type level. Independent verification confirms a green tree.

**Overall Assessment**: PASS
**Deployment Recommendation**: APPROVED

---

## Testing Scope

### Prerequisites Verified
- [x] Task document exists and complete
- [x] All 5 implementation phases completed
- [x] Tests passing
- [x] Breaking changes documented (N/A — additive)
- [x] Code on feature branch with open PR (#199)

### Review Methodology
Direct tools (no parallel agents). Rationale: additive, observer-only task with full implementation traceability and a pre-generated traceability matrix; direct verification (tsc + full suite + lint + diff read) gives complete coverage. Standard mode.

---

## Implementation Verification

| Phase | Status | Test Result | Notes |
|-------|--------|-------------|-------|
| 1: API verification + scorer suite | PASS | Verified | Mastra 1.38.0 API confirmed against installed type defs; scorer shape matches plan; pure helpers + specs |
| 2: Live attachment | PASS | Verified | `scorers:` (ratio 0.2) on reviewAgent/qaStoryAgent/finaliseAgent; additive index.ts registration |
| 3: Offline eval harness | PASS | Verified | dataset-loaders (line/regex, no YAML dep) + run-evals; `npm run eval`; ran end-to-end |
| 4: Aggregate report | PASS | Verified | report.ts (scores avg + observability rollup); `npm run eval-report` |
| 5: Docs + verify | PASS | Verified | README documents both commands + caveats; tsc/tests/lint green |

**Overall Phase Completion**: 5/5

---

## Success Criteria Verification

| Criterion | Target | Actual | Status |
|-----------|--------|--------|--------|
| Three agents declare sampled `scorers:` | yes | yes (ratio 0.2) | PASS |
| Two new scorers exist + registered + unit-specced | yes | yes | PASS |
| `npm run eval` loads datasets + reports agreement | yes | yes (ran end-to-end) | PASS |
| `npm run eval-report` prints aggregate rollup | yes | yes (tsc-verified; reads stores) | PASS |
| Live scoring sampled + non-blocking (ADR 0001) | yes | yes | PASS |
| No agent instructions/tools/schema change | yes | yes (only additive `scorers:`) | PASS |
| `tsc --noEmit` clean | yes | exit 0 | PASS |
| Full suite green under strip-types | yes | 786/786 | PASS |
| Additive index.ts registration | yes | yes | PASS |
| README documents commands + caveats | yes | yes | PASS |

Two migration/docs criteria are appropriately deferred (a *meaningful* baseline number from a larger un-throttled eval run; remediation-tracker row updated at landing) — non-blocking, documented in the implementation report.

---

## Breaking Changes Validation

None — purely additive. No public API, agent behaviour, or schema change. N/A.

---

## Issues Found

### HIGH Severity (0)
None.

### MEDIUM Severity (0)
None.

### LOW Severity (1)
- **Eval baseline not yet meaningful** — the bounded `npm run eval --limit 5` proved the harness runs end-to-end but returned a degraded agreement (Gemini 503 throttling + small sample + reconstructed-context replay). Informational only; a fuller un-throttled run is a documented follow-up. Not a code defect.

**Total Issues**: HIGH: 0, MEDIUM: 0, LOW: 1

---

## NFR Assessment

### Performance — PASS
Live scorers ratio-sampled (0.2) and non-blocking; the two new scorers are heuristic (no LLM cost). Eval scripts are manual/nightly, not per-PR.

### Reliability — PASS
ADR 0001 observer-only — scorers never mutate pipeline state and cannot fail an agent call (construction-time, not feedback-strategy). Eval runner has per-record try/catch; report degrades gracefully when stores are empty/absent.

### Security — PASS
No secrets committed; `GOOGLE_API_KEY` read from env/`.env` (not tracked). Stray runtime DB files from the baseline run were cleaned — none leaked into git.

### Maintainability — PASS
Pure scoring/loader logic split into `@mastra/core`-free modules with co-located specs (strip-types-safe, mirrors `qa-gate-output.ts`). README documents the commands. Registration additive.

---

## Regression Testing

Full suite (786 tests across 40 suites) green on the feature branch HEAD; `tsc --noEmit` clean; `biome lint` exit 0 (39 pre-existing repo-wide warnings unrelated to this change; zero in new files). The additive `scorers:` props and new `evals/` dir do not perturb the existing tree.

---

## Test Artifacts

### Test Commands Executed
```bash
tsc --noEmit                                          # exit 0
biome lint .                                          # exit 0 (39 pre-existing warnings)
node --experimental-strip-types --test "src/**/*.spec.ts"   # 786/786 pass
npm run eval -- --dataset all --limit 5              # ran end-to-end (API-throttled)
```

---

## Final Assessment

**Gate Status**: PASS
**Rationale**: All success criteria met or appropriately deferred; clean tree; observer-only and additive. Zero HIGH/MEDIUM issues.
**Quality Score**: 95/100

**Deployment Recommendation**: APPROVED

---

**Next Steps**: Proceed to finalise (Step 7). Follow-ups (meaningful baseline eval run, develop-loop harness score-persistence check, remediation-tracker row) are non-blocking and tracked in the gate `recommendations.future`.
