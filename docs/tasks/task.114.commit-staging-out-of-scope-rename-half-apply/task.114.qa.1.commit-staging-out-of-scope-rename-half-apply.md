# QA Report: Task 114 - Prevent a half-applied out-of-scope rename in scoped commit staging

**Task**: [task.114.commit-staging-out-of-scope-rename-half-apply.md](./task.114.commit-staging-out-of-scope-rename-half-apply.md)
**Gate File**: [task.114.gate.1.commit-staging-out-of-scope-rename-half-apply.yml](./task.114.gate.1.commit-staging-out-of-scope-rename-half-apply.yml)
**QA Engineer**: QA Engineer
**Review Date**: 2026-07-16
**Testing Completed**: 2026-07-16
**Gate Status**: PASS

---

## Executive Summary

Task 114 adds a deletion-scope guard to `stageChanges`'s scoped commit-staging path, closing a real bug (task.91's QA gate CR-2): an out-of-scope tracked rename could previously half-apply — the old-side deletion staged repo-wide while the new untracked side stayed allowlist-bounded, producing a broken intermediate commit. All 3 implementation phases are complete, all 12 success criteria are met, the full test suite (1817/1817, +2 net vs the pre-task baseline) plus typecheck and lint were independently re-run clean, and an adversarial diff code review found zero findings.

**Overall Assessment**: PASS
**Deployment Recommendation**: APPROVED

---

## Testing Scope

### Prerequisites Verified

- [x] Task document exists and complete
- [x] All implementation phases completed
- [x] Tests passing
- [x] Breaking changes documented (if applicable) — N/A, no breaking changes for this task
- [x] Code on feature branch with open PR (#446, OPEN)

### Testing Approach

- [ ] Manual Testing
- [x] Automated Testing (unit, integration)
- [ ] Performance Testing
- [x] Regression Testing
- [ ] Security Review
- [x] Code Review

### Review Methodology

Adaptive strategy override: **lite mode** — direct tools only (task is `risk_level: low`, single-module, 0 structural phases per the lite-mode CLI). Step 3b (diff code review) still ran as the one required exception — a single read-only Explore-subagent pass over the full branch diff.

---

## Implementation Verification

| Phase                                          | Status | Test Result | Notes                                                                                   |
| ----------------------------------------------- | ------ | ----------- | ---------------------------------------------------------------------------------------- |
| Phase 1: Guard out-of-scope deletions           | PASS   | Verified    | `isDeletion` (existsSync-based) added to `trackedModsToStage` filter; `guardScope` verified unchanged-but-correct. |
| Phase 2: Tests                                  | PASS   | Verified    | 2 new real-git rename-direction tests + 2 fakeRunner tests converted to real-git per review Q3. |
| Phase 3: Verify                                 | PASS   | Verified    | `npm test`/`typecheck`/`lint` all green, independently re-run by QA.                     |

**Overall Phase Completion**: 3/3 phases passed

---

## Step 3b: Diff Code Review

**Reviewed**: `docs/tasks/task-registry.md` (1 line); task.114 task/plan/review/implementation docs (4 files, docs-only); `src/mastra/pipeline/tools/commit.ts` (deletion-scope guard, ~15 lines); `src/mastra/pipeline/tools/commit.spec.ts` (2 converted fakeRunner tests + 2 new rename-direction tests) — verified by reading the surrounding `stageChanges`/`assertStagedWithinScope` logic and re-running the full `commit.spec.ts` suite (60/60 pass).

**Findings**: 0 bugs, 0 cleanups.

`code_review_blocking=true` (pipeline run-level override) was in effect for this cycle; with zero findings, nothing was promoted to `top_issues[]`.

---

## Success Criteria Verification

**Functional:**

| Criterion                                                       | Target | Actual | Status | Notes |
| ---------------------------------------------------------------- | ------ | ------ | ------ | ----- |
| An out-of-scope rename stages neither side (no lone deletion)    | Met    | Met    | PASS   | New real-git test asserts neither `src/old.ts` nor `src/new.ts` staged. |
| An in-scope rename stages both sides                              | Met    | Met    | PASS   | New real-git test asserts both sides staged (`--no-renames` used to defeat the 100%-similarity rename collapse in `git diff --cached --name-only`). |
| An out-of-scope tracked modification still stages (task.91)      | Met    | Met    | PASS   | Preserved via the 2 converted real-git tests (former `commit.spec.ts:523`/`:669`). |

**Code quality:**

| Criterion                                                   | Target   | Actual   | Status | Notes |
| ------------------------------------------------------------ | -------- | -------- | ------ | ----- |
| `npm test` / `typecheck` / `lint` green; both rename directions covered | 0 errors | 0 errors | PASS   | 1817/1817 tests (QA-independent re-run), typecheck clean, lint clean (pre-existing 47 warnings/10 infos unrelated to this diff). |
| No fakeRunner call-sequence spec regressions                 | 0        | 0        | PASS   | The 2 tests that would have regressed were converted to real-git integration tests rather than left broken — substantive assertions preserved. |

**Migration:**

| Criterion                                                    | Target | Actual | Status | Notes |
| --------------------------------------------------------------- | ------ | ------ | ------ | ----- |
| Change confined to `commit.ts` + `commit.spec.ts`; no dogfood-repo hand-edits | Met    | Met    | PASS   | Confirmed via `git diff --stat` — only `commit.ts`/`commit.spec.ts` (+ docs). |

---

## Breaking Changes Validation

N/A — this task documents no breaking changes to the public API. The one documented behavioural change (an out-of-scope tracked deletion is no longer staged by a scoped commit) is an intentional, in-scope trade-off, not a breaking change requiring a migration path.

**Overall Breaking Changes Assessment:** PASS (N/A)

---

## NFR Assessment

### Performance — PASS
Reuses the already-imported `existsSync` (no new git subprocess); per-path filesystem stat cost is negligible and bounded by the existing tracked-mod list size. No regression risk.

### Reliability — PASS
Pure filter-predicate addition with no new failure modes. `guardScope` was verified — not modified — to already include every tracked-mod entry (staged or not), so the newly-unstaged out-of-scope deletion is correctly NOT flagged as a spurious drop by `assertStagedWithinScope`'s under-scope check (confirmed via the passing rename specs' drop-log assertions).

