---
epic: epic.13.supervised-execution-and-approvals
epic_number: 13
story_number: 8
title: "qa-clarifications gate (restores the QA interview + waiver, FR28)"
status: "accepted"
priority: "Medium"
prd_source: "docs/prd/development/prd.develop-story-workflow/prd.develop-story-workflow.md (relative Story 7.8, FR28)"
story_type: "supervised-execution gate / qa-loop wiring"
risk_level: "medium"
estimated_effort_hours: 8
created: 2026-06-11
updated: 2026-06-12
completed_date: 2026-06-12
dependencies: ["13.1", "13.2"]
github_issue: 143
pr_number: 149
---

# Story 13.8: `qa-clarifications` gate (FR28)

| Field | Value |
|-------|-------|
| GitHub Issue | [#143](https://github.com/Gamaroff/syntact/issues/143) |
| Parent Epic | [#49](https://github.com/Gamaroff/syntact/issues/49) |

> **A question/answer + waiver gate — a thin (but multi-point) application of the Story 13.2 primitive
> inside the FR9 QA loop.** This story wires the `qa-clarifications` gate into the **real QA loop body**
> (`qaLoopBodyStep`, the `.dountil` loop of `develop-story-workflow.ts:149`) so a supervised run pauses to
> ask the operator the QA-loop's human-decision questions — qa-story **risk-context / ambiguous-gate**
> (severity / **waiver** / priority) after the `qaStoryAgent` call, and qa-fix **fix-approach ambiguity**
> after the `qaFixAgent` call — then feeds the answers into the gate decision and the fix. It adds **no**
> new suspend/resume machinery — it delegates the suspend + decision-logging to `suspendForApproval`
> (Story 13.2) and gates on `gatesForStage('qa-loop-body', state.approvalGates)` (Story 13.1). Like the
> sibling `review-clarifications` gate (13.7), the resume payload is a **superset** of the canonical
> `{ decision, note? }` — it carries the human's `answers`. **Uniquely**, it also carries an optional
> `waiver: { approver, reason }`: a waiver resume yields a `WAIVED` gate **only** when both are present, so
> a waiver is a real, attributable human approval (FR28) — `isQaGateExit` already enforces that attribution
> on exit. With `qa-clarifications` **absent** from `approvalGates` (the default), `qaLoopBodyStep` is
> byte-behaviour-identical to HEAD — the autonomous baseline (FR19/FR9) is preserved bit-for-bit, including
> the deliberate D1 divergence (qa-fix **picks** and records an approach rather than halting).
> [Source: epic.13 §Story 13.8; prd FR28; approval-decision.ts:14-16; qa-loop-check.ts:43-49]

## Status

Accepted

**Review**: ✅ Critical/Important review recommendations from `story.13.8.review.1.qa-clarifications-gate.md` implemented 2026-06-12 (onResolve resume-persistence pattern + epic AC reconciliation).

## Definition of Done - PASSED ✅

**Status:** ACCEPTED

### QA Report Summary

**QA Report**: `story.13.8.qa.1.qa-clarifications-gate.md`
**Gate File**: `story.13.8.gate.1.qa-clarifications-gate.yml`
**Gate Status**: ✅ PASS · **Quality Score**: 100/100

All Definition of Done criteria have been verified:

✅ **Acceptance Criteria:** 6/6 + IV1–IV5 (10 full + 1 integration via the `.dountil` harness)
✅ **Tests:** `npm test` 628/628 (7 new); `qa-clarifications-gate.harness.ts` PASS ×5; `npx tsc --noEmit` exit 0 (IV5)
✅ **PR Review:** PR #149 → epic branch; `git diff src/mastra/index.ts` empty (IV4 — no registration)
✅ **Security Review:** PASS — NFR8 honoured (no secret in the suspend payload; structurally asserted)
✅ **Reliability:** PASS — loop-body-suspend counter-idempotency + multi-point resume proven via production `resumeDevelopStoryRun`
✅ **Maintainability:** PASS — additive-only (3 `.optional()` State fields, no migration), mirrors the accepted 13.7 sibling
✅ **Compliance:** N/A — internal headless workflow gate

**Story marked as ACCEPTED on:** 2026-06-12

**Detailed Verification Log:** See [story.13.8.dod.1.qa-clarifications-gate.md](./story.13.8.dod.1.qa-clarifications-gate.md) for complete verification evidence.

## Story

**As a** QA reviewer,
**I want** the workflow to ask me the QA-loop's human-decision questions (risk context, severity/waiver/priority, fix approach) the source pauses for,
**so that** gate calls and fixes reflect my judgment instead of the agent's defaults — and so a waiver is a real, attributable human approval.

## Acceptance Criteria

**Given** `qa-clarifications` in `approvalGates` and the `qaStoryAgent` / `qaFixAgent` (Epic 9 global, Stories 9.3/9.4),
**When** the QA loop (FR9) runs,

1. **Then** the loop surfaces the agents' structured clarifications via `suspend()` at the source points —
   qa-story risk-context / ambiguous-gate (severity / **waiver** / priority) after the `qaStoryAgent` call
   (covering the consolidated Phase-1 risk-context **and** ambiguous-gate questions the single
   `qaAgentOutputSchema.clarifications` array carries), and qa-fix Step-2a fix-approach ambiguity after the
   `qaFixAgent` call; answers (`resumeData`) feed the gate decision and the fix implementation.
2. **And** a **waiver** resume yields a `WAIVED` gate **only** with an approver identity + reason, persisted
   in `approvalLog` + the audit report (NFR10); absent either, the waiver is **rejected** and the gate
   **stands** at its agent-decided verdict (the loop does not exit as WAIVED).
3. **And** a deterministically-clear gate / no-ambiguity cycle proceeds **without** suspending (a clean PASS
   or any cycle whose agent emits zero clarifications never pauses).
4. **And** the gate is orthogonal to `on-halt` (FR26) and composes with it — a HALT raised in the same cycle
   is still owned by the cross-cutting `on-halt` gate (Story 13.4), not this gate.
5. **And** answers / the waiver decision are recorded in `approvalLog` + the audit report (NFR7/NFR10).
6. **And** with the gate unset, the QA loop runs fully autonomously (FR9/FR19) — byte-behaviour-identical to
   HEAD: qa-fix picks and records an approach rather than halting (the deliberate D1 divergence), and the
   `truncated_count > 0` overflow halt of FR9 still fires unconditionally either way.

**Integration Verification:**

- **IV1 (waiver round-trip + attribution)**: a fixture with a HIGH-severity issue (`qaStoryAgent` returns a
  FAIL gate + ≥1 clarification) suspends at the gate (`state.suspendedFor==='approval'`,
  `state.pendingApproval.gate==='qa-clarifications'`); on a **waiver** resume carrying `{ approver, reason }`
  the gate becomes `WAIVED` with `waiver.active===true` + the approver/reason, `isQaGateExit` returns true,
  the loop exits successfully, and the report/`approvalLog` record the approver. A waiver resume **without**
  approver/reason is **rejected** — the gate stays FAIL and the loop does **not** exit as WAIVED.
- **IV2 (qa-fix approach)**: an ambiguous qa-fix fixture (`qaFixAgent` returns ≥1 clarification) suspends for
  the approach choice; on resume the chosen option is applied (recorded in `fixApproach`/state) and the cycle
  continues to commit/push.
- **IV3 (clean PASS / no-ambiguity → no suspend)**: a clean PASS fixture (zero clarifications) does **not**
  suspend — the loop body completes the cycle (exits via the existing R3-19 gate-exit check); `approvalLog`
  stays empty.
- **IV4 (gate-unset baseline / D1)**: a default run (`approvalGates: []`) takes the autonomous QA path
  unchanged — `qaLoopBodyStep` takes **no** suspend path and is byte-behaviour-identical to HEAD; qa-fix
  picks/records an approach autonomously (D1); the cycle counter increments exactly once per cycle; the
  `weatherAgent` / `weather-tool` / scorers / composite store / composition load and run unchanged.
- **IV5**: `tsc --noEmit` clean.

## Tasks / Subtasks

> Detailed implementation guide: [story.13.8.plan.qa-clarifications-gate.md](story.13.8.plan.qa-clarifications-gate.md)

- [x] **Task 1: Add the pure `qa-clarifications` payload + extended resume schema + waiver resolver** (AC: 1, 2)
  - [x] Create `src/mastra/workflows/develop-story/qa-clarifications-payload.ts` — a strip-types-safe module
        (imports `zod` + the pure `./approval-decision.ts` + the `Clarification` and `QaGate` **types only**;
        **no** `@mastra/core` import so it is unit-testable under `node --experimental-strip-types`). Named
        exports only, no default. [Source: project memory — test-runner-strip-types-constraints;
        approval-decision.ts:1 zod-only pattern]
  - [x] Export `buildQaClarificationsPayload(point: 'qa-gate' | 'qa-fix', clarifications: Clarification[],
        context?: { gateVerdict?: string }): Record<string, unknown>` — assembles the suspend payload from
        the **already-produced** clarifications array: `{ gate: 'qa-clarifications', point, questionCount,
        batches: clarifications, ...context }`. NFR8: gate context only — questions/verdict carry no resolved
        secret/token. [Source: qa-gate-output.ts:75 clarifications; qa-fix-output.ts:70-73; clarification.ts:19-27; epic.13 §Story 13.8 AC1; NFR8]
  - [x] Export `qaClarificationsResumeSchema = approvalResumeSchema.extend({ answers: z.array(z.object({
        question: z.string(), answer: z.string() })).default([]), waiver: z.object({ approver: z.string().min(1),
        reason: z.string().min(1) }).optional() })` — the **superset** of the canonical `{ decision, note? }`
        resume schema reserved for the clarifications gates, plus the optional attributable `waiver`. The
        `decision` is `approve`/`continue` (proceed); `answers` carries per-question choices; `waiver` (when
        present **and** valid) converts the gate to WAIVED. [Source: approval-decision.ts:21-26 "13.7/13.8
        extend, not replace, this"; epic.13 §Story 13.8 AC1/AC2]
  - [x] Export `extractAnswers(resumeData: unknown): { question: string; answer: string }[]` — `safeParse` →
        `answers` (empty array when absent). Pure. [Source: epic.13 §Story 13.8 AC1/AC5]
  - [x] Export `applyWaiverDecision(gate: QaGate, resumeData: unknown): QaGate` — the **testable heart of
        AC2**. Returns a NEW gate (never mutates input). When `resumeData.waiver` parses with a non-empty
        `approver` **and** `reason`, returns `{ ...gate, gate: 'WAIVED', waiver: { active: true, reason,
        approved_by: approver } }`. When the waiver is absent **or** invalid (missing/empty approver or
        reason), returns `gate` **unchanged** — the waiver is rejected and the gate stands. This makes
        `isQaGateExit` (qa-loop-check.ts:43-49) the single enforcement point for the WAIVED+attribution exit.
        [Source: qa-gate-output.ts:41-47 waiver shape; qa-loop-check.ts:43-49; epic.13 §Story 13.8 AC2/IV1]
- [x] **Task 2: Add the additive QA-resume State fields** (AC: 1, 2, 5)
  - [x] Add to `developStoryStateSchema` in `src/mastra/workflows/develop-story/state.ts`, in the additive-only
        style of the Story 10.4 / 10.5 / 11.3 / 12.1 field blocks (no field renamed, retyped, or removed):
    - `qaResumePoint: z.enum(['qa-gate', 'qa-fix']).optional()` — which suspend point a resumed cycle is
      returning to (the multi-point disambiguator — see the Design decision below).
    - `qaStoryGateDraft: qaGateSchema.optional()` — the `qaStoryAgent` gate output persisted **before** the
      qa-gate suspend, reused on resume so the agent is **not** re-run (resume idempotency) and so the waiver
      is applied to the same gate the operator saw.
    - `qaClarificationAnswers: z.array(z.object({ question: z.string(), answer: z.string() })).optional()` —
      operator answers (audit + report; threaded into the qa-fix prompt for the fix point).
    These ride the **existing** `stateSchema` — **no new entity, no migration** (CR2/NFR6); the LibSQL
    snapshot serializes the whole state object. [Source: state.ts:127-266 additive-field convention; epic.13
    §Stories Breakdown "no new database entities"]
  - [x] JSDoc each field's writer/reader contract and that all three are `.optional()` (older snapshots
        deserialize cleanly; the autonomous path never sets them). Importing `qaGateSchema` into `state.ts`
        is a **type+schema** import from `../../agents/develop-story/qa-gate-output.ts` — confirmed it adds no
        `@mastra/core` dependency to `state.ts` (qa-gate-output.ts is zod-only). The `.ts` extension is
        required (state.ts loads under the strip-types runner via approval-gates/develop-story-workflow specs).
        [Source: qa-gate-output.ts:1-11]
- [x] **Task 3: Co-located spec for the payload + resume + waiver helpers** (AC: 1, 2)
  - [x] Create `src/mastra/workflows/develop-story/qa-clarifications-payload.spec.ts` (`node:test` +
        `node:assert/strict`, strip-types-safe — import `./qa-clarifications-payload.ts` WITH the `.ts`
        extension). [Source: approval-decision.spec.ts:1-2 import-extension pattern]
  - [x] Assert `buildQaClarificationsPayload` echoes `gate: 'qa-clarifications'`, the `point`, a
        `questionCount` equal to the input length, and the batches; assert the payload carries **no**
        secret-shaped key (`token`/`credential`/`secret`/`password`) — a structural NFR8 guard. [Source: NFR8]
  - [x] Assert `qaClarificationsResumeSchema` accepts `{ decision:'approve', answers:[…], waiver:{approver,reason} }`,
        accepts a bare `{ decision:'approve' }`, **rejects** a `waiver` missing/empty `approver` or `reason`
        (the `.min(1)` guard), and that a bogus `decision` **throws**. [Source: approval-decision.ts:92 parse-throws]
  - [x] **Waiver resolver (AC2 heart):** assert `applyWaiverDecision(failGate, { decision:'approve',
        waiver:{ approver:'Jane', reason:'low real-world impact' } })` returns a gate with `gate==='WAIVED'`,
        `waiver.active===true`, `waiver.approved_by==='Jane'`, `waiver.reason==='low real-world impact'`, and
        that `isQaGateExit` returns **true** for it. Assert `applyWaiverDecision(failGate, { decision:'approve' })`
        and `applyWaiverDecision(failGate, { decision:'approve', waiver:{ approver:'', reason:'x' } })` both
        return the gate **unchanged** (`gate==='FAIL'`) and that the original `failGate` was not mutated.
        [Source: qa-loop-check.ts:43-49; epic.13 §Story 13.8 AC2/IV1]
- [x] **Task 4: Wire the two `qa-clarifications` suspend points into `qaLoopBodyStep`** (AC: 1, 2, 3, 4, 6)
  - [x] **Use** the already-present `suspend`, `resumeData` in the `qaLoopBodyStep.execute` signature (HEAD
        already destructures `{ state, setState, requestContext, suspend, resumeData, bail }` —
        `qa-loop-body-step.ts:199`; aliased `resumeData` to a mutable `let` so it can be nulled after a
        clarifications resume — see Dev Agent Record). Added `suspendSchema` (a passthrough payload object)
        and `resumeSchema = qaClarificationsResumeSchema` to the `createStep` config — both inert when the gate
        is unset; the superset schema also accepts the on-halt continue/override/abort decisions, so on-halt
        resumes still validate at the engine boundary. [Source: qa-loop-body-step.ts:199; approval-gate-step.harness.ts:76-80]
  - [x] **Resume-idempotency guard (the central risk — see Design decision below):** on a resume pass
        (`resumeData !== undefined`) the cycle counter MUST NOT be re-incremented and the agents MUST NOT be
        re-run. Branch on `state.qaResumePoint`:
    - At the top of `execute`, if `resumeData !== undefined && state.suspendedFor === 'approval' &&
      state.qaResumePoint !== undefined`, skip Step 1 (the `qaCycleCount` increment) and skip re-running
      `qaStoryAgent` (Step 3) — reuse `state.qaStoryGateDraft` as `gate`.
    - `qaResumePoint === 'qa-gate'` → resolve the qa-gate suspend (Task 4b), apply the waiver, persist answers,
      then continue the body from the gate-exit check (Step 5) onward.
    - `qaResumePoint === 'qa-fix'` → the qa-gate suspend already resolved on a prior pass; resolve the qa-fix
      suspend (Task 4c), apply the chosen approach, then continue from commit/push (Step 9) onward.
  - [x] **(4a) No-op + skip guard (FR19/IV4 + AC3):** compute
        `const qaClarGate = gatesForStage('qa-loop-body', state.approvalGates).includes('qa-clarifications')` once.
        Only enter a suspend path when `qaClarGate` is true **AND** `resumeData === undefined` (genuine first
        arrival — keeps an on-halt resume re-run from mis-consuming its decision) **AND** the relevant
        clarifications array is non-empty. An empty `approvalGates` (or zero questions) falls straight through
        to the existing autonomous body — the byte-behaviour-identical baseline. [Source: approval-gates.ts:72-82; qa-loop-body-step.ts]
  - [x] **(4b) qa-gate suspend point (after Step 3, before Step 4/5):** when `qaClarGate && resumeData === undefined
        && out.clarifications.length > 0` and this is a first pass, persist `qaStoryGateDraft = out.gate`,
        `qaResumePoint = 'qa-gate'`, then delegate to `suspendForApproval(...)` with
        `buildQaClarificationsPayload('qa-gate', out.clarifications, { gateVerdict: out.gate.gate })` and
        `return` the suspend sentinel. On the resume pass the primitive logs the decision; the step then
        persists the extra fields via the primitive's **`onResolve` hook** (NOT a naive second
        `setState({ ...state })` — mirror 13.7's `review-story-step.ts:56-78`): reconstruct the resolved state
        with the same `appendApprovalLog(outcome.logEntry)` reducer plus `qaClarificationAnswers =
        extractAnswers(resumeData)` and `qaResumePoint = undefined` in one write, bind it to a `resolved`
        variable, set `gate = applyWaiverDecision(state.qaStoryGateDraft, resumeData)`, null `resumeData`, and
        **continue** the body reading `resolved` (unlike 13.7 the step does not `return` — it threads
        `resolved` through Step 4 (truncation) / Step 5 (`isQaGateExit(gate)` — now WAIVED-aware) / Step 6+).
        [Source: approval-gate-step.ts:50-103; review-story-step.ts:56-78; qa-loop-body-step.ts:263-302]
  - [x] **(4c) qa-fix suspend point (after Step 8, before Step 9):** when `qaClarGate && resumeData === undefined
        && fixOut.clarifications.length > 0` and not already resolved this cycle, persist `qaStoryGateDraft = gate`,
        `qaResumePoint = 'qa-fix'`, then delegate to `suspendForApproval(...)` with
        `buildQaClarificationsPayload('qa-fix', fixOut.clarifications)` and a fix-approach `resumeLabel`;
        `return` the suspend sentinel. On resume the primitive logs the decision; the step records the chosen
        approach into `qaClarificationAnswers` and clears `qaResumePoint` via the **same `onResolve`
        reconstruction** as 4b, binds the result to `resolved`, sets `skipToCommit`, and continues to Step 9
        (commit/push) onward reading `resolved`. [Source:
        approval-gate-step.ts:94-103; review-story-step.ts:56-78; qa-loop-body-step.ts:307-342; qa-fix-output.ts:64-69]
  - [x] **(4d) on-halt orthogonality (AC4):** none of the existing HALT exits (cap, truncation, empty-diff,
        qa-fix blocker, PR-diverged) route through this gate — those remain owned by the cross-cutting
        `on-halt` gate (Story 13.4). The gate suspends **only** on agent clarifications, never on a HALT;
        `resumeData` is nulled after a clarifications resume so the downstream `onHaltAt` sites suspend fresh.
        [Source: epic.13 §Story 13.8 AC4; approval-gates.ts:50-54 on-halt crossCutting]
- [x] **Task 5: Thread answers into the qa-fix prompt (gate-point answers feed the fix)** (AC: 1)
  - [x] When the qa-gate suspend resolved this cycle and `resolved.qaClarificationAnswers?.length`, append a
        `## QA Clarifications (operator answers)` block to the `qaFixAgent` prompt (Step 8) — formatted as
        `- {question} → {answer}` lines — so the fix reflects the operator's severity/priority judgment.
        Non-blocking: absent/empty answers add nothing (the autonomous prompt is byte-identical). [Source:
        qa-loop-body-step.ts:309-313; epic.13 §Story 13.8 AC1 "answers … feed … the fix implementation"]
- [x] **Task 6: Suspend/resume round-trip harness (waiver + fix-approach + clean + gate-unset)** (AC: 1,2,3,6; IV1–IV4)
  - [x] Create `src/mastra/workflows/develop-story/qa-clarifications-gate.harness.ts` — a `*.harness.ts` (NOT
        a `.spec.ts`, so `npm test`'s strip-types runner skips it; run via `node_modules/.bin/tsx`). Mirrors
        `review-clarifications-gate.harness.ts`: a THROWAWAY workflow whose `stateSchema` is the real
        `developStoryStateSchema`, with a gate step that replicates `qaLoopBodyStep`'s two suspend branches
        over **stub** qa-story / qa-fix outputs (fixed `gate` + `clarifications`) — no real
        `qaStoryAgent`/`qaFixAgent` model calls, no real git — composed under `.dountil` exactly as the spine
        composes the loop. Real `Mastra` + `LibSQLStore`; resumes via the production `resumeDevelopStoryRun`.
        [Source: approval-gate-step.harness.ts:1-274; develop-story-workflow.ts:142-149]
  - [x] **Waiver round-trip (IV1/AC2):** stub a FAIL gate + ≥1 clarification; `start` → asserts
        `status==='suspended'`, `state.suspendedFor==='approval'`, `state.pendingApproval.gate==='qa-clarifications'`,
        payload `point==='qa-gate'`. Resume `{ decision:'approve', waiver:{ approver:'Jane', reason:'…' } }` →
        asserts the gate became WAIVED, the loop exited (`qaHalted===true`), `approvalLog` has one entry, the
        approver is recorded, `qaResumePoint`/pending markers are cleared, and `qaCycleCount` stays 1 (counter
        not re-incremented).
  - [x] **Waiver-rejected (IV1/AC2):** resume the same suspend with `{ decision:'approve' }` (no waiver) →
        asserts the gate stays FAIL, the loop does **not** exit as WAIVED (it proceeds past the gate), and the
        counter is not re-incremented.
  - [x] **Fix-approach round-trip (IV2/AC1):** stub a non-exit gate + a qa-fix output with ≥1 clarification →
        asserts the second suspend fires with `point==='qa-fix'`; resume with answers → asserts the chosen
        approach is recorded (`qaClarificationAnswers`) and the cycle continues past commit/push.
  - [x] **Clean-PASS (IV3/AC3):** stub a PASS gate with zero clarifications → asserts it does **NOT** suspend,
        the cycle exits via the existing R3-19 check, `approvalLog` stays empty.
  - [x] **Gate-unset baseline (IV4/AC6):** `approvalGates: []` with non-empty stub `clarifications` → asserts
        it does **NOT** suspend, the cycle counter increments exactly once, `qaResumePoint`/`qaStoryGateDraft`
        stay unset, `approvalLog` stays empty — proving the no-op guard preserves the autonomous path (D1).
- [x] **Task 7: Verify the autonomous baseline + typecheck** (AC: 3, 6; IV4, IV5)
  - [x] Run `npm test` — 628/628 pass (the new `qa-clarifications-payload.spec.ts` adds 7; existing specs unaffected).
  - [x] Run `node_modules/.bin/tsx src/mastra/workflows/develop-story/qa-clarifications-gate.harness.ts` —
        prints the PASS banner for waiver / waiver-rejected / fix-approach / clean / gate-unset round-trips.
  - [x] Run `npx tsc --noEmit` — exit 0 (IV5).
  - [x] Confirmed `git diff src/mastra/index.ts` is empty (no new registration) and that, with the gate unset,
        the `qaLoopBodyStep` change is a pure pass-through wrapper around the unchanged body (IV4 — harness gate-unset scenario).

## Dev Notes

### Previous Story Insights

This story applies the **Story 13.2** primitive (`suspendForApproval`) and the **Story 13.1** registry
(`gatesForStage`) to the **real QA loop body** — the fourth concrete gate in the epic and the second
**question/answer** gate (sibling to 13.7 `review-clarifications`), with the added **attributable waiver**
(FR28). Carry-forward facts verified against HEAD:

- **The 13.2 primitive is the whole HITL mechanism.** `suspendForApproval(ctx, opts)` is two-phase: first
  pass sets `suspendedFor='approval'` + `pendingApproval` and returns the engine suspend sentinel; resume
  pass validates the decision (`resolveApprovalOutcome`), appends `approvalLog`, and clears the pending
  markers. This story supplies the **two** call sites + payloads + the waiver/answer resolution on resume;
  it adds **no** new suspend/resume code. [Source: approval-gate-step.ts:50-85; approval-decision.ts:86-103]
- **Persist resume-pass extra fields via the primitive's `onResolve` hook — never a naive second
  `setState`.** 13.7 learned this the hard way (`review-story-step.ts:56-78`, ⚠️ comment): the primitive's
  resume leg has **already** appended the decision to `approvalLog` and cleared `suspendedFor`/`pendingApproval`
  (`approval-gate-step.ts:94-100`). A second `setState({ ...state, … })` from the step spreads the
  **pre-resolution** `state` snapshot, so it would silently **clobber that `approvalLog` append** (AC5/NFR7) and
  **re-set the cleared markers**. The correct form reconstructs the resolved state in `onResolve` with the same
  `appendApprovalLog(outcome.logEntry)` reducer + the extra fields in one write. **13.8's added wrinkle:** unlike
  13.7 (which `return`s after `onResolve`), 13.8 must **continue** the loop body, so it binds that reconstructed
  object to a `resolved` variable and threads it through the rest of `execute`. [Source: review-story-step.ts:56-78;
  approval-gate-step.ts:94-103]
- **The clarifications resume payload is a documented superset, not a new primitive.** `approval-decision.ts`
  reserves the design explicitly: *"the clarifications gates (13.7/13.8) reuse approve/deny and EXTEND the
  resume payload with answers"* and *"13.7/13.8 extend, not replace, this."* So the gate's `resumeSchema` is
  `approvalResumeSchema.extend({ answers, waiver? })`. The primitive's resume leg `.parse`s with the **base**
  `approvalResumeSchema` (non-strict — extra keys are ignored, not rejected), so it still logs the decision
  correctly while the gate step separately extracts `answers` and the `waiver`. [Source: approval-decision.ts:14-26,92]
- **The QA agents already emit clarifications unconditionally.** `qaAgentOutputSchema.clarifications` is
  `z.array(clarificationSchema).max(12)` (the consolidated Phase-1 risk-context **and** ambiguous-gate
  questions) and `qaFixOutputSchema.clarifications` is the same shape for Step-2a fix-approach ambiguity —
  both *"ALWAYS produced — suspension is Epic 13's concern."* `qaAgentOutputSchema.clarity.deterministic`
  flags whether a human-decision point remains open. This gate only **reads** those arrays and suspends on a
  non-empty one; it adds **no** agent change (the structured-output mode shipped in Epic 9 / Stories 9.3/9.4).
  [Source: qa-gate-output.ts:69-76; qa-fix-output.ts:70-73; clarification.ts:19-42]
- **The waiver attribution is already enforced on exit — this gate only supplies the human approver.**
  `isQaGateExit` returns true for a WAIVED gate **only** when `waiver.active && reason && approved_by`
  (qa-loop-check.ts:43-49). So 13.8's net-new waiver work is to set `gate.waiver` from the operator's
  `{ approver, reason }` on resume (the pure `applyWaiverDecision`); the existing exit predicate does the
  rest. An incomplete waiver leaves the gate non-WAIVED → the loop routes to qa-fix / the next bounded cycle.
  [Source: qa-loop-check.ts:37-52]
- **Strip-types test boundary (unchanged):** pure zod-only modules get a `.spec.ts`
  (`qa-clarifications-payload.ts`); files importing `@mastra/core` (`qa-loop-body-step.ts`) have **no** spec
  and are covered by `tsc --noEmit` + a `*.harness.ts`. `qa-gate-output.ts` is zod-only, so importing
  `qaGateSchema` into `state.ts` and the payload module stays strip-types-safe. [Source: project memory —
  test-runner-strip-types-constraints; qa-gate-output.ts:1-11]
- **D1 divergence is the autonomous default — leave it intact.** With the gate **unset**, qa-fix **picks** an
  approach and records it in `fixApproach.chosen/rationale` rather than halting (the deliberate D1
  divergence); the `truncated_count > 0` overflow halt still fires unconditionally. This gate must not change
  that baseline — it only **interposes** a pause when active. [Source: qa-fix-output.ts:64-69; epic.13 §Story
  13.8 AC6]

### Data Models

This story adds **three additive State fields and no migration** — every other field it touches is pre-typed
(CR2/NFR6):

- **New (additive):**
  - `qaResumePoint?: 'qa-gate' | 'qa-fix'` — the multi-point resume disambiguator (which suspend a resumed
    cycle returns to). Written before each suspend, cleared on resolution.
  - `qaStoryGateDraft?: QaGate` — the `qaStoryAgent` gate persisted before the qa-gate suspend, reused on
    resume (idempotency: the agent is not re-run) and the object `applyWaiverDecision` transforms.
  - `qaClarificationAnswers?: { question: string; answer: string }[]` — operator answers (audit + report +
    threaded into the qa-fix prompt).
  All three ride the existing `stateSchema` + the existing LibSQL snapshot store — **no new entity, no
  migration**, in the same additive-only style as the Story 10.4 (`qaCycleCount`, `lastQaGate`, `prUrl`),
  10.5, 11.3, and 12.1 field additions. [Source: state.ts:127-266; epic.13 §Stories Breakdown]
- **Reads** `state.approvalGates` (the input echo — Story 13.1) to gate the suspends, plus the existing
  qa-loop reads (`qaCycleCount`, `resolvedStoryFile`, `reportPath`, `storyBranch`, `repoOwner/Name`, `prUrl`,
  the lite-mode routing signals) unchanged. [Source: qa-loop-body-step.ts:191-260; approval-gates.ts:72-82]
- **Writes (via the 13.2 primitive)** `suspendedFor='approval'`, `pendingApproval`, `approvalLog`; the gate
  step additionally writes the three new fields and the WAIVED gate (into the existing gate-file write path).
  No existing field is reshaped. [Source: approval-gate-step.ts:60-85; state.ts:237-266]
- **No `terminalReason` write on the proceed/waiver path** — a clarifications proceed (or a granted waiver)
  never tears down; the loop continues or exits **successfully** via `isQaGateExit`. The `approvalLog` entry
  records `decision: 'approve'`/`'continue'`; the waiver lives in the gate file + report. (Deny/abort
  teardown belongs to 13.6 and the approve/deny gates, not this question/answer gate.) [Source:
  approval-decision.ts:99-102; epic.13 §Story 13.6]

### API Specifications

No HTTP/REST surface (headless Mastra workflow). The "contract" is the new payload/resume/waiver helpers +
the two gate branches wired into `qaLoopBodyStep`:

```ts
// src/mastra/workflows/develop-story/qa-clarifications-payload.ts (NEW — pure, zod-only)
import { z } from 'zod';
import { approvalResumeSchema } from './approval-decision';
import { qaGateSchema, type QaGate } from '../../agents/develop-story/qa-gate-output';
import type { Clarification } from '../../agents/develop-story/clarification';

/** Build the qa-clarifications suspend payload for either source point. Gate context only — NFR8. */
export function buildQaClarificationsPayload(
  point: 'qa-gate' | 'qa-fix',
  clarifications: Clarification[],
  context?: { gateVerdict?: string },
): Record<string, unknown>;
// → { gate: 'qa-clarifications', point, questionCount, batches: Clarification[], gateVerdict? }

/** Superset of { decision, note? } reserved for the clarifications gates, plus the attributable waiver. */
export const qaClarificationsResumeSchema = approvalResumeSchema.extend({
  answers: z.array(z.object({ question: z.string(), answer: z.string() })).default([]),
  waiver: z.object({ approver: z.string().min(1), reason: z.string().min(1) }).optional(),
});

/** Parse resumeData → answers (empty when absent). */
export function extractAnswers(resumeData: unknown): { question: string; answer: string }[];

/** Apply an attributable waiver to the gate — WAIVED only with a non-empty approver AND reason (FR28).
 *  Otherwise returns the gate UNCHANGED (the waiver is rejected). Pure; never mutates the input. */
export function applyWaiverDecision(gate: QaGate, resumeData: unknown): QaGate;
```

```ts
// src/mastra/workflows/develop-story/steps/qa-loop-body-step.ts (MODIFIED — two gate branches + resume guard)
// execute: async ({ state, setState, requestContext, suspend, resumeData }) => {
//   const resuming = resumeData !== undefined && state.suspendedFor === 'approval';
//   const qaGate = gatesForStage('qa-loop-body', state.approvalGates).includes('qa-clarifications');
//
//   // ── qa-gate / qa-fix resume: agent NOT re-run; reuse qaStoryGateDraft, apply waiver, continue body ──
//   // ⚠️ Persist the extra fields via the primitive's onResolve hook (mirrors the accepted 13.7 —
//   //   review-story-step.ts:56-78). The resume leg has ALREADY appended the decision to approvalLog and
//   //   cleared suspendedFor/pendingApproval, so a naive setState({ ...state }) here would CLOBBER that
//   //   append (AC5/NFR7) and re-set the cleared markers. Reconstruct the resolved state with the SAME
//   //   appendApprovalLog(outcome.logEntry) reducer + the extra fields in one write, and THREAD that object
//   //   (`resolved`) through the rest of execute — unlike 13.7, 13.8 CONTINUES the body, it does not return.
//   let resolved = state;
//   if (resuming && state.qaResumePoint === 'qa-gate') {
//     await suspendForApproval({ state, setState, resumeData, suspend }, { gate: 'qa-clarifications',
//       buildPayload: () => ({}),
//       onResolve: async (outcome) => {
//         resolved = { ...state, suspendedFor: undefined, pendingApproval: undefined,
//           approvalLog: appendApprovalLog(state.approvalLog, outcome.logEntry),
//           qaResumePoint: undefined, qaClarificationAnswers: extractAnswers(resumeData) };
//         await setState(resolved);
//       } });
//     gate = applyWaiverDecision(resolved.qaStoryGateDraft!, resumeData);
//     /* continue from Step 4/5 reading `resolved` (counter NOT re-incremented) */
//   } else if (resuming && state.qaResumePoint === 'qa-fix') {
//     await suspendForApproval({ state, setState, resumeData, suspend }, { gate: 'qa-clarifications',
//       buildPayload: () => ({}),
//       onResolve: async (outcome) => {
//         resolved = { ...state, suspendedFor: undefined, pendingApproval: undefined,
//           approvalLog: appendApprovalLog(state.approvalLog, outcome.logEntry),
//           qaResumePoint: undefined, fixApproach: chosenApproachFrom(resumeData) };
//         await setState(resolved);
//       } });
//     /* record chosen approach (resolved.fixApproach); continue from Step 9 (commit/push) reading `resolved` */
//   } else {
//     /* first pass: Step 1 increment … Step 3 qaStoryAgent → out … */
//     if (qaGate && out.clarifications.length > 0) {
//       await setState({ ...state, qaCycleCount: cycleNum, qaStoryGateDraft: out.gate, qaResumePoint: 'qa-gate' });
//       return await suspendForApproval({ state, setState, resumeData, suspend }, { gate: 'qa-clarifications',
//         buildPayload: () => buildQaClarificationsPayload('qa-gate', out.clarifications, { gateVerdict: out.gate.gate }),
//         resumeLabel: 'Answer QA gate clarifications (severity / waiver / priority) before the cycle proceeds' });
//     }
//   }
//   // … Step 4 truncation … Step 5 isQaGateExit(gate) (WAIVED-aware) … Step 8 qaFix …
//   //   qa-fix suspend point (qaGate && fixOut.clarifications.length > 0) … Step 9 commit/push … Step 12 continue
// }
```

The verified `@mastra/core 1.38.0` operators (do not re-verify — confirmed in 13.2):
`suspend(payload, { resumeLabel })`, `setState(state)`, `resumeData`, step-level `suspendSchema`/`resumeSchema`,
and `run.resume(...)` via `resumeDevelopStoryRun`. [Source: story.13.2 §API Specifications;
resume-run.ts:99-145]

### Design decision — where the gate suspends (two points inside `qaLoopBodyStep`, inside the `.dountil` loop)

The QA stage is a **bounded loop**, not a linear-spine step — `qaLoopBodyStep` is re-entered by
`.dountil(asLinkedStep(qaLoopBodyStep), ({ state }) => shouldExitQaLoop(state))`
(`develop-story-workflow.ts:142-149`). Two design facts follow:

- **The gate lives inside `qaLoopBodyStep`** (mirroring how 13.7 lives inside `reviewStoryStep` and 13.3
  inside `finaliseStep`), at the two points where the agents produce clarifications: after the `qaStoryAgent`
  call (the severity/waiver/priority point) and after the `qaFixAgent` call (the fix-approach point). The
  consolidated `qaAgentOutputSchema` folds the source "Phase-1 risk-context (pre-strategy)" **and**
  "ambiguous-gate" questions into one `out.clarifications` array, so the qa-gate point covers both — one
  suspend, not two. [Source: qa-gate-output.ts:69-76; qa-loop-body-step.ts:263-323]
- **Suspend-from-within-a-`.dountil`-loop-body + multi-point idempotency is the key risk to verify.** The
  Story 12.5 spike confirmed step-level `suspend()`/`run.resume()` on the **linear** spine; 13.7 extended it
  to a `.branch` arm. This story is the hardest variant: the suspended step is **re-entered by the loop** and
  has **two** internal suspend points and **side effects after them** (status edit, commit/push, gate-file
  write). Mastra re-executes `execute` from the top on resume, so without guards a resume would (a)
  **double-increment** `qaCycleCount` (it is `(state.qaCycleCount ?? 0) + 1` at the top — already persisted
  before the suspend), and (b) **re-run** `qaStoryAgent`/`qaFixAgent` (a second non-deterministic model call,
  whose new clarifications would not match the ones the human answered). The mitigation is the
  resume-idempotency guard (Task 4): on `resumeData !== undefined && suspendedFor==='approval'`, skip the
  increment and the agent calls, reuse `state.qaStoryGateDraft`, and branch on `state.qaResumePoint` to resume
  at the correct post-suspend point. **Task 6's harness MUST prove this end-to-end** (suspend →
  `resumeDevelopStoryRun` → success, counter incremented exactly once) with the gate step composed under
  `.dountil` exactly as the spine composes it. [Source: develop-story-workflow.ts:142-149;
  qa-loop-body-step.ts:197-199; story.13.7 §Design decision — resume re-execution idempotency]
- **Fallback if the loop-body multi-point resume does not round-trip cleanly:** split the loop body into two
  discrete linear steps inside the loop — a `qa-gate-step` (qaStoryAgent + the gate suspend, persisting the
  gate to State) followed by a `qa-fix-step` (qaFixAgent + the fix suspend) — so each suspend point lives in
  its own step with a single clean `resumeData` guard (the 13.7 pattern). This is a larger change to a
  working 365-line file, so it is the fallback, not the default. Resolve which path in the harness **before**
  wiring the production step, and record the choice in the Dev Agent Record. [Source: story.13.7 §Design
  decision fallback; qa-loop-body-step.ts:182-365]

### Design decision — the waiver is a thin transform, not new exit logic

`isQaGateExit` (qa-loop-check.ts:43-49) already exits the loop successfully for a `WAIVED` gate **only** when
`waiver.active && reason && approved_by`. So the FR28 "attributable waiver" requirement is satisfied by a
single pure transform — `applyWaiverDecision(gate, resumeData)` — that stamps the operator's `{ approver,
reason }` into `gate.waiver` (and sets `gate: 'WAIVED'`) when both are present, and returns the gate
**unchanged** otherwise. No new exit branch, no change to `isQaGateExit`, no change to `serializeGateYaml`
(which already renders an active waiver with `reason`/`approved_by`). This keeps the attribution enforcement
in exactly one place and makes the AC2 "rejected without approver+reason" case a pure unit assertion.
[Source: qa-loop-check.ts:37-52; qa-gate-output.ts:191-195]

### Flow

```yaml
title: Story 13.8 — qa-clarifications gate (two suspend points in the FR9 QA loop + attributable waiver)
type: sequenceDiagram
assumptions: >
  qaLoopBodyStep runs qaStoryAgent (always emits out.clarifications + a gate) then, when
  gatesForStage('qa-loop-body', approvalGates) includes 'qa-clarifications' AND out.clarifications is
  non-empty, persists the gate draft and suspends at the qa-gate point via the 13.2 primitive. The
  operator resumes with { decision:'approve', answers, waiver? }: the primitive logs the decision; the
  step applies applyWaiverDecision (WAIVED only with approver+reason) and falls through to isQaGateExit.
  A granted waiver exits the loop; otherwise the cycle proceeds to qaFixAgent, which may suspend again at
  the qa-fix point for an approach choice before commit/push. On resume the counter is NOT re-incremented
  and the agents are NOT re-run (qaStoryGateDraft + qaResumePoint guard). Zero clarifications, a clean
  PASS, or an empty approvalGates take no suspend path (FR19/FR9, D1 preserved).
```

```mermaid
sequenceDiagram
    participant QL as qaLoopBodyStep (.dountil loop)
    participant QS as qaStoryAgent (gate + clarifications)
    participant Reg as gatesForStage (13.1)
    participant Prim as suspendForApproval (13.2)
    participant Human as Operator (run.resume)
    participant QF as qaFixAgent (fix + clarifications)
    participant Exit as isQaGateExit (R3-19)

    QL->>QS: generate (structuredOutput) → out.gate + out.clarifications[]
    QL->>Reg: gatesForStage('qa-loop-body', state.approvalGates)
    alt gate inactive OR zero clarifications OR clean PASS (FR19/D1 baseline)
        Reg-->>QL: []  → no suspend
        QL->>Exit: isQaGateExit(gate)? → exit or autonomous qa-fix (D1)
    else gate active AND ≥1 qa-gate clarification
        Reg-->>QL: ['qa-clarifications']
        QL->>QL: setState(qaStoryGateDraft=gate, qaResumePoint='qa-gate')
        QL->>Prim: suspendForApproval(ctx, buildQaClarificationsPayload('qa-gate', …))  [resumeData absent]
        Prim-->>Human: status='suspended' (severity/waiver/priority; no secret)
        Human->>Prim: run.resume({ decision:'approve', answers, waiver:{approver,reason}? })
        Prim->>Prim: append approvalLog[approve]; clear pending markers
        QL->>QL: gate = applyWaiverDecision(qaStoryGateDraft, resumeData); persist answers; clear qaResumePoint
        QL->>Exit: isQaGateExit(gate)?
        alt waiver granted (approver+reason) → WAIVED
            Exit-->>QL: true → write gate file, qaHalted=true (exit)
        else no/invalid waiver → gate stands
            Exit-->>QL: false → proceed to qa-fix
            QL->>QF: generate (answers threaded) → fixOut.clarifications[]
            opt gate active AND ≥1 qa-fix clarification
                QL->>Prim: suspendForApproval(ctx, buildQaClarificationsPayload('qa-fix', …))
                Human->>Prim: run.resume({ decision:'approve', answers })
                QL->>QL: record chosen approach; continue to commit/push
            end
        end
    end
```

**Architectural assumptions:** the gate is two thin branches on `qaLoopBodyStep`; it owns the activation +
zero-clarification check, the two questions payloads, the pure `applyWaiverDecision` transform on resume, and
the resume-idempotency guard (no double-increment, no agent re-run). All suspend/resume/audit mechanics
belong to the 13.2 primitive; the WAIVED exit belongs to the unchanged `isQaGateExit`. The suspend pause
reuses the Epic-11 durability machinery (no working-dir cleanup on the pause; re-materialize on resume).

### File Locations

> **Directory note:** the production modules co-locate with `state.ts` under
> `src/mastra/workflows/develop-story/` (and `qa-loop-body-step.ts` under its `steps/` subdir); the payload
> module imports the shared `Clarification` and `QaGate` types from the agents tree
> (`../../agents/develop-story/clarification`, `../../agents/develop-story/qa-gate-output`), the same modules
> `qa-loop-body-step.ts` already imports. Only the harness cross-imports `resumeDevelopStoryRun` from the
> sibling `src/mastra/workspace/develop-story/` — the same convention `approval-gate-step.harness.ts` uses.
> [Source: qa-loop-body-step.ts:14-25; approval-gate-step.harness.ts:37-38]

- **New:** `src/mastra/workflows/develop-story/qa-clarifications-payload.ts` — pure (zod-only) payload builder
  + extended resume schema + `extractAnswers` + `applyWaiverDecision`. Named exports, no default. [Source:
  coding-standards.md §Naming; approval-decision.ts:1 zod-only pattern]
- **New:** `src/mastra/workflows/develop-story/qa-clarifications-payload.spec.ts` — co-located `node:test`
  spec (imports `./qa-clarifications-payload.ts` WITH `.ts` extension for the strip-types runner). [Source:
  approval-decision.spec.ts:1-2]
- **New:** `src/mastra/workflows/develop-story/qa-clarifications-gate.harness.ts` — waiver / waiver-rejected /
  fix-approach / clean-PASS / gate-unset round-trip harness (run via `tsx`, skipped by `npm test`). Mirrors
  `approval-gate-step.harness.ts`, composed under `.dountil`. [Source: approval-gate-step.harness.ts:1-34]
- **Modified:** `src/mastra/workflows/develop-story/steps/qa-loop-body-step.ts` — add the two gate branches +
  the resume-idempotency guard inside `execute` + `suspendSchema`/`resumeSchema` on the step config + the
  answers-into-qa-fix-prompt threading. The existing loop body is unchanged on the no-gate / no-clarification
  / first-pass autonomous path. [Source: qa-loop-body-step.ts:182-365]
- **Modified:** `src/mastra/workflows/develop-story/state.ts` — add the three additive fields
  (`qaResumePoint`, `qaStoryGateDraft`, `qaClarificationAnswers`); import `qaGateSchema` (zod-only). No
  reshape. [Source: state.ts:127-266 additive convention]
- **Untouched:** `src/mastra/index.ts` (no new registration — IV4); the `develop-story-workflow.ts` spine (no
  new step — the gate lives inside the existing `qaLoopBodyStep`); the `qaStoryAgent` / `qaFixAgent`
  (structured clarifications already shipped in Epic 9); `qa-loop-check.ts` (`isQaGateExit` already enforces
  the WAIVED+attribution exit); `qa-gate-output.ts` (`serializeGateYaml` already renders an active waiver);
  every other spine step file.

> **Naming note:** `qa-clarifications-payload.ts` is gate-specific; it sits alongside the shared
> `approval-decision.ts` (the 13.2 vocab/reducers), `approval-gates.ts` (the 13.1 registry), and the siblings
> `review-clarifications-payload.ts` (13.7) and `pre-finalise-payload.ts` (13.3) without colliding. Registry
> = *which* gates + *where*; primitive = *how* a gate suspends; this module = *what* the qa-clarifications
> payload + answers + waiver contain.

### Testing Requirements

- Tests are **co-located** `*.spec.ts` run via `node --experimental-strip-types --test "src/**/*.spec.ts"`
  (`npm test`). The pure `qa-clarifications-payload.ts` gets a real spec (zod + the zod-only
  `approval-decision` + `qa-gate-output` imports load under strip-types). [Source: package.json `test`
  script; project memory — test-runner-strip-types-constraints]
- `qa-loop-body-step.ts` imports `@mastra/core` → **no** `.spec.ts` (would fail to load under strip-types). It
  is covered by `tsc --noEmit` + the `*.harness.ts`, exactly as the spine step files are. [Source:
  develop-story-workflow.spec.ts:1-8]
- The suspend/resume round-trip MUST be a `*.harness.ts` (real `Mastra` + `LibSQLStore` + a registered
  throwaway workflow) using **stub** qa-story / qa-fix outputs (fixed `gate` + `clarifications`) and resume
  via the production `resumeDevelopStoryRun` entrypoint, with the gate step composed under `.dountil` to
  exercise the loop-body-suspend + multi-point + counter-idempotency risk. Never the real
  `qaStoryAgent`/`qaFixAgent` (no model call in a harness). [Source: approval-gate-step.harness.ts:70-123,160-251]
- Use `node:test` + `node:assert/strict`. Required assertions are enumerated in Tasks 3 (spec) and 6
  (harness) — the waiver-granted, waiver-rejected, fix-approach, clean-PASS, and gate-unset cases.

### Manual Testing Steps

**Prerequisites:**

- Repo checked out on the story branch; deps installed (`npm ci`).
- This is a **headless** workflow (no app screens). "Manual testing" = the spec + harness + typecheck, plus
  an optional Mastra Studio suspended-run smoke check (full transport UX is Story 13.5).

**Verification Steps:**

- **AC1 (clarifications surfaced at both points):** run the harness — the qa-gate scenario asserts the
  suspend payload carries the batched `{ question, header, options }` clarifications + `point:'qa-gate'`; the
  qa-fix scenario asserts the second suspend with `point:'qa-fix'`. `qa-clarifications-payload.spec.ts`
  asserts the payload shape + the no-secret guard.
- **AC2 (attributable waiver):** spec asserts `applyWaiverDecision` yields `WAIVED` only with approver+reason
  and leaves the gate unchanged otherwise (input not mutated); harness asserts the waiver resume exits the
  loop with the approver recorded, and the waiver-less resume keeps the gate FAIL.
- **AC3 (clean PASS / no ambiguity → no suspend):** harness clean-PASS run (zero clarifications) → never
  `'suspended'`, the cycle exits via the existing R3-19 check, `approvalLog` empty.
- **AC4 (on-halt orthogonality):** confirm no HALT exit (cap / truncation / empty-diff / blocker /
  PR-diverged) routes through this gate — those stay owned by `on-halt` (13.4); structurally, the gate
  branches key only off the agent `clarifications` arrays.
- **AC5 (recorded):** approve/waiver resume → `approvalLog` gains one `qa-clarifications` entry; the answers
  persist in State and the waiver lands in the gate file + report.
- **AC6 / IV4 (gate-unset baseline / D1):** harness gate-unset run → never `'suspended'`, qa-fix picks/records
  an approach autonomously, `qaCycleCount` increments exactly once per cycle, the new State fields stay unset,
  `approvalLog` empty; `git diff src/mastra/index.ts` empty.
- **IV5:** `npx tsc --noEmit` → exit 0.

**Edge Cases / Key Risks:**

- **Resume re-execution must not double-increment the counter (highest risk):** `qaCycleCount` is incremented
  at the top of `execute` and persisted before the suspend; on resume the guard MUST skip the increment.
  Verify in the harness that a suspend→resume cycle leaves `qaCycleCount` at exactly the pre-suspend value.
- **Resume must not re-run the agents:** verify the idempotency guard — on resume neither `qaStoryAgent` nor
  `qaFixAgent` fires a second time; the qa-gate resume reuses `state.qaStoryGateDraft`.
- **Multi-point disambiguation:** with two suspend points in one step, `state.qaResumePoint` MUST route the
  resume to the correct point — a qa-fix resume must NOT re-resolve the qa-gate suspend (and vice-versa).
- **Waiver attribution is one-place enforced:** the only WAIVED exit is via `isQaGateExit`; `applyWaiverDecision`
  must never set `WAIVED` without a non-empty approver AND reason, so an incomplete waiver cannot slip through.
- **Suspend-inside-`.dountil` round-trip:** prove the harness round-trips on a gate step composed under
  `.dountil`, not just the linear spine. If it does not, take the dedicated-step fallback (see Design
  decision) before wiring production.
- **Zero-clarification / clean-PASS must not pause:** with the gate active but the clarifications array empty,
  the step must take **no** suspend path (AC3).
- **Garbage `resumeData` must not pass the gate:** the primitive's `resolveApprovalOutcome` parses the
  `decision` via zod and throws on an unknown decision; pinning `resumeSchema = qaClarificationsResumeSchema`
  adds an engine-level guard (and validates the `waiver` shape — `.min(1)` approver/reason).

### Rollback Plan

- **What to revert:** the two new modules (`qa-clarifications-payload.ts` + `.spec.ts`), the harness, the two
  gate branches + resume guard added to `qa-loop-body-step.ts`, and the three additive State fields
  (`qaResumePoint`, `qaStoryGateDraft`, `qaClarificationAnswers`). No registration, no spine-shape change, no
  migration.
- **Revert steps:** revert the PR (single branch). The Story-13.1 registry, the Story-13.2 primitive, the
  Epic-12 State fields, and the qa-loop machinery (`isQaGateExit`, `serializeGateYaml`) pre-date this story
  and stay in place. Alternatively, ship with `approvalGates` empty to disable the gate at runtime with no
  code change. Removing the additive State fields is backward-compatible (all `.optional()`, so older
  snapshots deserialize cleanly).
- **Impact of rollback:** none on the autonomous baseline — with the gate unset the change is inert, so
  reverting removes only opt-in supervision. Sibling gate stories (13.3/13.4/13.7) do not depend on this story.
- **Rollback complexity:** **Simple** (revert PR). No database migration involved.

### Technical Constraints

- **Versions:** Node ≥22.13, `@mastra/core 1.38.0`, `zod ^4`, TypeScript strict / ES2022 /
  `moduleResolution: bundler`. [Source: tech-stack.md; story.13.2 §Technical Constraints]
- **Additive-only / no-op guarantee (FR24/FR19/FR9):** the gate branches are guarded by `gatesForStage`
  **and** a non-empty clarifications array; an empty `approvalGates` never enters them, and the D1 autonomous
  qa-fix divergence is preserved. Register nothing new in `src/mastra/index.ts`; add no new spine step (the
  gate lives inside the existing `qaLoopBodyStep`). The three new State fields are `.optional()` and read only
  on the gate path. [Source: epic.13 §Compatibility Requirements; approval-gates.ts:72-82]
- **No secrets (NFR8):** the suspend `payload`/`pendingApproval` carry only gate context (the questions + the
  gate verdict) — never a resolved token. The existing `SensitiveDataFilter` keeps snapshot/trace clean.
  [Source: NFR8; state.ts:247-254]
- **Durability compose (FR12a/FR23/NFR10):** an approval suspend keeps `suspendedFor='approval'` so cleanup
  PRESERVES the working dir during the pause; a clarifications proceed / granted waiver never tears down. The
  pause may last hours/days and re-materializes from `origin` on resume. [Source: cleanup.ts:27,31-41; epic.13
  §Story 13.2 AC4]
- **Loop bounds intact (NFR1):** the gate changes neither `MAX_QA_CYCLES` (5) nor the cap logic; the cap and
  every HALT remain in `qaLoopBodyStep` exactly as today. A suspend is a pause within a cycle, not an extra
  cycle — the counter is incremented once per cycle, never on resume. [Source: qa-loop-check.ts:9;
  qa-loop-body-step.ts:201-206]

## Change Log

| Date       | Version | Description                              | Author   |
| ---------- | ------- | ---------------------------------------- | -------- |
| 2026-06-11 | 1.0     | Initial draft created by Scrum Master    | SM Agent |
| 2026-06-12 | 1.1     | Review fixes: onResolve resume-persistence pattern (Task 4b/4c + API-Specs + Previous Story Insights), Task 4 signature wording, epic AC reconciled to two suspend points | Review-Story |
| 2026-06-12 | 1.2     | Review passed (8.4/10) — status → Ready for Development | Review-Story |
| 2026-06-12 | 1.3     | Implemented all 7 tasks (payload module + 3 State fields + spec + two qa-clarifications suspend points in qaLoopBodyStep + answers threading + .dountil harness). npm test 628/628, harness PASS ×5, tsc clean, index.ts untouched. In-step multi-point resume chosen (fallback not needed). Status → Ready for Review | Dev Agent (Opus 4.8) |

## Dev Agent Record

### Agent Model Used

Claude Opus 4.8 (`claude-opus-4-8`) via the `/develop-story` automated pipeline (Step 3 `/develop`).

### Implementation Summary

Wired the FR28 `qa-clarifications` gate into the **real** `qaLoopBodyStep` (the `.dountil` QA-loop body) as
two interposed suspend points over the agents' already-emitted `clarifications` arrays — qa-gate
(severity/waiver/priority) after `qaStoryAgent`, qa-fix (approach) after `qaFixAgent` — delegating all
suspend/resume/audit mechanics to the Story 13.2 `suspendForApproval` primitive and gating activation on the
Story 13.1 `gatesForStage('qa-loop-body', …)` registry. Added the pure, zod-only `qa-clarifications-payload.ts`
(payload builder + superset resume schema + `extractAnswers` + the `applyWaiverDecision` waiver resolver — the
AC2 heart), three additive `.optional()` State fields, a co-located `.spec.ts`, and a `.dountil`-composed
round-trip harness. With the gate unset (`approvalGates: []`) the step is byte-behaviour-identical to HEAD
(IV4/D1 preserved).

### Completion Notes

- **In-step multi-point resume CHOSEN over the dedicated-step fallback.** The Design-decision section flagged
  suspend-from-inside-a-`.dountil`-loop-body + two suspend points + counter idempotency as the key risk and
  offered a "split into two dedicated linear steps" fallback. The harness proves the in-step approach
  round-trips cleanly via the production `resumeDevelopStoryRun` for all five scenarios (counter incremented
  exactly once across suspend→resume), so the fallback was **not** needed.
- **Resume idempotency** is guarded by branching on `state.qaResumePoint` BEFORE Step 1: a qa-clarifications
  resume (`resumeData !== undefined && suspendedFor === 'approval' && qaResumePoint !== undefined`) skips the
  counter increment and the `qaStoryAgent`/`qaFixAgent` calls, reusing `state.qaStoryGateDraft`.
- **on-halt orthogonality (AC4) — the subtle coexistence detail.** `qaLoopBodyStep` already shares
  `resumeData` + `suspendedFor='approval'` with the cross-cutting on-halt gate (13.4). To keep them
  orthogonal: (a) qa-clarifications resumes are disambiguated by `qaResumePoint` (on-halt never sets it);
  (b) `resumeData` is aliased to a mutable `let` and **nulled** after a clarifications resume is consumed, so
  the downstream `onHaltAt` sites (and the qa-fix suspend point) see `resumeData === undefined` and take their
  first/suspend pass fresh; (c) the suspend-point guards include `resumeData === undefined` so an on-halt
  resume re-running the body cannot mis-consume its decision at a qa-clarifications suspend point.
- **`onHaltAt` now spreads `resolved`** (== `state` on the autonomous path; the cleared-markers +
  appended-approvalLog post-resume state otherwise) instead of the stale `state`, so a qa-gate-resume→HALT
  keeps the resume mutations. Verified byte-identical on the autonomous path (resolved is set to
  `{ ...state, qaCycleCount }` exactly where HEAD spread `...state` + inline qaCycleCount).
- **resumeSchema broadened** from `onHaltResumeSchema` to `qaClarificationsResumeSchema` (its superset — the
  `approvalDecisionEnum` covers on-halt's continue/override/abort too). `suspendOnHalt` still parses the
  on-halt subset internally, so on-halt behaviour is unchanged; existing on-halt specs pass.
- **`state.ts` import needs the `.ts` extension** (`qa-gate-output.ts`) — `state.ts` loads under the
  strip-types test runner via `approval-gates.spec.ts` / `develop-story-workflow.spec.ts`. Caught by the full
  `npm test` (the no-extension form threw `ERR_MODULE_NOT_FOUND`), fixed, re-green. The payload module
  likewise carries the `.ts` extension on its `./approval-decision.ts` value import.
- **Verification:** `npm test` 628/628 pass (7 new); harness PASS banner for all five scenarios; `tsc --noEmit`
  exit 0; `git diff src/mastra/index.ts` empty (no registration — IV4/IV5).

### File List

**New:**
- `src/mastra/workflows/develop-story/qa-clarifications-payload.ts` — pure (zod-only) payload builder +
  `qaClarificationsResumeSchema` + `extractAnswers` + `applyWaiverDecision`.
- `src/mastra/workflows/develop-story/qa-clarifications-payload.spec.ts` — co-located `node:test` spec (7 tests).
- `src/mastra/workflows/develop-story/qa-clarifications-gate.harness.ts` — `.dountil`-composed
  waiver / waiver-rejected / fix-approach / clean-PASS / gate-unset round-trip harness (run via `tsx`).

**Modified:**
- `src/mastra/workflows/develop-story/steps/qa-loop-body-step.ts` — added the two qa-clarifications suspend
  points + the resume-idempotency guard + the answers-into-qa-fix-prompt threading + `suspendSchema`/
  `resumeSchema`; `onHaltAt` and the post-resume setStates thread the `resolved` state. Autonomous path
  unchanged.
- `src/mastra/workflows/develop-story/state.ts` — added the three additive `.optional()` fields
  (`qaResumePoint`, `qaStoryGateDraft`, `qaClarificationAnswers`); imports `qaGateSchema` (zod-only, `.ts`).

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

## QA Report

## QA Testing Results

**QA Status**: ✅ PASS
**QA Engineer**: QA Story Agent
**Testing Date**: 2026-06-12
**Quality Score**: 100/100
**Gate Decision**: PASS

### QA Report

- **Full Report**: [story.13.8.qa.1.qa-clarifications-gate.md](./story.13.8.qa.1.qa-clarifications-gate.md)
- **Gate File**: [story.13.8.gate.1.qa-clarifications-gate.yml](./story.13.8.gate.1.qa-clarifications-gate.yml)

### Test Coverage Summary

- **Acceptance Criteria Tested**: 6/6 (+ IV1–IV5)
- **Tests Executed**: npm test 628/628 (7 new) · harness PASS ×5 · tsc --noEmit clean
- **Critical Issues**: 0
- **NFR Status**: Security: PASS, Performance: PASS, Reliability: PASS, Maintainability: PASS

### Key Findings

No critical issues identified. Additive-only implementation; gate-unset path byte-identical to HEAD (FR19/D1); single-PR revertable.

## Bug Reports

### Open Bugs

[No open bugs]

### In QA Verification

[No bugs in verification]

### Closed Bugs

[No closed bugs]
