# QA Report: Story 9.2 — developAgent — sandboxed code edits toward acceptance criteria

**Epic**: Epic 9 — Functional Agents
**Story**: 9.2 — developAgent — sandboxed code edits toward acceptance criteria
**QA Engineer**: QA Engineer
**Testing Completed**: 2026-06-09
**Status**: CONCERNS

---

## Executive Summary

The implementation is complete, clean, and well-tested at the unit level. All committed tasks (1–5, 7) are done; Task 6 (throwaway harness IV1–IV3) is explicitly deferred to QA because it requires a live cloned-repo fixture and model credentials. `tsc --noEmit` is clean, the full suite is **293/293 green** (93 of those in the three new specs), and the three architectural seams this story hinges on — **NFR9** (sandbox-only exec), **FR21** (`repoRoot`), and **FR6** (restricted write surface, no hard-coded coverage) — are correctly implemented and verified by inspection + tests.

The gate is **CONCERNS** for one reason only: the end-to-end agent behavior (real code edits + sandbox test run + byte-for-byte read-only sections) has not yet been demonstrated at runtime. This mirrors the documented strip-types constraint (Agent/tool wrappers get no `.spec.ts`) and the Story 9.1 precedent.

**Review Methodology**: Adaptive strategy override: lite mode — direct tools only.

## Test Results Summary

### Acceptance Criteria Status

| AC  | Status | Test Result | Notes |
| --- | ------ | ----------- | ----- |
| AC1 — edits + structured output (`result.object`) | ⚠️ PARTIAL | Schema parse covered | `developOutputSchema` parse accept/reject tested; full agent edit behavior deferred to harness (IV1) |
| AC2 — sandbox-only exec (NFR9) | ⚠️ PARTIAL | Seam verified | `runTestsTool` routes through `runRepoCommand`/`requestContext.get('sandbox')`; no host `child_process` in new source; runtime exec deferred to harness (IV2) |
| AC3 — first-iteration context contract | ⚠️ PARTIAL | Wiring verified | `alwaysLoadContextTool` + `planFreshnessTool` wired; consumption encoded in instructions; not unit-testable |
| AC4 — FR6 restricted write surface | ✅ PASS | Verified | `dev-record.spec.ts` asserts AC/Dev-Notes/Testing remain byte-for-byte unchanged; `assertWritable` rejects read-only sections (IV3 logic) |
| AC5 — coverage gate from repo config, never hard-coded | ✅ PASS | Verified | `resolveCoverageGate` + `classifyTestRun` parse threshold from config; explicit tests prove no 80/95 fallback |
| IV4 — regression gate | ✅ PASS | Verified | `tsc --noEmit` clean; 293/293 tests green; `weatherAgent`/composition load unchanged |

## Issues Found

### MEDIUM Severity Issues (1)

#### Issue 1: IV1–IV3 end-to-end harness verification deferred

**Severity**: MEDIUM
**Category**: Test Architecture / Requirements Traceability
**Observation**: The throwaway-harness integration verifications — IV1 (`out.filesModified.length ≥ 1`, `out.testStatus` set), IV2 (test runs observed on the sandbox handle, no host exec), IV3 (fixture story AC/Dev-Notes/Testing byte-for-byte unchanged) — have not been executed. They require a live cloned-repo fixture and model credentials, and are not committable as `.spec.ts` (the strip-types runner cannot load `@mastra/core`).

**Impact**: The agent's runtime behavior is verified only indirectly (schema, seam routing, tool wiring, FR6 write helper). A live run could surface integration issues (model output not matching schema, sandbox binding, prompt-context consumption) not caught by unit tests.

**Recommendation**: Run the throwaway harness against a cloned-repo fixture per the story's Manual Testing Steps and record IV1–IV3 outcomes. This is the natural QA-stage activity for this story.

**Gate Recommendation**: CONCERNS (not FAIL — the deferral is by design and documented; the testable surface is fully covered).

### LOW Severity Issues (1) — documented here only, no bug file

#### Issue 2: Tool-wrapper relative imports use `.ts` extensions

