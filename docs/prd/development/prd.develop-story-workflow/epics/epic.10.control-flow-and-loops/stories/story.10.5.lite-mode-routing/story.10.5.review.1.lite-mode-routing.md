# Story Review Report: Story 10.5 — Lite-mode routing

**Reviewed:** 2026-06-10
**Review Depth:** Standard
**Story Status:** Draft
**Overall Assessment:** NEEDS IMPROVEMENT

> **Implementation Status**: ✅ Critical + Important recommendations implemented — 2026-06-10

---

## Executive Summary

Story 10.5 is **descriptively excellent** — accurate Dev Notes, verified Foundational Codebase Facts, a clear FR17 routing table, a complete rollback plan, and well-formed Mastra Studio manual-testing steps. However, the **concrete implementation guidance** (story Task 2 / Task 5 bullets and the companion plan file) contains **three critical inaccuracies** that would each silently break the core feature if followed literally: the new routing signals are instructed to be read from `inputData`/`inputSchema` rather than `state`; the story-file path is double-prefixed with `repoRoot()` even though it is already absolute; and one `setState` call omits the mandatory `...state` spread.

**Critical Issues:** 3 🚨
**Important Issues:** 3 ⚠️
**Optional Improvements:** 3 💡

**User Clarifications:** 1 question asked and answered (fix scope → both story + plan)
**Implementation Readiness:** 5/10 (floor-gated — see below)
**Recommendation:** ⚠️ NEEDS REVISION (resolved by applying the fixes below)

---

## User Decisions & Clarifications

### Unified Question Point

**Q1: The three critical bugs live in both the story and the plan file — which should I correct?**

- **User Decision**: Both story + plan
- **Impact**: All corrections below are applied to `story.10.5.lite-mode-routing.md` (Tasks 2 & 5, Dev Notes) **and** `story.10.5.plan.lite-mode-routing.md` (Task 2 & Task 5 code blocks).

---

## 1. Template Structure Compliance

**Status:** PASS

All required sections present (Status, Story, Acceptance Criteria, Tasks/Subtasks, Dev Notes, Testing, Manual Testing Steps, Change Log, QA Handoff, QA Report, Bug Reports). Filename `story.10.5.lite-mode-routing.md` follows the DOTS-then-hyphens convention. Story Statement uses As-a/I-want/So-that. ACs are structured (Given/When/Then + IV list). Tracker linkage valid: `github_issue: 107` (OPEN, `[Story 10.5] Lite-mode routing`), parent `[#46]` (OPEN). Body cross-reference links match frontmatter. No stray placeholders outside the expected QA-handoff template stubs.

---

## 2. Epic Alignment

**Status:** ALIGNED

Pre-pass A confirmed an exact match: the story's ACs reproduce the epic's Story 10.5 definition verbatim (lite skips mapper + direct-tools-only; mapper runs only in standard mode with > 2 ACs; finalise/commit run in both modes). Dependencies (Stories 10.1–10.4, Epics 7/9) are consistent with the epic. Scope is bounded and additive — no overreach.

---

## 3. Technical Accuracy

**Status:** ISSUES FOUND
**Hallucinations Detected:** 0 (all 9 codebase claims verified) — but **3 critical implementation-guidance errors**

The descriptive claims are all accurate: `developStoryStateSchema` (state.ts), `detect-lite-mode-step` (id `detect-lite-mode`), `qa-loop-body-step` (id `qa-loop-body`, 12 sub-steps, cap at step 2, qaStory at step 3), `traceabilityMapperAgent`, `traceabilityMapOutputSchema` (`{ mappings: {ac, evidence[], covered}[], uncoveredCount }`), `repoRoot(requestContext)`, the strip-types test runner, and the absence of `lite-mode-check.ts` were each verified against the actual files. The mapper-output field references in the plan (`uncoveredCount`, `m.ac`, `m.covered`, `m.evidence`) match the real schema.

The problems are in **how the new code is told to read its inputs and resolve the file path**:

### Critical

