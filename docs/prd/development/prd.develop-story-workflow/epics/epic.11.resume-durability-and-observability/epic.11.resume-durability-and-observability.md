---
epic_number: 11
title: "Resume, Durability & Observability"
domain: "development"
status: "✅ Complete"
priority: "High"
estimated_stories: 4
created: 2026-06-05
target_completion: 2026-08-28
completed_date: 2026-06-11
prd_source: "docs/prd/development/prd.develop-story-workflow/prd.develop-story-workflow.md"
github_issue: 47
last_reviewed: 2026-06-10
---

# Epic 11: Resume, Durability & Observability - Brownfield Enhancement

> **Numbering note:** This epic is the `develop-story-workflow` PRD's **relative Epic 6** — the
> durability layer that makes the running `developStoryWorkflow` spine survivable: snapshot
> persistence on the existing store, native `suspend()` / `run.resume()`, the resume-detector +
> artifact re-verification gate, and the committed audit-trail report. The PRD numbers its epics
> relatively (Epic 0…7) and defers real, globally-unique numbers to
> `docs/development/epic-registry.md` at generation time. The next available global number was **11**,
> so relative *Epic 6* is filed here as **Epic 11** and its relative Stories *6.1–6.4* are filed as
> Stories **11.1–11.4** (the PRD-relative IDs are kept in the Stories Overview for traceability). The
> PRD's **relative Epic 0**, **Epic 2**, **Epic 3**, **Epic 4**, and **Epic 5** were filed earlier as
> global **Epic 6** (Workspace Provisioning), global **Epic 7** (Deterministic Tool Layer), global
> **Epic 8** (Tracker Integration Adapter), global **Epic 9** (Functional Agents), and global **Epic
> 10** (Control Flow & Loops); global numbers track generation order, not relative order. The PRD's
> relative Epic 1 (Workflow Foundation) and relative Epic 7 (Supervised Execution & Approvals) have
> since been filed as global **Epic 12** and global **Epic 13**, so all of this PRD's eight epics now
> carry globally-unique numbers (6, 7, 8, 9, 10, 11, 12, 13). All cross-references below use the
> **global** number; the PRD-relative IDs are retained only in the Stories Overview `PRD ref` column for
> traceability.

## Epic Goal

Make the `developStoryWorkflow` **durable and resumable** — persist run snapshots on the existing
store, round-trip a mid-pipeline `suspend()` / `run.resume()` with state intact, reconstruct and
re-verify a resumed run's working tree before any stage re-executes, and emit a committed audit-trail
report — so a killed or suspended run continues from the correct stage in a fresh process without
losing committed work, and every run leaves a human-readable record in its PR.

## Epic Description

**Existing System Context:**

> **⚠️ Superseded (2026-06-18 audit).** The "14 agents" figure below is a pre-gating snapshot
> (weatherAgent + 13). Since task.4 (F9), `weatherAgent` is registered only behind the
> `ENABLE_REFERENCE_AGENTS` flag, so `src/mastra/index.ts` registers **13 agents by default**
> (12 `develop-story` agents + `loopAuditAgent`). Retained as a historical record; the current count
> of record is in `docs/architecture/concepts/source-tree.md`.

- Current relevant functionality: `syntact` is a working Mastra application (ESM, Node ≥22.13,
  `@mastra/core ^1.38.0`, `zod ^4`). The composition root (`src/mastra/index.ts`) now registers the
  **`developStoryWorkflow` spine** (line 48, `workflows: { developStoryWorkflow }`), 14 agents
  (`weatherAgent`, which carries the `weather-tool`, plus the 13 `develop-story` analysis/action agents
  built by Epics 9 and 10 — including `resumeDetectorAgent`), two scorers, a composite LibSQL+DuckDB
  store, `PinoLogger`, `Observability`, and `MastraEditor`. This epic layers durability onto that
  **registered, working** `developStoryWorkflow` spine that **Epics 6, 7, 9, and 10 have built and
  wired** (Epic 10 — Control Flow & Loops — is merged); it is the **last** epic in the core pipeline
  (resume/durability is sequenced last so it is layered onto a working linear pipeline, not built
  speculatively).
