---
id: task.13
title: "Scrub credentials from non-blocking tracker error logs (with-retry.ts)"
type: task
category: infrastructure
priority: Medium
status: accepted
created: 2026-06-14
updated: 2026-06-18
completed_date: 2026-06-18
pr_number: 202
assignee: unassigned
estimated_effort_hours: 2
risk_level: low
epic: null
github_issue: 172
source-plan: "task.12 verification — creds-security-review finding #1"
---

# Task 13: Scrub credentials from non-blocking tracker error logs

> Detailed implementation guide: [task.13.plan.scrub-nonblocking-error-logs.md](task.13.plan.scrub-nonblocking-error-logs.md)
>
> Source: surfaced by the `creds-security-review` run during task.12 verification.
>
> **Review**: ✅ Review recommendations from `task.13.review.1.pipeline-path-drift.md` implemented 2026-06-18.

## 1. Overview

The `nonBlocking` log-and-continue guard logs the raw error message from tracker SDK calls
(octokit / jira.js) without applying the credential-scrubbing already used on git push errors. Apply
the same (or stronger) scrubbing before logging so a provider error that happens to carry a token or
auth header cannot reach logs/telemetry.

**Scope**: `src/mastra/pipeline/tracker/with-retry.ts` and the shared scrub helper.

## 2. Motivation

### Current Problems

1. **Unscrubbed error path.** `with-retry.ts:52` logs `` `[tracker:${ctx}] failed (non-blocking): ${errMsg(e)}` `` directly. `errMsg(e)` is the raw `Error.message`. The module comment (line 36) promises "NEVER logs the token", but that holds only because today's SDK error messages happen not to embed credentials — it is **unguarded**, not enforced.
2. **Inconsistent with `commit.ts`.** Git push errors are scrubbed via `scrub()` (`commit.ts:93`, used at `:165` and `:224`, NFR8) before surfacing. The non-blocking tracker path has no equivalent, so the redaction guarantee is uneven across the credential surface.

### Benefits

1. **Enforced redaction** on the last unguarded credential-logging path — defense in depth against an SDK/transport change that starts including auth in error text.
2. **Consistency** — one shared scrub used by both the git push path and the tracker non-blocking path.

## 3. Technical Background

### Current Architecture

```ts
// with-retry.ts:43-58
export async function nonBlocking<T>(fn, log, ctx, fallback): Promise<T> {
  try { return await fn(); }
  catch (e) {
    log.warn?.(`[tracker:${ctx}] failed (non-blocking): ${errMsg(e)}`); // ← raw, unscrubbed
    return fallback;
  }
}
const errMsg = (e) => (e instanceof Error ? e.message : String(e));
```

```ts
// commit.ts:93 — existing scrub (credentialed-URL masking only)
function scrub(message: string): string {
  return message.replace(/https?:\/\/[^@\s]+@/g, 'https://***@');
}
```

### Target Architecture

Extract `scrub` into a shared, strip-types-safe helper at `src/mastra/pipeline/scrub.ts` and call it
from both `commit.ts` (`pipeline/tools/`) and `with-retry.ts`'s `nonBlocking` (`pipeline/tracker/`).
Both import it as `../scrub` — that relative path resolves to `pipeline/scrub.ts` from each.

Broaden the regex beyond credentialed-URL masking to also mask bearer tokens / `Authorization`
headers and common token shapes (`gh[pous]_…`, `xox[baprs]-…`), since SDK errors are not limited to
credentialed URLs. (Decided **in scope** during review — see review report.)

### Important Clarifications

- `with-retry.ts` must stay **relative-import-free of runtime modules** (type-strips cleanly under
  `node --experimental-strip-types`). A shared `scrub` helper is plain string→string with no
  `@mastra/core`/SDK imports, so importing it keeps the spec runnable. Keep it that way.

## 4. Scope

### In Scope
- ✅ Apply credential scrubbing to `nonBlocking`'s logged error message.
- ✅ Extract/share the `scrub` helper between `commit.ts` and `with-retry.ts`.
- ✅ Unit tests asserting a credential in an error message is masked in the logged string.
- ✅ Extend the scrub regex to bearer tokens / `Authorization` headers / known token prefixes (`gh[pous]_…`, `xox[baprs]-…`).

### Out of Scope
- ❌ Changing the log-and-continue (FR16) or bounded-retry (NFR2) semantics.
- ❌ Reworking provider adapters beyond the logging seam.

## 5. Breaking Changes

