# Task Review Report: Task 15 — Wire tracker status transitions & stage comments into the develop pipeline

**Reviewed:** 2026-06-19
**Review Depth:** Standard
**Task Status:** Planned
**Overall Assessment:** GOOD (near-excellent — high technical fidelity)

> **Implementation Status**: ✅ All 7 recommendations implemented — 2026-06-19 (GitHub issue #209 linked; status → Ready for Development).

---

## Executive Summary

Task 15 is an unusually well-researched task: nearly every file:line claim in the document was verified against the live codebase and found accurate, and the codebase scan confirms the work is genuinely unimplemented (not redundant). The hook seam (`tracker-hooks.ts`) and the adapter `transitionStatus` contract already exist and behave as the task describes, so the task is purely additive wiring with a tested, non-blocking guard. A handful of minor doc-accuracy corrections and one resolved open question are the only substantive findings.

**Critical Issues:** 0 🚨
**Important Issues:** 2 ⚠️
**Optional Improvements:** 5 💡

**User Clarifications:** pending (batched below)
**Implementation Readiness:** 9/10
**Recommendation:** ✅ READY TO IMPLEMENT (after the two Important items are actioned)

---

## Pre-pass Verification (anti-hallucination)

Two read-only Explore agents verified technical claims and implementation status.

**Codebase claim verification — verdict: claims are sound and implementation-ready.** All of the following were confirmed ✅:

| Claim | Status |
|---|---|
| `tracker-hooks.ts` exports `signalStartHook`/`transitionStatusHook`/`openPRHook`/`postPRCommentHook`/`postIssueCommentHook`/`closeIssueHook` | ✅ (lines 40/48/61/69/81/94) |
| `transitionStatusHook` at `tracker-hooks.ts:48` | ✅ exact |
| `TRACKER_MARKERS.prOpened` at `:27`, `.finalised` at `:28`; all keys = `workStarted`, `prOpened`, `finalised`, `approvalRequested` | ✅ |
| `transitionStatusHook` called from **zero** pipeline stages | ✅ (only in `tracker-hooks.spec.ts`) |
| `signalStartHook` wired at `create-branch-step.ts:95` | ✅ exact |
| `openPRHook` wired at `create-pr-step.ts:90` | ✅ exact |
| `closeIssueHook` wired at `commit-step.ts:144` | ✅ exact |
| `postPRCommentHook`/`postIssueCommentHook` wired only in `finalise-step.ts` pre-finalise gate (`approvalRequested`) | ✅ (`:95`, `:101`) |
| `prOpened`/`finalised` markers defined but never posted | ✅ |
| `qa-loop-body-step.ts` posts nothing to the tracker | ✅ |
| `jira-adapter.ts` / `github-adapter.ts` implement `transitionStatus` (match by name, silent skip on no-match) | ✅ + tests exist |
| `jira-transition-protocol.md` reference + candidate lists (In Progress / In Review,Code Review,Ready for Review / Done,Closed,Resolved) | ✅ (exists in `develop-task/references/` too) |
| File paths incl. `qa-loop-body-step.ts` under `loops/` (not `steps/`) | ✅ |

**Implementation status — verdict: `not-implemented`** (adapter contract + Stage-1 In-Progress signal already done; everything else absent). No `.spec.ts` exists yet for `create-pr-step`, `finalise-step`, or `qa-loop-body-step`.

---

## 1. Template Structure Compliance

**Status:** PASS (minor gaps)

All core sections present (Overview, Motivation, Technical Background, Scope, Breaking Changes, Implementation Plan, Files Summary, Testing Strategy, Success Criteria, Risk Assessment, Rollback Plan, Progress Tracking, Change Log). Filename follows `task.{n}.{descriptive-name}.md` convention. Frontmatter complete (status, priority, effort=8h, risk_level=medium).

### Optional
- 💡 No body `**Status:**` line — status lives only in frontmatter. Acceptable for this format, but tooling that edits a body status line won't find one.
- 💡 No dedicated `## References` section (the inline links to the plan + protocol cover this in practice).

---

## 2. Technical Accuracy

**Status:** ACCURATE
**Hallucinations Detected:** 0

### Optional
- 💡 **Minor inaccuracy (line 86):** the doc states the issue-ref convention `state.storyId ?? state.workItemBranch ?? storyBranch` applies at both `commit-step.ts:145` and `finalise-step.ts:102`. Verified: `commit-step.ts:145` matches, but `finalise-step.ts:102` actually uses `narrowed.storyId ?? narrowed.workItemBranch ?? ''` (empty-string fallback, and the local is `narrowed`, not `state`). Recommendation: when wiring the Stage-7 calls, reuse the existing `narrowed.storyId ?? narrowed.workItemBranch ?? ''` expression already in `finalise-step.ts` rather than introducing a `storyBranch` fallback.

---

## 3. Implementation Plan Completeness

**Status:** COMPLETE

Four phases, each with explicit files, checkbox changes, and risk levels. Changes are specific (exact hook signatures, candidate lists, marker strategy). Dependencies between phases are minimal and the rollback plan correctly notes each phase is independently revertible.

### Important
- ⚠️ **Resolved open question — bake the answer into the doc.** Section 3 "Important Clarifications" #3 and Files Summary #5 leave open whether `signalStartHook` already performs the Stage-1 In-Progress board move. **It does:** `jira-adapter.signalStart` issues an In-Progress transition (+ work-started comment), and `github-adapter.signalStart` sets the board Status field to "In Progress". Therefore `create-branch-step.ts` needs **no change**. Recommendation: downgrade Files Summary item #5 from "⚠️ only if signalStart doesn't cover In-Progress" to "Not needed — confirmed signalStart owns the Stage-1 transition", and update the Section 3 clarification to record the finding. This removes a phantom file from scope.

### Optional
- 💡 **Test files are new, not extensions (lines 162, 177).** `create-pr-step.spec.ts`, `finalise-step.spec.ts`, and `qa-loop-body-step.spec.ts` do not currently exist. Line 177 says "`qa-loop-body-step.spec.ts` (extend)" — it would be **created**, not extended. (`qa-loop-check.spec.ts` and `pre-finalise-payload.spec.ts` exist but cover different units.) Minor wording fix.

---

## 4. Consistency & Completeness

**Status:** CONSISTENT

Overview, Scope, Implementation Plan, Files Summary, and Success Criteria all align. Testing Strategy maps to the FR16 non-blocking guarantee and to each stage. Success Criteria are measurable and include the deny-path negative case. Scope (4 phases, 8h, ~3 files) is appropriately sized — no split needed.

### Optional
- 💡 **No Mermaid diagram.** A small `stateDiagram-v2` / `flowchart` for `In Progress → In Review → Done` (with the comment markers per stage) would aid the reviewer, but the prose state machine is already clear. Add only if desired.

---

## 5. Risk & Rollback Assessment

**Status:** ADEQUATE

Three medium risks identified with probability/impact/mitigation (mismatched transition names → silent skip; per-cycle marker collisions → cycle-scoped markers; Done firing on denied finalise → place calls after `bail()`). Rollback is per-phase and forward-fix oriented. The FR16 non-blocking guarantee is correctly leaned on and is test-backed (`with-retry.ts`).

---

## Tracker Linkage

**Status:** ISSUES FOUND

### Important
- ⚠️ **No `github_issue` in frontmatter.** Detected platform: **GitHub** (no `JIRA_URL`; `origin` → `github.com:Gamaroff/syntact`). The task is not linked to a tracker issue. Offer: create + link a GitHub issue now (opt-in), or leave unlinked and run `/sync-github-task` later. (Note: this repo's token 401s on `gh issue create --project`; create plain then add to board separately.)

---

## Summary of Recommendations

### Must Fix (Critical) — 0
_None._

### Should Fix (Important) — 2
1. Record the resolved signalStart finding: `create-branch-step.ts` needs no change; downgrade Files Summary #5 and update Section 3 clarification #3.
2. Decide tracker linkage: create + link a GitHub issue, or defer to `/sync-github-task`.

### Consider (Optional) — 5
1. Correct line 86 to reflect `finalise-step.ts:102` using `?? ''` (and `narrowed`, not `state`).
2. Fix line 177 wording: spec files are created, not extended.
3. Add a body `**Status:**` line.
4. Add a `## References` section.
5. Add a `stateDiagram-v2` for the transition lifecycle.

---

## Implementation Readiness Assessment

**Score:** 9/10

- Template Compliance: 9/10
- Technical Accuracy: 10/10
- Implementation Clarity: 9/10
- Consistency: 9/10
- Risk Management: 9/10

**Confidence Level for Successful Implementation:** High

**Recommendation:** ✅ **READY TO IMPLEMENT** — no critical or blocking issues. The two Important items are quick doc/scope corrections and a tracker-linkage decision, neither of which blocks coding.

---

## Next Steps

1. Apply the Important doc corrections (signalStart finding) and chosen Optional fixes.
2. Decide tracker linkage.
3. `/develop-task docs/tasks/task.15.develop-pipeline-tracker-status-transitions/task.15.develop-pipeline-tracker-status-transitions.md`

---

## Review Metadata

- **Reviewer:** Claude (review-task skill)
- **Review Date:** 2026-06-19
- **Review Depth:** Standard
- **Task File:** `docs/tasks/task.15.develop-pipeline-tracker-status-transitions/task.15.develop-pipeline-tracker-status-transitions.md`
- **Sources consulted:** `tracker-hooks.ts`, `create-pr-step.ts`, `finalise-step.ts`, `qa-loop-body-step.ts`, `create-branch-step.ts`, `commit-step.ts`, `jira-adapter.ts`, `github-adapter.ts`, `jira-transition-protocol.md`
