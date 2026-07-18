---
id: task.74.review.1
title: "Review Report: model attribution for live e2e runs"
type: review
task-ref: task.74.run-model-attribution.md
reviewed: 2026-07-03
review-depth: standard
---

# Task Review Report: Task 74 — Model attribution for live e2e runs

**Reviewed:** 2026-07-03
**Review Depth:** Standard (with 2 parallel read-only verification passes against live code)
**Task Status:** Planned
**Overall Assessment:** GOOD

> **Implementation Status**: ✅ All recommendations implemented — 2026-07-03

---

## Executive Summary

Task 74 is accurate, well-scoped, and grounded in the real codebase — every structural claim
(the `resolveTierModel` seam, RunReport v4 stable/volatile split, `live-trend`/`live-report`
internals, the `-core` test-split precedent, 17 baselines at `schema: 4`, no pre-existing
`modelTiers`) was verified true against the current tree. Two genuine design forks that the plan
glossed over were resolved with the author: (1) the model-id must be sourced as a canonical
**string** via a secret-safe pure helper — because the resolved `.model` field is a
`MastraModelConfig` that can be an object embedding provider options; (2) attribution is extended
to a **4th tier**, the structured-output model.

**Critical Issues:** 1 🚨 (resolved by decision — was a latent secret-leak / type-crash risk)
**Important Issues:** 2 ⚠️
**Optional Improvements:** 2 💡

**User Clarifications:** 2 questions asked and answered
**Implementation Readiness:** 8/10 (9/10 once the applied fixes below are in)
**Recommendation:** NEEDS REVISION → then READY TO IMPLEMENT (fixes are small and were applied)

---

## User Decisions & Clarifications

### Q1 — Model-id sourcing (Technical accuracy / security)
- **Finding:** the plan captures the id via `resolveTierModel(tier)[0].model`, but `.model` is
  typed `MastraModelConfig` (`@mastra/core`), which after the gateway mappers
  (`viaOpenModel`/`viaDeepSeek`/`viaOpenRouter`) can be an **object** carrying provider
  options/headers — not a plain string. `primary: z.string()` would fail, and naively serializing
  the object risks capturing secret material, contradicting the task's own "model ids only, no
  secrets" success criterion.
- **User Decision:** **Add a spec-covered pure helper in `model-config.ts`** (e.g.
  `modelTierIds()`) that returns the canonical **pre-gateway id strings** per tier.
- **Impact:** guarantees `z.string()` holds; never touches secret material; keeps `run-report.ts`
  free of the `model-config.ts` import (the runner/core helper calls it). This is the single most
  important change — it converts a latent Critical into a clean design.

### Q2 — Structured-output model scope
- **Finding:** `model-config.ts` also resolves a 4th model, `structuredOutputModel`
  (`STRUCTURED_OUTPUT_MODEL`), which materially affects run behaviour (structured-output parsing)
  and plausibly varies across comparison cycles. The task scoped attribution to
  code/review/analysis only.
- **User Decision:** **Include `structuredOutput` as a 4th attributed tier.**
- **Impact:** schema enum, trend-row projection, and the `live-report` fingerprint all gain a
  fourth field. Wider, more honest fingerprint; small additive surface across all three phases.

---

## 1. Template Structure Compliance

**Status:** PASS

- All required sections present (Overview, Motivation, Technical Background, Scope, Breaking
  Changes, Implementation Plan, Files Summary, Testing Strategy, Success Criteria, Risk Assessment,
  Rollback Plan, QA Artifacts, Change Log).
- Filename convention correct: `task.74.run-model-attribution.md` (dots as separators, hyphens in
  the descriptive name). Co-located plan `task.74.plan.run-model-attribution.md` present.
- **OKF frontmatter:** `type: task` ✅, `description` ✅, `tags` is a YAML list ✅, `status: planned`
  (valid per the syntact registry vocabulary) ✅. No placeholders/TBDs.
