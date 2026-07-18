# Story Review Report: Story 10.3 — Bounded develop loop (`.dountil`, MAX_ITER=5) + stall detection

**Reviewed:** 2026-06-10
**Review Depth:** Standard
**Story Status:** Draft
**Overall Assessment:** GOOD (structurally excellent; two surgical must-fixes block compilation/runtime)

---

## Executive Summary

Story 10.3 is a high-quality, exceptionally well-traced spec: its ACs match the epic near-verbatim, almost every codebase claim in the Foundational Facts table verifies against the actual source, and the agent-invocation/state-extension patterns are accurate. However, the story's **central exit predicate imports a symbol (`normalizeStatus`) that does not exist anywhere in `src/`**, and the FR7 three-strikes path has **no source for the raw test output** that `testTriageAgent` requires. Both are small, well-scoped fixes — but both block a faithful implementation, so the readiness score is floored.

**Critical Issues:** 2 🚨
**Important Issues:** 3 ⚠️
**Optional Improvements:** 4 💡

**User Clarifications:** 3 questions asked and answered
**Implementation Readiness:** 5/10 (floor-gated — see Scoring)
**Recommendation:** ⚠️ NEEDS REVISION → becomes **READY** once the two criticals + three importants are applied (see §Next Steps)

> **Implementation Status**: ✅ All critical + important recommendations implemented — 2026-06-10 (story + plan edited; criticals resolved → post-fix readiness READY).

---

## User Decisions & Clarifications

### Unified Question Point: Consolidated Clarifications

**Q1: Output format**
- **User Decision:** Comprehensive report (this file)
- **Impact:** Full findings documented; report co-located with the story.

**Q2: How to fix the missing `normalizeStatus`?**
- **User Decision:** Export a pure `normalizeStatus(raw)` from `story-status.ts` (reusing the existing `canonicalize` logic) and import it into `develop-loop-check.ts` from there.
- **Impact:** Single source of truth for canonicalization; strip-types-safe (no `@mastra/core`). Tasks 2, 5, Dev Notes, and the dependency note are corrected to point at `story-status.ts`, not `review-skip-check.ts`.

**Q3: Where does the raw test output for `testTriageAgent` come from?**
- **User Decision:** Run tests in-step via the sandbox `runTestsTool`, capture `rawOutput`, and feed it to the triage agent.
- **Impact:** `runTestsTool` (already wired into `developAgent`, NFR9-compliant via `runRepoCommand`) is added to the Foundational Facts table and Task 4 step 4. The plan's `filesModified.join()` placeholder is replaced.

---

## 1. Template Structure Compliance

**Status:** PASS (minor)

### Issues

#### Critical
- None.

#### Important
- None.

#### Optional
- **No explicit `## Dev Agent Record` section.** The template lists Dev Agent Record as a section; the story folds dev-completion fields into `## QA Handoff` instead. Acceptable for a Draft, but a `## Dev Agent Record` heading (even empty) would match the template exactly.

### Notes
- All core sections present: Status, Story, Acceptance Criteria, Tasks/Subtasks, Dev Notes (+ Testing + Manual Testing Steps), Change Log, QA Handoff, QA Report, Bug Reports.
- Filename convention correct: `story.10.3.bounded-develop-loop.md` (dots structural, hyphens within name).
- Tracker linkage present and consistent: `github_issue: 105`, body link `[#105]`, parent epic `[#46]`. No drift.
- Placeholder tokens (`[Date]`, `[Name]`, `[branch-name]`) appear only in the QA Handoff section, which is filled at dev/QA time — not a gap.

---

## 2. Epic Alignment

**Status:** ALIGNED

### Issues
- None material.

#### Optional
- The epic's story table lists 10.3 as "❌ Not Started" while the story frontmatter is `Draft`. Cosmetic; the epic table is the lagging copy.

### Notes
- ACs map verbatim to `epic.10 §Story 10.3`: exit on `Ready for Review`/`accepted`, HALT at iteration 5 (NFR1), stall = checkbox-count OR `lastCommitHash` change, FR7 three-strikes, first-iteration context injection.
- `MAX_ITER=5` enforced in step+exit-condition code (epic: "Loop caps live in step + exit-condition code; there is no `.dountil maxIterations`") — story honors this precisely.
- IV1/IV2/IV3 mirror the epic's Integration Verification for 10.3.

---

## 3. Technical Accuracy

**Status:** ISSUES FOUND
**Hallucinations Detected:** 1 (compile-blocking)

### Issues

#### Critical (Hallucination)

