# Sprint Review Summary — Task 110

**Task:** `generateStructured` resilience to a transient empty structured output
**Status:** ✅ Accepted (2026-07-12)
**PR:** [#416](https://github.com/Gamaroff/syntact/pull/416) → develop
**Issue:** [#414](https://github.com/Gamaroff/syntact/issues/414)
**QA Gate:** PASS (100/100)

## Summary

A transient provider **empty structured-output** flake (HTTP 200 with no schema-valid object, N times in a
row) at the fixed review tier previously killed an entire pipeline run with `terminalReason=null` at
`step.review-story` (the 2026-07-12 cross-family eval crash). This task makes that flake survivable and, when
unrecoverable, degrades it to the `infra-error` **inconclusive** terminal — task.96's third class, which is
neither a substantive `accepted=false` nor a pass, so it doesn't pollute the accept-rate trend or trip the
structural-regression detector.

## Success Criteria Met

- **SC1** — bounded exponential backoff (+jitter, injected clock) between EMPTY retries only in
  `generateStructured` (schema-invalid still retries immediately / fails fast).
- **SC2** — exhausted-EMPTY throws a classified `EmptyStructuredOutputError` + `isEmptyStructuredOutputExhaustion`
  predicate (matched by neither `isStructuredOutputValidationError` nor `isTransportError`).
- **SC3** — a new catch boundary in `review-story-step.ts` maps empty-exhaustion to `terminalReason='infra-error'`
  (reusing task.96's `INFRA_ERROR_TERMINAL_REASON`/`classifyRunOutcome`); all other errors rethrow.
- **SC5** — no regression: DeepSeek fence recovery + first-attempt-valid happy path (no added latency).
- **SC6** — gates green.
- **SC4** — tier fallback-failover: descoped to **task.111 (#415)**.

## Key Features / Changes

| File | Change |
|------|--------|
| `src/mastra/pipeline/agents/require-agent-object.ts` | SC1 empty-retry backoff + SC2 classified error/predicate |
| `src/mastra/pipeline/agents/require-agent-object.spec.ts` | +9 tests; existing empty-retry tests migrated to injected clocks |
| `src/mastra/pipeline/steps/review-story-step.ts` | SC3 infra-error catch boundary |
| `src/mastra/pipeline/steps/review-story-step.harness.ts` | New SC3 harness (empty→infra-error; schema-invalid→fail-fast) |

## Testing & QA

- Unit: `require-agent-object.spec.ts` **45/45**.
- Harness: `review-story-step.harness.ts` **2/2** (Scenario A exercises real 500+1000ms backoff end-to-end).
- Regression: full `npm test` **1724/1724**; `tsc --noEmit` clean; `biome check` clean on changed files.
- Adversarial diff review: **0 correctness bugs**, 3 advisory cleanups.
- NFRs: Security / Performance / Reliability / Maintainability all PASS.

## Known Limitations / Future Work

- **task.111 (#415)** — shared step-boundary helper mapping empty- AND transport-exhaustion to `infra-error`
  at the remaining pre-qa-loop seams (`finalise`/`create-pr`/`commit`/`resume-detector`/`develop-loop`) +
  SC4 tier fallback-failover.
- Advisory cleanups: tighten the `emptyRetryBaseMs` JSDoc (mixed-run nuance); optionally extract a shared
  `computeBackoff` helper (dedupe vs `withTransportRetry`).

## Impact

Closes a whole class of provider-blip crashes at the review-story seam: a transient empty-object window no
longer ends a ~3–40 min run as an uncaught `terminalReason=null` failure — it degrades gracefully and is
recorded as inconclusive, recoverable by re-running.
