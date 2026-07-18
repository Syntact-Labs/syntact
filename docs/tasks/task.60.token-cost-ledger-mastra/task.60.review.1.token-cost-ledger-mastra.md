---
type: review
review-of: task.60.token-cost-ledger-mastra.md
reviewed: 2026-06-30
review-depth: thorough
---

# Task Review Report: Task 60 — Cross-task token-cost ledger for the Mastra develop pipeline

> **Implementation Status**: ✅ The 1 actioned recommendation (status metadata) implemented — 2026-06-30

**Reviewed:** 2026-06-30
**Review Depth:** Thorough
**Task Status (at review):** planned (frontmatter) — but **fully implemented** in the working tree
**Overall Assessment:** EXCELLENT

---

## Executive Summary

Task 60 is a model example of a tightly-scoped, well-verified task. The implementation already exists in the
working tree and was checked against reality rather than taken on faith: the ledger writer and its spec pass
(8/8), the hardening spec passes (18/18), `tsc --noEmit` is clean (0 errors), and every wiring claim in the
document was confirmed against the actual Mastra type definitions and production hook invocation. The only
substantive finding is a workflow-state lag — the document and code are complete while the `status` field
still reads `planned`.

**Critical Issues:** 0 🚨
**Important Issues:** 1 ⚠️ (status metadata lag — actioned)
**Optional Improvements:** 2 💡

**User Clarifications:** 2 questions asked and answered
**Implementation Readiness:** 10/10 (implementation already complete and verified)
**Recommendation:** READY TO IMPLEMENT → in practice **ALREADY IMPLEMENTED & VERIFIED**

---

## User Decisions & Clarifications

### Question Point — State & Output

