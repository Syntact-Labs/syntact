# QA Report: Story 6.5 — Re-materialize-on-resume gate

**Epic**: Epic 6 — Workspace provisioning & multi-repo isolation
**Story**: 6.5 — Re-materialize-on-resume gate
**QA Engineer**: QA Engineer
**Testing Completed**: 2026-06-06
**Status**: PASS

---

## Executive Summary

Story 6.5 delivers the deterministic FR12a re-materialize-on-resume gate as importable modules + tests
only (no workflow assembly, no `index.ts` change). The implementation is faithful to the story's discriminated
-union halt contract and NFR8 secret discipline, fully test-covered at the helper level, and type-clean at the
step level. All 4 acceptance criteria are implemented and covered; all 5 integration verifications pass
(IV5 via `tsc`, IV4 via `git diff`). **Gate: PASS, quality score 100/100.** No issues found.

## Review Methodology

- Adaptive strategy override: **direct tools** — story is small (4 code files) and this is a first review.
- Caller-supplied traceability matrix consumed (`.summaries/qa-traceability-matrix.md`) — internal AC mapping skipped.

## Testing Scope

### Prerequisites Verified ✅

- [x] Code implemented and functional
- [x] Test suite exists and passes (50/50)
- [x] PR #60 open against the epic branch
- [x] Dependencies (6.2/6.3/6.4 modules) present on disk

### Testing Approach

- [x] Automated Testing (node:test suite)
- [x] Static analysis (tsc --noEmit, hygiene greps)
- [x] Security review (NFR8 secret discipline)

## Test Results Summary

### Acceptance Criteria Status

| AC  | Status  | Test Result | Notes |
| --- | ------- | ----------- | ----- |
| AC1 (deterministic gate; warm no-op restores handles) | ✅ PASS | `isWorkingTreeReady` + IV2 warm-no-op test | fs + injected-git branch check; warm path returns `{ ok:true, reMaterialized:false }` |
| AC2 (cold tree re-runs Phase -1: re-clone + fetch + checkout) | ✅ PASS | IV1 cold-reconstruct test | HEAD == storyBranch after reconstruct; story-branch content restored |
| AC3 (re-provision sandbox bound to re-materialized workingDir) | ✅ PASS | IV1 (sandbox spy bound once to workingDir, started) | gate step writes `sandboxId` to state, handle to requestContext |
| AC4 (branch absent on origin → blockingIssues HALT, R3-14) | ✅ PASS | IV3 branch-absent test | `BranchAbsentError` names the branch; step returns `{ ok:false, blockingIssues }` |

### Integration Verification Status

| IV  | Status | Evidence |
| --- | ------ | -------- |
| IV1 cold resume reconstructs the tree | ✅ PASS | spec: rebuilds tree at story branch + binds sandbox |
| IV2 warm no-op is fast (no re-clone) | ✅ PASS | spec: `isWorkingTreeReady` true, spy `cloneRepo` 0 calls |
| IV3 branch absent → HALT | ✅ PASS | spec: `BranchAbsentError`, secret-free message |
| IV4 `src/mastra/index.ts` unchanged | ✅ PASS | `git diff` clean on index.ts |
| IV5 `tsc --noEmit` clean | ✅ PASS | exit 0 |

## Issues Found

None. No HIGH, MEDIUM, or LOW severity issues.

## NFR Compliance Assessment

### Security ✅ PASS
NFR8 honoured — the resolved `GitCredential` goes to `requestContext` only, never `setState`; error messages
are secret/URL-free (IV3 asserts no `file://` in the message); no hardcoded secrets; no `console` logging.

### Performance ✅ PASS
Warm path is a no-op (no re-clone) — meets the <2s NFR3 warm-resume budget. Cold path is network-bound and
explicitly outside that budget by design.

### Reliability ✅ PASS
Discriminated-union clean-halt contract; broad catch returns the blocking variant rather than rethrowing;
`BranchAbsentError` (R3-14) is a deliberate non-retryable HALT; the helper clears a stale partial dir before
re-cloning (covered by a dedicated test).

### Maintainability ✅ PASS
6 co-located `node:test` cases (50/50 suite); `tsc --noEmit` clean; no `any`/`@ts-ignore`/non-null assertions
in production code; the helper stays relative-import-free (injected deps + type-only imports), matching the
`provision.ts` / `bind-sandbox-step.ts` / `resolve-credentials-step.ts` exemplars exactly.

## Test Architecture Assessment

- **Co-location**: `re-materialize.spec.ts` sits beside `re-materialize.ts` ✅.
- **Coverage**: helper fully covered via dependency injection (real host `git`, real 6.2 `cloneRepo` against
  `file://` fixtures, spy `createRunSandbox`). The thin gate step is `tsc`-only by the documented 6.1–6.4
  caveat — its wrapped behaviour is covered by the helper spec.
- **Fixtures**: offline, hermetic `file://` bare repos built at test time; temp dirs cleaned in `after`.
- **Edge cases**: wrong-branch-checked-out, missing-`.git`, stale-non-empty-dir, branch-absent — all tested.

## Standards Compliance

Matches `coding-standards.md`: named exports, kebab-case files, `zod` schemas with `.describe(...)`, no
relative production imports in the helper, additive-only `state.ts` change, `index.ts` untouched.

## Final Assessment

### Gate Status: PASS

**Rationale**: All ACs implemented and verified; all IVs pass; NFRs all PASS; no issues. Quality score 100/100.

### Deployment Recommendation: APPROVED

**Conditions**: None. (Note: modules are not yet wired into a running workflow — assembly is Workflow
Foundation / Epic 11.2 scope, as the story scopes.)

### Next Steps

1. Proceed to `/finalise` (DoD verification).

---

**Gate File**: `story.6.5.gate.1.re-materialize-on-resume-gate.yml` (co-located)
**Traceability Matrix**: `.summaries/qa-traceability-matrix.md` (co-located)
