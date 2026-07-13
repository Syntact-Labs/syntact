---
id: task.108
title: "Debug-seam & auxiliary-agent retry hardening cleanup"
type: task
description: "Gate the QA-loop debug seam behind a flag and wrap the two un-retried develop-loop auxiliary agent calls in the transport-retry wrapper for parity."
category: refactoring
status: accepted
priority: Low
created: 2026-07-11
updated: 2026-07-13
completed_date: 2026-07-13
pr_number: 419
estimated_effort_hours: 4
github_issue: 405
---

# Task 108: Debug-seam & auxiliary-agent retry hardening cleanup

**Status:** Accepted
**Review**: ✅ All review recommendations from `task.108.review.1.debug-seam-aux-retry-cleanup.md` implemented 2026-07-13 (0 critical/important; 2 optional documented in review)

## Definition of Done - PASSED ✅

**Status:** ACCEPTED

**QA Gate**: ✅ PASS (100/100) — `task.108.gate.1.debug-seam-aux-retry-cleanup.yml`

All Definition of Done criteria verified:
- ✅ **Success Criteria** — functional (production-inert debug seam, unit-proven; both aux calls retry transport errors), quality/parity (`withTransportRetry` pattern + accounting preserved), non-regression (typecheck/lint/134 specs green; default path byte-unchanged), documentation.
- ✅ **Tests** — new `ledger-debug-gate.spec.ts` (9/9); loop suites 81/81; `require-agent-object.spec.ts` 53/53.
- ✅ **PR** — #419 (base `develop`), `Closes #405`; pipeline QA gate is the review authority.
- ✅ **Security** — attack surface reduced (debug-write hook inert by default in production); no secrets, no new IO.
- ⚠️ **Compliance** — N/A (internal pipeline hardening).
- ✅ **Docs** — task doc + Dev Agent Record + review + QA report; Change Log updated.

**Detailed Verification Log:** See `task.108.dod.1.debug-seam-aux-retry-cleanup.md`.

**Task marked as ACCEPTED on:** 2026-07-13

## 1. Overview

Two small production-readiness cleanups on the pipeline loop bodies, both called out as
residual seams in the production roadmap (Track A item **A12**, hardening for **RAPP-546 / T10**):

1. **Gate the live QA-loop debug seam.** The `QA_LEDGER_DEBUG_DIR` env hook added by task.99
   (SC4) sits in the production QA-loop body. It is a no-op unless the env var is set, but it is
   still a *live* debug hook in the acceptance-gating path. Move it behind an explicit
   debug/build flag so it is unambiguously inert in a production build.

2. **Wrap the two un-retried auxiliary agent calls for parity.** Transport resilience
   (task.96) is wired at every primary model seam via `withTransportRetry` /
   `generateStructuredResilient`, and the QA loop's auxiliary agents (`qaCodeReview`,
   `traceabilityMapper`, `testTriage`) are all wrapped. Two auxiliary agent calls in the
   *develop* loop are not: the `surfaceMapAgent` stale-plan re-map and the `loopAuditAgent`
   stall-detection call are both bare `await agent.generate(...)`. A transport blip at either
   is not retried, unlike the rest of the pipeline. Wrap both in `withTransportRetry`.

This is internal hardening only — no behavioural change in the default (env-unset, no-blip) path.

## 2. Motivation

The production-readiness assessment (`docs/production/production-roadmap.md`, §2 item 7 and §4
item A12) flags these as the two residual seams standing between the framework and a clean
"production hardening" sign-off for the Wave-4 validation gate (RAPP-546 / T10):

- **Debug seam in the hot path.** A live `process.env` debug hook in the judge preamble path is
  a latent surprise: an operator who sets `QA_LEDGER_DEBUG_DIR` in a production environment would
  silently start writing judge-preamble artifacts to disk on every QA cycle. Gating it behind an
  explicit debug flag makes the intent (development-only observability) enforceable, not merely
  documented.

- **Resilience parity.** task.96 established that transport/infra blips must degrade gracefully at
  every model seam. Two auxiliary develop-loop calls were left un-retried when task.96 landed
  (they are direct `.generate()` calls whose results are consumed outside `generateStructured`).
  They are low-consequence (the pipeline already tolerates their failure via deterministic
  fallbacks), but the inconsistency is a real gap: a single transient ETIMEDOUT at either seam
  fails the call where every neighbouring seam would retry. Closing it removes a "why is *this*
  one different?" foot-gun and completes the task.96 story.

