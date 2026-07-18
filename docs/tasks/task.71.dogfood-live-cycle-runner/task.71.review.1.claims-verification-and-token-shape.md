# Task Review Report: Task 71 - One-command dogfood live cycle

**Reviewed:** 2026-07-02
**Review Depth:** Standard
**Task Status:** planned
**Overall Assessment:** GOOD

---

## Executive Summary

Task.71 is structurally complete (all template sections present, no placeholders, OKF frontmatter
conformant) and its architecture claims were verified line-by-line against the codebase by a
read-only pre-pass — every extraction target, config shape, env var, exit-code contract, and
motivation claim checked out. Three accuracy findings require task-doc fixes before development:
one HIGH (trend-row `callsWithoutUsage` cannot be sourced from the archived RunReport), two MEDIUM
(supersede-note targets are task docs not runbooks; scenario-name examples don't match the real
`dogfood-task1`/`dogfood-story1` ids). Nothing in scope is already implemented (greenfield); all
prerequisites exist.

**Critical Issues:** 0 🚨
**Important Issues:** 3 ⚠️ (1 high-severity accuracy, 2 medium; plus the standing `github_issue: null` gap)
**Optional Improvements:** 2 💡

**User Clarifications:** 0 (pipeline mode — findings resolved via documented codebase evidence, no ambiguity requiring user input)
**Implementation Readiness:** 9/10
**Recommendation:** READY TO IMPLEMENT (after the three accuracy fixes below, applied in Step 8.5)

---

## Pre-pass Summaries

- **PREPASS_B (architecture alignment):** `aligned` — 14 claims verified. Key confirmations:
  helpers at `run-e2e-live.ts:199/207/223`; `rmSync(FINDINGS_DIR)` at `:330` removes the whole dir
  (scoping fix warranted); `TASK_CONFIG`/`STORY_CONFIG` at `:93`/`:101` with scenario ids
  `dogfood-task1`/`dogfood-story1`; budgets `E2E_LIVE_MAX_DURATION_MS` (45 min) /
  `E2E_LIVE_MAX_TOKENS` (5M) at `:114–115`; report path `.e2e/live.${scenario}.report.json` (`:393`);
  exit codes 0/1/2 with `process.exit` at `:432`; `octokit ^5.0.5` in package.json; `npm test` glob
  includes `scripts/**/*.spec.ts`; `.e2e/` gitignored; nothing anywhere closes dogfood PRs today.
- **PREPASS_C (already-implemented scan):** `not-implemented` — no scope item exists; only
  references are the sibling epic.16 planning docs. `scripts/e2e/` contains exactly
  `run-e2e-live.ts`, `run-e2e-file.ts`, `findings-to-task-stub.ts` (+ spec).

---

## Findings

### Important (accuracy — must fix before development)

1. **[HIGH] Trend row cannot carry `callsWithoutUsage` from the archived report.**
   - **Location:** §4 In-scope item 4 (live-trend schema); §10 Risk table (token undercount row).
   - **Evidence:** `RunReport.volatile.tokenUsage` is a nullable plain **number**
     (`run-report.ts:118`); `run-e2e-live.ts:377` passes only `state.tokenUsage?.totalTokens`.
     `callsWithoutUsage` exists only on `RunTokenUsage` (`usage-accounting.ts:18–25`), which the
     cycle orchestrator (a separate process shelling out to the runner) never sees.
   - **Resolution:** scope the task.71 trend row to `tokenUsage: number | null` (total only) and
     move the full-usage-shape work (incl. `callsWithoutUsage` confidence flagging) to **task.73**,
     which already bumps the RunReport schema to v4 and can extend `volatile.tokenUsage` to the full
     `RunTokenUsage` object there.

2. **[MEDIUM] Supersede-note targets misstated.** §4 item 6 / §6 Phase 3 say "runbooks and
   task.53/62 docs get a superseded note" — grep shows **no `docs/runbooks/` file references
   `dogfood-task1-run.sh`**. Real reference sites: `docs/tasks/` (task.39, task.53 incl. bug.4,
   task.55, task.61, task.62, task.64, task.66) and `docs/development/syntact-dogfood-repo.md`.
   - **Resolution:** correct the wording — supersede notes go on the load-bearing docs
     (task.53/task.62 docs + `syntact-dogfood-repo.md`); historical task docs need no edits.

3. **[MEDIUM] Scenario-name examples don't match real ids.** §9 SC3 says
   `.e2e/archive/live/task-happy/` — the live scenario ids are `dogfood-task1` / `dogfood-story1`
   (`run-e2e-live.ts:93,101`), so the archive path is `.e2e/archive/live/dogfood-task1/…`.
   - **Resolution:** fix SC3 to use the actual constants.

4. **[Standing gap] `github_issue: null`** — tracker sync deliberately skipped (the skill's
   guardrail: never create a remote issue unprompted; pipeline runs with no tracker ops). Run
   `/sync-github-task` later if issue linkage is wanted.

### Optional

1. **Reuse `resolveSecret` instead of raw env reads.** `src/mastra/pipeline/tracker/auth/secret-backend.ts`
   exports script-safe `envVarFor`/`resolveSecret` (`resolveSecret('gamaroff','git-token')` →
   `CRED_GAMAROFF_GIT_TOKEN`); prefer it in `dogfood-remote.ts` over hand-reading env. Octokit
   construction should mirror `github-factory.ts:11–24` (`import { Octokit } from 'octokit'`).
2. **JSONL idiom is not exported.** `e2e-report.ts`'s `appendTrend`/`loadTrend` are module-private
   (file runs `main()` at load) — `live-trend.ts` reimplements the `appendFileSync` + newline idiom
   itself, as planned; do not try to import from e2e-report.

---

## Implementation Readiness Assessment

**Score:** 9/10 (Template 10; Technical accuracy 8 — three doc fixes; Implementation clarity 9;
Consistency 9; Risk management 9)

**Recommendation:** ✅ READY TO IMPLEMENT once the three accuracy fixes are applied (done in
Step 8.5 of this review — see task doc Review line).

---

## Review Metadata

- **Reviewer:** develop-task pipeline (review-task Step 2, autonomous)
- **Review Date:** 2026-07-02
- **Task File:** docs/tasks/task.71.dogfood-live-cycle-runner/task.71.dogfood-live-cycle-runner.md
- **Sources consulted:** scripts/e2e/run-e2e-live.ts, src/mastra/evals/run-report.ts,
  src/mastra/evals/e2e-report.ts, src/mastra/pipeline/agents/usage-accounting.ts,
  src/mastra/pipeline/tracker/github-factory.ts, src/mastra/pipeline/tracker/auth/secret-backend.ts,
  package.json, .gitignore
