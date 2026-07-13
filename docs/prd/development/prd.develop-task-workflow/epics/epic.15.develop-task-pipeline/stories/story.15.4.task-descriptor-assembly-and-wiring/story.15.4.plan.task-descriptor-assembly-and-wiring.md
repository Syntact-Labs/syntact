---
id: story.15.4.plan
title: "Implementation Plan: Task agent fragments, descriptor assembly, factory wiring & registration"
type: plan
story-ref: story.15.4.task-descriptor-assembly-and-wiring.md
---

# Implementation Plan: Story 15.4 — descriptor assembly & wiring

> Requirements and acceptance criteria: [story.15.4.task-descriptor-assembly-and-wiring.md](story.15.4.task-descriptor-assembly-and-wiring.md)

## Overview

The convergence story. 15.1–15.3 delivered the task state schema (+ factory schema seam), the resolver +
branch strategy + input schema, and the artifact naming. 15.4 (a) generalizes the shared instruction
templates so review-task/qa-task get task prose without forking (FR8), (b) builds the six task agents and
assembles `taskDescriptor`, (c) wires `developTaskWorkflow = createDevelopPipeline(taskDescriptor)` and
registers it additively, and (d) makes the pipeline resumable by generalizing `resumeDevelopStoryRun`'s
branch read (E4) and the dev-record write surface (FR9(b)). Every generic-layer edit defaults to the story
value ⇒ develop-story is byte-equivalent.

**Sequencing:** Task 1 (templates) → Task 2 (fragments) → Task 3 (agents) → Task 4 (descriptor) → Task 5
(workflow + registration). Tasks 6 (resume) and 7 (dev-record) are independent generic-layer generalizations
and can land in parallel. Task 8 (specs) and Task 9 (gate) close it out.

## Task-by-Task Implementation Guide

### Task 1 — Generalize the shared instruction templates (FR8)

**Files to modify:**
- `src/mastra/pipeline/agents/instruction-templates.ts` — add neutral fragment fields + interpolate
- `src/mastra/pipelines/develop-story/story-agent-fragments.ts` — supply the story values

**Exact changes:**

1. Audit the six builders for story literals. Known ones: "story document" / "a single story" (review,
   develop, qa, qaFix, finalise), "Acceptance Criteria" (review scoring step 1, finalise Dimension 1 AC
   traceability), "seven categories" (review — keep the count; it is the `reviewOutputSchema` shape, NOT a
   work-item difference — do NOT parameterize the seven-category list, only the work-item noun). Commit
   references "story.{epic}.{story}" scope — parameterize to the work item.

2. Extend the contract:
   ```ts
   export interface AgentInstructionFragments {
     pipelineLabel: string;                  // existing
     writableSections: readonly string[];    // existing
     artifactNaming: AgentArtifactNaming;     // existing
     workItemNoun: string;                    // NEW: 'story' | 'task' — "a single {workItemNoun} document"
     criteriaLabel: string;                   // NEW: 'Acceptance Criteria' | 'Success Criteria'
     // add only the literals the audit finds; keep the set minimal
   }
   ```

3. Interpolate in the builders, e.g. in `buildReviewInstructions`:
   ```ts
   // before: `You review a single story document and run the review-story VALIDATE-AND-APPLY flow`
   // after:  `You review a single ${f.workItemNoun} document and run the review-${f.workItemNoun} VALIDATE-AND-APPLY flow`
   ```
   Use `${f.workItemNoun}` for the document noun and the `review-{noun}` / `qa-{noun}` skill name; use
   `${f.criteriaLabel}` where the prose says "Acceptance Criteria". Leave the OUTPUT contract sections
   (schema field names, the seven-category list, the deterministic gate rule) untouched — they are
   work-item-agnostic and feed the unchanged output schemas.

4. Supply story values so output is byte-identical:
   ```ts
   export const storyAgentFragments: AgentInstructionFragments = {
     pipelineLabel: 'develop-story',
     writableSections: storyWritableSections,
     artifactNaming: storyArtifactNaming,
     workItemNoun: 'story',
     criteriaLabel: 'Acceptance Criteria',
   };
   ```

**Verification:** `instruction-templates.spec.ts` byte-equivalence baselines MUST stay green — they compare
`build*Instructions(storyAgentFragments)` against `instruction-baselines.ts`. If a baseline breaks, a story
value differs from the original literal — fix the value, not the baseline.

### Task 2 — `taskWritableSections` + `taskAgentFragments`

**Files to create:** `src/mastra/pipelines/develop-task/task-agent-fragments.ts` (`@mastra/core`-free)

