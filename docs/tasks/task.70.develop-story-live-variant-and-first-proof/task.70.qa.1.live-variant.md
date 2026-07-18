# QA Report: Task 70 — develop-story live variant (--kind story) + first live-accept proof machinery

**Task**: [task.70.develop-story-live-variant-and-first-proof.md](./task.70.develop-story-live-variant-and-first-proof.md)
**Gate File**: [task.70.gate.1.live-variant.yml](./task.70.gate.1.live-variant.yml)
**QA Engineer**: QA Engineer (develop-task pipeline Step 5)
**Review Date**: 2026-07-02
**Gate Status**: PASS

---

## Executive Summary

Task 70 adds a kind-aware real-token live e2e runner (`--kind story`), a `prBaseBranch` RunReport field (schema v3) with a story-only structural Invariant 4, an opt-in `e2e-live-story` CI job, and epic+story branch teardown. All code deliverables are implemented, fully tested, and independently code-reviewed with **zero correctness bugs**. The one deferred item (the first real-token live RUN) is opt-in/manual by the task's own design, not a QA gap.

**Overall Assessment**: PASS
**Deployment Recommendation**: APPROVED (staging) / CONDITIONAL (production — capture the first live proof before relying on the story live path)

---

## Testing Scope

### Review Methodology

Standard mode. Direct-tools verification (QA had full visibility of the change set) **plus** an independent read-only Explore subagent for the Step 3b diff code review (`code_review_blocking=true`) — the key adversarial lens on freshly-written code. Traceability mapper skipped (logged): the task doc carries explicit per-criterion→implementation annotations, so internal mapping sufficed.

### Testing Approach

- [x] Automated Testing (unit) — `npm test` **1358/1358** pass
- [x] Static analysis — `tsc --noEmit` clean; `biome lint` 0 errors
- [x] Baseline regression — `npm run e2e:file -- --check` **17/17** scenarios pass (strict diff)
- [x] Code Review (Step 3b, adversarial diff review)
- [x] Regression (task-path / task.66 behaviour)

---

## Implementation Verification

| Phase | Status | Test Result | Notes |
|-------|--------|-------------|-------|
| Phase 1 — kind-aware live runner (`--kind`/`--file`, STORY_CONFIG, epic+story teardown) | PASS | typecheck ✓; task path e2e:file --check ✓ | `parseArgs`, `branchesFromState` (dedup epic+story), glob-parameterised sweep, non-throwing finally. `buildInput` non-importability handled inline (documented). |
| Phase 2 — `prBaseBranch` stable field (v3) + Invariant 4 | PASS | run-report.spec + run-report-diff.spec (5 new Invariant-4 cases) ✓ | Sourced `epicBranch ?? baseBranch`; Invariant 4 gated `kind.includes('story')`, pattern `^feature/epic\.\d+\.`; FIELD_SEVERITY entry added; 17 baselines regenerated to v3. |
| Phase 3 — opt-in CI job + package script | PASS | workflow lint ✓ | `e2e-live-story` job (RUN_E2E_LIVE, always-teardown of both branch levels); `e2e:live:story`. **Live RUN deferred by design.** |

