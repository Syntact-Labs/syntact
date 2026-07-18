# QA Report: Story 13.6 — Deny/abort teardown + resume-detector awareness

**Epic**: Epic 13 — Supervised Execution and Approvals
**Story**: 13.6 — Deny/abort teardown + resume-detector awareness
**QA Engineer**: QA Engineer
**Testing Completed**: 2026-06-12
**Status**: PASS

---

## Executive Summary

Story 13.6 closes the two durability seams on the Story 13.2 approval-gate primitive with additive-only
changes. The implementation is clean, fully tested, and verified end-to-end. All three acceptance criteria
and all five integration-verification points (IV1–IV5) are covered by 612/612 passing unit tests plus two
purpose-built `*.harness.ts` end-to-end proofs that drive the *production* `createCleanupHooks` and
`resumeDevelopStoryRun` entrypoints. `tsc --noEmit` is clean and the diff is strictly additive
(`src/mastra/index.ts` byte-identical to HEAD). **Gate: PASS (100/100).** No issues, no bug reports.

## Review Methodology

Adaptive strategy: **direct tools** (rule 1 — story carries documented test coverage of 612 tests; rule 2
— ≤5 source files changed). No parallel agents required. PR #147 (OPEN). First review (no prior gate).

## Testing Scope

### Prerequisites Verified ✅

