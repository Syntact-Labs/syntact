---
epic_number: 10
title: "Control Flow & Loops"
domain: "development"
status: "✅ Complete"
priority: "High"
estimated_stories: 5
created: 2026-06-05
target_completion: 2026-08-14
completed: 2026-06-10
prd_source: "docs/prd/development/prd.develop-story-workflow/prd.develop-story-workflow.md"
github_issue: 46
last_reviewed: 2026-06-10
---

# Epic 10: Control Flow & Loops - Brownfield Enhancement

> **Numbering note:** This epic is the `develop-story-workflow` PRD's **relative Epic 5** — the
> control-flow layer that wires the foundation, deterministic tools, and functional agents into the
> running `developStoryWorkflow` spine (sequence, review-skip branch, the two bounded loops, lite-mode
> routing, and HALT-with-snapshot on a bound breach). The PRD numbers its epics relatively (Epic 0…7)
> and defers real, globally-unique numbers to `docs/development/epic-registry.md` at generation time.
> The next available global number was **10**, so relative *Epic 5* is filed here as **Epic 10** and
> its relative Stories *5.1–5.5* are filed as Stories **10.1–10.5** (the PRD-relative IDs are kept in
> the Stories Overview for traceability). All sibling epics of this PRD are now generated and globally
> numbered: relative Epic 0/2/3/4 are global **Epic 6** (Workspace Provisioning), **Epic 7**
> (Deterministic Tool Layer), **Epic 8** (Tracker Integration Adapter), and **Epic 9** (Functional
> Agents); relative Epic 1 is global **Epic 12** (Workflow Foundation & State Model); relative Epic 6 is
> global **Epic 11** (Resume, Durability & Observability); and relative Epic 7 is global **Epic 13**
> (Supervised Execution & Approvals). Global numbers track generation order, not relative order.
> **Cross-references below use global epic numbers throughout** (the PRD-relative IDs survive only in the
> Stories Overview `PRD ref` column).

## Epic Goal

Wire the `developStoryWorkflow` spine: sequence Phase -1 → Phase 0 → the eight numbered stages with
typed state carried between them, branch the conditional review-skip, drive the two bounded loops
(develop ≤5 iterations with stall detection, QA ≤5 cycles with gate-exit / PR-diverged handling), route
lite vs standard mode, and HALT-with-snapshot whenever a bound is breached — so the pipeline runs
end-to-end against a per-run clone and can never run unbounded.

## Epic Description

**Existing System Context:**

> **⚠️ Superseded (2026-06-18 audit).** The "14 agents" figure below is a pre-gating snapshot
> (weatherAgent + 13). Since task.4 (F9), `weatherAgent` is registered only behind the
> `ENABLE_REFERENCE_AGENTS` flag, so `src/mastra/index.ts` registers **13 agents by default**
> (12 `develop-story` agents + `loopAuditAgent`). Retained as a historical record; the current count
> of record is in `docs/architecture/concepts/source-tree.md`.

- Current relevant functionality: `syntact` is a working Mastra application (ESM, Node ≥22.13,
  `@mastra/core ^1.38.0`, `zod ^4`). As of the Epic 9 completion, the composition root
  (`src/mastra/index.ts`) registers **14 agents** (weatherAgent + 13 Epic 9 functional and
  analysis agents: reviewAgent, developAgent, qaStoryAgent, qaFixAgent, finaliseAgent,
  commitAgent, surfaceMapAgent, loopAuditAgent, testTriageAgent, traceabilityMapperAgent,
  trackerPollAgent, resumeDetectorAgent, prBodySummariserAgent), two scorers, a composite
  LibSQL+DuckDB store, `PinoLogger`, `Observability`, and `MastraEditor`. The
  `src/mastra/workflows/develop-story/` directory exists with `state.ts`, `input-schema.ts`,
  and 6 Phase -1/Phase 0 steps (bind-sandbox, parse-repo-url, provision, rematerialize-gate,
  resolve-credentials, resolve-tracker) delivered by Epics 6, 8, and the Epic 12 skeleton —
  but **no workflow is registered** in the `Mastra({…})` constructor yet. This epic is the
  first to exercise the workflow control-flow operators (`.then` / `.branch` / `.dountil`) on
  the `developStoryWorkflow` skeleton; all required operators were verified present and
  compatibly shaped against `@mastra/core 1.38.0` (relative Story 1.5).