**Exact changes:**
```ts
import type { AgentArtifactNaming, AgentInstructionFragments } from '../../pipeline/agents/instruction-templates.ts';

export const taskWritableSections: readonly string[] = [
  'Progress Tracking',        // ≈ Tasks / Subtasks (subtask ticks)
  'Implementation Record',    // ≈ Dev Agent Record
  'Completion Notes',
  'File List',
  'Debug Log References',
  'Change Log',
  'Status',
];
// Confirm exact headings against the dogfood task doc (create-task template) at implementation time.

const taskArtifactNamingFragment: AgentArtifactNaming = {
  gateFilePattern: 'task.{id}.gate.{num}.{name}.yml',
};

export const taskAgentFragments: AgentInstructionFragments = {
  pipelineLabel: 'develop-task',
  writableSections: taskWritableSections,
  artifactNaming: taskArtifactNamingFragment,
  workItemNoun: 'task',
  criteriaLabel: 'Success Criteria',
};
```

### Task 3 — Six task role agents

**Files to create:** `pipelines/develop-task/agents/{review,develop,qa,qa-fix,finalise,commit}-task-agent.ts`

**Exact changes (per role, mirroring `agents/develop-story/review-agent.ts`):**
```ts
import { Agent } from '@mastra/core/agent';
import { storyStatusTool } from '../../../tools/develop-story/story-status-tool';
import { artifactVerificationTool } from '../../../tools/develop-story/artifact-verification-tool';
import { storyEditTool } from '../../../tools/develop-story/story-edit-tool';
import { agentModelConfig } from '../../../agents/model-config';
import { buildReviewInstructions } from '../../../pipeline/agents/instruction-templates';
import { taskAgentFragments } from '../task-agent-fragments';
export { reviewOutputSchema, type ReviewOutput } from '../../../agents/develop-story/review-output';

export const reviewTaskAgent = new Agent({
  id: 'review-task-agent',
  name: 'Review Task Agent',
  instructions: buildReviewInstructions(taskAgentFragments),
  model: agentModelConfig,
  tools: { storyStatusTool, artifactVerificationTool, storyEditTool },
});
```
Reuse the EXACT tool set per role from the develop-story agent (the tools are work-item-agnostic — they
resolve via `requestContext`/`repoRoot`). The output schema re-export is the develop-story one (unchanged).
Give each agent a distinct `id` (`*-task-agent`) so both pipelines' agents can coexist in the Mastra
registry without id collision.

### Task 4 — Assemble `taskDescriptor`

**Files to create:** `pipelines/develop-task/task-descriptor.ts`
```ts
import type { Step } from '@mastra/core/workflows';
import type { WorkItemDescriptor } from '../../pipeline/descriptor/work-item-descriptor';
import { taskArtifactNaming } from './task-artifact-naming';           // 15.3
import { taskBranchStrategy } from './task-branch-strategy';           // 15.2
import { resolveTaskStep } from './resolve-task-step';                 // 15.2
import { developTaskStateSchema } from './state';                      // 15.1
import { developTaskInputSchema } from './input-schema';               // 15.2
import { taskWritableSections } from './task-agent-fragments';
import { reviewTaskAgent } from './agents/review-task-agent';
// … the other five task agents

export const taskDescriptor: WorkItemDescriptor = {
  kind: 'task',
  artifactNaming: taskArtifactNaming,
  branchStrategy: taskBranchStrategy,
  statusLifecycle: { inProgress: 'in-progress', readyForReview: 'ready-for-review', accepted: 'accepted' },
  writableSections: [...taskWritableSections],
  resolveStep: resolveTaskStep as Step,
  agents: { review: reviewTaskAgent, develop: developTaskAgent, qa: qaTaskAgent,
            qaFix: qaFixTaskAgent, finalise: finaliseTaskAgent, commit: commitTaskAgent },
  stateSchema: developTaskStateSchema,    // 15.1 seam
  inputSchema: developTaskInputSchema,    // 15.1 seam + 15.2 def
};
```
Note: `stateSchema`/`inputSchema` are the optional descriptor fields 15.1 added — confirm they exist on
`WorkItemDescriptor` before relying on them.

### Task 5 — `developTaskWorkflow` + additive registration

**Files to create:** `pipelines/develop-task/develop-task-workflow.ts`
```ts
import { createDevelopPipeline } from '../../pipeline/factory/create-develop-pipeline';
import { taskDescriptor } from './task-descriptor';
export const developTaskWorkflow = createDevelopPipeline(taskDescriptor);
```

**Files to modify:** `src/mastra/index.ts`
```ts
import { developTaskWorkflow } from './pipelines/develop-task/develop-task-workflow';   // NEW (near line 26)
// …
workflows: { developStoryWorkflow, developTaskWorkflow },   // additive (line 65)
```

### Task 6 — Cold-resume generalization (E4)

**Files to modify:** `pipeline/workspace/resume-run.ts`, `resume-readiness.ts`, `re-materialize.ts`

`resume-run.ts` (~line 150):
```ts
// before: const storyBranch = snapshotState.storyBranch!;
const branch = snapshotState.workItemBranch ?? snapshotState.storyBranch!;   // E4
// pass `branch` to isWorkingTreeReady({ workingDir, storyBranch: branch, git }) and reMaterialize({ storyBranch: branch, … })
```
`ResumeError` message (~line 38): change `Cannot resume develop-story run:` → `Cannot resume develop run:`
(or `${workItemLabel}` if a label is threaded — keep it secret-free).

