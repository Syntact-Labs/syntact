---
id: story.14.4.plan
title: "Implementation Plan: Define WorkItemDescriptor + createDevelopPipeline factory"
type: plan
story-ref: story.14.4.descriptor-and-factory.md
---

# Implementation Plan: `WorkItemDescriptor` + `createDevelopPipeline` factory

> Requirements and acceptance criteria: [story.14.4.descriptor-and-factory.md](story.14.4.descriptor-and-factory.md)

## Overview

Introduce two new abstractions in the generic `pipeline/` layer — the `WorkItemDescriptor` contract
(`pipeline/descriptor/`) and the `createDevelopPipeline(descriptor)` factory (`pipeline/factory/`) — and
re-express the existing `developStoryWorkflow` as `createDevelopPipeline(storyDescriptor)` from a new
`pipelines/develop-story/` descriptor layer. The factory must reproduce the spine currently inline in
`workflows/develop-story/develop-story-workflow.ts` **byte-equivalently**, sourcing only the
work-item-specific pieces (resolve step, branch/artifact naming, status lifecycle, write surface, the six
agents) from the descriptor. The proof is the 56 specs + 12 harnesses passing with **assertions unedited**
and `tsc --noEmit` clean. This plan proposes the concrete design; sub-decisions the source docs do not
settle are flagged **(confirm)** — the byte-equivalence oracle (the harnesses) arbitrates.

This plan assumes Stories 14.1–14.3 are merged (the `pipeline/{state,workspace,tools,tracker,gates,loops}`
subsystems exist). If they are not yet landed at implementation time, **stop** and sequence them first —
14.4 cannot satisfy its layering invariant against the pre-extraction `develop-story/` tree.

## Task-by-Task Implementation Guide

### Task 1: Define the `WorkItemDescriptor` contract

**Files to create:**
- `src/mastra/pipeline/descriptor/work-item-descriptor.ts` — the contract (type, plus a zod schema for the
  pure-data fields if it aids validation). No import of `pipelines/` or any story module.

**Proposed shape** (types abstracted from the current story-specific sources — adjust the exact field types
to what the factory actually needs; do not over-specify beyond the FR2 names):

```ts
import type { Step } from '@mastra/core/workflows';
import type { Agent } from '@mastra/core/agent';

export interface WorkItemDescriptor {
  /** Discriminant: 'story' here; 'task' is prd.B / Epic 15. */
  kind: 'story' | 'task';

  /** How this work item names its artifacts (implementation report, co-located docs). */
  artifactNaming: {
    /** e.g. (epicId, storyId) => `story.${epicId}.${storyId}.implementation.1.md` */
    report: (ids: { epicId: string; storyId: string }) => string;
    // …any other named artifacts the resume gate / report tools resolve
  };

  /** How epic/story branches are derived (mirrors deriveStoryBranch + ensureBranches today). */
  branchStrategy: {
    /** e.g. story file path => `feature/story.${e}.${s}.${name}` */
    workItemBranch: (resolvedFile: string) => string;
    // epic branch derivation if the descriptor owns it
  };

  /** The status vocabulary the develop-loop exit predicate / status audit recognise. */
  statusLifecycle: {
    /** ordered or set of recognised statuses; the terminal "ready for review"/"done" signals */
    // shape (confirm) — see Task 2 statusLifecycle wiring
  };

  /** FR6 write-surface rules — which doc sections agents may write; writes confined to workingDir. */
  writableSections: string[]; // (confirm exact shape — 14.5 consumes the per-agent rule text)

  /** Phase 0 resolve step (story-ref → storyFile/storyDir/epicId/storyId/epicBranch). */
  resolveStep: Step;

  /** The six pipeline agent roles. In 14.4 these are the existing hand-authored agents (14.5 templatises). */
  agents: {
    review: Agent;
    develop: Agent;
    qa: Agent;
    qaFix: Agent;
    finalise: Agent;
    commit: Agent;
  };
}
```

