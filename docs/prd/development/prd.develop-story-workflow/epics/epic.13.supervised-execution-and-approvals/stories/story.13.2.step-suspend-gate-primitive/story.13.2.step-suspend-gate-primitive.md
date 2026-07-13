---
epic: epic.13.supervised-execution-and-approvals
epic_number: 13
story_number: 2
title: "Step-suspend gate primitive (resumeSchema + resume + deny→bail)"
status: "accepted"
priority: "High"
completed_date: 2026-06-11
pr_number: 136
prd_source: "docs/prd/development/prd.develop-story-workflow/prd.develop-story-workflow.md (relative Story 7.2)"
story_type: "foundation / supervised-execution primitive"
risk_level: "medium"
estimated_effort_hours: 8
created: 2026-06-11
updated: 2026-06-11
dependencies: ["13.1"]
github_issue: 135
---

# Story 13.2: Step-suspend gate primitive (`resumeSchema` + resume + deny→`bail`)

| Field | Value |
|-------|-------|
| GitHub Issue | [#135](https://github.com/Gamaroff/syntact/issues/135) |
| Parent Epic | [#49](https://github.com/Gamaroff/syntact/issues/49) |

> **Primitive-only story — ships no concrete gate.** This story delivers the **one reusable suspend/resume
> approval primitive** that Stories 13.3 (`pre-finalise`), 13.4 (`on-halt`), 13.7 (`review-clarifications`),
> and 13.8 (`qa-clarifications`) each apply as a thin wrapper. It does **not** wire any gate into the
> `developStoryWorkflow` spine, register anything new in `src/mastra/index.ts`, or change a single
> happy-path branch. With `approvalGates` empty (the default), nothing this story adds ever runs — the
> autonomous baseline (FR19) is preserved bit-for-bit. The primitive builds directly on Story 13.1's
> registry + the four Epic-12 State approval fields, and reuses the **already-verified** native
> `suspend()` / `run.resume()` round-trip (Story 11.2 / 12.5 spike). [Source: epic.13 §Story 13.2; FR24]

## Status

Accepted

**Review**: ✅ Validated GO 9/10 by `story.13.2.review.1.step-suspend-gate-primitive.md` (2026-06-11) — file placement verified against the plan + on-branch tree (production modules co-locate with `state.ts` in `workflows/develop-story/`; only the harness cross-imports `workspace/develop-story/`); Directory note added for clarity. No blocking issues.

## Story

**As a** workflow author,
**I want** a reusable wrapper that suspends an owning stage for approval and resolves the human's decision,
**so that** every concrete gate is a thin application of one audited, durability-safe primitive rather than bespoke per-stage code.

## Acceptance Criteria

**Given** the gate registry + State fields (Story 13.1),
**When** a gate is active on its owning stage,

1. **Then** the wrapper calls `suspend(payload, { resumeLabel })`, sets `state.suspendedFor='approval'`
   and `state.pendingApproval`, and validates `resumeData` against the step `resumeSchema`
   (`{ decision, note? }`).
2. **And** it **proceeds** on an approve/continue/override decision and **`bail()`s + tears down (FR23)**
   on a deny/abort decision (sets `state.terminalReason` to `'deny'`/`'abort'` so `classifyCleanup`
   removes the working dir + sandbox).
3. **And** the decision is appended to `state.approvalLog` (FR24).
4. **And** the pause composes with FR12a/FR23 — the working dir is left intact during the suspend, may be
   TTL-swept, and re-materializes from `origin` on resume (NFR10).

**Integration Verification:**

- **IV1**: approve and deny fixtures both round-trip through `suspend()` → `run.resume({ resumeData })` —
  the suspended run reports `status: 'suspended'` with `state.suspendedFor='approval'` and
  `state.pendingApproval` set; an approve resume proceeds and appends an `approve` entry to
  `approvalLog`; a deny resume `bail()`s with `terminalReason='deny'` and appends a `deny` entry.
- **IV2**: the working dir survives the pause and re-materializes (warm re-attach) on resume — a sentinel
  file written before the suspend is still present after the resume (mirrors Story 11.2's assertion).
- **IV3**: existing workflows unaffected — the `weatherAgent` / `weather-tool` / scorers / composite
  store / composition load and run unchanged; the primitive is a new, side-effect-free module + the
  spine is byte-identical to HEAD (no gate is wired in this story).
- **IV4**: `tsc --noEmit` clean.

## Tasks / Subtasks

> Detailed implementation guide: [story.13.2.plan.step-suspend-gate-primitive.md](story.13.2.plan.step-suspend-gate-primitive.md)

- [x] **Task 1: Add the pure approval-decision module** (AC: 1, 2, 3)
  - [x] Create `src/mastra/workflows/develop-story/approval-decision.ts` — a strip-types-safe module
        (imports `zod` only; **no** `@mastra/core` import so it is unit-testable under
        `node --experimental-strip-types`). Named exports only, no default. [Source: project memory —
        test-runner-strip-types-constraints; state.ts:1 zod-only pattern]
  - [x] Export `approvalDecisionEnum = z.enum(['approve','continue','override','deny','abort'])` and the
        `ApprovalDecision` type — the decision vocabulary the four shipped gates share (approve/deny for
        `pre-finalise`; continue/abort/override for `on-halt`). [Source: epic.13 §Stories 13.3/13.4]
  - [x] Export `approvalResumeSchema = z.object({ decision: approvalDecisionEnum, note: z.string().optional() })`
        — the canonical `{ decision, note? }` step `resumeSchema` (AC1). The question/answer gates
        (13.7/13.8) **extend** this with an `answers` payload; that extension is out of scope here.
  - [x] Export the pure classifiers: `isProceed(decision)` (`true` for approve/continue/override) and
        `decisionToTerminalReason(decision)` (`'abort'` for abort, else `'deny'`) — the latter maps a
        teardown decision onto the `cleanup.ts` `TerminalReason` deny/abort union that drives
        `classifyCleanup` → cleanup (AC2). [Source: cleanup.ts:20,31-41]
  - [x] Export the pure reducers `appendApprovalLog(log, entry)` (immutable append, returns a new array)
        and `buildPendingApproval(gate, payload, requestedAt)` (the `state.pendingApproval` shape from
        `state.ts:247-254`). [Source: state.ts:247-265]
  - [x] Export `resolveApprovalOutcome({ gate, resumeData, at, by? })`: `approvalResumeSchema.parse`s
        `resumeData` (throws on an invalid decision/shape — the gate must not proceed on garbage), then
        returns a discriminated outcome `{ kind:'proceed' | 'teardown', decision, note?, terminalReason?, logEntry }`
        where `logEntry` is the `approvalLog` row to append (AC2, AC3).
- [x] **Task 2: Co-located spec for the decision module** (AC: 1, 2, 3)
  - [x] Create `src/mastra/workflows/develop-story/approval-decision.spec.ts` (`node:test` +
        `node:assert/strict`, strip-types-safe — import `./approval-decision.ts` WITH the `.ts`
        extension). [Source: develop-story-workflow.spec.ts:1-2; cleanup.spec import-extension pattern]
  - [x] Assert `approvalResumeSchema` accepts `{ decision:'approve' }` and `{ decision:'deny', note:'x' }`
        and **rejects** `{ decision:'__bogus__' }` and `{}` (no decision) (AC1).
  - [x] Assert `isProceed` is `true` for approve/continue/override and `false` for deny/abort (AC2).
  - [x] Assert `decisionToTerminalReason('abort')==='abort'` and `decisionToTerminalReason('deny')==='deny'`,
        and that both values are accepted by the `cleanup.ts` deny/abort cleanup branch (AC2).
  - [x] Assert `appendApprovalLog` does not mutate its input array and appends the entry; assert
        `buildPendingApproval` returns `{ gate, payload, requestedAt }` (AC3).
  - [x] Assert `resolveApprovalOutcome` → `kind:'proceed'` for approve and `kind:'teardown'` +
        `terminalReason:'deny'` for deny, each with a well-formed `logEntry`; assert it **throws** on an
        invalid `resumeData` (AC1, AC2, AC3).
- [x] **Task 3: Add the step-suspend orchestration helper** (AC: 1, 2, 3)
  - [x] Create `src/mastra/workflows/develop-story/approval-gate-step.ts` — the thin wrapper a concrete
        gate step's `execute` delegates to. Imports `@mastra/core/workflows` (for types) + the pure
        `approval-decision` helpers; **no** co-located spec (it imports `@mastra/core`, so it cannot load
        under strip-types — covered by `tsc --noEmit` + the harness, exactly like the step files).
        [Source: develop-story-workflow.spec.ts:1-8; resume-detector-gate-step.ts pattern]
  - [x] Export `suspendForApproval(ctx, opts)` — a two-phase helper:
        **First pass** (`ctx.resumeData` absent): `setState({ ...state, suspendedFor:'approval',
        pendingApproval: buildPendingApproval(gate, payload, now) })`, then `return suspend(payload,
        { resumeLabel })` and propagate the engine's suspend sentinel (AC1).
        **Resume pass** (`ctx.resumeData` present): call `resolveApprovalOutcome`, then
        `setState({ ...state, suspendedFor: undefined, pendingApproval: undefined, approvalLog:
        appendApprovalLog(state.approvalLog, outcome.logEntry), ...(teardown ? { terminalReason } : {}) })`,
        and return the discriminated outcome so the caller continues (proceed) or `return bail(denyOutput)`
        (teardown) with its own step output shape (AC2, AC3).
  - [x] Keep the helper output-shape-agnostic: it never constructs the step's `bail` payload (that varies
        per gate step) — the caller owns `bail()` and the proceed continuation. The helper owns the
        suspend, the State mutations, the `resumeData` validation, and the `approvalLog` append.
  - [x] NFR8: the suspend `payload` and `pendingApproval` carry only gate context (DoD summary, PR URL,
        questions) — never a resolved secret/token. JSDoc this contract. [Source: state.ts:247-254; NFR8]
- [x] **Task 4: Suspend/resume round-trip harness (approve + deny)** (AC: 1, 2, 3, 4; IV1, IV2)
  - [x] Create `src/mastra/workflows/develop-story/approval-gate-step.harness.ts` — a `*.harness.ts`
        (NOT a `.spec.ts`, so `npm test`'s strip-types runner skips it; run via
        `node_modules/.bin/tsx`). Mirror `resume-run.harness.ts`: build a THROWAWAY workflow whose
        `stateSchema` is the real `developStoryStateSchema`, with one gate step built on
        `suspendForApproval`, a real `Mastra` + `LibSQLStore`, and resume via the production
        `resumeDevelopStoryRun` entrypoint on the warm path. [Source: resume-run.harness.ts:1-216]
  - [x] **Approve round-trip (IV1/IV2/AC4):** seed a warm git tree with a sentinel file; `start` →
        assert `status==='suspended'`, `state.suspendedFor==='approval'`, `state.pendingApproval` set;
        resume with `{ decision:'approve' }` → assert `status==='success'`, the gate step proceeded,
        `approvalLog` has one `approve` entry, `suspendedFor`/`pendingApproval` cleared, and the
        sentinel file still exists (warm re-attach, FR12a — not re-cloned).
  - [x] **Deny round-trip (IV1/AC2):** a second run resumed with `{ decision:'deny' }` → assert the run
        `bail()`s, `state.terminalReason==='deny'`, `approvalLog` has a `deny` entry, and
        `classifyCleanup({ status:'bailed', terminalReason:'deny' })==='cleanup'` (the teardown
        disposition; the lifecycle hook then removes the dir — assert the disposition, not a live rm).
        [Source: cleanup.ts:31-46]
  - [x] **Invalid-resume guard:** resume with `{ decision:'__bogus__' }` → assert it does **not** proceed
        (the `resolveApprovalOutcome` parse throws / the gate stays put), proving garbage cannot pass the
        gate (AC1).
- [x] **Task 5: Verify the autonomous baseline + typecheck** (AC: 4; IV3, IV4)
  - [x] Run `npm test` — the new `approval-decision.spec.ts` passes; existing specs unaffected.
  - [x] Run `node_modules/.bin/tsx src/mastra/workflows/develop-story/approval-gate-step.harness.ts` —
        prints the PASS banner for both approve and deny round-trips (IV1/IV2).
  - [x] Run `npx tsc --noEmit` — exit 0 (IV4).
  - [x] Confirm `git diff --stat src/mastra/index.ts` is empty and no spine step file changed — the
        primitive is wired into no stage this story (IV3).

## Dev Notes

### Previous Story Insights

This story builds directly on **Story 13.1** (the immediately-prior Epic-13 story) and the
**Epic-11 / Story-12.5** suspend/resume work. Carry-forward facts verified against HEAD:

- **Story 13.1 lands the seams this primitive consumes:** the gate registry (`approval-gates.ts` — gate
  name → owning stage, `isGateActive`, `gatesForStage`) and the input→state echo
  (`state.approvalGates`). A concrete gate step (13.3+) calls `gatesForStage(stage, state.approvalGates)`
  first, then — only when its gate is active — delegates to this story's `suspendForApproval`. This story
  ships the *delegate*, not the *call site*. [Source: story.13.1 §Tasks 2/4]
- **The four approval State fields are already typed (Epic 12):** `approvalGates`, `suspendedFor`
  (`enum('durability','approval')`), `pendingApproval` (`{ gate, payload, requestedAt }`), `approvalLog`
  (`{ gate, decision, at, by? }[]`) — this story is the **first** to *write* `suspendedFor`,
  `pendingApproval`, and `approvalLog`. No reshape. [Source: state.ts:239-265]
- **The native `suspend()` / `run.resume()` round-trip is already proven** against `@mastra/core 1.38.0`
  by `resume-run.harness.ts` (Story 11.2): the engine re-enters at the *suspended* step (no spine
  replay), durability-critical `state` survives intact, and the warm path re-attaches the tree (sentinel
  survives) under the <2s NFR3 budget. This story's harness mirrors that harness exactly, swapping the
  throwaway suspend trigger for `suspendForApproval`. [Source: resume-run.harness.ts:1-216;
  story.12.5 §verified operators]
- **Strip-types test boundary:** specs run under `node --experimental-strip-types --test "src/**/*.spec.ts"`
  — `@mastra/core` does NOT load there, so step/helper files that import it have **no** co-located spec
  and are verified by `tsc` + a `*.harness.ts`. Pure zod-only modules (like `approval-decision.ts`) DO
  load and get a `.spec.ts`. [Source: project memory — test-runner-strip-types-constraints;
  develop-story-workflow.spec.ts:1-8]

### Data Models

This story adds **no new database entities and no migration** — it is the first *writer* of three
pre-typed Epic-12 State fields (CR2/NFR6). The fields this primitive reads/writes:

- `suspendedFor: z.enum(['durability','approval']).optional()` — set to `'approval'` on the first
  (suspend) pass, cleared on resume. Both reasons skip working-dir cleanup (FR23/NFR10). [Source:
  state.ts:243-246]
- `pendingApproval: z.object({ gate, payload: z.unknown(), requestedAt: z.string() }).optional()` — set
  on suspend, cleared on resume. The `payload` carries gate context only — **no secret** (NFR8).
  [Source: state.ts:247-254]
- `approvalLog: z.array(z.object({ gate, decision: z.string(), at: z.string(), by: z.string().optional() })).default([])`
  — appended on every resolved decision (FR24). The `by` (approver) is populated by the transport story
  (13.5) / enforced for waivers in 13.8; this primitive just threads it through. [Source: state.ts:255-265]
- `terminalReason` (existing) — set to `'deny'`/`'abort'` on a teardown decision so `classifyCleanup`
  removes the working dir + sandbox (AC2). [Source: cleanup.ts:20,31-41]

### API Specifications

No HTTP/REST surface (headless Mastra workflow). The "contract" is the new module API + the verified
`@mastra/core 1.38.0` suspend/resume operators:

```ts
// src/mastra/workflows/develop-story/approval-decision.ts (NEW — pure, zod-only)
export const approvalDecisionEnum = z.enum(['approve','continue','override','deny','abort']);
export type ApprovalDecision = z.infer<typeof approvalDecisionEnum>;
export const approvalResumeSchema = z.object({ decision: approvalDecisionEnum, note: z.string().optional() });
export type ApprovalResume = z.infer<typeof approvalResumeSchema>;

export function isProceed(d: ApprovalDecision): boolean;            // approve|continue|override
export function decisionToTerminalReason(d: ApprovalDecision): 'deny' | 'abort';
export interface ApprovalLogEntry { gate: string; decision: string; at: string; by?: string }
export function appendApprovalLog(log: ApprovalLogEntry[] | undefined, entry: ApprovalLogEntry): ApprovalLogEntry[];
export interface PendingApproval { gate: string; payload: unknown; requestedAt: string }
export function buildPendingApproval(gate: string, payload: unknown, requestedAt: string): PendingApproval;
export type ApprovalOutcome =
  | { kind: 'proceed';  decision: ApprovalDecision; note?: string; logEntry: ApprovalLogEntry }
  | { kind: 'teardown'; decision: ApprovalDecision; note?: string; terminalReason: 'deny'|'abort'; logEntry: ApprovalLogEntry };
export function resolveApprovalOutcome(args: { gate: string; resumeData: unknown; at: string; by?: string }): ApprovalOutcome;

// src/mastra/workflows/develop-story/approval-gate-step.ts (NEW — imports @mastra/core types)
export async function suspendForApproval(ctx, opts): Promise<ApprovalOutcome | InnerOutput>;
```

The verified `@mastra/core 1.38.0` operators this primitive relies on (do not re-verify — confirmed in
the installed typings):

- `suspend: (suspendPayload: TSuspend, suspendOptions?: SuspendOptions) => InnerOutput | Promise<InnerOutput>`,
  where `SuspendOptions = { resumeLabel?: string | string[] } & Record<string, any>` — so
  `suspend(payload, { resumeLabel })` is exactly typed. [Source: node_modules/@mastra/core/dist/workflows/step.d.ts:12-14,33]
- `bail(result: TStepOutput): InnerOutput` — the caller's deny exit (the step's `{ ok:false, ... }`
  output). [Source: step.d.ts:34]
- `setState(state)`, `resumeData?: TResume`, `requestContext` — present on the execute context.
  [Source: step.d.ts:26-28]
- Step-level `suspendSchema` / `resumeSchema` config (see `resume-run.harness.ts:76-77`).
- Resume entrypoint: `run.resume({ requestContext, resumeData, outputOptions })` via the production
  `resumeDevelopStoryRun(...)`. [Source: resume-run.ts:48-57,144]

### Flow

```yaml
title: Story 13.2 — Step-suspend approval gate primitive
type: sequenceDiagram
assumptions: >
  A concrete gate step (13.3+) delegates to suspendForApproval. First pass suspends (state mutated,
  working dir preserved per FR23); the human resumes via run.resume with { decision, note? }; the
  resume pass validates, appends approvalLog, and either proceeds or sets terminalReason + bails into
  classifyCleanup teardown. With the gate inactive (empty approvalGates) the step never enters this
  flow (FR19).
```

```mermaid
sequenceDiagram
    participant Step as Gate step (13.3+)
    participant Prim as suspendForApproval (13.2)
    participant Engine as Mastra engine
    participant Human as Operator (run.resume)
    participant Cleanup as classifyCleanup (FR23)

    Step->>Prim: suspendForApproval(ctx, { gate, payload, resumeLabel })  [resumeData absent]
    Prim->>Prim: setState(suspendedFor='approval', pendingApproval)
    Prim->>Engine: suspend(payload, { resumeLabel })
    Engine-->>Step: status='suspended' (working dir preserved — FR23/NFR10)
    Note over Engine,Human: run may wait hours/days; TTL-sweep-safe, re-materializes from origin (FR12a)
    Human->>Engine: run.resume({ resumeData: { decision, note? } })
    Engine->>Step: re-enter suspended step (no spine replay)
    Step->>Prim: suspendForApproval(ctx, ...)  [resumeData present]
    Prim->>Prim: resolveApprovalOutcome() — parse {decision,note?}; append approvalLog; clear pending
    alt approve / continue / override
        Prim-->>Step: { kind:'proceed' } → step continues the FR10/loop path
    else deny / abort
        Prim->>Prim: setState(terminalReason = decision)
        Prim-->>Step: { kind:'teardown' } → step returns bail({ ok:false, ... })
        Step->>Cleanup: bailed + terminalReason deny/abort → cleanup (rm working dir + sandbox)
    end
```

**Architectural assumptions:** the primitive owns the suspend, the State mutations, the `resumeData`
validation, and the `approvalLog` append; the caller step owns the `gatesForStage` activation check, the
suspend `payload` contents, and its own `bail({ ok:false, ... })` output shape. The suspend pause reuses
the Epic-11 durability machinery wholesale — no working-dir cleanup on pause, re-materialize on resume.

### File Locations

> **Directory note (verified by review.1):** the three production-ish modules co-locate with `state.ts`
> (the four approval fields) under `src/mastra/workflows/develop-story/` — `approval-gate-step.ts` imports
> `./state` + `./approval-decision` locally and imports **no** workspace module. Only the
> **harness** reaches into the sibling `src/mastra/workspace/develop-story/` for `resume-run.ts`
> (`resumeDevelopStoryRun`) and `cleanup.ts` (`classifyCleanup`), via `../../workspace/develop-story/…` —
> the same cross-dir convention `resume-run.harness.ts` already uses to import `state` the other way.
> [Verified: `resume-run.harness.ts:33`; plan §Task 4 import note]

- **New:** `src/mastra/workflows/develop-story/approval-decision.ts` — pure (zod-only) decision vocab +
  classifiers + log/pending reducers + `resolveApprovalOutcome`. Co-located with `state.ts` (whose
  approval fields the reducers shape) and, when Story 13.1 lands its registry, alongside
  `approval-gates.ts`. Named exports, no default; relative-import-free.
  [Source: coding-standards.md §Naming; source-tree.md; state.ts:1 zod-only pattern]
- **New:** `src/mastra/workflows/develop-story/approval-decision.spec.ts` — co-located `node:test` spec
  (imports `./approval-decision.ts` WITH `.ts` extension for the strip-types runner). [Source:
  cleanup.ts:9-12 extension rationale]
- **New:** `src/mastra/workflows/develop-story/approval-gate-step.ts` — the `suspendForApproval` wrapper
  (imports `@mastra/core/workflows`; local extensionless `./state`, `./approval-decision` — bundled, not
  strip-types-run). No spec. [Source: resume-detector-gate-step.ts:1-18 import style; coding-standards.md §imports]
- **New:** `src/mastra/workflows/develop-story/approval-gate-step.harness.ts` — approve+deny suspend/resume
  round-trip harness (run via `tsx`, skipped by `npm test`). Mirrors `resume-run.harness.ts`; imports
  `resumeDevelopStoryRun` + `classifyCleanup` cross-dir from `../../workspace/develop-story/`. [Source:
  resume-run.harness.ts:1-34]
- **Untouched:** `src/mastra/index.ts` (no new registration — IV3); every existing spine step file (no
  gate wired this story).

> **Naming note:** the singular `approval-decision.ts` / `approval-gate-step.ts` deliberately avoid
> colliding with Story 13.1's plural `approval-gates.ts` (the registry). Registry = *which* gates +
> *where*; this story = *how* a gate suspends/resolves. Keep them separate modules.

### Testing Requirements

- Tests are **co-located** `*.spec.ts` run via `node --experimental-strip-types --test "src/**/*.spec.ts"`
  (`npm test`). The pure `approval-decision.ts` gets a real spec (zod loads under strip-types). [Source:
  package.json `test` script; project memory — test-runner-strip-types-constraints]
- The `approval-gate-step.ts` wrapper imports `@mastra/core` → **no** `.spec.ts` (would fail to load
  under strip-types). It is covered by `tsc --noEmit` + the `*.harness.ts` round-trip, exactly as the
  spine step files are. [Source: develop-story-workflow.spec.ts:1-8]
- The suspend/resume round-trip MUST be a `*.harness.ts` (real `Mastra` + `LibSQLStore` + a registered
  throwaway workflow) — it cannot be a unit spec. Reuse the production `resumeDevelopStoryRun` entrypoint
  for the resume leg so the harness exercises the real resume path. [Source: resume-run.harness.ts:34,159]
- Use `node:test` + `node:assert/strict`. [Source: develop-story-workflow.spec.ts:1-2]
- Required assertions are enumerated in Tasks 2 (spec) and 4 (harness).

### Manual Testing Steps

**Prerequisites:**

- Repo checked out on the story branch; deps installed (`npm ci`).
- This is a **headless** workflow (no app screens). "Manual testing" = the spec + harness + typecheck,
  plus an optional Mastra Studio suspended-run smoke check (full transport UX is Story 13.5).

**Verification Steps:**

- **AC1 (resumeSchema + suspend):** `npm test` → `approval-decision.spec.ts` confirms
  `approvalResumeSchema` accepts `{ decision, note? }` and rejects a bogus/empty decision; the harness
  confirms `suspend(payload, { resumeLabel })` produces `status==='suspended'` with
  `suspendedFor='approval'` + `pendingApproval` set.
- **AC2 (proceed vs teardown):** harness approve resume → `status==='success'` (proceeds); deny resume →
  `bailed` + `terminalReason='deny'` + `classifyCleanup==='cleanup'`.
- **AC3 (approvalLog):** harness asserts one `approve` / one `deny` entry appended with `gate`/`decision`/`at`.
- **AC4 / IV2 (durability compose):** the sentinel file written before suspend is still present after the
  approve resume (warm re-attach, not re-clone — FR12a/FR23).
- **IV3 (existing workflows):** `git diff --stat src/mastra/index.ts` empty; `npx mastra build` (or
  `mastra dev` boot) succeeds; `weatherAgent` + composition load unchanged.
- **IV4:** `npx tsc --noEmit` → exit 0.

**Edge Cases / Key Risks:**

- **Garbage resumeData must not pass the gate.** The highest-value guard: `resolveApprovalOutcome` parses
  via zod and throws on an unknown `decision` — confirm the harness's `__bogus__` resume does not proceed.
- **terminalReason must be `'deny'`/`'abort'` (not `'halt'`)** on a denied approval — `'halt'` would
  *preserve* the working dir (D2), the opposite of the FR23 teardown this AC requires. Confirm the
  `decisionToTerminalReason` mapping and the `classifyCleanup` cleanup disposition.
- **The primitive must not clean up on the *pause*** — only on the deny *decision*. During the suspend,
  `suspendedFor='approval'` keeps `classifyCleanup` on `preserve` (FR23/NFR10).

### Rollback Plan

- **What to revert:** the three new modules (`approval-decision.ts` + `.spec.ts`, `approval-gate-step.ts`)
  and the harness. No spine step, no registration, no schema reshape is touched.
- **Revert steps:** revert the PR (single branch). The Epic-12 approval State fields and the Story-13.1
  registry pre-date this story and stay in place.
- **Impact of rollback:** none on the autonomous baseline — no gate is wired to the spine in this story,
  so reverting removes only an unused primitive. Downstream gate stories (13.3+) would lose their
  dependency and must not be merged ahead of it.
- **Rollback complexity:** **Simple** (revert PR). No database migration involved.

### Technical Constraints

- **Versions:** Node ≥22.13, `@mastra/core 1.38.0` (`SuspendOptions.resumeLabel` confirmed present),
  `zod ^4.4.3`, TypeScript `^6.0.3` strict / ES2022 / `moduleResolution: bundler`. [Source: tech-stack.md;
  node_modules/@mastra/core/dist/workflows/step.d.ts:12-14]
- **Additive-only / no-op guarantee (FR24/FR19):** ship no gate into the spine; register nothing in
  `src/mastra/index.ts`. An empty `approvalGates` never reaches this primitive (the caller's
  `gatesForStage` guard, Story 13.1, short-circuits). [Source: epic.13 §Compatibility Requirements]
- **No secrets (NFR8):** the suspend `payload`, `pendingApproval`, and `approvalLog` carry only gate
  context — never a resolved token. The existing `SensitiveDataFilter` keeps the snapshot/trace clean.
  [Source: coding-standards.md §Patterns to avoid; state.ts:247-254]
- **Durability compose (FR12a/FR23/NFR10):** an approval suspend keeps `suspendedFor='approval'` so
  cleanup PRESERVES the working dir; teardown only fires on a deny/abort *decision* via
  `terminalReason`. [Source: cleanup.ts:27,31-41]

## Change Log

| Date       | Version | Description                              | Author   |
| ---------- | ------- | ---------------------------------------- | -------- |
| 2026-06-11 | 1.0     | Initial draft created by Scrum Master    | SM Agent |
| 2026-06-11 | 1.1     | review.1 (validate-and-apply): GO 9/10 — verified file placement against plan + tree, added Directory note; promoted Draft → Ready for Development | Review-Story |
| 2026-06-11 | 1.2     | Implemented Tasks 1–5: approval-decision(.spec) + approval-gate-step + harness. npm test 587/0, harness PASS (approve/deny/invalid), tsc 0, spine untouched (IV1–IV4). Status → Ready for Review | Dev Agent |

## Dev Agent Record

### Agent Model Used

Claude Opus 4.8 (`claude-opus-4-8`) — develop-story pipeline, Step 3 (`/develop`).

**Start Date**: 2026-06-11
**Completion Date**: 2026-06-11

### Implementation Summary

Shipped the reusable step-suspend approval primitive exactly per the co-located plan: a pure zod-only
`approval-decision.ts` (decision vocab + classifiers + immutable `approvalLog`/`pendingApproval` reducers
+ `resolveApprovalOutcome`), a thin `@mastra/core` wrapper `approval-gate-step.ts`
(`suspendForApproval`, two-phase suspend/resolve), and an `approval-gate-step.harness.ts` proving the
approve / deny / invalid-resume round-trips against a real `Mastra` + `LibSQLStore` via the production
`resumeDevelopStoryRun` entrypoint. No gate wired into the spine; `src/mastra/index.ts` and every spine
step file are byte-identical to HEAD (IV3). The autonomous baseline (FR19) is preserved.

### Implementation Approach

- **Task 1 (`approval-decision.ts`)** — implemented verbatim from the plan. Pure, zod-only, named
  exports. The pure reducers stay **gate-agnostic** (`gate: string`) so they're reusable across all four
  shipped gates and testable with arbitrary gate names; narrowing to the closed `approvalGateEnum` happens
  at the state boundary in the wrapper.
- **Task 2 (`approval-decision.spec.ts`)** — `node:test` + `node:assert/strict`, imports
  `./approval-decision.ts` WITH the `.ts` extension (strip-types runner). Covers schema accept/reject,
  classifiers, immutable append, pending shape, and the proceed/teardown/throws paths.
- **Task 3 (`approval-gate-step.ts`)** — `suspendForApproval(ctx, opts)`. First pass: set
  `suspendedFor='approval'` + `pendingApproval`, return the engine suspend sentinel. Resume pass:
  `resolveApprovalOutcome` → append `approvalLog`, clear pending, set `terminalReason` on teardown, return
  the discriminated outcome. Caller owns `gatesForStage`, the payload, and its own `bail()` shape.
- **Task 4 (`approval-gate-step.harness.ts`)** — mirrors `resume-run.harness.ts`. Three scenarios:
  approve (success + proceed + `approvalLog[approve]` + sentinel survives warm re-attach), deny (bail
  early-finish + `terminalReason='deny'` + `approvalLog[deny]` + `classifyCleanup(bailed,deny)='cleanup'`),
  and invalid (`__bogus__` rejected by `resolveApprovalOutcome` — never proceeds/tears down).
- **Type boundaries** — two targeted casts at the `@mastra` generic seam (consistent with the repo's
  existing `as unknown as` boundary casts): the wrapper narrows the gate-agnostic reducer outputs to the
  state schema's `pendingApproval`/`approvalLog` field types; the harness narrows the engine's
  `z.input`-flavored execute `state` to `DevelopStoryState`.

### Key implementation decisions / deviations from plan

- **File placement**: kept the plan's `src/mastra/workflows/develop-story/` for all four files (verified
  in review.1 — production modules co-locate with `state.ts`; only the harness cross-imports
  `resume-run.ts`/`cleanup.ts` from `../../workspace/develop-story/`).