**Severity**: LOW
**Category**: Maintainability / Consistency
**Observation**: `run-tests-tool.ts` and `dev-record-tool.ts` import siblings with `.ts` extensions (e.g. `from './run-tests.ts'`, `from './repo-root.ts'`), whereas the established sibling `story-status-tool.ts` uses the bundler convention with no extension (`from './repo-root'`). The pure helpers (`run-tests.ts`, `dev-record.ts`) **correctly** keep `.ts` extensions because they are loaded by the strip-types test runner — only the wrapper files deviate.

**Impact**: None functional — `tsc --noEmit` is clean and the bundler/tsx resolve both forms. Purely a style/consistency inconsistency (and internally, `develop-agent.ts` correctly uses no extensions like `review-agent.ts`).

**Recommendation**: Drop the `.ts` extension on relative imports in the two tool wrappers to match `story-status-tool.ts`. Low priority.

## NFR Compliance Assessment

### Security ✅ PASS
No secrets in code or instructions. The agent execs target-repo code **only** inside the per-run sandbox (NFR9); confirmed no `child_process`/`execSync`/`spawnSync` import or call in the new source (the only textual matches are in descriptive comments). It holds no tracker/commit tools (ADR 0001).

### Performance ✅ PASS
Headless agent performing one iteration per invocation; no performance-sensitive paths.

### Reliability ✅ PASS
FR7 three-strikes cap encoded in the agent instructions. Tools throw fast when `requestContext`/`sandbox` is absent. `classifyTestRun` cleanly handles pass / fail / none (including the no-tests-found case) and the coverage gate degrades to `met: null` when the percent can't be parsed.

### Maintainability ✅ PASS
All unit-testable logic lives in pure, `@mastra/core`-free helpers (`develop-output.ts`, `run-tests.ts`, `dev-record.ts`) with 93 co-located tests; the `createTool`/`Agent` wrappers stay thin. `tsc --noEmit` clean; no `any`/`@ts-ignore` in new source.

## Requirements Traceability

- **Full coverage**: AC4 (FR6 write surface — `dev-record.spec.ts`), AC5 (coverage-from-config — `run-tests.spec.ts` + `develop-output.spec.ts`).
- **Partial coverage (testable seam covered, runtime deferred)**: AC1 (schema parse), AC2 (`runRepoCommand` routing + no host exec), AC3 (tool wiring).
- **Gap**: IV1–IV3 runtime demonstration (see Issue 1).

## Test Artifacts

### Files Reviewed
- `src/mastra/agents/develop-story/develop-output.ts` (+ `.spec.ts`)
- `src/mastra/agents/develop-story/develop-agent.ts`
- `src/mastra/tools/develop-story/run-tests.ts` (+ `.spec.ts`), `run-tests-tool.ts`
- `src/mastra/tools/develop-story/dev-record.ts` (+ `.spec.ts`), `dev-record-tool.ts`
- `src/mastra/index.ts`

### Test Commands Executed
```bash
./node_modules/.bin/tsc --noEmit          # clean
npm test                                   # 293/293 pass
node --experimental-strip-types --test \
  src/mastra/agents/develop-story/develop-output.spec.ts \
  src/mastra/tools/develop-story/run-tests.spec.ts \
  src/mastra/tools/develop-story/dev-record.spec.ts   # 93/93 pass
```

## Final Assessment

### Gate Status: CONCERNS

**Rationale**: Solid, clean, well-tested implementation with all architectural seams verified. CONCERNS only because IV1–IV3 (the live end-to-end harness) is deferred by design and the one consistency nit is cosmetic. No blocking issues.

### Deployment Recommendation: APPROVED WITH CONCERNS

**Conditions**: Run the throwaway harness (IV1–IV3) before considering the agent production-wired (it is not yet wired into any workflow, so there is zero live-composition impact today).

### Next Steps
1. Execute the IV1–IV3 throwaway harness against a cloned-repo fixture; record results in the story.
2. (Optional, low priority) Normalise tool-wrapper relative-import extensions.

---

**QA Report Reference**: `story.9.2.qa.1.develop-agent.md` (co-located)
**Gate File**: `story.9.2.gate.1.develop-agent.yml` (co-located)
