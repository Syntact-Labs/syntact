# Sprint Review Summary — Story 6.1: Run-Input Contract + repo-URL parsing

**Status:** ✅ Accepted
**Epic:** Epic 6 — Workspace Provisioning & Multi-Repo Isolation
**PR:** [#51](https://github.com/Gamaroff/syntact/pull/51) → `feature/epic.6.workspace-provisioning-multi-repo-isolation`
**Issue:** [#50](https://github.com/Gamaroff/syntact/issues/50)
**Accepted:** 2026-06-06
**QA Gate:** CONCERNS (90/100) → fixed by qa-fix `0bc1c96`; DoD outcome ACCEPT

## Summary

Delivered the importable-modules-only substrate for the develop-story workflow's Phase -1 entry seam: a reusable Run-Input Contract zod `inputSchema`, the repo fields of the workflow `stateSchema`, a pure deterministic `parseRepoUrl` parser, and a `createStep` parse step that writes parsed repo fields to state and clean-halts on a malformed `repoUrl` — before any clone, branch, or tracker side-effect. `src/mastra/index.ts` is not touched; workflow assembly and registration belong to the Workflow Foundation epic.

## Acceptance Criteria Met

- **AC1** — `developStoryInputSchema` exports all 8 Run-Input Contract fields (`repoUrl`, `storyRef`, `credentialsRef` required; `baseBranch` default `develop`; `jiraBaseUrl`, `trackerOverride`, `repoHost` optional; `approvalGates` default `[]`), each with `.describe(...)`.
- **AC2** — `parseRepoUrl()` is a pure deterministic parser deriving `repoHost` / `repoOwner` / `repoName`; handles HTTPS + SSH, strips trailing `.git`, infers host via exact match → substring → explicit `repoHost` override → throw.
- **AC3** — `parse-repo-url-step.ts` writes `repoUrl` / `repoHost` / `repoOwner` / `repoName` / `baseBranch` to state via `setState` on the success path.
- **AC4** — Invalid `repoUrl` raises a typed `RepoUrlParseError`; the step catches it and returns `{ ok: false, blockingIssues: [error.message] }`, with the success variant `{ ok: true, repo: RepoInfo }` (nested — aligned by qa-fix `0bc1c96` per Review #1).

## Key Features Implemented

- `src/mastra/workflows/develop-story/input-schema.ts` — `developStoryInputSchema` (zod) + inferred `DevelopStoryInput` type.
- `src/mastra/workflows/develop-story/state.ts` — `developStoryStateSchema` repo fields (intentionally partial; extended by later stories).
- `src/mastra/workflows/develop-story/repo-url.ts` — `parseRepoUrl()`, `RepoInfo` type, `RepoUrlParseError` (pure, no IO).
- `src/mastra/workflows/develop-story/repo-url.spec.ts` — co-located `node:test` fixtures (github / bitbucket / enterprise / SSH / invalid).
- `src/mastra/workflows/develop-story/steps/parse-repo-url-step.ts` — deterministic parse step with discriminated-union clean-halt outputSchema.

## Testing & QA

- 9/9 node:test tests pass (`node --experimental-strip-types --test`), including IV1 fixtures for `github.com`, `bitbucket.org`, and an enterprise host.
- `npx tsc --noEmit` clean (IV3).
- `src/mastra/index.ts` unchanged (IV2).
- QA gate CONCERNS (90/100) — 1 MEDIUM (flat outputSchema success variant), 0 HIGH, 0 security issues — fixed by qa-fix `0bc1c96`; 9/9 tests still pass, tsc still clean.

## Security & Compliance

- Security: PASS — `credentialsRef` is an opaque reference, never logged or echoed; pure string parsing (no IO/network/shell); error messages are secret-free; no new dependencies.
- Compliance: N/A — pure backend/framework module with no PII, payments, UI, or health-data surface.

## Known Limitations / Future Work

- Importable modules only — no `createWorkflow(...).then(...).commit()` assembly and no `src/mastra/index.ts` registration; these belong to the Workflow Foundation epic.
- The terminal `bail()`/HALT wiring that consumes the blocking outcome is supplied by the Workflow Foundation epic.
- Deep-path repo shapes (e.g. Bitbucket Server `/scm/PROJ/repo.git`) are a known non-MVP shape, documented rather than parsed.
- Truly ambiguous enterprise hosts (no `github`/`bitbucket` substring) require an explicit `repoHost` override or the parser throws.
- Clone/sandbox binding (6.2) extends this parse step; credentials/auth (6.4) introduce the `octokit`/`jira.js`/Bitbucket deps not present here.

## Impact

Breaks ground on `src/mastra/workflows/` (first workflow module on disk) and establishes the deterministic Phase -1 run-input seam — the contract, parsed repo state, and clean-halt path every later develop-story stage reads from state rather than re-parsing or touching `process.cwd()`.
