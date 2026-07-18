# QA Report: Task 74 — Model attribution for live e2e runs

**Task**: [task.74.run-model-attribution.md](./task.74.run-model-attribution.md)
**Gate File**: [task.74.gate.1.run-model-attribution.yml](./task.74.gate.1.run-model-attribution.yml)
**QA Engineer**: QA Engineer
**Review Date**: 2026-07-03
**Gate Status**: PASS

---

## Executive Summary

Task 74 adds automatic model attribution to the live e2e loop — a secret-safe `modelTierIds()` helper, RunReport v5 `volatile.modelTiers`, a trend-row projection, and a per-model `byModel` breakdown + anomaly model context in `live-report`. All five success criteria are met, every gate is green, and an independent adversarial diff review found **zero correctness bugs** while verifying the two load-bearing claims (secret-safety, back-compat) end-to-end.

**Overall Assessment**: PASS
**Deployment Recommendation**: APPROVED

---

## Testing Scope

### Prerequisites Verified
- [x] Task document exists and complete
- [x] All 3 implementation phases completed
- [x] Tests passing
- [x] Breaking changes documented (none — additive schema)
- [x] Code on feature branch with open PR (#342)

### Testing Approach
- [x] Automated Testing (unit specs, e2e file-variant gate)
- [x] Regression Testing (eval + e2e-core suites)
- [x] Security Review (secret-safety of id capture)
- [x] Code Review (independent adversarial diff review)

### Review Methodology
Direct tools + one independent adversarial diff-review Explore subagent (Step 3b). Rationale: multi-module change but low risk and thoroughly spec'd; the secret-safety claim warranted a dedicated independent verification, which the reviewer performed end-to-end.

---

## Implementation Verification

| Phase | Status | Test Result | Notes |
|-------|--------|-------------|-------|
| Phase 1 — capture (modelTierIds + RunReport v5 + runner wiring + baselines) | PASS | Verified | `modelTierIds()` secret-safe; v5 additive; runner threads it; 17 baselines→v5 |
| Phase 2 — persist (trend row projection) | PASS | Verified | `projectModelTiers` + additive nullable row field |
| Phase 3 — report (fingerprint, byModel, anomaly context, runbook) | PASS | Verified | shared `aggregateCore`; smoke-verified rendering; runbook retired manual log |

**Overall Phase Completion**: 3/3 phases passed.

---

## Success Criteria Verification

| Criterion | Target | Actual | Status |
|-----------|--------|--------|--------|
| SC1 — RunReport records 4-tier config (id strings, no secrets); archive+trend carry primaries | Yes | Yes | PASS |
| SC2 — live-report groups per model config; pre-v5 → explicit unknown bucket (skip/crash-none) | Yes | Yes | PASS |
| SC3 — anomaly output names the model config | Yes | Yes | PASS |
| SC4 — pre-v5 parse; e2e:file --check green; suite green; strip-types-safe | Yes | Yes | PASS |
| SC5 — runbook manual model log retired | Yes | Yes | PASS |

---

## Breaking Changes Validation

None. RunReport v4→v5 is additive (`.optional().nullable()`); pre-v5 archives and trend rows still parse (verified by dedicated tolerance specs and confirmed by the reviewer — `meta.schema` is `z.number().int()`, not pinned). Per-call / mid-run-fallback attribution is explicitly out of scope with a documented fidelity caveat. Migration: N/A.

---

## Issues Found

**HIGH**: 0 · **MEDIUM**: 0 · **LOW**: 0

No bug reports created.

---

## NFR Assessment

### Security — PASS
The task's centerpiece. `modelTierIds()` reads only pre-gateway id strings (committed `TIER_DEFAULTS` + `MODEL_TIER_*`/`STRUCTURED_OUTPUT_MODEL` overrides) and never invokes the gateway mappers (`viaDeepSeek`/`viaOpenRouter`, which build `{url, apiKey}` objects) or the resolved chain. `canonicalModelId` extracts only `.model`/`.modelId` strings. The `model-config.spec` asserts the output contains no `SECRET`/`apiKey`/`url` even with every gateway key set. Independent reviewer confirmed no path from a resolved config object to any report/trend/fingerprint.

### Performance — PASS
Pure in-memory O(n) aggregation over already-loaded rows; `modelTierIds()` resolved once per run at start. No new I/O in hot paths.

### Reliability — PASS
Additive `.optional().nullable()` preserves pre-v5 parsing; `projectModelTiers` returns null for absent/partial tiers (fail-safe to the `unknown` bucket — no crash); dedupe backfill guarded, archive-wins preserved.

### Maintainability — PASS
Shared `aggregateCore` avoids aggregation math duplication; version-history comment added; 112 new-module specs. Three advisory cleanups noted (non-blocking).

---

## Code Review

Independent adversarial diff review (Step 3b, read-only Explore subagent) over the branch diff (2,565 lines). `code_review_blocking=true` — but **no bug findings**, so the gate is unaffected.

**Correctness bugs (0):** none identified. The reviewer explicitly verified secret-safety (id capture never reaches gateway objects/keys) and back-compat (schema-4 archives parse; additive nullable fields; faithful `resolveTierModel` override mirroring; dedupe archive-wins).

**Cleanups (3, advisory):**
- `live-report.ts:groupByScenario / groupByFingerprint` — near-identical Map-grouping helpers; extract a generic `groupBy<K>(rows, keyFn)`.
- `live-report.ts:aggregateByScenario` — re-sorts each scenario group per fingerprint sub-group; sort once (negligible at current volumes).
- `model-config.ts:canonicalModelId` — the `'unknown'` sentinel textually overlaps the null-modelTiers `'unknown'` bucket (unreachable for committed string defaults; note if the object branch ever becomes reachable).

All three are recorded as `recommendations.future` in the gate — advisory, non-blocking.

---

## Regression Testing

- `npm run typecheck` — clean
- `npm run lint` — clean (exit 0; changed files warning-free)
- 112 new-module specs (model-config / run-report / live-trend / live-report) — pass
- 146 eval + e2e-core specs — pass (no regressions)
- `npm run e2e:file -- --check` — PASSED (all 17 baselines match; only additive v5 diff, no stable-field churn)
- `byModel` breakdown + anomaly model context — smoke-verified end-to-end via the CLI (2 configs + unknown bucket, per-group accept rates, anomaly fingerprints)

---

## Test Artifacts

### Test Commands Executed
```bash
npm run typecheck
npm run lint
node --experimental-strip-types --test src/mastra/{agents/model-config,evals/run-report,evals/live-trend,evals/live-report}.spec.ts
node --experimental-strip-types --test src/mastra/evals/*.spec.ts scripts/e2e/*.spec.ts
npm run e2e:file -- --check
```

---

## Final Assessment

**Gate Status**: PASS
**Rationale**: All success criteria met; every gate green; zero bugs from independent adversarial review; secret-safety and back-compat verified end-to-end.
**Quality Score**: 100/100

**Deployment Recommendation**: APPROVED (staging + production)

---

**Next Steps**: Proceed to `/finalise` (DoD verification + accept). The three advisory cleanups may be addressed in a follow-up if desired — none block merge.
