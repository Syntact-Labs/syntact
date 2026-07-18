---
id: task.14
title: "Develop-pipeline task-aware lite-mode detection & traceability-mapper gate"
type: task
category: refactoring
priority: High
status: accepted
created: 2026-06-19
updated: 2026-06-19
completed_date: 2026-06-19
assignee: unassigned
estimated_effort_hours: 4
risk_level: low
epic: null
github_issue: 206
pr_number: 207
source-plan: "develop-task workflow ↔ skill alignment review (findings H1 + H2)"
---

# Task 14: Develop-pipeline task-aware lite-mode detection

**GitHub Issue**: [#206](https://github.com/Gamaroff/syntact/issues/206)

**Review**: ✅ All review recommendations from `task.14.review.1.task-aware-lite-mode-detection.md` implemented 2026-06-19

> Detailed implementation guide: [task.14.plan.develop-pipeline-task-aware-lite-mode-detection.md](task.14.plan.develop-pipeline-task-aware-lite-mode-detection.md)
>
> Source: surfaced by the develop-task workflow ↔ `/develop-task` skill alignment review — findings **H1** (lite-mode misclassification) and **H2** (traceability mapper dead for tasks).

## 1. Overview

The Phase-0 lite-mode classifier and the FR17 traceability-mapper gate parse the resolved work-item
document with **story-only** heading vocabulary. Task documents use different headings, so for every
task the parsers silently fall through to their defaults: lite-mode collapses to a risk-level-only
decision, and the traceability mapper can never run. Make the document parsers recognise the task
heading vocabulary (in addition to story headings) so the develop-**task** pipeline classifies and
gates the same way the develop-story pipeline does.

**Scope**: `src/mastra/pipeline/steps/lite-mode-inputs.ts`, `detect-lite-mode-step.ts`,
`detect-lite-mode.ts`, and their co-located specs. No behaviour change for stories.

**Key deliverables**:
1. Heading-vocabulary-aware `parseTaskCount` / `parseModuleCount` / AC-count parsing.
2. Task-document spec fixtures proving correct lite/standard classification and mapper-gate signals.
3. Byte-equivalent behaviour for the develop-story path (all existing story specs stay green).

**Expected outcome**: a representative task doc is classified on all three FR3 conditions (not risk
alone), and a standard multi-criteria task can fire the traceability mapper.

## 2. Motivation

### Current Problems

1. **Lite-mode is misclassified for every task (H1).** `parseTaskCount` slices `## Tasks / Subtasks`
   (`lite-mode-inputs.ts:31`) and `parseModuleCount` slices `### File Locations` under `## Dev Notes`
   (`:64`). Task docs use neither — they use `## Progress Tracking` and `## 7. Files Summary`. So
   `taskCount → 0` (always `< 3`) and `moduleCount → 1` (the no-section default). `decideLiteMode`
   (`detect-lite-mode.ts:31`) therefore reduces to `risk_level` alone: any task with low/absent risk is
   classified `lite` regardless of its real size or module breadth. Verified across all 43 task docs in
   `docs/tasks/`: none contains `## Tasks / Subtasks` or `### File Locations` (the only `## Acceptance
   Criteria` match repo-wide is a `sprint-review-summary.md` artifact, not a task document).
2. **The traceability mapper is dead code for tasks (H2).** `shouldRunTraceabilityMapper`
   (`lite-mode-check.ts:15`) requires `hasSuccessCriteriaTable === true`, which is only ever set when
   `detect-lite-mode-step.ts:55` matches `^##\s+acceptance criteria$`. Task docs title the section
   `## 9. Success Criteria` (numeric prefix) or `## Success Criteria Verification`, so the regex never
   matches, `hasSuccessCriteriaTable` is permanently `false`, and the mapper never runs for a task.
3. **Item-counting style mismatch.** Even if the heading matched, `acCount` counts numbered items
   (`^\d+\.\s`, `detect-lite-mode-step.ts:63`). Task success criteria are written as `- [ ]`
   checkboxes, so `acCount` would be `0` and the `acCount > 2` mapper threshold could never be met.

### Benefits

1. **Correct risk-proportionate QA depth for tasks** — large/multi-module tasks get `standard` depth
   instead of silently dropping to `lite`.
2. **Traceability coverage for tasks** — the FR17 mapper runs for tasks with a real success-criteria
   table, matching the skill's Step 5 contract.
3. **Parity with the develop-story pipeline** without forking the generic `pipeline/` layer.
4. **Eliminates a class of silent, hard-to-spot bugs** rooted in story-only document assumptions.

## 3. Technical Background

### Current Architecture

```ts
// lite-mode-inputs.ts:31 — story-only section header
export function parseTaskCount(content: string): number {
  const section = sliceSection(content, /^##\s+tasks\s*\/\s*subtasks\s*$/im);
  if (!section) return 0;                 // ← every task doc lands here
  ...
}

// detect-lite-mode-step.ts:55 — story-only criteria header + numbered-item count
const acHeaderMatch = content.match(/^##\s+acceptance criteria\s*$/im);  // ← never matches a task
...
const numberedItems = acSection.match(/^\d+\.\s/gm);                     // ← tasks use - [ ] checkboxes
```

Layering constraint (critical): `lite-mode-inputs.ts` and `detect-lite-mode.ts` live in the **generic**
`pipeline/` layer and import **nothing** work-item-specific so they load under
`node --experimental-strip-types`. The `pipelines/` → `pipeline/` direction is one-way, so they
**cannot** import `taskDescriptor` / `task-agent-fragments.ts`. The fix must therefore be either
(a) **heading alternation** (recognise both story and task vocabularies in the pure parsers), or
(b) **state-threaded labels** (the descriptor's resolve step writes the section labels to state; the
step wrapper passes them into the parsers). This task uses **(a)** — it needs no new plumbing and keeps
the parsers pure.

### Target Architecture

The pure parsers accept both vocabularies via regex alternation:
- Section heading regexes allow an optional `\d+\.\s` numeric prefix.
- `parseTaskCount` matches `## Tasks / Subtasks` **or** `## Progress Tracking`.
- `parseModuleCount` matches the story `### File Locations` **or** a task `## …Files Summary` section.
- AC/SC parsing matches `(acceptance|success) criteria` and counts **both** numbered (`1.`) and
  checkbox (`- [ ]`) items.

### Important Clarifications

- The decision helpers (`decideLiteMode`, `shouldRunTraceabilityMapper`) are already correct — only the
  *inputs* are wrong. Do not change the three-condition rule or the mapper threshold.
- Keep the parsers import-free; add no `@mastra/core` or descriptor import to the `pipeline/` layer.

## 4. Scope

### In Scope
- ✅ Make `parseTaskCount`, `parseModuleCount`, and the AC/SC header+count parsing recognise task
  heading vocabulary and checkbox-style criteria items.
- ✅ Tolerate an optional numeric section prefix (`## 9. Success Criteria`).
- ✅ Add task-document fixtures to `detect-lite-mode.spec.ts` and `lite-mode-check.spec.ts`.
- ✅ Update the module/JSDoc comments in `detect-lite-mode.ts` / `lite-mode-inputs.ts` that currently
  describe story-only headings.

### Out of Scope
- ❌ Changing lite-mode *semantics* (the FR3 three-condition rule, the `acCount > 2` threshold).
- ❌ Any tracker-transition work (that is task 15).
- ❌ Renaming `state.resolvedStoryFile` / story-centric identifiers (that is task 17).
- ❌ Importing `taskDescriptor` into the generic `pipeline/` layer.

## 5. Breaking Changes

**None.** The develop-story path must stay byte-equivalent — story headings still match exactly as
before; the change only *adds* recognised task vocabulary. No public API or schema change.

## 6. Implementation Plan

> Detailed implementation guide: [task.14.plan.develop-pipeline-task-aware-lite-mode-detection.md](task.14.plan.develop-pipeline-task-aware-lite-mode-detection.md)

### Phase 1 — Heading-aware lite-mode inputs (Risk: Low)
**Files:** `src/mastra/pipeline/steps/lite-mode-inputs.ts`
- [x] Extend `parseTaskCount` to also slice `## Progress Tracking`. **Branch the item-count by matched
  section to keep stories byte-equivalent:** the story `## Tasks / Subtasks` branch must keep the
  existing `^- \[[ xX]\]\s+\*?\*?Task\b` matcher (do **not** relax it to a bare checkbox); only the
  task `## Progress Tracking` branch counts top-level `- [ ]`/`- [x]` items (phases/tasks). Relaxing the
  shared matcher is **not** additive — it would change story `taskCount` for any story with a non-`Task`
  top-level checkbox.
- [x] Extend `parseModuleCount` to also derive paths from the task `Files Summary` section when no `### File Locations` exists.
- [x] Allow an optional `\d+\.\s` numeric prefix in every section-header regex.
- [x] Update the module JSDoc to describe both vocabularies.

### Phase 2 — Heading-aware AC/SC gate signals (Risk: Low)
**Files:** `src/mastra/pipeline/steps/lite-mode-inputs.ts` (new pure helper),
`src/mastra/pipeline/steps/detect-lite-mode-step.ts` (delegate to it)

> **Testability constraint (critical):** the AC/SC parsing currently lives inline in
> `detect-lite-mode-step.ts`, which imports `@mastra/core/workflows` and therefore **cannot load under
> the test runner** (`node --experimental-strip-types --test "src/**/*.spec.ts"`) — it has no `.spec.ts`
> and cannot have one. Editing it in place would leave the AC/SC change unverified. Following the
> documented `test-runner-strip-types-constraints` pattern, **extract** the parsing into a pure helper.

- [x] Add a pure, import-free helper to `lite-mode-inputs.ts`, e.g.
  `parseSuccessCriteria(content: string): { hasSuccessCriteriaTable: boolean; acCount: number }`.
- [x] In the helper, broaden the criteria-header regex to
  `^##\s+(?:\d+\.\s+)?(?:acceptance|success) criteria\b.*$` (the trailing `.*$` lets
  `## 9. Success Criteria` / `## Success Criteria Verification` match while staying anchored to a
  level-2 heading).
- [x] Count both numbered (`^\d+\.\s`) and checkbox (`^- \[[ xX]\]\s`) items for `acCount`.
- [x] Keep `hasSuccessCriteriaTable = acCount >= 1` semantics unchanged.
- [x] Replace the inline `acHeaderMatch` block in `detect-lite-mode-step.ts` with a single call to the
  new helper (the step becomes thin delegation — no logic change, byte-equivalent output).

### Phase 3 — Specs & fixtures (Risk: Low)
**Files:** `src/mastra/pipeline/steps/detect-lite-mode.spec.ts`, `lite-mode-check.spec.ts`
- [x] Add a task-doc fixture (Progress Tracking + Files Summary + checkbox Success Criteria) and assert correct `lite`/`standard` classification on all three conditions via `parseLiteModeInputs`/`decideLiteMode`.
- [x] Add `parseSuccessCriteria` cases to `detect-lite-mode.spec.ts` (the new helper is now pure/strip-types-safe): assert `hasSuccessCriteriaTable=true` and `acCount=N` for a multi-criteria task, then feed those into `shouldRunTraceabilityMapper` (`lite-mode-check.spec.ts`) and assert `true` in `standard` mode.
- [x] Regression guard: assert all existing story fixtures classify identically (same `pipelineMode` **and** `taskCount`/`acCount`), including a story fixture with a non-`Task` top-level checkbox to prove the story `parseTaskCount` branch is unchanged.

## 7. Files Summary

### Modified
1. ✅ `src/mastra/pipeline/steps/lite-mode-inputs.ts` — dual-vocabulary section parsers (`parseTaskCount`, `parseModuleCount`) **plus** the new pure `parseSuccessCriteria` AC/SC helper.
2. ✅ `src/mastra/pipeline/steps/detect-lite-mode-step.ts` — delegate AC/SC parsing to `parseSuccessCriteria` (thin call; byte-equivalent output, now testable).
3. ✅ `src/mastra/pipeline/steps/detect-lite-mode.ts` — JSDoc only (decision rule unchanged).
4. ✅ `src/mastra/pipeline/steps/detect-lite-mode.spec.ts` — extend with task fixtures.
5. ✅ `src/mastra/pipeline/steps/lite-mode-check.spec.ts` — extend with task mapper-gate cases.

### Not changed (verified correct as-is)
- `src/mastra/pipeline/steps/lite-mode-check.ts` — predicate is correct once inputs are right.

## 8. Testing Strategy

**Unit Tests** (the primary surface — pure parsers):
- Command: `npm test` (runs `node --experimental-strip-types --test`).
- `lite-mode-inputs`/`detect-lite-mode`: task fixture with ≥3 Progress-Tracking items and 2 distinct
  module roots in Files Summary → `standard`; small single-module low-risk task → `lite`.
- AC/SC: unit-test the extracted pure `parseSuccessCriteria` helper directly (it is now strip-types-safe
  in `lite-mode-inputs.ts`) — task with 4 checkbox success criteria → `hasSuccessCriteriaTable=true`,
  `acCount=4`. (The pre-extraction inline block in `detect-lite-mode-step.ts` was untestable under the runner.)

**Regression Tests**:
- All pre-existing story fixtures in `detect-lite-mode.spec.ts` must produce identical results.

**Integration**:
- Manual: run the task harness (`src/mastra/pipelines/develop-task/develop-task-resume.harness.ts`) or a
  unit assertion on `detectLiteModeStep` with a real task doc to confirm `pipelineMode` is no longer
  risk-only.

**Consumer risk areas**: `shouldRunTraceabilityMapper` consumers in `qa-loop-body-step.ts`.

## 9. Success Criteria

### Functional
- [x] A multi-phase, multi-module task doc classifies as `standard` (not `lite`) when story-equivalent inputs would.
- [x] A small, single-module, low-risk task classifies as `lite`.
- [x] `hasSuccessCriteriaTable`/`acCount` are populated from a task's `## Success Criteria` section (numeric prefix tolerated; checkbox items counted).
- [x] `shouldRunTraceabilityMapper` can return `true` for a standard task with >2 success criteria.

### Code Quality
- [x] `npm test` green; `npx tsc --noEmit` clean.
- [x] `pipeline/` parsers remain import-free (strip-types-safe); no `taskDescriptor` import added.
- [x] Biome lint passes.

### Migration / Regression
- [x] All existing story fixtures classify identically (develop-story byte-equivalent).
- [x] No change to `decideLiteMode` / `shouldRunTraceabilityMapper` logic.

## 10. Risk Assessment

### Low Risk Areas

**1. Over-broad task heading match catches unintended sections**
- **Risk**: alternation accidentally counts the wrong section (e.g. a nested checklist).
- **Probability**: Low. **Impact**: Minor (mis-sizes one task → wrong QA depth, degrades gracefully).
- **Mitigation**: anchor regexes to level-2 headings; cover boundary cases in specs.

**2. Regressing develop-story classification**
- **Risk**: editing shared parsers changes story behaviour.
- **Probability**: Low. **Impact**: Medium.
- **Mitigation**: additive alternation only; keep + assert all existing story fixtures.

## 11. Rollback Plan

- **Immediate (< 1h)**: revert the parser changes — the decision helpers are untouched, so reverting
  inputs restores prior (risk-only-for-tasks) behaviour with no schema impact.
- **Partial**: revert Phase 2 (AC/SC) independently of Phase 1 (counts) — they touch different files.
- **Forward fix**: tighten an over-broad regex rather than reverting the whole task.
- **Triggers**: any existing story spec fails, or `tsc`/strip-types breaks.

## Progress Tracking
- [x] Phase 1 — Heading-aware lite-mode inputs
- [x] Phase 2 — Heading-aware AC/SC gate signals
- [x] Phase 3 — Specs & fixtures

## Implementation Record

**Implementation summary**: Taught the pure, story-only document parsers in the generic `pipeline/`
layer to recognise the develop-task heading vocabulary, so the develop-task pipeline now classifies
lite/standard and gates the FR17 traceability mapper on the same FR3/FR17 rules as develop-story — with
no fork of the generic layer and no behaviour change for stories.

**Start / completion date**: 2026-06-19.

**Implementation approach** (by phase):
- **Phase 1 — heading-aware inputs** (`lite-mode-inputs.ts`): `parseTaskCount` now tries the story
  `## Tasks / Subtasks` section first (keeping the exact `^- \[[ xX]\]\s+\*?\*?Task\b` matcher, byte-for-byte)
  and only falls back to the task `## [N.] Progress Tracking` section, where it counts bare top-level
  `- [ ]`/`- [x]` phase rows. `parseModuleCount` falls back from the story `### File Locations`
  subsection to the task `## [N.] Files Summary` level-2 section. Every section-header regex now tolerates
  an optional `\d+\.\s` numeric prefix. Module JSDoc updated to document both vocabularies and the
  one-way `pipelines/` → `pipeline/` layering rationale.
- **Phase 2 — AC/SC gate signals** (`lite-mode-inputs.ts` + `detect-lite-mode-step.ts`): extracted the
  previously inline AC/SC parsing out of the `@mastra/core`-importing step (which cannot have a spec
  under `node --experimental-strip-types`) into a new pure `parseSuccessCriteria(content)` helper. The
  helper broadens the header to `^##\s+(?:\d+\.\s+)?(?:acceptance|success) criteria\b.*$` and counts BOTH
  numbered (`^\d+\.\s`) and checkbox (`^- \[[ xX]\]\s`) items. The step now delegates to it in three
  lines; output is byte-equivalent for stories (a numbered `## Acceptance Criteria` section has no
  top-level checkboxes, so the count is unchanged).
- **Phase 3 — specs & fixtures** (`detect-lite-mode.spec.ts`, `lite-mode-check.spec.ts`): added task
  Progress-Tracking / Files-Summary / numeric-prefix cases; a `parseSuccessCriteria` block (story
  numbered-parity, task checkbox, `Success Criteria Verification`, mixed numbered+checkbox, no-section,
  level-2 boundary); end-to-end task fixtures proving lite vs standard on each of the three FR3
  conditions; and end-to-end FR17 cases feeding `parseSuccessCriteria` output into
  `shouldRunTraceabilityMapper`. Regression guards: a story fixture with a non-`Task` top-level checkbox
  (proves the story branch still requires the `Task\b` anchor) and a both-vocabularies fixture (proves
  story-first precedence).

**Testing results**: `npm test` → 884 tests pass, 0 fail (56 suites). `tsc --noEmit` clean. Biome
`check` clean on all five touched files. No `@mastra/core` or `taskDescriptor` import added to the
`pipeline/` layer; `decideLiteMode` and `shouldRunTraceabilityMapper` logic untouched.

**Deferred work**: none.

**Notes**: `parseSuccessCriteria` reuses the file's existing hoisted `sliceSection` helper for the
level-2 slice, so subsections (`### Functional`, `### Code Quality`) inside a task's
`## 9. Success Criteria` are included in the count and the slice still stops at the next `##` heading.

## Definition of Done - PASSED ✅

**Status:** ACCEPTED

All Definition of Done criteria have been verified:

✅ **Success Criteria:** 9/9 met (Functional, Code Quality, Migration/Regression)
✅ **Tests & PR:** PR #207; `npm test` 884/884 passing; `tsc --noEmit` clean; Biome clean
✅ **Documentation:** task doc + in-code JSDoc updated for dual story/task vocabulary; CHANGELOG N/A (internal refactor, story path byte-equivalent)
✅ **Security Review:** PASS — pure parsers, no secrets/injection/new deps; parsers import-free
✅ **Compliance Review:** NOT_APPLICABLE — internal pipeline refactor (no user data/PII/UI/auth)
✅ **QA Gate:** PASS (100/100); traceability 9/9 criteria covered, 0 gaps

**Detailed Verification Log:** See [task.14.dod.1.task-aware-lite-mode-detection.md](./task.14.dod.1.task-aware-lite-mode-detection.md).

**Task marked as ACCEPTED on:** 2026-06-19

## QA Testing Results

**QA Status**: PASS
**QA Engineer**: QA Engineer
**Testing Date**: 2026-06-19
**Quality Score**: 100/100
**Gate Decision**: PASS

### QA Report
- **Full Report**: [task.14.qa.1.task-aware-lite-mode-detection.md](./task.14.qa.1.task-aware-lite-mode-detection.md)
- **Gate File**: [task.14.gate.1.task-aware-lite-mode-detection.yml](./task.14.gate.1.task-aware-lite-mode-detection.yml)

### Test Coverage Summary
- **Tests Executed**: 884 (62 in the lite-mode specs)
- **Phases Verified**: 3/3
- **Critical Issues**: 0
- **NFR Status**: Security: PASS, Performance: PASS, Reliability: PASS, Maintainability: PASS

### Key Findings
No critical issues identified. Story path byte-equivalent; pipeline/ parsers remain import-free; traceability 9/9 criteria covered with 0 gaps.

## QA Artifacts (created by QA)

- QA report: `task.14.qa.1.task-aware-lite-mode-detection.md`
- Bug reports (if any): none
- Quality gate: `task.14.gate.1.task-aware-lite-mode-detection.yml`

## Next Steps
1. `/develop-task docs/tasks/task.14.develop-pipeline-task-aware-lite-mode-detection/task.14.develop-pipeline-task-aware-lite-mode-detection.md`

## Change Log
| Date | Change |
| --- | --- |
| 2026-06-19 | Task filed from develop-task workflow ↔ skill alignment review (findings H1 + H2). |
| 2026-06-19 | Review #1: linked GitHub issue #206; corrected stale doc-count claim (13 → 43). Phase 2 now extracts a pure `parseSuccessCriteria` helper (the in-step block was untestable under strip-types); Phase 1 branches `parseTaskCount` per section to keep stories byte-equivalent; Phase 3 adds a non-`Task`-checkbox story regression guard. Status → Ready for Development. |
| 2026-06-19 | Implemented all 3 phases via develop-task pipeline. Dual-vocabulary `parseTaskCount`/`parseModuleCount`, new pure `parseSuccessCriteria` helper (delegated from `detect-lite-mode-step.ts`), JSDoc updates, and task fixtures + FR17 gate cases. `npm test` 884/884 green, `tsc` clean, Biome clean. Status → Ready for Review. |
