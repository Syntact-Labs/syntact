# Task Review Report: Task 37 — Full-spine deterministic harness for the develop-task workflow

**Reviewed:** 2026-06-25
**Review Depth:** Thorough (codebase-verified, anti-hallucination focus)
**Task Status:** planned
**Overall Assessment:** GOOD — high accuracy, one framing correction applied

---

## Executive Summary

Task 37 is an unusually accurate, well-structured task. A thorough codebase-verification pass (two parallel Explore agents + targeted greps) confirmed the large majority of its technical claims — factory injection points, tracker no-op, agent-call funnel, helper-agent inventory, existing-harness setup patterns, lint-scoping mechanism, and the spine's terminal output shape are all correct. One substantive finding: the harness's core mechanism (`mock.module` of six helper agents under tsx) has **no precedent** in the repo, and the harness it cites to "reuse that technique" does **not** actually mock agents. That risk was already captured as Risk #2 but the body oversold the precedent.

**Critical Issues:** 0 🚨
**Important Issues:** 1 ⚠️ (resolved via Phase 0 spike + language fix)
**Optional Improvements:** 2 💡

**User Clarifications:** 1 question asked and answered
**Implementation Readiness:** 9/10
**Recommendation:** READY TO IMPLEMENT (after applied fixes)

---

## User Decisions & Clarifications

### Question Point 2: Technical & Implementation

**Q1: How should the task de-risk the unproven `mock.module` mechanism before building all 4 scenarios on it?**
- **User Decision:** Add a Phase 0 spike — prove `mock.module` neutralizes one helper agent (zero live calls) under tsx before building fixtures/scenarios; correct the "reuse that technique" framing.
- **Impact:** New Phase 0 added to both the task doc and the plan; §3 and Phase 1 language corrected to "establish a new `mock.module` pattern". Risk #2's fallback retained.

---

## 1. Template Structure Compliance

**Status:** PASS

All required sections present (Overview, Motivation, Technical Background, Scope, Breaking Changes, Implementation Plan, Files Summary, Testing Strategy, Success Criteria, Risk Assessment, Rollback Plan). Frontmatter complete: `status`, `priority: High`, `estimated_effort_hours: 8`, `risk_level: medium`, `github_issue: 248`. Filename follows `task.{n}.{descriptive-name}.md`. Body cross-reference link `[#248]` matches frontmatter. No placeholders/TBDs. Co-located plan file present and well-formed.

No issues.

---

## 2. Technical Accuracy (Anti-Hallucination)

**Status:** ACCURATE (1 drifted framing, 1 imprecise citation)
**Hallucinations Detected:** 0

### Verified accurate (no action)

| Claim | Location | Verdict |
|---|---|---|
| `createDevelopPipeline(taskDescriptor)` factory; six role agents injected at `:128-133` | `pipeline/factory/create-develop-pipeline.ts` | ✅ TRUE |
| Workflow entry calls factory | `pipelines/develop-task/develop-task-workflow.ts:14` | ✅ TRUE |
| `createPrStep` no-op returns `{ url: '' }` for no-tracker | `pipeline/steps/create-pr-step.ts` + `resolve-tracker.ts:89` | ✅ TRUE |
| `generateStructured` + `jsonStructuredOutput`; all agents funnel through it | `pipeline/agents/require-agent-object.ts` | ✅ TRUE |
| Helper agents are module singletons with schema re-exports | `surface-map-agent`, `test-triage-agent`, `loop-audit-agent`, `traceability-mapper-agent`, `pr-body-summariser-agent` | ✅ TRUE |
| `seedColdOrigin` at lines 66-84; Mastra+LibSQLStore setup | `develop-task-resume.harness.ts` | ✅ TRUE |
| `npm run harness` = `node --import tsx --test`; `npm test` strip-types excludes `*.harness.ts` | `package.json:28,18` | ✅ TRUE |
| Lint scoping: `{{changed}}` token, `failOnLint`, `dod-json` block | `gates/lint-scope.ts:14`, `state/work-item-dod.ts:38` | ✅ TRUE |
| **Terminal output shape `{ ok: true, commitHash }` / `{ ok: false, blockingIssues: [] }`** | `create-develop-pipeline.ts:80-81` | ✅ TRUE |
| `developOutputSchema` import from `agents/develop-story/develop-agent` | valid re-export of `agents/shared/develop-output` | ✅ TRUE |

### Important — drifted framing (FIXED)

