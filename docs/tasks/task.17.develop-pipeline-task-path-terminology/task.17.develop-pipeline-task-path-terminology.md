---
id: task.17
title: "Reduce story-centric terminology on the generic develop-pipeline task path"
type: task
category: refactoring
priority: Low
status: accepted
created: 2026-06-19
updated: 2026-06-19
completed_date: 2026-06-19
pr_number: 213
assignee: unassigned
github_issue: 212
estimated_effort_hours: 4
risk_level: low
epic: null
source-plan: "develop-task workflow ↔ skill alignment review (finding L2)"
---

# Task 17: Reduce story-centric terminology on the generic develop-pipeline task path

> Detailed implementation guide: [task.17.plan.develop-pipeline-task-path-terminology.md](task.17.plan.develop-pipeline-task-path-terminology.md)
>
> Source: develop-task workflow ↔ `/develop-task` skill alignment review — finding **L2**.
>
> **GitHub Issue**: [#212](https://github.com/Gamaroff/syntact/issues/212)

## 1. Overview

The generic `pipeline/` layer is pervasively named with story vocabulary (`resolvedStoryFile`,
`storyBranch`, story-only prose in comments) even though it now drives **task** runs too. This
readability hazard is what let the lite-mode parsing bugs (task 14) hide for so long. Improve clarity on
the task path — **without** a high-blast-radius rename of the durable state schema that would break the
develop-story byte-equivalence guarantee.

**Scope**: comments/JSDoc + genuinely local identifiers; an explicit, bounded recommendation on the
shared `resolvedStoryFile` state field (default: do NOT rename it without a state-migration decision).

**Key deliverables**:
1. Clarifying comments where generic steps read `resolvedStoryFile`/`storyBranch` on the task path.
2. Renamed task-local variables/labels that are misleadingly "story".
3. A documented decision on the shared state-field rename (with migration implications).

**Expected outcome**: a reader of `pipeline/` steps understands the fields are work-item-generic, and
future story-only assumptions are easier to spot — with zero behaviour or durable-state change.

## 2. Motivation

### Current Problems

1. **Misleading generic-layer naming.** `state.resolvedStoryFile` is read for a task run in
   `detect-lite-mode-step.ts:41`, `create-pr-step.ts`, `finalise-step.ts`, `commit-step.ts`,
   `qa-loop-body-step.ts`, etc. (12 non-spec files read the field, excluding the schema declaration).
   The name implies "story", but on a task run it
   holds the task doc path. `develop-task/state.ts` even documents the aliasing
   (`resolvedTaskFile ⇐ resolvedStoryFile`) instead of a neutral field.
2. **Concealed bugs.** Story-shaped assumptions (task 14's heading parsers) are hard to notice precisely
   because the surrounding code "looks like" it is story-only. Neutral naming/comments reduce that risk.

### Benefits

1. **Readability** — generic steps visibly operate on a work item, not a story.
2. **Bug prevention** — future contributors are less likely to bake story-only assumptions into shared code.
3. **Lower risk than a blind rename** — by scoping out the durable-field rename, this stays a safe,
   comment-and-local-identifier cleanup.

## 3. Technical Background

### Current Architecture

`resolvedStoryFile` is declared in the **durable** workflow state schema
(`src/mastra/pipeline/state/work-item-extension.ts:31`). It is read by 12 non-spec modules (plus the
schema declaration). Note `storyBranch` (`work-item-extension.ts:41`) **already has** a neutral sibling
— `workItemBranch` (Story 15.2) — read as `workItemBranch ?? storyBranch`; the field with **no** neutral
sibling yet is `resolvedStoryFile`, so it is the primary clarity target. Because `resolvedStoryFile` is
part of the serialized workflow state:
- A direct rename changes the **persisted state shape** (affects in-flight resume / durability).
- It breaks the Epic-14/15 **develop-story byte-equivalence** invariant (CR1/CR2) that the factory and
  schema deliberately preserve via `??` fallbacks.

### Target Architecture

Three tiers, only the first is in default scope:
- **Tier A (in scope):** Add clarifying comments/JSDoc at the generic read sites, and rename
  genuinely local variables / display labels / prose that are misleadingly "story" (no schema change,
  byte-equivalent).
- **Tier B′ — additive neutral field (decision only, recommended path if/when Tier B is pursued):**
  Introduce `resolvedWorkItemFile` as an *additive optional* state field read as
  `resolvedWorkItemFile ?? resolvedStoryFile`, exactly mirroring the precedent already set by
  `workItemBranch` (Story 15.2, read as `workItemBranch ?? storyBranch` in `create-pr-step.ts:53`,
  `resume-run.ts:115`) and `reportBaseName` (Story 15.3). This is **byte-equivalent under CR2** (a
  pre-reshape LibSQL snapshot deserializes cleanly because the field is optional/absent) and is the
  natural completion of the work-item-agnostic field migration already underway — **not** a rename and
  **not** a state-shape break. Default: still defer *execution*, but this is the correct option to
  document, not a destructive rename.
- **Tier B — destructive rename (NOT recommended, default deferred):** A true `resolvedStoryFile →
  resolvedWorkItemFile` rename (removing the old field). *This* is the option that changes the
  persisted state shape and breaks develop-story byte-equivalence; it would require a state-resume
  migration. Tier B′ above supersedes it as the safe way to reach neutral naming — there is no reason
  to choose the destructive rename over the additive field.

## 4. Scope

### In Scope
- ✅ Clarifying comments at generic `pipeline/` read sites that consume `resolvedStoryFile`/`storyBranch` on the task path.
- ✅ Renaming task-local variables, labels, and prose that wrongly say "story".
- ✅ A written decision (in the implementation report) on the durable-field options: Tier B′ (additive
  `resolvedWorkItemFile ?? resolvedStoryFile`, the recommended path) vs Tier B (destructive rename),
  with migration notes. Default: document both, execute neither.

### Out of Scope
- ❌ Executing the durable-field change by default — Tier B′ (additive field) and Tier B (rename) are
  both decision-only unless explicitly approved. If approved, Tier B′ is the path; Tier B is not.
- ❌ Any behaviour change; develop-story must stay byte-equivalent.
- ❌ Lite-mode parsing (task 14), tracker transitions (task 15), doc alignment (task 16).

## 5. Breaking Changes

**None in Tier A, and none in Tier B′** (additive optional field is byte-equivalent under CR2). Only
**Tier B** (the destructive rename) would change the persisted state shape and require a resume/durability
migration — and Tier B′ supersedes it, so the destructive rename should not be chosen. All durable-field
work is out of default scope here regardless.

## 6. Implementation Plan

> Detailed implementation guide: [task.17.plan.develop-pipeline-task-path-terminology.md](task.17.plan.develop-pipeline-task-path-terminology.md)

### Phase 1 — Audit & decide (Risk: Low)
**Files:** none (analysis)
- [x] Enumerate story-centric identifiers on the task path (`resolvedStoryFile`, `storyBranch`, story prose).
- [x] Classify each as Tier A (safe) or durable schema; note `storyBranch` already has the `workItemBranch` sibling.
- [x] Record the durable-field decision (default: defer) comparing Tier B′ (additive field, recommended,
      mirrors `workItemBranch`) vs Tier B (destructive rename), with migration implications. — see Implementation Record.

### Phase 2 — Tier A clarity pass (Risk: Low)
**Files:** generic `pipeline/` steps (see Files Summary)
- [x] Add comments where `resolvedStoryFile`/`storyBranch` are read on the task path noting they are work-item-generic.
- [x] Rename misleading local variables / labels / prose only (no schema field rename).
- [x] Verify develop-story behaviour + serialized state are byte-equivalent.

### Phase 3 — Verify (Risk: Low)
**Files:** specs (no rename of schema fields)
- [x] `npm test` + `tsc --noEmit` green; confirm no spec relied on a renamed local.

## 7. Files Summary

### Likely touched (comments / local identifiers only)
1. ✅ `src/mastra/pipeline/steps/detect-lite-mode-step.ts`
2. ✅ `src/mastra/pipeline/steps/create-pr-step.ts`
3. ✅ `src/mastra/pipeline/steps/finalise-step.ts`
4. ✅ `src/mastra/pipeline/steps/commit-step.ts`
5. ✅ `src/mastra/pipeline/loops/qa-loop-body-step.ts`, `develop-loop-body-step.ts`
6. ✅ `src/mastra/pipeline/steps/resolve-story.ts`, `review-*-step.ts`, `create-branch-step.ts`, `resume-detector-gate-step.ts`

### Decision-only (durable field — NOT changed by default)
- `src/mastra/pipeline/state/work-item-extension.ts:31` — `resolvedStoryFile` durable field. If a neutral
  name is ever approved, add `resolvedWorkItemFile` additively (Tier B′, mirroring `workItemBranch` at
  `:50`) rather than renaming. Do not remove `resolvedStoryFile`.

## 8. Testing Strategy

- Command: `npm test`; `npx tsc --noEmit`.
- The whole point of Tier A is zero behaviour change — the existing suite is the guard. No new tests
  needed unless a local rename touches a spec.
- Tier B (if approved separately) would need state-resume/durability tests — out of default scope.

## 9. Success Criteria

### Functional
- [x] Generic step read sites carry a comment clarifying the field is work-item-generic on the task path.
- [x] No misleadingly story-named **local variable** remains on the task path where a clean, contained
      rename was possible (excluding the durable field, shared-helper param contracts, and the
      genuinely story-only `deriveStoryBranch`). Threaded `qa-loop-body` `let` locals that double as
      module-helper param names were annotated instead — see Implementation Record scoping note.

### Code Quality
- [x] `npm test` green (905 pass / 0 fail); `tsc --noEmit` clean.
- [x] develop-story serialized state + behaviour byte-equivalent (durable field `work-item-extension.ts` untouched — empty diff; no agent-prompt string literal changed).

### Migration
- [x] The durable-field decision is recorded (deferred): Tier B′ additive field
      (`resolvedWorkItemFile ?? resolvedStoryFile`, recommended, byte-equivalent) vs Tier B destructive
      rename, with migration notes for each — see Implementation Record.

## 10. Risk Assessment

### Low Risk Areas

**1. Accidental durable-field rename**
- **Risk**: a global find/replace renames `resolvedStoryFile` in the state schema, breaking resume +
  byte-equivalence.
- **Probability**: Low (explicitly out of scope). **Impact**: High if it happens.
- **Mitigation**: Tier A only; never edit `work-item-extension.ts` field names; review the diff for the
  schema file specifically.

**2. Local rename breaks a spec**
- **Risk**: a renamed local was referenced by a test.
- **Probability**: Low. **Impact**: Low. **Mitigation**: `npm test` after each file.

## 11. Rollback Plan

- **Immediate (< 1h)**: revert the comment/identifier diff — pure cosmetics, no state impact.
- **Forward fix**: adjust wording.
- **Triggers**: any develop-story spec fails, or `tsc`/serialized-state shape changes.

## Progress Tracking
- [x] Phase 1 — Audit & decide
- [x] Phase 2 — Tier A clarity pass
- [x] Phase 3 — Verify

## Implementation Record

**Implemented:** 2026-06-19 · **Status:** Ready for Review

### Summary
Tier A clarity pass over the generic `pipeline/` layer. Added clarifying comments at every generic
read site that consumes `state.resolvedStoryFile` on the task path, neutralised contained local
variables, and recorded the durable-field decision. Zero behaviour change; develop-story byte-equivalent
(`work-item-extension.ts` untouched, no agent-prompt string-literal text changed).

### What changed (12 files, comments + local identifiers only)
- **Clarifying comments + clean local renames** (`storyFileAbs`/`storyDirAbs`/`storyId`/`storyRelative`/
  `storyFileCloneRelative` → `workItem*`, keeping `state.*` fields and helper param keys verbatim):
  `detect-lite-mode-step.ts`, `resume-detector-gate-step.ts`, `create-pr-step.ts`, `finalise-step.ts`,
  `review-story-step.ts`, `review-skip-check-step.ts`, `develop-loop-body-step.ts`.
- **Clarifying comments only** (report-bootstrap / helper-key read sites): `skip-review-step.ts`,
  `create-branch-step.ts`, `commit-step.ts`.
- **`resolve-story.ts`**: documented that `deriveStoryBranch` is intentionally story-SPECIFIC (returns
  null for a task doc); generic derivation lives in `BranchStrategy.workItemBranch`.

### Scoping note — `qa-loop-body-step.ts` (deliberate, low-risk)
Its `let storyFileAbs/storyDirAbs/storyText` + `const storyId` thread through three resume-reassignment
branches and ~10 consumption sites, and double as the param names of the module-local helpers
`writeGateFile`/`writeStoryStatusInProgress`. Renaming them all would widen blast radius beyond the
"genuinely-local" Tier A boundary and create call-site/param mismatches. Per the task's explicit "lower
risk than a blind rename" guardrail, these were **annotated with clarifying comments** (read sites +
helper docstrings) rather than renamed. The bug-prevention value (the task's primary motivation) is
delivered by the comments. `develop-loop-body-step.ts` locals were single-assignment and cleanly
renamable, so they were renamed — hence the asymmetry.

### Durable-field decision (Phase 1 — DEFERRED, neither executed)
- **Decision: defer the durable-field change.** Tier A fully delivers readability + bug-prevention with
  no state-shape risk. `resolvedStoryFile` remains the single durable field.
- **Recommended path if ever pursued — Tier B′ (additive optional field):** add
  `resolvedWorkItemFile` to `work-item-extension.ts` as `z....optional()`, read at the generic sites as
  `resolvedWorkItemFile ?? resolvedStoryFile`, exactly mirroring `workItemBranch ?? storyBranch`
  (Story 15.2) and `reportBaseName` (Story 15.3). **Byte-equivalent under CR2** — a pre-reshape LibSQL
  snapshot deserializes cleanly because the field is optional/absent. Migration: write the new field
  wherever `resolvedStoryFile` is written today (Phase-0 `resolve-story` + `develop-task` alias), keep
  both populated for one release so in-flight resumes read either, then prefer the neutral field. No
  resume break, no CR1/CR2 violation.
- **Not recommended — Tier B (destructive rename):** removing `resolvedStoryFile` changes the persisted
  state shape, breaks develop-story byte-equivalence (CR1/CR2), and needs a state-resume migration.
  Tier B′ supersedes it.

### Verification
- `npx tsc --noEmit` → exit 0 (any missed local rename would be a compile error).
- `npm test` → 905 pass / 0 fail / 56 suites.
- `git diff -- src/mastra/pipeline/state/work-item-extension.ts` → empty (durable schema untouched).

### Files Summary (touched)
`src/mastra/pipeline/steps/`: detect-lite-mode-step.ts, resume-detector-gate-step.ts, create-pr-step.ts,
finalise-step.ts, review-story-step.ts, review-skip-check-step.ts, skip-review-step.ts,
create-branch-step.ts, commit-step.ts, resolve-story.ts ·
`src/mastra/pipeline/loops/`: develop-loop-body-step.ts, qa-loop-body-step.ts.

## Definition of Done - PASSED ✅

**Status:** ACCEPTED

### QA Report Summary
**QA Report**: `task.17.qa.1.develop-pipeline-task-path-terminology.md`
**Gate File**: `task.17.gate.1.develop-pipeline-task-path-terminology.yml`
**Gate Status**: ✅ PASS · **Quality Score**: 100/100

All Definition of Done criteria verified:

✅ **Success Criteria:** 5/5 met (comments at all generic read sites; locals neutralised; tests green; byte-equivalent; durable-field decision recorded)
✅ **Tests:** 905/905 full suite + 456/456 pipeline specs; `tsc --noEmit` clean
✅ **PR:** #213 → develop (open)
✅ **Documentation:** task doc updated (CHANGELOG N/A — internal refactor)
✅ **Security:** N/A — no security surface (comments + local identifiers only)
✅ **Compliance:** N/A
✅ **Byte-equivalence:** durable `work-item-extension.ts` empty diff; no agent-prompt literal changed

**Detailed Verification Log:** See `task.17.dod.1.develop-pipeline-task-path-terminology.md`.

**Task marked as ACCEPTED on:** 2026-06-19

## QA Artifacts (created by QA)

- QA report: `task.17.qa.1.develop-pipeline-task-path-terminology.md`
- Bug reports (if any): none
- Quality gate: `task.17.gate.1.develop-pipeline-task-path-terminology.yml`

## QA Testing Results

**QA Status**: PASS
**QA Engineer**: QA Engineer
**Testing Date**: 2026-06-19
**Quality Score**: 100/100
**Gate Decision**: PASS

### QA Report
- **Full Report**: [task.17.qa.1.develop-pipeline-task-path-terminology.md](./task.17.qa.1.develop-pipeline-task-path-terminology.md)
- **Gate File**: [task.17.gate.1.develop-pipeline-task-path-terminology.yml](./task.17.gate.1.develop-pipeline-task-path-terminology.yml)

### Test Coverage Summary
- **Tests Executed**: 905 full suite (0 fail) + 456 pipeline specs (0 fail)
- **Phases Verified**: 3/3
- **Critical Issues**: 0 (1 LOW, non-blocking)
- **NFR Status**: Security: PASS, Performance: PASS, Reliability: PASS, Maintainability: PASS

### Key Findings
Zero behaviour change; develop-story byte-equivalent (durable `work-item-extension.ts` empty diff); tsc clean. One LOW observation: `qa-loop-body` locals annotated rather than renamed (documented, intentional scope boundary).

## Next Steps
1. `/develop-task docs/tasks/task.17.develop-pipeline-task-path-terminology/task.17.develop-pipeline-task-path-terminology.md`

## Change Log
| Date | Change |
| --- | --- |
| 2026-06-19 | Task filed from develop-task workflow ↔ skill alignment review (finding L2). |
| 2026-06-19 | Reviewed (`task.17.review.1.*`): added Tier B′ additive-field decision option, corrected file count 15→12, noted `workItemBranch` sibling, linked GitHub #212. Status → Ready for Development. |
| 2026-06-19 | Implemented Tier A clarity pass (12 files: comments + contained local renames; durable schema untouched). Durable-field decision recorded (deferred; Tier B′ recommended if ever pursued). `tsc` clean, 905 tests pass. Status → Ready for Review. |