- **Tracker linkage:** `github_issue: 340` in frontmatter; body cross-reference
  `[#340](https://github.com/Gamaroff/syntact/issues/340)` present and consistent. ✅
- No issues.

---

## 2. Technical Accuracy

**Status:** ISSUES FOUND (2) — both now resolved by decision/fix
**Hallucinations Detected:** 0

Verification (2 read-only agents, direct against `HEAD`):

| Claim | Verdict | Evidence |
| --- | --- | --- |
| `resolveTierModel` pure resolver + tier configs | TRUE | `model-config.ts:205-224` |
| RunReport v4, stable vs volatile split, `BuildRunReportMeta` optional inputs | TRUE | `run-report.ts:43, 83-140, 143-179, 202-220` |
| `live-trend` schema/build/idempotency + task.73 `stageCount`/`tokenCallsWithoutUsage` | TRUE | `live-trend.ts:32-98, 117-127` |
| `live-report` aggregates/anomalies/forward-compat loader + `runsWithoutStageData` | TRUE | `live-report.ts:87, 370, 421, 515, 596-600, 799` |
| `run-e2e-live.ts` non-importable (`main()` at load); `-core` split modules exist | TRUE | `run-e2e-live.ts:353-354`; `dogfood-{remote,cycle}-core.ts` (+specs) |
| 17 baselines at `meta.schema: 4` | TRUE | `src/mastra/evals/e2e/*.baseline.json` |
| No pre-existing `modelTiers` implementation | TRUE (greenfield) | grep clean across the 3 modules |
| Trend file path `docs/testing/live-trend.jsonl` | TRUE | `live-trend.ts:30 LIVE_TREND_PATH` |
| Runbook "Model comparison log" + "Known limitation" targets | TRUE | runbook L171 heading, L165 callout |
| npm scripts (`live-report`, `e2e:file`, `models:show`, …) | TRUE | `package.json:21,30,31,34,36` |

### Critical (resolved by Q1)
- **`.model` is `MastraModelConfig`, not a guaranteed string** (`@mastra/core/.../types.d.ts:249-257`).
  Post-gateway it can be an object; the type also has a separate optional `.id` field that is *not*
  the model id. Left as-is, Phase 1's snippet would fail `z.string()` and/or serialize secrets.
  **Resolution:** pure `modelTierIds()` helper returning canonical id strings (Q1).

### Important
- **Plan's cited precedent is imprecise.** Phase 1 says model tiers follow "the same pattern as
  `tokenUsageDetail`, task.73". Verification shows `tokenUsageDetail` is **not** a
  `BuildRunReportMeta` input — it is read off `state.tokenUsage` inside `buildRunReport`
  (`run-report.ts:248-254, 309`). Model tiers are runner/env-derived and must be **caller-supplied**,
  so the correct precedent is `tokenUsage` / `bugReportsEmitted` / timing (the genuine
  `BuildRunReportMeta` optional inputs, `:202-220`). Corrected in the plan.

### Optional
- The plan's `chain[0].model` field guess (`model` vs `id`) resolves to **`.model`** — but with the
  `MastraModelConfig` caveat above, the helper approach makes the raw field access moot. Noted.

---

## 3. Implementation Plan Completeness

**Status:** COMPLETE (with the 2 refinements applied)

- Phases are specific, file-scoped, risk-rated, and independently revertible.
- Correctly identifies the strip-types constraint (`run-report.ts` must not import `@mastra/core`;
  testable logic goes in a `-core` helper with a spec) — consistent with the task.70/71 precedent
  and the repo's known strip-types limitations.
- **Refinements applied:** (a) id sourcing via `modelTierIds()` helper; (b) `structuredOutput` 4th
  tier threaded through schema → trend projection → fingerprint; (c) `BuildRunReportMeta`-input
  precedent corrected.
- Note (no action needed): `run-e2e-live.ts` imports `./dogfood-remote.ts`, not the `-core` variant;
  the new pure helper belongs in an existing `*-core.ts` module (or `model-config.ts` per Q1) so it
  is spec-reachable.

