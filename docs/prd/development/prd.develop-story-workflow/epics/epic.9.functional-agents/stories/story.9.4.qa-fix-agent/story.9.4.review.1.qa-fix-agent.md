# Story Review Report: Story 9.4 — `qaFixAgent` — targeted fixes per the gate

**Reviewed:** 2026-06-09
**Review Depth:** Standard
**Story Status:** Draft
**Overall Assessment:** NEEDS IMPROVEMENT

---

## Executive Summary

Story 9.4 is well-structured with thorough Dev Notes, precise source citations, and clear AC-to-task mapping. However, three important API pattern inaccuracies in the API Specifications section (and propagated into AC1, Data Models, and Manual Testing) contradict the actual sibling-agent implementation established by Stories 9.1–9.3. These need correction before implementation to prevent runtime failures. Additionally, the `Dev Agent Record` section is absent from the document structure.

**Critical Issues:** 0 🚨
**Important Issues:** 5 ⚠️
**Optional Improvements:** 4 💡

**User Clarifications:** 2 questions asked and answered
**Implementation Readiness:** 7/10
**Recommendation:** ⚠️ NEEDS REVISION

> **Implementation Status**: ✅ Critical/Important recommendations implemented — 2026-06-09

---

## User Decisions & Clarifications

### Unified Question Point: Consolidated Clarifications

**Q1: API Spec pattern corrections (structuredOutput / await result.object / jsonPromptInjection)**

- **User Decision**: Yes — correct all 3 inaccuracies
- **Impact**: All four Important API Spec inaccuracies (items 1–3 below plus the related constructor contradiction) will be corrected to match the qa-story-agent.ts (9.3) implementation.

**Q2: Model guidance — agentModelConfig vs bare provider-prefixed string**

- **User Decision**: Update to `agentModelConfig` (Recommended)
- **Impact**: API Spec model guidance updated to reference `model: agentModelConfig` import from `../model-config`, matching all three sibling agents.

---

## 1. Template Structure Compliance

**Status:** ISSUES FOUND

### Issues

#### Important

- **Missing `## Dev Agent Record` section**: The story document has no Dev Agent Record section. All sibling stories (9.1–9.3) include this section. It should be present as an empty stub so the dev agent has a target to write to during implementation.
  - **Location:** After `## QA Handoff` or before it (per template order)
  - **Recommendation:** Add the standard Dev Agent Record stub with empty Completion Notes, File List, Debug Log, and Change Log subsections.

#### Optional

- None

### Recommendations (Based on User Decisions)

1. **Add `## Dev Agent Record` stub** — standard template section with empty subsections.

---

## 2. Epic Alignment

**Status:** ALIGNED

### Issues

#### Critical

- None

#### Important

- None

#### Optional

- **Minor scope elaborations vs epic text** (low severity, informational only):
  - Story adds explicit `blocker { halted, reason }` field and semantics (`halted: true` only when a fix is structurally impossible) beyond the epic AC's "picks + records an approach" phrasing. Traceable to the D1 ruling cited in Dev Notes.
  - Story adds `fixApproach { chosen, rationale }` as a named field; epic AC says "picks and records an approach" without naming the fields. Consistent elaboration.
  - Story's `prioritizeIssues()` helper specifies a full sort order (high → NFR FAIL → medium → NFR CONCERNS → low) while the epic AC says "targeted fixes per `top_issues[]`." Traced to `qa-fix/SKILL.md §Step 2 Priority Order`.

### Recommendations

No action needed — all elaborations are traceable to cited sources and are consistent with epic intent.

---

## 3. Technical Accuracy

**Status:** ISSUES FOUND
**Hallucinations Detected:** 0

### Issues

#### Important