**None.** Internal logging redaction only; no API or behavior change beyond masked log output.

## 6. Implementation Plan

### Phase 1 — Share the scrub helper (Risk: Low)
**Files:** new `src/mastra/pipeline/scrub.ts` + `scrub.spec.ts`; `src/mastra/pipeline/tools/commit.ts`
- [x] Extract `scrub` into a shared strip-types-safe helper (`pipeline/scrub.ts`) with its own spec.
- [x] Re-point `commit.ts` to import `scrub` from `../scrub.ts` and delete its local copy (no behavior change; `commit.spec.ts` push-error tests stay green).

### Phase 2 — Scrub the non-blocking log + harden (Risk: Low)
**Files:** `src/mastra/pipeline/tracker/with-retry.ts`, `src/mastra/pipeline/tracker/with-retry.spec.ts` (extend existing)
- [x] Wrap `errMsg(e)` with `scrub(...)` in `nonBlocking`'s `log.warn?.()` call (line 52); import `scrub` from `../scrub.ts`.
- [x] Extend the regex to bearer / `Authorization` / known token prefixes (`gh[pous]_…`, `xox[baprs]-…`).
- [x] Add a `nonBlocking` test to the existing `with-retry.spec.ts`: an injected logger captures the line; assert the credential is masked.

## 7. Files Summary

### Modified
1. ✅ `src/mastra/pipeline/tracker/with-retry.ts` — scrub before logging.
2. ✅ `src/mastra/pipeline/tools/commit.ts` — use shared scrub.
3. ✅ `src/mastra/pipeline/tracker/with-retry.spec.ts` — extend with the `nonBlocking` masking test (file already exists).
### Created
4. ✅ `src/mastra/pipeline/scrub.ts` (+ `scrub.spec.ts`).

## 8. Testing Strategy
- [x] `scrub.spec.ts`: credentialed URL, bearer/`Authorization`, and token-prefix (`gh[pous]_…`, `xox[baprs]-…`) inputs are masked; plain text untouched.
- [x] `with-retry` `nonBlocking` test: injected logger receives a scrubbed message when `fn` throws an error containing a credential.
- [x] `npm test` green; `npx tsc --noEmit` clean.

## 9. Success Criteria
- [x] A token/credential embedded in a tracker SDK error never appears unmasked in the logged warning.
- [x] `commit.ts` and `with-retry.ts` share one scrub implementation.
- [x] `npm test` (with new assertions) and `tsc --noEmit` pass; strip-types compatibility preserved.

## 10. Risk Assessment

### Low Risk Areas
**1. Over-masking legitimate error detail**
- **Risk**: an aggressive regex hides useful diagnostics.
- **Probability**: Low. **Impact**: Minor.
- **Mitigation**: target credential shapes only; keep the URL rule narrow; cover with tests.

## 11. Rollback Plan
- **Immediate (< 1h)**: revert the two-line `nonBlocking` change; helper extraction is inert without it.
- **Forward fix**: tighten/relax the scrub regex rather than reverting.

## Progress Tracking
- [x] Phase 1 — Share scrub helper
- [x] Phase 2 — Scrub non-blocking log + tests

## Implementation Record

**Implemented:** 2026-06-18 — status `Ready for Review`.

**Summary:** Extracted the credential `scrub` helper into a shared, strip-types-safe
`src/mastra/pipeline/scrub.ts` (named export, no imports) and broadened it beyond credentialed-URL
masking to also redact bearer tokens, `Authorization` header values, and GitHub/Slack token prefixes.
Re-pointed `commit.ts` to the shared helper (deleting its local copy) and wrapped the `nonBlocking`
log seam in `with-retry.ts:52` with `scrub(errMsg(e))`.

**Approach / decisions:**
- Runtime relative imports use the `.ts` extension (`import { scrub } from '../scrub.ts'`) — required by
  the `node --experimental-strip-types` test runner and consistent with the existing pattern (e.g.
  `commit.spec.ts` imports `../tracker/auth/git-auth.ts`; `allowImportingTsExtensions: true` in tsconfig).
  `scrub.ts` has no imports of its own, so importing it keeps `with-retry.ts` / `commit.ts` type-strip-clean
  and never pulls a provider runtime (octokit/jira.js) into a spec.
- Regex rule order: credentialed-URL → `Bearer` → `Authorization` → GitHub prefixes → Slack prefixes.
  `Bearer` runs before `Authorization` so an `Authorization: Bearer <jwt>` value is masked in both
  words; the token-prefix rules act as a defense-in-depth backstop for secrets outside a known header.