- Technology stack: Mastra workflow operators (`.then` for the linear spine, `.branch` for the
  mutually-exclusive review-skip, `.dountil` for both bounded loops) over the typed `stateSchema`. Loop
  caps live in **step + exit-condition code** (there is no `.dountil maxIterations`); branch conditions
  are written **mutually exclusive** (`.branch` runs every matching branch). TS strict / ES2022 /
  bundler.
- Integration points: this epic **assembles** the pieces the upstream epics built — it depends on the
  workflow skeleton + `stateSchema` + resolve/lite-mode tools of **Epic 12** (Workflow Foundation &
  State Model), the deterministic tools of **Epic 7** (branch, commit/push, status/artifact
  verification, cycle counter, plan freshness, always-load context resolver), the functional and
  analysis agents of **Epic 9** (review/develop/qaStory/qaFix/finalise/commit + surface-map /
  loop-audit / test-triage / traceability-mapper / PR-body summariser), and runs every stage against
  the per-run clone + sandbox provisioned by **Epic 6** (`workingDir` / `requestContext`, FR21).
  Tracker side-effects fire through the **Epic 8** adapter, non-blocking. The HALT-with-snapshot points
  this epic introduces are the gate sites the optional `on-halt` gate of **Epic 13** (Supervised
  Execution) later suspends on; the durable suspend/resume + audit machinery that persists those
  snapshots ships in **Epic 11** (Resume, Durability & Observability). Per the PRD complexity
  assessment, **E10 depends on E7 + E9**, and structurally on **E12** (the workflow skeleton +
  `stateSchema` it wires onto).

**Enhancement Details:**

- What's being added/changed: the `developStoryWorkflow` control flow. Story 10.1 wires the linear
  spine (Phase -1 → Phase 0 → stages 1→8) so a happy-path story runs end-to-end against a cloned
  target-repo fixture. Story 10.2 adds the conditional review-skip `.branch()`. Story 10.3 builds the
  bounded develop loop (`.dountil`, MAX_ITER=5) with stall detection and the FR7 three-strikes
  test-failure escalation. Story 10.4 builds the bounded QA loop (`.dountil`, ≤5 cycles) with the
  precise gate-exit predicate, PR-diverged handling, and the truncated-findings halt. Story 10.5 adds
  lite-vs-standard routing (the traceability mapper runs only in standard mode with `> 2` ACs).
- How it integrates: purely **additive** to `src/mastra/index.ts` — no rewrite of the existing
  `weatherAgent`, scorers, the one existing tool, or the composition. The wiring composes the existing
  Epic 6/7/8/9 building blocks; **no agent is given the deterministic tracker/commit tools as
  agent-callable** — consequential side-effects stay in deterministic step code, invoked by the
  control flow this epic assembles.
- Success criteria: a happy-path story runs Phase -1 → stage 8 end-to-end against a cloned fixture and
  opens a PR on the target remote; both review-skip branch paths are covered with no fixture triggering
  both; a never-completing story halts at exactly iteration 5 (NFR1) and a three-times-failing-tests
  story halts with a documented blocker; a never-passing gate halts at 5 QA cycles with an escalation
  artifact and a truncated-findings fixture halts immediately; lite/standard routing skips or runs the
  traceability mapper per the FR17 rule — all with existing workflows unaffected and `tsc --noEmit`
  clean.

## Stories Breakdown

**Epic Story Guidelines:**

- **User-Value First:** organized by the control-flow capability each story delivers — the linear spine
  (10.1), the conditional review-skip (10.2), the bounded develop loop (10.3), the bounded QA loop
  (10.4), and lite-mode routing (10.5). Each is independently harness-verifiable against fixtures.
- **No Forward Dependencies:** the stories layer in a risk-minimizing order — the linear spine lands
  before any branch or loop, the QA loop is wired only after the develop loop, and lite-mode routing
  is the final overlay. No story depends on a later story in this epic; each is completable in
  sequence.
- **Incremental Technical Setup:** no new database entities or infrastructure — the wiring composes the
  `stateSchema`, tools, and agents that already exist (Epic 12, Epic 7, Epic 9)
  and runs them against the Epic 6 clone/sandbox. Loop caps are introduced as the step-level
  constants the loops first need (MAX_ITER=5 in 10.3; ≤5 cycles in 10.4).

