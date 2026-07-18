---
id: story.13.8.plan
title: "Implementation Plan: qa-clarifications gate (FR28)"
type: plan
story-ref: story.13.8.qa-clarifications-gate.md
---

# Implementation Plan: `qa-clarifications` gate (FR28)

> Requirements and acceptance criteria: [story.13.8.qa-clarifications-gate.md](story.13.8.qa-clarifications-gate.md)

## Overview

Wire the FR28 qa-clarifications gate into the existing `qaLoopBodyStep` (the `.dountil` QA loop body). The
`qaStoryAgent` and `qaFixAgent` already emit `clarifications` unconditionally (Epic 9 / Stories 9.3/9.4);
this story surfaces them as approval suspends **only** when `qa-clarifications ∈ approvalGates` **and** the
relevant clarifications array is non-empty, at two source points: after `qaStoryAgent` (severity / **waiver**
/ priority) and after `qaFixAgent` (fix-approach). The human's answers ride an **extended** resume schema
(`approvalResumeSchema.extend({ answers, waiver? })`); the optional `waiver: { approver, reason }` converts
the gate to `WAIVED` via a pure `applyWaiverDecision` — and **only** with both fields present, so the
existing `isQaGateExit` enforces the attributable-waiver exit (FR28). Three design risks drive the harness:
**(a)** suspend/resume from inside a `.dountil` loop body, **(b)** **counter double-increment** on resume
re-execution, and **(c)** **multi-point disambiguation** (two suspend points in one step). All three are
handled by a resume-idempotency guard keyed on new additive State fields (`qaResumePoint`, `qaStoryGateDraft`).

## Task-by-Task Implementation Guide

### Task 1: `qa-clarifications-payload.ts` (NEW — pure, zod-only)

**Files to create:**
- `src/mastra/workflows/develop-story/qa-clarifications-payload.ts`

**Exact contents:**

```ts
import { z } from 'zod';
import { approvalResumeSchema } from './approval-decision';
import { qaGateSchema, type QaGate } from '../../agents/develop-story/qa-gate-output';
import type { Clarification } from '../../agents/develop-story/clarification';

/**
 * Story 13.8 — pure helpers for the qa-clarifications gate. Imports `zod` + the zod-only
 * `approval-decision` + the `Clarification`/`QaGate` TYPES (and the zod-only `qaGateSchema`) — no
 * `@mastra/core` — so it loads under `node --experimental-strip-types` and gets a co-located `.spec.ts`.
 * Named exports, no default. [story.13.8 AC1/AC2; approval-decision.ts:21 "13.7/13.8 extend, not replace"]
 */

/** Build the suspend payload for either source point. Gate context only — NFR8 (no resolved secret). */
export function buildQaClarificationsPayload(
  point: 'qa-gate' | 'qa-fix',
  clarifications: Clarification[],
  context?: { gateVerdict?: string },
): Record<string, unknown> {
  return {
    gate: 'qa-clarifications',
    point,
    questionCount: clarifications.length,
    batches: clarifications,
    ...(context?.gateVerdict ? { gateVerdict: context.gateVerdict } : {}),
  };
}

/** Superset of { decision, note? } — adds per-question answers + the optional attributable waiver (AC2). */
export const qaClarificationsResumeSchema = approvalResumeSchema.extend({
  answers: z
    .array(z.object({ question: z.string(), answer: z.string() }))
    .default([])
    .describe('Operator answers to the batched QA clarifications (FR28).'),
  waiver: z
    .object({ approver: z.string().min(1), reason: z.string().min(1) })
    .optional()
    .describe('Attributable waiver — both fields required; converts the gate to WAIVED (FR28).'),
});
export type QaClarificationsResume = z.infer<typeof qaClarificationsResumeSchema>;

/** Parse resumeData → answers; returns [] when absent/empty. Pure. */
export function extractAnswers(resumeData: unknown): { question: string; answer: string }[] {
  const parsed = qaClarificationsResumeSchema.safeParse(resumeData);
  return parsed.success ? parsed.data.answers : [];
}

/**
 * Apply an attributable waiver to the gate (FR28). Returns a NEW gate; never mutates the input.
 * WAIVED only when resumeData.waiver carries a non-empty approver AND reason — otherwise the gate is
 * returned UNCHANGED (the waiver is rejected). The existing isQaGateExit (qa-loop-check.ts:43-49) then
 * enforces the WAIVED+attribution exit. [story.13.8 AC2/IV1]
 */
export function applyWaiverDecision(gate: QaGate, resumeData: unknown): QaGate {
  const parsed = qaClarificationsResumeSchema.safeParse(resumeData);
  const waiver = parsed.success ? parsed.data.waiver : undefined;
  if (!waiver) return gate; // no waiver requested — gate stands
  return {
    ...gate,
    gate: 'WAIVED',
    waiver: { active: true, reason: waiver.reason, approved_by: waiver.approver },
  };
}
```

