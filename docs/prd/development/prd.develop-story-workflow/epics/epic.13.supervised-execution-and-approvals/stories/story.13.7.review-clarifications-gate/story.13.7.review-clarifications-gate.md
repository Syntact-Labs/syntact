---
epic: epic.13.supervised-execution-and-approvals
epic_number: 13
story_number: 7
title: "review-clarifications gate (restores the review interview, FR27)"
status: "accepted"
priority: "Medium"
prd_source: "docs/prd/development/prd.develop-story-workflow/prd.develop-story-workflow.md (relative Story 7.7, FR27)"
story_type: "supervised-execution gate / review-stage wiring"
risk_level: "medium"
estimated_effort_hours: 8
created: 2026-06-11
updated: 2026-06-12
completed_date: 2026-06-12
dependencies: ["13.1", "13.2"]
github_issue: 142
pr_number: 148
---

# Story 13.7: `review-clarifications` gate (FR27)

| Field | Value |
|-------|-------|
| GitHub Issue | [#142](https://github.com/Gamaroff/syntact/issues/142) |
| Parent Epic | [#49](https://github.com/Gamaroff/syntact/issues/49) |

> **A question/answer gate — a thin application of the Story 13.2 primitive at the FR5 review stage.**
> This story wires the `review-clarifications` gate into the **real review stage** (`reviewStoryStep`, the
> run-review arm of the Stage-2 `.branch`) so a supervised run pauses to ask the operator the same
> clarifying questions the interactive review skills ask (QP1→QP2→QP3), then feeds the answers into both
> the review doc edits and the develop stage's context (FR6). It adds **no** new suspend/resume machinery —
> it delegates the suspend + decision-logging to `suspendForApproval` (Story 13.2) and gates on
> `gatesForStage('review-story', state.approvalGates)` (Story 13.1). Unlike the approve/deny gates (13.3),
> the clarifications resume payload is a **superset** — it carries the human's answers, not just a
> decision — exactly as `approval-decision.ts` reserves: *"the clarifications gates (13.7/13.8) reuse
> approve/deny and EXTEND the resume payload with answers."* With `review-clarifications` **absent** from
> `approvalGates` (the default), `reviewStoryStep` is byte-behaviour-identical to HEAD — the autonomous
> baseline (FR19) is preserved bit-for-bit. [Source: epic.13 §Story 13.7; prd FR27; approval-decision.ts:14-21]

## Status

accepted

**Review**: ✅ All review recommendations from `story.13.7.review.1.review-clarifications-gate.md` implemented 2026-06-12 (resume-pass `setState` → `onResolve` hook; NFR8 citation; Task 6 go/no-go checkpoint).

## Definition of Done - PASSED ✅

**Status:** ACCEPTED

### QA Report Summary

**QA Report**: `story.13.7.qa.1.review-clarifications-gate.md`
**Gate File**: `story.13.7.gate.1.review-clarifications-gate.yml`
**Gate Status**: ✅ PASS
**Quality Score**: 100/100

All Definition of Done criteria have been verified:

✅ **Acceptance Criteria:** 5/5 met + 4/4 Integration Verifications (traceability matrix 9/9 full)
✅ **Unit Tests:** `review-clarifications-payload.spec.ts` (9 tests); full suite npm test 621/621 pass
✅ **Round-trip Harness:** `review-clarifications-gate.harness.ts` PASS (ambiguous / clean-doc / gate-unset) — branch-arm suspend proven via production `resumeDevelopStoryRun`
✅ **Typecheck:** `npx tsc --noEmit` exit 0 (IV4); `src/mastra/index.ts` unchanged (IV3)
✅ **PR:** #148 → `feature/epic.13.supervised-execution-and-approvals` (QA-approved, pending merge)
✅ **Security Review:** PASS — NFR8 enforced structurally (gate-context-only payload, asserted in spec); no auth/crypto/IO; opt-in/inert by default
✅ **Maintainability:** PASS — additive (one optional State field, no migration), follows 13.2/13.3 sibling patterns, thorough JSDoc

**Story marked as ACCEPTED on:** 2026-06-12

**Detailed Verification Log:** See `story.13.7.dod.1.review-clarifications-gate.md` for complete verification evidence.

## Story

**As a** reviewer,
**I want** the workflow to ask me the same clarifying questions the interactive review skills ask (QP1–QP3),
**so that** ambiguities/conflicts/gaps are resolved before development burns iterations on a wrong assumption.

## Acceptance Criteria

**Given** `review-clarifications` in `approvalGates` and the `reviewAgent` (Epic 9 global, Story 9.1),
**When** the review stage (FR5) runs,

1. **Then** the `reviewAgent` emits its clarifications as **structured output**
   (`{ question, header, options: { label, description }[] }[]`, ≤3 batches of 1–4, preserving the source
   QP1→QP2→QP3 structure→technical→quality grouping) — already produced unconditionally by the agent and
   surfaced only when the gate is active.
2. **And** the stage `suspend()`s with the questions payload; the human's answers (`resumeData`,
   `resumeSchema`-validated) feed **both** the review recommendations/doc edits **and** the develop
   stage's context (FR6).
3. **And** a clean document (zero questions) proceeds **without** suspending (no spurious pause), and a
   skipped review (Stage-2a skip arm) likewise never suspends.
4. **And** answers are recorded in `approvalLog` + the audit report (NFR7/NFR10).
5. **And** with the gate unset, the review stage runs fully autonomously (FR19) — byte-behaviour-identical
   to HEAD.

**Integration Verification:**

- **IV1**: a story fixture with an ambiguous AC (the `reviewAgent` returns ≥1 clarification) suspends with
  the batched questions in the payload (`state.suspendedFor==='approval'`,
  `state.pendingApproval.gate==='review-clarifications'`); on a resume carrying answers, the resolved
  answers are persisted (`state.reviewClarificationAnswers`) and visible to the develop agent's
  iteration-1 context, and `approvalLog` gains one entry.
- **IV2**: a clean-doc fixture (`out.clarifications` empty) does **not** suspend — the review step
  completes and the run advances to the develop loop; `approvalLog` stays empty.
- **IV3**: a default run (`approvalGates: []`) takes the autonomous review path unchanged — `reviewStoryStep`
  takes **no** suspend path and is byte-behaviour-identical to HEAD; the `weatherAgent` / `weather-tool` /
  scorers / composite store / composition load and run unchanged.
- **IV4**: `tsc --noEmit` clean.

## Tasks / Subtasks

> Detailed implementation guide: [story.13.7.plan.review-clarifications-gate.md](story.13.7.plan.review-clarifications-gate.md)

- [x] **Task 1: Add the pure `review-clarifications` payload + extended resume schema** (AC: 1, 2)
  - [x] Create `src/mastra/workflows/develop-story/review-clarifications-payload.ts` — a strip-types-safe
        module (imports `zod` + the pure `./approval-decision` and the `./state` *type only*; **no**
        `@mastra/core` import so it is unit-testable under `node --experimental-strip-types`). Named exports
        only, no default. [Source: project memory — test-runner-strip-types-constraints; approval-decision.ts:1 zod-only pattern]
  - [x] Export `buildReviewClarificationsPayload(clarifications: Clarification[]): Record<string, unknown>`
        — assembles the suspend payload from the **already-produced** `out.clarifications` array:
        `{ gate: 'review-clarifications', questionCount, batches: clarifications }` (the `{ question, header,
        options }[]` shape). NFR8: gate context only — questions carry no resolved secret/token. [Source:
        review-output.ts:60 clarifications; clarification.ts:19-27; epic.13 §Story 13.7 AC1; NFR8]
  - [x] Export `reviewClarificationsResumeSchema = approvalResumeSchema.extend({ answers: z.array(z.object({
        question: z.string(), answer: z.string() })).default([]) })` — the **superset** of the canonical
        `{ decision, note? }` resume schema reserved for the clarifications gates. The `decision` is
        `approve`/`continue` (proceed); `answers` carries the human's per-question choices. [Source:
        approval-decision.ts:21-26 "13.7/13.8 extend, not replace, this"; epic.13 §Story 13.7 AC2]
  - [x] Export `extractAnswers(resumeData: unknown): { question: string; answer: string }[]` — parse
        `resumeData` via `reviewClarificationsResumeSchema` and return `answers` (empty array when absent).
        Pure; the gate step persists the result to State. [Source: epic.13 §Story 13.7 AC2/AC4]
