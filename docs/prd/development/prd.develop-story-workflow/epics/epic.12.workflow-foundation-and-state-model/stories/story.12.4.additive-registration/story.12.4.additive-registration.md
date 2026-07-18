---
epic: epic.12.workflow-foundation-and-state-model
epic_number: 12
story_number: 4
title: "Additive registration"
status: "accepted"
priority: "Medium"
completed_date: 2026-06-10
prd_source: "docs/prd/development/prd.develop-story-workflow/prd.develop-story-workflow.md (relative Story 1.4)"
story_type: "registration / composition wiring"
risk_level: "low"
estimated_effort_hours: 2
created: 2026-06-11
updated: 2026-06-11
dependencies:
  - story.12.1.workflow-skeleton-and-state-schema
github_issue: 127
---

# Story 12.4: Additive registration

| Field | Value |
|-------|-------|
| GitHub Issue | [#127](https://github.com/Gamaroff/syntact/issues/127) |
| Parent Epic | [#48](https://github.com/Gamaroff/syntact/issues/48) |

> **As-built record.** This story's deliverable — registering `developStoryWorkflow` additively in
> `src/mastra/index.ts` alongside the existing `weatherAgent` composition — was implemented **out of
> numeric order** by **Story 10.1** (commit `b390a0c`, PR #103, 2026-06-10) when the control-flow epic
> shipped the linear `.then()` spine ahead of this foundation. The registration line is live at
> [`src/mastra/index.ts:48`](../../../../../../../../src/mastra/index.ts). This document is the
> retroactive as-built record, written to match the epic's `✅ Complete` status — there is no pending
> implementation. The strongest validation is that the workflow has resolved cleanly from the Mastra
> instance in every subsequent epic's green build [Source: epic §Story 12.4; epic §Story-Completion].

## Status

accepted

**Review**: No separate review report — the registration was reviewed as part of Story 10.1 (PR #103,
review report `story.10.1...`, accepted). CR1/NFR5 (existing composition loads/runs unchanged) verified
at merge: `tsc --noEmit` clean, 441/441 tests pass, `mastra build` ok [Source: commit b390a0c message].

## Definition of Done - PASSED ✅

**Status:** ACCEPTED

All Definition of Done criteria verified:

✅ **Acceptance Criteria:** `developStoryWorkflow` registered additively in `src/mastra/index.ts` via a
new `workflows: { developStoryWorkflow }` constructor key, alongside the untouched `weatherAgent`
composition; CR1/NFR5 verified — the `weatherAgent` / `weather-tool` / composite-store / `PinoLogger` /
`Observability` / `MastraEditor` composition loads and runs unchanged.
✅ **Integration Verification:** existing workflows unaffected (there were none before this line, so the
key is purely additive); `tsc --noEmit` clean (IV2); the workflow resolves from the Mastra instance.
✅ **Documentation:** the registration is annotated in-code with a `// Story 10.1 …` marker; this
as-built record completes the epic's story-doc set.

**Story marked as ACCEPTED on:** 2026-06-10 *(Story 10.1 merge — registration shipped)*

## Story

**As a** workflow author,
**I want** the workflow (and, as later epics land, agents/tools) registered additively in `index.ts`,
**so that** the spine is reachable from Mastra without disturbing the existing composition.

## Acceptance Criteria

1. **Given** the committed `developStoryWorkflow` skeleton, **when** registration is wired in
   `src/mastra/index.ts`, **then** the workflow (and later agents/tools) are registered **additively**
   alongside the existing `weatherAgent` composition.
2. **And** CR1 / NFR5 are verified — the existing `weatherAgent` / `weather-tool` / composite-store /
   `PinoLogger` / `Observability` / `MastraEditor` composition loads and runs unchanged.

**Integration Verification (from epic):**

- IV1: existing workflows are unaffected (the `workflows` key is new — `developStoryWorkflow` is the
  first and only entry).
- IV2: `tsc --noEmit` is clean.
- IV3: the workflow resolves from the Mastra instance.

## Tasks / Subtasks

> Detailed wiring reference: [story.12.4.plan.additive-registration.md](story.12.4.plan.additive-registration.md)
>
> All tasks are checked because this is an as-built record of completed, accepted work. Each task lists
> the **as-built proof** — the live registration in shipped code.

- [x] **Task 1: Register `developStoryWorkflow` additively in the composition root (AC: 1)**
  - [x] Import the committed workflow — *as-built:* `import { developStoryWorkflow } from './workflows/develop-story/develop-story-workflow';` [Source: src/mastra/index.ts:22]
  - [x] Add a new `workflows:` constructor key (the repo had **zero** workflows before this) carrying `developStoryWorkflow` — *as-built:* `workflows: { developStoryWorkflow },` with the `// Story 10.1 — …registered additively (IV2)` marker [Source: src/mastra/index.ts:47-48]
  - [x] Do **not** mutate the existing `agents` / `scorers` / `storage` / `logger` / `observability` / `editor` entries when adding the key (additive only) — *as-built:* the `Mastra({...})` argument gains one key; the `weatherAgent` composition is byte-for-byte unchanged [Source: commit b390a0c diff — `src/mastra/index.ts | 3 +` (insertions only)]

- [x] **Task 2: Verify CR1 / NFR5 — existing composition loads/runs unchanged (AC: 2; IV1, IV3)**
  - [x] `tsc --noEmit` clean after the additive key (IV2) — *as-built:* recorded green at merge [Source: commit b390a0c message — "tsc --noEmit clean (IV3); 441/441 tests pass; mastra build ok"]
  - [x] Existing `weatherAgent` / `weather-tool` / composite-store / `PinoLogger` / `Observability` / `MastraEditor` composition loads and runs unchanged (CR1/NFR5) — *as-built:* none of those constructor entries changed in the diff [Source: src/mastra/index.ts:29-90; epic §Compatibility Requirements]
  - [x] The workflow resolves from the Mastra instance (IV3) — *as-built:* every Epic 7–11 story that attached real steps to the spine builds and runs against the registered workflow [Source: epic §Story 12.4; sibling story DoDs]

## Dev Notes

### Previous Story Insights

This story sits **last** in Epic 12's logical sequence (12.1 skeleton → 12.2 resolve → 12.3 lite-mode →
**12.4 registration**), but its work shipped **first in wall-clock time** — Story 10.1 registered the
spine the moment it committed the skeleton, because a workflow Mastra can't resolve is useless to the
dependent epics that shipped ahead of this foundation [Source: epic §Implementation-state reconciliation;
epic §Sequencing]. It depends only on **12.1** (the committed `developStoryWorkflow` skeleton must exist
to be imported) — there is no forward dependency [Source: epic §Story Flow].

### Architecture & Mechanism (what "additive registration" means here)

`src/mastra/index.ts` is the **single composition root** — one `new Mastra({...})` call that the whole app
resolves from. "Additive" means later epics extend the *constructor argument* with new keys (or new entries
in existing object keys) **without mutating** what's already there, so existing surfaces keep loading
unchanged (CR1/NFR5) [Source: src/mastra/index.ts:26-29 in-code comment]. Story 12.4's specific addition is
the **`workflows` key itself** — the repo had no workflows before, so this is the first and only entry:

```ts
// Story 10.1 — the develop-story linear `.then()` spine, registered additively (IV2).
workflows: { developStoryWorkflow },
```

[Source: src/mastra/index.ts:47-48]

Note the AC's parenthetical — "(and, as later epics land, agents/tools)". That broader additive pattern is
**also** visible in the same file: the develop-story reasoning agents (`reviewAgent`, `developAgent`,
`qaStoryAgent`, `qaFixAgent`, `finaliseAgent`, `commitAgent`) and the seven Story 9.7 analysis agents were
each added as new entries in the existing `agents` object, again without disturbing `weatherAgent`
[Source: src/mastra/index.ts:9-21, 30-46]. Those agent additions belong to Epics 9/10; Story 12.4's own
deliverable is specifically the **workflow** registration line.

### Data Models

No data model is created by this story — it is composition wiring. The `developStoryStateSchema` it makes
reachable is defined in Story 12.1 (`state.ts`) and extended by Story 10.1 [Source: src/mastra/workflows/develop-story/state.ts].

### File Locations

- **Modified (one file):** `src/mastra/index.ts` — added the `import { developStoryWorkflow }` line and the
  `workflows: { developStoryWorkflow }` constructor key (3 insertions, no deletions) [Source: commit b390a0c diff — `src/mastra/index.ts | 3 +`].
- **No source files added by this story** — the workflow it registers lives at
  `src/mastra/workflows/develop-story/develop-story-workflow.ts` (Story 12.1 / 10.1) [Source: src/mastra/index.ts:22].

### Testing

- Registration is verified by the project's **type-check + build gate**, not a dedicated unit test:
  `tsc --noEmit` must stay clean with the additive key, and `mastra build` must succeed — both recorded
  green at the Story 10.1 merge [Source: commit b390a0c message]. This matches the epic-wide IV
  ("`tsc --noEmit` clean; existing composition loads/runs unchanged") [Source: epic §Epic-wide IV].
- **Strip-types note:** `@mastra/core` (and therefore `index.ts`) does not load under
  `node --experimental-strip-types`, so the composition root is verified by `tsc`, not `node:test`
  [Source: docs/architecture/concepts/coding-standards.md; project memory — test-runner-strip-types-constraints].
- The standing functional proof is **IV3**: every downstream story that resolves `developStoryWorkflow`
  from the Mastra instance and runs it re-confirms the registration is live [Source: epic §Story 12.4].

### Manual Testing Steps

**Prerequisites**: Repo deps installed; Node ≥22.13.

**Navigation Path** (headless — the verification is a build + a Studio render):

1. `npx tsc --noEmit` from the repo root.
2. `mastra dev` → open Mastra Studio.

**Verification Steps**:

- **AC1 (additive registration):** open `src/mastra/index.ts`; confirm the `workflows: { developStoryWorkflow }`
  key (line ~48) and the matching `import` (line ~22) are present, and that the `agents` / `scorers` /
  `storage` / `logger` / `observability` / `editor` entries are unchanged from before.
- **AC2 / CR1 / NFR5 (existing composition unchanged):** in Studio, confirm **Weather Agent** still loads
  and answers a prompt; the composite store, logger, observability, and editor still initialise (no
  startup error in the `mastra dev` logs).
- **IV2 (clean type-check):** `npx tsc --noEmit` exits 0.
- **IV3 (workflow resolves):** in Studio, confirm **developStoryWorkflow** appears in the Workflows list and
  renders its step graph — i.e. it resolves from the registered Mastra instance.

**Edge Cases / Key Risks**:

- **Non-additive edit risk** — the whole point is additivity. Any future change to this file must keep the
  `weatherAgent` composition intact (CR1/NFR5); only add keys/entries, never mutate existing ones.
- **Import path** — the workflow is imported by relative path; a move of `develop-story-workflow.ts` breaks
  the registration at compile time (caught by `tsc`).

### Rollback Plan

- **What to revert:** the two added lines in `src/mastra/index.ts` — the `import { developStoryWorkflow }`
  statement (line 22) and the `workflows: { developStoryWorkflow }` constructor key (line 48).
- **Revert steps:** delete those two lines (or `git revert` the `index.ts` hunk of `b390a0c`). No
  migration, store, or shared-state change is involved.
- **Impact of rollback:** `developStoryWorkflow` becomes unreachable from the Mastra instance — the entire
  develop-story pipeline (Epics 7–11) loses its entrypoint. The `weatherAgent` composition is unaffected.
- **Rollback complexity:** **Trivial** (remove two additive lines). No data mutation, no migration.

### Technical Constraints

- **Additive only (CR1 / NFR5):** the registration must not alter the existing `weatherAgent` /
  composite-store / `PinoLogger` / `Observability` / `MastraEditor` composition [Source: epic §Compatibility Requirements].
- **Single composition root:** all registration happens in `src/mastra/index.ts`; no second `new Mastra(...)`
  [Source: src/mastra/index.ts:26-29 in-code comment].
- **ESM, ES2022, bundler resolution, `tsc --noEmit` (type-check only — the Mastra bundler emits)**
  [Source: docs/architecture/concepts/tech-stack.md §Languages].
- **ADR 0001:** registration wires the spine but adds no lifecycle mechanism — the engine owns lifecycle,
  tools/agents stay pure [Source: docs/architecture/decisions/adr.0001.pipeline-lifecycle-and-side-effect-ownership.md].

## Change Log

| Date       | Version | Description                                                                                          | Author   |
| ---------- | ------- | ---------------------------------------------------------------------------------------------------- | -------- |
| 2026-06-10 | 0.1     | `developStoryWorkflow` registered additively in `src/mastra/index.ts` (commit `b390a0c`, Story 10.1) | Dev      |
| 2026-06-11 | 1.0     | As-built story record created by Scrum Master (retroactive — matches epic ✅ Complete status)        | SM Agent |

## Dev Agent Record

### Agent Model Used

claude-opus-4-8[1m] (as-built record authoring); original registration shipped by Story 10.1 (2026-06-10).

### Debug Log References

- Registration site: `src/mastra/index.ts:22` (import), `:47-48` (`workflows` key).
- Merge-time verification (commit `b390a0c`): `tsc --noEmit` clean; 441/441 tests pass; `mastra build` ok.
- Diff scope: `src/mastra/index.ts | 3 +` — insertions only, no deletions (confirms additivity).

### Implementation Summary

Registered the committed `developStoryWorkflow` skeleton additively in the single composition root
(`src/mastra/index.ts`) by introducing a new `workflows: { developStoryWorkflow }` constructor key and its
import, leaving the existing `weatherAgent` / `weather-tool` / composite-store / `PinoLogger` /
`Observability` / `MastraEditor` composition unchanged (CR1/NFR5). Shipped by Story 10.1 ahead of this
foundation; verified clean at merge and continuously re-proven by every downstream epic that resolves the
workflow from the Mastra instance.

### Deferred Work

- None. As later epics land additional workflow-attached agents/tools, they extend this same composition
  root additively under the established pattern — but those additions belong to their own stories, not 12.4.

### File List

**Added:** none (this story doc + its plan file are the only artifacts of the as-built record).

**Modified:** `src/mastra/index.ts` (import + `workflows` constructor key — performed by Story 10.1, commit
`b390a0c`, not by this as-built record).

## QA Handoff

**Completed**: 2026-06-10
**Developer**: Dev (Story 10.1)
**Branch**: `feature/story.10.1.linear-then-spine`
**PR**: [#103](https://github.com/Gamaroff/syntact/pull/103)

### Summary of Changes

`developStoryWorkflow` registered additively in `src/mastra/index.ts` (new `workflows` key + import), with
the existing `weatherAgent` composition untouched. Shipped as part of the Story 10.1 linear-spine PR.

### Testing Instructions for QA

Re-run the verification in Dev Notes → Manual Testing Steps: `npx tsc --noEmit` exits 0; in Mastra Studio,
**developStoryWorkflow** renders its step graph (IV3) and **Weather Agent** still answers (CR1/NFR5).

### Areas Requiring Special Attention

- **Additivity** — confirm no existing constructor entry was mutated (diff is insertions-only).
- **Workflow resolution** — confirm the workflow actually resolves from the instance, not just that the
  import compiles.

### Known Limitations

- The registration is a single line; there is no automated regression test dedicated to it — its guard is
  the `tsc`/`mastra build` gate plus downstream stories resolving the workflow.

### QA Prerequisites Checklist

- [x] All acceptance criteria implemented (additive registration live at `index.ts:48`)
- [x] Unit tests written and passing (n/a — composition wiring; verified by `tsc`/`mastra build`)
- [x] Integration tests passing (if applicable) (441/441 at merge; downstream stories resolve the workflow)
- [x] Code review completed and approved (Story 10.1, PR #103)
- [x] PR merged to develop branch (PR #103, commit `b390a0c`)
- [x] No console.log statements or debugging code left in (registration is two declarative lines)
- [x] CI/CD pipeline passing (green at merge; downstream builds re-prove)

## QA Report

**QA Status**: ✅ PASS (registration accepted as part of Story 10.1 / PR #103; CR1/NFR5 + IV1–IV3 verified at merge)

## QA Testing Results

**QA Status**: ✅ PASS
**QA Engineer**: QA Engineer
**Testing Date**: 2026-06-11
**Quality Score**: 100/100
**Gate Decision**: PASS

Verification re-run via the `/develop-story` pipeline (PR #131) confirmed the as-built registration holds
today: `workflows: { developStoryWorkflow }` present at `src/mastra/index.ts:48`, existing `weatherAgent`
composition untouched (CR1/NFR5), `tsc --noEmit` clean (IV2). AC1/AC2 and IV1–IV3 all verified.

- **Full Report**: [story.12.4.qa.1.additive-registration.md](./story.12.4.qa.1.additive-registration.md)
- **Gate File**: [story.12.4.gate.1.additive-registration.yml](./story.12.4.gate.1.additive-registration.yml)

### Key Findings

No issues identified. Lite-mode review (direct tools only). Status left at `accepted` (already terminal).

## Bug Reports

### Open Bugs

[No open bugs]

### In QA Verification

[No bugs in verification]

### Closed Bugs

[No closed bugs]
