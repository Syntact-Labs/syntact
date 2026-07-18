# Task Review Report: Task 62 — dogfood proof-script: fix F6 poll (wrong endpoint path)

> **Implementation Status**: ✅ All 2 recommendations implemented — 2026-07-01

**Reviewed:** 2026-07-01
**Review Depth:** Standard (with source-level verification)
**Task Status:** Ready for Development
**Overall Assessment:** EXCELLENT

---

## Executive Summary

Task 62 is a small, tightly-scoped, and unusually well-grounded follow-up: repoint the `dogfood-task1-run.sh`
`poll`/`stream` reconcile off the non-existent `…/runs/{runId}/execution-result` endpoint onto the working
`…/runs/{runId}` (or the runs-list `snapshot`). The motivation is corroborated by review.6 **and** verified
at the source level in this review — the `execution-result` route genuinely does not exist in the installed
`@mastra/server`, while `runs/:runId` does. The task correctly flags its one residual unknown (the exact
JSON body shape) and instructs the implementer to probe before coding.

**Critical Issues:** 0 🚨
**Important Issues:** 0 ⚠️
**Optional Improvements:** 2 💡 (both applied)

**User Clarifications:** 2 questions asked and answered
**Implementation Readiness:** 9/10
**Recommendation:** ✅ READY TO IMPLEMENT

---

## Source-Level Verification (this review)

The core premise was independently confirmed against the vendored Mastra packages
(`@mastra/core ^1.45.0`, `mastra ^1.15.0`), not merely trusted from review.6:

| Endpoint | Registered route in `@mastra/server`? | Task claim |
|---|---|---|
| `workflows/:workflowId/runs/:runId/execution-result` | ❌ **absent** — no such route | 404 for every run ✅ **confirmed** |
| `workflows/:workflowId/runs/:runId` | ✅ present | returns 200 ✅ **confirmed** |
| `workflows/:workflowId/runs` | ✅ present | list w/ snapshots ✅ **confirmed** |

The complete workflow-run route set is: `runs`, `runs/:runId`, `runs/:runId/cancel`,
`runs/:runId/steps/execute`. There is **no** `execution-result` handler anywhere in the server package —
so the 404 is structural (route not registered), not a per-run condition. This fully substantiates the
task's motivation.

