# Sprint Review Summary — Task 39: Controlled dogfood run

**Status:** ✅ Accepted (2026-06-26) · **PR:** #256 → develop · **Issue:** #250

## Summary

Executed the bridge run: drove one live `develop-task` run (`developTaskWorkflow`) against the `syntact-dogfood` repo for the smallest real item (`task.1.eslint-prettier-config`), observed end-to-end, and produced a healthy-run baseline + go/no-go checklist for the upcoming unattended dogfood sweep.

## Outcome

- **Live run completed** (`status=success`, ~14 min) with a real PR opened against `develop`, bounded develop/QA loops, and the repo's real QA gates executing and converging to PASS.
- **Verdict: 🛑 NO-GO** for the unattended multi-item sweep — the run surfaced critical live-only defects in the develop-task pipeline.

## Key findings (→ follow-up fix tasks)

| # | Severity | Finding | Fix |
|---|---|---|---|
| 1 | Critical | PR incoherent — commit staging not scoped to the work item (322 stray `.agents/**` + docs); task.18 allowlist not holding live | FIX-1 |
| 2 | Critical | Work item never reaches `accepted`; no DoD artifact (despite `status=success`) | FIX-2 |
| 3 | High | Story/task identity bleed (review `storyFile` param, `story..1`/`qa-story`/`?.1` naming, JSON-convert error) | FIX-3 |
| 4 | Low | Dogfood `.prettierignore` omits vendored tree → `format:check` red | FIX-4 |
| 5 | Low | Runner doesn't surface token cost; Stage-8 `?.1` log glitch | FIX-5 |

## Healthy-run baseline (reference)

Phase -1 clone → Stage 1 branch → Stage 3 develop (1/5 iter) → Stage 4 PR → Stage 5–6 QA (3/5 cycles, real gates → PASS) → Stage 7 finalise → Stage 8 commit. Wall-clock ~14 min; DeepSeek tiers via OpenModel gateway; NFR8 clean.

## Deliverables

- Runbook: `task.39.plan.dogfood-controlled-run.md`
- Observation report + go/no-go: `task.39.implementation.1.dogfood-controlled-run-initial-run.md`
- QA: `task.39.qa.1.*.md`, `task.39.gate.1.*.yml` (PASS)
- DoD: `task.39.dod.1.*.md`
- Pre-sweep pointer added to `docs/development/dogfood-test-repo.md`

## Next steps

1. Land PR #256.
2. Open FIX-1…FIX-5 and re-run the controlled item to GREEN before the unattended sweep.
3. Separately exercise the supervised-gate path (qa-clarifications/pre-finalise/on-halt) live.
