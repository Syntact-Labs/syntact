---
id: story.14.1.plan
title: "Implementation Plan: Extract pipeline/state (base schema + .extend())"
type: plan
story-ref: story.14.1.extract-pipeline-state.md
---

# Implementation Plan: Extract `pipeline/state` (base schema + `.extend()`)

> Requirements and acceptance criteria: [story.14.1.extract-pipeline-state.md](story.14.1.extract-pipeline-state.md)

## Overview

Split the single `developStoryStateSchema` (`src/mastra/workflows/develop-story/state.ts`, 322 lines)
into two modules: a new work-item-agnostic base `pipelineStateSchema` under
`src/mastra/pipeline/state/`, and the existing `state.ts` re-expressed as
`pipelineStateSchema.extend({ ...story-specific fields })`. **`state.ts` stays in place**, so none of
the 35 consumers that import `developStoryStateSchema` / `DevelopStoryState` from `develop-story/state`
change. The composed schema is byte-equivalent (same fields, types, defaults, describe text), so
durable state and resume are unaffected (CR2). The only behavioural surface is "where the fields are
declared", proven by an unedited test suite.

## Task-by-Task Implementation Guide

### Task 1: Create the `pipeline/state` base schema

**Files to create:**
- `src/mastra/pipeline/state/pipeline-state.ts` — new base module

**Exact changes:**

Create the base module with the `approvalGateEnum` (moved out of `state.ts`) and the work-item-agnostic
fields, copied **verbatim** from the current `state.ts`. Skeleton:

```ts
import { z } from 'zod';

// Private to the base module — used only by the base gate fields below. NOT exported: the canonical
// exported enum lives in develop-story/approval-gates.ts (what the parity spec imports). Mirrors the
// private-const pattern state.ts uses today. The four v1 supervised-execution gates. [prd FR24-FR28]
const approvalGateEnum = z.enum([
  'review-clarifications',
  'qa-clarifications',
  'pre-finalise',
  'on-halt',
]);

/**
 * Base, work-item-agnostic pipeline state. Any /develop-* pipeline reuses these fields; a work-item
 * descriptor extends this with its specific fields via `.extend()`. Zod-only (no `@mastra/core`) so it
 * loads under `node --experimental-strip-types`. [Source: epic.14 Story 14.1; ADR 0001]
 */
export const pipelineStateSchema = z.object({
  // ── Repo & Workspace (Phase -1) ──
  repoUrl: z.string().url().describe('Echoed target repo clone URL.'),
  repoHost: z.enum(['github', 'bitbucket']).describe('Parsed host type (replaces gh repo view).'),
  repoOwner: z.string().describe('Parsed owner/org/workspace segment.'),
  repoName: z.string().describe('Parsed repo name (trailing .git stripped).'),
  baseBranch: z.string().default('develop').describe('Integration branch.'),
  credentialsRef: z.string().describe(/* verbatim from state.ts:28-31 */),
  workingDir: z.string().optional().describe(/* verbatim */),
  provisioned: z.boolean().default(false).describe(/* verbatim */),
  sandboxId: z.string().optional().describe(/* verbatim */),
  terminalReason: z.enum(['completed', 'deny', 'abort', 'halt']).optional().describe(/* verbatim */),

  // ── Pipeline progress ──
  pipelineMode: z.enum(['lite', 'standard']).default('standard').describe(/* verbatim */),
  currentStage: z.string().optional().describe(/* verbatim */),

  // ── Bounded develop-loop ──
  developIterCount: z.number().int().default(0).describe(/* verbatim */),
  lastCompleted: z.number().int().optional().describe(/* verbatim */),
  lastCommitHash: z.string().nullable().optional().describe(/* verbatim */),
  developStatus: z.string().optional().describe(/* verbatim */),
  developHalted: z.boolean().optional().describe(/* verbatim */),
  reportPath: z.string().optional().describe(/* verbatim */),
  lastFilesModified: z.array(z.string()).optional().describe(/* verbatim */),

  // ── Bounded QA-loop ──
  qaCycleCount: z.number().int().default(0).describe(/* verbatim */),
  qaHalted: z.boolean().optional().describe(/* verbatim */),
  lastQaGate: z.string().optional().describe(/* verbatim */),
  prUrl: z.string().optional().describe(/* verbatim */),

  // ── Resume / re-materialization signals ──
  recommendedStage: z.number().int().optional().describe(/* verbatim */),
  deltasSincePause: z.array(z.string()).optional().describe(/* verbatim */),
  resumeChoice: z.enum(['from-halt', 'fresh']).optional().describe(/* verbatim */),

  // ── Identity / timing (work-item-agnostic) ──
  startedAt: z.string().optional().describe(/* verbatim */),

  // ── Tracker handles ──
  tracker: z.enum(['github', 'jira', 'bitbucket']).optional().describe(/* verbatim */),
  trackerIssue: z.string().optional().describe(/* verbatim */),

  // ── Approvals / gate state ──
  approvalGates: z.array(approvalGateEnum).default([]).describe(/* verbatim */),
  suspendedFor: z.enum(['durability', 'approval']).optional().describe(/* verbatim */),
  pendingApproval: z.object({
    gate: approvalGateEnum,
    payload: z.unknown(),
    requestedAt: z.string(),
  }).optional().describe(/* verbatim */),
  approvalLog: z.array(z.object({
    gate: approvalGateEnum,
    decision: z.string(),
    at: z.string(),
    by: z.string().optional(),
  })).default([]).describe(/* verbatim */),
});

export type PipelineState = z.infer<typeof pipelineStateSchema>;
```

