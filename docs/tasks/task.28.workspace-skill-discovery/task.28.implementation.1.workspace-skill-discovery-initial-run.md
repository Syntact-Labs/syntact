# Implementation Report: Per-run workspace skill discovery (target-repo `.agents/skills/`)

**Task**: `task.28.workspace-skill-discovery.md`
**Run Number**: 1
**Started**: 2026-06-21 11:39
**Status**: In Progress

---

## Summary

Give the develop/qa-fix pipeline agents hand-rolled `skillTool`/`skillReadTool` that resolve the per-run workspace's `skills` interface at execution time, discovering target-repo `.agents/skills/<skill>/SKILL.md`.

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
| 1. create-branch | ✅ Done | Branch `feature/task.28.*` exists in git | Created from develop at `f15a437`; pushed; issue #233 → In Progress | — |
| 2. review-task | ✅ Done | `task.28.review.{N}.{name}.md` exists (or skip logged) | Skipped — status Ready for Development + review.1 report exists | — |
| 3. develop | ✅ Done | Task status == `Ready for Review` | 5 phases; 982/982 unit tests, skill harness 4/4; typecheck+lint clean | — |
| 4. create-pr | ✅ Done | PR URL; issue comment posted | PR #234: https://github.com/Gamaroff/syntact/pull/234; #233 commented + board → In Review | — |
| 5–6. qa-task / qa-fix loop | ✅ Done | `task.28.qa.{N}.*.md`; `task.28.gate.{N}.*.yml`; PR comment posted | Cycle 1: gate PASS (100/100), 0 issues — no qa-fix needed | `.summaries/step-5-traceability-mapper.json` |
| 7. finalise | ✅ Done | `task.28.dod.{N}.*.md`; task `status: accepted` | DoD all-PASS → accepted; DoD posted to PR #234; issue #233 closed + board → Done | — |
| 8. commit-changes | ✅ Done | All artifacts committed and pushed | QA/DoD/sprint/report artifacts + accepted task doc committed and pushed to PR #234 | — |

> The `Subagent summary ref` column points to the JSON artifact described in `references/subagent-summary-artifact.md`. Use `—` for steps that don't dispatch a subagent.

---

## Decisions Log