- [x] **Task 2: Add the additive `reviewClarificationAnswers` State field** (AC: 2, 4)
  - [x] Add `reviewClarificationAnswers: z.array(z.object({ question: z.string(), answer: z.string() }))
        .optional()` to `developStoryStateSchema` in `src/mastra/workflows/develop-story/state.ts`, in the
        additive-only style of the Story 10.4 / 10.5 / 11.3 field additions (no field renamed, retyped, or
        removed). It rides the **existing** `stateSchema` — **no new entity, no migration** (CR2/NFR6); the
        LibSQL snapshot serializes the whole state object. [Source: state.ts:124-209 additive-field
        convention; epic.13 §Stories Breakdown "no new database entities"]
  - [x] JSDoc the contract: written by `reviewStoryStep` on the resume pass; read by `develop-loop-body-step`
        at iteration 1 to thread the answers into the develop agent's context (FR6); mirrored into the audit
        report alongside the `approvalLog` entry. [Source: develop-loop-body-step.ts:174-221; epic.13 §Story 13.7 AC2/AC4]
- [x] **Task 3: Co-located spec for the payload + resume helpers** (AC: 1, 2)
  - [x] Create `src/mastra/workflows/develop-story/review-clarifications-payload.spec.ts` (`node:test` +
        `node:assert/strict`, strip-types-safe — import `./review-clarifications-payload.ts` WITH the `.ts`
        extension). [Source: approval-decision.spec.ts:1-2 import-extension pattern]
  - [x] Assert `buildReviewClarificationsPayload` echoes `gate: 'review-clarifications'`, a `questionCount`
        equal to the input length, and the batches; assert the payload carries **no** secret-shaped key
        (`token`/`credential`/`secret`/`password`) — a structural NFR8 guard. [Source: NFR8]
  - [x] Assert `reviewClarificationsResumeSchema` **accepts** `{ decision: 'approve', answers: [{question,
        answer}] }`, **strips/ignores** unknown keys via `.parse`, and that `extractAnswers` returns the
        answers (and `[]` for a bare `{ decision: 'approve' }`). Assert a bogus `decision` **throws** (the
        gate must not proceed on garbage — the shared `approvalResumeSchema` guard). [Source:
        approval-decision.ts:92 parse-throws; epic.13 §Story 13.7 AC2]
- [x] **Task 4: Wire the `review-clarifications` gate into `reviewStoryStep`** (AC: 1, 2, 3, 5)
  - [x] Destructure `suspend`, `resumeData` into the `reviewStoryStep.execute` context (alongside the
        existing `state`, `setState`, `requestContext`). Add `suspendSchema` (a passthrough payload object)
        and `resumeSchema = reviewClarificationsResumeSchema` to the `createStep` config — both inert when
        the gate is unset (the step never suspends). [Source: review-story-step.ts:24-30; approval-gate-step.harness.ts:76-80]
  - [x] **Idempotency guard (avoid a double agent call on resume):** wrap the expensive first-pass work
        (`reviewAgent.generate`, the `out.halt` check, the `appendStageTransition('review')` report write)
        in `if (resumeData === undefined) { ... }`. On the **resume** pass the agent does **not** re-run —
        the step short-circuits straight to the answer-persist + `return { ok: true, review: ... }`. Mastra
        re-executes `execute` from the top on resume, so guarding prevents a second model call and a
        double report-transition. [Source: develop-story-workflow re-execution semantics; review-story-step.ts:36-55]
  - [x] **No-op + skip-question guard (FR19/IV3 + AC3):** after `out` is computed and **not** halted, only
        enter the gate path when
        `gatesForStage('review-story', state.approvalGates).includes('review-clarifications')`
        **AND** `out.clarifications.length > 0`. An empty `approvalGates` (or zero questions) falls straight
        through to the existing report-transition + `return { ok: true, review: out }` — the
        byte-behaviour-identical baseline. The Stage-2a skip arm (`skipReviewStep`) never runs the agent, so
        it produces no clarifications and never suspends. [Source: approval-gates.ts:72-82; develop-story-workflow.ts:124-127]
  - [x] **First pass (suspend):** delegate to `suspendForApproval({ state, setState, resumeData, suspend },
        { gate: 'review-clarifications', buildPayload: () => buildReviewClarificationsPayload(out.clarifications),
        resumeLabel: 'Answer review clarifications (QP1–QP3) before development proceeds' })` and `return`
        the suspend sentinel when `resumeData === undefined`. The primitive sets `suspendedFor='approval'` +
        `pendingApproval`. [Source: approval-gate-step.ts:50-67]
  - [x] **Resume pass (resolve + persist):** the primitive's resume leg parses `{ decision, note? }` (it
        `.parse`s with `approvalResumeSchema`, which **ignores** the extra `answers` key) and appends the
        `approve`/`continue` decision to `approvalLog`. Persist the answers via the primitive's **`onResolve`
        hook** (fires *after* the primitive's resume-pass `setState`), reconstructing the resolved state from
        `outcome.logEntry` with `appendApprovalLog` and writing `reviewClarificationAnswers: extractAnswers(resumeData)`
        in the same write. **Do NOT** issue a second `setState({ ...state, reviewClarificationAnswers })` on the
        stale closure `state` — its `approvalLog` lacks the appended entry and its markers are still set, so that
        write would revert the primitive's resume mutations (drops the log entry, restores the pending markers →
        breaks AC4/IV1). See the API Specifications block for the exact form; confirm Mastra's `setState`
        merge/replace semantics in the Task 6 harness (IV1 asserts `approvalLog.length===1` + cleared markers).
        Then `return { ok: true, review: { resumed: true } }`; the develop loop reads `reviewClarificationAnswers`
        at iteration 1 (Task 5). [Source: approval-gate-step.ts:49 onResolve hook, :70-103; approval-decision.ts:92]
