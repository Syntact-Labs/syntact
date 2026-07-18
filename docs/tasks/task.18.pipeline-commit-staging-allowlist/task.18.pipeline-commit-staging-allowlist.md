---
id: task.18
title: "Scope Mastra-pipeline commit staging to an allowlist (stop stageChanges sweeping untracked loop artifacts into the PR)"
type: task
category: tooling
priority: Medium
status: accepted
created: 2026-06-19
updated: 2026-06-19
completed_date: 2026-06-19
pr_number: 214
assignee: unassigned
estimated_effort_hours: 3
risk_level: low
epic: null
source-plan: "task.14 follow-up — scope-hygiene finding; re-scoped to the Mastra runtime after /review-task"
---

# Task 18: Scope Mastra-pipeline commit staging to an allowlist

> Detailed implementation guide: [task.18.plan.pipeline-commit-staging-allowlist.md](task.18.plan.pipeline-commit-staging-allowlist.md)
>
> Source: surfaced while developing [task.14](../task.14.develop-pipeline-task-aware-lite-mode-detection/task.14.develop-pipeline-task-aware-lite-mode-detection.md) — unscoped `git add -A` staging would sweep files unrelated to the work item into its PR. A `/review-task` pass (2026-06-19) re-scoped this task from the Claude Code skill surface to the **Mastra runtime**, where the identical bug lives and where the fix actually belongs (see §2 and the Architectural Note).

## 1. Overview

The Mastra develop-pipeline stages commits via `stageChanges()` in
`src/mastra/pipeline/tools/commit.ts`, which runs:

```
git add -A -- '.' ':(exclude){report}'     # denylist: stage EVERYTHING except the report
```

This is a **denylist**: it stages every untracked path in the working tree except the explicitly
excluded in-progress implementation report. The pipeline runs in an **isolated per-run clone** of the
*full target repo*, so any untracked file produced during the develop/QA loop (build output, coverage,
caches, agent stray writes — anything not `.gitignore`d) is swept into the work item's commit/PR.

Replace the staging strategy with an **opt-in allowlist**: when callers pass a `scope`, stage tracked
modifications (`git add -u`) plus an explicit set of work-item paths — never bare `git add -A`. Wire the
three pipeline stages that stage commits to build that scope from state that already exists
(`storyDir` + `lastFilesModified`). Default behaviour (no `scope`) is unchanged.

**Scope**: the Mastra runtime only — `src/mastra/pipeline/tools/commit.ts` and its three call sites
(create-PR, commit, QA-fix). Shared by both the develop-task and develop-story pipelines because both
are assembled from the same factory (`create-develop-pipeline.ts`). **No change to the `.agents/skills`
markdown surface** (see Architectural Note).

**Key deliverables**:
1. An opt-in `scope?: string[]` allowlist mode in `stageChanges`: stage `git add -u` + the named paths,
   never `-A`; the report exclusion still wins inside scope.
2. The three stages (`create-pr-step`, `commit-step`, `qa-loop-body-step`) build
   `scope = [storyDir, ...lastFilesModified]` from pipeline state and pass it to `stageChanges`.
3. `commit-push-tool` accepts an optional `scope` for tool-surface parity.

**Expected outcome**: a pipeline commit/PR contains only the work item's tracked changes + in-scope new
artifacts by construction, even when the loop has left untracked files in the clone.

## 2. Motivation

### Current Problems

1. **Denylist staging sweeps unrelated untracked files.** `stageChanges` (`commit.ts:108`) does
   `git add -A -- '.' ':(exclude){report}'` — every new path except the report is staged.
2. **The runtime works on a full-repo clone.** Each run clones the entire target repo into a per-run
   isolated dir (`repo-root.ts:13` `workingDirFor(runId)`; `provision.ts:74` `git clone --single-branch`).
   So `git add -A` reaches every untracked file in the clone, not just the work item's.
3. **`:(exclude)` is a denylist — it does not scale.** It only excludes the named report. Any other new
   file (loop artifact, generated output, stray write) is included by default; enumerating every
   unrelated path is unbounded and unknowable to the pipeline.
