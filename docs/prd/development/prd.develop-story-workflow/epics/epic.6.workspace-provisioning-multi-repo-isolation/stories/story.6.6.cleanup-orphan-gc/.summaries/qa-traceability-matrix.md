# QA Traceability Matrix

**Story**: story.6.6.cleanup-orphan-gc.md
**Generated**: 2026-06-06

| Criterion | Spec files | Src files | Coverage | Uncertainty |
|-----------|-----------|-----------|----------|-------------|
| AC1: Deterministic cleanup disposition is computed from run's terminal status (decision D2) | `src/mastra/workspace/develop-story/cleanup.spec.ts` (classify table) | `src/mastra/workspace/develop-story/cleanup.ts` (classifyCleanup/shouldCleanup), `src/mastra/workflows/develop-story/state.ts` (terminalReason field) | full | — |
| AC2: On clean-up disposition, cleanupRun removes the per-run working dir and tears down the bound sandbox | `src/mastra/workspace/develop-story/cleanup.spec.ts` (cleanupRun happy path, no sandbox, error handling) | `src/mastra/workspace/develop-story/cleanup.ts` (cleanupRun) | full | — |
| AC3: Suspend and HALT leave the working dir and snapshot intact for re-materialization / resume | `src/mastra/workspace/develop-story/cleanup.spec.ts` (preserve no-op hook test, success disposition hook) | `src/mastra/workspace/develop-story/cleanup.ts` (createCleanupHooks) | full | — |
| AC4: Out-of-band TTL sweeper GCs orphaned working dirs / sandboxes left by hard kills | `src/mastra/workspace/develop-story/cleanup.spec.ts` (sweepOrphans happy path, async isActive, scope guard, non-directory skip) | `src/mastra/workspace/develop-story/cleanup.ts` (sweepOrphans) | full | — |
| IV1 (clean completion → swept) | `src/mastra/workspace/develop-story/cleanup.spec.ts:58–69` (cleanupRun destroys sandbox once and removes dir) | `src/mastra/workspace/develop-story/cleanup.ts` (cleanupRun) | full | — |
| IV2 (deny/abort → swept) | `src/mastra/workspace/develop-story/cleanup.spec.ts:31–55` (classify table: bailed+deny/abort→cleanup) | `src/mastra/workspace/develop-story/cleanup.ts` (classifyCleanup) | full | — |
| IV3 (suspend → preserved) | `src/mastra/workspace/develop-story/cleanup.spec.ts:101–132` (preserve dispositions do not call cleanupRun) | `src/mastra/workspace/develop-story/cleanup.ts` (createCleanupHooks) | full | — |
| IV4 (HALT → preserved) | `src/mastra/workspace/develop-story/cleanup.spec.ts:101–132, 31–55` (classify: bailed+halt→preserve; hook: halt result dir intact) | `src/mastra/workspace/develop-story/cleanup.ts` (classifyCleanup, createCleanupHooks) | full | — |
| IV5 (orphan swept, live + snapshot survive) | `src/mastra/workspace/develop-story/cleanup.spec.ts:168–201` (sweepOrphans sweep aged only, fresh/live/outside-root survive) | `src/mastra/workspace/develop-story/cleanup.ts` (sweepOrphans scope guard) | full | — |
| IV6 (index.ts unchanged) | — | `src/mastra/index.ts` (verified via git status in story file) | integration | — |
| IV7 (tsc clean) | — | All source files | integration | — |

