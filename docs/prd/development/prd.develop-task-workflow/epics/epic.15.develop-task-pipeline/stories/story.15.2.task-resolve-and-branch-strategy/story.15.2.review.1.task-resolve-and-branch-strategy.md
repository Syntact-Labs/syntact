# Story Review Report: Story 15.2 — Task resolve step + branch-from-`develop` strategy

**Reviewed:** 2026-06-17
**Review Depth:** Standard
**Story Status:** Draft
**Overall Assessment:** GOOD

---

## Executive Summary

Story 15.2 is a high-quality, deeply source-traceable brownfield pipeline story. It ratifies epic.14
escalation **E2** to direction (b) — a generic `workItemBranch` state field + a `BranchStrategy.hasParentBranch`
policy flag + a neutral `ensureStandaloneBranch` helper + generalized `create-branch`/`create-pr` steps —
and adds a task resolver mirroring `resolve-story.ts`. Every technical claim and `[Source: ...]` line
reference I spot-checked against the live codebase is **accurate**. Two **important** issues sit in the
resolver's `taskRef` classification (both recoverable, both flagged below). No hallucinations, no critical
blockers.

**Critical Issues:** 0 🚨
**Important Issues:** 2 ⚠️
**Optional Improvements:** 3 💡

**User Clarifications:** 1 question asked and answered
**Implementation Readiness:** 8.5/10
**Recommendation:** READY TO IMPLEMENT

> **Implementation Status**: ✅ Important + Optional recommendations implemented — 2026-06-17 (status promoted to Ready for Development).

---

## User Decisions & Clarifications

### Unified Question Point: Consolidated Clarifications

**Q1: A plain `"8"` taskRef matches both the new bare-id regex (`/^\d+$/`) and the reused resolve-story
gh-issue regex (`/^#?\d+$/`). Which form wins?**

- **User Decision:** **Plain number = task id.** `"8"` → task id 8 (recursive glob for `task.8.*.md`);
  a GitHub issue must be supplied as `#N` or a full URL.
- **Impact:** AC1 + Task 1 must state precedence explicitly — `classifyTaskRef` tests `bare-id` **before**
  `gh-issue`, and the `gh-issue` regex is tightened to `/^#\d+$/` | issue-URL so a bare number never
  shadows the task-id path. Captured as fix for issue I-2.

---

## 1. Template Structure Compliance

**Status:** PASS

All required sections present: Status, Story, E2 Resolution, Acceptance Criteria, Tasks/Subtasks, Dev
Notes (Data Models, File Locations, Project Structure, Testing, Manual Testing Steps, Rollback Plan,
Technical Constraints), Change Log, Dev Agent Record, QA Handoff, QA Report, Bug Reports. AC→Task mapping
is explicit (every task tagged `(AC: n)`). Filename follows `story.15.2.{slug}.md` with DOTS separators.
GitHub issue linkage present (`github_issue: 188`, body cross-ref `[#188]`).

### Issues

#### Optional

- **Body heading uses colon form.** `# Story 15.2: Task resolve step…` uses the `Story N.M:` colon form
  rather than the canonical `[Story 15.2] …` bracket form. Low impact here: the `title:` frontmatter (the
  field that drives tracker sync) is clean, and this is a GitHub-tracked story so there is no Jira summary
  doubling risk. Cosmetic.

---

## 2. Epic Alignment

**Status:** ALIGNED

The story faithfully ratifies the epic's pre-decided E2 = direction (b) and explicitly rejects option (a)
(dual-writing story-named fields) with cited rationale (re-introduces the E1 semantic-mismatch debt). The
E2 surface table (3 story-shaped files) and the 4-item additive mechanism are consistent with the plan and
with the epic.14 contract seams already in code (`WorkItemDescriptor.stateSchema?`/`inputSchema?` present;
`BranchStrategy` present). Standalone-task model (`epic: null`, no parent-epic lookup) matches the
`developTaskStateSchema` shape delivered by 15.1 (no `epicId`/`epicBranch` sibling).

### Issues

None.

---

## 3. Technical Accuracy

**Status:** ACCURATE
**Hallucinations Detected:** 0

Verified against the live codebase:

- `workItemPipelineStateSchema` / `workItemStateExtensionSchema` shape and the setState-strip rationale —
  matches `pipeline/state/work-item-extension.ts:11-26,140`. ✓
- `BranchStrategy` contract + the `stateSchema?`/`inputSchema?` E1 seams — match
  `pipeline/descriptor/work-item-descriptor.ts:39-47,98-112`. ✓
- `ensureBranches` body, prefix guards, and the "story branches NEVER from develop" invariant — match
  `pipeline/tools/branch.ts:78-118`. The story correctly insists `ensureBranches` stays **untouched** and
  `ensureStandaloneBranch` is a sibling. ✓
- `create-branch-step` reads `state.epicBranch` + `state.storyBranch ?? branchStrategy.workItemBranch(...)`
  and HALTs on missing inputs — matches `create-branch-step.ts:48-59`. ✓