4. **Silent scope creep.** A swept-in file yields a PR that claims to be one work item but carries
   incidental artifacts — a review/merge hazard that muddies history.

### Benefits

1. **Correct commit scope by construction** — only the work item's tracked changes + named new artifacts.
2. **Robust to loop-generated artifacts** — untracked build/coverage/stray files can sit in the clone
   safely.
3. **Symmetric fix** — the same `commit.ts` + factory back develop-story and develop-task, so both
   pipelines benefit from one change.
4. **Uses signal that already exists** — `storyDir` and `lastFilesModified` are already in state; no new
   state model is required.

## 3. Technical Background

### Current state

```
commit.ts stageChanges():   git add -A -- '.' ':(exclude){report}'           (denylist)
create-pr-step.ts:89:       stageChanges({ workingDir })
commit-step.ts:128:         stageChanges({ workingDir })  then stageReport()  (report added at commit)
qa-loop-body-step.ts:704:   stageChanges({ workingDir, reportPath })          (QA-fix commit)
```

`git add -u` stages only **modifications to already-tracked files**; it does NOT stage *new* untracked
files. Tracked modifications can never be "unrelated untracked artifacts", so `-u` is always safe — the
only thing `-A` adds beyond `-u` is untracked files, which is exactly what must be restricted to scope.

State already carries the scope signal:
- `state.storyDir` (`work-item-extension.ts:115`) — clone-rooted work-item directory.
- `state.lastFilesModified` (`pipeline-state.ts:132`) — write-log-reconciled changed/produced paths.

Neither is currently passed to `stageChanges`.

### Target state

```
commit.ts stageChanges({ scope }):   git add -u                              # tracked modifications (any path)
                                     git add -- s1 s2 … ':(exclude){report}' # new files only within scope
                                     # never `git add -A` when scope is set
create-pr-step / commit-step /       scope = [storyDir, ...lastFilesModified].filter(Boolean)
qa-loop-body-step:                   stageChanges({ workingDir, reportPath?, scope })
```

`scope` and the report exclusion coexist: stage the scope set, but the report pathspec still wins inside
scope (so a partial report living under `storyDir` stays out at create-PR; `commit-step` re-adds the
finalised report via the unchanged `stageReport` call). With no `scope`, behaviour is byte-identical to
today.

## 4. Scope

### In Scope
- ✅ Add an opt-in `scope?: string[]` allowlist staging mode to `stageChanges` (`commit.ts`).
- ✅ Build `scope` from `storyDir` + `lastFilesModified` and pass it at all three stages
  (`create-pr-step`, `commit-step`, `qa-loop-body-step`).
- ✅ Add optional `scope` to `commit-push-tool`'s input schema + pass-through (tool-surface parity).
- ✅ Tests in `commit.spec.ts` proving an out-of-scope untracked file is never staged under `scope`.

### Out of Scope
- ❌ **The `.agents/skills` markdown surface** (`commit-changes` / `create-pr` `--scope`). That is local
  dev tooling, not a runtime dependency, and its canonical source lives in the agent-skills repo — see
  the Architectural Note. If that surface needs the same fix, it belongs in the agent-skills backlog.
- ❌ Changing the default (no-`scope`) staging behaviour — `git add -A` stays the default.
- ❌ Accumulating `lastFilesModified` across iterations (noted as a follow-up in §10).
- ❌ Auto-detecting "what belongs to this work item" heuristically — scope is built from explicit state.

## 5. Architectural Note — why this is runtime-only

`.agents/skills` is **local development tooling** for building the Mastra system; the Mastra workflows
and agents must never depend on it at runtime. If skill functionality is needed at runtime, it is
**reimplemented in TypeScript** under `src/mastra/`. The runtime already does exactly this — it cites the
skill docs as `[Source: …]` specs and ports the logic (see `develop-task/SKILL.md` "Execution Surfaces").

