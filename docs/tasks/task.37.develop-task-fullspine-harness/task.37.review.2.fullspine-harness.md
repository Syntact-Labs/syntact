# Task Review Report: Task 37 — Full-spine deterministic harness for the develop-task workflow

**Reviewed:** 2026-06-25
**Review Depth:** Standard (pipeline re-review — codebase-verified anti-hallucination pass)
**Task Status:** planned → Ready for Development
**Overall Assessment:** EXCELLENT — clean validation pass; all review.1 recommendations confirmed implemented

---

## Executive Summary

This is the develop-task pipeline's Step-2 re-review of Task 37. Review.1 (2026-06-25) scored the task 9/10 READY TO IMPLEMENT after applying a Phase 0 `mock.module` feasibility spike and three framing/citation fixes. This pass re-verified every production file, export, and code anchor the task references via a parallel Explore anti-hallucination sweep: **all 10 reference groups EXIST and match reality — zero hallucinations**. No new critical or important issues surfaced. The task is promoted to `Ready for Development`.

**Critical Issues:** 0 🚨
**Important Issues:** 0 ⚠️
**Optional Improvements:** 0 💡

**User Clarifications:** 0 (autonomous pipeline re-review)
**Implementation Readiness:** 9/10
**Recommendation:** READY TO IMPLEMENT

---

## 1. Template Structure Compliance

**Status:** PASS

All required sections present. Frontmatter complete: `status`, `priority: High`, `estimated_effort_hours: 8`, `risk_level: medium`, `github_issue: 248`. Filename follows `task.{n}.{descriptive-name}.md`. Body cross-reference `[#248]` matches frontmatter. Co-located plan file present and well-formed. No placeholders/TBDs.

No issues.

---

## 2. Technical Accuracy (Anti-Hallucination)

**Status:** ACCURATE
**Hallucinations Detected:** 0

A parallel Explore agent verified all task references against the live codebase:

| Reference | Verdict |
|---|---|
| `createDevelopPipeline` factory + role-agent injection (`create-develop-pipeline.ts:106`, agents `:128-133`) | ✅ EXISTS |
| `surfaceMapAgent` (`agents/shared/surface-map-agent.ts:34`), imported `develop-loop-body-step.ts:16-18` | ✅ EXISTS |
| `testTriageAgent` (`agents/shared/test-triage-agent.ts:37`), imported in develop- + qa-loop body steps | ✅ EXISTS |
| `loopAuditAgent` (`agents/shared/loop-audit-agent.ts:38`), imported `develop-loop-body-step.ts:46` | ✅ EXISTS |
| `traceabilityMapperAgent` (`agents/shared/traceability-mapper-agent.ts:36`), imported `qa-loop-body-step.ts:25` | ✅ EXISTS |
| `prBodySummariserAgent` (`agents/shared/pr-body-summariser-agent.ts:35`), imported `create-pr-step.ts:6-7` | ✅ EXISTS |
| `resolveTracker:116`, `detectProvider:55`, `'none'` branch `:64`, `noTrackerAdapter:107`, `makeNoTrackerAdapter:74` | ✅ EXISTS |
| `generateStructured:156`, `jsonStructuredOutput:139` (`require-agent-object.ts`) | ✅ EXISTS |
| `developOutputSchema` (`develop-agent.ts:22` re-export), `qaAgentOutputSchema` (`qa-gate-output.ts:73`), `qaFixOutputSchema` (`qa-fix-output.ts:58`) | ✅ EXISTS |
| `seedColdOrigin` (`develop-task-resume.harness.ts:66-84`); gate predicates in `qa-loop-body-step.harness.ts:38-40` | ✅ EXISTS |
| `npm run harness` = `node --import tsx --test` (`package.json:28`); `npm test` strip-types excludes `*.harness.ts` (`:18`) | ✅ EXISTS |
| `engines.node >=22.13.0` (Node 22 → `node:test` `mock.module` available) | ✅ EXISTS |

The §4 stub-schema correction from the task body (use `qaAgentOutputSchema`, NOT `qaGateSchema`) is consistent with the actual exports — the qa agent emits `qaAgentOutputSchema`.

No issues.

---

## 3. Implementation Plan Completeness

**Status:** COMPLETE

Phases are specific, file-scoped, checkbox-driven. The co-located plan provides concrete code skeletons (mock.module calls, stub descriptor, run.start, 4 scenarios). Phase 0 spike front-loads the riskiest assumption. Effort (8h) is consistent.

No issues.

---

## 4. Consistency & Completeness

**Status:** CONSISTENT

Overview, scope, files summary, and success criteria align. Testing Strategy is appropriate for test infrastructure (two-pass determinism + no-live-call spy). Scope boundaries crisp (no production changes; story-pipeline and live tokens deferred to task.38/39). Sibling-task cross-links correct.

No issues.

---

## 5. Risk & Rollback Assessment

**Status:** ADEQUATE (strong)

Risk register honest and well-prioritized. Risk #1 (incomplete helper mocking → silent live calls) correctly rated HIGH with the determinism spy as the gate. Risk #2 (`mock.module` ESM-timing) structurally de-risked via Phase 0 spike. Rollback realistic (single additive file; `it.skip` partial-ship path; forward-fix preference).

No issues.

---

## Summary of Recommendations

### Must Fix (Critical) — 0
None.

### Should Fix (Important) — 0
None.

### Consider (Optional) — 0
None — all review.1 optional items already applied.

---

## Implementation Readiness Assessment

**Score:** 9/10

- Template Compliance: 10/10
- Technical Accuracy: 10/10 (all references codebase-verified, zero hallucinations)
- Implementation Clarity: 9/10
- Consistency: 10/10
- Risk Management: 9/10

**Confidence Level for Successful Implementation:** High

**Recommendation:** ✅ **READY TO IMPLEMENT**

**Justification:** All claims are codebase-verified with zero hallucinations; the riskiest assumption (`mock.module`-under-tsx) is front-loaded as a Phase 0 spike with a documented fallback. No blockers remain.

---

## Next Steps

Task is ready for implementation (Step 3 of the develop-task pipeline). Execute Phase 0 first (prove `mock.module` neutralizes one helper, zero live calls), then Phases 1–3, building stubs by `.parse()`-ing real schemas so drift fails at author time. Verify `npm run typecheck`, `npm run lint`, `npm test`, `npm run harness` all green.

---

## Review Metadata

- **Reviewer:** Claude (review-task skill, develop-task pipeline Step 2)
- **Review Date:** 2026-06-25
- **Review Depth:** Standard (re-review)
- **Task File:** docs/tasks/task.37.develop-task-fullspine-harness/task.37.develop-task-fullspine-harness.md
- **Verification:** parallel Explore anti-hallucination agent against `src/mastra/pipeline/**`, `src/mastra/pipelines/develop-task/**`, `src/mastra/agents/shared/**`, `package.json`
