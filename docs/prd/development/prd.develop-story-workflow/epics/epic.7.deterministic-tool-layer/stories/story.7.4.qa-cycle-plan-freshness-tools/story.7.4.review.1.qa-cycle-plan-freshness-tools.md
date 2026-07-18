# Story Review Report: Story 7.4 — QA-cycle counter + plan-freshness tools

**Reviewed:** 2026-06-07
**Review Depth:** Standard
**Story Status:** Draft
**Overall Assessment:** EXCELLENT

---

## Executive Summary

Story 7.4 is an exemplary, implementation-ready story: the parent epic's intent is faithfully implemented, every AC maps to a task, and the co-located plan file ships complete, correct, hermetic code. All material `[Source: …]` claims were verified against the live codebase. Findings are minor: one wrong source citation (the two-arg `execute` signature is sourced to a file that uses the single-arg form), one consistency gap with sibling tools (a missing `requestContext` guard in the wrappers), and one stale version reference. None block implementation.

**Critical Issues:** 0 🚨
**Important Issues:** 2 ⚠️
**Optional Improvements:** 2 💡

**User Clarifications:** 1 question asked and answered
**Implementation Readiness:** 9/10
**Recommendation:** READY TO IMPLEMENT

> **Implementation Status**: ✅ All recommendations implemented — 2026-06-07 (epic-side AC reconciliation noted as a separate, out-of-scope follow-up)

---

## User Decisions & Clarifications

### Unified Question Point: Consolidated Clarifications

**Q1: Epic 7.4 AC embeds a "single re-discovery retry + proceed-with-latest + warn" in the tool behaviour, but Story 7.4 (AC5) scopes that out to Epic 10 and keeps the tool a pure comparator. Which is authoritative?**

- **User Decision**: Keep the story's scoping — the tool stays a pure read-only comparator that reports `isStale` only; the single re-discovery retry + proceed-with-latest + warn lives in the Epic 10 develop-stage gate.
- **Impact**: No change required to Story 7.4 — AC5 and the "never loops, retries, or HALTs" subsection are correct as written. The **epic AC wording** is what should eventually be reconciled to match (epic-side edit, tracked separately — out of scope for this story).

---

## 1. Template Structure Compliance

**Status:** PASS

The story carries every section the project's actual convention requires at Draft stage, matching sibling story 7.3 exactly: Status, Story (As a / I want / So that), Acceptance Criteria (numbered, with Integration Verification + Rollback), Tasks/Subtasks (checkbox + AC mapping), Dev Notes (with Testing **and** Manual Testing Steps subsections), QA Handoff, QA Report, Bug Reports, Change Log (table).

- File naming `story.7.4.qa-cycle-plan-freshness-tools.md` follows the DOTS-as-separators convention. ✓
- Frontmatter complete: `epic`, `epic_number`, `story_number`, `priority`, `risk_level`, `estimated_effort_hours: 4`, `dependencies`, `github_issue: 66`. ✓
- No unfilled placeholders in core sections (the `[Date]/[Name]/[branch-name]` tokens are in the QA Handoff block, which is developer-populated at handoff — expected). ✓
- **Tracker linkage:** `github_issue: 66` present; GitHub issue **#66 verified OPEN** with matching title `[Story 7.4] QA-cycle counter + plan-freshness tools`; body cross-reference `[#66](…/issues/66)` and Parent Epic `[#43]` both present and consistent. ✓

### Recommendations
None. (Note: the project does not use a "Dev Agent Record" section name — sibling 7.3 uses `## QA Handoff` and adds `Definition of Done` / `File List` post-implementation. Absence of "Dev Agent Record" is convention, not a gap.)

---

## 2. Epic Alignment

**Status:** ALIGNED (one deliberate, user-confirmed scope narrowing)

The story implements the epic's Story 7.4 ("QA-cycle counter + plan-freshness tools") and correctly inherits the epic's "five independent parallel siblings, no forward dependencies" design — the only real dependency is Epic 6 provisioning (`story.6.2`), exactly as the epic's Stories Breakdown and Story Flow state.

### Issues

#### Important
- **Tool-vs-gate retry scope (RESOLVED by Q1):** the epic AC text embeds the R3-22 "single re-discovery retry + proceed-with-latest + warn" inside the tool's behaviour; the story scopes it out to Epic 10, keeping plan-freshness a pure comparator. The story justifies this with the type/architecture rationale and a citation to `prd.develop-story-workflow.review.3.skill-alignment-audit.md:320-326`. **User confirmed the story's scoping is authoritative.** Action item is epic-side reconciliation, not a story change.

### Recommendations
1. **No story change** — AC5 stands. _Per user decision on Q1._
2. (Epic-side, tracked separately) Reconcile the epic 7.4 AC wording so it attributes the retry/proceed-with-latest/warn to the Epic 10 consumer rather than the deterministic tool, removing the apparent conflict for future readers.

---

