# QA Traceability Matrix

**Task**: task.9.scorers-evals-production-agents.md  
**Generated**: 2026-06-17

| Criterion | Spec files | Src files | Coverage | Uncertainty |
|-----------|-----------|-----------|----------|-------------|
| SC1: `reviewAgent`, `qaStoryAgent`, `finaliseAgent` declare `scorers:` (sampled) | `src/mastra/agents/develop-story/review-output.spec.ts` `src/mastra/agents/develop-story/qa-gate-output.spec.ts` `src/mastra/agents/develop-story/finalise-output.spec.ts` | `src/mastra/agents/develop-story/review-agent.ts` `src/mastra/agents/develop-story/qa-story-agent.ts` `src/mastra/agents/develop-story/finalise-agent.ts` | full | — |
| SC2: `gate-consistency-scorer` and `review-completeness-scorer` exist, registered in `index.ts`, with passing unit specs | `src/mastra/scorers/gate-consistency.spec.ts` `src/mastra/scorers/review-completeness.spec.ts` | `src/mastra/scorers/gate-consistency-scorer.ts` `src/mastra/scorers/review-completeness-scorer.ts` `src/mastra/index.ts` | full | — |
| SC3: `npm run eval` loads `*.gate.*.yml` / `*.review.*.md` datasets, replays through QA/review agents, reports per-agent agreement/accuracy | `src/mastra/evals/dataset-loaders.spec.ts` | `src/mastra/evals/dataset-loaders.ts` `src/mastra/evals/run-evals.ts` | full | Loaders unit-tested against live corpus; replay path tsc-verified |
| SC4: `npm run eval-report` prints aggregate rollup (total runs, halts, gate-decision distribution, scorer averages) from stores | — | `src/mastra/evals/report.ts` | full | tsc-verified; live run reads local stores |
| SC5: Live scoring is sampled (ratio 0.2) and non-blocking; construction-time scorers observe only | — | `src/mastra/agents/develop-story/review-agent.ts` `src/mastra/agents/develop-story/qa-story-agent.ts` `src/mastra/agents/develop-story/finalise-agent.ts` | full | sampling: { type: 'ratio', rate: 0.2 } confirmed in all three agents |
| SC6: No change to any agent's instructions, tools, or output schema (only the additive `scorers:` field) | `src/mastra/agents/develop-story/review-output.spec.ts` `src/mastra/agents/develop-story/qa-gate-output.spec.ts` `src/mastra/agents/develop-story/finalise-output.spec.ts` | `src/mastra/agents/develop-story/review-agent.ts` `src/mastra/agents/develop-story/qa-story-agent.ts` `src/mastra/agents/develop-story/finalise-agent.ts` | full | — |
| SC7: `tsc --noEmit` clean | — | entire src tree | full | build verification pass recorded in dev agent record |
| SC8: Full spec suite green (786 pass); new scorer + loader specs pass under `--experimental-strip-types` | `src/mastra/scorers/gate-consistency.spec.ts` `src/mastra/scorers/review-completeness.spec.ts` `src/mastra/evals/dataset-loaders.spec.ts` | — | full | all three new spec files verified under strip-types runner |
| SC9: `index.ts` scorer registration remains additive | — | `src/mastra/index.ts` | full | gateConsistencyScorer + reviewCompletenessScorer added alongside existing scorers |
| SC10: `npm run eval` / `npm run eval-report` documented in README, including cost caveat and `--limit` flag | — | `README.md` | full | — |
