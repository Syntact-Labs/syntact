# QA Report: Task 36 — Changed-file Lint Scoping

**Task**: [Link to task document](./task.36.changed-file-lint-scoping.md)
**Gate File**: [task.36.gate.1.changed-file-lint-scoping.yml](./task.36.gate.1.changed-file-lint-scoping.yml)
**QA Engineer**: QA Engineer
**Review Date**: 2026-06-25
**Testing Completed**: 2026-06-25
**Gate Status**: PASS

---

## Executive Summary

Task 36 extends the task.34 Lint Gate so it can judge only the violations the current change introduced, via a generic `{{changed}}` token the repo declares in its `lintCommandOverride`. The implementation is clean, fully tested (20 unit + 6 harness scenarios), additive (no breaking changes), and preserves the genericity guard (no product/tool strings in `pipeline/`). All success criteria trace to passing tests.

**Overall Assessment**: PASS
**Deployment Recommendation**: APPROVED

---

## Testing Scope

### Prerequisites Verified
- [x] Task document exists and complete
- [x] All implementation phases completed (3/3)
- [x] Tests passing
- [x] Breaking changes documented (None — additive)
- [x] Code on feature branch `feature/task.36.changed-file-lint-scoping` with open PR #247

### Testing Approach
- [x] Automated Testing (unit + harness integration)
- [x] Code Review
- [x] Regression Testing (full strip-types suite — byte-equivalence path)

### Review Methodology
Direct tools (standard mode). Rationale: focused 3-phase task within a single module area (`src/mastra/pipeline/`), Low/Medium risk, pure-helper + single-wiring-site change — direct verification gives sufficient coverage without parallel agents. Traceability matrix consulted (`.summaries/qa-traceability-matrix.md`).

---

## Implementation Verification

| Phase | Status | Test Result | Notes |
|-------|--------|-------------|-------|
| Phase 1: Changed-file detection + substitution | PASS | Verified | `gates/lint-scope.ts` — pure, strip-types-safe, zero imports; `changedLintFiles`, `substituteChangedToken` (+ `hasChangedToken`, `stripChangedToken`). 20 unit tests. |
| Phase 2: Step 2e wiring + DoD policy | PASS | Verified | `qa-loop-body-step.ts` reads `state.baseBranch`, runs base-relative diff via injected runner, substitutes; safe-degrade forces advisory. `work-item-dod.ts` documents the token + opt-in. |
| Phase 3: Tests | PASS | Verified | `lint-scope.spec.ts` (20) + harness Scenario E1–E6 (block / no-block / SKIP / degrade / over-cap / no-token byte-equivalence). |

**Overall Phase Completion**: 3/3 phases passed.

---

## Success Criteria Verification

### Functional

| Criterion | Target | Actual | Status | Notes |
|-----------|--------|--------|--------|-------|
| `{{changed}}` override + `failOnLint:true` → violation in changed file → synthesized QaGate + skipJudge → qaFixAgent | Yes | Yes | PASS | Harness E1: scoped FAIL → `buildGateFromLintVerdict` schema-valid blocking gate. |
| Violation only in an unchanged file (debt) does not block | Yes | Yes | PASS | Harness E2: untouched file excluded from scope → linter never sees it → PASS. |
| Empty changeset → SKIP; diff error / unresolvable base → unscoped advisory | Yes | Yes | PASS | Harness E3 (empty → SKIP), E4 (diff fail/throw → strip token + advisory). |
| Changed set over cap → unscoped advisory | Yes | Yes | PASS | Harness E5 + unit `over-cap` / `default cap is 200`. |

### Code Quality

| Criterion | Target | Actual | Status | Notes |
|-----------|--------|--------|--------|-------|
| Scope helpers load under `--experimental-strip-types` | Yes | Yes | PASS | `lint-scope.spec.ts` runs directly under the strip-types runner. |
| Diff via injected runner (NFR9) | Yes | Yes | PASS | `runRepoCommand(sandbox,'git',…)` — no host `child_process`. |
| No product/tool strings in `src/mastra/pipeline/` | Yes | Yes | PASS | grep for biome/eslint/prettier/… in runtime files = none (token is the generic `{{changed}}`). |
| typecheck / lint clean | 0 errors | 0 errors | PASS | `tsc --noEmit` clean; `biome lint` clean on touched files (full-repo exit 0). |