- [x] **Task 5: Thread the answers into the develop stage context (FR6)** (AC: 2)
  - [x] In `src/mastra/workflows/develop-story/steps/develop-loop-body-step.ts`, at iteration 1 (the
        `if (iterNum === 1)` context-assembly branch), append a `## Review Clarifications (operator answers)`
        section to `developPrompt` when `state.reviewClarificationAnswers?.length` — formatted as
        `- {question} → {answer}` lines. Non-blocking: absent/empty answers add nothing (the autonomous
        path is unchanged). [Source: develop-loop-body-step.ts:176-221; epic.13 §Story 13.7 AC2 "feed … the
        develop stage's context (FR6)"]
  - [x] Confirm the threading is additive — when the gate is unset, `reviewClarificationAnswers` is
        `undefined` and the develop prompt is byte-identical to HEAD (IV3). [Source: epic.13 §Compatibility Requirements]
- [x] **Task 6: Suspend/resume round-trip harness (ambiguous + clean-doc + gate-unset)** (AC: 1, 2, 3, 5; IV1, IV2, IV3)
  - [x] Create `src/mastra/workflows/develop-story/review-clarifications-gate.harness.ts` — a `*.harness.ts`
        (NOT a `.spec.ts`, so `npm test`'s strip-types runner skips it; run via `node_modules/.bin/tsx`).
        Mirror `approval-gate-step.harness.ts`: build a THROWAWAY workflow whose `stateSchema` is the real
        `developStoryStateSchema`, with a gate step that replicates `reviewStoryStep`'s gate branch over a
        **stub** review output (fixed `out.clarifications`) — avoiding the real `reviewAgent`/model call —
        and a **stub** develop-body step that records the prompt it received. Use a real `Mastra` +
        `LibSQLStore` and resume via the production `resumeDevelopStoryRun` entrypoint. [Source:
        approval-gate-step.harness.ts:1-274]
  - [x] **Go/no-go checkpoint (run BEFORE editing `review-story-step.ts`):** the `.branch`-arm-suspend
        round-trip is the highest-risk unknown. Stand up this harness and prove the ambiguous scenario reaches
        `status==='success'` on resume **first**. If the branch-arm suspend does **not** round-trip, STOP and
        take the documented post-branch dedicated-linear-step fallback (see *Design decision — where the gate
        suspends*) before wiring the production step. [Source: story.12.5 spike; epic.13 §Story 13.5 IV note]
  - [x] **Ambiguous round-trip (IV1/AC2):** seed a stub `out.clarifications` of ≥1 question; `start` →
        assert `status==='suspended'`, `state.suspendedFor==='approval'`,
        `state.pendingApproval.gate==='review-clarifications'`, and the payload carries the batched
        `questionCount`; resume `{ decision:'approve', answers:[{question,answer}] }` → assert
        `status==='success'`, `state.reviewClarificationAnswers` is set, the stub develop body received a
        prompt containing the answer text, `approvalLog` has one entry, and `suspendedFor`/`pendingApproval`
        are cleared.
  - [x] **Clean-doc round-trip (IV2/AC3):** a run whose stub `out.clarifications` is empty → assert it does
        **NOT** suspend (`status` is terminal, never `'suspended'`), the develop body ran directly, and
        `approvalLog` stays empty.
  - [x] **Gate-unset baseline (IV3/AC5):** a run with `approvalGates: []` (and a non-empty stub
        `out.clarifications`) → assert it does **NOT** suspend, the review body completes,
        `reviewClarificationAnswers` stays unset, and `approvalLog` stays empty — proving the no-op guard
        preserves the autonomous path.
- [x] **Task 7: Verify the autonomous baseline + typecheck** (AC: 3, 5; IV3, IV4)
  - [x] Run `npm test` — the new `review-clarifications-payload.spec.ts` passes; existing specs unaffected.
  - [x] Run `node_modules/.bin/tsx src/mastra/workflows/develop-story/review-clarifications-gate.harness.ts`
        — prints the PASS banner for ambiguous / clean-doc / gate-unset round-trips (IV1/IV2/IV3).
  - [x] Run `npx tsc --noEmit` — exit 0 (IV4).
  - [x] Confirm `git diff src/mastra/index.ts` is empty (no new registration) and that, with the gate unset,
        the `reviewStoryStep` change is a pure pass-through wrapper around the unchanged body (IV3).

## Dev Notes

### Previous Story Insights

This story applies the **Story 13.2** primitive (`suspendForApproval`) and the **Story 13.1** registry
(`gatesForStage`) to the **real review stage** — the third concrete gate in the epic and the first
**question/answer** gate (13.3 pre-finalise + 13.4 on-halt are approve/deny/continue gates). Carry-forward
facts verified against HEAD:

- **The 13.2 primitive is the whole HITL mechanism.** `suspendForApproval(ctx, opts)` is two-phase: first
  pass sets `suspendedFor='approval'` + `pendingApproval` and returns the engine suspend sentinel; resume
  pass validates the decision, appends `approvalLog`, and clears the pending markers. This story supplies
  the call site + payload + the answer-persist on resume; it adds **no** new suspend/resume code. [Source:
  approval-gate-step.ts:50-85]
- **The clarifications resume payload is a documented superset, not a new primitive.** `approval-decision.ts`
  reserves the design explicitly: *"the clarifications gates (13.7/13.8) reuse approve/deny and EXTEND the
  resume payload with answers"* and *"13.7/13.8 extend, not replace, this."* So the gate's `resumeSchema` is
  `approvalResumeSchema.extend({ answers })`. The primitive's resume leg `.parse`s with the **base**
  `approvalResumeSchema` (non-strict — extra keys are ignored, not rejected), so it still logs the decision
  correctly while the gate step separately extracts the `answers`. [Source: approval-decision.ts:14-26,92]
- **The `reviewAgent` already emits `clarifications` unconditionally.** `reviewOutputSchema.clarifications`
  is `z.array(clarificationSchema).max(12)` — *"Structured clarifications — always produced (AC4)."* The
  shared `clarificationSchema` is the exact `{ question, header, options: { label, description }[] }` shape
  AC1 specifies (options `.min(2).max(4)`), with `isValidClarificationBatching` enforcing the ≤3×4
  budget. This gate only **reads** `out.clarifications` and suspends on a non-empty array; it adds **no**
  agent change (the structured-output mode was delivered in Epic 9 / Story 9.1). [Source: review-output.ts:60;
  clarification.ts:19-42]
- **Strip-types test boundary (unchanged):** pure zod-only modules get a `.spec.ts`
  (`review-clarifications-payload.ts`); files importing `@mastra/core` (`review-story-step.ts`,
  `develop-loop-body-step.ts`) have **no** spec and are covered by `tsc --noEmit` + a `*.harness.ts`.
  [Source: project memory — test-runner-strip-types-constraints; develop-story-workflow.spec.ts:1-8]
- **`bail()`/teardown is NOT this gate's concern.** A clarifications gate is a question/answer pause whose
  meaningful decision is **proceed** (approve/continue) carrying answers — there is no deny→teardown path
  in the FR27 happy flow (deny/abort disposition belongs to the approve/deny gates 13.3/13.4 and the
  cross-cutting teardown of 13.6). If a future operator wants to abort from the review interview, that is
  the orthogonal `on-halt` / abort path, not this gate. [Source: epic.13 §Story 13.7; epic.13 §Story 13.6]

### Data Models

This story adds **one additive State field and no migration** — every other field it touches is pre-typed
(CR2/NFR6):

- **New (additive):** `reviewClarificationAnswers?: { question: string; answer: string }[]` on
  `developStoryStateSchema`. Written by `reviewStoryStep` on the resume pass; read by `develop-loop-body-step`
  at iteration 1. It rides the existing `stateSchema` and the existing LibSQL snapshot store — **no new
  entity, no migration**, in the same additive-only style as the Story 10.4 (`qaCycleCount`, `lastQaGate`,
  `prUrl`), 10.5, and 11.3 field additions. [Source: state.ts:124-209; epic.13 §Stories Breakdown]
- **Reads** `state.approvalGates` (the input echo — Story 13.1) to gate the suspend, and
  `state.resolvedStoryFile`/`state.reportPath`/`state.epicId`/`state.storyId` (the existing review-step
  reads) unchanged. [Source: review-story-step.ts:30-57; approval-gates.ts:72-82]
- **Writes (via the 13.2 primitive)** `suspendedFor='approval'`, `pendingApproval`, `approvalLog`; the gate
  step additionally writes `reviewClarificationAnswers`. No existing field is reshaped. [Source:
  approval-gate-step.ts:60-83; state.ts:243-265]
- **No `terminalReason` write** — a clarifications proceed never tears down. The `approvalLog` entry records
  `decision: 'approve'` (or `'continue'`); the answers live in `reviewClarificationAnswers` + the report.
  [Source: approval-decision.ts:99-102; epic.13 §Story 13.7 AC4]

### API Specifications

No HTTP/REST surface (headless Mastra workflow). The "contract" is the new payload/resume helpers + the
gate branch wired into `reviewStoryStep`:

```ts
// src/mastra/workflows/develop-story/review-clarifications-payload.ts (NEW — pure, zod-only)
import { z } from 'zod';
import { approvalResumeSchema } from './approval-decision';
import type { Clarification } from '../../agents/develop-story/clarification';

/** Build the review-clarifications suspend payload from the agent's already-produced clarifications.
 *  Gate context only — NFR8 (questions carry no resolved secret). */
export function buildReviewClarificationsPayload(clarifications: Clarification[]): Record<string, unknown>;
// → { gate: 'review-clarifications', questionCount, batches: Clarification[] }

/** Superset of { decision, note? } reserved for the clarifications gates (approval-decision.ts:21). */
export const reviewClarificationsResumeSchema = approvalResumeSchema.extend({
  answers: z.array(z.object({ question: z.string(), answer: z.string() })).default([]),
});

/** Parse resumeData → answers (empty when absent). */
export function extractAnswers(resumeData: unknown): { question: string; answer: string }[];

// src/mastra/workflows/develop-story/steps/review-story-step.ts (MODIFIED — gate branch + idempotency guard)
// execute: async ({ state, setState, requestContext, suspend, resumeData }) => {
//   if (resumeData === undefined) {
//     /* ...existing reviewAgent.generate + halt-check + report-transition, computing `out`... */
//     if (gatesForStage('review-story', state.approvalGates).includes('review-clarifications')
//         && out.clarifications.length > 0) {
//       return await suspendForApproval(
//         { state, setState, resumeData, suspend },
//         { gate: 'review-clarifications',
//           buildPayload: () => buildReviewClarificationsPayload(out.clarifications),
//           resumeLabel: 'Answer review clarifications (QP1–QP3) before development proceeds' },
//       );                                         // first pass — suspend
//     }
//     return { ok: true as const, review: out };   // no gate / no questions — unchanged baseline
//   }
//   // resume pass — persist the answers via the primitive's onResolve hook (fires AFTER its resume-pass setState).
//   //
//   // ⚠️ DO NOT add a naive second `await setState({ ...state, reviewClarificationAnswers })` after this call.
//   //   The primitive's resume leg (approval-gate-step.ts:94-100) already does its own
//   //   setState({ ...ctx.state, suspendedFor: undefined, pendingApproval: undefined, approvalLog: appendApprovalLog(...) }).
//   //   The closure `state` is the PRE-resolution snapshot — its `approvalLog` lacks the just-appended entry and
//   //   its markers are still set. Any follow-on write that spreads `...state` without re-appending the log would
//   //   revert the primitive's writes (drops the approvalLog entry, restores pending markers → breaks AC4 / IV1).
//   //
//   //   Robust form (correct under BOTH merge- and replace-style setState): inside onResolve, reconstruct the
//   //   resolved state from `outcome.logEntry` using the SAME appendApprovalLog reducer the primitive uses — so the
//   //   single logEntry is appended exactly once to the pre-resolution log — and add the answers in the same write:
//   await suspendForApproval(
//     { state, setState, resumeData, suspend },
//     {
//       gate: 'review-clarifications',
//       buildPayload: () => ({}),
//       onResolve: async (outcome) =>
//         await setState({
//           ...state,
//           suspendedFor: undefined,
//           pendingApproval: undefined,
//           approvalLog: appendApprovalLog(state.approvalLog, outcome.logEntry),
//           reviewClarificationAnswers: extractAnswers(resumeData),
//         }),
//     },
//   );
//   return { ok: true as const, review: { resumed: true } };
// }
//
// (`appendApprovalLog` is the pure reducer already exported from ./approval-decision.) Harness IV1 is the gate
// that PROVES the ordering: it asserts `approvalLog.length === 1` AND that the pending markers are cleared after
// resume — if the answers-persist write is mis-ordered, IV1 fails. Confirm Mastra's setState merge/replace
// semantics in the harness; the form above is safe either way.
```

The verified `@mastra/core 1.38.0` operators (do not re-verify — confirmed in 13.2):
`suspend(payload, { resumeLabel })`, `setState(state)`, `resumeData`, step-level
`suspendSchema`/`resumeSchema`, and `run.resume(...)` via `resumeDevelopStoryRun`. [Source: story.13.2
§API Specifications]

### Design decision — where the gate suspends (inside `reviewStoryStep`, inside the `.branch` arm)

The review stage is **not** a linear-spine step — it runs as the run-review arm of a Stage-2 `.branch`
(`develop-story-workflow.ts:124-127`, wrapped in `asLinkedStep`). Two design facts follow:

- **The gate lives inside `reviewStoryStep`** (mirroring how 13.3 lives inside `finaliseStep`), so the
  suspend fires only on the arm that actually runs the agent. The skip arm (`skipReviewStep`, taken when
  `state.reviewSkip === true`) never invokes the agent → no clarifications → no suspend, satisfying AC3's
  "skipped review never suspends" for free. [Source: develop-story-workflow.ts:115-127]
- **Suspend-from-within-a-`.branch`-arm is the key risk to verify.** The Story 12.5 spike confirmed
  step-level `suspend()`/`run.resume()` on the **linear** spine; resuming a step nested inside a `.branch`
  arm is a new wrinkle. Task 6's harness MUST prove the round-trip end-to-end (suspend → `resumeDevelopStoryRun`
  → success) with the gate step composed under `.branch` exactly as the spine composes it. **Fallback if the
  branch-arm resume does not round-trip:** move the gate to a dedicated linear step placed immediately after
  the `.branch` (reading the review output the branch surfaces), at the cost of persisting the review object
  to State across the branch boundary. Resolve this in the harness before wiring the production step.
  [Source: epic.13 §Story 13.5 IV note "verify the exact resume verb … before relying on a CLI resume";
  story.12.5 spike]

### Design decision — resume re-execution idempotency (guard the agent + report write)

Mastra re-executes a suspended step's `execute` from the top on resume (with `resumeData` populated). If
the `reviewAgent.generate` call sits unguarded before the suspend, it would **fire a second model call** on
resume — wasteful and non-deterministic (the clarifications could differ from the ones the human answered),
and `appendStageTransition('review')` would double-append. The mitigation is the standard suspend idempotency
guard: wrap the agent call + halt-check + report-transition in `if (resumeData === undefined) { … }`, so the
resume pass short-circuits straight to the answer-persist + return. The downstream develop loop reads from
`state` (not the review step's output — `develop-story-workflow.ts:140` `.dountil` reads `state`), so the
resume pass's minimal `{ ok: true, review: { resumed: true } }` return is harmless. [Source:
review-story-step.ts:36-58; develop-loop-body-step.ts:140; develop-story-workflow.ts:140]

### Flow

```yaml
title: Story 13.7 — review-clarifications gate (suspend the FR5 review stage to ask QP1–QP3)
type: sequenceDiagram
assumptions: >
  reviewStoryStep runs the reviewAgent (which always emits out.clarifications), then checks
  gatesForStage('review-story', approvalGates) AND out.clarifications.length > 0. When the gate is active
  and there are questions it delegates to the 13.2 suspendForApproval primitive with a questions payload.
  First pass suspends (gate context only, no secret). The operator resumes with { decision:'approve',
  answers:[...] }: the primitive logs the decision to approvalLog; the gate step persists answers to
  state.reviewClarificationAnswers and proceeds. The develop loop reads those answers into its iteration-1
  context (FR6). Zero questions, a skipped review, or an empty approvalGates take no suspend path (FR19).
```

```mermaid
sequenceDiagram
    participant RS as reviewStoryStep (Stage 2, run-review arm)
    participant Agent as reviewAgent (emits clarifications)
    participant Reg as gatesForStage (13.1)
    participant Prim as suspendForApproval (13.2)
    participant Human as Operator (run.resume)
    participant Dev as develop-loop-body (Stage 3, iter 1)

    RS->>Agent: generate (structuredOutput) → out.clarifications[]
    RS->>Reg: gatesForStage('review-story', state.approvalGates)
    alt gate inactive OR zero questions OR skip arm (FR19 baseline)
        Reg-->>RS: []  → skip gate
        RS-->>Dev: { ok:true, review:out } → develop loop (no answers)
    else gate active AND ≥1 question
        Reg-->>RS: ['review-clarifications']
        RS->>Prim: suspendForApproval(ctx, { buildReviewClarificationsPayload })  [resumeData absent]
        Prim->>Prim: setState(suspendedFor='approval', pendingApproval{questions})
        Prim-->>Human: status='suspended' (questions surfaced; no secret)
        Human->>Prim: run.resume({ decision:'approve', answers:[...] })
        Prim->>Prim: append approvalLog[approve]; clear pending markers
        RS->>RS: setState(reviewClarificationAnswers = extractAnswers(resumeData))
        RS-->>Dev: proceed → develop loop
        Dev->>Dev: iter-1 prompt += "## Review Clarifications (operator answers)"
    end
```

**Architectural assumptions:** the gate is a thin branch on `reviewStoryStep`; it owns the activation +
zero-question check, the questions payload, and the answer-persist on resume. All suspend/resume/audit
mechanics belong to the 13.2 primitive; the answers travel to develop via an additive State field, not the
step's output. The suspend pause reuses the Epic-11 durability machinery (no working-dir cleanup on the
pause; re-materialize on resume).