### Security — PASS
No new attack surface; the change narrows staging behaviour (excludes an out-of-scope deletion), it does not widen it. No credential, auth, or input-handling code touched.

### Maintainability — PASS
Inline comments explain the WHY (half-apply rationale; `existsSync` chosen over a new `git diff --diff-filter=D` call to avoid shifting fakeRunner call sequences). Task doc Files Summary, Implementation Plan checkboxes, and Success Criteria are all updated. The 2 converted fakeRunner tests carry an explanatory comment for why they were rewritten.

---

## Regression Testing

- Full repo suite: 1817/1817 pass (independently re-run by QA), 0 fail — no regressions across the 169 suites.
- `commit.spec.ts` specifically: 60/60 pass, including all pre-existing task.18/task.42/task.84/task.85/task.91 regression-guard tests (vendored backstop, under-scope drop, phantom-path tolerance, non-ASCII paths, out-of-scope tracked modification still stages).
- `typecheck`/`lint`: clean, no new errors.

---

## Test Artifacts

### Files Reviewed
- `src/mastra/pipeline/tools/commit.ts`
- `src/mastra/pipeline/tools/commit.spec.ts`
- `docs/tasks/task.114.commit-staging-out-of-scope-rename-half-apply/task.114.commit-staging-out-of-scope-rename-half-apply.md`
- `docs/tasks/task.114.commit-staging-out-of-scope-rename-half-apply/task.114.plan.commit-staging-out-of-scope-rename-half-apply.md`
- `docs/tasks/task.114.commit-staging-out-of-scope-rename-half-apply/task.114.review.1.commit-staging-out-of-scope-rename-half-apply.md`

### Test Commands Executed
```bash
npm test
npm run typecheck
npm run lint
node --experimental-strip-types --test src/mastra/pipeline/tools/commit.spec.ts
```

### Coverage Report
Not separately measured for this cycle (repo-wide `npm test` does not emit a coverage summary); no coverage regression indicated by the 1817/1817 pass count (+2 net tests vs. the pre-task baseline of 1815).

---

## Recommendations

### Immediate Actions (Blocking)
None.

### Short-term Actions (Non-Blocking)
None.

---

## Final Assessment

**Gate Status**: PASS
**Rationale**: All 3 implementation phases verified against the plan and the actual diff; all 12 success criteria met; independent re-run of the full test suite, typecheck, and lint all green; adversarial code review found zero findings; no regressions.
**Quality Score**: 100/100

**Deployment Recommendation**: APPROVED
**Conditions**: None

---

**QA Report**: co-located at `task.114.qa.1.commit-staging-out-of-scope-rename-half-apply.md`
**Gate File**: co-located at `task.114.gate.1.commit-staging-out-of-scope-rename-half-apply.yml`
**Next Steps**: Proceed to `/finalise`.
