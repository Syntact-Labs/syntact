# QA Report: Task 85 — NUL-safe scoped staging in commit.ts

**Task**: [Link to task document](./task.85.commit-staging-nul-safety.md)
**Gate File**: [task.85.gate.1.commit-staging-nul-safety.yml](./task.85.gate.1.commit-staging-nul-safety.yml)
**QA Engineer**: QA Engineer
**Review Date**: 2026-07-13
**Testing Completed**: 2026-07-13
**Gate Status**: PASS

---

## Executive Summary

Task 85 makes the five scope-relevant git reads in `stageChanges()`/`assertStagedWithinScope()` NUL-safe (`-z` + a new `splitGitLinesNul` splitter) so a non-ASCII/control-char filename can no longer fatal `git add` or false-leak the task.42 over-scope guard. All 9 success criteria are met, the change is behaviour-preserving on ASCII paths, and the guard semantics are byte-identical. Independent verification (full suite 1743 pass / 0 fail, tsc clean, biome clean) and an adversarial diff code review all pass with zero findings.

**Overall Assessment**: PASS
**Deployment Recommendation**: APPROVED

---

## Testing Scope

### Prerequisites Verified

- [x] Task document exists and complete
- [x] All implementation phases (1–3) completed
- [x] Tests passing (full suite 1743/0)
- [x] Breaking changes documented (None — behaviour-preserving on ASCII)
- [x] Code on feature branch `feature/task.85.commit-staging-nul-safety` with open PR #420

### Testing Approach

- [x] Automated Testing (unit + real-repo integration via `initRepoWithOrigin`)
- [x] Regression Testing (task.42 leak/drop + task.84 phantom/deletion assertions)
- [x] Code Review (Step 3b — adversarial diff review)

### Review Methodology

Direct tools (small task: single module `commit.ts`, 3 phases, Low risk — Adaptive Review Strategy selects direct tools). Step 3b diff code review dispatched as a single read-only Explore subagent. Pre-built traceability matrix consumed (`.summaries/qa-traceability-matrix.md`, 9 SCs mapped).

---

## Implementation Verification

| Phase | Status | Test Result | Notes |
| --- | --- | --- | --- |
| Phase 1: NUL splitter + `-z` on the five reads | PASS | Verified | `splitGitLinesNul` added; `-z`+splitter on lines 291/336/357/442/450; CR-2 comment replaced; out-of-scope reads (stageFormatHeal, empty-staging guard) correctly untouched |
| Phase 2: Tests | PASS | Verified | 2 new real-repo non-ASCII cases; 8 in-scope fakeRunner specs → `\0`/`-z`; 3 stageFormatHeal specs correctly left newline |
| Phase 3: Docs + verification | PASS | Verified | tsc/npm test/biome green; registry reconciled → 🔄 In Progress |

**Overall Phase Completion**: 3/3 phases passed

---

## Success Criteria Verification

**Functional:**

| Criterion | Target | Actual | Status |
| --- | --- | --- | --- |
| Untracked non-ASCII in-scope file stages without throwing (add OR guard) | no throw | `task.85: an untracked non-ASCII…` test passes | PASS |
| Tracked-modified non-ASCII in-scope file staged (not dropped/false-flagged) | staged, no drop | `task.85: a tracked-modified non-ASCII…` test passes | PASS |
| `assertStagedWithinScope` no false over-scope leak on in-scope non-ASCII staged path | no throw | covered by `doesNotReject` in test 1 (guard runs at end of stageChanges) | PASS |

**Performance / Reliability:**

| Criterion | Target | Actual | Status |
| --- | --- | --- | --- |
| No added git round-trips | 0 extra | `-z` is a flag on existing reads | PASS |
| task.42 over-scope-throw / under-scope-warn / vendored-skip semantics unchanged | unchanged | existing guard specs green (unchanged intent) | PASS |

**Code Quality:**

| Criterion | Target | Actual | Status |
| --- | --- | --- | --- |
| `tsc --noEmit` clean | 0 errors | 0 errors | PASS |
| biome clean on changed files | 0 errors | 0 errors | PASS |
| `npm test` green incl. new cases | 100% | 1743/1743 | PASS |

**Migration / Docs:**

| Criterion | Target | Actual | Status |
| --- | --- | --- | --- |
| Registry row reconciles with frontmatter status | in sync | `sync-registry --check` in sync (🔄 In Progress) | PASS |
| Behaviour-preserving on ASCII paths | no migration | all pre-existing ASCII specs green | PASS |

