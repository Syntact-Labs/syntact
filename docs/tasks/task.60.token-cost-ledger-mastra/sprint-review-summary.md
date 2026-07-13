# Sprint Review Summary — Task 60

**Task:** Cross-task token-cost ledger for the Mastra develop pipeline
**Status:** ✅ Accepted (2026-06-30)
**PR:** [#305](https://github.com/Gamaroff/syntact/pull/305) (merged to `develop`) · **Issue:** [#304](https://github.com/Gamaroff/syntact/issues/304) (closed)
**Quality Score:** 95/100 · **QA Gate:** PASS

---

## What shipped

Two capabilities on top of the existing vendor-neutral per-run token capture (task.46 counter + task.59
report cell):

1. **Cross-task token-cost ledger** — `docs/development/token-cost-ledger.md`, auto-maintained at the
   commit terminal. One row per work item; `Total tokens` summed across every run of that item; idempotent
   on resume (keyed by report stem). Committed with the PR, so it aggregates committed (success) runs.

2. **Every-terminal report hardening** — the report-finalisation hook now reads the live `requestContext`
   token counter (with a `state.tokenUsage` fallback), so a run that hard-errors **before** the
   commit/finalise terminals still stamps a real `Token Cost` figure instead of `unavailable`.

Vendor-neutral by construction: the counter sums `{inputTokens, outputTokens, totalTokens}` identically
across Gemini, OpenModel (DeepSeek/GLM/Qwen) and OpenRouter.

## Key features

- New strip-safe, injectable-I/O, no-throw ledger writer (`src/mastra/tools/develop-story/token-cost-ledger.ts`)
  with a hidden authoritative data block + rendered aggregate table.
- Success-path upsert wired into `commit-step.ts`; ledger path staged with the PR.
- `cleanup.ts` finalisation hook reads the live counter; `readRunTokenUsage` narrowed additively to a
  read-only `Pick<UsageStore,'get'>` view.

## Files

| Area | File |
|---|---|
| New module | `src/mastra/tools/develop-story/token-cost-ledger.ts` (+ `.spec.ts`) |
| Success-path upsert | `src/mastra/pipeline/steps/commit-step.ts` |
| Every-terminal hardening | `src/mastra/pipeline/workspace/cleanup.ts` (+ `.spec.ts`) |
| Read-only narrowing | `src/mastra/pipeline/agents/usage-accounting.ts` |
| Docs | `docs/development/pipeline-runner.md` |

## Testing & QA

- Full unit suite: **1322/1322 pass** · `tsc --noEmit`: **0 errors** · biome lint: warnings-only.
- Adversarial diff code review: **0 correctness bugs**; 1 LOW advisory (internal write no-throw).
- NFRs: Security ✅ · Performance ✅ · Reliability ✅ · Maintainability ✅.

## Impact

Opening `docs/development/token-cost-ledger.md` now shows what each task/story cost in tokens to
completeness, and every implementation report carries an honest cost figure regardless of how the run
ended.

## Known limitations / future work

- The cross-task ledger persists **committed (success) runs only** (failed runs don't commit) — the per-run
  report still carries the hardened cost on every terminal. Documented & accepted in Scope.
- No real-money (USD) / per-model pricing — tokens only (possible later task).
- Future cleanup: wrap the ledger `write()` in try/catch internally so the no-throw guarantee is
  self-contained (today the sole caller wraps it).
