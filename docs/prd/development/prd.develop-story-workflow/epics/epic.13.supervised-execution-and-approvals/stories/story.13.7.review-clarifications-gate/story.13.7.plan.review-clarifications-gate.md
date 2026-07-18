---
id: story.13.7.plan
title: "Implementation Plan: review-clarifications gate (FR27)"
type: plan
story-ref: story.13.7.review-clarifications-gate.md
---

# Implementation Plan: `review-clarifications` gate (FR27)

> Requirements and acceptance criteria: [story.13.7.review-clarifications-gate.md](story.13.7.review-clarifications-gate.md)

## Overview

Wire the FR27 review-clarifications gate into the existing `reviewStoryStep` (the run-review arm of the
Stage-2 `.branch`). The `reviewAgent` already emits `out.clarifications` unconditionally (Epic 9 / Story
9.1); this story surfaces them as an approval suspend **only** when `review-clarifications ∈ approvalGates`
**and** there is ≥1 question. The human's answers ride an **extended** resume schema
(`approvalResumeSchema.extend({ answers })`), are logged via the 13.2 primitive, persisted to a new
additive `reviewClarificationAnswers` State field, and threaded into the develop agent's iteration-1
context (FR6). Two design risks drive the harness work: **(a)** suspend/resume from inside a `.branch` arm,
and **(b)** resume re-execution idempotency (don't re-run the agent on resume).

## Task-by-Task Implementation Guide

### Task 1: `review-clarifications-payload.ts` (NEW — pure, zod-only)

**Files to create:**
- `src/mastra/workflows/develop-story/review-clarifications-payload.ts`

**Exact contents:**

```ts
import { z } from 'zod';
import { approvalResumeSchema } from './approval-decision';
import type { Clarification } from '../../agents/develop-story/clarification';

/**
 * Story 13.7 — pure helpers for the review-clarifications gate. Imports `zod` + the zod-only
 * `approval-decision` + the `Clarification` TYPE only (no `@mastra/core`), so it loads under
 * `node --experimental-strip-types` and gets a co-located `.spec.ts`. Named exports, no default.
 * [story.13.7 AC1/AC2; approval-decision.ts:21 "13.7/13.8 extend, not replace, this"]
 */

/** Build the suspend payload from the agent's already-produced clarifications. Gate context only — NFR8. */
export function buildReviewClarificationsPayload(
  clarifications: Clarification[],
): Record<string, unknown> {
  return {
    gate: 'review-clarifications',
    questionCount: clarifications.length,
    batches: clarifications,
  };
}

/** Superset of the canonical { decision, note? } resume schema — adds the per-question answers (AC2). */
export const reviewClarificationsResumeSchema = approvalResumeSchema.extend({
  answers: z
    .array(z.object({ question: z.string(), answer: z.string() }))
    .default([])
    .describe('Operator answers to the batched review clarifications (FR27).'),
});
export type ReviewClarificationsResume = z.infer<typeof reviewClarificationsResumeSchema>;

/** Parse resumeData → answers; returns [] when absent/empty. Pure. */
export function extractAnswers(resumeData: unknown): { question: string; answer: string }[] {
  const parsed = reviewClarificationsResumeSchema.safeParse(resumeData);
  return parsed.success ? parsed.data.answers : [];
}
```

**Why `safeParse` in `extractAnswers`:** the engine-level `resumeSchema` already validated the resume on
the way in (it throws there on a bad `decision`); `extractAnswers` is a defensive read that returns `[]`
rather than throwing if called on a partial payload.

### Task 2: additive `reviewClarificationAnswers` State field

**Files to modify:**
- `src/mastra/workflows/develop-story/state.ts`

**Exact change** — add after the Story-11.3 fields block (around `state.ts:209`), before the Story-12.1
block, in the additive-only style of the surrounding fields:

```ts
  // ── Story 13.7 (Task 2): review-clarifications answers (additive-only) ──
  // Written by review-story-step on the resume pass (operator answers to the FR27 review interview);
  // read by develop-loop-body-step at iteration 1 to thread answers into the develop agent context (FR6),
  // and mirrored into the audit report alongside the approvalLog entry. Rides the existing stateSchema —
  // no new entity, no migration (CR2/NFR6). [Source: epic.13 §Story 13.7 AC2/AC4]
  reviewClarificationAnswers: z
    .array(z.object({ question: z.string(), answer: z.string() }))
    .optional()
    .describe('Operator answers to the review-clarifications gate (FR27); read by the develop loop (FR6).'),
```

### Task 3: `review-clarifications-payload.spec.ts` (NEW)

**Files to create:**
- `src/mastra/workflows/develop-story/review-clarifications-payload.spec.ts`

**Skeleton:**

```ts
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildReviewClarificationsPayload,
  reviewClarificationsResumeSchema,
  extractAnswers,
} from './review-clarifications-payload.ts';

const Q = [
  { question: 'Which auth scope?', header: 'Auth', options: [{ label: 'read', description: 'r' }, { label: 'write', description: 'w' }] },
];

test('payload echoes gate + questionCount + batches', () => {
  const p = buildReviewClarificationsPayload(Q as never);
  assert.equal(p.gate, 'review-clarifications');
  assert.equal(p.questionCount, 1);
  assert.deepEqual(p.batches, Q);
});

test('payload carries no secret-shaped key (NFR8)', () => {
  const p = buildReviewClarificationsPayload(Q as never);
  for (const k of Object.keys(p)) {
    assert.ok(!/token|credential|secret|password/i.test(k), `unexpected secret-shaped key: ${k}`);
  }
});

test('resume schema accepts { decision, answers } and ignores extra keys', () => {
  const r = reviewClarificationsResumeSchema.parse({ decision: 'approve', answers: [{ question: 'q', answer: 'a' }], extra: 1 });
  assert.equal(r.decision, 'approve');
  assert.deepEqual(r.answers, [{ question: 'q', answer: 'a' }]);
});

test('extractAnswers returns [] for a bare decision and the answers otherwise', () => {
  assert.deepEqual(extractAnswers({ decision: 'approve' }), []);
  assert.deepEqual(extractAnswers({ decision: 'approve', answers: [{ question: 'q', answer: 'a' }] }), [{ question: 'q', answer: 'a' }]);
});

test('a bogus decision throws (gate must not proceed on garbage)', () => {
  assert.throws(() => reviewClarificationsResumeSchema.parse({ decision: 'nope' }));
});
```

### Task 4: wire the gate into `review-story-step.ts`

**Files to modify:**
- `src/mastra/workflows/develop-story/steps/review-story-step.ts`

**Imports to add:**

```ts
import { gatesForStage } from '../approval-gates';
import { suspendForApproval } from '../approval-gate-step';
import {
  buildReviewClarificationsPayload,
  reviewClarificationsResumeSchema,
  extractAnswers,
} from '../review-clarifications-payload';
```

**Step config** — add `suspendSchema` + `resumeSchema` to `createStep` (both inert when the gate is unset):

```ts
export const reviewStoryStep = createStep({
  id: 'review-story',
  description: 'Stage 2: run the review agent over the resolved story file; HALT on a NO-GO verdict.',
  inputSchema: z.object({}).passthrough(),
  outputSchema: reviewStoryOutputSchema,
  stateSchema: developStoryStateSchema,
  suspendSchema: z.object({}).passthrough(),          // payload is gate context (questions)
  resumeSchema: reviewClarificationsResumeSchema,      // { decision, note?, answers }
  execute: async ({ state, setState, requestContext, suspend, resumeData }) => { /* below */ },
});
```

**`execute` rewrite** — guard the expensive work behind `resumeData === undefined` (idempotency), then the
gate branch:

```ts
  execute: async ({ state, setState, requestContext, suspend, resumeData }) => {
    // ── Resume pass: agent already ran on the first pass; just persist answers + proceed. ──
    if (resumeData !== undefined) {
      // The 13.2 primitive logs the decision to approvalLog + clears the pending markers.
      await suspendForApproval(
        { state, setState, resumeData, suspend },
        { gate: 'review-clarifications', buildPayload: () => ({}) },
      );
      const refreshed = /* re-read latest state if needed */ state;
      await setState({ ...refreshed, reviewClarificationAnswers: extractAnswers(resumeData) });
      return { ok: true as const, review: { resumed: true } };
    }

    // ── First pass: existing review body (unchanged) ──
    if (!state.resolvedStoryFile) {
      return { ok: false as const, blockingIssues: ['review-story: resolvedStoryFile unset (Phase 0 did not resolve)'] };
    }
    const storyFileCloneRelative = path.relative(repoRoot(requestContext), state.resolvedStoryFile);
    const result = await reviewAgent.generate(`Review story file: ${storyFileCloneRelative}`, {
      requestContext,
      structuredOutput: { schema: reviewOutputSchema, jsonPromptInjection: true },
    });
    const out = result.object;

    if (out.halt.shouldHalt) {
      await setState({ ...state, terminalReason: 'halt', currentStage: 'review-story' });
      return { ok: false as const, blockingIssues: [out.halt.reason ?? 'review-story: NO-GO verdict'] };
    }

    const reportPath = ensureReportForStory({
      storyFileAbs: state.resolvedStoryFile,
      epicId: state.epicId ?? '',
      storyId: state.storyId ?? '',
      startedAt: new Date().toISOString(),
      existingReportPath: state.reportPath,
    });
    appendStageTransition({ reportPath, stage: 'review' });
    await setState({ ...state, currentStage: 'review-story', reportPath });

    // ── Gate branch (FR27): only when active AND there are questions (AC3/FR19). ──
    if (
      gatesForStage('review-story', state.approvalGates).includes('review-clarifications') &&
      out.clarifications.length > 0
    ) {
      return await suspendForApproval(
        { state: { ...state, currentStage: 'review-story', reportPath }, setState, resumeData, suspend },
        {
          gate: 'review-clarifications',
          buildPayload: () => buildReviewClarificationsPayload(out.clarifications),
          resumeLabel: 'Answer review clarifications (QP1–QP3) before development proceeds',
        },
      );
    }

    return { ok: true as const, review: out };
  },
```

**Notes for the dev:**
- The `setState` ordering: the first-pass `setState({ currentStage, reportPath })` already persisted those;
  passing the merged state into `suspendForApproval` keeps `pendingApproval` consistent.
- On resume, `out` is **not** recomputed — the downstream `.dountil` reads `state`, not the review output
  (`develop-story-workflow.ts:140`), so the minimal `{ ok: true, review: { resumed: true } }` is safe.
- If re-reading "latest state" after the primitive's `setState` is awkward in the engine context, fold the
  `reviewClarificationAnswers` write into the same resume-path `setState` rather than a second call —
  whichever the engine's `setState` semantics make atomic. Verify in the harness.

### Task 5: thread answers into develop context (FR6)

**Files to modify:**
- `src/mastra/workflows/develop-story/steps/develop-loop-body-step.ts`

**Exact change** — inside the `if (iterNum === 1)` block, after the `alwaysLoadText` assembly (~line 210),
add a clarifications section to the `developPrompt` array (~line 212):

```ts
      const reviewAnswers = state.reviewClarificationAnswers ?? [];
      const reviewAnswersBlock = reviewAnswers.length
        ? `## Review Clarifications (operator answers)\n${reviewAnswers.map((a) => `- ${a.question} → ${a.answer}`).join('\n')}`
        : '';

      developPrompt = [
        `Story file: ${storyFileAbs}`,
        `## Surface Map (${surfaceMap.files.length} relevant files)\n${surfaceMap.files
          .map((f) => `- ${f.path}: ${f.relevance}`)
          .join('\n')}`,
        freshness.planFile ? `## Plan File (${freshness.planFile})\n${planContents}` : '',
        reviewAnswersBlock,                       // ← NEW (empty string filtered out below)
        `## Always-Load Context\n${alwaysLoadText}`,
      ]
        .filter(Boolean)
        .join('\n\n');
```

`.filter(Boolean)` already drops the empty string when there are no answers → byte-identical prompt on the
autonomous path (IV3).

### Task 6: round-trip harness

**Files to create:**
- `src/mastra/workflows/develop-story/review-clarifications-gate.harness.ts`

**Shape (mirror `approval-gate-step.harness.ts`):**
1. Build a throwaway `createStep` ("review-gate-stub") whose `stateSchema` is `developStoryStateSchema`,
   `resumeSchema` is `reviewClarificationsResumeSchema`, and whose `execute` replicates the Task-4 gate
   branch over a **fixed** `out.clarifications` (no `reviewAgent` call). Parameterize the stub clarifications
   + `approvalGates` per scenario.
2. Compose it under `.branch([[() => true, asLinkedStep(reviewGateStub)]])` followed by a **stub develop
   body** step that records the prompt it built from `state.reviewClarificationAnswers`. Register on a real
   `Mastra` + `LibSQLStore`. **This `.branch` composition is the point of the harness** — it exercises the
   branch-arm-suspend risk.
3. Scenarios:
   - **Ambiguous:** `approvalGates: ['review-clarifications']`, clarifications = `[Q]`. `start` → assert
     `status==='suspended'`, `suspendedFor==='approval'`, `pendingApproval.gate==='review-clarifications'`,
     payload `questionCount===1`. Resume via `resumeDevelopStoryRun({ decision:'approve', answers:[{question,answer}] })`
     → assert `status==='success'`, `reviewClarificationAnswers` set, stub develop body's recorded prompt
     contains the answer, `approvalLog.length===1`, pending markers cleared.
   - **Clean-doc:** `approvalGates: ['review-clarifications']`, clarifications = `[]` → assert never
     `'suspended'`, develop body ran, `approvalLog` empty.
   - **Gate-unset:** `approvalGates: []`, clarifications = `[Q]` → assert never `'suspended'`,
     `reviewClarificationAnswers` unset, `approvalLog` empty.
4. Print a PASS banner per scenario; exit non-zero on any assertion failure.

**If the branch-arm resume does NOT round-trip:** fall back to a dedicated linear gate step placed after the
`.branch` in the spine, reading the review object from State (persist `out.clarifications` to State on the
first pass). Document the chosen path in the Dev Agent Record.

### Task 7: verify

```bash
npm test                                                                   # payload spec passes
node_modules/.bin/tsx src/mastra/workflows/develop-story/review-clarifications-gate.harness.ts   # PASS banner
npx tsc --noEmit                                                            # exit 0
git diff src/mastra/index.ts                                               # empty
```

## Key Patterns and References

- **Sibling gate (approve/deny) for structure:** `pre-finalise-payload.ts` + the gate branch in
  `finalise-step.ts` (Story 13.3) — same payload-module + step-branch shape, minus the answers superset.
- **The primitive:** `approval-gate-step.ts:50-85` (`suspendForApproval`) — two-phase suspend/resolve;
  `approval-decision.ts:14-26` documents the 13.7/13.8 extend-the-resume-payload contract.
- **The agent output already has clarifications:** `review-output.ts:60` + `clarification.ts:19-42`.
- **Registry:** `approval-gates.ts:34-82` (`GATE_REGISTRY`, `gatesForStage`) — `review-clarifications` →
  `stage: 'review-story'`.
- **Spine composition:** `develop-story-workflow.ts:114-140` — review runs in `.branch`, develop reads
  `state`.
- **Harness template:** `approval-gate-step.harness.ts:1-274`.

## Testing Approach

- Pure helpers (`review-clarifications-payload.ts`) → co-located `.spec.ts` under `npm test`
  (`node --experimental-strip-types`).
- `@mastra/core`-importing steps (`review-story-step.ts`, `develop-loop-body-step.ts`) → `tsc --noEmit` +
  the `*.harness.ts` (run via `tsx`, skipped by `npm test`).
- The harness MUST compose the gate under `.branch` (not the linear spine) and resume via the production
  `resumeDevelopStoryRun` to exercise both design risks (branch-arm suspend + resume idempotency).