**Why `safeParse` everywhere:** the engine-level `resumeSchema` already validated the resume on the way in
(it throws there on a bad `decision` or a malformed `waiver`); `extractAnswers`/`applyWaiverDecision` are
defensive reads that return `[]` / the unchanged gate rather than throwing if called on a partial payload.
The `.min(1)` on `approver`/`reason` means an empty-string waiver fails the schema → `safeParse` drops it →
the gate stands (the AC2 "rejected without them" path).

### Task 2: additive QA-resume State fields

**Files to modify:**
- `src/mastra/workflows/develop-story/state.ts`

**Imports to add** (top of file, alongside the existing imports — `qa-gate-output.ts` is zod-only, no
`@mastra/core`):

```ts
import { qaGateSchema } from '../../agents/develop-story/qa-gate-output';
```

**Exact change** — add after the Story-12.1 approval-fields block (~`state.ts:266`), in the additive-only
style of the surrounding fields:

```ts
  // ── Story 13.8 (Task 2): qa-clarifications resume fields (additive-only) ──
  // All three written by qa-loop-body-step on the gate path; the autonomous path never sets them.
  // Ride the existing stateSchema — no new entity, no migration (CR2/NFR6). [Source: epic.13 §Story 13.8]
  qaResumePoint: z
    .enum(['qa-gate', 'qa-fix'])
    .optional()
    .describe('Which qa-clarifications suspend point a resumed cycle returns to (multi-point disambiguator).'),
  qaStoryGateDraft: qaGateSchema
    .optional()
    .describe('qaStoryAgent gate persisted before the qa-gate suspend; reused on resume (no agent re-run) and transformed by applyWaiverDecision.'),
  qaClarificationAnswers: z
    .array(z.object({ question: z.string(), answer: z.string() }))
    .optional()
    .describe('Operator answers to the qa-clarifications gate (FR28); threaded into the qa-fix prompt + report.'),
```

**Verify:** `tsc --noEmit` stays clean and `state.ts` gains no `@mastra/core` import (it already imports only
`zod` + pure modules — keep it that way).

### Task 3: `qa-clarifications-payload.spec.ts` (NEW)

**Files to create:**
- `src/mastra/workflows/develop-story/qa-clarifications-payload.spec.ts`

**Skeleton:**