- Technology stack: Mastra native `suspend()` / `run.resume()` / `resumeSchema`, snapshot persistence
  on the **existing LibSQL run/snapshot store** (no schema migration — CR2/NFR6), the `stateSchema`
  carried across suspend/resume, and the resume-detector / artifact-verification analysis + tool
  surface. All required operators (`suspend` / `run.resume` / `resumeSchema`, `options.onError` /
  `onFinish`) were verified present and compatibly shaped against `@mastra/core 1.38.0` (relative
  Story 1.5; runs are created via `workflow.createRun()` — async). TS strict / ES2022 / bundler.
- Integration points: this epic **depends on** the workflow skeleton + `stateSchema` of **Epic 12**
  (Workflow Foundation & State Model), the loops/HALT-with-snapshot points of
  **Epic 10** (global; the bound-breach halts whose snapshots this epic must persist and re-present),
  and the per-run clone + sandbox + **re-materialize-on-resume gate (Story 6.5)** of **Epic 6**
  (global; a cold-process resume reconstructs `workingDir` from `origin` via that gate **before** the
  resume-detector runs, FR12a). Per the PRD complexity assessment (PRD line 629), **Epic 11 depends on
  Epic 6 + Epic 12 + Epic 10**. The audit report reuses the deterministic
  commit/push tools of **Epic 7** and rides the create-pr / commit stages wired in **Epic 10**.
  The preserved-halt snapshot this epic recognizes (D2/FR26) is the same one the optional
  `on-halt` gate of **Epic 13** (Supervised Execution & Approvals) later suspends on.
- **Verified scaffolds already present** (anchors for the stories, confirmed in code): the FR12a
  re-materialize gate is implemented at
  `src/mastra/workflows/develop-story/steps/rematerialize-gate-step.ts` (it already documents *"Runs on
  resume, BEFORE the resume-detector"*); the `resumeDetectorAgent` exists at
  `src/mastra/agents/develop-story/resume-detector-agent.ts` as a **pure reasoning node** built by
  **Story 9.7** whose HALT contract is *"enforced by the calling step, not the agent"* and is **not yet
  wired into any step** — so **Story 11.3 builds the calling gate/step around this existing agent, not
  the agent itself**; the `reportPath` field is a placeholder in
  `src/mastra/workflows/develop-story/state.ts` flagged *"Epic 11 will replace with the full
  audit-trail tool"* (the anchor for Story 11.4); and lifecycle `onError`/`onFinish` cleanup hooks
  already exist at `src/mastra/workspace/develop-story/cleanup.ts` (`createCleanupHooks()`, Epic 6) —
  **Story 11.4's report-finalisation hooks must compose with these, not replace them** (a workflow takes
  a single `onError`/`onFinish` pair).

**Enhancement Details:**

- What's being added/changed: snapshot persistence on the existing store (Story 11.1); a
  `suspend()` / `run.resume()` round-trip that restores state mid-develop and composes with the Epic 6
  (global) re-materialize gate so a cold resume rebuilds `workingDir` from `origin` first (Story 11.2);
  the resume-detector + artifact re-verification gate that recommends a resume stage, HALTs on a
  non-empty `blockingIssues[]`, re-verifies completed-stage artifacts in the re-materialized clone
  against the Resume Artifact Contract before skipping, surfaces `deltasSincePause[]`, recognizes a
  preserved halt snapshot and offers resume-from-halt-step vs start-fresh, and restores
  completed-stage analysis outputs from the snapshot rather than re-dispatching (Story 11.3); and the
  committed, incrementally-appended audit-trail report plus the `onError` / `onFinish` lifecycle
  finalisation (Story 11.4).
