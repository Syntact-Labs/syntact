---
id: story.9.1.plan
title: "Implementation Plan: reviewAgent — validate-and-apply + promotion"
type: plan
story-ref: story.9.1.review-agent.md
---

# Implementation Plan: `reviewAgent` — validate-and-apply + promotion

> Requirements and acceptance criteria: [story.9.1.review-agent.md](story.9.1.review-agent.md)

## Overview

Build the pipeline's review reasoning node as an idiomatic Mastra `Agent` modelled on `weatherAgent`,
plus a `structuredOutput` schema. All unit-testable logic lives in a pure, `@mastra/core`-free module so
it runs under the strip-types test runner; the `Agent` + `createTool` wrappers are verified by
`tsc --noEmit` and a throwaway harness. Side-effect boundary: the agent **edits the story doc + promotes
status** (its FR5 surface) but holds **no** tracker/commit tools (ADR 0001).

## Task-by-Task Implementation Guide

### Task 1: `review-output.ts` (pure core) + spec

**Files to create:**
- `src/mastra/agents/develop-story/review-output.ts`
- `src/mastra/agents/develop-story/review-output.spec.ts`

**Exact changes** (`review-output.ts`):

```ts
import { z } from 'zod';

export const VERDICTS = ['GO', 'NO-GO (Revision)', 'NO-GO (Rework)'] as const;

export const clarificationSchema = z.object({
  question: z.string().describe('The clarifying question to surface to the human'),
  header: z.string().describe('Short chip label (≤12 chars) for the question'),
  options: z
    .array(z.object({ label: z.string(), description: z.string() }))
    .min(2)
    .max(4)
    .describe('2–4 mutually-exclusive answer options'),
});

export const reviewOutputSchema = z.object({
  verdict: z.enum(VERDICTS),
  score: z.number().int().min(1).max(10).describe('Implementation readiness score'),
  criticalCount: z.number().int().min(0),
  importantCount: z.number().int().min(0),
  categories: z.object({
    templateCompliance: z.number().min(1).max(10),
    epicAlignment: z.number().min(1).max(10),
    technicalAccuracy: z.number().min(1).max(10),
    completeness: z.number().min(1).max(10),
    consistency: z.number().min(1).max(10),
    qualityClarity: z.number().min(1).max(10),
    previousStoryContinuity: z.number().min(1).max(10).nullable(),
  }),
  summary: z.string(),
  appliedCorrections: z.array(
    z.object({
      section: z.string(),
      severity: z.enum(['critical', 'important']),
      description: z.string(),
    }),
  ),
  promotion: z.object({
    promote: z.boolean(),
    fromStatus: z.string(),
    toStatus: z.string(),
  }),
  // ≤3 batches of 1–4 — enforce batch shape in the guard below, not the schema (flat array here)
  clarifications: z.array(clarificationSchema),
  halt: z.object({ shouldHalt: z.boolean(), reason: z.string().nullable() }),
});

export type ReviewOutput = z.infer<typeof reviewOutputSchema>;

// --- Decision logic (the testable heart) ---

export interface OutcomeInput {
  score: number;
  criticalCount: number;
  technicalAccuracy: number;
  completeness: number;
}

/** GO ⇔ score ≥ 8 AND 0 critical. Score-cap: TechAcc<6 OR Completeness<6 ⇒ cap at 5 ⇒ NO-GO. */
export function decideOutcome(i: OutcomeInput): { verdict: (typeof VERDICTS)[number]; promote: boolean; effectiveScore: number } {
  const capped = i.technicalAccuracy < 6 || i.completeness < 6 ? Math.min(i.score, 5) : i.score;
  if (capped >= 8 && i.criticalCount === 0) return { verdict: 'GO', promote: true, effectiveScore: capped };
  if (capped < 5 || i.criticalCount > 0) return { verdict: 'NO-GO (Rework)', promote: false, effectiveScore: capped };
  return { verdict: 'NO-GO (Revision)', promote: false, effectiveScore: capped };
}

/** The dual status-field sync (FR5/FR19): kebab in frontmatter, Title Case in body. */
export function promotionEdits() {
  return {
    frontmatter: { key: 'status', value: 'ready-for-development' },
    body: { heading: 'Status', value: 'Ready for Development' },
  };
}

/** Batch-shape guard for FR27: ≤3 batches of 1–4 questions. */
export function isValidClarificationBatching(clarifications: unknown[], batchSize = 4, maxBatches = 3): boolean {
  return clarifications.length <= batchSize * maxBatches;
}
```

