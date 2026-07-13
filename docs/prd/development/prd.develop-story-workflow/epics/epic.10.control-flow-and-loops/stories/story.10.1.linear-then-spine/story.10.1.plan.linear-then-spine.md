---
id: story.10.1.plan
title: "Implementation Plan: Linear .then() wiring of Phase -1 → Phase 0 → stages 1→8"
type: plan
story-ref: story.10.1.linear-then-spine.md
---

# Implementation Plan: Linear `.then()` spine

> Requirements and acceptance criteria: [story.10.1.linear-then-spine.md](story.10.1.linear-then-spine.md)

## Overview

Create `develop-story-workflow.ts` using `createWorkflow` from `@mastra/core/workflows`, extend `state.ts` with pipeline-progress fields, create 10 new step files (2 Phase-0 stubs + 8 stage shells), assemble them in a `.then()` chain, and register the workflow additively in `src/mastra/index.ts`. No new npm packages needed.

## Verify Before Starting

```bash
# Confirm @mastra/core workflow exports
grep -r "createWorkflow\|createStep" node_modules/@mastra/core/dist/workflows/index.d.ts | head -10

# Confirm pr-body-summariser schema location
grep -r "prBodySummariser\|prBodyOutput\|pr_body" src/mastra/agents/develop-story/ --include="*.ts" -l

# Confirm qa-fix and commit output schemas
grep -r "qaFixOutput\|commitOutput" src/mastra/agents/develop-story/ --include="*.ts" -l

# Confirm trackerAdapter key in requestContext
grep -r "trackerAdapter\|get.*trackerAdapter" src/mastra/ --include="*.ts" | head -5
```

## Task-by-Task Implementation Guide

### Task 1: Create `develop-story-workflow.ts`

**File to create:**
- `src/mastra/workflows/develop-story/develop-story-workflow.ts`

**Pattern** (verify `createWorkflow` signature first):

```ts
import { createWorkflow } from '@mastra/core/workflows';
import { developStoryInputSchema } from './input-schema';
import { developStoryStateSchema } from './state';
import { createCleanupHooks } from '../../workspace/develop-story/cleanup';
// Phase -1 steps (already exist)
import { rematerializeGateStep } from './steps/rematerialize-gate-step';
import { parseRepoUrlStep } from './steps/parse-repo-url-step';
import { provisionStep } from './steps/provision-step';
import { bindSandboxStep } from './steps/bind-sandbox-step';
import { resolveCredentialsStep } from './steps/resolve-credentials-step';
import { resolveTrackerStep } from './steps/resolve-tracker-step';
// Phase 0 stubs (created in Tasks 2-3)
import { resolveStoryStep } from './steps/resolve-story-step';
import { detectLiteModeStep } from './steps/detect-lite-mode-step';
// Stage steps (created in Tasks 5-12)
import { createBranchStep } from './steps/create-branch-step';
import { reviewStoryStep } from './steps/review-story-step';
import { developStep } from './steps/develop-step';
import { createPrStep } from './steps/create-pr-step';
import { qaStoryStep } from './steps/qa-story-step';
import { qaFixStep } from './steps/qa-fix-step';
import { finaliseStep } from './steps/finalise-step';
import { commitStep } from './steps/commit-step';

const { onFinish, onError } = createCleanupHooks();

// NOTE: verify the exact createWorkflow + step-chaining API against the .d.ts before
// writing this. The Story 12.5 spike confirmed presence of `.then()` / `.commit()` /
// `stateSchema` but the exact "first step" attachment may differ:
//   Option A: createWorkflow({...}).then(step1).then(step2)...commit()
//   Option B: step1.then(step2)...commit() (workflow derives from first step)
// Read node_modules/@mastra/core/dist/workflows/index.d.ts to confirm.

export const developStoryWorkflow = createWorkflow({
  id: 'develop-story-workflow',
  inputSchema: developStoryInputSchema,
  stateSchema: developStoryStateSchema,
  onFinish,
  onError,
})
  .then(rematerializeGateStep)
  .then(parseRepoUrlStep)
  .then(provisionStep)
  .then(bindSandboxStep)
  .then(resolveCredentialsStep)
  .then(resolveTrackerStep)
  .then(resolveStoryStep)
  .then(detectLiteModeStep)
  .then(createBranchStep)
  .then(reviewStoryStep)
  .then(developStep)
  .then(createPrStep)
  .then(qaStoryStep)
  .then(qaFixStep)
  .then(finaliseStep)
  .then(commitStep)
  .commit();
```

### Task 2: `resolve-story-step.ts` (Phase-0 stub)

**File**: `src/mastra/workflows/develop-story/steps/resolve-story-step.ts`

