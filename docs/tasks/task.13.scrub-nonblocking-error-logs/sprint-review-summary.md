# Sprint Review Summary: Task 13 — Scrub credentials from non-blocking tracker error logs

**Status:** ✅ Accepted
**Accepted:** 2026-06-18
**PR:** [#202](https://github.com/Gamaroff/syntact/pull/202) → develop
**Issue:** [#172](https://github.com/Gamaroff/syntact/issues/172)
**QA Gate:** PASS (100/100)

## Summary

Closed the last unguarded credential-logging path on the tracker surface. The `nonBlocking`
log-and-continue guard now scrubs SDK error messages (octokit/jira.js) before logging, using a shared
helper that also masks bearer tokens, `Authorization` headers, and GitHub/Slack token prefixes — making
the "never logs the token" guarantee enforced rather than incidental.

## Success Criteria Met

- ✅ A credential embedded in a tracker SDK error never appears unmasked in the logged warning.
- ✅ `commit.ts` and `with-retry.ts` share one `scrub` implementation.
- ✅ `npm test` (834/834) and `tsc --noEmit` pass; strip-types compatibility preserved.

## Key Changes

- **New** `src/mastra/pipeline/scrub.ts` (+ `scrub.spec.ts`) — shared, import-free, strip-types-safe helper.
- `src/mastra/pipeline/tools/commit.ts` — re-pointed to shared scrub; local copy removed.
- `src/mastra/pipeline/tracker/with-retry.ts` — non-blocking log seam now `scrub(errMsg(e))`.
- `src/mastra/pipeline/tracker/with-retry.spec.ts` — extended with 2 masking cases.

## Testing & QA

- Full suite: 834/834 pass; `tsc --noEmit` clean.
- 10 new assertions (8 scrub + 2 nonBlocking).
- QA gate PASS, quality score 100/100, all NFRs PASS.

## Security & Compliance

- Security: enforced redaction + token-prefix defense-in-depth. No new secrets logged.
- Compliance: N/A (internal infrastructure hardening).

## Impact

Defense in depth against an SDK/transport change that begins embedding auth in error text; uniform
redaction across the git-push and tracker non-blocking credential paths.

## Known Limitations / Future Work

- If new provider token shapes appear, extend `scrub.ts` with a matching rule + spec case.

## Breaking Changes

None. Internal logging redaction only.
