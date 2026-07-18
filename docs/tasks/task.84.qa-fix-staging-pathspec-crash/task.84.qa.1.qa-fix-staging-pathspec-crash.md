# QA Report: Task 84 — Harden qa-fix commit staging against stale-path git-add crashes

**Task**: [task.84.qa-fix-staging-pathspec-crash.md](./task.84.qa-fix-staging-pathspec-crash.md)
**Gate File**: [task.84.gate.1.qa-fix-staging-pathspec-crash.yml](./task.84.gate.1.qa-fix-staging-pathspec-crash.yml)
**QA Engineer**: QA Engineer
**Review Date**: 2026-07-07
**Gate Status**: CONCERNS

---

## Executive Summary

The core fix is correct, minimal, and thoroughly tested: `stageChanges()` now enumerates new in-scope
files with `git ls-files -o` (which never fatals on an unmatched pathspec) instead of handing the raw
agent-reported scope to `git add`, eliminating the pre-finalise pipeline crash. An adversarial diff code
review surfaced two robustness issues in the *new* drop-log and enumeration paths — both aligned with the
task's own goal of never fataling staging — which are routed to a qa-fix cycle.

**Overall Assessment**: CONCERNS
**Deployment Recommendation**: CONDITIONAL (address CR-1, CR-2)

---

## Testing Scope

### Prerequisites Verified
- [x] Task document exists and complete
- [x] All 3 implementation phases completed (`[x]`)
- [x] Tests passing
- [x] Breaking changes documented (None — behaviour-preserving)
- [x] Code on feature branch `feature/task.84.qa-fix-staging-pathspec-crash` with open PR #363

### Review Methodology
Adaptive strategy: **direct tools** (small, single-module, low-risk bugfix) + Step 3b diff code review
via one read-only Explore subagent. `code_review_blocking=true` (develop-task run override).

---

## Implementation Verification

| Phase | Status | Test Result | Notes |
|-------|--------|-------------|-------|
| Phase 1: Missing-path-tolerant new-files staging | PASS | Verified | `git ls-files -o --exclude-standard` enumerate-then-add replaces the fataling `git add`; `existsSync` drop-log; guard unchanged |
| Phase 2: Tests | PASS | Verified | 3 new task.84 cases (phantom→no-throw, enumerate-then-add regression, tracked-deletion edge) + 4 updated scope-mode positional assertions |
| Phase 3: Docs + verification | PASS | Verified | tsc/npm test/biome all run and green; Implementation Record + registry reconciled |

**Overall Phase Completion**: 3/3 verified.

---

## Success Criteria Verification

| Criterion | Target | Actual | Status |
|-----------|--------|--------|--------|
| No throw on scope with a non-existent path | no throw | no throw (real-repo phantom test) | PASS |
| Dropped path logged (advisory) | logged | logged (`[stageChanges] dropped …`) | PASS |
| Pipeline no longer halts at qa-loop-body on stale path | no halt | crash site removed (proven at unit boundary) | PASS |
| No added git round-trips beyond one enumeration/stat | ≤1 | one `ls-files -o` replaces old `git add` | PASS |
| task.42 leak guard still fails closed | fails closed | unchanged; guard-throws test green | PASS |
| tsc clean; biome clean | clean | clean | PASS |
| npm test green incl. new cases | green | commit.spec 51/51; full suite 1538/1538 | PASS |
| Registry reconciles with frontmatter | yes | 🔄 In Progress | PASS |
| Behaviour-preserving on consistent scope | yes | staged-set equivalence (integration test unchanged) | PASS |

All 9 success criteria met at the functional level.

---

## Breaking Changes Validation

None — internal pipeline helper, behaviour-preserving on a consistent scope. N/A.

---

## Issues Found

### MEDIUM Severity Issues (1)
**CR-1: Drop-log false-positive on a staged tracked-deletion**
- **Category**: Correctness (observability)
- **Observation**: The `existsSync`-based `missing` set reports a reported tracked-file the agent DELETED
  (correctly staged as a deletion by the tracked-mods add) as "dropped … absent from the worktree".
- **Impact**: Contradicts the inline comment and false-alarms on a correctly-staged change, diluting the
  task §10 MEDIUM-risk mitigation (the loud-drop advisory is the signal for a genuinely-missing deliverable).