`resume-readiness.ts` (`validateResumeSnapshot`, ~line 35):
```ts
if (!(state?.workItemBranch ?? state?.storyBranch)) missing.push('workItemBranch/storyBranch');
// add workItemBranch?: string to ResumableSnapshot (~line 17)
```
`re-materialize.ts`: the `isWorkingTreeReady`/`reMaterialize` `storyBranch` param can keep its name (the
caller resolves the branch); optionally rename to `branch` for clarity — behaviour-neutral either way.

### Task 7 — Dev-record write-surface generalization (FR9(b))

**Files to modify:** `agents/develop-story/develop-output.ts`, `tools/develop-story/dev-record.ts`,
`tools/develop-story/dev-record-tool.ts`

`develop-output.ts` — generalize the guard while defaulting to today's set:
```ts
const STORY_WRITABLE_SECTIONS = new Set([ 'tasks / subtasks', 'dev agent record', /* … current set … */ ]);
export function isWritableSection(heading: string, allowed: ReadonlySet<string> = STORY_WRITABLE_SECTIONS): boolean {
  return allowed.has(heading.toLowerCase().trim());
}
// keep isWritableStorySection as a thin wrapper for back-compat callers
export const isWritableStorySection = (h: string) => isWritableSection(h);
```
`dev-record.ts` — the heading-target regexes (`/## Dev Agent Record/`, `/## Change Log/`,
`/## Status/`) need their LABELS sourced from the active work item. Thread the work-item section labels (or
a `{ devRecordHeading, changeLogHeading, tasksHeading, statusHeading }` map derived from the descriptor /
fragments) into `applyDevRecord`/`assertWritable`. For the story path, pass the current labels ⇒
byte-equivalent. For a task, pass `Implementation Record` / `Change Log` / `Progress Tracking` / `Status`.

> The cleanest seam: have the dev-record tool receive the active `writableSections` (and a small
> label-map) from the descriptor when the pipeline constructs the per-run tool context, rather than the
> tool importing a descriptor. Confirm how `devRecordTool` is wired into the develop/qa-fix agents (the
> agents hold the tool; the work-item context flows via `requestContext`) and choose the lowest-coupling
> injection — escalate to epic.14 as a finding if the tool cannot receive it without a `pipeline/` import.

**Verification:** `dev-record.spec.ts` story cases stay green (default set); add task-section cases.

### Task 8 — Specs

- `pipelines/develop-task/task-agent-fragments.spec.ts` — fragment values + `taskWritableSections`.
- `pipeline/agents/instruction-templates.spec.ts` — add task-noun cases; keep story baselines.
- `pipelines/develop-task/task-descriptor.spec.ts` — assert the non-`@mastra/core` facts (kind,
  statusLifecycle, writableSections, hasParentBranch via `taskBranchStrategy`). If `task-descriptor.ts`
  pulls `@mastra/core`, assert via the leaf modules + verify the descriptor by typecheck.
- `tools/develop-story/dev-record.spec.ts` — task-section accept + read-only reject + story set unchanged.
- NO strip-types spec importing the agents / workflow / index.ts.

### Task 9 — Verification gate

`npm test` → `npm run typecheck` → `mastra build` → `mastra dev` (confirm both workflows register/invoke) →
`git diff` audit (only the listed additive edits; develop-story id/handle + factory spine + gates + loop
bounds untouched) → record FR8/E4/FR9(b) as epic.14 findings in the implementation report.

## Key Patterns and References

- `pipelines/develop-story/story-descriptor.ts` + `develop-story-workflow.ts` — the exact assembly +
  factory-call pattern to mirror.
- `agents/develop-story/*-agent.ts` — the six agent construction patterns (id/name/instructions/model/tools).
- `pipeline/agents/instruction-templates.ts` + `instruction-baselines.ts` + `instruction-templates.spec.ts`
  — the byte-equivalence harness that guards the FR8 generalization.
- 15.1 factory seam (`create-develop-pipeline.ts` `stateSchema ?? …` / `inputSchema ?? …`), 15.2
  `workItemBranch`/`taskBranchStrategy`/`resolveTaskStep`, 15.3 `taskArtifactNaming` — the inputs assembled
  here.
- Project memory: strip-types constraints (no `@mastra/core` in specs), `mastra dev` storage paths,
  conditional-registration typing (annotate holders as `Record<string, typeof x>` if any gating is added —
  not expected here since registration is unconditional).

## Testing Approach

- Strip-types unit specs for the zod/string-only modules (fragments, templates, dev-record guard).
- Byte-equivalence regression: the existing `instruction-templates.spec.ts` story baselines are the primary
  guard that the FR8 generalization did not perturb develop-story.
- Type/build/server-invoke verification for the `@mastra/core` modules (agents, workflow, index.ts):
  `tsc --noEmit` + `mastra build` + `mastra dev` registration check — mirroring how
  `develop-story-workflow.spec.ts` avoids importing the workflow object.
