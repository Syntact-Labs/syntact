# Story Review Report: Story 9.2 — `developAgent` — sandboxed code edits toward acceptance criteria

**Reviewed:** 2026-06-09
**Review Depth:** Standard
**Story Status:** Draft
**Overall Assessment:** GOOD

---

## Executive Summary

Story 9.2 is a well-crafted, highly detailed story that follows the established Epic 9 agent construction pattern from Story 9.1. All five Acceptance Criteria and four Integration Verification points are directly traceable to the parent epic. One Important issue was found: the Dev Notes → API Specifications section incorrectly shows `structuredOutput: { schema }` as an `Agent` constructor field, contradicting the explicit comment in `review-agent.ts` and the `@mastra/core 1.38.0` API. If implemented as written, AC1 (structured output via `result.object`) would silently fail. All other technical claims are verified against the codebase.

**Critical Issues:** 0 🚨
**Important Issues:** 1 ⚠️
**Optional Improvements:** 3 💡

**User Clarifications:** 1 question asked and answered
**Implementation Readiness:** 8.4/10
**Recommendation:** ⚠️ NEEDS REVISION — apply the one Important fix; story will be READY TO IMPLEMENT after.
> **Implementation Status**: ✅ Critical/Important recommendations implemented — 2026-06-09

---

## User Decisions & Clarifications

### Unified Question Point: Consolidated Clarifications

**Q1: Should the API Specifications Construction note be corrected to match the established call-site `structuredOutput` pattern?**

- **User Decision**: Fix to call-site pattern (Recommended)
- **Impact**: The API Specifications Construction example and the ambiguous Task 4 "wire structuredOutput" bullet will both be updated to explicitly show `structuredOutput: { schema }` at the `.generate()` call site, not in `new Agent({...})`. This matches `review-agent.ts` exactly and ensures AC1 is implemented correctly.

---

## 1. Template Structure Compliance

**Status:** PASS (with optional gaps)

### Issues

#### Critical

_None._

#### Important

_None._

#### Optional

- **Dev Agent Record section absent**: The story document has no `## Dev Agent Record` section. For a Draft story this is expected — the section is populated by the developer during implementation — but a placeholder is the convention established in other Epic 9 stories post-merge. Low impact; can be added by the developer on first implementation pass.
- **QA Handoff placeholders**: `[Date]`, `[Name]`, `[branch-name]`, `[PR link]`, and `[Developer: ...]` are correctly present as pre-fill placeholders for a Draft. Expected and not an issue.

### Recommendations

1. **Optional — add Dev Agent Record placeholder** before implementation begins so the section is present for the agent to fill. Matches the pattern from Story 9.1.

---

## 2. Epic Alignment

**Status:** ALIGNED

### Issues

#### Critical

_None._

#### Important

_None._

#### Optional