> **Scope note:** This epic carries **5 stories**, above the `create-epic` 1–3-story guideline. It is
> transcribed faithfully from the already-approved, multi-epic `develop-story-workflow` PRD (which
> sized the work via `create-prd`), not authored as a fresh small enhancement — so the epic structure
> follows the PRD rather than the small-enhancement cap.

### Stories Overview

| Story | PRD ref | Status      | Priority | Description                                                    |
| ----- | ------- | ----------- | -------- | -------------------------------------------------------------- |
| 10.1  | 5.1     | ✅ Complete | High     | Linear `.then()` wiring of Phase -1 → Phase 0 → stages 1→8     |
| 10.2  | 5.2     | ✅ Complete | High     | Conditional review-skip via `.branch()`                        |
| 10.3  | 5.3     | ✅ Complete | High     | Bounded develop loop (`.dountil`, MAX_ITER=5) + stall detection |
| 10.4  | 5.4     | ✅ Complete | High     | Bounded QA loop (`.dountil`, ≤5 cycles)                         |
| 10.5  | 5.5     | ✅ Complete | Medium   | Lite-mode routing                                              |

### Story 10.1: Linear `.then()` wiring of Phase -1 → Phase 0 → stages 1→8

As a workflow author,
I want the full pipeline sequenced as a linear `.then()` chain,
So that a happy-path story runs end-to-end against a cloned target repo with state carried between
stages.

**Acceptance Criteria:**

**Given** the Epic 6 provisioning, the Epic 7 deterministic tools, and the Epic 9
agents,
**When** the `developStoryWorkflow` is wired as a linear `.then()` chain — Phase -1 (provision) →
Phase 0 (resolve / lite-mode) → stages 1→8 (create-branch, review-story, develop, create-pr, qa-story,
qa-fix, finalise, commit),
**Then** a happy-path story runs end-to-end against a cloned target-repo fixture,
**And** every step reads `workingDir` from state (FR21) and operates on the clone, never the framework
cwd.

**Integration Verification:** the artifacts produced in the clone match the original pipeline's
outputs; a PR is opened against the target remote; existing workflows unaffected; `tsc --noEmit` clean.

### Story 10.2: Conditional review-skip via `.branch()`

As a workflow author,
I want the review stage gated by a conditional branch,
So that an already-reviewed story skips the review agent while a Draft story runs it.

**Acceptance Criteria:**

**Given** a story whose status × review-report state determines whether review is needed (FR5),
**When** the spine reaches the review stage,
**Then** an already-reviewed story skips the review agent and a `Draft` story runs it,
**And** the two branch conditions are written **mutually exclusive** (`.branch` runs every matching
branch, so the conditions must not both match).

**Integration Verification:** both paths are covered by fixtures; no fixture triggers both branches;
existing workflows unaffected; `tsc --noEmit` clean.

### Story 10.3: Bounded develop loop (`.dountil`, MAX_ITER=5) + stall detection

As a workflow author,
I want the develop stage bounded by an iteration cap with stall detection,
So that the loop converges on a completed story or halts cleanly rather than running unbounded.

**Acceptance Criteria:**

**Given** the develop agent (Epic 9 global) and the loop-audit analysis agent,
**When** the develop loop runs as a `.dountil` with `MAX_ITER=5`,
**Then** the loop exits on a `Ready for Review` **or `accepted`** status (any other status HALTs and is
logged — R3-1),
**And** it halts at iteration 5 (NFR1),
**And** it halts on no-progress between iterations — forward progress is checkbox-count increased **OR**
`lastCommitHash` changed — appending a remaining-work entry to the report each iteration (R3-13 /
R3-25),
**And** within an iteration, repeated test failures follow the **three-strikes escalation of FR7**
(analyse → re-approach via the test-triage `next_file` hint → HALT with a documented blocker),
**And** the first iteration passes the surface map, plan file, and always-load context to the develop
agent (FR6 / FR20), while later iterations pass only resume context.

**Integration Verification:** a never-completing story halts at exactly 5 (NFR1); a story whose tests
fail three times in one iteration halts with a documented blocker; first-iteration context injection is
verified; existing workflows unaffected; `tsc --noEmit` clean.

**Rollback:** the loop cap is a constant; lowering it is a one-line change.

### Story 10.4: Bounded QA loop (`.dountil`, ≤5 cycles)

