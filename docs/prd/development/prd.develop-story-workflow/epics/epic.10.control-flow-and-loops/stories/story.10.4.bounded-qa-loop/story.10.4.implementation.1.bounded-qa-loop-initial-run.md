# Implementation Report: Bounded QA loop (`.dountil`, ≤5 cycles)

**Story**: `story.10.4.bounded-qa-loop.md`
**Run Number**: 1
**Started**: 2026-06-10 09:25
**Status**: In Progress

---

## Summary

Implements the bounded QA review/fix loop (`.dountil`, MAX_QA_ITER=5) in the develop-story Mastra workflow, following the additive state pattern established by Story 10.3's bounded develop loop.

---

## Pipeline Configuration

| Setting             | Value                         |
| ------------------- | ----------------------------- |
| Epic branch         | feature/epic.10.control-flow-and-loops (exists) |
| Feature branch base | feature/epic.10.control-flow-and-loops |
| PR target           | feature/epic.10.control-flow-and-loops |
| qa-planning gate    | skipped (auto)                |
| Story risk level    | high                          |
| Pipeline mode       | standard                      |
| Always-load files   | 1 file — docs/architecture/concepts/coding-standards.md |
| Board status        | In Progress ✅                |

---

## Pipeline Progress

| Step | Status | Required Artifacts | Notes | Subagent summary ref |
| ---- | ------ | ------------------ | ----- | -------------------- |
| 1a. create-epic-branch      | ⏭️ Skipped | Branch `feature/epic.10.*` exists in git | Epic branch already exists | — |
| 1b. create-story-branch     | ✅ Done | Branch `feature/story.10.4.*` exists in git | Branch created at `593339f`, pushed to origin; issue #106 → In Progress | — |
| 2. review-story             | ✅ Done | `story.10.4.review.2.bounded-qa-loop.md` exists | validate-and-apply: GO 9/10, 0 critical/0 important; review.1 fixes confirmed vs codebase; Draft → Ready for Development | Explore: codebase fact verification (inline) |
| 3. develop                  | ✅ Done | Story status == `Ready for Review` | 1 iteration; 6/6 tasks; 474/474 tests pass, tsc clean; 3 modified + 3 new files | — |
| 4. create-pr                | ✅ Done | PR URL targets epic branch; issue comment posted | PR #111 → epic branch; feat commit `2a5ddbf`; report excluded (OK); issue #106 → In Review | — |
| 5–6. qa-story / qa-fix loop | ✅ Done | `story.10.4.qa.1.*.md`; `story.10.4.gate.1.*.yml`; PR comment posted | Cycle 1: PASS, 100/100, 0 issues — clean exit, no qa-fix. PR + issue commented | `.summaries/step-5-traceability-mapper.json` |
| 7. finalise                 | ✅ Done | `story.10.4.dod.1.*.md`; story `status: accepted` | DoD ACCEPTED (AC/security/compliance/docs all PASS via 4 parallel agents). Issue #106 closed + board Done; DoD body posted to PR #111 | DoD agents (inline) |
| 8. commit-changes           | ✅ Done | All artifacts committed and pushed | feat `2a5ddbf` (code+story) + docs `8b4136a` (report/QA/DoD); both pushed to PR #111 | — |

> The `Subagent summary ref` column points to the JSON artifact described in `references/subagent-summary-artifact.md`. Use `—` for steps that don't dispatch a subagent.

---

## Decisions Log

### Pipeline Startup — 2026-06-10

- Epic branch: feature/epic.10.control-flow-and-loops — already exists (local + remote)
- Feature branch base: feature/epic.10.control-flow-and-loops — epic branch (user-confirmed)
- PR target branch: feature/epic.10.control-flow-and-loops — epic branch (user-confirmed)
- qa-planning gate: skipped (auto — no prompt)
- Tracker: GitHub issue #106 (OPEN, board column "Backlog", 1 comment)
- Pipeline mode: standard (risk_level=high — lite-mode condition 1 failed)
- Always-load files resolved: 1 file — docs/architecture/concepts/coding-standards.md (from skills-config.yaml devLoadAlwaysFiles)
- Status at start: Draft — noted; Step 2 (/review-story) will validate and promote autonomously
- Phase 0a agents dispatched: tracker poller (ok), lite-mode detector (ok); resolver not needed (file path supplied)
- Pre-existing uncommitted artifacts: story.10.4.review.1.bounded-qa-loop.md (untracked), modified story + plan files — from a prior manual review pass; will be carried into Step 1 branch

### Step 2 — review-story — 2026-06-10

- Invoked review-story in validate-and-apply mode (MODE=validate, APPLY=true) — non-interactive
- Gate check: status Draft → review required (even with existing review.1)
- Verdict: ✅ GO, readiness 9/10, zero critical / zero important / 2 optional (O2, O3 non-blocking)
- review.1's C1/C2/I1–I4/O1 fixes confirmed already applied to story body; re-verified against live codebase via Explore subagent (state.ts, commit.ts, develop-loop-body-step.ts, create-pr-step.ts, analysis-outputs.ts, package.json) — all foundational facts accurate; fetchPrState + 4 new state fields correctly absent (this story creates them)
- Step 9.5: no fixes to apply (all applied under review.1)
- Step 10: promoted Draft → Ready for Development (frontmatter + body dual-sync + Change Log v1.2)
- Review outcome comment posted to issue #106
- Report written: story.10.4.review.2.bounded-qa-loop.md

### Step 3 — develop — 2026-06-10