- `create-pr-step` `base = epicBranch`, HALTs if unset — matches `create-pr-step.ts:54-63,89`. ✓
- `deriveStoryBranch` pattern, `resolveStoryRef` structure, `ResolveFsOps` injection — match
  `resolve-story.ts:21-44,142-293`. ✓
- `baseBranch` default `'develop'` on the base schema — `pipeline-state.ts:30`. ✓ `currentStage` is
  `z.string().optional()` so `'resolve-task'` commits cleanly — `pipeline-state.ts:67`. ✓
- `tracker`/`trackerIssue` already on the composed schema (15.3 linkage needs no new field) —
  `pipeline-state.ts:201-212`. ✓
- develop-task status table — matches the skill reference at
  `develop-pipeline-step-0-resolve-and-prepare.md:295-304`. ✓
- task-registry shape (`**Next Available Task Number**: N` + `| ID | Title | Category | Priority | Status |
  Created | Issue |`) — matches `docs/tasks/task-registry.md` exactly. ✓
- 15.1 additive-delta canary (`state.spec.ts` test (c)) iterates the four task fields and does **not** pin
  a field count, so adding `workItemBranch` to the composed base will **not** break it — the story's
  caution (Dev Notes line 294) is accurate and the hedged "update in lockstep if it pins a count" is moot. ✓

### Issues

#### Optional

- **`completed` terminal-status reason divergence.** The story maps `completed` → terminal-HALT; the
  develop-task skill table routes any status outside `{Ready for Review, accepted, Cancelled}` to
  "unexpected → HALT." Both HALT, so behaviour is equivalent (and the story's mapping is arguably cleaner
  given the registry uses `✅ Completed`). Worth a one-line note in Dev Notes that this is an intentional
  refinement, not a contradiction.

---

## 4. Completeness & Gaps

**Status:** GAPS FOUND (2 important — resolver classification precision)

Dev Notes are implementation-grade: Data Models (`ResolveTaskResult` union + the new field table), File
Locations (new vs edit vs must-stay-untouched), Testing, Manual Testing Steps, Rollback Plan, Technical
Constraints (CR1/CR2/CR4/NFR7/FR21/ADR-0001). Every AC maps to ≥1 task. The two gaps below are both in the
`taskRef` classifier and both surfaced by checking the resolver against the actual on-disk task layout.

### Issues

#### Important

- **I-1 — Bare-id / bare-name glob must be recursive.** Tasks live in **per-task subdirectories**:
  `docs/tasks/task.8.per-role-model-config/task.8.per-role-model-config.md` (confirmed on disk for all 13
  tasks). The plan's resolver step (Task 1, plan line 83) says glob `task.{id}.*.md` **under `docsRoot`** —
  read literally (non-recursive), that matches nothing at the top of `docs/tasks/` (which holds only
  `task-registry.md` + subdirectories). The bare-id and bare forms **must** glob recursively, mirroring
  `resolveStoryRef`'s bare form (`fsOps.glob('**/story.*.md', docsRoot)` — `resolve-story.ts:186`).
  - **Impact:** if copied literally, the headline bare-id lookup (`"8"`) silently returns not-found → the
    resolver is broken for its primary form.
  - **Fix:** AC1 + Task 1 state the glob is `**/task.{id}.*.md` (bare-id) and `**/task.*.md` (bare) under
    `docsRoot = workingDir/docs/tasks`. `taskDir = path.dirname(resolvedTaskFile)` then yields the per-task
    subdir (consistent with 15.1 `state.spec.ts` test (b): `taskDir: '/clone/docs/tasks/task.8.x'`).

- **I-2 — Bare-id vs gh-issue classification precedence is unspecified.** A plain `"8"` matches both the
  new bare-id regex (`/^\d+$/`) and the reused resolve-story gh-issue regex (`/^#?\d+$/`,
  `resolve-story.ts:114`). Task 1 (story line 138) says "reuse the resolve-story regexes," which would let
  gh-issue shadow bare-id depending on check order.
  - **User decision (Q1):** plain number = **task id**.
  - **Fix:** AC1 + Task 1 state that `classifyTaskRef` tests `bare-id` **before** `gh-issue`, and the
    gh-issue form is tightened to `/^#\d+$/` or an issue URL (drop the optional `#`) so a bare number is
    never classified as a GitHub issue.

---

## 5. Consistency & Conflicts

**Status:** CONSISTENT

- Status vocabulary is consistent across AC5 (line 119), the gating subtask (line 141), the Dev Notes table
  (lines 215-220), and the plan (lines 90-94).
- `workItemBranch` write/read story is consistent: resolve-task-step writes `workItemBranch = taskBranch`
  (dual-write with the typed `taskBranch`); create-branch/create-pr read `workItemBranch ?? storyBranch`.
- The Task 7 (`create-pr-step`) defer-to-15.4 option is internally consistent — the ratification note
  (lines 73-75) and AC2 both permit deferring only the PR-target half, and the Dev Notes "Read by" column
  listing resume-run/15.4 as future readers is appropriately forward-looking.

### Issues

#### Optional

