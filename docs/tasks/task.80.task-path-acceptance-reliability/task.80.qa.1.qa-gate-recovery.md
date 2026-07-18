# QA Report: Task 80 — develop-task acceptance reliability

**Task**: [task.80.task-path-acceptance-reliability.md](./task.80.task-path-acceptance-reliability.md)
**Gate File**: [task.80.gate.1.qa-gate-recovery.yml](./task.80.gate.1.qa-gate-recovery.yml)
**QA Engineer**: develop-task pipeline (Step 5)
**Review Date**: 2026-07-06
**Gate Status**: CONCERNS

---

## Executive Summary

The diagnosis deliverables are complete and the code change is sound (typecheck + 85 specs + lint green). However, QA found that **Option B is incomplete**: the committed source default (review tier → `deepseek-v4-pro`) is overridden back to `flash` at runtime by `MODEL_TIER_REVIEW` in `.env` and mirrored across `.env.example`, `README.md`, and the live-e2e runbook — so the change **has no effect in the operative benchmark environment**. A live validation run confirmed `review=deepseek-v4-flash` was used and reproduced `concerns-unfixable`.

**Overall Assessment**: CONCERNS
**Deployment Recommendation**: CONDITIONAL

---

## Review Methodology

Adaptive strategy override: **lite mode — direct tools only**. Step 3b diff code review performed as a direct inline read-only review (the change set's executable diff is 15 lines of config). Substantive finding surfaced via **runtime tier-resolution verification** (`modelTierIds` under empty env vs `.env`) plus a live `e2e:live` validation run.

---

## Implementation Verification (diagnosis-first task)

| Deliverable | Status | Notes |
|---|---|---|
| Root-cause writeup (§4-Q1) | PASS | `task.80.diagnosis.1.qa-gate-recovery.md` §3 — all 5 failures classified. |
| qa-fix recovery analysis (§4-Q2) | PASS | §4 — all failures terminate at qaCycleCount=1; not out-of-iterations. |
| Decision + rationale | PASS | Option B chosen (user-confirmed); §5. |
| Option B code change | **CONCERNS** | Source default correct but masked by env overrides — see Issues. |

---

## Success Criteria Verification

| Criterion | Target | Actual | Status |
|---|---|---|---|
| Investigation deliverables (3) | complete | complete | PASS |
| Guardrail: no gate/DoD weakening | required | Option B is config-only; `acceptByGate`/AC dimension untouched | PASS |
| SC1: task acceptance ≥ ~5/6 (benchmark) | ≥5/6 | unverified (deferred) | CONCERNS |
| SC2: gemini task acceptance improved | >0/3 | unverified (deferred) | CONCERNS |
| Guardrail: develop-story unaffected | 6/6 | unverified (deferred) | CONCERNS |

---

## Testing Validation

- `npm run typecheck` — clean (0 errors).
- `model-config.spec.ts` + `live-report.spec.ts` — 85/85 pass.
- `biome lint` (changed files) — clean.
- `modelTiers` is a volatile RunReport field (e2e baselines record `null`) → e2e baselines unaffected.

---

## Issues Found

### MEDIUM Severity (1)

**Issue: Option B masked by MODEL_TIER_REVIEW env/doc overrides** (TASK-80-QA-1)
- **Category**: Quality / correctness-of-fix
- **Observation**: `resolveTierModel('review', {})` → `deepseek-v4-pro` (new default), but with `.env` loaded → `deepseek-v4-flash`. `.env` has `MODEL_TIER_REVIEW=deepseek/deepseek-v4-flash`; the same value is documented in `.env.example:73`, `README.md:35`, and set in `docs/runbooks/live-e2e-dogfood-run.md:188`. The deepseek validation run recorded `review=deepseek-v4-flash` and hit `concerns-unfixable`.
- **Impact**: The committed change does not change live behavior; Option B is not actually exercised in the benchmark/production env.
- **Recommendation**: Align the env/doc surface with the new default (update `.env` local + `.env.example` + `README` + runbook to the `-pro` review model), then re-validate that `review=pro` resolves.
- **Priority**: P2

---

## Code Review (Step 3b)

Direct inline review of the executable diff (`src/mastra/agents/model-config.ts` +9/-2, `model-config.spec.ts` +6/-3):
- **Correctness bugs (0):** none — a single tier-default value flip (`flash→pro`) + rationale comment; spec assertions updated in lockstep; fallback (`gemini-2.5-pro`) and env seam preserved.
- **Cleanups (0):** none.
- The material finding (env-masking) is a **completeness** gap, not a diff-level defect — it lives in config/docs the diff didn't touch.

---

## NFR Assessment

- **Security — PASS**: no credential/secret surface; model-tier ids are non-secret.
- **Performance — CONCERNS**: pro review tier raises cost/latency on the acceptance-gating tier (intended trade; env seam allows rollback).
- **Reliability — CONCERNS**: the reliability gain is unproven until the env surface aligns and a committed-SHA benchmark runs.
- **Maintainability — PASS**: minimal, well-documented config change.

---

## Final Assessment

**Gate Status**: CONCERNS
**Rationale**: Sound diagnosis + code change, but the fix is masked by the env/doc surface and its acceptance-target criteria (SC1/SC2) are unverified. Both are addressable (env/doc alignment now; benchmark as follow-up).
**Quality Score**: 80/100
**Deployment Recommendation**: CONDITIONAL — align env/doc surface; confirm SC1/SC2 via a committed-SHA benchmark.

**Next Steps**: qa-fix aligns the env/doc surface (`.env`, `.env.example`, `README.md`, runbook) → re-validate `review=pro` resolves → re-review.
