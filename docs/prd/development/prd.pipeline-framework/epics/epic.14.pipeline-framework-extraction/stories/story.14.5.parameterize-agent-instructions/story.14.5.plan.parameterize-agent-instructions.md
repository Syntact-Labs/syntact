---
id: story.14.5.plan
title: "Implementation Plan: Parameterize agent instructions (templates + descriptor fragments)"
type: plan
story-ref: story.14.5.parameterize-agent-instructions.md
---

# Implementation Plan: Parameterize agent instructions

> Requirements and acceptance criteria: [story.14.5.parameterize-agent-instructions.md](story.14.5.parameterize-agent-instructions.md)

## Overview

Factor the six pipeline-role agents' inline instruction strings into **shared role templates** in the
generic `pipeline/` layer plus **story-specific fragments** in the `pipelines/develop-story/` descriptor
layer, then re-point each agent's `instructions` field at the assembled string. The change is
**instructions-only**: agent `model`/`tools`/`outputSchema` wiring, every `*-output.ts` schema module, the
`clarification.ts` schema, the tools, and the `isWritableStorySection` enforcement allowlist are all
untouched. The proof is the 56 specs + 12 harnesses passing with **assertions unedited**, `tsc --noEmit`
clean, and — recommended — a new strip-types-safe spec asserting each assembled string is character-
identical to the captured pre-extraction text. This plan proposes the concrete design; sub-decisions the
source docs do not settle are flagged **(confirm)** — the harnesses + the equivalence spec arbitrate.

This plan assumes **Story 14.4 is merged** — `WorkItemDescriptor` exists with `agents`, `writableSections`,
and `artifactNaming` typed and populated, and `storyDescriptor` wires the six existing agents. If 14.4 is
not landed, **stop** and sequence it first: there is no descriptor to source fragments from.

## Task-by-Task Implementation Guide

### Task 1: Capture the equivalence baseline

**No files changed — this is a capture step.** Record the exact current `instructions` literal for each of
the six agents; this string is the oracle the assembled output must reproduce.

| Agent | File | instructions lines |
|-------|------|--------------------|
| review | `src/mastra/agents/develop-story/review-agent.ts` | 38–97 |
| develop | `src/mastra/agents/develop-story/develop-agent.ts` | 36–108 |
| qa | `src/mastra/agents/develop-story/qa-story-agent.ts` | 64–124 |
| qaFix | `src/mastra/agents/develop-story/qa-fix-agent.ts` | 56–107 |
| finalise | `src/mastra/agents/develop-story/finalise-agent.ts` | 46–150 |
| commit | `src/mastra/agents/develop-story/commit-agent.ts` | 36–86 |

**How:** copy each literal verbatim into the Task 5 spec fixtures (or a scratch file). Then run a pairwise
diff across the six to surface the **shared** fragments (already duplicated verbatim) vs. **role-specific**
body vs. **story-specific** wording. That diff *is* the Partition.

**Known shared fragments to expect from the diff** (verbatim or near-verbatim across roles):
- the autonomous / "never pause for human input" clause
- the FR21 `workingDir` / "path RELATIVE to the per-run clone root" preamble
- the FR20 "always-load context set" INPUT note
- the trailing model-config comment ("Shared fallback chain (model-config.ts): …")

### Task 2: Create the shared role-template module

**Files to create:**
- `src/mastra/pipeline/agents/instruction-templates.ts` — **(confirm)** exact dir/name under `pipeline/`.

**Proposed shape** (pure strings + builders; **no `@mastra/core` import** so it loads under strip-types):

```ts
// pipeline/agents/instruction-templates.ts
// Work-item-agnostic role prose. Fragments flow IN via the descriptor — this module
// NEVER imports pipelines/ or a story module (layering: pipelines/ -> pipeline/, never reverse).

/** Fragments a descriptor supplies for instruction assembly (work-item-specific). */
export interface AgentInstructionFragments {
  /** Work-item label, e.g. 'develop-story' / 'develop-task'. */
  pipelineLabel: string;
  /** Concrete writable-section labels for this work item (from descriptor.writableSections). */
  writableSections: string[];           // (confirm shape vs. 14.4)
  /** Artifact naming hooks the prose references (from descriptor.artifactNaming). */
  artifactNaming: { /* report/gate-file label helpers as needed */ };
}

// shared cross-role sub-fragments (factored once, composed by each role builder)
const autonomousClause = `You operate fully autonomously — you never pause for human input…`;
const workingDirPreamble = (f) => `…path RELATIVE to the per-run clone root (workingDir / FR21)…`;
const alwaysLoadNote = `…the always-load context set (FR20 architecture/design files)…`;
const modelConfigFooter = `// Shared fallback chain (model-config.ts): google/gemini-2.5-flash → google/gemini-3.5-flash`;

