# Story Review Report: Story 15.3 — Task artifact naming + standalone tracker linkage

**Reviewed:** 2026-06-17
**Review Depth:** Thorough (full citation verification against the merged codebase)
**Story Status:** Draft
**Overall Assessment:** EXCELLENT

---

## Executive Summary

Story 15.3 is an exceptionally high-fidelity, implementation-ready story. Every load-bearing architectural
claim — `ArtifactNaming.report` being typed-but-unconsumed, the 15.2 `workItemBranch` seam, the
`developTaskStateSchema` 4-field extension, the `ensureReportForStory` internals, the `TrackerAdapter` method
surface, and the four-field-delta canary — was verified accurate against the actual merged code. The story
correctly resolves epic escalation E3 (confirmed still open in the epic) and documents two real findings
against merged epic.14.

The only material issue is **citation drift in the tracker-hook section (AC4 / Task 7)**: line numbers shifted
after 15.2 merged, the create-branch fallback variable is misnamed, and the finalise-step hook is mislabeled a
"transition" when it is actually the issue-comment hook. The implementation approach remains sound and feasible
— these are guidance-accuracy corrections, not design flaws.

**Critical Issues:** 0 🚨
**Important Issues:** 2 ⚠️
**Optional Improvements:** 2 💡

**User Clarifications:** 0 questions required (all findings have deterministic corrections — no ambiguity)
**Implementation Readiness:** 9/10
**Recommendation:** ✅ READY TO IMPLEMENT

> **Implementation Status**: ✅ All recommendations implemented — 2026-06-17 (tracker-hook citations, H1 heading, report call-site line numbers). Status promoted to Ready for Development.

---

## User Decisions & Clarifications

### Unified Question Point: Consolidated Clarifications

No clarifying questions were required. Every finding is a deterministic citation/label correction with a single
correct value verified from the codebase — there were no ambiguous requirements, conflicting approaches, split
candidates, or UI/wireframe opportunities to resolve interactively.

---

## 1. Template Structure Compliance

**Status:** PASS (one minor heading-format issue)

All required sections present: Status, Story, E3 Resolution, Acceptance Criteria, Tasks/Subtasks, Dev Notes
(with Testing + Manual Testing Steps), Change Log, Dev Agent Record, QA Handoff, QA Report, Bug Reports.
Filename `story.15.3.task-artifact-naming-and-tracker-linkage.md` follows the dot/hyphen convention. Story
Statement uses the As-a/I-want/So-that form. ACs are numbered; tasks use checkbox + `(AC: n)` mapping.

### Issues

#### Important

- **H1 heading uses the colon form.** Line 23: `# Story 15.3: Task artifact naming + standalone tracker
  linkage`. The skill's canonical form is the bracket form `[Story 15.3] …`; the colon form `Story 15.3:` is
  flagged as Major.
  - **Practical impact: low.** This is a GitHub-tracker story (`github_issue: 189`) and the linked issue title
    already uses the correct bracket form (`[Story 15.3] Task artifact naming …`), and the `title:` frontmatter
    is a clean descriptive string. The colon form exists only in the local H1 heading and does not propagate to
    the tracker. Cosmetic/local only.

#### Optional

- Tracker linkage is healthy: `github_issue: 189` present, body cross-reference `[#189](…/issues/189)` matches
  frontmatter, parent epic `[#170]` linked, issue verified OPEN. No action needed.

### Recommendations

1. Normalize the H1 heading to `# [Story 15.3] Task artifact naming + standalone tracker linkage` (or drop the
   id prefix entirely, since the descriptive `title:` frontmatter drives the tracker title).

---

## 2. Epic Alignment

**Status:** ALIGNED (exemplary)

- The epic explicitly leaves escalation **E3 open** ("E3 remains open — resolve when drafting 15.3", epic
  line 19) — **verified accurate**. This story resolves E3 at drafting time and records the rationale.
- The epic's E3 note (epic line 120, 193) frames `ArtifactNaming.report` as keyed by `{epicId, storyId}` and
  scopes the gate-file pattern to 15.4's agent fragments and qa/bug/review paths to `workspace-path-guard` —
  the story's AC2 and Finding 1 mirror this exactly.
