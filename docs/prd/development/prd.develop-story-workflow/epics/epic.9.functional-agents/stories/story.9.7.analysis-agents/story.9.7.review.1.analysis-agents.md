# Story Review Report: Story 9.7 — Analysis agents (structured output) ×7

**Reviewed:** 2026-06-09
**Review Depth:** Standard
**Story Status:** Draft
**Overall Assessment:** NEEDS IMPROVEMENT

---

## Executive Summary

Story 9.7 is well-structured and comprehensive — the schemas, agent contracts, testing strategy, and file
locations are all clearly specified and internally consistent. However, two critical technical inaccuracies
pervade the implementation guidance: the story consistently specifies `structuredOutput` as an `Agent`
constructor field, which is incorrect for `@mastra/core` 1.38.0 (it is a `.generate()` call-site option), and
all invocation examples omit the required `jsonPromptInjection: true` flag that Gemini requires. These errors
would mislead the implementing agent and result in broken code. Three important issues were also found:
incorrect `model` wiring guidance, missing `tools: {}` constructor mention, and a missing Dev Agent Record
section.

**Critical Issues:** 2 🚨
**Important Issues:** 3 ⚠️
**Optional Improvements:** 2 💡

**User Clarifications:** 2 questions asked and answered
**Implementation Readiness:** 5/10 *(floor-gated — Technical Accuracy < 6 due to critical blockers)*
**Recommendation:** ⚠️ NEEDS REVISION
> **Implementation Status**: ✅ Critical/Important recommendations implemented — 2026-06-09

---

## User Decisions & Clarifications

### Unified Question Point: Consolidated Clarifications

**Q1: Agent API Pattern — structuredOutput constructor, jsonPromptInjection, model, tools**

- **User Decision**: Apply all fixes to the story document (Recommended)
- **Impact**: All four technical pattern issues corrected in Tasks 2 & 3, API Specifications, and Technical Constraints; story updated before implementation begins.

**Q2: Missing Dev Agent Record section**

- **User Decision**: Add empty placeholder now (Recommended)
- **Impact**: Template compliance restored; section present for implementing agent to fill in.

---

## 1. Template Structure Compliance

**Status:** ISSUES FOUND

### Issues

#### Important

- **Missing Dev Agent Record section**: The story has no `## Dev Agent Record` section. This is a
  required template placeholder that the implementing agent fills with model IDs used, implementation
  decisions, and deviations from the plan.
  - **Recommendation:** Add empty Dev Agent Record section (user chose to apply).

#### Optional

- **QA Handoff placeholders**: `[Date]`, `[Name]`, `[branch-name]`, `[PR link]`,
  `[Developer: describe...]` are acceptable unfilled stubs in a Draft story — to be completed by
  the implementing agent at handoff. Not flagged as a gap.

### Recommendations (Based on User Decisions)

1. ✅ **Add Dev Agent Record section** as an empty placeholder after the Change Log. — *Per user decision on Q2*

---

## 2. Epic Alignment

**Status:** ALIGNED (with minor story-level elaboration)

### Issues

#### Optional

- **`deltasSincePause[]` in AC4**: `resumeDetectorAgent` returns
  `{ recommendedStage, blockingIssues[], deltasSincePause[] }`. The parent epic's description of
  this agent does not explicitly mention `deltasSincePause[]`. The field is sourced to `prd R3-15`
  and is described correctly in Dev Notes as a warning-only field (non-empty does not halt — only
  `blockingIssues[]` halts). This is an acceptable story-level elaboration that does not conflict
  with the epic.
  - **Recommendation:** No change. The field is properly sourced and does not alter the epic's intent.

- **`analysis-outputs.ts` shared module and mandatory `src/mastra/index.ts` registration**: story-
  level implementation prescriptions not explicitly called out in the epic. Acceptable and consistent
  with the epic's general guidance and the established project pattern.

### Recommendations

1. No changes required for epic alignment. All five ACs trace cleanly to the epic's Story 9.7
   requirements; IV1–IV8 are appropriately elaborated test specifications.

