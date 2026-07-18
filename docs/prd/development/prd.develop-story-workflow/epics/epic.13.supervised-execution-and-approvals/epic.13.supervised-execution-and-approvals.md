---
epic_number: 13
title: "Supervised Execution & Approvals"
domain: "development"
status: "✅ Complete"
priority: "Medium"
estimated_stories: 8
created: 2026-06-05
target_completion: 2026-09-11
completed: 2026-06-12
prd_source: "docs/prd/development/prd.develop-story-workflow/prd.develop-story-workflow.md"
github_issue: 49
last_reviewed: 2026-06-12
---

# Epic 13: Supervised Execution & Approvals - Brownfield Enhancement

> **Numbering note:** This epic is the `develop-story-workflow` PRD's **relative Epic 7** — the
> optional human-in-the-loop layer that lets an operator opt a run into supervised execution without
> losing the autonomous default for everything else. The PRD lists its epics in **relative dependency
> order** (Epic 0…7) but now carries each epic's **globally-unique** registry number in its own headers
> and story IDs — the PRD body files this work as **Epic 13** with **Stories 13.1–13.8** (`prd.develop-story-workflow.md`
> "Epic numbering" note + the globalized Epic 13 breakdown); the PRD-relative IDs survive only in the
> PRD's Change Log rows and in this epic's Stories-Overview `PRD ref` column for traceability. The next
> available global number at generation time was **13**, so relative *Epic 7* is filed here as **Epic 13**
> and its relative Stories *7.1–7.8* are filed as Stories **13.1–13.8** (matching the PRD body; the `PRD
> ref` column's 7.x is the *relative* ID — global **Epic 7** is the separate Deterministic Tool Layer
> epic). This is the **last** of the PRD's eight epics to be
> generated; the other seven were filed earlier — relative Epic 0 → global **Epic 6** (Workspace
> Provisioning), Epic 1 → global **Epic 12** (Workflow Foundation & State Model), Epic 2 → global
> **Epic 7** (Deterministic Tool Layer), Epic 3 → global **Epic 8** (Tracker Integration Adapter),
> Epic 4 → global **Epic 9** (Functional Agents), Epic 5 → global **Epic 10** (Control Flow & Loops),
> and Epic 6 → global **Epic 11** (Resume, Durability & Observability). Global numbers track generation
> order, not relative/pipeline order, so all cross-references below use the **global** number.

## Epic Goal

Add an **optional, strictly-additive** human-in-the-loop layer to the `developStoryWorkflow`: an opt-in
`approvalGates` run-input field and an extensible gate registry that let an operator supervise
high-consequence steps — restoring the source skills' review and QA clarifying-question interviews
(including attributable waiver approval), pausing before the irreversible finalise side-effects, and
turning terminal HALTs into an awaited human decision — all reusing the durability suspend/resume +
audit machinery, while **a run with no gates configured reproduces the fully-autonomous happy path
(FR19) exactly**.

## Epic Description

**Existing System Context:**

- Current relevant functionality: `syntact` is a working Mastra application (ESM, Node ≥22.13,
  `@mastra/core ^1.38.0`, `zod ^4`). As of HEAD the upstream epics have been built, so the composition
  root (`src/mastra/index.ts`) now registers the **`developStoryWorkflow` spine** (`workflows:
  { developStoryWorkflow }`) alongside the functional agents — `weatherAgent` (which carries the
  `weather-tool`), plus `reviewAgent` / `developAgent` / `qaStoryAgent` / `qaFixAgent` / `finaliseAgent`
  / `commitAgent` and the Story-9.7 analysis agents — the two scorers (`weatherScorer`,
  `answerRelevancyScorer`), a composite LibSQL+DuckDB store, `PinoLogger`, `Observability`, and
  `MastraEditor`. **Epic 12 (✅ Complete) has already typed the four approval State fields on the
  workflow's `stateSchema`** (`approvalGates`, `suspendedFor`, `pendingApproval`, `approvalLog` —
  `state.ts:239-265`) and the `approvalGates` input field (`input-schema.ts:35`), explicitly reserving
  the suspend/resume *behaviour* for this epic. This epic layers the opt-in supervision **behaviour**
  onto that now-built, durable spine. (Where the stories say "existing workflows unaffected", read it as
  *the `weatherAgent` path and the autonomous `developStoryWorkflow` happy-path stay unaffected* —
  `developStoryWorkflow` is itself the registered workflow this epic extends.)
