# Sprint Review Summary — Task 69: develop-story e2e scenario baselines

**Status:** ✅ Accepted · **Date:** 2026-07-02 · **PR:** [#332](https://github.com/Gamaroff/syntact/pull/332) → develop · **Issue:** [#331](https://github.com/Gamaroff/syntact/issues/331)

## Summary

Broadened the closed-loop e2e coverage (task.68) with one committed `RunReport` baseline per
story-specific terminal/gate path the task matrix never exercised — driven end-to-end through the real
`createDevelopPipeline` spine at zero model cost.

## Key features delivered

- **Resume seam** in `runStoryPipeline` — drives the production `resumeDevelopStoryRun` round-trip on
  suspend, asserting the live suspend point (review-clarifications / qa-gate / qa-fix) before each resume.
- **7 story scenarios**: epic-branch, review-clarifications, qa-clarifications (waiver + fix), bug-report,
  non-acceptance, concerns-unfixable.
- **Additive `RunReport.stable.bugReportsEmitted`** (schema v1→v2) — a diffable emitted-artifact signal;
  the bug-report scenario captures `2`.
- CI: `e2e.yml` unchanged — the `--check` gate auto-loops every registered scenario.

## Testing & QA

- QA Gate: **PASS** (100/100). NFRs all PASS.
- `npm test` 1352/1352 · `npm run harness` 58/58 · `npm run e2e:file -- --check` 17/17 (deterministic).
- Code review: 0 blocking; 1 robustness finding applied in-cycle, 1 intentional design note.

## Files

`scripts/e2e/run-e2e-file.ts`, `src/mastra/pipelines/develop-story/develop-story-fullspine-fixture.ts`,
`src/mastra/evals/run-report.ts`, `src/mastra/evals/run-report-diff.ts`, 7 new + 10 regenerated
`src/mastra/evals/e2e/*.baseline.json`. `.github/workflows/e2e.yml` unchanged (verified sufficient).

## Impact

Every story-specific gate/terminal route now has a committed nightly-diffed expectation — a regression on
clarification suspend/resume, epic-branch derivation, or bug-report emission fails `--check` with a concrete
Finding, the same protection the task path gained in task.65.

## Known limitations / future work

- Live real-token story variant → task.70 (out of scope).
- Optional: make `bugReportsEmitted` `.optional()` if v1 back-compat is ever needed (currently required by
  the deliberate schema-v2 bump + baseline regen).