export function buildReviewInstructions(f: AgentInstructionFragments): string { /* … */ }
export function buildDevelopInstructions(f: AgentInstructionFragments): string { /* … */ }
export function buildQaInstructions(f: AgentInstructionFragments): string { /* … */ }
export function buildQaFixInstructions(f: AgentInstructionFragments): string { /* … */ }
export function buildFinaliseInstructions(f: AgentInstructionFragments): string { /* … */ }
export function buildCommitInstructions(f: AgentInstructionFragments): string { /* … */ }
```

**Rule:** the role builder owns the write-surface **policy** (which classes of section the role may write);
`f.writableSections` fills in the concrete **labels**. Example (develop): the template hard-codes "may write
only Tasks/Subtasks, Dev Agent Record, Change Log, Status; AC/Dev Notes/Testing are read-only" as policy and
interpolates the descriptor's section labels for the concrete headings.

**Strip-types:** keep this module relative-import-free of `@mastra/core`. If it imports the
`AgentInstructionFragments` type only, that's fine. This is what lets Task 5's spec load it.

### Task 3: Define the story fragments

**Files to create:**
- `src/mastra/pipelines/develop-story/story-agent-fragments.ts`

```ts
import type { AgentInstructionFragments } from '../../pipeline/agents/instruction-templates';
import { storyDescriptor } from './story-descriptor';   // 14.4

export const storyAgentFragments: AgentInstructionFragments = {
  pipelineLabel: 'develop-story',
  writableSections: storyDescriptor.writableSections,        // (confirm shape from 14.4)
  artifactNaming: { /* derive from storyDescriptor.artifactNaming */ },
};
```

This module lives in the descriptor layer and MAY import the story descriptor + the generic template type —
that is the allowed `pipelines/` → `pipeline/` direction.

**(confirm) `descriptor.writableSections` shape.** 14.4's plan typed it as `writableSections: string[]`
(marked confirm). If it is a flat list, the role templates map it per policy. If 14.4 landed a richer
per-role/structured shape, read it directly. **Do not widen the contract** unless the assembly genuinely
needs it — and if you must, that's an additive change to `work-item-descriptor.ts`, recorded in the QA
Handoff.

### Task 4: Re-point the six agents

**Files to modify (instructions field only):** the six `*-agent.ts` files.

**Exact change per file** — replace the inline literal with the assembled string, e.g. `develop-agent.ts`:

```ts
// before:
const developAgent = new Agent({
  name: 'develop-agent',
  instructions: `You are the develop-story pipeline's Develop Agent. …`,   // 36–108
  model: agentModelConfig,
  tools: { /* … */ },
  // outputSchema via experimental_output / structured output, unchanged
});

// after:
import { buildDevelopInstructions } from '../../pipeline/agents/instruction-templates';
import { storyAgentFragments } from '../../pipelines/develop-story/story-agent-fragments';
const developAgent = new Agent({
  name: 'develop-agent',
  instructions: buildDevelopInstructions(storyAgentFragments),
  model: agentModelConfig,        // unchanged
  tools: { /* unchanged */ },
});
```

**Do NOT touch:** `model`, `tools`, the output-schema wiring, or anything in `*-output.ts` /
`clarification.ts`. Confirm the rendered string equals the Task 1 baseline (Task 5 makes this a test).

> **Import-depth note:** verify the `../../` depth from `agents/develop-story/*-agent.ts` to
> `pipeline/agents/` and `pipelines/develop-story/`. `tsc --noEmit` is the canary if a depth is wrong.

### Task 5: (Recommended) strip-types-safe assembly spec

**Files to create:**
- `src/mastra/pipeline/agents/instruction-templates.spec.ts`

```ts
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildDevelopInstructions /*, …five more */ } from './instruction-templates';
import { storyAgentFragments } from '../../pipelines/develop-story/story-agent-fragments';

// Fixtures: the verbatim pre-extraction instruction strings captured in Task 1.
const DEVELOP_BASELINE = `You are the develop-story pipeline's Develop Agent. …`;