```ts
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildQaClarificationsPayload,
  qaClarificationsResumeSchema,
  extractAnswers,
  applyWaiverDecision,
} from './qa-clarifications-payload.ts';
import { isQaGateExit } from './steps/qa-loop-check.ts';

const Q = [
  { question: 'Waive the high-sev finding?', header: 'Waiver', options: [{ label: 'waive', description: 'accept risk' }, { label: 'fix', description: 'address it' }] },
];

// Minimal FAIL gate fixture (only the fields applyWaiverDecision / isQaGateExit read).
const failGate = {
  schema: 1, story: '13.8', story_title: 't', gate: 'FAIL', status_reason: 'r', reviewer: 'QA', updated: 'now',
  top_issues: [{ id: 'SEC-1', severity: 'high', finding: 'f', suggested_action: 'a', suggested_owner: 'dev' }],
  waiver: { active: false, reason: null, approved_by: null }, quality_score: 60,
  evidence: { tests_reviewed: 1, risks_identified: 1, trace: { ac_covered: [1], ac_gaps: [] } },
  nfr_validation: { security: { status: 'CONCERNS', notes: '' }, performance: { status: 'PASS', notes: '' }, reliability: { status: 'PASS', notes: '' }, maintainability: { status: 'PASS', notes: '' } },
} as never;

test('payload echoes gate + point + questionCount + batches', () => {
  const p = buildQaClarificationsPayload('qa-gate', Q as never, { gateVerdict: 'FAIL' });
  assert.equal(p.gate, 'qa-clarifications');
  assert.equal(p.point, 'qa-gate');
  assert.equal(p.questionCount, 1);
  assert.equal(p.gateVerdict, 'FAIL');
  assert.deepEqual(p.batches, Q);
});

test('payload carries no secret-shaped key (NFR8)', () => {
  const p = buildQaClarificationsPayload('qa-fix', Q as never);
  for (const k of Object.keys(p)) {
    assert.ok(!/token|credential|secret|password/i.test(k), `unexpected secret-shaped key: ${k}`);
  }
});

test('resume schema accepts answers + a valid waiver, rejects an empty waiver, throws on bad decision', () => {
  assert.ok(qaClarificationsResumeSchema.safeParse({ decision: 'approve' }).success);
  assert.ok(qaClarificationsResumeSchema.safeParse({ decision: 'approve', answers: [{ question: 'q', answer: 'a' }], waiver: { approver: 'Jane', reason: 'low impact' } }).success);
  assert.ok(!qaClarificationsResumeSchema.safeParse({ decision: 'approve', waiver: { approver: '', reason: 'x' } }).success);
  assert.throws(() => qaClarificationsResumeSchema.parse({ decision: 'nope' }));
});

test('extractAnswers returns [] for a bare decision and the answers otherwise', () => {
  assert.deepEqual(extractAnswers({ decision: 'approve' }), []);
  assert.deepEqual(extractAnswers({ decision: 'approve', answers: [{ question: 'q', answer: 'a' }] }), [{ question: 'q', answer: 'a' }]);
});

test('applyWaiverDecision yields WAIVED+attribution only with approver AND reason (AC2)', () => {
  const waived = applyWaiverDecision(failGate, { decision: 'approve', waiver: { approver: 'Jane', reason: 'low real-world impact' } });
  assert.equal(waived.gate, 'WAIVED');
  assert.equal(waived.waiver.active, true);
  assert.equal(waived.waiver.approved_by, 'Jane');
  assert.equal(waived.waiver.reason, 'low real-world impact');
  assert.equal(isQaGateExit(waived), true);
  // input not mutated
  assert.equal(failGate.gate, 'FAIL');
});

test('applyWaiverDecision rejects an absent/empty waiver — gate stands (AC2)', () => {
  assert.equal(applyWaiverDecision(failGate, { decision: 'approve' }).gate, 'FAIL');
  assert.equal(applyWaiverDecision(failGate, { decision: 'approve', waiver: { approver: '', reason: 'x' } }).gate, 'FAIL');
});
```

### Task 4: wire the two gate branches into `qa-loop-body-step.ts`

**Files to modify:**
- `src/mastra/workflows/develop-story/steps/qa-loop-body-step.ts`

**Imports to add:**

```ts
import { gatesForStage } from '../approval-gates';
import { suspendForApproval } from '../approval-gate-step';
import {
  buildQaClarificationsPayload,
  qaClarificationsResumeSchema,
  extractAnswers,
  applyWaiverDecision,
} from '../qa-clarifications-payload';
```

**Step config** — add `suspendSchema` + `resumeSchema` to `createStep` (both inert when the gate is unset):

```ts
export const qaLoopBodyStep = createStep({
  id: 'qa-loop-body',
  description: '…unchanged…',
  inputSchema: z.object({}).passthrough(),
  outputSchema: qaLoopBodyOutputSchema,
  stateSchema: developStoryStateSchema,
  suspendSchema: z.object({}).passthrough(),       // payload = gate context (questions + verdict)
  resumeSchema: qaClarificationsResumeSchema,       // { decision, note?, answers, waiver? }
  execute: async ({ state, setState, requestContext, suspend, resumeData }) => { /* below */ },
});
```

**`execute` structure** — a resume-aware top guard, then the existing body with two interposed suspend
points. The CENTRAL rule: on a resume pass the counter is NOT re-incremented and the agents are NOT re-run.