Consequences for this task:
- The staging bug that matters for the **product** is the runtime one (`commit.ts`), and that is what
  this task fixes.
- The markdown `commit-changes`/`create-pr` `--scope` change is intentionally **dropped** from syntact's
  scope. (Those files are vendored from the agent-skills repo; editing them here is clobbered on the next
  re-vendor, `.claude/skills` is a symlink → `.agents/skills`, and `npm run bundle` does not exist in
  syntact.)

## 6. Breaking Changes

**None.** The allowlist is opt-in via `scope`. With no `scope` the staged set is byte-identical to today;
the difference only shows when callers pass a scope and untracked out-of-scope files are present —
exactly the bug being fixed.

## 7. Implementation Plan

> Detailed implementation guide: [task.18.plan.pipeline-commit-staging-allowlist.md](task.18.plan.pipeline-commit-staging-allowlist.md)

### Phase 1 — `scope` allowlist mode in `stageChanges` (Risk: Low)
**File:** `src/mastra/pipeline/tools/commit.ts`
- [x] Add `scope?: string[]` to the `stageChanges` args.
- [x] When `scope?.length`: `git add -u` then `git add -- <scope…> ':(exclude)<report>'`; never `-A`.
- [x] When `scope` is absent/empty: keep the existing `git add -A -- '.' ':(exclude)<report>'` exactly.

### Phase 2 — wire the three staging call sites (Risk: Low)
**Files:** `create-pr-step.ts` (`:89`), `commit-step.ts` (`:128`), `qa-loop-body-step.ts` (`:704`)
- [x] In each, read `storyDir` (`work-item-extension.ts:115`) and `lastFilesModified`
  (`pipeline-state.ts:132`) from state; build `scope = [storyDir, ...lastFilesModified].filter(Boolean)`.
- [x] Pass `scope` to `stageChanges` (preserve the existing `reportPath` and the `commit-step`
  `stageReport` sequence).
- [x] When `scope` resolves empty (state not populated), fall back to the current behaviour (passing
  `scope: []` → `stageChanges` runs the `git add -A` denylist).

### Phase 3 — tool-surface parity + observability guard (Risk: Low)
**Files:** `commit-push-tool.ts` (`:11-30`, `:48`), call sites
- [x] Add optional `stageScope: z.array(z.string()).optional()` to `commitPushTool`'s input schema;
  forward as `stageChanges({ workingDir, reportPath, scope: stageScope })`. **Do not name it `scope`** —
  `commit-push-tool.ts:15` already declares `scope: z.string().optional()` for the Conventional Commit
  *message* scope (passed to `buildCommitMessage`). The staging-allowlist input must be a distinct field
  (`stageScope`); the `stageChanges` parameter itself stays `scope` (no collision there).
- [x] After staging, log untracked-and-unstaged `??` paths (`git status --porcelain`) that fall outside
  scope as an **observability line** (not an auto-commit), so nothing is silently dropped. Implemented as
  the pure-read `reportOutOfScopeUntracked()` helper in `commit.ts`, called by the three stages + the tool
  when `scope`/`stageScope` is non-empty.

### Phase 4 — tests (Risk: Low)
**File:** `src/mastra/pipeline/tools/commit.spec.ts`
- [x] Mirror the existing `fakeRunner` + `initRepoWithOrigin()` style (see §9). Added 7 cases: default-mode
  argv unchanged; scope-mode argv sequence (`add -u` then `add -- <scope> :(exclude)…`) + never `-A`;
  empty-scope fallback; custom reportPath exclusion in scope; full integration (tracked-mod-outside +
  in-scope-new staged, out-of-scope-untracked + in-scope-report excluded); 2 observability-guard cases.

## 8. Files Summary

### Modified (syntact runtime — `src/mastra/`)
1. ✅ `src/mastra/pipeline/tools/commit.ts` — `scope` allowlist mode in `stageChanges`.
2. ✅ `src/mastra/pipeline/tools/commit-push-tool.ts` — optional `stageScope` input + pass-through to
   `stageChanges({ scope: stageScope })` (distinct from the existing commit-message `scope` field).