---

## 3. Technical Accuracy

**Status:** ISSUES FOUND
**Hallucinations Detected:** 0 (no invented libraries, APIs, or schemas)

### Issues

#### Critical

- **`structuredOutput` as Agent constructor field**: The story specifies
  `new Agent({ ..., structuredOutput: { schema: xOutputSchema } })` throughout Tasks 2 & 3
  (every per-agent creation subtask) and the last wiring bullet in each task.
  **In `@mastra/core` 1.38.0 this is incorrect**: `structuredOutput` is a `.generate()` /
  `.stream()` execution option — it does **not** exist in `AgentConfig` / `AgentConfigBase` as
  a constructor field. All six sibling agents (`commit-agent.ts`, `finalise-agent.ts`,
  `review-agent.ts`, `develop-agent.ts`, `qa-story-agent.ts`, `qa-fix-agent.ts`) carry explicit
  `NOTE 1` comments documenting this distinction. An implementing agent that follows the story
  verbatim will produce incorrect TypeScript.
  - **Location:** Tasks 2 & 3 (every agent creation subtask), API Specifications
  - **Evidence:** `src/mastra/agents/develop-story/commit-agent.ts` lines 4–5 (re-export comment)
    and line 24–26 (correct call-site usage pattern); `AgentConfigBase` type definition in
    `@mastra/core` 1.38.0
  - **Fix:** Remove `structuredOutput` from every `new Agent({...})` constructor pattern; add
    `structuredOutput: { schema: xOutputSchema, jsonPromptInjection: true }` to the `.generate()`
    call-site description in API Specifications

- **Missing `jsonPromptInjection: true`**: No invocation example in the story (Tasks 2 & 3 wiring
  lines, API Specifications) includes `jsonPromptInjection: true`. All sibling agents with
  structured output carry `NOTE 2` warning: *"callers MUST pass `jsonPromptInjection: true`
  (Gemini compatibility)"*. Without this flag, generation fails with
  `"Function calling with a response mime type: 'application/json' is unsupported"` on the
  project's Google key.
  - **Location:** Tasks 2 & 3 (last wiring bullets), API Specifications §Invocation patterns
  - **Evidence:** `commit-agent.ts` line 30: `NOTE 2: callers MUST pass jsonPromptInjection: true`
  - **Fix:** Add `jsonPromptInjection: true` to every `.generate()` call-site example

#### Important

