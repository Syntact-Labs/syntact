# QA Report: Task 90 — Push the parent epic branch to the remote before opening the story PR

**Task**: [task.90.story-epic-branch-remote-push.md](./task.90.story-epic-branch-remote-push.md)
**Gate File**: [task.90.gate.1.epic-branch-remote-push.yml](./task.90.gate.1.epic-branch-remote-push.yml)
**QA Engineer**: QA Engineer
**Review Date**: 2026-07-09
**Gate Status**: WAIVED (was CONCERNS — SC2 live proof waived with user approval 2026-07-09)

---

## Executive Summary

The fix is complete, correct, and independently code-reviewed clean (0 correctness bugs). Deterministic verification is strong — 4 `pushBranch` unit specs plus a fullspine-harness assertion that the epic branch reaches origin *before* the PR. The sole open item is **SC2** (the live `dogfood:cycle:story` acceptance proof), which the harness cannot substitute because it stubs `openPR`.

**Overall Assessment**: CONCERNS
**Deployment Recommendation**: CONDITIONAL (close SC2 via a live run or a user-approved waiver)

---

## Testing Scope

### Prerequisites Verified
- [x] Task document exists and complete
- [x] Implementation phases 1–2 completed; Phase 3 deterministic done (live proof deferred)
- [x] Tests passing (typecheck / lint / format / full `npm test` / harness)
- [x] Breaking changes: none (additive)
- [x] Code on feature branch with open PR (#377)

### Review Methodology
Direct tools (deep familiarity with the change) + one read-only Explore subagent for the Step 3b adversarial diff code review. Standard mode; not lite. Traceability matrix pre-built (7 SCs mapped).

---

## Implementation Verification

| Phase | Status | Test Result | Notes |
|-------|--------|-------------|-------|
| Phase 1 — `pushBranch` helper + call before `openPR` | PASS | Verified | `commit.ts` helper pushes the epic ref BY NAME; called in `create-pr-step` guarded by `state.epicBranch && !== state.baseBranch` |
| Phase 2 — loud+recorded PR-miss (accepted stays true) | PASS | Verified | `console.warn` + `appendStageTransition(issues:[…])`; `accepted` untouched; FR16 preserved |
| Phase 3 — unit/harness specs + live proof | CONCERNS | Partial | Unit + harness ✅; **live `dogfood:cycle:story` deferred** (SC2) |

**Overall Phase Completion**: 3/3 deterministic; 1 live-proof item deferred.

---

## Success Criteria Verification

| Criterion | Target | Actual | Status |
|-----------|--------|--------|--------|
| SC-F1 epic branch pushed to origin before `openPR` | yes | yes (harness asserts base ref on origin pre-PR) | PASS |
| SC-F2 `dogfood:cycle:story` opens a real PR (`prUrl` non-empty) | yes | **not run** (deferred) | CONCERNS |
| SC-F3 structural regression `prUrl expected true` gone | yes | root cause removed; harness guards it | PASS |
| SC-F4 PR-miss no longer *silently* accepts (warn + note) | yes | yes (`console.warn` + report note) | PASS |
| SC-Q1 `npm test` / typecheck / lint green | yes | yes (all green) | PASS |
| SC-Q2 new behaviour covered by unit + harness specs | yes | yes (4 unit + harness) | PASS |
| SC-M1 no dogfood-repo hand-edits | yes | yes (fix lives in syntact) | PASS |

**5 full · 1 concern (SC-F2/SC2) · 1 (SC-F4) executed-but-side-effect-not-asserted.**

---

## Breaking Changes Validation
None. The change is additive (an extra idempotent ref push + a louder failure signal). Behaviour differs only on a clean remote where the PR previously failed to open. **PASS.**

---

## Issues Found

### MEDIUM Severity Issues (1)

**Issue: SC2 live acceptance proof unproven (QA-90-1)**
- **Severity**: MEDIUM
- **Category**: Functional / verification-completeness
- **Observation**: The deterministic file:// fullspine harness proves the epic branch is pushed to origin before the PR, but it **stubs `openPR`** (returns `{ url: '' }` for the noTracker file:// origin). So it cannot confirm a *real* GitHub `openPR` now succeeds against the pushed base — which is precisely the reported `422 base:invalid` regression.
- **Impact**: The core regression is proven fixed at the push layer, but the end-to-end "real PR opens" claim (SC2, called "the acceptance proof" in the task) is not empirically closed.
- **Recommendation**: Run `npm run dogfood:reset -- --kind story && npm run dogfood:cycle:story` from a clean remote (outward-facing/heavyweight — needs explicit go-ahead), OR record a user-approved waiver accepting the deterministic proof.
- **Priority**: P2

**Total Issues**: HIGH: 0, MEDIUM: 1, LOW: 0

---

## NFR Assessment

### Performance — PASS
One extra idempotent ref push per story run; a no-op when the remote ref already matches ("Everything up-to-date"). Negligible.

### Reliability — PASS
`openPRHook` non-blocking contract (FR16) preserved. A diverged remote epic ref hard-fails loudly (non-fast-forward → `CommitToolError`), documented in the Risk Assessment. The PR-miss is now loud + recorded rather than silent.

### Security — PASS
NFR8 preserved and strengthened: `pushBranch` scrubs the token from any push error **and** omits `--set-upstream` on the credentialed (authed-URL) path so the token-bearing URL is never persisted into `.git/config`. Verified empirically (a real `git push -u <url>` was observed to write the URL into config) and covered by a dedicated spec.

### Maintainability — PASS
`pushBranch` mirrors the `commitAndPush`/`pushExisting` shape; thoroughly commented (the HEAD-vs-ref trap and the NFR8 `-u` rationale). 4 unit specs + a harness assertion. The stale harness header comment ("epic branch never pushed") was corrected.

---

## Code Review (Step 3b — code_review_blocking=true)

Adversarial diff review via a read-only Explore subagent over the source diff (`src/**`).

**Correctness bugs (0):** none — verdict "essentially clean." Verified: refspec pushes by name (not HEAD); `--set-upstream` plain-path only (NFR8); token scrubbed; call-site guard correct for story (push) and task (skip); Phase-2 block does not flip `accepted`; `appendStageTransition` accepts `issues`; the double `stage:'create-pr'` call is idempotent (`flipStageRow`); `prRef` never null (`openPRHook` falls back to `{ url: '' }`); ordering correct (epic push after head push, before `openPRHook`); all calls awaited.

**Cleanups (2, low confidence, advisory — not introduced by this change):**
- `create-pr-step.ts` PR-miss note relies on `appendToSection` which no-ops if a legacy report lacks a `## Issues` heading (freshly-scaffolded reports always have it). Pre-existing audit-append limitation.
- The PR-miss warning treats any empty `prRef.url` on a story as base-missing; a rare genuine 422 "No commits between…" would also trip it (near-unreachable given the `nothingToShip` guard + story-cut-from-epic invariant). Advisory text only.

No finding is `category: bug` + `confidence: high` → nothing promoted to the gate `top_issues` (blocking mode active but no qualifying finding).

---

## Regression Testing
- **Task path** (base `develop`, `epicBranch` unset): guard skips the epic push — unchanged. PASS.
- **Existing commit push helpers** (`commitAndPush`/`pushExisting`): untouched; `commit.spec.ts` fully green. PASS.
- **Full `npm test` suite**: exit 0. **Fullspine harness**: 2/2 (incl. the new task.90 origin assertions). PASS.

---

## Test Artifacts

### Files Reviewed
- `src/mastra/pipeline/tools/commit.ts` (`pushBranch`)
- `src/mastra/pipeline/steps/create-pr-step.ts` (call site + PR-miss)
- `src/mastra/pipeline/tools/commit.spec.ts` (4 new specs)
- `src/mastra/pipelines/develop-story/develop-story-fullspine.harness.ts` (origin assertions)

### Test Commands Executed
```bash
npm run typecheck            # exit 0
npm run lint                 # exit 0 (46 pre-existing warnings)
npm run format:check         # exit 0
node --experimental-strip-types --test src/mastra/pipeline/tools/commit.spec.ts   # 4/4 pushBranch specs pass
node --import tsx --experimental-test-module-mocks --test .../develop-story-fullspine.harness.ts  # 2/2 pass
npm test                     # exit 0 (full suite)
```

---

## Final Assessment

**Gate Status**: WAIVED (was CONCERNS — SC2 live proof waived with user approval 2026-07-09)
**Rationale**: Implementation complete, correct, code-review-clean; strong deterministic coverage. The one deferred acceptance criterion (SC2 live proof) was waived with user approval — the harness proves the base ref is published pre-PR and a real openPR against a present base is standard behavior, so residual risk is very low.
**Quality Score**: 90/100

**Deployment Recommendation**: APPROVED (SC2 live proof waived; optional post-merge dogfood run available).

---

**Next Steps**: Proceed to finalise. Optionally run the live `dogfood:cycle:story` post-merge as a confidence check.