- The story escalates beyond the epic's "thin signature change" assumption (Findings 1 & 2) and **ratifies the
  widened scope with the user at drafting time**, documenting both the chosen mechanism and the rejected
  alternative. This is the correct way to handle an epic assumption that the merged code invalidates.

### Issues

None.

---

## 3. Technical Accuracy

**Status:** ACCURATE (architecture verified; tracker-hook citations stale)
**Hallucinations Detected:** 0

Every architectural and contract claim was verified against the merged code. Summary of verification:

| Claim | Cited | Actual | Verdict |
|---|---|---|---|
| `ArtifactNaming.report` typed `(ids:{epicId,storyId})=>string`, unconsumed | descriptor:28-34 | interface at 30-36; **zero** `.artifactNaming.report(` call sites anywhere | ✅ ACCURATE |
| Factory defers report rewiring; `report` unconsumed | create-develop-pipeline:56-57 | deferral comment verbatim at 62-65; only `branchStrategy`/`agents`/`resolveStep` consumed | ✅ ACCURATE |
| `storyDescriptor.report` returns full `…implementation.1.md` | story-descriptor:35-37 | exact match at 35-38 | ✅ ACCURATE |
| `ensureReportForStory`/`bootstrapReport` build `story.{e}.{s}.implementation.{N}.md`; regex `/\.implementation\.(\d+)\.md$/`; node/zod-only | implementation-report:96-187 | signatures, base-name (133-136), regex (100), title (58), imports all match | ✅ ACCURATE |
| `workItemBranch` exists (15.2); `storyId` on composed schema; no `reportBaseName` yet | work-item-extension | `workItemBranch` 50-58, `storyId` 35-36, no `reportBaseName` | ✅ ACCURATE |
| Base `pipelineStateSchema` carries no task fields | pipeline-state.ts | confirmed work-item-agnostic base | ✅ ACCURATE |
| `TrackerAdapter` exposes 8 methods, no create/link; Jira `setPriority` no-op (R3-3) | tracker-adapter:48-129 | exactly signalStart/transitionStatus/setPriority/openPR/postPRComment/postIssueComment/closeIssue/moveBoard; no-op doc at 70-73 | ✅ ACCURATE |
| 7 `ensureReportForStory` call sites | (7 listed) | all 7 files correct; exactly 7 production sites | ✅ ACCURATE (file-level) |
| `resolve-task-step` exists, success setState writes task fields, declares `developTaskStateSchema` | develop-task/resolve-task-step.ts | setState 108-118 writes resolvedTaskFile/taskId/taskDir/taskBranch/workItemBranch; `taskId` in scope; schema at line 87 | ✅ ACCURATE |
| `developTaskStateSchema = workItemPipelineStateSchema.extend({taskId,resolvedTaskFile,taskBranch,taskDir})` | (Dev Notes) | exact at state.ts:20-42 | ✅ ACCURATE |
| `task-artifact-naming.ts` does not exist yet | (new file) | absent — confirmed | ✅ ACCURATE |
| 8 `pipeline/tracker/*.spec.ts` | AC5/AC6 | exactly 8 direct children (2 more live in `tracker/auth/`, outside the glob) | ✅ ACCURATE |

### Issues

#### Important