This is a **stub** — it accepts a bare clone-relative path as `storyRef` and extracts
epic/story IDs by string parsing (no fuzzy matching). Full resolution (glob, issue-number,
Jira-key lookup) ships in Epic 12.2.

**Key change from existing steps**: reads `storyRef` from run input (not state), so its
`inputSchema` should declare `storyRef` (mirror `developStoryInputSchema.storyRef`).

```ts
// resolve-story.ts (pure helper — strip-types safe)
export function resolveStoryRef(storyRef: string, workingDir: string): {
  ok: true; storyFile: string; epicId: string; storyId: string; epicBranch: string;
} | { ok: false; blockingIssues: string[] } {
  // storyRef must be a clone-relative path ending in story.<epic>.<story>.*/<name>.md
  // Extract epic + story IDs from the directory name pattern.
  const match = /story\.(\d+)\.(\d+)\./.exec(storyRef);
  if (!match) {
    return { ok: false, blockingIssues: [`Cannot parse epic/story ID from storyRef: ${storyRef}`] };
  }
  const epicId = match[1];
  const storyId = match[2];
  const epicBranch = `feature/epic.${epicId}.${deriveEpicName(storyRef)}`;
  const storyFile = path.isAbsolute(storyRef) ? storyRef : path.join(workingDir, storyRef);
  return { ok: true, storyFile, epicId, storyId, epicBranch };
}

function deriveEpicName(storyRef: string): string {
  // Walk up the path to find the epic directory segment (epic.N.name).
  const parts = storyRef.split('/');
  const epicPart = parts.find((p) => /^epic\.\d+\./.test(p));
  return epicPart?.replace(/^epic\.\d+\./, '') ?? 'unknown';
}
```

The step wraps this helper, calls `setState` with `resolvedStoryFile`, `epicId`, `storyId`,
`epicBranch`, and returns the discriminated union.

**Test**: `resolve-story.spec.ts` — test the `resolveStoryRef` pure helper with valid and
invalid path strings.

### Task 3: `detect-lite-mode-step.ts` (Phase-0 stub)

**File**: `src/mastra/workflows/develop-story/steps/detect-lite-mode-step.ts`

```ts
// Simplified rule: lite ⟺ no approvalGates AND input flag not set.
// Full AC-count check ships in Story 10.5.
const mode = (inputData?.approvalGates?.length ?? 0) === 0 ? 'lite' : 'standard';
await setState({ ...state, pipelineMode: mode });
return { ok: true, pipelineMode: mode };
```

### Task 4: Extend `state.ts`

**File to modify**: `src/mastra/workflows/develop-story/state.ts`

Add after the existing `terminalReason` field:

```ts
resolvedStoryFile: z.string().optional().describe('Clone-absolute path to the story file after Phase-0 resolve.'),
epicId: z.string().optional().describe('Epic number segment (e.g. "10").'),
storyId: z.string().optional().describe('Story number segment (e.g. "1").'),
epicBranch: z.string().optional().describe('feature/epic.{n}.{name} — cut from baseBranch by Stage 1.'),
pipelineMode: z.enum(['lite', 'standard']).default('standard').describe('Routing mode set by Phase-0 lite-mode detection.'),
currentStage: z.string().optional().describe('Monotonic stage label for audit/resume tracing.'),
```

`storyBranch` already exists — do NOT add it again.
`epicBranch` does NOT yet exist — add it here.

### Tasks 5-12: Stage Step Pattern

All 8 stage steps follow the same structural pattern. Here is the template:

```ts
import { createStep } from '@mastra/core/workflows';
import { z } from 'zod';
import { developStoryStateSchema } from '../state';

const inputSchema = z.object({ /* minimal: what step reads from previous step's output */ });

const outputSchema = z.discriminatedUnion('ok', [
  z.object({ ok: z.literal(true), /* stage-specific fields */ }),
  z.object({ ok: z.literal(false), blockingIssues: z.array(z.string()) }),
]);

export const <stageName>Step = createStep({
  id: '<stage-id>',
  description: '<one-line description>',
  inputSchema,
  outputSchema,
  stateSchema: developStoryStateSchema,
  execute: async ({ inputData, state, setState, requestContext }) => {
    // 1. Guard: check required state fields
    // 2. Update state.currentStage via setState
    // 3. Do work (agent call or deterministic tool call)
    // 4. Handle halt/error → return { ok: false, blockingIssues }
    // 5. Return { ok: true, ... }
  },
});
```

#### Stage 1 — `create-branch-step`

