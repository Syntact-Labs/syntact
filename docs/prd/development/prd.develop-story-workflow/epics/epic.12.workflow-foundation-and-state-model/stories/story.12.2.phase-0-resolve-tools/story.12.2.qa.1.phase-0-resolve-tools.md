# QA Report: Story 12.2 — Phase-0 resolve tools

**Epic**: Epic 12 — Workflow Foundation and State Model
**Story**: 12.2 — Phase-0 resolve tools (story-ref → absolute file + epic/story IDs + epic branch)
**QA Engineer**: QA (develop-story pipeline, Step 5)
**Testing Completed**: 2026-06-11
**Status**: PASS

---

## Executive Summary

Story 12.2 completes the Phase-0 story resolver from a bare-path stub into a full ref-form resolver with the FR2 / R3-2 / R3-9 HALT guards, wired through the settled `setState(terminalReason='halt')` → `bail` mechanism. The change is confined to two source files plus one new co-located spec (and the removal of superseded stub tests). Every acceptance criterion (AC1–AC6) and integration verification (IV1–IV3) is fully traced to implementing code and covering tests. All gates are green: `resolve-story.spec.ts` 19/19, the full strip-types suite 542/542, and `tsc --noEmit` clean. **Gate: PASS (100/100).**

## Review Methodology

- Adaptive strategy override: **direct tools only** — story is small (<5 changed files) and has >500 documented passing tests, so parallel agents add no value.
- Caller-supplied traceability matrix consumed (`.summaries/qa-traceability-matrix.md`) — AC extraction and code/test mapping performed by the Phase-5 Explore mapper; QA verified the mapping.

## Testing Scope

### Prerequisites Verified ✅

- [x] Code implemented and functional (resolver + wrapper step + spec)
- [x] Test suite exists and passes (19 new cases; 542 total)
- [x] `tsc --noEmit` clean (IV3)
- [x] Active PR exists (#129, OPEN, targets epic branch)

### Testing Approach

- [x] Automated Testing (node:test strip-types runner)
- [x] Static type checking (`tsc --noEmit`)
- [x] Requirements traceability (caller-supplied matrix)

## Test Results Summary

### Acceptance Criteria Status

| AC  | Status  | Test Result | Notes |
| --- | ------- | ----------- | ----- |
| AC1 | ✅ PASS | Verified | All 6 ref forms (abs/rel/dir/bare/gh-issue/jira-key) resolve to the same absolute file; epicId/storyId/storyDir/epicBranch derived (`resolve-story.spec.ts:86-110`). |
| AC2 | ✅ PASS | Verified | Unresolved ref and parent-epic-not-found both HALT (`spec:114-123`). |
| AC3 | ✅ PASS | Verified | Terminal statuses (ready-for-review/accepted/cancelled) HALT; deprecated synonym `Ready for QA` normalized before gating (`spec:145-155`). |
| AC4 | ✅ PASS | Verified | Missing `epic:` HALT ordered before epic-not-found (`spec:135-141`); unexpected status `Frobnicated` HALTs R3-2 (`spec:159-162`). |
| AC5 | ✅ PASS | Verified | `Planned`/`Draft`/`In Progress`/`Ready for Development` all proceed (`spec:166-172`). |
| AC6 | ✅ PASS | Verified | Settled HALT: `setState(terminalReason='halt')` then `bail` (`resolve-story-step.ts:88-91`). |
| IV1 | ✅ PASS | Verified | `accepted` fixture halts, `Planned` proceeds; no write side-effects. |
| IV2 | ✅ PASS | Verified | Out-of-clone path resolves unresolved — proves FR21 re-rooting (`spec:127-131`). |
| IV3 | ✅ PASS | Verified | `tsc --noEmit` clean; pure helper stays `@mastra/core`-free; discriminated-union output contract preserved. |

## Issues Found

No HIGH or MEDIUM severity issues. No bug reports created.

**LOW / future hardening (non-blocking):** `realFsOps.grepFrontmatter` interpolates the lookup value into a `RegExp` without escaping. Current callers pass numeric issue IDs and `[A-Z]+-\d+` Jira keys (regex-safe), so there is no live defect — but escaping would harden against future ref forms. Logged in the gate's `recommendations.future`.

## NFR Compliance Assessment

| NFR | Status | Notes |
| --- | ------ | ----- |
| Security | ✅ PASS | Read-only; no secrets/auth/network; injected fs ops; FR21 re-rooting rejects out-of-clone paths. |
| Performance | ✅ PASS | Deterministic offline resolution; recursive walk bounded to the clone docs tree. |
| Reliability | ✅ PASS | Ordered HALT guards, try/catch around all fs reads, settled bail preserves the resume snapshot (D2). |
| Maintainability | ✅ PASS | 19 hermetic tests, shared matcher, established patterns reused, tsc clean. |

## Standards Compliance

- ESM, named exports, no default exports, `.ts` import extensions only where required by the strip-types runner — matches `coding-standards.md` and the sibling `develop-loop-check.ts` / `resume-gate-decision.spec.ts` patterns.
- Decision logic kept in the `@mastra/core`-free `resolve-story.ts`; the `createStep` wrapper stays spec-free (strip-types constraint honoured).

## Test Artifacts

### Files Reviewed

- `src/mastra/workflows/develop-story/steps/resolve-story.ts`
- `src/mastra/workflows/develop-story/steps/resolve-story-step.ts`
- `src/mastra/workflows/develop-story/steps/resolve-story.spec.ts`
- `src/mastra/workflows/develop-story/develop-story-workflow.spec.ts`

### Test Commands Executed

```bash
node --experimental-strip-types --test "src/**/resolve-story.spec.ts"   # 19/19 pass
node --experimental-strip-types --test "src/**/*.spec.ts"               # 542/542 pass
node ./node_modules/typescript/bin/tsc --noEmit                          # clean
```

## Final Assessment

### Gate Status: PASS

**Rationale**: Complete AC + IV coverage, all automated gates green, no blocking issues. One LOW future-hardening note recorded without affecting the gate.

### Deployment Recommendation: APPROVED

**Conditions**: None.

### Next Steps

1. Proceed to finalise (DoD verification) and accept.

---

**Gate File**: `story.12.2.gate.1.phase-0-resolve-tools.yml` (co-located)
**Traceability Matrix**: `.summaries/qa-traceability-matrix.md` (co-located)