### File Locations

> **Directory note:** the production modules co-locate with `state.ts` under
> `src/mastra/workflows/develop-story/` (and `review-story-step.ts` / `develop-loop-body-step.ts` under its
> `steps/` subdir); the payload module imports the shared `Clarification` type from the agents tree
> (`../../agents/develop-story/clarification`), the same module `review-output.ts` re-exports. Only the
> harness cross-imports `resumeDevelopStoryRun` from the sibling `src/mastra/workspace/develop-story/` —
> the same convention `approval-gate-step.harness.ts` uses. [Source: review-output.ts:18; approval-gate-step.harness.ts:37-38]

- **New:** `src/mastra/workflows/develop-story/review-clarifications-payload.ts` — pure (zod-only) payload
  builder + extended resume schema + `extractAnswers`. Named exports, no default. [Source: coding-standards.md
  §Naming; approval-decision.ts:1 zod-only pattern]
- **New:** `src/mastra/workflows/develop-story/review-clarifications-payload.spec.ts` — co-located `node:test`
  spec (imports `./review-clarifications-payload.ts` WITH `.ts` extension for the strip-types runner).
  [Source: approval-decision.spec.ts:1-2]
- **New:** `src/mastra/workflows/develop-story/review-clarifications-gate.harness.ts` — ambiguous + clean-doc
  + gate-unset round-trip harness (run via `tsx`, skipped by `npm test`). Mirrors `approval-gate-step.harness.ts`.
  [Source: approval-gate-step.harness.ts:1-34]
