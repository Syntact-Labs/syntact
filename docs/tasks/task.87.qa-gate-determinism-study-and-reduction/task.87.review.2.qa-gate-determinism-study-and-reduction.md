# Task Review Report: Task 87 — QA gate-decision determinism: study + reduction (Re-review)

> **Implementation Status**: ✅ All 4 optional accuracy edits implemented — 2026-07-08

**Reviewed:** 2026-07-08
**Review Depth:** Standard (re-review; supersedes `task.87.review.1`)
**Task Status:** Planned (dependency task.86 now **accepted/landed**, #364 closed)
**Overall Assessment:** EXCELLENT

---

## Executive Summary

Re-review of task.87 after its hard dependency, **task.86, landed and was accepted** (#364 CLOSED, registry
✅ Completed, doc `status: accepted`). review.1's single blocking caveat — "task.86 must land first" — is now
**resolved: task.87 is fully unblocked.** All six technical claims were re-verified against the *current*
(post-task.86) codebase and still hold; the `gateReason.cosmetic` signal task.87 consumes is now live in
state, RunReport, `live-report --json`, live-trend, and findings. Findings this pass are four **optional
accuracy tightenings** (all applied) — no Critical, no Important issues.

**Critical Issues:** 0 🚨
**Important Issues:** 0 ⚠️
**Optional Improvements:** 4 💡 (all resolved)

**User Clarifications:** 2 questions asked and answered
**Implementation Readiness:** 9.5/10
**Recommendation:** ✅ READY TO IMPLEMENT — now genuinely unblocked

---

## User Decisions & Clarifications

### Q1 — Output format
- **Decision:** Comprehensive report (this file — review.2).

### Q2 — Apply optional edits
- **Decision:** Apply the edits. Created `feature/task.87.review.gate-determinism` off `develop`; applied the
  two named freshness edits **plus** two accuracy tightenings surfaced by the codebase-verification pass.

---

## 1. Template Structure Compliance

**Status:** PASS

All required sections present; OKF frontmatter conformant (`type: task`, `description`); filename follows
`task.87.<name>.md`; `status: planned` valid per registry vocabulary. Tracker linkage intact: `github_issue:
366` (issue OPEN, `task` + `priority:high` labels), body cross-reference link present (line 24), registry row
present (`task-registry.md:98`, 📋 Planned).

---

## 2. Technical Accuracy

**Status:** ACCURATE (re-verified against post-task.86 code)
**Hallucinations Detected:** 0

| Claim | Re-verification (current code) |
|---|---|
| `qaStoryAgent` sets no `temperature` | ✅ `qa-story-agent.ts:69-95` — no temperature field; also absent from `reviewModelConfig` (`model-config.ts:241`). Pin is still greenfield. |
| NOTE 3 flags flash unreliability | ✅ `qa-story-agent.ts:64-67` — but flags the `clarity.deterministic` (AC3) signal specifically, not the `PASS↔CONCERNS` verdict → **attribution tightened** (edit 3). |
| `generateStructured` + `jsonPromptInjection` (NOTE 1/2) | ✅ `qa-story-agent.ts:52-63` — callers use `.generate(..., { structuredOutput: { schema, jsonPromptInjection: true } })`. Wiring caveat in Phase 2a remains correct. |
| `isNonActionableConcerns` classifier | ✅ `qa-loop-check.ts:102` (exported). |
| `isCosmeticConcerns(gate)` wrapper | ❌ **Does not exist** — task.86 shipped a single-source design (`cosmetic: boolean` on `GateReason`, sourced from `isNonActionableConcerns` at the call site) → **corrected** (edit 1). |
| `gateReason.cosmetic` signal (task.86) | ✅ Live: `distilGateReason(gate, cosmetic)` (`qa-gate-output.ts:94`), set via `distilGateReason(gate, isNonActionableConcerns(gate))` in `qa-loop-body-step.ts`, persisted to `state.terminalGateReason` (`pipeline-state.ts:197`), surfaced in RunReport (`run-report.ts:178-234`), `live-report --json` (`live-report.ts:460-477`), live-trend, findings. |
| `gateConsistencyScorer` @ ratio 0.2 | ✅ `qa-story-agent.ts:92`; `scorers/gate-consistency-scorer.ts` exists — but it is a per-output heuristic (severity↔verdict, no LLM/re-vote), **not** a run-to-run variance tool → **framing tightened** (edit 4). |
| `dogfood:cycle` (+ story variant) | ✅ `package.json:36-37`. |
| Isolated judge-replay harness | ⚠️ **None exists** — no `scripts/e2e/*` runner drives `qaStoryAgent` in isolation; Phase 1 must build it. Task already hedges ("only if none composes today"), so wording is accurate — noted for effort accounting. |

### Optional (all resolved this pass)
1. ✅ **`isCosmeticConcerns` wrapper reference** (Phase 2b) — reworded to name `isNonActionableConcerns`
   directly and describe the single-source `GateReason.cosmetic` derivation.
3. ✅ **NOTE 3 attribution** — clarified it corroborates judge-level non-determinism via the
   `clarity.deterministic` signal but is not a direct measurement of gate-verdict variance.
4. ✅ **`gateConsistencyScorer` framing** — clarified it scores per-output self-consistency, not run-to-run
   `PASS↔CONCERNS` variance (which the Phase 1 study is what adds).

---

## 3. Implementation Plan Completeness

**Status:** COMPLETE

Two-layer Phase 1 (isolated judge-replay primary + full-pipeline confirmation), sequenced Phase 2 (2a
temperature pin → 2b bounded re-vote only if insufficient → non-suppression gate), and Phase 3 validation are
specific, path-anchored, and risk-rated. Confirmed the isolated judge-replay harness does not exist today, so
the Phase 1 Primary bullet's "add a thin replay harness … only if none composes today" will resolve to *build
it* — the 12h effort estimate should hold that construction.

---

## 4. Consistency & Completeness

**Status:** CONSISTENT

- Scope in/out remains crisp and non-overlapping with task.86 (capture), task.84/85 (staging), task.80/81/83
  (finalise-acceptance).
- Success criteria binary-verifiable (zero cosmetic flips on the held-constant isolated-replay layer;
  substantive regression set unchanged).
- Freshness: Next Steps updated to reflect task.86 **accepted** (edit 2); `Prereq: task.86 landed` (Phase 6
  intro) already read as satisfied.

---

## 5. Risk & Rollback Assessment

**Status:** ADEQUATE (unchanged from review.1)

Top risk (determinism fix suppressing a real defect) correctly rated HIGH with layered mitigation
(cosmetic-only re-vote scope, upgrade-only, Phase-1 substantive regression set, temperature-pin-first).
Rollback clean (revert `qaStoryAgent`; task.86 capture is inert and stays). Live-study cost/flake (MEDIUM) is
lower now that the isolated-replay layer replaces most ~490k-token full runs with single judge calls.

---

## Summary of Recommendations

### Must Fix (Critical) — 0
_None._

### Should Fix (Important) — 0
_None._

### Consider (Optional) — 4 (all applied)
1. ✅ Drop the non-existent `isCosmeticConcerns(gate)` wrapper reference (Phase 2b).
2. ✅ Refresh Next Steps to reflect task.86 landed & accepted.
3. ✅ Tighten NOTE 3 attribution (`clarity.deterministic`, not the gate verdict).
4. ✅ Tighten `gateConsistencyScorer` framing (per-output self-consistency, not run-to-run variance).

---

## Implementation Readiness Assessment

**Score:** 9.5/10

- Template Compliance: 10/10
- Technical Accuracy: 10/10 (zero hallucinations; single-source classifier + minor attributions corrected)
- Implementation Clarity: 9/10 (isolated judge-replay harness is net-new build)
- Consistency: 10/10
- Risk Management: 9/10

**Confidence Level for Successful Implementation:** High

**Recommendation:** ✅ **READY TO IMPLEMENT** — score ≥ 8, no critical/important issues, **and the task.86
dependency is now satisfied.** The review.1 blocking gate is cleared.

---

## Next Steps

1. `/develop-task docs/tasks/task.87.qa-gate-determinism-study-and-reduction/task.87.qa-gate-determinism-study-and-reduction.md`
2. In Phase 1, build the isolated judge-replay harness first (none exists — `qaStoryAgent` is only invoked
   inside the pipeline); the full-pipeline `dogfood:cycle` sample is confirmation only.

---

## Review Metadata

- **Reviewer:** Claude (review-task skill)
- **Review Date:** 2026-07-08
- **Review Depth:** Standard (re-review)
- **Task File:** `docs/tasks/task.87.qa-gate-determinism-study-and-reduction/task.87.qa-gate-determinism-study-and-reduction.md`
- **Sources Consulted (current code):** `qa-story-agent.ts`, `model-config.ts`, `qa-loop-check.ts`,
  `qa-loop-body-step.ts`, `qa-gate-output.ts`, `pipeline-state.ts`, `run-report.ts`, `live-report.ts`,
  `live-trend.ts`, `scorers/gate-consistency-scorer.ts`, `package.json`, `scripts/e2e/*`, task.86 doc +
  registry, `task-registry.md`
