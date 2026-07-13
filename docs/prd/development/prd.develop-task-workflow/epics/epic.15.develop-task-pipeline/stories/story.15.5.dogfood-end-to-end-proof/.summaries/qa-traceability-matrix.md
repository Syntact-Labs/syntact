# QA Traceability Matrix

**Story**: story.15.5.dogfood-end-to-end-proof.md
**Generated**: 2026-06-17

| Criterion | Spec files | Src files | Coverage | Uncertainty |
|-----------|-----------|-----------|----------|-------------|
| AC1: Dogfood subject (task.8) reserved, undeveloped, resolvable | `src/mastra/pipelines/develop-task/resolve-task.spec.ts` | `src/mastra/pipelines/develop-task/resolve-task.ts`; `docs/tasks/task.8.per-role-model-config/` (directory) | full | — |
| AC2: Real task driven resolve→commit by developTaskWorkflow (FR11) | — | — | none | **DEFERRED by user decision (2026-06-17)** — model-backed dogfood run of task.8 recorded separately as epic.14 abstraction eval; harness deterministic half (AC3) ships first |
| AC3: New deterministic resume harness added to suite | `src/mastra/pipelines/develop-task/develop-task-resume.harness.ts` | `src/mastra/pipelines/develop-task/develop-task-resume.harness.ts`; `src/mastra/pipeline/workspace/resume-run.ts`; `src/mastra/pipeline/workspace/re-materialize.ts`; `src/mastra/pipelines/develop-task/state.ts` | full | — |
| AC4: Run recorded as epic.14 abstraction eval | — | — | none | **DEFERRED by user decision (2026-06-17)** — epic.14 contract gap findings + iteration counts recorded in implementation report once model-backed run completes; harness evaluation confirms zero gaps in deterministic resume path |
| AC5: No regression, task policy honoured, control-flow parity | `src/mastra/pipeline/loops/develop-loop-check.spec.ts`; `src/mastra/pipeline/loops/qa-loop-check.spec.ts` | `package.json` (test/build scripts); `src/mastra/pipelines/develop-task/develop-task-resume.harness.ts` (runnable harness); `src/mastra/index.ts` (workflow export/registration) | full | — |

## Coverage Summary

- **Total ACs**: 5
- **Full coverage**: 3 (AC1, AC3, AC5)
- **Deferred (intentional, not failed)**: 2 (AC2, AC4)
- **Partial coverage**: 0
- **No coverage**: 0

## Deferred Status Notes

Per the story's drafting decision and user-directed deferral (2026-06-17):

- **AC2/AC4 are explicitly out of scope for the current PR (#196)** — they cover the model-backed operational run of `task.8` through the full `developTaskWorkflow` pipeline (resolve→branch→review→develop→PR→qa→qa-fix→finalise→commit), which is non-deterministic and produces real GitHub artifacts (PR, standalone issue, task artifacts).
- **The deterministic half (AC3 + AC5)** is complete: the model-free resume harness exercises the durable mechanics (warm + cold round-trip, E4, FR12a, NFR8) and runs in the CI suite unchanged.
- **Recording**: AC2/AC4 completion is pending the separate operational run; the run and its findings (epic.14 evaluation) will be recorded in the implementation report once the dogfood executes.
