# Sprint Review Summary — Task 82: Easy-to-configure HITL for PRs

**Status:** ✅ Accepted (2026-07-05) · **PR:** [#349](https://github.com/Gamaroff/syntact/pull/349) → develop · **Issue:** [#348](https://github.com/Gamaroff/syntact/issues/348) · **QA Gate:** PASS (100/100)

## Summary

Turned the pipeline's existing-but-buried human-in-the-loop (HITL) approval-gate subsystem into a one-flag switch on both HITL drivers — the interactive `npm run pipeline` and the dogfood e2e cycle — and let a gated dogfood run leave its PR **open** for review instead of auto-closing it. Pure additive plumbing over the reused `pre-finalise` gate; no new gate, and the autonomous default is byte-identical to before.

## Key features delivered

- **Shared gate resolver** — `resolveApprovalGates()` (env `PIPELINE_APPROVAL_GATES` + `--gates` flag): comma-split, trim, dedupe, validate against the canonical gate enum, throw on unknown, empty → `[]`. Single source of parsing for both drivers.
- **Interactive `pre-finalise` / `on-halt`** — `scripts/pipeline.ts` now answers those suspends in-terminal (approve/deny + note; continue/abort/override), not just the two clarification gates.
- **Dogfood pause-and-leave-open** — `--gates` / `--keep-branches` flags thread through env into the headless runner, which handles a `suspended` terminal (exit `4`), skips remote-branch teardown, and leaves the PR open for review.
- **Exit-code contract** — new `CYCLE_EXIT.suspended = 4` with a severity-aware fold that ranks a suspended run *below* a regression (never masks one under `--kind all`).
- **Runbook** — documents every knob, exit 4, and the pause-and-leave-open semantics.

## Technical details

- **Files:** `src/mastra/pipeline/gates/resolve-approval-gates.ts` (+ spec); `scripts/pipeline.ts`; `scripts/e2e/dogfood-cycle-core.ts` (+ spec); `scripts/e2e/dogfood-cycle.ts`; `scripts/e2e/run-e2e-live.ts`; `docs/runbooks/live-e2e-dogfood-run.md`.
- **Reused unchanged:** `finalise-step.ts`, `approval-gates.ts`, `approval-gate-step.ts`, `approval-decision.ts`, `pre-finalise-payload.ts`, `dogfood-reset.ts`.

## Testing & QA

- `npm run typecheck` ✅ · `npm run lint` ✅ · `npm test` ✅ (1486/1486; resolver 13/13, dogfood-cycle-core 11/11).
- QA: 2 cycles — cycle 1 CONCERNS (CR-1: suspended-run report handling) → qa-fix → cycle 2 PASS (100/100).

## Security & compliance

- Security PASS — NFR8 preserved (gate payload carries context only); gate names validated (fail-loud on unknown); no new secret/crypto surface.
- Compliance N/A — internal developer tooling.

## Known limitations / future work

- Two success criteria are real-token manual integration checks (interactive approve/deny; dogfood `--keep-branches` PR-open) that cannot run inside the autonomous pipeline — code implemented and statically verified; verify manually before relying on them in production loops.

## Impact

A human can now pause a run before it accepts/closes a PR with a single flag — `npm run pipeline -- --gates pre-finalise` for full interactive approve/deny, or `npm run dogfood:cycle -- --gates pre-finalise --keep-branches` to leave a reviewable PR open — configured in one place, autonomous default unchanged.