- **`normalizeStatus` does not exist.** Task 2, Task 5, the dependencies block, and the plan all instruct `import { normalizeStatus } from './review-skip-check'`. A full `grep -rn "normalizeStatus" src/` returns **zero matches**.
  - **Location:** AC/Tasks (Task 2 bullets 2 & 4), Dev Notes §"Previous Story Insights (10.2)", frontmatter `dependencies[0]`, plan Task 2.
  - **Evidence:** `review-skip-check.ts` exports only `computeReviewSkip` (+ `ReviewSkipCheckOpts`). Canonicalization lives as a **private** `canonicalize(raw)` inside `src/mastra/tools/develop-story/story-status.ts` (not exported); the only public surface is `readStoryStatus()` returning `canonicalStatus`. Story 10.2's `dependencies` claim that it "provides the `normalizeStatus` helper (review-skip-check.ts)" is false.
  - **Good news:** `canonicalize` returns kebab-case (`synonymMapped.toLowerCase().replace(/\s+/g, '-')`), so the predicate's comparison values `'ready-for-review'` / `'accepted'` and spec Scenario C (`'Ready for Review'` → exit) are **correct** — only the *source* is wrong.
  - **Recommendation (per Q2 decision):** Add `export function normalizeStatus(raw: string | null): string | null` to `story-status.ts` wrapping the existing `canonicalize` logic (or `export` `canonicalize` under that name). Import it into `develop-loop-check.ts` from `../../../tools/develop-story/story-status.ts`. Update Task 2, Task 5 imports, Dev Notes, and the dependency note accordingly.

#### Important

- **The test-running seam (`runTestsTool`) is omitted entirely.** FR7 triage requires the raw stdout/stderr, but `developOutputSchema` exposes only `testStatus: 'pass'|'fail'|'none'` + `coverage` + `filesModified` — **no raw output**. The plan acknowledges this with the placeholder `developOut.filesModified.join('\n')`, which is not test output.
  - **Evidence:** `testTriageAgent` instructions: *"The user prompt supplies the test runner output (stdout/stderr)… injected by the calling step."* `runTestsTool` (`run-tests-tool.ts`) exists, is already in `developAgent`'s toolset, routes through the sandbox (`runRepoCommand`), and its `outputSchema` includes `rawOutput: z.string()` ("Concatenated stdout + stderr").
  - **Recommendation (per Q3 decision):** Add `runTestsTool` (`src/mastra/tools/develop-story/run-tests-tool.ts`) to the Foundational Facts table, and in Task 4 step 4, after `developOut.testStatus === 'fail'`, call `runTestsTool.execute({...}, { requestContext })` to obtain `rawOutput`, then pass `rawOutput` to `testTriageAgent.generate(...)`. NFR9-compliant (the tool, not the step, executes repo code).

#### Optional
- Plan §Task 4 imports `execSync` for `git log` via a dynamic `await import('node:child_process')` *inside* an IIFE *inside* a non-async closure — it won't compile as written. Prefer a top-level `import { execSync } from 'node:child_process'` (the story's Task 4 "Git log" bullet already authorizes direct read-only git use). Mechanical; flagged so the implementer doesn't copy the plan snippet verbatim.

### Notes — verified accurate (anti-hallucination pass)
All of the following story claims verified against source: `developStoryStateSchema` exists with `terminalReason` enum already including `'halt'`; the 6 new fields are genuinely absent (correctly "to add"); `develop-story-workflow.ts` contains the 10.2 `.branch()` → `.then(developStep)`; `develop-step.ts` id `develop`; `develop-output.ts` shape (`blocker.halted`, `testStatus` enum, `storyStatusWritten`, `filesModified`); `loopAuditOutputSchema` (`status`/`completed`/`total`/`lastCommitHash`); `testTriageOutputSchema.next_file`; `surfaceMapOutputSchema`; `comparePlanFreshness` / `resolveAlwaysLoad({cloneRoot})` / `readStoryStatus` / `repoRoot` signatures; and the `structuredOutput: { schema, jsonPromptInjection: true }` → `result.object` invocation pattern. This is a strong, well-sourced spec apart from the two issues above.

---

## 4. Completeness & Gaps

**Status:** GAPS FOUND (both resolved via Q2/Q3)

### Issues

#### Critical
- None beyond the §3 sourcing/seam fixes.

#### Important
- **`develop-loop-check.ts` import source unspecified-but-wrong.** Task 2 says "Import only `./review-skip-check`". With the Q2 decision, this must read: import `normalizeStatus` from `../../../tools/develop-story/story-status.ts` (`.ts` extension required — see §5).
- **Initial-audit `lastCommitHash` sourcing is under-specified.** Dev Notes §R3-12 says the deterministic fallback should "Set `lastCommitHash` from git log directly," but the plan's fallback comment leaves it `null`. Specify: parse the first SHA from the `git log --oneline -15` output already read in step 5.