As a workflow author,
I want the QA stage bounded by a cycle cap with a precise gate-exit predicate,
So that QA converges on a passing/waived gate or escalates rather than looping unbounded.

**Acceptance Criteria:**

**Given** the `qaStoryAgent` / `qaFixAgent` (Epic 9 global) and the QA gate-file schema,
**When** the QA loop runs as a `.dountil` with ≤5 cycles,
**Then** it exits **only on a `PASS` gate with empty `top_issues`** (or `WAIVED` with
`waiver.active == true` + a documented reason/approver — the enum alone never exits, R3-19),
**And** a `PASS`-with-`top_issues`, `CONCERNS`, or `FAIL` gate runs qa-fix → commit/push (the qa-fix
commit **excludes** the in-progress implementation report — R3-5) → re-review (qa-fix moves status
`Ready for Review → In Progress`, FR9),
**And** an empty-diff halts ("unfixable"); a PR-diverged (confirmed `MERGED` / `CLOSED`) halts, while a
**null/indeterminate** post-fix PR state re-polls once then proceeds optimistically as OPEN (R3-8),
**And** **findings-truncated (`truncated_count > 0`) halts unconditionally** ("issues exceed one-pass
capacity") even when autonomous,
**And** an escalation artifact is written at the cycle limit.

**Integration Verification:** a never-passing gate halts at 5 cycles with an escalation artifact; a
truncated-findings fixture halts immediately with the one-pass-capacity escalation; existing workflows
unaffected; `tsc --noEmit` clean.

### Story 10.5: Lite-mode routing

As a workflow author,
I want the pipeline to route lite vs standard mode,
So that low-risk stories skip the traceability mapper and run a leaner QA path.

**Acceptance Criteria:**

**Given** `state.pipelineMode` set by the lite-mode detection tool (Epic 12, FR3),
**When** the spine routes by mode,
**Then** lite mode skips the traceability mapper and directs `qaStory` to direct-tools-only,
**And** the traceability mapper runs **only** in standard mode AND when the story has an AC section with
`> 2` ACs (FR17),
**And** finalise / commit still run in both modes.

**Integration Verification:** a lite fixture skips the mapper; a standard fixture with `> 2` ACs runs
it; a standard fixture with ≤2 ACs (or no AC section) skips it; existing workflows unaffected;
`tsc --noEmit` clean.

**Status Indicators**:

- ❌ Not Started
- 🔄 In Progress
- ⚠️ Blocked
- ✅ Complete

> **Epic-wide IV:** No story in this epic modifies existing behaviour — additions only. The control
> flow composes the already-built Epic 6/7/8/9 blocks; each story is harness-verified against
> cloned-repo fixtures and existing workflows remain unaffected (`tsc --noEmit` clean). **No agent is
> given the deterministic tracker/commit tools as agent-callable** — consequential side-effects stay in
> the deterministic step code this epic wires.

## Story Flow

```yaml
---
title: Epic 10 — Control Flow & Loops Value Stream
type: Value Stream (flowchart)
assumptions: >
  The control flow composes already-built blocks: the workflow skeleton + stateSchema +
  resolve/lite-mode tools of Epic 12 (Workflow Foundation), the deterministic tools of
  Epic 7, the functional + analysis agents of Epic 9, all running against the
  per-run clone + sandbox of Epic 6 (FR21). Tracker side-effects fire through the Epic 8
  adapter, non-blocking. The five stories layer in a risk-minimizing order — linear
  spine (10.1) before any branch (10.2) or loop, the QA loop (10.4) after the develop loop
  (10.3), and lite-mode routing (10.5) as the final overlay; each is completable in sequence
  with no forward dependency. The HALT-with-snapshot sites introduced here are the gate points
  the optional on-halt gate of Epic 13 later suspends on; the durable suspend/resume +
  audit machinery ships in Epic 11.
---
```

```mermaid
flowchart TD
    E1["Epic 12 — Workflow Foundation<br/>skeleton + stateSchema + resolve/lite tools"]
    E7["Epic 7 — Deterministic Tool Layer"]
    E9["Epic 9 — Functional + Analysis Agents"]
    E6["Epic 6 — Workspace Provisioning<br/>workingDir + sandbox (FR21)"]
    E8["Epic 8 — Tracker Adapter<br/>(non-blocking side-effects)"]

    S101["10.1 Linear .then() spine<br/>Phase -1 → Phase 0 → stages 1→8"]
    S102["10.2 Conditional review-skip<br/>.branch() (mutually exclusive)"]
    S103["10.3 Bounded develop loop<br/>.dountil MAX_ITER=5 + stall + 3-strikes"]
    S104["10.4 Bounded QA loop<br/>.dountil ≤5 + gate-exit / PR-diverged"]
    S105["10.5 Lite-mode routing<br/>(traceability mapper gate)"]

    E6 --> S101
    E1 --> S101
    E7 --> S101
    E9 --> S101
    E8 -.-> S101

    S101 --> S102
    S102 --> S103
    S103 --> S104
    S104 --> S105

    Er6["Epic 11 — Resume & Durability<br/>(persists the HALT snapshots)"]
    Er7["Epic 13 — Supervised Execution<br/>(on-halt gate suspends at these HALTs)"]

    S103 -.HALT sites.-> Er7
    S104 -.HALT sites.-> Er7
    S105 --> Er6
```

## Compatibility Requirements

- [x] Existing APIs remain unchanged — the workflow control flow is wired additively; the
      `weatherAgent` / `weather-tool` / scorers / composite-store / `PinoLogger` / `Observability` /
      `MastraEditor` composition loads and runs unchanged.
- [x] Database schema changes backward compatible — n/a; the loops carry state via the workflow
      `stateSchema`, not new store tables (snapshot persistence lands in Epic 11).
- [x] UI changes follow existing patterns — n/a (headless workflow); the workflow + its step graph
      render in Mastra Studio like any registered workflow.
- [x] Performance impact minimal — both loops are bounded (develop ≤5 iterations, QA ≤5 cycles); agent
      tool execution stays confined to the Epic 6 sandbox, never the host process.
- [x] Deterministic side-effects preserved — tracker/commit/push side-effects fire through deterministic
      step code (Epic 7/8 global), never as agent-callable tools.

## Risk Mitigation

- **Primary Risk:** a loop that fails to terminate (an exit predicate that never fires, a stall that is
  not detected) running the pipeline unbounded, or a branch whose conditions overlap so both paths
  execute — corrupting state or burning iterations against a remote target repo.
- **Mitigation:** both loops are bounded by an explicit step-level cap (develop `MAX_ITER=5`, QA ≤5
  cycles) enforced in exit-condition code (there is no `.dountil maxIterations`), with stall detection
  (checkbox-count OR `lastCommitHash`) and the FR7 three-strikes escalation halting before the cap when
  progress stops; every bound breach HALTs with a preserved snapshot rather than continuing; branch
  conditions are written **mutually exclusive** and verified so no fixture triggers both; and every
  stage runs against the per-run clone (FR21) so a malfunction is isolated to that working dir.
- **Rollback Plan:** the epic is purely additive — the loop caps are constants (a one-line change to
  lower), and removing the workflow registration in `src/mastra/index.ts` reverts to the prior
  composition; no existing shared state is touched and the existing `weatherAgent` / composition is
  unaffected.

## Definition of Done

- [x] All 5 stories completed with acceptance criteria met
- [x] Existing functionality verified (`weatherAgent` + `weather-tool` + scorers + composition load/run
      unchanged; `tsc --noEmit` clean)
- [x] Integration points working correctly (happy-path story runs Phase -1 → stage 8 end-to-end against
      a cloned fixture and opens a PR; both loops halt cleanly at their bounds with escalation
      artifacts; review-skip branch and lite-mode routing behave per fixtures)
- [x] Documentation updated appropriately (PRD cross-references intact)
- [x] No regression in existing features

## Completion Tracking

**Review**: ✅ All review recommendations from `epic.10.review.2.control-flow-and-loops.md` implemented 2026-06-09 (r1 also fully applied — see `epic.10.review.1.control-flow-and-loops.md`)

**Epic Progress**: [100%] (Update as stories complete)

**Timeline**:

- **Started**: 2026-06-09
- **Target**: 2026-08-14 *(estimate — downstream of Epic 9; adjust at sprint planning)*
- **Completed**: 2026-06-10 *(all 5 stories developed, QA'd, and accepted ahead of target)*

**Story Completion**:

- Story 10.1: ✅ Complete
- Story 10.2: ✅ Complete
- Story 10.3: ✅ Complete
- Story 10.4: ✅ Complete
- Story 10.5: ✅ Complete

**Update Progress**: Calculate as (completed stories / total stories) × 100
