# QA Report: Task 116 - Configurable per-tier model fallback + MODEL_LOCAL_ONLY enforcement guard

**Task**: [task.116.model-tier-fallback-local-only-guard.md](./task.116.model-tier-fallback-local-only-guard.md)
**Gate File**: [task.116.gate.1.model-tier-fallback-local-only-guard.yml](./task.116.gate.1.model-tier-fallback-local-only-guard.yml)
**QA Engineer**: QA Engineer
**Review Date**: 2026-07-15
**Testing Completed**: 2026-07-15 (cycle 1); 2026-07-15 (cycle 2 re-review)
**Gate Status**: PASS (was CONCERNS after cycle 1; see Bug Resolution Summary)

---

## Executive Summary

All 3 implementation phases are complete and all 13 success criteria are met; the core resolver
change (fallback override seam + `MODEL_LOCAL_ONLY` guard) is well-tested (71 new/existing unit
tests, 1815/1815 full suite) and live-verified against real config permutations. One medium-severity
code-review finding (CR-1) was surfaced: the new `scripts/smoke-local-only.ts` deployment-gate
script is not resilient to `MODEL_LOCAL_ONLY` already being ambient in the shell at invocation —
it crashes instead of degrading gracefully in that specific case. This is a real gap in the new
script's own robustness, not a defect in the resolver/guard logic it exercises.

**Overall Assessment**: CONCERNS
**Deployment Recommendation**: CONDITIONAL — fix CR-1 before treating `smoke-local-only.ts` as an
unattended CI/CD gate; safe today for the documented interactive workflow (run before setting
`MODEL_LOCAL_ONLY=1`).

---

## Testing Scope

### Prerequisites Verified

