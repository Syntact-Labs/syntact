# Sprint Review Summary — Task 111

**Task:** Shared step-boundary helper for graceful `infra-error` terminals at every model-calling step
**Status:** ✅ Accepted (2026-07-12)
**PR:** [#418](https://github.com/Gamaroff/syntact/pull/418) → develop
**Issue:** [#415](https://github.com/Gamaroff/syntact/issues/415)
**QA Gate:** PASS (100/100)

## Summary

Extracted the inline qa-loop-body/review-story catch-and-set pattern into a single shared `withStepInfraBoundary` helper and wired it at every pre-qa-loop model-calling seam, so an exhausted empty- or transport-structured-output miss degrades to the inconclusive `infra-error` terminal instead of an uncaught throw (`status=failed, terminalReason=null`). Closes the whole class of provider-blip crashes that task.96 and task.110 each fixed at one step.

## Key Changes

- **SC1** — `withStepInfraBoundary(body, onInfraError)` classifier boundary (`@mastra/core`-free; unit-tested).
- **SC2** — refactored the two divergent inline boundaries onto the both-catching helper (intentional widening) + 2 new widening tests.
- **SC3** — wired 5 remaining seams (finalise, create-pr, commit, resume-detector, develop-loop×3); harness-proven on both pipelines.
- **SC4** — tier fallback-failover descoped with documented rationale.
- **SC6** — extracted shared `computeBackoff`; corrected `emptyRetryBaseMs` JSDoc.

## Testing & QA

- `npm test` — 1732/1732 pass; `npm run typecheck` clean; `biome check` clean.
- 27 boundary/finalise harness tests green (incl. task.96/task.110 scenarios preserved + task.111 widening + SC3 proof).
- Adversarial diff code review (blocking): 0 findings.

## Impact

Every pre-qa-loop model-calling step now degrades a provider blip to a re-runnable inconclusive terminal rather than a mis-reported hard failure — improving pipeline reliability and the fidelity of the accept-rate/regression trend tooling.

## Known Limitations / Future Work

- SC4 (escalate repeated 200-with-empty to the Google fallback before degrading) is intentionally deferred — the Google fallback shares the same empty-object failure mode under `jsonPromptInjection`, so the benefit is unproven. Revisit only if eval data shows otherwise.