- Pre-develop surface map (reused from Step 2 codebase verification — 15 files):
  - MODIFY `src/mastra/workflows/develop-story/state.ts` (add qaCycleCount/qaHalted/lastQaGate/prUrl)
  - MODIFY `src/mastra/workflows/develop-story/develop-story-workflow.ts` (replace `.then(qaStoryStep).then(qaFixStep)` with `.dountil(qaLoopBodyStep, ...)`)
  - MODIFY `src/mastra/workflows/develop-story/steps/create-pr-step.ts` (persist prUrl to state)
  - NEW `src/mastra/workflows/develop-story/steps/qa-loop-check.ts` + `.spec.ts`
  - NEW `src/mastra/workflows/develop-story/steps/qa-loop-body-step.ts`
  - REFERENCE patterns: `steps/develop-loop-check.ts` (MAX_ITER/shouldExitDevelopLoop), `steps/develop-loop-body-step.ts` (path.dirname, runRepoTests local fn, direct commit.ts helpers)
  - DEPS (exist): agents/develop-story/{qa-story-agent,qa-gate-output,qa-fix-agent,qa-fix-output,test-triage-agent,analysis-outputs}.ts; tools/develop-story/{repo-root,commit,story-status-tool}.ts
  - Test runner: `npm test` = `node --experimental-strip-types --test "src/**/*.spec.ts"`
- Plan file found: story.10.4.plan.bounded-qa-loop.md — included as implementation context for /develop (full code skeletons for all 6 tasks incl. fetchPrState helper)
- Always-load files: docs/architecture/concepts/coding-standards.md (loaded)
- Note: `runRepoTests` is a local (non-exported) fn in develop-loop-body-step.ts — qa-loop-body-step must replicate/extract it; flagged to /develop
- Develop loop: 1 iteration → status Ready for Review (exit). Internal gates auto-answered: Draft/status gate (status already Ready for Development), high-risk gate → "Skip, I've already planned"; no alignment mismatch (greenfield + additive)
- Files: MODIFIED state.ts (+4 fields), create-pr-step.ts (prUrl setState), develop-story-workflow.ts (.dountil QA loop); NEW qa-loop-check.ts (+isQaGateExit pure helper for R3-19 testability), qa-loop-check.spec.ts (12 scenarios), qa-loop-body-step.ts (12-step cycle)
- Validation: `npm test` 474/474 pass, 0 fail (IV2 no regressions; +12 new); `tsc --noEmit` clean (IV3)
- Design choices logged: used `repoRoot(requestContext)` (FR21) over state.workingDir; replicated runRepoTests locally (avoid refactoring working develop-loop-body-step); O3 addressed (truncated case keeps lastQaGate = gate verdict, not 'TRUNCATED'); added pure isQaGateExit to make R3-19 gate-exit decision unit-testable under strip-types (step itself can't have a .spec.ts)
- Code changes uncommitted in working tree → Step 4 (/create-pr) commits + pushes them

### Step 4 — create-pr — 2026-06-10

- /commit-changes (--exclude report): single feat commit `2a5ddbf` bundling code + story doc + plan + review.1/review.2 (repo convention; report deferred to Step 8 docs commit). Leak check: OK — report not in PR commit
- Pushed feature/story.10.4.bounded-qa-loop; PR created: #111 → feature/epic.10.control-flow-and-loops
- Issue #106: PR-opened comment posted; board → In Review ✅
- Post-PR state check: PR #111 state = OPEN. errors = 0
- Lock pr_url updated

---

## Issues Log

_Problems encountered and how they were resolved or escalated._

---

## QA Iteration History

### QA Cycle 1 — 2026-06-10
**Gate Result**: PASS (quality score 100/100)
**Issues Found**: none
**Action**: Proceeding to finalise (clean PASS, no qa-fix needed)
**Notes**: Standard-mode review, direct tools (474 documented tests + 6-file change). Traceability matrix (13 ACs/IVs, 0 gaps) consumed. NFR all PASS. Gate `story.10.4.gate.1.bounded-qa-loop.yml`, report `story.10.4.qa.1.bounded-qa-loop.md`. QA artifacts uncommitted → committed in Step 8.

---

## Completion

**Finished:** 2026-06-10
**Final Status:** Completed
**Branch:** feature/story.10.4.bounded-qa-loop
**PR:** [#111](https://github.com/Gamaroff/syntact/pull/111) → feature/epic.10.control-flow-and-loops
**QA Iterations:** 1 (clean PASS, no qa-fix)
**DoD Summary:** story.10.4.dod.1.bounded-qa-loop.md (ACCEPTED)

### Completion Summary

Built the bounded QA loop for the develop-story Mastra workflow: replaced the single-pass Stage 5–6 `.then(qaStoryStep).then(qaFixStep)` shells with `.dountil(qaLoopBodyStep, shouldExitQaLoop)` (MAX_QA_CYCLES=5). Added 4 additive state fields, a pure `qa-loop-check.ts` helper (incl. `isQaGateExit` for R3-19), a 12-step `qa-loop-body-step.ts`, and persisted `prUrl` from create-pr-step. 474/474 tests pass (+12 new), `tsc --noEmit` clean. QA: 1 cycle, clean PASS (100/100). DoD: ACCEPTED (AC/security/compliance/docs all PASS). Notable decisions: used `repoRoot(requestContext)` (FR21) over state.workingDir; replicated `runRepoTests` locally rather than refactoring the working develop loop; added pure `isQaGateExit` to make the R3-19 gate-exit decision unit-testable under the strip-types runner (the step itself cannot have a `.spec.ts`); kept `lastQaGate` within its documented verdict domain in the truncated case (addresses review O3).