3. ✅ `src/mastra/pipeline/steps/create-pr-step.ts` — build + pass `scope` (`:89`).
4. ✅ `src/mastra/pipeline/steps/commit-step.ts` — build + pass `scope` (`:128`).
5. ✅ `src/mastra/pipeline/loops/qa-loop-body-step.ts` — build + pass `scope` (`:704`).
6. ✅ `src/mastra/pipeline/tools/commit.spec.ts` — allowlist + regression tests.

### Reference only (no change)
- `repo-root.ts`, `workspace/provision.ts` — the per-run clone model (context for why the bug bites).
- `state/work-item-extension.ts`, `state/pipeline-state.ts` — the `storyDir` / `lastFilesModified` fields
  consumed for scope.

## 9. Testing Strategy

Mirror the existing `commit.spec.ts` style: `node:test` under `--experimental-strip-types`, injected
`GitRunner` (`fakeRunner` record-and-reply) for argv assertions **and** real temp-repo integration via
`initRepoWithOrigin()`. Keep `commit.ts` relative-import-free / no `@mastra/core` (type-stripping safe).

**New cases**:
- allowlist mode: an untracked file **outside** scope is NOT staged (core regression).
- allowlist mode: a tracked modification **outside** `storyDir` IS staged (via `git add -u`).
- allowlist mode: a new file **inside** `storyDir` IS staged.
- allowlist mode: an in-progress report inside `storyDir` is still excluded (precedence).
- argv-sequence assertion via `fakeRunner.calls` (`add -u` then `add -- <scope> :(exclude)…`).

**Regression**:
- default mode (no `scope`): exact argv unchanged — `git add -A -- '.' ':(exclude)…'`. All existing
  `commit.spec.ts` cases (AC1/AC6/round-trip) keep passing untouched.

## 10. Success Criteria

### Functional
- [x] `stageChanges({ scope })` stages `git add -u` + the named paths and never `git add -A`
  (asserted by the argv-sequence test + the `!calls.some(c => c.includes('-A'))` guard).
- [x] In a clone with an untracked out-of-scope file, a pipeline-mode commit excludes it
  (integration test: `coverage-junk.txt` is NOT in `git diff --cached --name-only`).
- [x] All three stages (create-PR, commit, QA-fix) build scope from `storyDir` + `lastFilesModified`.
- [x] `commit-step`'s finalised-report staging (`stageReport`) is unchanged.

### Code Quality
- [x] `scope` and the report exclusion coexist with documented precedence (exclude wins inside scope) —
  proven by the in-scope-report-excluded integration assertion + the custom-reportPath argv test.
- [x] Default (no-`scope`) `stageChanges` behaviour byte-identical to today (default-mode argv test +
  all pre-existing AC1/AC6/round-trip cases pass unchanged).
- [x] `commit.ts` stays type-stripping-safe (no `@mastra/core`, GitRunner injection intact) — full suite
  runs under `node --experimental-strip-types`.

### Migration / Regression
- [x] Existing `commit.spec.ts` suite passes unchanged (913/913 full-suite pass).
- [x] Retire the `develop-task-sibling-untracked-pr-scope` memory's manual hold-aside as the primary
  mitigation for runtime runs (kept as a note for the skill surface).

## 11. Risk Assessment

### Low Risk Areas

**1. `lastFilesModified` reflects only the latest iteration**
- **Risk**: a new file created *outside* `storyDir` in an earlier iteration is missed by `scope`.
- **Probability**: Low. **Impact**: Medium (incomplete PR).
- **Mitigation**: `git add -u` still captures all tracked-modified files across iterations; the Phase 3
  observability line surfaces any untracked out-of-scope path so it cannot be silently dropped.
  Follow-up option: accumulate `lastFilesModified` across iterations (out of scope here).

