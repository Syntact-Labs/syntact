---
id: story.15.1.plan
title: "Implementation Plan: Extend pipeline state for tasks (developTaskStateSchema + factory seam)"
type: plan
story-ref: story.15.1.extend-pipeline-state-for-tasks.md
---

# Implementation Plan: Extend pipeline state for tasks

> Requirements and acceptance criteria: [story.15.1.extend-pipeline-state-for-tasks.md](story.15.1.extend-pipeline-state-for-tasks.md)

## Overview

Two additive edits to the merged epic.14 `pipeline/` contract (the **E1 seam**) plus one new schema module and its co-located spec. The task pipeline reuses the **composed** `workItemPipelineStateSchema` (so it keeps the pipeline-mechanics fields the shared loop bodies need) and `.extend()`s it with four real task-identity fields. `developStoryWorkflow` is byte-equivalent because `storyDescriptor` supplies neither optional schema field, so the factory's `??` fallbacks select the historical story schemas.

Recommended commit order: **Task 1 (seam) → Task 2 (schema) → Task 3 (spec) → Task 4 (gate)**. The seam first means the schema has somewhere to be installed (conceptually) even though 15.1 does not yet wire a task workflow.

## Task-by-Task Implementation Guide

### Task 1: Factory schema seam (epic.14 escalation E1)

**Files to modify:**
- `src/mastra/pipeline/descriptor/work-item-descriptor.ts` — add two optional fields + a `z` import.
- `src/mastra/pipeline/factory/create-develop-pipeline.ts` — make both schemas descriptor-overridable.

**Exact changes — `work-item-descriptor.ts`:**

At the top, the file currently imports only `@mastra/core` types. Add zod:

```ts
import type { Step } from '@mastra/core/workflows';
import type { Agent } from '@mastra/core/agent';
import type { z } from 'zod';   // ADD — type-only import keeps the contract dependency-light
```

Inside the `WorkItemDescriptor` interface (after `kind`, before `artifactNaming`, or grouped with the other contract fields), add:

```ts
  /**
   * Optional workflow-level state schema installed by `createDevelopPipeline`. Defaults (via `??`) to
   * `workItemPipelineStateSchema` — the develop-story state. A task pipeline supplies
   * `developTaskStateSchema` here (Story 15.1). Epic.14 contract seam for escalation E1 (NFR7): additive
   * + optional, so omitting it (as `storyDescriptor` does) preserves develop-story byte-for-byte (CR1).
   */
  stateSchema?: z.ZodTypeAny;

  /**
   * Optional workflow-level input schema installed by `createDevelopPipeline`. Defaults (via `??`) to
   * `developStoryInputSchema`. A task pipeline supplies a `taskRef`-shaped `developTaskInputSchema` here
   * (Story 15.4 — NOT this story). Epic.14 contract seam for E1; additive + optional (CR1/NFR7).
   */
  inputSchema?: z.ZodTypeAny;
```

> Note: `z.ZodTypeAny` is the right type — `createWorkflow` accepts a zod schema for `stateSchema`/`inputSchema`. Use a **type-only** `import type { z } from 'zod'` so the generic `pipeline/descriptor` module stays type-light (no runtime zod dependency added to the contract).

**Exact changes — `create-develop-pipeline.ts`:**

The imports already include both fallbacks (`developStoryInputSchema` at line 8, `workItemPipelineStateSchema` at line 9) — keep them. Change the `createWorkflow({...})` call (lines 118-124):

```ts
    createWorkflow({
      id: workflowIdFor(descriptor.kind),
      inputSchema: descriptor.inputSchema ?? developStoryInputSchema,   // E1 seam
      outputSchema: developPipelineOutputSchema,
      stateSchema: descriptor.stateSchema ?? workItemPipelineStateSchema, // E1 seam
      options: { onFinish, onError },
    })
```

Extend the factory's JSDoc with one paragraph recording the seam:

```
 * Epic.14 contract seam (escalation E1, Story 15.1): `descriptor.stateSchema`/`inputSchema` are
 * OPTIONAL overrides — when a descriptor omits them (storyDescriptor does), the `??` fallbacks select
 * the historical story schemas, so `developStoryWorkflow` is byte-equivalent (CR1/CR2). A task
 * descriptor supplies `developTaskStateSchema` (and, in 15.4, `developTaskInputSchema`). Recorded as an
 * epic.14 finding per NFR7 — a principled additive extension, not a local fork/patch.
```