#### Optional
- The first-iteration "stall detection skipped" reasoning (Dev Notes §R3-13) is stated as `completed > -1` always-true; harmless, but the step should also guard `iterNum > 1` explicitly before the stall comparison (the plan does this — keep it).

### Notes
- AC→Task mapping is complete (every AC clause is covered by Task 1–6; tasks carry `(AC: …)` tags).
- File locations concrete; testing strategy explicit (strip-types-safe pure helper gets a 7-scenario spec; step wrappers are `tsc --noEmit` only).
- Manual Testing Steps present and strong (prerequisites, navigation, per-IV verification, edge cases) — appropriate even though this is backend (Studio-driven).
- Rollback plan and compatibility constraints present and accurate.
- `estimated_effort_hours: 16` is consistent with 6 tasks / high risk / new control-flow construct — no rubric divergence flag.

---

## 5. Consistency & Conflicts

**Status:** CONFLICTS FOUND

### Issues

#### Important

- **`.ts` import-extension guidance contradicts the strip-types runtime constraint.** Dev Notes §"File Locations and Naming" says *"No file extensions on relative imports (moduleResolution: bundler)."* But `develop-loop-check.ts` is **runtime-loaded by `develop-loop-check.spec.ts` under `node --experimental-strip-types`**, whose ESM resolver does **not** add extensions. Story 10.2 already hit and documented this exact trap — see the prominent NOTE atop `review-skip-check.ts`: *"`.ts` extensions are REQUIRED here (not the usual extensionless style)… the native ESM resolver does not add extensions."*
  - **Recommendation:** For `develop-loop-check.ts` **and** `develop-loop-check.spec.ts`, relative imports MUST carry `.ts` (e.g. `from '../../../tools/develop-story/story-status.ts'`, `from './develop-loop-check.ts'`), matching `review-skip-check.{ts,spec.ts}`. Amend the Dev Notes naming bullet to scope "no extensions" to non-spec-loaded step files only.

- **Plan Step 6 status check uses `.toLowerCase().trim()` instead of `normalizeStatus` → false HALT on the success path.** `'Ready for Review'.toLowerCase().trim()` = `'ready for review'` (spaces), which is **not** in `['in-progress','ready-for-review','accepted']`, so a successful iteration would be wrongly HALTed (R3-1). The story's Task 4 step 6 correctly says "Normalize"; the **plan contradicts the story**.
  - **Recommendation:** Use the same `normalizeStatus` (hyphenating) in Step 6 as in the exit predicate. Fix the plan snippet.

#### Optional
- **`workingDir` source ambiguity.** Story Task 4 inputSchema reads `workingDir` from state and uses it as `git log` cwd; the plan and `develop-step.ts` use `repoRoot(requestContext)` (the FR21 seam). Pick one — Dev Notes' own FR21 contract says *"always use `repoRoot(requestContext)`, never `process.cwd()`"* — so prefer `repoRoot(requestContext)` and drop `workingDir` from the loop body's cwd usage (keep it in state if other steps rely on it).
- **`developHalted` return value.** The plan's `return { … developHalted: /* read from state */ false }` hardcodes `false`. Since `.dountil` evaluates the exit predicate against **state** (written via `setState`), this is likely harmless, but the returned `developHalted` should mirror the state write to avoid confusing downstream consumers of the step's return.

---

## 6. Quality & Clarity

**Clarity Scores:**
- Story Statement: 9/10
- Acceptance Criteria: 9/10 (Given/When/Then, measurable, IV-backed)
- Tasks/Subtasks: 9/10 (concrete files, exact field definitions, step-numbered execute body)
- Dev Notes: 8/10 (rich and well-sourced; the two source errors above are the only blemishes)
- Testing Guidance: 9/10

**Overall Clarity:** 9/10

### Notes
- Scope is right-sized: 6 tasks, one cohesive construct (`.dountil` + inner three-strikes). **No split recommended.**
- Edge-case list (off-by-one on `developIterCount`, impure exit predicate, silent per-iteration audit failure, missing `lastCommitHash` write, un-normalized status, uninitialized `reportPath`) is excellent and directly testable.
- No Mermaid diagram embedded; the epic carries the control-flow diagram and the prose loop description is clear, so none is required here.
- No UI surface → no wireframe needed.

---

## 7. Previous Story Context (10.1 / 10.2)

**Status:** ISSUES FOUND

### Issues
- **Mis-stated 10.2 deliverable (the §3 critical):** the story asserts 10.2 exported `normalizeStatus` from `review-skip-check.ts`; 10.2 actually kept canonicalization private in `story-status.ts`. This is a continuity error, not just a naming slip.
- **Inherited-lesson partially mis-applied:** 10.2's hard-won `.ts`-extension lesson is contradicted by this story's "no extensions" naming bullet (§5).