## 3. Technical Background

**Debug seam (task.99 SC4).** In `src/mastra/pipeline/loops/qa-loop-body-step.ts` the QA-cycle
body reads `process.env.QA_LEDGER_DEBUG_DIR` (confirmed at line 1207) and, when set, writes the
per-cycle judge preamble to `judge-preamble.cycle-{n}.txt` (the `if (ledgerDebugDir) { … }` block,
lines 1208–1219). It is best-effort and swallows all errors. task.99 deliberately kept it
env-gated and byte-unchanged in production; A12 asks that it additionally sit behind an explicit
debug flag rather than a bare env read in the hot path.

**Transport resilience (task.96).** `withTransportRetry` (defined in
`src/mastra/pipeline/agents/require-agent-object.ts`, line 357) is a bounded, capped retry wrapper
around any async thunk; `generateStructuredResilient` (same file, line 410) composes
`generateStructured` with `withTransportRetry`. In the QA loop
(`qa-loop-body-step.ts`) the auxiliary agents already go through `generateStructuredResilient`
(qaCodeReview line 1062, traceabilityMapper line 1133, testTriage line 1383; the primary
qaStoryAgent at line 1225 and the qa-fix agent at line 1582 likewise).

**The two un-retried develop-loop calls.** In
`src/mastra/pipeline/loops/develop-loop-body-step.ts`:

- **`surfaceMapAgent` stale-plan re-map** — line 291: `const reMap = await surfaceMapAgent.generate(…)`.
  A bare `await`, result discarded except for token accounting (`recordAgentResultUsage` at line
  298). Note: the *iteration-1* surface-map call at line 262 is already wrapped in
  `generateStructuredResilient` — only the stale-plan re-map at line 291 is un-retried.
- **`loopAuditAgent` stall-detection** — line 476: `const auditResult = await loopAuditAgent.generate(…)`,
  inside the `try { … } catch { auditObj = null; }` block (lines 475–496); token accounting via
  `recordAgentResultUsage` at line 484.

Both are direct `.generate()` calls whose results are consumed *outside* `generateStructured`
(the surface re-map's value is the plan file the tool loop rewrites; the audit result is parsed
manually with an `extractJsonObject` fallback). The correct parity wrapper is therefore
`withTransportRetry(() => agent.generate(…), { label })` — matching what the roadmap A12 entry
specifies — not `generateStructuredResilient`. `generateStructuredResilient` is already imported
into `develop-loop-body-step.ts`; `withTransportRetry` (same module) must be added to that import.

### Open Questions & Inputs Needed

- **Confirm nothing relies on `QA_LEDGER_DEBUG_DIR` being always-on.** Before gating, grep the
  repo for `QA_LEDGER_DEBUG_DIR` and confirm no test, harness, or dogfood script depends on the
  bare env read remaining active when a debug flag is unset (the task.99 live-oscillation harness
  and `docs/testing/task.99-live-oscillation-2026-07-10.md` are the known consumers). *(syntact
  team.)* The gating design must keep the task.99 observability workflow usable — e.g. the debug
  flag defaults on in dev/test but off in a production build.
- **Choose the flag mechanism.** Decide whether "explicit debug flag" is a second env var (e.g.
  a `SYNTACT_DEBUG`-style gate that must also be set), a build-time constant, or `NODE_ENV`-based.
  Prefer the smallest change that makes the hook inert-by-default in production without breaking
  the task.99 capture workflow.

## 4. Scope

**In scope**

- Gate the `QA_LEDGER_DEBUG_DIR` judge-preamble capture in `qa-loop-body-step.ts` behind an
  explicit debug flag, off by default in production builds.
- Wrap the `surfaceMapAgent` stale-plan re-map (line 291) and the `loopAuditAgent` stall-detection
  call (line 476) in `develop-loop-body-step.ts` with `withTransportRetry`, mirroring the QA-loop
  auxiliary agents.
- Add `withTransportRetry` to the `require-agent-object` import in `develop-loop-body-step.ts`.

**Out of scope**