- **Modified:** `src/mastra/workflows/develop-story/steps/review-story-step.ts` — add the gate branch +
  idempotency guard inside `execute` + `suspendSchema`/`resumeSchema` on the step config. The existing review
  body is unchanged and runs on the no-gate / no-question / first-pass path. [Source: review-story-step.ts:24-60]
- **Modified:** `src/mastra/workflows/develop-story/state.ts` — add the additive `reviewClarificationAnswers`
  field (no reshape). [Source: state.ts:124-209 additive convention]
- **Modified:** `src/mastra/workflows/develop-story/steps/develop-loop-body-step.ts` — thread
  `state.reviewClarificationAnswers` into the iteration-1 develop prompt (FR6). [Source: develop-loop-body-step.ts:176-221]
- **Untouched:** `src/mastra/index.ts` (no new registration — IV3); the `develop-story-workflow.ts` spine
  (no new step — the gate lives inside the existing `reviewStoryStep`); the `reviewAgent` (structured
  clarifications already shipped in Epic 9); every other spine step file.

> **Naming note:** `review-clarifications-payload.ts` is gate-specific; it sits alongside the shared
> `approval-decision.ts` (the 13.2 vocab/reducers), `approval-gates.ts` (the 13.1 registry), and the sibling
> `pre-finalise-payload.ts` (13.3) without colliding. Registry = *which* gates + *where*; primitive = *how* a
> gate suspends; this module = *what* the review-clarifications payload + answers contain.

