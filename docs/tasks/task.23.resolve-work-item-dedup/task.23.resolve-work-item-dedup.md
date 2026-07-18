---
id: task.23
title: "Deduplicate the develop-task / develop-story resolve step + helper into a shared neutral module"
type: task
category: refactoring
priority: Low
status: accepted
created: 2026-06-20
updated: 2026-06-20
completed_date: 2026-06-20
assignee: unassigned
estimated_effort_hours: 5
risk_level: medium
epic: null
source-plan: "develop-story workflow ↔ /develop-story skill alignment review (no-duplication objective); depends on task.22; siblings: tasks 21–22"
github_issue: 222
pr_number: 223
---

# Task 23: Deduplicate the resolve step + helper into a shared neutral module

**GitHub Issue**: [#222](https://github.com/Gamaroff/syntact/issues/222)
**Review**: ✅ Critical + Important recommendations from `task.23.review.1.resolve-dedup.md` implemented 2026-06-20

> Source: the "ensure there is no duplication between develop-task-workflow and develop-story-workflow"
> objective of the develop-story alignment review. The pipeline spine, factory, steps, loops, and gates
> are already 100% shared via `createDevelopPipeline`; the **only** substantial remaining duplication is
> the work-item resolution path (resolve step + resolve helper), 65–80% copy-paste between the task and
> story sides. Runs **after** task.22 so both sides sit in symmetric, consolidated locations.

## 1. Overview

**One-sentence description:** Extract the shared scaffolding of the task/story resolve step and helper —
`walk()`, `escapeRegExp()`, the ref-classification / canonical-file / frontmatter-status structure — into
a single neutral module under the generic `pipeline/` layer, leaving only genuinely work-item-specific
behaviour in each pipeline's thin wrapper.

**Scope:** A behaviour-preserving refactor of resolution logic to a single source of truth, plus tests.
The six agent pairs are **explicitly not** merged (architectural constraint — see §4). Resolution
behaviour is byte-equivalent for both pipelines.

**Key deliverables:**

1. A new neutral module (e.g. `src/mastra/pipeline/steps/resolve-work-item-common.ts`) holding the shared
   helpers (`walk`, `escapeRegExp`), the fs-ops/glob primitives (`ResolveFsOps`, `matchGlob`,
   `globToRegExp` — **moved out of `develop-story/resolve-story.ts`**), and common ref-classification /
   canonical-file / status scaffolding.
2. `resolve-task*.ts` and `resolve-story*.ts` reduced to thin wrappers that supply only their work-item
   specifics and call the shared module — with the `develop-task → develop-story` cross-import
   **eliminated** (both pipelines import the neutral module instead).
3. Tests: `resolve-task.spec.ts` and the **existing** `resolve-story.spec.ts` stay green (extend the
   latter only if the slimming opens a coverage gap); unit tests cover the extracted common module.

**Expected outcome:** One source of truth for work-item resolution; the task/story resolvers differ only
where their semantics genuinely differ, eliminating the drift surface a 65–80% copy-paste creates.

## 2. Motivation

### Current problems

1. **Two near-duplicate resolve steps.** `pipelines/develop-task/resolve-task-step.ts` and the story
   resolve step share ~80% structure — identical `walk()`, `escapeRegExp()`, `realFsOps` pattern, and
   error-handling flow — differing only in which ids/paths they write and (task-side) a doc-heading
   publish and `reportBaseName`.

2. **Two near-duplicate resolve helpers.** `pipelines/develop-task/resolve-task.ts` and
   `pipelines/develop-story/resolve-story.ts` share structure: `classifyTaskRef` vs `classifyRef`,
   `isCanonicalTaskFile` vs `isCanonicalStoryFile`, `stripTrailingSlash`, the `unresolved(...)` factory,
   the `^---…---` frontmatter regex, and the status-gating switch in `resolveTaskRef` vs `resolveStoryRef`.
   NOTE: `walk()` and `escapeRegExp()` are **not** in these helper files — they are duplicated verbatim in
   the **-step.ts** files (see #1). And `ResolveFsOps` / `matchGlob` / `globToRegExp` are **not** already
   neutral: they are defined in `develop-story/resolve-story.ts` and the task side imports them **across
   the pipeline boundary** (`resolve-task.ts:2`, `resolve-task-step.ts:7`, `resolve-task.spec.ts:5`) — a
   `develop-task → develop-story` coupling this task removes.

3. **Copy-paste is a drift surface (the task.17 hazard).** A fix to resolution behaviour on one side can
   silently miss the other. Tasks 16–20 repeatedly hit "the fix lives in shared code so both inherit it";
   resolution is the one path where that is **not** yet true.

### Benefits

1. **Single source of truth** — resolution fixes apply to both pipelines at once (accuracy).
2. **Less code to maintain** — ~100+ duplicated lines collapse to one module (efficiency).
3. **Clear specificity boundary** — each wrapper documents exactly what is work-item-specific.

## 3. Technical Background

### Current state (after task.22 consolidation)

```
pipelines/develop-task/resolve-task-step.ts   ~80% shared structure with story resolve step
pipelines/develop-task/resolve-task.ts        ~65% shared with story resolve helper
pipelines/develop-story/resolve-story-step.ts  (moved here by task.22)
pipelines/develop-story/resolve-story.ts       (moved here by task.22; OWNS ResolveFsOps/matchGlob/globToRegExp)

cross-pipeline coupling (to REMOVE):
  develop-task imports ResolveFsOps/matchGlob/globToRegExp from develop-story/resolve-story.ts
  (resolve-task.ts:2, resolve-task-step.ts:7, resolve-task.spec.ts:5). These lived under pipeline/steps/
  pre-task.22; task.22 moved resolve-story.ts into pipelines/develop-story/, so they now sit on the STORY
  side — NOT yet in the neutral layer. This task moves them into the neutral module.
```

**Work-item-specific behaviour that must NOT be forced into one resolver:**

- **Task:** bare-number `/^\d+$/` → task id (not issue); gh-issue tightened to `#\d+`|URL; `.dod.` artifact
  exclusion in canonical-file detection; recursive `**/task.{id}.*.md` glob; emoji-prefixed status
  vocabulary (`normalizeTaskStatus` strips emoji); writes `taskId`/`taskDir`/`taskBranch`/`taskFile` +
  `reportBaseName`; publishes task doc headings on `requestContext`.
- **Story:** `epic:` precondition + parent-epic lookup; non-recursive glob; `readStoryStatus`; writes
  `storyId`/`epicId`/`storyBranch`/`epicBranch`/`storyFile`; no doc-heading publish.

### Target state

A neutral `resolve-work-item-common.ts` exposes the shared `walk` + `escapeRegExp`, the fs-ops/glob
primitives (`ResolveFsOps`, `matchGlob`, `globToRegExp`, moved off the story side), and a parameterised
classification/canonical-file/status scaffold (e.g. accepting predicates/patterns for the per-item rules
above). Each pipeline keeps a thin `resolve-{task,story}.ts` supplying its specifics and a thin
`resolve-{task,story}-step.ts`. Do not over-abstract: where semantics genuinely diverge, keep them in the
wrapper rather than forcing a single resolver with a tangle of flags.

## 4. Scope

### In scope

- ✅ Extract `walk()` + `escapeRegExp()` (currently duplicated verbatim in the two **-step.ts** files)
  into the neutral module.
- ✅ Extract the common ref-classification / canonical-file / frontmatter-status scaffolding, parameterised
  by the per-item rules in §3.
- ✅ **Move** `ResolveFsOps`, `matchGlob`, `globToRegExp` out of `develop-story/resolve-story.ts` into the
  neutral module and **repoint both pipelines** at it — eliminating the `develop-task → develop-story`
  import (do not re-introduce copies).
- ✅ Reduce `resolve-task*.ts` / `resolve-story*.ts` to thin wrappers.
- ✅ Tests: keep `resolve-task.spec.ts` and the **existing** `resolve-story.spec.ts` green (extend story
  coverage only if slimming opens a gap); unit-test the common module.

### Out of scope

- ❌ **Merging the six agent pairs** (review/develop/qa/qa-fix/finalise/commit). They require distinct
  `id`s coexisting in the Mastra agent registry at module-load — an architectural constraint, not
  duplication to remove. (A non-exported `createPipelineAgent` boilerplate helper is possible but
  low-value; **defer / explicitly not in this task**.)
- ❌ Forcing a single resolver where task/story semantics genuinely differ (§3).
- ❌ The layout consolidation (task.22 — prerequisite) and the skill docs (task.21).
- ❌ Any change to `work-item-extension.ts` or persisted state.

## 5. Breaking Changes

**None.** Internal refactor; resolution behaviour byte-equivalent for both pipelines, gated by specs.

## 6. Implementation Plan

> Prerequisite: task.22 (both resolve steps/helpers consolidated under `pipelines/develop-{task,story}/`).

### Phase 1 — Diff the two resolve paths precisely (Risk: Low)

**Files:** none (investigation; record in the implementation report).

- [x] Line-diff `resolve-task-step.ts` vs `resolve-story-step.ts` and `resolve-task.ts` vs the story helper.
- [x] Catalogue exactly which blocks are identical (→ extract) vs work-item-specific (→ keep in wrapper),
  using §3 as the checklist.

### Phase 2 — Extract the neutral common module (Risk: Medium)

**Files:** new `src/mastra/pipeline/steps/resolve-work-item-common.ts` (+ spec).

- [x] Move `walk()` + `escapeRegExp()` verbatim **from the two `resolve-{task,story}-step.ts` files**.
- [x] Move `ResolveFsOps`, `matchGlob`, `globToRegExp` from `develop-story/resolve-story.ts` into the
  neutral module (these are the cross-imported deps today).
- [x] Extract the parameterised classification / canonical-file / status scaffold; accept the per-item
  rules (number→id vs issue, `.dod.` exclusion, recursive vs non-recursive glob, status reader) as
  arguments/predicates.
- [x] Keep the module `@mastra/core`-free / strip-types-safe (mirror the `qa-loop-diff.ts` pure-module
  pattern) so it loads in unit tests.

### Phase 3 — Slim the wrappers (Risk: Medium)

**Files:** `pipelines/develop-task/resolve-task*.ts`, `pipelines/develop-story/resolve-story*.ts`.

- [x] Rewrite each resolver to call the common module + supply only its specifics; preserve the exact
  written-field set and side-effects (task doc-heading publish, `reportBaseName`; story epic/branch
  derivation). _Step wrappers keep their identical write-sets + `setState`/`bail` flow untouched; only
  `walk`/`escapeRegExp`/`realFsOps` were swapped for `createRealFsOps(...)`._
- [x] **Repoint imports:** `resolve-task.ts` / `resolve-task-step.ts` / `resolve-task.spec.ts` and
  `resolve-story.ts` / `resolve-story-step.ts` / `resolve-story.spec.ts` import `ResolveFsOps` /
  `matchGlob` / `globToRegExp` from the neutral module. The `develop-task → develop-story` **pipeline**
  cross-import is severed (`grep -rn "develop-story/resolve-story" src/mastra/pipelines/develop-task` is
  empty). NB: the remaining `tools/develop-story/*` imports in the six agent files are the shared-tools
  layer (out of scope §4), not the develop-story pipeline.
- [x] Verify no behavioural drift (output fields, error messages, glob recursion, status normalisation)
  — existing resolver specs (which assert exact resolved files + halt-message regexes) stay green.

### Phase 4 — Tests + verification (Risk: Low)

**Files:** `resolve-task.spec.ts`, new `resolve-story.spec.ts`, `resolve-work-item-common.spec.ts`.

- [x] Keep `resolve-task.spec.ts` green (covers the task-only branches) — green, only the cross-import
  line repointed to the neutral module.
- [x] `resolve-story.spec.ts` (story-only branches: `epic:` precondition, parent-epic lookup, branch
  derivation) stays green — `matchGlob`/`ResolveFsOps` repointed; no new coverage gap opened by slimming.
- [x] Unit-test the extracted common module — new `resolve-work-item-common.spec.ts` covers `walk`,
  `escapeRegExp`, `globToRegExp`/`matchGlob`, `stripTrailingSlash`, `makeUnresolved`,
  `makeIsCanonicalFile`, `classifyStatusGate`, and `resolveCommonForm` (all six forms + FR21 + ambiguity)
  + `createRealFsOps` against a real temp dir.
- [x] `npm run typecheck && npm run lint && npm test` green (946 pass / 0 fail); develop-story +
  develop-task resume harnesses pass (3/3).

## 7. Files Summary

### Added

1. `src/mastra/pipeline/steps/resolve-work-item-common.ts` — neutral shared resolve scaffolding (helpers +
   fs-ops/glob primitives + parameterised classify/canonical/status scaffold).
2. `src/mastra/pipeline/steps/resolve-work-item-common.spec.ts` — unit tests for the shared module.

### Modified

3. `src/mastra/pipelines/develop-task/resolve-task.ts`, `resolve-task-step.ts`, `resolve-task.spec.ts` —
   slimmed to wrappers; imports repointed off `develop-story` onto the neutral module.
4. `src/mastra/pipelines/develop-story/resolve-story.ts`, `resolve-story-step.ts`, `resolve-story.spec.ts` —
   slimmed to wrappers; `ResolveFsOps` / `matchGlob` / `globToRegExp` moved out into the neutral module.
   The existing `resolve-story.spec.ts` (story-only branch coverage) is extended only if slimming opens a
   coverage gap.

### Reference only (no change)

- The six agent pairs — intentionally untouched (registry constraint).

## 8. Testing Strategy

- **Unit:** `npm test` — the new common-module spec + the resolver specs. Strip-types-safe common module
  so its unit tests run without `@mastra/core` (per `test-runner-strip-types-constraints`).
- **Behaviour-equivalence:** assert the task/story resolvers still emit the identical field set + side
  effects pre/post refactor (snapshot the written fields).
- **Harness:** develop-story + develop-task harnesses via `npm run harness` (per `harness-runner-needs-tsx`).
- **No performance test** — refactor + tests only.

## 9. Success Criteria

### Functional

- [x] `walk()`, `escapeRegExp()`, and the common classification/canonical-file/status scaffold live in one
  neutral module (`src/mastra/pipeline/steps/resolve-work-item-common.ts`); both resolvers call it.
- [x] `ResolveFsOps`, `matchGlob`, `globToRegExp` live in the neutral module; **no `develop-task →
  develop-story` pipeline import remains** (`grep -rn "develop-story/resolve-story"
  src/mastra/pipelines/develop-task` is empty). The literal `grep -rn "develop-story" …` is non-empty
  ONLY due to the `tools/develop-story/*` shared-tools imports in the six agent files — the shared-tools
  layer, explicitly out of scope (§4), not the develop-story pipeline.
- [x] The task/story resolvers retain their exact work-item-specific behaviour (§3) and written-field sets
  (step wrappers' `setState` write-sets + `bail`/`terminalReason` flow untouched; resolver specs green).
- [x] The six agent pairs are unchanged.

### Code Quality

- [x] `npm run typecheck`, `npm run lint`, `npm test` green; both pipelines' resume harnesses pass.
- [x] Net reduction in duplicated resolve lines (the two `walk`+`escapeRegExp`+`realFsOps` blocks ≈120
  lines collapse to two one-line `createRealFsOps(...)` calls; `globToRegExp`/`matchGlob`/`ResolveFsOps`/
  `stripTrailingSlash`/frontmatter-regex/`unresolved`/canonical-file/status-gate single-sourced); the
  common module is strip-types-safe (`node:fs`+`node:path` only, its own spec loads under strip-types).

### Migration

- [x] Resolution behaviour byte-equivalent for both pipelines (same resolved files, error messages, glob
  recursion, status normalisation — gated by the unchanged resolver specs); no persisted-state change.

## 10. Risk Assessment

### Medium risk

**1. Over-abstraction obscures work-item-specific behaviour.**
- Probability: Medium. Impact: Medium.
- Mitigation: keep genuinely divergent semantics in the wrappers (§3); the common module takes the rules
  as parameters rather than branching internally on a work-item flag.

**2. Subtle behavioural drift during extraction (glob recursion, status normalisation, written fields).**
- Probability: Low–Medium. Impact: Medium.
- Mitigation: Phase 1 precise diff; field-set snapshot assertions; both pipelines' suites + harnesses gate
  the change.

### Low risk

**3. Strip-types loader breakage if the common module pulls in `@mastra/core`.**
- Probability: Low. Impact: Low.
- Mitigation: keep the module pure (mirror `qa-loop-diff.ts`); its unit tests would catch a bad import.

**4. Incomplete import repoint leaves a dangling / broken cross-import.**
- Probability: Low. Impact: Low–Medium.
- Mitigation: the `grep -rn "develop-story" src/mastra/pipelines/develop-task` assertion + `npm run
  typecheck` (type-only imports break loudly under the strip-types runner).

## 11. Rollback Plan

- **Immediate (< 1h):** revert the refactor commit — resolvers return to their consolidated (task.22) state.
- **Partial:** keep the extracted helpers but revert a single wrapper if only one side regresses.
- **Triggers:** any resolve-spec / harness failure indicating a behavioural delta; any develop-task or
  develop-story regression.

## QA Testing Results

**QA Status**: PASS
**QA Engineer**: QA Engineer
**Testing Date**: 2026-06-20
**Quality Score**: 100/100
**Gate Decision**: PASS

### QA Report
- **Full Report**: [task.23.qa.1.resolve-dedup.md](./task.23.qa.1.resolve-dedup.md)
- **Gate File**: [task.23.gate.1.resolve-dedup.yml](./task.23.gate.1.resolve-dedup.yml)

### Test Coverage Summary
- **Tests Executed**: 946 (full suite) — 0 failures; resolve module specs 50/50
- **Phases Verified**: 4/4
- **Critical Issues**: 0
- **NFR Status**: Security: PASS, Performance: PASS, Reliability: PASS, Maintainability: PASS

### Key Findings
No critical issues identified. Behaviour byte-equivalent (resolver specs assert exact resolved files + halt-message regexes and stay green); `develop-task → develop-story` pipeline cross-import severed; both pipeline resume harnesses pass. Deployment APPROVED.

## Definition of Done - PASSED ✅

**Status:** ACCEPTED

All Definition of Done criteria verified:

✅ **Success Criteria:** All 7 met (Functional, Code Quality, Migration)
✅ **Tests:** 946 pass / 0 fail; resolve module specs 50/50; develop-task + develop-story resume harnesses pass
✅ **PR:** #223 → develop
✅ **Quality:** typecheck clean, lint clean (exit 0); net reduction in duplicated lines; `@mastra/core`-free / strip-types-safe neutral module
✅ **Security Review:** N/A → PASS (no credential/auth surface)
✅ **Compliance Review:** N/A → PASS (internal refactor)
✅ **Behaviour:** byte-equivalent — resolver specs assert exact resolved files + halt-message regexes and stay green

**QA Gate:** `task.23.gate.1.resolve-dedup.yml` (PASS, 100/100)
**Detailed Verification Log:** [task.23.dod.1.resolve-dedup.md](./task.23.dod.1.resolve-dedup.md)

**Task marked as ACCEPTED on:** 2026-06-20

## Progress Tracking

- [x] Phase 1 — Diff the two resolve paths precisely
- [x] Phase 2 — Extract the neutral common module
- [x] Phase 3 — Slim the wrappers
- [x] Phase 4 — Tests + verification

## Change Log

| Date | Change |
| --- | --- |
| 2026-06-20 | Task filed from the develop-story workflow ↔ skill alignment review — the "no duplication" objective. Collapses the 65–80% task/story resolve step+helper copy-paste into a neutral shared module; explicitly defers the six-agent merge (registry constraint). Depends on task.22 (consolidated layout). |
| 2026-06-20 | Review `task.23.review.1.resolve-dedup.md` (GitHub #222 linked). Applied C1 (re-scoped: `ResolveFsOps`/`matchGlob`/`globToRegExp` live in `develop-story/resolve-story.ts` post-task.22 and are cross-imported by the task side — now moved into the neutral module + cross-import severed; updated §1/§3/§4/§6 Phase 2–3/§7/§9/§10), I1 (corrected `walk()`/`escapeRegExp()` attribution to the **-step.ts** files; glob helpers are a story-side single definition, not inline helper dup), I2 (`resolve-story.spec.ts` already exists → reclassified from Added to Modified). |
| 2026-06-20 | Implemented all 4 phases. Added neutral `src/mastra/pipeline/steps/resolve-work-item-common.ts` (+ spec) holding `ResolveFsOps`, `globToRegExp`/`matchGlob`, `walk`/`escapeRegExp`/`createRealFsOps`, `stripTrailingSlash`, `FRONTMATTER_RE`, `makeUnresolved`, `makeIsCanonicalFile`, `resolveCommonForm` (six shared ref-forms, parameterised by `noun`/`isCanonical`), and `classifyStatusGate`. Slimmed `resolve-{task,story}.ts` to thin wrappers (task keeps only the `bare-id` form + registry cross-check; story keeps `epic:` precondition + parent-epic lookup) and `resolve-{task,story}-step.ts` to one-line `createRealFsOps(...)` calls. Severed the `develop-task → develop-story` pipeline cross-import; repointed task + story specs at the neutral module. Behaviour byte-equivalent (resolver specs unchanged & green). Status → ready-for-review. typecheck/lint/test (946 pass) + both resume harnesses green. |
