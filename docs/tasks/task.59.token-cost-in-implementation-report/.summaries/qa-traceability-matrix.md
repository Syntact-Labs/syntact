# QA Traceability Matrix

**Task**: task.59.token-cost-in-implementation-report.md
**Generated**: 2026-06-30

| Criterion | Spec files | Src files | Coverage | Uncertainty |
|-----------|-----------|-----------|----------|-------------|
| SC1: Every generated report (success and non-success) shows a populated Token Cost header cell | `src/mastra/tools/develop-story/implementation-report.spec.ts`, `src/mastra/pipeline/workspace/cleanup.spec.ts` | `src/mastra/tools/develop-story/implementation-report.ts`, `src/mastra/pipeline/steps/commit-step.ts`, `src/mastra/pipeline/workspace/cleanup.ts` | full | — |
| SC2: Success-path cell matches the runner's stdout total for the same run | `src/mastra/tools/develop-story/implementation-report.spec.ts` (`finaliseReport` stamp), `src/mastra/pipeline/agents/usage-accounting.spec.ts` | `src/mastra/pipeline/steps/commit-step.ts` (`formatRunTokenCost(readRunTokenUsage(...))`), `src/mastra/pipeline/agents/usage-accounting.ts` | partial | No single spec asserts equality with runner stdout; both paths share the same counter (`readRunTokenUsage`) so equivalence is by construction, not by direct assertion |
| SC3: A run with no recorded usage shows `unavailable (no agent calls recorded)` | `src/mastra/pipeline/agents/usage-accounting.spec.ts:144-146`, `src/mastra/pipeline/workspace/cleanup.spec.ts:229-238` | `src/mastra/pipeline/agents/usage-accounting.ts:127` (`formatRunTokenCost`) | full | — |
| SC4: `npm run typecheck` clean; `npm test` green (1313/1313, incl. the three specs) | `src/mastra/pipeline/agents/usage-accounting.spec.ts`, `src/mastra/tools/develop-story/implementation-report.spec.ts`, `src/mastra/pipeline/workspace/cleanup.spec.ts` | — | none | Process/CI gate, not asserted by any single spec; verify by running typecheck + full suite |
| SC5: `implementation-report.ts` stays a pure, relative-import-free, strip-types-safe module | `src/mastra/tools/develop-story/implementation-report.spec.ts` (in-memory fs seam, runs under `--experimental-strip-types`) | `src/mastra/tools/develop-story/implementation-report.ts` | partial | No explicit import-purity assertion; enforced by injected-I/O design + the spec executing under strip-types |
| SC6: `finaliseReport` omitted-`tokenCost` behaviour unchanged for existing callers/tests | `src/mastra/tools/develop-story/implementation-report.spec.ts:283-287` (omitted arg → `unavailable`) | `src/mastra/tools/develop-story/implementation-report.ts:379-405` | full | — |
| SC7: `assertReportFinalised` success gate unaffected | `src/mastra/tools/develop-story/implementation-report.spec.ts:287,308,335-385` | `src/mastra/tools/develop-story/implementation-report.ts` (`assertReportFinalised`) | full | — |
