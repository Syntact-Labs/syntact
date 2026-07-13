# Task Review Report: Task 110 — `generateStructured` resilience to a transient empty structured output

> **Implementation Status**: ✅ All 4 recommendations implemented — 2026-07-12

**Reviewed:** 2026-07-12
**Review Depth:** Thorough (claims verified against live code)
**Task Status:** Planned
**Overall Assessment:** GOOD

---

## Executive Summary

Task 110 is a high-quality, accurately-researched task. Every technical claim about the crash site
(`require-agent-object.ts`), the no-backoff empty-retry loop, the empty-vs-schema-invalid distinction
(`lastValidationErr`), and the task.96 reuse targets was verified against the actual source and holds. The
review surfaced **one substantive gap**: SC3 treated task.96's graceful `infra-error` terminal as a
free-standing reusable thing, when the terminal-*setting* boundary is implemented **only** in
`qa-loop-body-step.ts` and does not cover the `review-story` step where both trigger runs crashed. The fix
therefore requires a **second seam** (a new catch boundary in `review-story-step.ts`) that the original
"Key seam" section omitted. Two decisions the task left open were resolved with the user.

**Critical Issues:** 0 🚨
**Important Issues:** 2 ⚠️
**Optional Improvements:** 2 💡

**User Clarifications:** 3 questions asked and answered
**Implementation Readiness:** 9/10
**Recommendation:** READY TO IMPLEMENT

---

## User Decisions & Clarifications

**Q1 — SC3 boundary scope** (both trigger runs crashed at `review-story`; `finalise`/`create-pr`/`commit`/
`resume-detector`/`develop-loop` share identical uncaught-throw exposure).
- **User Decision:** **review-story only** — fix the crash site inline; document the other seams as a
  follow-up.
- **Impact:** Task now names `review-story-step.ts` as the SC3 seam and adds an *Out of Scope* section listing
  the remaining latent seams as an explicit follow-up (a shared step-boundary helper).

**Q2 — SC4 fallback failover.**
- **User Decision:** **Descope to a follow-up task.**
- **Impact:** SC4 rewritten as an explicit descope; Progress-Tracking SC4 checked (decision made); recorded
  in *Out of Scope*.

**Q3 — Output & branch.**
- **User Decision:** **Report on a feature branch.**
- **Impact:** Review ran on `feature/task.110.review-agent-empty-object-resilience` (from `develop`); fixes
  applied to the task doc there; this report saved co-located.

---

## 1. Template Structure Compliance

**Status:** ISSUES FOUND (minor)

- **Optional 💡** — the task had **no explicit Scope / Out-of-Scope section**. Added an *Out of Scope*
  section capturing both deferred items (other seams + SC4). Resolved.
- **Optional 💡** — no `## Rollback Plan` weakness; present and adequate. No `## Risk Assessment` heading, but
  `risk_level: medium` is in frontmatter and the Rollback-Plan trigger covers the one real risk (masking a
  persistent bug as a flake). Acceptable for an infra task of this size.
- OKF frontmatter conforms: `type: task` present, `description` present (rich), tags a valid list. No issues.
- **Important ⚠️** — **no `github_issue` in frontmatter** (`epic: null`, no tracker link). Flagged as a gap;
  **not** auto-created (tracker sync is opt-in and you were not prompted for it). Run `/sync-github-task` on
  this file when you want it linked, or say the word and I'll create + link it now.

---

## 2. Technical Accuracy

**Status:** ACCURATE
**Hallucinations Detected:** 0

Verified against source:
- ✅ `generateStructured` retry loop at ~L258–301, `result?.object != null` check (L271), fence fallback
  via `extractJsonObject` (L275–281), the `attempt < attempts` warn with **no `sleep`/backoff** (L282–288),
  and the terminal `requireAgentObject(result ?? {})` throw (L298–301). All exactly as described.
- ✅ `lastValidationErr` genuinely distinguishes schema-invalid from empty (L285: `lastValidationErr ?
  'schema-invalid' : 'empty'`).
- ✅ task.96 machinery exists as claimed: `withTransportRetry` (injected `sleep`/`random`),
  `isTransportError`, and `INFRA_ERROR_TERMINAL_REASON` deliberately out of `NON_ACCEPT_TERMINAL_REASONS`
  (`run-outcome.ts` L26–48).
- ✅ `review-story` calls `generateStructuredResilient` (`review-story-step.ts` L128), which delegates to
  `generateStructured` — so the SC1/SC2 fix at the `generateStructured` layer correctly propagates to this
  caller. Good architectural instinct in the task.

---

## 3. Implementation Plan Completeness

**Status:** GAPS FOUND → fixed

### Important ⚠️ — SC3 requires a second seam the task omitted

The task's original "Key seam" listed **only** `require-agent-object.ts`. But:
- task.96's graceful `infra-error` terminal is **set** by an inline execute-boundary catch that exists
  **only in `qa-loop-body-step.ts`** (~L1793–1828: `catch (err) { if (!isTransportError(err)) throw err; …
  setState({ terminalReason: 'infra-error' }) … return valid output }`).
- `review-story-step.ts`'s `generateStructuredResilient` call (L128) has **no `try/catch`** — verified. An
  exhausted throw propagates uncaught → `status=failed, terminalReason=null` (the exact crash).