- **Change Log in writable surface (AC4)**: The story lists Change Log as a permitted write surface in addition to Tasks/Subtasks, Dev Agent Record, and Status. The epic's Compatibility Requirements table names only the three core surfaces; Change Log is not listed there. However, the story's Dev Notes include an explicit reconciliation note explaining this is the "ported develop skill's sanctioned housekeeping addition" (the `develop` source skill's "Authorized Story Updates" section). This is justified in the story itself and consistent with how Story 9.1 treated its analogous restriction. No action required.

### Recommendations (Based on User Decisions)

1. No epic alignment fixes required.

---

## 3. Technical Accuracy

**Status:** ISSUES FOUND
**Hallucinations Detected:** 0 (the structuredOutput placement is an API misuse error, not an invention)

### Issues

#### Critical (Hallucinations)

_None._

#### Important

- **`structuredOutput` placed in Agent constructor — Dev Notes → API Specifications**:
  - **Location:** Dev Notes → API Specifications → Construction bullet:
    `new Agent({ id: 'develop-agent', name: 'Develop Agent', instructions, model, structuredOutput: { schema: developOutputSchema }, tools })`
  - **Issue:** The `Agent` constructor in `@mastra/core 1.38.0` does NOT accept a `structuredOutput` field. `structuredOutput` is a `.generate()`/`.stream()` execution option. This is explicitly documented in `review-agent.ts` (the sister Story 9.1 agent, already in the codebase):
    > "NOTE: against `@mastra/core` 1.38.0 `structuredOutput` is a `.generate()`/`.stream()` execution option (returning `FullOutput.object`), NOT an `Agent` constructor field."
  - **Evidence:** `review-agent.ts` lines 1–103 — the constructor is `new Agent({ id, name, instructions, model, tools })` with NO `structuredOutput`. The structured output appears only at the call site: `agent.generate(prompt, { requestContext, structuredOutput: { schema: reviewOutputSchema } })`.
  - **Secondary location:** Task 4's wiring bullet — "Wire `structuredOutput: { schema: developOutputSchema }` (read via `await result.object`); wire `tools: { … }`" — is ambiguous because it appears within the "Build the `developAgent`" constructor-setup context, and could be read as "add to new Agent({...})".
  - **If implemented as written:** The `Agent` constructor silently ignores the unknown `structuredOutput` field; `result.object` is undefined or throws; AC1 fails.
  - **Recommendation (per user decision):** Remove `structuredOutput` from the constructor example. Update the Construction note to show the correct call-site invocation. Clarify Task 4 to say structuredOutput is passed at `.generate()` time.

#### Optional

- **Source references**: All other technical claims (seam names `repoRoot`, `runRepoCommand`, `requestContext.get/set`, `alwaysLoadContextTool`, `planFreshnessTool`, `storyStatusTool`, `@mastra/core/agent`, zod `^4.4.3`, `result.object`, co-located `.spec.ts`, model string `google/gemini-2.5-flash`, additive registration) were verified against the codebase and are accurate.

### Recommendations

1. ✅ **Fix API Specifications Construction note** — per user decision (Q1). Correct Construction example and Task 4 wiring bullet to call-site pattern (see Step 9.5 for applied edit).
2. All other technical claims are source-verified; no further accuracy changes required.

---

## 4. Completeness & Gaps

**Status:** COMPLETE

### AC → Task Mapping

| AC / IV | Covered By |
|---------|------------|
| AC1 (structuredOutput + task completion) | Tasks 1 (schema), 4 (agent construction + instructions) |
| AC2 (sandbox seam, NFR9) | Task 2 (runTestsTool) |
| AC3 (first-iteration context contract) | Task 4 (instructions) |
| AC4 (FR6 write surface) | Tasks 3 (devRecordTool), 4 (instructions) |
| AC5 (no hard-coded coverage) | Task 1 (resolveCoverageGate) |
| IV1 (edits + testStatus) | Task 6 (throwaway harness) |
| IV2 (no host exec) | Task 6 (harness sandbox observation) |
| IV3 (AC/Dev-Notes/Testing unchanged) | Task 6 (diff check) |
| IV4 (existing regression) | Tasks 5 (additive), 7 (regression gate) |

All ACs and IVs have at least one covering task. No orphaned ACs found.

### Issues

#### Critical

_None._

#### Important

_None._

#### Optional

- **Dev Agent Record section absent** (same as Template Compliance): placeholder section not present in Draft story.
- **Mermaid diagram lacks `<!-- mermaid-architect: ... -->` YAML metadata header**: the embedded flowchart in Dev Notes → Flow is syntactically valid and architecturally correct (shows the right flow through `runRepoCommand`, `isWritableStorySection`, FR7 three-strikes, structured output), but lacks the convention metadata comment. Low impact.

### Recommendations

1. Optional — add `<!-- mermaid-architect: ... -->` metadata header before or above the `flowchart TD` fence if following diagram convention strictly.

---

## 5. Consistency & Conflicts

**Status:** ISSUES FOUND (one inconsistency tied to the Important fix above)

### Issues

#### Critical

_None._

#### Important

- **Task 4 "Wire structuredOutput" bullet vs. API Specifications Construction note vs. review-agent.ts**: All three sources are inconsistent with each other. Task 4's bullet is ambiguous (appears in constructor-setup context but says "read via `await result.object`"); API Specifications says constructor; review-agent.ts says call-site. This inconsistency is **resolved by the user's Q1 decision** — the fix aligns all three to the call-site pattern.
- This is the same root issue as the Important finding in Section 3.

#### Optional

- **Previous Story Insights note (Dev Notes line)**: "new Agent({ id, name, instructions, model, tools }) with a provider-prefixed model string, tools wired by import, and `structuredOutput` **added**" — the word "added" is ambiguous about where. Once the API Specifications fix is applied this becomes consistent (structuredOutput added at call-site).

### Recommendations

1. ✅ **Resolved by the structuredOutput fix** (Step 9.5): once the API Specifications and Task 4 are corrected, internal consistency is restored.

---

## 6. Quality & Clarity

**Clarity Scores:**

| Section | Score | Notes |
|---------|-------|-------|
| Story Statement | 9/10 | Clear role, action, benefit; "workflow author" context appropriate |
| Acceptance Criteria | 9/10 | Specific, measurable, testable; IVs are particularly strong guardrails |
| Tasks/Subtasks | 9/10 | Specific file paths, AC references, subtask breakdowns; throwaway harness vs. committed spec distinction is excellent guidance |
| Dev Notes | 8/10 | Highly detailed; one Important accuracy error in API Specs degrades otherwise excellent guidance |
| Testing Guidance | 9/10 | Clear strip-types constraint rationale, specific test scenarios, correct runner, fixtures described |

**Overall Clarity:** 9/10

### Issues

#### Critical

_None._

#### Important

_None._ (The API Specifications error affects accuracy, not prose clarity — counted in Section 3.)

#### Optional

- **Task 4 "Wire structuredOutput" ambiguity**: The parenthetical "(read via `await result.object`)" hints at call-site, but the surrounding context (a bullet inside "Build the developAgent" constructor setup) makes it easy to misread. Clarifying the bullet removes the ambiguity.

### Recommendations

1. ✅ **Resolved by the structuredOutput fix** — Task 4 clarification makes the wiring intent unambiguous.

---

## 7. Previous Story Context

**Status:** CONSISTENT

Story 9.1 (`reviewAgent`) is accepted and merged. Story 9.2's Dev Notes → Previous Story Insights section explicitly acknowledges:
- Same `new Agent({...})` construction pattern ✅
- Same pure-module + strip-types test runner constraint ✅
- Same model string convention (`google/gemini-2.5-flash`) ✅
- Same "no .spec.ts for Agent/tool wrappers" rule ✅
- `structuredOutput` via `await result.object` (consistent with 9.1 call-site pattern) ✅

The one exception: 9.2 adds two new pure helpers (`run-tests.ts`, `dev-record.ts`) and corresponding spec files that have no analogue in 9.1, which only had `review-output.ts`. This is appropriate scope expansion (not a break from the pattern).

### Issues

_None._

---

## 8. Summary of Recommendations

### Must Fix (Important) — 1 issue

1. ✅ **Correct `structuredOutput` placement in API Specifications and Task 4** _(per user decision Q1 — applied 2026-06-09)_
   - **In Dev Notes → API Specifications → Construction**: Replaced constructor example; added call-site NOTE matching `review-agent.ts`.
   - **In Task 4 wiring bullet**: Made call-site placement explicit; `reviewAgent` cross-reference added.

### Consider (Optional) — 3 items

1. **Add Dev Agent Record placeholder section** — empty `## Dev Agent Record` with subsections for the developer to fill.
2. **Add `<!-- mermaid-architect: ... -->` metadata header** to the flowchart in Dev Notes → Flow.
3. **Remove "structuredOutput added" ambiguity** from Previous Story Insights note — once API Specs is fixed, update the phrase to "structuredOutput wired at call-site" for clarity.

---

## Implementation Readiness Assessment

**Score:** 8.4/10

**Scoring Breakdown:**

| Dimension | Score | Notes |
|-----------|-------|-------|
| Template Compliance | 8/10 | Dev Agent Record section absent (Optional); all Critical sections present |
| Epic Alignment | 9/10 | Fully aligned; Change Log surface reconciliation explicitly justified |
| Technical Accuracy | 7/10 | One Important error (structuredOutput in constructor); all other claims source-verified |
| Completeness | 9/10 | All ACs covered, detailed Dev Notes, testing plan, file locations, error handling |
| Consistency | 8/10 | Internal structuredOutput inconsistency (resolved by the Important fix) |
| Quality & Clarity | 9/10 | Excellent prose, specific IVs, strip-types constraint well-explained |
| Previous Story Continuity | 9/10 | Explicitly references 9.1 pattern; consistent tooling and test runner |

**Confidence Level for Successful Implementation:** High (after the Important fix is applied)

**Recommendation:**

⚠️ **NEEDS REVISION** — One Important fix required.

**Justification:** Score is 8.4/10 with zero Critical issues, but one Important issue (structuredOutput in constructor) materially affects AC1 implementation. Once the API Specifications Construction note and Task 4 wiring bullet are corrected to the call-site pattern, the story's remaining quality is very high (9+/10) and it is READY TO IMPLEMENT.

---

## Next Steps

Address the following before implementation:

1. **Fix API Specifications Construction note** — remove `structuredOutput` from constructor, add correct call-site example.
2. **Clarify Task 4 wiring bullet** — make call-site placement unambiguous.
3. (Optional) Add Dev Agent Record placeholder section.
4. Run `/review-story` again after fixes to confirm READY TO IMPLEMENT, or proceed directly if fixes applied here.

---

## Review Metadata

- **Reviewer:** Review-Story Agent (interactive mode)
- **Review Date:** 2026-06-09
- **Review Depth:** Standard
- **Story File:** `docs/prd/development/prd.develop-story-workflow/epics/epic.9.functional-agents/stories/story.9.2.develop-agent/story.9.2.develop-agent.md`
- **Parent Epic:** `docs/prd/development/prd.develop-story-workflow/epics/epic.9.functional-agents/epic.9.functional-agents.md`
- **Architecture Docs Consulted:** `docs/architecture/concepts/coding-standards.md`, `docs/architecture/concepts/tech-stack.md`, `docs/architecture/concepts/source-tree.md`, `docs/architecture/decisions/adr.0001.pipeline-lifecycle-and-side-effect-ownership.md`
- **Codebase Sources Verified:** `src/mastra/agents/develop-story/review-agent.ts`, `src/mastra/tools/develop-story/story-status-tool.ts`, `src/mastra/tools/develop-story/always-load-context-tool.ts`, `src/mastra/tools/develop-story/plan-freshness-tool.ts`, `src/mastra/workspace/develop-story/sandbox.ts`, `src/mastra/agents/weather-agent.ts`, `src/mastra/index.ts`
