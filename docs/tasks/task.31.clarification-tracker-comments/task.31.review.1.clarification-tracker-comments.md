# Task Review Report: Task 31 — Clarification Tracker-Comment Surface

**Reviewed:** 2026-06-24
**Review Depth:** Standard (with codebase verification)
**Task Status:** draft
**Overall Assessment:** GOOD

> **Implementation Status**: ✅ All critical + important + optional recommendations implemented in task.31 + plan — 2026-06-24

---

## Executive Summary

Task 31 is well-scoped, accurately grounded in the existing `onSuspend` transport seam, and correctly depends on task.30's now-shipped renderer + marker. The plan is sound and the design (one shared factory, three call-sites each gaining one argument) is the right shape. Two concrete inaccuracies must be fixed before implementation: the issue-comment fallback is pointed at the wrong state field (would post to a fabricated issue number), and the `qa-loop-body-step.ts` path is wrong in five places.

**Critical Issues:** 1 🚨
**Important Issues:** 2 ⚠️
**Optional Improvements:** 4 💡

**User Clarifications:** 2 questions asked and answered
**Implementation Readiness:** 8/10
**Recommendation:** NEEDS REVISION (minor — two clear-cut corrections, then ready)

---

## User Decisions & Clarifications

### Question Point 1: Output Format
**Q: Report vs action plan?**
- **User Decision:** Comprehensive report
- **Impact:** This file is the durable artifact.

### Question Point 2: QA marker semantics
**Q: With a shared `CLARIFICATION_REQUEST_MARKER`, qa-fix's comment upserts (overwrites) qa-gate's — one rolling "current questions" comment. Intended?**
- **User Decision:** One rolling comment (shared marker)
- **Impact:** Confirms the task's default. No gate-keyed marker suffix needed. The plan's parenthetical "(decide during implementation)" at Phase 3 should be resolved to: **single shared marker, by design.** The harness assertion "single comment per gate across re-suspends" is correct as written.

---

## 1. Template Structure Compliance

**Status:** PASS (with one tracker-linkage gap)

All required sections present: Overview, Motivation, Technical Background, Scope, Breaking Changes, Implementation Plan, Files Summary, Testing Strategy, Success Criteria, Risk Assessment, Rollback Plan, Progress Tracking, References. File naming follows `task.31.{descriptive-name}.md` with dots-as-separators. Metadata complete (status, priority, effort=4h, epic=13). No unfilled placeholders.

### Important
- **No tracker linkage.** Frontmatter has neither `jira_key` nor `github_issue`. Per the review-task tracker-linkage check this is an Important gap. Not auto-synced in this pass (no remote create without explicit opt-in); run `/sync-github-task` (or `/sync-jira-task`) when ready, or it will be created during `/develop-task`.

---

## 2. Technical Accuracy

**Status:** ISSUES FOUND
**Hallucinations Detected:** 0 (all named symbols verified to exist)

Verified against source:
- ✅ `renderClarificationsComment(payload, { footer?, resumeLabel? })` and `CLARIFICATION_REQUEST_MARKER` exist in `src/mastra/pipeline/gates/clarification-surface.ts` (task.30 shipped).
- ✅ `suspendForApproval` fires `onSuspend(pending)` **only on the suspend pass** (`approval-gate-step.ts:96`), and `PendingApproval.payload: Record<string, unknown>` is populated (`:37`). So reading `pending.payload` in the factory is correct.
- ✅ Hook signatures: `postPRCommentHook(adapter, log, { pr, marker, body })`, `postIssueCommentHook(adapter, log, { issueRef, marker, body })` (`tracker-hooks.ts:94,106`).
- ✅ Suspend sites confirmed: `review-story-step.ts:162` (first-pass suspend; line 87 is the resume arm), `qa-loop-body-step.ts:707` (qa-gate), `:851` (qa-fix).
- ✅ `renderClarificationsComment` already embeds the marker as the body's first line *and* the hook takes a separate `marker` for upsert keying — passing both (as finalise does) is correct.

### Critical
- **Wrong issue-ref source (would post to a fabricated issue).** Technical Background (line 58) says "posts… else `postIssueCommentHook` against the **work-item id**," and the plan's example uses `workItemId: state.storyId ?? state.workItemId`. The proven pattern in `finalise-step.ts` **and** `qa-loop-body-step.ts:354-355` uses `state.trackerIssueRef ?? ''`, with an explicit in-code warning: *"No workItemId / storyId / branch fallback — those fabricate a bogus issue number (see create-branch-step)."*
  - **Recommendation:** The factory's issue branch must use the linked tracker issue ref (`state.trackerIssueRef ?? ''`), never `workItemId`/`storyId`. In `qa-loop-body-step.ts` the value already exists locally as `trackerIssueRef` (`:355`) — pass it straight in.

### Important
- **`review-story-step.ts` lacks the posting imports.** It imports only `resolveTrackerAdapter` (`:69`); it does **not** import `postPRCommentHook` / `postIssueCommentHook`. `qa-loop-body-step.ts` already resolves `trackerAdapter` (`:354`) and computes `trackerIssueRef`/`prUrl`, so its wiring is near-trivial, but review-story-step needs: the two hook imports, a `resolveTrackerAdapter(requestContext)` call (requestContext **is** in scope at `:65`), and `state.trackerIssueRef` / `state.prUrl` reads. The plan should call this out so the implementer doesn't assume parity between the two sites.

