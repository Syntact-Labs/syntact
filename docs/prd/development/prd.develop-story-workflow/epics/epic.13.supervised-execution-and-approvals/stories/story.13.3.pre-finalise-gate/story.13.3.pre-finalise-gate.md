---
epic: epic.13.supervised-execution-and-approvals
epic_number: 13
story_number: 3
title: "pre-finalise gate (suspend before accept / DoD-comment / tracker-close)"
status: "accepted"
priority: "Medium"
prd_source: "docs/prd/development/prd.develop-story-workflow/prd.develop-story-workflow.md (relative Story 7.3, FR25)"
story_type: "supervised-execution gate / finalise-stage wiring"
risk_level: "medium"
estimated_effort_hours: 4
created: 2026-06-11
updated: 2026-06-11
completed_date: 2026-06-11
pr_number: 144
dependencies: ["13.1", "13.2"]
github_issue: 138
---

# Story 13.3: `pre-finalise` gate (FR25)

| Field | Value |
|-------|-------|
| GitHub Issue | [#138](https://github.com/Gamaroff/syntact/issues/138) |
| Parent Epic | [#49](https://github.com/Gamaroff/syntact/issues/49) |

> **First concrete gate — a thin application of the Story 13.2 primitive.** This story wires the
> `pre-finalise` gate into the **real finalise stage** (`finaliseStep`, Stage 7) so a supervised run
> pauses for an approve/deny decision **before** the irreversible, outward-facing finalise side-effects
> (accept the story, comment the DoD on the PR, close the tracker issue). It adds **no** new
> suspend/resume machinery — it delegates to `suspendForApproval` (Story 13.2) and gates on
> `gatesForStage('finalise', state.approvalGates)` (Story 13.1). With `pre-finalise` **absent** from
> `approvalGates` (the default), `finaliseStep` is byte-behaviour-identical to HEAD — the autonomous
> baseline (FR19) is preserved bit-for-bit. [Source: epic.13 §Story 13.3; prd FR25]

## Status

accepted

**Review**: ✅ All review recommendations from `story.13.3.review.1.pre-finalise-gate.md` implemented 2026-06-11 (the one Important fix was a plan-file correction; the story was already correct).
**Development**: ✅ Implemented 2026-06-11 — all 5 tasks complete. `npm test` 595/595 pass (new `pre-finalise-payload.spec.ts` 3/3), `pre-finalise-gate.harness.ts` PASS (approve/deny/gate-unset), `tsc --noEmit` exit 0, `src/mastra/index.ts` + spine unchanged (IV3).
**QA**: ✅ Gate PASS (100/100) — `story.13.3.gate.1.pre-finalise-gate.yml`. No issues.
**Finalise**: ✅ Accepted 2026-06-11 — DoD verified (`story.13.3.dod.1.pre-finalise-gate.md`); PR #144; issue #138 closed.

## Definition of Done — PASSED ✅

**Status:** ACCEPTED

### QA Report Summary
- **QA Report**: [story.13.3.qa.1.pre-finalise-gate.md](./story.13.3.qa.1.pre-finalise-gate.md)
- **Gate File**: [story.13.3.gate.1.pre-finalise-gate.yml](./story.13.3.gate.1.pre-finalise-gate.yml) — **PASS**, Quality Score **100/100**

All Definition of Done criteria verified (parallel DoD agents — all PASS):

✅ **Acceptance Criteria:** AC1–AC3 + IV1–IV4 all met (gate suspends before accept/DoD-comment/tracker-close; approve proceeds; deny `bail()`s un-accepted + tracker untouched; gate-unset baseline byte-identical to HEAD).
✅ **Tests & PR:** `npm test` 595/595 (new spec 3/3); `pre-finalise-gate.harness.ts` PASS; PR [#144](https://github.com/Gamaroff/syntact/pull/144).
✅ **Documentation:** Dev Agent Record + Change Log complete; JSDoc on all modules. Root CHANGELOG.md N/A (internal opt-in feature).
✅ **Security:** NFR8 enforced — suspend payload carries gate context only; structural no-secret guard test. No hardcoded secrets.
✅ **Compliance:** SOC2 controls (authorization, audit log, integrity, availability) PASS; GDPR/PCI/WCAG/HIPAA N/A (headless gate).

**Story marked as ACCEPTED on:** 2026-06-11

**Detailed Verification Log:** See [story.13.3.dod.1.pre-finalise-gate.md](./story.13.3.dod.1.pre-finalise-gate.md) for complete evidence.

## Story

**As a** release supervisor,
**I want** the workflow to pause for my approval before it accepts the story, comments the DoD on the PR, and closes the tracker issue,
**so that** the one irreversible, outward-facing finalise step never fires without a human sign-off when I ask for one.

## Acceptance Criteria

**Given** `pre-finalise` in `approvalGates` and the finalise stage (FR10, Epic 9/10 global),
**When** finalise reaches its consequential side-effects,

1. **Then** the stage `suspend()`s **before** accept / DoD-PR-comment / tracker-close, with the DoD
   summary + PR URL in the suspend payload.
2. **And** an approve resume proceeds with the full FR10 path (the `finaliseAgent` accept write, then the
   downstream commit / tracker-close stage run normally).
3. **And** a deny MUST HALT with the story **un-accepted** and **no** tracker side-effect.

**Integration Verification:**

- **IV1**: an approve fixture accepts the story and the run advances past the gate into the finalise body
  (the `finaliseAgent` accept path + commit/close run); `approvalLog` gains one `approve` entry and
  `suspendedFor`/`pendingApproval` are cleared.
- **IV2**: a deny fixture leaves the story un-accepted (the `finaliseAgent` accept write never runs) and
  the tracker untouched (the commit-stage `closeIssueHook` is never reached); `approvalLog` gains one
  `deny` entry and the run `bail()`s.
- **IV3**: a gate-unset run finalises autonomously — `finaliseStep` takes **no** suspend path and is
  byte-behaviour-identical to HEAD; the `weatherAgent` / `weather-tool` / scorers / composite store /
  composition load and run unchanged.
- **IV4**: `tsc --noEmit` clean.

## Tasks / Subtasks

> Detailed implementation guide: [story.13.3.plan.pre-finalise-gate.md](story.13.3.plan.pre-finalise-gate.md)

- [x] **Task 1: Add the pure `pre-finalise` payload builder** (AC: 1)
  - [x] Create `src/mastra/workflows/develop-story/pre-finalise-payload.ts` — a strip-types-safe module
        (imports `zod` + the local `./state` *type only*; **no** `@mastra/core` import so it is
        unit-testable under `node --experimental-strip-types`). Named exports only, no default. [Source:
        project memory — test-runner-strip-types-constraints; approval-decision.ts:1 zod-only pattern]
  - [x] Export `buildPreFinalisePayload(state: DevelopStoryState): Record<string, unknown>` — assembles
        the suspend payload from **already-resolved State** (no agent run): `{ gate: 'pre-finalise',
        epicId, storyId, prUrl: state.prUrl, qaGate: state.lastQaGate, dodSummary }` where `dodSummary`
        is a short human-readable line built from `lastQaGate` + story id (e.g.
        `"Story 13.3 — QA gate: PASS — ready to accept & close tracker"`). NFR8: gate context only,
        **never** a resolved secret/token. [Source: state.ts:149 prUrl, 142-147 lastQaGate; epic.13
        §Story 13.3 AC1; NFR8]
  - [x] JSDoc the contract: the payload deliberately does **not** carry the `finaliseAgent`'s computed
        `dodBody` — that body is produced by the same `.generate()` call that writes `status: accepted`
        (the "accept"), so computing it here would violate "suspend **before** accept". The DoD summary is
        assembled from the QA gate + story metadata the QA loop already persisted to State. [Source:
        finalise-agent.ts §Step 5a accept write; epic.13 §Story 13.3 AC1]
- [x] **Task 2: Co-located spec for the payload builder** (AC: 1)
  - [x] Create `src/mastra/workflows/develop-story/pre-finalise-payload.spec.ts` (`node:test` +
        `node:assert/strict`, strip-types-safe — import `./pre-finalise-payload.ts` WITH the `.ts`
        extension). [Source: approval-decision.spec.ts:1-2 import-extension pattern]
  - [x] Assert the payload contains `gate: 'pre-finalise'`, the `prUrl` and `qaGate` echoed from State,
        and a non-empty `dodSummary` string (AC1).
  - [x] Assert the payload carries **no** secret-shaped key (`token`/`credential`/`secret`/`password`) —
        a structural NFR8 guard mirroring the gate primitive's no-secrets contract. [Source: NFR8;
        state.ts:247-254]
- [x] **Task 3: Wire the `pre-finalise` gate into `finaliseStep`** (AC: 1, 2, 3)
  - [x] Add the gate branch at the **top** of `finaliseStep.execute`, **before** the `finaliseAgent`
        accept-write call. Destructure `suspend`, `resumeData`, `bail` into the execute context (alongside
        the existing `state`, `setState`, `requestContext`). [Source: finalise-step.ts:27-42;
        approval-gate-step.harness.ts:81 ctx shape]
  - [x] **No-op guard (FR19/IV3):** `if (gatesForStage('finalise', state.approvalGates).includes('pre-finalise'))`
        — only when active does the step enter the gate path. When inactive, fall straight through to the
        existing finalise body unchanged (the byte-behaviour-identical baseline). [Source: approval-gates.ts:72-82
        `gatesForStage`; epic.13 §Compatibility Requirements]
  - [x] **First pass (suspend):** delegate to `suspendForApproval(ctx, { gate: 'pre-finalise',
        buildPayload: () => buildPreFinalisePayload(state), resumeLabel: 'Approve finalise — accept story,
        comment DoD, close tracker?' })` and `return` the suspend sentinel when `resumeData === undefined`.
        [Source: approval-gate-step.ts:56-68; approval-gate-step.harness.ts:81-100]
  - [x] **Resume pass (resolve):** on `resumeData` present, `suspendForApproval` returns the discriminated
        `ApprovalOutcome`. On `kind:'teardown'` (deny/abort) → `return bail({ ok: false, blockingIssues:
        ['pre-finalise: denied — story left un-accepted; tracker untouched'] })` (the primitive has already
        set `terminalReason` + appended the `deny` `approvalLog` entry — AC3/IV2). On `kind:'proceed'`
        (approve) → fall through to the **existing** finalise body (run `finaliseAgent`, accept-write,
        report transition) unchanged (AC2/IV1). [Source: approval-gate-step.ts:70-84; approval-decision.ts
        ApprovalOutcome; finalise-step.ts:33-55]
  - [x] Add `suspendSchema` (a passthrough payload object) and `resumeSchema = approvalResumeSchema` to the
        `finaliseStep` `createStep` config so the engine validates `{ decision, note? }` on resume. Both are
        inert when the gate is unset (the step never suspends). [Source: approval-decision.ts
        `approvalResumeSchema`; approval-gate-step.harness.ts:76-80 suspendSchema/resumeSchema]
- [x] **Task 4: Suspend/resume round-trip harness (approve + deny + gate-unset)** (AC: 1, 2, 3; IV1, IV2, IV3)
  - [x] Create `src/mastra/workflows/develop-story/pre-finalise-gate.harness.ts` — a `*.harness.ts`
        (NOT a `.spec.ts`, so `npm test`'s strip-types runner skips it; run via `node_modules/.bin/tsx`).
        Mirror `approval-gate-step.harness.ts`: build a THROWAWAY workflow whose `stateSchema` is the real
        `developStoryStateSchema`, with a gate step that replicates `finaliseStep`'s gate branch and a
        **stub** finalise-body step that records "accept ran" — avoiding the real `finaliseAgent`/model
        call. Use a real `Mastra` + `LibSQLStore` and resume via the production `resumeDevelopStoryRun`
        entrypoint on the warm path. [Source: approval-gate-step.harness.ts:1-274]
  - [x] **Approve round-trip (IV1/AC2):** seed a warm git tree; `start` → assert `status==='suspended'`,
        `state.suspendedFor==='approval'`, `state.pendingApproval.gate==='pre-finalise'`, and the payload
        carries `prUrl`/`dodSummary`; resume `{ decision:'approve' }` → assert `status==='success'`, the
        stub finalise body ran (accept proxy), `approvalLog` has one `approve` entry,
        `suspendedFor`/`pendingApproval` cleared.
  - [x] **Deny round-trip (IV2/AC3):** a second run resumed with `{ decision:'deny' }` → assert the run
        `bail()`s, the stub finalise body did **not** run (story un-accepted), the stub tracker-close step
        was **never** reached (tracker untouched), `state.terminalReason==='deny'`, and `approvalLog` has a
        `deny` entry.
  - [x] **Gate-unset baseline (IV3):** a run with `approvalGates: []` → assert it does **NOT** suspend
        (`status` is terminal, never `'suspended'`), the stub finalise body ran directly, and `approvalLog`
        stays empty — proving the no-op guard preserves the autonomous path.
- [x] **Task 5: Verify the autonomous baseline + typecheck** (AC: 3; IV3, IV4)
  - [x] Run `npm test` — the new `pre-finalise-payload.spec.ts` passes; existing specs unaffected.
  - [x] Run `node_modules/.bin/tsx src/mastra/workflows/develop-story/pre-finalise-gate.harness.ts` —
        prints the PASS banner for approve / deny / gate-unset round-trips (IV1/IV2/IV3).
  - [x] Run `npx tsc --noEmit` — exit 0 (IV4).
  - [x] Confirm `git diff src/mastra/index.ts` is empty (no new registration) and that, with the gate
        unset, the `finaliseStep` change is a pure pass-through wrapper around the unchanged body (IV3).

## Dev Notes

### Previous Story Insights

This story applies the **Story 13.2** primitive (`suspendForApproval`) and the **Story 13.1** registry
(`gatesForStage`) to the **real finalise stage** — the first concrete gate in the epic. Carry-forward
facts verified against HEAD:

- **The 13.2 primitive is the whole HITL mechanism.** `suspendForApproval(ctx, opts)` is two-phase: first
  pass sets `suspendedFor='approval'` + `pendingApproval` and returns the engine suspend sentinel; resume
  pass validates `{ decision, note? }`, appends `approvalLog`, clears the pending markers, and — on
  teardown — sets `terminalReason`. This story supplies the call site + payload + the `bail()` output
  shape only; it adds **no** new suspend/resume code. [Source: approval-gate-step.ts:50-85]
- **The caller owns `gatesForStage`, the payload, and its own `bail({ ok:false, ... })` shape** — the
  primitive is output-shape-agnostic by design (13.2 §Task 3). `finaliseStep`'s deny `bail` returns the
  step's existing `{ ok: false, blockingIssues: [...] }` discriminated-union output. [Source:
  approval-gate-step.ts:9-16; finalise-step.ts:9-12 output schema]
- **Decision vocabulary:** `approvalResumeSchema = { decision: enum('approve','continue','override','deny',
  'abort'), note? }`. For `pre-finalise` the meaningful decisions are **approve** (proceed) and **deny**
  (teardown). `isProceed` returns true for approve/continue/override; `decisionToTerminalReason` maps
  deny→`'deny'`, abort→`'abort'`. [Source: approval-decision.ts approvalDecisionEnum; story.13.2 §API Specifications]
- **Strip-types test boundary (unchanged):** pure zod-only modules get a `.spec.ts`
  (`pre-finalise-payload.ts`); files importing `@mastra/core` (`finalise-step.ts`) have **no** spec and
  are covered by `tsc --noEmit` + a `*.harness.ts`. [Source: project memory —
  test-runner-strip-types-constraints; develop-story-workflow.spec.ts:1-8]
- **`bail()` early-finish quirk (from 13.2):** in `@mastra/core 1.38.0` `bail()` early-finishes the run
  with resume-result `status: 'success'` (NOT `'bailed'`). The teardown is proven by the gate branch +
  `terminalReason` + the **absence** of the finalise-body continuation — assert those, not the
  resume-result status. The `'bailed'` lifecycle status `classifyCleanup` keys on is asserted as a pure
  call. [Source: story.13.2 §Key implementation decisions; approval-gate-step.harness.ts:205-222]

### Data Models

This story adds **no new database entities and no migration** — it reads/writes only pre-typed State
fields (CR2/NFR6):

- **Reads** `state.approvalGates` (the input echo — Story 13.1), `state.prUrl` (set by `create-pr-step`,
  Stage 4) and `state.lastQaGate` (the terminal QA verdict — set by `qa-loop-body-step`) to build the
  suspend payload. Both are guaranteed set before finalise on every path (create-pr + the QA loop precede
  Stage 7). [Source: state.ts:149 prUrl, 142-147 lastQaGate; create-pr-step.ts:103; develop-story-workflow.ts:141,149-150]
- **Writes (via the 13.2 primitive)** `suspendedFor='approval'`, `pendingApproval`, `approvalLog`, and —
  on deny — `terminalReason='deny'`. No field is reshaped. [Source: approval-gate-step.ts:60-83;
  state.ts:243-265]
- `terminalReason='deny'` drives `classifyCleanup` → `cleanup` (working dir + sandbox torn down). This is
  the standard FR23 teardown the epic's Risk Mitigation prescribes for a denied gate ("deny/abort triggers
  `bail()` + FR23 clean teardown"). See **Design decision — deny disposition** below. [Source: cleanup.ts:20,31-41;
  epic.13 §Risk Mitigation]

### API Specifications

No HTTP/REST surface (headless Mastra workflow). The "contract" is the new payload-builder API + the gate
branch wired into `finaliseStep`:

```ts
// src/mastra/workflows/develop-story/pre-finalise-payload.ts (NEW — pure, zod-only)
import type { DevelopStoryState } from './state';
/** Build the pre-finalise suspend payload from already-resolved State. Gate context only — NFR8. */
export function buildPreFinalisePayload(state: DevelopStoryState): Record<string, unknown>;
// → { gate: 'pre-finalise', epicId?, storyId?, prUrl?, qaGate?, dodSummary }

// src/mastra/workflows/develop-story/steps/finalise-step.ts (MODIFIED — gate branch at top of execute)
// execute: async ({ state, setState, requestContext, suspend, resumeData, bail }) => {
//   if (gatesForStage('finalise', state.approvalGates).includes('pre-finalise')) {
//     const r = await suspendForApproval(
//       { state, setState, resumeData, suspend },
//       { gate: 'pre-finalise', buildPayload: () => buildPreFinalisePayload(state),
//         resumeLabel: 'Approve finalise — accept story, comment DoD, close tracker?' },
//     );
//     if (resumeData === undefined) return r as never;           // first pass — suspend
//     const outcome = r as ApprovalOutcome;
//     if (outcome.kind === 'teardown')
//       return bail({ ok: false, blockingIssues: ['pre-finalise: denied — story left un-accepted; tracker untouched'] });
//     // proceed → fall through to the EXISTING finalise body (accept-write, report transition)
//   }
//   /* ...existing finaliseAgent accept-write body, unchanged... */
// }
```

The verified `@mastra/core 1.38.0` operators (do not re-verify — confirmed in 13.2):
`suspend(payload, { resumeLabel })`, `bail(result)`, `setState(state)`, `resumeData`, step-level
`suspendSchema`/`resumeSchema`, and `run.resume(...)` via `resumeDevelopStoryRun`. [Source: story.13.2
§API Specifications; node_modules/@mastra/core/dist/workflows/step.d.ts:12-14,33-34]

### Design decision — deny disposition (deny → FR23 teardown, not halt-preserve)

The epic AC3 reads "a deny **MUST HALT** with the story un-accepted and no tracker side-effect." This is
honoured by the standard 13.2 teardown, **not** a `terminalReason='halt'` preserve:

- The 13.2 primitive — which this gate is "a thin application of" — maps a deny decision to
  `terminalReason='deny'` → `classifyCleanup` → **cleanup**. There is no halt-preserve branch in the
  primitive's `decisionToTerminalReason`. [Source: approval-decision.ts; cleanup.ts:37]
- The epic's **Risk Mitigation** and **Story 13.6** are explicit: "deny/abort triggers `bail()` + FR23
  clean teardown (working dir removed, sandbox torn down)." A halt-preserve deny would contradict that and
  introduce bespoke per-gate disposition logic the primitive deliberately avoids. [Source: epic.13
  §Risk Mitigation; epic.13 §Story 13.6]
- AC3's invariants are both satisfied by `bail()` teardown: the `finaliseAgent` accept-write never runs
  (**story un-accepted**) and `commitStep`'s `closeIssueHook` is never reached (**tracker untouched**).
  The word "HALT" here means "stop the finalise / end the run", not the `'halt'` preserve disposition.

**Net:** `pre-finalise` deny uses the primitive's teardown. If a future change wants a denied
pre-finalise to be resumable-from-halt, that is a deliberate divergence to raise at that point — out of
scope here.

### Where the FR10 finalise side-effects live (suspend site rationale)

The "irreversible, outward-facing" FR10 side-effects are spread across two spine stages:

- **accept** — `status: accepted` written to the story doc by `finaliseAgent.generate(...)` **inside
  `finaliseStep`** (Stage 7, Step 5a of the agent). [Source: finalise-agent.ts §Step 5a; finalise-step.ts:33-37]
- **DoD-PR-comment** — the `finaliseAgent` *produces* `dodBody`, but the marker-keyed PR-comment post is a
  deterministic Epic-8/10 concern (`postPRCommentHook` + `TRACKER_MARKERS.finalised`). It is **not yet
  wired** into the current spine; when it is, it runs downstream of finalise. [Source: finalise-agent.ts:146;
  tracker-hooks.ts:59-64, TRACKER_MARKERS.finalised]
- **tracker-close** — `closeIssueHook(adapter, ...)` in **`commitStep`** (Stage 8). [Source: commit-step.ts:119-121]

The single point that precedes **all** of these is the **top of `finaliseStep`**, before the
`finaliseAgent` call. Suspending there guarantees "before accept / DoD-comment / tracker-close": on deny
the agent never accepts, and Stage 8 (commit/close) is never reached. **Why a deny needs `bail()`, not a
plain `return { ok:false }`:** the spine is `…​.then(finaliseStep).then(commitStep)` — an *unconditional*
chain — and `commitStep` ignores its `inputData` (it runs `closeIssueHook` + commit/push regardless of
finalise's output). A plain return would therefore still run Stage 8 on deny; only `bail()` early-finishes
the run so commit/close never fires. The `pre-finalise` registry entry already declares `stage:
'finalise'`, matching this site. [Source: approval-gates.ts:45-49 GATE_REGISTRY;
develop-story-workflow.ts:150-151; commit-step.ts:50,119-121]

### Flow

```yaml
title: Story 13.3 — pre-finalise gate (suspend before the FR10 finalise side-effects)
type: sequenceDiagram
assumptions: >
  finaliseStep checks gatesForStage('finalise', approvalGates) at the top of execute. When pre-finalise
  is active it delegates to the 13.2 suspendForApproval primitive BEFORE running finaliseAgent (the
  accept). First pass suspends with a DoD-summary + PR-URL payload (no secret). The operator resumes
  with { decision }: approve falls through to the existing accept-write body and Stage 8 commit/close;
  deny bails (story un-accepted, tracker untouched) with terminalReason=deny → FR23 teardown. With the
  gate inactive (empty approvalGates) the step skips the branch entirely (FR19 baseline).
```

```mermaid
sequenceDiagram
    participant FS as finaliseStep (Stage 7)
    participant Reg as gatesForStage (13.1)
    participant Prim as suspendForApproval (13.2)
    participant Agent as finaliseAgent (accept)
    participant Commit as commitStep (Stage 8 — close tracker)
    participant Human as Operator (run.resume)

    FS->>Reg: gatesForStage('finalise', state.approvalGates)
    alt pre-finalise inactive (FR19 baseline)
        Reg-->>FS: []  → skip gate
        FS->>Agent: run finaliseAgent (accept-write) — unchanged body
        FS->>Commit: → Stage 8 closes tracker
    else pre-finalise active
        Reg-->>FS: ['pre-finalise']
        FS->>Prim: suspendForApproval(ctx, { buildPreFinalisePayload })  [resumeData absent]
        Prim->>Prim: setState(suspendedFor='approval', pendingApproval{DoD summary + prUrl})
        Prim-->>Human: status='suspended' (before accept / DoD-comment / tracker-close)
        Human->>Prim: run.resume({ decision })
        alt approve
            Prim-->>FS: { kind:'proceed' } → fall through to accept-write body
            FS->>Agent: run finaliseAgent (accept-write)
            FS->>Commit: → Stage 8 closes tracker
        else deny
            Prim->>Prim: setState(terminalReason='deny'); append approvalLog[deny]
            Prim-->>FS: { kind:'teardown' }
            FS->>FS: return bail({ ok:false, ... }) — story un-accepted, tracker untouched (FR23 teardown)
        end
    end
```

**Architectural assumptions:** the gate is a thin pre-flight branch on `finaliseStep`; it owns only the
activation check, the payload assembly, and its `bail` output shape. All suspend/resume/audit mechanics
belong to the 13.2 primitive. The suspend pause reuses the Epic-11 durability machinery (no working-dir
cleanup on the pause; re-materialize on resume).

### File Locations

> **Directory note:** the production modules co-locate with `state.ts` under
> `src/mastra/workflows/develop-story/` (and `finalise-step.ts` under its `steps/` subdir); only the
> harness cross-imports `resumeDevelopStoryRun` (and `classifyCleanup`, if asserted) from the sibling
> `src/mastra/workspace/develop-story/` via `../../workspace/develop-story/…` — the same convention
> `approval-gate-step.harness.ts` uses. [Source: approval-gate-step.harness.ts:37-38]

- **New:** `src/mastra/workflows/develop-story/pre-finalise-payload.ts` — pure (zod-only, `./state` type
  import) payload builder. Named exports, no default. [Source: coding-standards.md §Naming;
  approval-decision.ts:1 zod-only pattern]
- **New:** `src/mastra/workflows/develop-story/pre-finalise-payload.spec.ts` — co-located `node:test` spec
  (imports `./pre-finalise-payload.ts` WITH `.ts` extension for the strip-types runner). [Source:
  approval-decision.spec.ts:1-2]
- **New:** `src/mastra/workflows/develop-story/pre-finalise-gate.harness.ts` — approve+deny+gate-unset
  round-trip harness (run via `tsx`, skipped by `npm test`). Mirrors `approval-gate-step.harness.ts`.
  [Source: approval-gate-step.harness.ts:1-34]
- **Modified:** `src/mastra/workflows/develop-story/steps/finalise-step.ts` — add the gate branch at the
  top of `execute` + `suspendSchema`/`resumeSchema` on the step config. The existing finalise body is
  unchanged and runs on the proceed path / when the gate is inactive. [Source: finalise-step.ts:21-57]
- **Untouched:** `src/mastra/index.ts` (no new registration — IV3); the `develop-story-workflow.ts` spine
  (no new step — the gate lives inside the existing `finaliseStep`); every other spine step file.

> **Naming note:** `pre-finalise-payload.ts` is gate-specific; it sits alongside the shared
> `approval-decision.ts` (the 13.2 vocab/reducers) and `approval-gates.ts` (the 13.1 registry) without
> colliding. Registry = *which* gates + *where*; primitive = *how* a gate suspends; this module = *what*
> the pre-finalise payload contains.

### Testing Requirements

- Tests are **co-located** `*.spec.ts` run via `node --experimental-strip-types --test "src/**/*.spec.ts"`
  (`npm test`). The pure `pre-finalise-payload.ts` gets a real spec (zod + type-only import load under
  strip-types). [Source: package.json `test` script; project memory — test-runner-strip-types-constraints]
- `finalise-step.ts` imports `@mastra/core` → **no** `.spec.ts` (would fail to load under strip-types). It
  is covered by `tsc --noEmit` + the `*.harness.ts`, exactly as the spine step files are. [Source:
  develop-story-workflow.spec.ts:1-8]
- The suspend/resume round-trip MUST be a `*.harness.ts` (real `Mastra` + `LibSQLStore` + a registered
  throwaway workflow) using a **stub** finalise body — never the real `finaliseAgent` (no model call in a
  harness). Reuse the production `resumeDevelopStoryRun` entrypoint for the resume leg. [Source:
  approval-gate-step.harness.ts:70-123,160-251]
- Use `node:test` + `node:assert/strict`. Required assertions are enumerated in Tasks 2 (spec) and 4
  (harness).

### Manual Testing Steps

**Prerequisites:**

- Repo checked out on the story branch; deps installed (`npm ci`).
- This is a **headless** workflow (no app screens). "Manual testing" = the spec + harness + typecheck,
  plus an optional Mastra Studio suspended-run smoke check (full transport UX is Story 13.5).

**Verification Steps:**

- **AC1 (suspend before side-effects):** run the harness — the approve scenario asserts `start` yields
  `status==='suspended'` with `suspendedFor='approval'`, `pendingApproval.gate==='pre-finalise'`, and a
  payload carrying `prUrl` + `dodSummary` (gate context only). `pre-finalise-payload.spec.ts` asserts the
  payload shape + the no-secret guard.
- **AC2 / IV1 (approve proceeds):** harness approve resume → `status==='success'`, the stub finalise body
  ran (accept proxy), `approvalLog[approve]`, pending markers cleared.
- **AC3 / IV2 (deny halts un-accepted, tracker untouched):** harness deny resume → `bail`, stub finalise
  body did **not** run, stub tracker-close step never reached, `terminalReason='deny'`, `approvalLog[deny]`.
- **IV3 (gate-unset baseline):** harness gate-unset run → never `'suspended'`, finalise body runs
  directly, `approvalLog` empty; `git diff src/mastra/index.ts` empty.
- **IV4:** `npx tsc --noEmit` → exit 0.

**Edge Cases / Key Risks:**

- **The gate must suspend BEFORE the `finaliseAgent` accept-write**, not after — verify the branch is the
  first thing in `execute` and that on deny the agent is never invoked (story stays un-accepted). Placing
  it after the agent would accept the story before the human decides (FR25 violation).
- **No-op guard must be exact (FR19):** with `pre-finalise` absent, `finaliseStep` must take **no** new
  path — confirm the gate-unset harness scenario never suspends and the body runs identically.
- **Garbage `resumeData` must not pass the gate** — the 13.2 primitive's `resolveApprovalOutcome` parses
  via zod and throws on an unknown decision; pinning `resumeSchema = approvalResumeSchema` adds an
  engine-level guard too.
- **`prUrl`/`lastQaGate` presence:** both are set by earlier stages (create-pr / QA loop) before finalise;
  the payload builder must tolerate `undefined` gracefully (optional fields), not throw.

### Rollback Plan

- **What to revert:** the two new modules (`pre-finalise-payload.ts` + `.spec.ts`), the harness, and the
  gate branch added to `finalise-step.ts`. No registration, no schema reshape, no spine-shape change.
- **Revert steps:** revert the PR (single branch). The Story-13.1 registry, the Story-13.2 primitive, and
  the Epic-12 State fields pre-date this story and stay in place. Alternatively, ship with `approvalGates`
  empty to disable the gate at runtime with no code change.
- **Impact of rollback:** none on the autonomous baseline — with the gate unset the change is inert, so
  reverting removes only opt-in supervision. Downstream gate stories (13.4/13.7/13.8) do not depend on
  this story.
- **Rollback complexity:** **Simple** (revert PR). No database migration involved.

### Technical Constraints

- **Versions:** Node ≥22.13, `@mastra/core 1.38.0`, `zod ^4`, TypeScript strict / ES2022 /
  `moduleResolution: bundler`. [Source: tech-stack.md; story.13.2 §Technical Constraints]
- **Additive-only / no-op guarantee (FR24/FR19):** the gate branch is guarded by `gatesForStage`; an empty
  `approvalGates` never enters it. Register nothing new in `src/mastra/index.ts`; add no new spine step
  (the gate lives inside the existing `finaliseStep`). [Source: epic.13 §Compatibility Requirements;
  approval-gates.ts:72-82]
- **No secrets (NFR8):** the suspend `payload`/`pendingApproval` carry only gate context (DoD summary, PR
  URL, gate name) — never a resolved token. The existing `SensitiveDataFilter` keeps snapshot/trace clean.
  [Source: NFR8; state.ts:247-254]
- **Durability compose (FR12a/FR23/NFR10):** an approval suspend keeps `suspendedFor='approval'` so cleanup
  PRESERVES the working dir during the pause; teardown only fires on a deny *decision* via
  `terminalReason='deny'`. The pause may last hours/days and re-materializes from `origin` on resume.
  [Source: cleanup.ts:27,31-41; epic.13 §Story 13.2 AC4]

## Change Log

| Date       | Version | Description                              | Author   |
| ---------- | ------- | ---------------------------------------- | -------- |
| 2026-06-11 | 1.0     | Initial draft created by Scrum Master    | SM Agent |
| 2026-06-11 | 1.1     | Review passed (9/10) — ready for development | Review-Story |
| 2026-06-11 | 1.2     | Implemented — payload builder + spec, finaliseStep gate branch, round-trip harness; all gates green | Dev Agent |

## Dev Agent Record

### Agent Model Used

Opus 4.8 (claude-opus-4-8[1m]) — via develop-story pipeline (Step 3 /develop).

### Implementation Summary

Wired the first concrete approval gate (`pre-finalise`) into the real finalise stage. `finaliseStep` gains
a thin pre-flight branch at the top of `execute`: when `pre-finalise` is active in `state.approvalGates`,
it delegates to the Story-13.2 `suspendForApproval` primitive **before** the `finaliseAgent` accept-write,
suspending with a DoD-summary + PR-URL payload (gate context only — NFR8). Approve falls through to the
unchanged finalise body; deny `bail()`s the run so the spine's unconditional `.then(commitStep)` (Stage 8
tracker-close) never fires — story left un-accepted, tracker untouched (AC3/IV2). With the gate unset the
branch is skipped and the step is byte-behaviour-identical to HEAD (FR19/IV3). No new suspend/resume
machinery, no registration, no spine reshape.

### Implementation Approach

- **Task 1** — `pre-finalise-payload.ts`: pure `buildPreFinalisePayload(state)` (zod-free, `./state`
  type-only import; strip-types-safe). Assembles `{ gate, epicId, storyId, prUrl, qaGate, dodSummary }`
  from already-resolved State (no agent run — suspending *before* accept). Tolerates `undefined`
  `prUrl`/`lastQaGate`/`epicId`/`storyId` (qaGate → `'NONE'`, storyRef → `'story'`); carries no
  secret-shaped key.
- **Task 2** — `pre-finalise-payload.spec.ts`: 3 `node:test` cases (echo + dodSummary; absent-field
  fallback; NFR8 no-secret structural guard). Imports `./pre-finalise-payload.ts` WITH the `.ts` extension
  for the strip-types runner.
- **Task 3** — `finalise-step.ts`: added `gatesForStage`/`suspendForApproval`/`approvalResumeSchema`/
  `ApprovalOutcome`/`buildPreFinalisePayload` imports; `suspendSchema` (passthrough) + `resumeSchema`
  (`approvalResumeSchema`) on the config; gate branch as the FIRST statement of `execute` with
  `{ suspend, resumeData, bail }` destructured. Deny uses `return bail({ ok:false, blockingIssues:[…] })`
  — **not** a plain return — because the spine `.then(finaliseStep).then(commitStep)` is unconditional and
  `commitStep` ignores `inputData`; only `bail()` short-circuits Stage 8's `closeIssueHook`. The existing
  finalise body (the `!state.resolvedStoryFile` guard, `finaliseAgent.generate`, report transition) is
  unchanged and runs on the proceed / gate-inactive path.
- **Task 4** — `pre-finalise-gate.harness.ts`: mirrors `approval-gate-step.harness.ts` — a throwaway
  workflow `gateStep.then(finaliseBodyStub).then(closeTrackerStub)` on real `Mastra` + `LibSQLStore`,
  resumed via the production `resumeDevelopStoryRun`. `finaliseBodyStub` pushes `'accept-ran'` (accept
  proxy) and `closeTrackerStub` pushes `'tracker-closed'` (Stage-8 proxy). Three scenarios assert approve
  (both run + approvalLog[approve]), deny (neither runs + terminalReason=deny + classifyCleanup(bailed,
  deny)='cleanup'), and gate-unset (never suspends, body runs directly, approvalLog empty).
- **Task 5** — Verification (all green): `npm test` 595/595 pass (new spec 3/3, no regressions);
  `node_modules/.bin/tsx …pre-finalise-gate.harness.ts` prints the PASS banner; `npx tsc --noEmit` exit 0;
  `git diff src/mastra/index.ts` empty and `develop-story-workflow.ts` unchanged (IV3).

### Completion Notes

- Deny disposition follows the Story-13.2 teardown (deny → `terminalReason='deny'` → `classifyCleanup` →
  cleanup, FR23) — the epic AC3 "MUST HALT" means "stop the finalise / end the run", honoured by `bail()`,
  not a `terminalReason='halt'` preserve (per the story's Design decision section).
- The plan's Task-3 inline snippet showed a plain `return {ok:false}`; the authoritative deny path (plan
  Notes, story Dev Notes, project memory) is `bail()` — implemented accordingly.
- All ACs/IVs covered: AC1/IV1 (suspend before side-effects, payload shape), AC2 (approve proceeds),
  AC3/IV2 (deny un-accepted + tracker untouched), IV3 (gate-unset baseline + index.ts/spine untouched),
  IV4 (`tsc --noEmit`).

### File List

- **Added**: `src/mastra/workflows/develop-story/pre-finalise-payload.ts`
- **Added**: `src/mastra/workflows/develop-story/pre-finalise-payload.spec.ts`
- **Added**: `src/mastra/workflows/develop-story/pre-finalise-gate.harness.ts`
- **Modified**: `src/mastra/workflows/develop-story/steps/finalise-step.ts`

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
**Testing Date**: 2026-06-11
**Quality Score**: 100/100
**Gate Decision**: PASS

### QA Report

- **Full Report**: [story.13.3.qa.1.pre-finalise-gate.md](./story.13.3.qa.1.pre-finalise-gate.md)
- **Gate File**: [story.13.3.gate.1.pre-finalise-gate.yml](./story.13.3.gate.1.pre-finalise-gate.yml)

### Test Coverage Summary

- **Acceptance Criteria Tested**: 3/3 (+ IV1–IV4)
- **Tests Executed**: 595 (full suite) + tsx harness (approve/deny/gate-unset)
- **Critical Issues**: 0
- **NFR Status**: Security: PASS, Performance: PASS, Reliability: PASS, Maintainability: PASS

### Key Findings

No critical issues identified. All ACs/IVs fully covered; autonomous baseline (FR19) provably preserved (gate-unset harness scenario + untouched `index.ts`/spine).

## Bug Reports

### Open Bugs

[No open bugs]

### In QA Verification

[No bugs in verification]

### Closed Bugs

[No closed bugs]