### Pipeline Startup — 2026-06-21
- Feature branch base: develop — user-confirmed (current branch, standard for feature/* tasks)
- PR target branch: develop — user-confirmed (standard Gitflow target)
- qa-planning gate: skipped (auto — no prompt)
- Phase 0 agents dispatched: tracker poller (✅), lite-mode detector (✅); resolver skipped (file path supplied directly)
- PIPELINE_MODE: standard — boolean recompute (risk_ok=true, phase_count=5 ≥ 3, single_module=false) agrees with CLI `pipeline_mode=standard`
- Always-load files resolved: 1 file — docs/architecture/concepts/coding-standards.md (from skills-config.yaml devLoadAlwaysFiles)
- Tracker: github, issue #233 (OPEN, Backlog column)

### Step 2 — review-task (2026-06-21)
- review-task **skipped** — task status is `Ready for Development` and review report exists at `docs/tasks/task.28.workspace-skill-discovery/task.28.review.1.workspace-skill-discovery.md`
- Skip notice posted to GitHub issue #233

### Step 3 — develop (2026-06-21)
- Pre-develop surface map: ~18 files identified across pipeline/tools (file-edit seam to mirror), pipeline/workspace (createRunWorkspace + bind-sandbox-step), agents/develop-story (develop-agent + qa-fix-agent), pipeline/agents instruction-templates, docs/development/dogfood-test-repo.md, and @mastra/core skills .d.ts (Workspace.skills getter, WorkspaceSkills list/get/has/refresh/getReference/getScript/getAsset)
- Plan file found: `task.28.plan.workspace-skill-discovery.md` — included as implementation context for /develop (5-phase guide with code snippets)
- Always-load files read and prepended: docs/architecture/concepts/coding-standards.md
- Implemented Phases 1–5 inline (develop ran in orchestrated mode; /finalise skipped per pipeline bypass — Step 7 handles it)
- Decision: instruction fragment appended at agent construction site (not in shared `instruction-templates.ts`) to preserve byte-equivalence specs against `instruction-baselines.ts`
- Decision: harness drives the real `resolveRunSkills`→adapter→ops seam directly (not `createTool.execute`, whose typed context is owned by the agent runtime) — mirrors `file-edit-tools.harness.ts`
- Validation: typecheck clean; lint 0 errors (44 pre-existing repo-wide warnings); `npm test` 982/982; `skill-ops.spec` 11/11; `skill-tools.harness` 4/4 (local IV1–5 + remote-stub IV6)

---

## Issues Log

*Problems encountered and how they were resolved or escalated.*

### Step 3 — develop (2026-06-21)
- **Finding (resolved): `getReference`/`getScript` path contract.** The first adapter stripped the
  `references/`/`scripts/` prefix; `@mastra/core` 1.43 actually expects the path WITH the prefix (the
  stripped form returns null). Verified via a one-off probe; adapter now passes the prefix-qualified path.
- **Finding (documented, by-design): `remote-stub` discovery degrades.** The offline `StubRemoteFilesystem`
  has no `readdir` (proves routing, not isolation). `WorkspaceSkills` catches the scan failure and returns
  an empty list, so discovery degrades to "no skills" without throwing. A real remote fs provider
  implements `readdir`; no skill-tools change needed. Harness asserts the graceful degradation (IV6).

### Step 4 — create-pr (2026-06-21)
- SCOPE_PATHS: task.28 dir, task-registry.md, dogfood-test-repo.md, pipeline/tools, pipeline/workspace, agents/develop-story
- Held aside before PR (sibling-untracked scope rule): `.plans/`, `docs/tasks/task.29.*` (separate task), and the implementation report (committed in Step 8, not the PR) — all restored after
- task-registry.md included (registers tasks 28 & 29; cumulative shared index)
- Commit `675d23e`; PR **#234** → develop; leak check clean; report verified excluded from the PR commit
- GitHub: issue #233 PR-opened comment posted; board → In Review ✅

---

## QA Iteration History

### QA Cycle 1 — 2026-06-21
**Gate Result**: PASS (quality score 100/100)
**Issues Found**: none
**Review methodology**: direct tools (Low risk, additive; traceability matrix supplied — 4 SCs mapped)
**Action**: Clean PASS — exiting QA loop, proceeding to finalise. No qa-fix cycle needed.
**Artifacts**: `task.28.gate.1.workspace-skill-discovery.yml`, `task.28.qa.1.workspace-skill-discovery.md`
**Tracker**: QA PASS comment posted to PR #234 and issue #233.

---

## Completion

**Finished:** 2026-06-21
**Final Status:** Completed
**Branch:** feature/task.28.workspace-skill-discovery
**PR:** #234 — https://github.com/Gamaroff/syntact/pull/234
**QA Iterations:** 1 (clean PASS, no qa-fix cycle)
**DoD Summary:** docs/tasks/task.28.workspace-skill-discovery/task.28.dod.1.workspace-skill-discovery.md

### Completion Summary

Implemented per-run workspace skill discovery in 5 phases: a type-strip-safe `skill-ops.ts` over an
ordered provider list (first-match-wins, ready for the Task 29 baseline), `skills: ['.agents/skills']`
on `createRunWorkspace`, hand-rolled `skillTool`/`skillReadTool` resolving `workspace.skills` off
`requestContext` (with a `WorkspaceSkills`→`SkillProvider` adapter), registration + a shared instruction
fragment on both implementing agents, and an opt-in convention doc. Two contract findings were resolved
during dev — the `getReference`/`getScript` arguments need the prefixed path (verified, adapter fixed),
and the offline `remote-stub` fs has no `readdir` so discovery degrades gracefully to empty (harness IV6;
a real remote fs provider enables it). The instruction fragment was appended at the agent construction
site to preserve the byte-equivalence-locked shared instruction builders. QA passed clean on cycle 1
(gate PASS, 100/100, all NFRs PASS); no qa-fix needed. Full suite green: typecheck/lint clean,
`npm test` 982/982, `skill-ops.spec` 11/11, `skill-tools.harness` 4/4. Purely additive — no breaking
changes; resume path unaffected.