---

## 3. Implementation Plan Completeness

**Status:** GAPS FOUND (path error)

The four-phase plan is clear and actionable, with a co-located detailed plan file. Risk levels are reasonable.

### Important
- **Wrong file path (5 occurrences in task, 1 in plan).** All references to `src/mastra/pipeline/steps/qa-loop-body-step.ts` are wrong — the file lives at `src/mastra/pipeline/loops/qa-loop-body-step.ts`. Affected: Overview (L18), Technical Background (L52), Implementation Plan Phase 3 (L111), Files Summary (L128), References (L213); plan file Phase 3 (L82).
  - **Recommendation:** Replace `pipeline/steps/qa-loop-body-step.ts` → `pipeline/loops/qa-loop-body-step.ts` everywhere.

### Optional
- **Factory dep named `stub`.** The plan's example calls the adapter argument `stub?: unknown`. It is the resolved `TrackerAdapter` (first positional arg to both hooks). Rename to `adapter: TrackerAdapter` for clarity; it is not a stub in production.
- **`pending.payload as never`.** Prefer `pending.payload as ClarificationsPayload` (the type is exported from `clarification-surface.ts`) over `as never`.

---

## 4. Consistency & Completeness

**Status:** CONSISTENT

Overview, Scope, Files Summary, and Success Criteria align. Testing Strategy covers the three behaviors that matter: post-on-suspend, marker upsert across re-suspends, and gate-off parity (zero tracker calls). Both target harnesses exist (`review-clarifications-gate.harness.ts`, `qa-clarifications-gate.harness.ts`).

### Optional
- **Payload shape understated.** Technical Background (L53) says payload is `{ gate, questionCount, batches }`; `ClarificationsPayload` also carries optional `point` and `gateVerdict` (rendered into the comment header). Harmless, but the qa-gate payload deliberately includes `gateVerdict` — worth noting the renderer surfaces it.
- **Migration criterion is vague.** Success Criteria → Migration (L162): "carried in task.33's doc edits, or a one-line note here." Pick one: either add the Execution-Surfaces note in this task or explicitly defer to task.33. Leaving it conditional invites it being dropped.

---

## 5. Risk & Rollback Assessment

**Status:** ADEQUATE

Risks are well-identified: comment spam (mitigated by marker upsert — confirmed the contract finalise uses), autonomous-default regression (mitigated by `onSuspend` living inside the gate-active branch — verified at `review-story-step.ts:159-161`), and no-PR-at-review-time (issue-comment fallback). Rollback (remove the one argument from three sites) is realistic and the partial-rollback env-flag option is a nice touch.

No critical gaps. The "no PR yet" risk is real for review-clarifications (review precedes PR creation) — which makes the **Critical** issue-ref correction (item in §2) the load-bearing fix: the fallback must target `trackerIssueRef`, and if that's empty the post is a harmless no-op against `''` rather than a wrong-issue post.

---

## Summary of Recommendations

### Must Fix (Critical) — 1
1. Factory issue branch posts to `state.trackerIssueRef ?? ''`, never `workItemId`/`storyId`. Update Technical Background (L58) and the plan's factory example + Phase-2 snippet.

### Should Fix (Important) — 2
1. Correct the `qa-loop-body-step.ts` path (`pipeline/steps/` → `pipeline/loops/`) in all 6 locations.
2. Note that `review-story-step.ts` must add the two hook imports + `resolveTrackerAdapter(requestContext)` (qa-loop-body already has them).

### Consider (Optional) — 4
1. Rename factory dep `stub` → `adapter: TrackerAdapter`.
2. `pending.payload as ClarificationsPayload` instead of `as never`.
3. Resolve Phase-3's "decide during implementation" marker note to "single shared marker, by design" (per user decision).
4. Resolve the Migration success-criterion to a concrete owner (here vs task.33); note payload carries optional `point`/`gateVerdict`.

---

## Implementation Readiness Assessment

**Score:** 8/10

- Template Compliance: 9/10
- Technical Accuracy: 6/10 (one critical field error, otherwise verified clean)
- Implementation Clarity: 8/10 (path error costs a point)
- Consistency: 9/10
- Risk Management: 9/10

**Confidence Level for Successful Implementation:** High (after the two clear-cut corrections)

**Recommendation:** ⚠️ **NEEDS REVISION** — both blocking issues are mechanical edits to the doc, not design rethinks. Once the issue-ref source and the file path are corrected, this is READY TO IMPLEMENT.

---

## Next Steps

1. Apply the Critical issue-ref correction (trackerIssueRef).
2. Apply the path correction (loops/, not steps/).
3. Apply the Important note about review-story-step imports.
4. Optionally apply the four clarity improvements.
5. Link a tracker issue (`/sync-github-task` or `/sync-jira-task`) or let `/develop-task` create it.

---

## Review Metadata

- **Reviewer:** Claude (review-task skill)
- **Review Date:** 2026-06-24
- **Review Depth:** Standard + source verification
- **Task File:** docs/tasks/task.31.clarification-tracker-comments/task.31.clarification-tracker-comments.md
- **Source Consulted:** finalise-step.ts, approval-gate-step.ts, tracker-hooks.ts, clarification-surface.ts, review-story-step.ts, qa-loop-body-step.ts (loops/)
</content>
</invoke>