**Q1: How to handle the status mismatch (code implemented, `status: planned`, issue #304 OPEN)?**
- **User Decision**: Update to **In Progress**.
- **Impact**: Status field is corrected to reflect reality (implemented, not yet committed/PR'd/merged);
  finalisation (→ accepted/completed) is left to a later `/finalise`.

**Q2: Output format?**
- **User Decision**: Comprehensive report (this file).

---

## 1. Template Structure Compliance

**Status:** PASS

- All required sections present: Overview, Motivation, Technical Background, Scope, Breaking Changes,
  Implementation Plan (5 phases), Files Summary, Testing Strategy, Success Criteria, Risk Assessment,
  Rollback Plan.
- Filename convention correct: `task.60.token-cost-ledger-mastra.md` (DOTS as separators, hyphens within
  the descriptive name). Co-located plan `task.60.plan.token-cost-ledger-mastra.md` present and linked.
- No unfilled placeholders (`[TBD]`/`[TODO]`/`???`).

### OKF frontmatter conformance
- ✅ `type: task` present (the one hard OKF requirement).
- ✅ `description` present (one sentence).
- ✅ `github_issue: 304` present; body cross-reference link `[#304](…/issues/304)` matches.
- 💡 `tags` absent — Optional only; not a finding.

### Tracker linkage
- ✅ Issue **#304** verified to exist (`gh issue view 304`): state OPEN, title
  `[Task 60] Cross-task token-cost ledger for the Mastra develop pipeline` — matches the document title.
  The issue title was correctly updated to follow the 2026-06-30 direction change (away from the original
  skill-orchestrator framing).

---

## 2. Technical Accuracy

**Status:** ACCURATE — **0 hallucinations**

Every technical claim was traced to source:

| Claim in document | Verified against | Result |
|---|---|---|
| Failure hook's `info` carries `requestContext` | `@mastra/core` `WorkflowFinishCallbackResult` & `WorkflowErrorCallbackInfo` both declare `requestContext: RequestContext` (non-optional) | ✅ true |
| Production wiring passes it through | `cleanup.ts:221-222` — `onFinish`/`onError` forward the full callback object to `handle` | ✅ true |
| `createCleanupHooks` already reads `requestContext.get('sandbox')` | `cleanup.ts:154` (required field, in production) — establishes the seam is real, not test-only | ✅ true |
| `extractTitle(content, fallback)` signature | `finalise-deterministic.ts:152` — `extractTitle(doc: string, fallback: string)` matches call site | ✅ true |
| `readRunTokenUsage` narrowed to `Pick<UsageStore,'get'>` | `usage-accounting.ts` diff | ✅ true |
| Relative ledger path safe to push onto `scope` | `commit.ts` `stageChanges` → `normaliseScope(scope, workingDir)` normalises both relative and absolute entries to clone-relative; `isWithinScope` treats an exact path as in-scope | ✅ true — no leak, won't trip `assertStagedWithinScope` |

---

## 3. Implementation Plan Completeness

**Status:** COMPLETE

All 5 phases are concrete, file-scoped, and **already executed**:

- **Phase 1** `token-cost-ledger.ts` — hidden-data-block design (authoritative per-run records keyed by
  `runId` = report stem; visible table is a deterministic render). Strip-safe, injectable I/O, never throws.
  Correctly justified over plain-append (needs upsert + sum + resume-idempotency).
- **Phase 2** `commit-step.ts` — success-path upsert wrapped in best-effort try/catch; ledger path pushed
  onto `scope`. Verified the catch only `console.warn`s (never fails the commit).
- **Phase 3** `cleanup.ts` — `usage = info.requestContext ? readRunTokenUsage(info.requestContext) :
  info.state?.tokenUsage`. The `requestContext`-first ordering is the substance of the hardening; the
  `state.tokenUsage` fallback is for hand-constructed test info.
- **Phase 4** Tests — ledger spec covers bootstrap / sum / idempotent-resume / new-item / malformed /
  zero-usage / sanitisation / round-trip; cleanup spec adds the requestContext-hardening case.
- **Phase 5** Docs — `pipeline-runner.md` "Token cost" section added; ledger self-documents.

---

## 4. Consistency & Completeness

**Status:** CONSISTENT — one metadata lag

- ⚠️ **Status metadata lag (Important).** Document `status: planned` and body `**Status:** Planned`, all
  plan/success checkboxes `[x]`, code present and green. Reality ≠ metadata. *Actioned per Q1 → In Progress.*
- 💡 **"Full unit suite green (1322 tests)" (Optional).** Success-criteria checkbox bakes a precise count.
  This review re-ran only the two relevant specs (ledger 8/8, cleanup 18/18) and `tsc` (clean) — not the
  full 1322-test suite. Recommend re-confirming the figure at `/finalise` (or softening to "full suite
  green" without the hard count, which decays).
- 💡 **`estimated_effort_hours: 6` (Optional).** Reasonable for the scope (1 new module + 3 small wirings +
  tests + a docs note; low risk). No material divergence — no change needed.

Internal cross-references check out: Files Summary matches the actual diff set; Testing Strategy maps to the
shipped specs; Scope's "out of scope" (no USD conversion, no committing on failed runs) is honoured by the
implementation (ledger only writes at the commit terminal).

---

## 5. Risk & Rollback Assessment

**Status:** ADEQUATE

- Both identified risks (ledger write/stage churn; failed-run persistence) are LOW and correctly mitigated:
  idempotent keyed upsert + best-effort try/catch; the committed-runs-only roll-up is a documented, accepted
  limitation with the per-run report carrying the every-terminal hardened figure.
- Rollback plan is realistic and minimal: revert 3 `src/mastra/` edits + delete the new module; task.46/59
  surfaces are untouched, so behaviour returns to HEAD. The generated ledger file is deletable.

---

## Summary of Recommendations

### Must Fix (Critical) — 0
_None._

### Should Fix (Important) — 1
1. **Correct the status metadata** to reflect that the work is implemented. — _Actioned: → In Progress (Q1)._

### Consider (Optional) — 2
1. Re-verify or soften the "1322 tests" success-criterion at `/finalise` (precise counts decay).
2. None needed on effort estimate — `6h` is sound.

---

## Implementation Readiness Assessment

**Score:** 10/10

| Dimension | Score |
|---|---|
| Template Compliance | 10/10 |
| Technical Accuracy (0 hallucinations) | 10/10 |
| Implementation Clarity | 10/10 |
| Consistency | 9/10 (status lag) |
| Risk Management | 10/10 |

**Confidence Level:** High.

**Recommendation:** ✅ **READY TO IMPLEMENT** — and in fact already implemented and independently verified
(specs green, tsc clean, wiring confirmed against Mastra types and production hook invocation).

---

## Next Steps

1. Commit the working-tree changes and open the PR for #304 (the ledger commits itself with the PR via the
   staged scope on the first pipeline run).
2. At `/finalise`, re-confirm the full-suite green count and transition status → accepted.

---

## Review Metadata

- **Reviewer:** Claude (review-task skill, thorough)
- **Review Date:** 2026-06-30
- **Task File:** docs/tasks/task.60.token-cost-ledger-mastra/task.60.token-cost-ledger-mastra.md
- **Sources Consulted:** task + plan docs; `token-cost-ledger.ts`(+spec); `commit-step.ts`, `cleanup.ts`(+spec),
  `usage-accounting.ts` diffs; `commit.ts` (`stageChanges`/`normaliseScope`); `@mastra/core` workflow type
  defs; `gh issue view 304`.
- **Verification run:** ledger spec 8/8 ✅ · cleanup spec 18/18 ✅ · `tsc --noEmit` 0 errors ✅
