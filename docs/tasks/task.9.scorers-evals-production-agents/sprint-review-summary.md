# Sprint Review Summary — Task 9: Scorers and evals on production pipeline agents

**Status:** ✅ Accepted · **Date:** 2026-06-18 · **PR:** [#199](https://github.com/Gamaroff/syntact/pull/199) → develop · **Issue:** #160

## Summary

Wired two new heuristic scorers (`gate-consistency`, `review-completeness`) onto the production
pipeline agents (reviewAgent, qaStoryAgent, finaliseAgent) as observer-only scorers, reused the
existing `answerRelevancyScorer`, and built an offline eval harness that replays 82 gate + 127
review artifacts from the completed pipeline runs. Added an aggregate quality/velocity report.

## Success criteria met

- ✅ `gateConsistencyScorer` and `reviewCompletenessScorer` registered on `reviewAgent`, `qaStoryAgent`, `finaliseAgent` at ratio 0.2 (observer-only, ADR 0001 §4)
- ✅ `answerRelevancyScorer` re-registered on the same agents (reuse of task.1 scorer)
- ✅ Offline eval harness: `src/mastra/evals/dataset-loaders.ts` (pure file readers, no LLM), `run-evals.ts` (`npm run eval -- --dataset all --limit N`), `report.ts` (`npm run eval-report` — LibSQL scores + DuckDB observability)
- ✅ `README.md` documents both `npm run eval` and `npm run eval-report` with example output
- ✅ Additive `index.ts` registration (no existing scorer removed or mutated)
- ✅ `tsc --noEmit` clean; full suite **786/786 green**; biome lint clean; bounded live `npm run eval` proved end-to-end wiring

## Files

- `src/mastra/scorers/gate-consistency-scorer.ts` (new)
- `src/mastra/scorers/review-completeness-scorer.ts` (new)
- `src/mastra/scorers/gate-consistency-scorer.spec.ts`, `review-completeness-scorer.spec.ts` (new)
- `src/mastra/evals/dataset-loaders.ts`, `run-evals.ts`, `report.ts` (new)
- `src/mastra/evals/dataset-loaders.spec.ts`, `run-evals.spec.ts` (new)
- `src/mastra/index.ts` — additive scorer registrations on reviewAgent/qaStoryAgent/finaliseAgent

## QA

Gate **PASS** (95/100) — `task.9.gate.1.scorers-evals-production-agents.yml`. 1 cycle; 0 critical,
0 medium, 1 low informational. Non-blocking: meaningful eval baseline score deferred until a
full nightly harness run completes (Gemini 503-throttled during the live wiring check).

## Known limitations / future work

- Meaningful scorer baseline (average scores over the full artifact corpus) deferred — a nightly
  harness run will establish it. Numbers will appear in `npm run eval-report` once available.
- Nightly harness automation deferred; wired manually for the wiring proof.