- **Recommendation**: Exclude staged paths (`git diff --cached --name-only`) from the drop set.

### LOW Severity Issues (1)
**CR-2: C-quoted `git ls-files -o` output re-fed to a fataling `git add`**
- **Category**: Correctness (robustness edge)
- **Observation**: `git ls-files -o` C-quotes non-ASCII paths (core.quotePath); the quoted literal fed to
  `git add` would not match and would fatal — the exact crash class task.84 eliminates, for special-char names.
- **Impact**: Low probability in this repo; but the new-files path should not reintroduce a fataling add.
- **Recommendation**: Enumerate with `git ls-files -o -z --exclude-standard` and split on `\0`.

**Total Issues**: HIGH: 0, MEDIUM: 1, LOW: 1.

---

## NFR Assessment

- **Performance — PASS**: one `git ls-files -o` replaces the old `git add`; drop-log uses cheap `existsSync` stats.
- **Reliability — PASS**: primary goal met (no more pre-finalise halt on a stale path); leak guard unchanged. CR-2 is a residual edge routed to qa-fix.
- **Security — PASS**: no auth/secrets/crypto; injected git-runner; no new external surface.
- **Maintainability — PASS**: surgical, well-commented; injectable-runGit boundary preserved for staging; strong spec coverage.

---

## Code Review (Step 3b)

**Correctness bugs (1 high-confidence):**
- [medium/high] `src/mastra/pipeline/tools/commit.ts` (drop-log) — staged tracked-deletion false-reported as dropped → derive drop set from git staged state. **Promoted to gate top_issues as CR-1.**

**Cleanups / robustness (2):**
- `src/mastra/pipeline/tools/commit.ts` (new-files enum) — C-quoted ls-files output re-fed to `git add` can fatal on non-ASCII names → use `-z`. **Promoted to gate top_issues as CR-2** (aligned with task's no-crash mission).
- `src/mastra/pipeline/tools/commit.ts` — the drop-log's fs pass could be folded into the guard's existing `git diff --cached` read (advisory; CR-1 fix naturally does this).

---

## Regression Testing

Full `npm test` suite: **1538/1538 pass, 0 fail** — no regressions in any module. `commit.spec.ts` 51/51 (3 new + 4 updated). `tsc --noEmit` clean; `biome check` clean on both changed files.

---

## Final Assessment

**Gate Status**: CONCERNS
**Rationale**: Core fix correct and fully verified; two aligned robustness findings (CR-1 medium, CR-2 low) in the new drop-log/enumeration routed to qa-fix.
**Quality Score**: 85/100
**Deployment Recommendation**: CONDITIONAL — address CR-1 and CR-2.

**Next Steps**: qa-fix cycle 1 addresses CR-1 + CR-2; re-review → expected PASS.

---

## Bug Resolution Summary (Re-review cycle 2 — 2026-07-07)

**Updated Gate**: PASS (was CONCERNS) · Quality 95/100 · Deployment APPROVED

- **CR-1 (medium) — CLOSED**: the drop-log now derives its set from git staged state
  (`git diff --cached --name-only`); a reported tracked file staged as a deletion is no longer
  false-flagged as "dropped … absent from the worktree". Genuine phantoms (absent from disk AND unstaged)
  still log. Verified by the tracked-deletion regression assertion. Commit `fdc20fb`.
- **CR-2 (low) — DESCOPED (won't-fix in task.84)**: this is a *pre-existing, repo-wide* limitation of the
  scoped-staging path — the task.42 leak guard's own `git diff --cached --name-only` C-quotes non-ASCII
  names and would false-leak-throw independent of this change, so `-z` on the enumeration alone cannot
  achieve no-throw (empirically: staging the file then tripping the guard). A correct fix NUL-delimits
  every name-listing call including the §4-protected guard → a separate NUL-safety task. Documented inline
  in `commit.ts` and in the gate `recommendations.future`.

**Verification**: `tsc --noEmit` clean · `commit.spec.ts` 51/51 · full `npm test` **1538/1538** · `biome check` clean.

**Re-review outcome**: ✅ **PASS** — no in-scope blocking/concern issues remain; the sole residual (CR-2)
is explicitly out of task.84 scope and pre-existing.