## 3. Technical Accuracy

**Status:** ISSUES FOUND (minor — underlying claims all verified true)
**Hallucinations Detected:** 0

Every substantive technical claim was checked against the live codebase and verified: `repoRoot(requestContext)` is the FR21 seam (`repo-root.ts:22-28`); `createTool` is imported from `@mastra/core/tools`; the local-`Error`-subclass pattern exists (`auth/git-auth.ts`); `node:test` + `.ts`-extension specs with `assert.throws` exist (`repo-root.spec.ts`); 7.3's `artifacts.ts` exports `verifyArtifacts`/`artifactRegex` (the deliberate non-import is well-reasoned); `state.ts` is a partial port with `workingDir` and no cycle/freshness fields; the test script is `node --experimental-strip-types --test "src/**/*.spec.ts"`; deps are `@mastra/*` + `zod` with no YAML parser; `@mastra/core` is `^1.38.0` in both `package.json` and the lockfile.

### Issues

#### Important
- **Wrong source for the two-arg `execute` signature.** The story (Dev Notes "@mastra/core@1.38.0 signature", line 87, and the API/Tool Specification) sources the claim that *"`execute` receives validated input as the first arg; the request context is on the second arg"* to `weather-tool.ts:15-18`. But `weather-tool.ts:18` is `execute: async ({ location }) => {` — the **single-arg** form; it does **not** demonstrate `{ requestContext }`. The pattern itself is correct, but the cited evidence doesn't support it.
  - **Fix:** cite an actual exemplar of the two-arg form: `story-status-tool.ts:22`, `branch-tool.ts:31`, or `commit-push-tool.ts:30` (e.g. `execute: async ({ storyFile }, { requestContext }) => {`). Keep `weather-tool.ts` only as the "canonical minimal `createTool` shape" reference.

#### Optional
- **Stale version premise.** Dev Note line 87 says *"Coding-standards still names the pinned version as 1.36.0 — verify … against the lockfile (1.38.0)."* `coding-standards.md:86` already pins `1.38.0` ("verify against the pinned `1.38.0`"). The conclusion (use 1.38.0) is right; the premise is outdated.
  - **Fix:** drop "still names … as 1.36.0" (or change to "coding-standards pins `1.38.0` — verify against the lockfile, not memory").

### Recommendations
1. Re-point the two-arg `execute` citation to a develop-story sibling tool. _(Important)_
2. Correct the stale 1.36.0 reference. _(Optional)_

---

## 4. Completeness & Gaps

**Status:** COMPLETE

Exemplary. Dev Notes are self-contained enough to implement without external reading: data models (CR6 pattern table), API/Tool spec (full zod schemas), Flow (assumptions + valid Mermaid flowchart), File Locations (all six files), Testing Requirements, Manual Testing Steps (scratch-fixture run with per-AC steps + edge cases), and a Rollback Plan. The co-located plan file provides complete, ready-to-paste implementations and specs.

- **AC↔task mapping:** every AC is covered — Task 1 (AC 1,2,6), Task 2 (AC 3,4,5,6), Task 3 (AC 1,3,6), Task 4 (AC 1-5 + IV1,IV2), Task 5 (AC 1-6 + IV3). No orphan ACs. ✓
- **Testing:** specific runner, file locations, injected-reader fixtures, and concrete assertions (multi-cycle, wrong-ext exclusion, partial-final-cycle max, empty all-zero, plan older/newer/equal/absent, missing-story throw). ✓
- **Effort estimate:** `estimated_effort_hours: 4` present and reasonable for 6 small files (2 cores + 2 specs + 2 tsc-only wrappers). ✓

### Recommendations
None.

---

## 5. Consistency & Conflicts

**Status:** CONFLICTS FOUND (one minor sibling-consistency gap)

### Issues

