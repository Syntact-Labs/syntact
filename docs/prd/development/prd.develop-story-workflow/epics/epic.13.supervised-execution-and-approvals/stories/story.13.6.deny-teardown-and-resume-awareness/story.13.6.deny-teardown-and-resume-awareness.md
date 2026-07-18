---
epic: epic.13.supervised-execution-and-approvals
epic_number: 13
story_number: 6
title: "Deny/abort teardown + resume-detector awareness"
status: "accepted"
priority: "Medium"
prd_source: "docs/prd/development/prd.develop-story-workflow/prd.develop-story-workflow.md (relative Story 7.6, FR13/FR23/FR12a/NFR10)"
story_type: "supervised-execution durability composition (teardown + resume awareness)"
risk_level: "medium"
estimated_effort_hours: 8
created: 2026-06-11
updated: 2026-06-12
completed_date: 2026-06-12
dependencies: ["13.1", "13.2"]
github_issue: 141
pr_number: 147
---

# Story 13.6: Deny/abort teardown + resume-detector awareness

| Field | Value |
|-------|-------|
| GitHub Issue | [#141](https://github.com/Gamaroff/syntact/issues/141) |
| Parent Epic | [#49](https://github.com/Gamaroff/syntact/issues/49) |

> **The durability-composition story for the gate primitive.** Stories 13.1/13.2 built the gate primitive
> (`suspendForApproval` sets `state.suspendedFor='approval'` + `state.pendingApproval`, and on a deny/abort
> sets `state.terminalReason` so the Epic-11 cleanup hooks tear the run down). This story closes the two
> remaining durability seams so supervision **composes cleanly with resume instead of corrupting it**:
> (1) it proves a deny/abort drives the *full* FR23 teardown end-to-end — the working dir is actually
> removed and the sandbox actually destroyed via the production `createCleanupHooks` lifecycle path (the
> 13.2 harness only asserted the pure `classifyCleanup` *disposition*); and (2) it makes the resume path
> **approval-aware** — the resume-detector reads `state.suspendedFor` and treats an **approval** suspend
> (`'approval'` → re-present the pending approval) differently from a **durability** suspend
> (`'durability'` → continue silently), so a cold-resumed approval-suspend re-materializes the clone
> (FR12a, already done by `resumeDevelopStoryRun`) and **re-presents** the pending approval rather than
> silently skipping past it. With no gate active nothing ever suspends for approval, so neither seam fires
> and the autonomous baseline (FR19) is preserved bit-for-bit. [Source: epic.13 §Story 13.6; prd
> FR13/FR23/FR12a/NFR10]

## Status

accepted

**Review**: ✅ Critical/Important recommendations from `story.13.6.review.1.deny-teardown-and-resume-awareness.md` implemented 2026-06-12 — see review report for details.

## Definition of Done - PASSED ✅

**Status:** ACCEPTED

### QA Report Summary

**QA Report**: `story.13.6.qa.1.deny-teardown-and-resume-awareness.md`
**Gate File**: `story.13.6.gate.1.deny-teardown-and-resume-awareness.yml`
**Gate Status**: ✅ PASS
**Quality Score**: 100/100

All Definition of Done criteria have been verified:

✅ **Acceptance Criteria:** 3/3 met (IV1–IV5 all covered)
✅ **Unit Tests:** 612/612 pass (incl. 14 in `resume-gate-decision.spec.ts`) + 2 end-to-end harnesses pass
✅ **PR:** #147 (commit `bc42285`) targeting the epic branch; `tsc --noEmit` clean
✅ **Documentation:** Dev Agent Record, File List, Change Log complete (external docs N/A — internal workflow infra)
✅ **Security Review:** ✅ PASS — NFR8 no-leak verified end-to-end; no hardcoded secrets
✅ **Compliance Review:** N/A — headless Mastra internals; no GDPR/PCI/WCAG surface
✅ **Reliability/Maintainability:** ✅ PASS — additive-only diff; `src/mastra/index.ts` byte-identical to HEAD

**Story marked as ACCEPTED on:** 2026-06-12

**Detailed Verification Log:** See `story.13.6.dod.1.deny-teardown-and-resume-awareness.md` for complete verification evidence.

## Story

**As a** workflow author,
**I want** a denied approval to clean up fully and a resumed approval-suspend to be re-presented rather than skipped,
**so that** supervision composes cleanly with durability instead of corrupting resume or leaking working dirs.

## Acceptance Criteria

**Given** the gate primitive (Story 13.2) and the resume-detector (FR13, Epic 11 global),
**When** an approval is denied/aborted, or an approval-suspended run is resumed in a fresh process,

1. **Then** a deny/abort triggers `bail()` + FR23 clean teardown — the per-run working dir is removed and
   the bound sandbox is torn down (`sandbox.destroy()`), driven by the existing `createCleanupHooks`
   lifecycle path off `state.terminalReason` (`'deny'`/`'abort'` → `classifyCleanup` → `cleanupRun`). The
   13.2 primitive *sets* `terminalReason`; this story proves the cleanup *fires* end-to-end.
2. **And** the resume-detector distinguishes an **approval** suspend (`state.suspendedFor === 'approval'`
   → re-present the pending approval) from a **durability** suspend (`'durability'` → continue silently) —
   via a pure discriminator the gate consults; an `'approval'` snapshot is never silently advanced or
   treated as a completed/skippable stage.
3. **And** an approval-suspended run resumed cold first re-materializes the clone (FR12a — handled by
   `resumeDevelopStoryRun`'s warm/cold path) and **then** re-presents the pending approval rather than
   skipping it: a resume that carries **no decision** re-suspends with the same `pendingApproval`
   (gate-context-only payload, NFR8), preserving the request for the operator instead of dropping it.

**Integration Verification:**

- **IV1**: a deny round-trip leaves **no working dir** and **no live sandbox** — after the deny resume the
  production `createCleanupHooks.onFinish` (run against the resumed result + the denied state) removes
  `state.workingDir` (assert it no longer exists on disk) and calls the bound sandbox's `destroy()`
  (assert the stub recorded the call). An abort decision behaves identically.
- **IV2**: the pure `classifyResumeSuspend` discriminator returns `'re-present'` for `'approval'` and
  `'continue'` for `'durability'` / `undefined` (co-located `.spec.ts`); the resume-detector gate, given
  an `'approval'` snapshot with a `pendingApproval`, does **not** silently advance the recommended stage.
- **IV3**: an approval-suspended run resumed **cold** (working tree absent) re-materializes the clone from
  `origin` (a sentinel committed before the suspend is present after the cold re-clone) and then — on a
  no-decision resume — re-presents: `status: 'suspended'`, `state.suspendedFor === 'approval'`,
  `state.pendingApproval` still set with the original gate + payload (not skipped).
- **IV4**: a **durability** suspend resumed in a fresh process continues silently — no re-present, no
  spurious approval pause (the Epic-11 resume regression guard).
- **IV5**: a gate-unset run never sets `suspendedFor='approval'`, never tears down for a deny, and never
  re-presents; the resolved token never appears in `state`/snapshot/trace/teardown logs; existing
  workflows (`weatherAgent` etc.) unaffected; `tsc --noEmit` clean.

## Tasks / Subtasks

> Detailed implementation guide: [story.13.6.plan.deny-teardown-and-resume-awareness.md](story.13.6.plan.deny-teardown-and-resume-awareness.md)

- [x] **Task 1: Add the pure resume-suspend discriminator** (AC: 2)
  - [x] Extend `src/mastra/workflows/develop-story/steps/resume-gate-decision.ts` (already
        `@mastra/core`-free — type-only import, strip-types-safe) with
        `classifyResumeSuspend(suspendedFor: string | undefined): 're-present' | 'continue'` — returns
        `'re-present'` for `'approval'`, `'continue'` for `'durability'` and `undefined`/anything else.
        Pure, side-effect-free; mirrors the existing `resolveResumeChoice` shape. [Source:
        resume-gate-decision.ts:114-127; state.ts:243-246]
  - [x] (Optional helper) `isApprovalSuspend(state: { suspendedFor?: string; pendingApproval?: unknown })`
        — `true` only when `suspendedFor === 'approval'` AND `pendingApproval` is set, the precise
        condition the gate re-presents on. Keep it type-only on state (no runtime `state.ts` import — the
        strip-types boundary). [Source: state.ts:247-254; resume-gate-decision.ts:1-6]
  - [x] Extend `resume-gate-decision.spec.ts`: assert `classifyResumeSuspend('approval')==='re-present'`,
        `classifyResumeSuspend('durability')==='continue'`, and `classifyResumeSuspend(undefined)==='continue'`;
        assert `isApprovalSuspend` is true only with both fields present. [Source: resume-gate-decision.spec.ts]

- [x] **Task 2: Make the resume-detector gate approval-aware** (AC: 2, 3)
  - [x] In `resume-detector-gate-step.ts`, after assembling the deterministic signals, read
        `state.suspendedFor` and branch on `classifyResumeSuspend`: when `'re-present'` (an `'approval'`
        snapshot with a live `pendingApproval`), the gate must **not** silently advance — it routes back to
        the pending approval rather than recommending a downstream skip stage. When `'continue'`
        (`'durability'`/absent) the existing Story-11.3 behaviour is byte-identical. [Source:
        resume-detector-gate-step.ts:98-205; state.ts:237-246 "drives resume-detector messaging"]
  - [x] The re-present is realised **without re-dispatching** the owning gate: the gate appends a
        re-present note to the report (NFR8 — gate context only, no secret) and leaves `suspendedFor`/
        `pendingApproval` intact so the owning gate step re-suspends. Set `currentStage` for traceability;
        do **not** clear the pending markers here (only a real decision via `suspendForApproval` clears
        them — Story 13.2). [Source: resume-detector-gate-step.ts:147-154,196-203; approval-gate-step.ts:77-83]
  - [x] **Design note for the dev agent:** the native `run.resume()` path (same `runId`) re-enters the
        *suspended approval step directly* — there the inherent 13.2 re-present (a no-decision resume
        re-suspends) already holds, and `resumeDevelopStoryRun` has already re-materialized. The
        resume-detector guard added here covers the **re-invocation-over-snapshot** path (Phase 0). Settle
        which path the harness exercises in the plan; both must end in "re-present, never skip". [Source:
        resume-run.ts:76-145; approval-gate-step.ts:50-68]

- [x] **Task 3: Deny/abort full-teardown harness (end-to-end FR23)** (AC: 1; IV1)
  - [x] Create `src/mastra/workflows/develop-story/deny-teardown.harness.ts` (a `*.harness.ts`, NOT a
        `.spec.ts` — imports `@mastra/core`; mirrors `approval-gate-step.harness.ts`). Build a throwaway
        workflow whose gate step delegates to `suspendForApproval`, bound to a **stub sandbox** that
        records `destroy()` and a real per-run `workingDir`. [Source: approval-gate-step.harness.ts:1-69;
        cleanup.ts:55-72]
  - [x] **Deny path (IV1):** suspend → resume with `{ decision: 'deny' }` → assert
        `state.terminalReason === 'deny'` + a `deny` `approvalLog` entry (the 13.2 contract), THEN drive the
        production `createCleanupHooks().onFinish({ status, state, requestContext })` and assert the
        `workingDir` no longer exists on disk and the stub sandbox's `destroy()` was called. **Abort path:**
        repeat with `{ decision: 'abort' }` → identical teardown. [Source: cleanup.ts:121-142; approval-gate-step.harness.ts:200-221]
  - [x] Bind the stub sandbox onto `requestContext.set('sandbox', stub)` so the hook reads it via
        `requestContext.get('sandbox')` exactly as production does (Epic 6.3 seam). [Source: cleanup.ts:130-135]

- [x] **Task 4: Resume re-present + durability-passthrough harness** (AC: 2, 3; IV2, IV3, IV4)
  - [x] Create `src/mastra/workflows/develop-story/resume-represent.harness.ts` — reuse the
        `approval-gate-step.harness.ts` warm-tree seeding + the production `resumeDevelopStoryRun`
        entrypoint. [Source: approval-gate-step.harness.ts:70-160; resume-run.ts:99-145]
  - [x] **Cold re-present (IV3):** seed a warm tree with a committed sentinel; suspend on the gate; **delete
        the working dir** to force the cold path; `resumeDevelopStoryRun` with **no decision** → assert the
        cold re-clone restored the sentinel (FR12a) AND the run is re-suspended (`status: 'suspended'`,
        `suspendedFor === 'approval'`, `pendingApproval` unchanged — re-presented, not skipped). [Source:
        re-materialize.ts:94-123; resume-run.ts:123-142; approval-gate-step.ts:56-68]
  - [x] **Durability passthrough (IV4):** a second throwaway gate that suspends with
        `suspendedFor='durability'` resumes and continues silently (no re-present) — the regression guard
        that approval-awareness did not change the Epic-11 durability path. [Source: cleanup.ts:27;
        resume-gate-decision.ts (new classifyResumeSuspend)]
  - [x] **Discriminator wiring (IV2):** assert `classifyResumeSuspend` drives the branch (unit-level in the
        spec; harness asserts the observable re-present vs continue outcome).
  - [x] **(Optional) on-halt re-present coverage:** since `on-halt-gate-step.ts` also sets
        `suspendedFor='approval'` + `pendingApproval`, add a cold-resume assertion that an **on-halt**
        suspend likewise re-presents (markers intact) — confirms the gate-agnostic discriminator covers both
        approval-style gates, not just the 13.2 approval gate. [Source: on-halt-gate-step.ts:87-103]

- [x] **Task 5: NFR8 no-leak + autonomous-baseline guard** (AC: 1, 2, 3; IV5)
  - [x] Thread a fake secret through the harness run and assert it is absent from serialized `state`, the
        snapshot, the re-presented `pendingApproval` payload, and the teardown warning logs (`cleanupRun`
        logs only the error message, never the token). [Source: cleanup.ts:62-71; index.ts:77-88 SensitiveDataFilter]
  - [x] Run `npx tsc --noEmit` (IV5) and `npm test` (the strip-types runner picks up the extended
        `resume-gate-decision.spec.ts`).
  - [x] Confirm `src/mastra/index.ts` and every spine step are byte-identical to HEAD except the additive
        `resume-detector-gate-step.ts` approval-aware branch and the additive `resume-gate-decision.ts`
        helper — no new registration, no schema reshape (IV5). [Source: epic.13 §Epic-wide IV; story.13.2 IV3]

## Dev Notes

### Previous Story Insights

- **Story 13.2 already set `terminalReason` on deny/abort.** `suspendForApproval`'s resume pass writes
  `terminalReason: outcome.terminalReason` (`'deny'`/`'abort'`) into state on a teardown decision
  (`approval-gate-step.ts:82`). What it does **not** do is *perform* the teardown — that is the Epic-11
  `createCleanupHooks` lifecycle path. The 13.2 harness only asserted the pure
  `classifyCleanup({status:'bailed',terminalReason:'deny'})==='cleanup'` *disposition*; **this story drives
  the actual `onFinish` hook and asserts the dir is gone + `sandbox.destroy()` fired** (IV1). [Source:
  approval-gate-step.ts:70-85; approval-gate-step.harness.ts:200-221; cleanup.ts:121-142]
- **`bail()` early-finishes as resume-result `status: 'success'` in `@mastra/core 1.38.0`** (NOT
  `'bailed'`) per the 13.2 implementation report. This does **not** weaken the teardown: `classifyCleanup`
  disposes `'cleanup'` for `status==='success'` *and* for `bailed+deny/abort` — so a denied run that bails
  to a `'success'` finish still cleans up. The harness asserts the cleanup *effect* (rm + destroy), not the
  lifecycle status label, to stay robust to that early-finish shape. [Source: story.13.2 §Key decisions
  "bail() result status"; cleanup.ts:36-40]
- **`resumeDevelopStoryRun` already re-materializes FIRST, then `run.resume()`** — warm (re-attach, <2s,
  NFR3) or cold (credentialed re-clone + fetch + checkout + fresh sandbox via `reMaterialize`, FR12a).
  So AC3's "re-materialize then re-present" is **half-built**: the re-materialize half is the entrypoint's
  existing job; this story owns only the **re-present** half (don't skip the pending approval after the
  tree is back). [Source: resume-run.ts:76-145; re-materialize.ts:94-123]
- **`state.suspendedFor='approval'` is written by TWO gate steps, and no code *reads* it outside the gate
  primitive today.** Verified writers: `approval-gate-step.ts:76` (Story 13.2) **and**
  `on-halt-gate-step.ts:92` (Story 13.4) — both set `suspendedFor: 'approval'` + `pendingApproval` on their
  suspend pass and clear both on resume. `state.ts` documents the field "drives resume-detector messaging".
  This story is the **first reader** — it adds the pure discriminator + the resume-detector branch. Because
  the discriminator keys on `suspendedFor==='approval' && pendingApproval` (not on which gate set it), the
  re-present branch **intentionally covers BOTH the approval gate and the on-halt gate** — a re-presented
  on-halt escalation must not be silently skipped either, so this is the desired behaviour, not a leak. The
  resume-detector currently keys only on `terminalReason==='halt'` (preserved-halt, Story 11.3); approval
  suspends are a distinct, orthogonal axis. [Source: grep `suspendedFor`; approval-gate-step.ts:76;
  on-halt-gate-step.ts:92,110; resume-detector-gate-step.ts:112; state.ts:243-246]
- **Strip-types test boundary:** the pure `resume-gate-decision.ts` (and its existing
  `resume-gate-decision.spec.ts`) loads under `node --experimental-strip-types --test`; the
  `@mastra/core`-importing harnesses run via `tsx` and are excluded from `npm test`. Same split Stories
  13.2/13.5 used. [Source: project memory — test-runner-strip-types-constraints; resume-gate-decision.ts:1-6]

### Data Models

This story adds **no new database entities and no migration** — it reads the pre-typed Epic-12 State fields
(CR2/NFR6):

- **`state.suspendedFor`** = `z.enum(['durability','approval']).optional()` — the discriminator this story
  reads. `'approval'` → re-present; `'durability'` → continue silently. Both already SKIP working-dir
  cleanup during the suspend (`classifyCleanup` preserves on a `'suspended'` status). [Source:
  state.ts:243-246; cleanup.ts:27]
- **`state.pendingApproval`** = `{ gate, payload: unknown, requestedAt }` (optional) — re-presented verbatim
  on a no-decision resume. `payload` is gate-context-only (NFR8); the re-present renders/preserves it
  without ever touching a token. [Source: state.ts:247-254]
- **`state.terminalReason`** (existing enum `'completed'|'deny'|'abort'|'halt'`) — `'deny'`/`'abort'` drive
  `classifyCleanup` → `'cleanup'` → `cleanupRun` (rm dir + `sandbox.destroy()`). Set by the 13.2 primitive;
  consumed by the Epic-11 cleanup hooks this story drives end-to-end. [Source: state.ts:42; cleanup.ts:20,37-41]
- **`state.workingDir`** + the `requestContext`-bound `sandbox` (Epic 6.3) — the two things `cleanupRun`
  removes/destroys. The hook reads `workingDir` from state and `sandbox` from `requestContext.get('sandbox')`.
  [Source: cleanup.ts:130-135]

### API Specifications

No HTTP/REST surface (headless Mastra workflow). The contract is the new pure helper + the existing
verified Epic-11 cleanup/resume operators this story composes:

```ts
// src/mastra/workflows/develop-story/steps/resume-gate-decision.ts (EXTEND — pure, @mastra-free)
export function classifyResumeSuspend(suspendedFor: string | undefined): 're-present' | 'continue';
export function isApprovalSuspend(state: { suspendedFor?: string; pendingApproval?: unknown }): boolean;

// Composed (already built — do NOT re-implement):
//   cleanup.ts        — classifyCleanup({status,terminalReason}) → 'cleanup'|'preserve';
//                       createCleanupHooks() → { onFinish, onError } (rm workingDir + sandbox.destroy())
//   resume-run.ts     — resumeDevelopStoryRun({ workflow, runId, snapshotState, resumeData }) — re-materialize THEN resume
//   re-materialize.ts — reMaterialize(...) cold re-clone (FR12a); isWorkingTreeReady(...) warm probe
//   approval-gate-step.ts — suspendForApproval(ctx, opts): no resumeData ⇒ (re-)suspend; decision ⇒ resolve
```

The `createCleanupHooks` lifecycle surface (Story 11.4) this story drives in the harness:

- `createCleanupHooks({ rm?, logger? }) → { onFinish, onError }`; each handler reads
  `info.state.terminalReason` + `info.status`, `classifyCleanup`s, and on `'cleanup'` runs
  `cleanupRun({ workingDir: state.workingDir, sandbox: requestContext.get('sandbox'), rm, logger })`.
  [Source: cleanup.ts:121-142]
- `cleanupRun({ workingDir, sandbox, rm, logger })` — `await sandbox?.destroy?.()` then
  `await rm(workingDir, { recursive, force })`; both best-effort, secret-free (logs only the error
  message). [Source: cleanup.ts:55-72]

### Design decision — `suspendedFor` is the resume discriminator (not `terminalReason`)

A suspended-for-approval run is **suspended**, not terminated — it has no `terminalReason` while paused, so
the resume-detector's existing `terminalReason==='halt'` recognition (Story 11.3) does not see it. The
correct discriminator is `state.suspendedFor`: `'approval'` vs `'durability'`. This story adds the pure
`classifyResumeSuspend` over that field and wires the resume-detector gate to it. The discriminator is
**gate-agnostic** — it keys on the marker value, not the owning gate — so it re-presents both the approval
gate (Story 13.2) and the on-halt gate (Story 13.4), which both set `suspendedFor='approval'`. That is
deliberate: a re-presented on-halt escalation must not be silently skipped any more than an approval can.
Keeping the discriminator
pure (and `@mastra/core`-free, in `resume-gate-decision.ts`) means it is unit-tested under strip-types
exactly like `resolveResumeChoice`, and the gate step stays the thin deterministic caller (ADR 0001 §3 —
decisions are pure functions; the step wires them to `setState`/route). [Source: resume-gate-decision.ts:1-6;
state.ts:237-246; resume-detector-gate-step.ts:30-47]

### Design decision — "re-present" = preserve-and-re-suspend, never re-dispatch

Re-presenting a pending approval must **not** re-run the owning gate's reasoning or re-post a new request —
it must surface the *same* `pendingApproval` again. Two complementary mechanisms deliver this:

1. **Inherent (native resume path):** `suspendForApproval` already re-suspends when resumed with **no
   decision** (`ctx.resumeData === undefined` ⇒ first-pass suspend). A cold resume that carries no decision
   therefore naturally re-presents — after `resumeDevelopStoryRun` has re-materialized the tree. No new code
   on this path; the harness proves it (IV3). [Source: approval-gate-step.ts:56-68]
2. **Guard (Phase-0 re-invocation path):** the resume-detector gate, on an `isApprovalSuspend` snapshot,
   must not silently advance to a downstream skip stage — it leaves `suspendedFor`/`pendingApproval` intact
   and routes back to the pending approval (with a report note). It never clears the pending markers (only a
   real decision via `suspendForApproval` does). [Source: resume-detector-gate-step.ts:147-203; approval-gate-step.ts:77-83]

The risk this closes is epic Risk Mitigation (c): *"corrupts resume by skipping a re-presented approval or
leaking a working dir on deny."* [Source: epic.13 §Risk Mitigation]

### Flow

```yaml
title: Story 13.6 — Deny teardown + resume re-present
type: flowchart
assumptions: >
  Two durability seams on the 13.2 gate primitive. (A) Deny/abort: the primitive sets terminalReason; the
  Epic-11 createCleanupHooks onFinish classifies cleanup and runs cleanupRun (rm workingDir + sandbox
  destroy) — this story proves it end-to-end. (B) Resume: resumeDevelopStoryRun re-materializes first
  (warm/cold, FR12a), then a no-decision resume re-suspends (re-present); the resume-detector gate keys on
  suspendedFor — approval ⇒ re-present, durability ⇒ continue silently. With no gate active, nothing
  suspends for approval (FR19).
```

```mermaid
flowchart TD
    R{resume / finish?}

    R -->|deny/abort decision| D1["suspendForApproval resolve<br/>setState terminalReason='deny'/'abort'"]
    D1 --> D2["createCleanupHooks.onFinish<br/>classifyCleanup → 'cleanup'"]
    D2 --> D3["cleanupRun: sandbox.destroy() + rm(workingDir)"]
    D3 --> D4(["no working dir, no live sandbox (FR23)"])

    R -->|cold resume, no decision| M1["resumeDevelopStoryRun<br/>re-materialize clone from origin (FR12a)"]
    M1 --> M2{"classifyResumeSuspend(state.suspendedFor)"}
    M2 -->|'approval'| M3["re-present: re-suspend with same pendingApproval<br/>(markers intact, NFR8 payload)"]
    M3 --> M4(["status: suspended — request preserved, not skipped"])
    M2 -->|'durability'| M5["continue silently (Epic-11 path unchanged)"]

    R -->|no gate active| Z(["autonomous baseline — never suspends for approval (FR19)"])
```

**Architectural assumptions:** the deny/abort teardown reuses the Epic-11 cleanup hooks wholesale (this
story only proves the effect, adding no cleanup code); the resume re-present is a pure discriminator
(`classifyResumeSuspend`) plus a guard branch in the existing resume-detector gate, with the actual
re-suspend inherited from the 13.2 primitive. No spine rewrite, no new store, no schema reshape.

### File Locations

- **Edit (additive)** `src/mastra/workflows/develop-story/steps/resume-gate-decision.ts` —
  `classifyResumeSuspend` + `isApprovalSuspend` (pure, `@mastra/core`-free). [Source: resume-gate-decision.ts:1-6,114-127]
- **Edit (additive)** `src/mastra/workflows/develop-story/steps/resume-gate-decision.spec.ts` — discriminator
  assertions. [Source: resume-gate-decision.spec.ts]
- **Edit (additive)** `src/mastra/workflows/develop-story/steps/resume-detector-gate-step.ts` — read
  `state.suspendedFor`, branch on `classifyResumeSuspend`, re-present on `'approval'` (markers intact +
  report note), unchanged on `'durability'`/absent. [Source: resume-detector-gate-step.ts:98-205]
- **New** `src/mastra/workflows/develop-story/deny-teardown.harness.ts` — end-to-end deny/abort full-teardown
  proof via `createCleanupHooks` (NOT a spec; imports `@mastra/core`). [Source: approval-gate-step.harness.ts:1-24]
- **New** `src/mastra/workflows/develop-story/resume-represent.harness.ts` — cold re-materialize → re-present
  + durability passthrough proof via `resumeDevelopStoryRun` (NOT a spec). [Source: approval-gate-step.harness.ts:70-160]
- **Untouched:** `src/mastra/index.ts` (no new registration — IV5); `state.ts` (fields pre-typed, Epic 12);
  `cleanup.ts` / `re-materialize.ts` / `resume-run.ts` / `approval-gate-step.ts` (composed, not modified).
- **Directory note:** the pure helper + its spec are strip-types-safe; only the two `*.harness.ts` files
  import `@mastra/core` (skipped by `npm test`). The harnesses cross-import `createCleanupHooks` /
  `resumeDevelopStoryRun` from `../../workspace/develop-story/` (the convention 13.2's harness already uses).
  [Source: approval-gate-step.harness.ts:23,38; project memory — test-runner-strip-types-constraints]

### Testing Requirements

- **Dual testing strategy** — co-located `resume-gate-decision.spec.ts` (extended) runs under `npm test`
  (`node --experimental-strip-types --test`); the two `@mastra/core`-importing harnesses run via `tsx` and
  are excluded from `npm test`. [Source: project memory — test-runner-strip-types-constraints;
  testing-setup-shared]
- **Unit (spec):** `classifyResumeSuspend('approval')==='re-present'`, `('durability')==='continue'`,
  `(undefined)==='continue'`; `isApprovalSuspend` true only with `suspendedFor==='approval'` + a
  `pendingApproval`.
- **Harness (IV1):** deny + abort each → `terminalReason` set, `createCleanupHooks.onFinish` removes the dir
  and calls `sandbox.destroy()` (stub records it).
- **Harness (IV3/IV4):** cold-resume re-clone restores the sentinel then re-presents (suspended, markers
  intact); a durability suspend continues silently.
- **NFR8 (IV5):** an injected fake secret is absent from state/snapshot/re-presented payload/teardown logs.
- **Coverage:** durability-composition wiring (not financial/crypto) — standard coverage; no elevated
  threshold cited in testing-strategy for resume/cleanup surfaces. [Source: testing-strategy — no specific
  guidance found for these surfaces; default coverage applies]

### Manual Testing Steps

> Headless workflow — "manual" verification is running the harnesses + `tsc`, not a GUI walkthrough.

**Prerequisites:**
- Repo checked out on the story branch; deps installed (`npm ci`); `node_modules/.bin/tsx` available.
- (Optional live) `mastra dev` running so a suspended run surfaces in the Studio suspended-run UI. [Source:
  project memory — mastra-dev-storage-paths]

**Verification Steps:**
- **AC1 / IV1:** `node_modules/.bin/tsx src/mastra/workflows/develop-story/deny-teardown.harness.ts` →
  expect the deny (and abort) branches to print PASS: `terminalReason` set, working dir removed, stub
  sandbox `destroy()` recorded.
- **AC2 / IV2:** `npm test` → `resume-gate-decision.spec.ts` confirms the discriminator mapping.
- **AC3 / IV3:** `node_modules/.bin/tsx src/mastra/workflows/develop-story/resume-represent.harness.ts` →
  expect the cold-resume branch to restore the sentinel (FR12a) and re-present (`status: 'suspended'`,
  `suspendedFor='approval'`, `pendingApproval` intact).
- **IV4:** the same harness's durability branch continues silently (printed PASS — no re-present).
- **IV5:** `npx tsc --noEmit` exits 0; the harness asserts the injected fake secret is absent from
  state/snapshot/payload/logs; `git diff --stat src/mastra/index.ts` empty; spine steps unchanged except the
  additive resume-detector branch.
- **(Optional live)** in Studio, deny a suspended approval and confirm the run ends with no leftover working
  dir; cold-resume a different suspended approval and confirm the request re-appears rather than skipping.

**Edge Cases / Key Risks:**
- **Re-present must NOT clear `pendingApproval`** — only a real decision (`suspendForApproval` resume pass)
  clears it. A guard that clears the markers would *drop* the request (the exact corruption AC3 forbids).
- **Teardown must fire on a deny even though `bail()` finishes as `status:'success'`** — assert the cleanup
  *effect* (rm + destroy), not the lifecycle status label.
- **Durability suspends must stay silent** — approval-awareness must not turn an Epic-11 durability resume
  into a spurious approval pause (IV4 regression guard).
- **No working-dir leak on deny** — the highest-value assertion: the dir must be gone from disk after the
  hook, not merely classified for cleanup.

### Rollback Plan

- **What to revert:** the single feat commit. All changes are additive: the `classifyResumeSuspend` /
  `isApprovalSuspend` helpers (+ spec assertions), the resume-detector gate's approval-aware branch, and the
  two new harnesses.
- **Revert steps:** `git revert <commit>` (or drop the PR). No migration, no data mutation, no store/schema
  change — the four approval State fields + the cleanup/resume machinery predate this story (Epic 11/12).
  [Source: epic.13 §Rollback]
- **Impact of rollback:** a denied approval still *sets* `terminalReason` (13.2) and the Epic-11 cleanup
  hooks still tear down on the cleanup disposition — reverting removes only the *end-to-end proof* and the
  resume-detector approval-awareness, so a re-invocation-over-snapshot could silently skip a pending approval
  again (the gap this story closes). The autonomous baseline is unaffected.
- **Rollback complexity:** **Simple** (revert PR) — no irreversible side-effects.

### Technical Constraints

- **`@mastra/core ^1.38.0`** — `bail()` early-finishes as resume-result `status:'success'`; `run.resume({
  resumeData })` re-enters the suspended step; assert the cleanup *effect*, not the status label. [Source:
  story.13.2 implementation report; cleanup.ts:36-40]
- **FR23 / NFR10 teardown** — deny/abort cleans up via `createCleanupHooks` → `cleanupRun` (rm dir +
  `sandbox.destroy()`), best-effort and secret-free. [Source: cleanup.ts:55-72,121-142]
- **FR12a re-materialize** — cold resume re-clones from `origin` BEFORE re-entry (already handled by
  `resumeDevelopStoryRun`); only committed work survives. [Source: resume-run.ts:123-142; re-materialize.ts:94-123]
- **NFR8 no-secret-leak** — the re-presented `pendingApproval` payload is gate-context-only; `cleanupRun`
  logs only error messages; `SensitiveDataFilter` is auto-applied over traces. [Source: cleanup.ts:62-71;
  index.ts:77-88]
- **FR19/FR24 autonomous baseline** — with no gate active nothing sets `suspendedFor='approval'`, so neither
  the teardown-on-deny nor the re-present path is ever reached. [Source: epic.13 §Compatibility Requirements]
- **Strip-types module shape** — the discriminator stays `@mastra/core`-free (type-only state import) so its
  spec loads under strip-types; only the harnesses import `@mastra/core`. [Source: project memory —
  test-runner-strip-types-constraints]

## Change Log

| Date | Version | Description | Author |
|------|---------|-------------|--------|
| 2026-06-11 | 1.0 | Initial draft created by Scrum Master | SM Agent |
| 2026-06-12 | 1.1 | Review passed (9/10) — corrected `suspendedFor` provenance (on-halt is a co-writer; discriminator covers both gates); status → Ready for Development | Review-Story |
| 2026-06-12 | 1.2 | Implemented Tasks 1–5: pure discriminator (`classifyResumeSuspend`/`isApprovalSuspend`), approval-aware resume-detector branch, deny-teardown + resume-represent harnesses, NFR8 guards. 612/612 tests, tsc clean, additive-only diff. Status → Ready for Review | Dev Agent |

## Dev Agent Record

### Agent Model Used

Claude Opus 4.8 (develop-story pipeline, Step 3).

### Implementation Summary

Closed the two durability seams on the 13.2 gate primitive with **additive-only** changes (no spine
rewrite, no new registration, no schema reshape — `src/mastra/index.ts` byte-identical to HEAD):

1. **Pure resume-suspend discriminator** (`resume-gate-decision.ts`, `@mastra/core`-free) —
   `classifyResumeSuspend(suspendedFor)` (`'approval'` → `'re-present'`, everything else → `'continue'`)
   and `isApprovalSuspend(state)` (the precise re-present condition: `suspendedFor==='approval'` AND a
   live `pendingApproval`). Both pure, unit-tested under strip-types.
2. **Approval-aware resume-detector gate** (`resume-detector-gate-step.ts`) — an additive short-circuit
   (step 1b, before the model-backed agent call) that, on an `isApprovalSuspend` snapshot, appends a
   gate-context-only re-present note, leaves `suspendedFor`/`pendingApproval` intact, and recommends
   stage 0 so the owning gate re-suspends. The `'durability'`/absent path is byte-identical to Story
   11.3. Gate-agnostic — covers both the approval gate (13.2) and the on-halt gate (13.4).
3. **Two verification harnesses** (`*.harness.ts`, excluded from `npm test`) proving the effects
   end-to-end via the production `createCleanupHooks` and `resumeDevelopStoryRun` entrypoints.

### Implementation Approach

- **Task 1 (discriminator):** appended the two pure functions after `resolveResumeChoice`, mirroring its
  shape. `isApprovalSuspend` delegates to `classifyResumeSuspend` and adds the `pendingApproval != null`
  tightening. 3 new spec tests (approval/durability/undefined mapping + the both-fields-present
  condition); full `resume-gate-decision.spec.ts` = 14 tests, all green under
  `node --experimental-strip-types`.
- **Task 2 (gate branch):** inserted the approval-aware branch immediately after the preserved-halt
  recognition and **before** the fresh-run short-circuit and the agent call, so an approval suspend is
  never mis-classified as fresh and never reaches the model. Expanded the import to add the two
  discriminators and added a docstring point "2b".
- **Task 3 (deny-teardown.harness.ts):** a throwaway 1-step workflow delegating to `suspendForApproval`;
  deny and abort each suspend → resume → assert the 13.2 contract (`terminalReason`, `approvalLog`),
  then drive the **production** `createCleanupHooks().onFinish({ status, state, requestContext })` with a
  stub sandbox bound on a real `RequestContext` and assert the working dir is **gone from disk** and
  `destroy()` fired. Asserts the cleanup *effect*, not the `bail()` early-finish status label.
- **Task 4 (resume-represent.harness.ts):** (a) **cold re-present** — seeded a bare `file://` origin
  whose story branch carries a committed sentinel, suspended on the approval gate, **deleted** the
  working dir to force the cold path, and resumed with no decision via `resumeDevelopStoryRun`; asserted
  the cold re-clone restored the sentinel (FR12a) and the run re-suspended with `pendingApproval`
  intact. (b) **durability passthrough** — a durability suspend resumes and continues silently. (c)
  **gate guard (IV2)** — invoked the real `resumeDetectorGateStep.execute` directly on an approval
  snapshot (and an on-halt-labelled one) asserting `recommendedStage: 0`, markers intact, and that the
  agent is never reached.
- **Task 5 (NFR8 / baseline):** threaded a fake resolved git token (`CRED_*_GIT_TOKEN`) through the cold
  re-clone and a fake credential through the teardown hook; asserted absence from serialized state, the
  suspend snapshot, the re-presented `pendingApproval` payload, the report note, and the (forced)
  teardown warning logs. `tsc --noEmit` clean; `npm test` 612/612; diff additive-only.

### Key Decisions

- **`bail()` finishes as `status:'success'`** in `@mastra/core` 1.38.0, so the teardown harness asserts
  the cleanup *effect* (rm + `destroy()`), never the lifecycle status label — robust to the early-finish
  shape (carried forward from the 13.2 implementation report).
- **`file://` origin makes the resolved credential a URL no-op**, so the cold-resume harness exercises
  the *real* `resolveGitAuth` → `cloneRepo` path (NFR8-relevant) without a network remote or real
  secret. The fake token is set via the documented `CRED_<UPPER_SNAKE(ref)>_GIT_TOKEN` env contract.
- **Gate guard placed before the fresh-run check**, since an approval suspend can occur late (PR open,
  status advanced) and must never be short-circuited as "fresh" without re-presenting.
- **`on-halt` is a valid `pendingApproval.gate` enum value** (alongside `pre-finalise`) — used for the
  gate-agnostic on-halt re-present coverage.

### Testing Results

- `node --experimental-strip-types --test "src/**/*.spec.ts"` → **612 tests, 0 fail** (incl. 14 in
  `resume-gate-decision.spec.ts`).
- `tsx src/mastra/workflows/develop-story/deny-teardown.harness.ts` → **PASS** (deny + abort teardown +
  NFR8).
- `tsx src/mastra/workflows/develop-story/resume-represent.harness.ts` → **PASS** (cold re-present +
  durability passthrough + gate guard + NFR8).
- `tsc --noEmit` → **clean (exit 0)**.
- IV5: `src/mastra/index.ts` byte-identical to HEAD; only additive changes to two `steps/` files + two
  new harnesses.

### Completion Notes

All 5 tasks and IV1–IV5 satisfied. Changes are additive and revert-by-PR per the Rollback Plan. The
harnesses are `*.harness.ts` (run via `tsx`, excluded from `npm test`) — see Manual Testing Steps.

### File List

**Modified (additive):**
- `src/mastra/workflows/develop-story/steps/resume-gate-decision.ts` — `classifyResumeSuspend` + `isApprovalSuspend`
- `src/mastra/workflows/develop-story/steps/resume-gate-decision.spec.ts` — discriminator tests (+3)
- `src/mastra/workflows/develop-story/steps/resume-detector-gate-step.ts` — approval-aware re-present branch + import + docstring

**New:**
- `src/mastra/workflows/develop-story/deny-teardown.harness.ts` — end-to-end deny/abort FR23 teardown proof
- `src/mastra/workflows/develop-story/resume-represent.harness.ts` — cold re-present + durability passthrough + gate guard

**Completion Date:** 2026-06-12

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

- **Full Report**: [story.13.6.qa.1.deny-teardown-and-resume-awareness.md](./story.13.6.qa.1.deny-teardown-and-resume-awareness.md)
- **Gate File**: [story.13.6.gate.1.deny-teardown-and-resume-awareness.yml](./story.13.6.gate.1.deny-teardown-and-resume-awareness.yml)

### Test Coverage Summary

- **Acceptance Criteria Tested**: 3/3 (full) · IV1–IV5 all covered
- **Tests Executed**: 612 unit (612 pass) + 2 end-to-end harnesses (pass)
- **Critical Issues**: 0
- **NFR Status**: Security: PASS, Performance: PASS, Reliability: PASS, Maintainability: PASS

### Key Findings

No critical issues identified. Additive-only change; `src/mastra/index.ts` byte-identical to HEAD; `tsc --noEmit` clean.

## QA Report

[story.13.6.qa.1.deny-teardown-and-resume-awareness.md](./story.13.6.qa.1.deny-teardown-and-resume-awareness.md)

## Bug Reports

### Open Bugs

[No open bugs]

### In QA Verification

[No bugs in verification]

### Closed Bugs

[No closed bugs]
