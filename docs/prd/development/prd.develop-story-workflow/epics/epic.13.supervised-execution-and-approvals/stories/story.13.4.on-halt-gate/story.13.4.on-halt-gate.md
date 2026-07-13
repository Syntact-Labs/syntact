---
epic: epic.13.supervised-execution-and-approvals
epic_number: 13
story_number: 4
title: "on-halt gate (HALT/escalation → suspend-for-decision)"
status: "accepted"
priority: "Medium"
prd_source: "docs/prd/development/prd.develop-story-workflow/prd.develop-story-workflow.md (relative Story 7.4, FR26)"
story_type: "supervised-execution gate / loop-HALT wiring"
risk_level: "medium"
estimated_effort_hours: 8
created: 2026-06-11
updated: 2026-06-12
completed_date: 2026-06-12
pr_number: 145
dependencies: ["13.1", "13.2"]
github_issue: 139
---

# Story 13.4: `on-halt` gate (HALT/escalation → suspend-for-decision) (FR26)

| Field | Value |
|-------|-------|
| GitHub Issue | [#139](https://github.com/Gamaroff/syntact/issues/139) |
| Parent Epic | [#49](https://github.com/Gamaroff/syntact/issues/49) |

> **The cross-cutting gate — a thin application of the Story 13.2 primitive at the loop-HALT sites.**
> This story turns a terminal HALT/escalation (the bounded develop-loop cap, the develop three-strikes
> blocker, the QA-loop cap, and the QA escalation halts) into an **awaited** `continue` / `abort` /
> `override` decision instead of a passive end-of-run, so an operator can rescue a stuck run in place.
> It adds **no** new suspend/resume machinery — it delegates to a small `suspendOnHalt` helper built on
> `suspendForApproval` (Story 13.2) and gates on `gatesForStage(stage, state.approvalGates)` (Story 13.1;
> `on-halt` is the registry's **cross-cutting** gate, `stage: '*'`). With `on-halt` **absent** from
> `approvalGates` (the default), every HALT site keeps its **exact** current behaviour —
> `setState(terminalReason: 'halt')` + preserve the snapshot (decision D2) — so the autonomous baseline
> (FR19) and the NFR1 loop bounds are preserved bit-for-bit. [Source: epic.13 §Story 13.4; prd FR26]

## Status

accepted

**Review**: ✅ All review recommendations from `story.13.4.review.1.on-halt-gate.md` implemented 2026-06-12

## Definition of Done - PASSED ✅

**Status:** ACCEPTED

### QA Report Summary

**QA Report**: `story.13.4.qa.1.on-halt-gate.md`
**Gate File**: `story.13.4.gate.1.on-halt-gate.yml`
**Gate Status**: ✅ PASS · **Quality Score**: 95/100

All Definition of Done criteria have been verified:

✅ **Acceptance Criteria:** 4/4 met (+ IV1–IV4) — verified by spec, harness, and wiring
✅ **Unit Tests:** `on-halt-decision.spec.ts` (4 tests); `npm test` 599/599; `on-halt-gate-step.harness.ts` (continue/abort/gate-unset)
✅ **PR Review:** PR #145 → epic branch, `Closes #139`
✅ **Documentation:** Story doc, Dev Agent Record, File List, Change Log, QA artifacts complete
✅ **Security Review:** PASS — NFR8 no-secret payload guard unit-tested; no secret literals
✅ **Performance:** PASS — gate-inactive path adds one `gatesForStage` check; no new registration
✅ **Reliability:** PASS — suspend/resume/teardown + gate-unset exercised against real Mastra+LibSQLStore
✅ **Maintainability:** PASS — mirrors 13.2/13.3 patterns; `tsc --noEmit` clean
⚠️ **Compliance:** N/A — headless control-flow change, no regulated surface

**Detailed Verification Log:** See [story.13.4.dod.1.on-halt-gate.md](./story.13.4.dod.1.on-halt-gate.md).

**Story marked as ACCEPTED on:** 2026-06-12

## Story

**As a** framework operator,
**I want** a terminal HALT to actively await my `continue` / `abort` / `override` decision instead of just ending the run,
**so that** I can rescue a stuck run in place — while an unsupervised run still halts safely at its bound.

## Acceptance Criteria

**Given** `on-halt` in `approvalGates`,
**When** a terminal HALT/escalation condition fires — the develop-loop cap (FR6), the develop three-strikes blocker (FR7), the QA-loop cap and QA-loop halts (FR9), or the alignment-mismatch / high-risk gates (FR19),

> **FR19 scope note:** no distinct alignment-mismatch / high-risk HALT site exists in HEAD — the only FR19
> reference in step code is the develop-agent's non-halting Draft-readiness *proceed* gate
> (`develop-agent.ts:48`). FR19 is therefore **out of scope** for this story (no wiring, no IV); the
> `suspendOnHalt` helper is ready to apply if such a HALT site is later added. See §Scope decision and
> Task 4. FR19 is retained in the enumeration above for parity with the epic AC.

1. **Then** the condition `suspend()`s for a `continue` / `abort` / `override` decision and actively
   awaits it instead of terminating.
2. **And** the escalation artifact is **still written** and travels as the suspend payload's context.
3. **And** with the gate **unset** (default), the condition ends the active run but per decision D2 still
   preserves the workflow snapshot + escalation artifact (FR23) so the run is resumable-from-halt-step on
   the next invocation.
4. **And** the loop bounds of NFR1 remain intact either way.

**Integration Verification:**

- **IV1**: a never-passing-QA fixture (forces the QA-loop cap at cycle 5) with `on-halt` active **suspends**
  at the cap (`status: 'suspended'`, `state.suspendedFor='approval'`, `pendingApproval.gate='on-halt'`)
  instead of terminating; a `continue`/`override` resume advances the run past the halt and an `abort`
  resume tears down (`terminalReason='abort'`).
- **IV2**: a gate-**unset** fixture still terminates at the bound — the QA-loop cap sets
  `terminalReason='halt'` + `qaHalted=true`, exits the loop, and leaves a preserved halt snapshot
  (resumable-from-halt-step); the escalation report entry is present either way.
- **IV3**: NFR1 loop bounds intact in both cases — neither `continue` nor `override` re-runs the bounded
  loop body (the cap is never exceeded); existing workflows (`weatherAgent` etc.) unaffected.
- **IV4**: `tsc --noEmit` clean.

## Tasks / Subtasks

> Detailed implementation guide: [story.13.4.plan.on-halt-gate.md](story.13.4.plan.on-halt-gate.md)

- [x] **Task 1: Add the pure on-halt decision/escalation helpers** (AC: 1, 2)
  - [x] Create `src/mastra/workflows/develop-story/on-halt-decision.ts` — a strip-types-safe module
        (imports `zod` + the `./approval-decision` pure helpers only; **no** `@mastra/core`) so it is
        unit-testable under `node --experimental-strip-types`. Named exports only, no default. [Source:
        project memory — test-runner-strip-types-constraints; approval-decision.ts:1 zod-only pattern]
  - [x] Export `onHaltResumeSchema = z.object({ decision: z.enum(['continue','override','abort']), note:
        z.string().optional() })` — the on-halt decision vocabulary (a closed subset of the shared
        `approvalDecisionEnum`). `continue`/`override` are proceed decisions (`isProceed === true`);
        `abort` is the teardown decision. [Source: approval-decision.ts approvalDecisionEnum,
        isProceed; epic.13 §Story 13.4 AC1]
  - [x] Export `buildHaltPayload({ site, escalation, stage }): Record<string, unknown>` — assembles the
        suspend payload from the **escalation context** (the same reason string the site writes to the
        implementation report): `{ gate: 'on-halt', site, stage, escalation }`. NFR8: escalation context
        only — **never** a resolved secret/token. [Source: epic.13 §Story 13.4 AC2; NFR8;
        qa-loop-body-step.ts:203 appendToReport escalation strings]
- [x] **Task 2: Co-located spec for the on-halt helpers** (AC: 1, 2)
  - [x] Create `src/mastra/workflows/develop-story/on-halt-decision.spec.ts` (`node:test` +
        `node:assert/strict`, strip-types-safe — import `./on-halt-decision.ts` WITH the `.ts` extension).
        [Source: approval-decision.spec.ts:1-2]
  - [x] Assert `onHaltResumeSchema` accepts `{ decision:'continue' }` / `{ decision:'abort', note:'x' }`
        and **rejects** `{ decision:'deny' }` (not an on-halt decision) and `{}` (no decision) (AC1).
  - [x] Assert `buildHaltPayload` returns `gate:'on-halt'` with the `site`/`stage`/`escalation` echoed and
        **no** secret-shaped key (`token`/`credential`/`secret`/`password`) — structural NFR8 guard (AC2).
- [x] **Task 3: Add the `suspendOnHalt` orchestration helper** (AC: 1, 2, 3, 4)
  - [x] Create `src/mastra/workflows/develop-story/on-halt-gate-step.ts` — the thin wrapper a terminal-HALT
        site delegates to. Imports `@mastra/core` types + the pure `approval-decision` / `on-halt-decision`
        helpers + `gatesForStage` (registry). No co-located spec (imports `@mastra/core`) — covered by
        `tsc --noEmit` + the harness. [Source: approval-gate-step.ts:1-16; resume-detector-gate-step.ts pattern]
  - [x] Export `suspendOnHalt(ctx, opts)` — a guarded two-phase helper:
        **Inactive (no-op):** if `!gatesForStage(opts.stage, ctx.state.approvalGates).includes('on-halt')`,
        return `{ kind: 'halt' }` immediately — the caller then runs its **existing**
        `setState(terminalReason:'halt', xHalted:true) + return haltedOutput` path **unchanged** (the D2
        preserve baseline, AC3). No suspend, no extra latency (FR24/FR19).
        **First pass (active, suspend):** `setState({ ...state, suspendedFor:'approval', pendingApproval:
        buildPendingApproval('on-halt', buildHaltPayload(...), now) })`, then `return suspend(payload,
        { resumeLabel })` and propagate the engine suspend sentinel (AC1).
        **Resume pass (active, resolve):** parse via `onHaltResumeSchema`, append the decision to
        `approvalLog`, clear the pending markers; on `abort` set `terminalReason='abort'` and return
        `{ kind:'teardown' }`; on `continue`/`override` return `{ kind:'proceed', decision }`. Delegates the
        suspend/append/teardown mechanics to the **same** Story-13.2 reducers
        (`buildPendingApproval`/`appendApprovalLog`/`resolveApprovalOutcome` pattern). [Source:
        approval-gate-step.ts:50-85; approval-decision.ts resolveApprovalOutcome]
  - [x] Keep the helper output-shape-agnostic: it never builds the loop body's `haltedOutput` or its
        proceed continuation — the caller owns those. The helper owns the gate check, the suspend, the State
        mutations, the `resumeData` validation, and the `approvalLog` append. [Source: approval-gate-step.ts:9-16]
- [x] **Task 4: Wire `suspendOnHalt` into the develop-loop + QA-loop HALT sites** (AC: 1, 2, 3, 4)
  - [x] **develop-loop-body-step.ts** — at the **cap** HALT (FR6, lines ~144-169) and the consolidated
        **three-strikes / stall** HALT (FR7, the Step-8 persist at lines ~348-359), replace the bare
        `setState(terminalReason:'halt', developHalted:true) + return haltedOutput` with: write the
        escalation report entry (unchanged), then `const r = await suspendOnHalt(ctx, { stage:
        'develop-loop-body', site, escalation })`; `if (r.kind==='halt')` run the **existing** halt path; on
        the first pass `return r.suspend`; on `teardown` `return bail(haltedOutput)`; on `proceed` return a
        **non-halted, loop-exiting** output (`developHalted:true`, **no** `terminalReason:'halt'`) so the run
        advances past the halt WITHOUT re-running the bounded body (NFR1 — AC4). Add `suspend`,
        `resumeData`, `bail` to the execute context destructure + `suspendSchema`/`resumeSchema =
        onHaltResumeSchema` to the step config. [Source: develop-loop-body-step.ts:114,144-169,348-359;
        develop-loop-check.ts shouldExitDevelopLoop]
  - [x] **qa-loop-body-step.ts** — at every terminal-**escalation** HALT (cap FR9 lines ~202-214;
        truncated; empty-diff-unfixable; qa-fix-blocker; PR-diverged — NOT the `isQaGateExit` **success**
        exit) apply the same `suspendOnHalt(ctx, { stage:'qa-loop-body', site, escalation })` pattern: write
        the escalation report entry (unchanged), then halt-vs-suspend-vs-proceed-vs-teardown per the helper.
        On `proceed`, return a loop-exiting output (`qaHalted:true`, no `terminalReason:'halt'`) so the run
        advances to finalise without re-running the bounded loop (AC4). Add `suspend`/`resumeData`/`bail` +
        `suspendSchema`/`resumeSchema`. [Source: qa-loop-body-step.ts:202-214,279-301,313-322,344-352;
        qa-loop-check.ts shouldExitQaLoop/isQaGateExit]
  - [x] **Do NOT touch the success exits** — `isQaGateExit` (PASS/WAIVED) and the develop
        `ready-for-review`/`accepted` exit are not HALTs; the gate must not suspend on a clean terminal.
        [Source: qa-loop-check.ts isQaGateExit; develop-loop-check.ts]
  - [x] **FR19 alignment-mismatch / high-risk:** **no distinct HALT site exists in HEAD** — the only FR19
        reference in step code is the develop-agent's non-halting Draft-readiness *proceed* gate
        (`develop-agent.ts:48`), which never halts. Document this; the `suspendOnHalt` helper is ready to
        apply if such a HALT site is later added. Do **not** invent one. [Source: develop-agent.ts:48;
        anti-hallucination protocol]
- [x] **Task 5: HALT suspend/resume harness (QA-cap fixture + gate-unset baseline)** (AC: 1, 2, 3, 4; IV1-IV3)
  - [x] Create `src/mastra/workflows/develop-story/on-halt-gate-step.harness.ts` — a `*.harness.ts` (run via
        `node_modules/.bin/tsx`, skipped by `npm test`). Mirror `approval-gate-step.harness.ts`: a THROWAWAY
        `.dountil` workflow whose body replicates the qa-loop cap-HALT branch (delegating to `suspendOnHalt`)
        over the real `developStoryStateSchema`, a real `Mastra` + `LibSQLStore`, resume via the production
        `resumeDevelopStoryRun`. [Source: approval-gate-step.harness.ts:1-274]
  - [x] **on-halt ACTIVE / continue (IV1):** seed `approvalGates:['on-halt']` + a state that forces the cap;
        `start` → assert `status==='suspended'`, `suspendedFor='approval'`, `pendingApproval.gate==='on-halt'`,
        and the payload carries the `escalation` string; resume `{ decision:'continue' }` → run advances past
        the halt (loop exits non-halted-terminalReason; reaches the continuation stub), `approvalLog` has one
        `continue` entry, pending markers cleared.
  - [x] **on-halt ACTIVE / abort (IV1):** resume `{ decision:'abort' }` → `bail`, `terminalReason==='abort'`,
        `approvalLog` `abort` entry, `classifyCleanup({status:'bailed', terminalReason:'abort'})==='cleanup'`
        (pure call). [Source: cleanup.ts:37]
  - [x] **gate-UNSET baseline (IV2/IV3):** seed `approvalGates:[]` → the cap HALT does **NOT** suspend
        (`status` terminal, never `'suspended'`), `terminalReason==='halt'`, `qaHalted===true`, the loop
        exited at the bound, and `approvalLog` is empty — proving the no-op guard preserves D2 + NFR1.
- [x] **Task 6: Verify the autonomous baseline + typecheck** (AC: 3, 4; IV2, IV3, IV4)
  - [x] `npm test` — `on-halt-decision.spec.ts` passes; existing specs unaffected.
  - [x] `node_modules/.bin/tsx src/mastra/workflows/develop-story/on-halt-gate-step.harness.ts` — PASS
        banner for continue / abort / gate-unset.
  - [x] `npx tsc --noEmit` — exit 0 (IV4).
  - [x] Confirm `git diff src/mastra/index.ts` empty (no new registration) and that, with the gate unset,
        each touched loop body is behaviour-identical to HEAD (the `suspendOnHalt` `kind:'halt'` short-circuit
        routes straight to the unchanged halt path — IV2/IV3).

## Dev Notes

### Previous Story Insights

This story applies the **Story 13.2** primitive (`suspendForApproval` + the pure `approval-decision`
reducers) and the **Story 13.1** registry (`gatesForStage`, `on-halt` = the cross-cutting `stage:'*'`
entry) to the loop-HALT control flow. Carry-forward facts verified against HEAD:

- **`on-halt` is the registry's cross-cutting gate.** `GATE_REGISTRY['on-halt'] = { stage:'*',
  crossCutting:true }`, so `gatesForStage(anyStage, gates)` returns `on-halt` whenever it is active —
  exactly the "owns no single stage / fires at any matching site" semantics this story needs. [Source:
  approval-gates.ts:50-54,72-82]
- **The 13.2 reducers are reused wholesale.** `buildPendingApproval`, `appendApprovalLog`,
  `resolveApprovalOutcome`, `isProceed`, `decisionToTerminalReason` already encode the suspend/append/
  teardown mechanics; this story adds only the on-halt decision **subset** (`continue`/`override`/`abort`)
  and the escalation payload builder. `isProceed` already returns true for `continue`/`override` and false
  for `abort`; `decisionToTerminalReason('abort')==='abort'`. [Source: approval-decision.ts;
  story.13.2 §API Specifications]
- **The HALT mechanism today (the unset baseline this story must preserve):** each loop body sets
  `terminalReason:'halt'` + its `developHalted`/`qaHalted` flag via `setState`, the pure `.dountil` exit
  predicate (`shouldExitDevelopLoop`/`shouldExitQaLoop`) reads the flag and exits the loop, and the
  lifecycle `classifyCleanup` maps `terminalReason:'halt'` → **preserve** (D2) so the snapshot survives
  for resume-from-halt-step. No downstream step consumes the halt flag — termination is realised by the
  preserved snapshot + the resume-detector's preserved-halt recognition, not a mid-spine stop. [Source:
  develop-loop-body-step.ts:154-168,348-359; qa-loop-body-step.ts:202-214; cleanup.ts:31-41;
  resume-detector-gate-step.ts:181, state.ts:203-208]
- **The 13.3 `pre-finalise` gate is the sibling single-stage application of the same primitive.** This
  story differs only in being cross-cutting (multiple HALT sites) and using the `continue`/`override`/
  `abort` decision subset rather than approve/deny. [Source: epic.13 §Story 13.3; story.13.3 (Draft)]
- **`bail()` early-finish quirk (from 13.2):** in `@mastra/core 1.38.0` `bail()` early-finishes with
  resume-result `status:'success'` (NOT `'bailed'`); prove teardown via `terminalReason` + the absence of
  the proceed continuation, and assert the `'bailed'` `classifyCleanup` disposition as a pure call.
  [Source: story.13.2 §Key implementation decisions; approval-gate-step.harness.ts:205-222]

### Data Models

This story adds **no new database entities and no migration** — it reads/writes only pre-typed State
fields (CR2/NFR6):

- **Reads** `state.approvalGates` (the gate-activation check). [Source: state.ts:239-242]
- **Writes (via the helper / 13.2 reducers)** `suspendedFor='approval'`, `pendingApproval`, `approvalLog`,
  and — on abort — `terminalReason='abort'`. On the unset path the loop body still writes the existing
  `terminalReason='halt'` + `developHalted`/`qaHalted`. No field is reshaped. [Source: approval-gate-step.ts:60-83;
  state.ts:42-48,110,134,243-265]
- **Escalation artifact** is **report-only** today — written via `appendToReport` /
  `appendStageTransition` to the implementation report (there is **no** dedicated escalation State field).
  AC2's "the escalation artifact travels as the suspend payload's context" is satisfied by carrying the
  same escalation **reason string** in the suspend payload's `escalation` field. [Source:
  qa-loop-body-step.ts:203,282; develop-loop-body-step.ts:146-152; grep: no `escalationArtifact` state field]
- `terminalReason` discrimination drives cleanup: `'abort'` → `cleanup` (teardown); `'halt'` → `preserve`
  (D2). The on-halt gate uses **abort** for teardown and leaves the unset path on **halt**. [Source:
  cleanup.ts:20,31-41]

### API Specifications

No HTTP/REST surface (headless Mastra workflow). The "contract" is the new helper API + the verified
`@mastra/core 1.38.0` operators (unchanged from 13.2):

```ts
// src/mastra/workflows/develop-story/on-halt-decision.ts (NEW — pure, zod-only)
export const onHaltResumeSchema = z.object({
  decision: z.enum(['continue','override','abort']),
  note: z.string().optional(),
});
export type OnHaltResume = z.infer<typeof onHaltResumeSchema>;
export function buildHaltPayload(args: { site: string; escalation: string; stage: string }): Record<string, unknown>;

// src/mastra/workflows/develop-story/on-halt-gate-step.ts (NEW — imports @mastra/core types + gatesForStage)
export type OnHaltOutcome =
  | { kind: 'halt' }                                   // gate inactive → caller runs its existing D2 halt path
  | { kind: 'suspend'; suspend: unknown }              // first pass → caller returns the suspend sentinel
  | { kind: 'proceed'; decision: 'continue' | 'override' }
  | { kind: 'teardown'; decision: 'abort' };
export async function suspendOnHalt(ctx, opts: { stage: string; site: string; escalation: string; resumeLabel?: string; now?: () => string }): Promise<OnHaltOutcome>;
```

The operators relied on (do not re-verify — confirmed in 13.2): `suspend(payload, { resumeLabel })`,
`bail(result)`, `setState(state)`, `resumeData`, step `suspendSchema`/`resumeSchema`, and `run.resume(...)`
via `resumeDevelopStoryRun`. [Source: story.13.2 §API Specifications; node_modules/@mastra/core/dist/workflows/step.d.ts:12-14,33-34]

### Design decision — `continue` / `override` / `abort` semantics

The 13.2 vocabulary is fixed; this story pins what each on-halt decision **does** at a terminal HALT
(NFR1-respecting — no decision re-runs a bounded loop body):

- **`continue`** — *proceed past the halt*: the loop body returns a loop-**exiting** output (its
  `developHalted`/`qaHalted` flag set so `.dountil` exits) **without** `terminalReason:'halt'`, so the run
  advances down the spine (the operator has resolved the blocker out-of-band and wants the pipeline to
  carry on). The cap/strike is **not** retried — NFR1 intact (AC4).
- **`override`** — same forward-proceed, audit-distinguished as a *forced* override of the halt/gate
  verdict (e.g. accept a high-risk terminal and move on). Both `continue` and `override` are
  `isProceed`-true. [Source: approval-decision.ts isProceed]
- **`abort`** — *teardown*: `terminalReason='abort'` + `bail(haltedOutput)` → `classifyCleanup` removes the
  working dir + sandbox (FR23). [Source: cleanup.ts:37]

**Why not "continue = retry the loop":** re-running the bounded body would breach the NFR1 cap (develop ≤5,
QA ≤5) the AC explicitly preserves. Re-trying a halted stage is the **resume-detector's** job on the next
invocation (resume-from-halt-step), not an in-run on-halt decision. The on-halt gate changes
*active-suspend vs passive-halt*, never the loop bounds. [Source: epic.13 §Compatibility Requirements
"Loop bounds preserved"; epic.13 §Story 13.4 AC4]

### Scope decision — which HALT sites this story wires

In scope (the concrete FR6/FR7/FR9 sites in HEAD), all via the single `suspendOnHalt` helper:

- **develop-loop-body-step.ts** — the cap HALT (FR6) and the consolidated three-strikes / stall HALT (FR7).
- **qa-loop-body-step.ts** — the cap HALT (FR9) plus the escalation halts: truncated-findings,
  empty-diff-unfixable, qa-fix-blocker, PR-diverged.

Explicitly **out of scope** (not the loop/escalation sites the AC enumerates; left on their existing
single-stage halt path): the Phase-0/single-stage halts in `resolve-story-step`, `review-story-step`,
`develop-step`, `finalise-step`, and the `resume-detector-gate-step` preserved-halt recognition. **FR19
alignment-mismatch / high-risk:** no distinct HALT site exists in HEAD (anti-hallucination — see Task 4);
the helper is ready to apply if one is later added. [Source: grep `terminalReason: 'halt'` sites;
develop-agent.ts:48]

### Flow

```yaml
title: Story 13.4 — on-halt gate (HALT/escalation → suspend-for-decision)
type: stateDiagram-v2
assumptions: >
  At a terminal HALT site the loop body writes its escalation report entry, then delegates to
  suspendOnHalt. If on-halt is inactive the helper returns kind:'halt' and the body runs its existing
  D2 halt path (terminalReason='halt' + xHalted, preserve snapshot, exit loop). If active it suspends
  (suspendedFor='approval', pendingApproval carries the escalation) and awaits a decision: continue/
  override proceed the run past the halt without re-running the bounded body (NFR1 intact); abort sets
  terminalReason='abort' and bails into FR23 teardown. Decisions append to approvalLog.
```

```mermaid
stateDiagram-v2
    [*] --> HaltCondition: cap / three-strikes / QA escalation fires
    HaltCondition --> WriteEscalation: append escalation report entry (always)
    WriteEscalation --> GateCheck: suspendOnHalt — gatesForStage(stage, approvalGates) ∋ on-halt?
    GateCheck --> PassiveHalt: inactive (default)
    GateCheck --> Suspended: active
    PassiveHalt --> [*]: terminalReason='halt' + xHalted → exit loop, PRESERVE snapshot (D2), resumable-from-halt
    Suspended --> Resolve: run.resume({ decision })
    Resolve --> Proceed: continue / override
    Resolve --> Teardown: abort
    Proceed --> [*]: loop-exit output (no terminalReason='halt') → run advances past halt (NFR1 intact)
    Teardown --> [*]: terminalReason='abort' + bail → FR23 cleanup (working dir + sandbox)
```

**Architectural assumptions:** the gate is a thin pre-terminal branch at each HALT site; it owns only the
activation check, the escalation payload, and the suspend/append/teardown mechanics (delegated to the 13.2
reducers). The caller owns its `haltedOutput` and proceed-continuation shapes. The unset path is the
unchanged D2 preserve baseline; only `active-suspend vs passive-halt` differs — never the NFR1 bounds.

### File Locations

> **Directory note:** the production modules co-locate with `state.ts` under
> `src/mastra/workflows/develop-story/` (the loop bodies under `steps/`); only the harness cross-imports
> `resumeDevelopStoryRun` (and `classifyCleanup`, if asserted) from `../../workspace/develop-story/` — the
> convention `approval-gate-step.harness.ts` uses. [Source: approval-gate-step.harness.ts:37-38]

- **New:** `src/mastra/workflows/develop-story/on-halt-decision.ts` — pure (zod-only) on-halt resume schema
  + escalation payload builder. Named exports, no default. [Source: coding-standards.md §Naming;
  approval-decision.ts:1 zod-only pattern]
- **New:** `src/mastra/workflows/develop-story/on-halt-decision.spec.ts` — co-located `node:test` spec
  (imports `./on-halt-decision.ts` WITH `.ts` extension). [Source: approval-decision.spec.ts:1-2]
- **New:** `src/mastra/workflows/develop-story/on-halt-gate-step.ts` — the `suspendOnHalt` wrapper (imports
  `@mastra/core` types + the pure helpers + `gatesForStage`). No spec. [Source: approval-gate-step.ts:1-18]
- **New:** `src/mastra/workflows/develop-story/on-halt-gate-step.harness.ts` — continue/abort/gate-unset
  round-trip harness (run via `tsx`, skipped by `npm test`). Mirrors `approval-gate-step.harness.ts`.
- **Modified:** `src/mastra/workflows/develop-story/steps/develop-loop-body-step.ts` — wire `suspendOnHalt`
  at the cap + three-strikes/stall HALT sites; add `suspend`/`resumeData`/`bail` +
  `suspendSchema`/`resumeSchema`. [Source: develop-loop-body-step.ts:114,144-169,348-359]
- **Modified:** `src/mastra/workflows/develop-story/steps/qa-loop-body-step.ts` — wire `suspendOnHalt` at
  the cap + escalation HALT sites; add `suspend`/`resumeData`/`bail` + `suspendSchema`/`resumeSchema`.
  [Source: qa-loop-body-step.ts:202-214,279-301,313-322,344-352]
- **Untouched:** `src/mastra/index.ts` (no new registration — IV3); the `develop-story-workflow.ts` spine
  (no new step — the gate lives inside the existing loop bodies); the pure `.dountil` exit predicates
  (`develop-loop-check.ts`/`qa-loop-check.ts` stay side-effect-free).

> **Naming note:** `on-halt-decision.ts` / `on-halt-gate-step.ts` sit alongside the 13.2
> `approval-decision.ts` / `approval-gate-step.ts` and the 13.3 `pre-finalise-payload.ts` without
> colliding — registry (13.1) = *which* gates; primitive (13.2) = *how* a gate suspends; per-gate modules
> (13.3/13.4) = *what each gate's payload + decision subset are*.

### Testing Requirements

- Tests are **co-located** `*.spec.ts` run via `node --experimental-strip-types --test "src/**/*.spec.ts"`
  (`npm test`). The pure `on-halt-decision.ts` gets a real spec (zod + pure-helper import load under
  strip-types). [Source: package.json `test` script; project memory — test-runner-strip-types-constraints]
- `on-halt-gate-step.ts` and the two loop bodies import `@mastra/core` → **no** `.spec.ts`; covered by
  `tsc --noEmit` + the `*.harness.ts`. [Source: develop-story-workflow.spec.ts:1-8]
- The HALT suspend/resume round-trip MUST be a `*.harness.ts` (real `Mastra` + `LibSQLStore` + a registered
  throwaway `.dountil` workflow) — the loop body's cap-HALT branch is exercised against the production
  `resumeDevelopStoryRun`. No real `qaStoryAgent`/`qaFixAgent` call (use a stub loop body that forces the
  cap). [Source: approval-gate-step.harness.ts:70-123,160-251]
- Use `node:test` + `node:assert/strict`. Required assertions are enumerated in Tasks 2 (spec) and 5
  (harness).

### Manual Testing Steps

**Prerequisites:**

- Repo checked out on the story branch; deps installed (`npm ci`).
- **Headless** workflow (no app screens). "Manual testing" = the spec + harness + typecheck, plus an
  optional Mastra Studio suspended-run smoke check (full transport UX is Story 13.5).

**Verification Steps:**

- **AC1 / IV1 (suspend instead of terminate):** run the harness — the on-halt-active QA-cap scenario
  asserts `start` yields `status==='suspended'`, `suspendedFor='approval'`, `pendingApproval.gate==='on-halt'`,
  and a payload carrying the `escalation` string. `on-halt-decision.spec.ts` asserts the resume-schema +
  payload shape + NFR8 no-secret guard.
- **AC1 / IV1 (decisions):** continue/override resume → run advances past the halt + `approvalLog[continue]`;
  abort resume → `bail`, `terminalReason='abort'`, `classifyCleanup(bailed,abort)='cleanup'`.
- **AC3 / IV2 (gate-unset baseline):** harness gate-unset scenario → never `'suspended'`,
  `terminalReason='halt'`, `qaHalted===true`, loop exited at the bound, `approvalLog` empty.
- **AC4 / IV3 (NFR1 intact):** assert the cap counter is **not** exceeded on any path (no extra loop-body
  re-entry on continue/override); `git diff src/mastra/index.ts` empty.
- **IV4:** `npx tsc --noEmit` → exit 0.

**Edge Cases / Key Risks:**

- **Never suspend on a SUCCESS exit.** `isQaGateExit` (PASS/WAIVED) and the develop `ready-for-review`
  exit are not HALTs — the gate must only fire at the escalation/cap terminals. Confirm a clean PASS
  fixture does not suspend.
- **No-op guard must be exact (FR19/FR24).** With `on-halt` absent, every touched loop body must take its
  **existing** halt path byte-for-byte (`suspendOnHalt` returns `kind:'halt'` and the caller runs the
  unchanged `setState(terminalReason:'halt')+return`). No added latency, no branching.
- **NFR1 bounds (AC4).** `continue`/`override` must EXIT the loop and proceed — never re-enter the bounded
  body (which would breach the cap). Verify the proceed output sets the loop-exit flag but **omits**
  `terminalReason:'halt'`.
- **terminalReason must be `'abort'` (not `'halt'`) on an abort decision** — `'halt'` would preserve the
  dir, the opposite of the FR23 teardown abort requires. Confirm `classifyCleanup(bailed, abort)='cleanup'`.
- **Escalation report entry still written on every path** (AC2) — the `appendToReport`/`appendStageTransition`
  call must precede the `suspendOnHalt` delegation so the artifact exists whether the run suspends, halts,
  proceeds, or aborts.

### Rollback Plan

- **What to revert:** the three new modules (`on-halt-decision.ts` + `.spec.ts`, `on-halt-gate-step.ts`),
  the harness, and the `suspendOnHalt` wiring in `develop-loop-body-step.ts` + `qa-loop-body-step.ts`. No
  registration, no schema reshape, no spine-shape or `.dountil`-predicate change.
- **Revert steps:** revert the PR (single branch). The 13.1 registry, the 13.2 primitive/reducers, and the
  Epic-12 State fields pre-date this story and stay in place. Alternatively, ship with `approvalGates`
  empty to disable the gate at runtime with no code change.
- **Impact of rollback:** none on the autonomous baseline — with the gate unset the loop bodies are
  behaviour-identical to HEAD, so reverting removes only opt-in supervision. Downstream stories
  (13.5/13.6) do not hard-depend on this story.
- **Rollback complexity:** **Moderate** — the change touches two loop-body control-flow paths (more
  surface than a single-stage gate), but it is purely additive and guarded; no database migration involved.

### Technical Constraints

- **Versions:** Node ≥22.13, `@mastra/core 1.38.0`, `zod ^4`, TypeScript strict / ES2022 /
  `moduleResolution: bundler`. [Source: tech-stack.md; story.13.2 §Technical Constraints]
- **Additive-only / no-op guarantee (FR24/FR19):** the gate branch is guarded by `gatesForStage`; an empty
  `approvalGates` makes `suspendOnHalt` return `kind:'halt'` immediately so every site runs its unchanged
  halt path. Register nothing new in `src/mastra/index.ts`; add no new spine step. [Source: epic.13
  §Compatibility Requirements; approval-gates.ts:72-82]
- **NFR1 loop bounds (AC4):** the on-halt gate changes *active-suspend vs passive-halt*, never the develop
  ≤5 / QA ≤5 caps. No decision re-runs a bounded loop body. [Source: epic.13 §Compatibility Requirements
  "Loop bounds preserved"; qa-loop-check.ts MAX_QA_CYCLES; develop-loop-check.ts MAX_ITER]
- **No secrets (NFR8):** the suspend `payload`/`pendingApproval` carry only the escalation context (reason
  string, site, stage) — never a resolved token. The existing `SensitiveDataFilter` (Mastra observability,
  configured in `src/mastra/index.ts`) keeps snapshot/trace clean. [Source: NFR8; src/mastra/index.ts
  (SensitiveDataFilter); state.ts:247-254 (`pendingApproval` field)]
- **Durability compose (FR12a/FR23/NFR10):** an on-halt suspend keeps `suspendedFor='approval'` so cleanup
  PRESERVES the working dir during the pause; teardown only fires on an **abort** decision via
  `terminalReason='abort'`. The pause may last hours/days and re-materializes from `origin` on resume.
  [Source: cleanup.ts:27,31-41; epic.13 §Story 13.2 AC4]

## Change Log

| Date       | Version | Description                              | Author   |
| ---------- | ------- | ---------------------------------------- | -------- |
| 2026-06-11 | 1.0     | Initial draft created by Scrum Master    | SM Agent |
| 2026-06-12 | 1.1     | Review passed (9/10) — FR19 AC scope note + citation/contract fixes applied; status → Ready for Development | Review-Story |
| 2026-06-12 | 1.2     | Implemented all 6 tasks: `on-halt-decision` (+spec), `suspendOnHalt` wrapper, wired both loop bodies, harness. npm test 599✓, tsc✓, harness✓ (continue/abort/unset), index.ts unchanged. Status → Ready for Review | Dev Agent |

## Dev Agent Record

### Agent Model Used

claude-opus-4-8 (develop-story orchestrated pipeline, Step 3 `/develop`).

### Implementation Summary

Implemented the cross-cutting `on-halt` gate as a thin application of the Story-13.2 primitive at the
loop-HALT sites, per `story.13.4.plan.on-halt-gate.md`. Three new modules + a harness, plus a uniform
4-branch edit at each terminal-HALT site in the two bounded loop bodies:

- **`on-halt-decision.ts`** (pure, zod-only): `onHaltResumeSchema` (`continue`/`override`/`abort` + optional
  `note`) and `buildHaltPayload({site,escalation,stage})` → `{ gate:'on-halt', site, stage, escalation }`
  (escalation context only — NFR8). Co-located `on-halt-decision.spec.ts` (4 tests, strip-types-safe with
  the `.ts`-extension import).
- **`on-halt-gate-step.ts`**: `suspendOnHalt(ctx, opts)` — guarded two-phase helper reusing the 13.2
  reducers (`buildPendingApproval`/`appendApprovalLog`) + the 13.1 `gatesForStage` guard. Inactive →
  `{kind:'halt'}` (no-op, D2 baseline); first pass → `{kind:'suspend'}`; resume → `{kind:'proceed'|'teardown'}`.
  The resume outcome carries the post-resume `state` (markers cleared + `approvalLog` appended; `abort` also
  sets `terminalReason:'abort'`) so the caller layers its loop-exit flags on the helper's mutations instead
  of the stale pre-suspend state.
- **Wiring** — `develop-loop-body-step.ts` (cap HALT FR6 + consolidated three-strikes/stall persist FR7) and
  `qa-loop-body-step.ts` (cap FR9 + truncated + empty-diff + qa-fix-blocker + PR-diverged, via a shared
  `onHaltAt` closure). Both add `suspend`/`resumeData`/`bail` to the execute ctx + `suspendSchema` +
  `resumeSchema = onHaltResumeSchema`. Success exits (`isQaGateExit`, develop ready-for-review) untouched.
- **`on-halt-gate-step.harness.ts`**: throwaway `.dountil` workflow replicating the qa-cap HALT against a
  real `Mastra`+`LibSQLStore`, resumed via the production `resumeDevelopStoryRun`; asserts continue/abort/
  gate-unset.

### Completion Notes

- **Verification (Task 6):** `npm test` → 599 pass / 0 fail (incl. 4 `on-halt-decision.spec.ts`, existing
  specs unaffected); `tsx on-halt-gate-step.harness.ts` → PASS (continue/abort/gate-unset); `tsc --noEmit`
  → exit 0 (IV4); `git diff src/mastra/index.ts` empty (IV3).
- **Resume-state composition (key implementation decision):** the harness surfaced that a naive
  `setState({...state, ...loopExitFlags})` on the proceed branch re-spread the *stale* pre-suspend state and
  clobbered `suspendedFor`/`pendingApproval`/`approvalLog` that the helper's resume pass had just cleared/
  appended. Fixed by returning the post-resume `state` from `suspendOnHalt` and spreading `r.state` in the
  proceed branches. `teardown` (bail) and the gate-inactive `halt` path are unaffected (no second setState
  / nothing to preserve).
- **QA halt sites now set `terminalReason:'halt'` explicitly** on the gate-inactive path (HEAD omitted it).
  Cleanup-equivalent (`classifyCleanup` maps both absent and `'halt'` → preserve), and required by IV2; it
  aligns the QA halts with the develop halts and makes the preserved-halt snapshot explicit.
- **FR19:** documented in `develop-loop-body-step.ts` that no distinct alignment-mismatch/high-risk HALT
  site exists in HEAD; no site invented (helper is ready if one is later added).
- **Type boundary:** the engine `state` is z.input-flavored (optional fields); cast `state as
  DevelopStoryState` at the `suspendOnHalt` ctx boundary (the same pattern `approval-gate-step.harness.ts`
  uses).

### File List

**New:**
- `src/mastra/workflows/develop-story/on-halt-decision.ts`
- `src/mastra/workflows/develop-story/on-halt-decision.spec.ts`
- `src/mastra/workflows/develop-story/on-halt-gate-step.ts`
- `src/mastra/workflows/develop-story/on-halt-gate-step.harness.ts`

**Modified:**
- `src/mastra/workflows/develop-story/steps/develop-loop-body-step.ts`
- `src/mastra/workflows/develop-story/steps/qa-loop-body-step.ts`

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
**QA Engineer**: QA Engineer
**Testing Date**: 2026-06-12
**Quality Score**: 95/100
**Gate Decision**: PASS

### QA Report

- **Full Report**: [story.13.4.qa.1.on-halt-gate.md](./story.13.4.qa.1.on-halt-gate.md)
- **Gate File**: [story.13.4.gate.1.on-halt-gate.yml](./story.13.4.gate.1.on-halt-gate.yml)

### Test Coverage Summary

- **Acceptance Criteria Tested**: 4/4 (+ IV1–IV4)
- **Tests Executed**: 599 (npm test) + harness (continue/abort/gate-unset) + tsc clean
- **Critical Issues**: 0
- **NFR Status**: Security: PASS, Performance: PASS, Reliability: PASS, Maintainability: PASS

### Key Findings

No critical issues. All ACs + IVs verified; autonomous gate-unset baseline preserved (D2 + NFR1). One informational future-consideration recorded (deeper active-gate-site step-resume semantics) — see gate `recommendations.future`.

## Bug Reports

### Open Bugs

[No open bugs]

### In QA Verification

[No bugs in verification]

### Closed Bugs

[No closed bugs]
