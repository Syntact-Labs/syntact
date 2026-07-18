# Sprint Review Summary — Story 6.4: GitAuth + credentials resolver

**Status:** ✅ Accepted · **Date:** 2026-06-06 · **PR:** [#59](https://github.com/Gamaroff/syntact/pull/59) · **Issue:** [#54](https://github.com/Gamaroff/syntact/issues/54)

## Summary

Delivered the per-run git + tracker credential substrate for the develop-story workflow framework:
an opaque `credentialsRef` resolves per-run to a scoped git credential (blocking) and a tracker token
(non-blocking, FR16) via an MVP env-namespace secret backend. Only the reference is persisted; resolved
secrets live on `requestContext` and are kept out of state/snapshots/logs (NFR8).

## Acceptance Criteria Met

- **AC1** — `credentialsRef` → scoped git credential consumed by `cloneRepo` (authenticated URL).
- **AC2** — `credentialsRef` → tracker token via the `resolveTrackerToken` seam (Epic 8 adapter consumes it).
- **AC3** — only the reference persisted; resolved secrets redacted from state/snapshots/logs (NFR8).
- **AC4** — env-namespace MVP backend; missing tracker token degrades to log-and-continue (FR16).
- **IV1–IV5** — spy-runner authenticated clone, redaction, blocking/non-blocking error paths, `index.ts` untouched, `tsc` clean.

## Key Features Implemented

- `auth/secret-backend.ts` — env-namespace secret resolver (`CRED_<UPPER_SNAKE(ref)>_<KEY>`).
- `auth/git-auth.ts` — `resolveGitAuth` + `toAuthenticatedUrl` (injected resolver, local error class).
- `tracker/creds.ts` — `resolveTrackerToken` (never throws; null on miss).
- `steps/resolve-credentials-step.ts` — thin step persisting only the reference; secrets → requestContext.
- `state.ts` — additive `credentialsRef` field.
- `provision.ts` — `cloneRepo` gains optional `credential` + injectable `runGit`; token-scrubbed errors.

## Testing & QA

- **Tests:** `npm test` 44/44 pass (node:test). **Type-check:** `npx tsc --noEmit` clean.
- **QA Gate:** PASS, quality score 100/100 — `story.6.4.gate.1.gitauth-credentials-resolver.yml`.
- **Security spine (NFR8):** redaction explicitly tested (serialized-state + log capture).

## Security & Compliance

- No hardcoded secrets; resolved secrets never reach state/logs; token scrubbed from clone errors.
- Compliance regimes (GDPR/PCI/WCAG/HIPAA): N/A — headless framework module.

## Known Limitations / Future Work

- MVP env-namespace backend only; production GitHub-App-JWT / secret-manager backend deferred behind the same `resolveSecret` signature.
- Full `TrackerAdapter` + `resolveTracker()` factory is Epic 8; push-tool consumption is Story 7.2.
- Re-run the IV2 redaction test against the production secret backend when it lands.
