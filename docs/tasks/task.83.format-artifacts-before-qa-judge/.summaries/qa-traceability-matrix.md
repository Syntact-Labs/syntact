# QA Traceability Matrix

**Task**: task.83.format-artifacts-before-qa-judge.md
**Generated**: 2026-07-07

| Criterion | Spec files | Src files | Coverage | Uncertainty |
|-----------|-----------|-----------|----------|-------------|
| SC1: `formatGeneratedArtifacts` runs before the LLM judge / `format:check` in the QA loop | `src/mastra/pipeline/loops/qa-loop-body-step.harness.ts` (Scenario G, L477–560) | `src/mastra/pipeline/loops/qa-loop-body-step.ts` (pre-judge pass L1130); `src/mastra/pipeline/workspace/format-artifacts.ts` (`formatGeneratedArtifacts` L158) | full | — |
| SC2: A format-only CONCERNS on a pipeline artifact no longer yields `concerns-unfixable` at `qaCycleCount:1` | `src/mastra/pipeline/loops/qa-loop-check.spec.ts` (+8 cases L203–330); `qa-loop-body-step.harness.ts` (Scenario G re-evaluate assert L540–556) | `src/mastra/pipeline/loops/qa-loop-check.ts` (`isGeneratedArtifactFormatConcern` L149, `FORMAT_SIGNAL` L127); `qa-loop-body-step.ts` (Step 5b guard L1326–1345, scoped via `isGeneratedArtifact`) | full | — |
| SC3: Dogfood `task.1` develop-task path accepts under both DeepSeek and Google in a live run | — | — | none | Deferred — manual real-token `dogfood:cycle --kind task`; not part of CI/deterministic harness |
| SC4: Live `dogfood:cycle --kind task` acceptance ≥ ~5/6 across a mixed-model batch | — | — | none | Deferred — manual real-token verification; no deterministic coverage |
| SC5: No added LLM token cost on the happy path (format pass is deterministic / zero-token) | `src/mastra/pipeline/loops/qa-loop-body-step.harness.ts` (Scenario G — deterministic seam, `run:null` no-op L534) | `src/mastra/pipeline/workspace/format-artifacts.ts` (`detectFormatter` L107 → no-op on `'none'`/`null`); `qa-loop-body-step.ts` (L1130 pass) | partial | Zero-token property is structural (no agent call in the format pass), not directly asserted as a token metric |
| SC6: `tsc --noEmit` clean; lint clean; full test suite green (1533 pass / 0 fail; harness green) | `src/mastra/pipeline/loops/qa-loop-check.spec.ts`; `src/mastra/pipeline/loops/qa-loop-body-step.harness.ts` | `src/mastra/pipeline/loops/qa-loop-body-step.ts`; `src/mastra/pipeline/loops/qa-loop-check.ts` | full | Suite/tsc totals are point-in-time from the implementation record; re-run to confirm |
| SC7: New step/harness specs cover the reproduce-then-fix path (`qa-loop-check.spec.ts` +8 cases; harness Scenario G) | `src/mastra/pipeline/loops/qa-loop-check.spec.ts` (L203–330, 8 `isGeneratedArtifactFormatConcern` cases); `src/mastra/pipeline/loops/qa-loop-body-step.harness.ts` (Scenario G L477–560) | `src/mastra/pipeline/loops/qa-loop-check.ts` (L149); `qa-loop-body-step.ts` (L1326–1345) | full | — |
| SC8: Runbook acceptance-path narrative updated if it referenced the old failure mode | — | `docs/runbooks/live-e2e-dogfood-run.md` (task.83 note L67) | full | Doc artifact, not code; verified present |
| SC9: Registry row for task.83 reconciles with frontmatter status | — | `docs/tasks/task-registry.md` (row 83 = 🔄 In Progress L94); task frontmatter `status: in progress` | full | Doc reconciliation; both read "in progress" |
