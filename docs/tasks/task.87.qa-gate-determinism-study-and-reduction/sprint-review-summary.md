# Sprint Review Summary — Task 87

**Task:** QA gate-decision determinism: study + reduction
**Status:** ✅ Accepted (2026-07-08)
**PR:** [#368](https://github.com/Gamaroff/syntact/pull/368) → develop · **Issue:** [#366](https://github.com/Gamaroff/syntact/issues/366)
**QA Gate:** PASS (100/100) · **QA Cycles:** 1

---

## Summary

Quantified and reduced the `qaStoryAgent` QA judge's run-to-run `PASS↔CONCERNS` sampling variance — the
residual reliability ceiling after the task.80→86 lineage. Delivered an isolated judge-replay study harness
and a `temperature: 0` pin on the judge, with a hard non-suppression guard.

## Success Criteria Met

1. ✅ Phase 1 study committed — N=5 × 2 models (deepseek-v4-pro, gemini-2.5-flash) × 3 fixtures; 11 trend rows + write-up.
2. ✅ Phase 2 drives the `PASS↔CONCERNS` flip to zero (gemini borderline `flipRate 0.20 → 0.00` at temp 0).
3. ✅ format:check / lint / typecheck / 1567 unit tests green.
4. ✅ Non-suppression holds — `task-substantive` `allNonAccepting=true` in every cell, before & after the pin.
5. ✅ QA/model docs updated with the pin rationale.

## Key Features Delivered

- **Isolated judge-replay harness** (`scripts/e2e/judge-replay.ts` + pure core + 13 unit tests) — measures judge sampling variance on a byte-constant input; reuses `isNonActionableConcerns` for the cosmetic/substantive split.
- **Temperature-0 pin** at the single QA-judge call site — agent/call-scoped, non-suppressing.
- **Propagation proof** — the temp-1.5-vs-0 contrast demonstrates the temperature parameter reaches the model through the gemini/OpenModel gateway.
- **Committed study** — `docs/testing/gate-determinism-study.md` + `gate-determinism-trend.jsonl`.

## Files

Core: `src/mastra/pipeline/loops/qa-loop-body-step.ts`, `src/mastra/agents/develop-story/qa-story-agent.ts`.
Harness: `scripts/e2e/judge-replay.ts`, `judge-replay-core.ts` (+ spec), `fixtures/judge-replay/*`.
Docs/data: `docs/testing/gate-determinism-study.md`, `gate-determinism-trend.jsonl`, `docs/tasks/task-registry.md`.

## Testing & QA

1567 unit tests pass (incl. 13 new). typecheck/lint/format green. QA gate PASS (100/100); code review found 0 correctness bugs (2 low advisory cleanups, applied). NFRs all PASS.

## Known Limitations / Future Work (non-blocking)

- The bounded run demonstrated propagation on the gemini/OpenModel path; the DeepSeek gateway's residual `CONCERNS↔FAIL` *severity* wobble (non-suppressing) is not independently closed — a DeepSeek borderline high-vs-0 arm is the follow-up.
- Phase 2b bounded cosmetic re-vote deliberately not implemented (2a sufficient); its design is retained for severity-label determinism if ever needed.
- Full `{deepseek, google} × {task, story}` matrix (incl. dogfood-derived borderline inputs) is the documented scaling follow-up.
