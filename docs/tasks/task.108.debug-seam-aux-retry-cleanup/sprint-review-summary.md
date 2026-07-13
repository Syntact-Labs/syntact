# Sprint Review Summary — Task 108

**Task:** Debug-seam & auxiliary-agent retry hardening cleanup
**Status:** ✅ ACCEPTED (2026-07-13)
**PR:** [#419](https://github.com/Gamaroff/syntact/pull/419) → `develop` · Closes #405
**QA Gate:** PASS (100/100)

## Summary

Two low-risk production-hardening cleanups from the production roadmap (Track A / A12, hardening for RAPP-546 / T10), with no default-path behaviour change.

## Key Changes

1. **Debug-seam gating** — the task.99 SC4 `QA_LEDGER_DEBUG_DIR` judge-preamble capture is now gated behind an explicit non-production debug flag (new pure helper `src/mastra/pipeline/loops/ledger-debug-gate.ts`), so the seam is inert by default in a production build even if the env var is set. The task.99 dev/test observability workflow is preserved (flag defaults on outside production).
2. **Aux-agent retry parity** — the two previously-unretried develop-loop auxiliary agent calls (`surfaceMapAgent` stale-plan re-map, `loopAuditAgent` stall-detection) are wrapped in `withTransportRetry`, matching the QA-loop aux agents (task.96). Token accounting, the `extractJsonObject` fallback, and the `catch → auditObj = null` degradation are preserved.

## Files
- Added: `src/mastra/pipeline/loops/ledger-debug-gate.ts`, `ledger-debug-gate.spec.ts`
- Modified: `src/mastra/pipeline/loops/qa-loop-body-step.ts`, `develop-loop-body-step.ts`

## Testing & QA
- `ledger-debug-gate.spec.ts` 9/9; loop suites 81/81; `require-agent-object.spec.ts` 53/53; typecheck + lint clean.
- Diff code review (adversarial Explore subagent): 0 bugs, 0 cleanups.
- QA gate: PASS, quality score 100/100, NFR all PASS.

## Impact
Completes the task.96 resilience story (no aux seam left un-retried) and closes the production foot-gun of a live debug-write hook in the acceptance-gating path. No user-facing or API change.

## Known Limitations / Future Work
Optional `--kind all` dogfood confirmation (non-blocking) to re-confirm no new happy-path fallbacks.
