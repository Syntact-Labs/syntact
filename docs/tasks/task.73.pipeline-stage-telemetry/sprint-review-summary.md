# Sprint Review Summary — Task 73: Pipeline Stage Telemetry

**Status:** ✅ Accepted · **Date:** 2026-07-03 · **PR:** [#339](https://github.com/Gamaroff/syntact/pull/339) → develop · **Issue:** #338 · **Epic:** epic.16.live-dogfood-loop

## Summary

Pipeline stage progress, timing, and token spend are now recorded as durable, structured `stageEvents`
in run state instead of living only in ephemeral `[pipeline:stage-N]` stdout banners and fragile trace
spans. RunReport bumps to v4 to carry the log; `live-report`/`live-trend` gain per-stage analytics that
answer epic.16's "which stage is slowest / where do failed runs stall / where do the tokens go?".

## Key Deliverables

- **`stage-events.ts`** — pure helper (`withStageEvent`, `stageDurations`, `stageTokenDeltas`) + additive
  `stageEvents` state field (bounded ≤ ~30 by loop caps; observability-only, ADR 0001 preserved).
- **Write-site adoption** — every `currentStage` write emits an event; a new per-QA-cycle site adds
  `gate=…` events. Develop/QA loops + finalise/commit carry running token totals.
- **RunReport v4** — `stable.stageSequence` (deterministic routing-shape gate, deep-array diff),
  `volatile.stageEvents`, and full `volatile.tokenUsageDetail`. Backward-tolerant: pre-v4 archives parse.
- **Analytics** — `live-report` per-stage section (avg duration, token delta, slowest stage, stall stage);
  `live-trend` additive `stageCount` + low-confidence token flag.
- All 17 e2e baselines regenerated to v4.

## Testing & QA

- QA Gate: **PASS (100/100)**, 0 issues; adversarial diff code review found **0 correctness bugs**.
- 1444 unit + 103 eval + 58 full-spine harness tests pass; `e2e:file --check` 17/17 green; typecheck + lint clean.

## Breaking Changes

RunReport schema **v3 → v4** — additive and backward-tolerant (new fields optional/nullable; loaders
degrade gracefully; state change is additive so suspended runs resume with `stageEvents: []`). All
committed baselines regenerated in-PR.

## Known Limitations / Future Work

2 optional low-severity cleanups (advisory, non-blocking): null-vs-`[]` semantics for an empty
`stageEvents`, and the first stage's duration folding run-startup time. Neither affects correctness.