### Notes
- Otherwise strong continuity: correctly inherits the FR21 `repoRoot` seam, named-exports/kebab-case conventions, the strip-types spec-vs-typecheck split, and the `develop-step.ts` shell-replacement contract.

---

## 8. Summary of Recommendations

### Must Fix (Critical) — 2 — ✅ both applied 2026-06-10
1. ✅ **Replace the `normalizeStatus` import source.** Add `export function normalizeStatus(raw)` to `story-status.ts`; import it into `develop-loop-check.ts` from there (with `.ts` extension). Correct Task 2, Task 5, Dev Notes §10.2-insights, and `dependencies[0]`. *(Per Q2.)*
2. ✅ **Wire `runTestsTool` for FR7 test output.** Add it to the Foundational Facts table and Task 4 step 4: on `testStatus === 'fail'`, call `runTestsTool.execute(...)` → `rawOutput` → `testTriageAgent`. Remove the `filesModified.join()` placeholder. *(Per Q3.)*

### Should Fix (Important) — 3 — ✅ all applied 2026-06-10
3. ✅ **Use `.ts` extensions on relative imports** in `develop-loop-check.ts` + its spec (strip-types runtime), and scope the "no extensions" Dev Notes bullet to non-spec-loaded files.
4. ✅ **Normalize status in Step 6** with `normalizeStatus` (not `.toLowerCase().trim()`) to avoid a false HALT on the `Ready for Review` success path; plan snippet fixed.
5. ✅ **Specify initial-audit `lastCommitHash`**: parse the first SHA from the step's `git log --oneline -15` read rather than leaving it `null`.

_Optional items #6–#9 left for the implementer's discretion (template heading, `workingDir` vs `repoRoot` cwd, return-value mirroring, plan `execSync` import form)._

### Consider (Optional) — 4
6. Add an explicit `## Dev Agent Record` heading to match the template.
7. Resolve the `workingDir` vs `repoRoot(requestContext)` cwd ambiguity in favor of the FR21 seam.
8. Make the step's returned `developHalted` mirror the `setState` write.
9. Fix the plan's `git log` `execSync` snippet to a top-level `node:child_process` import.

---

## Implementation Readiness Assessment

**Score:** 5/10 (floor-gated)

**Scoring Breakdown:**
- Template Compliance: 9/10
- Epic Alignment: 10/10
- Technical Accuracy: 5/10 *(compile-blocking hallucination)*
- Completeness: 7/10
- Consistency: 6/10
- Quality & Clarity: 9/10
- Previous Story Continuity: 6/10

> **Floor Gate triggered:** Technical Accuracy < 6 due to a critical (compile-blocking) blocker → overall Implementation Readiness Score capped at 5/10, verdict NEEDS REVISION, regardless of the strong template/epic/quality scores.

**Confidence Level for Successful Implementation:** Medium (High once the two criticals are applied — the underlying design is sound and the fixes are surgical).

**Recommendation:** ⚠️ **NEEDS REVISION**

**Justification:** The story is structurally excellent and almost entirely accurate, but the core exit predicate references a non-existent symbol and the FR7 path lacks a test-output source. Both have agreed, one-to-three-line fixes (Q2/Q3); applying the 2 criticals + 3 importants lifts this to READY.

---

## Next Steps

Address before implementation:
1. Apply Must-Fix #1 (`normalizeStatus` export + import rewrite).
2. Apply Must-Fix #2 (`runTestsTool` → `rawOutput` → triage).
3. Apply Should-Fix #3–#5 (`.ts` extensions; Step 6 normalization; initial `lastCommitHash`).
4. Re-run `/review-story --validate` (or proceed) once applied — expected verdict GO/READY.

---

## Review Metadata

- **Reviewer:** review-story (interactive)
- **Review Date:** 2026-06-10
- **Review Depth:** Standard
- **Story File:** docs/prd/development/prd.develop-story-workflow/epics/epic.10.control-flow-and-loops/stories/story.10.3.bounded-develop-loop/story.10.3.bounded-develop-loop.md
- **Parent Epic:** docs/prd/development/prd.develop-story-workflow/epics/epic.10.control-flow-and-loops/epic.10.control-flow-and-loops.md
- **Architecture Docs Consulted:** docs/architecture/concepts/coding-standards.md; source verification across `src/mastra/{workflows,agents,tools}/develop-story/`
- **Branch:** feature/epic.10.control-flow-and-loops (epic branch — Step 0a auto-skipped)
