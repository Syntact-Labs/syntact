# Task Review Report: Task 87 — QA gate-decision determinism: study + reduction

> **Implementation Status**: ✅ All 5 recommendations implemented — 2026-07-07

**Reviewed:** 2026-07-07
**Review Depth:** Standard
**Task Status:** Planned (dependency task.86 also Planned, #364)
**Overall Assessment:** GOOD

---

## Executive Summary

task.87 is a well-scoped, technically-accurate follow-up cleanly extracted from task.86 Phases 3–4. Every
technical claim verified against the codebase (no temperature on `qaStoryAgent`, NOTE 3 flash-unreliability,
`gateConsistencyScorer` @ ratio 0.2, `isNonActionableConcerns`, `dogfood:cycle` runner). The findings were
not hallucinations or errors but **methodology and rigor gaps**: the study measured judge variance through a
confound (full-pipeline re-runs), the success criterion had no threshold, and the task lacked tracker linkage.

**Critical Issues:** 0 🚨
**Important Issues:** 3 ⚠️ (all resolved)
**Optional Improvements:** 2 💡 (both resolved)

**User Clarifications:** 4 questions asked and answered
**Implementation Readiness:** 9/10
**Recommendation:** READY TO IMPLEMENT (after task.86 lands — hard dependency)

---

## User Decisions & Clarifications

### Q1 — Output format
- **Decision:** Comprehensive report (this file).

### Q2 — Study methodology (Important)
- **Question:** Full-pipeline `dogfood:cycle` repeat-runs conflate upstream develop/qa-fix stochasticity
  with the `qaStoryAgent` judge variance being measured.
- **Decision:** **Both — isolated judge-replay primary + full-pipeline confirmation check.**
- **Impact:** Phase 1 rewritten to a two-layer design: replay ONE pinned QA input against `qaStoryAgent`
  N≥5× (isolates the judge; ~1 call/rep vs ~490k tokens/full run) as the primary signal, with a small
  full-pipeline sample confirming the isolated result reflects end-to-end behaviour.

### Q3 — Reduction success threshold (Important)
- **Question:** "Measurable reduction" set no target; N=5 has weak power to detect a rate change.
- **Decision:** **Zero cosmetic flips.**
- **Impact:** Success Criteria + Testing Strategy now require cosmetic-`CONCERNS` cells to reach a **zero**
  `PASS↔CONCERNS` flip-rate on the held-constant isolated-replay layer, substantive set unchanged.

### Q4 — Branch base
- **Decision:** Current `feature/task.86.review.gate-reason-rescope` branch (lineage bundle; no switch).

---

## 1. Template Structure Compliance

**Status:** PASS (after fix)

### Important (resolved)
- **Missing `github_issue` linkage.** Frontmatter had no tracker link (sibling task.86 has #364).
  → **Fixed:** created issue **#366** (`[Task 87]`, `task`+`priority:high` labels, "Technical Tasks
  (standalone)" milestone), added to project board, Priority=P1, wrote `github_issue: 366` + body
  cross-reference link, updated the task-registry row.

All required sections present; OKF frontmatter conformant (`type: task`, `description` present); filename
follows `task.87.<name>.md`; `status: planned` is valid per this project's registry vocabulary.

---

## 2. Technical Accuracy

**Status:** ACCURATE
**Hallucinations Detected:** 0

Every technical claim was verified:

| Claim | Verification |
|---|---|
| `qaStoryAgent` sets no `temperature` | ✅ `qa-story-agent.ts:69-94` — no temperature field |
| NOTE 3 flags flash unreliability on the nuanced gate judgement | ✅ `qa-story-agent.ts:64-67` |
| `gateConsistencyScorer` observes gate consistency @ ratio 0.2 | ✅ `qa-story-agent.ts:92`; `scorers/gate-consistency-scorer.ts` |
| `isNonActionableConcerns` cosmetic classifier exists | ✅ `qa-loop-check.ts:102` |
| `dogfood:cycle` runner (+ story variant) | ✅ `package.json:36-37`; `scripts/e2e/*` |
| task.86 provides `gateReason.cosmetic` | ✅ task.86 Phase 1 (`distilGateReason` + cosmetic flag) |

### Optional (resolved)
- **temperature wiring seam.** Task said "add `temperature: 0` to `new Agent({...})`", but `qaStoryAgent`
  structures output via `generateStructured` + `jsonPromptInjection` (NOTE 1), so temperature may belong in
  `defaultGenerateOptions` / the generate call site, and must be confirmed to propagate through the
  gemini/OpenModel gateway (a silently-dropped temperature would invalidate the study).
  → **Fixed:** Phase 2a now carries this wiring caveat.

---

## 3. Implementation Plan Completeness

**Status:** COMPLETE (after fixes)

- Phases are specific with file paths, risk levels, and concrete steps.
- Phase 2 correctly sequences 2a (temperature pin, minimal) → 2b (bounded re-vote, only if insufficient) →
  non-suppression gate.

### Optional (resolved)
- **`isCosmeticConcerns(gate)` forward reference.** Phase 2b referenced a symbol whose exact name task.86
  only conditionally exports ("`isNonActionableConcerns` or a thin `isCosmeticConcerns` wrapper").
  → **Fixed:** Phase 2b now names the concrete existing classifier and treats the wrapper as optional.

---

## 4. Consistency & Completeness

**Status:** CONSISTENT (after fixes)

- Scope in/out is crisp and consistent with task.86's inverse boundary (capture vs reduction), the
  task.84/85 staging path, and task.80/81/83 finalise-acceptance — no overlap.
- **Study-design confound (Important, resolved):** see Q2. The original Phase 1 would have reported blended
  variance (judge + develop + qa-fix), weakening every downstream claim. Now two-layer.
- **Threshold gap (Important, resolved):** see Q3. Success is now binary-verifiable at N=5.
- Non-suppression gate (substantive `CONCERNS` set must still gate) is well-specified and reused as the
  hard success criterion — the strongest part of the plan.

---

## 5. Risk & Rollback Assessment

**Status:** ADEQUATE

- Top risk (a determinism fix suppressing a real defect) is correctly rated HIGH with layered mitigation:
  cosmetic-only re-vote scope, upgrade-only (never downgrade), the Phase-1 substantive regression set, and
  temperature-pin-first. Rollback is clean (revert the `qaStoryAgent` change; task.86 capture is inert).
- Live study cost/flake (MEDIUM) is now materially **lower** post-review: the isolated-replay primary layer
  replaces most ~490k-token full runs with single judge calls.

---

## Summary of Recommendations

### Must Fix (Critical) — 0
_None._

### Should Fix (Important) — 3 (all applied)
1. ✅ Add GitHub issue linkage → created #366, linked frontmatter/body/registry.
2. ✅ Isolate judge variance from upstream stochasticity → two-layer Phase 1 (replay primary + full check).
3. ✅ Set a concrete reduction threshold → zero cosmetic flips on the isolated-replay layer.

### Consider (Optional) — 2 (both applied)
1. ✅ temperature wiring caveat (constructor vs generate option vs gateway propagation).
2. ✅ Clarify the `isCosmeticConcerns` forward reference to task.86's exported classifier.

---

## Implementation Readiness Assessment

**Score:** 9/10

- Template Compliance: 10/10 (after issue linkage)
- Technical Accuracy: 10/10 (zero hallucinations)
- Implementation Clarity: 9/10
- Consistency: 9/10 (study design tightened)
- Risk Management: 9/10

**Confidence Level for Successful Implementation:** High

**Recommendation:** ✅ **READY TO IMPLEMENT** — score ≥ 8, no critical issues. One hard gate: **task.86 must
land first** (task.87 consumes its `gateReason.cosmetic` signal; #364 still Planned).

---

## Next Steps

1. Land task.86 (#364) — hard dependency.
2. Then: `/develop-task docs/tasks/task.87.qa-gate-determinism-study-and-reduction/task.87.qa-gate-determinism-study-and-reduction.md`.
3. In Phase 1, build the isolated judge-replay harness first; the full-pipeline sample is confirmation only.

---

## Review Metadata

- **Reviewer:** Claude (review-task skill)
- **Review Date:** 2026-07-07
- **Review Depth:** Standard
- **Task File:** `docs/tasks/task.87.qa-gate-determinism-study-and-reduction/task.87.qa-gate-determinism-study-and-reduction.md`
- **Sources Consulted:** `qa-story-agent.ts`, `qa-loop-check.ts`, `qa-loop-body-step.ts`, `scorers/gate-consistency-scorer.ts`, `package.json`, task.86 doc + review.1, `task-registry.md`
