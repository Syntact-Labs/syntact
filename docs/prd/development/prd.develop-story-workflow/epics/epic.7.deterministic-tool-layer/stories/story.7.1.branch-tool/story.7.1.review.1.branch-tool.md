# Story Review Report: Story 7.1 — Branch tool (guarded epic-branch ensure + story-branch create)

**Reviewed:** 2026-06-07
**Review Depth:** Standard (thorough on technical accuracy)
**Story Status:** Draft → Ready for Development (promoted this review)
**Overall Assessment:** EXCELLENT
> **Implementation Status**: ✅ Optional recommendations implemented — 2026-06-07

---

## Executive Summary

Story 7.1 is a model deterministic-tool spec: every `[Source: file:line]` claim was verified against the live codebase and all but two trivial sourcing nits hold exactly. ACs map 1:1 to the parent epic, the tool is correctly scoped as importable-only (no `index.ts` wiring), and the co-located plan file provides production-ready reference code that respects the type-stripping test constraint. No critical or important issues found.

**Critical Issues:** 0 🚨
**Important Issues:** 0 ⚠️
**Optional Improvements:** 4 💡 (2 applied, 2 noted)

**User Clarifications:** 2 questions (output format + apply fixes)
**Implementation Readiness:** 9.2/10
**Recommendation:** ✅ READY TO IMPLEMENT

---

## User Decisions & Clarifications

### Unified Question Point: Consolidated Clarifications

**Q1: Output format?**
- **User Decision**: Comprehensive report
- **Impact**: This file generated.

**Q2: Apply the optional polish fixes?**
- **User Decision**: Apply optional fixes
- **Impact**: Task 1 GitRunner-shape attribution corrected; CR5 / section-anchor sourcing tightened (see §3).

---

## 1. Template Structure Compliance

**Status:** PASS

- All required sections present: Status, Story, Acceptance Criteria, Tasks/Subtasks, Dev Notes (with Testing, Manual Testing Steps, Rollback Plan, Technical Constraints), Change Log, QA Handoff, QA Report, Bug Reports.
- File naming correct: `story.7.1.branch-tool.md` (DOTS as structural separators, hyphens within the name slug).
- Frontmatter complete: `epic`, `epic_number`, `story_number`, `priority`, `risk_level`, `estimated_effort_hours: 4`, `github_issue: 63`, `dependencies`. No unfilled placeholders in core sections.
- GitHub linkage verified: `github_issue: 63`, body table links `[#63]` and parent epic `[#43]`, consistent with frontmatter.

#### Optional
- 💡 No dedicated `Dev Agent Record` heading — developer notes are folded into `QA Handoff`. Consistent with this repo's story pattern; non-blocking.

---

## 2. Epic Alignment

**Status:** ALIGNED (exact)

Verified against `epic.7.deterministic-tool-layer.md`:
- Story 7.1 entry (epic line 106) and expanded ACs (lines 112–134) match the story's ACs verbatim in intent: epic branch from `baseBranch` (not hard-coded `develop`), story branch from the epic branch, story branches never based on `develop`.
- FR21 re-rooting seam (`repoRoot(requestContext)`), FR22 per-`runId` isolation, "purely additive / wiring deferred to Epic 10", and "no new dependency — git as child process" all confirmed in the epic and faithfully reflected in the story.
- Dependency: story frontmatter declares `story.6.2.phase-minus-1-provisioning`. The epic shows all 7.x stories depend on Epic 6 provisioning; 6.2 (Phase -1 clone) is the precise predecessor that supplies the per-run clone this tool operates on. Accurate and appropriately specific.

No deviations.

---

## 3. Technical Accuracy

**Status:** ACCURATE
**Hallucinations Detected:** 0

Every source reference was opened and checked:

| Claim | Result |
|---|---|
| `repo-root.ts:18-28` — `repoRoot(requestContext)` single FR21 seam | ✅ Exact |
| `auth/git-auth.ts:4-7` — relative-import-free / injected deps comment | ✅ Exact |
| `weather-tool.ts:4-21` — `createTool` minimal shape, `(inputData, context)` | ✅ Exact |
| `rematerialize-gate-step.ts:14-18` — `git = (args, cwd) => {stdout,stderr}` | ✅ Exact |
| `state.ts:11` — `baseBranch: z.string().default('develop')` | ✅ Exact |
| `state.ts:24-31` — `storyBranch` field + describe text | ✅ Exact (accurate paraphrase) |
| `re-materialize.spec.ts:40-55` — real temp git repo fixture | ✅ Exact |
| `repo-root.spec.ts:3` — `.ts` import extension convention | ✅ Exact |
| `@mastra/core` = 1.38.0 | ✅ Confirmed (`package.json` `^1.38.0`, installed 1.38.0) |
| `npm test` = `node --experimental-strip-types --test "src/**/*.spec.ts"` | ✅ Confirmed |
| `branch.ts` is a new file (not already implemented) | ✅ Confirmed absent |