- Any change to the primary-seam resilience already shipped by task.96.
- Any change to the deterministic fallbacks that already handle audit/re-map failure.
- Redesigning the debug-observability mechanism itself (task.99's capture format is unchanged).
- The other roadmap Track A items (A1–A11).

## 5. Breaking Changes

None — internal hardening. No public API, workflow input/output, or default-path behaviour
changes. The debug seam remains a no-op in production (now doubly so); the two wrapped calls
behave identically on the happy path and only add bounded retries on transport errors.

## 6. Implementation Plan

> Detailed implementation guide: [task.108.plan.debug-seam-aux-retry-cleanup.md](task.108.plan.debug-seam-aux-retry-cleanup.md)

### Phase 1 — Gate the debug-dir seam · Risk: Low

Files: `src/mastra/pipeline/loops/qa-loop-body-step.ts`

- [x] Grep the repo for `QA_LEDGER_DEBUG_DIR` and confirm no test/harness depends on the bare
      env read being unconditional (Open Question 1). — Confirmed: only consumer is the task.99
      dev/test live-oscillation harness, which runs outside production.
- [x] Introduce an explicit debug flag (per the chosen mechanism) and gate the
      `if (ledgerDebugDir)` capture block behind it, so the hook is inert by
      default in a production build. — Extracted a pure `resolveLedgerDebugCaptureDir` helper
      (`src/mastra/pipeline/loops/ledger-debug-gate.ts`) gating on `NODE_ENV !== 'production'`.
- [x] Preserve the task.99 observability workflow (flag defaults on in dev/test) and keep the
      block best-effort / error-swallowing. — Flag defaults ON when `NODE_ENV` is unset/dev/test;
      capture block and its try/catch are byte-unchanged.

### Phase 2 — Wrap the two auxiliary agent calls · Risk: Low

Files: `src/mastra/pipeline/loops/develop-loop-body-step.ts`

- [x] Add `withTransportRetry` to the existing `require-agent-object` import. — Added to the
      multi-line import in `develop-loop-body-step.ts`.
- [x] Wrap the `surfaceMapAgent` stale-plan re-map (now line 344) in
      `withTransportRetry(() => surfaceMapAgent.generate(…), { label: 'develop/surfaceMapAgent-remap' })`,
      preserving the `recordAgentResultUsage(requestContext, reMap)` accounting. — Done; accounting
      preserved.
- [x] Wrap the `loopAuditAgent` call (now line 557) in `withTransportRetry(…)` inside the existing
      `try/catch`, preserving the manual `extractJsonObject` fallback and token accounting. — Done;
      `extractJsonObject` fallback, deterministic inline count, and `catch → auditObj = null` unchanged.

## 7. Files Summary

| File | Change |
| --- | --- |
| `src/mastra/pipeline/loops/ledger-debug-gate.ts` | **Added** — pure, `@mastra/core`-free helper (`isLedgerDebugBuild`, `resolveLedgerDebugCaptureDir`) implementing the explicit debug-flag gate; loads under `--experimental-strip-types`. |
| `src/mastra/pipeline/loops/ledger-debug-gate.spec.ts` | **Added** — 9 unit tests for the gate predicate (flag off in production → inert even with dir set; flag on/dev/test/unset → captures; no dir → skip). |
| `src/mastra/pipeline/loops/qa-loop-body-step.ts` | Gate the `QA_LEDGER_DEBUG_DIR` judge-preamble capture block via `resolveLedgerDebugCaptureDir(process.env.QA_LEDGER_DEBUG_DIR, process.env.NODE_ENV)`; block body byte-unchanged. |
| `src/mastra/pipeline/loops/develop-loop-body-step.ts` | Import `withTransportRetry`; wrap the `surfaceMapAgent` stale-plan re-map (line 344) and the `loopAuditAgent` stall-detection call (line 557) in `withTransportRetry`; accounting/fallbacks preserved. |
| `src/mastra/pipeline/agents/require-agent-object.ts` | Read-only reference — source of `withTransportRetry` (line 514); no change. |

## 8. Testing Strategy

- **Debug-flag gating:** unit-level assertion that the capture block is a no-op when the debug
  flag is unset even if `QA_LEDGER_DEBUG_DIR` is set, and active when both are set — proving the
  hook is inert-by-default in production while the task.99 workflow still works.
- **Retry parity:** exercise the two wrapped seams via a fake agent whose `.generate()` throws a
  classified transport error once then succeeds; assert one retry then success, and that a
  non-transport error is not retried (matching the QA-loop aux-agent behaviour). Where the
  `@mastra/core` agent object cannot load under the type-strip test runner, factor the wrapping
  into a type-strip-safe helper or assert against `withTransportRetry` directly.
- **Regression:** `npm run typecheck`, lint, and the existing loop-body test suites stay green;
  the default (env-unset) path is byte-unchanged.
- **Optional dogfood:** a `--kind all` run confirms no behavioural change (both calls still
  succeed on the happy path; no new fallbacks).

## 9. Success Criteria

**Functional**
- The `QA_LEDGER_DEBUG_DIR` capture block does not execute unless the explicit debug flag is on;
  it is inert by default in a production build.
- The `surfaceMapAgent` stale-plan re-map and the `loopAuditAgent` call retry bounded transport
  errors and are not retried on genuine errors, matching the QA-loop auxiliary agents.

**Quality / parity**
- The retry usage mirrors the QA-loop aux-agent pattern (`withTransportRetry`), and token
  accounting (`recordAgentResultUsage`) is preserved at both seams.

**Non-regression**
- Default-path behaviour (env-unset, no transport blip) is unchanged; typecheck, lint, and tests
  stay green; the task.99 observability workflow still functions.

**Documentation**
- `docs/production/production-roadmap.md` A12 (and §2 item 7) can be marked addressed; this task
  doc and its plan are complete and the impl report records the chosen debug-flag mechanism.

## 10. Risk Assessment

| Risk | Likelihood | Impact | Mitigation |
| --- | --- | --- | --- |
| Gating the debug seam breaks the task.99 live-oscillation capture workflow | Low | Low | Grep first (Open Question 1); default the flag on in dev/test, off only in production builds. |
| Wrapping the re-map/audit calls changes token-accounting or fallback behaviour | Low | Low | Wrap only the `.generate()` thunk; keep `recordAgentResultUsage` and the `extractJsonObject`/deterministic fallbacks exactly as-is. |
| Retry adds latency on a genuinely-down endpoint | Low | Low | `withTransportRetry` is already bounded + capped (task.96); reuse its defaults, no new tuning. |
| Debug-flag mechanism choice diverges from repo convention | Low | Low | Confirm the mechanism (Open Question 2) against existing `SYNTACT_*` / `NODE_ENV` usage before implementing. |

## 11. Rollback Plan

Both changes are self-contained and independently revertible. To roll back Phase 1, restore the
bare `if (ledgerDebugDir)` gate in `qa-loop-body-step.ts`. To roll back Phase 2, unwrap the two
`withTransportRetry(…)` calls back to bare `await agent.generate(…)` in `develop-loop-body-step.ts`
and drop the added import. No data migration, config, or workflow-state change is involved, so a
straight `git revert` of the task branch fully restores prior behaviour.

## Dev Agent Record

**Start Date:** 2026-07-13
**Completion Date:** 2026-07-13
**Status:** Ready for Review

### Implementation Summary

Both phases landed as specified, with no default-path behaviour change:

- **Phase 1 (debug-seam gating).** Extracted a pure, `@mastra/core`-free helper
  `src/mastra/pipeline/loops/ledger-debug-gate.ts` (`isLedgerDebugBuild`,
  `resolveLedgerDebugCaptureDir`) and rewired `qa-loop-body-step.ts` to resolve the capture
  directory through it: `const ledgerDebugDir = resolveLedgerDebugCaptureDir(process.env.QA_LEDGER_DEBUG_DIR, process.env.NODE_ENV)`.
  The `if (ledgerDebugDir) { … }` block and its best-effort try/catch are byte-unchanged; the
  helper returns `undefined` (capture skipped) when `NODE_ENV === 'production'` even if the dir is
  set, and returns the dir otherwise. The debug flag defaults ON outside production, so the task.99
  live-oscillation dev/test harness is unaffected.
- **Phase 2 (aux-agent retry parity).** Added `withTransportRetry` to the `require-agent-object`
  import in `develop-loop-body-step.ts` and wrapped the two bare `.generate()` seams —
  `surfaceMapAgent` stale-plan re-map (`{ label: 'develop/surfaceMapAgent-remap' }`) and
  `loopAuditAgent` stall-detection (`{ label: 'develop/loopAuditAgent' }`). `withTransportRetry`
  (not `generateStructuredResilient`) because both results are consumed outside
  `generateStructured`. `recordAgentResultUsage` accounting, the manual `extractJsonObject`
  fallback + deterministic inline count, and the `catch → auditObj = null` degradation are all
  preserved exactly.

### Implementation Approach

- **Design choice for the debug flag (Open Question 2):** `NODE_ENV !== 'production'`, the smallest
  change that makes the seam inert-by-default in production without breaking task.99. Chosen over a
  new `SYNTACT_DEBUG`-style env var to avoid adding config surface; the sole consumer runs outside
  production, so a non-production default-on gate is sufficient.
- **Testability:** the gate logic is a pure predicate in a strip-safe sibling so it is unit-tested
  directly (`qa-loop-body-step.ts` imports `@mastra/core` and cannot load under
  `--experimental-strip-types`). The retry wrapper (`withTransportRetry`) already has direct
  coverage (`require-agent-object.spec.ts`, 53 tests); the wrapping here reuses it unchanged, so no
  new retry-behaviour tests were required.

### Testing Results

- New unit suite `ledger-debug-gate.spec.ts`: **9/9 pass** (production→inert, dev/test/unset→capture,
  no-dir→skip, empty-dir→skip).
- Regression: `npm run typecheck` clean; `biome lint` clean on all changed files; loop-body suites
  (`develop-loop-check`, `qa-loop-check`, `qa-decision-ledger`, `qa-loop-diff`, `ledger-debug-gate`)
  **81/81 pass**; `require-agent-object.spec.ts` **53/53 pass** (transport-retry coverage intact).
- Default path (env-unset / non-production-unset) is byte-unchanged.

### Success Criteria Validation

- ✅ **Functional** — capture block does not execute in a production build even if
  `QA_LEDGER_DEBUG_DIR` is set (unit-proven); both develop-loop seams now retry bounded transport
  errors and do not retry substantive errors (inherited from `withTransportRetry`, spec-covered).
- ✅ **Quality / parity** — retry usage mirrors the QA-loop aux-agent pattern; `recordAgentResultUsage`
  preserved at both seams.
- ✅ **Non-regression** — typecheck/lint/tests green; task.99 observability workflow still functions
  (flag on in dev/test).
- ✅ **Documentation** — this record + the review report document the chosen `NODE_ENV`-based
  mechanism; production-roadmap A12 can be marked addressed.

### File List

- Added: `src/mastra/pipeline/loops/ledger-debug-gate.ts`, `src/mastra/pipeline/loops/ledger-debug-gate.spec.ts`
- Modified: `src/mastra/pipeline/loops/qa-loop-body-step.ts`, `src/mastra/pipeline/loops/develop-loop-body-step.ts`

### Deferred Work

None. Optional `--kind all` dogfood confirmation (Testing Strategy) is not required for acceptance —
the default path is byte-unchanged and both seams are unit/regression covered.

## QA Testing Results

**QA Status**: PASS
**QA Engineer**: QA Engineer
**Testing Date**: 2026-07-13
**Quality Score**: 100/100
**Gate Decision**: PASS

### QA Report
- **Full Report**: [task.108.qa.1.debug-seam-aux-retry-cleanup.md](./task.108.qa.1.debug-seam-aux-retry-cleanup.md)
- **Gate File**: [task.108.gate.1.debug-seam-aux-retry-cleanup.yml](./task.108.gate.1.debug-seam-aux-retry-cleanup.yml)

### Test Coverage Summary
- **Tests Executed**: 134 (relevant specs) — all pass; typecheck + lint clean
- **Phases Verified**: 2/2
- **Critical Issues**: 0
- **NFR Status**: Security: PASS, Performance: PASS, Reliability: PASS, Maintainability: PASS
- **Code Review (Step 3b)**: 0 bugs, 0 cleanups (advisory; code_review_blocking=true produced no gate-affecting findings)

### Key Findings
No issues identified. Both phases implemented per plan; default path byte-unchanged.

<!-- github-sync-changelog-start -->
## Change Log

| Date (UTC) | Change |
|------------|--------|
| 2026-07-11 12:16 | Initial GitHub issue created (#405) — standalone, milestone "Technical Tasks (standalone)", boarded (priority + estimate mirrored), open per planned status. |
| 2026-07-13 | review-task: READY TO IMPLEMENT (9/10); status → Ready for Development. |
| 2026-07-13 | develop: Phase 1 debug-seam gated via new pure `ledger-debug-gate.ts` (`NODE_ENV !== 'production'`) + 9-test spec; Phase 2 wrapped `surfaceMapAgent` re-map + `loopAuditAgent` calls in `withTransportRetry` (parity). typecheck/lint/loop suites/require-agent-object specs all green. Status → Ready for Review. |
<!-- github-sync-changelog-end -->
