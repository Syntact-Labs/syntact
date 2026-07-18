---
id: task.17.review.1
title: "Task Review Report: Task 17 — Reduce story-centric terminology on the develop-pipeline task path"
type: review
task-ref: task.17.develop-pipeline-task-path-terminology.md
reviewed: 2026-06-19
github_issue: 212
---

# Task Review Report: Task 17 — Reduce story-centric terminology on the develop-pipeline task path

> **Implementation Status**: ✅ All 4 recommendations implemented — 2026-06-19

**Reviewed:** 2026-06-19
**Review Depth:** Standard
**Task Status:** Planned → Ready for Development
**Overall Assessment:** GOOD

---

## Executive Summary

Task 17 is a well-scoped, internally consistent, low-risk readability cleanup whose file references and
line numbers verify accurately against the live codebase. The single material weakness was a **false
binary** in its durable-field decision framing: it presented only "comments only" (Tier A) or a
"destructive rename that breaks byte-equivalence" (Tier B), while the codebase already proves a third,
safe path — the additive `?? `-fallback field pattern used by `workItemBranch` (Story 15.2) and
`reportBaseName` (Story 15.3). All findings have been corrected in the task document.

**Critical Issues:** 0 🚨
**Important Issues:** 3 ⚠️ (all resolved)
**Optional Improvements:** 1 💡 (resolved)

**User Clarifications:** 3 questions asked and answered
**Implementation Readiness:** 9/10
**Recommendation:** ✅ READY TO IMPLEMENT

---

## User Decisions & Clarifications

### Question Point 1: Output format
- **Q:** Comprehensive report or action plan?
- **User Decision:** Comprehensive report (this file).

### Question Point 2: Tier-B framing
- **Q:** The task frames neutral naming as comments-only vs destructive rename, but `workItemBranch` /
  `reportBaseName` already prove the additive `?? `-fallback path is byte-equivalent. How to treat this?
- **User Decision:** **Add Tier B′ option** — document the additive `resolvedWorkItemFile ?? resolvedStoryFile`
  field as a safe, byte-equivalent option; still defer execution, but stop calling it impossible.
- **Impact:** Drove the rewrite of §3 Target Architecture, §4 Scope, §5 Breaking Changes, §6 Phase 1,
  §7 Files Summary, and §9 Migration criteria.

### Question Point 3: Tracker sync
- **Q:** No linked GitHub issue — create one? (Platform: GitHub.)
- **User Decision:** **Sync to GitHub.**
- **Impact:** Created issue [#212](https://github.com/Gamaroff/syntact/issues/212), added to project
  board, wrote `github_issue: 212` to frontmatter + body cross-reference link.

---

## 1. Template Structure Compliance

**Status:** PASS

All required sections present (Overview, Motivation, Technical Background, Scope, Breaking Changes,
Implementation Plan, Files Summary, Testing Strategy, Success Criteria, Risk Assessment, Rollback Plan,
Progress Tracking, Change Log). Filename follows `task.{n}.{descriptive-name}.md` with correct DOT/hyphen
separators. No unfilled placeholders. Metadata complete (`priority: Low`, `estimated_effort_hours: 4`,
`risk_level: low`).

**Issue (Important, resolved):** No tracker linkage — `github_issue` was absent. → Created #212 and
linked it (frontmatter + body).

---

## 2. Technical Accuracy

**Status:** ACCURATE (after corrections)
**Hallucinations Detected:** 0

Verified against the live tree:

| Claim | Verdict |
|---|---|
| `resolvedStoryFile` durable field at `work-item-extension.ts:31` | ✅ Confirmed |
| `storyBranch` at `work-item-extension.ts:41` | ✅ Confirmed |
| `detect-lite-mode-step.ts` reads `state.resolvedStoryFile` directly | ✅ Confirmed (line 41) |
| develop-task aliasing `resolvedTaskFile ⇐ resolvedStoryFile`, `taskBranch ⇐ storyBranch` | ✅ Confirmed (`develop-task/state.ts:16,29`) |
| Byte-equivalence `??`-fallback invariant (CR1/CR2) | ✅ Confirmed (`workItemBranch ?? storyBranch`) |
| "15 non-spec files" read `resolvedStoryFile` | ⚠️ Actual = **12** (excl. schema decl) — corrected |

### Important (resolved) — False binary in the durable-field decision
The task framed Tier B as a destructive rename that "changes the persisted state shape" and "breaks
byte-equivalence," with no alternative. But `work-item-extension.ts:50-58` (`workItemBranch`, Story 15.2,
read as `workItemBranch ?? storyBranch` in `create-pr-step.ts:53` and `resume-run.ts:115`) and
`reportBaseName` (Story 15.3) already demonstrate the **additive optional field** pattern that reaches
neutral naming while staying byte-equivalent under CR2. → Added **Tier B′** throughout as the recommended
(still-deferred) durable-field option; Tier B (destructive rename) is now explicitly marked "not
recommended."

