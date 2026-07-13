# Implementation Report: Easy-to-configure HITL for PRs (reuse pre-finalise gate)

**Task**: `task.82.hitl-pr-approval-config.md`
**Run Number**: 1
**Started**: 2026-07-05 13:20
**Status**: Completed

---

## Summary

Make the existing pre-finalise approval gate easy to enable via env var + `--gates` CLI flag on both the real develop pipeline and the dogfood e2e cycle, drive `pre-finalise`/`on-halt` interactively, and add keep-open teardown control so a gated dogfood run leaves a reviewable PR open. Plumbing only — no new gate.

---

## Pipeline Configuration

| Setting | Value |
|---------|-------|
| Feature branch base | develop |
| PR target | develop |
| qa-planning gate | skipped (auto) |
| Task risk level | not set (absent) |
| Pipeline mode | standard |
| Always-load files | 1 file — docs/architecture/concepts/coding-standards.md |
| Board status | In Progress ✅ |

---

## Pipeline Progress

| Step | Status | Required Artifacts | Notes | Subagent summary ref |
|------|--------|--------------------|-------|----------------------|
| 1. create-branch | ✅ Done | Branch `feature/task.82.*` exists in git | Branch pre-existed (clean descendant of develop, 0 ahead); /create-branch skipped as idempotent no-op to protect task-relevant working-tree edits | — |
| 2. review-task | ✅ Done | `task.82.review.1.hitl-pr-approval-config.md` exists | **Skipped** — status Ready for Development + review.1 present (✅ READY TO IMPLEMENT, 9/10, 0 critical, all 3 findings implemented) | — |
| 3. develop | ✅ Done | Task status == `Ready for Review` | All 4 phases; typecheck ✅ lint ✅ test ✅ (1486/1486). 1 iteration. Surface-map ref below | .summaries (inline in report) |
| 4. create-pr | ✅ Done | PR URL; issue comment posted | PR #349 → develop; #348 commented + board→In Review; leak check OK | — |
| 5–6. qa-task / qa-fix loop | ✅ Done | `task.82.qa.1.*.md`; `task.82.gate.1.*.yml`; PR comment posted | 2 cycles: cycle 1 CONCERNS (CR-1) → qa-fix → cycle 2 PASS (100/100) | .summaries/qa-traceability-matrix.md |
| 7. finalise | ✅ Done | `task.82.dod.1.*.md`; task `status: accepted` | DoD PASS; canonical DoD posted to PR #349; #348 closed + board→Done; registry ✅ Completed (sync-check green) | — |
| 8. commit-changes | ✅ Done | All artifacts committed and pushed | Final commit on PR #349 | — |

> The `Subagent summary ref` column points to the JSON artifact described in `references/subagent-summary-artifact.md`. Use `—` for steps that don't dispatch a subagent.

---

## Decisions Log

