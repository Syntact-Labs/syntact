---
id: task.39.implementation.3
title: "Dev record — fixes for the 2026-06-30 dogfood run findings"
type: implementation
task-ref: task.39.dogfood-controlled-run.md
created: 2026-06-30
author: gamaroff@gmail.com
---

# Dev record — fixes for the 2026-06-30 dogfood-run findings

Fixes for the two deterministic findings in
[review.4](task.39.review.4.dogfood-rerun-2026-06-30.md). Both are **terminal-observability** defects in
the interactive pipeline runner path — neither touches QA/LLM acceptance semantics. Finding 3 (QA judge
`CONCERNS` variance) is intentionally NOT auto-fixed; it is filed as follow-up **F-QA1**.

Branch: `fix/pipeline-runner-terminal-outcome` (off `develop`).

## Finding 1 (HIGH) — runner reported a non-accepted run as `success` / exit 0

**Fix.** Reconcile the Mastra workflow `status` with `state.terminalReason` instead of keying success on
`status` alone.

- **New pure helper** `src/mastra/pipeline/agents/run-outcome.ts` — `classifyRunOutcome(status,
  terminalReason)` → `{ accepted, label, exitCode }`. The non-accept terminal reasons
  (`non-acceptance` / `halt` / `abort` / `deny`) demote a Mastra `success` to a reported non-success
  (exit 1) with an operator-facing message that names the reason (e.g. *"the QA gate was not
  PASS/WAIVED"*). `@mastra/core`-free, so it runs under the strip-types test runner.
- **Wired into** `scripts/pipeline.ts` — replaced `console.log("✔ … status")` +
  `return status === 'success' ? 0 : 1` with the helper's `label` + `exitCode`.
- **Why a helper (not inline):** the runner imports `@mastra/core` (via `src/mastra/index.ts`) so it
  cannot be strip-types unit-tested directly (project memory `test-runner-strip-types-constraints`).
  Extracting the decision makes it testable; mirrors the existing `usage-accounting.ts` split.

## Finding 2 (MEDIUM) — token usage "unavailable" on the non-commit terminal

**Fix.** `src/mastra/pipeline/steps/finalise-step.ts` now copies
`readRunTokenUsage(requestContext)` into `state.tokenUsage` on its two post-agent terminal paths — the
non-acceptance `bail()` and the status-promotion-failed return — so the real per-run total is surfaced
even when Stage-8 commit (the only other `tokenUsage` writer) is skipped. Idempotent with the
commit-step write on the accepted path.

> **Scope note.** This covers the finalise terminals (the dogfood symptom). Terminals that bail *before*
> finalise (e.g. a develop-loop / QA-cap HALT, or a pre-finalise deny) still surface "unavailable" —
> broader coverage (a single terminal-state token-flush seam) is a candidate follow-up, but finalise is
> the near-universal penultimate step and covers the observed case.

## Files changed

| File | Change |
|---|---|
| `src/mastra/pipeline/agents/run-outcome.ts` | **new** — pure `classifyRunOutcome` terminal classifier |
| `src/mastra/pipeline/agents/run-outcome.spec.ts` | **new** — 6 co-located unit tests |
| `scripts/pipeline.ts` | reconcile `status` + `terminalReason` via the helper; outcome-driven exit code |
| `src/mastra/pipeline/steps/finalise-step.ts` | write `tokenUsage` on the non-acceptance + promotion-failed terminals |

## Verification

| Check | Result |
|---|---|
| `npm run typecheck` | ✅ exit 0 |
| `run-outcome.spec.ts` (new) | ✅ 6/6 |
| `usage-accounting.spec.ts` (adjacent) | ✅ 12/12 |
| `npm test` (full unit suite) | ✅ **1298/1298** |
| `develop-task-fullspine.harness.ts` (exercises finalise end-to-end) | ✅ **14/14** in isolation |
| `biome format` (changed files) | ✅ formatted |

> The full `npm run harness` sweep exceeds a 5-min wall-clock under parallel load (SIGTERM, not an
> assertion failure); the fullspine harness passes 14/14 when run in isolation. `resume-run.harness.ts`
> remains the known parallel-load flake (passes solo) noted in implementation.2.

## Live re-run (validation)

A post-fix `npm run pipeline` re-run of the same task (run id `6d0843cf-ad6a-4955-b294-33897589577e`),
with the runner change live in the working tree.

### Re-run result — clean ACCEPTED run

| Field | Value |
|---|---|
| QA | cycle 1 → **gate=PASS** (the judge variance went the other way from run #1) |
| finalise | `accepted=true; gate=PASS` → status promoted, DoD artifact written, Stage-8 commit ran |
| Deliverable | [syntact-dogfood#21](https://github.com/Gamaroff/syntact-dogfood/pull/21) — 10 files, +1344/−39, `package-lock.json` present |
| Task doc | `status: accepted` on the feature branch |
| Committed artifacts | `task.1.dod.1.*.md`, `task.1.gate.1.qa-task.yml`, `task.1.implementation.1.md` |

**Fix validation:**

- **Finding 1** — the runner now prints `✔ Pipeline finished — status: success (work item accepted)`
  (the `classifyRunOutcome` accepted label) and exits 0 on a genuinely-accepted run. The *not-accepted*
  demotion (Mastra `success` + `terminalReason='non-acceptance'` → exit 1 + named reason) did not recur
  live this time because the judge PASSed — it is covered deterministically by `run-outcome.spec.ts`
  (6/6, incl. the exact "success + non-acceptance ⇒ exit 1, names the QA gate" case).
- **Finding 2** — the runner reported **`Token usage: 1,312,243 total (1,282,613 in + 29,630 out)
  across 9 agent call(s)`** instead of "unavailable", confirming the runner wiring is intact (this
  run took the commit path; the finalise-bail path that the fix newly covers is exercised by the unit
  + harness suites).

### Cleanup

PR #20 (run #1) and PR #21 (run #2) closed + their `feature/task.1.eslint-prettier-config` branches
deleted, per the dogfood invariant (a run mutates only the feature branch; `develop`'s `task.1` stays
`ready-for-development`, so the item remains cleanly re-runnable). Generated artifacts never landed on
dogfood `develop`.
