# Sprint Review Summary — Task 46

**Task:** Pipeline runner: surface token cost + fix Stage-8 commit epic-less id-display glitch
**Status:** ✅ Accepted (2026-06-27)
**PR:** [#268](https://github.com/Gamaroff/syntact/pull/268) → develop
**Issue:** [#266](https://github.com/Gamaroff/syntact/issues/266)
**QA Gate:** PASS (90/100)

## Summary

Two observability fixes from the task.39 controlled dogfood run (FIX-5):
1. The interactive pipeline runner now prints a **per-run token total** so unattended multi-item sweeps can be budgeted. Mastra's `WorkflowResult` doesn't expose usage, so the total is actively aggregated from every agent call via a `requestContext` counter.
2. The shared Stage-8 commit step no longer renders a meaningless `?.` prefix for a standalone task — it now shows `task.{id}` and no longer miscalls a task a "story". Story output is byte-identical.

## Key Changes

- **New** `src/mastra/pipeline/agents/usage-accounting.ts` — pure per-run token accumulator (12 unit tests).
- `generateStructured` folds each agent result's usage into the counter (12/14 call sites); 2 direct `.generate()` calls instrumented explicitly.
- **New** `resolveWorkItemDisplay()` in `pr-title.ts` (reuses `resolveWorkItemKind`; +4 unit tests); used by `commit-step.ts`.
- Optional `tokenUsage` added to pipeline state; commit step copies the run total into `state` for the runner to print.

## Testing & QA

- Full suite **1163/1163** (78 suites); `tsc --noEmit` clean; Biome lint+format clean.
- Adversarial Step-3b diff code review: 0 findings.
- NFR: Security/Performance/Reliability/Maintainability all PASS.

## Known Limitations / Follow-ups

- **SC4** — end-to-end live/harness run (non-empty token total + `task.{id}` vs `{epicId}.{id}` for both work-item kinds) is deferred to manual per the task testing strategy. Recommended as a follow-up.
- `state.tokenUsage` is written only on the success path (commit stage); a run that exits before commit prints "Token usage: unavailable" — acceptable for the sweep-budgeting use case.

## Impact

Developer-facing observability for the pipeline runner + a correctness fix to the shared commit step's id display (affects both story and task pipelines; story path unchanged). No product-facing behaviour change.