---

## 4. Consistency & Completeness

**Status:** CONSISTENT

- Files Summary matches the phase file lists and the Testing Strategy targets.
- Success Criteria are measurable and map to the motivation (per-model grouping, `unknown` bucket,
  anomaly model context, pre-v5 tolerance, green gates, runbook retirement).
- Testing Strategy covers the additive-schema tolerance, projection/idempotency, grouping math over
  mixed-config + unknown-row fixtures, and the `e2e:file --check` baseline gate — appropriate and
  complete. After Q2, add a fixture asserting the 4-field fingerprint (applied).
- **Step 6.5 (Mermaid):** no diagram present. Not required, but the fingerprint/grouping +
  `unknown`-bucket dataflow is the one genuinely non-obvious piece — see Optional below.

---

## 5. Risk & Rollback Assessment

**Status:** ADEQUATE

- Risk table already anticipates the two real hazards: additive-schema back-compat (mitigated by
  `.optional().nullable()` + tolerance specs) and fingerprint churn (mitigated by grouping on tier
  **primaries** only). The mid-run fallback fidelity caveat is documented and explicitly out of
  scope.
- **New risk to fold in (applied):** deriving the id string must be secret-safe — mitigated by the
  Q1 pure-helper returning ids only, plus a spec asserting no object/secret leakage.
- Rollback is realistic: single additive PR, phase-reversible in reverse order, read-side defects
  fixed forward.

---

## Summary of Recommendations

### Must Fix (Critical) — 1
1. Source tier ids through a secret-safe pure `modelTierIds()` helper returning canonical **strings**
   (never the raw `MastraModelConfig` object). — *Per Q1.*

### Should Fix (Important) — 2
1. Add `structuredOutput` as a 4th attributed tier across schema, trend projection, and fingerprint.
   — *Per Q2.*
2. Correct the plan's precedent: model tiers are a **`BuildRunReportMeta` caller-supplied** volatile
   input (like `tokenUsage`), not the state-sourced `tokenUsageDetail` path.

### Consider (Optional) — 2
1. Add a small Mermaid `flowchart` for the `modelFingerprint` → `byModel` grouping + `unknown`
   bucket, in Technical Background — the one non-obvious dataflow.
2. Add a spec asserting the id helper emits only id strings (no `providerOptions`/`headers`/keys),
   pinning the "no secret material" criterion.

---

## Implementation Readiness Assessment

**Score:** 8/10

- Template Compliance: 10/10
- Technical Accuracy: 8/10 (one latent type/secret hazard, now designed out)
- Implementation Clarity: 8/10
- Consistency: 9/10
- Risk Management: 8/10

**Confidence Level:** High

**Recommendation:** ⚠️ **NEEDS REVISION** → **READY TO IMPLEMENT** once the applied fixes land
(they are small and mechanical). **Justification:** the task is structurally sound and code-accurate;
the only substantive gap was the model-id representation, which is now resolved with a secret-safe,
type-correct approach.

---

## Next Steps

1. Fixes applied to the task doc + plan (see below) — re-read §4 scope and §6 Phase 1.
2. Implement Phase 1 → 3 per the corrected plan; keep the id helper spec-covered and secret-audited.
3. Regenerate the 17 file-variant baselines (`schema: 5`) in an isolated commit; `e2e:file --check`
   gates it.

---

## Review Metadata

- **Reviewer:** review-task (Claude)
- **Review Date:** 2026-07-03
- **Task File:** docs/tasks/task.74.run-model-attribution/task.74.run-model-attribution.md
- **Verification:** 2 read-only Explore agents (code seams + runbook/data/scripts) against `HEAD`
- **Sources Consulted:** `model-config.ts`, `run-report.ts`, `live-trend.ts`, `live-report.ts`,
  `run-e2e-live.ts`, `dogfood-*-core.ts`, `@mastra/core` types, `package.json`, the runbook,
  epic.16 / tasks 71–73.