**Verify develop-story is untouched at runtime:** `pipelines/develop-story/story-descriptor.ts` sets neither field; `developStoryWorkflow = createDevelopPipeline(storyDescriptor)` therefore resolves both `??` to the story defaults. No edit to `story-descriptor.ts`.

### Task 2: `developTaskStateSchema`

**Files to create:**
- `src/mastra/pipelines/develop-task/state.ts`

**Exact content (mirror the develop-story re-export module header + the work-item-extension field style):**

```ts
import { z } from 'zod';
// Reuse the COMPOSED epic.14 schema (base + pipeline-mechanics + story-identity), NOT the bare base:
// every shared spine step declares `workItemPipelineStateSchema`, and under @mastra/core 1.38.0 a step
// commits setState writes only for fields in its own stateSchema (unknown keys stripped). Extending the
// bare `pipelineStateSchema` would drop the mechanics fields (reviewSkip, acCount, …) the shared
// develop/QA loop bodies write. So the task pipeline reuses the composed schema and ADDS task-identity
// fields. [Source: epic.15 escalation E1 → decision (b-refined); pipeline/state/work-item-extension.ts:11-26]
import { workItemPipelineStateSchema } from '../../pipeline/state/work-item-extension.ts';

/**
 * Develop-task durable state = the composed work-item pipeline state extended additively with the four
 * task-identity fields. Installed as the task workflow's stateSchema via the factory E1 seam
 * (`descriptor.stateSchema`). Additive-only superset of `workItemPipelineStateSchema` (CR2): no base,
 * mechanics, or story-identity field is removed or altered. Zod-only so it loads under
 * `node --experimental-strip-types`. The four fields mirror their story-identity siblings (taskId⇐storyId,
 * resolvedTaskFile⇐resolvedStoryFile, taskBranch⇐storyBranch, taskDir⇐storyDir); there is NO epicId/
 * epicBranch sibling — a task forks from `develop` (baseBranch) with no parent epic.
 * [Source: epic.15 §Story 15.1; pipeline/state/work-item-extension.ts:31-101]
 */
export const developTaskStateSchema = workItemPipelineStateSchema.extend({
  taskId: z
    .string()
    .optional()
    .describe('Task number segment (e.g. "8"). Mirrors storyId; no epicId sibling (tasks have no parent epic).'),
  resolvedTaskFile: z
    .string()
    .optional()
    .describe('Clone-rooted path to the task doc after Phase-0 resolve (resolve-task step, Story 15.2). Mirrors resolvedStoryFile.'),
  taskBranch: z
    .string()
    .optional()
    .describe(
      'Durable task branch (feature/task.{id}.{name}). Written by the create-branch stage; first read by ' +
        'the re-materialize gate to restore the in-progress checkout on resume (FR12a). Mirrors storyBranch.',
    ),
  taskDir: z
    .string()
    .optional()
    .describe('Clone-rooted task directory — resolved INSIDE workingDir, never the framework cwd (FR21). Mirrors storyDir.'),
});

export type DevelopTaskState = z.infer<typeof developTaskStateSchema>;
```

**Watch-outs:**
- Use the `.ts` extension on the relative import (the repo uses explicit ESM extensions — see `work-item-extension.ts:2` and `pipeline-state.spec.ts:5`).
- Do **not** import anything from `@mastra/core` here — it would break strip-types loading of the spec.

### Task 3: Co-located spec

**Files to create:**
- `src/mastra/pipelines/develop-task/state.spec.ts`

**Structure (mirror `pipeline/state/pipeline-state.spec.ts`):**

