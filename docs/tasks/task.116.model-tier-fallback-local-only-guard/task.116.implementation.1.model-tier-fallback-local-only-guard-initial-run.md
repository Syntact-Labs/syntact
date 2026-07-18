# Implementation Report: Configurable per-tier model fallback + MODEL_LOCAL_ONLY enforcement guard

**Task**: `task.116.model-tier-fallback-local-only-guard.md`
**Run Number**: 1
**Started**: 2026-07-15 21:20
**Status**: In Progress

---

## Summary

Adds a `MODEL_TIER_*_FALLBACK` env override seam (symmetric with the existing primary override) and
a `MODEL_LOCAL_ONLY` boot-time guard to `src/mastra/agents/model-config.ts`, closing the gap where a
deployer pointing all tiers at `openai-compatible/*` still silently fails over to Google on primary
retry-exhaustion. This run implements Phases 1-3 per the task's Implementation Plan.

---

## Pipeline Configuration

| Setting | Value |
|---------|-------|
| Feature branch base | develop |
| PR target | develop |
| qa-planning gate | skipped (auto) |
| Task risk level | absent (no `risk_level` frontmatter field on this task) |
| Pipeline mode | standard |
| Always-load files | 1 file — docs/architecture/concepts/coding-standards.md |
| Board status | Backlog (pre-pipeline) → will move to In Progress in Signal Work Started |

---

## Pipeline Progress

| Step | Status | Required Artifacts | Notes | Subagent summary ref |
|------|--------|--------------------|-------|----------------------|
| 1. create-branch | ✅ Done | Branch `feature/task.116.*` exists in git | Created during `/review-task`'s Step 0a branch setup (base: develop), pushed to origin. Re-used here rather than recreated. | — |
| 2. review-task | ✅ Done | `task.116.review.1.model-tier-fallback-local-only-guard.md` exists | Ran standalone before this pipeline invocation. READY TO IMPLEMENT, 9/10, 0 critical/important issues. Status promoted `planned` → `in progress` (registry-valid substitute for the generic "Ready for Development"). | — |
| 3. develop | ✅ Done | Task status == `Ready for Review` | Single-iteration: all 3 phases (12 checkboxes) implemented. 71/71 spec tests + 1815/1815 full suite pass, typecheck+lint clean. Status promoted `in progress` → `ready for review`. | `.summaries/step-3-iteration-audit-0.json` |
| 4. create-pr | ✅ Done | PR URL; issue comment posted | PR #445: https://github.com/Gamaroff/syntact/pull/445 (develop ← feature/task.116.*). Issue #444 commented + moved to In Review. | — |
| 5–6. qa-task / qa-fix loop | ✅ Done | `task.116.qa.{N}.*.md`; `task.116.gate.{N}.*.yml`; PR comment posted | Cycle 1: CONCERNS (1 medium issue, CR-1) → qa-fix → Cycle 2: PASS (100/100, zero new findings). 2 QA cycles total. | `.summaries/step-5-traceability-mapper.json` |
| 7. finalise | ✅ Done | `task.116.dod.{N}.*.md`; task `status: accepted` | DoD: ACCEPTED (13/13 SCs, security PASS, compliance N/A, docs PASS). Canonical PR comment + full DoD body posted. Issue #444 closed + board → Done. Sprint Review summary generated. | — |
| 8. commit-changes | ✅ Done | All artifacts committed and pushed | Committed in `bc7966a` (finalise artifacts) + `f82016e` (registry sync fix, caught by pre-push gate). Pushed to PR #445. | — |

> The `Subagent summary ref` column points to the JSON artifact described in `references/subagent-summary-artifact.md`. Use `—` for steps that don't dispatch a subagent or for in-flight pipelines started before this column existed.

---

## Decisions Log

### Pipeline Startup — 2026-07-15

- Feature branch base: develop — branch `feature/task.116.model-tier-fallback-local-only-guard`
  already existed (created during `/review-task`'s Step 0a branch setup, pushed to origin at commit
  `91dd1f4`). User confirmed `develop` as the recorded base for the Decisions Log.
- PR target branch: develop — user confirmed (Recommended option).
- qa-planning gate: skipped (auto — no prompt).
- **Steps 1-2 pre-satisfied**: this `/develop-task` invocation follows a standalone `/create-task` →
  `/review-task` run earlier in the same session. Branch creation (Step 1) and review (Step 2) were
  already completed and committed (`91dd1f4` docs commit, `ec72ced` status-correction commit) before
  this orchestrator was invoked. Both are logged as ✅ Done above with the artifacts that already
  exist, rather than re-run — re-running `/review-task` would duplicate a clean 9/10 review with no
  new information (task doc unchanged since that review).
- Tracker state poll (Agent 2): `tracker=github`, issue #444 `OPEN`, no PR yet, board column
  `Backlog`, 1 existing comment (the review-outcome comment posted at the end of `/review-task`).