---

## Breaking Changes Validation

### Breaking Change: None
Documented: Yes (§5 — "None; internal pipeline helper, behaviour-preserving on ASCII paths").
Migration Path Provided: N/A. Migration Tested: N/A. Consumer Code Updated: N/A (no call-site changes; the five reads are internal).
Notes: `-z` output splits to the identical path list as the `\n`+trim parse for all-ASCII change sets, so the staged set and guard verdicts are byte-identical.

**Overall Breaking Changes Assessment:** PASS

---

## Issues Found

**Total Issues**: HIGH: 0, MEDIUM: 0, LOW: 0

No issues identified. One non-blocking future tidy noted (see Recommendations).

---

## NFR Assessment

### Performance — PASS
`-z` is a flag on the five existing reads; no extra git process spawns. No hot-path regression.

### Reliability — PASS
Closes a latent fatal (`git add` on a C-quoted pathspec) and a false-positive (guard false-leak) class for special-character filenames — completing task.84's "staging never crashes" mission. Rollback is an isolated single-file revert; a `-c core.quotePath=false` forward-fix alternative is documented.

### Security — PASS
Parse-format change only. No credential/scrub surface touched; no new dependencies.

### Maintainability — PASS
`splitGitLinesNul` is a small, well-documented sibling to `splitGitLines`; the guard/throw/warn logic and `isWithinScope`/`isVendored` are untouched (parse format only). Comprehensive real-repo + fakeRunner coverage locks the new command shape.

---

## Code Review

Step 3b adversarial diff review (`code_review_blocking=true`) — **0 findings**.

**Correctness bugs (0):** None. Confirmed exactly the 5 scope-relevant reads switched to `-z`+`splitGitLinesNul`; the 2 out-of-scope reads (`stageFormatHeal` length-check @~407, empty-staging guard truthiness @~520) correctly left on newline `splitGitLines`; `-z` argv positioning valid (incl. `ls-files -o -z --exclude-standard -- …`); `splitGitLinesNul` filters git's trailing NUL without trimming.

**Cleanups (0):** None promoted. Spec mock delimiter (`\0`) matches asserted `-z` argv with no missed churn (suite green); both new real-repo tests are non-vacuous (they genuinely fatal without the fix).

No findings promoted to gate `top_issues` (blocking mode active, but zero high-confidence bugs).

---

## Regression Testing

| Area | Result |
| --- | --- |
| task.42 leak/drop guard specs | PASS (unchanged) |
| task.84 phantom/deletion enumerate-then-add specs | PASS (unchanged) |
| task.91 repo-wide tracked-mods staging specs | PASS (unchanged) |
| stageFormatHeal specs (out-of-scope read) | PASS (correctly newline) |
| Full suite | 1743 pass / 0 fail |

---

## Test Artifacts

### Files Reviewed
- `src/mastra/pipeline/tools/commit.ts`
- `src/mastra/pipeline/tools/commit.spec.ts`
- `docs/tasks/task-registry.md`

### Test Commands Executed
```bash
tsc --noEmit                                              # clean
node --import tsx --test src/mastra/pipeline/tools/commit.spec.ts   # 58/58
npm test                                                 # 1743/1743
biome check src/mastra/pipeline/tools/commit.ts commit.spec.ts     # clean
npm run sync-registry -- --check                         # in sync
```

### Coverage
Not separately instrumented (strip-types runner); the five reads and both crash/leak paths are directly exercised by the new real-repo cases and the migrated fakeRunner specs.

---

## Recommendations

### Immediate Actions (Blocking)
None.

### Short-term Actions (Non-Blocking)
1. Optional future tidy: `reportOutOfScopeUntracked`'s `git status --porcelain` advisory read still C-quotes a non-ASCII path (observability-only — never throws/stages). Explicitly out of task.85 scope (§4); a `-z` pass there would change the porcelain record parse.

---

## Final Assessment

**Gate Status**: PASS
**Rationale**: All 9 success criteria met; guard semantics byte-identical; full suite + tsc + biome green; adversarial code review clean. No blocking or non-blocking defects.
**Quality Score**: 100/100

**Deployment Recommendation**: APPROVED
**Conditions**: None

---

**QA Report**: co-located at `task.85.qa.1.commit-staging-nul-safety.md`
**Gate File**: co-located at `task.85.gate.1.commit-staging-nul-safety.yml`
**Next Steps**: Proceed to finalise.
