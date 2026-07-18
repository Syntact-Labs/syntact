# Story Review Report: Story 13.5 — Approval transport + audit

**Reviewed:** 2026-06-12
**Review Depth:** Standard
**Story Status:** Draft
**Overall Assessment:** EXCELLENT

> **Implementation Status**: ✅ All recommendations implemented — 2026-06-12

---

## Executive Summary

Story 13.5 is an exceptionally well-sourced, additive overlay on the accepted Story 13.2 suspend/resolve
primitive. Every one of the ~30 `[Source: file:line]` citations was verified against the live codebase and
found accurate — symbol names, line ranges, and "exists vs. to-be-added" claims all match. Three
refinements were applied per user direction: a `run.resume()` signature inconsistency was reconciled, the
story scope was expanded to retrofit the already-merged 13.3/13.4 gates, and the MVP `by`-identity limit
was made explicit.

**Critical Issues:** 0 🚨
**Important Issues:** 2 ⚠️ (both resolved)
**Optional Improvements:** 2 💡

**User Clarifications:** 3 questions asked and answered
**Implementation Readiness:** 9/10
**Recommendation:** READY TO IMPLEMENT

---

## User Decisions & Clarifications

### Unified Question Point: Consolidated Clarifications

**Q1: `run.resume()` argument shape — ACs/IVs/diagram say `{ step, resumeData }` but the verified entrypoint uses `{ requestContext, resumeData }`.**

- **User Decision**: Standardize on `requestContext`.
- **Impact**: AC1, IV1, Technical Constraints, and the mermaid diagram rewritten to
  `run.resume({ requestContext, resumeData })`, matching `resumeDevelopStoryRun` and the Dev Notes.

**Q2: Stories 13.3/13.4 gates are already merged and predate the `onSuspend`/`onResolve` seam — transport+audit would be dead code until retrofitted.**

- **User Decision**: Expand this story's scope.
- **Impact**: New Task 7 added to wire the closures into the merged `finalise-step.ts` (13.3) and
  `on-halt-gate-step.ts` (13.4); Task 4 subtask and the design-decision note adjusted to reflect that
  per-gate wiring is now in scope.

**Q3: AC3 records `by` "where the transport supplies it", but the MVP Studio/run.resume transport carries no identity channel.**

- **User Decision**: Clarify that `by` is MVP-absent.
- **Impact**: Dev Notes (Data Models) gains an explicit line: the MVP transport supplies no `by`; the field
  populates only when a gate-supplied `opts.approver` or a future identity-bearing transport provides it.

---

## 1. Template Structure Compliance

**Status:** PASS

All required sections present and well-formed: Status, Story (As a/I want/So that), Acceptance Criteria
(Given/When/Then + numbered), Tasks/Subtasks (checkbox + AC tags), Dev Notes (with Testing, Manual Testing
Steps, File Locations, Rollback Plan, Technical Constraints), Change Log (table), Dev Agent Record, QA
Handoff, QA Report, Bug Reports. File naming follows `story.13.5.approval-transport-and-audit.md`
(DOTS as structural separators, hyphens within the name). Tracker linkage present and valid:
`github_issue: 140` (OPEN, title matches), parent epic `#49` (OPEN). No unfilled placeholders in core
sections.

### Issues

None.

---

## 2. Epic Alignment

**Status:** ALIGNED

The story faithfully refines the epic's prose ACs (epic §Story 13.5, lines 237–255) into 5 numbered ACs +
5 IVs without scope drift. Studio + `run.resume()` MVP, optional non-blocking tracker comment (FR16),
`approvalLog`/audit recording (NFR7), and the no-secret-leak boundary (NFR8/NFR10) all trace to the epic.
Dependencies `["13.1", "13.2"]` are both `accepted`, so the "13.2 already built the durable core" premise
holds.

### Issues

#### Important

- **Already-merged gates don't consume the new seam** — 13.3 (`finalise-step.ts`) and 13.4
  (`on-halt-gate-step.ts`) are merged and call `suspendForApproval`, but predate `onSuspend`/`onResolve`.
  As originally scoped ("not the per-gate spine wiring"), transport+audit would never fire in production
  for those gates. **Resolved** per Q2 — Task 7 retrofits both call sites.

