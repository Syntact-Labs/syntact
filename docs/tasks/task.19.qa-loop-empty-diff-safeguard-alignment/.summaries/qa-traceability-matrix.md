# QA Traceability Matrix

**Task**: task.19.qa-loop-empty-diff-safeguard-alignment.md
**Generated**: 2026-06-20

| Criterion | Spec files | Src files | Coverage | Uncertainty |
|-----------|-----------|-----------|----------|-------------|
| SC1: The "qa-empty-diff / unfixable" HALT can only fire after `qaFixAgent` has run and produced no edits. | `src/mastra/pipeline/loops/qa-loop-diff.spec.ts` | `src/mastra/pipeline/loops/qa-loop-body-step.ts` (lines 711-725), `src/mastra/pipeline/loops/qa-loop-diff.ts` | full | — |
| SC2: No legitimate cycle-1 fix is pre-empted by a clean-tree pre-check. | `src/mastra/pipeline/loops/qa-loop-diff.spec.ts` (case a: lines 104-117) | `src/mastra/pipeline/loops/qa-loop-body-step.ts` (Step 8b location inside !skipToCommit, line 719) | full | — |
| SC3: The qa-fix resume (`skipToCommit`) path commits its first-pass diff without a false "unfixable" HALT. | `src/mastra/pipeline/loops/qa-loop-diff.spec.ts` (structural placement + skipToCommit block guard) | `src/mastra/pipeline/loops/qa-loop-body-step.ts` (line 717-718 comment, Step 8b inside !skipToCommit block) | full | — |
| SC4: `npm test` green (incl. the new empty-diff cases); `tsc --noEmit` clean; `biome lint` clean on changed files. | `src/mastra/pipeline/loops/qa-loop-diff.spec.ts` (10 tests: 7 unit + 3 integration) | `src/mastra/pipeline/loops/qa-loop-body-step.ts`, `src/mastra/pipeline/loops/qa-loop-diff.ts` | full | — |
| SC5: Change is contained to `qa-loop-body-step.ts` + new pure helper `qa-loop-diff.ts` + new test `qa-loop-diff.spec.ts`; the no-op detection uses a **doc+report-excluded** git diff. | `src/mastra/pipeline/loops/qa-loop-diff.spec.ts` | `src/mastra/pipeline/loops/qa-loop-body-step.ts` (lines 179-191: hasWorkingDiff signature + implementation), `src/mastra/pipeline/loops/qa-loop-diff.ts` (buildDiffPathspecs helper) | full | — |
| SC6: Develop-story behaviour byte-equivalent (existing harness/specs green); no skill or reference-doc edits. | Build/integration test suites (develop-story workflow) | `src/mastra/pipeline/loops/qa-loop-body-step.ts` (shared step, default excludePaths=[] → byte-equivalent whole-tree diff) | partial | Develop-story harness integration confirmed green in implementation record; no explicit regression test isolated in .spec.ts files reviewed |
| SC7: No doc naming-convention violations introduced. | — | `src/mastra/pipeline/loops/qa-loop-diff.ts`, `src/mastra/pipeline/loops/qa-loop-diff.spec.ts` | full | — |
