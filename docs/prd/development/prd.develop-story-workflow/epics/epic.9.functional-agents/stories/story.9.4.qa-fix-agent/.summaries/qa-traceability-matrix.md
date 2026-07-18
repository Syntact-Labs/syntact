# QA Traceability Matrix

**Story**: story.9.4.qa-fix-agent.md
**Generated**: 2026-06-09

| Criterion | Spec files | Src files | Coverage | Uncertainty |
|-----------|-----------|-----------|----------|-------------|
| AC1: Gate ingestion + prioritization + targeted fixes + structured output | `src/mastra/agents/develop-story/qa-fix-output.spec.ts` | `src/mastra/agents/develop-story/qa-fix-output.ts`, `src/mastra/agents/develop-story/qa-fix-agent.ts` | full | — |
| AC2: Sandbox-bound execution (NFR9) — no host child_process | `src/mastra/agents/develop-story/qa-fix-output.spec.ts` | `src/mastra/tools/develop-story/run-command-tool.ts`, `src/mastra/workspace/develop-story/sandbox.ts` | full | — |
| AC3: Structured clarifications output (Step-2a ambiguity) | `src/mastra/agents/develop-story/qa-fix-output.spec.ts` | `src/mastra/agents/develop-story/qa-fix-output.ts`, `src/mastra/agents/develop-story/qa-fix-agent.ts` | full | — |
| AC4: Autonomous default (D1) — pick + record approach, never halt | `src/mastra/agents/develop-story/qa-fix-output.spec.ts` | `src/mastra/agents/develop-story/qa-fix-agent.ts` | full | — |
| IV1: Gated fixture verification (filesModified ≥ 1, issuesAddressed ≥ 1, fixApproach non-null) | — | `src/mastra/agents/develop-story/qa-fix-output.ts`, `src/mastra/agents/develop-story/qa-fix-agent.ts`, `src/mastra/tools/develop-story/run-command-tool.ts` | integration | Throwaway harness (deleted post-run); verified live against gemini-2.5-flash |
| IV2: Host-exec guard (no child_process, all commands via runRepoCommand) | — | `src/mastra/tools/develop-story/run-command-tool.ts`, `src/mastra/workspace/develop-story/sandbox.ts` | integration | Observable via sandbox handle instrumentation; verified live |
| IV3: Ambiguous fixture (clarifications ≥ 1, blocker.halted === false) | — | `src/mastra/agents/develop-story/qa-fix-output.ts`, `src/mastra/agents/develop-story/qa-fix-agent.ts`, `src/mastra/tools/develop-story/run-command-tool.ts` | integration | Throwaway harness; verified live — agent chose "input validation" autonomously |
| IV4: Regression gate (tsc clean, npm test green, weatherAgent unchanged) | `src/mastra/agents/develop-story/qa-fix-output.spec.ts` | `src/mastra/index.ts`, `src/mastra/agents/develop-story/qa-fix-agent.ts`, `src/mastra/agents/develop-story/qa-fix-output.ts`, `src/mastra/tools/develop-story/run-command-tool.ts` | full | 346/346 tests passing; tsc --noEmit clean; weatherAgent/composition unchanged |

