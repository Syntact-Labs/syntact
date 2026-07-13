# QA Report: Task 55 — Finalise reliability (doc-body read + durable QA gate artifact)

**Task**: [Link to task document](./task.55.finalise-doc-read-and-gate-persistence.md)
**Gate File**: [task.55.gate.1.qa-task.yml](./task.55.gate.1.qa-task.yml)
**QA Engineer**: QA Engineer
**Review Date**: 2026-06-29
**Testing Completed**: 2026-06-29
**Gate Status**: PASS

---

## Executive Summary

A surgical, additive Mastra-pipeline fix: finalise agents gain `readFileTool` (read the doc body, not just
status) and the QA loop persists the gate via a single idempotent `persistGateOnce(cycleNum)` choke point
covering the four previously-bypassed post-gate `onHaltAt` returns. All four checks pass: tsc clean,
1240/1240 unit tests, harness 55/56 (sole failure a pre-existing load-flaky perf budget, green in
isolation), and an adversarial diff code review found **zero** correctness bugs.

**Overall Assessment**: PASS
**Deployment Recommendation**: APPROVED (staging) / CONDITIONAL (production — live dogfood proof is the
acceptance gate for closing the task.53 residual; the code change itself is unconditionally safe).

---

## Testing Scope

### Prerequisites Verified
- [x] Task document exists and complete
- [x] All implementation phases (1–4) completed
- [x] Tests passing (tsc + unit + harness)
- [x] Breaking changes: none (additive)
- [x] Code on feature branch with open PR (#292)

### Testing Approach
- [x] Automated Testing (unit specs + tsx harnesses)
- [x] Regression Testing (full suite)
- [x] Security Review (diff leak scan)
- [x] Code Review (adversarial diff review — Step 3b)

### Review Methodology
Standard mode. Adaptive strategy: direct tools + one read-only Explore subagent for the diff code review
(Step 3b). Traceability matrix pre-built (6 Success Criteria mapped).

---

## Implementation Verification

| Phase | Status | Test Result | Notes |
| ----- | ------ | ----------- | ----- |
| Phase 1 — Reproduce & pin gate-write-miss | PASS | Verified | Findings pinned in plan; gate-write-miss = 4 post-gate onHaltAt returns; storyDirAbs == finalise workItemDirAbs; workspace already on requestContext |
| Phase 2 — Finalise agents read doc body | PASS | Verified | readFileTool registered on both agents; Step 2 instruction + baseline updated; finalise-step work-item-noun prompt |
| Phase 3 — Durable gate persistence | PASS | Verified | idempotent persistGateOnce choke point; former 1112/1314 writes → no-ops |
| Phase 4 — Tests | PASS | Verified | Phase-2 instruction specs; harness Scenario F (round-trip) + Scenario A boundary |

**Overall Phase Completion**: 4/4 phases passed.

---

## Success Criteria Verification

| Criterion | Target | Actual | Status |
| --------- | ------ | ------ | ------ |
| finalise `ac` computed from real doc body | capability | readFileTool + Step 2 instruction (spec-verified) | PASS |
| `.gate.{n}.qa-task.yml` persisted for consumed cycle (nfr available) | always | persistGateOnce covers all consumed paths; round-trip harness proves discoverability + nfr_validation | PASS |
| PASS/WAIVED run reaches stage 8 & commits | runtime | full-spine harness happy/gate-authoritative scenarios drive finalise→commit green | PASS (live dogfood = acceptance proof, deferred) |
| tsc clean; new specs green; existing specs + spine harness pass | yes | tsc 0; test 1240/1240; harness 55/56 (flake isolated-green) | PASS |
| No gate schema / filename / acceptance-policy change | yes | additive only | PASS |
| Live dogfood re-run closes task.53 residual | proof | deferred to the end-to-end run | DEFERRED (non-blocking) |

---

## Breaking Changes Validation

None. Adding a tool to an agent and persisting an artifact earlier are additive; gate YAML schema,
filename convention, and finalise acceptance rule unchanged. Rollback = `git revert` (restores prior
behaviour exactly).

---

## Issues Found

**HIGH**: 0 · **MEDIUM**: 0 · **LOW**: 0. No bug reports filed.

---

## NFR Assessment

### Performance — PASS
persistGateOnce is idempotent (one write per cycle keyed by cycleNum) — it replaces the prior two write
sites rather than adding I/O. readFileTool adds one bounded file read at finalise.

### Reliability — PASS
Closes the four post-gate `onHaltAt` gate-write-misses, so `loadFinaliseGate` always finds the cycle gate
(with `nfr_validation`) instead of degrading to the verdict-only `state.lastQaGate` fallback. Resume
Artifact Contract (Step 11) preserved; code review confirmed no double-write or stale/partial write at
suspend boundaries (waiver applied before persist on resume; cycle-keyed overwrite is idempotent).

### Security — PASS
No auth/secrets/crypto surface. `readFileTool` resolves the per-run clone via the existing FR6-guarded,
contained workspace filesystem (NFR9) — no host process, no new path exposure. Diff scan found no
secret/token/debug-log additions.

### Maintainability — PASS
Single choke point collapses scattered writes; clear `task.55`-tagged comments. New regression coverage
added; byte-equivalence baseline kept in sync (guards future instruction drift).

---

## Code Review (Step 3b — adversarial diff review)

Run-level `code_review_blocking=true`. A read-only Explore subagent reviewed the `src/mastra/**` diff and
independently verified every high-risk area.

**Correctness bugs (0):** none. Verified: persistGateOnce precedes all four post-gate `onHaltAt` returns
(1078 covers 1121/1192/1249; 1261 covers 1330); `gate` is assigned on every path reaching a call site (no
definite-assignment hole); no staleness/double-write; readFileTool workspace seam resolves at finalise;
byte-equivalence baseline renders exactly; `state.workItemKind` is a valid field.

**Cleanups (2, advisory):**
- `qa-loop-body-step.ts:~1132` — the exit-path `persistGateOnce` is a provable no-op (1078 already
  persisted). Kept as an explicit contract marker (defensible).
- `qa-loop-body-step.ts:~1338` — the Step-11 `persistGateOnce` is a provable no-op (1261 already ran).
  Kept as Resume-Artifact-Contract documentation (defensible).

No finding was promoted to the gate (zero high-confidence bugs).

---

## Regression Testing

Full `npm run test` (1240/1240) and `npm run harness` (55/56) run. The single harness failure is the
pre-existing load-flaky `resume-run.harness.ts` wall-clock budget (6002ms under full-suite concurrency);
it passes in isolation at 228.9ms (< 2000ms). Unrelated to this change — no warm-resume path touched. The
develop-task full-spine harness happy-path + gate-authoritative scenarios passed, exercising the modified
finalise stage end-to-end.

---

## Test Artifacts

### Test Commands Executed
```bash
npx tsc --noEmit                 # 0 errors
npm run test                     # 1240/1240 pass
npm run harness                  # 55/56 (resume-run perf flake; isolated-green 228ms)
npm run format:check             # changed files clean
```

---

## Recommendations

### Immediate Actions (Blocking)
None.

### Short-term Actions (Non-Blocking)
1. Run the live dogfood PASS-path proof to close task.53.bug.4 / issue #288 (acceptance gate).
2. Optional: drop the two provable-no-op `persistGateOnce` markers if reducing surface is preferred.

---

## Final Assessment

**Gate Status**: PASS
**Rationale**: Zero correctness bugs, all NFRs PASS, all phases verified, full suite green (sole failure an
unrelated pre-existing flake). Additive and safely reversible.
**Quality Score**: 95/100 (a hair below 100 only to flag the pending live dogfood acceptance proof —
non-blocking).

**Deployment Recommendation**: APPROVED (staging) / CONDITIONAL (production — live dogfood proof).

---

**QA Report**: co-located at `task.55.qa.1.finalise-reliability.md`
**Gate File**: co-located at `task.55.gate.1.qa-task.yml`
**Next Steps**: Proceed to finalise (gate PASS).
