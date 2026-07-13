# Story Review Report: Story 9.5 — `finaliseAgent` — five-dimension DoD verification + acceptance

**Reviewed:** 2026-06-09
**Review Depth:** Standard
**Story Status:** Draft
**Overall Assessment:** NEEDS IMPROVEMENT

> **Implementation Status**: ✅ Critical + Important recommendations implemented — 2026-06-09

---

## Executive Summary

Story 9.5 is well-structured and highly detailed, building confidently on the patterns established by
Stories 9.1–9.4. The design is fundamentally sound — the five-dimension DoD fan-out approach, the
ADR 0001 boundary enforcement, the re-finalise idempotency, and the test strategy are all correctly
specified. However, three blocking gaps were found: the acceptance-path frontmatter writes lack an
implementation path (storyEditTool is absent from the tools list and doesn't support
`completed_date`/`updated`/`pr_number`), the API Specification shows `structuredOutput` as an Agent
constructor field (contradicting every existing agent in the codebase), and the
`checkAcTraceability` helper has an unresolvable `prDiff` parameter (the agent has no git/diff
tool). Fixes are targeted and well-scoped — the story does not need a fundamental rework.

**Critical Issues:** 1 🚨
**Important Issues:** 4 ⚠️
**Optional Improvements:** 2 💡

**User Clarifications:** 3 questions asked and answered
**Implementation Readiness:** 7/10
**Recommendation:** NEEDS REVISION

---

## User Decisions & Clarifications

### Unified Question Point: Consolidated Clarifications

**Q1: structuredOutput API placement + `await result.object` + `jsonPromptInjection`**

- **User Decision**: Fix all three — move `structuredOutput` to `.generate()` call-site, change
  `await result.object` → `result.object` (synchronous), add NOTE about `jsonPromptInjection: true`
  matching the qa-fix-agent / qa-story-agent pattern.
- **Impact**: API Specifications and Task 3 must be corrected; a NOTE comment (like review-agent.ts
  and qa-fix-agent.ts) must be added to the invocation guidance.

**Q2: Acceptance-path frontmatter write mechanism**

- **User Decision**: Extend `storyEditTool` — add `storyEditTool` to the agent's tools list AND
  add a new Task 0 subtask to extend `story-edit.ts` with a
  `frontmatterFields: Record<string, string>` parameter for writing arbitrary acceptance-path
  fields. Keeps the write surface controlled and testable.
- **Impact**: Task 0 must be added to the story; the tools list in Task 3 and Dev Notes must include
  `storyEditTool`; the story-edit.ts extension must be specified as a prerequisite subtask.

**Q3: `checkAcTraceability` `prDiff` source**

- **User Decision**: Scope to story document only — remove the `prDiff` parameter. AC traceability
  checks that all Task checkboxes are `[x]` (completed), every AC maps to at least one completed
  task, and Dev Notes confirms implementation coverage.
- **Impact**: Task 2 `checkAcTraceability` signature changes to `checkAcTraceability(story)`;
  Dev Notes must clarify the scoped check.

---

## 1. Template Structure Compliance

**Status:** PASS

### Issues

#### Optional

- QA Handoff section contains template placeholder text (`[Date]`, `[Name]`, `[branch-name]`,
  `[Developer: ...]`) — appropriate for a Draft story; no action required until implementation
  completes.

### Recommendations

No structural changes needed. All required sections are present; Change Log is populated; file
naming (`story.9.5.finalise-agent.md`) is correct.

---

## 2. Epic Alignment

**Status:** ALIGNED

Story ACs 1–4 comprehensively implement the epic's single combined AC:
- Epic: five-dimension fan-out + accept only when all PASS + PASS/WAIVED gate → **AC1 + AC2** ✓
- Epic: produces DoD body for marker-keyed idempotent upsert PR comment → **AC3** ✓
- Epic: carries `prNumber` for Document-link re-point + writes `completed_date`/`updated` → **AC4** ✓
- Epic: ADR 0001 boundary (deterministic stage posts comment, agent holds no tracker tools) →
  enforced throughout ✓

Integration Verification (IV1–IV5) covers the epic's "complete-DoD + PASS-gate accepted" and
"DoD-gap / FAIL-gate halted" requirements plus the re-finalise idempotency test.

### Issues

None.

---

## 3. Technical Accuracy

**Status:** ISSUES FOUND

### Issues

#### Important

