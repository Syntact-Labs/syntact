# QA Report: Task 83 — Format generated doc artifacts before the QA judge

**Task**: [task.83.format-artifacts-before-qa-judge.md](./task.83.format-artifacts-before-qa-judge.md)
**Gate File**: [task.83.gate.1.format-artifacts-before-qa-judge.yml](./task.83.gate.1.format-artifacts-before-qa-judge.yml)
**QA Engineer**: QA Engineer (develop-task pipeline, cycle 1)
**Review Date**: 2026-07-07
**Gate Status**: CONCERNS

---

## Executive Summary

The core fix is correct and well-tested: the pre-judge `formatGeneratedArtifacts` pass is placed immediately before the LLM judge (after all gate report-appends), reuses in-scope variables safely, and cannot throw or block (the seam swallows all errors). The Step 5b re-evaluate guard is correctly bounded by `MAX_QA_CYCLES` with a proper `resumeData` first-pass guard. One **medium** scope defect was found by the diff code review: the `FILENAME_TOKEN` regex in `isGeneratedArtifactFormatConcern` only recognizes `.md/.yaml/.yml`, so a format finding co-naming a consumer-source file with an artifact in a single issue evades the `isGeneratedArtifact` disqualifier — partially defeating the stated R2 scoping.

**Overall Assessment**: CONCERNS
**Deployment Recommendation**: CONDITIONAL (fix CR-1-1 before merge)

---

## Testing Scope

### Prerequisites Verified

- [x] Task document exists and complete
- [x] All 4 implementation phases completed (checkboxes ticked)
- [x] Tests passing (tsc clean; `npm test` 1533/0; `npm run harness` 61/0)
- [x] Breaking changes documented (None — justified)
- [x] Code on feature branch `feature/task.83.*` with open PR #359

### Review Methodology

Adaptive strategy override: **direct tools** — focused single-module bugfix (`src/mastra/pipeline/loops`), Low risk. Step 3b diff code review run as one read-only Explore subagent (the one parallel-agent exception). `code_review_blocking=true` supplied by the pipeline → high-confidence code-review bugs gate.

---

## Implementation Verification