- How it integrates: purely **additive** to `src/mastra/index.ts` — no rewrite of the existing
  `weatherAgent`, scorers, the one existing tool, or the composition; reuses the existing LibSQL store
  with **no schema migration** (CR2/NFR6). Resume composes with — and runs **after** — the Epic 6
  (global) re-materialize gate (FR12a); the resume-detector restores completed analysis-agent outputs
  from the snapshot and never re-dispatches them (R3-26); consequential side-effects (commit of the
  completed report) stay in deterministic step code.
- Success criteria: a run persists a snapshot without altering existing tables; a run suspended
  mid-develop resumes from the correct stage with state intact and continues in <2s warm (NFR3); a
  cold-process kill-and-resume reconstructs `workingDir` from `origin` (via Story 6.5) and continues; a
  non-empty `blockingIssues[]` HALTs the resume; a deleted stage artifact forces that idempotent
  stage's re-run; a HALTed-then-reinvoked run offers resume-from-halt-step; an externally-edited
  completed-stage artifact is surfaced as a delta before any skip; a forced failure still produces a
  finalised report and a clean snapshot/state; and a run never completes with an unfinalised
  (placeholder-timestamp / pending-row) report — all with existing workflows unaffected and `tsc
  --noEmit` clean.

## Stories Breakdown

**Epic Story Guidelines:**

- **User-Value First:** organized by the durability capability each story delivers — snapshot
  persistence (11.1), the suspend/resume round-trip (11.2), the resume-detector + re-verification gate
  (11.3), and the committed audit-trail report (11.4). Each is independently harness-verifiable.
- **No Forward Dependencies:** the stories layer in a risk-minimizing order — persistence lands before
  the round-trip that relies on it, the resume-detector gate builds on a working round-trip, and the
  audit report is the final overlay. No story depends on a later story in this epic; each is
  completable in sequence.
- **Incremental Technical Setup:** no new database entities — snapshots persist on the **existing**
  LibSQL run/snapshot store with no migration (CR2/NFR6); the resume-detector / artifact-verification
  surface and the report tool are introduced only in the story that first needs them.

> **Scope note:** This epic carries **4 stories**, above the `create-epic` 1–3-story guideline. It is
> transcribed faithfully from the already-approved, multi-epic `develop-story-workflow` PRD (which
> sized the work via `create-prd`), not authored as a fresh small enhancement — so the epic structure
> follows the PRD rather than the small-enhancement cap.

### Stories Overview

| Story | PRD ref | Status         | Priority | Description                                                          |
| ----- | ------- | -------------- | -------- | -------------------------------------------------------------------- |
| 11.1  | 6.1     | ✅ Complete    | High     | Snapshot persistence on existing LibSQL store                       |
| 11.2  | 6.2     | ✅ Complete    | High     | `suspend()` / `run.resume()` round-trip                             |
| 11.3  | 6.3     | ✅ Complete    | High     | Resume-detector + artifact re-verification gate                     |
| 11.4  | 6.4     | ✅ Complete    | Medium   | Audit-trail report (committed file) + `onError` / `onFinish`        |

### Story 11.1: Snapshot persistence on existing LibSQL store

As a workflow author,
I want runs to persist their snapshots on the existing store,
So that a killed or suspended run has durable state to resume from without a schema migration.

**Acceptance Criteria:**

**Given** the existing composite LibSQL run/snapshot store,
**When** the `developStoryWorkflow` runs,
**Then** runs persist snapshots **without altering existing tables** (CR2/NFR6),
**And** the persistence reuses the already-registered store — no new store, no migration.

**Integration Verification:** existing workflows still run unchanged; a snapshot row is written for a
run; `tsc --noEmit` clean.

### Story 11.2: `suspend()` / `run.resume()` round-trip

As a workflow author,
I want a run suspended mid-pipeline to resume from the correct stage with state intact,
So that durability and approval suspends survive a cold process without losing committed work.

**Acceptance Criteria:**

**Given** a persisted snapshot (Story 11.1),
**When** a run is suspended mid-develop and later resumed,
**Then** it resumes from the **correct stage with state intact** (FR12),
**And** resume composes with the Epic 6 (global) re-materialize gate (Story 6.5) so a cold-process
resume reconstructs `workingDir` from `origin` **first** (FR12a),
**And** a warm resume continues in **<2s** (NFR3).