- Lite-mode detection (Agent 3, via `npm run lite-mode`): `risk_level=absent`, `phase_count=11`
  (CLI's structural phase count, not the 3 Implementation Plan phases — includes all numbered
  sections), `single_module=false`, `pipeline_mode=standard`. Boolean recompute
  (`risk_ok=true AND phase_count<3 AND single_module=false`) agrees with the CLI's own
  `pipeline_mode: standard` — no discrepancy. `skills-config.yaml` exists;
  `always_load_files=["docs/architecture/concepts/coding-standards.md"]`.
- Pre-develop surface map: 13 files identified across `src/mastra/agents/model-config.ts` (+ spec),
  `docs/deployment/model-provider-contract.md`, `.env.example`, `CHANGELOG.md`,
  `scripts/smoke-local-only.ts` (new), `scripts/show-models.ts`, `package.json`, plus
  same-module-layer context files. **Confirmed via grep: none of `TIER_FALLBACK_ENV_VAR`,
  `MODEL_LOCAL_ONLY`, `isLocallyRoutable` exist anywhere in the repo yet, and
  `scripts/smoke-local-only.ts` does not exist** — a clean, not-yet-implemented starting point
  (matches review-task's pre-pass Agent C finding).
- Plan file found: `task.116.plan.model-tier-fallback-local-only-guard.md` — included as
  implementation context for `/develop`.

### Step 3 — Develop

- Implemented all 3 phases in a single iteration, following the plan file's exact code snippets
  with minor factoring (guard helpers placed after `viaOpenAiCompatible`, before `resolveTierModel`,
  per the plan's stated placement rationale).
- Phase 1: `TIER_FALLBACK_ENV_VAR`, `MODEL_LOCAL_ONLY_ENV_VAR`/`isLocalOnlyEnabled`/
  `isLocallyRoutable`/`assertLocallyRoutable`, wired into `resolveTierModel`, `rawTierIdChain`,
  `resolveScorerModel`. Also refreshed the module's top-level JSDoc (previously described only the
  primary-override + committed-fallback behavior) to mention the new fallback override and
  `MODEL_LOCAL_ONLY` seams — avoids leaving stale doc-in-code that would mislead the next reader.
  71/71 `model-config.spec.ts` tests pass (57 pre-existing + 14 new).
- Phase 2: `model-provider-contract.md` §2 table rows + new §10 "Fully local / air-gapped
  deployment"; `.env.example` annotated block; `CHANGELOG.md` `[Unreleased]` entry.
- Phase 3: `scripts/smoke-local-only.ts` (new), `models:smoke-local-only` in `package.json`,
  `MODEL_LOCAL_ONLY: on/off` banner in `scripts/show-models.ts`.
- **Implementation discovery (documented, not a plan deviation in substance)**: `model-config.ts`'s
  eager module-level exports (`codeModelConfig` etc., computed at import time against ambient
  `process.env`) mean that if `MODEL_LOCAL_ONLY=1` is already set in the shell/`.env` *before*
  `scripts/smoke-local-only.ts` runs, the module import itself throws before the script's own
  per-tier `try/catch` ever executes — defeating the script's purpose (a clean report instead of a
  raw crash). Fixed two ways: (1) the script sets `process.env.MODEL_LOCAL_ONLY = '1'` only *after*
  its import line, with an inline comment explaining why; (2) `model-provider-contract.md` §10's
  walkthrough was reordered so `npm run models:smoke-local-only` runs *before*
  `export MODEL_LOCAL_ONLY=1` in the real shell (step 4, was step 6), with `models:show` moved to
  the final confirmation step (step 6, was step 5) — exactly matching the task doc's own Risk
  Assessment mitigation text ("a way to validate the flag before setting it in a real boot
  environment"). Verified live against both a fully-local and a partial config — see below.
- **Live verification** (not just unit tests): ran `models:show` and `models:smoke-local-only`
  against the repo's real `.env` (unset `MODEL_LOCAL_ONLY` — output byte-identical aside from the
  new banner line), a fully-local synthetic config (both scripts pass clean, exit 0), and a
  partial synthetic config (`models:show` crashes with the guard's exact error naming the `code`
  tier's fallback — the intended fail-fast; `models:smoke-local-only` prints a 4-line `❌` report
  and exits 1, no crash).
- Full repo test suite: 1815/1815 pass (1801 baseline + 14 new), 0 fail. `tsc --noEmit` clean.
  `biome lint`/`biome format` clean on all 4 changed source/script files.
- `npm run sync-registry` re-run after the `ready for review` status promotion — registry already
  in sync (`ready for review` and `in progress` share the same `🔄 In Progress` registry bucket).
- Development completion comment posted to GitHub issue #444 (Step 3 completion, per pipeline
  protocol).

### Step 4 — Create PR

