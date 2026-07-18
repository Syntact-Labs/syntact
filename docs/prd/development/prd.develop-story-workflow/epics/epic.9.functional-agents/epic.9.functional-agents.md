---
epic_number: 9
title: "Functional Agents"
domain: "development"
status: "✅ Complete"
priority: "High"
estimated_stories: 7
created: 2026-06-05
target_completion: 2026-08-07
prd_source: "docs/prd/development/prd.develop-story-workflow/prd.develop-story-workflow.md"
github_issue: 45
last_reviewed: 2026-06-08
---

# Epic 9: Functional Agents - Brownfield Enhancement

> **Numbering note:** This epic is the `develop-story-workflow` PRD's **relative Epic 4** — the six
> functional agents plus the structured-output analysis agents that replace the source skill's LLM
> sub-skills and Explore subagents. The PRD numbers its epics relatively (Epic 0…7) and defers real,
> globally-unique numbers to `docs/development/epic-registry.md` at generation time. The next available
> global number was **9**, so relative *Epic 4* is filed here as **Epic 9** and its relative Stories
> *4.1–4.7* are filed as Stories **9.1–9.7** (the PRD-relative IDs are kept in the Stories Overview for
> traceability). The PRD's relative epics are now **all filed** with globally-unique numbers, so this
> epic uses **global numbers throughout**: relative Epic 0 → global **Epic 6** (Workspace Provisioning),
> relative Epic 2 → global **Epic 7** (Deterministic Tool Layer), relative Epic 3 → global **Epic 8**
> (Tracker Integration Adapter), relative Epic 1 → global **Epic 12** (Workflow Foundation & State
> Model), relative Epic 5 → global **Epic 10** (Control Flow & Loops), relative Epic 6 → global
> **Epic 11** (Resume, Durability & Observability), and relative Epic 7 → global **Epic 13** (Supervised
> Execution & Approvals). Global numbers track generation order, not relative order, so the headers are
> non-sequential (`docs/development/epic-registry.md`, Next Available = 14). The PRD body itself adopted
> these global numbers on 2026-06-05 (PRD v1.24).

## Epic Goal

Realize each LLM reasoning node of the `develop-story` pipeline as an idiomatic Mastra agent: six
**functional agents** (`reviewAgent`, `developAgent`, `qaStoryAgent`, `qaFixAgent`, `finaliseAgent`,
`commitAgent`) that perform their stage's work against the per-run clone, and a set of
**structured-output analysis agents** that replace the source skill's Explore subagents. Each
functional agent's instructions encode the pipeline's autonomous gate-answer defaults (FR19) so the
workflow runs unattended, and all target-repo code execution stays confined to the per-run sandbox
(NFR9).

## Epic Description

**Existing System Context:**