- **Issue 1 — `structuredOutput` in constructor (API Spec)**: The API Specifications section shows:
  ```
  new Agent({ id: 'qa-fix-agent', name: 'QA Fix Agent', instructions, model,
    structuredOutput: { schema: qaFixOutputSchema }, tools })
  ```
  Per `@mastra/core 1.38.0`, `structuredOutput` is a `.generate()` / `.stream()` call-site option (`FullOutput.object`), **not** an Agent constructor field. Confirmed by qa-story-agent.ts NOTE 1 and review-agent.ts NOTE.
  - **Location:** Dev Notes → API Specifications → Construction bullet
  - **Evidence:** `qa-story-agent.ts` line 44: "NOTE 1: against `@mastra/core` 1.38.0 `structuredOutput` is a `.generate()`/`.stream()` execution option … NOT an `Agent` constructor field — same pattern as `reviewAgent` (9.1) / `developAgent` (9.2)"
  - **Recommendation (per user decision Q1):** Remove `structuredOutput` from the constructor signature; show it only in the generate call.

- **Issue 2 — `await result.object` should be `result.object` (sync)**: The phrase "read via `await result.object`" appears in 4 locations: AC1, Data Models section, API Spec generate call example, and Manual Testing Verification Steps.
  - **Location:** AC1, Dev Notes → Data Models, Dev Notes → API Spec, Dev Notes → Manual Testing
  - **Evidence:** `qa-story-agent.ts` line 38: `const out = result.object;` (no await); `review-agent.ts` line 27: `const out = result.object;` (no await). The epic's reference to "`await result.object` (verified against 1.38.0, relative Story 1.5)" is stale documentation — the actual codebase never awaits it.
  - **Recommendation (per user decision Q1):** Replace all 4 occurrences of `await result.object` with `result.object`.

- **Issue 3 — Missing `jsonPromptInjection: true` in generate call**: The API Spec shows the invocation as:
  ```ts
  const result = await qaFixAgent.generate(prompt, { requestContext });
  ```
  This is missing `structuredOutput: { schema: qaFixOutputSchema, jsonPromptInjection: true }`. Omitting `jsonPromptInjection: true` causes Gemini to reject the request with "Function calling with a response mime type: 'application/json' is unsupported" — confirmed as a discovered bug in 9.3 (qa-story-agent.ts NOTE 2 and Story 9.3 DoD).
  - **Location:** Dev Notes → API Specifications → Invocation bullet
  - **Evidence:** qa-story-agent.ts NOTE 2: "callers MUST pass either `jsonPromptInjection: true` (RECOMMENDED) or a single `model: structuredOutputModel`. Plain `structuredOutput: { schema }` fails."
  - **Recommendation (per user decision Q1):** Update the generate call to: `await qaFixAgent.generate(prompt, { requestContext, structuredOutput: { schema: qaFixOutputSchema, jsonPromptInjection: true } })`.

- **Issue 4 — Model guidance references stale `weatherAgent` bare-string precedent**: The API Spec says "a provider-prefixed `model` string (per FR7 / `weatherAgent` precedent; record the chosen string in the Dev Agent Record)." The actual `weatherAgent` and all three sibling agents now use `model: agentModelConfig` — the shared fallback chain imported from `../model-config`.
  - **Location:** Dev Notes → API Specifications → Model bullet; also Dev Notes → Task 3 first subtask
  - **Evidence:** `qa-story-agent.ts` line 128: `model: agentModelConfig,`; import line 7: `import { agentModelConfig } from '../model-config';`
  - **Recommendation (per user decision Q2):** Replace guidance with: `import { agentModelConfig } from '../model-config';` and `model: agentModelConfig`.

#### Optional

- None (all version numbers are accurate: `zod ^4.4.3`, `@mastra/core ^1.38.0`, `TypeScript ^6.0.3`, `Node ≥22.13`)

### Recommendations

1. ✅ Fix API Spec constructor: remove `structuredOutput` from `new Agent({...})` — per user decision Q1
2. ✅ Fix 4 occurrences of `await result.object` → `result.object` — per user decision Q1
3. ✅ Fix API Spec generate call: add `structuredOutput: { schema: qaFixOutputSchema, jsonPromptInjection: true }` — per user decision Q1
4. ✅ Fix model guidance: reference `agentModelConfig` import from `../model-config` — per user decision Q2

