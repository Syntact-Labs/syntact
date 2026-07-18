# QA Report: Story 6.4 - GitAuth + credentials resolver

**Epic**: Epic 6 — Workspace provisioning & multi-repo isolation
**Story**: 6.4 - GitAuth + credentials resolver
**QA Engineer**: QA Engineer
**Testing Completed**: 2026-06-06
**Status**: PASS

---

## Executive Summary

Story 6.4 delivers the per-run git + tracker credential substrate as standalone, node:test-covered
modules plus an additive `credentialsRef` state field and a credentialed `cloneRepo` extension. The
review confirms all 4 acceptance criteria and all 5 integration verifications are satisfied with
passing tests, a clean type-check, and an untouched composition root. The security spine of the story —
NFR8 secret redaction — is explicitly and unmissably tested (IV2). Gate: **PASS** (100/100).

Review methodology: standard-mode direct-tools review (single reviewer with full implementation
context). Caller-supplied traceability matrix consumed (`.summaries/qa-traceability-matrix.md`) — internal
AC/spec mapping skipped per the pipeline contract.

## Testing Scope

### Prerequisites Verified ✅

- [x] Code is implemented and functional
- [x] Test suite exists and passes (44/44)
- [x] PR exists and is OPEN (#59 → epic branch)
- [x] Dependencies available (Node ≥22.13; no new runtime dependency added)

### Testing Approach

- [x] Automated Testing (node:test)
- [x] Static analysis (tsc --noEmit; risk-pattern grep)
- [x] Security Review (redaction / secret-handling)

## Test Results Summary

### Acceptance Criteria Status

| AC  | Status  | Test Result | Notes |
| --- | ------- | ----------- | ----- |
| AC1 — credentialsRef → scoped git credential, consumed by clone | ✅ PASS | Verified | `git-auth.spec.ts` (credential shape, per-host username, URL shaping); `provision.spec.ts` IV1 spy-runner clone receives `toAuthenticatedUrl` output |
| AC2 — credentialsRef → tracker token via resolveTracker() seam | ✅ PASS | Verified | `creds.spec.ts` (present → token; absent → null) — Epic 8 adapter out of scope |
| AC3 — only the reference persisted; secrets redacted (NFR8) | ✅ PASS | Verified | `git-auth.spec.ts` IV2 (token absent from serialized state; no token-bearing log line); secrets routed to requestContext in the step |
| AC4 — env-namespace MVP backend; missing tracker degrades (FR16) | ✅ PASS | Verified | `secret-backend.spec.ts` (naming contract, known/unknown ref); blocking git vs non-blocking tracker paths distinct |

### Integration Verification Status

| IV | Status | Evidence |
| -- | ------ | -------- |
| IV1 — fixture ref → git cred; mocked clone receives authenticated URL | ✅ PASS | `provision.spec.ts` spy-runner asserts arg == `toAuthenticatedUrl(repoUrl, cred)`; bare-URL path preserved when no credential |
| IV2 — token never in state/snapshot/trace; no token log line | ✅ PASS | `git-auth.spec.ts` redaction tests (serialized-state + stdout/console capture) |
| IV3 — missing git cred → clean blocking; missing tracker → null | ✅ PASS | `git-auth.spec.ts` throws SecretResolutionError; `creds.spec.ts` returns null without throwing |
| IV4 — `src/mastra/index.ts` unchanged | ✅ PASS | `git diff` confirms index.ts untouched |
| IV5 — `npx tsc --noEmit` clean | ✅ PASS | tsc exit 0 |

## Issues Found

None. No HIGH, MEDIUM, or LOW severity issues identified.

## Security Assessment

The redaction guarantee rests on two disciplines, both verified:
1. **Resolved secrets go to `requestContext`, never `setState`** — the step writes only `credentialsRef`
   to state; the `GitCredential` and tracker token go to `requestContext` (ephemeral, not snapshotted).
2. **No secret-bearing log lines** — IV2 captures `console.*` + `process.stdout.write` during resolution
   and asserts no token substring is emitted; `toAuthenticatedUrl` carries a "secret-bearing, transient
   use only" doc warning and is never logged.

Defence-in-depth: `provision.ts` scrubs the token from clone-failure error messages (in case real `git`
echoes the authenticated remote URL) and only ever names the bare `repoUrl`. `SecretResolutionError`
messages name only the ref + host. No hardcoded secrets; no `console.*` in source; no `any`/`@ts-ignore`.

## NFR Compliance Assessment

| NFR | Status | Notes |
| --- | ------ | ----- |
| Security | ✅ PASS | NFR8 redaction tested (IV2); secrets to requestContext; token-scrubbed errors; no hardcoded secrets |
| Performance | ✅ PASS | Deterministic env-var lookup; no network/IO in resolver path |
| Reliability | ✅ PASS | Blocking git path vs non-blocking tracker path (FR16) distinct and tested; clean-halt discriminated union |
| Maintainability | ✅ PASS | Helpers relative-import-free + node:test-covered; mirrors 6.1–6.3 exemplars; inline auth-URL asserted == canonical shaper |

## Requirements Traceability

Coverage: 4/4 ACs full, 5/5 IVs full, 0 gaps. Source matrix:
`.summaries/qa-traceability-matrix.md` (caller-supplied, consumed per pipeline contract).

## Test Artifacts

### Files Reviewed

- `src/mastra/tools/develop-story/auth/secret-backend.ts` (+ `.spec.ts`)
- `src/mastra/tools/develop-story/auth/git-auth.ts` (+ `.spec.ts`)
- `src/mastra/tools/develop-story/tracker/creds.ts` (+ `.spec.ts`)
- `src/mastra/workflows/develop-story/steps/resolve-credentials-step.ts`
- `src/mastra/workflows/develop-story/state.ts`
- `src/mastra/workspace/develop-story/provision.ts` (+ `.spec.ts`)

### Test Commands Executed

```bash
npm test                 # 44/44 pass
npx tsc --noEmit         # exit 0
node --experimental-strip-types --test <new specs>  # exit 0 (IV1/IV2/IV3 green)
```

## Final Assessment

### Gate Status: PASS

**Rationale**: All ACs + IVs satisfied with passing tests; the security-critical redaction behaviour is
explicitly tested; type-check clean; composition root untouched (additive, reversible change set).

### Deployment Recommendation: APPROVED

**Conditions**: None. (Reminder for a future story: re-run the IV2 redaction test against the
production secret backend when it replaces the env-namespace MVP.)

### Next Steps

1. Proceed to `/finalise` (DoD verification) — pipeline Step 7.

---

**Gate File**: `story.6.4.gate.1.gitauth-credentials-resolver.yml` (co-located)