| Phase | Status | Test Result | Notes |
| --- | --- | --- | --- |
| Phase 1 — Reproduce deterministically | PASS | Verified | Harness Scenario G + 8 spec cases reproduce → fix. |
| Phase 2 — Pre-judge format pass | PASS | Verified | Placed before the judge (after the Format Gate's own report appends); mirrors task.81 finalise pass. In-scope `sandbox`/`storyDirAbs`/`workingDir`; `run:null` no-op. |
| Phase 3 — Non-terminal format-only CONCERNS | CONCERNS | Partial | `isGeneratedArtifactFormatConcern` + Step 5b guard correct and bounded, but the FILENAME_TOKEN scope hole (CR-1-1) narrows disqualification incorrectly. |
| Phase 4 — Docs + verification | PASS | Verified | Runbook note added; registry reconciled. Live real-token run deferred (documented). |

**Overall Phase Completion**: 4/4 implemented; Phase 3 has one medium refinement.

---

## Success Criteria Verification

| Criterion | Target | Actual | Status |
| --- | --- | --- | --- |
| `formatGeneratedArtifacts` runs before the judge | Yes | Yes (before `qaStoryAgent`) | PASS |
| No `concerns-unfixable` at cycle 1 for artifact format-only CONCERNS | Yes | Yes (Step 5b), but scope hole for co-named source | CONCERNS |
| No added token cost on happy path | Yes | Yes (deterministic pass) | PASS |
| tsc clean; lint clean; suite green | Yes | Yes (1533/0; 61/0; tsc/lint clean) | PASS |
| New specs cover reproduce→fix | Yes | Yes (+8 cases; Scenario G) | PASS |
| Runbook updated | Yes | Yes | PASS |
| Registry reconciles | Yes | Yes (🔄 In Progress) | PASS |
| Live dogfood acceptance (DeepSeek + Google) | ≥5/6 | Deferred (manual) | N/A (deferred) |

---

## Breaking Changes Validation

None declared. Verified: internal reordering + scoped classification refinement; no schema/contract/CLI change; already-clean runs byte-identical (pre-judge pass is a no-op). **PASS.**

---

## Issues Found

### MEDIUM Severity Issues (1)

**Issue: FILENAME_TOKEN extension gap masks consumer-source format failures**
- **Severity**: MEDIUM · **Category**: Correctness / scope-safety · **ID**: CR-1-1
- **Observation**: `FILENAME_TOKEN` (`/[\w.-]+\.(?:md|ya?ml)\b/gi`) only captures `.md/.yaml/.yml`. A finding naming both a source file and an artifact in one issue matches only the artifact token, so `files.every(isGeneratedArtifact)` returns true and Step 5b treats a real consumer-source format failure as non-terminal.
- **Impact**: Partially defeats R2 (the leniency could mask a genuine source format failure). Bounded (only when co-named in one finding), but real.
- **Recommendation**: Broaden `FILENAME_TOKEN` to capture all filename-like tokens (any extension) so a non-artifact file is seen and rejected; add a co-named-file spec case.

### LOW Severity Issues (2)
- Dead `|format:check` alternative in `FORMAT_SIGNAL` (`\bformat\b` already matches at the `:` word boundary) — remove.
- Step 5b `setState` omits `priorQaFixFilesModified` set by the Step 12 continue path — set it (`= qaFixFilesModified`, `[]`) for parity/efficiency. Not a state-drop bug (guarded by `...resolved` + cycle≥2 read).

**Total Issues**: HIGH: 0, MEDIUM: 1, LOW: 2

---

## NFR Assessment

- **Performance — PASS**: pre-judge pass deterministic/zero-token; no-op on clean tree / `detectFormatter → none`; Step 5b bounded.
- **Reliability — PASS**: seam swallows all errors (best-effort); Step 5b continue bounded by `MAX_QA_CYCLES` (cycle 5 falls through to the normal terminal); no infinite-loop / stall risk.
- **Security — PASS**: no auth/crypto/secret surface; no new dependency; formatter via existing sandbox seam.
- **Maintainability — CONCERNS**: well-documented and tested, but CR-1-1 narrows the predicate incorrectly.

---

## Code Review (Step 3b)

Adversarial diff review (Explore subagent) over `origin/develop...HEAD`. Placement, no-op/throw safety, boundedness and resume-guard of the new call + Step 5b confirmed correct.

**Correctness bugs (1):**
- [medium/high] `src/mastra/pipeline/loops/qa-loop-check.ts:130` — FILENAME_TOKEN only matches `.md/.yaml/.yml`; a co-named consumer-source file evades disqualification → **promoted to gate `top_issues` (CR-1-1)** via `code_review_blocking`.

**Cleanups (2):**
- `qa-loop-check.ts:127` — dead `|format:check` alternative in FORMAT_SIGNAL → drop.
- `qa-loop-body-step.ts:1346` — Step 5b setState omits `priorQaFixFilesModified` → set for parity with Step 12.

---

## Regression Testing

Full `npm test` (1533/0) and `npm run harness` (61/0) green — no regressions in the QA-loop, gate, or format-artifact suites. `tsc --noEmit` clean; biome lint clean on changed files. Already-clean-run byte-identity preserved (no-op pass).

---

## Test Artifacts

- **Files reviewed**: `qa-loop-body-step.ts`, `qa-loop-check.ts`, `qa-loop-check.spec.ts`, `qa-loop-body-step.harness.ts`, `format-artifacts.ts`, runbook, registry.
- **Commands**: `tsc --noEmit`; `npm test`; `npm run harness`; `biome format/lint`.

---

## Final Assessment

**Gate Status**: CONCERNS
**Rationale**: Core fix correct and well-covered; one medium scope-safety defect (CR-1-1) plus two low cleanups. No high-severity/blocking issues; no test failures.
**Quality Score**: 90/100
**Deployment Recommendation**: CONDITIONAL — fix CR-1-1 before merge.

**Next Steps**: qa-fix cycle 1 — broaden `FILENAME_TOKEN` + add co-named-file spec case (CR-1-1); apply the two low cleanups; re-review.