- **`structuredOutput` as Agent constructor field**: The API Specifications section shows:
  ```ts
  new Agent({ id: 'finalise-agent', name: 'Finalise Agent', instructions, model,
    structuredOutput: { schema: finaliseOutputSchema }, tools })
  ```
  But per every existing agent in the codebase (review-agent.ts NOTE, qa-fix-agent.ts NOTE 1,
  qa-story-agent.ts NOTE 1), `structuredOutput` is a `.generate()` / `.stream()` execution option
  — **NOT** an `Agent` constructor field. The constructor takes only
  `{ id, name, instructions, model, tools }`.
  - **Location:** Dev Notes §API Specifications "Construction" entry; Task 3 last bullet
  - **Recommendation:** Correct to match the established pattern — per user decision Q1.

- **`await result.object` throughout**: AC1, API Spec "Invocation", and Task 3 all use
  `await result.object`, but Story 9.4 explicitly states "(read via `result.object` — synchronous
  property, not a Promise)" and the codebase confirms this. `await` on a plain object is a no-op
  but the pattern is incorrect and inconsistent.
  - **Location:** AC1 description; Dev Notes §API Specifications "Invocation"
  - **Recommendation:** Change to `result.object` — per user decision Q1.

- **`jsonPromptInjection: true` not mentioned**: Stories 9.3 and 9.4 both document (in NOTE 2)
  that `jsonPromptInjection: true` is required when using Gemini models with `structuredOutput` —
  omitting it causes a "Function calling + structured output not supported" error. Story 9.5 does
  not reference this required option.
  - **Location:** Dev Notes §API Specifications "Invocation"
  - **Recommendation:** Add `jsonPromptInjection: true` to the `.generate()` call-site options and
    a NOTE 2 matching the qa-fix-agent / qa-story-agent pattern — per user decision Q1.

- **`storyStatusTool` described as "write surface"**: Dev Notes §Acceptance-path frontmatter writes
  says "via the standard `storyStatusTool` write surface" but `storyStatusTool` is read-only
  (`id: 'read-story-status'`). The actual write tool is `storyEditTool`.
  - **Location:** Dev Notes §Acceptance-path frontmatter writes (last paragraph)
  - **Recommendation:** Change reference to `storyEditTool` write surface.

#### Optional

- **Model claim understates the pattern**: "weatherAgent precedent is `google/gemini-2.5-flash`"
  implies a single model string, but `weatherAgent` uses `agentModelConfig` — a fallback chain
  `[{ model: 'google/gemini-2.5-flash', maxRetries: 4 }, { model: 'google/gemini-3.5-flash',
  maxRetries: 4 }]`. Story 9.5 should reference `agentModelConfig` (the shared model-config
  module) rather than a single string.
  - **Location:** Dev Notes §API Specifications "Model"; Task 3 first bullet
  - **Recommendation:** Reference `agentModelConfig` from `../model-config` (same import as
    review-agent.ts, qa-fix-agent.ts).

### Recommendations

1. **Correct API Specifications "Construction"** — remove `structuredOutput` from constructor;
   show only `{ id, name, instructions, model, tools }`.
2. **Correct API Specifications "Invocation"** — move `structuredOutput` to call-site option,
   change `await result.object` → `result.object`, add `jsonPromptInjection: true`.
3. **Add NOTE 1 and NOTE 2** — mirror the pattern in review-agent.ts / qa-fix-agent.ts.
4. **Fix "storyStatusTool write surface"** → "storyEditTool write surface".
5. **Reference `agentModelConfig`** — replace single-string model mention.

---

## 4. Completeness & Gaps

**Status:** GAPS FOUND (CRITICAL)

### Issues

#### Critical

- **`storyEditTool` missing from tools list AND `story-edit.ts` lacks acceptance-path frontmatter
  write support**: The acceptance path (AC2/IV1) must write `completed_date`, `updated`, and
  `pr_number` to the story frontmatter, but:
  (a) `storyEditTool` is absent from the agent's tools list — only
  `{ alwaysLoadContextTool, storyStatusTool, artifactVerificationTool, qaCycleTool }` are
  listed.
  (b) `story-edit.ts` `applyPromotion()` only writes the `status:` field; it has no mechanism
  for `completed_date`, `updated`, or `pr_number`.
  
  Without a write path for these three fields, the acceptance path (Tasks 3 and 5, ACs 2 + 4,
  IV1) cannot be implemented.
  
  **Resolution (per user decision Q2):** Add a new **Task 0** to extend `story-edit.ts` with a
  `frontmatterFields: Record<string, string>` parameter; add `storyEditTool` to the agent's
  tools list in Task 3 and Dev Notes §File Locations / §API Specifications.
  - **Impact:** Blocks the acceptance path entirely without this fix.

