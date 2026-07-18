---
id: task.84
title: "Harden qa-fix commit staging so a stale reported file path can't crash the develop-task pipeline with a git-add pathspec error"
type: task
description: "Make stageChanges() tolerant of a missing/removed path in the agent-reported scope: the new-files git add currently passes the raw effectiveScope list straight to `git add`, which fatals with 'pathspec did not match any files' and halts the whole QA loop before finalise when the develop agent created-then-renamed/deleted a file it still reports in lastFilesModified."
tags: [pipeline, qa-loop, commit, staging, git, acceptance-reliability, develop-task, dogfood]
category: bugfix
status: accepted
priority: High
created: 2026-07-07
updated: 2026-07-07
completed_date: 2026-07-07
estimated_effort_hours: 4
github_issue: 361
---

# Task 84 — Harden qa-fix commit staging against stale-path git-add crashes

**Status:** Accepted
**Review**: ✅ All actioned review recommendations from `task.84.review.1.qa-fix-staging-pathspec-crash.md` implemented 2026-07-07 (readiness 9.5/10, READY TO IMPLEMENT). Re-validated by develop-task Step 2 (2026-07-07) — findings still hold; promoted Planned → In Progress.
**Tracker:** [Gamaroff/syntact#361](https://github.com/Gamaroff/syntact/issues/361)

> Detailed implementation guide: [task.84.plan.qa-fix-staging-pathspec-crash.md](task.84.plan.qa-fix-staging-pathspec-crash.md)

## 1. Overview

**One-sentence description:** The QA-loop qa-fix commit stages new in-scope files with a `git add --
<effectiveScope>` that passes the *agent-reported* file list verbatim; when that list names a path no
longer present in the worktree (created-then-renamed/deleted), `git add` fatals with `pathspec …
did not match any files`, which throws out of the `qa-loop-body` step and halts the entire develop-task
pipeline **before finalise**.

**Scope:** make the new-files staging in `stageChanges()` (`src/mastra/pipeline/tools/commit.ts`)
tolerant of a scope entry that does not exist on disk — skip it instead of crashing — so a stale
`lastFilesModified` entry can never abort an otherwise-healthy QA cycle.

**Key deliverables:**
1. `stageChanges()` no longer throws when an `effectiveScope` entry names a missing/removed path; it
   stages the files that *do* exist and drops the phantom, logging the drop.
2. A unit spec reproducing the crash (scope contains a non-existent path) and asserting the graceful path.
3. No change to the task.42 leak/over-scope guarantees (`assertStagedWithinScope`) or the default denylist.

**Expected outcome:** the develop-task pipeline reaches finalise (and its acceptance judge) regardless of
whether the develop/qa-fix agent's self-reported change set is perfectly consistent with the worktree —
removing the pre-finalise structural halt that the task.83 live batch exposed under Gemini (2 of 4 runs).

## 2. Motivation

### Current problems

- **A self-reported-file inconsistency crashes the whole pipeline.** In the 2026-07-07 task.83 live
  dogfood validation batch (framework `91d0098`), **2 of 4 Google/Gemini** `dogfood-task1` runs halted at
  `qa-loop-body` with:
  `Command failed: git add -- docs/tasks/task.1.eslint-prettier-config package.json .eslintrc.cjs
  .prettierrc .prettierignore eslint.config.js :(exclude)…/task.1.implementation.1.md` →
  `fatal: pathspec '.eslintrc.cjs' did not match any files`. The run terminated with `qaCycleCount:0`,
  `tokenUsage:null`, `terminalReason:halt` — **before** the finalise acceptance judge ran.
- **It wastes a full run.** ~570k tokens were already spent in develop before the crash; the halt
  discards the entire run's work and leaves a dangling dogfood PR for the next reset to clean up.
- **It is model-correlated but not model-caused.** Gemini varies the eslint artifact set more than
  DeepSeek — it creates a legacy `.eslintrc.cjs` then replaces it with a flat `eslint.config.js`, but
  `lastFilesModified` still carries the now-deleted `.eslintrc.cjs`. Any agent (any model) that renames or
  deletes a file it earlier reported can trip this. DeepSeek simply happened not to in this batch.
- **It is orthogonal to task.83.** task.83 fixed the QA-loop *format-ordering* acceptance bug and is
  confirmed working (5/5 finalise-reaching runs accepted, both families). This is a **separate, latent
  bug** in `stageChanges` (task.18/task.42 lineage) that task.83's fix simply let runs reach.

### Benefits

- Eliminates a deterministic-under-Gemini pre-finalise pipeline crash → lifts live acceptance from 5/6
  toward 6/6 by removing the structural halt (not an acceptance-judgment failure).
- Makes staging robust to the reality that an LLM agent's self-reported `filesModified` is advisory, not a
  guaranteed-consistent manifest of the final worktree.
- Tiny, surgical, well-contained change with an existing spec suite (`commit.spec.ts`) to extend.

## 3. Technical Background

### Current staging path

`stageChanges()` (`src/mastra/pipeline/tools/commit.ts:251`) runs when a non-empty `scope` is supplied
(the qa-fix commit passes `scope = [workItemDir, ...lastFilesModified]`, `qa-loop-body-step.ts:1539`):

1. **Tracked mods (safe):** `git diff --name-only` → filter to scope → `git add -- <inScopeTrackedMods>`
   (line 284). This list is derived from git, so every path provably exists/tracked — never a pathspec error.
2. **New files (crash site):** `git add -- <effectiveScope> :(exclude)<report>` (line 287), where
   `effectiveScope = [...normScope, ...lockfileCompanions]` comes straight from the agent-reported scope.
   `git add` **fatals** on any positive pathspec that matches nothing in the worktree. A scope entry for a
   file the agent created-then-deleted/renamed matches nothing → fatal → the exception propagates out of
   the workflow step → pipeline halt.
3. `assertStagedWithinScope(...)` (line 291) — the task.42 bidirectional leak/drop guard — never runs
   because step 2 already threw.

### Root cause

The line-287 `git add` is the *only* place a raw, unvalidated, agent-authored path list is handed to a
git command that treats an unmatched pathspec as fatal. Deletions are already covered by step 1 (a deleted
tracked file shows in `git diff --name-only` and stages its deletion), so step 2's job is strictly to pick
up **new/untracked** in-scope files — all of which, by definition, exist on disk. A phantom entry
therefore has no legitimate work to do; the only correct behaviour is to skip it.

### Target

Stage the new/untracked in-scope files without ever passing a non-existent pathspec to `git add` — either
by (a) filtering `effectiveScope` to entries that exist on disk before the add, or (b) enumerating the
real untracked-in-scope set with `git ls-files -o --exclude-standard` (which returns nothing for an
unmatched pathspec rather than erroring) and adding that. Behaviour for a consistent scope is byte-identical.

### Decision flow

```mermaid
%%{init: {"flowchart": {"htmlLabels": false}}}%%
flowchart TD
  A[qa-fix commit: stageChanges scope non-empty] --> B[git add tracked mods from git diff --name-only]
  B --> C[stage new files in scope]
  C --> D{scope entry exists in worktree?}
  D -- "current: passed raw to git add" --> E[missing path -> git add FATAL pathspec]
  E --> F[exception escapes step -> pipeline HALT before finalise]
  D -- "target: filter/enumerate to real paths" --> G[git add only existing untracked-in-scope files]
  G --> H[assertStagedWithinScope guard runs]
  H --> I[commit + push -> run reaches finalise judge]
```

## 4. Scope

**In scope:**
- ✅ `stageChanges()` new-files staging (`commit.ts:287`) — make it missing-path tolerant.
- ✅ Log a loud-but-advisory line when a reported scope path is dropped (visibility, not silence).
- ✅ Unit coverage in `commit.spec.ts` for the missing-path scenario + a regression that a consistent
  scope stages identically.

**Out of scope:**
- ❌ Changing the default denylist branch (`git add -A -- . :(exclude)<report>`) — it never enumerates a
  reported list, so it can't hit this.
- ❌ `stageFormatHeal()` — it uses a top-level `.` positive pathspec (no per-file list), immune to this.
- ❌ Making the develop/qa-fix agent report a perfectly consistent `filesModified` — staging must be
  robust regardless; tightening the agent is a separate, non-blocking improvement.
- ❌ The task.42 over-scope leak guard semantics — unchanged.

## 5. Breaking Changes

**None — internal pipeline helper, behaviour-preserving on the happy path.** For a scope whose every entry
exists, the staged set and resulting commit are byte-identical to today. The only behavioural change is
that a previously-fatal missing pathspec now degrades to a skipped entry + advisory log.

## 6. Implementation Plan

> Detailed implementation guide: [task.84.plan.qa-fix-staging-pathspec-crash.md](task.84.plan.qa-fix-staging-pathspec-crash.md)

### Phase 1 — Make new-files staging missing-path tolerant (Risk: Low)

**Files:** `src/mastra/pipeline/tools/commit.ts`

- [x] Before the line-287 `git add`, resolve `effectiveScope` to only entries that exist in the worktree
      (filesystem check against `path.join(workingDir, entry)`, or enumerate via
      `git ls-files -o --exclude-standard -- <effectiveScope> :(exclude)<report>`). ✅ Enumerate via
      `git ls-files -o --exclude-standard` (primary strategy — git-native, injectable via `runGit`).
- [x] Stage the resolved set; if it is empty, skip the add (no positive pathspec → no error).
- [x] Emit an advisory `log(...)` naming any dropped scope path (reuses the injected `log`) — via an
      `existsSync(path.join(workingDir, entry))` filter over `effectiveScope`.
- [x] Keep `assertStagedWithinScope({ scope: effectiveScope, … })` unchanged — it runs on the full scope.

### Phase 2 — Tests (Risk: Low)

**Files:** `src/mastra/pipeline/tools/commit.spec.ts`

- [x] New case: `scope` includes a non-existent path → `stageChanges` resolves without throwing, stages the
      existing files, and the dropped path is logged. ✅ Real-repo repro (`.eslintrc.cjs` phantom).
- [x] Regression: `scope` all-existing → staged set unchanged vs the current behaviour (no phantom filter
      side effects; report still excluded; tracked-mods add still fires). ✅ Argv-sequence regression
      (enumerate-then-add) + staged-set equivalence proven by the pre-existing integration test (unchanged).
- [x] Edge: mixed tracked-deletion (agent deleted a tracked file it reported) still stages the deletion via
      the step-1 tracked-mods path, and the step-2 filter drops the now-absent worktree path without error. ✅

### Phase 3 — Docs + verification (Risk: Low)

**Files:** task doc, `docs/tasks/task-registry.md`

- [x] `tsc --noEmit`, `npm test` (incl. new `commit.spec.ts` cases), biome lint/format on changed files. ✅
      tsc clean; commit.spec 51/51 pass; biome check clean on both files.
- [x] Implementation record in this task doc; registry row reconciled with frontmatter status. ✅
- [ ] (Optional, non-blocking) a follow-up live `dogfood:cycle --kind task` under Gemini to confirm the
      halt no longer reproduces — **deferred** like task.83's live line; the unit repro is authoritative.

## 7. Files Summary

**Core implementation:**
1. ✅ `src/mastra/pipeline/tools/commit.ts` — missing-path-tolerant new-files staging in `stageChanges()`.

**Tests:**
2. ✅ `src/mastra/pipeline/tools/commit.spec.ts` — missing-path repro + consistent-scope regression + deletion edge.

**Documentation:**
3. ✅ `docs/tasks/task.84.qa-fix-staging-pathspec-crash/task.84.qa-fix-staging-pathspec-crash.md` (this doc)
4. ✅ `docs/tasks/task.84.qa-fix-staging-pathspec-crash/task.84.plan.qa-fix-staging-pathspec-crash.md` (plan)
5. ✅ `docs/tasks/task-registry.md` — new task.84 row.

## 8. Testing Strategy

**Unit tests** (`commit.spec.ts`, runs under `npm test`): `stageChanges()` is a pure-ish git-runner
function that already accepts an injectable `runGit` and `log`, so the crash reproduces deterministically
without a live model or clone. Cover: (a) scope with a phantom path → no throw, existing files staged,
drop logged; (b) all-existing scope → identical **staged set** (regression); (c) reported tracked-deletion →
deletion staged via tracked-mods, phantom worktree path skipped.

> **Assertion note (fix-strategy dependent).** The primary `git ls-files -o` strategy *replaces* the
> line-287 `git add -- …effectiveScope` command with an enumerate-then-add sequence, so the new-files
> `runGit` argv is **not** byte-identical to today. The regression (case b) must therefore assert
> **staged-set equivalence** (`git diff --cached --name-only`) plus the **tracked-mods add argv unchanged**
> and the **new enumerate-then-add sequence** for new files — NOT literal identity of the old
> `git add -- …effectiveScope` call. Only the tracked-mods add (step 1) and the `:(exclude)<report>`
> precedence stay byte-identical. (If literal argv identity on a consistent scope is required instead,
> adopt the `existsSync`-filter fallback as primary — it keeps the single
> `git add -- <presentScope> :(exclude)<report>` shape.)

**Integration:** none required — the failure is fully reproducible at the unit boundary with an injected
`runGit`. The existing `qa-loop-body-step.harness.ts` exercises the surrounding step and stays green.

**Live (optional, deferred):** one Gemini `dogfood:cycle --kind task` to confirm the halt is gone; not a
gate for this task (the deterministic repro is authoritative), mirroring task.83's live-line treatment.

## 9. Success Criteria

**Functional:**
- [x] `stageChanges()` with a scope containing a non-existent path stages the existing in-scope files and
      does **not** throw (no `pathspec did not match any files`). ✅ real-repo phantom test.
- [x] A dropped/phantom scope path is logged (advisory), not silently swallowed. ✅ `[stageChanges] dropped …`.
- [x] The develop-task pipeline no longer halts at `qa-loop-body` on a stale reported path (proven at the
      unit boundary; the crashing `git add` can't be reached with a phantom pathspec). ✅ crash site removed.

**Performance / reliability:**
- [x] No added git round-trips on the happy path beyond at most one enumeration/stat pass; no token cost.
      ✅ one `git ls-files -o` replaces the old `git add`; the drop-log stats are cheap `existsSync` calls.
- [x] The task.42 leak guard (`assertStagedWithinScope`) still runs and still fails closed on over-scope.
      ✅ unchanged; guard-throws test still green.

**Code quality:**
- [x] `tsc --noEmit` clean; biome lint/format clean on changed files. ✅
- [x] `npm test` green including the new `commit.spec.ts` cases; existing commit specs unchanged in intent.
      ✅ commit.spec 51/51 (3 new + 4 updated positional-argv assertions for the inserted `ls-files` call).

**Migration / docs:**
- [x] Registry row for task.84 reconciles with frontmatter status. ✅ 🔄 In Progress.
- [x] Behaviour-preserving on a consistent scope (no migration needed; no consumer changes). ✅

## 10. Risk Assessment

**MEDIUM — Dropping a phantom path could mask a genuinely-missing deliverable.**
- Risk: if an agent reports a real new file that legitimately should exist but doesn't (a develop bug),
  filtering it away hides that the deliverable never landed. Probability: Low. Impact: Medium.
- Mitigation: log every dropped path loudly (advisory), and keep `assertStagedWithinScope`'s *under-scope*
  drop warning — a real missing deliverable still surfaces in the report, just without crashing the run.

**LOW — Behaviour drift vs the current `git add -- <scope>` (which also re-adds tracked in-scope files).**
- Risk: switching to an existence-filtered/enumerated add changes exactly which paths the second `git add`
  touches. Probability: Low. Impact: Low (tracked mods are already staged by step 1; step 2 only needs new
  files). Mitigation: the regression spec asserts the staged set is identical for a consistent scope.

**LOW — `git ls-files -o` / fs-stat portability.**
- Risk: enumeration semantics differ across git versions or on case-insensitive filesystems. Probability:
  Low. Impact: Low. Mitigation: prefer a plain `fs.existsSync(join(workingDir, entry))` filter (no new git
  behaviour) if the ls-files route shows any edge; both are covered by the specs.

## 11. Rollback Plan

**Immediate rollback (< 1 hour):**
- Trigger: the change alters the staged set for a normal (consistent-scope) qa-fix commit, or trips the
  task.42 leak guard on a previously-clean run.
- Steps: revert the single-file `commit.ts` change (and its spec additions). `stageChanges` reverts to the
  prior raw-list `git add`; all other call sites are untouched, so the revert is isolated.
- Validation: `npm test` (commit specs) + one develop-task full-spine harness run green.

**Partial rollback:**
- If the `git ls-files -o` enumeration route proves flaky, keep the fix but switch the resolution strategy
  to the `fs.existsSync` filter (same public behaviour, no git-version surface).

**Forward fix:**
- If a real dropped-deliverable case appears, escalate the `assertStagedWithinScope` under-scope drop from
  a warning to a recorded QA finding (route to qa-fix) rather than re-introducing the fatal add.

## Progress Tracking

- [x] Phase 1 — Missing-path-tolerant new-files staging
- [x] Phase 2 — Tests (repro + regression + deletion edge)
- [x] Phase 3 — Docs + verification

## Implementation Record

**Implemented:** 2026-07-07 (develop-task pipeline, run 1)
**Status:** Ready for Review

### Summary

`stageChanges()` (`src/mastra/pipeline/tools/commit.ts`) new-files staging is now missing-path tolerant.
The crash site (`git add -- ...effectiveScope :(exclude)<report>`, old line 287) is replaced by a
git-native enumerate-then-add: `git ls-files -o --exclude-standard -- ...effectiveScope :(exclude)<report>`
→ `git add -- <newFiles>`. `git ls-files -o` returns nothing (never errors) for an unmatched pathspec, so
a stale `lastFilesModified` entry the agent created-then-renamed/deleted can no longer fatal the qa-fix
commit and halt the pipeline before finalise. An advisory `log(...)` (driven by an
`existsSync(path.join(workingDir, entry))` filter over `effectiveScope`) surfaces any reported path absent
from the worktree, so a genuinely-missing deliverable is never silently swallowed. `assertStagedWithinScope`
(task.42 leak guard) is unchanged and still runs on the full `effectiveScope`.

### Approach & key decisions

- **Primary strategy = `git ls-files -o` (not `existsSync`-filter).** Chosen because it stays within the
  module's injectable-`runGit` boundary — the whole spec suite mocks git via `fakeRunner`, so the fix is
  unit-testable without escaping to real `fs`. (`existsSync` as the *staging* filter would be un-mockable in
  the `/x` fake-path tests.) `existsSync` is used only for the advisory drop-log, exercised by real-repo tests.
- **Test churn (expected):** inserting the `ls-files` call shifts the positional `calls[N]` argv assertions
  in the existing scope-mode tests; updated 4 (task.42 core, lockfile-companion, targeted-vendored,
  custom-reportPath) to mock `'ls-files -o'` and assert the new `diff → add-tracked → ls-files → add-new →
  guard` order. Staged-set equivalence on a consistent scope is preserved (proven by the unchanged real-repo
  integration test) — only the new-files *command shape* changed, per the task §8 assertion note.
- **Imports:** added only `import { existsSync } from 'node:fs'`; reused the existing `import path from
  'node:path'` (`path.join`). No `@mastra/core` import — module stays strip-types-safe (`npm test`).

### Files changed

- `src/mastra/pipeline/tools/commit.ts` — missing-path-tolerant new-files staging in `stageChanges()` + `existsSync` import.
- `src/mastra/pipeline/tools/commit.spec.ts` — 3 new task.84 cases (phantom→no-throw, enumerate-then-add
  regression, tracked-deletion edge) + 4 updated scope-mode positional assertions + `rmSync` import.

### Verification

- `tsc --noEmit` — clean.
- `commit.spec.ts` — 51/51 pass (Node strip-types runner).
- `biome check` — clean on both changed files.
- Full `npm test` — 1538/1538 pass (QA-verified).

## QA Testing Results

**QA Status**: PASS (re-review cycle 2)
**QA Engineer**: QA Engineer
**Testing Date**: 2026-07-07
**Quality Score**: 95/100
**Gate Decision**: PASS

### QA Report
- **Full Report**: [task.84.qa.1.qa-fix-staging-pathspec-crash.md](./task.84.qa.1.qa-fix-staging-pathspec-crash.md)
- **Gate File**: [task.84.gate.1.qa-fix-staging-pathspec-crash.yml](./task.84.gate.1.qa-fix-staging-pathspec-crash.yml)

### Key Findings (resolved at re-review cycle 2)
- **CR-1 (medium) — FIXED** (commit `fdc20fb`): drop-log now derives its set from git staged state, so a staged tracked-deletion is no longer false-flagged as "dropped … absent from the worktree".
- **CR-2 (low) — DESCOPED**: pre-existing, repo-wide C-quoting limitation of the scoped-staging path (the task.42 guard's own name-only read C-quotes too) → separate future NUL-safety task, not task.84 scope.
- Core fix correct; all 9 success criteria met; full suite 1538/1538; NFRs all PASS. **Gate: PASS (95/100).**

## Definition of Done - PASSED ✅

**Status:** ACCEPTED (2026-07-07)

**QA Gate:** ✅ PASS (95/100, 2 QA cycles) — `task.84.qa.1.*.md` / `task.84.gate.1.*.yml`

All Definition of Done criteria verified (4 parallel DoD checks):

- ✅ **Success Criteria:** 9/9 met with code + test evidence.
- ✅ **PR & Tests:** PR #363 (base develop); `commit.spec.ts` 51/51; full `npm test` 1538/1538; `tsc` + `biome` clean.
- ✅ **Security:** PASS — security-neutral; `git add`/`ls-files` via `execFile` with `--`; staged paths from git's own enumeration (strictly safer than the prior raw list); no secrets/network/auth/crypto changes.
- ⚠️ **Compliance:** NOT_APPLICABLE — internal git-staging helper (no PII/UI/payments/APIs).
- ✅ **Documentation:** complete (Implementation Record, inline comments, registry); CHANGELOG NOT_APPLICABLE (internal, behaviour-preserving).

**Detailed Verification Log:** see `task.84.dod.1.qa-fix-staging-pathspec-crash.md`.

**Task marked as ACCEPTED on:** 2026-07-07.
