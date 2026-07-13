---
id: task.22
title: "Consolidate the develop-story workflow under pipelines/ and neutralise the shared pipeline/ layer (mirror task.17)"
type: task
category: refactoring
priority: Low
status: accepted
created: 2026-06-20
updated: 2026-06-20
completed_date: 2026-06-20
assignee: unassigned
github_issue: 220
estimated_effort_hours: 5
risk_level: medium
epic: null
source-plan: "develop-story workflow ↔ /develop-story skill alignment review; structural-symmetry follow-up to task.17 (story-side); siblings: tasks 21, 23"
---

# Task 22: Consolidate develop-story under pipelines/ + neutralise the shared pipeline/ layer

**GitHub Issue**: [#220](https://github.com/Gamaroff/syntact/issues/220)
**Review**: ✅ All review recommendations from `task.22.review.1.layout-consolidation.md` implemented 2026-06-20 — task is Ready for Development.

> Source: the develop-story counterpart of the alignment review that produced tasks 14–20. Task 17
> neutralised story-centric terminology on the generic task path; this task finishes the symmetry on the
> story side — develop-story is the only pipeline still split across two directories, and the generic
> `pipeline/` layer still hosts story-specific code (`resolve-story.ts`, the story-shaped input default),
> the exact non-neutrality hazard task.17 fought.

## 1. Overview

**One-sentence description:** Move all develop-story workflow files into a single
`src/mastra/pipelines/develop-story/` directory (matching `pipelines/develop-task/`) and relocate the
story-specific code that still lives in the generic `src/mastra/pipeline/` layer into the develop-story
pipeline, so the shared layer becomes genuinely work-item-neutral.

**Scope:** A behaviour-preserving structural move + an import sweep. No logic change; durable state schema
untouched (task.17's byte-equivalence rule). The develop-task path must stay green (it shares the factory).

**Key deliverables:**

1. `src/mastra/workflows/develop-story/*` moved into `src/mastra/pipelines/develop-story/`, flattening the
   lone `steps/` subdirectory to match `pipelines/develop-task/`.
2. Story-specific code relocated out of the generic layer: `pipeline/steps/resolve-story.ts` and the
   story-shaped input default in `pipeline/state/input-schema.ts` → `pipelines/develop-story/`.
3. A clean import sweep — no dangling references to the old paths anywhere in `src/mastra` or specs.

**Expected outcome:** Both pipelines have the same one-directory layout, the generic `pipeline/` layer
holds only work-item-neutral infrastructure, and all tests/harnesses pass with byte-equivalent behaviour.

## 2. Motivation

### Current problems

1. **develop-story is split across two directories; develop-task is consolidated.**
   `pipelines/develop-story/` holds the descriptor/assembly (`develop-story-workflow.ts`,
   `story-descriptor.ts`, `story-agent-fragments.ts`, spec), while `workflows/develop-story/` holds
   `state.ts`, `steps/resolve-story-step.ts`, and five `*.harness.ts` files. `pipelines/develop-task/`
   holds **everything** in one directory. The split makes the story pipeline harder to navigate and is an
   accident of migration order, not a design intent.

2. **The generic `pipeline/` layer still hosts story-specific code.** `pipeline/steps/resolve-story.ts`
   is the story resolution helper, and `pipeline/state/input-schema.ts` carries a story-shaped input
   default (`storyRef`, `baseBranch: 'develop'`). develop-task already pulled its equivalents out into
   `pipelines/develop-task/{resolve-task.ts,input-schema.ts}`. Leaving the story versions in the shared
   layer is the precise non-neutrality task.17 set out to remove on the task side — story-specific names
   in generic code that hide story-only assumptions.

3. **Asymmetry blocks the task.23 dedup.** Collapsing the duplicated resolve logic (task.23) is cleaner
   once both resolve steps/helpers sit in symmetric, predictable locations.

### Benefits

1. **Navigability / symmetry** — one directory per pipeline, mirroring develop-task.
2. **A truly neutral shared layer** — `pipeline/` holds only work-item-agnostic infrastructure.
3. **Unblocks task.23** — the dedup operates on consolidated, symmetric files.

## 3. Technical Background

### Current state

```
src/mastra/pipelines/develop-story/   (descriptor/assembly)
  develop-story-workflow.ts
  develop-story-workflow.spec.ts
  story-descriptor.ts
  story-agent-fragments.ts

src/mastra/workflows/develop-story/   (state + resolve + harnesses)  ← to be merged
  state.ts
  steps/resolve-story-step.ts
  {review-clarifications,qa-clarifications,pre-finalise}-gate.harness.ts
  deny-teardown.harness.ts
  resume-represent.harness.ts

src/mastra/pipeline/steps/resolve-story.ts          ← story-specific in the generic layer
src/mastra/pipeline/state/input-schema.ts           ← story-shaped default in the generic layer

src/mastra/pipelines/develop-task/   (the consolidated reference layout)
  agents/  develop-task-workflow.ts  resolve-task-step.ts  resolve-task.ts
  state.ts  input-schema.ts  task-branch-strategy.ts  task-artifact-naming.ts  …
```

### Target state

```
src/mastra/pipelines/develop-story/
  develop-story-workflow.ts (+ .spec)  story-descriptor.ts  story-agent-fragments.ts
  state.ts  resolve-story-step.ts  resolve-story.ts  input-schema.ts
  {…}-gate.harness.ts  deny-teardown.harness.ts  resume-represent.harness.ts

src/mastra/workflows/develop-story/   ← removed
src/mastra/pipeline/                   ← work-item-neutral only (no resolve-story.ts; neutral input-schema)
```

> **Guardrail (task.17 byte-equivalence rule):** the durable composed state base
> (`pipeline/state/work-item-extension.ts`) and any persisted field names are **untouched**. This task is
> a file move + import rewire only; no rename of serialised state.

## 4. Scope

### In scope

- ✅ Move `workflows/develop-story/{state.ts, steps/resolve-story-step.ts, *.harness.ts}` →
  `pipelines/develop-story/` (flatten `steps/`).
- ✅ Move `pipeline/steps/resolve-story.ts` → `pipelines/develop-story/resolve-story.ts`.
- ✅ Extract the story-shaped input default from `pipeline/state/input-schema.ts` into
  `pipelines/develop-story/input-schema.ts` (mirror `pipelines/develop-task/input-schema.ts`); leave the
  generic layer neutral (or remove the story default if nothing generic depends on it).
- ✅ Update every importer: agent/workflow registration (`src/mastra/index.ts` or equivalent), the factory
  wiring, descriptor, specs, and harnesses.
- ✅ Keep behaviour byte-equivalent; verify develop-task path remains green.

### Out of scope

- ❌ The resolve-step/helper **deduplication** itself (task.23 — runs after this move).
- ❌ Any rename of persisted state fields or change to `work-item-extension.ts`.
- ❌ The skill documentation (task.21).
- ❌ Any logic change to resolution, gates, loops, or the factory spine.
- ❌ The pre-existing, deliberately-out-of-scope coupling from the generic layer to **other** work-item
  subtrees: `pipeline/state/work-item-extension.ts` imports `agents/develop-story/qa-gate-output.ts`, and
  `pipeline/workspace/cleanup.ts` imports `tools/develop-story/implementation-report.ts`. These live in
  `agents/` and `tools/`, not the `pipeline/` story code this task neutralises; they are defended in
  `work-item-extension.ts`'s own comments. This task does not achieve *total* neutrality — only removes
  story code from the `pipeline/` layer itself.

## 5. Breaking Changes

**None to runtime behaviour or persisted state.** Internal module paths change; all importers are updated
in the same change. Develop-task and develop-story share `createDevelopPipeline`, so the move must be
byte-equivalent for both — verified by the existing harnesses + specs.

## 6. Implementation Plan

### Phase 1 — Map the blast radius (Risk: Low)

**Files:** none (investigation; record in the implementation report).

- [ ] `git grep -n "workflows/develop-story"`, `git grep -n "pipeline/steps/resolve-story"`, and grep for
  the moved symbol names across `src/mastra`, specs, and harness runners. Enumerate every importer.
- [ ] Confirm what (if anything) in the generic layer depends on the story-shaped input default before
  relocating it.

### Phase 2 — Consolidate develop-story into pipelines/ (Risk: Medium)

**Files:** `src/mastra/pipelines/develop-story/**`, `src/mastra/workflows/develop-story/**` (removed).

- [ ] Move `state.ts`, `steps/resolve-story-step.ts` (→ `resolve-story-step.ts`, flattened), and the five
  `*.harness.ts` files into `pipelines/develop-story/`.
- [ ] Update relative imports inside the moved files.
- [ ] Remove the now-empty `workflows/develop-story/` directory.

### Phase 3 — Neutralise the generic layer (Risk: Medium)

**Files:** `src/mastra/pipeline/steps/resolve-story.ts` + `resolve-story.spec.ts` (both moved),
`src/mastra/pipeline/state/input-schema.ts`,
`src/mastra/pipelines/develop-story/{resolve-story.ts,resolve-story.spec.ts,input-schema.ts}`.

- [ ] Move `resolve-story.ts` **and its co-located `resolve-story.spec.ts`** into `pipelines/develop-story/`
  (test-co-location-enforcer: specs travel with their source); keep shared deps imported from the
  generic layer (`tools/develop-story/story-status.ts` for the helper; `ResolveFsOps`, `matchGlob`,
  `globToRegExp` for any resolve plumbing) and fix the spec's relative import to the moved source.
- [ ] Extract the story-shaped input default into `pipelines/develop-story/input-schema.ts`; leave
  `pipeline/state/input-schema.ts` neutral (or delete the story default if unused generically).

### Phase 4 — Import sweep + verification (Risk: Low)

**Files:** all importers (registration, factory, descriptor, specs, harnesses).

- [ ] Update every importer found in Phase 1.
- [ ] `git grep` shows zero references to `workflows/develop-story` or `pipeline/steps/resolve-story`.
- [ ] `npm run typecheck && npm run lint && npm test` green; run develop-story harnesses + spec; confirm
  develop-task path green.

## 7. Files Summary

### Moved / Modified

1. `src/mastra/workflows/develop-story/*` → `src/mastra/pipelines/develop-story/*` (state, resolve step,
   harnesses; `steps/` flattened).
2. `src/mastra/pipeline/steps/resolve-story.ts` **and `resolve-story.spec.ts`** →
   `src/mastra/pipelines/develop-story/{resolve-story.ts,resolve-story.spec.ts}`.
3. `src/mastra/pipeline/state/input-schema.ts` — the `developStoryInputSchema` default (`storyRef`,
   `baseBranch: 'develop'`, `approvalGates`, …) extracted to
   `src/mastra/pipelines/develop-story/input-schema.ts`; generic schema left neutral.
4. Importers to rewire (from Phase 1 grep). Note the sweep reaches **generic-layer test files**, not just
   the develop-story tree:
   - **App/registration:** `src/mastra/index.ts` (already imports the workflow from `pipelines/develop-story/`
     — verify, no path change expected), `story-descriptor.ts`.
   - **Generic-layer harnesses importing develop-story state:** `pipeline/gates/approval-gate-step.harness.ts`,
     `pipeline/gates/approval-transport.harness.ts`, `pipeline/gates/on-halt-gate-step.harness.ts`,
     `pipeline/workspace/resume-run.harness.ts`.
   - **Generic-layer specs importing develop-story state:** `pipeline/state/pipeline-state.spec.ts`
     (plus any of `pipeline/gates/approval-gates.spec.ts`, `pipeline/gates/payloads/pre-finalise-payload.spec.ts`,
     `pipeline/steps/detect-lite-mode.spec.ts` that resolve the moved symbols — confirm in Phase 1).
   - **Note:** `create-develop-pipeline.ts`, `work-item-extension.ts`, `tracker/resolve-tracker.ts`,
     `workspace/cleanup.ts` reference `workflows/develop-story` only in **comments / `agents/` / `tools/`
     paths** — they are **not** importers of the moving files and need no import change (touch comments only
     if desired).

### Removed

5. `src/mastra/workflows/develop-story/` (directory).

### Reference only (no change)

- `src/mastra/pipelines/develop-task/` — the target layout being mirrored.
- `src/mastra/pipeline/state/work-item-extension.ts` — durable state base (must stay untouched).

## 8. Testing Strategy

- **Typecheck/lint:** `npm run typecheck && npm run lint` (per `biome-config-gotchas`).
- **Unit/spec:** `npm test` — `develop-story-workflow.spec.ts` and all co-located specs.
- **Harness:** run the five develop-story `*.harness.ts` via `npm run harness` (per `harness-runner-needs-tsx`).
- **Grep gate:** `git grep` returns no dangling old-path references.
- **Regression:** develop-task suite green (shared factory) — proves byte-equivalence.

## 9. Success Criteria

### Functional

- [x] All develop-story files live under `src/mastra/pipelines/develop-story/`; `workflows/develop-story/`
  is removed.
- [x] `pipeline/steps/resolve-story.ts` and the story-shaped input default no longer live in the generic
  layer; the generic `pipeline/` layer's **production code** is work-item-neutral. (Scoped to production
  code: generic-layer harnesses/specs — `pipeline/gates/*.harness.ts`, `pipeline/state/pipeline-state.spec.ts`,
  `pipeline/workspace/resume-run.harness.ts` — may still import a concrete pipeline's state as a test
  fixture; this move only rewires their import paths, it does not relocate them.)
- [x] No dangling imports (`git grep` clean for the old paths).

### Code Quality

- [x] `npm run typecheck`, `npm run lint`, `npm test` all green; develop-story harnesses pass.

### Migration

- [x] Durable state schema unchanged; no persisted-field renames.
- [x] develop-task path byte-equivalent (shared factory) — its suite stays green.

## 10. Risk Assessment

### Medium risk

**1. Missed importer → broken build.**
- Probability: Medium. Impact: Medium.
- Mitigation: Phase 1 exhaustive `git grep`; typecheck is a hard gate; grep-clean success criterion.

**2. Accidental behaviour change while relocating the generic input default.**
- Probability: Low–Medium. Impact: Medium.
- Mitigation: relocate the default verbatim; if anything generic depended on it, keep a neutral default in
  place; develop-task + develop-story suites both gate the change.

### Low risk

**3. Harness runner path assumptions.**
- Probability: Low. Impact: Low.
- Mitigation: run the harnesses explicitly post-move; fix any hard-coded paths in the runner.

## 11. Rollback Plan

- **Immediate (< 1h):** revert the move commit — pure structural change, no data migration.
- **Partial:** if only the generic-layer neutralisation regresses, revert Phase 3 and keep the Phase 2
  consolidation (independent).
- **Triggers:** any typecheck/test/harness failure that cannot be resolved by an import fix; any
  develop-task regression.

## Definition of Done - PASSED ✅

**Status:** ACCEPTED

**QA Report**: `task.22.qa.1.layout-consolidation.md` · **Gate File**: `task.22.gate.1.layout-consolidation.yml` · **Gate Status**: ✅ PASS (100/100)

All Definition of Done criteria have been verified:

✅ **Success Criteria:** 6/6 met (functional, code quality, migration)
✅ **Tests & PR:** PR #221 (→ develop); `npm test` 935/935; 12/12 touched pipeline harnesses; typecheck + lint green
✅ **Documentation:** task doc + in-code comments updated (CHANGELOG N/A — internal refactor)
✅ **Security:** PASS — credential-step changes are type-only; no secret leakage; NFR8 untouched
⚠️ **Compliance:** N/A — internal developer-tooling refactor
✅ **Migration:** durable state schema untouched; develop-task path byte-equivalent

**Detailed Verification Log:** See [task.22.dod.1.layout-consolidation.md](./task.22.dod.1.layout-consolidation.md).

**Task marked as ACCEPTED on:** 2026-06-20

## QA Testing Results

**QA Status**: PASS
**QA Engineer**: QA Engineer
**Testing Date**: 2026-06-20
**Quality Score**: 100/100
**Gate Decision**: PASS

### QA Report
- **Full Report**: [task.22.qa.1.layout-consolidation.md](./task.22.qa.1.layout-consolidation.md)
- **Gate File**: [task.22.gate.1.layout-consolidation.yml](./task.22.gate.1.layout-consolidation.yml)

### Test Coverage Summary
- **Tests Executed**: 935 (935 pass / 0 fail) + 12/12 touched pipeline harnesses
- **Phases Verified**: 4/4
- **Critical Issues**: 0
- **NFR Status**: Security: PASS, Performance: PASS, Reliability: PASS, Maintainability: PASS

### Key Findings
No issues identified. Behaviour-preserving structural move + import sweep: zero dangling imports, durable state schema untouched, both develop-story and develop-task paths byte-equivalent.

## Progress Tracking

- [x] Phase 1 — Map the blast radius
- [x] Phase 2 — Consolidate develop-story into pipelines/
- [x] Phase 3 — Neutralise the generic layer
- [x] Phase 4 — Import sweep + verification

## Change Log

| Date | Change |
| --- | --- |
| 2026-06-20 | Task filed from the develop-story workflow ↔ skill alignment review — story-side structural symmetry follow-up to task.17. Consolidates develop-story under `pipelines/develop-story/` and neutralises the shared `pipeline/` layer (relocate `resolve-story.ts` + story input default). Precedes task.23 (resolve dedup). |
| 2026-06-20 | Reviewed (`task.22.review.1.layout-consolidation.md`). Linked GitHub issue [#220](https://github.com/Gamaroff/syntact/issues/220). Applied review fixes: added co-located `resolve-story.spec.ts` to the move; enumerated generic-layer test importers (`pipeline/gates/*.harness.ts`, `pipeline/state/pipeline-state.spec.ts`, `pipeline/workspace/resume-run.harness.ts`) in Files Summary; scoped the "work-item-neutral" success criterion to production code (test fixtures may keep concrete-pipeline imports); noted the out-of-scope `agents/`/`tools/develop-story` residual coupling. Verified all structural claims against the live codebase (aligned). |
| 2026-06-20 | **Implemented (status → Ready for Review).** Phase 2: `git mv`'d `state.ts`, `resolve-story-step.ts` (flattened from `steps/`), and the five `*.harness.ts` into `pipelines/develop-story/`; removed `workflows/develop-story/`. Phase 3: moved `resolve-story.ts` + `resolve-story.spec.ts` into `pipelines/develop-story/`; relocated the story-shaped input default to a self-contained `pipelines/develop-story/input-schema.ts` and replaced the generic `pipeline/state/input-schema.ts` with a work-item-neutral `pipelineInputSchema`/`PipelineInput` (generic Phase -1/0 steps now type against `PipelineInput`; the factory falls back to the neutral schema and `storyDescriptor` supplies `developStoryInputSchema` explicitly via the 15.1 seam → runtime input schema byte-identical). Phase 4: rewired all importers (state ×8, resolve-story ×5, resolve-story-step ×1, input-schema test fixtures ×2) + comment/test-data path hygiene. Durable `work-item-extension.ts` untouched. Verification: `git grep` shows zero dangling imports for the old paths; `npm run typecheck`/`lint` green; `npm test` 935/935 pass; 12/12 touched pipeline harnesses pass; develop-task suite green (byte-equivalence). |
