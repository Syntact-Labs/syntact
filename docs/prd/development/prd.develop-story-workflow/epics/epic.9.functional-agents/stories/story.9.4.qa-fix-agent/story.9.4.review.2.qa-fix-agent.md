# Story Validation Report: Story 9.4 — `qaFixAgent` — targeted fixes per the gate

**Validated:** 2026-06-09
**Validation Depth:** Standard
**Story Status:** Draft
**Verdict:** ✅ GO
**Implementation Readiness Score:** 9/10

---

## Executive Summary

Story 9.4 (`qaFixAgent`) is well-specified and implementation-ready. All technical claims are verified against the codebase (qa-story-agent.ts, model-config.ts, sandbox.ts, run-tests-tool.ts), all 4 ACs and 4 IVs are covered by tasks, and the API patterns (structuredOutput at call-site, result.object synchronous, jsonPromptInjection required) match the sibling-agent implementations established by stories 9.1–9.3. This is a second validate pass after review.1 fixes were applied; the story now scores GO with no blocking issues.

**Critical Issues:** 0 🚨
**Important Issues:** 0 ⚠️
**Optional Improvements:** 2 💡

**Confidence Level for Successful Implementation:** High

---

## Verdict Justification

Score 9/10, zero Critical issues → GO. All important issues from review.1 were resolved: structuredOutput call-site pattern, result.object sync property, jsonPromptInjection requirement, agentModelConfig import, and Dev Agent Record stub are all correctly present. No new issues discovered.

---

## Scoring Breakdown

| Dimension | Score | Notes |
|-----------|-------|-------|
| Template Compliance | 10/10 | All sections present, Dev Agent Record stub added post-review.1, github_issue: 90 linked, correct file naming |
| Epic Alignment | 10/10 | ACs map exactly to epic 9.4 spec; AC1–AC4 and IV1–IV4 aligned with epic requirements |
| Technical Accuracy | 9/10 | All claims verified against codebase: agentModelConfig, structuredOutput call-site, result.object (sync), jsonPromptInjection, runRepoCommand NFR9 seam — all confirmed |
| Completeness | 9/10 | All ACs covered by tasks, specific file locations, clear testing guidance, effort estimate present |
| Consistency | 9/10 | Priority order consistent across AC1, Data Models, Task 1 subtask, and Mermaid diagram |
| Quality & Clarity | 9/10 | ACs are specific and measurable, tasks are actionable with AC mappings, no vague criteria |
| Previous Story Continuity | 10/10 | Explicitly builds on 9.1–9.3 patterns; clarificationSchema reuse, model config, sandbox seam all correctly referenced |

**Overall:** 9.4/10 (rounded to 9/10)

---

## 1. Template Structure Compliance — PASS

All required sections present: Status, Story Statement, ACs, Integration Verification, Tasks/Subtasks, Dev Notes (including Data Models, API Specifications, File Locations, Testing Requirements, Manual Testing Steps, Sequence), Dev Agent Record, QA Handoff, QA Report, Bug Reports, Change Log. File naming follows `story.9.4.qa-fix-agent.md` convention. `github_issue: 90` present and verified.

---

## 2. Epic Alignment — ALIGNED

Story 9.4's scope precisely matches the epic's Story 9.4 definition. AC1 (gate ingestion + priority fix order + structured output), AC2 (sandbox-bound NFR9), AC3 (clarifications output same shape as 9.1/9.3), AC4 (D1 autonomous recording) all align with epic requirements. Dependencies on epic.6, epic.7, and story.9.3 correctly declared in frontmatter and cross-referenced in Dev Notes.

---

## 3. Technical Accuracy — ACCURATE

Verified against codebase:
- `agentModelConfig` exported from `src/mastra/agents/model-config.ts` ✅
- `structuredOutput` as `.generate()` call-site option (not constructor field) — matches `qa-story-agent.ts` NOTE 1 ✅
- `result.object` synchronous (not a Promise) — confirmed in `qa-story-agent.ts` NOTE 2 ✅
- `jsonPromptInjection: true` required for Gemini — confirmed ✅
- `runRepoCommand(sandbox, ...)` seam in `sandbox.ts` ✅
- `requestContext.get('sandbox')` pattern used in `run-tests-tool.ts` ✅
- `src/mastra/index.ts` `agents:` block ready for additive entry ✅
- `qa-fix-agent.ts` and `qa-fix-output.ts` do not yet exist — story correctly describes new files ✅