- Module header comments in `commit.ts` and `with-retry.ts` updated to state the one runtime relative
  import (the shared scrubber) rather than claiming "relative-import-free".

**Files:**
- Created: `src/mastra/pipeline/scrub.ts`, `src/mastra/pipeline/scrub.spec.ts`.
- Modified: `src/mastra/pipeline/tracker/with-retry.ts`, `src/mastra/pipeline/tools/commit.ts`,
  `src/mastra/pipeline/tracker/with-retry.spec.ts`.

**Testing:** `npm test` — 834/834 pass (0 fail); `npx tsc --noEmit` — clean. New: 8 `scrub.spec.ts`
cases + 2 `nonBlocking` masking cases in `with-retry.spec.ts`. `commit.spec.ts` push-error tests
remain green after the refactor.

## Definition of Done - PASSED ✅

**Status:** ACCEPTED

### QA Gate Summary
- **QA Report**: [task.13.qa.1.scrub-nonblocking-error-logs.md](./task.13.qa.1.scrub-nonblocking-error-logs.md)
- **Gate File**: [task.13.gate.1.scrub-nonblocking-error-logs.yml](./task.13.gate.1.scrub-nonblocking-error-logs.yml)
- **Gate Status**: ✅ PASS — Quality Score 100/100

All Definition of Done criteria verified:

✅ **Success Criteria:** 3/3 met (scrubbed log seam; shared scrub helper; tests + tsc green, strip-types preserved)
✅ **Tests:** Full suite 834/834 pass; `tsc --noEmit` clean; 8 `scrub.spec.ts` + 2 `nonBlocking` masking cases added
✅ **PR:** #202 (base develop) — QA gate PASS
✅ **Documentation:** Implementation Record + Change Log updated; CHANGELOG.md N/A (internal hardening, no external change)
✅ **Security Review:** Enforced credential redaction on the non-blocking tracker log path; bearer/Authorization/token-prefix defense-in-depth
⚠️ **Compliance Review:** N/A — internal infrastructure change

**Detailed Verification Log:** See [task.13.dod.1.scrub-nonblocking-error-logs.md](./task.13.dod.1.scrub-nonblocking-error-logs.md).

**Task marked as ACCEPTED on:** 2026-06-18

## QA Artifacts (created by QA)

## QA Testing Results

**QA Status**: PASS
**QA Engineer**: QA Engineer
**Testing Date**: 2026-06-18
**Quality Score**: 100/100
**Gate Decision**: PASS

### QA Report
- **Full Report**: [task.13.qa.1.scrub-nonblocking-error-logs.md](./task.13.qa.1.scrub-nonblocking-error-logs.md)
- **Gate File**: [task.13.gate.1.scrub-nonblocking-error-logs.yml](./task.13.gate.1.scrub-nonblocking-error-logs.yml)

### Test Coverage Summary
- **Tests Executed**: 834 (full suite) — 834 pass / 0 fail
- **Phases Verified**: 2/2
- **Critical Issues**: 0
- **NFR Status**: Security: PASS, Performance: PASS, Reliability: PASS, Maintainability: PASS

### Key Findings
No issues identified. The non-blocking tracker log path now scrubs credentials via a shared helper; strip-types compatibility preserved; full suite and `tsc --noEmit` green.

## Next Steps
1. `/develop-task docs/tasks/task.13.scrub-nonblocking-error-logs/task.13.scrub-nonblocking-error-logs.md`

## Change Log
| Date | Change |
| --- | --- |
| 2026-06-14 | Task filed from task.12 creds-security-review finding #1. |
| 2026-06-18 | Review (`task.13.review.1.*`): corrected all file paths after the PR #166/#167 `pipeline/` relocation (`tools/develop-story/` → `pipeline/`), fixed stale `commit.ts` line refs (:75 → :93/:165/:224), moved shared helper to `pipeline/scrub.ts`, marked existing spec files as "extend" not "create", promoted token-prefix hardening into scope. |
| 2026-06-18 | Implemented both phases: created shared `pipeline/scrub.ts` (+spec) with URL/bearer/Authorization/GitHub+Slack-prefix masking; re-pointed `commit.ts` to it; scrubbed the `nonBlocking` log seam in `with-retry.ts`; extended `with-retry.spec.ts`. `npm test` 834/834 green, `tsc --noEmit` clean. Status → Ready for Review. |