- **AC4 prose omits `currentStage`.** AC4 (line 110) lists the success-path writes without `currentStage`,
  while Task 3 (line 153) writes `currentStage:'resolve-task'`. Mechanical/audit field; harmless, but AC4
  could add it for exactness.

---

## 6. Quality & Clarity

**Clarity Scores:**

- Story Statement: 9/10
- Acceptance Criteria: 9/10 (measurable, AC-tagged; only the resolver-classification precision of AC1 pulls it down)
- Tasks/Subtasks: 9/10 (concrete file paths + source line refs throughout)
- Dev Notes: 10/10 (data models, locations, rollback, constraints all present and accurate)
- Testing Guidance: 9/10 (strip-types constraint correctly applied; co-located spec plan mirrors `resolve-story.spec.ts`)

**Overall Clarity:** 9/10

### Scope / Split Assessment

9 tasks, 4 new source files + 2-3 specs + 5 additive edits to generic-layer files. Borderline on the
10-task heuristic, but the work is a single cohesive unit (one resolver + its E2 escalation) whose
byte-equivalence guarantee is best validated as one PR. The story already offers a built-in defer lever
(Task 7 → 15.4). **No split recommended.**

### Issues

#### Optional

- **Effort estimate.** `estimated_effort_hours: 8` is plausible but slightly light given the spec surface
  (resolver + registry parser + 5 generic-layer edits + the byte-equivalence regression burden). 8–10h
  would be a defensible range. Non-blocking.

---

## 7. Previous Story Context

**Status:** CONSISTENT

15.1's artifacts (`developTaskStateSchema`, `state.ts`, `state.spec.ts`) are on disk and match the story's
"Previous Story Insights." The story correctly consumes the 15.1 schema + `inputSchema?` seam and correctly
chooses the generalization path (b) over dual-writing, per 15.1's forward note (line 46). The cross-story
canary risk (Dev Notes line 294) is real but correctly assessed as non-breaking.

---

## 8. Summary of Recommendations

### Must Fix (Critical) — 0

_None._

### Should Fix (Important) — 2

1. **I-1:** State the bare-id/bare glob is **recursive** (`**/task.{id}.*.md`) in AC1 + Task 1 — tasks are
   nested in per-task subdirs; a non-recursive glob resolves nothing.
2. **I-2:** State the classifier precedence in AC1 + Task 1 — `bare-id` before `gh-issue`, gh-issue
   tightened to `/^#\d+$/` | URL (per Q1: plain number = task id).

### Consider (Optional) — 3

1. Note that `completed → terminal` is an intentional refinement of the skill's "unexpected" bucket.
2. Add `currentStage:'resolve-task'` to AC4's success-write list for exactness.
3. Optionally bump `estimated_effort_hours` to 8–10.

---

## Implementation Readiness Assessment

**Score:** 8.5/10

**Scoring Breakdown:**

- Template Compliance: 9/10
- Epic Alignment: 9/10
- Technical Accuracy: 9/10
- Completeness: 8/10
- Consistency: 9/10
- Quality & Clarity: 9/10

(Floor gate not triggered — Technical Accuracy and Completeness both ≥ 6.)

**Confidence Level for Successful Implementation:** High

**Recommendation:** ✅ **READY TO IMPLEMENT**

**Justification:** Zero critical issues, weighted score 8.5/10, all source references verified accurate.
The two important issues are localized to the `taskRef` classifier and have determinate fixes (now applied);
they do not block the architecture or the E2 escalation, which are sound.

---

## Next Steps

Story is ready for implementation once the two important resolver-classifier fixes are applied (see below).
Developer should:

1. Read Dev Notes + the plan thoroughly before starting (the E2 byte-equivalence levers are load-bearing).
2. Mirror `resolve-story.ts`'s **recursive** bare-form glob for the task bare-id/bare forms (I-1).
3. Order `classifyTaskRef`: `bare-id` before `gh-issue`; tighten gh-issue to `#N`/URL (I-2).
4. Keep `ensureBranches` untouched; verify the 8 `branch.spec.ts` cases + `develop-story-workflow.spec.ts`
   stay green (story-path byte-equivalence).

---

## Review Metadata

- **Reviewer:** review-story (interactive)
- **Review Date:** 2026-06-17
- **Review Depth:** Standard
- **Story File:** story.15.2.task-resolve-and-branch-strategy.md
- **Parent Epic:** epic.15.develop-task-pipeline
- **Architecture Docs Consulted:** `pipeline/state/work-item-extension.ts`, `pipeline/state/pipeline-state.ts`,
  `pipeline/descriptor/work-item-descriptor.ts`, `pipeline/tools/branch.ts`, `pipeline/steps/{create-branch,create-pr,resolve-story}.ts`,
  `pipeline/state/input-schema.ts`, `workflows/develop-story/steps/resolve-story-step.ts`,
  `pipelines/develop-task/{state.ts,state.spec.ts}`, `docs/tasks/task-registry.md`,
  `.claude/skills/develop-task/references/develop-pipeline-step-0-resolve-and-prepare.md`