### Testing Requirements

- Tests are **co-located** `*.spec.ts` run via `node --experimental-strip-types --test "src/**/*.spec.ts"`
  (`npm test`). The pure `review-clarifications-payload.ts` gets a real spec (zod + the zod-only
  `approval-decision` import load under strip-types). [Source: package.json `test` script; project memory —
  test-runner-strip-types-constraints]
- `review-story-step.ts` / `develop-loop-body-step.ts` import `@mastra/core` → **no** `.spec.ts` (would fail
  to load under strip-types). They are covered by `tsc --noEmit` + the `*.harness.ts`, exactly as the spine
  step files are. [Source: develop-story-workflow.spec.ts:1-8]
- The suspend/resume round-trip MUST be a `*.harness.ts` (real `Mastra` + `LibSQLStore` + a registered
  throwaway workflow) using a **stub** review output (fixed `out.clarifications`) and a **stub** develop body
  — never the real `reviewAgent` (no model call in a harness). Reuse the production `resumeDevelopStoryRun`
  entrypoint for the resume leg, and compose the gate step under `.branch` to exercise the branch-arm-suspend
  risk. [Source: approval-gate-step.harness.ts:70-123,160-251]
- Use `node:test` + `node:assert/strict`. Required assertions are enumerated in Tasks 3 (spec) and 6
  (harness).

### Manual Testing Steps

**Prerequisites:**

- Repo checked out on the story branch; deps installed (`npm ci`).
- This is a **headless** workflow (no app screens). "Manual testing" = the spec + harness + typecheck, plus
  an optional Mastra Studio suspended-run smoke check (full transport UX is Story 13.5).

**Verification Steps:**

- **AC1 (structured clarifications surfaced):** run the harness — the ambiguous scenario asserts the suspend
  payload carries the batched `{ question, header, options }` clarifications and a `questionCount`.
  `review-clarifications-payload.spec.ts` asserts the payload shape + the no-secret guard.
- **AC2 (answers feed review + develop):** harness approve resume with `answers` → `state.reviewClarificationAnswers`
  is set and the stub develop body's prompt contains the answer text (FR6 threading).
