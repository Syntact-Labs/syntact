# Bug Report: Task 116 - smoke-local-only.ts crashes on import if MODEL_LOCAL_ONLY is already ambient

**Task**: [task.116.model-tier-fallback-local-only-guard.md](./task.116.model-tier-fallback-local-only-guard.md)
**Bug ID**: TASK-116-BUG-1
**Severity**: MEDIUM
**Priority**: P2
**Status**: Closed
**Found By**: QA Engineer (diff code review, CR-1)
**Date Found**: 2026-07-15

## Description

`scripts/smoke-local-only.ts` sets `process.env.MODEL_LOCAL_ONLY = '1'` *after* its static `import`
line, relying on the fact that the import's top-level evaluation runs first and (in the documented
happy path) observes `MODEL_LOCAL_ONLY` still unset. But if `MODEL_LOCAL_ONLY=1` is **already**
ambient in the invoking shell/`.env` before the script runs (exactly the scenario a deployer who
skipped or forgot the documented step-4-before-step-5 ordering would hit), `model-config.ts`'s eager
module-level exports (`codeModelConfig` etc.) throw during the hoisted `import` — before the script's
own `process.env.MODEL_LOCAL_ONLY = '1'` line, and before its per-tier `try/catch` ever runs. The
script crashes with a raw unhandled stack trace instead of printing the clean per-tier PASS/FAIL
report it exists to provide.

The deploy-contract documentation (§10) already tells deployers to run the smoke script *before*
setting `MODEL_LOCAL_ONLY=1` in their real shell — but the script itself has no defense if that
order is violated (a stale `.env`, a re-run after step 5, a CI job that sources `.env` once for the
whole pipeline).

## Steps to Reproduce

```bash
MODEL_LOCAL_ONLY=1 node --experimental-strip-types scripts/smoke-local-only.ts
```

## Expected Behavior

A per-tier `✅`/`❌` compliance report, same as when `MODEL_LOCAL_ONLY` is unset beforehand.

## Actual Behavior

Unhandled exception at `model-config.ts:314` (inside `assertLocallyRoutable`, thrown from the eager
`codeModelConfig` export at module top level) — the process exits with a stack trace, no report is
printed.

## Impact

Low-frequency but real: a deployer who runs the smoke script a second time after already exporting
`MODEL_LOCAL_ONLY=1` (e.g. re-validating after an env change, or a CI step that doesn't isolate env
between pipeline stages) gets a confusing crash instead of the tool's intended clean report. Does not
affect `resolveTierModel`/`resolveScorerModel`'s own correctness — only the smoke script's
resilience to invocation order.

## Recommendation

Convert the static import to a dynamic `await import('../src/mastra/agents/model-config.ts')`,
executed **after** explicitly deleting/clearing `process.env.MODEL_LOCAL_ONLY` (`delete
process.env.MODEL_LOCAL_ONLY`), so the eager module-level exports never observe an ambient
`MODEL_LOCAL_ONLY=1` regardless of how the script is invoked. Set
`process.env.MODEL_LOCAL_ONLY = '1'` immediately after the import resolves, before calling the
resolvers — same effect as today, but no longer dependent on the caller's shell state at process
start.

## Developer Fix Cycle

### Iteration 1

#### Investigation (New → In Progress)

**Date**: 2026-07-15
**Developer**: Claude (develop-task pipeline, qa-fix step)

**Investigation Notes**:
- Confirmed root cause exactly as QA described: `model-config.ts`'s eager module-level exports
  (`codeModelConfig`, `reviewModelConfig`, `analysisModelConfig`, `scorerModel`) evaluate at the
  moment the module is imported, using whatever `process.env` looks like at that instant.
- The original script's `process.env.MODEL_LOCAL_ONLY = '1'` line ran *after* its static `import`
  statement — but static imports are hoisted, so that assignment never had a chance to influence the
  import's own top-level evaluation. If `MODEL_LOCAL_ONLY` was already `'1'` in the ambient shell/
  `.env`, the eager exports would already throw before the assignment line was ever reached.
- Reproduced live: `MODEL_LOCAL_ONLY=1 node --experimental-strip-types scripts/smoke-local-only.ts`
  threw an unhandled exception at `model-config.ts:314`, exactly as reported.

