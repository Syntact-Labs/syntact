# QA Report: Story 7.2 — Commit & push tool

**Epic**: Epic 7 — Deterministic tool layer
**Story**: 7.2 — Commit & push tool
**QA Engineer**: QA Engineer (develop-story Step 5)
**Testing Completed**: 2026-06-07
**Status**: PASS

---

## Executive Summary

Story 7.2 adds a deterministic commit & push tool as three files under `src/mastra/tools/develop-story/`, mirroring the Story 7.1 split (relative-import-free core + thin `createTool` wrapper + co-located `node:test` spec). All 6 acceptance criteria and integration verifications IV1/IV2 are fully covered by 9 unit tests against a real temp git repo; IV3 (tsc clean, `index.ts` unchanged) is verified by tooling. No security, type-safety, coverage, or standards issues found. **Gate: PASS (100/100).**

## Review Methodology

- **Adaptive strategy**: direct tools (story is small — 3 source files created, < 5) — parallel agents not justified.
- **Traceability**: caller-supplied matrix consumed (`.summaries/qa-traceability-matrix.md`, 9 rows: 8 full + 1 partial).
- Reviewed against `docs/architecture/concepts/coding-standards.md` and the Story 7.1 reference pattern.

## Testing Scope

### Prerequisites Verified ✅

- [x] Code implemented and functional (3 files created)
- [x] Full test suite passes (`npm test` → 77/77; 9 new in `commit.spec.ts`)
- [x] `tsc --noEmit` exit 0
- [x] PR #69 open against epic branch

## Test Results Summary

### Acceptance Criteria Status

| AC | Status | Test Result | Notes |
| --- | ------- | ----------- | ----- |
| AC1 — stage excluding implementation report | ✅ PASS | Verified | `stageChanges` uses `:(exclude)*.implementation.*.md`; spec proves exclusion at real nested depth |
| AC2 — valid Conventional Commit; reject invalid pre-mutation | ✅ PASS | Verified | `validateConventionalCommit` + `buildCommitMessage`; rejects `wip` type and empty desc before git |
| AC3 — commit + push with GitAuth credential, never log token | ✅ PASS | Verified | credential read from `requestContext.get('gitCredential')`; never re-resolved; token scrubbed (NFR8) |
| AC4 — return commit hash + message + branch | ✅ PASS | Verified | `git rev-parse HEAD` → `commitHash`; output schema returns all three + `pushed` |
| AC5 — rooted at clone via repoRoot(FR21); dryRun skips push | ✅ PASS | Verified | wrapper uses `repoRoot(requestContext)`; `dryRun` test confirms commit+hash, no push |
| AC6 — empty staging → clear CommitToolError before commit | ✅ PASS | Verified | guard via `git diff --cached --name-only`; two tests assert the throw |
| IV1 — dryRun on cloned-repo fixture, report excluded | ✅ PASS | Verified | dedicated test, report at real nested depth |
| IV2 — disallowed type throws before mutation | ✅ PASS | Verified | `buildCommitMessage({type:'wip'})` throws |
| IV3 — tsc clean; index.ts unaffected | ✅ PASS (tooling) | Verified | `tsc --noEmit` exit 0; `git status src/mastra/index.ts` empty |

**AC coverage: 6/6 full. IV: 2/2 full + IV3 tooling-verified.**

## Issues Found

### HIGH (0) / MEDIUM (0)

None.

### LOW (informational, documented — no bug report)

- The credential-bearing push branch of `commitAndPush` (remote `get-url` → `authenticatedRemoteUrl` → push with authed URL) is not exercised end-to-end against a real authed remote. It is covered by (a) the authed-URL parity unit test (`authenticatedRemoteUrl` ≡ `toAuthenticatedUrl`) and (b) a real local push via the no-credential branch. This is a deliberate, documented approach — fixtures have no network. Recommend an integration test when a real authed remote is available in CI (gate `recommendations.future`).

## Security Assessment ✅

- Credential is **read-only** from the request context; the tool never calls `resolveGitAuth`/`resolveSecret`.
- Push errors scrubbed with `https?://[^@\s]+@ → https://***@` (NFR8). `CommitToolError` messages are secret-free.
- No hardcoded secrets (the spec's `s3cr3t/+=tok` is a fixture for the parity assertion, never a real credential).

## NFR Compliance Assessment

| NFR | Status | Notes |
| --- | ------ | ----- |
| Security | ✅ PASS | Credential read-only; token scrubbed; secret-free errors |
| Performance | ✅ PASS | Thin git child-process plumbing; dryRun short-circuits network |
| Reliability | ✅ PASS | Validation before mutation; empty-staging guard; try/catch+scrub on push |
| Maintainability | ✅ PASS | 9 co-located tests; mirrors 7.1; tsc clean; named exports; schemas described |

## Standards Compliance ✅

- ESM, extensionless relative imports in app code (`./commit`, `./repo-root`, `./auth/git-auth`); `.ts` extension in spec per type-stripping convention.
- Named exports only; no default exports; no CommonJS.
- Tool declares `inputSchema` + `outputSchema`, every field `.describe()`d; IO helpers separate, `execute` thin.
- No `any`, `@ts-ignore`, `console.*`, or `src/mastra/public/` edits.

## Test Artifacts

### Files Reviewed
- `src/mastra/tools/develop-story/commit.ts`
- `src/mastra/tools/develop-story/commit-push-tool.ts`
- `src/mastra/tools/develop-story/commit.spec.ts`

### Test Commands Executed
```bash
npm test                          # 77/77 pass (9 new)
./node_modules/.bin/tsc --noEmit  # exit 0
git status src/mastra/index.ts    # empty (IV3)
```

## Final Assessment

### Gate Status: PASS (100/100)

**Rationale**: All ACs and IVs covered; all NFRs PASS; no high/medium issues; standards-compliant.

### Deployment Recommendation: APPROVED

Tool is importable-only (wiring deferred to Epic 10 per IV3) — no runtime regression risk.

### Next Steps
1. Proceed to `/finalise` (DoD verification).
2. (Future) Add an authed-remote integration test in CI.

---

**Gate File**: `story.7.2.gate.1.commit-push-tool.yml` (co-located)