---

## 3. Technical Accuracy

**Status:** ACCURATE
**Hallucinations Detected:** 0

All cited symbols and line ranges verified against the codebase:

- `approval-decision.ts` — `PendingApproval = { gate, payload: unknown, requestedAt: string }` (60–64),
  `ApprovalLogEntry = { gate, decision: string, at: string, by?: string }` (45–50),
  `resolveApprovalOutcome` (86–103), `approvalResumeSchema { decision, note? }` (22–25),
  `appendApprovalLog` (53–58), `buildPendingApproval` (67–69), zod-only imports. ✅
- `approval-gate-step.ts` — `ApprovalGateOpts` fields `{ gate, buildPayload, resumeLabel?, now?, approver? }`;
  `suspendForApproval` threads `by: opts.approver` into `resolveApprovalOutcome`; `onSuspend`/`onResolve`
  correctly ABSENT (to be added). ✅
- `state.ts` — `suspendedFor` (243–246), `pendingApproval` (247–254), `approvalLog` default `[]` (255–265). ✅
- `tracker-hooks.ts` — `TRACKER_MARKERS` (workStarted/prOpened/finalised), `postPRCommentHook`;
  `postIssueCommentHook` correctly ABSENT. ✅
- `tracker-adapter.ts` — `postPRComment`/`postIssueComment` marker-keyed methods present. ✅
- `implementation-report.ts` — `reportSkeleton` (no `## Approvals` yet), `appendToSection` no-ops on
  missing section, `appendStageTransition`, relative-import-free. ✅
- `with-retry.ts` — `nonBlocking` returns fallback and logs only `errMsg(e)`, never the token. ✅
- `index.ts` — `Observability` with default `SensitiveDataFilter`. ✅
- `approval-gate-step.harness.ts` + `resumeDevelopStoryRun` entrypoint verified as the harness model. ✅
- New files (`approval-transport.{ts,spec.ts,harness.ts}`) confirmed not yet present. ✅

### Issues

#### Important

- **`run.resume()` shape inconsistency** — AC1 (line 55), IV1 (line 70), Technical Constraints (line 356),
  and the mermaid diagram (line 263) wrote `run.resume({ step, resumeData })`, but the verified production
  entrypoint `resumeDevelopStoryRun` (`resume-run.ts:40,49–51`) and the story's own Dev Notes use
  `run.resume({ requestContext, resumeData })` — the entrypoint takes no `step`. **Resolved** per Q1 —
  standardized on `{ requestContext, resumeData }`.

#### Optional

- **`noTrackerAdapter` citation imprecision** — Dev Notes cite the log-only default at
  `tracker-adapter.ts:51-109,131-132`; lines 131–132 are the factory *type* signature — the no-op default
  implementation lives in the sibling `resolve-tracker.ts`. Harmless (the seam behaves as described), but
  the citation could point at the implementation file. Not edited (cosmetic).

---

## 4. Completeness & Gaps

**Status:** COMPLETE

Every AC maps to at least one task:

- AC1 → Tasks 1, 4, 5 (IV1)
- AC2 → Tasks 1, 2, 4, 5 (IV2)
- AC3 → Tasks 1, 3, 4, 5 (IV3)
- AC4 → Tasks 1, 5 (IV4)
- AC5 → Tasks 4, 5 (IV5), 6

File locations are concrete and aligned with the co-located-spec convention; testing is specified to the
spec/harness level with explicit IV mapping; rollback plan, technical constraints, and manual (harness-based)
testing steps are all present. `estimated_effort_hours: 8` is reasonable for 6 additive tasks + harness
(now 7 with the retrofit).

### Issues

#### Important

- **MVP `by`-identity gap** — AC3 records `by` "where the transport supplies it", but the MVP
  Studio/`run.resume` transport has no identity channel (`approvalResumeSchema = { decision, note? }`), so
  `by` is always absent for the MVP unless a gate sets `opts.approver`. **Resolved** per Q3 — Dev Notes now
  states this explicitly so QA does not expect a populated `by` from the MVP surface.