```ts
// Reads from state: epicBranch, storyBranch (or derives storyBranch from storyId/epicId)
// Tools called directly (deterministic): branchTool.execute(...)
// Tracker hook: signalStartHook (non-blocking)
// Writes to state: storyBranch (confirmed name from branchTool output)

import { branchTool } from '../../../tools/develop-story/branch-tool';
import { signalStartHook } from '../../../tools/develop-story/tracker/tracker-hooks';
import { noTrackerAdapter } from '../../../tools/develop-story/tracker/resolve-tracker';
import type { TrackerAdapter } from '../../../tools/develop-story/tracker/tracker-adapter';

// Inside execute():
const adapter = (requestContext.get('trackerAdapter') as TrackerAdapter | undefined) ?? noTrackerAdapter;
const result = await branchTool.execute(
  { epicBranch: state.epicBranch!, storyBranch: state.storyBranch!, baseBranch: state.baseBranch ?? 'develop' },
  { requestContext }
);
await signalStartHook(adapter, undefined, { issueRef: state.storyId! });
await setState({ ...state, storyBranch: result.storyBranch, currentStage: 'create-branch' });
return { ok: true, storyBranch: result.storyBranch };
```

**Derive `storyBranch`** from `state.resolvedStoryFile` if not already in state:
```ts
const storyBranch = state.storyBranch ?? deriveStoryBranch(state.resolvedStoryFile!);
// deriveStoryBranch: basename(dirname(resolvedStoryFile)) → feature/story.N.M.name
```

#### Stage 2 — `review-story-step`

```ts
import { reviewAgent, reviewOutputSchema } from '../../../agents/develop-story/review-agent';

const storyFileCloneRelative = path.relative(repoRoot(requestContext), state.resolvedStoryFile!);
const result = await reviewAgent.generate(
  `Review story file: ${storyFileCloneRelative}`,
  { requestContext, structuredOutput: { schema: reviewOutputSchema, jsonPromptInjection: true } }
);
const out = result.object;
if (out.halt.shouldHalt) {
  await setState({ ...state, terminalReason: 'halt', currentStage: 'review-story' });
  return { ok: false, blockingIssues: [out.halt.reason ?? 'Review: NO-GO'] };
}
await setState({ ...state, currentStage: 'review-story' });
return { ok: true, review: out };
```

#### Stage 3 — `develop-step`

```ts
import { developAgent, developOutputSchema } from '../../../agents/develop-story/develop-agent';

// First iteration: pass empty surface map (Story 10.3 wires real surfaceMapAgent injection)
const result = await developAgent.generate(
  `Implement story: ${storyFileCloneRelative}\n\nSurface map: (not yet available — single-pass linear mode)`,
  { requestContext, structuredOutput: { schema: developOutputSchema, jsonPromptInjection: true } }
);
const out = result.object;
if (out.blocker.halted) {
  await setState({ ...state, terminalReason: 'halt', currentStage: 'develop' });
  return { ok: false, blockingIssues: [out.blocker.reason ?? 'Develop: three-strikes halt'] };
}
await setState({ ...state, currentStage: 'develop' });
return { ok: true, develop: out };
```

#### Stage 4 — `create-pr-step`

```ts
// 1. Run prBodySummariserAgent (locate schema — see "Verify Before Starting" step)
// 2. commitPushTool.execute({ type: 'feat', description: ..., branch: state.storyBranch! }, { requestContext })
// 3. openPRHook(adapter, undefined, { head: storyBranch, base: epicBranch, title, body })

import { commitPushTool } from '../../../tools/develop-story/commit-push-tool';
import { openPRHook } from '../../../tools/develop-story/tracker/tracker-hooks';
```

**Important**: `commitPushTool` stages + commits + pushes. The PR body from `prBodySummariserAgent`
should be generated BEFORE the push so the body is ready.

#### Stages 5-8 (QA Story, QA Fix, Finalise, Commit) — follow the same pattern

Each wraps the corresponding agent (`qaStoryAgent`, `qaFixAgent`, `finaliseAgent`, `commitAgent`)
with the matching output schema. The final `commit-step` additionally calls:
- `commitPushTool.execute(...)` with the commit message
- `closeIssueHook(adapter, undefined, { issueRef })`

### Task 13: Assemble the chain

The chain is shown in Task 1. Verify after assembly:

```bash
tsc --noEmit
# Must be zero errors
```

### Task 14: Register in `index.ts`

**File to modify**: `src/mastra/index.ts`

**Add import** (after existing imports):
```ts
import { developStoryWorkflow } from './workflows/develop-story/develop-story-workflow';
```

**Add to Mastra constructor** (alongside existing `agents:`, `scorers:`, etc. — do NOT modify those):
```ts
export const mastra = new Mastra({
  agents: { /* unchanged */ },
  scorers: { /* unchanged */ },
  workflows: { developStoryWorkflow },  // NEW — additive only
  storage: /* unchanged */,
  logger: /* unchanged */,
  observability: /* unchanged */,
  editor: /* unchanged */,
});
```

### Task 15: Spec file

**File**: `src/mastra/workflows/develop-story/develop-story-workflow.spec.ts`

