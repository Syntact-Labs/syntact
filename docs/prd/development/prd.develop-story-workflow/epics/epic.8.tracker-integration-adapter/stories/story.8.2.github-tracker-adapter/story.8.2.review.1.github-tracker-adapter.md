# Story Review Report: Story 8.2 — GitHub implementation (octokit REST + GraphQL Projects)

**Reviewed:** 2026-06-08
**Review Depth:** Standard
**Story Status:** Draft
**Overall Assessment:** GOOD (high quality; minor refinements recommended)

---

## Executive Summary

Story 8.2 is a well-structured, heavily-sourced provider-library story that builds cleanly on Story 8.1's `TrackerAdapter` interface. Nearly every technical claim was verified accurate against the codebase, the ACs map faithfully to the epic, and a detailed co-located plan file accompanies it. Three Important refinements would smooth implementation: a wording mismatch between AC1 and the actual `project.yml` read scope, a drift in the Task 2 `GitHubClient` surface from its own plan, and an underspecified "current Status" GraphQL read that AC3/AC4 depend on. No Critical issues.

**Critical Issues:** 0 🚨
**Important Issues:** 3 ⚠️
**Optional Improvements:** 4 💡

**User Clarifications:** 3 questions asked and answered
**Implementation Readiness:** 8.6/10
**Recommendation:** READY TO IMPLEMENT (apply the three Important refinements first for a frictionless dev pass)

> **Implementation Status**: ✅ All recommendations implemented — 2026-06-08

---

## User Decisions & Clarifications

### Unified Question Point: Consolidated Clarifications

**Q1: Output format**
- **User Decision:** Comprehensive report
- **Impact:** This report file generated and saved.

**Q2: AC1 mandates the board number be "read from the clone's `project.yml`", but the plan has 8.2 receive `projectBoardNumber` via `TrackerContext` (read by 8.5) and default to `nodes[0]`.**
- **User Decision:** Reword AC1 — 8.2 stays IO-light; the wiring (8.5) reads `project.yml` and supplies `projectBoardNumber` via `TrackerContext`; default to `nodes[0]` when absent.
- **Impact:** Important issue #1 resolves by editing AC1's wording (and the matching Dev Notes line), not by adding a filesystem read to 8.2. Keeps the factory IO-light.

**Q3: `signalStart` "move board AND/OR post comment" ambiguity.**
- **User Decision:** Board move + comment — `signalStart` moves Status to the in-progress column **and** upserts a marker-keyed start comment.
- **Impact:** Optional issue (signalStart ambiguity) is promoted to a definite, testable spec. Both paths are idempotent (set-same-option no-op + marker upsert).

---

## 1. Template Structure Compliance

**Status:** PASS

All required sections present: Status, Story (As a / I want / So that), Acceptance Criteria (numbered, with Integration Verification + Rollback), Tasks/Subtasks (checkbox + AC tags), Dev Notes (Previous Story Insights, Data Models, API/Interface Spec, File Locations, Testing, Manual Testing Steps, Rollback, Technical Constraints, Sequence diagram), Change Log (table), Dev Agent Record, QA Handoff, QA Report, Bug Reports.

- File naming: `story.8.2.github-tracker-adapter.md` ✓ (DOTS as separators, hyphens in slug)
- No unfilled placeholders in core sections (Dev Agent Record / QA fields are correctly template-empty pre-implementation).
- Tracker linkage: `github_issue: 77` present; body cross-reference `[#77]` and parent epic `[#44]` present and well-formed. **GitHub path** confirmed (no Jira frontmatter).

### Issues
None.

---

## 2. Epic Alignment

