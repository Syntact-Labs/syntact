# QA Traceability Matrix

**Story**: story.6.3.pluggable-per-run-sandbox.md
**Generated**: 2026-06-06

| Criterion | Spec files | Src files | Coverage | Uncertainty |
|-----------|-----------|-----------|----------|-------------|
| AC1: Sandbox abstraction binds to `workingDir` and carries `sandboxId` | `src/mastra/workspace/develop-story/sandbox.spec.ts` (IV1/IV3 fixtures) | `src/mastra/workspace/develop-story/sandbox.ts` (`createRunSandbox`, `WorkspaceSandbox.id`), `src/mastra/workflows/develop-story/steps/bind-sandbox-step.ts` (binds to `workingDir`, writes `sandboxId` to state/requestContext), `src/mastra/workflows/develop-story/state.ts` (`sandboxId` field) | full | — |
| AC2: `LocalSandbox` default with pluggable provider selection (NFR9 swap-without-code-change) | `src/mastra/workspace/develop-story/sandbox.spec.ts` (IV1: local default, IV2: remote-stub routing) | `src/mastra/workspace/develop-story/sandbox.ts` (`createRunSandbox` factory with `provider` resolution, `StubRemoteSandbox` stub), `src/mastra/workspace/develop-story/workspace.ts` (workspace integration) | full | — |
| AC3: All target-repo command execution routes through sandbox, never host process | `src/mastra/workspace/develop-story/sandbox.spec.ts` (IV3: spy `executeCommand` calls) | `src/mastra/workspace/develop-story/sandbox.ts` (`runRepoCommand` single seam, delegates only to `sandbox.executeCommand`), `src/mastra/workflows/develop-story/steps/bind-sandbox-step.ts` (stashes live handle for downstream tools) | full | — |
| IV1: Fixture command executes in LocalSandbox with expected exit code and stdout | `src/mastra/workspace/develop-story/sandbox.spec.ts` (test: "IV1 — local sandbox runs a fixture command") | `src/mastra/workspace/develop-story/sandbox.ts` | full | — |
| IV2: Remote-stub provider routes identical command through same interface (no call-site change) | `src/mastra/workspace/develop-story/sandbox.spec.ts` (test: "IV2 — remote-stub provider routes the same command") | `src/mastra/workspace/develop-story/sandbox.ts` (`StubRemoteSandbox` implementation) | full | — |
| IV3: `runRepoCommand` invokes `sandbox.executeCommand` exclusively; `sandboxId` non-empty | `src/mastra/workspace/develop-story/sandbox.spec.ts` (test: "IV3 — runRepoCommand routes only through executeCommand (spy)") | `src/mastra/workspace/develop-story/sandbox.ts` (`runRepoCommand` seam, spy validation) | full | — |
| IV4: Existing workflows unchanged; `src/mastra/index.ts` not modified | — | `src/mastra/index.ts` (verified unchanged in story dev notes) | integration | Verified manually per story development summary |
| IV5: `npx tsc --noEmit` clean | — | `src/mastra/workspace/develop-story/sandbox.ts`, `src/mastra/workflows/develop-story/steps/bind-sandbox-step.ts`, `src/mastra/workflows/develop-story/state.ts` | full | Type-check pass confirmed in story dev notes |

