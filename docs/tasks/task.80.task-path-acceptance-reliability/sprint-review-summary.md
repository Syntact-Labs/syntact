# Sprint Review Summary — Task 80: develop-task acceptance reliability

**Status:** ✅ ACCEPTED — 2026-07-06
**PR:** [#354](https://github.com/Gamaroff/syntact/pull/354) → develop
**QA Gate:** PASS (92/100), 2 QA cycles

## What was delivered

A **diagnosis-first** investigation into why the develop-task path fails to accept the dogfood task fixture
(5/8 in the task.78 benchmark, all QA-gate-driven), plus a landed-and-measured remediation attempt.

**Root cause (empirically established):** all failures terminate at `qaCycleCount=1` on *non-actionable* QA
findings. The QA judge is *correctly* flagging real **DoD-bookkeeping/formatting gaps** (unchecked checkbox,
absent Progress Tracking, `format:check` failing on the pipeline's own committed implementation report) — not
being harsh. It is driven by the config-shaped fixture, **not** a task-path code weakness (qa-fix is at story
parity).

## Key result — the re-benchmark earned its keep

The chosen remediation (**Option B**: raise the review/judge tier to `deepseek-v4-pro`) was landed **and
re-benchmarked live**. With `review=deepseek-v4-pro` fully active, the deepseek run **still hit
`concerns-unfixable`** — empirically disproving Option B for the deepseek case. A stronger judge cannot resolve
concerns that are *true*. This redirected the fix to the real lever.

## Changes landed

- `src/mastra/agents/model-config.ts` — `review` tier default → `deepseek-v4-pro` (acceptance-gating judge on
  the strong primary); env/doc surface aligned (`README`, `.env.example`, live-e2e runbook) after QA caught the
  original change was masked by `MODEL_TIER_REVIEW` env pins.
- Diagnosis + QA + DoD artifacts co-located under `docs/tasks/task.80.*`.
- **Follow-up authored:** `task.81` — develop-agent DoD-bookkeeping compliance + `format:check`-on-impl-report,
  which carries the acceptance-parity targets (SC1/SC2).

## Deferred (to task.81, with rationale)

SC1/SC2 (acceptance ≥ ~5/6; gemini improvement) are **not** achievable by Option B and are carried to task.81
with the empirically-identified lever. Acceptance stayed gate-authoritative — no gate/DoD weakening.

## Demo notes

`modelTierIds(process.env)` now resolves `review → deepseek/deepseek-v4-pro` with `.env` loaded (was `-flash`).
typecheck + 85 specs + lint green; e2e baselines unaffected (`modelTiers` is a volatile RunReport field).