```ts
// Only imports strip-types-safe modules (no @mastra/core)
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { developStoryStateSchema } from './state.js';
import { resolveStoryRef } from './steps/resolve-story.js';

describe('developStoryStateSchema', () => {
  test('parses valid state with new pipeline-progress fields', () => {
    const partial = {
      repoUrl: 'https://github.com/org/repo.git',
      repoHost: 'github',
      repoOwner: 'org',
      repoName: 'repo',
      credentialsRef: 'env:GITHUB_TOKEN',
      baseBranch: 'develop',
    };
    const parsed = developStoryStateSchema.parse(partial);
    assert.equal(parsed.pipelineMode, 'standard');  // default
    assert.equal(parsed.resolvedStoryFile, undefined);
  });

  test('accepts all new optional pipeline-progress fields', () => {
    const full = {
      repoUrl: 'https://github.com/org/repo.git',
      repoHost: 'github',
      repoOwner: 'org',
      repoName: 'repo',
      credentialsRef: 'env:GITHUB_TOKEN',
      resolvedStoryFile: '/clone/docs/prd/story.10.1/story.10.1.md',
      epicId: '10',
      storyId: '1',
      epicBranch: 'feature/epic.10.test',
      pipelineMode: 'lite',
      currentStage: 'create-branch',
    };
    const parsed = developStoryStateSchema.parse(full);
    assert.equal(parsed.pipelineMode, 'lite');
    assert.equal(parsed.epicId, '10');
  });
});

describe('resolveStoryRef', () => {
  test('parses a valid clone-relative story path', () => {
    const result = resolveStoryRef(
      'docs/prd/development/epics/epic.10.control-flow/stories/story.10.1.linear-spine/story.10.1.linear-spine.md',
      '/workspace/run-abc/clone'
    );
    assert.ok(result.ok);
    if (result.ok) {
      assert.equal(result.epicId, '10');
      assert.equal(result.storyId, '1');
    }
  });

  test('returns ok:false for an unrecognised path', () => {
    const result = resolveStoryRef('README.md', '/workspace/run-abc/clone');
    assert.ok(!result.ok);
  });
});
```

**Note**: use `.js` import extensions in spec files when using `node:test` with `--experimental-strip-types` — the runner resolves `.ts` via the `.js` extension mapping. Mirror the pattern from `src/mastra/tools/develop-story/branch.spec.ts`.

## Key Patterns and References

1. **Discriminated union output shape** — all existing steps return `z.discriminatedUnion('ok', [...])`. Follow this pattern for all new steps.

2. **`setState` always spreads existing state** — `await setState({ ...state, newField: value })` — never call setState with a partial object that omits existing fields.

3. **`requestContext` threading** — every step that uses a tool or calls an agent must receive `requestContext` from the step's `execute` parameters and pass it through. The framework threads it through `.then()` chains automatically.

4. **`stateSchema` on every step** — all existing steps declare `stateSchema: developStoryStateSchema`. New steps must do the same.

5. **Additive-only registration** — `index.ts` addition must NOT alter `agents`, `scorers`, `storage`, `logger`, `observability`, `editor` keys in any way.

6. **`path` import** — for clone-relative ↔ absolute conversions use `import path from 'node:path'`.

7. **Import subpaths** — `createStep` from `@mastra/core/workflows`, `Agent` from `@mastra/core/agent`, `createTool` from `@mastra/core/tools`.

## Testing Approach

- **Schema tests** (`develop-story-workflow.spec.ts`): pure zod parse/serialize; `resolveStoryRef` unit tests — all strip-types safe
- **Type-check** (`tsc --noEmit`): verifies agent call shapes, step inputSchema/outputSchema compatibility, and `index.ts` constructor types
- **Manual IV4**: Mastra Studio renders step graph after `npm run dev`
- **Manual IV1**: fixture run against a test repo clone

## Risk Notes

1. **`createWorkflow` API shape** — verify the exact first-step attachment before writing Task 1. The spike confirmed operators are present; the call-site form (does the first step attach via `.then(step1)` on the returned workflow object, or is it passed as a constructor arg?) must be read from the `.d.ts`.

2. **`storyBranch` derivation** — `state.storyBranch` may be `undefined` at Stage 1 on a first run (it is only set by `rematerializeGateStep` on resume). Derive from `resolvedStoryFile` basename if missing.

3. **`prBodySummariserAgent` schema** — `prBodyOutputSchema` is in `src/mastra/agents/develop-story/analysis-outputs.ts`; shape is `z.object({ prBody: z.string() })`. Agent file: `pr-body-summariser-agent.ts`.

4. **Test-runner constraint** — any new step file that imports `@mastra/core` cannot have a co-located `.spec.ts`. Extract testable decision logic to a pure helper (e.g. `resolve-story.ts`) and spec that instead.