- **"Reuse the existing mock technique" rests on a false premise.**
  - **Location:** §3 ("first check how `qa-loop-body-step.harness.ts` already handles `surfaceMap`/`testTriage` and reuse that technique"), Phase 1 bullet 3, plan line 39.
  - **Finding:** There is **zero** `mock.module` usage anywhere in the repo. The cited harness (`pipeline/loops/qa-loop-body-step.harness.ts`) does **not** mock helper agents — it tests the deterministic gate predicates (`runStaticGate`, `runTestRunnerGate`, `buildGateFromTestVerdict`, `runLintGate`, `buildGateFromLintVerdict`) *before* any agent fires, and deliberately avoids code paths that reach `testTriageAgent`/`traceabilityMapperAgent`.
  - **Impact:** An implementer reading "reuse that technique" would look for a mock pattern that does not exist, then discover the harness must *pioneer* `mock.module`-under-tsx — exactly the Risk #2 hazard, but mid-build instead of up front.
  - **Resolution (per user decision):** Added **Phase 0 — `mock.module` feasibility spike** (prove one helper agent is neutralized, zero live calls, before building fixtures/scenarios). Reworded the framing to "establish a new `mock.module` pattern".

### Optional — imprecise citation (FIXED)

- **`resolveTracker` line range "74-107" is imprecise.**
  - **Location:** §3 bullet 2.
  - **Finding:** `'none'` detection is in `detectProvider` (`:55-65`); `makeNoTrackerAdapter` is `:74-104`; the `noTrackerAdapter` export is `:107`; the resolution check (`provider === 'none' → makeNoTrackerAdapter`) is at `:133`. The 74-107 range covers only the adapter, not the detection.
  - **Resolution:** Citation tightened.

---

## 3. Implementation Plan Completeness

**Status:** COMPLETE

Phases are specific, file-scoped, and checkbox-driven. The co-located plan file gives concrete code skeletons (mock.module calls, stub descriptor, run.start). Effort estimate (8h) is consistent with one harness file + fixtures + 4 scenarios. Phase 0 spike added at the front so the riskiest assumption is validated before sunk cost.

### Optional — schema name precision (FIXED)
- §7 line 116 and the plan reference "qa-gate-output (QaGate)" and "qa-fix-output". The actual Zod exports are `qaGateSchema` and `qaFixOutputSchema` (the `QaGate`/`QaFixOutput` are the inferred *types*). Clarified for the implementer.

---

## 4. Consistency & Completeness

**Status:** CONSISTENT

Overview, scope, files summary, and success criteria align. Testing Strategy is appropriate for test infrastructure (two-pass determinism + no-live-call spy). Scope boundaries are crisp (no production changes; story-pipeline and live tokens explicitly deferred to task.38/39). Sibling-task cross-links are correct.

No issues.

---

## 5. Risk & Rollback Assessment

**Status:** ADEQUATE (strong)

Risk register is honest and well-prioritized. Risk #1 (incomplete helper mocking → silent live calls) is correctly rated HIGH with the determinism spy as the gate. Risk #2 (`mock.module` ESM-timing under tsx) is the one the Phase 0 spike now de-risks structurally rather than only via fallback. Rollback plan is realistic (single additive file; `it.skip` partial-ship path; forward-fix preference).

No issues beyond the framing fix already applied.

---

## Summary of Recommendations

### Must Fix (Critical) — 0
None.

### Should Fix (Important) — 1
1. ✅ Correct the "reuse that technique" framing and add a Phase 0 `mock.module` feasibility spike — *applied per user decision on Q1*.

### Consider (Optional) — 2
1. ✅ Tighten the `resolveTracker` line citation (`detectProvider:55-65`, adapter `:74-104`, check `:133`) — *applied*.
2. ✅ Use precise schema export names (`qaGateSchema`, `qaFixOutputSchema`) — *applied*.

---

## Implementation Readiness Assessment

**Score:** 9/10

- Template Compliance: 10/10
- Technical Accuracy: 9/10 (one framing drift + one imprecise citation, both fixed)
- Implementation Clarity: 9/10
- Consistency: 10/10
- Risk Management: 9/10 (now structurally de-risked via Phase 0)

**Confidence Level for Successful Implementation:** High

**Recommendation:** ✅ **READY TO IMPLEMENT**

**Justification:** Claims are codebase-verified; the only substantive gap (an unproven core mechanism dressed as a reuse) is resolved by a front-loaded spike, so the riskiest assumption is validated before the bulk of the work.

---

## Next Steps

Task is ready for implementation. Developer should:
1. Execute Phase 0 first — prove `mock.module` neutralizes one helper agent under tsx (zero live calls). If it fails, pivot to the Risk #2 fallback before building scenarios.
2. Proceed through Phases 1–3, building stubs via `.parse()`-ing real schemas so drift fails at author time.
3. Verify `npm run typecheck`, `npm run lint`, `npm test`, `npm run harness` all green.

---

## Review Metadata

- **Reviewer:** Claude (review-task skill)
- **Review Date:** 2026-06-25
- **Review Depth:** Thorough
- **Task File:** docs/tasks/task.37.develop-task-fullspine-harness/task.37.develop-task-fullspine-harness.md
- **Verification:** 2 parallel Explore agents + targeted greps against `src/mastra/pipeline/**`, `src/mastra/pipelines/develop-task/**`, `package.json`
</content>
</invoke>
