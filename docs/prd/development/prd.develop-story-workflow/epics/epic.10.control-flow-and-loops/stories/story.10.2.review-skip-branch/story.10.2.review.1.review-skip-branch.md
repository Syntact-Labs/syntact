# Story Review Report: Story 10.2 — Conditional review-skip via `.branch()`

**Reviewed:** 2026-06-10
**Review Depth:** Standard
**Story Status:** Draft
**Overall Assessment:** NEEDS IMPROVEMENT

---

## Executive Summary

This is a well-structured, richly-sourced story whose epic alignment, completeness, and clarity are excellent. However, two **verified technical inaccuracies** in its implementation guidance would, if copied literally, produce a non-functional feature: (1) the `.branch()` condition callback signature is wrong, and (2) the status-normalization logic cannot match the Title-Case status spellings real stories (including this one) actually use. Both must be fixed before implementation.

**Critical Issues:** 2 🚨
**Important Issues:** 3 ⚠️
**Optional Improvements:** 4 💡

**User Clarifications:** 3 questions asked and answered
**Implementation Readiness:** 5/10 *(capped by the floor gate — see Technical Accuracy)*
**Recommendation:** ⚠️ NEEDS REVISION

> **Implementation Status**: ✅ Critical + Important recommendations (C1, C2, I1, I2, I3) implemented in the story document — 2026-06-10. Optionals folded in (`currentStage` write, `skipReviewStep` passthrough, mermaid run-arm label). Re-validate before `/develop`.

---

## User Decisions & Clarifications

### Unified Question Point: Consolidated Clarifications

