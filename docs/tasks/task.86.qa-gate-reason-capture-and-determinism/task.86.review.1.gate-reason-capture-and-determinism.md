# Task Review Report: Task 86 — QA gate-reason capture + gate-decision determinism

**Reviewed:** 2026-07-07
**Review Depth:** Thorough (full codebase cross-reference)
**Task Status:** Planned
**Overall Assessment:** GOOD (structurally excellent; two design/scope corrections applied)

> **Implementation Status**: ✅ All recommendations implemented — 2026-07-07

---

## Executive Summary

Task 86 is an exceptionally well-grounded document: every file path, exported symbol, and line
reference sampled during review resolved correctly against the live codebase — no hallucinations, no
invented APIs, accurate schema shapes. The review surfaced **one substantive design tension** (the
`gateReason` field is specified for `stable` but its own cited precedent argues for `volatile`, and the
"exempt from diffing" mechanism the plan describes does not exist for stable fields) and **one scope
concern** (a large single task bundling additive observability with a ~10M-token live study and a
Medium-risk judge behaviour change). Both were resolved with the user and applied.

**Critical Issues:** 0 🚨
**Important Issues:** 3 ⚠️
**Optional Improvements:** 2 💡

**User Clarifications:** 3 questions asked and answered
**Implementation Readiness:** 9/10 (after applied fixes)
**Recommendation:** READY TO IMPLEMENT (task.86, capture-only scope)

---

## User Decisions & Clarifications

### Q1 — `gateReason` field placement (`stable` vs `volatile`)

- **User Decision:** **`volatile.gateReason`** — mirror the `modelTiers` (task.74) precedent.
- **Impact:** Removes the need for a new diff-skip mechanism and avoids weakening the compile-time
  "never silently skip a stable field" invariant in `run-report-diff.ts`. `projectGateReason` now clones
  `projectModelTiers` exactly. §3, §5, §6 Phase 2, §7, §8 rewritten to specify `volatile`.

### Q2 — Task scope (single task vs split)

- **User Decision:** **Split** — task.86 = Phases 1–2 (capture + surfacing); new **task.87** = Phases
  3–4 (live determinism study + judge determinism-reduction change), gated on task.86's `gateReason`
  signal.
- **Impact:** task.86 rescoped to additive, low-risk observability that ships value and de-risks the
  behaviour change. Phases 3–4 extracted to `task.87`. Registry updated; Next Available → 88.

### Q3 — Output format

- **User Decision:** Comprehensive report (this file).

---

## 1. Template Structure Compliance

**Status:** PASS

- All required sections present (Overview, Motivation, Technical Background, Scope, Breaking Changes,
  Implementation Plan, Files Summary, Testing Strategy, Success Criteria, Risk Assessment, Rollback,
  Progress Tracking).
- Filename follows `task.{id}.{descriptive-name}.md` with DOTS-as-separators convention. ✅
- OKF frontmatter: `type: task` present ✅, `description` present ✅, `tags` is a YAML list ✅.
- Co-located plan (`task.86.plan.*.md`) present and cross-linked. ✅
- No `[TBD]`/`[TODO]`/`[PLACEHOLDER]` markers.

### Important
- **Registry row missing tracker link.** `docs/tasks/task-registry.md` row 86 shows `—` in the issue
  column although GitHub issue **#364** exists and is linked in the task frontmatter/body. → Fixed.

---

## 2. Technical Accuracy

**Status:** ACCURATE
**Hallucinations Detected:** 0

Cross-referenced against the live codebase (all confirmed present and shaped as described):

| Claim in task/plan | Verified |
|---|---|
| `qaGateSchema` with `gate` enum, `top_issues[]` (`severity`, `finding`, `suggested_owner`), `nfr_validation` | ✅ `qa-gate-output.ts:37,41,55` |
| `isNonActionableConcerns`, `FORMAT_SIGNAL`, `FILENAME_TOKEN`, `isDevOwned`, `mapsToCodeEdit` | ✅ `qa-loop-check.ts:102,129,139,62,79` |
| `pipeline-state.lastQaGate` (~line 186), `qaCycleCount` bounded, `.describe()` provenance convention | ✅ `pipeline-state.ts:186,171` |
| `RUN_REPORT_SCHEMA_VERSION = 5` at line 49; volatile "never diffed" note line 48 | ✅ `run-report.ts:49,48` |
| `strOrNull`/`numOrNull`/`boolOrNull` helpers (no `objOrNull` yet — plan notes "add if none exists") | ✅ `run-report.ts:267,273,279` |
| `projectModelTiers` returns null pre-v5; `liveTrendRowSchema` | ✅ `live-trend.ts:93,32,41` |
| `qaStoryAgent` sets `model: reviewModelConfig`, **no `temperature`**; NOTE 3 flags flash unreliability | ✅ `qa-story-agent.ts:69,77` |
| `gateConsistencyScorer`, ratio 0.2, heuristic observer (task.9 prior art) | ✅ `scorers/gate-consistency-scorer.ts`; `qa-story-agent.ts` scorers block |
| task.74 v5 bump for `modelTiers` | ✅ `run-report.ts:43` |

Anti-hallucination verdict: **clean.** This is among the most accurately-sourced task documents reviewed.

---

## 3. Implementation Plan Completeness

**Status:** COMPLETE (after corrections)

The plan is unusually concrete — real symbol names, line anchors, and a working `distilGateReason`
sketch. Phases are risk-tagged, dependency-ordered, and each carries checkbox-level changes plus tests.

