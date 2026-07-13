# QA Report: Task 42 — Scope the develop-task commit stage to the work item

**Task**: [Link](./task.42.commit-staging-scope-fix.md)
**Gate File**: [task.42.gate.1.commit-staging-scope-fix.yml](./task.42.gate.1.commit-staging-scope-fix.yml)
**QA Engineer**: QA Engineer (develop-task pipeline)
**Review Date**: 2026-06-26
**Gate Status**: CONCERNS

---

## Executive Summary

The core fix — scoping the shared `stageChanges` so a repo-wide `git add -u` can no longer leak unrelated tracked mods (the task.39 322-file `.agents/**` leak) — is correct, well-targeted (fixed once in the shared function so all four callers inherit it), and thoroughly tested (32/32 unit, 1125/1125 full suite, 10/10 full-spine harness; tsc + lint + format clean). One reliability concern is raised: an empty normalised-scope edge in `stageChanges` runs a no-positive-pathspec `git add`. It fails loud (empty-staging error) rather than silently, so impact is bounded — but for a tool whose entire purpose is safe staging, the edge should be handled. Gate: **CONCERNS** → one qa-fix cycle to harden.

**Overall Assessment**: CONCERNS
**Deployment Recommendation**: CONDITIONAL (apply TASK-42-001)

---

## Testing Scope

### Prerequisites Verified
- [x] Task document exists and complete
- [x] All implementation phases completed (Phase 3 live re-run deferred)
- [x] Tests passing
- [x] Breaking changes documented (None — narrows staging)
- [x] Code on feature branch with open PR (#258)

### Testing Approach
- [x] Automated Testing (unit + harness)
- [x] Code Review (Step 3b adversarial diff review)
- [x] Regression Testing (full suite)

### Review Methodology
Direct tools + one read-only Explore subagent for the Step 3b diff code review. Standard mode (not lite). Single-module, focused change → direct tools sufficient; no parallel agent fan-out needed.

---

## Implementation Verification

| Phase | Status | Test Result | Notes |
|-------|--------|-------------|-------|
| Phase 1: Reproduce + locate | PASS | Verified | Leak located in shared `stageChanges`; reproduced by unit + harness |
| Phase 2: Close tracked-mod gap | CONCERNS | Verified | Scoped staging + bidirectional guard + normaliseScope implemented; empty-scope edge (TASK-42-001) |
| Phase 3: Verify | PASS | Verified | Unit/harness green; live re-run deferred to dogfood acceptance |

**Overall Phase Completion**: 3/3 implemented (1 with a reliability concern).

---

## Success Criteria Verification

| Criterion | Target | Actual | Status |
|-----------|--------|--------|--------|
| Commits only work-item dir + changed files | yes | scoped staging | PASS |
| Vendored never enters unless targeted | yes | scope-filter + guard | PASS |
| Leak guard fails/skips loudly | yes | `assertStagedWithinScope` throws/warns | PASS |
| task.39 re-run yields coherent PR | yes | deferred (dogfood) | DEFERRED |
| Regression test added + green | yes | 32/32, suite 1125/1125 | PASS |

---

## Breaking Changes Validation

None. The change narrows what gets committed; the default (no-scope) denylist branch is byte-for-byte unchanged, so existing well-scoped callers are unaffected. N/A — no migration needed.

---

## NFR Assessment

### Performance — PASS
Two extra cheap git invocations per scoped stage (`diff --name-only`, `diff --cached --name-only`); negligible against the network push.

### Reliability — CONCERNS
The bidirectional guard is a net reliability improvement (loud over-scope throw; under-scope drop warning). One unhandled edge: empty normalised scope → `git add -- :(exclude)<report>` with no positive pathspec (TASK-42-001). Bounded impact — fails loud at the empty-staging guard rather than silently.

### Security — PASS
No secrets/tokens introduced; the NFR8 token-scrub path is untouched. New code only reads git output and constructs pathspecs.

### Maintainability — PASS
Shared helpers (`normaliseScope`, `isWithinScope`, `isVendored`) extracted; `reportOutOfScopeUntracked` refactored onto them. Comments document the git pathspec deviation. Tests are comprehensive and assert real behaviour (the two tests that encoded the old repo-wide behaviour were correctly inverted).

---

## Code Review (Step 3b — advisory; `code_review_blocking` not set)

**Correctness bugs (0 normal-usage):**
- [low real-severity] `commit.ts:63` — trailing-separator strip is `/`-only; on Windows `path.relative` returns `\`. Pre-existing (the original inline normalisation had the same form); git emits forward slashes and the pipeline runs containerised Linux → not actionable for this task. Recorded as a future recommendation.

**Cleanups:**
- `commit.ts` (new-files add) — empty-`normScope` produces a no-positive-pathspec add → raised as TASK-42-001 (gate concern, NFR Reliability).
- `commit.spec.ts:428` — integration test name "stages ONLY in-scope new files" doesn't include an in-scope tracked mod (covered by the vendored test instead); clarify naming / add coverage during qa-fix.
- Minor comment-clarity notes on the guard docstring — advisory.

---

## Regression Testing

Full unit suite 1125/1125 (0 failures) — confirms the change is isolated to `commit.ts` and the three non-spec callers (create-pr-step, qa-loop-body-step, commit-push-tool) inherit the fix with no behavioural drift. Full-spine develop-task harness 10/10 — confirms the scoped commit/PR path works end-to-end.

---

## Test Artifacts

### Test Commands Executed
```bash
node --experimental-strip-types --test "src/mastra/pipeline/tools/commit.spec.ts"   # 32/32
node --experimental-strip-types --test "src/**/*.spec.ts" "scripts/**/*.spec.ts"     # 1125/1125
node --import tsx --experimental-test-module-mocks --test "src/mastra/pipelines/develop-task/develop-task-fullspine.harness.ts"  # 10/10
npx tsc --noEmit          # clean
npx biome lint / format   # clean
```

---

## Final Assessment

**Gate Status**: CONCERNS
**Rationale**: Core fix correct and well-tested; one bounded reliability edge (empty normalised scope) warrants defensive hardening in a staging-robustness tool.
**Quality Score**: 90/100
**Deployment Recommendation**: CONDITIONAL — apply TASK-42-001, then PASS-eligible.

**Next Steps**: qa-fix cycle 1 — guard empty normalised scope (fall back to denylist) + add coverage; re-review.

---

## Bug Resolution Summary (Re-Review — 2026-06-26)

**Final Gate**: PASS (100/100) — gate.1 updated in place.

| Issue | Resolution | Verified |
|-------|-----------|----------|
| TASK-42-001 (NFR Reliability, medium) | qa-fix cycle 1 (commit `6164254`): `stageChanges` now branches on the normalised scope set; an empty `normScope` falls back to the default `git add -A` denylist instead of a no-positive-pathspec scoped add. Regression test added (`commit.spec.ts`: "non-empty scope that NORMALISES to empty falls back to the denylist"). | ✅ commit.spec.ts 33/33; tsc + biome lint/format clean |

NFR Reliability re-assessed: CONCERNS → PASS. Deployment readiness: APPROVED. No remaining issues — proceed to finalise.