- Technology stack: Mastra native **step-level** `suspend()` / `run.resume()` with a per-step
  `resumeSchema`, `bail()` for deny/abort, `resumeLabel` for the suspended-run UI, and `structuredOutput`
  on the review/QA agents for the question/answer gates. The HITL seam is the workflow step's native
  `suspend()` / `run.resume()` — **NOT** tool-level `requireApproval`, which only fires on
  agent-initiated tool calls and does not apply here because every consequential side-effect runs in
  deterministic step code (Epic 9 global). All required operators (`suspend` / `run.resume` /
  `resumeSchema` / `bail` / `resumeLabel`, agent `structuredOutput`, `options.onError` / `onFinish`)
  were verified present and compatibly shaped against `@mastra/core 1.38.0` (relative Story 1.5 →
  global Story 12.5; runs are created via `workflow.createRun()` — async). TS strict / ES2022 / bundler.
- Integration points: this epic **depends on** the workflow skeleton + `stateSchema` of **Epic 12**
  (global; the spine and the four approval State fields ride its `stateSchema`), the loops/HALT points
  of **Epic 10** (global; the bound-breach / alignment / high-risk HALT sites the `on-halt` gate
  suspends on, FR26), and the suspend/resume + re-materialize + audit-report machinery of **Epic 11**
  (global; approval pauses reuse it wholesale, FR12/FR12a/FR23/NFR7). It **reuses Epic 8** (global; the
  `TrackerAdapter`) to optionally surface an approval request as a PR/issue comment, and consumes the
  **structured-clarifications + gate-clarity outputs** the `reviewAgent` / `qaStoryAgent` / `qaFixAgent`
  of **Epic 9** (global; Stories 9.1 / 9.3 / 9.4) already emit. The preserved-halt snapshot the resume-
  detector of **Epic 11** recognizes (D2/FR26, `on-halt` unset) is the same one this epic's `on-halt`
  gate suspends on when set.

**Enhancement Details:**

- What's being added/changed: the `approvalGates` input field + gate registry + four State Model
  approval fields (Story 13.1); a reusable step-`suspend()` / `resumeSchema` gate primitive with
  deny→`bail()` teardown and an `approvalLog` append (Story 13.2); the four shipped gates — the
  `pre-finalise` approve/deny gate before the irreversible finalise side-effects (Story 13.3), the
  `on-halt` HALT→suspend-for-decision gate (Story 13.4), and the two question/answer gates
  `review-clarifications` (Story 13.7) and `qa-clarifications` including attributable waiver approval
  (Story 13.8); the approval transport + audit surface (Studio / `run.resume()` MVP, optional tracker
  comment — Story 13.5); and deny/abort teardown + resume-detector awareness so a resumed approval
  suspend is re-presented rather than skipped (Story 13.6).
- How it integrates: purely **additive** to `src/mastra/index.ts` — no rewrite of the existing
  `weatherAgent`, scorers, the one existing tool, or the composition; **no new database entities** — the
  four approval State fields ride the existing `stateSchema` and approval suspends reuse the existing
  LibSQL snapshot store (CR2/NFR6) with no migration. Every gate is opt-in: an empty/absent
  `approvalGates` adds **no** happy-path branching and **no** latency (FR24), so the autonomous baseline
  (FR19) is preserved bit-for-bit. Approval pauses compose with durability — they never clean up the
  per-run working dir (FR23) and re-materialize from `origin` on resume (FR12a), so a human may take
  hours or days to respond (NFR10). Every decision (and, where the transport supplies it, the approver
  identity) is recorded in `approvalLog` and the audit report (NFR7), with no resolved secrets
  (NFR8/the existing `SensitiveDataFilter`).
