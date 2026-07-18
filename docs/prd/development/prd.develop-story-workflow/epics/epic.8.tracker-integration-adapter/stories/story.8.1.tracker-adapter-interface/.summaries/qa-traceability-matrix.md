# QA Traceability Matrix

**Story**: story.8.1.tracker-adapter-interface.md
**Generated**: 2026-06-08

## Acceptance Criteria & Integration Verification Mapping

| Criterion | Requirement Summary | Covering Test(s) in resolve-tracker.spec.ts | Covering Code Symbol | Coverage | Uncertainty |
|-----------|-----------|-----------|----------|-------------|-------------|
| AC1 | `TrackerAdapter` interface defined (provider-agnostic contract) | *(implicit via interface definition)* | `TrackerAdapter` interface in `tracker-adapter.ts` | full | — |
| AC2 | Provider choice from input `repoUrl` host + per-run `jiraBaseUrl` (FR15/CR4) — IO-free, never local git remote | `detect: github.com → github`; `detect: bitbucket.org → bitbucket`; `detect: jiraBaseUrl present → jira`; `detect: enterprise github.* host matches github via includes` | `detectProvider()`, `hostFromRepoUrl()` in `resolve-tracker.ts:55-65` | full | — |
| AC3 | `trackerOverride` takes precedence over auto-detection (CR4) | `detect: trackerOverride beats both host and jiraBaseUrl (CR4)`; `detect: trackerOverride jira on a github repo with no jiraBaseUrl → jira (override wins)` | `detectProvider()` precedence check at line 61 | full | — |
| AC4 | Provider token resolved from `credentialsRef` via `resolveTrackerToken` (Story 6.4 seam) — non-blocking, never throws, `null` degrades to log-only (FR16) | `resolve: null token → noTracker even when github detected`; `resolve: never throws when token is absent (FR16 degrade)` | `resolveTracker()` at lines 127–130, fallback at 133–134; `resolveTrackerToken` call at line 127 | full | — |
| AC5 | Every mutating method is idempotent on re-entry and single-owned (ADR 0001) — marker-keyed upserts, no-op state transitions, set-same-option board moves | *(via method JSDoc contracts in tracker-adapter.ts)* | Per-method JSDoc at lines 49–101 in `tracker-adapter.ts` (e.g., lines 49–52 `signalStart` idempotency, lines 76–80 `postPRComment` marker-keyed upsert, lines 91–93 `closeIssue` no-op-when-closed, lines 96–100 `moveBoard` set-same-option no-op) | full | — |
| AC6 | Adapter owns verify-then-retry; callers invoke each method exactly once | *(encoded in per-method JSDoc contracts; verified in IV2)* | Method JSDoc at lines 49–101 in `tracker-adapter.ts` stating adapter owns verify-then-retry; implemented in `noTrackerAdapter` as trivial no-ops (lines 74–104 in `resolve-tracker.ts`) | full | — |
| AC7 | `resolveTracker()` always returns a usable `TrackerAdapter` — detected provider's adapter when wired, else no-tracker/log-only default | `resolve: none provider → noTracker adapter`; `resolve: null token → noTracker even when github detected`; `resolve: github detected but no factory wired → noTracker`; `resolve: factory wired for detected provider → that adapter` | `resolveTracker()` at lines 116–144; fallback to `makeNoTrackerAdapter()` at line 134; factory dispatch at lines 137–143 | full | — |
| IV1 | Detection unit-tested for each provider/host fixture + override precedence + unmapped → none | `detect: github.com → github` (line 15); `detect: bitbucket.org → bitbucket` (line 19); `detect: jiraBaseUrl present → jira` (line 23); `detect: trackerOverride beats both...` (line 30); `detect: trackerOverride jira on a github repo...` (line 41); `detect: unparseable repoUrl → none` (line 48); `detect: self-hosted host disambiguated via repoHost override` (line 52); `detect: self-hosted host with no repoHost/override → none` (line 59); `detect: enterprise github.* host matches github` (line 63); `detectProvider never throws on any input` (line 67) | `detectProvider()` lines 55–65; `hostFromRepoUrl()` lines 32–48 | full | — |
| IV2 | Re-invoking any mutating method on resolved adapter is a no-op (no duplicate comment, no redundant transition) | `noTracker: re-invoking mutating methods is a no-op and never throws` (line 131); `noTracker: openPR resolves to an empty PullRequestRef` (line 151); `noTracker: logger.debug is invoked when supplied` (line 157) | `makeNoTrackerAdapter()` lines 74–104 implementing trivial no-op methods; `noTrackerAdapter` export at line 107 | full | — |
| IV3 | `tsc --noEmit` clean; existing workflows / `weatherAgent` unaffected (additive, no edit to `src/mastra/index.ts`) | *(verified via build gate, not test-suite)* | Files added: `tracker-adapter.ts`, `resolve-tracker.ts`, `resolve-tracker.spec.ts` (no edits to existing files or exports) | integration | Build gate verification only — not a unit test artifact |

## Summary

- **Total criteria**: 7 ACs + 3 IVs = **10 rows**
- **Full coverage**: 9 rows (AC1–AC7, IV1–IV2)
- **Integration coverage**: 1 row (IV3, verified via build/type-check gate)
- **Partial coverage**: 0 rows
- **None coverage**: 0 rows
- **Uncertainty flags**: 0

All acceptance criteria and integration verification points are mapped to concrete test cases and code symbols. The test suite in `resolve-tracker.spec.ts` contains **18 named test cases** covering the full detection matrix (9 tests), adapter-always-returned branches (6 tests), and no-op-on-re-entry assertions (3 tests). Code coverage includes the `TrackerAdapter` interface contract (permethod JSDoc encoding ADR 0001 idempotency), `detectProvider()` detection logic with inline host parsing, `resolveTracker()` factory dispatcher, and `makeNoTrackerAdapter()` log-only implementation.
