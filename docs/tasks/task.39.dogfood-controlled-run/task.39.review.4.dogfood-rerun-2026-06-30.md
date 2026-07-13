---
id: task.39.review.4
title: "Review report — develop-task live dogfood run (2026-06-30)"
type: review
task-ref: task.39.dogfood-controlled-run.md
created: 2026-06-30
author: gamaroff@gmail.com
---

# Review report — develop-task end-to-end dogfood run (2026-06-30)

A fresh controlled live run of `developTaskWorkflow` against `Gamaroff/syntact-dogfood`, following the
[task.39 runbook](task.39.plan.dogfood-controlled-run.md). This is the post-merge re-validation of the
fixes that landed via PRs #276/#278 (Findings A–E in
[implementation.2](task.39.implementation.2.dogfood-rerun-2026-06-28.md)) now that they are on
`develop` mainline. Fixes for the issues found here are recorded in
[implementation.3](task.39.implementation.3.dogfood-rerun-2026-06-30-fixes.md).

## Run metadata

| Field | Value |
|---|---|
| Workflow | `developTaskWorkflow` (via `npm run pipeline -- --kind task`) |
| Repo | `https://github.com/Gamaroff/syntact-dogfood.git` |
| Task ref | `docs/tasks/task.1.eslint-prettier-config/task.1.eslint-prettier-config.md` |
| credentialsRef | `gamaroff` (`CRED_GAMAROFF_*` in `.env`) |
| baseBranch | `develop` |
| Approval gates | none (fully autonomous) |
| Model tiers | code `deepseek-v4-pro`, review/analysis `deepseek-v4-flash` |
| Run id | `320df7f9-21c9-4c74-81d0-00c656c6eb16` |
| **Reported status** | **`success`** (exit 0) — *but the work item was NOT accepted; see Finding 1* |
| PR produced | [syntact-dogfood#20](https://github.com/Gamaroff/syntact-dogfood/pull/20) → `develop` |
| Token cost | **reported "unavailable"** — *see Finding 2* (real spend was ~15 agent calls) |

## Pre-flight (per runbook)

- **Agent-contract smoke** (`npm run smoke:agents -- --run`): **6/6 PASS**, zero fence-fallbacks — the
  configured DeepSeek/OpenModel tier emits schema-valid structured output for every role agent.

## What went right (regression checks held)

The **deliverable PR #20 is clean and mergeable** — the earlier-fixed findings all held on mainline:

| Prior finding | Status in this run |
|---|---|
| **A** — lockfile dropped | ✅ `package-lock.json` present in PR #20 |
| **C** — commit scope `story--1` | ✅ commit/scope correct for a task |
| **D** — docs churn into PR | ✅ 7 files, +1242/−39, zero unrelated docs reformatted |
| Static Gate false-HALT (task.57) | ✅ no cycle-1 static HALT |

PR #20 files: `.github/workflows/ci.yml`, `.prettierignore`, `.prettierrc.json`, `eslint.config.js`,
`package.json`, `package-lock.json`, and the task doc — exactly what `task.1` should produce.

## Healthy-run stage timeline (as observed)

```
phase-1 provision   clone syntact-dogfood @ develop          OK
stage-1 create-branch  feature/task.1.eslint-prettier-config OK
stage-2 review         task review agent                     OK
stage-3 develop        iteration 1/5 — converged first try    OK
stage-4 create-pr      → develop, PR #20                      OK
stage-5-6 qa           cycle 1 — Format Gate HEALED; judge → CONCERNS; qa-fix no-op → unfixable
stage-7 finalise       accepted=false; gate=CONCERNS; bail(terminalReason='non-acceptance')
→ runner printed "✔ status: success", exit 0   ← MISLEADING (Findings 1 + 2)
```

Verbatim finalise line:
> `finalise verdict — accepted=false; gate=CONCERNS; advisory(dimensions)=ac:FAIL,security:PASS,`
> `compliance:PASS,docs:PASS,nfr:NEEDS_MANUAL_REVIEW; blocker.halted=true; gateGaps=QA gate: CONCERNS`
> `— gate must be PASS or WAIVED (with active waiver) to accept`

The feature branch carries **one** commit (`feat: implement Task 1…`); the task doc is left at
`status: "ready-for-review"` (never promoted to `accepted`), and no `*.gate.*` / `*.dod.*` artifact was
committed.

---

## Findings

### Finding 1 — Runner misreports a non-accepted run as `success` / exit 0 (**HIGH**)

**Symptom.** The QA gate landed `CONCERNS`, finalise correctly declined acceptance and left the task
doc un-promoted — yet the runner printed `✔ Pipeline finished — status: success` and exited 0.

**Root cause.** `scripts/pipeline.ts` keyed the terminal verdict on the Mastra workflow `status` alone
(`return status === 'success' ? 0 : 1`). But the spine reaches a non-acceptance terminal via
`bail()` (`finalise-step.ts:269`), and a `bail()` finishes the run with `status === 'success'`. The
DISTINCT outcome lives in `state.terminalReason` — and the state-schema docstring is explicit
(`pipeline-state.ts:69`): *"`non-acceptance` is the distinct finalise terminal reason … so
`success`/`completed` is NOT reported."* The runner ignored `terminalReason`, so it violated that
contract.

**Impact.** Operator-misleading; worse, it would **green-light an unattended sweep** (the runbook's
go/no-go gates on the exit code / "item reaches accepted") on a run whose item was never accepted.

**Fix.** Reconcile `status` with `state.terminalReason` (extracted to a pure, unit-tested
`classifyRunOutcome` helper) — the non-accept reasons (`non-acceptance`/`halt`/`abort`/`deny`) demote a
Mastra `success` to a reported non-success with a clear message + exit 1. See implementation.3.

### Finding 2 — Token usage reported "unavailable" despite real agent spend (**MEDIUM**)

**Symptom.** The runner printed `Token usage: unavailable (no agent calls recorded)` even though ~15
role-agent calls (review/develop/qa/qaFix/finalise + analysis helpers) ran.

**Root cause.** The per-run token total is folded into the shared `requestContext` counter by every
agent call (task.46), but copied into `state.tokenUsage` **only** by the Stage-8 commit step
(`commit-step.ts:210`). Any terminal that doesn't reach commit — here the finalise non-acceptance
`bail()` — leaves `state.tokenUsage` undefined, so the runner reports "unavailable" while the real
total sits unread on the counter.

**Impact.** Cost observability is lost on exactly the runs an operator most wants to account for
(the ones that did work but didn't accept).

**Fix.** Copy `readRunTokenUsage(requestContext)` into `state.tokenUsage` on finalise's terminal/bail
paths too (idempotent with the commit-step write on the accepted path). See implementation.3.

### Finding 3 — QA judge returned CONCERNS on a clean config-only task; qa-fix dead-ended (**LOW / observed**)

**Symptom.** For `task.1` (an ESLint/Prettier config task whose PR is otherwise clean and mergeable),
the QA LLM judge (`deepseek-v4-flash`) returned `CONCERNS` on cycle 1. qa-fix had nothing actionable to
change → the no-op-diff "unfixable" HALT fired → the loop dead-ended after a single cycle and the item
was not accepted. The clean baseline ([implementation.2](task.39.implementation.2.dogfood-rerun-2026-06-28.md),
PR #11) reached `PASS` in 1 cycle.

**Assessment.** This is primarily **model variance** (a stricter judge pass), not a deterministic
defect — the deterministic gates (Static/Test/Lint/Format) all passed and the deliverable is correct.
But it exposes a robustness gap: there is **no escape from an advisory `CONCERNS` that carries no
fixable issue** — qa-fix can only no-op, so the run can never converge and the item is blocked with no
path forward (short of an operator waiver via the `qa-clarifications` gate, which an autonomous run
does not arm).

**Not auto-fixed.** Changing QA acceptance semantics (e.g. "a `CONCERNS` whose `top_issues` are all
low-severity/advisory ⇒ accept-or-waive") is a real design decision that touches the QA-loop /
acceptance contract — out of scope for this observability pass. Filed as a follow-up below. Findings 1
and 2 ensure that when this *does* happen, the operator is told clearly (non-zero exit + named reason +
real token cost) instead of being shown a false green.

## Follow-ups

- **F-QA1 (Finding 3):** decide the policy for an advisory `CONCERNS` with no fixable `top_issues` —
  either auto-accept/auto-waive when every issue is below a severity floor, or fail fast with a
  distinct "concerns-unfixable" terminal reason (today it routes through the generic empty-diff HALT).
  Candidate task.

## Go / No-Go

**NO-GO for an unattended multi-item sweep** until Finding 1 is fixed (a sweep gating on the runner exit
code would have treated this not-accepted run as a pass). With the Finding 1 + 2 fixes applied
(implementation.3), the runner now reports the true outcome and a sweep can gate on it safely; the
single-item **deliverable** itself (PR #20) is clean.