#### Important
- **Missing `requestContext` guard in the wrappers.** All three sibling wrappers begin `execute` with a defensive guard — e.g. `story-status-tool.ts:23-25`:
  ```ts
  if (!requestContext) {
    throw new Error('storyStatusTool: requestContext missing — cannot resolve the per-run clone (FR21)');
  }
  ```
  (likewise `branch-tool.ts:32-34`, `commit-push-tool.ts:31-33`). The plan's `qa-cycle-tool.ts` / `plan-freshness-tool.ts` `execute` bodies call `repoRoot(requestContext)` **directly with no guard**. The story explicitly promises to "mirror 7.1/7.2/7.3 exactly," so this is an inconsistency that should be closed (it also yields a clearer error than letting `repoRoot(undefined)` throw downstream).
  - **Fix:** add the same `if (!requestContext) throw new Error('<toolName>: requestContext missing — cannot resolve the per-run clone (FR21)')` guard to both wrapper `execute` bodies in the plan (and reflect it in the story's API/Tool Specification execute stubs).

#### Optional
- **`findPlanFile` multi-match tie-break.** The plan picks the lexicographically-last matching plan basename when several exist; AC3/Task 2 already say "document the edge case." Confirm a one-line code comment captures it (the plan's JSDoc does). No action required.

### Recommendations
1. Add the `requestContext` presence guard to both `*-tool.ts` wrappers for sibling parity. _(Important)_

---

## 6. Quality & Clarity

**Clarity Scores:**

- Story Statement: 10/10
- Acceptance Criteria: 10/10 (each is specific, measurable, testable — exact field values and edge cases enumerated)
- Tasks/Subtasks: 10/10 (actionable, sequenced, each sourced)
- Dev Notes: 9/10 (the one wrong source citation is the sole blemish)
- Testing Guidance: 10/10

**Overall Clarity:** 10/10

### Issues
None beyond the source-citation fix already captured in §3. ACs avoid vague terms; thresholds and behaviours are concrete (`cycleCount === 2`, `isStale === (planExists && planMtimeMs < storyMtimeMs)`, equal-mtime ⇒ fresh).

**Scope/Complexity:** 5 tasks, 6 small files, low risk, ~4h — correctly sized as a single story. No split needed.

---

## 7. Previous Story Context

**Status:** CONSISTENT

The story explicitly carries forward 7.1/7.2/7.3 decisions: bare-named relative-import-free cores + co-located `node:test` specs + tsc-only `createTool` wrappers; `repoRoot` as the single FR21 seam; injectable readers (here adding a `StatReader` for mtimes, mirroring story 6.6); local per-module error class; no new dependency. Implementation-status scan confirms 7.1/7.2/7.3 are all present and none of 7.4's six files exist yet (clean start, no stale partial work).

The single continuity blemish is the missing wrapper `requestContext` guard (§5), which the siblings all have.

---

## 8. Summary of Recommendations

### Must Fix (Critical) — 0
None.

### Should Fix (Important) — 2
1. ✅ **Re-pointed the two-arg `execute` source citation** (Dev Notes + API/Tool Specification) from `weather-tool.ts:15-18` (single-arg) to siblings that show `({ input }, { requestContext })` — `story-status-tool.ts:22-26` / `branch-tool.ts:31-35`.
2. ✅ **Added the `if (!requestContext) throw …` guard** to both `qa-cycle-tool.ts` and `plan-freshness-tool.ts` wrapper `execute` bodies (plan code + story API-spec stubs + Task 3 subtasks), mirroring 7.1/7.2/7.3.

### Consider (Optional) — 2
1. ✅ **Corrected the stale "1.36.0" premise** in Dev Notes — now reads "coding-standards already pins `1.38.0`."
2. ⏭️ **(Epic-side, out of scope)** Reconcile the epic 7.4 AC wording to attribute the R3-22 retry to the Epic 10 consumer, not the tool (per Q1) — tracked as a separate epic edit; not a Story 7.4 change.

---

## Implementation Readiness Assessment

**Score:** 9/10

**Scoring Breakdown:**

- Template Compliance: 10/10
- Epic Alignment: 8/10 (one deliberate, user-confirmed scope narrowing vs epic wording)
- Technical Accuracy: 8/10 (one wrong source citation, one stale version premise — underlying claims all verified true)
- Completeness: 10/10
- Consistency: 9/10 (missing wrapper `requestContext` guard)
- Quality & Clarity: 10/10
- Previous Story Continuity: 9/10

**Floor gate:** not triggered (Technical Accuracy 8 ≥ 6, Completeness 10 ≥ 6).

**Confidence Level for Successful Implementation:** High

**Recommendation:** ✅ **READY TO IMPLEMENT** — score ≥ 8 and zero critical issues.

**Justification:** The epic intent is faithfully implemented with a complete, verified plan; the three remaining findings are cosmetic (citation accuracy, a defensive guard, a stale version note) and do not block — they can be applied in minutes.

---

## Next Steps

Story is ready for implementation. Recommended order:

1. Apply the two Important fixes (citation re-point + wrapper guard) and the optional 1.36.0 correction.
2. Implement per the plan (cores → wrappers → specs), then run `npm test` + `tsc --noEmit` + `git status src/mastra/index.ts` (IV3).
3. Promote to `Ready for Development` and hand to `/develop`.

---

## Review Metadata

- **Reviewer:** review-story (interactive)
- **Review Date:** 2026-06-07
- **Review Depth:** Standard
- **Story File:** story.7.4.qa-cycle-plan-freshness-tools.md
- **Parent Epic:** epic.7.deterministic-tool-layer.md
- **Architecture Docs Consulted:** coding-standards.md, naming-conventions.md, tech-stack.md (via source-tree), package.json/package-lock.json
- **Code Verified:** repo-root.ts, weather-tool.ts, auth/git-auth.ts, repo-root.spec.ts, artifacts.ts, story-status-tool.ts, branch-tool.ts, commit-push-tool.ts, rematerialize-gate-step.ts, state.ts