- **`model` wiring guidance**: Task 2 (last bullet) says
  *"wire `model` as a provider-prefixed string (per FR7 / `weatherAgent` precedent)"*.
  In reality, `weatherAgent` uses `model: agentModelConfig` — the `ModelWithRetries[]` fallback
  chain imported from `'../model-config'`. All six sibling agents import and use this same
  `agentModelConfig`. A bare string would bypass the Gemini fallback chain.
  - **Location:** Task 2 last bullet; Dev Notes §Previous Story Insights ("record the chosen
    string in the Dev Agent Record during implementation")
  - **Fix:** Replace "provider-prefixed string" guidance with
    `import { agentModelConfig } from '../model-config'` → `model: agentModelConfig`

- **`tools: {}` omitted from constructor pattern**: Story says "No tools on any of these agents"
  (correct) but does not specify that `tools: {}` (empty object) must still be passed as a
  constructor field. Every sibling agent includes it explicitly. Omitting it may cause linter /
  type-check noise or unexpected tool-discovery behaviour.
  - **Location:** Tasks 2 & 3 per-agent creation subtasks
  - **Fix:** Add `tools: {}` to the constructor description for each agent

### Recommendations

1. ✅ **Correct structuredOutput to call-site option** in all Tasks and API Specifications — *Per user decision on Q1*
2. ✅ **Add `jsonPromptInjection: true`** to all `.generate()` examples — *Per user decision on Q1*
3. ✅ **Update `model` guidance** to use `agentModelConfig` import — *Per user decision on Q1*
4. ✅ **Add `tools: {}`** to every agent constructor description — *Per user decision on Q1*

---

## 4. Completeness & Gaps

**Status:** COMPLETE (after fixes applied)

### Issues

#### Optional

- **No `completed ≤ total` schema constraint in `loopAuditOutputSchema`**: The spec correctly
  notes in the Testing section that "`completed ≤ total` is a caller-enforced logical invariant,
  not a schema constraint". This is correctly handled — the spec.ts note is the right approach.
  No action needed.

- **`surfaceMapAgent` instruction ambiguity**: Task 2 says the agent scans "the files visible in
  the provided context (passed by calling step as a directory listing)". The IV1 fixture is
  22 files → expect `files.length ≤ 20`, `truncated: true`. The `max(20)` constraint is on the
  zod array, but the agent must actively choose which 20 files to include when the set is larger
  than 20 — the current instruction says "identify ≤20 files" which implies capping. This is
  acceptable guidance; the agent instruction in Task 2 is adequate.

### Recommendations

1. No critical or important completeness gaps. All five ACs have tasks; file locations are
   specific; testing guidance is detailed; error handling is documented.

---

## 5. Consistency & Conflicts

**Status:** CONFLICTS FOUND (resolved by fixes)

### Issues

#### Important

- **Schema definitions in Dev Notes vs. constructor guidance in Tasks**: The Dev Notes
  `§Data Models` section correctly defines 7 zod schemas as plain module-level exports (correct
  pattern). However, Tasks 2 & 3 show these schemas wired into the `Agent` constructor, which
  contradicts both the Dev Notes intent (schemas are in a separate module) and the actual API.
  This inconsistency — correct schema definitions, incorrect constructor wiring — would confuse
  a careful reader. Resolved by applying the structuredOutput fix.

#### Optional

- **AC1 says "six in-context analysis agents" then lists 6, while the 7th (`prBodySummariserAgent`)
  appears in AC5**: This is intentional by design (the 7th is described as "out-of-band" — not
  injected into orchestration context) and consistent throughout the story. Not a conflict.

### Recommendations

1. ✅ **Correct constructor wiring in Tasks** to align with Dev Notes schema definition pattern —
   resolved as part of the structuredOutput fix above.

---

## 6. Quality & Clarity

**Clarity Scores:**
- Story Statement: 9/10
- Acceptance Criteria: 8/10
- Tasks/Subtasks: 7/10 *(would be 9/10 after API fixes applied)*
- Dev Notes: 8/10 *(schema definitions are correct; invocation section needs call-site fix)*
- Testing Guidance: 9/10

**Overall Clarity:** 8/10

### Issues

#### Optional

- **No Mermaid diagram**: The story lacks a sequence or invocation-flow diagram. The `§API
  Specifications §Invocation patterns` table (agent / when invoked / context injected) conveys
  the flow clearly and is sufficient for this story type. A diagram would add value for Epic 10
  wiring but is not needed for implementing these agents in isolation. No recommendation to add.

### Recommendations

1. No clarity issues require attention beyond the technical fixes above.

---

## 7. Previous Story Context

**Status:** CONSISTENT

The story correctly references `story.9.6.commit-agent.md` for construction patterns and file
locations. The implemented `commit-agent.ts` confirms the correct code patterns. The story
perpetuates the incorrect `structuredOutput` constructor guidance that was also present in earlier
story documents before their reviews — this is being corrected now.

---

## 8. Summary of Recommendations

> **Implementation Status**: ✅ All critical + important recommendations applied — 2026-06-09

### Must Fix (Critical) — 2 issues ✅ Applied

1. ✅ **Correct `structuredOutput` to call-site option** — Remove from `new Agent({...})`
   constructors in Tasks 2 & 3 per-agent subtasks and last wiring bullet; add
   `structuredOutput: { schema: xOutputSchema, jsonPromptInjection: true }` to `.generate()`
   call-site description in API Specifications.
2. ✅ **Add `jsonPromptInjection: true`** — Present in all `.generate()` call-site examples
   in Tasks 2 & 3 and API Specifications.

### Should Fix (Important) — 3 issues ✅ Applied

3. ✅ **Update `model` wiring guidance** — Replace "provider-prefixed string" with
   `import { agentModelConfig } from '../model-config'` → `model: agentModelConfig`.
4. ✅ **Add `tools: {}`** — Explicitly listed in each agent constructor description.
5. ✅ **Add Dev Agent Record section** — Empty placeholder added after Change Log.

### Consider (Optional) — 2 items

6. **`deltasSincePause[]` traceability**: This field is sourced to `prd R3-15` in the Dev Notes.
   Consider adding this source reference to AC4 text as well, to make the epic elaboration
   explicit.
7. **Sequence diagram for Epic 10 wiring context**: Once Epic 10 is defined, a `sequenceDiagram`
   showing how the calling deterministic steps inject context and read `result.object` would be
   a useful co-located reference.

---

## Implementation Readiness Assessment

**Score:** 5/10 *(floor-gated: Technical Accuracy < 6 due to 2 critical blockers — score would
be ~7/10 after fixes applied)*

**Scoring Breakdown:**

| Dimension | Score | Notes |
|-----------|-------|-------|
| Template Compliance | 7/10 | Missing Dev Agent Record section |
| Epic Alignment | 8/10 | Minor story-level elaboration (deltasSincePause); no conflicts |
| Technical Accuracy | 5/10 | 2 critical errors: structuredOutput constructor + missing jsonPromptInjection |
| Completeness | 8/10 | Comprehensive; minor tools: {} omission |
| Consistency | 7/10 | Constructor vs Dev Notes schema inconsistency (resolved by fix) |
| Quality & Clarity | 8/10 | Well-structured; AC clarity good; task granularity appropriate |
| Previous Story Continuity | 8/10 | Explicit continuity; inherits (correctable) pattern error |

**Overall:** 5/10 *(floor-gated — "Overall score capped due to critical technical accuracy deficit")*

**Confidence Level for Successful Implementation:** Medium (High after fixes applied)

**Recommendation:** ⚠️ **NEEDS REVISION** — Fixes have been applied to the story document. After
verification, re-run `/review-story --validate` to confirm GO, then proceed with `/develop`.

**Justification:** Two critical API pattern errors would cause the implementing agent to produce
broken TypeScript. The errors are confirmed by `commit-agent.ts` source code (NOTE 1, NOTE 2)
and the `@mastra/core` 1.38.0 type definitions. All other dimensions score well; the story is
substantively complete and well-reasoned.

---

## Next Steps

Address the following (already applied as of this review):

1. ✅ Correct `structuredOutput` to `.generate()` call-site option throughout
2. ✅ Add `jsonPromptInjection: true` to all invocation examples
3. ✅ Update `model` to `agentModelConfig`
4. ✅ Add `tools: {}` to constructors
5. ✅ Add Dev Agent Record section

**After verification:** Run `/review-story --validate` to confirm GO, then begin implementation
with `/develop`.

---

## Review Metadata

- **Reviewer:** Review-Story Agent (Claude claude-sonnet-4-6)
- **Review Date:** 2026-06-09
- **Review Depth:** Standard
- **Story File:** `docs/prd/development/prd.develop-story-workflow/epics/epic.9.functional-agents/stories/story.9.7.analysis-agents/story.9.7.analysis-agents.md`
- **Parent Epic:** `docs/prd/development/prd.develop-story-workflow/epics/epic.9.functional-agents/epic.9.functional-agents.md`
- **Architecture Docs Consulted:**
  - `docs/architecture/concepts/coding-standards.md`
  - `docs/architecture/concepts/tech-stack.md`
  - `docs/architecture/concepts/source-tree.md`
  - `docs/architecture/decisions/adr.0001.pipeline-lifecycle-and-side-effect-ownership.md`
  - `src/mastra/agents/develop-story/commit-agent.ts` (pattern reference)
  - `src/mastra/index.ts` (registration pattern)
- **Review Duration:** ~45 minutes