test('develop instructions assemble to the pre-extraction baseline', () => {
  assert.equal(buildDevelopInstructions(storyAgentFragments), DEVELOP_BASELINE);
});
// …one per role
```

This **adds** a spec — it edits no existing assertion. It is the one automated byte-equivalence proof for the
instruction text (the harnesses assert on structured outputs, not prose; no agent `*.spec.ts` exists). Keep
imports pure (node/zod, the template module, the fragments) so it loads under `--experimental-strip-types`.

**Caveat:** `story-agent-fragments.ts` imports `story-descriptor.ts` (14.4). If `story-descriptor.ts` pulls
in `@mastra/core` (it references `Agent` objects), this spec cannot import it under strip-types. **(confirm)**
at implementation time: if so, either (a) split the fragment data (sections/labels) into a `@mastra/core`-free
module the spec imports, or (b) drop the descriptor import in the spec and pass a literal
`AgentInstructionFragments` fixture. Prefer (a) — it keeps a single source of truth.

### Task 6: Verify + gate

- `npm test` — 56 specs + 12 harnesses green, assertions unedited; the six `*-output.spec.ts` prove
  identical structured results; the new assembly spec passes.
- `npx tsc --noEmit` — clean.
- `git diff --name-only` → no `*-output.ts`, no `clarification.ts`, no tool, no `isWritableStorySection`
  change.
- `git grep -nE "from '.*(pipelines/|workflows/develop-story)'" src/mastra/pipeline/agents/` → empty
  (layering: the shared template imports nothing from the descriptor layer).
- Spot-check a develop-story end-to-end harness → identical structured agent outputs and loop/gate outcomes.

## Key Patterns and References

- **The six instruction sources to factor:** `review-agent.ts:38-97`, `develop-agent.ts:36-108`,
  `qa-story-agent.ts:64-124`, `qa-fix-agent.ts:56-107`, `finalise-agent.ts:46-150`, `commit-agent.ts:36-86`.
- **Write-surface policy per role (template-owned):** review `:62-68`; develop `:63-70`; qa `:110-113`
  (no write tools); qaFix `:89-93` (never `.gate.*.yml`); finalise `:144-147` (FR10 acceptance surface);
  commit (no tools).
- **Write-surface labels (descriptor-owned):** the story section vocabulary mirrored in
  `develop-output.ts:21-31` (`WRITABLE_SECTIONS`) — but **do not edit that file**; it is the enforcement
  allowlist (AC3/IV2). The descriptor's `writableSections` (14.4) is the *prose* source.
- **Shared model config:** `src/mastra/agents/model-config.ts:19` (`agentModelConfig`) — imported by all six
  agents; must stay the `model` field unchanged.
- **Shared clarification schema:** `clarification.ts`, re-exported by `review-output.ts:18`,
  `qa-gate-output.ts`, `qa-fix-output.ts` (with the `.ts` runtime-import extension) — frozen.
- **Descriptor fields consumed:** `storyDescriptor.writableSections`, `storyDescriptor.artifactNaming`
  (typed+populated in 14.4 — see story.14.4 §Decomposition).
- **Layering direction (the one hard rule):** the shared template lives in `pipeline/` and imports nothing
  from `pipelines/` or a story module; fragments reach it via the `storyDescriptor`.
- **ADR 0001 inv 2:** agents stay pure reasoning nodes — re-sourcing prose adds no tool; `commitAgent`
  stays tool-less.

## Testing Approach

- **Structured-output regression is spec-covered and frozen:** the six `*-output.spec.ts` pass unchanged
  because no `*-output.ts` is touched — they are the proof that AC2/AC3 hold (identical structured outputs,
  unchanged schemas).
- **Instruction-text equivalence is the new proof:** because no agent `*.spec.ts` exists and the harnesses
  assert on outputs not prose, add the Task 5 assembly spec to catch silent prose drift. Character-identical
  rendered strings is the bar; any deliberate behaviour-neutral delta must be justified against IV3 and
  recorded in the QA Handoff.
- **Harnesses are the integration oracle:** the develop-story harnesses (review/qa/finalise/develop loop,
  file-edit, bug-report) run the assembled agents — green with assertions unedited.
- **`tsc --noEmit`** is the canary for import depth and dropped `.ts` extensions.
- **Strip-types:** the template module is `@mastra/core`-free and spec-loadable; the agent files remain
  `@mastra/core`-importing and tsc/harness-verified (the existing arrangement).
- **No existing assertion is edited** — the win is that the frozen output specs + harnesses prove the
  re-sourcing is behaviour-preserving, and the new assembly spec proves the prose is identical.