```ts
  execute: async ({ state, setState, requestContext, suspend, resumeData }) => {
    const workingDir = repoRoot(requestContext);
    const epicId = state.epicId ?? '';
    const storyId = state.storyId ?? '';
    const reportPath = state.reportPath;
    const qaGate = gatesForStage('qa-loop-body', state.approvalGates).includes('qa-clarifications');
    const resuming = resumeData !== undefined && state.suspendedFor === 'approval';

    // ════ RESUME PASS — agents already ran on the first pass; do NOT re-increment / re-run ════
    let gate; let cycleNum; let storyFileAbs; let storyDirAbs; let storyText;
    if (resuming && state.qaResumePoint === 'qa-gate') {
      // primitive logs the decision + clears pending markers
      await suspendForApproval({ state, setState, resumeData, suspend }, { gate: 'qa-clarifications', buildPayload: () => ({}) });
      cycleNum = state.qaCycleCount ?? 1;
      gate = applyWaiverDecision(state.qaStoryGateDraft!, resumeData);            // waiver (or unchanged)
      storyFileAbs = state.resolvedStoryFile!; storyDirAbs = path.dirname(storyFileAbs);
      storyText = readFileSync(storyFileAbs, 'utf8');
      await setState({ ...state, qaResumePoint: undefined, qaClarificationAnswers: extractAnswers(resumeData) });
      // FALL THROUGH to Step 4 (truncation) / Step 5 (isQaGateExit, now WAIVED-aware) below.
    } else if (resuming && state.qaResumePoint === 'qa-fix') {
      await suspendForApproval({ state, setState, resumeData, suspend }, { gate: 'qa-clarifications', buildPayload: () => ({}) });
      cycleNum = state.qaCycleCount ?? 1;
      gate = state.qaStoryGateDraft!;                                            // gate stood from the qa-gate pass
      storyFileAbs = state.resolvedStoryFile!; storyDirAbs = path.dirname(storyFileAbs);
      storyText = readFileSync(storyFileAbs, 'utf8');
      await setState({ ...state, qaResumePoint: undefined });
      // JUMP to Step 9 (commit/push) — the fix already ran on the first pass; record the chosen approach.
      /* …commit/push, PR-diverged, write gate file, continue… (extract Steps 9–12 into a helper to reuse) */
    } else {
      // ════ FIRST PASS — the existing body, verbatim through Step 3 ════
      cycleNum = (state.qaCycleCount ?? 0) + 1;
      await setState({ ...state, qaCycleCount: cycleNum });
      if (cycleNum > MAX_QA_CYCLES) { /* …existing cap HALT… */ }
      storyFileAbs = state.resolvedStoryFile; /* …existing unresolved guard… */
      storyDirAbs = path.dirname(storyFileAbs!); storyText = readFileSync(storyFileAbs!, 'utf8');
      /* …existing Story-10.5 lite-mode preamble… */
      const qaResult = await qaStoryAgent.generate(/* …existing… */);
      const out = qaResult.object;
      gate = out.gate;

      // ── qa-gate SUSPEND POINT (after Step 3) ──
      if (qaGate && out.clarifications.length > 0) {
        await setState({ ...state, qaCycleCount: cycleNum, qaStoryGateDraft: out.gate, qaResumePoint: 'qa-gate' });
        return await suspendForApproval(
          { state: { ...state, qaCycleCount: cycleNum, qaStoryGateDraft: out.gate, qaResumePoint: 'qa-gate' }, setState, resumeData, suspend },
          { gate: 'qa-clarifications',
            buildPayload: () => buildQaClarificationsPayload('qa-gate', out.clarifications, { gateVerdict: out.gate.gate }),
            resumeLabel: 'Answer QA gate clarifications (severity / waiver / priority) before the cycle proceeds' },
        );                                                                       // first pass — suspend
      }
      // no gate / no questions → fall through to the existing Step 4 unchanged.
    }

    // ════ Step 4 — truncation check … Step 5 — isQaGateExit(gate) (WAIVED-aware) … Step 6 — empty-diff … ════
    // (the qa-gate resume path and the first-pass-no-suspend path converge here; `gate` is set in both)

    // ════ Step 7 status edge … Step 8 — qaFixAgent (thread qaClarificationAnswers into the prompt) ════
    const answersBlock = state.qaClarificationAnswers?.length
      ? `\n## QA Clarifications (operator answers)\n${state.qaClarificationAnswers.map((a) => `- ${a.question} → ${a.answer}`).join('\n')}\n`
      : '';
    const fixResult = await qaFixAgent.generate(/* …existing prompt… */ + answersBlock, /* …opts… */);
    const fixOut = fixResult.object;
    if (fixOut.blocker.halted) { /* …existing blocker HALT (owned by on-halt, not this gate)… */ }

    // ── qa-fix SUSPEND POINT (after Step 8, before Step 9) ──
    // No extra resume guard needed here: a qa-fix RESUME is handled by the top `else if (… === 'qa-fix')`
    // branch, which jumps straight to Step 9 and never re-reaches this point. So this guard fires only on
    // a genuine first arrival at the fix point (a true first pass, or a qa-gate resume that fell through).
    if (qaGate && fixOut.clarifications.length > 0) {
      await setState({ ...state, qaCycleCount: cycleNum, qaStoryGateDraft: gate, qaResumePoint: 'qa-fix' });
      return await suspendForApproval(
        { state: { ...state, qaCycleCount: cycleNum, qaStoryGateDraft: gate, qaResumePoint: 'qa-fix' }, setState, resumeData, suspend },
        { gate: 'qa-clarifications',
          buildPayload: () => buildQaClarificationsPayload('qa-fix', fixOut.clarifications),
          resumeLabel: 'Choose the qa-fix approach before the fix is committed' },
      );
    }

    // ════ Step 9 commit/push … Step 10 PR-diverged … Step 11 write gate file … Step 12 continue ════
  },