- [x] Task document exists and complete
- [x] All implementation phases completed
- [x] Tests passing
- [x] Breaking changes documented (None — additive/opt-in)
- [x] Code on feature branch with open PR (#445)

### Testing Approach

- [x] Automated Testing (unit)
- [x] Manual/live verification (models:show, models:smoke-local-only against multiple configs)
- [x] Regression Testing
- [x] Code Review (Step 3b)
- [ ] Performance Testing (not applicable — pure config resolution)
- [ ] Security Review (no new attack surface; folded into NFR assessment)

### Review Methodology

Direct tools (task has 3 phases, single logical concern — model resolution + its deploy docs +
smoke tooling — even though it spans multiple directories) supplemented by the mandatory Step 3b
diff code review (full pass, `code_review_blocking=true` from the pipeline). No additional parallel
agents were needed beyond the traceability mapper and code reviewer — the change is small, additive,
and its own author's implementation report already documents live verification against every
scenario in the Testing Strategy.

---

## Implementation Verification

| Phase | Status | Test Result | Notes |
|-------|--------|-------------|-------|
| Phase 1: Core resolver — fallback override + `MODEL_LOCAL_ONLY` guard | PASS | Verified | `TIER_FALLBACK_ENV_VAR`, guard helpers, wired into `resolveTierModel`/`rawTierIdChain`/`resolveScorerModel`. 71/71 spec tests. |
| Phase 2: Deploy-time documentation | PASS | Verified | `model-provider-contract.md` §10, `.env.example`, `CHANGELOG.md` all present and accurate against the shipped code. |
| Phase 3: Local-only smoke script + `models:show` visibility | CONCERNS | Verified with 1 finding | `smoke-local-only.ts` and `show-models.ts` banner both work as documented; CR-1 (see Issues Found) is a robustness gap in the smoke script specifically. |

**Overall Phase Completion**: 3/3 phases implemented; 2/3 clean, 1/3 with a documented finding.

---

## Success Criteria Verification

### Functional

| Criterion | Target | Actual | Status | Notes |
|---|---|---|---|---|
| `MODEL_TIER_*_FALLBACK` overrides fallback only | Primary untouched | Verified (spec + live) | PASS | |
| `MODEL_LOCAL_ONLY=1` throws clear error for non-local entries | Named tier/scorer + id | Verified (spec + live crash test) | PASS | |
| `MODEL_LOCAL_ONLY=1` passes cleanly when fully local | No throw | Verified (spec + live) | PASS | |
| Unset/non-`'1'` is byte-identical to pre-task behavior | No regression | 1815/1815 full suite pass | PASS | |
| `models:show` + `models:smoke-local-only` surface guard state | Readable without source | Verified live | PASS (with CR-1 caveat on invocation-order robustness) | |

### Performance

Not applicable per the task's own scoping (pure config resolution, no benchmarkable hot path) —
target and actual both "no measurable regression," consistent with the change's shape.

### Code Quality

| Criterion | Target | Actual | Status | Notes |
|---|---|---|---|---|
| No `@mastra/core` runtime imports in `model-config.ts` | Type-only only | Confirmed — spec still loads under `--experimental-strip-types` | PASS | |
| Lint / typecheck / format:check on changed files | 0 errors | 0 errors (verified independently: `tsc --noEmit`, `biome lint`, `biome format`) | PASS | |
| Test coverage density matches existing file | Every new branch tested | 14 new tests, one per new branch/shape | PASS | |

### Migration

| Criterion | Target | Actual | Status | Notes |
|---|---|---|---|---|
| `CHANGELOG.md` entry | Present | Present, accurate | PASS | |
| Deploy contract documents both seams + walkthrough | Present | §10 present, correctly reordered per the eager-import discovery | PASS | |
| `.env.example` documents both vars | Present | Present, matches existing annotation density | PASS | |
| No consumer code changes required | Additive only | Confirmed — no pipeline agent imports touched | PASS | |

---

## Breaking Changes Validation

None declared, none found. The change is additive/opt-in throughout — confirmed by the
provider-neutrality regression test and the full 1815/1815 suite passing unmodified.

**Overall Breaking Changes Assessment:** PASS (N/A — none exist)

---

## Issues Found

### MEDIUM Severity Issues (1)

**Issue: `smoke-local-only.ts` crashes instead of reporting when `MODEL_LOCAL_ONLY` is already ambient**
- **Severity**: MEDIUM
- **Category**: Reliability
- **Bug Report**: [task.116.bug.1.smoke-script-eager-import-crash.md](./task.116.bug.1.smoke-script-eager-import-crash.md)
- **Observation**: `MODEL_LOCAL_ONLY=1 node --experimental-strip-types scripts/smoke-local-only.ts`
  throws an unhandled exception at `model-config.ts:314` instead of printing the intended per-tier
  report. Root cause: the static `import` line's eager module-level evaluation runs before the
  script's own `process.env.MODEL_LOCAL_ONLY = '1'` assignment, so if the var is already ambient,
  `model-config.ts`'s eager exports (`codeModelConfig` etc.) throw first.
- **Impact**: Low-frequency (only hit if a deployer runs the smoke script *after* already exporting
  the flag, contrary to the documented order) but real — a confusing crash instead of the tool's
  intended graceful report, undermining trust in the smoke script as an unattended gate.
- **Recommendation**: Dynamic `await import(...)` after explicitly clearing
  `process.env.MODEL_LOCAL_ONLY`, so the script is robust to invocation order rather than dependent
  on documentation discipline alone.
- **Priority**: P2 (fix before relying on this script as an unattended CI/CD gate)

**Total Issues**: HIGH: 0, MEDIUM: 1, LOW: 0

---

## NFR Assessment

### Performance — PASS
Not applicable to this task's scope; no hot path or per-request cost introduced. The guard runs a
handful of string-prefix checks at module load / resolve time only.

### Reliability — CONCERNS
`resolveTierModel`/`resolveScorerModel`'s fail-fast guard behavior is correct and intentional (an
explicit design goal of the task, documented in its Risk Assessment). The CONCERNS rating is scoped
specifically to `scripts/smoke-local-only.ts`'s own resilience gap (CR-1) — the mitigation tool
meant to help deployers validate safely is itself not fully robust to the failure mode it exists to
catch.

### Security — PASS
No new attack surface. `apiKey` masking in `models:show` output is unaffected. The guard only
inspects already-resolved config shape (prefix classification), no external input.

### Maintainability — PASS
71 tests (14 new) give dense coverage of every new branch; the module's top-level JSDoc was updated
to describe the new seams rather than left stale; the co-located plan file and task doc both
transparently document the eager-export tradeoff this QA pass independently rediscovered via code
review — a good sign the original implementation reasoning was sound, just not (yet) fully
hardened in the smoke script itself.

---

## Code Review

Full diff pass (`code_review_blocking=true`, ~2200-line diff, first review — full branch scope).

**Correctness bugs (1):**
- [medium/high] `scripts/smoke-local-only.ts:18` — If `MODEL_LOCAL_ONLY=1` is already ambient before
  this script runs, the eager module-level exports in `model-config.ts` throw during the hoisted
  `import`, before the script's own per-tier `try/catch` ever executes → convert to a dynamic
  `await import()` after explicitly clearing `process.env.MODEL_LOCAL_ONLY`.

**Cleanups (0):** None identified.

CR-1 was promoted to the gate `top_issues[]` (category: bug, confidence: high, `code_review_blocking:
true` from the pipeline run-level override) — deterministic gate rule 2 (any `severity: medium` →
CONCERNS) applies.

---

## Regression Testing

- Full repo test suite (1815 tests, 169 suites): 0 failures. Includes the pre-existing
  `'provider-neutrality: the committed default resolution is byte-identical'` test, confirming no
  existing pipeline agent's model resolution changed.