> **Copy the `.describe()` strings byte-for-byte** from `state.ts` — do not paraphrase. The
> `/* verbatim */` placeholders above are shorthand for the exact text at the cited line ranges in the
> story's partition table.

### Task 2: Re-express develop-story state via `.extend()`

**Files to modify:**
- `src/mastra/workflows/develop-story/state.ts` — becomes a thin extension

**Exact changes:**

```ts
import { z } from 'zod';
import { qaGateSchema } from '../../agents/develop-story/qa-gate-output.ts';
import { pipelineStateSchema } from '../../pipeline/state/pipeline-state';

// NOTE: no approvalGateEnum import/re-export — the gate fields (approvalGates, pendingApproval,
// approvalLog) all live in the base now, so the extension block never references the enum, and
// state.ts's old private copy is deleted.

/**
 * Develop-story durable state = the base pipeline state + story-specific fields. Additive-only over
 * the base; no base field is dropped or retyped. [Source: epic.14 Story 14.1 AC2; ADR 0001]
 */
export const developStoryStateSchema = pipelineStateSchema.extend({
  // ── Story identity / artifact resolution ──
  resolvedStoryFile: z.string().optional().describe(/* verbatim from state.ts:57-60 */),
  epicId: z.string().optional().describe('Epic number segment (e.g. "10").'),
  storyId: z.string().optional().describe('Story number segment (e.g. "1").'),
  storyDir: z.string().optional().describe(/* verbatim from state.ts:242-245 */),

  // ── Story-named branches ──
  storyBranch: z.string().optional().describe(/* verbatim from state.ts:38-45 */),
  epicBranch: z.string().optional().describe(/* verbatim from state.ts:63-66 */),

  // ── Review-skip branch ──
  reviewSkip: z.boolean().optional().describe(/* verbatim from state.ts:79-85 */),

  // ── AC traceability ──
  hasSuccessCriteriaTable: z.boolean().default(false).describe(/* verbatim from state.ts:176-182 */),
  acCount: z.number().int().default(0).describe(/* verbatim from state.ts:183-190 */),
  mapperContext: z.string().optional().describe(/* verbatim from state.ts:191-197 */),

  // ── Review/QA clarification gate payloads ──
  reviewClarificationAnswers: z.array(z.object({ question: z.string(), answer: z.string() }))
    .optional().describe(/* verbatim from state.ts:232-235 */),
  qaResumePoint: z.enum(['qa-gate', 'qa-fix']).optional().describe(/* verbatim from state.ts:298-305 */),
  qaStoryGateDraft: qaGateSchema.optional().describe(/* verbatim from state.ts:306-312 */),
  qaClarificationAnswers: z.array(z.object({ question: z.string(), answer: z.string() }))
    .optional().describe(/* verbatim from state.ts:313-319 */),
});

export type DevelopStoryState = z.infer<typeof developStoryStateSchema>;
```

**Key checks:**
- `qaGateSchema` import path is unchanged (`state.ts` stays at `workflows/develop-story/`).
- New import of the base uses no file extension (`moduleResolution: bundler`) and a correct relative
  hop: from `workflows/develop-story/state.ts` to `pipeline/state/pipeline-state.ts` is
  `../../pipeline/state/pipeline-state`.
- `approvalGateEnum` needs no handling in `state.ts`: it was a private const used only by the (now
  base) gate fields, and nothing imports it from the state module (verified: `approval-gates.spec.ts`
  imports its enum from `approval-gates.ts:18`, not from `state.ts`). Delete the old copy; the parity
  test keeps working via `developStoryStateSchema.shape.approvalGates`.

### Task 3: Verify schema introspection survives the extend

No code changes — verification only.

