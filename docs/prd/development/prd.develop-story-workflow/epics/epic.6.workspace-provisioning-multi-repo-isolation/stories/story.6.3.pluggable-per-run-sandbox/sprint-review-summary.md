# Sprint Review Summary — Story 6.3: Pluggable per-run sandbox

**Status:** ✅ Accepted
**Epic:** Epic 6 — Workspace Provisioning & Multi-Repo Isolation
**PR:** [#58](https://github.com/Gamaroff/syntact/pull/58) → `feature/epic.6.workspace-provisioning-multi-repo-isolation`
**Issue:** [#53](https://github.com/Gamaroff/syntact/issues/53)
**Accepted:** 2026-06-06
**QA Gate:** PASS (100/100)

## Summary

Delivered the pluggable per-run sandbox substrate for the develop-story workflow: a provider-agnostic sandbox factory bound to the per-run clone (`workingDir`), a single command-execution seam, and the deterministic bind step that records the sandbox on run state — satisfying NFR9 (untrusted target-repo code never runs in the Mastra host process).

## Acceptance Criteria Met

- **AC1** — `createRunSandbox` binds a `WorkspaceSandbox` to `workingDir`; `bind-sandbox-step` writes `state.sandboxId` + stashes the live handle on `requestContext`.
- **AC2** — `LocalSandbox` is the trusted-local default; provider is selectable per run (`arg → SYNTACT_SANDBOX_PROVIDER → 'local'`); `StubRemoteSandbox` proves a remote swap needs no call-site change (NFR9).
- **AC3** — `runRepoCommand` is the sole command path, delegating only to `sandbox.executeCommand` (never host `child_process`).

## Key Features Implemented

- `src/mastra/workspace/develop-story/sandbox.ts` — factory, `runRepoCommand` seam, `SandboxProvider` union, `StubRemoteSandbox`.
- `src/mastra/workflows/develop-story/steps/bind-sandbox-step.ts` — deterministic bind step with discriminated-union clean-halt.
- `src/mastra/workflows/develop-story/state.ts` — additive `sandboxId` field.

## Testing & QA

- 22/22 node:test tests pass (6 new: IV1 local exec, IV2 remote-stub routing, IV3 spy-no-host, + 2 error-path + 1 provider-assert).
- `npx tsc --noEmit` clean (IV5).
- `src/mastra/index.ts` unchanged (IV4).
- QA gate PASS (100/100), no issues.

## Security & Compliance

- Security: PASS — NFR9 seam confines execution to the sandbox; offline fixtures; no secrets.
- Compliance: N/A — headless backend/framework substrate.

## Known Limitations / Future Work

- `LocalSandbox` `isolation: 'none'` is the trusted-local default only; untrusted repos require a real remote provider (E2B/Modal/Daytona/Blaxel — deferred).
- Credentials/auth (6.4), re-attach on resume (6.5), teardown/orphan GC (6.6) are sibling stories.
- Workflow assembly + `index.ts` registration belong to the Workflow Foundation epic.

## Impact

Establishes the security-critical command-execution boundary that all later edit/test/build/install tooling in the develop-story workflow must route through.