- **AC3 (clean doc / skip → no suspend):** harness clean-doc run (empty `out.clarifications`) → never
  `'suspended'`, review body completes, `approvalLog` empty. (Skip-arm parity is structural — `skipReviewStep`
  never runs the agent.)
- **AC4 (recorded):** approve resume → `approvalLog` gains one `review-clarifications` entry; the answers
  persist in State (mirrored to the report by the audit machinery).
- **AC5 / IV3 (gate-unset baseline):** harness gate-unset run → never `'suspended'`, review body runs
  directly, `reviewClarificationAnswers` unset, `approvalLog` empty; `git diff src/mastra/index.ts` empty.
- **IV4:** `npx tsc --noEmit` → exit 0.

**Edge Cases / Key Risks:**

- **Suspend-inside-`.branch`-arm (highest risk):** prove the harness round-trips a suspend/resume on a gate
  step composed under `.branch`, not just on the linear spine. If it does not, take the post-branch
  dedicated-step fallback (see Design decision above) before wiring production.
- **Resume must not re-run the agent:** verify the idempotency guard — on resume the `reviewAgent.generate`
  call does **not** fire a second time and `appendStageTransition('review')` does **not** double-append.
- **Zero-question must not pause:** with the gate active but `out.clarifications` empty, the step must take
  **no** suspend path (AC3) — confirm in the clean-doc harness scenario.
- **No-op guard must be exact (FR19):** with `review-clarifications` absent, `reviewStoryStep` must take
  **no** new path — confirm the gate-unset harness scenario never suspends and the body runs identically.
- **Garbage `resumeData` must not pass the gate:** the primitive's `resolveApprovalOutcome` parses the
  `decision` via zod and throws on an unknown decision; pinning `resumeSchema = reviewClarificationsResumeSchema`
  adds an engine-level guard (and validates `answers`).

### Rollback Plan

- **What to revert:** the two new modules (`review-clarifications-payload.ts` + `.spec.ts`), the harness, the
  gate branch added to `review-story-step.ts`, the additive `reviewClarificationAnswers` State field, and the
  develop-loop-body threading. No registration, no spine-shape change, no migration.
- **Revert steps:** revert the PR (single branch). The Story-13.1 registry, the Story-13.2 primitive, and the
  Epic-12 State fields pre-date this story and stay in place. Alternatively, ship with `approvalGates` empty
  to disable the gate at runtime with no code change. Removing the additive State field is backward-compatible
  (it is `.optional()`, so older snapshots that lack it deserialize cleanly).
- **Impact of rollback:** none on the autonomous baseline — with the gate unset the change is inert, so
  reverting removes only opt-in supervision. Downstream/sibling gate stories (13.3/13.4/13.8) do not depend
  on this story.
- **Rollback complexity:** **Simple** (revert PR). No database migration involved.

### Technical Constraints

- **Versions:** Node ≥22.13, `@mastra/core 1.38.0`, `zod ^4`, TypeScript strict / ES2022 /
  `moduleResolution: bundler`. [Source: tech-stack.md; story.13.2 §Technical Constraints]
- **Additive-only / no-op guarantee (FR24/FR19):** the gate branch is guarded by `gatesForStage` **and** a
  non-empty `out.clarifications`; an empty `approvalGates` never enters it. Register nothing new in
  `src/mastra/index.ts`; add no new spine step (the gate lives inside the existing `reviewStoryStep`). The
  one new State field is `.optional()` and read only on the gate path. [Source: epic.13 §Compatibility
  Requirements; approval-gates.ts:72-82]
- **No secrets (NFR8):** the suspend `payload`/`pendingApproval` carry only gate context (the questions) —
  never a resolved token. This is enforced structurally — `buildReviewClarificationsPayload` assembles the
  payload from `out.clarifications` alone, and Task 3's spec asserts no secret-shaped key
  (`token`/`credential`/`secret`/`password`) is present. The Mastra observability-layer sensitive-data
  filter is a defence-in-depth backstop on traces/snapshots, not the primary guard here. [Source: NFR8;
  review-clarifications-payload.spec.ts no-secret guard]
- **Durability compose (FR12a/FR23/NFR10):** an approval suspend keeps `suspendedFor='approval'` so cleanup
  PRESERVES the working dir during the pause; a clarifications proceed never tears down. The pause may last
  hours/days and re-materializes from `origin` on resume. [Source: cleanup.ts:27,31-41; epic.13 §Story 13.2 AC4]

## Change Log

| Date       | Version | Description                              | Author   |
| ---------- | ------- | ---------------------------------------- | -------- |
| 2026-06-11 | 1.0     | Initial draft created by Scrum Master    | SM Agent |
| 2026-06-12 | 1.1     | Review fixes: resume-pass `setState` → `onResolve` hook (AC4/IV1 safety); NFR8 citation corrected; Task 6 go/no-go checkpoint added | Review-Story |
| 2026-06-12 | 1.2     | Review passed (9/10) — status → Ready for Development | Review-Story |
| 2026-06-12 | 1.3     | Synced edited body + status to GitHub issue #142 | sync-github-story |
| 2026-06-12 | 1.4     | Implemented all 7 tasks; harness GO-checkpoint passed; npm test 621/621, tsc clean, index.ts unchanged — status → Ready for Review | Dev Agent |

## Dev Agent Record

### Agent Model Used

Claude Opus 4.8 (1M context) — via `/develop-story` automated pipeline.

### Implementation Summary

Wired the optional `review-clarifications` gate (FR27) into `reviewStoryStep` (the run-review arm of the
Stage-2 `.branch`). The `reviewAgent` already emits `out.clarifications` unconditionally (Epic 9); this
story surfaces them as an approval suspend **only** when `review-clarifications ∈ approvalGates` AND there
is ≥1 question. All suspend/resume/audit mechanics delegate to the Story 13.2 `suspendForApproval`
primitive; the operator's answers ride an extended resume schema, are persisted to a new additive
`reviewClarificationAnswers` State field, and are threaded into the develop agent's iteration-1 context
(FR6). With the gate unset (the default), zero questions, or the Stage-2a skip arm, `reviewStoryStep` is
byte-behaviour-identical to HEAD (FR19).

### Implementation Approach