**Why these types:** each field is the *abstraction of an existing behaviour*, not a new capability —
`artifactNaming` ⇐ `ensureReportForStory` (`tools/develop-story/implementation-report.ts`),
`branchStrategy` ⇐ `deriveStoryBranch` (`workflows/develop-story/steps/resolve-story.ts`) + `ensureBranches`
(`tools/develop-story/branch.ts`), `statusLifecycle` ⇐ `normalizeStatus`
(`tools/develop-story/story-status.ts`), `agents` ⇐ the six roles registered in `index.ts:9-14`.

**Strip-types note:** if the contract module carries co-located assertions, keep it relative-import-free.
If it only re-exports a type and a zod schema, a `.spec.ts` is optional — the contract is mostly exercised
through the factory + harnesses.

### Task 2: Build the `createDevelopPipeline(descriptor)` factory

**Files to create:**
- `src/mastra/pipeline/factory/create-develop-pipeline.ts`

**Exact responsibility:** reproduce the assembly in `develop-story-workflow.ts:90-152`. The factory's body
is the `createWorkflow({...}).then(...).branch(...).dountil(...).commit()` chain, but every step reference
is sourced from `pipeline/` (generic) or `descriptor` (work-item). Skeleton:

```ts
export function createDevelopPipeline(descriptor: WorkItemDescriptor) {
  // generic steps from pipeline/{workspace,gates,loops,tools}
  // …import rematerializeGateStep, parseRepoUrlStep, provisionStep, bindSandboxStep,
  //   resolveCredentialsStep, resolveTrackerStep, detectLiteModeStep, resumeDetectorGateStep,
  //   createBranchStep, reviewSkipCheckStep, skipReviewStep, reviewStoryStep, createPrStep,
  //   finaliseStep, commitStep  ← all now generic / descriptor-driven
  // loop guards: shouldExitDevelopLoop, shouldExitQaLoop, MAX_ITER, MAX_QA_CYCLES from pipeline/loops

  const onFinish = async (r) => { await reportHooks.onFinish(r); await cleanupHooks.onFinish(r); };
  const onError  = async (e) => { await reportHooks.onError(e);  await cleanupHooks.onError(e);  };

  return createWorkflow({
    id: workflowIdFor(descriptor),           // ⇒ 'develop-story-workflow' for storyDescriptor (CR1) — (confirm sourcing)
    inputSchema: developStoryInputSchema,    // generic run-input contract
    outputSchema: pipelineOutputSchema,      // the {ok:true,commitHash}|{ok:false,blockingIssues} union
    stateSchema: stateSchemaFor(descriptor), // base.extend(descriptor story fields) — (confirm sourcing)
    options: { onFinish, onError },
  })
    .then(rematerializeGateStep)                          // Phase -1 (MUST be first)
    .then(asLinkedStep(parseRepoUrlStep))
    .then(asLinkedStep(provisionStep))
    .then(asLinkedStep(bindSandboxStep))
    .then(asLinkedStep(resolveCredentialsStep))
    .then(asLinkedStep(resolveTrackerStep))               // Phase 0
    .then(descriptor.resolveStep)                         // ← descriptor-supplied resolve (was resolveStoryStep)
    .then(detectLiteModeStep)
    .then(resumeDetectorGateStep)
    .then(createBranchStep /* uses descriptor.branchStrategy */) // Stage 1
    .then(reviewSkipCheckStep)                            // Stage 2a
    .branch([
      [async ({ state }) => state.reviewSkip === true, asLinkedStep(skipReviewStep)],
      [async ({ state }) => state.reviewSkip !== true, asLinkedStep(reviewStoryStep /* descriptor.agents.review */)],
    ])
    .dountil(asLinkedStep(developLoopBody /* descriptor.agents.develop */),
             async ({ state }) => shouldExitDevelopLoop(state))   // Stage 3
    .then(createPrStep)                                   // Stage 4
    .dountil(asLinkedStep(qaLoopBody /* descriptor.agents.qa/qaFix */),
             async ({ state }) => shouldExitQaLoop(state))         // Stages 5–6
    .then(finaliseStep /* descriptor.agents.finalise */)  // Stage 7
    .then(commitStep /* descriptor.agents.commit */)      // Stage 8
    .commit();
}
```

