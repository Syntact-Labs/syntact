# QA Report: Task 87 — QA gate-decision determinism: study + reduction

**Task**: [task.87.qa-gate-determinism-study-and-reduction.md](./task.87.qa-gate-determinism-study-and-reduction.md)
**Gate File**: [task.87.gate.1.qa-gate-determinism-study-and-reduction.yml](./task.87.gate.1.qa-gate-determinism-study-and-reduction.yml)
**QA Engineer**: QA Engineer
**Review Date**: 2026-07-08
**Gate Status**: PASS

---

## Executive Summary

Task.87 delivers an isolated judge-replay determinism study and a `temperature: 0` pin on the QA judge. All 3
phases are complete, all success criteria are met with committed evidence, and the code review found no
correctness bugs (2 low-severity advisory cleanups, both applied). The pin propagates and drives the
`PASS↔CONCERNS` flip to zero while preserving every non-acceptance (non-suppression hard gate holds).

**Overall Assessment**: PASS
**Deployment Recommendation**: APPROVED

---

## Testing Scope

### Prerequisites Verified
- [x] Task document exists and complete
- [x] All implementation phases completed (3/3, checkboxes ticked)
- [x] Tests passing (1567 unit tests)
- [x] Breaking changes documented (None)
- [x] Code on feature branch with open PR (#368)

### Review Methodology
Direct tools (standard mode) + one read-only Explore diff code-review subagent (Step 3b, `code_review_blocking=true`).
Task is 2-module (`src/mastra/pipeline/loops`, `scripts/e2e`), Low-risk, measurement-shaped — direct tools give sufficient coverage.

---

## Implementation Verification

| Phase | Status | Test Result | Notes |
|-------|--------|-------------|-------|
| Phase 1 — Quantify (live study) | PASS | Verified | `judge-replay.ts` + pure core (13 tests) + 3 fixtures; 11 trend rows; study write-up. |
| Phase 2 — Reduce (temperature pin) | PASS | Verified | 2a: `modelSettings:{temperature:0}` at the single judge call site. 2b (re-vote): N/A — 2a sufficient. |
| Phase 3 — Validation & docs | PASS | Verified | typecheck/lint/format/tests green; NOTE 4 + study doc + registry row. |

**Overall Phase Completion**: 3/3 passed.

---

## Success Criteria Verification

| Criterion | Target | Actual | Status |
|-----------|--------|--------|--------|
| Phase 1 study committed (N≥5 × ≥2 models × 2 fixtures + breakdown) | Yes | N=5 × 2 models × 3 fixtures; 11 trend rows; study §4 | PASS |
| Phase 2 drives PASS↔CONCERNS flip to zero | flip→0 | gemini borderline 0.20→0.00 at temp 0 | PASS |
| format:check / lint / typecheck / unit tests | green | 1567 tests pass; typecheck+lint+format(changed) clean | PASS |
| Non-suppression: every substantive case still non-accepts | allNonAccept | true in every cell, before & after | PASS |
| QA/model docs updated (pin + rationale) | Yes | NOTE 4, study doc, call-site comment | PASS |

---

## Breaking Changes Validation

**None.** No schema or on-disk contract change; the only behaviour change is a decode-parameter (`temperature: 0`)
on the existing single QA-judge `.generate()` call. No migration path required.

---

## NFR Assessment

- **Security — PASS**: no secrets / auth surface; the change is an inert generate option; harness reads only committed fixtures.
- **Performance — PASS**: no extra model calls (2b re-vote deliberately omitted); study runs off the hot path.
- **Reliability — PASS**: the change's *purpose* is to raise gate reliability; non-suppression holds in every measured cell; runner `process.exit` fix prevents driver hangs.
- **Maintainability — PASS**: pure, `@mastra/core`-free core with 13 tests; reuses `isNonActionableConcerns` single-source; well-documented rationale.

---

## Code Review (Step 3b)

Adversarial diff review of `src/mastra/pipeline/loops/qa-loop-body-step.ts`, `src/mastra/agents/develop-story/qa-story-agent.ts`, `scripts/e2e/judge-replay.ts`, `scripts/e2e/judge-replay-core.ts`.

**Correctness bugs (0):** none — verified `withToolCallRepair` passthrough preserves `modelSettings`; single call site correctly scoped; harness wiring, `classifyGate` reuse of `isNonActionableConcerns`, `summarizeReplays` math, and deterministic `buildTrendRow` all correct.

**Cleanups (2 — both applied):**
- `scripts/e2e/judge-replay.ts` — trend `model` label carried a parenthetical fallback → now a clean provider/model id.
- `scripts/e2e/judge-replay.ts` — `--n` accepted `NaN` silently → now fails fast on a non-positive-integer.

None promoted to a gate `top_issue` (no `category:bug` + `confidence:high`). Fixes committed `64ff823`.

---

## Test Artifacts

### Test Commands Executed
```bash
npm test                 # 1567 pass / 0 fail (incl. 13 new judge-replay-core)
npm run typecheck        # clean
biome lint / format      # clean (changed files)
npm run judge:replay -- --fixture <f> --n 5 --label <arm> [--temperature 0]   # 11 trend rows
npm run sync-registry -- --check   # in sync
```

### Study evidence
`docs/testing/gate-determinism-trend.jsonl` (11 rows) + `docs/testing/gate-determinism-study.md`.

---

## Final Assessment

**Gate Status**: PASS
**Rationale**: All phases + success criteria met with committed evidence; no correctness bugs; non-suppression hard gate holds; NFRs all PASS.
**Quality Score**: 100/100
**Deployment Recommendation**: APPROVED

**Next Steps**: proceed to `/finalise`. Follow-ups (non-blocking) recorded in the gate `recommendations.future` (full model×fixture matrix incl. a DeepSeek propagation arm; optional Phase 2b re-vote if severity-label determinism is ever needed).
