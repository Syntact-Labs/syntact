---
epic_number: 12
title: "Workflow Foundation & State Model"
domain: "development"
status: "✅ Complete"
priority: "Critical"
estimated_stories: 5
created: 2026-06-05
target_completion: 2026-07-24
prd_source: "docs/prd/development/prd.develop-story-workflow/prd.develop-story-workflow.md"
github_issue: 48
last_reviewed: 2026-06-11
---

# Epic 12: Workflow Foundation & State Model - Brownfield Enhancement

> **Numbering note:** This epic is the `develop-story-workflow` PRD's **relative Epic 1** — the
> Mastra workflow spine the whole pipeline attaches to. The PRD numbers its epics relatively
> (Epic 0…7) and defers real, globally-unique numbers to `docs/development/epic-registry.md` at
> generation time. Global numbers track epic-doc **generation order**, not pipeline order, so the
> headers are non-sequential (6 → **12** → 7 → 8 → 9 → 10 → 11 → 13). Relative *Epic 1* was reserved
> as global **Epic 12** (and relative Epic 7 as global **Epic 13 — Supervised Execution & Approvals**,
> since filed) when the later relative epics (2–6) had already been filed as globals 7–11. Its relative Stories *1.1–1.5*
> are filed as Stories **12.1–12.5** (the PRD-relative IDs are kept in the Stories Overview for
> traceability). Cross-references below use global numbers for already-filed epics (6–11) and
> PRD-relative numbers where a referenced epic post-dates this one.

## Epic Goal

Stand up the `developStoryWorkflow` Mastra spine — the typed `stateSchema` port of the
`develop-pipeline.lock`, the committed workflow skeleton with placeholder steps for every phase, the
deterministic Phase-0 resolve tools (story-ref → absolute file + epic/story IDs + epic branch, with
the already-complete guard), lite-mode detection, and additive registration — all verified against the
installed `@mastra/core` by a gating operator-API spike that runs first. This is the foundation every
subsequent epic (tools, agents, control flow, durability) attaches its steps to.

## Epic Description

**Source PRD**: [`prd.develop-story-workflow`](../../prd.develop-story-workflow.md) — this epic is the PRD's relative Epic 1.

**Existing System Context:**

- Current relevant functionality: `syntact` is a working Mastra application (ESM, Node ≥22.13,
  `@mastra/core ^1.38.0`, `zod ^4`). The composition root (`src/mastra/index.ts`) registers one
  agent (`weatherAgent`, which carries the `weather-tool`), two scorers, a composite LibSQL+DuckDB
  store, `PinoLogger`, `Observability`, and `MastraEditor`.
