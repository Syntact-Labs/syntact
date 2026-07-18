# Implementation Report: Run-correlate observer scorer scores

**Task**: `task.79.scorer-run-correlation.md`
**Run Number**: 1
**Started**: 2026-07-06 (initial run)
**Status**: In Progress

---

## Summary

Wire the pipeline runId into the three scored-agent `.generate()` calls via `memory: { resource: <runId> }`, join the run-correlated scorer scores in `scorer-store.ts` / `scorer-aggregate.ts`, and surface per-model scorer means in `live-report`'s `byModel` breakdown.

---

## Pipeline Configuration

| Setting | Value |
|---------|-------|
| Feature branch base | develop |
| PR target | develop |
| qa-planning gate | skipped (auto) |
| Task risk level | not set (absent) |
| Pipeline mode | lite |
| Always-load files | 1 file — docs/architecture/concepts/coding-standards.md |
| Board status | In Progress ✅ (was Backlog) |

---

## Pipeline Progress

| Step | Status | Required Artifacts | Notes | Subagent summary ref |
|------|--------|--------------------|-------|----------------------|
| 1. create-branch | ✅ Done | Branch `feature/task.79.*` exists in git | Pre-existing; pushed to origin at `bfe29d0`; board → In Progress | — |
| 2. review-task | ✅ Done | `task.79.review.2.scorer-run-correlation.md` written | Re-review: READY TO IMPLEMENT (9/10, 0 hallucinations); status → Ready for Dev; 1 clarity fix applied | — |
| 3. develop | ✅ Done | Task status == `Ready for Review` | Wiring + reader/aggregate/render + 7 specs; tsc/lint/format clean; 130 evals specs pass | — |
| 4. create-pr | ✅ Done | PR URL; issue comment posted | PR #356 → develop; #355 commented + board → In Review | — |
| 5–6. qa-task / qa-fix loop | ✅ Done | `task.79.qa.1.*.md`; `task.79.gate.1.*.yml`; PR comment posted | 1 cycle → PASS (95/100); 2 findings fixed | — |
| 7. finalise | ✅ Done | `task.79.dod.1.*.md`; task `status: accepted` | DoD PASS; PR canonical comment + DoD body; #355 closed + board Done | — |
| 8. commit-changes | ✅ Done | All artifacts committed and pushed | Final docs commit | — |

> The `Subagent summary ref` column points to the JSON artifact described in `references/subagent-summary-artifact.md`. Use `—` for steps that don't dispatch a subagent.

---

## Decisions Log

