# QA Report: Task 113 — Universal per-run + per-stage token consumption ledger

**Task**: [task.113.universal-token-consumption-ledger.md](./task.113.universal-token-consumption-ledger.md)
**Gate File**: [task.113.gate.1.universal-token-consumption-ledger.yml](./task.113.gate.1.universal-token-consumption-ledger.yml)
**QA Engineer**: QA Engineer
**Review Date**: 2026-07-14
**Gate Status**: PASS

---

## Executive Summary

Task 113 adds a universal, crash-safe token-consumption ledger written by every live run, composing four existing assets with no new counter/append/capture path. All 6 phases are implemented additively; the full suite is green (1801/1801), typecheck and lint are clean, and an adversarial diff review found no high-confidence correctness bugs. Two minor cleanups it flagged were fixed forward.

**Overall Assessment**: PASS
**Deployment Recommendation**: APPROVED (additive observability, zero acceptance-path impact)

---

## Testing Scope

### Review Methodology

Direct tools + one adversarial diff code-review Explore subagent (Step 3b, `code_review_blocking=true`). Traceability matrix pre-built (11 SCs mapped). Full unit suite executed.

---

## Implementation Verification

| Phase | Status | Test Result | Notes |
|-------|--------|-------------|-------|
| 1. Per-stage shim (`perStageTokenDeltas`) | PASS | Verified | Null-drop projection of task.73 `stageTokenDeltas`; 3 spec cases |
| 2. Central ledger writer (`token-run-ledger.ts`) | PASS | Verified | append / idempotent / partial→final / null-runId / schema-reject specs |
| 3. Shared funnel + 3 entrypoints | PASS | Verified | `recordLiveRunTokens` no-throw; wired in each entrypoint `finally`; eval-matrix transitive via env tag |
| 4. In-repo ledger `:data:v2` per-stage | PASS | Verified | v1-tolerant parse + v2 round-trip + per-stage sub-table specs |
| 5. Durable `token-report` + null-row annotation | PASS | Verified | aggregate/render specs; 3 null rows annotated; README written |
| 6. Deterministic Dev/Impl-Record `### Token Usage` | PASS | Verified | render/omit + story+task heading upsert specs; env-gated |

**Overall Phase Completion**: 6/6 passed.

---

## Success Criteria Verification

| Criterion | Target | Actual | Status |
|-----------|--------|--------|--------|
| One central row per wired entrypoint (idempotent) | 1/run | idempotent-by-runId, unit-proven | PASS |
| Pre-commit crash → `partial:true` row | yes | funnel in `finally`; partial write + promotion spec'd | PASS |
| Row carries `perStage[]` + vendor-neutral `total` | yes | verified | PASS |
| `token-cost-ledger.md` per-stage detail; table unchanged | yes | v2 sub-table + preserved table | PASS |
| Live Dev/Impl Record `### Token Usage`; golden docs unaffected | yes | env-gated (inverse axis) | PASS |
| Strip-types load; `npm run test` green | yes | specs run under `--experimental-strip-types`; 1801/1801 | PASS |
| `typecheck` + `lint` clean | yes | clean | PASS |
| Append idempotency proven for all three ledgers | yes | central + trend + in-repo specs | PASS |
| v1 blocks still parse | yes | v1 tolerant-parse spec | PASS |
| 3 null trend rows annotated | yes | `tokenNote` added | PASS |
| docs note for ledger + null semantics | yes | `token-ledger.README.md` | PASS |

All 11 SCs met at the delivered scope (unit + typecheck-verified wiring). Live/integration e2e tier explicitly deferred per the task's own Success Criteria note.

---

## Breaking Changes Validation

**N/A — all additive.** `:data:v2` reads v1 (tolerant parser, verified); new schema fields `.optional()`/`.default()`; net-new files. No consumer depends on the ledger's absence.

---

## Issues Found

No HIGH or MEDIUM issues. See Code Review for advisory low-confidence findings.

**Total Issues**: HIGH: 0, MEDIUM: 0, LOW: 0 (functional). Code review: 3 low-confidence advisory bugs, 3 cleanups (2 fixed).

---

## NFR Assessment

- **Security — PASS**: zod + node:fs only, no network/auth/secrets; id-string-only tiers; opt-in env booleans.
- **Performance — PASS**: O(1) line append at run boundaries; O(stageEvents) derivation; one rare rewrite on promotion.
- **Reliability — PASS**: no-throw funnel in a `finally`; idempotent-by-runId + partial→final promotion; best-effort commit-step injections; additive rollback.
- **Maintainability — PASS**: anti-reinvention (composes 4 assets); strip-safe; 102 tests; documented.

---

## Code Review (Step 3b — advisory; `code_review_blocking=true`)

**Correctness bugs (3 — all low-confidence, none gate):**
- [low] `src/mastra/evals/token-run-ledger.ts` — partial→final rewrite is a non-atomic full-file `writeFileSync` (consistent with existing live-trend/token-cost ledgers; rare recovery path). → future: temp+rename.
- [low] `src/mastra/evals/token-run-ledger.ts` — `loadTokenLedger` throws on any corrupt committed line; the funnel's catch-and-warn could silently no-op subsequent appends. → future: skip-and-warn per line.
- [low] `scripts/pipeline.ts` — a manual `pipeline.ts` resume of a golden work-item would inject the token block (automated dogfood path is safe; baseline gate compares RunReport not the doc). → future: document unset for golden resumes.

**Cleanups (3 — 2 fixed forward in `3c8d8e7`):**
- ✅ `src/mastra/pipeline/steps/commit-step.ts` — `readRunTokenUsage`/`perStageTokenDeltas` computed once, reused.
- ✅ `src/mastra/tools/develop-story/token-cost-ledger.ts` — dropped dead `?? 0`.
- (advisory) `scripts/e2e/run-e2e-live.ts` — biome-reflow churn, cosmetic.

Reviewer explicitly verified the v1→v2 slice math, funnel fallback/null handling, `perStageTokenDeltas`, the `upsertDevRecordTokenUsage` section-boundary regex, and the pipeline.ts/run-e2e-live try-finally scoping as **correct**.

---

## Regression Testing

Full unit suite **1801/1801** (baseline was 1772 pre-task; +29 net new). No regressions in the touched shared modules (`stage-events`, `token-cost-ledger`, `dev-record`, `live-trend`, `run-report` consumers). Registry in sync.

---

## Test Artifacts

### Test Commands Executed
```bash
npm run typecheck            # clean
npm run lint / biome format  # clean
npm run test                 # 1801/1801 pass
```

---

## Final Assessment

**Gate Status**: PASS
**Rationale**: Correct, thoroughly unit-tested, additive observability with zero acceptance-path impact; no high-confidence bugs; advisory cleanups applied.
**Quality Score**: 95/100

**Deployment Recommendation**: APPROVED
**Next Steps**: Proceed to finalise. Run the deferred integration + opt-in live e2e at the next dogfood cycle (tracked in gate `future`).
