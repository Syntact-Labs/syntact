---
id: task.20
title: "Per-stage git/push observability ledger for the develop pipeline (commit hashes, push status, excluded files)"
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
source-plan: "develop-task workflow observability review — push-status visibility per stage; siblings: tasks 14–19"
github_issue: 216
pr_number: 218
---

# Task 20: Per-stage git/push observability ledger for the develop pipeline

**GitHub Issue**: [#216](https://github.com/Gamaroff/syntact/issues/216)

**Review**: ✅ All review recommendations from `task.20.review.1.git-push-observability-ledger.md` implemented 2026-06-20

> Detailed implementation guide: [task.20.plan.git-push-observability-ledger.md](task.20.plan.git-push-observability-ledger.md)
>
> Source: develop-pipeline observability review — "can I see the push status of each stage?" The pipeline pushes at three points (create-pr, each qa-fix cycle, commit) but only the final commit hash is recorded; intermediate hashes, the `pushed` flag, and the list of deliberately-excluded untracked files are discarded. This is purely **additive observability** — no change to git behaviour.

## 1. Overview

**One-sentence description:** Capture and durably record the git/push outcome of every commit/push site in the develop pipeline — commit hash, actual-push-vs-no-op, and the files the allowlist intentionally left behind — so an operator can audit exactly what landed at each stage.

**Scope:** Capture the already-returned `{ commitHash, pushed }` from `commitAndPush`/`pushExisting` at the intermediate push sites (create-pr + each qa-fix cycle), capture the `reportOutOfScopeUntracked` return at all three sites, and write both into the implementation report (a new `## Git Ledger` section + Pipeline-Progress row notes) and the relevant step outputs. Additive only; the skill is not the source here (the skill has no equivalent ledger — this is a workflow observability improvement).

**Key deliverables:**
1. A `## Git Ledger` section in the implementation report with one row per **intermediate** push — create-pr and each qa-fix cycle (stage, cycle, short hash, pushed/no-op). The commit stage's own row is intentionally **omitted**: its hash is only resolvable after the report is already finalised/staged/committed (see §3), so it would never land in the pushed report; the final hash is surfaced via `commit-step`'s existing output instead.
2. The deliberately-excluded out-of-scope untracked files recorded durably (report + optional state) instead of `console.warn`-only — at all three sites (commit-stage exclusions are written before `stageReport`, so they remain durable in the PR).
3. Intermediate commit hashes surfaced in `create-pr`/`qa-loop` step outputs (Mastra run record), not just the final commit.

**Expected outcome:** From the report (and the Mastra run record) alone, an operator can see what was committed and pushed at each stage and what was excluded — no log-scraping required.

## 2. Motivation

### Current problems
1. **Intermediate commit hashes are discarded.** `create-pr-step.ts:101` and `qa-loop-body-step.ts:~750` (grep `commitAndPush`) call `await commitAndPush(...)` **without capturing the return value**, so the Stage-4 implementation commit and every qa-fix cycle commit leave no recorded hash. Only `commit-step.ts:137-143` captures the **final** hash.
2. **The `pushed` flag is never surfaced.** `commitAndPush`/`pushExisting` return `{ commitHash, pushed }` (`commit.ts:179, 212, 255, 271`), but no step records `pushed` — so "actually pushed" vs the idempotent "no-op, already pushed" re-entry path is invisible.
3. **Excluded untracked files are `console.warn`-only.** `reportOutOfScopeUntracked` logs to stdout and returns the paths (`commit.ts:138, 151`), but the steps discard the return — so the one signal an operator needs for "did I miss anything?" (files the allowlist left behind, per task.18) is not durable.
4. **The report row notes omit the hash.** `commit-step` calls `appendStageTransition({ stage: 'commit' })` with no `progressNote` — `appendStageTransition` already supports `progressNote`/`historyRow` (`implementation-report.ts:228-244`), so the plumbing exists. **Accepted/deferred (review Q3):** the commit stage's hash is only known *after* the report is finalised, staged, and committed (`commit-step.ts:104-143`), so a hash-bearing commit-row note can never land in the pushed report. This task therefore does **not** add the commit-row hash note; the final hash stays surfaced via `commit-step`'s existing `{ ok, commitHash }` output (`:158`). The ledger covers the two intermediate pushes (create-pr + qa-fix), whose rows *are* committed later by `stageReport`.

### Benefits
1. **Auditability** — every push is traceable to a stage, cycle, and hash from a durable artifact.
2. **"Nothing missed" confidence** — the excluded-file list is recorded, so deliberately-skipped artifacts are visible, not silent.
3. **Cheap + low-risk** — the data already exists at each call site; this captures and writes it, changing no git behaviour.

## 3. Technical Background

### Current state
```
Push sites:
  Stage 4 create-pr      await commitAndPush(...)        ← return { commitHash, pushed } DISCARDED
  Stage 5–6 qa-fix cycle await commitAndPush(...)        ← return DISCARDED (per cycle)
  Stage 8 commit         const pushed = await commitAndPush(...) → commitHash captured (pushed flag dropped)

Excluded files:
  all three sites        reportOutOfScopeUntracked(...)  ← returns paths, logs console.warn, return DISCARDED

Report plumbing (already available, under-used):
  appendStageTransition({ stage, progressNote?, decisions?, issues?, historyRow? })  (implementation-report.ts:223-257)
  flipStageRow embeds progressNote into the Pipeline-Progress row note column.
```

### Target state
```
Intermediate push sites (create-pr, each qa-fix cycle):
  const { commitHash, pushed } = await commitAndPush(...)
  appendStageTransition({ stage, progressNote: `${pushed ? 'pushed' : 'no-op'} ${short(commitHash)}` })
  + append a `## Git Ledger` row: `<stage>[/cycle N] — <short hash> — <pushed|no-op>`

Commit site (Stage 8): NO ledger row.
  Reason: the commit's own hash is resolved at commit-step.ts:143 — AFTER finaliseReport (:105),
  assertReportFinalised (:110), and stageReport+commitAndPush (:136-137). A row written after :143
  is neither in the pushed report nor gate-checked, and dirties the report post-final-commit.
  Moving the commit appendStageTransition after the commit would also trip assertReportFinalised
  (commit row still ⏳ Pending at :110). The final hash stays in commit-step's { ok, commitHash } output.

Each site with exclusions (all three, incl. commit — exclusions are written BEFORE stageReport, so
the commit-stage exclusions DO land in the pushed report):
  const excluded = await reportOutOfScopeUntracked(...)
  if (excluded.length) record them durably (report `## Out-of-Scope (not committed)` + optional state.excludedUntracked)

Step outputs:
  create-pr → add `commitHash` alongside `prUrl`; qa-loop → add `lastFixCommitHash` to the cycle output.
```

## 4. Scope

### In scope
- ✅ Capture `{ commitHash, pushed }` at all three push sites and write a `## Git Ledger` row + Pipeline-Progress note.
- ✅ Capture and durably record `reportOutOfScopeUntracked`'s excluded-file list (report + optional state field).
- ✅ Add the intermediate `commitHash` (and `pushed`) to `create-pr`/`qa-loop` step outputs.
- ✅ A small additive report helper for the `## Git Ledger` / `## Out-of-Scope` sections (mirror `appendStageTransition`).
- ✅ Co-located test coverage; develop-story byte-equivalence preserved (CR1/CR2).

### Out of scope
- ❌ Changing what gets committed/pushed or the allowlist scope (task.18 owns that).
- ❌ Per-git-op telemetry spans / `observe` wiring (steps call helpers directly per ADR-0001, not `tool.execute`).
- ❌ Tracker-comment changes (task.15) — the ledger is report/run-record observability, not tracker signalling.
- ❌ The QA empty-diff timing fix (task.19).

## 5. Breaking Changes

**None.** Additive fields on step outputs + new report sections + optional state fields. No change to git operations, staging scope, or control flow. The step is shared with develop-story; additions must be byte-equivalent for the story path (new report sections only appear when written; new optional state fields default-absent).

## 6. Implementation Plan

> Detailed implementation guide: [task.20.plan.git-push-observability-ledger.md](task.20.plan.git-push-observability-ledger.md)

### Phase 1 — Report ledger helper (Risk: Low)
**Files:** `src/mastra/tools/develop-story/implementation-report.ts`
- [x] Add an additive `appendGitLedgerRow({ reportPath, stage, cycle?, commitHash, pushed })`. **Note:** the existing private `appendToSection` (`implementation-report.ts:203-215`) *no-ops when the heading is missing* (`if (!m) return content`), and `reportSkeleton` (`:54-81`) does **not** seed `## Git Ledger`/`## Out-of-Scope` — so this needs **new bootstrap-or-append logic** that creates the heading if absent, then appends (do NOT just call `appendToSection`, or the ledger writes nothing silently). Do **not** add the headings to `reportSkeleton` — that would make them appear in every report and break the byte-equivalence criterion ("sections only appear when written"). → Added private `ensureSection` (heading-bootstrap) + exported `appendGitLedgerRow` (with idempotent re-append guard).
- [x] Add `appendExcludedUntracked({ reportPath, stage, paths })` writing a `## Out-of-Scope (not committed)` list (same bootstrap-or-append logic; canonical heading string: `Out-of-Scope (not committed)`). → Added; no-ops on empty paths, dedupes rows already recorded.

### Phase 2 — Wire the push sites (Risk: Medium)
**Files:** `create-pr-step.ts`, `qa-loop-body-step.ts`, `commit-step.ts`
- [x] `create-pr` (`create-pr-step.ts:101`): capture `{ commitHash, pushed }`, write a ledger row + Pipeline-Progress note; add `commitHash` to the step output. (`reportPath` is resolved later at `:123-132` — hoist/reuse it before the ledger write.) → `reportPath` resolution hoisted before the push; ledger row written; `commitHash` added to `createPrOutputSchema` success branch + the return.
- [x] `qa-fix` cycle (`qa-loop-body-step.ts:~750`, grep `commitAndPush`): capture per-cycle `{ commitHash, pushed }`, write a ledger row (`cycle N`); add `lastFixCommitHash` to the cycle output (`qaLoopBodyOutputSchema`, `:239`). → Captured; ledger row written with cycle label; `lastFixCommitHash` (optional) added to schema + the continue-path return.
- [x] `commit` (`commit-step.ts`): **no ledger row, no hash `progressNote`** (review Q3 — the hash at `:143` is born after the report is finalised/staged/committed). Leave the existing `appendStageTransition({ stage: 'commit' })` (`:104`) note-less; the final hash stays in the `{ ok, commitHash }` output (`:158`). → Left note-less; only exclusions captured (below).
- [x] Capture `reportOutOfScopeUntracked` returns at all three sites (`create-pr-step.ts:100`, `qa-loop-body-step.ts:749`, `commit-step.ts:134`) and record via the Phase-1 helper. (Commit-stage exclusions are written before `stageReport` at `:136`, so they DO land in the pushed report.) → Captured + recorded via `appendExcludedUntracked` at all three sites.

### Phase 3 — State + tests (Risk: Low)
**Files:** pipeline state module (optional `excludedUntracked?`/`gitLedger?`), new co-located spec(s)
- [x] (Optional) add additive optional state fields; keep the report the primary durable channel. **Verify the correct state module first:** the sibling field `lastFilesModified` lives in `src/mastra/pipeline/state/pipeline-state.ts:132`, not `work-item-extension.ts` — add the new fields wherever `lastFilesModified` is declared so they compose the same way. → **Deliberately skipped** (the plan's explicit "skip if it adds cost/risk" escape hatch): the report is the primary durable channel and the success criteria are fully met by the report sections + the new step-output hashes. Unused optional state fields would be dead schema with no reader, so they are not added — minimising CR1/CR2 byte-equivalence surface on the shared develop-story state schema.
- [x] Tests: ledger row written per intermediate push **(and explicitly assert a row IS written into a freshly-bootstrapped report — guards the silently-empty-ledger failure mode)**; excluded list recorded; story-path byte-equivalence; `npm test` + `tsc` + lint clean. → New `implementation-report.git-ledger.spec.ts` (8 tests): bootstrap-on-first-write + row-present, cycle/no-op wording, multi-row single-heading, idempotent re-append, exclusion no-op/list/dedupe, ledger invisible to `assertReportFinalised`, clean-run byte-equivalence. `npm test` 935/935, `tsc --noEmit` clean, `biome lint` clean.

## 7. Files Summary

### Modified
1. `src/mastra/tools/develop-story/implementation-report.ts` — `## Git Ledger` + `## Out-of-Scope` append helpers.
2. `src/mastra/pipeline/steps/create-pr-step.ts` — capture push result + exclusions; ledger + output.
3. `src/mastra/pipeline/loops/qa-loop-body-step.ts` — per-cycle push result + exclusions; ledger + output.
4. `src/mastra/pipeline/steps/commit-step.ts` — capture exclusions only (no ledger row / hash note — review Q3).
5. *(optional)* the pipeline state module that declares `lastFilesModified` (`src/mastra/pipeline/state/pipeline-state.ts`) — additive optional observability fields.

### Added
6. `src/mastra/tools/develop-story/implementation-report.git-ledger.spec.ts` (or extend the existing report spec).

### Reference only
- `src/mastra/pipeline/tools/commit.ts` — `commitAndPush`/`pushExisting` return `{ commitHash, pushed }`; `reportOutOfScopeUntracked` returns excluded paths.

## 8. Testing Strategy

**Unit tests:** the new report helpers (`appendGitLedgerRow`, `appendExcludedUntracked`) — bootstrap section on first write, idempotent re-append on resume. Strip-types-safe (the report module is `node:`-builtins-only — see memory `test-runner-strip-types-constraints`).

**Step/harness:** drive a stubbed push (`commitAndPush` returning a known `{ commitHash, pushed }`) through each site → assert the ledger row + Pipeline-Progress note + excluded list. Full-step paths via `node --import tsx --test` (memory `harness-runner-needs-tsx`).

**Regression:** develop-story report output stays byte-equivalent when no ledger/exclusions are written (sections only appear on write).

## 9. Success Criteria

### Functional
- [x] Every **intermediate** push (create-pr, each qa-fix cycle) writes a `## Git Ledger` row with stage/cycle, short hash, and pushed/no-op. The commit-stage row is intentionally omitted (review Q3); the final hash is exposed via `commit-step`'s `{ ok, commitHash }` output.
- [x] The `## Git Ledger` row is verifiably written into a freshly-bootstrapped report (the helper creates the heading on first write — no silently-empty ledger). → Asserted by `appendGitLedgerRow bootstraps ## Git Ledger on first write and the row IS present`.
- [x] Deliberately-excluded out-of-scope untracked files are recorded durably (report) at all three sites, not console-only. (Optional state channel deliberately skipped — see Phase 3.)
- [x] `create-pr`/`qa-loop` step outputs expose the intermediate commit hash in the Mastra run record. → `createPrOutputSchema.commitHash`; `qaLoopBodyOutputSchema.lastFixCommitHash`.

### Code Quality
- [x] `npm test` green (incl. new ledger/exclusion cases); `tsc --noEmit` clean; `biome lint` clean on changed files. → 935/935 specs, tsc clean, lint clean.
- [x] No duplication of `commitAndPush`/`reportOutOfScopeUntracked` — capture existing returns; reuse `appendStageTransition` idiom for the new helpers. → Existing returns captured at call sites; new helpers reuse the private `appendToSection` + injectable read/write seams.

### Migration
- [x] Develop-story behaviour byte-equivalent (sections/fields additive, default-absent). → New report sections appear only when written (asserted clean-run byte-equivalence); `lastFixCommitHash` optional; no state-schema change. Full harness suite green.
- [x] No doc naming-convention violations.

## 10. Risk Assessment

### Medium risk
**1. Shared-step regression (byte-equivalence).**
- Risk: edits to the three shared steps shift develop-story output.
- Probability: Low–Medium. Impact: Medium.
- Mitigation: additive writes only (new sections/fields appear only when populated); assert story-path parity in tests.

### Low risk
**2. Report-format churn breaking `assertReportFinalised` / resume parsing.**
- Risk: a new section confuses the completion gate or resume reader.
- Probability: Low. Impact: Low–Medium.
- Mitigation: add sections that the existing parsers ignore (they key on `## Pipeline Progress` / Final Status / Finished); add a regression assertion that `assertReportFinalised` still passes with a ledger present.

**3. Noisy ledger on long QA loops.**
- Risk: one row per cycle clutters the report.
- Probability: Low. Impact: Low. Mitigation: compact one-line rows; the cap is 5 cycles.

## 11. Rollback Plan

- **Immediate (< 1h):** revert the step + report-helper changes; the additions are isolated and side-effect-free on git behaviour.
- **Partial:** keep the report helpers + tests; revert only the step wiring if a story-path regression appears.
- **Forward fix:** if a new section trips a parser, scope the section name / adjust the parser allow-list rather than reverting.
- **Triggers:** any develop-story report/resume regression, or `assertReportFinalised` failing with a ledger present.

## Progress Tracking
- [x] Phase 1 — Report ledger helper
- [x] Phase 2 — Wire the push sites
- [x] Phase 3 — State + tests (state fields deliberately skipped; report is the durable channel)

## Implementation Record

**Implemented:** 2026-06-20 (develop-task pipeline, run 1). **Status → Ready for Review.**

**Phase 1 — `implementation-report.ts`:** added a private `ensureSection(content, heading)` heading-bootstrap helper (appends `## {heading}` at EOF only when absent; idempotent) plus two exported helpers:
- `appendGitLedgerRow({ reportPath, stage, cycle?, commitHash, pushed, read?, write? })` — bootstraps `## Git Ledger`, appends ``- {stage}[ (cycle N)] — `{short9}` — pushed|no-op (already pushed)``. Idempotent: an identical row already present is a no-op (resume-safe).
- `appendExcludedUntracked({ reportPath, stage, paths, read?, write? })` — no-op on empty `paths`; otherwise bootstraps `## Out-of-Scope (not committed)` and appends ``- [{stage}] `{path}` `` per file, filtering rows already present. Both reuse the existing private `appendToSection` + injectable `read`/`write` seams; module stays node:-builtins-only (strip-types-safe).

**Phase 2 — three push sites:**
- `create-pr-step.ts`: hoisted the `ensureReportForStory` `reportPath` resolution to *before* the push (FR8 preserved — `stageChanges` default pathspec still excludes the report, no `stageReport` here). Captured `{ commitHash, pushed }` + `reportOutOfScopeUntracked` return → ledger row + excluded record. Added `commitHash` to `createPrOutputSchema` success branch and the return.
- `qa-loop-body-step.ts`: captured per-cycle `{ commitHash, pushed }` + exclusions → ledger row (`stage: 'qa-fix', cycle: cycleNum`) + excluded record. Added optional `lastFixCommitHash` to `qaLoopBodyOutputSchema` and the continue-path return (gate-exit/halt returns leave it absent).
- `commit-step.ts`: captured exclusions only (written before `stageReport`, so they land in the pushed report). **No ledger row** for the commit stage (review Q3); existing note-less `appendStageTransition({ stage: 'commit' })` untouched; final hash stays in `{ ok, commitHash }`.

**Phase 3 — tests:** new co-located `implementation-report.git-ledger.spec.ts` (8 tests, in-memory fs seam, strip-types-safe): bootstrap-on-first-write + row-present (guards silently-empty ledger), cycle/no-op wording, multi-row single-heading, idempotent re-append, exclusion no-op/list/dedupe, ledger invisible to `assertReportFinalised`, clean-run byte-equivalence. Optional pipeline-state fields deliberately skipped (plan's explicit escape hatch — no reader, would be dead schema; minimises CR1/CR2 byte-equivalence surface).

**Validation:** `npm test` 935/935 (8 new); `tsc --noEmit` clean; `biome lint` clean on all changed files; full harness suite run for shared-step regression.

### Files Summary
**Modified:**
- `src/mastra/tools/develop-story/implementation-report.ts`
- `src/mastra/pipeline/steps/create-pr-step.ts`
- `src/mastra/pipeline/loops/qa-loop-body-step.ts`
- `src/mastra/pipeline/steps/commit-step.ts`

**Added:**
- `src/mastra/tools/develop-story/implementation-report.git-ledger.spec.ts`

## Definition of Done - PASSED ✅

**Status:** ACCEPTED

### QA Report Summary
**QA Report**: `task.20.qa.1.git-push-observability-ledger.md`
**Gate File**: `task.20.gate.1.git-push-observability-ledger.yml`
**Gate Status**: ✅ PASS — **Quality Score**: 100/100

All Definition of Done criteria verified:

✅ **Success Criteria:** 8/8 met (Functional 4, Code Quality 2, Migration 2)
✅ **Tests:** `npm test` 935/935 (9 new ledger specs); 5/5 pipeline-integration harnesses; `tsc --noEmit` + `biome lint` clean
✅ **PR:** #218 → develop (QA gate PASS is the autonomous-pipeline approval signal)
✅ **Security Review:** ✅ PASS — additive observability of public git metadata; no secrets/PII; markdown-escaped; no dependency changes
✅ **Compliance Review:** N/A — internal developer-tooling (no GDPR/PCI/WCAG/HIPAA surface)
✅ **Documentation:** N/A — internal refactor, no CHANGELOG/public-API change; task Implementation Record + Files Summary + Change Log updated
✅ **Maintainability:** ✅ PASS — reuses existing `appendToSection`/read-write seams; node:-builtins-only (strip-types-safe)

**Detailed Verification Log:** See [task.20.dod.1.git-push-observability-ledger.md](./task.20.dod.1.git-push-observability-ledger.md) for complete evidence.

**Task marked as ACCEPTED on:** 2026-06-20

---

## QA Testing Results

**QA Status**: PASS
**QA Engineer**: QA Engineer
**Testing Date**: 2026-06-20
**Quality Score**: 100/100
**Gate Decision**: PASS

### QA Report
- **Full Report**: [task.20.qa.1.git-push-observability-ledger.md](./task.20.qa.1.git-push-observability-ledger.md)
- **Gate File**: [task.20.gate.1.git-push-observability-ledger.yml](./task.20.gate.1.git-push-observability-ledger.yml)

### Test Coverage Summary
- **Tests Executed**: 935 (9 new ledger specs) + 5 pipeline harnesses
- **Phases Verified**: 3/3
- **Critical Issues**: 0
- **NFR Status**: Security: PASS, Performance: PASS, Reliability: PASS, Maintainability: PASS

### Key Findings
No issues identified. Additive observability only — develop-story byte-equivalence preserved and asserted; tsc + lint clean; full spec + harness suites green.

## Next Steps
1. `/develop-task docs/tasks/task.20.git-push-observability-ledger/task.20.git-push-observability-ledger.md`

## Change Log
| Date | Change |
| --- | --- |
| 2026-06-20 | Task filed from the develop-pipeline observability review: push happens at create-pr (`create-pr-step.ts:101`), each qa-fix cycle (`qa-loop-body-step.ts:~750`), and commit (`commit-step.ts:137`), but intermediate hashes, the `pushed` flag, and `reportOutOfScopeUntracked`'s excluded list are discarded. Additive ledger proposed. |
| 2026-06-20 | Review (`task.20.review.1.*`): corrected Phase-1 — new bootstrap-or-append helper required (`appendToSection` no-ops on missing heading; skeleton doesn't seed the sections), else silently-empty ledger. Omitted the commit-stage ledger row (its hash is born after the report is finalised/staged/committed — Q3); commit-stage exclusions kept (written before `stageReport`, so durable). Refreshed stale line refs (qa-loop push `:715→~:750`, `qaLoopBodyOutputSchema :239`, state field in `pipeline-state.ts`). |
| 2026-06-20 | Implemented (develop-task run 1): `ensureSection` + `appendGitLedgerRow`/`appendExcludedUntracked` helpers; wired all three push sites (create-pr hoists `reportPath`; qa-fix per-cycle ledger; commit exclusions-only, no row per Q3); added `commitHash`/`lastFixCommitHash` to step outputs; new `implementation-report.git-ledger.spec.ts` (8 tests). Optional state fields skipped (report is the durable channel). `npm test` 935/935, tsc + lint clean. Status → Ready for Review. |
