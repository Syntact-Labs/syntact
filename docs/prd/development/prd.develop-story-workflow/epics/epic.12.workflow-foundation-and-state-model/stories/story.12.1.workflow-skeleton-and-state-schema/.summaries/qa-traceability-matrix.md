# QA Traceability Matrix

**Story**: story.12.1.workflow-skeleton-and-state-schema.md
**Generated**: 2026-06-11

| Criterion | Spec files | Src files | Coverage | Uncertainty |
|-----------|-----------|-----------|----------|-------------|
| AC1: Workflow skeleton defined with createWorkflow() + inputSchema + outputSchema + stateSchema + options/.commit() + Phase -1/0/Stages 1-8 steps exist | `src/mastra/workflows/develop-story/develop-story-workflow.spec.ts` | `src/mastra/workflows/develop-story/develop-story-workflow.ts` | full | — |
| AC2: developStoryStateSchema carries all State-Model fields including absent fields (storyDir, startedAt, tracker, trackerIssue, approvalGates, suspendedFor, pendingApproval, approvalLog) with additive-only constraint | `src/mastra/workflows/develop-story/develop-story-workflow.spec.ts` | `src/mastra/workflows/develop-story/state.ts` | full | — |
| AC3: current_step → currentStage + recommendedStage reconciliation documented, no numeric currentStep counter added (ADR 0001) | — | `src/mastra/workflows/develop-story/state.ts` | partial | No dedicated spec for documentation comment; type-check via tsc verifies reconciliation |
| AC4: Workflow appears in Mastra Studio with step graph rendered | — | `src/mastra/workflows/develop-story/develop-story-workflow.ts`, `src/mastra/index.ts` | partial | Manual Studio verification required; no integration test covers Studio rendering |
| IV1: weatherAgent registration + composite-store / PinoLogger / Observability / MastraEditor composition loads unchanged (CR1/NFR5) | — | `src/mastra/index.ts`, `src/mastra/agents/weather-agent.ts` | partial | Manual verification required; no spec tests composition behavior |
| IV2: tsc --noEmit clean; schema type-checks against all DevelopStoryState readers | `src/mastra/workflows/develop-story/develop-story-workflow.spec.ts` | `src/mastra/workflows/develop-story/state.ts`, `src/mastra/workflows/develop-story/develop-story-workflow.ts` | full | tsc is the test gate (strip-types constraint: @mastra/core does not load under node --experimental-strip-types) |
| IV3: Mastra Studio renders develop-story-workflow step graph + inputSchema form; Weather Agent responds | — | `src/mastra/workflows/develop-story/develop-story-workflow.ts`, `src/mastra/agents/weather-agent.ts` | partial | Manual Studio verification required; no automated test covers rendering |
