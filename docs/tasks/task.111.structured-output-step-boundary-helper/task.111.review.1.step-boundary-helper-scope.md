# Task Review Report: Task 111 — Shared step-boundary helper for graceful `infra-error` terminals

**Reviewed:** 2026-07-12
**Review Depth:** Standard
**Task Status:** Planned
**Overall Assessment:** GOOD

> **Implementation Status**: ✅ All recommendations implemented — 2026-07-12 (SC2 reword + two-new-tests coverage, Progress Tracking + Testing Strategy extended, effort estimate → 11h, body issue link added).

---

## Executive Summary

Task.111 is a high-quality, precisely-sourced follow-up to task.96/task.110. Every technical claim in it verifies against the live codebase — the five target step files, their `generateStructuredResilient` call sites and line numbers, the named classifiers, and the linked GitHub issue all check out exactly. The review surfaced **one substantive internal inconsistency**: SC2 characterises the refactor of the two existing boundaries as "behaviour-preserving," but those boundaries are *asymmetric* (one catches transport-only, the other empty-only) while the SC1 helper catches both — so the refactor necessarily **widens** each. That single wording/coverage gap is the only blocker to a clean handoff.

**Critical Issues:** 0 🚨
**Important Issues:** 1 ⚠️
**Optional Improvements:** 2 💡

**User Clarifications:** 3 questions asked and answered
**Implementation Readiness:** 9/10
**Recommendation:** READY TO IMPLEMENT (after the SC2 reword below)

---

## User Decisions & Clarifications

### Q1: Output format
- **User Decision**: Comprehensive report.
- **Impact**: This file is the primary artifact.

### Q2: SC2 "behaviour-preserving" vs the both-catching helper
- **User Decision**: **Widen + require new tests.** Accept the widening as intended (close the whole class everywhere); reword SC2 to drop "behaviour-preserving," and require a NEW test at each refactored seam for its previously-uncaught class (qa-loop-body ↔ empty, review-story ↔ transport).
- **Impact**: Drives the Important fix below — SC2 reworded, Progress Tracking item extended, Testing Strategy gains two targeted cases.

### Q3: SC4 scope
- **User Decision**: **Keep as bounded decision-gate.** SC4 stays in task.111 as "implement if cheap, else document why not"; the effort estimate may rise above 7h.
- **Impact**: No scope change; effort-estimate advisory (below) stands as informational only.

---

## 1. Template Structure Compliance

**Status:** PASS

- All core sections present: Overview, Motivation, Key seams, Carried-over cleanups, Success Criteria, Testing Strategy, Rollback Plan, Progress Tracking.
- **OKF frontmatter**: `type: task` ✓, `description` ✓ (rich), `tags` is a valid list ✓, `status: planned` ✓ (valid vocabulary), `github_issue: 415` ✓.
- **File naming**: `task.111.structured-output-step-boundary-helper.md` — dots-as-separators, hyphens-within-name ✓.
- No unfilled placeholders / TBD markers.
- **Tracker linkage**: `github_issue: 415` — verified **OPEN**, title matches (`[Task 111] Shared step-boundary helper: graceful infra-error terminal at every model-calling step`). No body cross-reference link present, but the frontmatter linkage is authoritative and consistent — Optional only.

> Note: the section headers deviate slightly from the canonical task template (uses "Key seams" / "Carried-over cleanups" instead of "Technical Background" / "Implementation Plan"). This is intentional and appropriate for a refactor task and reads clearly — not flagged.

---

## 2. Technical Accuracy

**Status:** ACCURATE
**Hallucinations Detected:** 0

Every technical assertion was verified against the codebase:

| Claim in task | Verified |
|---|---|
| `finalise-step.ts` ~L182 model seam | ✓ `generateStructuredResilient` at L182 |
| `create-pr-step.ts` ~L123 | ✓ L123 |
| `commit-step.ts` ~L98 | ✓ L98 |
| `resume-detector-gate-step.ts` ~L198 | ✓ L198 |
| `develop-loop-body-step.ts` ~L262/388/418 | ✓ all three |
| `isTransportError` classifier | ✓ `agents/require-agent-object.ts` |
| `isEmptyStructuredOutputExhaustion` / `EmptyStructuredOutputError` | ✓ `agents/require-agent-object.ts` |
| `INFRA_ERROR_TERMINAL_REASON` / `classifyRunOutcome` | ✓ `agents/run-outcome.ts` |
| `withTransportRetry` in `require-agent-object.ts` | ✓ |
| qa-loop-body inline boundary "L1793–1828" | ✓ `catch` at L1793–1828 (file is 1830 lines) |
| review-story inline boundary (task.110) | ✓ `catch` at L167–187 |
| SC6 backoff duplication (`Math.min(cap, base*2**(attempt-1))` + jitter in both `generateStructured` empty-retry and `withTransportRetry`) | ✓ both in `require-agent-object.ts`; `emptyRetryBaseMs` default 500, cap default 8000, jitter default 0.25 all present |

No invented libraries, paths, or APIs. This is an exemplary anti-hallucination result.

---

## 3. Implementation Plan Completeness

**Status:** COMPLETE

- "Key seams" enumerates the new helper, the two refactors, and the five wirings with explicit file targets — actionable without guesswork.
- SC6 "Carried-over cleanups" are each traced to a concrete source (the task.110 QA review) with the exact formula/JSDoc/harness they touch.
- "Reuse (do not reinvent)" explicitly names the constants/classifiers to depend on — prevents drift.
- Dependency ordering is implicit but clear: SC1 (helper) → SC2 (refactor onto it) → SC3 (wire remaining) → SC4/SC6.

**Optional — effort estimate (informational, per Q3 decision):** `estimated_effort_hours: 7` covers a new helper + unit tests, two behaviour-widening refactors + new tests, five seam wirings + harnesses on **both** pipelines, an SC4 fallback-failover evaluation (potentially a stub-tier failover path + test), and three SC6 cleanups. A rough rubric (6 success criteria, ~8 distinct edit sites, medium risk) lands closer to **10–12h**. Non-blocking and does not affect the gate — noted because the user elected to keep SC4 in-scope.

---

## 4. Consistency & Completeness

**Status:** ISSUES FOUND (1 Important)

### ⚠️ Important — SC2 "behaviour-preserving" contradicts the both-catching helper (widening)

**Location:** Success Criteria → SC2; Key seams → "Refactor the two existing inline boundaries."

**Problem:** SC1 specifies a helper that catches **both** empty- and transport-exhaustion. SC2 says qa-loop-body and review-story "use the shared helper; their existing specs/harnesses stay green (behaviour-preserving)" and Key seams calls it "same behaviour, one implementation." But the two boundaries are **asymmetric today**:

- `qa-loop-body-step.ts:1796` — `if (!isTransportError(err)) throw err;` → catches **transport only**, rethrows empty-exhaustion.
- `review-story-step.ts:168` — `if (!isEmptyStructuredOutputExhaustion(err)) throw err;` → catches **empty only**; its own comment (L140–141) states a transport error "rethrows UNCHANGED."

Refactoring both onto a helper that catches **both** therefore **widens** each boundary's catch surface — qa-loop-body will newly swallow empty-exhaustion, review-story will newly swallow transport-exhaustion. That is a deliberate behaviour change (and is in fact the task's stated goal — "close the whole class, not one instance"), **not** a no-op refactor. "Existing specs stay green" cannot detect the new catch paths because no existing spec exercises the previously-uncaught class at that seam.

**Failure scenario:** an implementer takes SC2 literally, wires both seams onto the both-catching helper, sees the existing suites pass, and ships — with **zero** coverage for qa-loop-body's new empty-catch path and review-story's new transport-catch path. A regression in either new path lands unnoticed.

