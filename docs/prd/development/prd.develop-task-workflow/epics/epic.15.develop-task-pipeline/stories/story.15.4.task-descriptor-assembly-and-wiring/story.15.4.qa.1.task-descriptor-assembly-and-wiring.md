# QA Report: Story 15.4 — Task agent fragments, descriptor assembly, factory wiring & registration

**Epic**: epic.15.develop-task-pipeline
**Story**: 15.4
**QA Engineer**: QA Story Agent (develop-story pipeline, Step 5)
**Testing Completed**: 2026-06-17
**Status**: PASS

---

## Executive Summary

Story 15.4 converges the develop-task pipeline: generalizes the shared instruction templates (FR8), assembles `taskDescriptor`, wires `developTaskWorkflow`, registers it additively, and generalizes cold-resume (E4) + the dev-record write surface (FR9(b)). All 8 acceptance criteria are implemented and verified. The defining risk — perturbing the byte-equivalent develop-story path — is mitigated and **proven** by the unchanged `instruction-templates.spec.ts` and `dev-record.spec.ts` baselines staying green. Gate: **PASS** (quality score 95).

## Review Methodology

Direct-tools review (the adaptive strategy's app-specific parallel agents — accessibility / Expo Router / financial types — are not applicable to this Mastra/TypeScript backend pipeline change). Evidence base: the full automated suite, typecheck, build, runtime workflow-registration check, and the caller-supplied traceability matrix (`.summaries/qa-traceability-matrix.md`, 8 ACs mapped).

## Acceptance Criteria Status

| AC  | Status  | Evidence |
| --- | ------- | -------- |
| AC1 — templates generalized + `taskAgentFragments` | ✅ PASS | `AgentInstructionFragments` gained `workItemNoun`/`criteriaLabel`/`reviewDimensionLabels`/`sectionLabels`; builders interpolate them; story baselines byte-identical (6/6 green); task-noun cases green. |
| AC2 — six task agents | ✅ PASS | `pipelines/develop-task/agents/*-task-agent.ts` built from shared builders, distinct ids, reused tools, unchanged output schemas; `mastra build` green. |
| AC3 — `taskDescriptor` assembled | ✅ PASS | `task-descriptor.ts` composes 15.1–15.3 seams + agents + schema seam; typecheck clean; leaf-module spec green; imports `pipelines/`→`pipeline/` only. |
| AC4 — `developTaskWorkflow` via factory | ✅ PASS | Runtime check: `getWorkflow('developTaskWorkflow').id === 'develop-task-workflow'`; factory unmodified beyond the 15.1 seam. |
| AC5 — additive registration + cold-resume | ✅ PASS | `index.ts` additive (`developStoryWorkflow` untouched); E4 `workItemBranch ?? storyBranch` in resume-run/resume-readiness; `ResumeError` neutralized; resume-readiness task-branch spec green. |
| AC6 — FR9(b) enforced | ✅ PASS | (a) workspace-path-guard unmodified; (b) `isWritableSection(allowed?)` + `normalizeSections` (case-normalized) + `DevRecordConfig` + requestContext seam; story set default ⇒ byte-equivalent; task-section + Title-Case specs green. |
| AC7 — new strip-types-safe specs | ✅ PASS | `task-agent-fragments.spec.ts`, `task-descriptor.spec.ts`, instruction-templates task-noun cases, dev-record task-section/case-norm cases, resume-readiness work-item-branch case. |
| AC8 — no regression, type-clean, both register | ✅ PASS | 740 tests, 0 failures; `tsc --noEmit` clean; `mastra build` green; both workflows resolve with correct ids. |

## NFR Compliance Assessment

- **Security**: PASS — NFR8 preserved; `ResumeError` neutralized but secret-free; no new secrets; tool reads only neutral requestContext keys.
- **Performance**: PASS — pure string/schema assembly; shared spine/loops reused unchanged.
- **Reliability**: PASS — all generic-layer edits default to story values (baselines green); additive registration.
- **Maintainability**: PASS — single-source fragments; layering preserved; new specs; one documented forward item (FR9(b) resume-path) explicitly scoped to 15.5.

## Issues Found

None blocking. One forward-looking recommendation (non-blocking, scoped to 15.5): harden the FR9(b) task write-surface on **cold resume** — `resolveTaskStep` publishes `docWritableSections`/`docHeadings` on the forward run only; on cold resume the engine re-enters at the suspended step, so the dev-record tool would default to story headings for a task. Does not affect 15.4 (forward dogfood). See gate `recommendations.future`.

## Test Artifacts

- Full suite: `node --experimental-strip-types --test "src/**/*.spec.ts"` → 740 pass / 0 fail.
- `./node_modules/.bin/tsc --noEmit` → clean.
- `./node_modules/.bin/mastra build` → Build successful.
- Runtime: `mastra.getWorkflow('developStoryWorkflow'|'developTaskWorkflow')` → correct ids.

## Final Assessment

**Gate Status**: PASS (quality score 95/100)
**Deployment Recommendation**: APPROVED — merge the story PR into the epic branch.

**Gate File**: `story.15.4.gate.1.task-descriptor-assembly-and-wiring.yml` (co-located)