- **`bail()` result status**: in `@mastra/core 1.38.0` `bail()` early-finishes with resume-result
  `status: 'success'` (NOT `'bailed'`). The teardown is proven by the gate branch + `terminalReason` +
  absence of continuation; the `'bailed'` lifecycle status that `classifyCleanup` keys on is asserted as a
  pure call (the disposition the finish-callback hook acts on in production). The plan's
  `classifyCleanup({status:'bailed',...})` assertion is intentionally a pure call.
- **Harness `resumeSchema`**: made permissive (`{decision: z.string(), note?}`) so a bogus decision
  reaches the step and exercises `resolveApprovalOutcome`'s own zod guard directly. Real gates (13.3+) may
  additionally pin `resumeSchema = approvalResumeSchema` for engine-level validation.

### Testing Results

- `npm test` — **587 passing, 0 failing** (includes the new `approval-decision.spec.ts`).
- `node_modules/.bin/tsx …/approval-gate-step.harness.ts` — **PASS** (approve + deny + invalid).
- `npx tsc --noEmit` — **exit 0** (IV4).
- `git diff --stat src/mastra/index.ts` empty; no spine step file changed (IV3).

### Debug Log References

- Deny scenario initially asserted `resume-result status === 'bailed'`; corrected to `'success'` (bail
  early-finish) — the teardown disposition is the pure `classifyCleanup` assertion.
