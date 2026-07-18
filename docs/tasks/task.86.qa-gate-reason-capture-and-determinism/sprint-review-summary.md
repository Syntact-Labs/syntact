# Sprint Review Summary — Task 86: QA gate-reason capture

**Status:** ✅ Accepted (2026-07-07)
**PR:** [#367](https://github.com/Gamaroff/syntact/pull/367) → develop
**Issue:** [#364](https://github.com/Gamaroff/syntact/issues/364)
**QA Gate:** PASS (100/100)

## Summary

Captured **why** the QA gate returns its terminal verdict — the gate's `top_issues` roll-up — and threaded it additively through `state → RunReport (volatile) → live-trend → findings → live-report`. A non-acceptance is now diagnosable from committed artifacts alone, without a 5–7 min / ~490k-token re-run. Fully observability-only: inert to gate routing, finalise, and the judge.

## Key features delivered

- Pure, bounded `distilGateReason(gate, cosmetic)` + `GateReason` (≤3 findings, ≤160 chars, severity roll-up) with `cosmetic = isNonActionableConcerns(gate)` single-sourced.
- Additive `state.terminalGateReason`, written alongside every `lastQaGate` state write (never diverges; guarded null at pre-gate halts).
- RunReport schema v5→v6 with `volatile.gateReason` (never diffed → no baseline churn, no `run-report-diff.ts` change); pre-v6 back-compat (`gateReason: null`).
- `live-trend` row `gateReason` + `projectGateReason`; findings-stub renders the terminal reason; `live-report --json` per-(scenario, model) cosmetic-vs-substantive `concernsBreakdown`.

## Technical details

- Files: `qa-gate-output.ts`, `pipeline-state.ts`, `qa-loop-body-step.ts`, `run-report.ts`, `run-report-diff.ts`, `live-trend.ts`, `finding.ts`, `scripts/e2e/findings-to-task-stub.ts`, `live-report.ts` (+ 4 specs), 17 regenerated baselines, `task-registry.md`.
- Mirrors the `volatile.modelTiers` / `projectModelTiers` (task.74) precedents 1:1; pure strip-types-safe helpers.

## Testing & QA

- `npm test` 1554/0 · `npm run harness` 61/0 · typecheck 0 · lint 0 · `e2e --check` green (17 scenarios).
- Adversarial diff review: 0 correctness bugs; 1 advisory cleanup (CR-1).
- End-to-end proof: `story-concerns-unfixable` baseline carries a populated cosmetic `gateReason`.

## Known limitations / future work

- CR-1 (advisory): reuse `gateReasonReportSchema` in `finding.ts`/`live-trend.ts` to prevent shape drift.
- Follow-up **task.87**: live determinism study + `qaStoryAgent` judge determinism reduction, gated on this task's `gateReason.cosmetic` signal.