**Integration Verification:** kill-and-resume in a fresh process restores state and the working tree
and continues from the correct stage; warm resume completes in <2s (NFR3); existing workflows
unaffected; `tsc --noEmit` clean.

### Story 11.3: Resume-detector + artifact re-verification gate

As a workflow author,
I want a resumed run to recommend its resume stage, re-verify completed-stage artifacts, and HALT on
unresolved blockers before any stage re-runs,
So that resume is idempotent and never silently re-executes or skips work it should not.

**Acceptance Criteria:**

**Given** a re-materialized clone (Story 6.5, global Epic 6) and a persisted snapshot,
**When** the resume-detector runs (after the re-materialize gate, FR12a),
**Then** it recommends a stage and emits `blockingIssues[]` — **a non-empty list HALTs the resume for
manual resolution (FR13) before any stage runs**,
**And** otherwise a deterministic gate re-verifies completed-stage artifacts **in the re-materialized
clone** against the Resume Artifact Contract before skipping (stage-2's proof is the `Ready for
Development` status promotion, confirmed by the `story.{epic}.{story}.review.{n}.{name}.md` report the
orchestrated validate-and-apply review reliably writes — R2-1/FR5); a missing artifact re-runs that
**idempotent** stage,
**And** a **preserved halt snapshot** (D2/FR26, `on-halt` gate unset) is recognized as a halted run and
offered as **resume-from-halt-step vs start-fresh** (a port of the skill's `last-halt.json`),
**And** it emits `deltasSincePause[]` — artifacts edited since their owning stage completed — surfaced
to the operator/report **before** any completed stage is skipped (R3-15),
**And** a failed proof for a stage **earlier** than the recommended resume stage is a **blocking HALT**,
not a silent re-run (R3-16),
**And** completed-stage analysis-agent outputs are **restored from the snapshot, never re-dispatched**
(R3-26),
**And** the **commit/push stage is idempotent on re-entry** (ADR 0001): because the deterministic commit
tool (global Story 7.2) intentionally **throws** `No staged changes to commit` on empty staging, the
**stage** — not the tool — owns re-entry, so a stage re-entered after its commit already landed
**detects committed-but-unpushed → pushes** (closing the crash-between-commit-and-push window) and
**committed-and-pushed → no-ops**, rather than surfacing the empty-staging throw as a failure; likewise
every tracker side-effect on re-entry converges via the Epic 8 adapter's idempotency rather than
re-firing.

**Integration Verification:** deleting a stage artifact forces its re-run on resume; a HALTed-then-
reinvoked run offers resume-from-halt-step; an externally-edited completed-stage artifact is surfaced
as a delta before skip; **a run killed between commit and push resumes to push the existing commit (not
throw), and a run killed after a completed commit+push resumes to a no-op** (ADR 0001); existing
workflows unaffected; `tsc --noEmit` clean.

### Story 11.4: Audit-trail report (committed file) + `onError` / `onFinish`

As a framework operator,
I want every run to leave a committed, incrementally-appended audit-trail report finalised by lifecycle
hooks,
So that each PR carries a human-readable record of decisions, issues, and QA-cycle history.

**Acceptance Criteria:**

**Given** the running pipeline and the deterministic commit/push tools (Epic 7 global),
**When** the workflow transitions between stages and reaches a terminal state,
**Then** a deterministic tool creates and **incrementally appends to** a co-located
`story.{epic}.{story}.implementation.{N}.md` report at each stage transition (decisions, issues,
QA-cycle history, pipeline-progress rows), with its path in `state.reportPath`,
**And** lifecycle callbacks (`onError` / `onFinish`) finalise the terminal status,
**And** the **partial** report is **excluded** from the create-pr step's commit (FR8) while the
**completed** report is committed by the commit stage (FR11) so it lands in the PR,
**And** before emitting completion the commit stage asserts the terminal report has a **non-placeholder
Finished timestamp**, a Final Status of `Completed` / `Accepted`, and **no `⏳ Pending`
Pipeline-Progress rows** (R3-23), and cleans any per-iteration test-output scratch (R3-28 — moot under
Mastra step-scoped state, but asserted).

**Integration Verification:** a forced failure still produces a finalised report file and a clean
snapshot/state; a run never completes with an unfinalised (placeholder-timestamp / pending-row) report;
existing workflows unaffected; `tsc --noEmit` clean.

**Status Indicators**:

- ❌ Not Started
- 🔄 In Progress
- ⚠️ Blocked
- ✅ Complete

> **Epic-wide IV:** No story in this epic modifies existing behaviour — additions only, reusing the
> existing LibSQL store with no migration (CR2/NFR6). Each story is harness-verified against
> cloned-repo / kill-and-resume fixtures and existing workflows remain unaffected (`tsc --noEmit`
> clean). Resume always runs **after** the Epic 6 (global) re-materialize gate (FR12a); the
> resume-detector restores completed analysis outputs from the snapshot and never re-dispatches them
> (R3-26).

## Story Flow

```yaml
---
title: Epic 11 — Resume, Durability & Observability Value Stream
type: Value Stream (flowchart)
assumptions: >
  Durability layers onto a working pipeline: snapshot persistence (11.1) lands first on the
  existing LibSQL store (no migration, CR2/NFR6); the suspend/resume round-trip (11.2) relies on
  that persistence and composes with the Epic 6 (global) re-materialize gate (Story 6.5) so a cold
  resume rebuilds workingDir from origin first (FR12a); the resume-detector + re-verification gate
  (11.3) builds on a working round-trip and runs after the re-materialize gate; the committed
  audit-trail report (11.4) is the final overlay, riding the create-pr / commit stages of Epic 10
  (global) and reusing the Epic 7 (global) commit tools. The preserved-halt snapshot recognized in
  11.3 (D2/FR26) is the same one the optional on-halt gate of Epic 13 later suspends on.
---
```

```mermaid
flowchart TD
    E1["Epic 12 — Workflow Foundation<br/>skeleton + stateSchema"]
    E10["Epic 10 (global) — Control Flow & Loops<br/>HALT-with-snapshot sites"]
    E6["Epic 6 (global) — Workspace Provisioning<br/>re-materialize gate (Story 6.5, FR12a)"]
    E7["Epic 7 (global) — Deterministic Tool Layer<br/>commit/push tools"]

    S111["11.1 Snapshot persistence<br/>existing LibSQL store (CR2/NFR6)"]
    S112["11.2 suspend() / run.resume()<br/>round-trip (FR12, NFR3)"]
    S113["11.3 Resume-detector + re-verification gate<br/>blockingIssues[] HALT / deltasSincePause[]"]
    S114["11.4 Audit-trail report (committed)<br/>+ onError / onFinish"]

    E1 --> S111
    E10 --> S111
    S111 --> S112
    E6 -.re-materialize first.-> S112
    S112 --> S113
    E6 -.re-materialize first.-> S113
    S113 --> S114
    E7 -.commit tools.-> S114

    Er7["Epic 13 — Supervised Execution<br/>(on-halt gate suspends on the preserved snapshot)"]
    S113 -.preserved-halt snapshot.-> Er7
```

## Compatibility Requirements

- [x] Existing APIs remain unchanged — durability is wired additively; the `weatherAgent` /
      `weather-tool` / scorers / composite-store / `PinoLogger` / `Observability` / `MastraEditor`
      composition loads and runs unchanged.
- [x] Database schema changes backward compatible — snapshots persist on the **existing** LibSQL
      run/snapshot store with **no migration** (CR2/NFR6).
- [x] UI changes follow existing patterns — n/a (headless workflow); suspended runs surface in Mastra
      Studio's suspended-run UI like any registered workflow.
- [x] Performance impact minimal — warm resume continues in **<2s** (NFR3); snapshot persistence is
      per-run on the existing store.
- [x] Idempotent resume preserved — the resume-detector re-verifies artifacts and restores completed
      analysis outputs from the snapshot rather than re-dispatching them (R3-26); a non-empty
      `blockingIssues[]` HALTs rather than silently proceeding (FR13).

## Risk Mitigation

- **Primary Risk:** a resumed run that silently re-executes a completed stage (duplicating
  side-effects), skips a stage whose artifact has drifted, or proceeds past an unresolved blocker —
  corrupting state or committed work after a cold-process restart; or a run that completes leaving an
  unfinalised audit report.
- **Mitigation:** resume always runs **after** the Epic 6 (global) re-materialize gate so the working
  tree is reconstructed from `origin` first (FR12a); the resume-detector HALTs on a non-empty
  `blockingIssues[]` (FR13) and on a failed proof for a stage earlier than the recommended resume stage
  (R3-16); the artifact re-verification gate re-checks completed-stage artifacts against the Resume
  Artifact Contract and surfaces `deltasSincePause[]` before any skip (R3-15); completed analysis
  outputs are restored from the snapshot, never re-dispatched (R3-26); snapshots persist on the
  existing store with no migration (CR2/NFR6); and the commit stage refuses to emit completion unless
  the terminal report is finalised (non-placeholder timestamp, terminal status, no pending rows —
  R3-23).
- **Rollback Plan:** the epic is purely additive — remove the workflow registration in
  `src/mastra/index.ts` to revert to the prior composition; no existing shared state or store schema is
  touched, and the existing `weatherAgent` / composition is unaffected.

## Definition of Done

- [x] All 4 stories completed with acceptance criteria met
- [x] Existing functionality verified (`weatherAgent` + `weather-tool` + scorers + composition load/run
      unchanged; existing LibSQL store unmigrated; `tsc --noEmit` clean)
- [x] Integration points working correctly (snapshot persisted on the existing store; a mid-develop
      kill-and-resume restores state + working tree in <2s warm; the resume-detector HALTs on blockers
      and re-verifies/restores correctly; a forced failure still produces a finalised, committed report)
- [x] Documentation updated appropriately (PRD cross-references intact)
- [x] No regression in existing features

## Completion Tracking

**Review**: ✅ All review recommendations from `epic.11.review.1.resume-durability-and-observability.md` implemented 2026-06-05 · ✅ All review recommendations from `epic.11.review.2.resume-durability-and-observability.md` implemented 2026-06-10 (baseline refreshed to current code reality — workflow now registered; scaffold anchors cited)

**Epic Progress**: [100%] (4 of 4 stories complete)

**Timeline**:

- **Started**: 2026-06-10
- **Target**: 2026-08-28 *(estimate — sequenced last, downstream of Epic 12 + Epic 10;
  adjust at sprint planning)*
- **Completed**: 2026-06-11 *(delivered ahead of estimate)*

**Story Completion**:

- Story 11.1: ✅ Complete (2026-06-10)
- Story 11.2: ✅ Complete (2026-06-10)
- Story 11.3: ✅ Complete (2026-06-10)
- Story 11.4: ✅ Complete (2026-06-11)

**Update Progress**: Calculate as (completed stories / total stories) × 100

<!-- github-sync-changelog-start -->
## Change Log

| Date (UTC)       | Change                                                                                   |
|------------------|------------------------------------------------------------------------------------------|
| 2026-06-10 14:04 | Synced to GitHub issue #47: body rebuilt (dropped stale "relative Epic 1 not yet generated" paragraph), `priority:high` label added, board Priority → P1 |
| 2026-06-10 14:18 | Re-synced #47: added `📋 Parent PRD` link (now that `prd_source` resolves to a real repo-relative path) |
| 2026-06-11       | Epic **complete** — all 4 stories (11.1–11.4) accepted; progress 0% → 100%; status 📋 Planned → ✅ Complete; Compatibility + DoD checklists verified |
| 2026-06-11 06:01 | Re-synced #47: Metadata Status 📋 Planned → ✅ Complete; issue already CLOSED (completed) via PR #122 merge — state reconciled |
<!-- github-sync-changelog-end -->