**2. Empty/unpopulated scope state**
- **Risk**: `storyDir`/`lastFilesModified` unset → `scope` empty.
- **Probability**: Low. **Impact**: Low.
- **Mitigation**: fall back to the current no-`scope` behaviour; no regression vs today.

## 12. Rollback Plan

- **Immediate (< 1h)**: stop passing `scope` from the three call sites — `stageChanges` falls back to the
  `git add -A` denylist (prior behaviour). The `scope` param can stay (inert without callers).
- **Partial**: ship Phase 1 (`scope` mechanism + tests) without Phase 2 wiring; runtime keeps using the
  denylist until the stages are switched.
- **Triggers**: a pipeline PR is found missing an in-scope file, or default `stageChanges` behaviour
  changes.

## Progress Tracking
- [x] Phase 1 — `scope` allowlist mode in `stageChanges`
- [x] Phase 2 — wire the three staging call sites
- [x] Phase 3 — tool-surface parity + observability guard
- [x] Phase 4 — tests

## Implementation Record

**Implemented**: 2026-06-19 (via `/develop-task` pipeline, run 1)
**Status**: Ready for Review

### Implementation Summary
Added an opt-in `scope?: string[]` allowlist mode to `stageChanges` and wired it through the three
pipeline staging call sites plus the `commitPushTool` surface. A pipeline commit/PR now contains only the
work item's tracked changes + in-scope new artifacts by construction; untracked loop artifacts elsewhere
in the per-run full-repo clone are left alone. Default (no-`scope`) behaviour is byte-identical to before.

### Implementation Approach
- **Phase 1 (`commit.ts`)** — `stageChanges` gains `scope?: string[]`. When non-empty: `git add -u`
  (tracked modifications anywhere — always safe) then `git add -- <scope…> :(exclude)<report>` (new files
  only within scope, report still excluded). When absent/empty: the prior `git add -A -- '.' :(exclude)…`
  verbatim. Added `reportOutOfScopeUntracked()` — a pure-read observability helper (no mutation) that
  parses `git status --porcelain` for `??` paths outside scope, logs a single warning line, and returns
  them. A path is "in scope" when it equals a scope entry or sits beneath it (`<entry>/…`).
- **Phase 2 (3 stages)** — `create-pr-step.ts` (:89), `commit-step.ts` (:128), `qa-loop-body-step.ts`
  (:704) each build `scope = [state.storyDir, ...(state.lastFilesModified ?? [])].filter(Boolean)` and
  pass it to `stageChanges`, then call `reportOutOfScopeUntracked` when scope is non-empty.
  `commit-step`'s `stageReport` (FR11) and `create-pr`'s no-stageReport (FR8) are preserved.
- **Phase 3 (`commit-push-tool.ts`)** — added `stageScope: z.array(z.string()).optional()` (named to
  avoid colliding with the existing commit-message `scope: z.string()`), forwarded as
  `stageChanges({ scope: stageScope })` + the observability call.
- **Phase 4 (`commit.spec.ts`)** — 7 new tests (argv-sequence + integration + observability); all
  existing cases untouched.

### Testing Results
- `commit.spec.ts`: 24/24 pass (7 new). Full suite: **913/913 pass, 0 fail**.
- `tsc --noEmit`: clean (exit 0). `biome lint src/mastra/pipeline/`: clean (exit 0).

### Files Modified
- `src/mastra/pipeline/tools/commit.ts` — `scope` mode + `reportOutOfScopeUntracked` helper.
- `src/mastra/pipeline/tools/commit-push-tool.ts` — `stageScope` input + pass-through + observability.
- `src/mastra/pipeline/steps/create-pr-step.ts` — build + pass `scope` (:89).
- `src/mastra/pipeline/steps/commit-step.ts` — build + pass `scope` (:128); `stageReport` unchanged.
- `src/mastra/pipeline/loops/qa-loop-body-step.ts` — build + pass `scope` (:704).
- `src/mastra/pipeline/tools/commit.spec.ts` — allowlist + observability tests.

