# Sprint Review Summary — Task 96

**Task:** Pipeline resilience to transient model-API transport errors
**Status:** ✅ Accepted (2026-07-10)
**PR:** [#388](https://github.com/Gamaroff/syntact/pull/388) → develop
**Issue:** [#387](https://github.com/Gamaroff/syntact/issues/387)
**Final QA Gate:** PASS (quality 100/100, 2 cycles)

## Summary

The pipeline now survives a transient model-API transport blackout (an `ETIMEDOUT` / `ConnectTimeoutError` burst) instead of crashing a live run and mis-reporting it as a substantive QA FAIL — the exact 2026-07-10 dogfood regression. Both gaps are fixed: (A) no survivable degradation for transport errors past the model tier's `maxRetries`, and (B) an infra crash reported identically to a genuine QA non-acceptance.

## Key features delivered

- **Transport-error classifier** (`isTransportError`) distinguishing infra/transport errors from substantive failures, with a bounded `cause`-chain fallback.
- **Bounded retry-with-backoff wrapper** (`withTransportRetry`) layered above `generateStructured` (composed as `generateStructuredResilient`), applied at all 12 model-calling seams — the common transient blip is now ridden out everywhere.
- **Graceful inconclusive `infra-error` terminal** — a third class distinct from accepted and substantive non-acceptance (enum-only, kept out of `NON_ACCEPT_TERMINAL_REASONS`). The QA-loop boundary degrades an exhausted transport error to a preserve-return rather than an unhandled crash.
- **Trend/regression correctness** — the e2e runner catches `infra-error` in a pre-gate branch (mirroring the task.82 suspended precedent), exits a dedicated `CYCLE_EXIT.inconclusive`, and skips the structural-regression/accept check; the findings stub relabels an infra run as inconclusive and de-dups `topFindings`.

## Technical details

- **Files:** ~14 source + tests across `src/mastra/pipeline/{agents,state,loops,steps}` and `scripts/e2e`.
- **Testing:** full suite **1615/1615**; new unit/spec tests for SC1/SC2/SC3/SC4/SC5 (incl. CR-1/CR-2 locking tests); a transport-injection harness (`qa-loop-body-step.harness.ts` scenario H) proves the graceful `infra-error` terminal end-to-end via the real `execute`.

## QA

- Cycle 1 (CONCERNS, 90/100): adversarial diff code review surfaced CR-1 (classifier regex hyphen hole) + CR-2 (attempts clamp); no high-confidence blocking bug.
- qa-fix applied both (commit `60ccf2f`) with locking tests.
- Cycle 2 (PASS, 100/100): both concerns closed; no new issues.

## Impact & known limitations

- **Impact:** dogfood/live pipeline runs no longer lose ~20 min of work to a network blip, and an environmental blip no longer pollutes the accept-rate trend or trips the `[high]` structural-regression detector.
- **Known limitation (documented, intentional):** the graceful `infra-error` *terminal transition* is QA-loop-scoped; other stages get broad retry coverage but a sustained blackout there still ends the run (per Non-goals). Extending the terminal to develop/finalise/review is a documented future follow-up.

## Demo notes

Injected transport error mid-QA-loop → run degrades to `terminalReason='infra-error'` (status success, clone preserved) → e2e exits `CYCLE_EXIT.inconclusive`, skipping the accept/regression check. No live outage required — proven by the injection harness.
