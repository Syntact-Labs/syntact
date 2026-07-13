# Implementation Report: Pipeline resilience to transient model-API transport errors

**Task**: `task.96.pipeline-transport-error-resilience.md`
**Run Number**: 1
**Started**: 2026-07-10 07:00
**Status**: In Progress

---

## Summary

Make the pipeline survive transient model-API transport errors (ETIMEDOUT / ConnectTimeoutError): classify transport vs substantive errors, retry with bounded backoff above the `generateStructured` seam, and on exhausted retries terminate gracefully with an inconclusive `infra-error` terminalReason that trend/structural-regression/findings treat as NOT `accepted=false`.

---

## Pipeline Configuration

| Setting | Value |
|---------|-------|
| Feature branch base | develop (branch already exists off develop @ 540cc0c) |
| PR target | develop |
| qa-planning gate | skipped (auto) |
| Task risk level | medium |
| Pipeline mode | standard |
| Always-load files | 1 file — docs/architecture/concepts/coding-standards.md |
| Board status | In Progress ✅ |

---

## Pipeline Progress

| Step | Status | Required Artifacts | Notes | Subagent summary ref |
|------|--------|--------------------|-------|----------------------|
| 1. create-branch | ✅ Done | Branch `feature/task.96.*` exists in git | Branch pre-existing off develop @ 540cc0c — adopted; lock written; issue #387 commented + board→In Progress | — |
| 2. review-task | ✅ Done | `task.96.review.2.transport-error-resilience.md` written | Re-review (status was Planned): 0 crit/0 imp/0 opt, 9/10 READY; all 8 seams re-verified no drift; status→In Progress; #387 commented | — |
| 3. develop | ✅ Done | Task status == `Ready for Review` | 4 phases landed; 12 seams wrapped via `generateStructuredResilient`; `infra-error` terminal + e2e pre-gate + findings relabel; all affected specs+harness green; lint clean; typecheck adds 0 errors | `.summaries/step-3-surface-map.json` (Explore) |
| 4. create-pr | ✅ Done | PR URL; issue comment posted | PR #388 (commit d5c5c49, 22 files); scoped commit (no package.json/lock/live-trend leak; impl report excluded → Step 8); #387 commented + board→In Review | — |
| 5–6. qa-task / qa-fix loop | ✅ Done | `task.96.qa.{1,2}.*.md`; `task.96.gate.{1,2}.*.yml`; PR comments posted | 2 cycles: gate.1 CONCERNS (CR-1/CR-2) → qa-fix `60ccf2f` → gate.2 PASS (100/100); full suite 1615/1615 | `.summaries/qa-traceability-matrix.md` |
| 7. finalise | ✅ Done | `task.96.dod.1.*.md`; task `status: accepted` | ACCEPTED; DoD PASS (all SC met, security PASS, compliance N/A); DoD body + canonical summary → PR #388; #387 closed (CONFIRMED) + board→Done | — |
| 8. commit-changes | ✅ Done | All artifacts committed and pushed | Final report committed; pushed to PR #388 | — |

> The `Subagent summary ref` column points to the JSON artifact described in `references/subagent-summary-artifact.md`. Use `—` for steps that don't dispatch a subagent.

---

## Decisions Log

### Pipeline Startup — 2026-07-10
- Feature branch base: develop — branch already exists off develop; adopted as-is (user confirmed)
- PR target branch: develop — standard feature→develop flow (user confirmed)
- qa-planning gate: skipped (auto — no prompt)
- Phase 0a agents: lite-mode CLI (ran directly, not subagent); tracker via gh; resolver skipped (path input already resolved)
- PIPELINE_MODE: standard — risk_level=medium (risk_ok=false), phase_count=6, single_module=true; CLI agreed
- Always-load files resolved: 1 file — docs/architecture/concepts/coding-standards.md (from skills-config.yaml devLoadAlwaysFiles)
- Tracker: github, issue #387 (OPEN)

### Step 2 — review-task — 2026-07-10
- review-task output: Comprehensive report (auto — pipeline audit trail)
- Gate: status was `Planned` → ran review-task (per develop-task skip/run table)
- review-task Step 8.5 auto-answered: apply all critical + important fixes — none needed (0 crit/0 imp)
- review-task Step 9 auto-answered: Yes, fixes complete — promoted status
- **Status promotion**: `Planned → In Progress` (NOT "Ready for Development" — `registry-sync.ts:normaliseStatusBucket` rejects it as an unmapped bucket; `In Progress` is valid vocab + develop-task proceed state). See [[task-status-vocabulary]].
- Re-review verdict: READY TO IMPLEMENT, 9/10, all 8 seams re-verified (no drift). Review report: `task.96.review.2.transport-error-resilience.md`