- **C1 — New routing signals must be read from `state`, NOT `inputData`/`inputSchema`.**
  - **Location:** Story Task 2 (lines 70, 72), Task 5 (line 113); Plan Task 2 (lines 66–70, 92, 96), Task 5 (lines 213–220, 227, 237).
  - **Issue:** Both `detect-lite-mode-step.ts` and `qa-loop-body-step.ts` declare `inputSchema: z.object({}).passthrough()` and read all run data from **`state`** (`detect-lite-mode-step.ts:25–28`; `qa-loop-body-step.ts:177` destructures `{ state, setState, requestContext }`, reading `state.epicId`, `state.resolvedStoryFile`, `state.qaCycleCount`, etc.). `qa-loop-body` is re-entered by `.dountil`; its `inputData` is the loop body's own output (`{ qaCycleCount, qaHalted, lastQaGate }`), which **never** carries `pipelineMode`/`hasSuccessCriteriaTable`/`acCount`/`resolvedStoryFile`. Adding those to `inputSchema` with defaults makes zod inject the defaults (`pipelineMode: 'standard'`, `hasSuccessCriteriaTable: false`, `acCount: 0`) on every cycle, so `shouldRunTraceabilityMapper(...)` is **always false** and lite mode is **never detected** — silently defeating ACs IV1a and IV1b. This is exactly the "silent skip — wrong" failure the story's own Key Risks section warns about.
  - **Fix:** Do not extend `inputSchema`. Read `state.pipelineMode`, `state.hasSuccessCriteriaTable`, `state.acCount`, `state.mapperContext`, `state.resolvedStoryFile` (all already in `developStoryStateSchema`).

- **C2 — `resolvedStoryFile` is already an absolute clone-rooted path; do NOT `path.join(repoRoot(...), resolvedStoryFile)`.**
  - **Location:** Story Task 2 (line 72), Dev Notes "Traceability Mapper Agent Invocation" (line 280); Plan Task 2 (line 92), Task 5 (line 237).
  - **Issue:** `qa-loop-body-step.ts:194–196` documents the contract explicitly: *"resolvedStoryFile is already absolute clone-rooted (Story 10.3 pattern) — do NOT re-join repoRoot()"* and reads it directly (`const storyFileAbs = state.resolvedStoryFile; readFileSync(storyFileAbs, ...)`). `path.join('/abs/clone/root', '/abs/clone/root/story.md')` yields a non-existent doubled path → `fs.existsSync` false → `false/0` fallback → mapper never runs (silent skip again).
  - **Fix:** `fs.readFileSync(state.resolvedStoryFile, 'utf8')` directly, guarded by `if (state.resolvedStoryFile && fs.existsSync(state.resolvedStoryFile))`. No `repoRoot()`/`path.join` needed for this read.

- **C3 — `setState` must spread `...state`.**
  - **Location:** Plan Task 2 (line 113: `await setState({ hasSuccessCriteriaTable, acCount })`), Task 5 (line 256: `await setState({ mapperContext: contextStr })`).
  - **Issue:** Every existing `setState` in both files spreads the prior state first (`detect-lite-mode-step.ts:28`; `qa-loop-body-step.ts:185, 190, 199` — `setState({ ...state, ... })`). Omitting the spread diverges from the established contract and risks dropping live fields (`workingDir`, `credentialsRef`, `pipelineMode`, `qaCycleCount`, …) mid-run.
  - **Fix:** `await setState({ ...state, hasSuccessCriteriaTable, acCount })` and `await setState({ ...state, mapperContext: contextStr })`.

### Important

- **I1 — `inputData.workingDir` does not exist in the QA loop body.** Plan Task 5 (line 244) interpolates `inputData.workingDir` into the mapper prompt, but `workingDir` is a `state` field already derived as `const workingDir = repoRoot(requestContext)` at `qa-loop-body-step.ts:178`. Use that local `workingDir`.

---

## 4. Completeness & Gaps

**Status:** COMPLETE (minor)

Every AC/IV maps to a task; file locations are concrete; the test plan correctly splits strip-types-safe (`lite-mode-check.spec.ts`) from `tsc --noEmit`-only files; a rollback plan and compatibility constraints are present; `estimated_effort_hours: 4` is set and proportional. Manual Testing Steps are present and appropriate (Mastra Studio fixtures) — not a UI story, so a wireframe is not warranted.