---

## Breaking Changes Validation

### Breaking Change: None (additive)
Documented: Yes (task "Breaking Changes" = None — additive)
Migration Path Provided: N/A
Consumer Code Updated: N/A
Notes: Byte-equivalence verified by harness E6 (no `{{changed}}` token → no diff computed, whole-repo, blocking preserved) and the full strip-types suite (1088 pass). The shipped global default stays `failOnLint:false`; blocking is per-repo opt-in.

**Overall Breaking Changes Assessment**: PASS

---

## Issues Found

No HIGH, MEDIUM, or LOW issues identified.

**Total Issues**: HIGH: 0, MEDIUM: 0, LOW: 0

---

## NFR Assessment

### Performance — PASS
`hasChangedToken` guards the diff so tokenless repos pay nothing (byte-identical to task.34). `DEFAULT_CHANGED_FILE_CAP=200` bounds command-line length when `{{changed}}` expands. Scoped lint is strictly faster than whole-repo.

### Reliability — PASS
Comprehensive safe-degrade: diff non-zero exit, diff throw, unresolvable base, and over-cap all fall back to whole-repo + **forced advisory** (never false-block); empty changeset → SKIP. Rollback documented (remove token / `failOnLint:false`). Covered by E3/E4/E5.

### Security — PASS
No secrets; no new attack surface. Diff runs through the injected sandbox seam (NFR9), not host `child_process`. The changed-file list is passed as discrete command arguments to the repo-owned linter — no shell string interpolation in `pipeline/`.

### Maintainability — PASS
Pure, strip-types-safe helpers with a discriminated-union API and thorough JSDoc; DoD seam documented with a runnable example. Genericity guard preserved. 20 unit + 6 harness scenarios.

---

## Regression Testing

| Area | Result | Notes |
|------|--------|-------|
| Whole-repo / advisory path (task.34 behaviour) | PASS | Harness E6 + advisory default test (D) unchanged. |
| Full strip-types unit suite | PASS | 1088 pass / 0 fail. |
| qa-loop harness (A–E) | PASS | 11 pass / 0 fail. |

> Note: an unrelated `resume-run.harness.ts` NFR3 *timing* assertion flaked once under concurrent load during the full-harness run; it passes in isolation (3.7s) and is not affected by this task.

---

## Test Artifacts

### Files Reviewed
- `src/mastra/pipeline/gates/lint-scope.ts` (new)
- `src/mastra/pipeline/gates/lint-scope.spec.ts` (new)
- `src/mastra/pipeline/loops/qa-loop-body-step.ts` (Step 2e)
- `src/mastra/pipeline/loops/qa-loop-body-step.harness.ts` (Scenario E)
- `src/mastra/pipeline/state/work-item-dod.ts` (DoD seam docs)

### Test Commands Executed
```bash
node --experimental-strip-types --test src/mastra/pipeline/gates/lint-scope.spec.ts   # 20 pass
node --import tsx --test src/mastra/pipeline/loops/qa-loop-body-step.harness.ts        # 11 pass
tsc --noEmit                                                                            # clean
biome lint <touched files>                                                             # clean
npm test                                                                                # 1088 pass / 0 fail
```

### Coverage Report
Coverage not collected by the project's strip-types runner; coverage assessed by traceability — every success criterion maps to ≥1 passing test (see Success Criteria tables).

---

## Recommendations

### Immediate Actions (Blocking)
None.

### Short-term Actions (Non-Blocking)
1. Validate the scoped-blocking opt-in against a real target repo with lint debt before flipping any global default to `failOnLint:true` (explicitly out-of-scope here).
2. Consider the optional `lintFileGlobs?` DoD field (Risk #3) if mixed file types in the changed set prove problematic for a JS linter in practice.

---

## Final Assessment

**Gate Status**: PASS
**Rationale**: All success criteria met and traced to passing tests; additive with verified byte-equivalence; genericity guard and NFR9 preserved; no issues found.
**Quality Score**: 100/100

**Deployment Recommendation**: APPROVED
**Conditions**: None

---

**QA Report**: co-located at `task.36.qa.1.changed-file-lint-scoping.md`
**Gate File**: co-located at `task.36.gate.1.changed-file-lint-scoping.yml`
**Next Steps**: Proceed to `/finalise` (DoD verification) and merge PR #247.
