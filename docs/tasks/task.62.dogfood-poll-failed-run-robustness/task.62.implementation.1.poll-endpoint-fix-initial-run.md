# Implementation Report: dogfood proof-script — fix F6 poll (wrong endpoint path)

**Task**: `task.62.dogfood-poll-failed-run-robustness.md`
**Run Number**: 1
**Started**: 2026-07-01 09:42
**Status**: In Progress

---

## Summary

Repoint `scripts/dogfood-task1-run.sh` poll/stream verdict source off the non-existent
`…/runs/{runId}/execution-result` (HTTP 404 for every run) onto `…/runs/{runId}` (200) or the runs-list
snapshot, so the F6 exit-code contract works against the live Mastra server.

---

## Pipeline Configuration

| Setting | Value |
|---------|-------|
| Feature branch base | `feature/task.62.dogfood-poll-failed-run-robustness` (already exists — reused) |
| PR target | `develop` (reusing existing PR #310) |
| qa-planning gate | skipped (auto) |
| Task risk level | low |
| Pipeline mode | lite |
| Always-load files | 1 file — docs/architecture/concepts/coding-standards.md |
| Board status | In Progress (issue #309) |

---

## Pipeline Progress

| Step | Status | Required Artifacts | Notes | Subagent summary ref |
|------|--------|--------------------|-------|----------------------|
| 1. create-branch | ✅ Done | Branch `feature/task.62.*` exists in git | Branch pre-existed; reused per user decision | — |
| 2. review-task | ✅ Done | `task.62.review.{N}.{name}.md` exists (or skip logged) | Skipped — status Ready for Development + review.1 exists | — |
| 3. develop | ✅ Done | Task status == `Ready for Review` | URL-only repoint L111+L129 + `initialState.terminalReason` path; verified live (exit 0/1/1, no hang) | — |
| 4. create-pr | ✅ Done | PR URL; issue comment posted | Reused PR #310; fix commit `8082ca3` pushed; body updated → `Closes #309`; board → In Review | — |
| 5–6. qa-task / qa-fix loop | ✅ Done | `task.62.qa.{N}.*.md`; `task.62.gate.{N}.*.yml`; PR comment posted | Cycle 1 clean PASS (100/100); qa-fix skipped; commit `ffdcd8d` | `.summaries` n/a (lite) |
| 7. finalise | ✅ Done | `task.62.dod.{N}.*.md`; task `status: accepted` | DoD PASS; status accepted; DoD→PR #310; #309 closed + board Done; sprint-review-summary written | — |
| 8. commit-changes | ✅ Done | All artifacts committed and pushed | Final report + DoD + sprint-review committed and pushed | — |

> The `Subagent summary ref` column points to the JSON artifact described in `references/subagent-summary-artifact.md`. Use `—` for steps that don't dispatch a subagent.

---

## Decisions Log

### Pipeline Startup — 2026-07-01
- Feature branch base: existing `feature/task.62.dogfood-poll-failed-run-robustness` — branch + PR #310 already existed; user chose to reuse (not fresh branch).
- PR target branch: `develop` — reusing existing PR #310 (already targets develop).
- qa-planning gate: skipped (auto — no prompt).
- Pipeline mode: **lite** — lite-mode CLI returned `{risk_level:low, phase_count:0, single_module:true}`; boolean recompute agrees (`lite`).
- Always-load files resolved: 1 file — docs/architecture/concepts/coding-standards.md (from skills-config.yaml devLoadAlwaysFiles).
- Tracker: GitHub issue #309 (JIRA_URL not set).
- Step 1 (create-branch) recorded ✅ Done at startup because the canonical task.62 branch already existed and was reused.
- review-task skipped — task status is `Ready for Development` and review report exists at `docs/tasks/task.62.dogfood-poll-failed-run-robustness/task.62.review.1.poll-endpoint-fix.md`. Skip notice posted to GitHub issue #309.
- Pre-develop surface map: 1 file (`scripts/dogfood-task1-run.sh`) — 404 endpoint at exactly L111 (stream) + L129 (poll); `extract_verdict` L31-72; `reconcile` L76-92 mirrors `run-outcome.ts classifyRunOutcome` (out of scope); no persistent test file (task.61 F6 checks were ad-hoc stub-JSON matrices in `task.61.qa.2.*`).
- **Live probe (mandated guardrail, server up on :4111)** — probed real runs before coding:
  - `/runs/{runId}/execution-result` → **404** for every run (confirmed structural; matches review.1 source-level finding — route absent from `@mastra/server`).
  - `/runs/{runId}` → **200**; body has **top-level `status`** (success/failed) but **no `snapshot` key**; `terminalReason` lives at `$.initialState.terminalReason` (single occurrence → BFS unambiguous). Runs-*list* entry is the inverse (no top-level status; `snapshot.status` + `snapshot.value.terminalReason`) → LESS compatible with existing `extract_verdict` (reads top-level status) → **primary source chosen = `/runs/{runId}`**.
  - Verified all three terminals through `/runs/{runId}`: `7c8e444e` success/completed → ACCEPTED exit 0; `57d55a2a` failed/(none) → NOT ACCEPTED exit 1; `c217a705` success/non-acceptance → NOT ACCEPTED exit 1.
- Fix decision: **URL-only drop of `/execution-result` at L111+L129**, plus add explicit `get(d,"initialState","terminalReason")` authoritative path (matches real single-run shape rather than leaning solely on BFS), plus reword the `execution-result` comments to record the 404 rationale (ref review.6). `run-outcome.ts` untouched.

---

## Issues Log

*Problems encountered and how they were resolved or escalated.*

- **Endpoint shape differed from the assumed `snapshot.value.terminalReason`.** review.1 assumed the single-run body mirrored the runs-list shape. Live probe showed `/runs/{runId}` actually has NO `snapshot` key — `terminalReason` lives at `initialState.terminalReason`. Resolved by adding that path to `extract_verdict`'s authoritative chain (kept snapshot path for runs-list compatibility + BFS net). Would have worked via BFS alone, but the explicit path avoids repeating the "authoritative paths point at a non-existent shape" smell that caused the original F6 bug.
- **Functional-check false failure under zsh.** The Bash tool shell is zsh; sourcing the script's functions there broke the `for r in $NON_ACCEPT_REASONS` membership test (zsh does not word-split unquoted scalars), giving a spurious ACCEPTED for a non-acceptance run. Not a script bug — the script's `#!/usr/bin/env bash` shebang runs under bash where word-splitting is correct. Resolved by running the functional harness explicitly under `bash`; all cases then passed.

---

## QA Iteration History

### QA Cycle 1 — 2026-07-01
**Gate Result**: PASS (quality 100/100)
**Issues Found**: none (HIGH 0 / MEDIUM 0 / LOW 0)
**Code Review (Step 3b)**: 0 correctness bugs; 2 advisory cleanups (single `read` split; hoist create-run) — not applied, out of task scope.
**Action**: Clean PASS → qa-fix skipped, proceeding to finalise. QA artifacts committed `ffdcd8d`, pushed.

---

## Completion

**Finished:** 2026-07-01 10:05
**Final Status:** Accepted
**Branch**: feature/task.62.dogfood-poll-failed-run-robustness
**PR**: #310 (https://github.com/Gamaroff/syntact/pull/310) — reused; fix commit `8082ca3`; `Closes #309` added; base `develop`
**QA Iterations:** 1 (clean PASS, no qa-fix)
**DoD Summary**: docs/tasks/task.62.dogfood-poll-failed-run-robustness/task.62.dod.1.poll-endpoint-fix.md (ACCEPTED)

### Completion Summary

Implemented task.62 as a minimal, real-shape-matching fix to `scripts/dogfood-task1-run.sh`: repointed the
`poll` (L129) and `stream` post-close reconcile (L111) verdict source off the non-existent
`…/runs/{runId}/execution-result` (HTTP 404 for every run → the old F6 poll hung to timeout) onto
`…/runs/{runId}` (HTTP 200), and added `initialState.terminalReason` to `extract_verdict`'s authoritative
chain (the real single-run body shape; BFS net retained). `reconcile()` and `run-outcome.ts` were left
untouched. The task's mandated live-probe guardrail was honoured: verified against real success/failed/
non-acceptance runs on the running `:4111` server (exit 0/1/1, terminal on attempt 1, no hang). QA passed on
the first cycle (gate PASS, 100/100); code review found 0 correctness bugs (2 advisory cleanups deferred to
keep the fix minimal). Notable decisions: reused existing PR #310 (per user) and added `Closes #309`; chose
`/runs/{runId}` over the runs-list snapshot because the single-run body carries a top-level `status` that the
existing `extract_verdict` reads (the list entry does not). One functional-check gotcha logged: the harness
must run under bash, not the tool's zsh (word-splitting of `$NON_ACCEPT_REASONS`) — the script's shebang is bash.