- Two `@mastra` generic-seam type errors resolved with targeted boundary casts (gate narrowing in the
  wrapper; `z.input`→`DevelopStoryState` state narrowing in the harness).

### Completion Notes

All five tasks complete; all ACs (1–4) and IVs (1–4) satisfied. No spine wiring, no registration, no
schema reshape — additive primitive only. Downstream gate stories (13.3/13.4/13.7/13.8) can now apply
`suspendForApproval` as a thin wrapper.

### File List

**Added:**
- `src/mastra/workflows/develop-story/approval-decision.ts`
- `src/mastra/workflows/develop-story/approval-decision.spec.ts`
- `src/mastra/workflows/develop-story/approval-gate-step.ts`
- `src/mastra/workflows/develop-story/approval-gate-step.harness.ts`

**Modified:** none (spine + `src/mastra/index.ts` untouched — IV3).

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

**QA Status**: ✅ PASS · **Quality Score**: 100/100 · **Gate**: PASS · **Date**: 2026-06-11 (cycle 1)

- **Full Report**: [story.13.2.qa.1.step-suspend-gate-primitive.md](./story.13.2.qa.1.step-suspend-gate-primitive.md)
- **Gate File**: [story.13.2.gate.1.step-suspend-gate-primitive.yml](./story.13.2.gate.1.step-suspend-gate-primitive.yml)
- **Coverage**: 4/4 ACs, 4/4 IVs (100%, zero gaps); npm test 587/0; harness PASS; tsc 0; spine untouched
- **NFR**: Security PASS · Performance PASS · Reliability PASS · Maintainability PASS
- **Key findings**: No blocking or severity issues. Two well-commented `@mastra`-boundary casts noted (non-blocking).

