# Sprint Review Summary — Task 105

**Task:** In-run cost/rate controls & observability metric contract
**Status:** ✅ Accepted (2026-07-13)
**PR:** [#424](https://github.com/Gamaroff/syntact/pull/424) → develop
**Issue:** [#402](https://github.com/Gamaroff/syntact/issues/402)
**QA Gate:** PASS (100/100)

## Summary

Delivered roadmap Track A items **A9** (in-run cost/rate controls) and **A10** (observability metric contract), mitigating risk **R4** (unbounded inference/compute cost). Two additive, inert-by-default behavioural changes to the pipeline spine.

## Key Features Implemented

- **In-spine budget mechanism (uncapped by default).** A pure `isRunOverBudget` predicate + env-resolved ceiling (`PIPELINE_MAX_TOKENS` / `PIPELINE_MAX_DURATION_MS`), enforced at the develop-loop and QA-loop checkpoints. On breach, the run degrades to a clean, **non-interactive** `budget-exceeded` INCONCLUSIVE terminal (task.96 `infra-error`-class) — before the next agent call, never a suspend. Ships unset ⇒ behaviour unchanged.
- **Provider-neutral metrics contract.** A Prometheus token/cost metrics spec (names/types/labels + three alert conditions: run failure, stuck QA loop, cost spike), an exporter/sink ADR-note (recommended `/metrics` route), and deployer ceiling-derivation guidance — `docs/deployment/observability-metrics-contract.md`.

## Technical Details

- **Files (core):** `usage-accounting.ts` (predicate + resolver), `run-outcome.ts` (`budget-exceeded` terminal), `pipeline-state.ts` (enum + `runBudget` field), `parse-repo-url-step.ts` (env seed), `develop-loop-body-step.ts` + `qa-loop-body-step.ts` (checkpoints).
- **Resume-safe:** ceiling captured once into durable `state.runBudget`; elapsed derived from durable `state.startedAt`.
- **Enum sync:** `run-outcome.ts` ↔ `pipeline-state.ts` drift guard extended.

## Testing & QA

- 38 unit (truth table + classification + enum-sync) + 24 harness (budget-kill + uncapped-default) + 146 ripple tests pass; typecheck + biome lint clean.
- Adversarial diff review: **0 correctness bugs**; 2 LOW advisory cleanups (recorded as future).
- All 14 Success Criteria met; NFRs all PASS.

## Security & Compliance

- Security: PASS — no secrets, no injection/exec surface, safe malformed-env handling.
- Compliance: N/A — internal pipeline infrastructure + docs-only contract.

## Documentation

New `observability-metrics-contract.md` (linked from `docs/deployment/index.md`); `production-roadmap.md` A9/A10/R4 status; `.env.example` opt-in ceilings; task-registry row.

## Known Limitations / Future Work

- CR-1 (advisory): extract the duplicated checkpoint block shared by the two loop bodies into a helper.
- CR-2 (advisory): drop the redundant `Number.isFinite` guard in `parsePositiveIntEnv`.
- Intra-agent-call wedge bounding is out of scope — the budget check fires at loop checkpoints only.
- The `/metrics` route is recommended and its emit points documented, not wired (no metrics registry today; keeps the framework sink-agnostic).
