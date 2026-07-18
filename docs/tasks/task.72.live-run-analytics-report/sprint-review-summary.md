# Sprint Review Summary — Task 72: Live-run analytics report

**Status:** ✅ Accepted (2026-07-03)
**PR:** [#337](https://github.com/Gamaroff/syntact/pull/337) → develop
**Issue:** [#336](https://github.com/Gamaroff/syntact/issues/336)
**Epic:** epic.16.live-dogfood-loop
**QA Gate:** PASS (100/100)

## Summary

Delivered `npm run live-report` — a pure, `@mastra/core`-free cross-run analytics command over the
task.71 live dogfood evidence (archived `RunReport`s + committed `live-trend.jsonl`). It turns per-run
artifacts into per-scenario aggregates and a ranked anomaly list, closing the "evidence without
aggregation is archaeology" gap in the dogfood iterate-loop.

## Key Features

- **Per-scenario aggregates:** run count, accept rate, terminalReason / lastQaGate / lastCompleted
  distributions, qa-cycle & develop-iter avg+max, duration/token min-avg-max with trend direction.
- **Pure `findAnomalies`:** non-accepted, cycle-cap hits (imports `MAX_QA_CYCLES`/`MAX_ITER`),
  duration/token outliers (configurable multiple, ≥3-run sample), early-stall vs the modal stage —
  absolute rules ranked before relative.
- **Forward-compatible & robust:** unknown-schema reports skipped with a warning; runId dedupe
  (archive report wins); zero-rows clean exit; corrupt trend reported, not crashed.
- **Loop integration:** wired into `dogfood-cycle` as the in-process analyse step; `findings-to-task-stub
  --context` embeds a trend line into drafted stubs.

## Files

| File | Change |
| --- | --- |
| `src/mastra/evals/live-report.ts` | NEW — aggregator + anomaly pass + renderers + CLI |
| `src/mastra/evals/live-report.spec.ts` | NEW — fixture-driven specs |
| `src/mastra/evals/run-report.ts` | MOD — `parseRunReportObject` (parse-once helper, CR-1) |
| `src/mastra/evals/run-report.spec.ts` | MOD — helper test |
| `scripts/e2e/dogfood-cycle.ts` | MOD — analyse step |
| `scripts/e2e/findings-to-task-stub.ts` (+ spec) | MOD — `--context` enrichment |
| `package.json` | MOD — `live-report` script |

## Testing & QA

- `npm test`: 1418 pass / 0 fail · `typecheck` clean · `lint` 0 errors.
- QA gate PASS (100/100); Step 3b code review: 0 bugs, 1 advisory cleanup (applied).

## Known Limitations / Future Work

- Per-stage duration/token analytics deferred to task.73 (needs `stageEvents`).
- Local archive is runner-local + gitignored; committed `live-trend.jsonl` is the cross-machine history.