- `approval-gates.spec.ts:34` calls `elementOptions(developStoryStateSchema.shape.approvalGates)`.
  zod v4 `.extend()` returns a `ZodObject` whose `.shape` is the merged base+extension shape, so
  `.shape.approvalGates` resolves to the base field. Run the spec; the three-way parity
  (`registry === state schema === input schema`) is the canary that the extend preserved the field.
- The `elementOptions` helper walks `.def.innerType` (default-wrapped) → `.def.element` (array) →
  `.options` (enum). The base `approvalGates` is `z.array(approvalGateEnum).default([])`, so the walk is
  unchanged.
- Lite-mode specs read `pipelineMode` / `hasSuccessCriteriaTable` defaults — `pipelineMode` is now base,
  `hasSuccessCriteriaTable` is extension; both surface on the composed `.shape`. Confirm
  `detect-lite-mode.spec.ts` and `lite-mode-check.spec.ts` pass unedited.

### Task 4: Add the co-located base-schema spec

**Files to create:**
- `src/mastra/pipeline/state/pipeline-state.spec.ts`

**Exact changes** (mirror the style of the existing state assertions in
`develop-story-workflow.spec.ts`):

```ts
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { pipelineStateSchema } from './pipeline-state';
import { developStoryStateSchema } from '../../workflows/develop-story/state';

test('pipelineStateSchema applies work-item-agnostic defaults', () => {
  const parsed = pipelineStateSchema.parse({
    repoUrl: 'https://github.com/o/r',
    repoHost: 'github',
    repoOwner: 'o',
    repoName: 'r',
    credentialsRef: 'ref',
  });
  assert.equal(parsed.provisioned, false);
  assert.equal(parsed.pipelineMode, 'standard');
  assert.equal(parsed.developIterCount, 0);
  assert.equal(parsed.qaCycleCount, 0);
  assert.deepEqual(parsed.approvalGates, []);
  assert.deepEqual(parsed.approvalLog, []);
});

test('developStoryStateSchema is an additive superset of the base (CR2)', () => {
  // base-only payload parses against the composed schema (no field rejected)
  const base = {
    repoUrl: 'https://github.com/o/r', repoHost: 'github', repoOwner: 'o', repoName: 'r',
    credentialsRef: 'ref',
  };
  assert.doesNotThrow(() => developStoryStateSchema.parse(base));
  // story-specific fields round-trip
  const composed = developStoryStateSchema.parse({ ...base, epicId: '14', storyId: '1', acCount: 3 });
  assert.equal(composed.epicId, '14');
  assert.equal(composed.acCount, 3);
});
```

- Adjust the import hop / `.ts` extension to match the repo's existing spec style (some specs import
  `./state.ts` with the extension under the strip-types runner — match the neighbouring specs).

### Task 5: Full-suite + typecheck gate

```bash
npm test            # 56 specs + 12 harnesses — assertions unedited
npx tsc --noEmit    # clean
```

Then run the develop-story end-to-end harness (see the existing `*.harness.ts` invocation pattern) and
confirm identical state transitions. For the CR2/IV2 superset check, parse a hand-built pre-reshape
snapshot object through `developStoryStateSchema.parse(...)` and assert success (covered by the Task 4
spec, but also spot-check against a real persisted snapshot shape if one is available from a harness).

## Key Patterns and References

- **Verbatim field move** is the core discipline — the composed schema must be field-for-field
  identical. Copy types, `.default()`, `.optional()`, `.nullable()`, and `.describe()` text exactly.
  [Source: state.ts:20-320]
- **zod-only base module** so the strip-types runner loads it; mirrors the `qa-gate-output.ts`
  rationale. [Source: qa-gate-output.ts:1-11; project memory — test-runner-strip-types-constraints]
- **No import churn**: `state.ts` stays put → the 35 consumers are untouched. [Source: grep — 35 importers]
- **`.extend()` preserves `.shape`** — the enum-parity test depends on it. [Source: approval-gates.spec.ts:31-39]
- **ADR 0001 inv 1**: engine owns lifecycle via the typed state; keep `terminalReason` +
  pipeline-progress in base; never add a numeric `currentStep`. [Source: adr.0001…md#decision; state.ts:71-77]

## Testing Approach

- Drift-proof = **unedited assertions** in the existing specs that introspect the composed schema.
- New `pipeline-state.spec.ts` covers base defaults + the additive-superset relationship (CR2 evidence).
- `tsc --noEmit` is the type-equivalence gate for `DevelopStoryState`.
- The develop-story harness is the runtime byte-equivalence gate (identical state transitions, no
  timing regression — IV1/IV3).