- **AC4 / Task 7 / Dev Notes (line 264) — tracker-hook citations are stale and the finalise-step hook is
  mislabeled.** There are exactly **3** production `issueRef` read sites (matching the story's count), but the
  per-site details have drifted since 15.2 merged:

  | Site | Story says | Actual (verified) |
  |---|---|---|
  | create-branch (signalStart) | line **71**, `state.storyId ?? storyBranch` | line **95**, `state.storyId ?? resultBranch` |
  | commit (closeIssue) | line **139**, `state.storyId ?? storyBranch` | line **139**, `state.storyId ?? storyBranch` ✅ |
  | finalise ("transition") | line **101**, `state.storyId ?? ''` | line **100-101**, **`postIssueCommentHook`** (not a transition), `narrowed.storyId ?? ''` |

  - **create-branch-step**: the fix target is line **95**, and the existing fallback variable is **`resultBranch`**,
    not `storyBranch`. The plan's "BEFORE" snippet (plan lines 184-185) is wrong on both line and variable.
  - **finalise-step**: there is **no `transitionStatus` call** in finalise-step. The only `issueRef`-bearing hook
    is `postIssueCommentHook` (finalise-step:100-101), and it reads through the **`narrowed`** alias
    (`narrowed = state as WorkItemPipelineState`, line 76), so the fix must be
    `narrowed.storyId ?? narrowed.workItemBranch ?? ''` (not `state.storyId …`). The good news: `narrowed` is
    typed as the composed `WorkItemPipelineState`, so `narrowed.workItemBranch` is type-visible — the
    layering/strip argument still holds and the fix is feasible.
  - **Why it matters:** Task 7 instructs editing "three specific call sites by line number," and a dev applying
    edits at the literal cited lines (71, 101) or matching `?? storyBranch` at create-branch would edit the
    wrong place or fail to match. Approach is sound; the navigation is wrong.

### Recommendations

1. Update AC4, Task 7, and Dev Notes (line 264) with the verified facts: create-branch-step **:95**
   (`state.storyId ?? resultBranch`), commit-step **:139** (unchanged), finalise-step **:100-101**
   `postIssueCommentHook` reading `narrowed.storyId ?? ''`.
2. Relabel the finalise-step site as the **issue-comment** hook, not a status transition. If a status
   transition was intended to also be generalized, note that finalise-step does not perform one — the
   transition vocabulary is unconsumed (`statusLifecycle`), deferred like `report` was.
3. State the finalise fix in terms of the `narrowed` alias so the type-visibility rationale stays correct.

---

## 4. Completeness & Gaps

**Status:** COMPLETE

- **AC → Task mapping** is complete and explicit: AC1→T1, AC2→T2, AC3→T3-6, AC4→T7, AC5→T8, AC6→T9.
- **File locations** are concrete (new files, additive edits, must-stay-untouched list).
- **Testing** specifies the strip-types runner, the exact AC5 cases, the co-location rule, and correctly scopes
  the `@mastra/core` steps to type/regression verification only (consistent with project memory).
- **Manual Testing Steps** present and appropriately framed as a developer command-gate (non-UI internals).
- **Rollback Plan** present, with correct reasoning (additive-optional field, no durable task snapshot until 15.4).
- The **3-site `issueRef` count is correct** — a codebase-wide grep confirms exactly three production reads.

### Issues

None blocking. (The canary handling — adding `reportBaseName` to the composed base leaving the four-field
task-identity delta unchanged — is verified correct: the canary at `develop-task/state.spec.ts:57-68` checks a
**literal 4-field list**, not a field count, so it will not spuriously fail. The plan's hedge "if it pins a
count, bump in lockstep" is unnecessary but harmless.)

---

## 5. Consistency & Conflicts

**Status:** CONSISTENT

- Story and plan are mutually consistent and consistent with the 15.2 seam pattern they extend.
- Internal terminology (stem vs full filename, composed vs base schema, generic vs typed read) is used
  precisely and uniformly.
- The stale tracker-hook citations appear **consistently** in both the story and the plan (same wrong line/
  variable in both), so there is no story-vs-plan contradiction — both need the same correction.

### Issues

None beyond the shared citation drift already captured in §3.

---

## 6. Quality & Clarity

**Clarity Scores:**

- Story Statement: 9/10
- Acceptance Criteria: 9/10
- Tasks/Subtasks: 9/10
- Dev Notes: 10/10
- Testing Guidance: 10/10

**Overall Clarity:** 9/10

The story is unusually rigorous: it cites sources for nearly every claim, distinguishes pipeline-scope from
create-task-scope (Finding 2), and pre-empts the main implementation traps (Edge Cases / Key Risks). Density is
high but appropriate for the maintainer audience. No splitting warranted (9 tightly-coupled additive tasks, all
shipping together; ~8h estimate is reasonable). No UI → no wireframe; prose tables convey the contract clearly,
so no mermaid diagram is needed.

### Issues

None.

---

## 7. Previous Story Context

**Status:** CONSISTENT (exemplary continuity)

The story correctly builds on 15.1 (`developTaskStateSchema` + factory seam) and 15.2 (the `workItemBranch`
generic-field seam), mirrors that seam twice (`reportBaseName` + generic `issueRef`), and respects the
setState-strip constraint (generic steps read the composed schema; `resolve-task-step` writes via the superset
schema). The cross-story note to re-run 15.2's canary is correct and the canary's literal-list form means no
edit is required.

---

## 8. Summary of Recommendations

### Must Fix (Critical) — 0

_None._

### Should Fix (Important) — 2

1. **Correct the tracker-hook citations (AC4, Task 7, Dev Notes line 264):** create-branch-step **:95**
   (`state.storyId ?? resultBranch`); commit-step **:139** (unchanged); finalise-step **:100-101** is the
   **`postIssueCommentHook`** reading `narrowed.storyId ?? ''` — not a status transition. Express the finalise
   fix via the `narrowed` alias. (Approach unchanged; navigation/labels corrected.)
2. **Normalize the H1 heading** (line 23) to the bracket form `[Story 15.3] …`. Low practical impact (the
   GitHub issue title is already correct), but aligns the local doc with the canonical title convention.

### Consider (Optional) — 2

1. **Refresh the stale report call-site line numbers in Task 5:** create-branch-step report call is at **~100**
   (not 76) and create-pr-step at **~103** (not 101). Low risk — the edit is a uniform grep-located
   `reportStem: state.reportBaseName` arg, so file-level identification is what matters; line numbers are
   convenience only.
2. **Optionally drop the plan's count-bump hedge** (plan line 122) since the canary is a literal-list check.

---

## Implementation Readiness Assessment

**Score:** 9/10

**Scoring Breakdown:**

- Template Compliance: 9/10
- Epic Alignment: 10/10
- Technical Accuracy: 8/10 (architecture fully verified; −2 for stale/mislabeled tracker-hook citations)
- Completeness: 9/10
- Consistency: 9/10
- Quality & Clarity: 9/10
- Previous Story Continuity: 10/10

Floor gate **not** triggered (Technical Accuracy 8 ≥ 6, Completeness 9 ≥ 6).

**Confidence Level for Successful Implementation:** High

**Recommendation:** ✅ **READY TO IMPLEMENT** — score ≥ 8, zero critical issues. The two Important items are
documentation-accuracy corrections that improve dev navigation; they do not block implementation because the
design is sound and the affected call sites are easily grep-located.

**Justification:** A developer can implement this story successfully from the document as written; correcting
the tracker-hook citations simply removes the risk of editing the wrong lines and clarifies the finalise-step
hook identity.

---

## Next Steps

Story is ready for implementation. Recommended:

1. Apply the two Important citation corrections (so Task 7 points at the right lines/hook).
2. Promote status to `Ready for Development`.
3. Run `/develop` (or proceed via the `develop-task` pipeline) to begin implementation.
4. During Task 7, grep for `issueRef:` and `signalStartHook`/`closeIssueHook`/`postIssueCommentHook` rather
   than trusting line numbers; verify the finalise-step `narrowed` alias when wiring the generic chain.

---

## Review Metadata

- **Reviewer:** review-story (interactive, thorough)
- **Review Date:** 2026-06-17
- **Review Depth:** Thorough
- **Story File:** story.15.3.task-artifact-naming-and-tracker-linkage.md
- **Parent Epic:** epic.15.develop-task-pipeline.md (E3 escalation)
- **Code Verified:** work-item-descriptor.ts, story-descriptor.ts, create-develop-pipeline.ts,
  implementation-report.ts, work-item-extension.ts, pipeline-state.ts, tracker-adapter.ts,
  create-branch-step.ts, commit-step.ts, finalise-step.ts, resolve-task-step.ts, develop-task/state.ts(+spec),
  7 report call sites, 3 issueRef call sites
- **Tracker:** GitHub issue #189 (OPEN, correctly linked)