No critical gaps. The only completeness nit is folded into I3 below (the story doesn't surface the `state`-read / absolute-path contract that its own dependency notes reference).

---

## 5. Consistency & Conflicts

**Status:** CONFLICTS FOUND

### Important

- **I2 — Internal contradiction on the data source.** Story Task 2 bullet 1 (line 70) says read `resolvedStoryFile` "**from state**", while bullet 3 (line 72) says read it "**from `inputData`**". The same contradiction recurs in Task 5 (line 113 says "from state" but instructs extending `inputSchema`). This is the root of C1 — resolved by standardising on `state`.

---

## 6. Quality & Clarity

**Clarity Scores:**

- Story Statement: 9/10
- Acceptance Criteria: 9/10 (the routing table is exemplary)
- Tasks/Subtasks: 7/10 (clear, but the C1/C2 code snippets mislead)
- Dev Notes: 8/10
- Testing Guidance: 9/10

**Overall Clarity:** 8/10

Scope is right-sized (6 tasks, ~4h, single concern) — no split recommended. No Mermaid diagram needed; the routing table conveys the logic clearly.

---

## 7. Previous Story Context

**Status:** ISSUES FOUND

### Important

- **I3 — Missed the absolute-path contract established by Story 10.3 / documented in `qa-loop-body-step.ts:194`.** The Dev Notes "Previous Story Insights" extensively (and accurately) cite Stories 10.1–10.4, but the file-read guidance contradicts the very "resolvedStoryFile already absolute" contract those stories established (see C2). Aligning the guidance restores continuity.

---

## 8. Summary of Recommendations

### Must Fix (Critical) — 3

1. **C1** — Read `pipelineMode`/`hasSuccessCriteriaTable`/`acCount`/`mapperContext`/`resolvedStoryFile` from `state`; do not extend `inputSchema`.
2. **C2** — Read `state.resolvedStoryFile` directly; remove the `path.join(repoRoot(...), …)` double-prefix.
3. **C3** — Spread `...state` in every new `setState` call.

### Should Fix (Important) — 3

1. **I1** — Use the local `workingDir` (from `repoRoot(requestContext)`), not `inputData.workingDir`, in the mapper prompt.
2. **I2** — Remove the internal "from state" vs "from inputData" contradiction.
3. **I3** — Reconcile the file-read guidance with the documented absolute-path contract.

### Consider (Optional) — 3

1. **O1** — The mapper block sits between step 2 and step 3, where `storyText` is already read (`qa-loop-body-step.ts:203`). Reuse it instead of re-reading the file for the mapper prompt.
2. **O2** — The plan's "BEFORE (Story 10.4)" prompt example is approximate; the real prompt (`qa-loop-body-step.ts:206–208`) uses the variable `storyText` and different wording. Tighten the example or keep the "depends on the actual prompt" caveat prominent.
3. **O3** — With C2 applied, `detect-lite-mode-step` no longer needs `repoRoot`/`path`/`requestContext` for the read — just `node:fs` and `state.resolvedStoryFile`. Drop the unused imports from the plan snippet.

---

## Implementation Readiness Assessment

**Score:** 5/10 *(Overall score capped due to critical technical-accuracy deficits — floor gate triggered: Technical Accuracy < 6.)*

**Scoring Breakdown:**

- Template Compliance: 9/10
- Epic Alignment: 10/10
- Technical Accuracy: 5/10
- Completeness: 8/10
- Consistency: 6/10
- Quality & Clarity: 8/10
- Previous Story Continuity: 6/10

**Confidence Level for Successful Implementation:** Medium (High once the fixes below are applied — all are deterministic with a single correct form)

**Recommendation:** ⚠️ **NEEDS REVISION** — the three critical issues each silently defeat the core AC. They are not ambiguous: the codebase dictates a single correct form (`state`-read, absolute-path, `...state` spread). With the fixes applied, the story is implementation-ready.

---

## Next Steps

1. Apply C1–C3 and I1–I3 (done in this review — see Implementation Status).
2. Re-validate with `/review-story --validate` to confirm a GO, then promote to `Ready for Development`.
3. Implement Tasks 1–6 in order; verify IV1b (mapper actually invoked in standard mode with > 2 ACs) as the key regression guard against the C1/C2 silent-skip class.

---

## Review Metadata

- **Reviewer:** review-story (interactive)
- **Review Date:** 2026-06-10
- **Review Depth:** Standard
- **Story File:** docs/prd/development/prd.develop-story-workflow/epics/epic.10.control-flow-and-loops/stories/story.10.5.lite-mode-routing/story.10.5.lite-mode-routing.md
- **Parent Epic:** epic.10.control-flow-and-loops.md
- **Architecture Docs Consulted:** docs/architecture/concepts/coding-standards.md, source-tree.md
- **Key Source Evidence:** develop-story-workflow.ts:88–89; resolve-story-step.ts:43–58; detect-lite-mode-step.ts:22–28; qa-loop-body-step.ts:174–210 (esp. 178, 194–196); state.ts:43–56; analysis-outputs.ts (schema)