- Scope built for the auto-commit: `docs/tasks/task.116.model-tier-fallback-local-only-guard`,
  `src/mastra/agents`, `scripts`, `docs/deployment`, `.env.example`, `CHANGELOG.md`, `package.json`
  — exactly matches every uncommitted path (`git status --porcelain` had no stray files, so no
  pre-flight hold was needed).
- `/commit-changes --scope ...` staged via `git add -u` + explicit scope adds (never `git add -A`);
  committed as `feat(model-config): configurable per-tier model fallback + MODEL_LOCAL_ONLY guard
  (#444)` at `a6e91c1`. Pushed — pre-push gate (typecheck → lint → sync-registry --check → test)
  passed, 1815/1815 tests.
- PR body generated by an Explore subagent from the `develop...HEAD` diff (2217-line patch, kept
  out of main context). Its "Concerns" section flagged the eager-module-load risk and the
  docs-bundled-with-code convention — both already addressed/expected, folded verbatim into the PR
  body's own Concerns section for reviewer visibility rather than silently dropped.
- **PR #445**: https://github.com/Gamaroff/syntact/pull/445 (`develop ← feature/task.116.*`).
  Issue #444 commented with the PR link; board moved to **In Review**.
- Leak-check false positive: the reference protocol's `tail -n +3` heuristic on
  `git log -1 --name-only` collided with this commit's multi-line message body (flagged "Date:" as
  a leaked path). Re-ran with `git diff-tree --no-commit-id --name-only -r HEAD` instead — confirmed
  genuinely clean, zero leaks. Noted here as a tooling nit in the shared step-4 reference doc, not
  filed as a follow-up task (out of this task's scope).

---

## Issues Log

_Problems encountered and how they were resolved or escalated._

---

## QA Iteration History

### QA Cycle 1 — 2026-07-15
**Gate Result**: CONCERNS
**Issues Found**: 1 (MEDIUM) — CR-1: `scripts/smoke-local-only.ts` crashes on import instead of
reporting cleanly if `MODEL_LOCAL_ONLY` is already ambient in the shell at invocation (code-review
finding, promoted to gate via `code_review_blocking=true`). Core Phase 1 resolver/guard logic: 0
issues.
**Action**: Ran qa-fix (cycle 1 of 5)

**Fixes Applied**: `scripts/smoke-local-only.ts` — switched from a static import (whose top-level
evaluation is hoisted before the script's own `process.env.MODEL_LOCAL_ONLY = '1'` assignment) to a
dynamic `await import(...)` executed after explicitly `delete process.env.MODEL_LOCAL_ONLY`, so the
eager module-level exports in `model-config.ts` always evaluate guard-free regardless of ambient
shell state. Verified live against both the exact repro command (now a clean per-tier report, no
crash) and the fully-local regression config (unchanged, still passes). `tsc`/`biome` clean;
1815/1815 full suite pass.
**Commit**: `d997398`

### QA Cycle 2 (Re-Review) — 2026-07-15
**Gate Result**: PASS
**Issues Found**: 0 new (CR-1 verified fixed by an independent Explore-agent re-review scoped to
`scripts/smoke-local-only.ts`'s diff — zero findings, fix independently re-confirmed live)
**Action**: Proceeding to finalise (quality_score 100/100, deployment_readiness APPROVED)
**Commit**: `c4b1ac6`

---

## Completion

**Finished**: 2026-07-15 20:15
**Final Status**: Completed
**Branch**: feature/task.116.model-tier-fallback-local-only-guard
**PR**: https://github.com/Gamaroff/syntact/pull/445
**QA Iterations**: 2 (cycle 1: CONCERNS on CR-1; cycle 2: PASS after qa-fix)
**DoD Summary**: docs/tasks/task.116.model-tier-fallback-local-only-guard/task.116.dod.1.model-tier-fallback-local-only-guard.md

### Completion Summary

Implemented the `MODEL_TIER_*_FALLBACK` env override seam and `MODEL_LOCAL_ONLY` boot-time guard in
`src/mastra/agents/model-config.ts`, closing the gap where a deployer configuring only
`openai-compatible/*` primaries could still silently fail over to Google on retry-exhaustion. Built
in a single develop iteration (3 phases, all live-verified against real config permutations), then
caught and fixed one real bug during QA (CR-1: the new smoke script crashed instead of reporting
cleanly if `MODEL_LOCAL_ONLY` was already ambient at invocation — an eager-module-import ordering
issue) via the pipeline's code-review-and-fix loop. Notable decisions: kept task status transitions
registry-valid throughout (`planned` → `in progress` → `ready for review` — never used the generic
"Ready for Development" string, which this repo's `registry-sync.ts` doesn't recognize) and
reordered the deploy contract's air-gapped walkthrough so the smoke script runs *before* the flag is
set in a real shell, matching the fix's actual safety property. Full suite: 1815/1815 pass
throughout. Task accepted with a 100/100 quality score.
