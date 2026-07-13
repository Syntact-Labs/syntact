# Sprint Review Summary — Story 8.2: GitHub TrackerAdapter (octokit REST + GraphQL Projects)

**Status:** ✅ Accepted · **Date:** 2026-06-08 · **PR:** [#82](https://github.com/Gamaroff/syntact/pull/82) · **Issue:** #77

## Summary

Implemented the GitHub `TrackerAdapter` behind Story 8.1's provider-agnostic interface — the first concrete tracker provider in Epic 8. REST comments / PRs / issue-close run through `octokit.rest.*`; Projects v2 board moves through `octokit.graphql(...)`. All side-effects are non-blocking, bounded-retry, idempotent on re-entry, and verify-then-retry on consequential board moves (ADR 0001 invariant 4).

## Acceptance Criteria Met

- AC1 — adapter methods over `repoOwner`/`repoName` + board via `TrackerContext.projectBoardNumber` (defaults to first board)
- AC2 — absent/failed board move posts a marker-keyed warning, case-insensitive "Done" match (R3-7)
- AC3 — consequential transitions post-condition-verified + retried once (R3-4), adapter-owned
- AC4 — every mutating method idempotent on re-entry (marker upsert, set-same-option / closeIssue no-ops)
- AC5 — every call wrapped in `withRetry` + non-blocking (FR16 / NFR2) — logs and returns, never throws
- AC6 — `githubTrackerFactory` keyed `'github'`; never agent-callable (ADR 0001 invariant 2)

## Key Features Implemented

- `with-retry.ts` — bounded `withRetry` + non-blocking `nonBlocking` guard (the single FR16/NFR2 seam)
- `github-adapter.ts` — `makeGithubAdapter` over an injected `GitHubClient` seam (octokit-runtime-free, type-strippable)
- `github-factory.ts` — `githubTrackerFactory`, the only octokit-runtime importer
- `tracker-adapter.ts` — additive widen: `TrackerContext.projectBoardNumber?`

## Files Changed

**Added:** `with-retry.ts` (+ spec), `github-adapter.ts` (+ spec), `github-factory.ts`
**Modified:** `tracker-adapter.ts` (additive widen), `package.json` / `package-lock.json` (octokit)

## Testing & QA

- 22 new co-located `node:test` specs (fake `GitHubClient`, zero network); 140/140 total pass
- `tsc --noEmit` exit 0; IV4 holds (`src/mastra/index.ts` untouched; package.json single octokit line)
- QA gate: **PASS** (100/100) — NFRs all PASS

## Known Limitations / Future Work

- Wiring into `resolveTracker()` defaults + `src/mastra/index.ts`, and supplying `TrackerContext.projectBoardNumber` from the clone's `project.yml`, are **Story 8.5** scope. 8.2 ships the factory as an importable value only.