---

## 5. Consistency & Conflicts

**Status:** CONSISTENT (after fixes)

Internal terminology, file paths, and the design-decision narrative are consistent across sections. The one
conflict (the `run.resume()` argument shape differing between ACs/IVs/diagram and Dev Notes) is resolved in
§3. The "not the per-gate spine wiring" framing — previously consistent but now partially superseded by the
Q2 scope expansion — was reconciled in Task 4's subtask and the design-decision note.

### Issues

None remaining after applied fixes.

---

## 6. Quality & Clarity

**Clarity Scores:**

- Story Statement: 10/10
- Acceptance Criteria: 9/10
- Tasks/Subtasks: 10/10
- Dev Notes: 10/10
- Testing Guidance: 10/10

**Overall Clarity:** 10/10

ACs are testable and each IV is a concrete, harness-checkable assertion. Tasks are granular with exact file
paths and source anchors. The mermaid sequence diagram accurately models the suspend→transport→resume→audit
flow. Scope is bounded and additive; not oversized (6→7 tasks, single feat commit). No splitting needed.

### Issues

None blocking.

---

## 7. Previous Story Context

**Status:** CONSISTENT

Strong continuity with Story 13.2 (accepted): the story decorates, not re-implements, `suspendForApproval`
and reuses the `approval-gate-step.harness.ts` verification model, the warm-tree seeding pattern, and the
12.5 `@mastra/core 1.38.0` API findings (including the "no CLI resume verb" caveat). The "Previous Story
Insights" section is accurate and well-anchored.

---

## 8. Summary of Recommendations

### Must Fix (Critical) — 0

None.

### Should Fix (Important) — 2 (both applied)

1. ✅ Reconcile `run.resume()` shape to `{ requestContext, resumeData }` across AC1/IV1/Technical
   Constraints/diagram (Q1).
2. ✅ Expand scope with Task 7 to retrofit `onSuspend`/`onResolve` into the merged 13.3/13.4 gates (Q2);
   make the MVP `by`-absence explicit in Dev Notes (Q3).

### Consider (Optional) — 2

1. ⏭️ Point the `noTrackerAdapter` citation at `resolve-tracker.ts` (implementation) rather than the
   factory-type line in `tracker-adapter.ts`. (Cosmetic — not applied.)
2. ⏭️ Consider an explicit IV in the harness asserting the marker constant equals
   `TRACKER_MARKERS.approvalRequested` to lock the upsert key (Task 2/5 already imply it).

---

## Implementation Readiness Assessment

**Score:** 9/10

**Scoring Breakdown:**

- Template Compliance: 10/10
- Epic Alignment: 9/10
- Technical Accuracy: 8/10
- Completeness: 9/10
- Consistency: 8/10 → 10/10 (post-fix)
- Quality & Clarity: 10/10
- Previous Story Continuity: 9/10

**Confidence Level for Successful Implementation:** High

**Recommendation:** ✅ READY TO IMPLEMENT

**Justification:** Zero critical issues, all technical citations verified accurate, and the two Important
findings plus the clarity item have been applied per user direction. The story is fully scoped, testable,
and additive.

---

## Next Steps

Story is ready for implementation. The developer should:

1. Read Dev Notes thoroughly (design-decision seam + NFR8 boundary) before starting.
2. Follow the task sequence; Task 7 (retrofit) depends on Task 4's seam landing first.
3. Verify the existing `approval-gate-step.harness.ts` still passes (IV5 byte-compatibility guard).

---

## Review Metadata

- **Reviewer:** review-story (interactive)
- **Review Date:** 2026-06-12
- **Review Depth:** Standard
- **Story File:** story.13.5.approval-transport-and-audit.md
- **Parent Epic:** epic.13.supervised-execution-and-approvals.md
- **Architecture Docs Consulted:** approval-decision.ts, approval-gate-step.ts, state.ts, tracker-hooks.ts,
  tracker-adapter.ts, implementation-report.ts, with-retry.ts, index.ts, resume-run.ts, finalise-step.ts,
  on-halt-gate-step.ts
