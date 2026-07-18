# QA Traceability Matrix

**Story**: story.7.4.qa-cycle-plan-freshness-tools.md
**Generated**: 2026-06-08

| Criterion | Spec files | Src files | Coverage | Uncertainty |
|-----------|-----------|-----------|----------|-------------|
| AC1: QA-cycle counter reconstructs cycle count from CR6 qa/gate artifacts | `src/mastra/tools/develop-story/qa-cycle.spec.ts` | `src/mastra/tools/develop-story/qa-cycle.ts`<br/>`src/mastra/tools/develop-story/qa-cycle-tool.ts` | full | — |
| AC2: Multi-cycle listing with gaps resolves cycleCount = max({num}), per-type counts/latest | `src/mastra/tools/develop-story/qa-cycle.spec.ts:14-20`<br/>`src/mastra/tools/develop-story/qa-cycle.spec.ts:31-41` | `src/mastra/tools/develop-story/qa-cycle.ts:26-69` | full | — |
| AC3: Plan-freshness tool discovers plan by CR6 pattern, compares mtimes, returns staleness | `src/mastra/tools/develop-story/plan-freshness.spec.ts:14-25`<br/>`src/mastra/tools/develop-story/plan-freshness.spec.ts:27-37` | `src/mastra/tools/develop-story/plan-freshness.ts:25-86`<br/>`src/mastra/tools/develop-story/plan-freshness-tool.ts` | full | — |
| AC4: Missing plan file returns planExists:false, isStale:false (not an error); missing story throws ToolError | `src/mastra/tools/develop-story/plan-freshness.spec.ts:51-63`<br/>`src/mastra/tools/develop-story/plan-freshness.spec.ts:65-80` | `src/mastra/tools/develop-story/plan-freshness.ts:61-75` | full | — |
| AC5: Stale plan reports isStale:true only (no loop, retry, or HALT) | `src/mastra/tools/develop-story/plan-freshness.spec.ts:14-25` | `src/mastra/tools/develop-story/plan-freshness.ts:84` | full | — |
| AC6: Both tools rooted at clone via repoRoot(requestContext), pure filesystem reads only, no new dependency | `src/mastra/tools/develop-story/qa-cycle.spec.ts`<br/>`src/mastra/tools/develop-story/plan-freshness.spec.ts` | `src/mastra/tools/develop-story/qa-cycle-tool.ts:28`<br/>`src/mastra/tools/develop-story/plan-freshness-tool.ts:28-30`<br/>`src/mastra/tools/develop-story/qa-cycle.ts:1-2`<br/>`src/mastra/tools/develop-story/plan-freshness.ts:1-2` | full | — |
| IV1: Multi-cycle fixture (qa.1/qa.2/gate.2, wrong-ext gate.1.md) resolves cycleCount===2, counts match, mistyped gate excluded | `src/mastra/tools/develop-story/qa-cycle.spec.ts:13-20` | `src/mastra/tools/develop-story/qa-cycle.ts:26-69` | full | — |
| IV2: Plan-freshness staleness per R3-22: older→isStale:true, newer→false, no plan→false, missing story→ToolError | `src/mastra/tools/develop-story/plan-freshness.spec.ts:14-80` | `src/mastra/tools/develop-story/plan-freshness.ts:59-86` | full | — |
| IV3: tsc --noEmit clean; index.ts unchanged; no new wiring | `src/mastra/tools/develop-story/qa-cycle-tool.ts:1-2`<br/>`src/mastra/tools/develop-story/plan-freshness-tool.ts:1-3` | (tsc coverage only) | unit | Wrappers import @mastra/core; covered by tsc --noEmit, not node:test |