---

## 4. Completeness & Gaps

**Status:** GAPS FOUND

### Issues

#### Important

- **Missing Dev Agent Record section** (same as Template Compliance issue 1): no section header or empty stub is present. The dev agent will write implementation notes, file lists, and debug logs here.

#### Optional

- **Task 2: sandbox-edit seam decision deferred**: Task 2 says "At implementation time, choose one of: (a) a thin `runCommandTool`; or (b) confirm `runTestsTool` suffices." This deferral is reasonable for a Draft story but worth noting — the implementer should confirm this before starting Task 2.
- **`estimated_effort_hours: 4`**: Six tasks including a throwaway harness (Task 5) and regression gate (Task 6) is somewhat ambitious for 4 hours. Informational flag only.

### Recommendations

1. Add `## Dev Agent Record` section stub.

---

## 5. Consistency & Conflicts

**Status:** CONFLICTS FOUND

### Issues

#### Important

- **Internal contradiction: `structuredOutput` in constructor (API Spec) vs. absent from constructor (Task 3)**: Task 3's first subtask correctly specifies `new Agent({ id, name, instructions, model, tools })` — `structuredOutput` is **not** in that list. But the API Specifications section's Construction bullet includes `structuredOutput: { schema: qaFixOutputSchema }` in the constructor. These two sections contradict each other.
  - **Location:** Tasks/Subtasks → Task 3 first subtask vs. Dev Notes → API Specifications → Construction
  - **Recommendation:** Remove `structuredOutput` from the API Spec constructor so both sections are consistent (Task 3's constructor is correct).

#### Optional

- **Mermaid flowchart: clarifications only on the ambiguous branch**: The flowchart shows `emit clarification[]` only on the `E -->|"yes"| F` (ambiguous) path. AC3 says clarifications are "produced regardless" — the "no ambiguity" path (E → G) should also show a clarifications output (even if sparse/empty). The prose in AC3 and Data Models is correct; the diagram is slightly inconsistent.

### Recommendations

1. ✅ Align API Spec constructor with Task 3 (part of Issue 1 fix above).
2. (Optional) Update Mermaid flowchart to show `clarifications[]` emitted on both branches of the `E` decision node.

---

## 6. Quality & Clarity

**Clarity Scores:**

- Story Statement: 9/10
- Acceptance Criteria: 8/10
- Tasks/Subtasks: 8/10
- Dev Notes: 8/10 (excellent depth, one section absent)
- Testing Guidance: 9/10

**Overall Clarity:** 8/10

### Issues

#### Optional

- **Story Statement is very clear** — role, action, and benefit are specific and unambiguous.
- **ACs are well-written** — IVs (IV1–IV4) are particularly good: each one names a concrete assertion and the fixture conditions. No vague ACs.
- **Dev Notes are unusually thorough** — Previous Story Insights, Data Models, API Spec, File Locations, Testing Requirements, and Manual Testing all include specific implementation guidance with source citations.
- **No split recommendation needed** — 6 tasks are tightly coupled (each building on the previous) and realistically scoped for one story.

---

## 7. Previous Story Context

**Status:** ISSUES FOUND

### Issues

#### Important

- **Story 9.3's runtime corrections not carried forward**: Story 9.3's implementation discovered (via throwaway harness IVs) that:
  - `structuredOutput` must be call-site, not constructor
  - `result.object` is sync
  - `jsonPromptInjection: true` is required for Gemini
  These are documented in `qa-story-agent.ts` NOTES 1 and 2 but were not reflected in Story 9.4's Dev Notes. The story references 9.3's patterns but inherits the pre-IV-discovery phrasing from its creation date (2026-06-08, which was the same day Story 9.3's PR was merged). This is the root cause of Issues 2–4 above.

#### Optional

- Story correctly references "Previous Story Insights" in Dev Notes and accurately describes the shared patterns — it just pre-dates the 9.3 IV corrections.

---

## 8. Summary of Recommendations

### Must Fix (Critical) — 0 issues

None.

### Should Fix (Important) — 5 issues

1. **Add `## Dev Agent Record` section stub** — required template section missing
2. **Correct `structuredOutput` placement** — remove from `new Agent(...)` constructor in API Spec; present only in `.generate()` call
3. **Replace `await result.object` with `result.object`** — 4 occurrences across AC1, Data Models, API Spec, Manual Testing
4. **Add `jsonPromptInjection: true`** to the API Spec `.generate()` call example
5. **Update model guidance** — replace "provider-prefixed string" with `agentModelConfig` import from `../model-config`

### Consider (Optional) — 4 items

1. Update Mermaid flowchart to emit `clarifications[]` on both branches of the "fix-approach ambiguous?" decision node (currently only on the "yes" branch, contradicting AC3's "always produced regardless")
2. Clarify Task 2's sandbox-edit seam decision before implementation begins (option a vs b)
3. Review `estimated_effort_hours: 4` — may be optimistic for 6 tasks including throwaway harness
4. Update epic Stories Overview table to show Story 9.4 status as "Draft" (currently "❌ Not Started") — minor stale status in the epic, not the story's responsibility

---

## Implementation Readiness Assessment

**Score:** 7/10

**Scoring Breakdown:**

| Dimension | Score | Notes |
|-----------|-------|-------|
| Template Compliance | 8/10 | Missing Dev Agent Record section |
| Epic Alignment | 10/10 | Fully aligned; all elaborations sourced |
| Technical Accuracy | 6/10 | 3 Important API pattern inaccuracies confirmed against sibling source |
| Completeness | 8/10 | Good AC/task coverage; Dev Agent Record absent |
| Consistency | 7/10 | Internal contradiction between Task 3 and API Spec on structuredOutput |
| Quality & Clarity | 8/10 | Thorough and well-sourced Dev Notes; clear ACs |
| Previous Story Continuity | 7/10 | References 9.3 patterns but pre-dates IV correction notes |

**Overall:** 7/10

**Confidence Level for Successful Implementation:** Medium (becomes High after fixes applied)

**Recommendation:** ⚠️ **NEEDS REVISION**

**Justification:** Score 7/10 with 5 Important issues — 3 of which (structuredOutput placement, missing jsonPromptInjection, sync result.object) would cause runtime failures or difficult-to-diagnose bugs during implementation. After the user-approved fixes are applied, readiness rises to ~9/10. No critical issues; story structure and epic alignment are solid.

---

## Next Steps

Address the following before implementation (all approved by user — see fixes below):

1. Correct API Spec `structuredOutput` constructor → call-site
2. Remove `await` from all 4 `result.object` occurrences
3. Add `structuredOutput: { schema: qaFixOutputSchema, jsonPromptInjection: true }` to generate call
4. Update model guidance to `agentModelConfig`
5. Add `## Dev Agent Record` stub

After fixes applied: run `/develop` to begin implementation.

---

## Review Metadata

- **Reviewer:** Review-Story Agent (Claude Sonnet 4.6)
- **Review Date:** 2026-06-09
- **Review Depth:** Standard
- **Story File:** `docs/prd/development/prd.develop-story-workflow/epics/epic.9.functional-agents/stories/story.9.4.qa-fix-agent/story.9.4.qa-fix-agent.md`
- **Parent Epic:** `docs/prd/development/prd.develop-story-workflow/epics/epic.9.functional-agents/epic.9.functional-agents.md`
- **Architecture Docs Consulted:**
  - `docs/architecture/concepts/coding-standards.md`
  - `docs/architecture/concepts/tech-stack.md`
  - `src/mastra/agents/develop-story/qa-story-agent.ts` (primary source for pattern corrections)
  - `src/mastra/agents/develop-story/review-agent.ts` (corroboration)