- Success criteria: a default run (no gates) takes no suspend-for-approval path and matches the
  autonomous baseline; approve and deny fixtures round-trip through `suspend()` → `run.resume({ step,
  resumeData })`; a `pre-finalise` deny leaves the story un-accepted with the tracker untouched; an
  `on-halt`-set never-passing-QA fixture suspends at cycle 5 instead of terminating while a gate-unset
  fixture still terminates at the bound (NFR1 intact either way); a deny/abort leaves no working dir and
  no live sandbox; an approval-suspended run resumed in a fresh process re-materializes the clone and
  **re-presents** the pending approval rather than skipping it; a `review-clarifications` ambiguous-AC
  fixture suspends with batched questions whose answers reach the review report and the develop agent
  while a clean doc does not suspend; a `qa-clarifications` waiver resume yields `WAIVED` **only** with
  an approver identity + reason (and is rejected without them); and the resolved token never appears in
  state/snapshot/trace — all with existing workflows unaffected and `tsc --noEmit` clean.

## Stories Breakdown

**Epic Story Guidelines:**

- **User-Value First:** organized by the supervision capability each story delivers — the opt-in input
  + registry (13.1), the generic gate primitive (13.2), then the four concrete gates (13.3 pre-finalise,
  13.4 on-halt, 13.7 review-clarifications, 13.8 qa-clarifications), the transport/audit surface (13.5),
  and the deny/teardown + resume-detector wiring (13.6). Each is independently harness-verifiable
  against approve/deny fixtures.
- **No Forward Dependencies:** the stories layer in a risk-minimizing order — the input/registry and the
  generic gate primitive land first; every concrete gate is just an application of that primitive at a
  specific stage; transport and the deny/teardown + resume-detector wiring overlay onto working gates.
  No story depends on a later story in this epic; each is completable in sequence.
- **Incremental Technical Setup:** **no new database entities** — the four approval State fields
  (`approvalGates`, `suspendedFor`, `pendingApproval`, `approvalLog`) ride the existing `stateSchema`
  (Epic 12 global) and approval suspends reuse the existing LibSQL snapshot store with no migration
  (CR2/NFR6); the gate registry and the suspend wrapper are introduced only in the story that first
  needs them.

> **Scope note:** This epic carries **8 stories**, well above the `create-epic` 1–3-story guideline. It
> is transcribed faithfully from the already-approved, multi-epic `develop-story-workflow` PRD (which
> sized the work via `create-prd`), not authored as a fresh small enhancement — so the epic structure
> follows the PRD rather than the small-enhancement cap. The epic is **optional and strictly additive**:
> every story preserves the autonomous default (FR19) when its gate is unset.

### Stories Overview

| Story | PRD ref | Status      | Priority | Description                                                                |
| ----- | ------- | ----------- | -------- | -------------------------------------------------------------------------- |
| 13.1  | 7.1     | ✅ Complete | High     | `approvalGates` input + gate registry + four State fields                  |
| 13.2  | 7.2     | ✅ Complete | High     | Step-suspend gate primitive (`resumeSchema` + resume + deny→`bail`)        |
| 13.3  | 7.3     | ✅ Complete | Medium   | `pre-finalise` gate (suspend before accept / DoD-comment / tracker-close)  |
| 13.4  | 7.4     | ✅ Complete | Medium   | `on-halt` gate (HALT/escalation → suspend-for-decision)                    |
| 13.5  | 7.5     | ✅ Complete | Medium   | Approval transport (Studio / `run.resume()`, optional tracker) + audit     |
| 13.6  | 7.6     | ✅ Complete | Medium   | Deny/abort teardown + resume-detector awareness                            |
| 13.7  | 7.7     | ✅ Complete | Medium   | `review-clarifications` gate (restores the review interview, FR27)         |
| 13.8  | 7.8     | ✅ Complete | Medium   | `qa-clarifications` gate (restores the QA interview + waiver, FR28)        |

### Story 13.1: `approvalGates` input + gate registry + four State fields

As a framework operator,
I want to opt a run into approval gates,
So that I can supervise high-consequence steps without losing the autonomous default for everything else.

**Acceptance Criteria:**

**Given** the `developStoryWorkflow` `inputSchema` and `stateSchema` (Epic 12 global),
**When** the supervision layer is added,
**Then** the `inputSchema` carries `approvalGates: enum('review-clarifications','qa-clarifications','pre-finalise','on-halt')[]` (default `[]`),
**And** the four State Model approval fields (`approvalGates`, `suspendedFor`, `pendingApproval`, `approvalLog`) are added to the existing `stateSchema` (no new store, no migration — CR2/NFR6),
**And** a gate registry maps each gate name → the stage that owns it,
**And** an empty/absent `approvalGates` takes **no** approval path — the autonomous baseline (FR19) is preserved.

