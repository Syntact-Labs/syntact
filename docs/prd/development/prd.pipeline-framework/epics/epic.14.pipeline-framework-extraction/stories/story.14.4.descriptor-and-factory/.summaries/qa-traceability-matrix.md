# QA Traceability Matrix

**Story**: story.14.4.descriptor-and-factory.md
**Generated**: 2026-06-15

| Criterion | Spec files | Src files | Coverage | Uncertainty |
|-----------|-----------|-----------|----------|-------------|
| AC1: WorkItemDescriptor contract defined with full FR2 shape | `pipeline/descriptor/work-item-descriptor.ts` (inline assertions) | `pipeline/descriptor/work-item-descriptor.ts` | full | — |
| AC2: createDevelopPipeline(descriptor) assembles the full spine | `pipeline/factory/create-develop-pipeline.ts` (tsc verified); `pipelines/develop-story/develop-story-workflow.spec.ts` | `pipeline/factory/create-develop-pipeline.ts`; `pipeline/steps/create-branch-step.ts`; `pipeline/loops/develop-loop-body-step.ts`; `pipeline/loops/qa-loop-body-step.ts`; `pipeline/steps/finalise-step.ts`; `pipeline/steps/commit-step.ts` | full | Factory assembly verified by tsc + harnesses; no direct spec file for factory (core imports verified by workflow harnesses) |
| AC3: developStoryWorkflow re-expressed with unchanged public surface | `pipelines/develop-story/develop-story-workflow.spec.ts` | `pipelines/develop-story/develop-story-workflow.ts`; `pipelines/develop-story/story-descriptor.ts`; `src/mastra/index.ts` | full | Workflow id, input schema, and registration verified at runtime (IV2) |
| IV1: All 57 specs + 12 harnesses pass unchanged (assertions unedited) | All spec files under `src/mastra/**/*.spec.ts` (57 files, 667 test cases); All harness files under `src/mastra/**/*.harness.ts` (12 files) | All source files imported by specs/harnesses | full | Assertions verified unedited in diff; test runner output shows 667 specs pass, 12 harnesses pass |
| IV2: index.ts registers same developStoryWorkflow handle (NFR5) | Inspection of `src/mastra/index.ts` import/export; workflow id assertion in `develop-story-workflow.ts` | `src/mastra/index.ts`; `src/mastra/pipelines/develop-story/develop-story-workflow.ts` | full | Path-only edit to index.ts; workflow id confirmed `develop-story-workflow` at runtime; registration entry byte-identical |
| IV3: E2E harness produces identical artifacts, gate payloads, and loop/halt outcomes | `pipeline/workspace/resume-run.harness.ts`; `pipeline/workspace/resume-gate.harness.ts`; `pipeline/gates/approval-gate-step.harness.ts`; `pipeline/gates/on-halt-gate-step.harness.ts`; `workflows/develop-story/pre-finalise-gate.harness.ts`; `workflows/develop-story/qa-clarifications-gate.harness.ts`; `workflows/develop-story/review-clarifications-gate.harness.ts`; `tools/develop-story/bug-report.harness.ts` | `pipeline/factory/create-develop-pipeline.ts`; `pipeline/gates/approval-gate-step.ts`; `pipeline/gates/on-halt-gate-step.ts`; `pipeline/workspace/resume-run.ts`; `pipeline/loops/develop-loop-check.ts`; `pipeline/loops/qa-loop-check.ts` | full | Byte-equivalence verified by 12 harnesses run green (12 pass, 0 fail); state-driven steps reproduced verbatim from inline assembly; suspend/resume payloads identical per IV3 oracle harnesses |

---

**Coverage Summary**:
- Full: 6/6 criteria
- Partial: 0/6
- None: 0/6
- Integration: 0/6

**Key Assertions**:
1. **AC1** — `WorkItemDescriptor` is defined with the exact FR2 shape (kind, artifactNaming, branchStrategy, statusLifecycle, writableSections, resolveStep, agents); no story-specific imports in the contract module.
2. **AC2** — `createDevelopPipeline(descriptor)` wires Phase -1 (provision), Phase 0 (resolve/lite-mode/resume gate), Stages 1–8 (branch, review, develop-loop, PR, QA-loop, finalise, commit); all verb-parameterized step factories consume descriptor fields; factory never imports story modules.
3. **AC3** — `developStoryWorkflow = createDevelopPipeline(storyDescriptor)` with workflow id `develop-story-workflow`, input schema `developStoryInputSchema`, and registration handle unchanged; old inline-assembled workflow deleted (no shim).
4. **IV1** — All 57 spec files (667 test cases) + 12 harness files pass with assertions unedited; `tsc --noEmit` clean.
5. **IV2** — Mastra server invokes workflow identically: same id, input schema, run/resume entrypoints; registration set byte-identical (path-only import edit to index.ts).
6. **IV3** — E2E harness runs (resume-run, resume-gate, gate harnesses, pre-finalise, bug-report) produce identical artifacts, state transitions, suspend/resume payloads, and HALT outcomes vs. pre-extraction; MAX_ITER/MAX_QA_CYCLES bounds preserved.