**Spec** (`review-output.spec.ts`) — mirror `story-status.spec.ts` style:

```ts
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { decideOutcome, promotionEdits, reviewOutputSchema, clarificationSchema } from './review-output.ts';

test('decideOutcome: GO at 8/0-crit', () => {
  const r = decideOutcome({ score: 8, criticalCount: 0, technicalAccuracy: 9, completeness: 9 });
  assert.equal(r.verdict, 'GO');
  assert.equal(r.promote, true);
});

test('decideOutcome: any critical ⇒ NO-GO (Rework), no promote', () => {
  const r = decideOutcome({ score: 10, criticalCount: 1, technicalAccuracy: 9, completeness: 9 });
  assert.equal(r.promote, false);
  assert.equal(r.verdict, 'NO-GO (Rework)');
});

test('decideOutcome: score-cap when TechAccuracy < 6', () => {
  const r = decideOutcome({ score: 9, criticalCount: 0, technicalAccuracy: 5, completeness: 9 });
  assert.equal(r.effectiveScore, 5);
  assert.equal(r.promote, false);
});

test('promotionEdits: dual-field strings', () => {
  const e = promotionEdits();
  assert.equal(e.frontmatter.value, 'ready-for-development');
  assert.equal(e.body.value, 'Ready for Development');
});

test('clarificationSchema rejects <2 options', () => {
  assert.throws(() => clarificationSchema.parse({ question: 'q', header: 'h', options: [{ label: 'a', description: 'd' }] }));
});
```

### Task 2: clone-rooted story-doc edit/promote write surface

**Files to create:**
- `src/mastra/tools/develop-story/story-edit.ts` (pure helper + `.spec.ts`)
- `src/mastra/tools/develop-story/story-edit-tool.ts` (`createTool` wrapper)

**Pattern to copy** — `story-status-tool.ts` exactly (the `requestContext` guard + `repoRoot` seam):

```ts
// story-edit-tool.ts
import path from 'node:path';
import { createTool } from '@mastra/core/tools';
import { z } from 'zod';
import { repoRoot } from './repo-root';
import { applyStoryEdits } from './story-edit';

export const storyEditTool = createTool({
  id: 'apply-story-edits',
  description:
    'Apply review fixes to a story doc and promote its dual status fields (frontmatter status + body ## Status), rooted at the per-run clone. FR5 restricted write surface — fixes + status only.',
  inputSchema: z.object({
    storyFile: z.string().describe('Story document path RELATIVE to the clone root'),
    edits: z.array(z.object({ section: z.string(), replacement: z.string() })),
    promoteTo: z.object({ frontmatter: z.string(), body: z.string() }).optional(),
  }),
  outputSchema: z.object({ storyFile: z.string(), applied: z.number().int(), promoted: z.boolean() }),
  execute: async ({ storyFile, edits, promoteTo }, { requestContext }) => {
    if (!requestContext) throw new Error('storyEditTool: requestContext missing — cannot resolve the per-run clone (FR21)');
    const storyFileAbs = path.join(repoRoot(requestContext), storyFile);
    const { applied, promoted } = applyStoryEdits({ storyFileAbs, edits, promoteTo });
    return { storyFile, applied, promoted };
  },
});
```

