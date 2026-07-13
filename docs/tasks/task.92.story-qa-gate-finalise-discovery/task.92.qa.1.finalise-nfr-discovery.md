# QA Report: Task 92 — story QA gate finalise discovery (NFR parity)

**Task**: [task.92.story-qa-gate-finalise-discovery.md](./task.92.story-qa-gate-finalise-discovery.md)
**Gate File**: [task.92.gate.1.finalise-nfr-discovery.yml](./task.92.gate.1.finalise-nfr-discovery.yml)
**QA Engineer**: QA Engineer (develop-task pipeline Step 5/8)
**Review Date**: 2026-07-09
**Gate Status**: PASS

---

## Executive Summary

Task 92 fixes a develop-story finalise defect where the NFR DoD dimension reported `NEEDS_MANUAL_REVIEW — no .gate.*.yml found` while the identical task run reported `nfr:PASS`. The fix parses the gate's `nfr_validation` block (previously never parsed) and overrides `out.dimensions.nfr = checkNfrValidation(gate)` deterministically — mirroring the established task.57 `ac` override and reusing the pre-existing (but unwired) `checkNfrValidation`. Change is small, well-tested, advisory-only, and carries no breaking changes.

**Overall Assessment**: PASS
**Deployment Recommendation**: APPROVED

---

## Testing Scope

### Prerequisites Verified

- [x] Task document exists and complete
- [x] All 3 implementation phases completed and checkboxes ticked
- [x] Tests passing
- [x] Breaking changes: none (documented)
- [x] Code on feature branch `feature/task.92.story-qa-gate-finalise-discovery` with open PR #381

### Testing Approach

- [x] Automated Testing (unit — 19 tests in the affected spec; full suite 1578/1578)
- [x] Regression Testing (full `npm test`)
- [x] Code Review (Step 3b — adversarial diff review)

### Review Methodology

Direct tools (small task: single module `pipeline/steps`, Low risk, focused deterministic change) + one Step 3b Explore code-review subagent. Adaptive strategy: direct-tools. Traceability mapper pre-step attempted but returned no matrix → internal mapping used (logged).

---

## Implementation Verification

| Phase | Status | Test Result | Notes |
|-------|--------|-------------|-------|
| Phase 1: Reproduce & isolate | PASS | Verified | Concluded hypothesis B — gate persisted + deterministically bound; `parseGateYaml` never parsed `nfr_validation`; `nfr` dimension never overridden (unlike `ac`). |
| Phase 2: Fix | PASS | Verified | `parseNfrValidation` + `parseGateYaml` populates `nfr_validation`; `finalise-step.ts` overrides `out.dimensions.nfr = checkNfrValidation(gate)`. Mirrors task.57 `ac`. |
| Phase 3: Parity spec | PASS | Verified | +7 regression tests; deterministic parity proof. Live dogfood confirmation deferred (documented). |

**Overall Phase Completion**: 3/3 phases passed.

---

## Success Criteria Verification

| Criterion | Target | Actual | Status |
|-----------|--------|--------|--------|
| Story run persists discoverable `story.*.gate.*.yml` | Yes | Confirmed persisted (Phase 1); fix makes finalise consume its `nfr_validation` | PASS |
| Story finalise assesses NFR (no missing-artifact `NEEDS_MANUAL_REVIEW`) | Yes | Round-trip parity spec: story-named gate ⇒ `nfr:PASS` | PASS |
| Parity in a single `--kind all` live cycle | Yes | Deferred (fixture-driven proof; confirmatory only) | CONCERNS→advisory (deferred, non-blocking) |
| `npm test` / `typecheck` / `lint` green + regression spec | Green | 1578/1578; typecheck/lint/format clean; +7 tests | PASS |

Code quality: TypeScript 0 errors, biome lint 0 errors (pre-existing warnings only), format clean.

---

## Breaking Changes Validation

None. The fix restores an assessment that was meant to work; gate file naming/schema unchanged. Advisory-only — acceptance stays gate-authoritative (`acceptByGate`). **Overall Breaking Changes Assessment: PASS (N/A).**

---

## Issues Found

**Total Issues**: HIGH: 0, MEDIUM: 0, LOW: 0. No bug reports required.

---

## NFR Assessment

### Performance — PASS
Trivial parse cost on an already-loaded gate file. The applied cleanup replaced 4 per-iteration regex compilations + full-text scans with a single global `matchAll` pass.

### Reliability — PASS
Deterministic; no LLM in the NFR value. 7 regression tests lock behaviour incl. edge cases (verdict-only ⇒ NEEDS_MANUAL_REVIEW; FAIL domain ⇒ FAIL, no masking; CONCERNS parsed). Advisory-only.

### Security — PASS
No auth/crypto/secret surface; line-based parsing of a pipeline-written gate file; no new attack surface.

### Maintainability — PASS
Mirrors the established task.57 `computeAcDimension` override; reuses existing `checkNfrValidation`; thorough comments; no agent-instruction churn; net complexity reduced.

---

## Code Review

From Step 3b (adversarial diff review; advisory + `code_review_blocking=true`). The single-source review verified the regex matches `serializeGateYaml`'s exact output, escaped-quote/backslash round-trips, null/missing/CONCERNS/FAIL handling, verdict-only fallback, and that no FAIL/CONCERNS domain can be masked.

**Correctness bugs (0):** None identified.

**Cleanups (1 — applied):**
- `finalise-deterministic.ts:parseNfrValidation` — regex recompiled per loop iteration (4× `new RegExp` + 4 full-text scans). → **Applied**: hoisted a module-level `NFR_DOMAIN_RE` with domain alternation + single `matchAll` pass. Re-verified: 19/19 spec, typecheck, lint, format all green.

No finding was promoted to a gate `top_issues` entry (0 high-confidence bugs).

---

## Regression Testing

Full `npm test` — **1578/1578 pass, 0 fail**. No regressions in the finalise/gate suite or elsewhere.

---

## Test Artifacts

### Files Reviewed
- `src/mastra/pipeline/steps/finalise-deterministic.ts`
- `src/mastra/pipeline/steps/finalise-step.ts`
- `src/mastra/pipeline/steps/finalise-deterministic.spec.ts`
- `src/mastra/agents/shared/finalise-output.ts` (`checkNfrValidation` — reused)
- `src/mastra/agents/shared/qa-gate-output.ts` (`serializeGateYaml` — format source)

### Test Commands Executed
```bash
npm run typecheck                                   # 0 errors
npx tsx --test .../finalise-deterministic.spec.ts   # 19/19
npm test                                            # 1578/1578
npm run lint ; biome format <changed files>         # clean
```

### Coverage
Targeted deterministic module fully exercised by the 19 co-located tests (incl. 7 new for `nfr_validation`).

---

## Recommendations

### Immediate Actions (Blocking)
None.

### Short-term Actions (Non-Blocking)
1. Live `dogfood:cycle:story` (or `--kind all`) confirmation of the assessed `nfr` advisory — deferred post-merge (fix is fixture-driven/model-independent).

---

## Final Assessment

**Gate Status**: PASS
**Rationale**: All phases verified; all NFR domains PASS; 0 issues; full suite green; code review clean (cleanup applied). Deterministic, advisory-only, no breaking changes.
**Quality Score**: 100/100

**Deployment Recommendation**: APPROVED
**Conditions**: None

---

**QA Report**: `task.92.qa.1.finalise-nfr-discovery.md`
**Gate File**: `task.92.gate.1.finalise-nfr-discovery.yml`
**Next Steps**: Proceed to finalise (Step 7). Live dogfood confirmation is a documented post-merge follow-up.