```

**Notes for the dev:**
- **Refactor for reuse, not duplication:** the qa-fix-resume path and the first-pass path both need Steps
  9–12. Extract them into a local `async function finishCycle(...)` (or keep a single linear tail both paths
  reach) so the commit/push/gate-file/continue logic is written once. Verify in the harness.
- **The qa-fix suspend guard** relies on the top-of-`execute` qa-fix-resume branch short-circuiting to Step 9
  (so a qa-fix resume never re-reaches the fix suspend point and cannot re-suspend infinitely). Verify that
  invariant in the harness: a qa-fix resume must NOT produce a second `point==='qa-fix'` suspend. If the
  engine's re-execution semantics differ from this assumption, add an explicit "already suspended for fix this
  cycle" marker before relying on the bare `fixOut.clarifications.length > 0` guard.
- On resume, `out` is **not** recomputed — `gate` comes from `state.qaStoryGateDraft`. The downstream
  `.dountil` reads `state` (`qaHalted`), not the step output, so the existing `{ qaCycleCount, qaHalted,
  lastQaGate }` return shape is unchanged.
- **D1/IV4:** none of this runs when `qaGate` is false — `out.clarifications.length > 0` is only consulted
  after the `qaGate` guard, so an empty `approvalGates` is byte-identical to HEAD (including the autonomous
  qa-fix approach choice).

### Task 5: thread answers into the qa-fix prompt

Folded into Task 4's Step-8 edit (the `answersBlock`). When `state.qaClarificationAnswers` is empty/undefined
the block is `''` → the qa-fix prompt is byte-identical to HEAD (IV4).

### Task 6: round-trip harness

**Files to create:**
- `src/mastra/workflows/develop-story/qa-clarifications-gate.harness.ts`

**Shape (mirror `approval-gate-step.harness.ts`, composed under `.dountil`):**
1. Build a throwaway `createStep` ("qa-gate-stub") whose `stateSchema` is `developStoryStateSchema`,
   `resumeSchema` is `qaClarificationsResumeSchema`, and whose `execute` replicates the Task-4 two-point gate
   logic over **fixed** stub qa-story / qa-fix outputs (no `qaStoryAgent`/`qaFixAgent` call). Parameterize the
   stub `gate` + `clarifications` + `approvalGates` per scenario, and increment a real `qaCycleCount` so the
   double-increment assertion is meaningful.
2. Compose it under `.dountil(asLinkedStep(qaGateStub), ({ state }) => shouldExitQaLoop(state))` followed by a
   stub continue step. Register on a real `Mastra` + `LibSQLStore`. **This `.dountil` composition is the point
   of the harness** — it exercises the loop-body-suspend + counter-idempotency risk.
3. Scenarios (assert + PASS banner per scenario; exit non-zero on any failure):
   - **Waiver-granted:** `approvalGates: ['qa-clarifications']`, stub FAIL gate + `[Q]`. `start` → assert
     `status==='suspended'`, `suspendedFor==='approval'`, `pendingApproval.gate==='qa-clarifications'`,
     payload `point==='qa-gate'`. Resume `{ decision:'approve', waiver:{ approver:'Jane', reason:'…' } }` →
     assert the gate became WAIVED, `isQaGateExit` true, `qaHalted===true`, `approvalLog.length===1`,
     `qaCycleCount` unchanged from the pre-suspend value (counter NOT re-incremented), pending markers cleared.
   - **Waiver-rejected:** same suspend, resume `{ decision:'approve' }` → assert the gate stays FAIL and the
     loop does NOT exit as WAIVED (proceeds to the qa-fix path / next cycle).
   - **Fix-approach:** stub a non-exit gate + a qa-fix output with `[Q]` → assert the SECOND suspend
     (`point==='qa-fix'`); resume with answers → assert the cycle continues past commit/push and the approach
     is recorded.
   - **Clean-PASS:** stub a PASS gate + zero clarifications → assert never `'suspended'`, cycle exits via
     R3-19, `approvalLog` empty.
   - **Gate-unset:** `approvalGates: []`, non-empty stub `[Q]` → assert never `'suspended'`, `qaCycleCount`
     incremented exactly once, new State fields unset, `approvalLog` empty.

**If the loop-body multi-point resume does NOT round-trip:** fall back to splitting the loop body into two
dedicated linear steps (`qa-gate-step` → `qa-fix-step`) inside the loop, each with a single `resumeData`
guard. Document the chosen path in the Dev Agent Record.

### Task 7: verify

```bash
npm test                                                                          # payload spec passes
node_modules/.bin/tsx src/mastra/workflows/develop-story/qa-clarifications-gate.harness.ts   # PASS banner
npx tsc --noEmit                                                                   # exit 0
git diff src/mastra/index.ts                                                       # empty
```

## Key Patterns and References

- **Sibling gate (the closest template):** `review-clarifications-payload.ts` + the gate branch in
  `review-story-step.ts` (Story 13.7) — same payload-module + step-branch + extended-resume-schema shape.
  13.8 adds the **second** suspend point, the **waiver**, and the **loop-body counter-idempotency** guard.
- **The primitive:** `approval-gate-step.ts:50-85` (`suspendForApproval`) — two-phase suspend/resolve;
  `approval-decision.ts:14-26` documents the 13.7/13.8 extend-the-resume-payload contract.
- **The agents already emit clarifications:** `qa-gate-output.ts:69-76` (qaStory: gate + clarity +
  clarifications) and `qa-fix-output.ts:54-80` (qaFix: fixApproach + clarifications).
- **The waiver exit is already enforced:** `qa-loop-check.ts:37-52` (`isQaGateExit` — WAIVED only with
  active + reason + approved_by). 13.8 supplies the approver via `applyWaiverDecision`; the predicate is
  unchanged.
- **Registry:** `approval-gates.ts:40-43,72-82` (`GATE_REGISTRY['qa-clarifications'].stage === 'qa-loop-body'`,
  `gatesForStage`).
- **Spine composition:** `develop-story-workflow.ts:142-149` — QA runs in `.dountil`, exit reads `state`.
- **The loop body being modified:** `qa-loop-body-step.ts:182-365` (the 12-step cycle; suspend points after
  Step 3 and after Step 8).
- **Resume entrypoint:** `resume-run.ts:99-145` (`resumeDevelopStoryRun` — warm/cold re-materialize).
- **Harness template:** `approval-gate-step.harness.ts:1-274`.

## Testing Approach

- Pure helpers (`qa-clarifications-payload.ts`, incl. `applyWaiverDecision`) → co-located `.spec.ts` under
  `npm test` (`node --experimental-strip-types`). The waiver resolver is the testable heart of AC2.
- `@mastra/core`-importing step (`qa-loop-body-step.ts`) → `tsc --noEmit` + the `*.harness.ts` (run via
  `tsx`, skipped by `npm test`).
- The harness MUST compose the gate under `.dountil` (not the linear spine) and resume via the production
  `resumeDevelopStoryRun` to exercise all three design risks (loop-body suspend + counter idempotency +
  multi-point disambiguation), and MUST assert both the waiver-granted and waiver-rejected outcomes.
