---
title: Dogfood run report — 2026-07-14 (--kind all, on develop post 103/104/105 + OSS/distribution wave)
date: 2026-07-14
kind: dogfood-run-report
status: draft
---

# Dogfood run report — 2026-07-14 (`--kind all`, on `develop`)

**Command:** `npm run dogfood:cycle -- --kind all`
**Framework SHA:** `4f271c5` (`develop` HEAD — post task.99 ledger, tasks 103/104/105 deployment
seams + in-run cost controls, task.109 eval scaffolding, ADR 0005, and the full OSS/distribution merge wave)
**Models:** code `openrouter/deepseek/deepseek-v4-pro` · review `openrouter/deepseek/deepseek-v4-pro` · analysis `openrouter/deepseek/deepseek-v4-flash` (OpenRouter gateway)
**Duration:** ~22 min wall (task 9.95 min + story 12.16 min)
**Cycle exit code:** `0` — **both paths accepted, no structural regressions**

> First full `--kind all` cycle since run4 (2026-07-10), on `develop` after a large batch of merges:
> the task.99 cross-cycle ledger, the deployment-seam / in-run cost-control tasks (103/104/105), the
> eval scaffolding (task.109), ADR 0005, and the entire open-source / public-distribution wave. The
> purpose was a regression smoke of the whole pipeline after that batch. **Both paths accepted at
> QA cycle 1, exit 0, no structural or budget regressions, no fallbacks, no new defects.** All three
> DeepSeek tiers held (`tokenCallsWithoutUsage=0`), and the run stayed well inside the 45 min / 5M-token
> budget ceilings (task.105 controls exercised live). **No findings stub emitted; no new task filed.**

---

## TL;DR

- ✅ **Task path — accepted.** `accepted=true`, `gate=PASS`, all dimensions PASS incl. `nfr:PASS`,
  **1 QA cycle**, `developIterCount=1`, no structural regression. Format Gate HEALED at cycle 1;
  task.81 Progress-Tracking scaffold fired. 9.95 min / 613,744 tokens / 9 calls. PR **#87** → `develop`.
- ✅ **Story path — accepted.** `accepted=true`, `gate=PASS`, `developIterCount=1`, **`qaCycleCount=1`**.
  task.93 Dev-Agent-Record seeding fired. Finalise agent dissented (`docs:FAIL`, no screenshots for a
  UI story, `blocker.halted=true`) but the **QA gate PASS is authoritative and accepted** — correct
  gate-over-advisory behaviour. 12.16 min / 532,541 tokens / 10 calls. PR **#88** → epic branch (Invariant 4 ✓).
- ✅ **No structural regressions** on either path; both trend rows landed clean (`findingsCount:0`).
- ✅ **Clean infra:** no transport errors, no model fallbacks (DeepSeek primary held on all three tiers),
  `tokenCallsWithoutUsage=0` on both.

---

## Run facts

### Task path — `dogfood-task1` (`task.1.eslint-prettier-config`) — ✅ ACCEPTED

- `accepted=true`, `status=success`, `terminalReason=completed`, `lastCompleted=commit`
- `developIterCount=1`, `qaCycleCount=1`, `lastQaGate=PASS`, `stageCount=11`
- runId `b3bf82ef-53a8-4340-84d4-8c4695ba446b`; PR **#87** → `develop`
- `durationMs=597139` (9.95 min), `tokenUsage=613,744` (587,118 in + 26,626 out), `callsWithoutUsage=0`
- **Format Gate HEALED (cycle 1)** — committed source formatting diff (work-item dir excluded)
- **task.81 Phase 2** — scaffolded absent `## Progress Tracking` section
- **Finalise verdict:**
  `accepted=true; gate=PASS; advisory(dimensions)=ac:PASS,security:PASS,compliance:PASS,docs:PASS,nfr:PASS; blocker.halted=false`

### Story path — `dogfood-story1` (`story.1.1.add-and-list-tasks`) — ✅ ACCEPTED

- `accepted=true`, `status=success`, `terminalReason=completed`, `lastCompleted=commit`
- `developIterCount=1`, `qaCycleCount=1`, `lastQaGate=PASS`, `stageCount=11`
- runId `fd81621e-f9e5-4d65-a2f3-83da88eb0c1f`; PR **#88** → `feature/epic.1.task-management` (Invariant 4 ✓)
- `durationMs=729729` (12.16 min), `tokenUsage=532,541` (504,474 in + 28,067 out), `callsWithoutUsage=0`
- **task.93** — seeded absent `## Dev Agent Record` heading for the agent writer to fill
- **Finalise verdict:**
  `accepted=true; gate=PASS; advisory(dimensions)=ac:PASS,security:PASS,compliance:PASS,docs:FAIL,nfr:PASS; blocker.halted=true`
  — **QA gate PASS authoritative and accepts; agent advisory dissent ignored** (docs:FAIL = "No screenshots,
  user guide, or Storybook references found for this UI story"). Correct gate-over-advisory behaviour.
- **1 LOW gate finding:** a Change Log entry not formatted as a Markdown table row (missing leading/trailing
  `|`). Cosmetic, non-blocking, early-accepted; `findingsCount:0` structurally.

---

## Findings

**None substantive.** No structural/budget regressions, no findings stub emitted, no new task filed.

Advisory / known-noise (not regressions, carried from prior runs):

1. **Story `docs:FAIL` advisory dissent** — the finalise agent flags no screenshots for a UI story and
   sets `blocker.halted=true`; the QA gate PASS correctly overrides it. Same class as run4 (`docs:PARTIAL`
   there). Expected gate-over-advisory behaviour, not a defect.
2. **Story LOW gate finding** — Change Log entry not rendered as a Markdown table row. Cosmetic fixture-level
   nit; correctly early-accepted.
3. **`[WorkspaceSkills] … >500 lines` warnings** and the Mastra `No memory is configured but resourceId
   and threadId were passed` WARN — pre-existing advisory noise on every run, unchanged.

---

## Cost / usage

Cost is tracked in **tokens + wall-time**, not dollars (no pricing table is baked into the repo; dollar
spend for this run is on the OpenRouter dashboard since all tiers ran via the OpenRouter gateway).

| Path | Duration | Tokens (in + out) | Agent calls |
|---|---|---|---|
| Task | 9.95 min | 613,744 (587,118 + 26,626) | 9 |
| Story | 12.16 min | 532,541 (504,474 + 28,067) | 10 |
| **Total** | **~22 min** | **1,146,285** | **19** |

Where to see it:
- **Per-run stdout** — `Token usage: … total (… in + … out) across N agent call(s)`.
- **Committed trend** — `docs/testing/live-trend.jsonl` (one row per run: `tokenUsage`, `durationMs`, `modelTiers`).
- **Aggregate + per-model + per-stage breakdown** — `npm run live-report -- --scenario <name>`
  (`byModel` slice = tokens/duration/acceptance per model tier; per-stage `Δtokens` shows where tokens go —
  `develop-loop-body` and `qa-loop-body` dominate).
- **Archived per-run reports** — `.e2e/archive/live/<scenario>/*.report.json`.
- **Dollar spend** — OpenRouter dashboard (openrouter.ai/activity); the Anthropic key was not used for these tiers.

---

## Verdict

**Green regression smoke.** The pipeline is fully intact end-to-end after the 103/104/105 + eval + OSS
merge wave — nothing in that batch broke either spine. task.105 in-run cost controls honoured the budget
ceilings and reported per-call usage cleanly. task.98/99 early-accept engaged (both paths accepted at
cycle 1 — the best case, so the oscillating-ledger branch was not exercised this run). No new work warranted.