- **Task 1** — `review-clarifications-payload.ts` (NEW, pure zod-only): `buildReviewClarificationsPayload`
  (→ `{ gate, questionCount, batches }`, gate context only per NFR8), `reviewClarificationsResumeSchema`
  (`approvalResumeSchema.extend({ answers })` — the documented superset), and `extractAnswers` (defensive
  `safeParse`, returns `[]` on a partial/garbage payload). Value-imports `./approval-decision.ts` **with the
  `.ts` extension** so the module resolves under the `node --experimental-strip-types` test runner (the first
  pure module to value-import another pure module); `tsconfig.allowImportingTsExtensions` keeps `tsc` happy.
- **Task 2** — additive `reviewClarificationAnswers?: { question, answer }[]` field on
  `developStoryStateSchema` (no reshape, no migration; rides the existing LibSQL snapshot).
- **Task 3** — `review-clarifications-payload.spec.ts` (9 tests): payload shape + NFR8 no-secret guard;
  resume schema accepts `{ decision, answers }` / strips extras / throws on a bogus decision; `extractAnswers`
  returns the answers, `[]` for a bare decision, and `[]` (never throws) on garbage.
- **Task 6 (go/no-go checkpoint, run BEFORE Task 4)** — `review-clarifications-gate.harness.ts` composes the
  gate stub **under `.branch`** (mirroring the spine's Stage-2 total partition) and resumes via the production
  `resumeDevelopStoryRun`. Proved the highest-risk unknown — **branch-arm suspend round-trips to
  `status==='success'`** — so the documented post-`.branch` dedicated-step fallback was NOT needed.
- **Task 4** — wired the gate into `review-story-step.ts`: added `suspendSchema`/`resumeSchema` to the step
  config; guarded the expensive first-pass work (`reviewAgent.generate` + halt-check + report-transition)
  behind `if (resumeData === undefined)` (idempotency — no second model call / double report-transition on
  resume); gate branch after the report-transition only when active AND `out.clarifications.length > 0`.
  Answers persisted via the primitive's **`onResolve` hook** (reconstructing the resolved state from
  `outcome.logEntry` with the same `appendApprovalLog` reducer + the answers in one write) — the reviewed-
  correct form, safe under both merge- and replace-style `setState`.
- **Task 5** — threaded `state.reviewClarificationAnswers` into the iteration-1 develop prompt
  (`## Review Clarifications (operator answers)`); `.filter(Boolean)` drops the empty string so the
  autonomous prompt is byte-identical to HEAD (IV3).

### Completion Notes

- **All IVs verified**: IV1 (ambiguous suspend → resume persists answers, `approvalLog.length===1`, markers
  cleared, develop prompt threaded), IV2 (clean-doc never suspends, `approvalLog` empty), IV3 (gate-unset
  never suspends, `reviewClarificationAnswers` unset, `approvalLog` empty, `git diff src/mastra/index.ts`
  empty), IV4 (`tsc --noEmit` exit 0) — all proven by the harness PASS banner + the verification commands.
- **Verification**: `npm test` → 621/621 pass; harness → PASS (ambiguous / clean-doc / gate-unset);
  `npx tsc --noEmit` → exit 0; no new registration in `src/mastra/index.ts`.
- **Design decision recorded**: the branch-arm suspend round-trips, so the gate lives inside `reviewStoryStep`
  (no post-`.branch` dedicated linear step needed) — the go/no-go checkpoint cleared GO.
- **Deferred work**: none.

### File List

- **New**: `src/mastra/workflows/develop-story/review-clarifications-payload.ts`
- **New**: `src/mastra/workflows/develop-story/review-clarifications-payload.spec.ts`
- **New**: `src/mastra/workflows/develop-story/review-clarifications-gate.harness.ts`
- **Modified**: `src/mastra/workflows/develop-story/state.ts` (additive `reviewClarificationAnswers` field)
- **Modified**: `src/mastra/workflows/develop-story/steps/review-story-step.ts` (gate branch + idempotency guard + step config)
- **Modified**: `src/mastra/workflows/develop-story/steps/develop-loop-body-step.ts` (FR6 answer threading)

## QA Handoff

**Completed**: [Date]
**Developer**: [Name]
**Branch**: [branch-name]
**PR**: [PR link]

### Summary of Changes

[Developer: describe what was built and any implementation decisions that affect testing]

### Testing Instructions for QA

[Developer: step-by-step instructions to verify the acceptance criteria manually]

### Areas Requiring Special Attention

[Developer: edge cases, integration points, or regressions most likely to surface]

### Known Limitations

[Developer: constraints, workarounds, or descoped items the QA tester should know]

### QA Prerequisites Checklist

- [ ] All acceptance criteria implemented
- [ ] Unit tests written and passing
- [ ] Integration tests passing (if applicable)
- [ ] Code review completed and approved
- [ ] PR merged to develop branch
- [ ] No console.log statements or debugging code left in
- [ ] CI/CD pipeline passing

## QA Testing Results

**QA Status**: ✅ PASS
**QA Engineer**: QA Engineer
**Testing Date**: 2026-06-12
**Quality Score**: 100/100
**Gate Decision**: PASS

### QA Report

- **Full Report**: [story.13.7.qa.1.review-clarifications-gate.md](./story.13.7.qa.1.review-clarifications-gate.md)
- **Gate File**: [story.13.7.gate.1.review-clarifications-gate.yml](./story.13.7.gate.1.review-clarifications-gate.yml)

### Test Coverage Summary

- **Acceptance Criteria Tested**: 5/5 (full); Integration Verifications: 4/4 (full)
- **Tests Executed**: npm test 621/621 pass; harness PASS (ambiguous/clean-doc/gate-unset); tsc --noEmit exit 0
- **Critical Issues**: 0
- **NFR Status**: Security: PASS, Performance: PASS, Reliability: PASS, Maintainability: PASS

### Key Findings

No critical issues identified. Additive, opt-in gate; preserves the autonomous baseline (FR19/IV3); no new registration. Branch-arm suspend/resume round-trip proven via the production `resumeDevelopStoryRun`.

## QA Report

- [story.13.7.qa.1.review-clarifications-gate.md](./story.13.7.qa.1.review-clarifications-gate.md) — Gate: PASS (100/100)

## Bug Reports

### Open Bugs

[No open bugs]

### In QA Verification

[No bugs in verification]

### Closed Bugs

[No closed bugs]
