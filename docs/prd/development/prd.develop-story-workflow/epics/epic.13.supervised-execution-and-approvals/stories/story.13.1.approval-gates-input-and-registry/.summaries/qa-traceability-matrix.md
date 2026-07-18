# QA Traceability Matrix

**Story**: story.13.1.approval-gates-input-and-registry.md
**Generated**: 2026-06-11

| Criterion | Spec files | Src files | Coverage | Uncertainty |
|-----------|-----------|-----------|----------|-------------|
| AC1: inputSchema carries `approvalGates` enum with four gate names and `.default([])` | `src/mastra/workflows/develop-story/approval-gates.spec.ts` | `src/mastra/workflows/develop-story/input-schema.ts` | full | — |
| AC2: Four state fields present on stateSchema (approvalGates, suspendedFor, pendingApproval, approvalLog) — no new store, no migration | `src/mastra/workflows/develop-story/approval-gates.spec.ts` | `src/mastra/workflows/develop-story/state.ts` | full | — |
| AC3: Gate registry maps each gate name → owning stage (net-new artifact) | `src/mastra/workflows/develop-story/approval-gates.spec.ts` | `src/mastra/workflows/develop-story/approval-gates.ts` | full | — |
| AC4: Input `approvalGates` echoed into `state.approvalGates` via setState in parse-repo-url-step | `src/mastra/workflows/develop-story/approval-gates.spec.ts` | `src/mastra/workflows/develop-story/steps/parse-repo-url-step.ts` | full | — |
| AC5: Empty/absent `approvalGates` takes no approval path; `isGateActive` returns false for empty list | `src/mastra/workflows/develop-story/approval-gates.spec.ts` | `src/mastra/workflows/develop-story/approval-gates.ts` | full | — |
| IV1: Default run (no gates) matches autonomous baseline; `isGateActive([], gate)` is false for all gates | `src/mastra/workflows/develop-story/approval-gates.spec.ts` | `src/mastra/workflows/develop-story/approval-gates.ts` | full | — |
| IV2: Existing workflows (weatherAgent, composition) unaffected; registry is side-effect-free module | `src/mastra/workflows/develop-story/develop-story-workflow.spec.ts` | `src/mastra/workflows/develop-story/approval-gates.ts` `src/mastra/index.ts` | partial | Existing workflow tests cover loading; registry module imports only zod (zero side effects) |
| IV3: `tsc --noEmit` clean (TypeScript strict mode) | N/A | All source files | full | — |
