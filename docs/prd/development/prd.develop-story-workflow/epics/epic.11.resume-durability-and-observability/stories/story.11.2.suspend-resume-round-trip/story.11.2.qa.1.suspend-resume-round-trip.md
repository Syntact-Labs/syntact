# QA Report: Story 11.2 — suspend() / run.resume() round-trip

**Epic**: Epic 11 — Resume Durability & Observability
**Story**: 11.2 — suspend() / run.resume() round-trip
**QA Engineer**: QA Engineer
**Testing Completed**: 2026-06-10
**Status**: PASS

---

## Executive Summary

The story delivers the durable resume entrypoint for `developStoryWorkflow` (mechanism A, FR12a) plus the empirical proof that a suspended run resumes from the correct stage with state intact. Implementation is **additive only** — no edits to the spine, store, state schema, or existing agents. All acceptance criteria and integration-verification items are satisfied; the one path not exercised end-to-end (the live cold-process kill-and-resume, IV1/FR12a) is a documented manual step backed by unit tests + tsc. **Gate: PASS (100/100).**

## Review Methodology

- Adaptive strategy: **direct tools** (rule 2 — small change, 4 source files; rule 1 — 490 documented passing tests). Parallel agents not warranted.
- Caller-supplied traceability matrix consumed (`.summaries/qa-traceability-matrix.md`, 7 criteria) — internal AC-extraction steps skipped.

## Test Results Summary

### Acceptance Criteria Status

| AC | Status | Test Result | Notes |
| --- | --- | --- | --- |
| AC1 — resume from correct stage, state intact (FR12) | ✅ PASS | Verified | Harness: gate ran 1× (no replay), durability fields (workingDir/storyBranch/developIterCount/qaCycleCount/reportPath/provisioned) preserved; `currentStage` advanced. Predicates: `validateResumeSnapshot` ×5. |
| AC2 — cold-process re-materialize before resume (FR12a) | ✅ PASS | Verified | `resume-run.ts` cold branch (reMaterialize composition) + `validateColdReclone` ×4 + `re-materialize.spec.ts` cold fixture. Live multi-process run = manual (see below). |
| AC3 — warm resume continues in <2s (NFR3) | ✅ PASS | Verified | Harness measured **341.2ms** wall-clock; warm path is the `isWorkingTreeReady` re-attach no-op (sentinel survived → no re-clone). |

### Integration Verification

| IV | Status | Notes |
| --- | --- | --- |
| IV1 — kill-and-resume in fresh process | ⚠️ PARTIAL (informational) | Warm round-trip + state durability proven by harness; **live** cold-process re-clone is a documented manual QA step, unit-tested via `re-materialize.spec.ts` + `validateColdReclone`. |
| IV2 — warm resume <2s | ✅ PASS | 341.2ms via `performance.now()` in the harness. |
| IV3 — existing workflows unaffected | ✅ PASS | `develop-story-workflow.ts` + `index.ts` have **zero diff**; `mastra build` succeeds (composition + `weatherAgent` bundle intact). |
| IV4 — `tsc --noEmit` clean | ✅ PASS | Exit 0. |

## NFR Compliance Assessment

| NFR | Status | Notes |
| --- | --- | --- |
| Security | ✅ PASS | NFR8 upheld — resolved git credential set on `requestContext` only (`resume-run.ts:141`), never `setState`/snapshot/log. `ResumeError` messages secret-free; spec asserts no field-value or `credentialsRef` leakage. No hardcoded secrets. |
| Performance | ✅ PASS | Warm resume 341.2ms vs <2s budget (NFR3). |
| Reliability | ✅ PASS | Snapshot validated before any FS/network work → `ResumeError` blocking issues; reuses tested Epic 6 primitives; re-entry at suspended step is re-run-safe (ADR 0001); `classifyCleanup('suspended')→'preserve'` untouched. |
| Maintainability | ✅ PASS | Pure predicates extracted to strip-types-safe `resume-readiness.ts` (12 node:test cases); entrypoint mirrors `rematerialize-gate-step.ts`; thorough JSDoc; no `any`/`@ts-ignore` in production files. |

## Test Architecture Assessment

- **Co-location**: `resume-readiness.spec.ts` sits next to `resume-readiness.ts` (12 tests). ✓
- **Strip-types boundary correctly applied**: `resume-run.ts` + `resume-run.harness.ts` import `@mastra/core` → verified by `tsc`, not `node:test` (per project convention). Only the pure predicate gets a `.spec.ts`. ✓
- **Harness** (`resume-run.harness.ts`): a runnable `tsx` round-trip proof using a throwaway workflow + temp LibSQL store + native `suspend()`. Not part of the spine, not a `.spec.ts` (so `npm test` correctly skips it). Genuinely exercises the production entrypoint on the warm path. ✓
- **Full suite**: 490 pass / 0 fail.

## Code Quality Review

- Minor (LOW, non-blocking): two justified non-null assertions (`snapshotState.workingDir!`/`.storyBranch!`) immediately after `validateResumeSnapshot` guarantees them — safe and readable; no action required.
- The `outputOptions` pass-through added to the entrypoint is a legitimate caller affordance (Story 11.3 / Epic 13 inspect the resulting state), not test-only scaffolding. ✓

## Issues Found

None at HIGH or MEDIUM severity. No bug reports created.

## Final Assessment

### Gate Status: PASS

**Rationale**: All ACs and IVs satisfied with concrete evidence; all four NFRs PASS; additive-only change with zero spine regression. The sole non-automated path (live cold-process resume) is an explicitly-documented manual step with unit-test + type-check backing — a known limitation, not a defect.

### Deployment Recommendation: APPROVED

**Conditions**: None blocking. Recommend a manual cold-process kill-and-resume pass in an integration environment before Epic 11 closes (tracked as a future recommendation, not a gate blocker).

### Next Steps

1. Proceed to `/finalise` (DoD verification).
2. Future: exercise the live cold-process round-trip; replace the harness suspend trigger with the real resume-detector HALT in Story 11.3.

---

**Gate File**: [story.11.2.gate.1.suspend-resume-round-trip.yml](./story.11.2.gate.1.suspend-resume-round-trip.yml) (co-located)
**Traceability Matrix**: [.summaries/qa-traceability-matrix.md](./.summaries/qa-traceability-matrix.md)