**Status:** ALIGNED (one wording tension — see Important #1)

The story transcribes epic 8 §"Story 8.2"'s single compound Given/When/Then into six discrete, testable ACs without changing meaning. Risk mitigations are correctly scoped:
- **R3-3** (priority not auto-set) constrains **Jira only** — GitHub `setPriority` is correctly in-scope here (epic explicitly distinguishes per-provider priority schemes).
- **R3-4** verify-then-retry-once → AC3. Correct.
- **R3-7** warn-not-skip + case-insensitive "Done" → AC2. Correct.
- ADR 0001 invariants 2 (not agent-callable) and 4 (idempotent on re-entry) faithfully reflected in AC4/AC6.

### Issues

#### Important
- **AC1 over-promises the `project.yml` read.** AC1 says methods are implemented "using … the project board number **read from the clone's `project.yml`**", but the plan (lines 231–236) defers the actual filesystem read to Story 8.5 and has 8.2 consume `ctx.projectBoardNumber`, defaulting to `nodes[0]`. The deliverable does not literally "read project.yml". **Per user decision (Q2): reword AC1** to reflect that the board number is *resolved from `project.yml` and supplied via `TrackerContext`* (the wiring owns the read).

### Recommendations
1. **Reword AC1** so the board-number source clause reads e.g.: "…and the **project board number supplied via `TrackerContext.projectBoardNumber`** (resolved from the clone's `project.yml` `github.project_board_number` by the 8.5 wiring; defaults to the issue's first board when absent)." — _Per user decision on Q2._

---

## 3. Technical Accuracy

**Status:** ACCURATE
**Hallucinations Detected:** 0 (one initially-flagged path is a false positive — see below)

All 14 verified claims hold against the codebase:
- `creds.ts` `resolveTrackerToken` returns null / never throws ✓; `tracker-adapter.ts` exports `TrackerAdapter` (8 methods + `readonly provider`), `TrackerContext`, `TrackerAdapterFactory`, `noTrackerAdapter`, `resolveTracker(factories?)` ✓; `resolve-tracker.ts` ✓; `state.ts` `repoOwner`/`repoName` ✓; `branch.ts` injected `GitRunner` ✓; `git-auth.ts` throws on missing token ✓; `branch-tool.ts` thin wrapper ✓; `creds.spec.ts`/`branch.spec.ts` patterns ✓; `withRetry` confirmed **absent** today ✓; `project.yml` `project_board_number: 2` ✓; `package.json` test script + octokit absent ✓; tsconfig strict/ES2022/bundler/noEmit ✓; ADR 0001 invariants 2 & 4 ✓.

#### Optional
- **`.claude/skills/create-story/references/set-github-project-priority.sh` is valid but non-canonical.** `.claude/skills` is a **symlink** to `.agents/skills`, so the cited path resolves — *not* a hallucination. However, the repo's canonical reference convention is `.agents/skills/...`. Consider switching the citations (story body line 83/147 area + plan line 292) to `.agents/skills/...` so they survive if the symlink is ever removed.
- **Minor line-label imprecision:** `creds.ts` "lines 4-9 (inject collaborator pattern)" — lines 4–9 are the relative-import-free comment block; the `ResolveTrackerSecretFn` type is at line 9. Cosmetic.

### Recommendations
1. (Optional) Normalize the helper-script path to `.agents/skills/...` across story + plan.

---

## 4. Completeness & Gaps

**Status:** GAPS FOUND (one substantive — Important #3)

AC→Task mapping is complete (every AC tagged on at least one task; IV1–IV4 each have a dedicated spec group). Dev Notes are unusually thorough; file locations are concrete; testing is fully specified (node:test, injected fake `GitHubClient`, no network). `estimated_effort_hours: 8` present and reasonable for the scope. Manual Testing Steps correctly framed as a build/test gate (library-only story).

### Issues

#### Important
- **Current-Status read is left as a TODO, yet AC3 + AC4 depend on it.** The plan's `readBoard` returns option metadata but punts the *current* value: `/* current: read via a 2nd field-value query */` (plan line 164) and "fold that into readBoard … Port the exact projection from `set-github-project-priority.sh` and extend it with the current-value selection" (line 198). Both the **set-same-option no-op (AC4)** and **post-condition verify (AC3)** are impossible without it. This is the hardest part of the story and the single piece left unspecified. **Recommend pinning the exact GraphQL projection** — e.g. selecting the item's `fieldValueByName(name: "Status") { ... on ProjectV2ItemFieldSingleSelectValue { name optionId } }` — so the no-op and verify have a defined source.

#### Optional
- **`issueRef` → numeric parsing assumption.** Tasks rely on `issueNumber(issueRef)` resolving a GitHub numeric issue number from Story 8.1's `issueRef`. Worth a one-line confirmation against 8.1's `issueRef`/`IssueRef` type so the parse helper's contract is pinned (and a non-numeric ref's warn+no-op behavior is intentional).

### Recommendations
1. **Add the current-value GraphQL projection** (the `fieldValueByName`/`fieldValues` selection) to the API/Interface Spec and to plan Task 4's `readBoard`, so AC3/AC4 have a concrete source. — _Closes Important #3._

---

## 5. Consistency & Conflicts

**Status:** CONFLICTS FOUND (one — Important #2)

Story body, ACs, tasks, sequence diagram, and the plan file are largely consistent. One drift between the story body and its own plan:

### Issues

#### Important
- **Task 2's `GitHubClient` surface drifts from the plan's interface.** Story Task 2 (line 75) enumerates `rest.issues.{createComment,updateComment,listComments,update,create}` — but:
  - **`rest.issues.create` is listed yet never used** (the adapter never *creates* an issue), and
  - **`rest.issues.get` is omitted**, though `closeIssue`'s read-before-write no-op (AC4) requires it (plan interface line 72 + usage line 141).
  The plan's interface is the correct shape (`get` present, no `issues.create`). `tsc` would catch the missing `get`, but the story body should match the plan to avoid a wrong starting point.

### Recommendations
1. **Fix the Task 2 client-surface list** to `rest.issues.{createComment,updateComment,listComments,update,get}` (drop `create`, add `get`). — _Closes Important #2._

---

## 6. Quality & Clarity

**Clarity Scores:**
- Story Statement: 9/10
- Acceptance Criteria: 9/10 (AC1 wording; otherwise precise & testable)
- Tasks/Subtasks: 9/10
- Dev Notes: 10/10 (exceptional — plan file, sequence diagram, explicit anti-patterns)
- Testing Guidance: 9/10 (one-per-IV coverage; current-value read is the gap)

**Overall Clarity:** 9/10

### Issues

#### Optional
- **`signalStart` "and/or" ambiguity.** Resolved by user decision (Q3): implement **board move + marker-keyed comment**. Update Task 5 to state the definite behavior rather than "and/or".

**Scope/complexity:** 7 tasks, ~8h, single concern (one provider lib) — appropriately sized. No split needed.

### Mermaid diagram (Step 6.5)
The `transitionStatus`/`moveBoard` sequence diagram is present, syntactically valid, and architecturally faithful (adapter owns verify+retry; every branch terminates in a non-throwing `return`). **Pass.**

### Wireframe (Step 6.6)
N/A — backend library, no UI surface.

---

## 7. Previous Story Context

**Status:** CONSISTENT

Builds directly and correctly on Story 8.1: implements (not redefines) the `TrackerAdapter` interface, plugs into the `TrackerAdapterFactory` seam without touching `resolve-tracker.ts`, consumes the upstream-resolved token via `TrackerContext`, and mirrors the injected-collaborator + relative-import-free + type-stripping discipline from `creds.ts`/`branch.ts`/`git-auth.ts`. The blocking-vs-non-blocking contrast (git-auth throws; tracker logs-and-returns) is correctly called out.

---

## 8. Summary of Recommendations

### Must Fix (Critical) — 0
None.

### Should Fix (Important) — 3
1. **Reword AC1** — board number is *supplied via `TrackerContext`* (resolved from `project.yml` by 8.5 wiring), default `nodes[0]`. _(Q2)_
2. **Fix Task 2 `GitHubClient` surface** — drop unused `rest.issues.create`, add `rest.issues.get` (needed by `closeIssue` no-op / AC4).
3. **Pin the current-Status GraphQL read** — add the `fieldValueByName`/`fieldValues` projection to `readBoard` so AC3 verify + AC4 set-same-option no-op have a concrete source.

### Consider (Optional) — 4
1. Normalize helper-script citations to `.agents/skills/...` (canonical; current `.claude/...` is a valid symlink).
2. Make `signalStart` definite: board move + marker-keyed start comment. _(Q3)_
3. Confirm `issueRef` → numeric parse against 8.1's ref type; document non-numeric warn+no-op.
4. Tidy the `creds.ts` "lines 4-9" line-label.

---

## Implementation Readiness Assessment

**Score:** 8.6/10

**Scoring Breakdown:**
- Template Compliance: 10/10
- Epic Alignment: 9/10
- Technical Accuracy: 9/10
- Completeness: 8/10
- Consistency: 8/10
- Quality & Clarity: 9/10
- Previous Story Continuity: 9/10

**Confidence Level for Successful Implementation:** High

**Recommendation:** ✅ **READY TO IMPLEMENT** — score ≥ 8 and zero Critical issues. The three Important items are refinements (none blocking: #2 is `tsc`-caught, #3 is flagged in the plan, #1 is a wording fix), and applying them first removes the only real friction a developer would hit.

**Justification:** A thorough, accurately-sourced story with an excellent plan file; the few gaps are localized and now have user-confirmed resolutions.

---

## Next Steps

Apply the three Important refinements (and the two user-decided items), then run `/develop` (or `/develop-story`) to begin implementation. Re-validation is optional given no Critical issues.

---

## Review Metadata

- **Reviewer:** Claude (review-story, interactive)
- **Review Date:** 2026-06-08
- **Review Depth:** Standard
- **Story File:** docs/prd/development/prd.develop-story-workflow/epics/epic.8.tracker-integration-adapter/stories/story.8.2.github-tracker-adapter/story.8.2.github-tracker-adapter.md
- **Parent Epic:** epic.8.tracker-integration-adapter.md
- **Architecture Docs Consulted:** adr.0001.pipeline-lifecycle-and-side-effect-ownership.md, coding-standards.md, source-tree.md; tracker/{tracker-adapter,resolve-tracker,creds}.ts, branch.ts, git-auth.ts, state.ts; project.yml; set-github-project-priority.sh
