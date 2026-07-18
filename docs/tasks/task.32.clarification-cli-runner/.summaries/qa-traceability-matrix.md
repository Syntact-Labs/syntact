# QA Traceability Matrix

**Task**: task.32.clarification-cli-runner.md
**Generated**: 2026-06-24

| Criterion | Spec files | Src files | Coverage | Uncertainty |
|-----------|-----------|-----------|----------|-------------|
| SC1: `npm run pipeline` starts a gated story/task run and prints clarification questions with numbered options | `scripts/clarification-prompt.spec.ts` | `scripts/pipeline.ts`, `scripts/clarification-prompt.ts` | full | — |
| SC2: Developer answers (numbered/label pick or free-text `Other:`) are mapped via `mapClarificationsToResume` and accepted by gate on resume | `scripts/clarification-prompt.spec.ts`, `src/mastra/pipeline/gates/clarification-surface.spec.ts`, `src/mastra/pipeline/gates/payloads/review-clarifications-payload.spec.ts`, `src/mastra/pipeline/gates/payloads/qa-clarifications-payload.spec.ts` | `scripts/pipeline.ts`, `scripts/clarification-prompt.ts`, `src/mastra/pipeline/gates/clarification-surface.ts`, `src/mastra/pipeline/gates/payloads/review-clarifications-payload.ts`, `src/mastra/pipeline/gates/payloads/qa-clarifications-payload.ts` | full | — |
| SC3: Start→suspend→answer→resume loop runs entirely in one session, passing in-memory `state` back as `snapshotState` | `src/mastra/pipeline/workspace/resume-run.harness.ts` | `scripts/pipeline.ts`, `src/mastra/pipeline/workspace/resume-run.ts` | full | — |
| SC4: Loop terminates cleanly on `success` / halt and prints outcome | `src/mastra/pipeline/state/pipeline-state.spec.ts` | `scripts/pipeline.ts`, `src/mastra/pipelines/develop-story/develop-story-workflow.ts` | partial | Pipeline state tested; terminal print logic integrated in pipeline.ts |
| SC5: `parseClarificationAnswers` is pure, strip-safe, spec-covered; I/O shell is thin | `scripts/clarification-prompt.spec.ts` | `scripts/clarification-prompt.ts` | full | Pure parser verified; 11 test cases green |
| SC6: `npm run typecheck`, `npm run lint`, `npm test` pass | — | `scripts/pipeline.ts`, `scripts/clarification-prompt.ts`, `scripts/clarification-prompt.spec.ts` | partial | Scripts exist; linting/type checks not isolated in test files |
| SC7: `docs/development/pipeline-runner.md` documents flags + end-to-end example | — | `docs/development/pipeline-runner.md` | full | — |
| SC8: `.gitignore` includes repo-root runtime-DB globs (`/mastra.db*`, `/observability.duckdb*`) | — | `.gitignore` | full | — |
| SC9: `package.json` contains `pipeline` npm script (`node --env-file-if-exists=.env --import tsx scripts/pipeline.ts`) | — | `package.json` | full | — |