### Step 3 — develop — 2026-07-10
- Plan file: none (optional) — task's own Implementation Plan (4 phases) is the spec
- Always-load files: read docs/architecture/concepts/coding-standards.md, prepended to /develop context
- **Pre-develop surface map**: ~14 files identified across `src/mastra/pipeline/agents` (require-agent-object.ts, run-outcome.ts), `state` (pipeline-state.ts), `loops` (qa-loop-body-step.ts 5 seams @ L1017/1088/1149/1307/1453; develop-loop-body-step.ts), `steps` (review-story/finalise/create-pr/commit/resume-detector), `workspace/cleanup.ts`, and `scripts/e2e` (run-e2e-live.ts, dogfood-cycle-core.ts, findings-to-task-stub.ts) + co-located specs.
- **Design tension flagged by surface map**: `infra-error` kept OUT of `NON_ACCEPT_TERMINAL_REASONS` ⇒ a bail-based terminal would classify as accepted/exit0 via `classifyRunOutcome`. Resolution per task design: QA-loop writes `terminalReason='infra-error'` as a **preserve** output (not bail/throw) → workflow completes `status='success'` → Phase-4 `run-e2e-live` pre-gate branch catches it BEFORE `classifyRunOutcome`. `run-outcome.spec.ts` enum-sync `expected` set must add `'infra-error'` (reverse-check will otherwise fail).
- Test conventions: co-located `*.spec.ts` via `node --experimental-strip-types --test`; strip-types-tested modules use `.ts` extensions on relative imports and must stay `@mastra/core`-free; steps importing `@mastra/core` are tested via `.harness.ts`, not `.spec.ts`.

---

## Issues Log

- **Pre-existing typecheck error (out of scope)**: `npm run typecheck` reports one error at
  `src/mastra/pipeline/workspace/phase-spine-input.harness.ts:76` (`TS2739` — input object missing
  `approvalGates`/`codeReviewBlocking`/`skillTrust`). VERIFIED pre-existing: the file is unchanged by this
  task, exists on `develop` (last touched in the repo-wide format commit `d8ff776`), and the error
  reproduces with all task.96 changes stashed. Task 96 introduces **zero** new typecheck errors. Not fixed
  (unrelated to transport resilience); flagged for a separate task if `develop` CI typecheck is red.
- **biome `check` import-sort vs `lint`**: `biome check` (assist) flags import ordering as errors, but CI
  runs `biome lint .` (+ typecheck + sync-registry + test) — NOT `biome check`/`format:check`. `npm run lint`
  exits 0 (only pre-existing `noExplicitAny` warnings). All changed files pass `biome format` individually.

---

## QA Iteration History

### QA Cycle 1 — 2026-07-10
**Gate Result**: CONCERNS (quality 90/100)
**Issues Found**: 2 promoted (CR-1 medium: `isStructuredOutputValidationError` regex space-vs-hyphen hole leaving `isTransportError` short-circuit incomplete; CR-2 low: `withTransportRetry` `throw undefined` when attempts<1). Adversarial diff code review found no high-confidence blocking bug; all core correctness properties verified correct. Feature complete, 1612/1612 + harness 14/14 green.
**Action**: Running qa-fix (cycle 1 of 5). Artifacts: `task.96.gate.1.*.yml`, `task.96.qa.1.*.md`.
**Fixes Applied**: CR-1 (broaden `isStructuredOutputValidationError` regex to `structured[- ]output` → closes `isTransportError` short-circuit hole; +2 tests), CR-2 (clamp `withTransportRetry` attempts ≥1; +1 test), advisory doc notes (at-least-once/best-effort token; EXIT_SEVERITY tie; QA-loop-scoped terminal in Non-goals).
**Commit**: `60ccf2f` (pushed). Affected specs 61/61 + harness 14/14 green.

### QA Cycle 2 — 2026-07-10 (re-review)
**Gate Result**: PASS (quality 100/100)
**Issues Found**: none new — both cycle-1 concerns (CR-1, CR-2) verified FIXED and locked with 3 tests. Scoped re-review of the fix diff found the changes correct/minimal; no un-wrapped seam. Full suite **1615/1615** + qa-loop harness **14/14** green; `biome lint` clean.
**Action**: Exit QA loop → finalise. Artifacts: `task.96.gate.2.*.yml`, `task.96.qa.2.*.md` (commit `2a12fd3`).

---

## Completion

**Finished**: 2026-07-10 11:00
**Final Status**: Accepted

### Completion Summary

Implemented task.96 (transient model-API transport-error resilience) across 4 phases: a transport/infra error classifier (`isTransportError`), a bounded retry-with-backoff wrapper (`withTransportRetry`) composed into a drop-in `generateStructuredResilient` applied at all 12 model-calling seams, a graceful inconclusive `infra-error` terminal (enum-only third class + QA-loop `execute` boundary catch → preserve-return), and e2e/findings correctness (pre-gate `inconclusive` branch mirroring the task.82 suspended precedent + findings-stub relabel/de-dup). Took **2 QA cycles**: cycle 1 CONCERNS from the adversarial diff code review (CR-1 classifier space-vs-hyphen hole; CR-2 attempts guard) → qa-fix `60ccf2f` with locking tests → cycle 2 PASS (100/100). Notable decisions: the graceful terminal uses a preserve-return (not throw) because the codebase convention is bail/return, never throw-to-terminate; `infra-error` is kept OUT of `NON_ACCEPT_TERMINAL_REASONS` so an infra blip never registers `accepted=false`; the terminal transition is intentionally QA-loop-scoped (documented in Non-goals). Full suite 1615/1615 + qa-loop harness 14/14 green; `biome lint` clean; typecheck introduces zero new errors (one pre-existing unrelated `phase-spine-input.harness.ts` error on develop noted in the Issues Log).

**Branch**: feature/task.96.pipeline-transport-error-resilience
**PR**: [#388](https://github.com/Gamaroff/syntact/pull/388) → develop
**QA Iterations**: 2 (cycle 1 CONCERNS → qa-fix → cycle 2 PASS)
**DoD Summary**: `task.96.dod.1.transport-error-resilience.md` (ACCEPTED)