- `npm run sync-registry`: registries in sync after the task's own status transitions
  (`planned` → `in progress` → `ready for review`).
- Pre-push gate (typecheck → lint → sync-registry --check → test) passed clean on both pushes in
  this branch's history.

**Overall**: PASS — no regressions in adjacent areas.

---

## Test Artifacts

### Files Reviewed

- `src/mastra/agents/model-config.ts`, `model-config.spec.ts`
- `scripts/smoke-local-only.ts`, `scripts/show-models.ts`
- `docs/deployment/model-provider-contract.md`, `.env.example`, `CHANGELOG.md`, `package.json`

### Test Commands Executed

```bash
node --experimental-strip-types --test src/mastra/agents/model-config.spec.ts   # 71/71
npm test                                                                          # 1815/1815
./node_modules/.bin/tsc --noEmit                                                  # clean
./node_modules/.bin/biome lint <changed files>                                   # clean
./node_modules/.bin/biome format <changed files>                                 # clean
MODEL_LOCAL_ONLY=1 node --experimental-strip-types scripts/smoke-local-only.ts   # reproduces CR-1
```

### Coverage Report

Not separately instrumented (this repo's `node --test` run does not emit a coverage percentage);
branch coverage assessed qualitatively — every new conditional in the guard/fallback-override logic
has at least one direct assertion (confirmed by reading `model-config.spec.ts`'s new `describe`
blocks against `model-config.ts`'s new branches 1:1).

---

## Recommendations

### Immediate Actions (Blocking)

1. Fix CR-1 (P2): dynamic import + explicit `MODEL_LOCAL_ONLY` clear in
   `scripts/smoke-local-only.ts`.

### Short-term Actions (Non-Blocking)

None identified.

---

## Final Assessment (Cycle 1)

**Gate Status**: CONCERNS
**Rationale**: Core implementation is complete, correct, and well-tested; one medium-severity,
high-confidence code-review finding in the new smoke script's own resilience routes this to
`qa-fix` per the pipeline's code-review-and-fix loop.
**Quality Score**: 90/100

**Deployment Recommendation**: CONDITIONAL
**Conditions**: Fix CR-1 before relying on `smoke-local-only.ts` as an unattended CI/CD gate.

---

## Bug Resolution Summary (Cycle 2 Re-Review — 2026-07-15)

**Scope**: Re-review scoped to files changed since the cycle-1 gate (`git log --since=<gate.1
updated>`) — effectively just `scripts/smoke-local-only.ts` (the QA/bug/gate artifacts themselves
are not reviewable code).

### CR-1 / task.116.bug.1 — Verification

- **Fix applied**: `scripts/smoke-local-only.ts` switched from a static `import` to a dynamic
  `await import(...)` executed after explicitly `delete process.env.MODEL_LOCAL_ONLY`, so the eager
  module-level exports in `model-config.ts` always evaluate guard-free regardless of the caller's
  ambient shell state.
- **Verification performed**:
  1. Re-ran the exact repro command
     (`MODEL_LOCAL_ONLY=1 node --experimental-strip-types scripts/smoke-local-only.ts`) — now prints
     a clean per-tier `❌` report and exits 1, no unhandled exception.
  2. Re-ran the fully-local regression config — still passes clean, exit 0, unchanged behavior.
  3. Dispatched an independent Explore-agent re-review (fresh instance, no memory of the original
     finding) scoped to the diff of just this file — **zero findings**, and the agent independently
     re-verified the fix live (same repro command, `tsc --noEmit`, `biome lint`) before returning.
  4. Full repo test suite: 1815/1815 pass, 0 fail.
- **Status**: **Closed** — `task.116.bug.1.smoke-script-eager-import-crash.md` updated to `Ready for
  QA` by dev, verified and closed by this re-review.

### Updated Gate

`task.116.gate.1.model-tier-fallback-local-only-guard.yml` updated in place (single trivial fix,
fully re-verified — no new gate file warranted): `gate: CONCERNS → PASS`, `top_issues[0].status:
closed`, `nfr_validation.reliability: CONCERNS → PASS`, `quality_score: 90 → 100`,
`deployment_readiness: CONDITIONAL → APPROVED`.

---

## Final Assessment (Cycle 2 — Current)

**Gate Status**: PASS
**Rationale**: CR-1 fixed and independently re-verified with zero new findings; all other
Success Criteria, phases, and NFRs remain clean from cycle 1.
**Quality Score**: 100/100

**Deployment Recommendation**: APPROVED
**Conditions**: None.

---

**QA Report**: co-located at `task.116.qa.1.model-tier-fallback-local-only-guard.md`
**Gate File**: co-located at `task.116.gate.1.model-tier-fallback-local-only-guard.yml`
**Next Steps**: Proceed to `/finalise`.