#### Optional (applied this review)
- 💡 **[APPLIED]** Task 1 said the injectable `GitRunner` mirrors *`provision.ts`'s* pattern as `(args, cwd) => Promise<{stdout,stderr}>`. `provision.ts`'s actual `GitRunner` is `(args) => Promise<void>` (no `cwd`, void return). The `cwd`-aware `{stdout,stderr}` shape comes from `rematerialize-gate-step.ts`. Reworded to attribute the *pattern* to provision.ts and the *shape* to rematerialize-gate-step. (Dev Notes already attributed both correctly.)
- 💡 **[APPLIED]** "CR5" is referenced as `git-strategy.md (CR5)`, but git-strategy.md does not define a "CR5" symbol — CR5 is **Epic 7's** constraint id; the rules live in git-strategy §1B. Clarified in the Dev Notes "Git command sequence" header and corrected the section anchors to the real GitHub slugs (`#phase-1b-…`, `#4-quick-reference-table`). AC text left untouched (it mirrors the epic's own "git-strategy.md / CR5" phrasing — editing it would create epic-alignment drift).

---

## 4. Completeness & Gaps

**Status:** COMPLETE

- AC → task mapping: every task carries `(AC: …)` tags; all 5 ACs and IV1/IV2/IV3 are covered.
- File locations concrete: `branch.ts`, `branch.spec.ts`, `branch-tool.ts` under `src/mastra/tools/develop-story/`.
- Testing: explicit runner, co-location rule, type-stripping constraint, real-fixture strategy, AC4 parentage assertion (`merge-base --is-ancestor`).
- Manual Testing Steps present with a runnable scratch-fixture sequence mapped to each AC/IV — appropriate for a headless tool.
- Error handling (`BranchToolError`), Rollback Plan, Technical Constraints, and `estimated_effort_hours: 4` all present.

No gaps.

---

## 5. Consistency & Conflicts

**Status:** CONSISTENT

- Story Dev Notes, the embedded `createTool` snippet, the Mermaid flow, and the plan file's reference implementation agree on the command sequence and the `created*` output flags.
- The plan's redundant second `branchExists(epicBranch)` check after creation is intentional and documented as the structural AC4 guard — not a contradiction.
- Plan-file signature note (`execute(inputData, context)`, `requestContext` optional → guard) matches `@mastra/core@1.38.0` and `weather-tool.ts`.

---

## 6. Quality & Clarity

**Clarity Scores:**
- Story Statement: 10/10
- Acceptance Criteria: 9/10 (measurable; AC4 structurally testable via merge-base)
- Tasks/Subtasks: 10/10
- Dev Notes: 10/10
- Testing Guidance: 10/10

**Overall Clarity:** 9.7/10

Scope: 5 tasks, ~4h, single concern (branching). Not oversized — no split recommended. Mermaid flowchart present and correct (existence-guarded mutations, epic-rooted story start-point); no additional diagram needed.

---

## 7. Previous Story Context

**Status:** N/A (first story of Epic 7)

Correctly reuses Epic 6 scaffolds (`repo-root.ts`, `provision.ts`, `git-auth.ts`, `re-materialize.spec.ts`) rather than re-implementing them. Continuity with the established injectable-runner / relative-import-free / `repoRoot`-seam patterns is explicit and accurate.

---

## 8. Summary of Recommendations

### Must Fix (Critical) — 0
_None._

### Should Fix (Important) — 0
_None._

### Consider (Optional) — 4
1. ✅ **[APPLIED]** Correct Task 1 `GitRunner`-shape attribution (provision.ts pattern vs rematerialize-gate-step shape).
2. ✅ **[APPLIED]** Clarify CR5 as Epic 7's constraint id and fix git-strategy section anchors.
3. 💡 _(noted, not applied)_ Optionally add a `Dev Agent Record` heading for symmetry with the template's full section list; current `QA Handoff` covers the need.
4. 💡 _(noted, not applied)_ AC1's "per `git-strategy.md` / CR5" phrasing is inherited from the epic; if the epic is ever updated to relabel CR5, mirror it here.

---

## Implementation Readiness Assessment

**Score:** 9.2/10

**Scoring Breakdown:**
- Template Compliance: 9/10
- Epic Alignment: 10/10
- Technical Accuracy: 9/10
- Completeness: 10/10
- Consistency: 10/10
- Quality & Clarity: 10/10
- Previous Story Continuity: N/A

**Confidence Level for Successful Implementation:** High

**Recommendation:** ✅ READY TO IMPLEMENT

**Justification:** Zero critical/important issues; all technical claims verified against the live codebase; the plan file ships near-final reference code that honours the type-stripping and FR21 constraints.

---

## Next Steps

Story is ready for implementation. Developer should:
1. Read Dev Notes + the plan file before starting (the plan's code is the intended shape).
2. Keep `branch.ts` relative-import-free so `branch.spec.ts` runs under `--experimental-strip-types`.
3. Prove AC4 with `git merge-base --is-ancestor <epic> <story>` in the fixture test.
4. Run `npm test`, `tsc --noEmit`, and confirm `git status src/mastra/index.ts` shows no change (IV3).

Run `/develop` (or `/develop-story`) to begin.

---

## Review Metadata

- **Reviewer:** Review-Story (interactive)
- **Review Date:** 2026-06-07
- **Review Depth:** Standard
- **Story File:** docs/prd/development/prd.develop-story-workflow/epics/epic.7.deterministic-tool-layer/stories/story.7.1.branch-tool/story.7.1.branch-tool.md
- **Parent Epic:** epic.7.deterministic-tool-layer.md (#43)
- **Architecture/Source Docs Consulted:** repo-root.ts, provision.ts, rematerialize-gate-step.ts, git-auth.ts, weather-tool.ts, state.ts, re-materialize.spec.ts, repo-root.spec.ts, docs/development/git-strategy.md, package.json
