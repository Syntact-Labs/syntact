# Sprint Review Summary — Task 99

**Task:** QA-loop cross-cycle ledger — multi-cycle verification
**Status:** ✅ Accepted (2026-07-10)
**PR:** [#395](https://github.com/Gamaroff/syntact/pull/395) → develop
**Issue:** [#394](https://github.com/Gamaroff/syntact/issues/394)

## Summary

Closed the confidence gap dogfood run4 left open: task.98's cross-cycle decision-ledger branch (engages only on ≥2 QA cycles) was never exercised end-to-end. This task made the last non-injectable model seam (`testTriageAgent`) injectable, added a deterministic ≥2-cycle harness proving the ledger reaches the live cycle-2 judge, and sighted it live once.

## Success Criteria (5/5)

- **SC1** — `testTriageAgent` constructor-injectable (defaulted; production byte-unchanged).
- **SC2** — deterministic ≥2-cycle harness asserts the cycle-2 judge prompt carries the rendered ledger; zero model calls.
- **SC3** — ledger accumulates exactly one entry per continue cycle (integration-level).
- **SC4** — live oscillation recorded: dogfood-story1 (DeepSeek judge), qaCycleCount=2, ledger in cycle-2 context, settled findings not re-litigated (clean PASS cycle 2 vs run3's 5-cycle `randomUUID` ping-pong).
- **SC5** — typecheck/lint/`npm test` (1665/0)/`npm run harness` (69/0) green; registry accepted.

## Key Files

- `src/mastra/pipeline/loops/qa-loop-body-step.ts` — injectable `testTriageAgent` + env-gated ledger-capture seam.
- `src/mastra/pipeline/loops/qa-loop-body-step.harness.ts` — `task.99 / ledger multi-cycle` scenario.
- `scripts/e2e/run-e2e-live.ts` — env-gated `qaEarlyAccept` oscillation lever.
- `src/mastra/pipeline/workspace/phase-spine-input.harness.ts` — incidental pre-existing CI-red fixture fix.
- `docs/testing/task.99-live-oscillation-2026-07-10.md` — SC4 live-run report.

## Testing & QA

QA gate PASS (100/100, 0 issues). Adversarial diff code review found 0 correctness bugs; production invariant verified byte-unchanged. NFRs all PASS.

## Impact

task.98's cross-cycle decision ledger is now LIVE-PROVEN — the lineage task.80→86→98→99 verification chain is complete. Two env-gated observability seams (no-op in production) remain available for future ledger/oscillation studies.

## Known Limitations / Future Work

- Tier 3 A/B efficacy study (`qa_early_accept: true` vs `false`, N runs each) remains explicitly deferred (out of scope).
