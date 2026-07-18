# QA Report: Story 7.4 - QA-cycle counter + plan-freshness tools

**Epic**: Epic 7 — Deterministic Tool Layer
**Story**: 7.4 - QA-cycle counter + plan-freshness tools
**QA Engineer**: QA Engineer (develop-story pipeline, cycle 1)
**Testing Completed**: 2026-06-08
**Status**: PASS

---

## Executive Summary

Story 7.4 adds two read-only deterministic tools (`qaCycleCount` / `comparePlanFreshness`) plus their `createTool` wrappers and co-located `node:test` specs, following the Epic 7 module + wrapper + spec split established by 7.1/7.2/7.3. All 6 acceptance criteria and all three integration-verification checks (IV1–IV3) are implemented and covered by hermetic injected-reader tests. The full suite is green (94/94), `tsc --noEmit` is clean, and `src/mastra/index.ts` is unchanged. No issues found — clean **PASS**.

## Testing Scope

### Prerequisites Verified ✅

- [x] Code implemented and functional (6 new files under `src/mastra/tools/develop-story/`)
- [x] Test suite exists and passes (9 new co-located specs)
- [x] PR open (#71 → `feature/epic.7.deterministic-tool-layer`)
- [x] Traceability matrix supplied (`.summaries/qa-traceability-matrix.md`)

### Review Methodology

- Adaptive strategy: **direct tools** — small (6 files), low-risk, well-tested, first-time review (decision-tree rule 2).
- Caller-supplied traceability matrix used (Steps 1–4 of internal mapping short-circuited).

## Test Results Summary

### Acceptance Criteria Status

| AC  | Status  | Test Result | Notes |
| --- | ------- | ----------- | ----- |
| AC1 | ✅ PASS | Verified | `qaCycleCount` returns `cycleCount` = max `{num}` across qa/gate + per-type latest/count. `qa-cycle.spec.ts` multi-cycle case. |
| AC2 | ✅ PASS | Verified | Gappy multi-cycle resolves `cycleCount=2, qaLatest=2, qaCount=2, gateLatest=2, gateCount=1`; empty dir ⇒ 0/null/0 without throwing. Covered by multi-cycle + empty cases. |
| AC3 | ✅ PASS | Verified | `comparePlanFreshness` discovers plan via CR6 regex, returns `{planExists, planFile, planMtimeMs, storyMtimeMs, isStale}`; `isStale = planMtimeMs < storyMtimeMs`. older/newer/equal cases. |
| AC4 | ✅ PASS | Verified | No plan ⇒ `{planExists:false, planFile:null, isStale:false}`; missing **story** ⇒ `ToolError`. no-plan + missing-story-throw cases. |
| AC5 | ✅ PASS | Verified | Tool reports `isStale` only — no loop/retry/HALT (R3-22 deferred to Epic 10). Confirmed by code review + absence of retry logic. |
| AC6 | ✅ PASS | Verified | Both tools rooted via `repoRoot(requestContext)` (FR21) — grep confirms no `process.cwd()`; pure `node:fs` reads, no new dependency. |

### Integration Verification

| IV  | Status | Notes |
| --- | ------ | ----- |
| IV1 | ✅ PASS | Multi-cycle fixture incl. wrong-ext `.gate.1.x.md` ⇒ `cycleCount=2, qaCount=2, gateCount=1` (mistyped `.md` gate excluded); empty ⇒ all-zero/null. |
| IV2 | ✅ PASS | Plan older ⇒ stale; newer/equal ⇒ fresh; no plan ⇒ `{planExists:false, isStale:false}`; missing story ⇒ `ToolError`. No loop/throw on stale. |
| IV3 | ✅ PASS | `tsc --noEmit` exit 0; `git diff …-- src/mastra/index.ts` empty (additive — no composition change). |

## Issues Found

None.

## NFR Compliance Assessment

### Security ✅ PASS
Pure filesystem reads — no git, network, credential, or mutation; no secrets. Paths resolve only through `repoRoot(requestContext)` (FR21) + `node:path`, never `process.cwd()`, so resolution stays anchored at the per-run clone.

### Performance ✅ PASS
One `readdirSync` + ≤2 `statSync` per call; no loops/retries/network. Trivial cost.

### Reliability ✅ PASS
Missing/empty dir ⇒ `cycleCount 0` (no throw); missing plan ⇒ `isStale false`; missing story ⇒ clear `ToolError`. Defaults swallow the missing-dir `ENOENT` deliberately (pre-work state).

### Maintainability ✅ PASS
Relative-import-free cores + injectable `DirReader`/`StatReader` keep specs hermetic (no temp dirs/clock). 9 co-located `node:test` cases; mirrors 7.1/7.2/7.3; zod schemas fully `.describe()`d; named exports only; no `any`/`@ts-ignore`.

## Test Artifacts

### Files Reviewed
- `src/mastra/tools/develop-story/qa-cycle.ts` / `qa-cycle.spec.ts` (3 cases) / `qa-cycle-tool.ts`
- `src/mastra/tools/develop-story/plan-freshness.ts` / `plan-freshness.spec.ts` (6 cases) / `plan-freshness-tool.ts`

### Test Commands Executed

```bash
npm test                          # 94/94 pass (incl. 9 new specs)
./node_modules/.bin/tsc --noEmit  # exit 0
git diff --name-only feature/epic.7.deterministic-tool-layer...HEAD -- src/mastra/index.ts  # empty (IV3)
```

## Final Assessment

### Gate Status: PASS (Quality Score: 100/100)

**Rationale**: Complete AC + IV coverage, all NFRs PASS, no issues, full suite green, type-check clean, no index.ts change.

### Deployment Recommendation: APPROVED

**Conditions**: None. Tools are importable-only; wiring is Epic 10's responsibility (out of scope here).

### Next Steps

1. Proceed to `/finalise` (DoD verification) — Step 7 of the pipeline.

---

**Gate File**: [story.7.4.gate.1.qa-cycle-plan-freshness-tools.yml](./story.7.4.gate.1.qa-cycle-plan-freshness-tools.yml) (co-located)
**Traceability Matrix**: [.summaries/qa-traceability-matrix.md](./.summaries/qa-traceability-matrix.md)