**Copy verbatim** (do NOT redesign): the `asLinkedStep` helper + its JSDoc rationale
(`develop-story-workflow.ts:70-88`), the total-partition `.branch` predicates (`:124-127`), the two
`.dountil` conditions destructuring `{ state }` (`:140,149`), the `onFinish`/`onError` composition order
(report before cleanup, `:48-62`), and the output schema (`:64-68`).

**Open sub-decisions (confirm during implementation):**
- **Workflow id (CR1).** Options: (a) `descriptor` carries an explicit `workflowId`; (b) factory maps
  `kind` → `${kind === 'story' ? 'develop-story' : 'develop-task'}-workflow`. (b) keeps the contract to the
  FR2 fields; (a) is more explicit. Either is fine as long as storyDescriptor ⇒ `develop-story-workflow`.
- **State schema sourcing.** The factory needs `developStoryStateSchema` (= base `.extend(story fields)`).
  Either the descriptor carries its state schema, or the factory composes `pipelineStateSchema.extend(...)`
  from a descriptor-supplied story-fields object. Prefer whichever keeps `developStoryStateSchema`
  byte-identical to today's composed shape (CR2).
- **Loop bodies (A vs B — see story Dev Notes § Decomposition).** Recommended **A**: generic body steps in
  `pipeline/loops/` parameterized by `descriptor.agents`, with story-flavoured analysis helpers staying
  where 14.3 placed them. Validate by running the develop/QA harnesses; if any assertion would need editing,
  fall back to **B** (descriptor-side body steps the factory wires).

### Task 3: Resolve the transitional state-genericisation seams (14.1/14.3)

**Files to modify (type-only):**
- `src/mastra/pipeline/gates/approval-gate-step.ts`
- `src/mastra/pipeline/gates/on-halt-gate-step.ts`

**Exact change:** replace
`import type { DevelopStoryState } from '../../workflows/develop-story/state'`
with the **base** pipeline state type from `pipeline/state/` (e.g.
`import type { PipelineState } from '../state'`). The gate fields these steps read — `approvalGates`,
`pendingApproval`, `approvalLog`, `suspendedFor`, `terminalReason` — are work-item-agnostic and belong to
the base schema (14.1). If any is still only in the story `.extend()`, **lift it to the base**
(additive-only, CR2) and confirm the composed `developStoryStateSchema` is byte-identical afterwards.

**Guardrails:** keep the imports `import type` (erased — preserves strip-types loading); `tsc --noEmit` is
the canary that every read field is present on the base type.

### Task 4: Author the `storyDescriptor`

**Files to create:**
- `src/mastra/pipelines/develop-story/story-descriptor.ts`

```ts
export const storyDescriptor: WorkItemDescriptor = {
  kind: 'story',
  artifactNaming: { report: ({ epicId, storyId }) => `story.${epicId}.${storyId}.implementation.1.md`, /* … */ },
  branchStrategy: { workItemBranch: deriveStoryBranch, /* epic branch derivation */ },
  statusLifecycle: { /* the vocabulary normalizeStatus recognises */ },
  writableSections: [ /* the FR6 story-doc sections agents may write */ ],
  resolveStep: resolveStoryStep,
  agents: { review: reviewAgent, develop: developAgent, qa: qaStoryAgent,
            qaFix: qaFixAgent, finalise: finaliseAgent, commit: commitAgent },
};
```

The descriptor layer MAY import these story-flavoured modules at their current paths (`resolve-story`,
the agents, the loop bodies if design B) — that is the allowed `pipelines/` → story direction.

### Task 5: Re-express `developStoryWorkflow`

**Files to create/relocate:**
- `src/mastra/pipelines/develop-story/develop-story-workflow.ts`:
  ```ts
  export const developStoryWorkflow = createDevelopPipeline(storyDescriptor);
  ```
  Move `develop-story-workflow.spec.ts` alongside it (import paths updated; assertions unedited).