### Deferred Work
- Accumulating `lastFilesModified` across iterations (explicitly out of scope per §4/§10; `git add -u`
  + the observability line mitigate the latest-iteration-only limitation).
- The `.agents/skills` markdown `commit-changes`/`create-pr` `--scope` change remains out of scope
  (agent-skills repo's concern — see §5 Architectural Note).

## Definition of Done - PASSED ✅

**Status:** ACCEPTED

All Definition of Done criteria have been verified:

✅ **Success Criteria:** 9/9 covered by tests (traceability matrix: 0 gaps)
✅ **Tests:** 913/913 full suite pass; 24/24 commit.spec.ts (7 new cases); `tsc --noEmit` + `biome lint` clean
✅ **PR:** #214 open against develop
✅ **Documentation:** task doc, plan, review report, Implementation Record complete
✅ **Security Review:** PASS — no secrets, `scrub()` guard intact, no new attack surface
✅ **QA Gate:** PASS (100/100) — `task.18.gate.1.pipeline-commit-staging-allowlist.yml`
⚠️ **Compliance:** N/A — internal pipeline tooling

**Detailed Verification Log:** See [task.18.dod.1.pipeline-commit-staging-allowlist.md](./task.18.dod.1.pipeline-commit-staging-allowlist.md).

**Task marked as ACCEPTED on:** 2026-06-19

## QA Testing Results

**QA Status**: PASS
**QA Engineer**: QA Engineer
**Testing Date**: 2026-06-19
**Quality Score**: 100/100
**Gate Decision**: PASS

### QA Report
- **Full Report**: [task.18.qa.1.pipeline-commit-staging-allowlist.md](./task.18.qa.1.pipeline-commit-staging-allowlist.md)
- **Gate File**: [task.18.gate.1.pipeline-commit-staging-allowlist.yml](./task.18.gate.1.pipeline-commit-staging-allowlist.yml)

### Test Coverage Summary
- **Tests Executed**: 24 (commit.spec.ts) / 913 (full suite)
- **Phases Verified**: 4/4
- **Critical Issues**: 0
- **NFR Status**: Security: PASS, Performance: PASS, Reliability: PASS, Maintainability: PASS

### Key Findings
No issues identified. 9/9 success criteria covered by tests; default (no-scope) staging byte-identical to before; no breaking changes.

## QA Artifacts (created by QA)

- QA report: `task.18.qa.1.pipeline-commit-staging-allowlist.md`
- Bug reports (if any): none
- Quality gate: `task.18.gate.1.pipeline-commit-staging-allowlist.yml`

## Next Steps
1. `/develop-task docs/tasks/task.18.pipeline-commit-staging-allowlist/task.18.pipeline-commit-staging-allowlist.md`

## Change Log
| Date | Change |
| --- | --- |
| 2026-06-19 | Task filed from the task.14 develop run — unscoped `git add -A` staging would sweep untracked files into the work item's PR. |
| 2026-06-19 | **Re-scoped via `/review-task`**: redirected from the `.agents/skills` markdown surface (dev tooling, agent-skills repo's concern) to the **Mastra runtime** `stageChanges` (`commit.ts`) + its three call sites — the bug lives in the product and the fix belongs in TypeScript. Markdown-skill `--scope` change dropped from syntact scope. Effort 5h → 3h. |
| 2026-06-19 | **`/review-task` (report `task.18.review.1`)**: all `file:line` anchors verified against the live codebase (0 hallucinations); architecture-aligned. Fixed `commit-push-tool` `scope` field-name collision → renamed staging input to `stageScope` (existing `scope` is the commit-message scope). Status `Planned → Ready for Development`. Readiness 9/10, READY TO IMPLEMENT. |
| 2026-06-19 | **Implemented (Phases 1–4) via `/develop-task`**: `scope` allowlist mode + `reportOutOfScopeUntracked` observability helper in `commit.ts`; wired the 3 staging stages + `commitPushTool` (`stageScope` input). 7 new tests; full suite 913/913 pass, typecheck + lint clean. Status `In Progress → Ready for Review`. |
