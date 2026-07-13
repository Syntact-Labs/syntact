# Implementation Report: Registry status automation — sync epic & task registries from frontmatter (durable F4 fix)

**Task**: `task.10.registry-sync-automation.md`
**Run Number**: 1
**Started**: 2026-06-18 03:56

**Status**: Accepted

---

## Summary

Add `scripts/registry-sync.ts` (pure helpers) + `scripts/sync-registry.ts` (CLI `--write`/`--check`) + co-located spec to regenerate the Status columns of `epic-registry.md` and `task-registry.md` from frontmatter, drift-check the remediation plan (check-only), and wire `npm run sync-registry -- --check` into `ci.yml`.

---

## Pipeline Configuration

| Setting | Value |
|---------|-------|
| Feature branch base | develop |
| PR target | develop |
| qa-planning gate | skipped (auto) |
| Task risk level | low |
| Pipeline mode | standard |
| Always-load files | 1 file — docs/architecture/concepts/coding-standards.md |
| Board status | In Progress ✅ |

---

## Pipeline Progress

| Step | Status | Required Artifacts | Notes | Subagent summary ref |
|------|--------|--------------------|-------|----------------------|
| 1. create-branch | ✅ Done | Branch `feature/task.10.*` exists in git | Reused existing branch (HEAD 06bdbb2); pushed + tracking set; #161 → In Progress | — |
| 2. review-task | ✅ Done | `task.10.review.2.registry-sync-automation.md` written | READY TO IMPLEMENT (9/10), 10/10 claims verified; status 📋 Planned → Ready for Development; 1 optional fix applied | review-pass (Explore) |
| 3. develop | ✅ Done | Task status == `Ready for Review` | 3 scripts + CI step + docs; --write reconciled 10 cells; data-truth fixes (epic.14/15, prd.B, plan); all gates green | surface-map (Explore) |
| 4. create-pr | ✅ Done | PR URL; issue comment posted | PR #200 → develop (state OPEN); Closes #161; report excluded (leak check OK); #161 → In Review | — |
| 5–6. qa-task / qa-fix loop | ✅ Done | `task.10.qa.1.*.md`; `task.10.gate.1.*.yml`; PR comment posted | Cycle 1 PASS (95/100), 0 issues → no qa-fix needed; QA comments on PR #200 + issue #161 | traceability-mapper (Explore) |
| 7. finalise | ✅ Done | `task.10.dod.1.*.md`; task `status: accepted` | DoD PASS; status accepted; DoD body + canonical comment on PR #200; #161 closed + board Done; post-accept reconcile (plan task.10→✅ Done, registry task.10→✅ Completed) → --check exit 0 | — |
| 8. commit-changes | ✅ Done | All artifacts committed and pushed | Terminal commit + push; lock removed | — |

> The `Subagent summary ref` column points to the JSON artifact described in `references/subagent-summary-artifact.md`. Use `—` for steps that don't dispatch a subagent.

---

## Decisions Log