#### Important

- **`checkAcTraceability(story, prDiff)` — `prDiff` source undefined**: Task 2 defines
  `checkAcTraceability(story, prDiff)` porting the source `finalise-dod-ac-prompt` which reads
  a `<DIFF_FILE>`. But `finaliseAgent` has no git/diff tool and the story states "no sandbox
  handle required". There is no mechanism to populate `prDiff`.
  - **Resolution (per user decision Q3):** Remove `prDiff`. Scope AC traceability to story
    document: verify all Task checkboxes are `[x]`, every AC maps to at least one completed
    task, and Dev Notes confirms implementation coverage.
  - **Location:** Task 2 bullet 1; Dev Notes §(implicit in five-dimension description)

- **No story unit tests cover `checkAcTraceability`**: Task 1 and Task 2 specify unit tests for
  `evaluateAcceptance`, `dodDimensionResultSchema`, `buildDodBody`, and `checkNfrValidation`
  but `checkAcTraceability`, `checkSecurity`, `checkCompliance`, and `checkDocs` have no unit
  test specification.
  - **Impact:** Four helper functions are unverified by the spec; only `checkNfrValidation`
    has test coverage specified (Task 2 third bullet).
  - **Recommendation:** Add test specifications for the four ported dimension helpers in Task
    1's `finalise-output.spec.ts` entry (even if coverage is lighter than `checkNfrValidation`).

---

## 5. Consistency & Conflicts

**Status:** CONFLICTS FOUND (minor)

### Issues

#### Important

- **`result.object` pattern inconsistency with Story 9.4**: Story 9.4 (accepted) explicitly
  documents "`result.object` — synchronous property, not a Promise". Story 9.5 uses
  `await result.object` throughout, contradicting the established in-codebase pattern and the
  accepted predecessor story.
  - **Recommendation:** Align with 9.4's wording — already addressed under Q1.

#### Optional

- **"write surface" attribution**: Dev Notes §Acceptance-path frontmatter writes refers to the
  "standard `storyStatusTool` write surface" in the closing sentence. `storyStatusTool` is
  read-only; the write surface is `storyEditTool`. Already addressed under Technical Accuracy.

---

## 6. Quality & Clarity

**Clarity Scores:**

| Dimension | Score |
|-----------|-------|
| Story Statement | 9/10 |
| Acceptance Criteria | 8/10 |
| Tasks / Subtasks | 9/10 |
| Dev Notes | 9/10 |
| Testing Guidance | 9/10 |

**Overall Clarity:** 8.8/10

Story 9.5 is the most technically complete story in this epic. The five-dimension fan-out
rationale, the WAIVED path precision, the ADR 0001 boundary enforcement, the re-finalise
idempotency, and the acceptance decision matrix are all clearly documented. The Mermaid
flowchart accurately depicts the accept/halt branching. The throwaway harness fixtures are
concrete and actionable.

### Issues

#### Optional

- **AC1 density**: AC1 is a very long single criterion covering the five-dimension fan-out,
  `structuredOutput` shape, four ported dimensions, and the new NFR dimension. It reads
  correctly but is cognitively dense. Consider a light split (e.g., "five dimension fan-out"
  as a sub-list) for readability — no structural change required.

---

## 7. Previous Story Context

**Status:** CONSISTENT

Story 9.5 correctly references and builds on Story 9.4 (`qaFixAgent`):
- Follows the same construction pattern (`new Agent` + `agentModelConfig` + pure core module)
- Re-uses `blocker` shape from `story.9.4.qa-fix-agent.md §Data Models`
- Inherits the `test-runner-strip-types-constraints` memory rule (pure module with no
  `@mastra/core` imports)
- Correctly identifies `qaCycleTool`, `artifactVerificationTool`, `alwaysLoadContextTool`,
  `storyStatusTool` as the re-used tool layer from 9.1–9.4

No continuity issues found.

---

## 8. Summary of Recommendations

### Must Fix (Critical) — 1 issue

1. ✅ **Add Task 0 — extend `storyEditTool` for acceptance-path frontmatter writes**
   - Add a prerequisite subtask to extend `story-edit.ts` with
     `frontmatterFields: Record<string, string>` (accepted-path fields:
     `completed_date`, `updated`, `pr_number`).
   - Add `storyEditTool` to the agent's tools list in Task 3 and to Dev Notes §File Locations /
     §API Specifications "Construction".
   - Fix the "storyStatusTool write surface" reference in Dev Notes §Acceptance-path
     frontmatter writes.