**Root Cause Analysis**: Static `import` statements in ES modules are hoisted and evaluated before
any other top-level code in the importing module, regardless of source-line order. Assigning to
`process.env` *after* a static import can never affect that import's own evaluation.

**Proposed Fix**: Switch to a dynamic `await import(...)`, which is NOT hoisted — it runs at the
point it's written. Explicitly `delete process.env.MODEL_LOCAL_ONLY` immediately before the dynamic
import (defensive — guarantees the eager exports see an unset flag regardless of ambient state),
then set `process.env.MODEL_LOCAL_ONLY = '1'` immediately after the import resolves, before calling
the resolvers directly.

#### Fix Implementation (In Progress → Ready for QA)

**Date**: 2026-07-15

**Root Cause**: Static import hoisting meant the script's own `MODEL_LOCAL_ONLY='1'` assignment
could never run early enough to prevent the eager module-level exports from observing an
already-ambient `MODEL_LOCAL_ONLY=1`.

**Fix Description**:
- `scripts/smoke-local-only.ts`: replaced the static `import { resolveScorerModel, resolveTierModel,
  type ModelTier }` with `delete process.env.MODEL_LOCAL_ONLY;` followed by a dynamic
  `const { resolveScorerModel, resolveTierModel } = await import('../src/mastra/agents/
  model-config.ts')`, plus a separate `import type { ModelTier }` (type-only, erased at compile
  time, no runtime ordering effect). `process.env.MODEL_LOCAL_ONLY = '1'` now runs after the dynamic
  import resolves, guaranteeing the eager exports always evaluate guard-free regardless of the
  caller's shell state at process start.

**Files Modified**:
- `scripts/smoke-local-only.ts` — dynamic import + explicit env clear

**Testing**:
- Reproduced the exact bug repro command (`MODEL_LOCAL_ONLY=1 node ... scripts/smoke-local-only.ts`)
  before the fix (crash confirmed) and after (clean per-tier report, exit 1 for the non-compliant
  ambient config — no crash).
- Regression: re-ran the fully-local synthetic config (`MODEL_TIER_*` + `*_FALLBACK` all
  `openai-compatible/*`, `MODEL_LOCAL_ONLY` unset beforehand) — still passes clean, exit 0, no
  behavior change from before the fix.
- `tsc --noEmit`: clean. `biome lint`/`biome format`: clean (format required one auto-fix to wrap
  the dynamic import's argument — applied).
- Full repo test suite: 1815/1815 pass, 0 fail — no regressions.

**Verification Steps for QA**:
1. `MODEL_LOCAL_ONLY=1 node --experimental-strip-types scripts/smoke-local-only.ts` — should print a
   per-tier `❌` report (given this repo's dev `.env` isn't fully local) and exit 1, NOT crash with a
   stack trace.
2. Re-run with a fully-local synthetic env (all `MODEL_TIER_*`/`*_FALLBACK`/`SCORER_MODEL` set to
   `openai-compatible/*`, `OPENAI_COMPATIBLE_BASE_URL` set) and `MODEL_LOCAL_ONLY` left unset
   beforehand — should print all `✅` and exit 0.

## QA Verification (Cycle 2 — 2026-07-15)

Both verification steps confirmed live. An independent Explore-agent re-review (fresh instance,
no memory of the original finding) scoped to this file's diff returned zero findings and
independently re-verified the fix using the same repro command plus `tsc --noEmit`/`biome lint`.
Full repo test suite: 1815/1815 pass.

**Status History**:

| Date | Status | Changed By | Notes |
|------|--------|------------|-------|
| 2026-07-15 | New | QA Engineer | Found via diff code review (CR-1), promoted to gate via `code_review_blocking=true` |
| 2026-07-15 | In Progress | Claude (qa-fix) | Investigation + fix implemented |
| 2026-07-15 | Ready for QA | Claude (qa-fix) | Fix pushed, verified live + full suite green |
| 2026-07-15 | Closed | QA Engineer (cycle 2 re-review) | Verified fixed, zero new findings, gate → PASS |