**Files to modify (path-only):**
- `src/mastra/index.ts:22` — change the `developStoryWorkflow` import source to the new module; line 48's
  `workflows: { developStoryWorkflow }` is unchanged.

**Files to delete:**
- `src/mastra/workflows/develop-story/develop-story-workflow.ts` (no shim). Update any other importer.

### Task 6 & 7: Verify + gate

- `npm test` — 56 specs + 12 harnesses green, assertions unedited.
- `npx tsc --noEmit` — clean.
- `git grep -nE "from '.*(pipelines/|workflows/develop-story)'" src/mastra/pipeline/` → empty (layering).
- `git grep -n "DevelopStoryState" src/mastra/pipeline/gates/` → empty (Task 3 done).
- `git grep -n "workflows/develop-story/develop-story-workflow" src/mastra` → only the new path / no shim.
- Inspect the registered workflow id → `develop-story-workflow`.
- Run an end-to-end harness → identical artifacts, gate payloads, loop/halt outcomes (IV3).

## Key Patterns and References

- **Spine to reproduce:** `src/mastra/workflows/develop-story/develop-story-workflow.ts:90-152` — the
  authoritative assembly. The factory is a parameterized rewrite of exactly this.
- **Type-link relaxations:** `:70-88` (`asLinkedStep`/`LinkedStep`), `:124-127` (`.branch` partition),
  `:140,149` (`.dountil` conditions). Reproduce verbatim.
- **Hooks:** `:48-62` (report-then-cleanup `onFinish`/`onError`).
- **State base/extend:** `pipeline/state/` (14.1) + `workflows/develop-story/state.ts` composed schema.
- **Branch/artifact naming sources:** `resolve-story.ts` (`deriveStoryBranch`), `create-branch-step.ts`
  (`ensureBranches`), `implementation-report.ts` (`ensureReportForStory`).
- **Status vocabulary:** `tools/develop-story/story-status.ts` (`normalizeStatus`) read by
  `pipeline/loops/develop-loop-check.ts` (`shouldExitDevelopLoop`).
- **ADR 0001 invariants** — engine-owned lifecycle (the factory only assembles the graph), pure agents (no
  tracker/commit tool wired into `descriptor.agents`), idempotent single-owned side-effects (preserved).
- **Layering direction (the one hard rule):** `pipelines/` → factory → `pipeline/`, never reverse.

## Testing Approach

- **The assembly is harness-verified, not spec-verified.** `develop-story-workflow.spec.ts` exists but
  asserts only the strip-types-safe co-located helpers (`developStoryStateSchema`, `deriveStoryBranch`,
  `decideLiteMode`) — the `createWorkflow(...)` chain itself is `@mastra/core`-heavy and verified by
  `tsc --noEmit` (see the spec's own header comment, lines 3-7). The 8 develop-story harnesses
  (`approval-gate-step`, `on-halt-gate-step`, `approval-transport`, `pre-finalise-gate`,
  `qa-clarifications-gate`, `review-clarifications-gate`, `deny-teardown`, `resume-represent`) + the
  workspace harnesses (`resume-run`, `resume-gate`, `file-edit-tools`, `bug-report`) are the assembly's
  regression oracle. The spec moves with the workflow (imports re-pointed, assertions unedited); all pass
  with **assertions unedited**.
- **Byte-equivalence test:** if any harness needs a changed expectation to go green, the re-expression is
  not byte-equivalent — fix the factory, not the test.
- **`tsc --noEmit`** is the canary for the Task 3 state re-typing and for every new `../` import depth.
- **Strip-types:** the contract module stays loadable; the factory is wiring code exercised by harnesses,
  not a strip-types unit spec.
- **No new assertions are required by this story** — the win is that the existing suite proves the
  abstraction is behaviour-preserving. If the Decomposition (A) genericises a body step, its existing
  co-located spec rides along unchanged.