```ts
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
// Strip-types-safe: both are zod-only (developTaskStateSchema → workItemPipelineStateSchema → zod).
import { developTaskStateSchema } from './state.ts';
import { workItemPipelineStateSchema } from '../../pipeline/state/work-item-extension.ts';

const BASE_STATE = {
  repoUrl: 'https://github.com/org/repo.git',
  repoHost: 'github' as const,
  repoOwner: 'org',
  repoName: 'repo',
  credentialsRef: 'env:GITHUB_TOKEN',
};

describe('developTaskStateSchema — additive superset of the composed schema (Story 15.1 / CR2)', () => {
  test('(a) a composed-shaped payload parses against the task schema (no field rejected)', () => {
    const composedShaped = {
      ...BASE_STATE,
      provisioned: true,
      currentStage: 'develop',
      developIterCount: 2,
      qaCycleCount: 1,
      approvalGates: ['qa-clarifications' as const],
      // story-identity + mechanics fields inherited from the composed schema
      resolvedStoryFile: '/clone/story.x.md',
      epicId: '15',
      storyId: '1',
      acCount: 3,
      hasSuccessCriteriaTable: true,
    };
    assert.doesNotThrow(() => developTaskStateSchema.parse(composedShaped));
    const parsed = developTaskStateSchema.parse(composedShaped);
    // base + mechanics defaults survive the extend
    assert.equal(parsed.provisioned, true);
    assert.equal(parsed.pipelineMode, 'standard'); // base default
    assert.equal(parsed.acCount, 3);               // mechanics field present
  });

  test('(b) a representative task run-state round-trips', () => {
    const parsed = developTaskStateSchema.parse({
      ...BASE_STATE,
      provisioned: true,
      currentStage: 'develop',
      developIterCount: 1,
      qaCycleCount: 0,
      taskId: '8',
      resolvedTaskFile: '/clone/docs/tasks/task.8.x/task.8.x.md',
      taskBranch: 'feature/task.8.x',
      taskDir: '/clone/docs/tasks/task.8.x',
    });
    assert.equal(parsed.taskId, '8');
    assert.equal(parsed.taskBranch, 'feature/task.8.x');
    assert.equal(parsed.taskDir, '/clone/docs/tasks/task.8.x');
    assert.equal(parsed.resolvedTaskFile, '/clone/docs/tasks/task.8.x/task.8.x.md');
  });

  test('(c) additive-delta canary — only the four task fields are added', () => {
    for (const f of ['taskId', 'resolvedTaskFile', 'taskBranch', 'taskDir']) {
      assert.ok(developTaskStateSchema.shape[f], `task schema has ${f}`);
      assert.equal(workItemPipelineStateSchema.shape[f], undefined, `composed schema lacks ${f}`);
    }
    // a base/mechanics field still resolves through the extend (no accidental shadowing)
    assert.ok(developTaskStateSchema.shape.approvalGates);
    assert.ok(developTaskStateSchema.shape.acCount);
  });
});
```

> Zod v4 `.shape` access: `schema.shape.<key>` returns the field schema (or `undefined` if absent). This mirrors the `developStoryStateSchema.shape.approvalGates` enum-canary in `pipeline-state.spec.ts:112-115`.

### Task 4: Verification gate

```bash
node --experimental-strip-types --test src/mastra/pipelines/develop-task/state.spec.ts   # new spec only (fast)
npm test            # full suite — must stay green (pipeline-state.spec.ts, develop-story-workflow.spec.ts)
npm run typecheck   # tsc --noEmit — must be clean
git diff --stat     # exactly 2 new files + 2 additive edits; pipeline/state/* and workflows/develop-story/state.ts untouched
```

Record the E1 seam as an epic.14 finding in the implementation report (the dogfood, Story 15.5, confirms it resolved cleanly with no local `pipeline/` behaviour patch).

## Key Patterns and References

- **Composed-schema reuse + re-export pattern:** `workflows/develop-story/state.ts:1-25` (`developStoryStateSchema = workItemPipelineStateSchema`). The task module mirrors the header rationale.
- **Field-definition style:** `pipeline/state/work-item-extension.ts:27-130` (each `.optional().describe(...)`, additive-only comments).
- **Spec template:** `pipeline/state/pipeline-state.spec.ts:1-116` (`BASE_STATE`, superset, round-trip, `.shape` canary).
- **Factory call site:** `pipeline/factory/create-develop-pipeline.ts:117-153` (the `createWorkflow({...})` block + `workflowIdFor`).
- **Descriptor contract:** `pipeline/descriptor/work-item-descriptor.ts:71-96` (where the two optional fields slot in).
- **setState-strip constraint (load-bearing):** `pipeline/state/work-item-extension.ts:11-19`.

## Testing Approach

- **Unit (runnable under strip-types):** `state.spec.ts` — the three AC-3 cases. All imports are zod-only.
- **Type-level (the seam):** `tsc --noEmit` proves `descriptor.stateSchema ?? workItemPipelineStateSchema` composes with `createWorkflow`'s generic state typing; the factory cannot be exercised under strip-types (imports `@mastra/core`).
- **Regression oracle:** the full existing suite — especially `develop-story-workflow.spec.ts` (proves the `??` fallback preserves develop-story) and `pipeline-state.spec.ts` (proves the base/composed schemas are untouched).
- **Mocking:** none required — pure zod schema parsing.
