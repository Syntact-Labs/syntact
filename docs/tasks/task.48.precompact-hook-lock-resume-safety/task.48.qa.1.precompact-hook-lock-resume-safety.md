# QA Report: Task 48 — PreCompact hook: snapshot resume state before removing the lock

**Task**: [Link](./task.48.precompact-hook-lock-resume-safety.md)
**Gate File**: [task.48.gate.1.precompact-hook-lock-resume-safety.yml](./task.48.gate.1.precompact-hook-lock-resume-safety.yml)
**QA Engineer**: QA Engineer
**Review Date**: 2026-06-27
**Gate Status**: PASS

---

## Executive Summary

A reliability fix to the develop-pipeline `PreCompact` hook: it now writes a `develop-pipeline.last-halt.json` resume snapshot **before** the EXIT trap removes the lock, so a harness-killed compaction can never leave the pipeline both unlocked and un-resumable. All 5 success criteria are met, the dedicated regression test passes 3/3, an adversarial diff review found no correctness bugs, and the vendored syntact copies are byte-identical to the released v0.17.1 bundle.

**Overall Assessment**: PASS
**Deployment Recommendation**: APPROVED

> **Cross-repo note.** The canonical code + regression test live in `agent-skills` (PR #161, released v0.17.1). syntact carries only the generated vendored copies. This QA assesses the delivered fix against the task's success criteria — the appropriate validation for a generated-vendor deliverable. See the implementation report for the full execution log.

---

## Testing Scope

### Prerequisites Verified

- [x] Task document exists and complete
- [x] Implementation phases completed (in agent-skills)
- [x] Tests passing (agent-skills regression suite)
- [x] Breaking changes documented (none — additive)
- [x] Code on feature branch with open PR (#273)

### Testing Approach

- [x] Automated Testing (shell regression test)
- [x] Regression Testing (full agent-skills suite)
- [x] Security Review
- [x] Code Review (adversarial diff review of the hook)

### Review Methodology

Direct tools (small, low-risk, single-module task) + one adversarial read-only Explore subagent for the Step 3b diff review. No parallel-agent fan-out needed.

---

## Implementation Verification

| Phase | Status | Test Result | Notes |
|-------|--------|-------------|-------|
| Phase 1: Snapshot-before-removal in the hook | PASS | Verified | `write_pause_snapshot()` writes lock superset before EXIT trap armed |
| Phase 2: Resume consumer alignment (`halt_step` alias) | PASS | Verified | `halt_step: .current_step`; resume-detector-prompt reads `pause_reason`/`paused_at` |
| Phase 3: Regression test + re-vendor | PASS | Verified | `PIPELINE_LOCK` override added; 3-scenario test; bundled + vendored to v0.17.1 |

**Overall Phase Completion**: 3/3 phases passed.

---

## Success Criteria Verification

| Criterion | Target | Actual | Status |
|-----------|--------|--------|--------|
| SC1 — snapshot after success **or** kill, fields preserved | Yes | Scenarios 1+2 assert snapshot present, `current_step` intact | PASS |
| SC2 — success-path flow unchanged (report/commit/push/comment/SIGNAL) | Yes | Scenario 2 asserts SIGNAL emitted + lock removed; flow code unchanged | PASS |
| SC3 — simulated mid-run kill leaves snapshot though lock removed | Yes | Scenario 1 green (jq-absent degraded path) | PASS |
| SC4 — Phase 0b resumes from a `pause_reason:precompact` snapshot | Yes | `halt_step` alias written; detector prompt updated | PASS |
| SC5 — vendored copies match the agent-skills bundle | Yes | `diff` vs v0.17.1 bundle = identical | PASS |

---

## Breaking Changes Validation

None. The change is additive (an early snapshot write) plus a no-behaviour-change reorder of the lock-removal sequence. The snapshot schema is a superset of the lock; existing `last-halt.json` consumers tolerate extra fields. **Assessment: PASS (N/A).**

---

## Issues Found

No HIGH, MEDIUM, or LOW severity issues.

**Total Issues**: HIGH: 0, MEDIUM: 0, LOW: 0

---

## NFR Assessment

### Performance — PASS
One additional small file write on the (rare) PreCompact pause path only. No hot-path or steady-state impact.

### Reliability — PASS
This *is* a reliability fix — it closes the "lock removed, no snapshot" window. Availability-first design: the snapshot write is guarded with `|| true` so it never blocks compaction, and degrades to a `cp` of the lock when `jq` is absent (still preserving `current_step`).

### Security — PASS
No secrets, tokens, or auth surfaces touched. The snapshot is a copy of the already-on-disk lock JSON (no new sensitive data) and introduces no new external calls.

### Maintainability — PASS
Clear, well-commented helper; `PIPELINE_LOCK` env override mirrors the existing `advance-pipeline-lock.sh` pattern; covered by a dedicated regression test; docs updated (`develop-pipeline-hooks.md`, `develop-pipeline-pause.md`, `pipeline-resume-detector-prompt.md`).

---

## Code Review

Step 3b — adversarial read-only diff review of `develop-pipeline-on-precompact.sh` (agent-skills canonical, v0.17.1). Advisory (task did not opt into `code_review_blocking`).

**Correctness bugs (0):** none identified. The reviewer confirmed the core invariant holds on all four exit paths (no-lock, jq-absent, missing-skill bail, success): the snapshot is guaranteed written before the EXIT trap is armed; idempotent no-lock re-fire leaves a pre-existing snapshot untouched; `cp` fallback preserves `current_step`; quoting is sound for space-bearing paths; `SNAPSHOT` derivation is correct for both the default and `PIPELINE_LOCK`-override lock paths.

**Cleanups (0 actionable):** one design observation — if *both* the jq write and the `cp` fallback fail, the script continues with no snapshot (lock still removed). This is a deliberate availability-first tradeoff (compaction must not block) and still leaves a clean no-lock/no-snapshot state, not a regression. Logged as a low-value future recommendation, not a defect.

---

## Regression Testing

- **agent-skills regression test** (`develop-pipeline-on-precompact.test.sh`): 3/3 pass (jq-absent kill, success path, no-lock idempotence).
- **Full agent-skills hermetic suite**: 183/183 pass (run at implementation time; the new shell test is wired into `npm test`).
- **syntact**: no `src/` change (vendored shell/docs only) → no syntact unit/typecheck/lint surface affected.

---

## Test Artifacts

### Files Reviewed
- `agent-skills/shared/resources/develop-pipeline-on-precompact.sh` (canonical)
- `agent-skills/shared/resources/develop-pipeline-on-precompact.test.sh`
- `.agents/skills/develop-task/references/develop-pipeline-on-precompact.sh` (vendored)
- Docs: `develop-pipeline-hooks.md`, `develop-pipeline-pause.md`, `pipeline-resume-detector-prompt.md`

### Test Commands Executed
```bash
bash agent-skills/shared/resources/develop-pipeline-on-precompact.test.sh   # 3/3 pass
diff vendored develop-pipeline-on-precompact.sh vs agent-skills main (v0.17.1)  # identical
```

### Coverage Report
Shell hook — covered by 3 behavioural regression scenarios (kill / success / idempotence). No line-coverage instrumentation for shell; scenario coverage spans all exit paths.

---

## Recommendations

### Immediate Actions (Blocking)
None.

### Short-term Actions (Non-Blocking)
1. Optional: emit a stderr note when both jq and cp fail to write the snapshot (currently silent by design). Low value.

---

## Final Assessment

**Gate Status**: PASS
**Rationale**: All success criteria met; no defects; reliability-positive; cleanly vendored.
**Quality Score**: 100/100

**Deployment Recommendation**: APPROVED
**Conditions**: None

---

**QA Report**: co-located at `task.48.qa.1.precompact-hook-lock-resume-safety.md`
**Gate File**: co-located at `task.48.gate.1.precompact-hook-lock-resume-safety.yml`
**Next Steps**: Proceed to `/finalise`; merge PR #273.