- Current relevant functionality: `syntact` is a working Mastra application (ESM, Node ≥22.13,
  `@mastra/core ^1.38.0`, `zod ^4`). The composition root (`src/mastra/index.ts`) registers one agent
  (`weatherAgent`, which carries the `weather-tool`), two scorers, a composite LibSQL+DuckDB store,
  `PinoLogger`, `Observability`, and `MastraEditor` — and **zero registered workflows** (the
  `develop-story` workflow *package* now exists on disk under `src/mastra/workflows/develop-story/`
  from Epics 6/7/8, but nothing is wired into the `Mastra` constructor's `workflows` argument yet).
  The existing `weatherAgent` is the only agent and serves as the reference pattern for functional-agent
  construction (instructions + tools + `structuredOutput`); this epic adds the pipeline's reasoning
  nodes as new agents alongside it.
- Technology stack: Mastra agents with ported skill instructions and `zod ^4` `structuredOutput` for
  every analysis agent; develop/QA agents run their edit/test tools **inside the per-run sandbox bound
  to `workingDir`** (NFR9), never in the host process. `structuredOutput` results are read via
  `await result.object` (verified against `@mastra/core 1.38.0`, relative Story 1.5). TS strict /
  ES2022 / bundler.
- Integration points: every agent operates on the per-run clone provisioned by Epic 6 (global) and
  reads `workingDir` / `requestContext` established there (FR21); the develop/QA agents execute through
  the Epic 6 sandbox (NFR9); `reviewAgent` and `qaStoryAgent` lean on the Epic 7 (global) status /
  artifact-verification tools to read story status and assert artifact existence. The agents are
  **wired into the spine** — sequence, review-skip branch, bounded develop/QA loops — in
  **global Epic 10** (Control Flow & Loops); this epic builds and unit-harnesses the
  agents, it does not wire them. The optional `review-clarifications` / `qa-clarifications` gates that
  consume the structured-clarifications outputs ship in **global Epic 13** (Supervised Execution).

**Enhancement Details:**

- What's being added/changed: six functional agents and seven structured-output analysis agents
  (surface-map, loop-audit, test-triage, traceability-mapper, tracker-poll, resume-detector, and the
  PR-body summariser). `reviewAgent` runs validate-and-apply (applies critical + important fixes to the
  story doc and promotes `Draft → Ready for Development`); `developAgent` edits code toward the
  acceptance criteria within the sandbox; `qaStoryAgent` emits a gate result conforming to the QA
  gate-file schema and `qaFixAgent` applies targeted fixes; `finaliseAgent` verifies the five DoD
  dimensions and `commitAgent` crafts the Conventional-Commit message. The review and QA agents also
  expose structured-clarifications outputs (the source skills' QP1–QP3 batches) that the optional
  Epic-7 (relative) gates surface via `suspend()`.
- How it integrates: purely **additive** to `src/mastra/index.ts` — no rewrite of the existing
  `weatherAgent`, scorers, the one existing tool, or the composition. Each agent is built and verified
  from a throwaway harness against fixtures; **no agent is given the deterministic tracker/commit tools
  as agent-callable** — those side-effects stay in deterministic step code, so the agents are pure
  reasoning nodes whose document/status side-effects are confined to the restricted write surfaces of
  FR5 / FR6.
- Success criteria: `reviewAgent` promotes a Draft fixture and halts a needs-revision fixture;
  `developAgent` produces edits + test status in the sandbox while leaving the story's AC / Dev-Notes /
  Testing sections byte-for-byte unchanged and never execs target-repo code on the host; `qaStoryAgent`
  emits a schema-valid `.gate.{num}.{name}.yml` and `qaFixAgent` applies targeted fixes;
  `finaliseAgent` accepts only when all five DoD dimensions pass AND the latest gate is `PASS`/`WAIVED`,
  posts the idempotent DoD PR comment, and re-points the tracker Document link; `commitAgent` emits a
  valid Conventional-Commit message; and every analysis agent returns zod-validated output — all with
  existing workflows unaffected and `tsc --noEmit` clean.

## Stories Breakdown

**Epic Story Guidelines:**

- **User-Value First:** organized by pipeline role — the review gate (9.1), the develop engine (9.2),
  the QA pair (9.3 qaStory, 9.4 qaFix), the completion pair (9.5 finalise, 9.6 commit), and the
  structured-output analysis agents (9.7). Each delivers a usable, independently harness-testable
  reasoning node.
- **No Forward Dependencies:** every story is an **independent sibling** — each agent is built and
  verified from a throwaway harness against fixtures, none calls another agent, and the cross-agent
  ordering (review → develop → QA → finalise → commit) is imposed later by the relative-Epic-5 wiring,
  not by these stories. No story depends on a later story in this epic.
- **Incremental Technical Setup:** no new database entities or infrastructure — the agents reuse the
  Epic 6 (global) sandbox/`workingDir` and the Epic 7 (global) status tools that already exist when
  this epic runs. The QA gate-file schema (consumed by 9.3 and produced as `.gate.{num}.{name}.yml`) is
  introduced in 9.3 where first needed.

> **Scope note:** This epic carries **7 stories**, above the `create-epic` 1–3-story guideline. It is
> transcribed faithfully from the already-approved, multi-epic `develop-story-workflow` PRD (which
> sized the work via `create-prd`), not authored as a fresh small enhancement — so the epic structure
> follows the PRD rather than the small-enhancement cap. PRD-relative Story 4.3+4.4 and 4.5+4.6 are
> paired in single PRD bullets; they are filed here as the distinct stories 9.3/9.4 and 9.5/9.6 for
> per-agent traceability.

### Stories Overview

| Story | PRD ref | Status         | Priority | Description                                                   |
| ----- | ------- | -------------- | -------- | ------------------------------------------------------------- |
| 9.1   | 4.1     | ✅ Complete    | High     | `reviewAgent` — validate-and-apply + `Draft → Ready for Development` |
| 9.2   | 4.2     | ✅ Complete    | High     | `developAgent` — sandboxed code edits toward acceptance criteria |
| 9.3   | 4.3     | ✅ Complete    | High     | `qaStoryAgent` — gate result conforming to the QA gate-file schema |
| 9.4   | 4.4     | ✅ Complete    | High     | `qaFixAgent` — targeted fixes per the gate                    |
| 9.5   | 4.5     | ✅ Complete    | High     | `finaliseAgent` — five-dimension DoD verification + acceptance |
| 9.6   | 4.6     | ✅ Complete    | Medium   | `commitAgent` — Conventional-Commit message                   |
| 9.7   | 4.7     | ✅ Complete    | High     | Analysis agents (structured output) ×7                        |

### Story 9.1: `reviewAgent` — validate-and-apply + promotion

As a workflow author,
I want a `reviewAgent` that scores the story, applies the critical + important corrections to the story
document, and promotes it,
So that the develop stage runs against a corrected, promoted document without a human in the loop.

**Acceptance Criteria:**

**Given** a resolved story file in `state.workingDir` and the ported review-story instructions + status
tools,
**When** the `reviewAgent` runs in **validate-and-apply mode** (the autonomous variant of
`review-story --validate`),
**Then** it produces a review artifact, **applies the critical + important corrections to the story
document itself**, and promotes the story **`Draft → Ready for Development`** (writing both frontmatter
`status: ready-for-development` and body `Status: Ready for Development`),
**And** it encodes the autonomous sub-gate defaults (apply all critical + important fixes = yes; update
status = yes) and never pauses for the interactive QP1–QP3 interview,
**And** it surfaces a HALT signal on a `NEEDS REVISION` / `REQUIRES REWORK` outcome and on any
un-promoted (still-Draft) outcome (FR5 / FR19),
**And** it exposes a **structured-clarifications output** — an array of
`{ question, header, options: { label, description }[] }` mirroring the source QP1–QP3 batches —
produced regardless but only suspended-on when the optional `review-clarifications` gate (FR27,
global Epic 13) is active.

**Integration Verification:** a Draft fixture is promoted; a needs-revision fixture halts; a fixture
with an ambiguous AC yields ≥1 structured clarification; existing workflows unaffected; `tsc --noEmit`
clean.

### Story 9.2: `developAgent` — sandboxed code edits toward acceptance criteria

As a workflow author,
I want a `developAgent` that edits code toward the acceptance criteria inside the per-run sandbox,
So that the pipeline implements the story without ever executing target-repo code on the host.

**Acceptance Criteria:**

**Given** a promoted story and the ported develop instructions + edit/test tools,
**When** the `developAgent` runs,
**Then** it edits code toward the acceptance criteria and reports task completion + test status,
**And** its edit/test tools operate **in the sandbox bound to `workingDir`, never the host process**
(NFR9),
**And** on the first iteration it is invoked with the surface map, any discovered plan file, and the
always-load context set (FR6 / FR20),
**And** its writes to the **story document** are confined to the FR6 restricted surface —
Tasks/Subtasks checkboxes, Dev Agent Record, and Status only; ACs / Dev Notes / Testing are read-only,
**And** any coverage gate it enforces is read from the target repo's config, not hard-coded (FR6).

**Integration Verification:** invoked from a harness against a fixture story in a cloned-repo fixture,
it produces edits + test status in the sandbox; the story's AC / Dev-Notes / Testing sections remain
byte-for-byte unchanged; the host never execs target-repo code; existing workflows unaffected;
`tsc --noEmit` clean.

### Story 9.3: `qaStoryAgent` — gate result conforming to the QA gate-file schema

As a workflow author,
I want a `qaStoryAgent` that emits a structured QA gate result,
So that the bounded QA loop has a schema-valid, persisted gate to branch on.

**Acceptance Criteria:**

**Given** an implemented story and the ported qa-story instructions running tools in the sandbox bound
to `workingDir` (NFR9),
**When** the `qaStoryAgent` runs,
**Then** it emits a gate result as a `structuredOutput` object conforming to the QA gate-file schema
(`gate ∈ {PASS, CONCERNS, FAIL, WAIVED}`, `status_reason`, `top_issues[]`, `quality_score`,
`nfr_validation`, `evidence.trace`, `waiver{active, reason, approver}`), persisted as
`story.{epic}.{story}.gate.{num}.{name}.yml`,
**And** it carries the deterministic-clarity signal the optional gate uses to decide whether to pause,
**And** it exposes a **structured-clarifications output** (same `{ question, header, options }[]` shape
as Story 9.1) covering the source's QA human-decision points — Phase-1 risk-context and ambiguous-gate
questions (severity, waiver, priority) — produced regardless but only suspended-on when the
`qa-clarifications` gate (FR28, global Epic 13) is active.

**Integration Verification:** the agent returns a schema-valid gate object persisted to the canonical
`.gate.{num}.{name}.yml` path; an ambiguous-gate fixture yields ≥1 structured clarification; existing
workflows unaffected; `tsc --noEmit` clean.

### Story 9.4: `qaFixAgent` — targeted fixes per the gate

As a workflow author,
I want a `qaFixAgent` that applies targeted fixes per the QA gate,
So that the QA loop can resolve findings and re-review toward a passing gate.

**Acceptance Criteria:**

**Given** a QA gate result and the ported qa-fix instructions running tools in the sandbox bound to
`workingDir` (NFR9),
**When** the `qaFixAgent` runs,
**Then** it applies targeted fixes per the gate's `top_issues[]`,
**And** it exposes a **structured-clarifications output** (same shape as Story 9.1) covering the
source's Step-2a fix-approach ambiguity — produced regardless but only suspended-on when the
`qa-clarifications` gate (FR28, global Epic 13) is active,
**And** it follows the autonomous default for fix-approach ambiguity (picks + records an approach;
halt only via the optional gate — D1 / FR28).

**Integration Verification:** the agent applies fixes against a gated fixture in the sandbox; an
ambiguous fix-approach fixture yields ≥1 structured clarification; existing workflows unaffected;
`tsc --noEmit` clean. *(The per-cycle commit/push and report-exclusion are deterministic step concerns
wired in global Epic 10, not agent-callable here.)*

### Story 9.5: `finaliseAgent` — five-dimension DoD verification + acceptance

As a workflow author,
I want a `finaliseAgent` that verifies the Definition of Done and accepts the story,
So that completion is gated on all DoD dimensions and the latest QA gate.

**Acceptance Criteria:**

**Given** a story with a QA gate and the ported finalise instructions,
**When** the `finaliseAgent` runs,
**Then** it verifies DoD across the **five dimensions of FR10** — AC-traceability, security,
compliance, docs/changelog, and NFR validation — each fanned out as an independent structured check
(the first four are ports of `finalise-dod-{ac,security,compliance,docs}-prompt`; NFR validation is a
deliberate **new** fan-out),
**And** it accepts **only when all dimensions pass AND the latest QA gate is `PASS` or `WAIVED`** (a
`FAIL` gate or any DoD gap halts with gaps listed),
**And** on acceptance it **produces** the full Definition-of-Done body, which the **deterministic
finalise stage** (via the Epic 8 adapter, wired in global Epic 10 — never the agent itself, ADR 0001)
posts as a **marker-keyed idempotent upsert** PR comment (edit-in-place on re-finalise, never duplicate)
in both lite and standard modes,
**And** on acceptance it re-points the tracker issue's Document link to the durable branch before the
tracker close/transition, writes `completed_date`, refreshes `updated`, and ensures `pr_number` in
frontmatter (R3-11 / FR10).

**Integration Verification:** a complete-DoD + PASS-gate fixture is accepted, a marked PR comment is
posted (and a second finalise edits rather than duplicates it), and the Document link points at the
durable branch; a DoD-gap fixture and a `FAIL`-gate fixture both halt without accepting; existing
workflows unaffected; `tsc --noEmit` clean. *(The deterministic post-condition verify of the tracker
close/board move is wired through the Epic 8 adapter in global Epic 10, not agent-callable here.)*

### Story 9.6: `commitAgent` — Conventional-Commit message

As a workflow author,
I want a `commitAgent` that crafts the commit message,
So that the terminal commit follows `git-strategy.md` Conventional-Commit conventions.

**Acceptance Criteria:**

**Given** the accepted story's change set,
**When** the `commitAgent` runs,
**Then** it crafts a Conventional-Commit message per `git-strategy.md` / CR5
(`<type>(<scope>): <description>`, allowed type set).

**Integration Verification:** the message validates against the Conventional-Commit format for a
fixture change set; existing workflows unaffected; `tsc --noEmit` clean. *(The actual stage/commit/push
is the deterministic commit tool of Epic 7 — global Story 7.2 — invoked in global Epic 10; this agent
only authors the message.)*

### Story 9.7: Analysis agents (structured output) ×7

As a workflow author,
I want the structured-output analysis agents that replace the Explore subagents,
So that the loops, resume, and PR-body generation read zod-validated objects rather than free text.

**Acceptance Criteria:**

**Given** the relevant per-stage context in the clone,
**When** each analysis agent runs,
**Then** surface-map, loop-audit, test-triage, traceability-mapper, tracker-poll, and resume-detector
each return zod-validated objects,
**And** **loop-audit** returns `{status, completed, total, lastCommitHash}` with the caller-failure
contract — an **initial** parse failure falls back to deterministic inline checkbox/commit counting; a
**per-iteration** parse failure **HALTs** (no silent fallback — R3-12),
**And** **test-triage** biases to "real" when uncertain, returns `counts{real, flaky, unrelated}` plus
per-failure `{classification, file, line, reason}`, caps output at ≤10 failure bullets with a
`truncated_count` overflow field, and emits the `next_file` hint the develop three-strikes escalation
uses (FR7 / R3-18),
**And** **resume-detector** returns its recommended stage plus a `blockingIssues[]` field whose
non-emptiness halts the resume (FR13),
**And** a seventh agent — the **PR-body summariser** — reads the branch diff (out-of-band, not into
orchestration context) and returns the PR description as a markdown string per the `git-strategy.md`
template with `Closes #N` (FR8).

**Integration Verification:** each agent returns schema-valid output (the summariser, a non-empty
templated body); existing workflows unaffected; `tsc --noEmit` clean.

**Status Indicators**:

- ❌ Not Started
- 🔄 In Progress
- ⚠️ Blocked
- ✅ Complete

> **Epic-wide IV:** No story in this epic modifies existing behaviour — additions only. Each
> functional-agent story (9.1–9.6) carries its own IV — the agent's artifact/status side-effect is
> produced from a throwaway harness and existing workflows remain unaffected (`tsc --noEmit` clean).
> Each analysis agent (9.7) returns schema-valid output. **No agent is given the deterministic
> tracker/commit tools as agent-callable** — side-effects stay deterministic (wired in relative
> Epic 5 / global Epic 10), per ADR 0001: agents are pure reasoning nodes that *produce* bodies/results;
> deterministic stages *perform* the (idempotent, single-owned) side-effects.

## Story Flow

```yaml
---
title: Epic 9 — Functional Agents Value Stream
type: Value Stream (flowchart)
assumptions: >
  Every agent operates on the per-run clone provisioned by Epic 6 (global) and runs its
  edit/test tools in the Epic 6 sandbox bound to workingDir (NFR9). The review and QA-story
  agents lean on the Epic 7 (global) status / artifact-verification tools. The seven
  agent stories (9.1–9.7) are independent siblings — each is built and harness-verified
  against fixtures, none calls another agent, and the cross-agent pipeline ordering is
  imposed later by the relative-Epic-5 wiring (downstream, not part of this epic). The
  structured-clarifications outputs of 9.1/9.3/9.4 are consumed by the optional gates in
  global Epic 13.
---
```

```mermaid
flowchart TD
    E6["Epic 6 (global) — Workspace Provisioning<br/>workingDir + sandbox + requestContext (FR21/NFR9)"]
    E7["Epic 7 (global) — Deterministic Tool Layer<br/>status / artifact-verification tools"]

    S91["9.1 reviewAgent<br/>validate-and-apply + promotion"]
    S92["9.2 developAgent<br/>sandboxed code edits"]
    S93["9.3 qaStoryAgent<br/>QA gate-file schema"]
    S94["9.4 qaFixAgent<br/>targeted fixes"]
    S95["9.5 finaliseAgent<br/>5-dimension DoD + accept"]
    S96["9.6 commitAgent<br/>Conventional-Commit message"]
    S97["9.7 Analysis agents ×7<br/>(structured output)"]

    E10["global Epic 10 — Control Flow & Loops<br/>(wires agents into the spine)"]
    E13["global Epic 13 — Supervised Execution<br/>(consumes structured-clarifications)"]

    E6 --> S91
    E6 --> S92
    E6 --> S93
    E6 --> S94
    E6 --> S95
    E6 --> S97
    E7 --> S91
    E7 --> S93

    S91 --> E10
    S92 --> E10
    S93 --> E10
    S94 --> E10
    S95 --> E10
    S96 --> E10
    S97 --> E10

    S91 -.clarifications.-> E13
    S93 -.clarifications.-> E13
    S94 -.clarifications.-> E13
```

## Compatibility Requirements

- [x] Existing APIs remain unchanged — the agents are registered additively; the `weatherAgent` /
      `weather-tool` / scorers / composite-store / `PinoLogger` / `Observability` / `MastraEditor`
      composition loads and runs unchanged.
- [x] Database schema changes backward compatible — n/a; agents read/write story docs and artifacts in
      the clone, not the LibSQL/DuckDB store.
- [x] UI changes follow existing patterns — n/a (headless workflow); agents appear in Mastra Studio
      like the existing `weatherAgent`.
- [x] Performance impact minimal — agents run per-stage; develop/QA tool execution is confined to the
      sandbox (NFR9) and does not touch the host process.
- [x] Restricted write surfaces respected — develop touches only Tasks/Dev-Agent-Record/Status; review
      applies critical + important fixes and promotes status; neither rewrites AC / Dev-Notes / Testing
      (FR5 / FR6).

## Risk Mitigation

- **Primary Risk:** an agent executing untrusted target-repo code in the host process, or a reasoning
  node over-writing the story document beyond its sanctioned surface (corrupting ACs / Dev Notes /
  Testing) or promoting/accepting a story that should have halted.
- **Mitigation:** all develop/QA tool execution is confined to the **per-run sandbox bound to
  `workingDir`** (NFR9) — the host never execs target-repo code; the develop agent's story-doc writes
  are restricted to Tasks / Dev Agent Record / Status (FR6) and the review agent's to fixes + status
  promotion (FR5); promotion is gated on the review's own bar (≥8/10, 0 critical) and a
  `NEEDS REVISION` outcome HALTs; finalise accepts only when all five DoD dimensions pass AND the gate
  is `PASS`/`WAIVED`; **no agent holds the tracker/commit tools** — consequential side-effects stay in
  deterministic step code wired in global Epic 10.
- **Rollback Plan:** the epic is purely additive — remove the agent registrations in
  `src/mastra/index.ts`; no existing shared state is touched and the existing `weatherAgent` /
  composition is unaffected.

## Definition of Done

- [x] All 7 stories completed with acceptance criteria met
- [x] Existing functionality verified (`weatherAgent` + `weather-tool` + scorers + composition load/run
      unchanged; `tsc --noEmit` clean)
- [x] Integration points working correctly (each functional agent produces its artifact/status
      side-effect from a harness; each analysis agent returns schema-valid output; develop/QA tools run
      in the sandbox, never the host)
- [x] Documentation updated appropriately (PRD cross-references intact)
- [x] No regression in existing features

## Completion Tracking

**Review**: ✅ All review recommendations from `epic.9.review.1.functional-agents.md` implemented 2026-06-05
**Re-Review**: ✅ `epic.9.review.2.functional-agents.md` (2026-06-08, 4.7/5 — Excellent) — n1 ("zero registered workflows" precision) implemented 2026-06-08; m3 deferred to Story 9.7 authoring

**Epic Progress**: [100%] (7/7 stories accepted)

**Timeline**:

- **Started**: 2026-06-08
- **Target**: 2026-08-07 *(estimate — adjust at sprint planning)*
- **Completed**: 2026-06-09

**Story Completion**:

- Story 9.1: ✅ Complete (accepted 2026-06-08)
- Story 9.2: ✅ Complete (accepted 2026-06-09)
- Story 9.3: ✅ Complete (accepted 2026-06-09)
- Story 9.4: ✅ Complete (accepted 2026-06-09)
- Story 9.5: ✅ Complete (accepted 2026-06-09)
- Story 9.6: ✅ Complete (accepted 2026-06-09)
- Story 9.7: ✅ Complete (accepted 2026-06-09)

**Update Progress**: Calculate as (completed stories / total stories) × 100

<!-- github-sync-changelog-start -->
## Change Log

| Date (UTC)       | Change                                                                                   |
|------------------|------------------------------------------------------------------------------------------|
| 2026-06-10 14:20 | Re-synced GitHub #45: added `📋 Parent PRD` link; dropped stale `PRD source` metadata row; Metadata Status → ✅ Complete; issue **closed** (reason: completed) to match frontmatter; `priority:high` label + board P1 mirrored |
<!-- github-sync-changelog-end -->