**Q1: How should status be canonicalized before comparison (since `readStoryStatus` returns the raw string and this story's own frontmatter is Title-Case `"Draft"`)?**
- **User Decision**: Normalize inside the shared `readStoryStatus` tool (`story-status.ts`), so every caller benefits.
- **Impact**: Adds a new sub-task to extend `story-status.ts` (+ its spec) with canonical status output. This has a **cross-story blast radius** — `resolveStoryStep` (Story 10.1) also reads status for its HALT gating, so the change must be additive (e.g. a new `canonicalStatus` field) to avoid breaking 10.1. See C2 recommendation.

**Q2: Should the step THROW (as written) or RETURN a blocking outcome (as siblings do) when `resolvedStoryFile` is unset?**
- **User Decision**: Return a blocking `ok`-discriminated-union outcome, matching `reviewStoryStep` / `createBranchStep`.
- **Impact**: `review-skip-check-step.ts` `outputSchema` changes from `{ reviewSkip: z.boolean() }` to the `ok`-union shape. See I2.

**Q3: Run-review predicate — `=== false` or `!== true`?**
- **User Decision**: `!== true` (defensive default).
- **Impact**: The run-review arm becomes the safe default; an unset/undefined `reviewSkip` runs review rather than dead-ending. Mutual exclusivity preserved (`=== true` xor `!== true`). See I3 / C1.

---

## 1. Template Structure Compliance

**Status:** PASS (minor)

### Issues

#### Optional
- No explicit `## Dev Agent Record` heading. The `## QA Handoff` block (Developer / Branch / PR / Summary of Changes) covers the equivalent fields, so this is cosmetic.
- QA Handoff contains expected `[Date]` / `[Name]` / `[branch-name]` placeholders — normal for a Draft story, not flagged.

**Verified good:** file name `story.10.2.review-skip-branch.md` (dots structural, hyphens in slug ✓); all core sections present; AC in Given/When/Then form; Tasks in checkbox form with AC refs; Change Log is a table.

**Tracker linkage (GitHub):** `github_issue: 104` in frontmatter ✓; body links `[#104](https://github.com/Gamaroff/syntact/issues/104)` and `[#46]` epic ✓; issue number and URL are consistent. No tracker gap.

---

## 2. Epic Alignment

**Status:** ALIGNED

The story's AC reproduces Epic 10's Story 10.2 statement and AC verbatim, including the load-bearing **mutual-exclusivity** constraint ("`.branch` runs every matching branch, so the conditions must not both match"). The three IVs match the epic. Dependencies on Stories 10.1, Epic 7, Epic 9, Epic 12 are documented. The FR5 skip-matrix in Dev Notes (lines 162–171) matches the PRD FR5 matrix completely, including the `…+no-report → run` and terminal-status-HALT rows. No deviations.

---

## 3. Technical Accuracy

**Status:** ISSUES FOUND
**Hallucinations Detected:** 0 (all referenced files/functions verified to exist) — but **2 verified incorrect API/logic claims**

All claimed existing artifacts were verified present with matching signatures: `developStoryStateSchema` (no `reviewSkip` yet ✓), `reviewStoryStep`, `readStoryStatus({ storyFileAbs, readFile })`, `verifyArtifacts({ storyDirAbs, epic, story, readDir }) → { review: { exists, … } }`, `reviewOutputSchema`, `repoRoot(requestContext)`, `develop-story-workflow.ts` (currently a linear `.then(reviewStoryStep)` spine, no branching). The four new files do not yet exist. The `.branch([[cond, step], …])` array-of-tuples shape is correct.

### Issues

#### Critical

- **C1 — `.branch()` condition callback signature is wrong throughout the story.**
  - **Location:** Task 6 code block (lines 105–111); Dev Notes "`.branch()` Operator" code block (lines 226–240).
  - **Claim:** `(state) => state.reviewSkip === true`.
  - **Verified reality** (`node_modules/@mastra/core/dist/workflows/step.d.ts:51–53`, `workflow.d.ts:224`): the condition is `ConditionFunction = (params: ConditionFunctionParams) => Promise<boolean>`, where `ConditionFunctionParams = Omit<ExecuteFunctionParams, 'setState' | 'suspend'>` and `state` is a **property** of that params object (alongside `inputData`, `getStepResult`, etc.).
  - **Consequence:** Copied literally, the parameter named `state` binds to the *whole params object*; `state.reviewSkip` is `undefined`; `undefined === true` and `undefined === false` are both false → **no branch runs → dead workflow** — precisely the failure mode the story warns about at line 352.
  - **Fix:** Destructure and treat as async:
    ```ts
    .branch([
      [async ({ state }) => state.reviewSkip === true, skipReviewStep],
      [async ({ state }) => state.reviewSkip !== true, reviewStoryStep], // !== true per Q3
    ])
    ```
  - **Note:** The story already instructs the dev to "verify the exact `.branch()` call signature" (line 244) — but the *array shape* is what it verifies; the *condition-param shape* is the part that is actually wrong. Update that note to point at `ConditionFunctionParams`.

- **C2 — Status normalization cannot match the documented/real status spellings.**
  - **Location:** Task 2 (lines 63–72); Dev Notes "Status Normalization" (lines 184–204); FR5 predicate (lines 173–178).
  - **Verified reality** (`src/mastra/tools/develop-story/story-status.ts:24–54`): `readStoryStatus` returns the **raw, dequoted** status string with **no case or format normalization**. The story's `normalizeStatus` only applies the FR2 synonym map and returns everything else unchanged, then compares against lowercase-kebab `'ready-for-development'` / `'in-progress'`.
  - **Consequence:** This story's own frontmatter is `status: "Draft"` (Title Case), directly contradicting the Dev Notes claim that "frontmatter (already lowercase-kebab)". A genuinely-promoted story with `status: Ready for Development` (frontmatter or `## Status` body) normalizes to `'Ready for Development'`, which never equals `'ready-for-development'` → **`reviewSkip` is always false → an already-reviewed story never skips → AC fails.** Even the Task 2 "(lowercased for comparison)" note is insufficient: `'ready for development'` (spaces) ≠ `'ready-for-development'` (hyphens).
  - **Fix (per Q1 — normalize in the shared tool):** Extend `readStoryStatus` to emit a canonical form — lowercase + collapse internal whitespace to single hyphens + apply the FR2 synonym map — **additively** (e.g. add a `canonicalStatus: string | null` field; do **not** mutate the existing `status` field, since `resolveStoryStep` in Story 10.1 also reads status and must not regress). `computeReviewSkip` then compares `canonicalStatus`. Add a sub-task to update `story-status.spec.ts` for the new field, and audit `resolveStoryStep` to confirm its HALT gating reads the canonical field where appropriate.

### Recommendations
1. Rewrite both `.branch()` snippets with the `({ state }) => …` destructured, async signature (C1).
2. Add a Task (and spec sub-task) to extend `readStoryStatus` with additive canonicalization; rewrite the Dev Notes "Status Normalization" section and remove the false "frontmatter already lowercase-kebab" claim (C2).
3. Update the line-244 note to verify the **condition-param shape** (`ConditionFunctionParams`), not just the array format.

---

## 4. Completeness & Gaps

**Status:** GAPS FOUND (minor)

### Issues

#### Important
- **I2 — Error-handling contract unreconciled with the sibling pattern.** Task 4 + Edge Cases (line 353) say `reviewSkipCheckStep` must **throw** on unset `resolvedStoryFile`, but `reviewStoryStep` (lines 30–32) and `createBranchStep` (lines 38–45) **return** `{ ok: false, blockingIssues: [...] }`. The specified `outputSchema: { reviewSkip: z.boolean() }` cannot express a blocking outcome.
  - **Fix (per Q2):** Change the step's `outputSchema` to the `ok`-discriminated union (`z.discriminatedUnion('ok', [...])`) used by the siblings; on unset input return `{ ok: false, blockingIssues: ['review-skip-check: resolvedStoryFile unset'] }`; on success return `{ ok: true, reviewSkip }`. Update Task 4's outputSchema bullet and the Edge Cases note accordingly. The `.branch()` predicates still read `state.reviewSkip` (written via `setState`), so the branch wiring is unaffected by the output-shape change.

#### Optional
- The skip-check writes only `reviewSkip` to state; siblings also write `currentStage`. Add `currentStage: 'review-skip-check'` to the `setState` call for observability parity.
- Manual Testing Steps are present and strong (Studio navigation path, per-IV verification, edge cases, regression check) — no gap.

---

## 5. Consistency & Conflicts

**Status:** CONFLICTS FOUND

### Issues

#### Important
- **I1 — `reviewSkipCheckStep` inputSchema diverges from the established step pattern and Mastra's data-flow semantics.** Task 4 (line 88) specifies `inputSchema: { resolvedStoryFile, epicId, storyId } — read from state`. But verified siblings (`review-story-step.ts:26`, `create-branch-step.ts:31`) use `inputSchema: z.object({}).passthrough()` and read these via the **`state`** param (`state.resolvedStoryFile`), not `inputData`. In Mastra, `inputData` is the **previous step's output** — and the preceding `createBranchStep` outputs `{ ok, storyBranch }`, so an inputSchema demanding `resolvedStoryFile/epicId/storyId` would not be satisfied by the chain.
  - **Fix:** Use `inputSchema: z.object({}).passthrough()` and read `resolvedStoryFile` / `epicId` / `storyId` from `state`. Update Task 4.

#### Important
- **I3 — Run-review predicate `=== false` is fragile.** Tied to C1 and the line-352 dead-workflow risk. Per Q3, use `!== true` for the run-review arm so any non-`true` value (including `undefined`) still runs review while preserving mutual exclusivity. The Dev Notes "Mutual Exclusivity" section (lines 233–242) should be updated: mutual exclusivity now rests on `=== true` xor `!== true` (a total partition), which is *stronger* than the boolean-complement argument currently given.

#### Optional
- Internal inconsistency inside Task 2 / Status Normalization: the bullet says values are "lowercased for comparison" but the shown `normalizeStatus` body neither lowercases nor kebab-cases. Resolved by the C2 fix.
- `skipReviewStep` is specified with `inputSchema: z.object({})` (Task 5) while siblings use `z.object({}).passthrough()`. Use `.passthrough()` for consistency.

---

## 6. Quality & Clarity

**Clarity Scores:**
- Story Statement: 10/10
- Acceptance Criteria: 9/10
- Tasks/Subtasks: 8/10 (excellent granularity; the two Critical code-block errors dock points)
- Dev Notes: 8/10 (thorough and sourced; the normalization section is the weak spot)
- Testing Guidance: 9/10

**Overall Clarity:** 9/10

### Issues
#### Optional
- **Mermaid flow diagram** (lines 312–328): logically accurate and correctly typed (`flowchart TD`) for branching control flow. Minor: node labels use `\n` for line breaks, which several Mermaid renderers (incl. Studio) render literally rather than as a newline — prefer `<br/>` or a real newline inside the quoted label. The edge labels (`state.reviewSkip === true/false`) are conceptual and fine in a diagram, but note the run arm becomes `!== true` per Q3.

**Scope:** 7 tasks / 4 new files / ~8h — appropriately sized. No split recommended. No UI → no wireframe needed (headless workflow; renders in Studio).

---

## 7. Previous Story Context (Story 10.1)

**Status:** CONSISTENT

The story correctly inherits 10.1's patterns: additive `state.ts` extension, the helper/step split for strip-types testability (`review-skip-check.ts` pure vs `review-skip-check-step.ts` importing `@mastra/core`), named-exports-only, kebab-case files. It correctly relies on `resolvedStoryFile` / `epicId` / `storyId` being state fields written by 10.1's `resolveStoryStep`, and on terminal statuses HALTing in `resolveStoryStep` before this check. The one continuity caveat is the Q1 decision: extending `readStoryStatus` now touches a tool 10.1's `resolveStoryStep` also consumes — keep it additive.

---

## 8. Summary of Recommendations

### Must Fix (Critical) — 2
1. **C1**: Rewrite both `.branch()` snippets with the correct async destructured signature `async ({ state }) => …` (params object, not bare `state`); update the line-244 verification note to target `ConditionFunctionParams`.
2. **C2**: Per Q1, add a task to extend `readStoryStatus` with additive canonical-status output (lowercase + space→hyphen + FR2 synonyms); compare against it in `computeReviewSkip`; fix the false "frontmatter already lowercase-kebab" claim; add a `story-status.spec.ts` sub-task and a 10.1-resolve audit note.

### Should Fix (Important) — 3
1. **I1**: `reviewSkipCheckStep` → `inputSchema: z.object({}).passthrough()`, read inputs from `state` (not a typed inputSchema). Update Task 4.
2. **I2**: Per Q2, change the step `outputSchema` to the `ok`-discriminated union and return a blocking outcome (not throw) on unset `resolvedStoryFile`. Update Task 4 + Edge Cases.
3. **I3**: Per Q3, run-review arm uses `!== true`; update the Mutual-Exclusivity Dev Note to the `=== true` xor `!== true` partition argument.

### Consider (Optional) — 4
1. Write `currentStage: 'review-skip-check'` in the step's `setState`.
2. `skipReviewStep` inputSchema → `z.object({}).passthrough()`.
3. Mermaid: replace `\n` with `<br/>` in node labels; relabel the run-review edge `!== true`.
4. Add an explicit `## Dev Agent Record` heading (or note QA Handoff serves that role).

---

## Implementation Readiness Assessment

**Score:** 5/10 *(floor gate triggered — overall score capped because Technical Accuracy < 6 due to two verified Critical blockers)*

**Scoring Breakdown:**
- Template Compliance: 9/10
- Epic Alignment: 10/10
- Technical Accuracy: 4/10 ← floor-gate trigger
- Completeness: 8/10
- Consistency: 6/10
- Quality & Clarity: 9/10
- Previous Story Continuity: 9/10

**Confidence Level for Successful Implementation:** Medium

**Recommendation:** ⚠️ **NEEDS REVISION**

**Justification:** The story is structurally excellent and epic-aligned, but the two Critical issues are in the load-bearing implementation guidance (the branch predicate and the status normalization) and would each independently break the feature if copied as written. They are *surgical* fixes, not a rewrite — once C1/C2/I1–I3 are applied, this story is implementation-ready.

---

## Next Steps

Address before implementation:
1. Apply C1 and C2 (Critical) — branch signature + status canonicalization.
2. Apply I1, I2, I3 (Important) — inputSchema/state-read, ok-union error contract, `!== true` predicate.
3. Re-run `/review-story --validate` to confirm GO, then `/develop`.

---

## Review Metadata

- **Reviewer:** review-story (interactive)
- **Review Date:** 2026-06-10
- **Review Depth:** Standard
- **Story File:** docs/prd/development/prd.develop-story-workflow/epics/epic.10.control-flow-and-loops/stories/story.10.2.review-skip-branch/story.10.2.review-skip-branch.md
- **Parent Epic:** docs/prd/development/prd.develop-story-workflow/epics/epic.10.control-flow-and-loops/epic.10.control-flow-and-loops.md
- **Architecture Docs Consulted:** @mastra/core 1.38.0 type defs (workflow.d.ts, step.d.ts); story-status.ts; artifacts.ts; review-story-step.ts; create-branch-step.ts; state.ts; develop-story-workflow.ts; PRD FR2/FR5/FR21/CR6; Epic 10
