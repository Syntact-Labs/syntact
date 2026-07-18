# QA Report: Task 79 - Run-correlate observer scorer scores

**Task**: [Link to task document](./task.79.scorer-run-correlation.md)
**Gate File**: [task.79.gate.1.scorer-run-correlation.yml](./task.79.gate.1.scorer-run-correlation.yml)
**QA Engineer**: QA Engineer
**Review Date**: 2026-07-06
**Gate Status**: PASS

---

## Executive Summary

task.79 wires the pipeline runId into the three scored-agent generate calls (`memory.resource`) and joins
the run-correlated scorer scores into `live-report`'s per-scenario `byModel` breakdown. All three approach
steps are implemented and verified against live source. QA cycle 1 (code review + review) surfaced two
issues — a per-scenario scoping flaw and a pre-existing NUL-byte hazard — both fixed within the cycle and
re-verified. 130/130 evals specs pass; tsc/lint/format clean; `--json` is valid.

**Overall Assessment**: PASS
**Deployment Recommendation**: APPROVED

---

## Review Methodology

Adaptive strategy override: **lite mode — direct tools only** (set by develop-task orchestrator). Step 3b
diff code review ran as a single read-only Explore subagent (`code_review_blocking=true`).

---

## Implementation Verification

| Phase (approach step) | Status | Verification |
|---|---|---|
| 1 — emit correlation key (3 call sites) | PASS | `runId` destructured + `memory: { resource: runId, thread: runId }` at review-story-step.ts:130, qa-loop-body-step.ts:1114, finalise-step.ts:180. Source-traced: `#getAgentExecutionResourceId` reads `memory.resource`; no-Memory path only warns. |
| 2 — join in reader | PASS | `scorer-store.ts` SELECTs `resourceId`; pure `aggregateScorersByModel` two-hop join with SC3 fallback. |
| 3 — surface per-model | PASS | Per-scenario scorer means rendered under `byModel`; `scorers` nested in `--json` `scenarios[].byModel[]`. |

**Overall Phase Completion**: 3/3.

---

## Success Criteria Verification

| Criterion | Status | Notes |
|---|---|---|
| SC1 — new runs persist rows whose `resourceId == runId` | PASS (mechanism) / deferred (live) | Write-path verified at `@mastra/core` 1.45.0 source (`memory.resource` → `mastra_scorers.resourceId`; no-throw with no Memory store). Live forced-sampling acceptance run deferred as a confirmation step (task §8, gate `future`). |
| SC2 — `--json` exposes scorer means per byModel group; human table shows them | PASS | `scorers` nested in `scenarios[].byModel[]` (JSON validated); `renderModelScorerLines` under each byModel line. |
| SC3 — specs cover run-join + uncorrelated-row fallback | PASS | 7 new `scorer-aggregate.spec.ts` tests: run-join, legacy/empty/unmapped drop, null/NaN, ordering, threshold, global-bucket-ignores-resourceId. |

---

## Breaking Changes Validation

None. Purely additive (one option per call site + read/aggregate/render). Legacy uncorrelated rows degrade
to the global bucket — a revert cannot corrupt existing report output.

---

## Issues Found & Resolved (within cycle 1)

### MEDIUM — Cross-scenario scorer contamination (FIXED)
- **Observation**: `scorerByModel` was computed once globally (keyed only by model fingerprint) and
  rendered under every scenario's `byModel` line. A model running in >1 scenario showed cross-scenario
  scorer means beside scenario-scoped cost/duration/acceptance — misreading the "per model, per scenario"
  comparison the task targets.
- **Fix**: per-scenario computation — `runId → fingerprint` built from each scenario's own rows; `--json`
  nests `scorers` inside `scenarios[].byModel[]`; the misleading top-level `scorerByModel` removed.
- **Source**: Step 3b diff code review (confidence: medium → advisory; fixed regardless).

### MEDIUM — Embedded NUL bytes in `scorer-aggregate.ts` (FIXED)
- **Observation**: 4 literal NUL bytes sat in group-key template literals (2 pre-existing from task.78's
  `groupKey`, 2 in the new task.79 code) where spaces belong. They worked only because NUL happened to act
  as a delimiter, but they made the file git-binary (blocking textual diff/review) and are a latent hazard.
- **Fix**: replaced all 4 NUL → space (grouping behaviour unchanged); file is now valid UTF-8 text.

### LOW — Duplication (FIXED)
- Extracted a shared `statsFromScores()` helper used by both `aggregateScorers` and
  `aggregateScorersByModel` (was flagged as duplicated min/max/mean/low + sort).

**Total**: MEDIUM: 2 (both fixed), LOW: 1 (fixed). No open issues.

---

## NFR Assessment

- **Security — PASS**: server-only; no secrets/auth surface; `resourceId` is an internal runId UUID.
- **Performance — PASS**: additive, pure; O(rows) over already-loaded data; one extra SELECT column.
- **Reliability — PASS**: tolerant reader (`[]` on missing DB/column); SC3 fallback spec-verified; memory
  option never throws with no Memory store (source-confirmed).
- **Maintainability — PASS**: documented, pure/IO split preserved, duplication removed, NUL hazard removed.

---

## Code Review (Step 3b)

**Correctness bugs (1, all resolved):**
- [medium/medium] `live-report.ts` — cross-scenario scorer contamination → fixed (per-scenario scoping).

**Confirmed-correct (no action):**
- SC3 invariant enforced (legacy/empty/unmapped resourceId dropped from model slice, kept in global bucket).
- Join-key consistency (both sides key on `modelFingerprint`); `resourceId = runId = map key`.
- `runId`-undefined degrades safely (empty resourceId → dropped from per-model, still global).

**Cleanups (2):** shared `statsFromScores` helper (applied); shared line-formatter for renderers (advisory — not applied, low value).

---

## Test Artifacts

### Test Commands Executed
```bash
node --experimental-strip-types --test src/mastra/evals/*.spec.ts   # 130/130 pass
./node_modules/.bin/tsc --noEmit                                     # clean
./node_modules/.bin/biome lint  src/mastra/evals/...                 # clean
./node_modules/.bin/biome format src/mastra/evals/...                # clean
node ... src/mastra/evals/live-report.ts --json                      # valid JSON; scorers nested
```

---

## Final Assessment

**Gate Status**: PASS
**Rationale**: All success criteria met (SC1 mechanism verified at source; live confirmation deferred per
task §8), all cycle-1 findings fixed and re-verified, full green gates.
**Quality Score**: 95/100

**Deployment Recommendation**: APPROVED
**Next Steps**: proceed to finalise. Run the SC1 live confirmation opportunistically on the next LIVE
dogfood cycle.