- [x] Code implemented and functional
- [x] Full test suite exists and passes (612/612)
- [x] Dependencies available
- [x] Active PR (#147, OPEN) for the branch

### Testing Approach

- [x] Automated Testing (unit specs under strip-types)
- [x] End-to-end harnesses (via `tsx`, excluded from `npm test` by design)
- [x] Static analysis (`tsc --noEmit`)
- [x] Security review (NFR8 no-leak assertions)

## Test Results Summary

### Acceptance Criteria Status

| AC | Status | Test Result | Notes |
| --- | --- | --- | --- |
| AC1 — deny/abort → `bail()` + FR23 clean teardown (dir removed, sandbox destroyed) | ✅ PASS | Verified | `deny-teardown.harness.ts` drives production `createCleanupHooks.onFinish` for deny + abort; asserts `workingDir` gone from disk and `sandbox.destroy()` fired (IV1) |
| AC2 — resume-detector distinguishes approval (`re-present`) from durability (`continue`) via a pure discriminator | ✅ PASS | Verified | `resume-gate-decision.spec.ts` (3 new tests for `classifyResumeSuspend`/`isApprovalSuspend`); `resume-represent.harness.ts` gate guard asserts the real gate returns `recommendedStage: 0` without advancing (IV2) |
| AC3 — cold-resumed approval re-materializes the clone then re-presents (no skip) | ✅ PASS | Verified | `resume-represent.harness.ts` cold path: deletes the working dir, cold re-clone restores the committed sentinel (FR12a), run re-suspends with `pendingApproval` intact (IV3) |

### Integration Verification Status

| IV | Status | Evidence |
| --- | --- | --- |
| IV1 — deny round-trip leaves no working dir + no live sandbox; abort identical | ✅ PASS | `deny-teardown.harness.ts` (deny + abort scenarios) |
| IV2 — pure `classifyResumeSuspend` mapping; gate does not silently advance an approval snapshot | ✅ PASS | `resume-gate-decision.spec.ts` + harness gate-guard scenario (incl. on-halt label) |
| IV3 — cold re-clone restores sentinel then re-presents (`suspended`, markers set) | ✅ PASS | `resume-represent.harness.ts` cold scenario |
| IV4 — durability suspend in a fresh process continues silently (regression guard) | ✅ PASS | `resume-represent.harness.ts` durability scenario |
| IV5 — gate-unset baseline; secret never in state/snapshot/trace/teardown logs; `tsc` clean; `index.ts`/spine unchanged | ✅ PASS | NFR8 assertions in both harnesses; `tsc --noEmit` exit 0; `git diff` on `index.ts` empty; additive-only diff |

## Issues Found

None. No HIGH, MEDIUM, or LOW severity issues identified. No bug reports created.

## Requirements Traceability

| Requirement | Coverage | Given-When-Then |
| --- | --- | --- |
| AC1 / IV1 deny teardown | full | **Given** a suspended approval gate, **when** resumed with `{decision:'deny'}` (and `'abort'`) and the production cleanup hook runs against the denied state, **then** `terminalReason` is set, the working dir is removed from disk, and `sandbox.destroy()` is called |
| AC2 / IV2 discriminator | full | **Given** a `suspendedFor` value, **when** `classifyResumeSuspend` is evaluated, **then** `'approval'`→`'re-present'` and `'durability'`/absent→`'continue'`; **and** the resume-detector gate on an approval snapshot returns `recommendedStage:0` with markers intact and no agent call |
| AC3 / IV3 cold re-present | full | **Given** an approval suspend whose working tree is deleted, **when** resumed cold with no decision, **then** the clone is re-materialized from origin (sentinel restored) and the run re-suspends with the same `pendingApproval` |
| IV4 durability passthrough | full | **Given** a durability suspend, **when** resumed, **then** it continues silently with no re-present and no spurious approval pause |
| IV5 NFR8 / baseline | full | **Given** a fake resolved token threaded through the run, **when** state/snapshot/payload/logs are serialized, **then** the token is absent everywhere; **and** `index.ts`/spine are unchanged |

**Coverage: 3/3 ACs full, 5/5 IVs full. No gaps.**

## NFR Compliance Assessment

### Security ✅ PASS
NFR8 no-leak asserted in both harnesses — a fake resolved git token is absent from serialized state, the
snapshot, the re-presented `pendingApproval` payload, the report note, and the (forced) teardown warning
logs. `cleanupRun` logs only error messages. The `FAKE_SECRET` sentinel is test-only.

### Performance ✅ PASS
No performance-sensitive paths added. The approval-aware branch short-circuits **before** the model-backed
resume-detector agent, saving a model call on an approval re-present. Warm/cold resume budgets (Epic-11)
are unchanged.

### Reliability ✅ PASS
Teardown is best-effort — `sandbox.destroy()` and `rm` run in independent try/catch blocks (a failed
destroy still removes the dir). The re-present preserves `suspendedFor`/`pendingApproval`, so a pending
request is never dropped. The durability path is byte-identical to Story 11.3 (IV4 regression guard
confirms).

### Maintainability ✅ PASS
Pure discriminators are unit-tested (14 tests under strip-types), the strip-types boundary is respected
(harnesses isolated to `*.harness.ts`), the diff is additive-only, and the code mirrors established
patterns (`resolveResumeChoice`, `approval-gate-step.harness.ts`).

## Test Artifacts

### Files Reviewed

- `src/mastra/workflows/develop-story/steps/resume-gate-decision.ts`
- `src/mastra/workflows/develop-story/steps/resume-gate-decision.spec.ts`
- `src/mastra/workflows/develop-story/steps/resume-detector-gate-step.ts`
- `src/mastra/workflows/develop-story/deny-teardown.harness.ts`
- `src/mastra/workflows/develop-story/resume-represent.harness.ts`

### Test Commands Executed

```bash
node --experimental-strip-types --test "src/**/*.spec.ts"   # 612/612 pass
node_modules/.bin/tsx src/mastra/workflows/develop-story/deny-teardown.harness.ts      # PASS
node_modules/.bin/tsx src/mastra/workflows/develop-story/resume-represent.harness.ts   # PASS
node_modules/.bin/tsc --noEmit                              # exit 0
git diff --quiet 3023f0a -- src/mastra/index.ts            # unchanged (IV5)
```

## Final Assessment

### Gate Status: PASS

**Rationale**: All ACs and IVs verified with passing automated evidence; all four NFRs PASS; additive-only,
revert-by-PR change with no spine or registration impact. Quality score 100/100.

### Deployment Recommendation: APPROVED

**Conditions**: None.

### Next Steps

1. Proceed to `/finalise` (DoD verification) — pipeline Step 7.
2. Merge PR #147 into the epic branch when the epic's stories are complete.

---

**QA Report Reference**: `story.13.6.qa.1.deny-teardown-and-resume-awareness.md` (co-located)
**Gate File**: `story.13.6.gate.1.deny-teardown-and-resume-awareness.yml` (co-located)