**Overall Phase Completion**: 3/3 (Phase 3's live-token RUN is opt-in/manual, out of PR scope).

---

## Success Criteria Verification

| Criterion | Status | Notes |
|-----------|--------|-------|
| 1. `--kind story` produces a `variant:'live'` RunReport reconciled via classifyRunOutcome | PASS | Runner implemented; report-build path covered by specs. Empirical live artifact = criterion 5 (deferred). |
| 2. Structural diff: benign flip ok; non-accept / wrong prBaseBranch / budget overrun → Finding | PASS | 5 Invariant-4 unit tests + existing structural tests. |
| 3. Teardown deletes BOTH epic + story branches; resets docs/ fixtures | PASS | `branchesFromState` + glob sweep; non-throwing finally. |
| 4. Story CI job skips when RUN_E2E_LIVE unset; runs+uploads when set; secrets never echoed | PASS | `e2e-live-story` mirrors task job's gate/secret handling. |
| 5. First green live RUN captured (run id in doc) | **DEFERRED** | Opt-in/manual (RUN_E2E_LIVE) — token-spending + external-repo mutation; machinery complete. Recorded as a future recommendation, not a gap. |
| 6. npm test/typecheck/lint green; task.66 task path unaffected | PASS | 1358/1358, typecheck, lint, e2e:file --check 17/17. |

---

## Breaking Changes Validation

None. `--kind story` is additive; the schema bump is additive with all 17 baselines regenerated in the same PR. Task-path (task.66) live behaviour is byte-unchanged (same constants, scenario id, workItemRef, teardown glob). Assessment: **PASS**.

---

## Issues Found

**HIGH: 0 · MEDIUM: 0 · LOW: 0** (advisory code-review cleanup below was applied, not filed as a bug).

---

## NFR Assessment

- **Security — PASS**: No new secret surface. Teardown preserves the authed-URL-never-echoed pattern (`stdio: 'pipe'` + redacted catch). CI job maps only `GOOGLE_API_KEY` + `CRED_GAMAROFF_GIT_TOKEN`, never echoed. Eval modules remain `@mastra/core`-free.
- **Performance — PASS**: Additive test tooling; env-overridable budget ceilings; no hot-path impact.
- **Reliability — PASS**: `finally` teardown non-throwing across both deletions; `branchesFromState` filters undefined/dedups; structural diff tolerant to F5 non-determinism.
- **Maintainability — PASS**: Additive, well-commented, convention-following; deterministic baseline regen; targeted unit tests added.

---

## Code Review (Step 3b — adversarial diff review)

Independent read-only Explore subagent over the 703-line code diff (verified against surrounding code).

**Correctness bugs (0):** none. Verified: Invariant 4 gating (`kind.includes('story')` covers live `dogfood-story1` + file `story-*`, excludes all task kinds); `EPIC_BRANCH_RE` matches single/multi-digit epic branches, rejects develop, null-guarded; `prBaseBranch` sourcing exactly mirrors create-pr's `state.epicBranch ?? state.baseBranch` (and `state.epicBranch` is genuinely written by `resolve-story-step.ts:79`), so recorded base can't diverge from the PR's actual base; task path unchanged; workflow ids registered; `@mastra/core`-free preserved.

**Cleanups (1 — APPLIED):**
- `scripts/e2e/run-e2e-live.ts` (`parseArgs`, `--file` handling) — empty inline `--file=` set `file=''` (nullish `??` doesn't catch empty string) instead of falling back to the kind default, inconsistent with `--kind=` (which throws). Not reachable via the npm scripts. **Fixed this cycle**: `parseArgs` now treats an empty inline value as absent (falls back to the default; does not consume the next token).

`code_review_blocking=true` was passed, but with 0 high-confidence bugs the gate is unaffected.

---

## Regression Testing

`npm run e2e:file -- --check` — all 17 committed baselines pass strict diff after regeneration (task + story scenarios). Task-path scenarios (`happy`, `gate-authoritative`, `lint-e1/e2`, `code-review-*`, etc.) carry `prBaseBranch: "develop"` and are otherwise unchanged. `npm test` 1358/1358 — no regressions across the suite. **PASS**.

---

## Test Artifacts

### Test Commands Executed
```bash
npm test                              # 1358/1358 pass
npm run typecheck                     # 0 errors
npm run lint                          # 0 errors
npm run e2e:file -- --update-baselines  # regenerate 17 v3 baselines
npm run e2e:file -- --check           # 17/17 pass
```

---

## Final Assessment

**Gate Status**: PASS
**Rationale**: All code deliverables complete, independently reviewed (0 bugs), and fully test-covered; the single deferred criterion is opt-in/manual by task design. The one advisory cleanup was applied.
**Quality Score**: 95/100

**Deployment Recommendation**: APPROVED (staging) / CONDITIONAL (production — capture the first live proof via the opt-in job before depending on the story live path).

**Next Steps**: Proceed to finalise. Post-merge, trigger the nightly/manual `e2e-live-story` job to capture Success Criterion 5.
