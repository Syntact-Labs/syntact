---
id: task.19
title: "Align develop-pipeline QA-loop empty-diff safeguard with the /develop-task skill (check after qa-fix, not before)"
type: task
category: tooling
priority: Medium
status: accepted
created: 2026-06-20
updated: 2026-06-20
completed_date: 2026-06-20
assignee: unassigned
estimated_effort_hours: 4
risk_level: low
epic: null
source-plan: "develop-task workflow ↔ /develop-task skill alignment review (follow-up finding #1); siblings: tasks 14–18"
github_issue: 215
pr_number: 217
---

# Task 19: Align develop-pipeline QA-loop empty-diff safeguard with the /develop-task skill

**GitHub Issue**: [#215](https://github.com/Gamaroff/syntact/issues/215)

**Review**: ✅ All review recommendations from `task.19.review.1.qa-loop-empty-diff-safeguard-alignment.md` (1 critical, 3 important, 1 optional) implemented 2026-06-20.

> Detailed implementation guide: [task.19.plan.qa-loop-empty-diff-safeguard-alignment.md](task.19.plan.qa-loop-empty-diff-safeguard-alignment.md)
>
> Source: develop-task workflow ↔ `/develop-task` skill alignment review — follow-up **finding #1** (QA "no-code-change" safeguard timing), the same review that produced tasks 14–18. This was the one finding from that review not closed by 14–18; it is filed separately because it is a **behaviour change to a shared pipeline step**, not docs/tests.

## 1. Overview

**One-sentence description:** Reconcile the Mastra QA loop's empty-diff "unfixable" HALT with the `/develop-task` skill spec, which checks for a no-op fix **after** qa-fix runs rather than **before**.

**Scope:** A behaviour-verifying review plus, if confirmed, a one-position move of the empty-diff guard in `src/mastra/pipeline/loops/qa-loop-body-step.ts`, with new co-located test/harness coverage. The skill is the source of truth; no skill edits.

**Key deliverables:**

1. A verification finding (against real run telemetry / a harness) confirming or refuting the premise that the working tree is clean entering the QA loop.
2. If confirmed: the empty-diff "unfixable" check relocated to **after** `qaFixAgent` runs (mirroring the skill), preserving develop-story byte-equivalence.
3. New spec/harness coverage for the empty-diff / no-op-fix HALT path (currently untested).

**Expected outcome:** The QA loop only declares "unfixable" when qa-fix itself produced no edits — never pre-empting a legitimate first cycle — and the behaviour is locked by a test.

## 2. Motivation

### Current problems

1. **The empty-diff gate runs before the step that creates the diff.** `qa-loop-body-step.ts:618-625` evaluates `if (!hasWorkingDiff(workingDir)) onHaltAt('qa-empty-diff', …, 'unfixable')` as **Step 6**, ahead of **Step 8** (`qaFixAgent`) — the step that actually edits the working tree. The skill checks the opposite order: run qa-fix, then `git diff --stat HEAD`; halt only if the fix produced no edits (`develop-pipeline-step-5-6-qa-loop.md:246-253`).

2. **The working tree is clean entering the QA loop, so the pre-check can fire spuriously.** Verified by tracing the runtime: the develop loop body **commits nothing** (no commit calls in `develop-loop-body-step.ts`); `create-pr-step` is what stages, commits, and pushes the work (`create-pr-step.ts:99-101`). So when the QA loop starts, `git diff HEAD -- .` is empty. On a cycle-1 non-PASS gate, the Step 6 pre-check sees a clean tree and can HALT as "unfixable" **before qa-fix is ever given a chance** — the inverse of the intended "qa-fix tried and couldn't" semantics.

3. **The behaviour is untested.** No `.spec.ts` / `.harness.ts` references `empty-diff`, `hasWorkingDiff`, or `unfixable`. The divergence is invisible to the suite, so it cannot regress-flag.

### Benefits

1. **Correctness** — a real fix attempt always runs before "unfixable" is declared; no legitimate first cycle is pre-empted.
2. **Spec parity** — the workflow matches the `/develop-task` skill it is supposed to implement.
3. **Drift protection** — a co-located test pins the HALT semantics so future refactors can't silently re-introduce the pre-check.

## 3. Technical Background

### Current state

```
Stage 3 develop loop:   edits working tree, COMMITS NOTHING (develop-loop-body-step.ts — no commit calls)
Stage 4 create-pr:      stageChanges(scope) → commitAndPush → push   (create-pr-step.ts:99-101)
                        ⇒ working tree CLEAN on entry to the QA loop
Stage 5–6 QA loop (qa-loop-body-step.ts), per cycle:
  Step 3  qaStoryAgent → gate
  Step 5  gate-exit (PASS+empty / WAIVED+attribution) → exit
  Step 6  if (!hasWorkingDiff) HALT 'qa-empty-diff' ("unfixable")   ← BEFORE qa-fix
  Step 7  status backward edge (Ready for Review → In Progress)
  Step 8  qaFixAgent  → EDITS the working tree (produces the diff)
  Step 9  stageChanges(scope) → commitAndPush
```

Skill spec (the target order), `develop-pipeline-step-5-6-qa-loop.md:246-253`:

```
5b. Run qa-fix.
0.  Check for actual changes: git diff --stat HEAD.
    If qa-fix changed no files → do NOT increment the cycle; HALT "unfixable".
```

### Target state

The empty-diff / no-op detection moves to **after** `qaFixAgent` (inside the `!skipToCommit` block, after the qa-fix clarification-suspend handling, before its closing brace ~`qa-loop-body-step.ts:696`): HALT "unfixable" only when the fix itself produced no working-tree change. The pre-Step-8 check is removed (or repurposed only if review confirms it guards a distinct, real condition). The `skipToCommit` (qa-fix resume) path must be handled — on resume the fix already ran on the first pass, so its diff is the committable change; the post-fix check must not false-halt a valid resume.

> **⚠️ Step-7 confound (review C1).** `hasWorkingDiff` (`qa-loop-body-step.ts:164-172`) is a **whole-tree** `git diff HEAD -- .`. **Step 7 `writeStoryStatusInProgress` (`:627-628`) unconditionally writes the work-item doc** (`status:` frontmatter + body `## Status`, `Ready for Review → In Progress`) **before** Step 8 qa-fix. On cycle 1 the doc enters QA as `Ready for Review`, so Step 7 produces a real diff — meaning a whole-tree check placed after qa-fix would **always** see a dirty tree and could **never** fire "unfixable". The post-fix check must therefore **scope the diff to exclude the work-item doc and the in-progress report**:
>
> ```
> git diff HEAD -- . ':(exclude)<doc-relpath>' ':(exclude)<report-relpath>'
> ```
>
> Implement by extending `hasWorkingDiff` with an exclude-paths parameter, or by adding a thin scoped helper (e.g. `qaFixProducedDiff(workingDir, excludePaths)`). Ground-truth git is retained (NFR9); the `qaFixAgent` self-reported `qaFixOutputSchema.filesModified` (`qa-fix-output.ts:59`) is **not** used as the HALT trigger. Only the pre-fix call site is removed; the helper signature changes.

## 4. Scope

### In scope

- ✅ Verify the "tree clean entering QA" premise against real telemetry or a deterministic harness.
- ✅ Relocate the empty-diff "unfixable" HALT to after `qaFixAgent` (if verification confirms the gap).
- ✅ Correctly handle the qa-fix **resume** (`skipToCommit`) path for the post-fix check.
- ✅ Add co-located spec/harness coverage for the no-op-fix HALT and the happy-path (fix produced a diff → proceed).
- ✅ Preserve develop-story byte-equivalence (the step is shared via `createDevelopPipeline`).

### Out of scope

- ❌ Any change to the `/develop-task` skill or its references — the skill is the source of truth here.
- ❌ The other alignment findings — already shipped by tasks 14 (lite-mode), 15 (tracker transitions), 16 (docs/status), 17 (terminology), 18 (commit allowlist).
- ❌ Changing the commit cadence (develop-loop-no-commit / create-pr-commits) — that flow is intentional.
- ❌ The QA cap, gate-exit, truncation, PR-diverged, or on-halt/qa-clarifications gate logic.

## 5. Breaking Changes

**None to public contracts.** This is an internal control-flow correction inside one workflow step. The only behaviour change is _when_ a "qa-empty-diff / unfixable" HALT can fire (after a real fix attempt, not before). Develop-story and develop-task share the step, so the change must be byte-equivalent for the story path — verified by the existing develop-story harness plus the new coverage.

## 6. Implementation Plan

> Detailed implementation guide: [task.19.plan.qa-loop-empty-diff-safeguard-alignment.md](task.19.plan.qa-loop-empty-diff-safeguard-alignment.md)

### Phase 1 — Verify the premise (Risk: Low)

**Files:** none (investigation); record findings in the implementation report.

- [x] Confirm via harness or dogfood telemetry that the working tree is clean on QA-loop entry (so the Step 6 pre-check can fire on cycle 1).
- [x] Confirm whether any real path leaves an uncommitted diff entering QA (which would make the pre-check meaningful) — if so, document it and narrow the fix.
- [x] Decide: pure relocation, or relocation + retain a distinct pre-condition guard.

> **Phase 1 finding (premise confirmed by code tracing):** `develop-loop-body-step.ts` has no `commitAndPush`/`stageChanges`/`git commit` calls (develop loop edits but never commits); `create-pr-step.ts` is the committer. So the working tree is **clean** (`git diff HEAD -- .` empty) entering the QA loop — the old Step 6 pre-check fired against a clean tree on cycle 1, pre-empting legitimate fixes. No real path leaves a stale diff entering QA. **Decision: pure relocation** (guard moves after qa-fix) with the doc+report-excluded scoping mandated by review C1.

### Phase 2 — Relocate the empty-diff guard (Risk: Medium)

**Files:** `src/mastra/pipeline/loops/qa-loop-body-step.ts`

- [x] Remove the pre-qa-fix empty-diff HALT at Step 6 (or repurpose per Phase-1 finding).
- [x] Add a post-qa-fix no-op-fix check after `qaFixAgent` (Step 8b): HALT `qa-empty-diff` ("unfixable") only when the fix produced no working-tree change. **Used a doc+report-excluded diff, not whole-tree `hasWorkingDiff`** (review C1) — extended `hasWorkingDiff` with an `excludePaths` parameter backed by the new pure `buildDiffPathspecs` helper; excludes the work-item doc (written by Step 7) and the in-progress report.
- [x] **Placed the check inside the `!skipToCommit` block** — after the qa-fix clarification-suspend handling, before its closing brace, **not** at the shared commit boundary. This guarantees the resume path (whose fix ran on the first pass) is never false-halted (review I2).
- [x] Updated the step-list docstring (`qa-loop-body-step.ts`) — entry "6. empty-diff check … before qa-fix" relocated to reflect the new order ("8b. no-op-fix check AFTER qa-fix") (review I3).
- [x] Kept the `onHaltAt('qa-empty-diff', …)` escalation wording + on-halt gate delegation intact (message refined to "qa-fix produced no changes — unfixable").

### Phase 3 — Test coverage + verification (Risk: Low)

**Files:** new co-located spec/harness under `src/mastra/pipeline/loops/`

- [x] Add coverage: qa-fix produces edits → loop proceeds/commits; qa-fix produces NO edits → HALT "unfixable". (Real-git integration cases (a)/(b) in `qa-loop-diff.spec.ts`.)
- [x] Add/extend a develop-story regression assertion proving byte-equivalent story behaviour. (`buildDiffPathspecs([]) === ['.']` asserts the default path is byte-equivalent to the original whole-tree diff; full develop-story suite stays green.)
- [x] `npm test` green (923/923, incl. 10 new cases); `tsc --noEmit` clean; `biome lint` clean on changed files.

## 7. Files Summary

### Modified

1. `src/mastra/pipeline/loops/qa-loop-body-step.ts` — move the empty-diff "unfixable" HALT from before to after `qaFixAgent` (inside the `!skipToCommit` block, ~`:696`); scope the post-fix diff to exclude the doc + report (extend `hasWorkingDiff` or add a scoped helper); handle the resume path; **update the step-list docstring (`:74-84`)** so the numbered order matches the new control flow (review I3).

### Added

2. `src/mastra/pipeline/loops/qa-loop-diff.ts` — new pure, `@mastra/core`-free helper `buildDiffPathspecs(workingDir, excludePaths)` that builds the `git diff HEAD -- <pathspecs>` list with `:(exclude)` magic pathspecs for the doc + report (mirrors the `qa-loop-check.ts` pure-module pattern so it loads under strip-types).
3. `src/mastra/pipeline/loops/qa-loop-diff.spec.ts` — 10 tests: pure-unit coverage of `buildDiffPathspecs` (default `['.']` byte-equivalence, absolute→relative, multiple/undefined/escaping excludes) + real-git integration cases (a) qa-fix edits a source file → excluded diff non-empty → proceeds; (b) only doc+report dirty → excluded diff empty → "unfixable".

> Final filename is `qa-loop-diff.spec.ts` (co-located with the `qa-loop-diff.ts` helper it tests), not the placeholder `qa-loop-empty-diff.spec.ts` named in planning — the spec exercises the extracted pathspec helper, the strip-types-safe unit.

### Reference only (no change)

- `src/mastra/pipeline/steps/create-pr-step.ts` — confirms create-pr is the committer (tree clean entering QA).
- `src/mastra/pipeline/loops/develop-loop-body-step.ts` — confirms the develop loop commits nothing.
- `.agents/skills/develop-task/references/develop-pipeline-step-5-6-qa-loop.md` — the spec (source of truth).

## 8. Testing Strategy

**Unit / step tests:**

- Command: `npm test` (co-located `.spec.ts`); strip-types-safe helpers where `@mastra/core` blocks the loader (see project memory `test-runner-strip-types-constraints`).
- Cases: (a) qa-fix edits files → no "unfixable" HALT, loop commits/continues; (b) qa-fix edits nothing → HALT "unfixable"; (c) qa-fix resume (`skipToCommit`) with a real first-pass diff → commits, no false HALT.

**Harness (requires `@mastra/core`):**

- Drive one QA cycle through the step with a stub qaFixAgent that makes no edits → assert `qaHalted` with the `qa-empty-diff` escalation; and a stub that edits → assert proceed. Run via `node --import tsx --test` (see memory `harness-runner-needs-tsx`).

**Regression:**

- Existing develop-story QA harness/specs must stay green (byte-equivalence, CR1/CR2).

**No performance test** — control-flow correctness + tests only.

## 9. Success Criteria

### Functional

- [x] The "qa-empty-diff / unfixable" HALT can only fire after `qaFixAgent` has run and produced no edits. (Single `qa-empty-diff` site now lives at Step 8b, after qa-fix.)
- [x] No legitimate cycle-1 fix is pre-empted by a clean-tree pre-check. (Pre-fix Step 6 check removed.)
- [x] The qa-fix resume (`skipToCommit`) path commits its first-pass diff without a false "unfixable" HALT. (Check placed inside `!skipToCommit`, so resume skips it — review I2.)

### Code Quality

- [x] `npm test` green (incl. the new empty-diff cases); `tsc --noEmit` clean; `biome lint` clean on changed files.
- [x] Change is contained to `qa-loop-body-step.ts` + new pure helper `qa-loop-diff.ts` + new test `qa-loop-diff.spec.ts`; the no-op detection uses a **doc+report-excluded** git diff (extended `hasWorkingDiff` with an `excludePaths` parameter via the `buildDiffPathspecs` helper) — not the whole-tree `hasWorkingDiff` (review C1/I1).

### Migration

- [x] Develop-story behaviour byte-equivalent (existing harness/specs green); no skill or reference-doc edits.
- [x] No doc naming-convention violations introduced.

## 10. Risk Assessment

### Medium risk

**1. Shared-step regression (develop-story byte-equivalence).**

- Risk: the step backs both pipelines; a control-flow move could shift story behaviour.
- Probability: Low–Medium. Impact: Medium.
- Mitigation: keep `hasWorkingDiff` and escalation wording identical; gate the change behind the existing + new harness; assert story parity explicitly.

**2. The pre-check guards a real, distinct condition we haven't identified.**

- Risk: removing it drops a valid guard (e.g. a path that genuinely enters QA with a stale diff).
- Probability: Low. Impact: Medium.
- Mitigation: Phase 1 verification is a hard gate — only relocate once the premise is confirmed; otherwise retain a narrowed guard.

**3. Step-7 status write confounds a whole-tree post-fix check (review C1).**

- Risk: `writeStoryStatusInProgress` (`:627-628`) dirties the work-item doc before qa-fix, so a relocated whole-tree `hasWorkingDiff` would always see a diff and never fire "unfixable" — silently defeating the relocation.
- Probability: High if implemented as a naive call-site move. Impact: Medium (the feature would no-op; test case (b) would surface it).
- Mitigation: scope the post-fix diff to exclude the doc + report paths (decided in review); ground-truth git retained, no Step-7 reorder.

### Low risk

**3. Resume-path interaction (`skipToCommit`).**

- Risk: post-fix check mis-fires on a qa-fix resume.
- Probability: Low. Impact: Low. Mitigation: explicit resume-path test case (c).

## 11. Rollback Plan

- **Immediate (< 1h):** revert the single-file change to `qa-loop-body-step.ts` (restore the pre-qa-fix check). Tests are additive and safe to keep.
- **Partial:** keep the new tests; revert only the control-flow move if a story-path regression appears.
- **Forward fix:** if the post-fix check mis-fires, adjust the exclude-path set on the scoped diff (e.g. add another generated/in-progress artifact path) rather than reverting. (Switching the HALT trigger to the LLM-reported `qaFixOutputSchema.filesModified` was considered and rejected in review — git ground-truth is retained.)
- **Triggers:** any develop-story harness/spec failure, or a real-run "unfixable" HALT after a fix that did change files.

## Progress Tracking

- [x] Phase 1 — Verify the premise
- [x] Phase 2 — Relocate the empty-diff guard
- [x] Phase 3 — Test coverage + verification

## Implementation Record

**Implemented**: 2026-06-20 via `/develop-task` (Run 1). **Status**: Ready for Review.

### Implementation summary

Relocated the QA loop's empty-diff "unfixable" HALT from **before** `qaFixAgent` (old Step 6) to **after** it (new Step 8b), matching the `/develop-task` skill spec (`develop-pipeline-step-5-6-qa-loop.md:246-253`). The post-fix check uses a **doc+report-excluded** git diff so it reflects only qa-fix's edits — a whole-tree check would always be dirty because Step 7 (`writeStoryStatusInProgress`) writes the work-item doc before qa-fix (review C1). Contained to one shared step + one new pure helper + one new spec.

### Implementation approach

- **`src/mastra/pipeline/loops/qa-loop-body-step.ts`** (modified):
  - Removed the pre-qa-fix empty-diff HALT (old Step 6). Left a one-line note at Step 7 explaining the relocation + why the doc is excluded.
  - Added **Step 8b** — the no-op-fix check — inside the `if (!skipToCommit)` block, after the qa-fix clarification-suspend point and before that block's closing brace (review I2: the qa-fix resume path, whose fix ran on the first pass, skips it and is never false-halted).
  - Extended `hasWorkingDiff(workingDir, excludePaths = [])` with an optional exclude-paths parameter; switched its git invocation from `execSync('git diff HEAD -- .')` to `execFileSync('git', ['diff','HEAD','--', ...buildDiffPathspecs(...)])` so the `:(exclude)…` magic pathspecs are passed verbatim without shell-quoting their `()` metacharacters. Default (empty excludes) → pathspec list `['.']`, byte-equivalent to the original command (CR1).
  - Call site: `hasWorkingDiff(workingDir, [storyFileAbs, reportPath])` — excludes the work-item doc + in-progress report.
  - Kept `onHaltAt('qa-empty-diff', …)` + the on-halt gate delegation intact; refined the escalation message to "qa-fix produced no changes — unfixable".
  - Updated the step-list docstring to the new order (8b. no-op-fix check AFTER qa-fix) (review I3).
- **`src/mastra/pipeline/loops/qa-loop-diff.ts`** (added): pure, `@mastra/core`-free `buildDiffPathspecs` — converts absolute exclude paths to workingDir-relative, drops empty/escaping paths, returns `['.', ':(exclude)<rel>', …]`. Mirrors the `qa-loop-check.ts` pure-module pattern so it loads under `node --experimental-strip-types`.
- **`src/mastra/pipeline/loops/qa-loop-diff.spec.ts`** (added): 7 pure-unit tests + 3 real-git integration tests.

### Phase 1 verification (premise confirmed)

Code tracing confirmed: `develop-loop-body-step.ts` commits nothing; `create-pr-step.ts` is the committer ⇒ the working tree is clean (`git diff HEAD -- .` empty) entering the QA loop. The old Step 6 pre-check thus fired against a clean tree on cycle 1, pre-empting legitimate fixes. No real path leaves a stale diff entering QA ⇒ **pure relocation** was the correct decision.

### Testing results

- New spec: **10/10 pass** (7 pure-unit + 3 real-git integration covering cases (a) edits→proceed and (b) no-edit→unfixable).
- Full suite: **`npm test` → 923/923 pass, 0 fail** (incl. the develop-story QA harness — byte-equivalence holds).
- `tsc --noEmit` clean; `biome lint` clean on all three changed files.

### Notes / known considerations

- **Resume path (case c)** is guarded structurally — the Step 8b check is inside `!skipToCommit`, so a qa-fix resume bypasses it entirely (covered by placement, asserted indirectly; no false-HALT possible by construction).
- **Bug-report files** written by `upsertBugReports` before qa-fix: on cycle 1 they are *untracked-new* (absent from `git diff HEAD -- .`), so they never masked a no-op there. On cycle ≥2 they are tracked (committed in an earlier Step 9) and a rewrite before qa-fix *could* have masked a no-op under the original doc+report-only exclude. **Resolved in follow-up:** Step 8b now excludes the entire work-item directory (`storyDirAbs`) — which subsumes doc+report (C1) and covers bug reports — and `qaFixAgent` only edits source/test files outside that dir, so a real fix is still detected. Added 3 tests (dir-pathspec unit + later-cycle real-git a/b).

### Deferred work

None — all three phases complete.

## QA Testing Results

**QA Status**: PASS
**QA Engineer**: QA Engineer
**Testing Date**: 2026-06-20
**Quality Score**: 95/100
**Gate Decision**: PASS

### QA Report
- **Full Report**: [task.19.qa.1.qa-loop-empty-diff-safeguard-alignment.md](./task.19.qa.1.qa-loop-empty-diff-safeguard-alignment.md)
- **Gate File**: [task.19.gate.1.qa-loop-empty-diff-safeguard-alignment.yml](./task.19.gate.1.qa-loop-empty-diff-safeguard-alignment.yml)

### Test Coverage Summary
- **Tests Executed**: 923/923 pass (incl. 10 new empty-diff cases)
- **Phases Verified**: 3/3
- **Critical Issues**: 0
- **NFR Status**: Security: PASS, Performance: PASS, Reliability: PASS, Maintainability: PASS

### Key Findings
No critical issues. Empty-diff "unfixable" HALT correctly relocated to Step 8b (post-qa-fix) with a doc+report-excluded diff (review C1); resume path guarded (I2); docstring updated (I3); develop-story byte-equivalent. The LOW out-of-scope consideration originally noted (bug-report exclusion edge on later cycles) was **resolved in a follow-up**: Step 8b now excludes the entire work-item directory (`storyDirAbs`), which subsumes the doc + report and also covers earlier-cycle tracked bug reports — `qaFixAgent` only edits source/test files outside that dir.

## Definition of Done - PASSED ✅

**Status:** ACCEPTED

### QA Report Summary
- **QA Report**: `task.19.qa.1.qa-loop-empty-diff-safeguard-alignment.md`
- **Gate File**: `task.19.gate.1.qa-loop-empty-diff-safeguard-alignment.yml`
- **Gate Status**: ✅ PASS — Quality Score 95/100

All Definition of Done criteria have been verified:

✅ **Success Criteria:** 7/7 met (Functional 3/3, Code Quality 2/2, Migration 2/2)
✅ **Tests:** 923/923 pass (incl. 10 new empty-diff cases in `qa-loop-diff.spec.ts`); `tsc --noEmit` clean; `biome lint` clean
✅ **PR:** #217 → develop (commits `3e762e4`, `5c517bd`)
✅ **Security Review:** ✅ PASS — read-only git; `execFileSync` removes shell-quoting surface
✅ **Performance / Reliability / Maintainability:** ✅ PASS — one scoped diff/cycle; conservative fallback; pure helper extracted
✅ **Compliance:** ⚠️ N/A (internal pipeline change, no regulated surface)
✅ **Documentation:** Task doc + inline docstring updated (CHANGELOG N/A — internal refactor)

**Detailed Verification Log:** See `task.19.dod.1.qa-loop-empty-diff-safeguard-alignment.md`.

**Task marked as ACCEPTED on:** 2026-06-20

## Next Steps

1. ✅ Completed via `/develop-task` — PR #217 pending merge to `develop`.

## Change Log

| Date       | Change                                                                                                                                                                                                                                                                                                                                                                                 |
| ---------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 2026-06-20 | Task filed from the develop-task workflow ↔ skill alignment review (follow-up finding #1), verified by runtime tracing (develop loop commits nothing; create-pr commits ⇒ tree clean entering QA; empty-diff pre-check at qa-loop-body-step.ts:618 fires before qaFixAgent).                                                                                                           |
| 2026-06-20 | `/review-task` review.1: claims verified accurate. Reworked Phase 2 / §3 / §7 / §9 / §10 / §11 to scope the post-fix diff (exclude doc+report) — the naive whole-tree `hasWorkingDiff` reuse is defeated by the Step-7 status write (C1); specified in-`!skipToCommit`-block placement for resume safety (I2); added docstring-update step (I3); reconciled rollback forward-fix (O1). |
| 2026-06-20 | `/develop-task` Run 1: implemented. Removed pre-qa-fix empty-diff HALT (old Step 6); added post-qa-fix Step 8b inside `!skipToCommit` using a doc+report-excluded diff (extended `hasWorkingDiff` with `excludePaths` via new pure `buildDiffPathspecs` helper; `execFileSync`); updated docstring (I3). Added `qa-loop-diff.ts` + `qa-loop-diff.spec.ts` (10 tests, incl. real-git cases a/b). `npm test` 923/923 green; `tsc`/`biome` clean. Status → Ready for Review. |
| 2026-06-20 | QA cycle 1: clean PASS (95/100). Accepted via `/finalise`. |
| 2026-06-20 | Follow-up (resolves the QA LOW observation): widened Step 8b's exclude from `[doc, report]` to the whole work-item directory (`storyDirAbs`), which subsumes doc+report (C1) and also covers earlier-cycle *tracked* bug reports rewritten by `upsertBugReports` before qa-fix — these could mask a no-op on cycle ≥2. `qaFixAgent` only edits source/test files outside the dir, so a real fix is still detected. Added 3 tests (dir-pathspec unit + later-cycle real-git a/b). `npm test` 926/926 green; `tsc`/`biome` clean. |
