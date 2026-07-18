# QA Traceability Matrix

**Story**: story.10.1.linear-then-spine.md
**Generated**: 2026-06-10

| Criterion | Spec files | Src files | Coverage | Uncertainty |
|-----------|-----------|-----------|----------|-------------|
| AC (main): Linear `.then()` wiring Phase -1 → Phase 0 → stages 1→8 on cloned target repo | `develop-story-workflow.spec.ts` | `develop-story-workflow.ts` | full | — |
| IV1: Artifacts match pipeline outputs; PR opened against target remote | `develop-story-workflow.spec.ts` | `create-pr-step.ts`, `commit-push-tool.ts` | partial | PR creation via non-blocking hook; full fixture integration TBD |
| IV2: Existing workflows unaffected; `weatherAgent` + scorers + composition load unchanged | (implicit) | `index.ts`, `weather-agent.ts` | integration | Registration is additive; no breaking changes to existing APIs |
| IV3: `tsc --noEmit` clean | (implicit type-check) | `develop-story-workflow.ts`, `state.ts`, all 8 stage steps | full | Type validation via compiler only (no explicit spec file) |
| IV4: Studio renders full step graph of `developStoryWorkflow` | (implicit) | `develop-story-workflow.ts` | integration | Graph assembly tested via `mastra build`; Studio render is manual visual confirmation |
| FR21 (Every step reads `workingDir` from state, never `process.cwd()`) | `develop-story-workflow.spec.ts` | `repo-root.ts`, all 13 step files | partial | `repoRoot(requestContext)` called in all stages; per-step injection via `requestContext` verified |
| Phase 0 story-ref resolve step (`resolve-story-step`) | `develop-story-workflow.spec.ts` | `resolve-story-step.ts`, `resolve-story.ts` | full | Stub implementation; clone-relative path resolution only |
| Phase 0 lite-mode detection step (`detect-lite-mode-step`) | `develop-story-workflow.spec.ts` | `detect-lite-mode-step.ts`, `detect-lite-mode.ts` | full | Simplified rule (no approval gates = lite); full AC-count check in Story 10.5 |
| Stage 1: create-branch via `branchTool` (deterministic, ADR 0001) | (no spec) | `create-branch-step.ts`, `branch.spec.ts` | unit | Tool function tested separately; step wrapper calls pure helper directly |
| Stage 2: review-story via `reviewAgent.generate()` with structured output | (no spec) | `review-story-step.ts`, `review-output.spec.ts` | unit | Agent output schema tested; step instantiation verified in workflow spec |
| Stage 3: develop via `developAgent.generate()` with structured output | (no spec) | `develop-step.ts`, `develop-output.spec.ts` | unit | Agent output schema tested; single-run stub (bounded loop in Story 10.3) |
| Stage 4: create-pr via `prBodySummariserAgent` + `commitPushTool` (ADR 0001) | (no spec) | `create-pr-step.ts`, `commit.spec.ts` | partial | Agent output + tool helpers tested separately; step integration via workflow spec |
| Stage 5: qa-story via `qaStoryAgent.generate()` | (no spec) | `qa-story-step.ts`, `qa-gate-output.spec.ts` | unit | Agent output schema tested; single-run stub (qa loop in Story 10.4) |
| Stage 6: qa-fix via `qaFixAgent.generate()` | (no spec) | `qa-fix-step.ts`, `qa-fix-output.spec.ts` | unit | Agent output schema tested; step integration via workflow spec |
| Stage 7: finalise via `finaliseAgent.generate()` | (no spec) | `finalise-step.ts`, `finalise-output.spec.ts` | unit | Agent output schema tested; step integration via workflow spec |
| Stage 8: commit via `commitAgent` + `commitPushTool` (ADR 0001) | (no spec) | `commit-step.ts`, `commit-output.spec.ts`, `commit.spec.ts` | unit | Agent output + tool helpers tested separately; step composition via workflow spec |
| State schema extension (additive, no removal/rename): `resolvedStoryFile`, `epicId`, `storyId`, `epicBranch`, `pipelineMode`, `currentStage` | `develop-story-workflow.spec.ts` | `state.ts` | full | New fields validate via zod; existing fields unchanged |
| Tracker adapter integration (non-blocking hooks: `signalStartHook`, `openPRHook`, `closeIssueHook`) | (no spec) | `tracker-hooks.ts`, steps (create-branch, create-pr, commit) | unit | Hook implementations tested separately; step integration via workflow spec |
| `rematerializeGateStep` placement (must be first; re-entry guard FR12a) | `develop-story-workflow.spec.ts` | `develop-story-workflow.ts`, `rematerialize-gate-step.ts` | full | Chain verification in spec; logical placement validated via step order |
| Registration in `src/mastra/index.ts` (additive to existing Mastra instance) | (no spec) | `index.ts` | integration | Type-checked; no breaking changes to `agents`/`scorers`/`storage`/`logger` keys |