### Pipeline Startup — 2026-06-18
- Feature branch base: develop — standalone task; project convention `feature/task.*` ← develop (user-confirmed)
- PR target branch: develop — standard target for standalone task branches (user-confirmed)
- qa-planning gate: skipped (auto — no prompt)
- Pipeline mode: standard — phase_count=4, scope spans scripts/ + package.json + ci.yml + docs (not single-module)
- Always-load files resolved: 1 file — docs/architecture/concepts/coding-standards.md (from skills-config.yaml devLoadAlwaysFiles)
- Phase 0 agents dispatched: lite-mode detector ✅, tracker poller ✅ (issue #161 open). Resolver skipped (file path supplied directly).
- Status `📋 Planned` noted — Step 2 (review-task) will validate/advance autonomously.
- Pre-existing branch `feature/task.10.registry-sync-automation` (from review/docs commit 06bdbb2); fresh run (no lock, no prior impl report, no PR).

### Step 2 — review-task — 2026-06-18
- review-task output: Comprehensive report (auto — pipeline audit trail).
- Step 0a branch setup auto-skipped (already on feature/task.10.*).
- Outcome: READY TO IMPLEMENT (9/10). Review report: `task.10.review.2.registry-sync-automation.md`.
- review-task Step 8.5 auto-answered: Yes, apply all critical + important fixes — applied 1 optional accuracy fix (epic-registry 13→15 rows). No critical/important issues found.
- review-task Step 9 auto-answered: Yes, fixes complete — status 📋 Planned → Ready for Development.
- Verification: Explore subagent confirmed 10/10 current-state claims TRUE against live tree. Note: cited inline-comment status example lives in a `.plan.` sibling (never resolved); defensive parse still worth keeping.
- Review outcome comment posted to GitHub issue #161.

### Step 3 — develop — 2026-06-18
- Plan file found: `task.10.plan.registry-sync-automation.md` — included as implementation context (exact helper signatures + CLI skeleton).
- Always-load files resolved: 1 — `docs/architecture/concepts/coding-standards.md` (read, prepended to /develop).
- Pre-develop surface map: helper idiom = `src/mastra/pipeline/tools/file-edit-ops.ts`; spec idiom = `src/mastra/pipeline/gates/approval-decision.spec.ts` (`import { test, describe } from 'node:test'` + `import assert from 'node:assert/strict'`); sibling imports use explicit `.ts` extensions (tsconfig `moduleResolution: bundler`, `allowImportingTsExtensions: true`). Registry headers: epic key col 0 / Status col 3; task key col 0 / Status col 4. ci.yml + AGENTS.md pre-PR block + README verify table captured verbatim.
- Note: `scripts/` dir does not exist — create it. Plan's task-status normaliser `📋 planned` branch is dead-but-harmless (glyph already stripped); `planned` covers it.
- Additional scope beyond plan's code skeleton: remediation-plan drift helpers `statusBucket` / `extractPlanRows` / `checkPlanDrift` (spec'd in task §3) must also be implemented + spec'd.
- **DECISION (user-confirmed): "Correct data to reality".** `--check` surfaced drift in 3 layers. Task registry (9 cells) = legitimate F4 reconciliation. Epic registry + plan drift stemmed from **stale frontmatter** (epic.14/15 `🔄 In Progress` but merged/done; prd.B `Draft` but delivered; plan task.11 `⛔ Blocked` vs frontmatter `📋 Planned`). User chose to correct data to truth. Applied: `--write` both registries; fixed epic.14/15 frontmatter→`✅ Complete`, prd.B→`Approved`; aligned plan task.11→`📋 Planned` + task.10 rows→`🔄 In Progress`. (Task §4 lists frontmatter edits as out-of-scope, but task.4's truth pass missed epics that completed after it; correcting was necessary for a coherent green-CI result.)
- **Self-referential CI fix:** `normaliseTaskStatus` extended to map `ready for review`→`🔄 In Progress` (Risk #2 one-line extension) so the new `--check` step passes on this PR while task.10 is parked at Ready for Review.
- **Config scope beyond original file list:** `tsconfig.json` `include` + `biome.jsonc` `files.includes` extended to cover `scripts/**` so the new code is typechecked + linted in CI (was `src/**` only). Fixed README/AGENTS stale "56 spec files" → 69 + extended test-glob string.
- Local-shell note: bare `node`/`npm run` trips an nvm wrapper that prints help to stderr (env quirk per [[shell-wraps-node-cli-invocations]]); the script still runs correctly and CI uses clean node.
- Gates: `tsc --noEmit` clean, `biome lint .` 0 errors (39 pre-existing warnings), `npm test` 814/814, `sync-registry -- --check` exit 0. Scratch-drift test (mutate task.13 frontmatter) → `--check` exit 1 naming registry + plan rows → revert → exit 0.
- Development-complete comment posted to issue #161.

---

## Issues Log

*Problems encountered and how they were resolved or escalated.*

---

## QA Iteration History

### QA Cycle 1 — 2026-06-18
**Gate Result**: PASS (95/100)
**Issues Found**: 0 HIGH / 0 MEDIUM / 1 LOW (diffStatusColumn exported+tested but unused by CLI — non-blocking)
**Action**: No qa-fix needed — proceeding to finalise. Gate: `task.10.gate.1.registry-sync-automation.yml`; report: `task.10.qa.1.registry-sync-automation.md`. NFR all PASS. Traceability matrix 11 full / 1 partial (deferred plan-row item). QA comments posted to PR #200 + issue #161.

---

## Completion

**Finished:** 2026-06-18 05:03
**Final Status:** Accepted
**Branch**: feature/task.10.registry-sync-automation
**PR**: #200 — https://github.com/Gamaroff/syntact/pull/200
**QA Iterations**: 1 (Cycle 1 PASS — no qa-fix)
**DoD Summary**: docs/tasks/task.10.registry-sync-automation/task.10.dod.1.registry-sync-automation.md

### Completion Summary

Implemented the `sync-registry` tooling (pure helpers + thin CLI + 28-test spec) that makes both registries derived views of work-item frontmatter, with a CI `--check` drift gate that also scans the remediation plan. All 8 pipeline steps completed in a single run; QA passed on cycle 1 (95/100, 0 issues). Notable decision: the new drift-check surfaced real pre-existing staleness beyond the task's nominal scope — with user approval ("correct data to reality") the first `--write` reconciled 10 registry cells and stale source-of-truth frontmatter was corrected (epic.14/epic.15 → ✅ Complete, prd.B → Approved; plan task.11 aligned to frontmatter). A self-referential edge (the tool reads task.10's own changing status) was handled by mapping `ready for review` → `🔄 In Progress` in `normaliseTaskStatus` and by re-syncing the registry + plan task.10 rows at accept time, keeping CI's `--check` green throughout. Scope also grew to extend `tsconfig.json` + `biome.jsonc` to cover `scripts/**` so the new code is typechecked + linted in CI.