**Integration Verification:** a default run (no gates) takes no suspend-for-approval path and matches
the autonomous baseline; existing workflows unaffected; `tsc --noEmit` clean.

> **Note (pre-built schema — Epic 12):** The `approvalGates` input field
> (`src/mastra/workflows/develop-story/input-schema.ts:35`) and the four `stateSchema` approval fields
> (`src/mastra/workflows/develop-story/state.ts:239-265`) are **already typed by the now-complete Epic 12**,
> which deliberately reserved the behaviour for this epic ("TYPED here so Epic 13 attaches suspend/resume
> gate behaviour without re-shaping state. No Epic 12 step reads/writes these."). So this story's net-new
> work is to **verify** the pre-typed fields match the gate contract, **add the gate registry** (gate name →
> owning stage — not yet present in `src/`), and **wire** the input echo into state — **not** to re-add or
> re-shape the schema.

### Story 13.2: Step-suspend gate primitive (`resumeSchema` + resume + deny→`bail`)

As a workflow author,
I want a reusable wrapper that suspends an owning stage for approval and resolves the human's decision,
So that every concrete gate is a thin application of one audited, durability-safe primitive rather than bespoke per-stage code.

**Acceptance Criteria:**

**Given** the gate registry + State fields (Story 13.1),
**When** a gate is active on its owning stage,
**Then** the wrapper calls `suspend(payload, { resumeLabel })`, sets `state.suspendedFor='approval'` and `state.pendingApproval`, and validates `resumeData` against the step `resumeSchema` (`{ decision, note? }`),
**And** it proceeds on approve/continue and `bail()`/HALTs + tears down (FR23) on deny/abort,
**And** the decision is appended to `state.approvalLog` (FR24),
**And** the pause composes with FR12a/FR23 — the working dir is left intact, may be TTL-swept, and re-materializes from `origin` on resume (NFR10).

**Integration Verification:** approve and deny fixtures both round-trip through `suspend()` →
`run.resume({ step, resumeData })`; the working dir survives the pause and re-materializes on resume;
existing workflows unaffected; `tsc --noEmit` clean.

### Story 13.3: `pre-finalise` gate (FR25)

As a release supervisor,
I want the workflow to pause for my approval before it accepts the story, comments the DoD on the PR, and closes the tracker issue,
So that the one irreversible, outward-facing finalise step never fires without a human sign-off when I ask for one.

**Acceptance Criteria:**

**Given** `pre-finalise` in `approvalGates` and the finalise stage (FR10, Epic 9/10 global),
**When** finalise reaches its consequential side-effects,
**Then** the stage `suspend()`s **before** accept / DoD-PR-comment / tracker-close, with the DoD summary + PR URL in the suspend payload,
**And** an approve resume proceeds with the full FR10 path,
**And** a deny MUST HALT with the story **un-accepted** and **no** tracker side-effect.

**Integration Verification:** an approve fixture accepts the story and posts the DoD comment; a deny
fixture leaves the story un-accepted and the tracker untouched; a gate-unset run finalises
autonomously; existing workflows unaffected; `tsc --noEmit` clean.

### Story 13.4: `on-halt` gate (HALT/escalation → suspend-for-decision) (FR26)

As a framework operator,
I want a terminal HALT to actively await my `continue` / `abort` / `override` decision instead of just ending the run,
So that I can rescue a stuck run in place — while an unsupervised run still halts safely at its bound.

**Acceptance Criteria:**

**Given** `on-halt` in `approvalGates`,
**When** a terminal HALT/escalation condition fires — the develop-loop cap (FR6), the develop three-strikes blocker (FR7), the QA-loop cap and QA-loop halts (FR9), or the alignment-mismatch / high-risk gates (FR19),
**Then** the condition `suspend()`s for a `continue` / `abort` / `override` decision and actively awaits it instead of terminating,
**And** the escalation artifact is **still written** and travels as the suspend payload's context,
**And** with the gate **unset** (default), the condition ends the active run but per decision D2 still preserves the workflow snapshot + escalation artifact (FR23) so the run is resumable-from-halt-step on the next invocation,
**And** the loop bounds of NFR1 remain intact either way.

**Integration Verification:** a never-passing-QA fixture suspends at cycle 5 (instead of terminating)
and resumes per the decision; a gate-unset fixture still terminates at the bound and leaves a preserved
halt snapshot; existing workflows unaffected; `tsc --noEmit` clean.

### Story 13.5: Approval transport + audit

As a framework operator,
I want a suspended approval to surface where I can see and answer it, with the decision recorded,
So that supervision is operable and auditable without leaking secrets.

**Acceptance Criteria:**

**Given** a suspended approval (Story 13.2),
**When** a run is awaiting a decision,
**Then** the request surfaces via Mastra Studio (suspended-run UI) and programmatic `run.resume()` (MVP),
**And** **optionally** the Epic 8 (global) `TrackerAdapter` posts the request as a PR/issue comment (non-blocking, FR16),
**And** the decision — and the approver identity where the transport supplies it — is recorded in the audit report (NFR7) and `state.approvalLog`,
**And** no resolved secret ever appears in state/snapshot/trace (NFR8/`SensitiveDataFilter`/NFR10).

**Integration Verification:** a suspended run is resumable from Studio and `run.resume()`; the decision
appears in the report; the resolved token never appears in state/snapshot/trace; existing workflows
unaffected; `tsc --noEmit` clean. *(Verify the exact `mastra api` resume verb — and the suspend→resume
round-trip — in the Story 12.5 spike follow-up before relying on a CLI resume.)*

### Story 13.6: Deny/abort teardown + resume-detector awareness

As a workflow author,
I want a denied approval to clean up fully and a resumed approval-suspend to be re-presented rather than skipped,
So that supervision composes cleanly with durability instead of corrupting resume or leaking working dirs.

**Acceptance Criteria:**

**Given** the gate primitive (Story 13.2) and the resume-detector (FR13, Epic 11 global),
**When** an approval is denied/aborted, or an approval-suspended run is resumed in a fresh process,
**Then** a deny/abort triggers `bail()` + FR23 clean teardown (working dir removed, sandbox torn down),
**And** the resume-detector distinguishes an **approval** suspend (`suspendedFor='approval'` → re-present the pending approval) from a **durability** suspend (`'durability'` → continue silently),
**And** an approval-suspended run resumed cold first re-materializes the clone (FR12a) and **then** re-presents the pending approval rather than skipping it.

**Integration Verification:** a deny leaves no working dir and no live sandbox; an approval-suspended
run resumed in a fresh process re-materializes the clone and re-presents the pending approval; existing
workflows unaffected; `tsc --noEmit` clean.

### Story 13.7: `review-clarifications` gate — restores the review interview (FR27)

As a reviewer,
I want the workflow to ask me the same clarifying questions the interactive review skills ask (QP1–QP3),
So that ambiguities/conflicts/gaps are resolved before development burns iterations on a wrong assumption.

**Acceptance Criteria:**

**Given** `review-clarifications` in `approvalGates` and the `reviewAgent` (Epic 9 global, Story 9.1),
**When** the review stage (FR5) runs,
**Then** the `reviewAgent` emits its clarifications as **structured output** (`{ question, header, options: { label, description }[] }[]`, ≤3 batches of 1–4, preserving the source QP1→QP2→QP3 structure→technical→quality grouping),
**And** the stage `suspend()`s with the questions payload; the human's answers (`resumeData`, `resumeSchema`-validated) feed both the review recommendations/doc edits and the develop stage's context (FR6),
**And** a clean document (zero questions) proceeds **without** suspending (no spurious pause),
**And** answers are recorded in `approvalLog` + the audit report (NFR7/NFR10),
**And** with the gate unset, the review stage runs fully autonomously (FR19).

**Integration Verification:** a story fixture with an ambiguous AC suspends with ≥1 batched question
and, on answer, the resolved decision appears in the review report and is visible to the develop agent;
a clean-doc fixture does not suspend; a default run (no gate) takes the autonomous review path
unchanged; existing workflows unaffected; `tsc --noEmit` clean.

> **Note:** the `reviewAgent` (Epic 9 global, Story 9.1) already gains the structured-clarifications
> output mode this gate consumes; that output is produced regardless but only surfaced (suspended on)
> when the gate is active.

### Story 13.8: `qa-clarifications` gate — restores the QA interview + waiver approval (FR28)

As a QA reviewer,
I want the workflow to ask me the QA-loop's human-decision questions (risk context, severity/waiver/priority, fix approach) the source pauses for,
So that gate calls and fixes reflect my judgment instead of the agent's defaults — and so a waiver is a real, attributable human approval.

**Acceptance Criteria:**

**Given** `qa-clarifications` in `approvalGates` and the `qaStoryAgent` / `qaFixAgent` (Epic 9 global, Stories 9.3/9.4),
**When** the QA loop (FR9) runs,
**Then** the loop surfaces the agents' structured clarifications via `suspend()` at the **two** source points the consolidated `qaAgentOutputSchema` produces — (1) after the `qaStoryAgent` call, the qa-gate point covering the folded-together Phase-1 risk-context **and** ambiguous-gate questions (severity / **waiver** / priority) the single `out.clarifications` array carries, and (2) after the `qaFixAgent` call, the qa-fix Step-2a fix-approach ambiguity; answers (`resumeData`) feed the gate decision and the fix implementation,
**And** a **waiver** resume yields `WAIVED` **only** with an approver identity + reason, persisted in `approvalLog` + the audit report (NFR10); absent them the waiver is **rejected** and the gate stands,
**And** a deterministically-clear gate / no-ambiguity cycle proceeds **without** suspending,
**And** the gate is orthogonal to `on-halt` (FR26) and composes with it,
**And** with the gate unset, the QA loop runs fully autonomously (FR9/FR19) — qa-fix picks and records an approach rather than halting (the deliberate D1 divergence; the `truncated_count > 0` overflow halt of FR9 still fires unconditionally either way).

**Integration Verification:** a fixture with a HIGH-severity issue suspends at the gate and, on a waiver
resume (approver+reason), records `WAIVED` with the approver in the report and exits the loop; a waiver
resume *without* approver/reason is rejected and the gate stays FAIL; an ambiguous qa-fix fixture
suspends for approach choice and applies the chosen option; a clean PASS fixture does not suspend; a
default run (no gate) takes the autonomous QA path unchanged; existing workflows unaffected; `tsc
--noEmit` clean.

> **Note:** the `qaStoryAgent` / `qaFixAgent` (Epic 9 global, Stories 9.3/9.4) already gain the
> structured-clarifications + gate-clarity signal this gate consumes.

**Status Indicators**:

- ❌ Not Started
- 🔄 In Progress
- ⚠️ Blocked
- ✅ Complete

> **Epic-wide IV:** No story in this epic modifies existing behaviour or the autonomous baseline —
> additions only. With `approvalGates` empty/absent every story is a no-op on the happy path (FR19
> preserved exactly, no added latency); the four approval State fields ride the existing `stateSchema`
> and approval suspends reuse the existing LibSQL snapshot store with **no migration** (CR2/NFR6). Each
> story is harness-verified against approve/deny fixtures and existing workflows remain unaffected
> (`tsc --noEmit` clean). Approval pauses always compose with — and reuse — the Epic 11 (global)
> suspend/resume + re-materialize (FR12a) + audit machinery; no resolved secret ever reaches
> state/snapshot/trace (NFR8/NFR10).

## Story Flow

```yaml
---
title: Epic 13 — Supervised Execution & Approvals Value Stream
type: Value Stream (flowchart)
assumptions: >
  Strictly-additive opt-in supervision layered onto a durable pipeline. The approvalGates input +
  registry + four State fields (13.1) land first on the existing stateSchema (no migration, CR2/NFR6);
  the reusable step-suspend gate primitive (13.2, deny→bail + approvalLog) builds on it. Every concrete
  gate is a thin application of that primitive at a specific stage — pre-finalise (13.3) before the FR10
  side-effects, on-halt (13.4) at the Epic 10 (global) HALT sites, review-clarifications (13.7) on the
  FR5 review stage, qa-clarifications (13.8) inside the FR9 QA loop with attributable waiver. Transport
  + audit (13.5) and the deny/teardown + resume-detector awareness (13.6) overlay onto working gates,
  reusing Epic 8 (tracker, optional surface), Epic 9 (the agents' structured-clarifications output),
  and Epic 11 (suspend/resume + re-materialize + audit). With no gates set, the whole epic is a no-op
  (FR19 preserved). No story depends on a later one.
---
```

```mermaid
flowchart TD
    E12["Epic 12 (global) — Workflow Foundation<br/>skeleton + stateSchema"]
    E10["Epic 10 (global) — Control Flow & Loops<br/>HALT/escalation sites (FR6/FR7/FR9/FR19)"]
    E11["Epic 11 (global) — Resume, Durability & Observability<br/>suspend/resume + re-materialize + audit"]
    E9["Epic 9 (global) — Functional Agents<br/>review/QA structured-clarifications output"]
    E8["Epic 8 (global) — Tracker Adapter<br/>optional approval-comment surface"]

    S131["13.1 approvalGates input + registry<br/>+ 4 State fields (CR2/NFR6)"]
    S132["13.2 Step-suspend gate primitive<br/>resumeSchema + resume + deny→bail (FR24)"]
    S133["13.3 pre-finalise gate (FR25)<br/>suspend before accept/DoD/tracker-close"]
    S134["13.4 on-halt gate (FR26)<br/>HALT → continue/abort/override"]
    S137["13.7 review-clarifications gate (FR27)<br/>restores QP1–QP3 review interview"]
    S138["13.8 qa-clarifications gate (FR28)<br/>QA interview + attributable waiver"]
    S135["13.5 Approval transport + audit<br/>Studio / run.resume() + approvalLog"]
    S136["13.6 Deny/abort teardown<br/>+ resume-detector awareness"]

    E12 --> S131
    S131 --> S132
    E11 -.suspend/resume.-> S132
    S132 --> S133
    S132 --> S134
    S132 --> S137
    S132 --> S138
    E10 -.HALT sites.-> S134
    E9 -.structured clarifications.-> S137
    E9 -.structured clarifications.-> S138
    S133 --> S135
    S134 --> S135
    S137 --> S135
    S138 --> S135
    E8 -.optional comment surface.-> S135
    S135 --> S136
    E11 -.re-materialize on resume.-> S136
```

## Compatibility Requirements

- [x] Existing APIs remain unchanged — the supervision layer is wired additively; the `weatherAgent` /
      `weather-tool` / scorers / composite-store / `PinoLogger` / `Observability` / `MastraEditor`
      composition loads and runs unchanged.
- [x] Database schema changes backward compatible — **no new entities**; the four approval State fields
      ride the existing `stateSchema` and approval suspends reuse the existing LibSQL snapshot store with
      **no migration** (CR2/NFR6).
- [x] UI changes follow existing patterns — n/a (headless workflow); suspended approvals surface in
      Mastra Studio's suspended-run UI like any registered workflow.
- [x] Performance impact minimal — with no gates configured the layer adds **no** happy-path branching
      and **no** latency (FR24); approval pauses reuse the durability suspend/resume machinery (NFR10).
- [x] Autonomous default preserved — an empty/absent `approvalGates` reproduces the fully-autonomous
      happy path (FR19) exactly; every gate is opt-in.
- [x] Loop bounds preserved — the `on-halt` gate changes *active-suspend* vs *passive-halt*, never the
      NFR1 loop bounds (develop ≤5, QA ≤5).

## Risk Mitigation

- **Primary Risk:** a supervision seam that (a) leaks into the autonomous happy path — adding branching
  or latency when no gate is set; (b) fires the irreversible finalise side-effects (accept / DoD comment
  / tracker close) before a requested approval; (c) corrupts resume by skipping a re-presented approval
  or leaking a working dir on deny; (d) records a waiver as a real approval without an attributable
  approver; or (e) leaks a resolved secret into the approval audit trail.
- **Mitigation:** every gate is **opt-in** and a no-op when unset (FR24/FR19); the `pre-finalise` gate
  suspends **before** any finalise side-effect and a deny leaves the story un-accepted with the tracker
  untouched (FR25); deny/abort triggers `bail()` + FR23 clean teardown and the resume-detector
  re-presents an `suspendedFor='approval'` suspend rather than skipping it (Story 13.6/FR13); a waiver
  yields `WAIVED` **only** with an approver identity + reason and is otherwise rejected (FR28/NFR10);
  the `on-halt` gate preserves NFR1 loop bounds (only active-vs-passive halt differs); and the existing
  `SensitiveDataFilter` keeps resolved secrets out of state/snapshot/trace and the audit report
  (NFR8/NFR10).
- **Rollback Plan:** the epic is purely additive — remove the workflow registration in
  `src/mastra/index.ts` to revert to the prior composition, or simply ship with `approvalGates` empty to
  disable the entire layer at runtime; no existing shared state or store schema is touched, and the
  existing `weatherAgent` / composition is unaffected.

## Definition of Done

- [x] All 8 stories completed with acceptance criteria met
- [x] Existing functionality verified (`weatherAgent` + `weather-tool` + scorers + composition load/run
      unchanged; existing LibSQL store unmigrated; `tsc --noEmit` clean)
- [x] Integration points working correctly (a default run takes no approval path and matches the
      autonomous baseline; approve/deny fixtures round-trip through `suspend()`/`run.resume()`; a
      `pre-finalise` deny leaves the story un-accepted and the tracker untouched; an `on-halt` run
      suspends at the bound while a gate-unset run still halts safely; a deny leaves no working dir or
      sandbox; a cold-resumed approval re-materializes and re-presents the pending approval; the two
      question/answer gates suspend only on real questions and record answers; a waiver requires an
      attributable approver+reason; no resolved secret reaches state/snapshot/trace)
- [x] Documentation updated appropriately (PRD cross-references intact)
- [x] No regression in existing features (FR19 autonomous baseline preserved bit-for-bit when no gate is
      set)

## Completion Tracking

**Review**: ✅ All review recommendations from `epic.13.review.1.supervised-execution-and-approvals.md` implemented 2026-06-05
**Review (re-review)**: ✅ M1 (baseline reframed to current HEAD) + M2 (Story 13.1 pre-built-schema note) from `epic.13.review.2.supervised-execution-and-approvals.md` implemented 2026-06-11 — m1 (registry sibling-status staleness) is out-of-file housekeeping, deferred

**Epic Progress**: [100%] — all 8 stories complete and accepted (PRs #134, and #143–#149).

**Timeline**:

- **Started**: 2026-06-11 *(Story 13.1 — approvalGates input + gate registry)*
- **Target**: 2026-09-11 *(estimate — optional/opt-in, downstream of Epic 12 + Epic 10 + Epic 11
  (global); adjust at sprint planning)*
- **Completed**: 2026-06-12 *(Story 13.8 — qa-clarifications gate accepted, FR28)*

**Story Completion**:

- Story 13.1: ✅ Complete *(`approvalGates` input + gate registry + four State fields; QA accepted, #134)*
- Story 13.2: ✅ Complete *(step-suspend gate primitive — `resumeSchema` + resume + deny→`bail`; QA accepted)*
- Story 13.3: ✅ Complete *(`pre-finalise` gate — suspend before accept / DoD-comment / tracker-close, FR25; QA accepted)*
- Story 13.4: ✅ Complete *(`on-halt` gate — HALT/escalation → suspend-for-decision, FR26; QA accepted)*
- Story 13.5: ✅ Complete *(approval transport + audit — Studio / `run.resume()`, optional tracker; QA accepted, #140)*
- Story 13.6: ✅ Complete *(deny/abort teardown + resume-detector awareness; QA accepted)*
- Story 13.7: ✅ Complete *(`review-clarifications` gate — restores the review interview, FR27; QA accepted, #142)*
- Story 13.8: ✅ Complete *(`qa-clarifications` gate — QA interview + attributable waiver, FR28; QA accepted, #143)*

**Update Progress**: Calculate as (completed stories / total stories) × 100

<!-- github-sync-changelog-start -->
## Change Log

| Date (UTC)       | Change                                                                                   |
|------------------|------------------------------------------------------------------------------------------|
| 2026-06-12 | Epic complete: all 8 stories accepted (13.1–13.8). Status → ✅ Complete; progress 100%; timeline Started 2026-06-11 / Completed 2026-06-12; Stories Overview + Story Completion + Compatibility + DoD checklists marked done |
| 2026-06-10 14:20 | Re-synced GitHub #49: added `📋 Parent PRD` link (`prd_source` now resolvable); `priority:medium` label + board P2 mirrored |
<!-- github-sync-changelog-end -->