**Recommendation (per Q2 decision — Widen + require new tests):**
1. Reword SC2 to drop "behaviour-preserving"/"same behaviour"; state that the refactor **intentionally widens** each existing boundary to catch both classes, unifying behaviour across all seams.
2. Add an explicit coverage requirement: a NEW test at each refactored seam for its previously-uncaught class — qa-loop-body under empty-exhaustion → `infra-error`; review-story under transport-exhaustion → `infra-error`.
3. Extend the SC2 Progress Tracking item and the Testing Strategy (SC2) bullet to name these two new cases.

### Other consistency checks — PASS
- Overview ↔ SC ↔ Progress Tracking are mutually consistent (six SCs, six tracking rows).
- Rollback Plan covers all new wiring and both refactors, with concrete post-revert verification (`run-outcome.spec.ts`, `require-agent-object.spec.ts`, both boundary harnesses).
- Testing Strategy maps to SC1–SC4 (SC5/SC6 covered by gates + `computeBackoff` unit tests).

---

## 5. Risk & Rollback Assessment

**Status:** ADEQUATE

- `risk_level: medium` is apt: broadens a catch surface that, if mis-scoped, could mask a genuine persistent provider failure as a transient blip — the exact hazard the Rollback Plan's Trigger names.
- Mitigation is sound: reuse of the already-proven task.96/task.110 classifiers and terminal semantics; rethrow-everything-else invariant preserved; git-history retention of the inline boundaries for revert.
- The Important finding above *reduces* this risk further once actioned — the two new-path tests are exactly what would catch an over-broad helper masking a real failure at the two existing seams.

---

## Summary of Recommendations

### Must Fix (Critical) — 0

_None._

### Should Fix (Important) — 1

1. **Reword SC2 + require two new boundary tests** — drop "behaviour-preserving," state the widening is intentional, and require the qa-loop-body↔empty and review-story↔transport coverage. _Per Q2._

### Consider (Optional) — 2

1. **Effort estimate** — revisit `estimated_effort_hours: 7`; a fuller rubric suggests 10–12h given SC4 stays in-scope. _Per Q3._
2. **Body cross-reference link** — add `[#415](https://github.com/Gamaroff/syntact/issues/415)` to the doc body for symmetry with frontmatter (frontmatter linkage is already correct).

---

## Implementation Readiness Assessment

**Score:** 9/10

**Scoring Breakdown:**
- Template Compliance: 10/10
- Technical Accuracy: 10/10
- Implementation Clarity: 9/10
- Consistency: 7/10 (SC2 widening wording)
- Risk Management: 9/10

**Confidence Level for Successful Implementation:** High

**Recommendation:** ✅ **READY TO IMPLEMENT** — the single Important finding is a wording + coverage tightening, not a design gap. Apply the SC2 reword and the task is fully handoff-ready.

**Justification:** All technical claims are grounded in verified source; the only real issue is that SC2's "behaviour-preserving" framing would let a catch-widening refactor ship untested at two seams. The user chose to fix it by acknowledging the widening and mandating targeted tests.

---

## Next Steps

1. Apply the SC2 reword + Progress Tracking / Testing Strategy extensions (offered below).
2. (Optional) Adjust the effort estimate and add the body issue link.
3. Proceed to `/develop-task` — SC1 → SC2 → SC3 → SC4/SC6.

---

## Review Metadata

- **Reviewer:** Claude (review-task skill)
- **Review Date:** 2026-07-12
- **Review Depth:** Standard
- **Task File:** `docs/tasks/task.111.structured-output-step-boundary-helper/task.111.structured-output-step-boundary-helper.md`
- **Sources Consulted:** `qa-loop-body-step.ts`, `review-story-step.ts`, `require-agent-object.ts`, `run-outcome.ts`, `finalise-step.ts`, `create-pr-step.ts`, `commit-step.ts`, `resume-detector-gate-step.ts`, `develop-loop-body-step.ts`; GitHub issue #415.