### Pipeline Startup — 2026-07-05
- Feature branch base: develop — project convention (feature/* cut from develop); branch already existed and is checked out
- PR target branch: develop — project convention
- qa-planning gate: skipped (auto — no prompt)
- Agents dispatched (Phase 0a): tracker poller ✅, lite-mode detector ✅ (resolver skipped — file path supplied directly)
- PIPELINE_MODE: standard — boolean recompute (risk_ok=true[absent] AND phase_count<3[0] AND single_module=false) → false → standard; agrees with CLI
- Always-load files resolved: 1 file — docs/architecture/concepts/coding-standards.md (from skills-config.yaml devLoadAlwaysFiles)
- Tracker: GitHub #348 (OPEN, Backlog column, labels priority:medium/task)
- Step 1: branch `feature/task.82.hitl-pr-approval-config` already existed, checked out, clean descendant of develop at tip (0 ahead/0 behind). /create-branch full flow skipped (would checkout develop against dirty tree and disturb the intentional runbook working-tree edit that is part of this task's context). Lock written; tracker signalled (comment + board→In Progress).
- NOTE for Step 4: untracked sibling `docs/tasks/task.77.workspace-skill-trust-boundary/` must be held out of create-pr's `git add -A` scope (see memory: develop-task-sibling-untracked-pr-scope).
- Pre-existing task-relevant working-tree edits at start: `docs/runbooks/live-e2e-dogfood-run.md` (M — the runbook correction referenced in the task), `docs/tasks/task-registry.md` (M), `docs/testing/live-trend.jsonl` (M).
- Step 2: review-task **skipped** — task status Ready for Development and review report `task.82.review.1.hitl-pr-approval-config.md` exists (Recommendation ✅ READY TO IMPLEMENT, 9/10, 0 critical/blocking, all 3 findings already implemented). Skip notice posted to #348.
- Step 3 pre-develop surface map: ~15 files identified across `src/mastra/pipeline/gates/` (reused unchanged: approval-gates.ts, approval-gate-step.ts, approval-decision.ts, pre-finalise-payload.ts), `input-schema.ts` (approvalGates L43), `finalise-step.ts` (pre-finalise gate L98-162), `scripts/pipeline.ts` (readline resume loop L174-218 — only maps clarification gates, errors on others L177-186), `scripts/e2e/dogfood-cycle-core.ts` (+spec), `scripts/e2e/dogfood-cycle.ts` (env-forward pattern L70-74), `scripts/e2e/run-e2e-live.ts` (run.start L295, teardown finally L351). Confirmed `resolve-approval-gates.ts` does NOT exist yet. Test constraint: new resolver .spec.ts MUST be strip-types-safe (no @mastra/core import — only zod-pure approval-gates.ts).
- Step 3 plan file found: `task.82.plan.hitl-pr-approval-config.md` — included as implementation context for /develop (contains code snippets for all 4 phases).
- Always-load: coding-standards.md read and passed to /develop.
- Step 3 develop (1 iteration, no stalls): implemented all 4 phases as additive plumbing. Key decision — `resolve-approval-gates.ts` uses a `.ts` import extension for its runtime value-import of `approval-gates.ts` (extensionless failed `--experimental-strip-types` module resolution; matches the 226 existing runtime sibling imports in the pipeline tree). Added `CYCLE_EXIT.suspended=4` + explicit-severity `mapCycleExits` (ok<suspended<regression<usage<precondition) so a suspended run never masks a sibling regression. Conditional teardown via `shouldKeepBranches`. Autonomous parity preserved (env unset ⇒ [] ⇒ byte-identical).
- Step 3 validation: `npm run typecheck` exit 0 / 0 errors; `npm run lint` exit 0 (pre-existing noExplicitAny warnings only, none in task files); `npm test` 1486/1486 pass, 0 fail.
- Files changed: resolve-approval-gates.ts (new) + .spec.ts (new); scripts/pipeline.ts; scripts/e2e/dogfood-cycle-core.ts + .spec.ts; scripts/e2e/dogfood-cycle.ts; scripts/e2e/run-e2e-live.ts; docs/runbooks/live-e2e-dogfood-run.md. Task doc updated (phases + criteria ticked, Dev Agent Record added, Status → Ready for Review).
- Step 4 PR scope: SCOPE_PATHS = [docs/tasks/task.82.hitl-pr-approval-config, src/mastra/pipeline/gates/resolve-approval-gates.ts, src/mastra/pipeline/gates/resolve-approval-gates.spec.ts, scripts/pipeline.ts, scripts/e2e/{dogfood-cycle-core.ts,dogfood-cycle-core.spec.ts,dogfood-cycle.ts,run-e2e-live.ts}, docs/runbooks/live-e2e-dogfood-run.md, docs/tasks/task-registry.md]. EXCLUDED: docs/testing/live-trend.jsonl (unrelated pre-existing trend artifact) and docs/tasks/task.77.* (sibling untracked — held aside in /tmp hold dir, restored after PR; belongs to task.77's own PR).
- Step 4 registry scoping: removed the task.77 row from task-registry.md (per memory task-registry-drift-vs-pr-scope — CI sync-registry --check reconciles rows vs committed docs; task.77 doc isn't shipping here). task.82 row kept (frontmatter status `planned` → "📋 Planned" matches). `npm run sync-registry -- --check` → ✅ in sync with task.77 held aside.
- Step 4 commit: staged scope paths explicitly (NOT `git add -u`, which would have swept the out-of-scope tracked `docs/testing/live-trend.jsonl`). Commit `87a8e27` (13 files). Pushed. PR #349 created → develop, Closes #348. task.77 dir restored from hold after PR. Leak check clean. Lock pr_url updated.
- Note: `docs/testing/live-trend.jsonl` left modified in the working tree (unrelated pre-existing trend artifact, intentionally not in this PR).

---

## Issues Log

*Problems encountered and how they were resolved or escalated.*

---

## QA Iteration History

### QA Cycle 1 — 2026-07-05
**Gate Result**: CONCERNS (quality 90/100)
**Issues Found**: 1 MEDIUM — CR-1 (diff code review, promoted via code_review_blocking): suspended (exit 4) dogfood run calls `archiveAndAnalyse` although the runner emits no report (returns before writeFileSync) → misleading "crashed" warning or stale prior-report reprocessing.
**Action**: Running qa-fix (cycle 1 of 5). Gate: `task.82.gate.1.hitl-pr-approval-config.yml`; QA report: `task.82.qa.1.hitl-pr-approval-config.md`.
**Verification**: typecheck ✅, lint ✅, test 1486/1486 ✅ (all green; the finding is a logic/observability gap, not a test failure).
**Fixes Applied**: CR-1 — `dogfood-cycle.ts` now skips `archiveAndAnalyse` when `runnerCode === CYCLE_EXIT.suspended` (suspended run emits no report; dry-run path unchanged). Commit `7ecef90`, pushed. typecheck ✅ lint ✅ dogfood-cycle-core 11/11 ✅. Post-fix PR state: OPEN.

### QA Cycle 2 (re-review) — 2026-07-05
**Gate Result**: PASS (quality 100/100)
**Issues Found**: none — CR-1 verified fixed (guard in place; full suite 1486/1486, typecheck, lint all green; delta code review found no new issues).
**Action**: Exit QA loop → Step 7 finalise. Gate updated in place CONCERNS→PASS (`task.82.gate.1.*.yml`); QA report bug-resolution appended; task QA section → PASS. Commit `6636e06`, pushed.

### Step 7 — Finalise (2026-07-05)
- DoD verification: ✅ ACCEPTED. DoD summary `task.82.dod.1.hitl-pr-approval-config.md`; Sprint Review `sprint-review-summary.md`.
- Task frontmatter → `status: accepted` (+ completed_date, pr_number 349); body Status → Accepted; DoD PASSED section added.
- Registry: task.82 row `📋 Planned` → `✅ Completed` (frontmatter accepted maps to ✅ Completed); `sync-registry --check` ✅ in sync.
- Tracker: canonical DoD comment posted to PR #349; #348 completion comment + **closed** (state CLOSED confirmed); board → **Done** (GraphQL mutation ✅). No feature-branch doc link on the issue to re-point (N/A).
- Task completed.

---

## Completion

**Finished**: 2026-07-05 12:30
**Final Status**: Completed
**Branch**: feature/task.82.hitl-pr-approval-config
**PR**: [#349](https://github.com/Gamaroff/syntact/pull/349) → develop
**QA Iterations**: 2 (cycle 1 CONCERNS → qa-fix → cycle 2 PASS)
**DoD Summary**: docs/tasks/task.82.hitl-pr-approval-config/task.82.dod.1.hitl-pr-approval-config.md

---

## Completion Summary

Implemented task.82 in a single develop iteration as additive HITL plumbing over the unchanged approval-gate subsystem: a shared `resolveApprovalGates()` resolver (env + `--gates` flag), interactive `pre-finalise`/`on-halt` resume in `scripts/pipeline.ts`, dogfood-cycle `--gates`/`--keep-branches` with a `suspended` (exit 4) terminal and conditional teardown so a gated run leaves its PR open, and a documented runbook. Autonomous default is byte-identical (resolver `[]`-baseline; severity-aware `mapCycleExits` ranks suspended below regression).

Notable decisions: the new resolver uses a `.ts` import extension for its runtime sibling import (required by `--experimental-strip-types`; matches the 226 existing sites); `CYCLE_EXIT.suspended=4` needed an explicit `EXIT_SEVERITY` fold rather than numeric max so a suspended run never masks a sibling regression. QA (2 cycles): cycle 1 CONCERNS on CR-1 (suspended run reprocessed a stale/absent report in `dogfood-cycle.ts`) → qa-fix guarded `archiveAndAnalyse` on the suspended exit code → cycle 2 PASS (100/100). typecheck/lint/test green throughout (1486/1486). Two success criteria (interactive approve/deny; dogfood `--keep-branches` PR-open) are deferred real-token manual integration checks — code implemented and statically verified. Registry scoped to task.82 (task.77 sibling held out of the PR).