---

## 4. Completeness & Gaps — COMPLETE

All 4 ACs covered:
- AC1 → Task 1 (schema + prioritizeIssues) + Task 3 (agent instructions)
- AC2 → Task 2 (sandbox edit seam) + Task 3 (routing through runRepoCommand)
- AC3 → Task 1 (clarificationSchema) + Task 3 (clarifications contract)
- AC4 → Task 1 (D1 recording) + Task 3 (FR19 encoding)

All 4 IVs covered: IV1–IV3 by Task 5 (throwaway harness), IV4 by Task 4 (registration) + Task 6 (regression gate).

File locations specific. Testing guidance precise (node:test, strip-types safe). effort_hours: 4 present.

---

## 5. Consistency & Conflicts — CONSISTENT

Priority order cross-checked:
- AC1: `high severity → NFR FAIL → medium severity → NFR CONCERNS → low severity` ✅
- Data Models: `high severity → items where nfr_validation has a FAIL → medium severity → items where nfr_validation has CONCERNS → low` ✅
- Task 1 subtask: `high severity first, then NFR FAIL alignment, then medium, then low` ✅
- Mermaid: `high → NFR FAIL → medium → NFR CONCERNS → low` ✅

No internal contradictions detected.

---

## 6. Quality & Clarity

- Story Statement: 9/10 — clear role/action/benefit
- Acceptance Criteria: 9/10 — specific, measurable, testable; `out.filesModified.length ≥ 1` style assertions ✅
- Tasks/Subtasks: 9/10 — actionable, AC-mapped, specific file paths
- Dev Notes: 9/10 — comprehensive technical context
- Testing Guidance: 9/10 — precise (strip-types constraint, node:test, fixtures described)

### Optional Improvements

1. **`clarificationSchema` consolidation note** — Task 1 says "define it here and note the consolidation for the wiring epic" if 9.1/9.3 haven't landed. A consolidation task or note in the Implementation Roadmap would help track this. Low severity.
2. **Task 5 fixture path** — the harness uses `/tmp/syntact-fix-fixture/` as example; noting that the fixture must be a real clone (not a stub) would preempt an IV1 failure. Very low severity.

---

## 7. Previous Story Context — CONSISTENT

Story explicitly builds on 9.1–9.3 patterns:
- `clarificationSchema` same shape as stories 9.1 and 9.3
- `agentModelConfig` import matches all three sibling agents
- `sandbox.ts` + `runRepoCommand` seam established in 9.2/9.3
- Dev Notes "Previous Story Insights" section comprehensively captures continuity constraints

---

## Summary of Findings

### Must Fix (Critical) — 0

None.

### Should Fix (Important) — 0

None.

### Consider (Optional) — 2

1. Add a note about `clarificationSchema` consolidation tracking for when 9.1/9.3 have both landed.
2. Clarify that Task 5 throwaway fixture requires a real clone, not a stub directory.

---

## Next Steps

**GO:** Story ready for implementation. Run `/develop` to begin.

---

## Validation Metadata

- **Mode:** validate-and-apply (APPLY=true — invoked by develop-story orchestrator)
- **Validation Date:** 2026-06-09
- **Validation Depth:** Standard
- **Story File:** `docs/prd/development/prd.develop-story-workflow/epics/epic.9.functional-agents/stories/story.9.4.qa-fix-agent/story.9.4.qa-fix-agent.md`
- **Parent Epic:** `docs/prd/development/prd.develop-story-workflow/epics/epic.9.functional-agents/epic.9.functional-agents.md`
- **Architecture Docs Consulted:** `src/mastra/agents/develop-story/qa-story-agent.ts`, `src/mastra/agents/model-config.ts`, `src/mastra/tools/develop-story/run-tests-tool.ts`, `src/mastra/workspace/develop-story/sandbox.ts`, `src/mastra/index.ts`
- **Previous Review:** `story.9.4.review.1.qa-fix-agent.md` (NEEDS REVISION — all fixes applied)

---

*Generated by /review-story --validate (validate-and-apply, APPLY=true). Applied critical + important fixes (none needed — review.1 fixes already in place) and promoted status to Ready for Development.*