### Important (resolved) — `storyBranch` is a weak clarity target
`storyBranch` already has its neutral sibling `workItemBranch`, and the task path already reads
`workItemBranch ?? storyBranch`. → §3 now notes `resolvedStoryFile` is the field with **no** neutral
sibling and is therefore the primary clarity target; Phase 1 updated accordingly.

---

## 3. Implementation Plan Completeness

**Status:** COMPLETE

Three phases (Audit & decide → Tier A clarity pass → Verify), each with explicit files, risk level, and
checkboxed changes. The plan file (`task.17.plan.*.md`) supplies concrete grep commands, the comment
pattern, and the `git diff -- work-item-extension.ts` must-be-empty guard. A developer can follow this
without guesswork. Phase 1's decision artifact is now richer (Tier B′ vs Tier B comparison).

---

## 4. Consistency & Completeness

**Status:** CONSISTENT

Overview, Scope, Files Summary, and Success Criteria align. Testing Strategy correctly relies on the
existing suite as the zero-behaviour-change guard. No Mermaid diagram present; none warranted (the work
is a textual/identifier cleanup with no new data shape or branching logic). Scope is appropriately small
for a single Low-priority task — no split needed.

---

## 5. Risk & Rollback Assessment

**Status:** ADEQUATE

Both risks (accidental durable-field rename; local rename breaks a spec) are identified with
probability/impact/mitigation. Rollback is trivial (revert cosmetic diff). The §5 Breaking Changes note
now correctly scopes the "state-shape change" warning to Tier B only, since Tier B′ is byte-equivalent.

---

## Summary of Recommendations

### Must Fix (Critical) — 0
_None._

### Should Fix (Important) — 3 (all applied)
1. ✅ Reframe the durable-field decision around **Tier B′** (additive `resolvedWorkItemFile ?? resolvedStoryFile`) — _per Q2._
2. ✅ Note `storyBranch` already has the `workItemBranch` sibling; `resolvedStoryFile` is the primary target.
3. ✅ Create and link GitHub issue #212 — _per Q3._

### Consider (Optional) — 1 (applied)
1. ✅ Correct "15 non-spec files" → "12".

---

## Implementation Readiness Assessment

**Score:** 9/10

- Template Compliance: 10/10
- Technical Accuracy: 9/10 (count corrected; framing corrected)
- Implementation Clarity: 9/10
- Consistency: 9/10
- Risk Management: 9/10

**Confidence Level for Successful Implementation:** High

**Recommendation:** ✅ **READY TO IMPLEMENT** — no critical issues; all important/optional findings
applied to the task document.

---

## Next Steps

1. `/develop-task docs/tasks/task.17.develop-pipeline-task-path-terminology/task.17.develop-pipeline-task-path-terminology.md`
2. During Phase 1, record the durable-field decision comparing Tier B′ vs Tier B (default: defer both).

---

## Review Metadata

- **Reviewer:** Claude (review-task skill)
- **Review Date:** 2026-06-19
- **Review Depth:** Standard
- **Task File:** docs/tasks/task.17.develop-pipeline-task-path-terminology/task.17.develop-pipeline-task-path-terminology.md
- **Sources Consulted:** `work-item-extension.ts`, `develop-task/state.ts`, `detect-lite-mode-step.ts`,
  `create-pr-step.ts`, `create-branch-step.ts`, `resume-run.ts`, `resume-readiness.ts`