**Run serialization shape** (from the server's run serializer): runs carry `snapshot.status`, a top-level
`status` mirrored from `snapshot.status`, and `snapshot.value.terminalReason`. This matches the task's
assumed shape — and, importantly, the **existing** `extract_verdict` already reads both
(`get(d, "snapshot", "value", "terminalReason")` + top-level `d.get("status")`, with a BFS fallback).
The fix therefore may reduce to a **URL-only change** (drop `/execution-result`), pending a live body probe.

---

## User Decisions & Clarifications

### Question Point 1: Output & Source Guidance

**Q1: Output format?**
- **User Decision:** Comprehensive report.
- **Impact:** This report saved to `task.62.review.1.poll-endpoint-fix.md`.

**Q2: How to capture the `/runs/{runId}` vs runs-list source guidance?**
- **User Decision:** Add both notes — (a) existing `extract_verdict` likely already parses the
  `/runs/{runId}` shape → fix may be URL-only (avoid over-engineering); (b) the runs-list `snapshot` is
  the empirically-confirmed fallback if the `/runs/{runId}` body differs.
- **Impact:** Both notes added to §3 Technical Background and Phase 1 of the Implementation Plan (see
  Recommendations below).

---

## 1. Template Structure Compliance

**Status:** PASS

- All required sections present (Overview, Motivation, Technical Background, Scope, Breaking Changes,
  Implementation Plan, Files Summary, Testing Strategy, Success Criteria, Risk Assessment, Rollback Plan).
- Filename follows `task.62.<descriptive-name>.md` (DOTS + hyphens) ✅.
- OKF frontmatter: `type: task` present, `description` present, `tags` a YAML list ✅.
- Metadata complete: `status: ready-for-development`, `priority: Medium`, `estimated_effort_hours: 2`,
  `risk_level: low`, `github_issue: 309` ✅.
- No unfilled placeholders / TBD markers.

**Tracker linkage:** `github_issue: 309` → issue is **OPEN**, title matches the task
(`[Task 62] fix F6 poll — execution-result 404s for ALL runs; repoint to /runs/{runId} …`). Body
cross-reference `[#309]` present. ✅

---

## 2. Technical Accuracy

**Status:** ACCURATE — **Hallucinations Detected: 0**

Every technical claim is traceable and, where checkable, verified:
- The `execution-result` 404 claim → confirmed structurally (route absent from `@mastra/server`).
- The `/runs/{runId}` and `/runs` alternatives → confirmed as real routes.
- The assumed `{ snapshot: { status, value: { terminalReason }}}` shape → matches the server serializer.
- Endpoint paths, the `NON_ACCEPT_REASONS` set, and the `reconcile()` semantics all match the actual
  `scripts/dogfood-task1-run.sh` and its stated mirror `run-outcome.ts`.

---

## 3. Implementation Plan Completeness

**Status:** COMPLETE

- Phase 1 (repoint) and Phase 2 (verification) each have concrete, checkable steps.
- The single target file is named precisely (`scripts/dogfood-task1-run.sh`).
- Both the `poll` loop and the `stream` post-close reconcile are explicitly in scope — matching the two
  live call sites (lines 111 and 129 of the script).
- The task correctly instructs the implementer to **probe the live JSON shape before coding** rather than
  assuming — the single most important guardrail for this change.

---

## 4. Consistency & Completeness

**Status:** CONSISTENT

- Overview, Scope, Files Summary, and Implementation Plan all agree on the one-file, source-only change.
- Testing Strategy covers functional (stubbed `/runs/{runId}` JSON → verdict + exit code across
  accepted / non-accept / failed) and live (poll must emit a prompt verdict, not hang).
- Success Criteria are measurable and map to the benefit.

**Residual risk (minor, mitigated):** review.6 empirically probed the runs-list `snapshot` body but only
confirmed `/runs/{runId}` returns 200 (didn't dump its body). This review's source-level check backs the
`/runs/{runId}` shape, and the task's ⚠️ probe-before-coding note already covers the gap. Addressed by the
two applied notes.

---

## 5. Risk & Rollback Assessment

**Status:** ADEQUATE

- Correctly rated LOW: script-only, no runtime/pipeline impact.
- Mitigation (probe the live shape first) is stated.
- Rollback ("revert the single script commit") is trivial and correct.

---

## Summary of Recommendations

### Must Fix (Critical) — 0

_None._

### Should Fix (Important) — 0

_None._

### Consider (Optional) — 2 _(both applied per Q2)_

1. **Note the fix may be URL-only** — the existing `extract_verdict` already reads `snapshot.value.terminalReason`
   and top-level `status`, so if the live `/runs/{runId}` body matches, dropping `/execution-result` from the
   URL may suffice. Prevents over-engineering a rewrite. _Applied to §3 + Phase 1._
2. **Name the runs-list `snapshot` as the empirically-confirmed fallback** — if the `/runs/{runId}` body
   differs from expectation, the runs-list entry (matched by `runId`) is the source review.6 actually probed.
   _Applied to §3._

---

## Implementation Readiness Assessment

**Score:** 9/10

- Template Compliance: 10/10
- Technical Accuracy: 10/10
- Implementation Clarity: 9/10
- Consistency: 9/10
- Risk Management: 9/10

**Confidence Level for Successful Implementation:** High

**Recommendation:** ✅ **READY TO IMPLEMENT** — score ≥ 8 and zero critical/important issues. The only open
variable (live body shape) is explicitly called out for a pre-code probe.

---

## Next Steps

Task is ready for implementation. The developer should:
1. Probe `curl …/runs/$RUN_ID | python3 -m json.tool` on a real run to confirm the body shape.
2. If it matches the assumed shape, prefer the minimal URL change; otherwise adapt `extract_verdict` (or
   fall back to the runs-list `snapshot`).
3. `bash -n` + functional stub checks, then the live dogfood `task.1` poll run.

---

## Review Metadata

- **Reviewer:** Claude (review-task skill)
- **Review Date:** 2026-07-01
- **Review Depth:** Standard + source-level verification
- **Task File:** `docs/tasks/task.62.dogfood-poll-failed-run-robustness/task.62.dogfood-poll-failed-run-robustness.md`
- **Sources Consulted:** `scripts/dogfood-task1-run.sh`, `task.39.review.6.*`, `@mastra/server` route table + run serializer, GitHub issue #309
