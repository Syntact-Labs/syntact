# Sprint Review Summary: Task 38 — Live agent-contract smoke for the develop-task agents

**Status:** ✅ Accepted · **Date:** 2026-06-25 · **PR:** [#255](https://github.com/Gamaroff/syntact/pull/255) · **Issue:** [#249](https://github.com/Gamaroff/syntact/issues/249)
**QA Gate:** PASS (100/100)

## Summary

Added a guarded, token-spending smoke check (`scripts/agent-contract-smoke.ts`, `npm run smoke:agents`) that drives each of the six develop-task role agents through the production `generateStructured` wrapper and asserts schema-valid structured output on the configured model tier. Part 2 of 3 of the develop-task E2E test system (with task.37 deterministic full-spine harness and task.39 dogfood run): where task.37 proves *wiring* at zero cost, this proves the **real agents** clear the structured-output contract — the single highest-likelihood blocker of a live dogfood run.

## Key Features Delivered

- **Guarded runner** — bare invocation prints usage and exits 0 (zero token spend); `--run`/`SMOKE=1` to execute; `--helpers` to also cover the five analysis-tier helpers.
- **Faithful contract checks** — reuses the production 3×-retry + `extractJsonObject` fence-fallback path; mirrors each real step's `generate` options (`maxSteps: 50` for `develop`/`qaFix`/`finalise`; `attempts: 2` for the workspace-mutating agents); per-agent first-shot-vs-recovered reporting.
- **No infra** — a throwaway `mkdtempSync` working dir lets the tool-bearing agents' `repoRoot` resolve; no clone/branch/PR/tracker.
- **Pre-flight config check** — a missing tier credential reports as CONFIG ERROR (exit 2) before any spend, never a false FAIL.
- **Tier-swap gate** — `configureOpenModelEnv()` bootstrap + `MODEL_TIER_*` overrides; re-run after switching tiers.

## Files

- **New:** `scripts/agent-contract-smoke.ts`
- **Modified:** `package.json` (`smoke:agents` script), `docs/development/dogfood-test-repo.md` (pre-dogfood agent-contract gate reference)

## Testing & QA

- Full spec suite: **1119/1119 pass, 0 fail** (no regressions).
- Static gates: `tsc --noEmit`, `biome lint`, `biome format` all clean.
- Live self-validation: **6/6 role agents PASS first-shot** (no fence-fallback) on the configured **DeepSeek** tier — the exact fence-prone reasoning family the smoke guards against.
- Step 3b adversarial code review: 0 findings.

## Impact

Direct, isolated, cheap confidence that the configured models emit parseable structured output for every develop-task role — surfaced *before* an expensive live pipeline run, with a per-agent/per-tier report that pinpoints any offender instead of an opaque mid-pipeline HALT.

## Known Limitations / Future Work

- Tier matrix recorded on the configured DeepSeek tier only; an optional Gemini-default parity run is on-demand.
- When task.40 lands, `qaCodeReviewAgent` is added as the 7th CORE (review-tier) check (task.40 Phase 4 owns the edit).
- The `--run` matrix is not wired into default CI by design (spends tokens, needs credentials).
