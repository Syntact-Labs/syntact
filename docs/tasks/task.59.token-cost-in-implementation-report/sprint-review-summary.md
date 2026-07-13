# Sprint Review Summary — Task 59

**Task:** Document per-run token cost in the implementation report
**Status:** ✅ Accepted (2026-06-30)
**PR:** [#303](https://github.com/Gamaroff/syntact/pull/303) → `develop`
**GitHub Issue:** [#300](https://github.com/Gamaroff/syntact/issues/300)
**QA Gate:** PASS (100/100)

---

## Summary

Made the pipeline's per-run token cost **durable**. Previously the runner printed the per-run token total once to stdout and nothing on disk recorded what a run cost. This task adds a `Token Cost` row to the generated implementation report header, stamped at **every** run terminal (success commit + failure/halt/abort/non-acceptance cleanup hook), so the committed run artifact shows its cost. Natural sibling of PR #297.

## Success Criteria Met

- ✅ Every generated report (success and non-success) shows a populated `Token Cost` cell.
- ✅ The success-path cell matches the runner's stdout total (same formatter + counter).
- ✅ A run with no recorded usage shows `unavailable (no agent calls recorded)`.
- ✅ `finaliseReport` omitted-`tokenCost` behaviour unchanged; `assertReportFinalised` success gate unaffected.
- ✅ `implementation-report.ts` stays a pure, relative-import-free, strip-types-safe module.

## Key Changes

| File | Change |
|------|--------|
| `src/mastra/pipeline/agents/usage-accounting.ts` | New `formatRunTokenCost` helper (reuses `formatRunTokenUsage` minus the label). |
| `src/mastra/tools/develop-story/implementation-report.ts` | Seed `Token Cost` row in `reportSkeleton`; stamp it in `finaliseReport` (optional `tokenCost?` arg, always fires). |
| `src/mastra/pipeline/steps/commit-step.ts` | Success terminal passes the live `requestContext` cost. |
| `src/mastra/pipeline/workspace/cleanup.ts` | Non-success finalisation hook passes the cost from `state.tokenUsage`. |
| 3 co-located specs | Formatter, seeded/stamped row, omitted-arg → `unavailable`, failure-terminal present/absent. |

## Testing & QA

- Unit: full suite **1313/1313**; 3 affected specs **53/53**; `tsc --noEmit` clean; biome lint clean.
- Regression: `deny-teardown.harness.ts` 1/1; `develop-task-fullspine.harness.ts` 16/16.
- Diff code review (adversarial, Step 3b): **0 findings**; confirmed backward-compat, schema-shape match, sentinel survival, no double-stamp.
- NFR: Security PASS, Performance PASS, Reliability PASS, Maintainability PASS.

## Breaking Changes

None — API-stable (`tokenCost` optional; seeded row additive).

## Known Limitations / Future Work

- Surfacing cost in the finalise **DoD artifact / PR comment** (`buildDodBody`) was deliberately scoped out (acceptance-only surface that misses failed/halted runs) — deferred follow-up.

## Demo Notes

Open any run's `task.N.implementation.M.md` (which ships in the PR diff) — the header table now shows a populated `Token Cost` cell matching the runner's stdout total, on every terminal outcome.