## Definition of Done - PASSED ✅

**Status:** ACCEPTED

**QA Gate:** ✅ PASS (100/100) — `story.13.2.gate.1.step-suspend-gate-primitive.yml`

All Definition of Done criteria verified:

✅ **Acceptance Criteria:** AC1–AC4 fully covered (+ IV1–IV4); traceability matrix 100%, zero gaps
✅ **Tests:** `npm test` 587/0 (incl. `approval-decision.spec.ts`); `approval-gate-step.harness.ts` PASS (approve/deny/invalid); `tsc --noEmit` exit 0
✅ **PR:** #136 OPEN, targets `feature/epic.13.supervised-execution-and-approvals`
✅ **Security (NFR8):** suspend payload / pendingApproval / approvalLog carry gate context only — never a secret (JSDoc'd); no hardcoded credentials
✅ **Compliance:** coding standards (ESM, named exports, subpath imports, additive-only); GDPR/PCI/WCAG N/A (headless primitive)
✅ **Documentation:** Change Log dated; Dev Agent Record complete; JSDoc on public exports
✅ **IV3:** `src/mastra/index.ts` + all spine steps byte-identical to HEAD — autonomous baseline (FR19) preserved

**Detailed Verification Log:** See `story.13.2.dod.1.step-suspend-gate-primitive.md`.

**Story marked as ACCEPTED on:** 2026-06-11

## Bug Reports

### Open Bugs

[No open bugs]

### In QA Verification

[No bugs in verification]

### Closed Bugs

[No closed bugs]