- **Implementation-state note (reconciled 2026-06-11, review #2):** at epic-creation time the
  constructor had **zero workflows**, and `developStoryWorkflow` was framed as the first workflow this
  repo would register. That is no longer the present state: `developStoryWorkflow` is **already
  registered additively** (`src/mastra/index.ts:48`, added by **Story 10.1** — commit `b390a0c`), and
  its skeleton, `state.ts`, and Phase-0 steps already exist as **partial/stub implementations that this
  epic's own stories complete**. The `develop-story-workflow` PRD was implemented **out of numeric
  order** — the relative Epics 2–6 (globals 7–11) that attach to this spine shipped first and stubbed
  the foundation to unblock themselves (each stub carries an in-code `ships in Epic 12.x` / `[Source:
  story.10.1]` marker). The remaining 12.x work is therefore **stub-replacement / completion**, not
  greenfield — see the per-story status notes in the Stories Breakdown.
- Technology stack: Mastra `@mastra/core ^1.38.0` `createWorkflow` / `createStep` / `createTool`;
  `zod ^4` on every step, tool, and the `stateSchema`; TS strict / ES2022 / bundler. No new
  dependency — the spine is composition over the already-installed Mastra primitives.
- Integration points: registration is purely additive in `src/mastra/index.ts`, alongside the
  existing `weatherAgent` composition. The Phase-0 resolve tools (Story 12.2) operate against the
  **per-run clone** Epic 6 (Workspace Provisioning) produces, reading `state.workingDir` /
  `requestContext` (FR21) — never the framework cwd or the framework repo's own `docs/`.

**Enhancement Details:**

- What's being added/changed: (1) a gating **operator/API verification spike** confirming every
  Mastra primitive the design depends on against the installed `@mastra/core` — run first, **already
  ✅ verified** (Story 12.5); (2) the `developStoryWorkflow` skeleton with the ported `stateSchema`
  and placeholder no-op steps for Phase -1, Phase 0, and all 8 stages (Story 12.1); (3) the
  deterministic Phase-0 resolve tools that turn a story-ref into an absolute file plus epic/story IDs
  and epic branch, halting on terminal/already-complete or unrecognized status (Story 12.2); (4) the
  lite-mode detection tool (Story 12.3); and (5) additive registration in `index.ts` (Story 12.4).
- How it integrates: the workflow is the spine that Epic 7's deterministic tools, Epic 9's agents, and
  Epic 10's control-flow wiring all attach to. The skeleton commits with placeholder steps so later
  epics swap real implementations in without re-shaping the graph. Phase-0 resolve depends on
  **Epic 6** (it runs against the per-run clone) and re-roots every `grep -rl docs/` / glob /
  `PRD_ROOT`-`ARCH_ROOT` resolution at `state.workingDir` (FR21).
- **The `stateSchema` ports the lock's _data_, not its _lifecycle mechanism_ (ADR 0001):** it carries
  the lock-file's repo / workspace / auth / sandbox / resume / approval fields, but there is **no
  `current_step` counter, no self-advancing step hook, and no tool that finalizes the run** — the
  workflow graph (Epic 10) and the typed state (`terminalReason`, pipeline-progress fields) own
  lifecycle and step position. The legacy `develop-pipeline.lock` + `advance-pipeline-lock.sh` +
  PreCompact pause is **non-portable scaffolding**, superseded by Mastra durable state + the Epic 6
  re-materialize gate + the Epic 7 artifact-reconstruction tools. See ADR 0001 for the four invariants
  (engine owns lifecycle; tools/agents stay pure; state reconstructs from artifacts; mutating
  side-effects are idempotent and single-owned) that every sibling epic upholds.
- Success criteria: the spike confirms the required operators/exports against the installed version
  (done); the workflow renders its step graph in Mastra Studio with the existing composition still
  loading unchanged; the `stateSchema` carries every lock-file, repo, workspace, auth, sandbox,
  resume, and approval field of the State Model; resolve deterministically maps every story-ref form
  to an absolute file inside the clone and halts cleanly on terminal/already-complete/unrecognized
  status or a missing parent epic; lite-mode detection matches the skill's three-condition rule;
  registration is additive with `tsc --noEmit` clean and existing workflows unaffected.

## Stories Breakdown

**Epic Story Guidelines:**

- **User-Value First:** organized by foundation capability (verify the API → erect the typed spine →
  resolve the story → classify the run → register), each delivering a usable slice the rest of the
  pipeline builds on.
- **No Forward Dependencies:** each story is independently completable in sequence. The only external
  dependency is global **Epic 6** (Workspace Provisioning), which Story 12.2 consumes for the per-run
  clone — already filed.
- **Incremental Technical Setup:** the `stateSchema` and workflow skeleton are created in Story 12.1
  (the first story that needs them); no shared infrastructure is created earlier than its first use.

> **Scope note:** This epic carries **5 stories**, above the `create-epic` 1–3-story guideline. It is
> transcribed faithfully from the already-approved, multi-epic `develop-story-workflow` PRD (which
> sized the work via `create-prd`), not authored as a fresh small enhancement — so the epic structure
> follows the PRD rather than the small-enhancement cap.

### Stories Overview

| Story | PRD ref | Status          | Priority | Description                                                          |
| ----- | ------- | --------------- | -------- | -------------------------------------------------------------------- |
| 12.5  | 1.5     | ✅ Complete     | High     | Mastra operator/API verification spike (**run first** — ✅ verified) |
| 12.1  | 1.1     | ✅ Complete     | High     | Workflow skeleton + state schema — full `stateSchema` with all State-Model fields complete |
| 12.2  | 1.2     | ✅ Complete     | High     | Phase-0 resolve tools — full ref-form resolution + HALT semantics implemented |
| 12.3  | 1.3     | ✅ Complete     | Medium   | Lite-mode detection — FR3 three-condition `decideLiteMode` rule implemented |
| 12.4  | 1.4     | ✅ Complete     | Medium   | Additive registration — `index.ts:48` registers it additively (Story 10.1)  |

> **Implementation-state reconciliation (2026-06-11, review #2; story docs back-filled 2026-06-11):**
> statuses above reflect the codebase, not the original plan. Stories 12.1–12.5 **now have their own
> `story.12.*.md` files** (the two complete ones — 12.4 and 12.5 — as retroactive *as-built records*),
> but their deliverables were **not** authored story-first: they were pre-built — as stubs or full
> implementations — by **Stories 10.1 and 10.5** when the dependent epics shipped ahead of this
> foundation, and the story docs were written afterward to match. Concretely: **12.4** is done
> (additive registration, `index.ts:48`); **12.1** has a real spine (`develop-story-workflow.ts`) plus a
> deliberately *partial* `state.ts` to finish; **12.2** has a bare-path stub (`steps/resolve-story.ts`,
> *"Full resolution ships in Epic 12.2"*) needing glob/issue/Jira-key resolution and the FR2/R3-2/R3-9
> HALT guards; **12.3** emits the `hasSuccessCriteriaTable`/`acCount` signal (Story 10.5) but
> `decideLiteMode` is still the stub rule, not the FR3 three-condition check.

> **Sequencing:** Story 12.5 is the gating spike — it **runs first** and is already complete; nothing
> else proceeds until the API surface is confirmed. Then 12.1 (skeleton + schema) → 12.2 (resolve,
> which also needs Epic 6) → 12.3 (lite-mode) → 12.4 (registration). Stories are listed spike-first to
> reflect that order; numeric IDs are unchanged.

### Story 12.5: Mastra operator/API verification spike (run first) — ✅ VERIFIED 2026-05-30, re-verified 2026-06-04

As a workflow author,
I want every Mastra primitive this design depends on verified against the installed `@mastra/core`,
So that the composition is built on confirmed APIs rather than skill-text assumptions.

**Context:** no workflow exists in this repo yet, so `.branch()`, `.dountil()`, `.map()`, native
`suspend()` / `run.resume()`, `stateSchema` / `setState()`, and agent `structuredOutput` had not been
exercised here — hence the gating spike before any composition is built.

**Acceptance Criteria:**

**Given** the installed `@mastra/core` (`^1.38.0`),
**When** the operator/export check is run,
**Then** all of `.branch`, `.dountil` / `.dowhile`, `.map`, `.parallel` / `.foreach`, `.then` /
`.commit` / `.sleep`, `suspend` / `run.resume` / `resumeSchema` / `bail`, `stateSchema` / `setState` /
`getStepResult`, agent `structuredOutput`, and `options.onError` / `onFinish` are confirmed present and
compatibly shaped,
**And** the `@mastra/core/workspace` subpath still exports the three load-bearing **values**
`Workspace` / `LocalFilesystem` / `LocalSandbox` (`WorkspaceFilesystem` is type-only and
`WorkspaceFilesystemResolver` is **not** re-exported from the subpath barrel — the resolver is supplied
structurally as an inline `({ requestContext }) => new LocalFilesystem(…)` function, so no named import
is required; Review #6),
**And** the implementation clarifications are recorded: (1) loop caps live in step + exit-condition
code (no `.dountil maxIterations`); (2) `structuredOutput` results are read via `await result.object`;
(3) runs are created via `workflow.createRun()` (async, returns `Promise<Run>`) — `createRunAsync()`
was removed/renamed in 1.38.0; (4) `.branch` conditions are written mutually exclusive.

**Integration Verification:** spike code is removed/quarantined; no change to existing registrations.
✅ **Re-verification complete (2026-06-04):** re-run against installed `1.38.0` — all required
operators and the workspace exports present and compatibly shaped; the one API drift
(`createRunAsync()` → `workflow.createRun()` async) folded into the AC and Integration Approach;
`structuredOutput` → `await result.object` unchanged. The dependency stays at `^1.38.0` — **re-run
this check on any future `@mastra/core` bump.**

> **Follow-up (multi-repo primitives — exports confirmed present, runtime shape pending):** the
> remote-repo reframing (PRD v1.4) adds primitives this spike did not cover at runtime — `Workspace`,
> the `filesystem` resolver (per-`requestContext` `LocalFilesystem` basePath routing), `LocalSandbox` /
> the sandbox interface, and `requestContext` threading through steps/tools. A presence check against
> installed `1.38.0` confirms the three load-bearing values are exported and the constructor accepts a
> `filesystem` that may be an instance or a per-`requestContext` resolver function. The **runtime
> shape/behaviour** (resolver invocation timing, sandbox lifecycle, `requestContext` propagation across
> suspend/resume) MUST still be verified by **extending this spike in global Epic 6** before
> implementation — the workspace API surface is less battle-tested than the core workflow operators,
> and remote sandboxes (E2B/Modal/Daytona/Blaxel) are separate, not-yet-installed packages.

### Story 12.1: Workflow skeleton + state schema

As a workflow author,
I want a `developStoryWorkflow` skeleton with the ported `stateSchema`,
So that subsequent stories attach steps to a typed spine.

**Acceptance Criteria:**

**Given** the confirmed Mastra API surface (Story 12.5),
**When** the workflow skeleton is created,
**Then** `createWorkflow(...)` is defined with input / output / `stateSchema` per the State Model —
including the repo/workspace fields and the Run-Input Contract `inputSchema` — and `.commit()` is
called,
**And** placeholder no-op steps exist for Phase -1, Phase 0, and all 8 stages,
**And** the workflow appears in Mastra Studio.

**Integration Verification:** **IV1** — the existing `weatherAgent` registration and the
composite-store / `PinoLogger` / `Observability` / `MastraEditor` composition still load and run
unchanged (`developStoryWorkflow` is the first registered workflow — there are currently none).
**IV2** — `tsc --noEmit` is clean. **IV3** — Studio renders the step graph.

**Rollback:** remove the registration line in `index.ts`; no shared state is touched.

### Story 12.2: Phase-0 resolve tools (story-ref → absolute file + epic/story IDs + epic branch)

> **Depends on global Epic 6** — runs against the per-run clone produced by Phase -1.

As a workflow author,
I want a deterministic tool that resolves any story-ref form to an absolute story file plus its
epic/story IDs and epic branch inside the per-run clone,
So that the pipeline starts from a confirmed, in-scope story without any agent reasoning.

**Acceptance Criteria:**

**Given** a story-ref (path / dir / bare filename / issue-number / Jira-key) and a provisioned
`state.workingDir`,
**When** the resolve tool runs,
**Then** it deterministically resolves the ref to an absolute story file **inside `state.workingDir`**
(all `grep -rl docs/`, epic/story globs, and `PRD_ROOT` / `ARCH_ROOT` resolution rooted at the clone,
FR21) and derives `storyId`, `storyDir`, and `epicBranch`,
**And** it HALTs cleanly if the ref is unresolved, and HALTs if the parent epic file cannot be located,
**And** it HALTs — **before any branch/tracker side-effect** — if the resolved story is at a
terminal/already-complete status (`Ready for Review`, `accepted`, or `cancelled`) (FR2),
**And** it HALTs if the story lacks an `epic:` frontmatter field (R3-9) and on any status outside the
recognized lifecycle enum (`Draft` / `Planned` / `Ready for Development` / `In Progress` /
`Ready for Review` / `Accepted` / `Cancelled`) (R3-2),
**And** a **`Planned`** story is recognized and routed like `Draft` (review runs) — neither an
"unexpected status" HALT nor a terminal/already-complete halt.

**Integration Verification:** runs against a seed story fixture inside a cloned-repo fixture with no
write side-effects; an `accepted`-status fixture halts at resolve; a `Planned`-status fixture proceeds
(routed to review, not halted); resolution never reads the framework repo's own `docs/`; `tsc
--noEmit` is clean.

### Story 12.3: Lite-mode detection tool

As a workflow author,
I want a deterministic tool that classifies a run as `lite` or `standard`,
So that downstream stages can route low-risk stories through the lighter path.

**Acceptance Criteria:**

**Given** a resolved story with a risk level, Task list, and module scope,
**When** the lite-mode detection tool runs,
**Then** it sets `state.pipelineMode` matching the skill's three-condition rule — `lite` **only** when
`risk_level` is low/absent **AND** there are `< 3` Tasks **AND** scope is a single module,
**And** `standard` if any condition fails (FR3),
**And** it emits a stored `hasSuccessCriteriaTable` signal consumed by the FR17 traceability-mapper
gate (R3-24).

**Integration Verification:** lite and standard fixtures produce the documented mode; a fixture that
meets two of the three conditions resolves to `standard`; `tsc --noEmit` is clean.

### Story 12.4: Additive registration

As a workflow author,
I want the workflow (and, as later epics land, agents/tools) registered additively in `index.ts`,
So that the spine is reachable from Mastra without disturbing the existing composition.

**Acceptance Criteria:**

**Given** the committed `developStoryWorkflow` skeleton,
**When** registration is wired in `src/mastra/index.ts`,
**Then** the workflow (and later agents/tools) are registered **additively** alongside the existing
`weatherAgent` composition,
**And** CR1 / NFR5 are verified — the existing `weatherAgent` / `weather-tool` / composite-store /
`PinoLogger` / `Observability` / `MastraEditor` composition loads and runs unchanged.

**Integration Verification:** existing workflows are unaffected; `tsc --noEmit` is clean; the workflow
resolves from the Mastra instance.

**Status Indicators**:

- ❌ Not Started
- 🔄 In Progress
- ⚠️ Blocked
- ✅ Complete

> **Epic-wide IV:** Every story is additive — the only existing surface touched is `index.ts`
> registration (Story 12.4). The uniform IV is "existing `weatherAgent` composition loads/runs
> unchanged; `tsc --noEmit` clean." Phase-0 resolve (12.2) is read-only and rooted at the per-run
> clone, never the framework `docs/`.

## Story Flow

```yaml
---
title: Epic 12 — Workflow Foundation & State Model Value Stream
type: Value Stream (flowchart)
assumptions: >
  Story 12.5 is a gating API spike that runs first and is already complete; nothing
  proceeds until the Mastra operator surface is confirmed. 12.1 erects the typed spine,
  which 12.3 (lite-mode) and 12.4 (registration) build on. 12.2 (Phase-0 resolve)
  additionally depends on global Epic 6 (Workspace Provisioning) because it resolves
  against the per-run clone via requestContext (FR21).
---
```

```mermaid
flowchart TD
    S125["12.5 Mastra operator/API spike<br/>(run first — ✅ verified)"]
    E6["Epic 6 (global) — Workspace Provisioning<br/>per-run clone + requestContext (FR21)"]

    S121["12.1 Workflow skeleton + state schema"]
    S122["12.2 Phase-0 resolve tools<br/>(story-ref → file + IDs + epic branch)"]
    S123["12.3 Lite-mode detection tool"]
    S124["12.4 Additive registration"]

    S125 --> S121
    S121 --> S122
    S121 --> S123
    S121 --> S124
    E6 --> S122
```

## Compatibility Requirements

- [ ] Existing APIs remain unchanged — the workflow is registered additively in `src/mastra/index.ts`;
      the `weatherAgent` / `weather-tool` / composite-store / `PinoLogger` / `Observability` /
      `MastraEditor` composition loads and runs unchanged (CR1 / NFR5).
- [ ] Database schema changes backward compatible — n/a; the skeleton commits no snapshot tables of
      its own (durability/persistence lands in global Epic 11). Phase-0 resolve touches the filesystem
      in the clone, not the LibSQL/DuckDB store.
- [ ] UI changes follow existing patterns — n/a (headless workflow); the workflow surfaces in Mastra
      Studio as a rendered step graph.
- [ ] Performance impact minimal — placeholder steps are no-ops; resolve is a bounded
      shell-equivalent file lookup scoped to the per-run clone.
- [ ] Re-rooting honoured — Phase-0 resolve resolves `workingDir` / `repoRoot` from `requestContext`
      (FR21); it never reads `process.cwd()` or the framework repo's own `docs/`.

## Risk Mitigation

- **Primary Risk:** building the spine on a Mastra API surface that has drifted from the skill text —
  or having a resolve tool read the framework repo's own `docs/` instead of the per-run clone.
- **Mitigation:** the gating Story 12.5 spike confirms every required operator/export against the
  installed `1.38.0` before any composition is built (already done; re-run on any version bump);
  Phase-0 resolve (12.2) takes `workingDir` / `repoRoot` from `requestContext` (FR21) and roots all
  lookups at the clone, halting cleanly on terminal/already-complete/unrecognized status or a missing
  parent epic before any side-effect; the skeleton uses placeholder no-op steps so later epics swap in
  real implementations without re-shaping the graph.
- **Rollback Plan:** the epic is purely additive — remove the `developStoryWorkflow` registration line
  in `src/mastra/index.ts`; no existing shared state is touched.

## Definition of Done

- [ ] All 5 stories completed with acceptance criteria met (Story 12.5 already ✅ complete)
- [ ] Existing functionality verified (`weatherAgent` + `weather-tool` + composition load/run
      unchanged; `tsc --noEmit` clean)
- [ ] Integration points working correctly (workflow renders in Studio; `stateSchema` carries every
      State Model field; resolve + lite-mode tools behave per fixtures, rooted at the per-run clone)
- [ ] Documentation updated appropriately (PRD cross-references intact; spike re-verification recorded)
- [ ] No regression in existing features

## Completion Tracking

**Review**: ✅ All review recommendations from `epic.12.review.1.workflow-foundation-and-state-model.md` implemented 2026-06-05; ✅ Critical/Major recommendations from `epic.12.review.2.workflow-foundation-and-state-model.md` implemented 2026-06-11 (System Context reconciled, story tracking aligned to codebase, Source PRD link restored)

**Epic Progress**: [100%] — all 5 stories complete and accepted. PR #133 opened 2026-06-11.

**Timeline**:

- **Started**: 2026-05-30 *(Story 12.5 spike executed)*
- **Target**: 2026-07-24 *(estimate — adjust at sprint planning)*
- **Completed**: 2026-06-11

**Story Completion**:

- Story 12.5: ✅ Complete *(verified 2026-05-30, re-verified 2026-06-04)*
- Story 12.1: ✅ Complete *(full `stateSchema` with all State-Model + approval gate fields; QA accepted 2026-06-11)*
- Story 12.2: ✅ Complete *(full ref-form resolver + HALT semantics; `escapeRegExp` hardening; QA accepted 2026-06-11)*
- Story 12.3: ✅ Complete *(FR3 three-condition `decideLiteMode` + `lite-mode-inputs.ts` parser; QA accepted 2026-06-11)*
- Story 12.4: ✅ Complete *(additive registration `index.ts:48`, Story 10.1; CR1/NFR5 verified — existing composition unchanged)*

<!-- github-sync-changelog-start -->
## Change Log

| Date (UTC)       | Change                                                                                   |
|------------------|------------------------------------------------------------------------------------------|
| 2026-06-10 14:20 | Re-synced GitHub #48: added `📋 Parent PRD` link; dropped stale `PRD source` metadata row (`prd_source` now resolvable); `priority:critical` label + board P0 mirrored |
| 2026-06-11 | All 5 stories accepted; status set to ✅ Complete; PR #133 opened targeting `develop` |
<!-- github-sync-changelog-end -->