- Grep-confirmed the same exposure at **every** non-qa-loop model-calling step: `finalise`, `create-pr`,
  `commit`, `resume-detector`, `develop-loop` (0 `infra-error` boundaries in each).

**Fix applied:** "Key seam" → "Key seams" now lists **(2)** `review-story-step.ts` as the SC3 boundary,
models it on the existing `out.halt.shouldHalt` branch (same file, L152), and clarifies that task.96's enum +
`classifyRunOutcome` are reused but the catch-and-set boundary is **replicated, not imported**. SC3 text and
the SC3 harness test were updated to match. Per Q1, scope is review-story only; the rest are in *Out of Scope*.

### Important ⚠️ — SC2 needs a classified error, not the current anonymous throw

For the SC3 boundary to catch **only** the empty-exhaustion (and let schema-invalid keep failing fast), the
exhausted-empty throw must be **classifiable**. Today `generateStructured` throws via `requireAgentObject`,
a plain `Error` whose message (`"…no structured output (result.object was undefined)…"`) is matched by
**neither** `isStructuredOutputValidationError` (regex `/structured[- ]output (validation|schema)/` does not
match "no structured output (result.object…") **nor** `isTransportError`. So no existing predicate can single
it out.

**Fix applied:** SC2 and Key-seam (1) now call for a dedicated predicate/subclass
(`isEmptyStructuredOutputExhaustion` / `EmptyStructuredOutputError`) so the review-story boundary can catch
it precisely. This was implicit in the task ("classified inconclusive/infra condition") but is now explicit
and actionable.

---

## 4. Consistency & Completeness

**Status:** CONSISTENT

- Success Criteria ↔ Testing Strategy map cleanly (SC1/SC2/SC5 unit, SC3 unit+harness, SC6 gates).
- Rollback Plan correctly identifies the one real hazard (backoff/inconclusive path masking a persistent
  empty-object bug) and the revert is clean (task.96 enum/specs untouched).
- **Optional 💡** — `estimated_effort_hours: 5` remains reasonable after scoping SC3 to one seam and
  descoping SC4: SC1 backoff (~1h) + SC2 classified error (~1h) + SC3 review-story boundary (~1.5h) +
  unit/harness tests (~1.5h). No change recommended.

---

## 5. Risk & Rollback Assessment

**Status:** ADEQUATE

`risk_level: medium` is right. The Rollback-Plan trigger (masking a genuine persistent empty-object bug as a
flake) is the correct thing to guard, and SC2's fast-fail-on-schema-invalid requirement is the mitigation.
The one addition from this review — scoping the graceful terminal to *empty* exhaustion only (never
schema-invalid, never transport-that-should-retry) — reinforces that mitigation rather than weakening it.

---

## Summary of Recommendations

### Must Fix (Critical) — 0

_None._

### Should Fix (Important) — 2 → both applied

1. **Add `review-story-step.ts` as the SC3 seam** (new catch boundary → `terminalReason='infra-error'`);
   task.96's boundary is qa-loop-body-only. _Applied — per Q1._
2. **Make the exhausted-empty throw classified** (predicate/subclass) so SC3's boundary can catch only it.
   _Applied to SC2 + Key seams._

### Consider (Optional) — 2

1. **Link a GitHub issue** — no `github_issue` in frontmatter. _Not applied (opt-in); offer standing._
2. **Explicit Scope section** — _Applied (Out of Scope added)._

---

## Implementation Readiness Assessment

**Score:** 9/10

- Template Compliance: 8/10 (missing Scope section + tracker link, both minor)
- Technical Accuracy: 10/10 (zero hallucinations; claims verified line-by-line)
- Implementation Clarity: 9/10 (was 7 pre-review — SC3's missing seam is now explicit)
- Consistency: 10/10
- Risk Management: 9/10

**Confidence Level:** High

✅ **READY TO IMPLEMENT** — the crash is well understood, the fix is now precisely seamed (classifier +
one step boundary), scope is bounded (review-story only; SC4 + other seams deferred), and the tests pin both
the recover-then-succeed and the still-fail-fast-on-schema-invalid halves.

---

## Next Steps

1. Implement SC1 (empty-branch backoff, injected clock) + SC2 (classified `EmptyStructuredOutputError`) in
   `require-agent-object.ts`.
2. Add the SC3 catch boundary in `review-story-step.ts`, modeled on the `out.halt.shouldHalt` branch.
3. Unit tests (recover-then-succeed within window; schema-invalid still fast-throws; fence recovery intact)
   + harness test (review-story empty-exhaustion → `infra-error`, not `terminalReason=null`).
4. File the follow-up task: shared step-boundary helper for `finalise`/`create-pr`/`commit`/`resume-detector`/
   `develop-loop` (empty **and** transport exhaustion) + SC4 fallback-failover.
5. Optional: `/sync-github-task` to link a tracker issue.

---

## Review Metadata

- **Reviewer:** Claude (review-task skill)
- **Review Date:** 2026-07-12
- **Review Depth:** Thorough
- **Task File:** `docs/tasks/task.110.review-agent-empty-object-resilience/task.110.review-agent-empty-object-resilience.md`
- **Source Verified:** `require-agent-object.ts`, `run-outcome.ts`, `review-story-step.ts`, `qa-loop-body-step.ts`
- **Branch:** `feature/task.110.review-agent-empty-object-resilience`