`story-edit.ts` holds the pure read-file → section-replace → dual-status-rewrite logic (injectable
`FileReader`/`FileWriter` like `story-status.ts`), so it is fully unit-tested under strip-types. The
dual-status rewrite reuses `promotionEdits()` semantics from Task 1: set frontmatter `status:` and the
first non-blank line under the body `## Status` heading.

> **Decision to record in Dev Agent Record:** if the team prefers the agent to be edit-tool-free and have
> a deterministic step apply `result.object.appliedCorrections` + `promotion`, that is an ADR-0001-purist
> alternative. The story's chosen design gives the agent the restricted write tool because FR5 says the
> agent applies "to the story document itself." Either is defensible — pick one and note it.

### Task 3: `review-agent.ts`

**Files to create:** `src/mastra/agents/develop-story/review-agent.ts`

```ts
import { Agent } from '@mastra/core/agent';
import { reviewOutputSchema } from './review-output';
import { storyStatusTool } from '../../tools/develop-story/story-status-tool';
import { artifactVerificationTool } from '../../tools/develop-story/artifact-verification-tool';
import { storyEditTool } from '../../tools/develop-story/story-edit-tool';

export const reviewAgent = new Agent({
  id: 'review-agent',
  name: 'Review Agent',
  instructions: `<ported review-story validate-and-apply instructions — see below>`,
  model: 'google/gemini-2.5-flash', // provider-prefixed (FR7); confirm reasoning model at impl time
  structuredOutput: { schema: reviewOutputSchema },
  tools: { storyStatusTool, artifactVerificationTool, storyEditTool },
});
```

**Instruction content to port** (from `.claude/skills/review-story/SKILL.md`, validate-and-apply path):
- Run in **validate-and-apply** mode (MODE=validate + APPLY=true) — score readiness across the 7
  categories, **never** run the QP1–QP3 interview (AC 2).
- **Apply** critical + important fixes to the doc via `storyEditTool`; leave Optional findings unedited.
- On **GO** (score ≥ 8, 0 critical), **promote** `Draft → Ready for Development` via `storyEditTool`
  (dual fields).
- On **NO-GO** / un-promoted: set `halt.shouldHalt = true` with a reason; do **not** promote (AC 3).
- Always populate `clarifications[]` for genuine ambiguities (QP1→QP2→QP3 grouping, ≤3 batches of 1–4);
  empty when the doc is clean (AC 4).
- Encode the autonomous defaults verbatim from FR19 (apply-fixes = yes, update-status = yes).

### Task 4: register additively

**File:** `src/mastra/index.ts`

```ts
import { reviewAgent } from './agents/develop-story/review-agent';
// ...
agents: { weatherAgent, reviewAgent },   // additive — weatherAgent untouched
```

### Task 5: throwaway harness (IV1–IV3)

A `scratch-*.ts` (uncommitted) that builds a `requestContext` with `workingDir` pointing at a temp
fixture clone and calls `reviewAgent.generate(...)`. Assert on `await result.object` and re-read the
fixture file for the promotion check. Delete after verification (cannot be a `.spec.ts` — `@mastra/core`
fails under strip-types).

### Task 6: regression gate

`npx tsc --noEmit` and `npm test` both clean; confirm the `weatherAgent`/composition still loads.

## Key Patterns and References

- **Tool seam**: `repo-root.ts` `repoRoot(requestContext)` — the single FR21 re-rooting point.
- **Pure-helper + thin-tool split**: `story-status.ts` (tested) vs `story-status-tool.ts` (no spec).
- **Agent shape**: `weather-agent.ts`.
- **Structured output**: `architecture/concepts/coding-standards.md#schemas-zod` (`structuredOutput` +
  `await result.object`).

## Testing Approach

- Unit (strip-types, `npm test`): `review-output.spec.ts`, `story-edit.spec.ts` — pure logic only.
- Type check: `npx tsc --noEmit`.
- Behavioural: throwaway harness over Draft / needs-revision / ambiguous-AC fixtures (IV1–IV3).
- Regression: existing spec suite + composition load (IV4).