### Pipeline Startup — 2026-07-06
- Feature branch base: develop — Gitflow standard; feature/* cut from develop (user-confirmed)
- PR target branch: develop — feature task PRs merge to develop (user-confirmed)
- qa-planning gate: skipped (auto — no prompt)
- Pipeline mode: lite — lite-mode CLI + boolean recompute both returned lite (risk_level absent, phase_count 0, single_module true); CLI and recompute agree
- Always-load files resolved: 1 file — docs/architecture/concepts/coding-standards.md (from skills-config.yaml devLoadAlwaysFiles)
- Tracker: GitHub issue #355 (OPEN, board column Backlog at startup)
- Task status at startup: `planned` — will be validated/updated by Step 2 review-task

### Step 2 — review-task — 2026-07-06
- review-task output: Comprehensive report (auto — pipeline audit trail)
- Ran review (not skipped): status was `Planned` → table mandates run to validate & promote
- Outcome: READY TO IMPLEMENT (9/10); re-verified all code claims against live source; 0 hallucinations
- Step 8.5 auto-answered: apply critical + important fixes — 1 clarity fix applied (runId not yet destructured in the 3 steps; corrected provision-step path to `src/mastra/pipeline/workspace/steps/provision-step.ts`)
- Step 9 auto-answered: Yes, fixes complete — promoted Planned → Ready for Development (frontmatter `status: in progress`)
- review.2 report: `task.79.review.2.scorer-run-correlation.md`
- Duplicate Step 2 tracker comment skipped — review-task Step 10 already posted richer outcome to #355

### Step 3 — develop — 2026-07-06
- No plan file present; pre-develop surface map reused from Step 2 verification agents (exact files/lines/state).
- Implemented directly (not a nested `/develop` invocation) given the deep, already-verified context; produced the same artifacts (code + specs).
- **Files changed (7):**
  - `src/mastra/pipeline/steps/review-story-step.ts`, `src/mastra/pipeline/loops/qa-loop-body-step.ts`, `src/mastra/pipeline/steps/finalise-step.ts` — added `runId` to `execute` destructure + `memory: { resource: runId, thread: runId }` on the scored `.generate()` calls.
  - `src/mastra/evals/scorer-store.ts` — SELECT now reads `resourceId`.
  - `src/mastra/evals/scorer-aggregate.ts` — `resourceId` on `ScorerRow`; new pure `aggregateScorersByModel` + `ModelScorerStat`.
  - `src/mastra/evals/live-report.ts` — build `runId→fingerprint` map, compute `scorerByModel`, render per-model scorer means under `byModel`, add `scorerByModel` to `--json`.
  - `src/mastra/evals/scorer-aggregate.spec.ts` — 7 new SC3 tests.
- **Key finding (resolves the §6 "highest risk"):** traced `@mastra/core` 1.45.0 source — `#getAgentExecutionResourceId` (chunk-HQPHHGZE.js:54872) returns `requestContext.get(KEY) || memory?.resource || snapshot`; a `memory` option with no Memory store only **warns** (`:55020`), never throws. So `memory.resource=runId` provably populates `mastra_scorers.resourceId`. This is a source-level proof, stronger than the task's proposed spike.
- **Type correction:** `AgentMemoryOption.thread` is required (task §3 "thread not required" was wrong); passing `thread: runId` (inert with no Memory store). Task §3 + §8 updated.
- **`MASTRA_RESOURCE_ID_KEY` requestContext fallback NOT used** — the key is not publicly exported from `@mastra/core`; the `memory` mechanism is the supported public API.
- **Gates:** `tsc --noEmit` ✅, `biome lint` ✅, `biome format` ✅ (2 reflows auto-applied), `npm test` evals subset 130/130 ✅. `live-report --json` smoke ✅ (`scorerByModel` key present, empty until a live run emits correlated rows).
- **SC status:** SC1 mechanism verified at source level; live forced-sampling acceptance run deferred (needs real pipeline run) — tracked in task §8. SC2 ✅ (`--json` + human byModel). SC3 ✅ (specs).

### Step 4 — create-pr — 2026-07-06
- SCOPE_PATHS: docs/tasks/task.79.scorer-run-correlation, src/mastra/evals, src/mastra/pipeline/loops, src/mastra/pipeline/steps. No out-of-scope untracked files.
- Impl report held aside during the PR commit (committed separately in Step 8); restored after.
- Commit `8ab4a05` (10 files, in-scope; verified no leak). PR **#356** → develop. `Closes #355`.
- #355 commented (PR link) + board moved Backlog→In Progress (Step 1)→In Review (Step 4).
- PR base pre-supplied (develop); no interactive prompt.

**Issues Log — scorer-aggregate.ts git-binary quirk (pre-existing, non-blocking):** `git diff` treats `src/mastra/evals/scorer-aggregate.ts` as binary (`- -` numstat; `file` → "data") so its diff renders non-textually. Confirmed **pre-existing** — develop's version (old 3324 bytes) had the same property; task.78 shipped it. File is valid UTF-8, no NUL bytes, tsc + 130 specs pass, committed blob == working tree. Not introduced by this task. A follow-up could add `*.ts text` to `.gitattributes` if textual diffs are wanted, but that is out of scope here.

---

## Issues Log

_Problems encountered and how they were resolved or escalated._

- **Note (lite mode vs documented risk):** Task §6 flags a "highest risk" silent no-op failure mode (top-level `resourceId:` vs `memory: { resource }`). Lite mode only reduces Step 5 QA depth; SC1's forced-sampling verification spike still runs and asserts the persisted `resourceId` column value. Flagged here so QA does not under-scope the correlation verification.

---

## QA Iteration History

### QA Cycle 1 — 2026-07-06
**Gate Result**: PASS (95/100)
**Issues Found**: 2 MEDIUM + 1 LOW, all fixed within the cycle
- MEDIUM (code review, medium confidence → advisory): per-model scorer means computed globally by
  fingerprint but rendered under every scenario's byModel line → cross-scenario contamination. **Fixed**:
  per-scenario computation; `scorers` nested in `--json` `scenarios[].byModel[]`; removed misleading
  top-level `scorerByModel`.
- MEDIUM (review): 4 embedded NUL bytes in `scorer-aggregate.ts` group-key template literals (2
  pre-existing from task.78 `groupKey`, 2 in new task.79 code) made the file git-binary. **Fixed**:
  NUL→space (grouping behaviour unchanged); file now valid UTF-8 text.
- LOW: extracted shared `statsFromScores()` helper (was duplicated across both aggregators).
**Fixes Applied**: commit `4dfe27c` (fix) + `f16dd2c` (QA docs). Pushed.
**Re-verification**: 130/130 evals specs pass; tsc/lint/format clean; `live-report --json` valid, `scorers`
nested per scenario+model.
**Action**: Gate PASS → exit QA loop → proceed to finalise.
**Confirmed correct by code review**: SC3 invariant (uncorrelated rows dropped from model slice, kept in
global bucket), join-key consistency, runId-undefined safe degradation.

---

## Completion

### Completion Summary

Implemented run-correlated observer-scorer scoring end to end: the pipeline `runId` is threaded into the
three scored-agent `.generate()` calls as `memory: { resource: runId, thread: runId }` (persisting as
`mastra_scorers.resourceId`), the reader (`scorer-store.ts` + new pure `aggregateScorersByModel`) performs
the two-hop `resourceId → runId → model fingerprint` join, and `live-report` surfaces per-scenario,
per-model scorer means under `byModel` (human table + nested `--json`). Notable decisions: the "silent
no-op" (§6) highest risk was retired by **source-level proof** in `@mastra/core` 1.45.0 rather than only a
spike (`#getAgentExecutionResourceId` reads `memory.resource`; no-Memory-store path warns, never throws);
`AgentMemoryOption.thread` is required so a synthetic `thread: runId` is passed (task §3 corrected). 1 QA
cycle (PASS 95/100) fixed a per-scenario scorer-scoping issue and a pre-existing NUL-byte hazard in
`scorer-aggregate.ts` (2 bytes inherited from task.78). SC1's live forced-sampling confirmation is the one
documented deferral (task §8) — a confirmation, not a de-risking, step.

**Finished:** 2026-07-06
**Final Status:** Completed
**Branch**: feature/task.79.scorer-run-correlation
**PR**: https://github.com/Gamaroff/syntact/pull/356
**QA Iterations**: 1 (PASS, 95/100)
**DoD Summary**: docs/tasks/task.79.scorer-run-correlation/task.79.dod.1.scorer-run-correlation.md
