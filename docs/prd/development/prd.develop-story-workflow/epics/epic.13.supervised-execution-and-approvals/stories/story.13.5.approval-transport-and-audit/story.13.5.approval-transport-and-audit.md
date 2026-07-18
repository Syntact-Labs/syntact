---
epic: epic.13.supervised-execution-and-approvals
epic_number: 13
story_number: 5
title: "Approval transport + audit"
status: "accepted"
priority: "Medium"
completed_date: 2026-06-12
pr_number: 146
prd_source: "docs/prd/development/prd.develop-story-workflow/prd.develop-story-workflow.md (relative Story 7.5, FR16/NFR7/NFR8/NFR10)"
story_type: "supervised-execution transport / audit surface"
risk_level: "medium"
estimated_effort_hours: 8
created: 2026-06-11
updated: 2026-06-12
dependencies: ["13.1", "13.2"]
github_issue: 140
---

# Story 13.5: Approval transport + audit

| Field | Value |
|-------|-------|
| GitHub Issue | [#140](https://github.com/Gamaroff/syntact/issues/140) |
| Parent Epic | [#49](https://github.com/Gamaroff/syntact/issues/49) |

> **The operability + auditability overlay on the Story 13.2 gate primitive.** A suspended approval is
> already durable (`state.suspendedFor='approval'`, `state.pendingApproval` set, `approvalLog` appended on
> resume — all built in Story 13.2). This story makes that pause **operable** (surfaced where a human can
> see and answer it) and **auditable** (the decision lands in the implementation report), **without
> leaking secrets**. The MVP transport is what already works against `@mastra/core 1.38.0`: Mastra
> Studio's suspended-run UI plus programmatic `run.resume({ step, resumeData })` (Story 12.5-verified) —
> **no CLI resume verb is assumed** (the `mastra api` resume verb was *not* settled by the 12.5 spike).
> On top of that MVP this story adds an **optional, non-blocking** Epic-8 `TrackerAdapter` comment that
> mirrors the pending request onto the PR/issue (FR16), and an audit-report rendering of the decision
> trail. Every piece is opt-in: with no gate active nothing suspends, so no transport fires and no audit
> row is written — the autonomous baseline (FR19) is preserved bit-for-bit. [Source: epic.13 §Story 13.5;
> prd FR16/NFR7/NFR8/NFR10]

## Status

accepted

**Review**: ✅ All review recommendations from `story.13.5.review.1.approval-transport-and-audit.md` implemented 2026-06-12
**QA**: ✅ PASS (100/100) — `story.13.5.gate.1.approval-transport-and-audit.yml` (2026-06-12)
**DoD**: ✅ ACCEPTED 2026-06-12 — `story.13.5.dod.1.approval-transport-and-audit.md`

## Definition of Done - PASSED ✅

**Status:** ACCEPTED

### QA Report Summary

**QA Report**: `story.13.5.qa.1.approval-transport-and-audit.md`
**Gate File**: `story.13.5.gate.1.approval-transport-and-audit.yml`
**Gate Status**: ✅ PASS · **Quality Score**: 100/100

All Definition of Done criteria verified:

✅ **Acceptance Criteria:** 5/5 ACs + 5/5 IVs met (code + harness/spec evidence; caller-supplied traceability matrix)
✅ **Tests:** `tsc --noEmit` clean · `npm test` 625 checks · 4 `tsx` harnesses (approval-transport IV1–5 + 3 regression) — all green
✅ **PR Review:** PR #146 — clean QA gate + passing checks (APPROVED)
✅ **Documentation:** Dev Agent Record + Change Log 2.0 + comprehensive JSDoc; root CHANGELOG N/A (framework-internal)
✅ **Security Review:** PASS — NFR8 no-secret-leak verified (token absent from state/snapshot/comment/report); no hardcoded secrets
✅ **Compliance Review:** PASS — coding standards + test co-location; GDPR/PCI/WCAG/HIPAA N/A
✅ **Maintainability:** PASS — fully additive, strip-types-safe, co-located specs; autonomous baseline byte-identical to HEAD (Task 6)

**Story marked as ACCEPTED on:** 2026-06-12

**Detailed Verification Log:** See `story.13.5.dod.1.approval-transport-and-audit.md` for complete verification evidence.

## Story

**As a** framework operator,
**I want** a suspended approval to surface where I can see and answer it, with the decision recorded,
**so that** supervision is operable and auditable without leaking secrets.

## Acceptance Criteria

**Given** a suspended approval (Story 13.2),
**When** a run is awaiting a decision,

1. **Then** the request surfaces via Mastra Studio (the suspended-run UI) and programmatic
   `run.resume()` (MVP) — the `pendingApproval` payload + a `resumeLabel` carry enough context for a
   human to decide, and the round-trip resolves through `run.resume({ requestContext, resumeData })`.
2. **And** **optionally** the Epic 8 (global) `TrackerAdapter` posts the request as a PR comment (or an
   issue comment when no PR exists) — **non-blocking** (FR16): a tracker failure logs-and-continues and
   never blocks or aborts the suspend.
3. **And** the decision — and the approver identity where the transport supplies it (`by`) — is recorded
   in the audit report (NFR7) and `state.approvalLog` (the `approvalLog` append is Story 13.2; this story
   adds the **report** surface).
4. **And** no resolved secret ever appears in state, snapshot, trace, the tracker comment, or the audit
   report (NFR8 / the `Observability` `SensitiveDataFilter` / NFR10) — the transported payload carries
   gate context only.
5. **And** with no gate active the layer is a no-op — nothing suspends, no transport fires, no audit row
   is written (FR19/FR24 autonomous baseline preserved).

**Integration Verification:**

- **IV1**: a harness run that suspends on a gate is resumable from `run.resume({ requestContext, resumeData })`
  (the Studio surface is the same native suspended-run mechanism — verified structurally, not via a CLI
  verb); the approve round-trip reaches `status: 'success'`.
- **IV2**: when a tracker adapter is present, the suspend posts exactly one marker-keyed approval-request
  comment (PR when a PR ref exists, else issue); an adapter that **throws** still leaves the run
  suspended (non-blocking — FR16), and a second suspend on the same marker upserts rather than
  duplicates.
- **IV3**: on resume the decision (gate, decision, ISO `at`, optional `by`) appears in the implementation
  report's `## Approvals` section and in `state.approvalLog`.
- **IV4**: a resolved token threaded through the run never appears in `state`, the snapshot, the rendered
  tracker comment, or the audit report (NFR8 assertion in the harness).
- **IV5**: a gate-unset run writes no approval comment and no `## Approvals` rows; existing workflows
  (`weatherAgent` etc.) unaffected; `tsc --noEmit` clean.

## Tasks / Subtasks

> Detailed implementation guide: [story.13.5.plan.approval-transport-and-audit.md](story.13.5.plan.approval-transport-and-audit.md)

- [x] **Task 1: Add the pure approval-transport rendering module** (AC: 1, 2, 4)
  - [x] Create `src/mastra/workflows/develop-story/approval-transport.ts` — a strip-types-safe module
        (imports `zod` + the `./approval-decision` types ONLY; **no** `@mastra/core`, **no** runtime
        relative import that resolves a sibling `.ts`) so it is unit-testable under
        `node --experimental-strip-types`. Named exports only, no default. [Source: project memory —
        test-runner-strip-types-constraints; approval-decision.ts:1 zod-only pattern]
  - [x] `renderApprovalRequestComment(pending, opts)` — pure: render the `pendingApproval` (`gate`,
        `requestedAt`, gate-context `payload`) into a Markdown comment body, with a "How to respond"
        footer naming Mastra Studio + `run.resume()` and the `resumeLabel`. Carries gate context ONLY —
        never a token (NFR8). [Source: epic.13 §Story 13.5; state.ts:247-254 pendingApproval shape]
  - [x] `renderApprovalDecisionRows(log)` — pure: render `ApprovalLogEntry[]` into report bullet lines
        (`gate · decision · at · by?`) for the `## Approvals` section. [Source: approval-decision.ts:45-58]
  - [x] Co-located `approval-transport.spec.ts` — assert the comment includes gate/label and EXCLUDES an
        injected fake-secret string; assert decision rows render `by` only when present. [Source:
        approval-decision.spec.ts; testing-strategy]

- [x] **Task 2: Extend the tracker-hooks seam additively** (AC: 2)
  - [x] Add `approvalRequested: '<!-- tracker:approval-requested -->'` to `TRACKER_MARKERS`
        (`tracker-hooks.ts`) — a stable constant so a re-entry upserts in place. [Source:
        tracker-hooks.ts:25-29]
  - [x] Add `postIssueCommentHook(adapter, log, { issueRef, marker, body })` mirroring the existing
        `postPRCommentHook` (single non-blocking `adapter.postIssueComment` call) — the adapter already
        declares `postIssueComment` but no hook wraps it yet. [Source: tracker-hooks.ts:59-64;
        tracker-adapter.ts:90-95]

- [x] **Task 3: Add the `## Approvals` audit-report surface** (AC: 3)
  - [x] Add `## Approvals` to the `reportSkeleton` section list in `implementation-report.ts` (additive —
        older reports without the section are safely skipped by `appendToSection`, which "never throws on
        an audit append"). [Source: implementation-report.ts:53-78,171-184]
  - [x] Add `appendApprovalDecisions({ reportPath, rows, read?, write? })` — append the rendered
        decision rows under `## Approvals` (idempotency note: callers pass only the *new* rows, mirroring
        `appendStageTransition`; takes pre-rendered `rows: string[]` to keep the module approval-domain-free).
        Extend `implementation-report.spec.ts`. [Source: implementation-report.ts:192-218]

- [x] **Task 4: Wire optional transport + audit callbacks into the gate primitive** (AC: 1, 2, 3, 5)
  - [x] Extend `ApprovalGateOpts` (`approval-gate-step.ts`) with **optional** `onSuspend?: (pending) =>
        Promise<void>` (fired on the first/suspend pass, after `setState`) and `onResolve?: (outcome) =>
        Promise<void>` (fired on the resume pass, after `setState`). Absent ⇒ byte-identical Story-13.2
        behaviour (existing harness + ACs still pass). [Source: approval-gate-step.ts:28-85]
  - [x] This story ships the seam + proves it via the harness; the concrete gate steps (13.3/13.4) are
        **already merged**, so the per-gate closures are retrofitted into them here — see **Task 7** (the
        closures read `requestContext` for the adapter via `resolveTrackerAdapter` + `state.reportPath`
        for the report).

- [x] **Task 5: Verification harness (suspend → transport + audit → resume, no-leak)** (AC: 1-5, IV1-IV5)
  - [x] Create `approval-transport.harness.ts` (NOT a `.spec.ts` — imports `@mastra/core`; mirrors
        `approval-gate-step.harness.ts`): a throwaway workflow whose gate step delegates to
        `suspendForApproval` with `onSuspend` posting to a **stub TrackerAdapter** and `onResolve`
        appending to a temp report. Assert IV1 (resume round-trip), IV2 (one comment / throwing adapter
        still suspends / upsert), IV3 (report + approvalLog row), IV4 (injected token absent from
        state/snapshot/comment/report), IV5 (gate-unset = no comment, no rows). [Source:
        approval-gate-step.harness.ts:1-69]
  - [x] Run `tsc --noEmit` (IV5) and `npm test` (the strip-types runner picks up the new
        `approval-transport.spec.ts` + extended `implementation-report.spec.ts`).

- [x] **Task 6: Confirm the autonomous baseline + spine are untouched** (AC: 5, IV5)
  - [x] Verify `src/mastra/index.ts` and every spine step are byte-identical to HEAD **except** the two
        already-merged gate steps retrofitted in Task 7 (`finalise-step.ts`, `on-halt-gate-step.ts`). The
        remaining edits are additive: `approval-transport.ts`/spec, the optional opts on
        `approval-gate-step.ts`, the additive `tracker-hooks.ts` exports, the additive
        `implementation-report.ts` section/function. [Source: epic.13 §Epic-wide IV; story.13.2 IV3 precedent]

- [x] **Task 7: Retrofit the transport + audit closures into the merged 13.3/13.4 gate steps** (AC: 1, 2, 3)
  - [x] **Pre-finalise gate (13.3)** — in `src/mastra/workflows/develop-story/steps/finalise-step.ts`
        (already calls `suspendForApproval` at `:47` with `requestContext` + `reportPath` in scope), pass
        `onSuspend` (build the comment via `renderApprovalRequestComment`, post through `postPRCommentHook`
        / `postIssueCommentHook` against `resolveTrackerAdapter(requestContext)`, marker
        `TRACKER_MARKERS.approvalRequested`) and `onResolve` (append via `appendApprovalDecisions` +
        `renderApprovalDecisionRows`). [Source: finalise-step.ts:44-98]
  - [x] **On-halt gate (13.4)** — apply the same `onSuspend`/`onResolve` seam to `suspendOnHalt` in
        `src/mastra/workflows/develop-story/on-halt-gate-step.ts` (mirrors `suspendForApproval`); the
        issue-comment hook is used when no PR ref exists. **Scope note:** the three production callers
        (`qa-loop-body-step.ts`, `develop-loop-body-step.ts`) are kept **byte-identical** per Task 6's hard
        constraint, so the on-halt seam is proven via the harness (Scenario 4) and ready for caller opt-in
        — wiring it into those loop-body steps is deferred to avoid violating Task 6. The 13.3 pre-finalise
        gate fires in production. [Source: on-halt-gate-step.ts; Task 6 byte-identical constraint]
  - [x] Re-run both gates' harnesses (`pre-finalise-gate.harness.ts`, `on-halt-gate-step.harness.ts`) to
        confirm the retrofit is non-blocking and gate-unset stays a no-op (AC5/IV5). The on-halt harness
        gains Scenario 4 proving `onSuspend` posts one issue comment and `onResolve` appends an on-halt
        `## Approvals` row.

## Dev Notes

### Previous Story Insights

- **Story 13.2 already built the durable suspend/resolve core** this story decorates:
  `suspendForApproval` (`approval-gate-step.ts`) sets `state.suspendedFor='approval'` +
  `state.pendingApproval` on the first pass and appends to `state.approvalLog` on the resume pass; the
  pure `approval-decision.ts` holds `resolveApprovalOutcome`, the `{ decision, note? }`
  `approvalResumeSchema`, and the immutable `appendApprovalLog`/`buildPendingApproval` reducers. This
  story adds **transport** (surface the pending request) + **audit report** (render the resolved trail) —
  it does **not** re-implement suspend, resume, or the `approvalLog` append. [Source:
  approval-gate-step.ts:50-85; approval-decision.ts:60-103]
- **The `approval-gate-step.harness.ts` template is the verification model**: a throwaway workflow with
  the real `developStoryStateSchema`, a real `Mastra` + `LibSQLStore`, resumed via the production
  `resumeDevelopStoryRun` entrypoint. Story 13.5's harness mirrors it (and reuses the warm-tree seeding +
  exec-log pattern). [Source: approval-gate-step.harness.ts:1-69]
- **`@mastra/core 1.38.0` API shape (Story 12.5 spike):** runs are `workflow.createRun({ runId })` (async)
  → `run.resume({ requestContext, resumeData })`; `bail()` early-finishes as resume `status: 'success'`
  (not `'bailed'`) per the 13.2 develop notes. **The CLI `mastra api` resume verb was NOT verified by the
  12.5 spike** (runtime workspace/`requestContext`-across-resume shape deferred to a global-Epic-6 spike
  extension) — so this story's transport MVP is **Studio + programmatic `run.resume()` only**; do not
  assume or wire a CLI resume verb. [Source: story.12.5 implementation report; story.13.2 implementation
  report "deny scenario" note; epic.13 §Story 13.5 IV caveat]

### Data Models

- **`state.pendingApproval`** = `{ gate: approvalGateEnum, payload: unknown, requestedAt: string }`
  (optional). The transport renders FROM this; `payload` is built lazily by the gate's `buildPayload` and
  is contractually **gate-context-only** (DoD summary, PR URL, questions — never a token, NFR8). [Source:
  state.ts:247-254; approval-gate-step.ts:30-31,58-67]
- **`state.approvalLog`** = `{ gate, decision: string, at: string, by?: string }[]` (default `[]`). The
  audit-report surface renders these rows; `by` is the approver identity the transport supplies (Story
  13.2 already threads `opts.approver` → `resolveApprovalOutcome({ by })`). [Source: state.ts:255-265;
  approval-decision.ts:45-50,86-103]
  - **MVP identity caveat:** the MVP transport (Mastra Studio + `run.resume()`) carries **no identity
    channel** — `approvalResumeSchema` is `{ decision, note? }` only — so `by` is **always absent for the
    MVP surface** unless the concrete gate sets `opts.approver` (or a future identity-bearing transport
    supplies one). AC3/IV3 therefore treat `by` as optional; QA must not expect a populated `by` from the
    MVP Studio/`run.resume()` path. [Source: approval-decision.ts:22-25 approvalResumeSchema; AC3]
- **`state.suspendedFor`** = `'durability' | 'approval'` (optional). `'approval'` is the discriminator the
  resume-detector (Story 13.6) keys on to re-present; this story only reads it for transport messaging.
  [Source: state.ts:243-246]

### API Specifications

- **`TrackerAdapter`** (Epic 8, Story 8.1) — the provider-agnostic seam. Relevant methods:
  `postPRComment({ pr, marker, body })` and `postIssueComment({ issueRef, marker, body })` — both
  **marker-keyed upserts** (a second call with the same marker edits in place, never duplicates). The
  `noTrackerAdapter` log-only default ships when no provider/token resolves. [Source:
  tracker-adapter.ts:51-109,131-132]
- **`tracker-hooks.ts`** — the non-blocking, exactly-once stage-hook seam (FR16). Every hook wraps one
  adapter call in `nonBlocking(fn, log, ctx, fallback)` (`with-retry.ts`), which logs-and-returns on any
  throw and **never logs the token**. `resolveTrackerAdapter(requestContext)` centralises reading the
  published adapter (or the log-only fallback). This story adds `postIssueCommentHook` (the adapter method
  exists but is unwrapped) + the `approvalRequested` marker. [Source: tracker-hooks.ts:1-82;
  with-retry.ts:43-55]
- **`implementation-report.ts`** — the audit report. `appendToSection(content, heading, lines)` appends
  under a `## {heading}` and **skips silently if the section is missing** ("never throw on an audit
  append"). New `## Approvals` section + `appendApprovalDecisions` follow the `appendStageTransition`
  shape. The module is relative-import-free (only `node:` builtins, all I/O injectable) → strip-types-safe
  with a co-located spec. [Source: implementation-report.ts:1-7,171-218]

### Design decision — transport seam: optional callbacks on the primitive

`suspendForApproval` (Story 13.2) is the single place that knows "this is the suspend pass" vs "this is
the resume pass" — so it is the natural seam to fire transport (on suspend) and audit (on resume). Rather
than re-derive that distinction in every concrete gate, extend `ApprovalGateOpts` with two **optional**
async callbacks:

- `onSuspend(pending)` — fired after the first-pass `setState`, with the just-built `pendingApproval`. The
  concrete gate's closure renders the comment (`renderApprovalRequestComment`) and posts it via the
  non-blocking hook. Because it is non-blocking, a tracker failure cannot abort the suspend (FR16).
- `onResolve(outcome)` — fired after the resume-pass `setState`, with the `ApprovalOutcome`. The closure
  appends the decision row to the report (`appendApprovalDecisions`).

When both are absent the function is **byte-identical** to the accepted Story 13.2 behaviour, so the
existing `approval-gate-step.harness.ts` and the autonomous baseline are preserved. The closures (which
need `requestContext` for the adapter and `state.reportPath` for the report) are built by the concrete
gate steps. Because 13.3 (`finalise-step.ts`) and 13.4 (`on-halt-gate-step.ts`) are **already merged**,
this story also **retrofits** those closures into them (Task 7) so transport + audit actually fire in
production — it is not left as dead seam. New gates (13.7/13.8) build their own closures against the same
seam. [Source: approval-gate-step.ts:28-85; finalise-step.ts:44-98; on-halt-gate-step.ts; epic.13 §Story
13.5 "overlay onto working gates"]

### NFR8 — no-secret-leak boundary

Three independent guarantees keep a resolved token out of the audit trail: (1) **payload discipline** —
`buildPayload`/`pendingApproval` carry gate context only (the 13.2 contract), so `renderApprovalRequestComment`
has no token to render; (2) **`nonBlocking` never logs the token** — only the error message
(`with-retry.ts:36`); (3) **`Observability` auto-applies `SensitiveDataFilter`** (`sensitiveDataFilter`
defaults to `true`) over every trace/span (`index.ts:77-88`). The harness asserts (1) directly by
threading a fake secret through the run and proving it is absent from state, snapshot, the rendered
comment, and the report. [Source: index.ts:77-88; with-retry.ts:33-55; epic.13 §Risk Mitigation (e)]

### Flow

```yaml
title: Story 13.5 — Approval transport + audit
type: sequenceDiagram
assumptions: >
  Decorates the Story 13.2 suspend/resolve primitive with an optional, non-blocking tracker comment on
  suspend and an audit-report row on resume. Studio + run.resume() is the MVP surface (no CLI verb). With
  no gate active nothing suspends, so neither callback fires (FR19 baseline). NFR8: payload is
  gate-context-only, so no token is ever rendered or logged.
```

```mermaid
sequenceDiagram
    actor Op as Operator
    participant Gate as Concrete gate step (13.3/13.4)
    participant Prim as suspendForApproval (13.2)
    participant Tr as TrackerAdapter (Epic 8, optional)
    participant Rep as Implementation report
    participant Eng as Mastra engine / Studio

    Gate->>Prim: suspendForApproval(ctx, { gate, buildPayload, onSuspend, onResolve })
    Note over Prim: first pass (no resumeData)
    Prim->>Prim: setState(suspendedFor='approval', pendingApproval)
    Prim->>Tr: onSuspend → postPR/IssueCommentHook (non-blocking, marker-keyed)
    Tr-->>Op: approval request comment on PR/issue
    Prim->>Eng: suspend(payload, { resumeLabel })
    Eng-->>Op: suspended-run UI (Studio)
    Op->>Eng: run.resume({ requestContext, resumeData:{ decision, note? } })
    Eng->>Prim: resume pass (resumeData present)
    Prim->>Prim: resolveApprovalOutcome + setState(approvalLog += entry)
    Prim->>Rep: onResolve → appendApprovalDecisions(## Approvals)
    Prim-->>Gate: ApprovalOutcome (proceed | teardown)
```

**Architectural assumptions:** the optional `onSuspend`/`onResolve` callbacks are the only behavioural
change to the 13.2 primitive and are no-ops when absent, so the autonomous path is untouched. The tracker
comment is best-effort (non-blocking) and marker-keyed, so a resumed/re-entered suspend upserts the same
comment rather than spamming duplicates.

### File Locations

- **New** `src/mastra/workflows/develop-story/approval-transport.ts` — pure render helpers
  (strip-types-safe; co-locates with `approval-decision.ts` / `approval-gate-step.ts`, the other 13.x
  workflow modules). [Source: approval-decision.ts:1-11 placement precedent]
- **New** `src/mastra/workflows/develop-story/approval-transport.spec.ts` — co-located unit spec (1:1 with
  source; `.spec.ts` suffix, no `__tests__/`). [Source: test-co-location-enforcer; approval-gates.spec.ts]
- **New** `src/mastra/workflows/develop-story/approval-transport.harness.ts` — `@mastra/core`-importing
  end-to-end harness (NOT a spec; mirrors `approval-gate-step.harness.ts`). [Source:
  approval-gate-step.harness.ts:1-24]
- **Edit (additive)** `src/mastra/workflows/develop-story/approval-gate-step.ts` — optional
  `onSuspend`/`onResolve` on `ApprovalGateOpts`. [Source: approval-gate-step.ts:28-85]
- **Edit (additive)** `src/mastra/tools/develop-story/tracker/tracker-hooks.ts` — `approvalRequested`
  marker + `postIssueCommentHook`. [Source: tracker-hooks.ts:25-64]
- **Edit (additive)** `src/mastra/tools/develop-story/implementation-report.ts` (+ `.spec.ts`) — `##
  Approvals` section + `appendApprovalDecisions`. [Source: implementation-report.ts:53-218]
- **Edit (retrofit, Task 7)** `src/mastra/workflows/develop-story/steps/finalise-step.ts` — pass
  `onSuspend`/`onResolve` closures to the existing `suspendForApproval` call (13.3 pre-finalise gate).
  [Source: finalise-step.ts:44-98]
- **Edit (retrofit, Task 7)** `src/mastra/workflows/develop-story/on-halt-gate-step.ts` — same closures on
  the on-halt suspend variant (13.4). [Source: on-halt-gate-step.ts]
- **Directory note:** the pure module + hooks are strip-types-safe and co-located with their specs; only
  the `*.harness.ts` imports `@mastra/core` (skipped by the `npm test` strip-types runner). [Source:
  project memory — test-runner-strip-types-constraints]

### Testing Requirements

- **Dual testing strategy** — co-located `.spec.ts` for the strip-types-safe modules
  (`approval-transport.spec.ts`, extended `implementation-report.spec.ts`) run under `npm test`
  (`node --experimental-strip-types --test`); the `@mastra/core`-importing `approval-transport.harness.ts`
  runs via `tsx` and is excluded from `npm test`. [Source: project memory —
  test-runner-strip-types-constraints; testing-setup-shared]
- **Unit (spec):** `renderApprovalRequestComment` includes the gate name + resume label and EXCLUDES an
  injected fake-secret; `renderApprovalDecisionRows` renders `by` only when present;
  `appendApprovalDecisions` writes under `## Approvals` and is a safe no-op when the section is absent.
- **Harness (IV1-IV5):** suspend → stub-adapter comment + temp-report row → `run.resume` round-trip;
  throwing adapter still leaves the run suspended; gate-unset = no comment / no rows; injected token
  absent from state/snapshot/comment/report.
- **Coverage:** transport + audit are observability-adjacent (not financial/crypto) — standard coverage;
  no elevated threshold cited in testing-strategy for this surface. [Source: testing-strategy — no
  specific guidance found for transport surfaces; default coverage applies]

### Manual Testing Steps

> Headless workflow — "manual" verification is running the harness + Studio, not a GUI walkthrough.

**Prerequisites:**
- Repo built; `node_modules/.bin/tsx` available.
- (Optional, for the live Studio check) `mastra dev` running so the suspended run surfaces in the
  suspended-run UI. [Source: project memory — mastra-dev-storage-paths]

**Verification Steps:**
- **AC1 / IV1:** `node_modules/.bin/tsx src/mastra/workflows/develop-story/approval-transport.harness.ts`
  → expect the suspend assertion (`status: 'suspended'`, `pendingApproval` set) then the approve
  `run.resume` reaching `status: 'success'`.
- **AC2 / IV2:** harness asserts exactly one stub-adapter comment on suspend; the throwing-adapter case
  still leaves the run suspended (printed PASS).
- **AC3 / IV3:** harness asserts the temp report's `## Approvals` section gains the decision row and
  `approvalLog` has the matching entry.
- **AC4 / IV4:** harness asserts the injected fake secret is absent from the serialized state, snapshot,
  rendered comment, and report text.
- **AC5 / IV5:** `npx tsc --noEmit` exits 0; a gate-unset harness branch writes no comment and no
  `## Approvals` rows; `git diff --stat` shows `src/mastra/index.ts` + spine steps unchanged.
- **(Optional live)** in Studio, open the suspended run, confirm the `resumeLabel` + payload render and
  resume with `{ decision: 'approve' }`.

**Edge Cases / Key Risks:**
- A re-entered/resumed suspend must **upsert** the same approval comment (stable marker), not post a
  duplicate — assert the marker is constant.
- The tracker callback must be **non-blocking**: a thrown adapter error must not propagate out of
  `suspendForApproval` (FR16). The harness's throwing-adapter case is the guard.

### Rollback Plan

- **What to revert:** the single feat commit. All changes are additive: revert `approval-transport.ts`
  (+spec/harness), the optional `onSuspend`/`onResolve` opts on `approval-gate-step.ts`, the additive
  `tracker-hooks.ts` exports, the additive `implementation-report.ts` section/function, and the Task-7
  retrofit closures in `finalise-step.ts` / `on-halt-gate-step.ts` (reverting these just drops the optional
  callbacks — the gates fall back to their merged byte-identical 13.3/13.4 behaviour).
- **Revert steps:** `git revert <commit>` (or drop the PR). No migration, no data mutation, no store/
  schema change — the four approval State fields predate this story (Epic 12). [Source: epic.13 §Rollback]
- **Impact of rollback:** suspended approvals lose the optional tracker comment + the `## Approvals`
  report section; the durable suspend/resume + `approvalLog` (Story 13.2) is unaffected — supervision
  still works via Studio/`run.resume()`.
- **Rollback complexity:** Simple (revert PR) — no irreversible side-effects.

### Technical Constraints

- **`@mastra/core ^1.38.0`** — `workflow.createRun()` async, `run.resume({ requestContext, resumeData })`
  (the production `resumeDevelopStoryRun` entrypoint shape — `resume-run.ts:40,49-51`; no `step` arg in
  this path); no CLI resume verb assumed (12.5 caveat). [Source: story.12.5 implementation report;
  resume-run.ts:40-51]
- **FR16 non-blocking transport** — every tracker call goes through `nonBlocking`; a failure logs-and-
  continues, never aborts the suspend. [Source: with-retry.ts:33-55; tracker-hooks.ts:1-8]
- **NFR8/NFR10 no-secret-leak** — payload is gate-context-only; `SensitiveDataFilter` is auto-applied;
  `nonBlocking` never logs the token. [Source: index.ts:77-88; with-retry.ts:36]
- **FR19/FR24 autonomous baseline** — opts absent ⇒ byte-identical 13.2 behaviour; no gate active ⇒ no
  suspend, no transport, no audit row. [Source: epic.13 §Compatibility Requirements]
- **Strip-types module shape** — pure module + hooks import `zod`/`node:`/type-only only; no runtime
  sibling `.ts` resolution. [Source: project memory — test-runner-strip-types-constraints]

## Change Log

| Date | Version | Description | Author |
|------|---------|-------------|--------|
| 2026-06-11 | 1.0 | Initial draft created by Scrum Master | SM Agent |
| 2026-06-12 | 1.1 | Review fixes: standardise `run.resume({ requestContext, resumeData })`; add Task 7 retrofit of transport/audit closures into merged 13.3/13.4 gates; clarify MVP `by`-identity is absent | Review-Story |
| 2026-06-12 | 1.2 | Review passed (9/10) — status promoted to Ready for Development | Review-Story |
| 2026-06-12 | 1.3 | Synced body + status to GitHub issue #140; review summary comment posted | Review-Story |
| 2026-06-12 | 2.0 | Implemented all 7 tasks (pure transport module + spec, tracker-hooks seam, `## Approvals` report surface, optional gate callbacks, IV1-5 harness, baseline guard, 13.3/13.4 retrofit). tsc clean, npm test 625 checks pass, 4 harnesses pass. Status → Ready for Review | Dev Agent (develop-story) |

## Dev Agent Record

### Agent Model Used

Opus 4.8 (1M context) — via `/develop-story` automated pipeline.

### Implementation Summary

Shipped the approval-transport + audit overlay on the Story-13.2 suspend/resolve primitive as seven
additive changes:

1. **Pure render module** (`approval-transport.ts`) — `renderApprovalRequestComment` (pendingApproval →
   Markdown comment, gate context only, no token channel) and `renderApprovalDecisionRows`
   (`ApprovalLogEntry[]` → `## Approvals` bullet rows, `by` only when present), plus the stable
   `APPROVAL_REQUEST_MARKER`. zod/type-only imports → strip-types-safe with a co-located spec (7 tests).
2. **Tracker-hooks seam** — added the `approvalRequested` marker to `TRACKER_MARKERS` and `postIssueCommentHook`
   (the no-PR fallback, mirroring `postPRCommentHook`; the adapter method already existed, now non-blocking-wrapped).
3. **Audit-report surface** — `## Approvals` section in `reportSkeleton` + `appendApprovalDecisions({ reportPath, rows })`
   (takes pre-rendered rows to keep `implementation-report.ts` approval-domain-free; safe no-op on missing
   section / empty rows). 3 new spec tests + skeleton assertion.
4. **Optional callbacks on the primitive** — `onSuspend?(pending)` / `onResolve?(outcome)` on `ApprovalGateOpts`,
   fired after the respective `setState`. Absent ⇒ byte-identical 13.2 behaviour.
5. **Verification harness** (`approval-transport.harness.ts`) — proves IV1–IV5 end-to-end on a real Mastra +
   LibSQLStore via `resumeDevelopStoryRun`: suspend→comment→resume round-trip, exactly-one-comment + marker
   upsert + throwing-adapter-still-suspends (FR16), `## Approvals` row + approvalLog entry, no-token-leak
   (state/snapshot/comment/report), gate-unset no-op.
6. **Baseline guard** — `src/mastra/index.ts` and all loop-body spine steps confirmed byte-identical to HEAD;
   only `finalise-step.ts` + `on-halt-gate-step.ts` changed among spine/gate files.
7. **Production retrofit** — `finalise-step.ts` (13.3 pre-finalise gate) now wires real `onSuspend`/`onResolve`
   closures (PR comment when `state.prUrl` set, else issue comment; report append on resume) — fires in
   production. `on-halt-gate-step.ts` (13.4) gained the same `onSuspend`/`onResolve` seam on `suspendOnHalt`,
   proven via the extended on-halt harness (Scenario 4: issue-comment + on-halt `## Approvals` row).

### Completion Notes

- **All validation green:** `tsc --noEmit` clean (IV5); `npm test` 625 checks pass (new `approval-transport.spec.ts`
  + extended `implementation-report.spec.ts`); all four harnesses pass (`approval-transport`, `approval-gate-step`,
  `pre-finalise-gate`, `on-halt-gate-step` — the latter three are regression/byte-compat checks).
- **NFR8 no-leak** is verified by threading a fake secret through the harness run and asserting its absence from
  the serialized state, the suspend snapshot, the rendered comment, and the report.
- **Scope decision (Task 7, on-halt production wiring):** Task 6 mandates the loop-body spine steps
  (`qa-loop-body-step.ts`, `develop-loop-body-step.ts`) stay byte-identical to HEAD. Those are the only production
  callers of `suspendOnHalt`. Wiring real closures into them would violate that constraint, so the on-halt seam is
  added to `on-halt-gate-step.ts` and proven via the harness (the seam's caller for verification) — it is ready for
  caller opt-in (consistent with "new gates 13.7/13.8 build their own closures against the same seam"). The **13.3
  pre-finalise gate fires the transport + audit in production** (`finalise-step.ts` is explicitly retrofittable per
  Task 6). This is the conservative reading that satisfies both Task 6 and Task 7.
- **MVP `by` identity** is absent for the Studio/`run.resume()` surface (`approvalResumeSchema` carries no identity
  channel) — AC3/IV3 treat `by` as optional, as the story specifies.

### File List

**New:**
- `src/mastra/workflows/develop-story/approval-transport.ts`
- `src/mastra/workflows/develop-story/approval-transport.spec.ts`
- `src/mastra/workflows/develop-story/approval-transport.harness.ts`

**Modified (additive):**
- `src/mastra/tools/develop-story/tracker/tracker-hooks.ts` (`approvalRequested` marker + `postIssueCommentHook`)
- `src/mastra/tools/develop-story/implementation-report.ts` (`## Approvals` section + `appendApprovalDecisions`)
- `src/mastra/tools/develop-story/implementation-report.spec.ts` (skeleton assertion + 3 `appendApprovalDecisions` tests)
- `src/mastra/workflows/develop-story/approval-gate-step.ts` (optional `onSuspend`/`onResolve` on `ApprovalGateOpts`)
- `src/mastra/workflows/develop-story/on-halt-gate-step.ts` (optional `onSuspend`/`onResolve` on `suspendOnHalt`)
- `src/mastra/workflows/develop-story/on-halt-gate-step.harness.ts` (Scenario 4 — proves the 13.5 seam)
- `src/mastra/workflows/develop-story/steps/finalise-step.ts` (Task 7 retrofit — real transport + audit closures)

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
**Quality Score**: 100/100
**Gate Decision**: PASS

### QA Report

- **Full Report**: [story.13.5.qa.1.approval-transport-and-audit.md](./story.13.5.qa.1.approval-transport-and-audit.md)
- **Gate File**: [story.13.5.gate.1.approval-transport-and-audit.yml](./story.13.5.gate.1.approval-transport-and-audit.yml)

### Test Coverage Summary

- **Acceptance Criteria Tested**: 5/5 (+ 5/5 Integration Verifications)
- **Tests Executed**: `tsc --noEmit` clean, `npm test` 625 checks, 4 `tsx` harnesses
- **Critical Issues**: 0
- **NFR Status**: Security: PASS, Performance: PASS, Reliability: PASS, Maintainability: PASS

### Key Findings

No issues identified. NFR8 no-secret-leak independently verified via harness; autonomous baseline byte-identical to HEAD (Task 6); fully additive, strip-types-safe implementation with co-located specs + 5-scenario verification harness.

## Bug Reports

### Open Bugs

[No open bugs]

### In QA Verification

[No bugs in verification]

### Closed Bugs

[No closed bugs]
