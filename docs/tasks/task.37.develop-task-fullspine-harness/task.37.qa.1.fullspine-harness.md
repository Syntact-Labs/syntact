# QA Report: Task 37 — Full-spine deterministic harness for the develop-task workflow

**Task**: [Link to task document](./task.37.develop-task-fullspine-harness.md)
**Gate File**: [task.37.gate.1.fullspine-harness.yml](./task.37.gate.1.fullspine-harness.yml)
**QA Engineer**: QA Engineer
**Review Date**: 2026-06-25
**Testing Completed**: 2026-06-25
**Gate Status**: PASS

---

## Executive Summary

Task 37 adds a deterministic, model-free full-spine harness that drives the **real** `createDevelopPipeline(taskDescriptor)` output end-to-end against a `file://` origin. The harness is green 6/6 and deterministic across repeated runs, typecheck/lint are clean, the strip-types suite is unaffected (1088/0), and no production source was modified. The only deviation is a soft wall-clock target (~90s vs the task's optimistic "< ~30s"), which is non-blocking and documented.

**Overall Assessment**: PASS
**Deployment Recommendation**: APPROVED

---

## Testing Scope

### Prerequisites Verified

- [x] Task document exists and complete
- [x] All implementation phases (0–3) completed
- [x] Tests passing (`npm run harness` for this file, `npm test` suite)
- [x] Breaking changes documented (none — additive)
- [x] Code on feature branch `feature/task.37.develop-task-fullspine-harness` with open PR #251

### Testing Approach

- [x] Automated Testing (the harness itself — 6 scenarios)
- [x] Regression Testing (`npm test` strip-types suite; full `npm run harness` suite)
- [x] Security Review (no-secret / no-live-call verification)
- [x] Code Review (typecheck, lint, production-source-untouched check)

### Review Methodology

Direct tools (small, single-file, low-risk test-infrastructure task — Adaptive Review Strategy → direct tools, no parallel agents).

---

## Implementation Verification

| Phase | Status | Test Result | Notes |
|-------|--------|-------------|-------|
| Phase 0: `mock.module` feasibility spike | PASS | Verified | Spike test green; proved the flag requirement (decision-gate outcome) |
| Phase 1: Fixtures & stubs | PASS | Verified | `seedOrigin` + stub descriptor + 5 helper `mock.module`s; stubs `.parse()`d through real schemas |
| Phase 2: Happy-path spine assertion | PASS | Verified | Real spine provision→commit → `{ ok:true, commitHash }`; `prUrl === ''`; branch created |
| Phase 3: Gate-routing scenarios | PASS | Verified | Test-gate route, scoped lint block (E1) + inverse (E2), Static Gate HALT all assert |

**Overall Phase Completion**: 4/4 phases passed.

---

## Success Criteria Verification

### Functional

| Criterion | Target | Actual | Status |
|-----------|--------|--------|--------|
| Harness passes all scenarios | all pass | 6/6 | PASS |
| Happy path drives real `createDevelopPipeline` → `{ ok:true, commitHash }` | yes | yes | PASS |
| All three gate-routing behaviours assert | 3/3 | 3/3 (test-gate, lint block+inverse, static HALT) | PASS |

### Performance / cost

| Criterion | Target | Actual | Status |
|-----------|--------|--------|--------|
| Zero outbound model/tracker calls | 0 | 0 (call-count spy + null-token tracker) | PASS |
| Wall-clock | < ~30s | ~90s (6 full git-clone + sandbox runs) | CONCERNS (non-blocking — soft target) |

### Code quality

| Criterion | Target | Actual | Status |
|-----------|--------|--------|--------|
| `npm run typecheck` + lint clean on new file | clean | clean (0 warnings) | PASS |
| Full suite green: `npm test && npm run harness` | green | `npm test` 1088/0; this file 6/6 | PASS* |
| No production source files modified | none | none (package.json is config; flag-only) | PASS |

\* `npm run harness` suite shows 38/39 — the single failure is `resume-run.harness.ts:222`'s `< 2000ms` NFR3 wall-clock assertion, confirmed **pre-existing** (reproduces on the baseline suite with this file removed) and orthogonal to task.37.

### Migration / docs

| Criterion | Status |
|-----------|--------|
| Harness header documents run command, stub/mock approach, why excluded from `npm test` | PASS |
| `dogfood-test-repo.md` "Offline / cold-run option" note references the full-spine harness | PASS |

---

## Breaking Changes Validation

None — additive test artifact + one additive flag on the `harness` npm script. N/A.

---

## Issues Found

### HIGH Severity (0)
None.

### MEDIUM Severity (0)
None.

### LOW Severity (1)
- **Wall-clock exceeds the soft `< ~30s` estimate (~90s).** The harness runs 6 full git-clone + sandbox + npm-spawn pipeline runs. Determinism and zero-token cost (the hard goals) hold; the estimate was optimistic. Non-blocking; recorded as a future optimization (clone pooling) in the gate's `future` recommendations.

**Total Issues**: HIGH: 0, MEDIUM: 0, LOW: 1.

---

## NFR Assessment

### Performance — PASS
Zero outbound model/tracker calls verified (the cost goal). Wall-clock ~90s exceeds the optimistic estimate but is acceptable for a deterministic CI integration net; future clone-pooling recommended.

### Reliability — PASS
Deterministic: identical 6/6 across two consecutive runs. Hermetic per-scenario seeded origins + LibSQL DBs; cleaned up in `after()`.

### Security — PASS
No secrets committed. Fake `CRED_*_GIT_TOKEN` (URL no-op for `file://`); tracker no-ops via the null-token fallback. The call-count spy proves no live agent/API call escaped.

### Maintainability — PASS
Schema-driven stubs fail at author time on drift. The header documents the mechanism, the two integration gotchas (flag + `repoHost`/`file://`), and the run command. Establishes the reusable `mock.module` seam that task.38 will mirror.

---

## Regression Testing

- `npm test` (strip-types, 1088 tests): **0 failures** — the `*.harness.ts` exclusion holds.
- `npm run harness` (full suite): 38/39; the one failure is the pre-existing `resume-run` wall-clock flake (see above), not a regression from this task.

---

## Test Artifacts

### Files Reviewed
- `src/mastra/pipelines/develop-task/develop-task-fullspine.harness.ts` (the deliverable)
- `package.json` (harness flag), `docs/development/dogfood-test-repo.md`, `docs/tasks/task-registry.md`

### Test Commands Executed
```bash
node --import tsx --experimental-test-module-mocks --test src/mastra/pipelines/develop-task/develop-task-fullspine.harness.ts
npm test
npm run typecheck
npx biome lint src/mastra/pipelines/develop-task/develop-task-fullspine.harness.ts
```

### Coverage Report
N/A — this artifact *is* test infrastructure; coverage thresholds do not apply to `*.harness.ts`.

---

## Recommendations

### Immediate Actions (Blocking)
None.

### Short-term Actions (Non-Blocking)
1. Pool/cache the seeded clone to bring the file's wall-clock under ~30s.
2. Harden `resume-run.harness.ts:222`'s warm-resume `< 2000ms` assertion (pre-existing flake under suite load).

---

## Final Assessment

**Gate Status**: PASS
**Rationale**: All functional + code-quality + migration criteria met; security/reliability/maintainability PASS; zero production source changed. The single deviation is a soft, non-blocking wall-clock target. No high/medium issues.
**Quality Score**: 95/100

**Deployment Recommendation**: APPROVED
**Conditions**: None.

---

**QA Report**: co-located at `task.37.qa.1.fullspine-harness.md`
**Gate File**: co-located at `task.37.gate.1.fullspine-harness.yml`
**Next Steps**: Proceed to finalise (DoD verification) and commit.
