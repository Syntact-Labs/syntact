# task.99 — Live oscillation run (Tier 2 / SC4): the cross-cycle decision ledger, sighted end-to-end

**Date:** 2026-07-10
**Scenario:** `dogfood-story1` (story.1.1 add-and-list-tasks), live against `Gamaroff/syntact-dogfood`
**Run ID:** `1c2a624e-bbfe-4040-88eb-575d9ed8e0ce`
**Framework SHA:** `6691767` (this task.99 branch, with the SC1 injection + the SC4 env-gated capture seam)
**Outcome:** ✅ accepted · exit 0 · **qaCycleCount = 2** · ~20.3 min · 1,267,472 tokens · PR [#70](https://github.com/Gamaroff/syntact-dogfood/pull/70)

> Companion to the deterministic Tier-1 proof (`qa-loop-body-step.harness.ts` → `task.99 / ledger
> multi-cycle`). Tier 1 proves the wiring model-free and CI-durably; this Tier-2 run **sights the same
> behaviour end-to-end with a real judge**, closing the confidence gap dogfood run4 left open (run4
> accepted both paths at cycle 1, so it never exercised the ≥2-cycle decision-ledger branch).

## Model tiers (the judge that received the ledger)

| Tier | Primary | Fallback |
|------|---------|----------|
| code | `openrouter/deepseek/deepseek-v4-pro` | `google/gemini-2.5-flash` |
| **review (the QA judge)** | **`openrouter/deepseek/deepseek-v4-pro`** | `google/gemini-2.5-pro` |
| analysis | `openrouter/deepseek/deepseek-v4-flash` | `google/gemini-2.5-pro` |

The acceptance-gating **judge was DeepSeek** — the ledger threading is model-independent (matches the
task.80→86 finding that the QA-loop behaviour is fixture-driven, not Anthropic-specific).

## How oscillation was engineered

task.98's early-accept hysteresis makes `dogfood-story1` single-cycle in the common case (run4:
`qaCycleCount=1`). To reliably reach ≥2 cycles (per R2), the run set **`E2E_LIVE_QA_EARLY_ACCEPT=false`**
(a new env-gated override in `run-e2e-live.ts`; unset ⇒ schema default `true` ⇒ byte-identical to
production). This restores strict `PASS`+zero-issue exit, so cycle-1's residual findings route to qa-fix
and the loop re-reviews on cycle 2 — the run3-style behaviour, on demand.

Direct in-context capture used a second env-gated seam, **`QA_LEDGER_DEBUG_DIR`**, which writes the exact
per-cycle judge preamble to disk at the judge call site (no-op when unset → production byte-unchanged).

## What was observed

**Stage sequence:** `… create-pr → qa-loop-body → qa-loop-body → finalise → commit` — two QA cycles.

### SC4.1 — qaCycleCount ≥ 2 ✅
Run report `stable.qaCycleCount = 2`; two `qa-loop-body` entries in `stageSequence`.

### SC4.2 — the ledger preamble appeared in the cycle-2 judge context ✅

Captured judge preambles (`QA_LEDGER_DEBUG_DIR`):
- **cycle 1** — `grep -c "decision ledger"` → **0** (fresh run; the preamble carried only the code-review
  context, no ledger — exactly as designed for cycle 1).
- **cycle 2** — `grep -c "decision ledger"` → **1**. The cycle-2 judge received, verbatim:

  ```
  ## Prior QA adjudications (decision ledger — cycles 1..1)
  You have adjudicated this work item before. The entries below are SETTLED decisions:
  - Do NOT re-open an aspect a prior cycle adjudicated UNLESS the LATEST qa-fix diff touched it.
  - If you believe a prior cycle's directive was wrong, report it as a SINGLE advisory `conflict` finding …
  - The latest diff IS fully in scope: NEW defects introduced by the most recent fix must be reported …

  Cycle 1 — CONCERNS: REQ-1 (medium) "… does not check for duplicate task titles …" → action "…duplicate-title guard…"
   | REL-1 (low) "crypto.randomUUID() … may not be available in all test environments …" → action "Add a jsdom polyfill …"
   | MNT-1 (low) "… could be wrapped in useCallback …" → action "Wrap handleSubmit in useCallback …"
   | fix: qa-fix modified src/App.tsx,src/App.test.tsx,src/setupTests.ts
  ```

  This is the exact cross-cycle wiring run4 skipped: the rendered ledger — carrying cycle-1's **settled
  verdicts** and the anti-relitigation instruction — was threaded into the **live** cycle-2 judge prompt.

### SC4.3 — cycle-1 settled findings were NOT re-litigated on cycle 2 ✅

- **Cycle 1 verdict:** `CONCERNS` — REQ-1 (medium, duplicate-title), REL-1 (low, `crypto.randomUUID`
  portability — *the exact run3 ping-pong trigger*), MNT-1 (low, `useCallback`). qa-fix addressed them
  (modified `src/App.tsx`, `src/App.test.tsx`, `src/setupTests.ts`).
- **Cycle 2 verdict:** clean **`PASS`** — `gateReason = { verdict: PASS, issueCount: 0 }`, `accepted=true`.
  The judge, holding the ledger, treated the settled items as settled and did **not** reopen them as fresh
  reversing directives.

**Contrast with the run3 pathology** (`docs/testing/dogfood-run-2026-07-10-run3.md`): there the same
`randomUUID` finding ping-ponged across **5** cycles (praised → flagged medium → removed → flagged as a
deviation → polyfill introduced a real bug → FAIL). Here, with the decision ledger in the cycle-2 context,
the finding **settled in 2 cycles** to a clean PASS — the intended task.98 effect, now observed live.

## Verdict

Tier 2 confirms Tier 1 end-to-end: on a real ≥2-cycle run the decision ledger is threaded into the live
judge's cycle-2 context with the prior cycle's settled verdicts, and the settled findings are not
re-litigated. task.98's cross-cycle decision-ledger branch is **LIVE-PROVEN** — the last confidence gap
run4 left open is closed.

## Artifacts

- Deterministic proof: `src/mastra/pipeline/loops/qa-loop-body-step.harness.ts` → `task.99 / ledger multi-cycle`
- Captured judge preambles: `.claude/state/task99-ledger-debug/judge-preamble.cycle-{1,2}.txt`
- Archived run report: `.e2e/archive/live/dogfood-story1/2026-07-10T18-54-01.505Z.1c2a624e-…report.json`
- Live-trend row: `docs/testing/live-trend.jsonl` (`accepted=true qaCycles=2 tokens=1267472`)
- Instrumentation (both env-gated, no-op in production): `E2E_LIVE_QA_EARLY_ACCEPT` (`run-e2e-live.ts`),
  `QA_LEDGER_DEBUG_DIR` (`qa-loop-body-step.ts`, judge call site).