### Should Fix (Important) — 4 issues

1. ✅ **Correct API Specifications**: move `structuredOutput` from constructor to `.generate()`
   call-site; add `jsonPromptInjection: true`; change `await result.object` → `result.object`;
   add NOTE 1 + NOTE 2 matching the qa-fix-agent pattern.
2. ✅ **Fix `checkAcTraceability` signature**: remove `prDiff` parameter; scope check to story
   document (Task checkboxes, AC-to-task mapping, Dev Notes confirmation).
3. ✅ **Update AC1**: change `await result.object` → `result.object` for consistency.
4. ✅ **Add unit test specs** for `checkAcTraceability`, `checkSecurity`, `checkCompliance`,
   `checkDocs` in the Task 2 `finalise-output.spec.ts` bullet (light coverage is fine).

### Consider (Optional) — 2 items

1. **Reference `agentModelConfig`** — replace "weatherAgent precedent is
   `google/gemini-2.5-flash`" with "use `agentModelConfig` from `../model-config`" in Task 3
   and API Specifications "Model".
2. **AC1 light split** — break the dense AC1 into a sub-list for readability.

---

## Implementation Readiness Assessment

**Score:** 7/10

**Scoring Breakdown:**

| Dimension | Score | Notes |
|-----------|-------|-------|
| Template Compliance | 9/10 | All sections present; correct naming |
| Epic Alignment | 9/10 | ACs comprehensively implement epic requirements |
| Technical Accuracy | 6/10 | API spec wrong (structuredOutput constructor/await); storyStatusTool mis-labelled as write tool |
| Completeness | 6/10 | Critical: acceptance-path write mechanism unspecified; Important: prDiff undefined, missing helper unit tests |
| Consistency | 7/10 | `result.object` contradicts story 9.4; storyStatusTool write surface attribution |
| Quality & Clarity | 9/10 | Extremely detailed; Mermaid diagram accurate; throwaway harness fixtures concrete |
| Previous Story Context | 9/10 | Correctly builds on 9.4; no continuity breaks |

**Overall:** 7.0/10

**Confidence Level for Successful Implementation:** Medium (becomes High after fixes applied)

**Recommendation:**

⚠️ **NEEDS REVISION**: The story design and approach are fundamentally sound. Three targeted fixes
are required before implementation:
1. Add Task 0 (extend `storyEditTool` for acceptance-path fields) + add `storyEditTool` to tools list
2. Correct the API Specifications invocation pattern (structuredOutput, await, jsonPromptInjection)
3. Fix `checkAcTraceability` to remove `prDiff` and scope to story document

After these revisions, the story is ready for development.

---

## Next Steps

Address the following before implementation:

1. Add Task 0 specifying `story-edit.ts` extension + add `storyEditTool` to the tools list
2. Fix API Spec "Construction" and "Invocation" to match the established call-site pattern
3. Add NOTE 1 / NOTE 2 (matching qa-fix-agent.ts) in the Invocation example
4. Change `await result.object` → `result.object` in AC1 and API Spec
5. Fix `checkAcTraceability(story, prDiff)` → `checkAcTraceability(story)` throughout
6. Add light unit test spec entries for the four ported dimension helpers

Run `/review-story` again after applying these fixes, or proceed to `/develop` once revisions
are applied.

---

## Review Metadata

- **Reviewer:** Review-Story Agent (interactive)
- **Review Date:** 2026-06-09
- **Review Depth:** Standard
- **Story File:** `docs/prd/development/prd.develop-story-workflow/epics/epic.9.functional-agents/stories/story.9.5.finalise-agent/story.9.5.finalise-agent.md`
- **Parent Epic:** `docs/prd/development/prd.develop-story-workflow/epics/epic.9.functional-agents/epic.9.functional-agents.md`
- **Architecture Docs Consulted:**
  - `docs/architecture/decisions/adr.0001.pipeline-lifecycle-and-side-effect-ownership.md`
  - `docs/architecture/concepts/coding-standards.md`
  - `src/mastra/agents/develop-story/review-agent.ts` (NOTE pattern verification)
  - `src/mastra/agents/develop-story/qa-fix-agent.ts` (NOTE 1/2 pattern verification)
  - `src/mastra/tools/develop-story/story-edit.ts` (write surface verification)
  - `src/mastra/tools/develop-story/story-status-tool.ts` (read-only confirmation)
  - `.agents/skills/finalise/references/finalise-dod-ac-prompt.md` (prDiff source check)