### Important (Design) — RESOLVED via Q1
- **The "exempt `gateReason` from baseline diffing" mechanism does not exist as described.**
  - **Location:** §5 Breaking Changes item 1; §6 Phase 2; plan "Phase 2 → run-report-diff.ts".
  - **Evidence:** `run-report-diff.ts` has no volatile/ignore set for `stable` fields.
    `strictRegressions` (line 158) iterates **every** key of `FIELD_SEVERITY` with full equality, and
    `FIELD_SEVERITY` is a `Record<keyof RunReportStable, FindingSeverity>` deliberately typed so "a
    newly-added stable field is a COMPILE error here until it is given a severity — the diff can never
    silently skip a stable field" (line 78–82). `STAGE_SCOPED_FIELDS` (line 31) is **not** a skip set —
    it only attaches stage context; those fields still diff. So a re-worded `stable.gateReason` **would**
    churn strict baselines exactly as feared.
  - **Resolution:** Place `gateReason` in `volatile` (like `modelTiers`), which is never diffed by
    construction (`run-report.ts:47–48`) — no new skip logic, no weakened invariant. Applied.

### Optional
- `objOrNull` helper is not present in `run-report.ts`; the plan already anticipates adding it. No action
  needed beyond keeping that note. (With `volatile` placement, the builder reads
  `objOrNull(state, 'terminalGateReason')` in the volatile block.)

---

## 4. Consistency & Completeness

**Status:** CONSISTENT (after scope split)

### Important (Scope) — RESOLVED via Q2
- **Single task bundled additive observability with a costly live study and a behaviour change.**
  - **Location:** §1 deliverables 1–3; §6 Phases 1–5.
  - **Issue:** Phases 1–2 are additive, low-risk, model-independent capture. Phase 3 is a live
    N≥5 × 2-model × 2-fixture study (~10M+ live tokens). Phase 4 is a Medium-risk change to
    `qaStoryAgent` gate behaviour that the task itself sequences as "data-driven from" Phase 3. This is a
    large blast radius and token commitment for one PR.
  - **Resolution:** Split — task.86 keeps capture (Phases 1–2 + validation/docs); **task.87** owns the
    study + determinism change, depending on task.86's `gateReason` signal. Applied.

### Strengths
- Success Criteria are measurable and bucketed (Functional / Signal / Quality / Migration /
  Non-suppression). The Phase-4 "non-suppression hard gate" (every substantive CONCERNS still
  non-accepts) is a genuinely strong guard — retained on **task.87**.
- Rollback plan is layered (immediate / partial / forward-fix) and correctly notes Phases 1–3 are
  observability-only and survive a Phase-4 revert.

---

## 5. Risk & Rollback Assessment

**Status:** ADEQUATE

- HIGH risk (determinism fix suppresses a real defect) is well-mitigated: cosmetic-only re-vote scope
  reusing `isNonActionableConcerns`, a substantive regression set, temperature-pin-first. → Moves to
  **task.87** with the behaviour change.
- MEDIUM schema-churn risk is largely **dissolved** by the `volatile` placement decision (volatile is
  never diffed), reducing the baseline-regeneration surface. task.86 still bumps the schema version and
  regenerates baselines for the additive field's presence.
- MEDIUM live-study cost/flake risk → moves to **task.87** where the study lives.

---

## Summary of Recommendations

### Must Fix (Critical) — 0
_None._

### Should Fix (Important) — 3

1. **Move `gateReason` to `volatile`** (Q1) — rewrite §3/§5/§6/§7/§8. — _Applied._
2. **Split Phases 3–4 into task.87** (Q2) — rescope task.86 to capture; create task.87; update plan &
   registry. — _Applied._
3. **Link #364 in the registry row** for task.86. — _Applied._

### Consider (Optional) — 2

1. Keep the plan's "add `objOrNull` if none exists" note (now in the volatile builder block).
2. task.87 should carry forward the Phase-3 substantive-CONCERNS regression set as its non-suppression
   gate (already noted in the extracted content).

---

## Implementation Readiness Assessment

**Score:** 9/10

- Template Compliance: 10/10
- Technical Accuracy: 10/10
- Implementation Clarity: 9/10
- Consistency: 9/10 (after split)
- Risk Management: 9/10

**Confidence Level for Successful Implementation:** High

**Recommendation:** ✅ **READY TO IMPLEMENT** — task.86 (capture-only) is additive, low-risk, and
model-independent. task.87 (determinism study + fix) is planned and gated on task.86 landing.

---

## Next Steps

1. Implement task.86 via `/develop-task docs/tasks/task.86.qa-gate-reason-capture-and-determinism/task.86.qa-gate-reason-capture-and-determinism.md`.
2. After task.86 lands and produces `gateReason` data, pick up **task.87** for the live study + judge
   determinism reduction.

---

## Review Metadata

- **Reviewer:** Claude (review-task skill)
- **Review Date:** 2026-07-07
- **Review Depth:** Thorough
- **Task File:** `docs/tasks/task.86.qa-gate-reason-capture-and-determinism/task.86.qa-gate-reason-capture-and-determinism.md`
- **Sources Consulted:** `qa-gate-output.ts`, `qa-loop-check.ts`, `pipeline-state.ts`, `run-report.ts`,
  `run-report-diff.ts`, `live-trend.ts`, `qa-story-agent.ts`, `scorers/gate-consistency-scorer.ts`,
  `task-registry.md`, GitHub issue #364
