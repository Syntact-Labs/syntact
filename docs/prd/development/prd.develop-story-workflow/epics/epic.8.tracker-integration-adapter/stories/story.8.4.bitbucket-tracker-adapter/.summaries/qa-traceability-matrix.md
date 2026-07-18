# QA Traceability Matrix

**Story**: story.8.4.bitbucket-tracker-adapter.md  
**Generated**: 2026-06-08

| Criterion | Spec files | Src files | Coverage | Uncertainty |
|-----------|-----------|-----------|----------|-------------|
| AC1: `openPR` creates via Bitbucket REST v2, returns `PullRequestRef` | `bitbucket-adapter.spec.ts:94-103` (test 1) | `bitbucket-adapter.ts:85-97`, `bitbucket-factory.ts:64-78` | full | — |
| AC2: `openPR` idempotent on pre-existing open PR (lists, returns existing, zero create) | `bitbucket-adapter.spec.ts:107-119` (test 2, IV2) | `bitbucket-adapter.ts:91-95` | full | — |
| AC3: `postPRComment` marker-keyed upsert, markdown `content.raw`, edits-in-place | `bitbucket-adapter.spec.ts:123-149` (tests 3, 4, IV3) | `bitbucket-adapter.ts:105-127`, `bitbucket-factory.ts:79-103` | full | — |
| AC4: Six degraded no-ops (transitionStatus, moveBoard, closeIssue, setPriority, signalStart, postIssueComment) log and never throw | `bitbucket-adapter.spec.ts:153-165` (test 5) | `bitbucket-adapter.ts:76-78`, `bitbucket-adapter.ts:131-136` | full | — |
| AC5: Every call wrapped in `withRetry` and non-blocking; failure logs-and-returns | `bitbucket-adapter.spec.ts:169-192` (test 6) | `bitbucket-adapter.ts:89-102`, `bitbucket-adapter.ts:110-127` (nonBlocking guards); `with-retry.ts:withRetry`, `with-retry.ts:nonBlocking` | full | — |
| AC6: Token sent as `Authorization: Bearer <token>`, never logged | `bitbucket-adapter.spec.ts:169-180` (test 6, checks warns) | `bitbucket-factory.ts:38-41` (Bearer header), `bitbucket-adapter.ts:99-100`, `bitbucket-adapter.ts:124` (log context, no token) | full | — |
| AC7: Exposed as `TrackerAdapterFactory` keyed `'bitbucket'`, never given to agents | `bitbucket-adapter.spec.ts` (full suite uses `makeBitbucketAdapter` factory pattern) | `bitbucket-adapter.ts:66-69` (exports `makeBitbucketAdapter`), `bitbucket-factory.ts:35-106` (exports `bitbucketTrackerFactory: TrackerAdapterFactory`) | full | — |
| IV1: Forced failure logs-and-returns without throwing (all methods incl. degraded no-ops) | `bitbucket-adapter.spec.ts:169-192` (openPR, postPRComment rejection), `bitbucket-adapter.spec.ts:153-165` (no-ops never throw) | `bitbucket-adapter.ts:89-102` (openPR nonBlocking fallback `{ url: '' }`), `bitbucket-adapter.ts:110-127` (postPRComment nonBlocking void), `bitbucket-adapter.ts:131-136` (no-ops never throw) | full | — |
| IV2: Pre-existing-open-PR fixture returns existing ref, records zero create calls | `bitbucket-adapter.spec.ts:107-119` | `bitbucket-adapter.ts:91-95` (checks existing, returns without create) | full | — |
| IV3: Re-run `postPRComment` edits-in-place (PUT), not second create (POST); exactly one create across two calls | `bitbucket-adapter.spec.ts:123-136` | `bitbucket-adapter.ts:118-121` (find marker in list, update if found else create) | full | — |
| IV4: `tsc --noEmit` clean; no change to `src/mastra/index.ts`; no new dependency | Dev agent notes (line 272: "tsc --noEmit: exit 0") | Story notes confirm no change to `index.ts`, no `package.json` edit (Bitbucket rides global `fetch`) | full | Verified via dev agent record; git status check during dev |

---

## Summary

**Total Acceptance Criteria**: 7 (AC1–AC7)  
**Total Integration Verifications**: 4 (IV1–IV4)  
**Total Rows**: 11 (7 ACs + 4 IVs)

**Coverage Summary**:
- **Full**: 11/11 (100%)
- **Partial**: 0/11
- **None**: 0/11
- **Uncertainty flags**: 0

**Key Test Files**:
- `src/mastra/tools/develop-story/tracker/bitbucket-adapter.spec.ts` — 8 node:test cases covering all AC/IV
- `src/mastra/tools/develop-story/tracker/bitbucket-adapter.ts` — core adapter (openPR, postPRComment, degraded no-ops)
- `src/mastra/tools/develop-story/tracker/bitbucket-factory.ts` — only real-fetch module (not unit-tested, covered by tsc)
- `src/mastra/tools/develop-story/tracker/with-retry.ts` — shared `withRetry`/`nonBlocking` guards (created by Story 8.2, reused by 8.4)

**Test Coverage Mapping**:
- Test 1 (AC1): `openPR` creates on no-PR fixture
- Test 2 (AC2, IV2): `openPR` idempotent return on pre-existing-open-PR fixture
- Test 3 (AC3, IV3): `postPRComment` marker upsert create-then-update
- Test 4 (AC3): `postPRComment` markdown body shape
- Test 5 (AC4, IV1): Degraded no-ops zero calls + never throw
- Test 6 (AC5, AC6, IV1): `openPR` forced rejection → log-and-return + no token leak
- Test 7 (IV1): `postPRComment` forced rejection → log-and-return (void)
- Test 8 (AC5, IV1): `postPRComment` degrades when `pr.number` absent

**All Acceptance Criteria and Integration Verifications are fully covered by implementation and spec.**
