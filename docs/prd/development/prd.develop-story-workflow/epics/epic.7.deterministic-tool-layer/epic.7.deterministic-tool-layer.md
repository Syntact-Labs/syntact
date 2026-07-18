---
epic_number: 7
title: "Deterministic Tool Layer"
domain: "development"
status: "✅ Complete"
priority: "High"
estimated_stories: 5
created: 2026-06-05
target_completion: 2026-07-24
prd_source: "docs/prd/development/prd.develop-story-workflow/prd.develop-story-workflow.md"
github_issue: 43
last_reviewed: 2026-06-08
---

# Epic 7: Deterministic Tool Layer - Brownfield Enhancement

> **Numbering note:** This epic is the `develop-story-workflow` PRD's **relative Epic 2** — the
> shell-equivalent `createTool` set the pipeline's mechanical operations resolve to. The PRD numbers
> its epics relatively (Epic 0…7) and defers real, globally-unique numbers to
> `docs/development/epic-registry.md` at generation time. The next available global number was **7**,
> so relative *Epic 2* is filed here as **Epic 7** and its relative Stories *2.1–2.5* are filed as
> Stories **7.1–7.5** (the PRD-relative IDs are kept in the Stories Overview for traceability). The
> PRD's **relative Epic 0** was filed earlier as global **Epic 6** (Workspace Provisioning), and the
> later-generated relative Epic 1 took a subsequent global number — **Epic 12** (Workflow Foundation &
> State Model); global numbers track generation order, not relative order. All sibling epics (globals
> 6–13) are now filed, so cross-references below use **global** numbers throughout (relative IDs are
> retained only in the Stories Overview for traceability).

## Epic Goal

Provide the deterministic, shell-equivalent TypeScript tool set the `developStoryWorkflow` spine
depends on — branch creation, commit/push, status and artifact verification, QA-cycle counting, plan
freshness, and the always-load context resolver — as pure `createTool` functions with **no agent
involvement**. Every consequential mechanical side-effect lives here so the pipeline's
deterministic-vs-reasoning split is an explicit tool-vs-agent boundary.

## Epic Description

**Existing System Context:**

- Current relevant functionality: `syntact` is a working Mastra application (ESM, Node ≥22.13,
  `@mastra/core ^1.38.0`, `zod ^4`). The composition root (`src/mastra/index.ts`) registers one
  agent (`weatherAgent`, which carries the `weather-tool`), two scorers, a composite LibSQL+DuckDB
  store, `PinoLogger`, `Observability`, and `MastraEditor` — and **zero workflows _registered at the
  composition root_** (the constructor has no `tools:` or `workflows:` key). Note that Epic 6
  (Workspace Provisioning, now in progress) has begun materializing the surrounding subsystem on disk
  — `src/mastra/tools/develop-story/` (`auth/git-auth.ts`, `auth/secret-backend.ts`, `repo-root.ts`,
  `tracker/creds.ts`) and `src/mastra/workflows/develop-story/` (`input-schema.ts`, `state.ts`,
  `repo-url.ts`, `steps/*`) — none yet wired into the constructor. Those `develop-story` modules (not
  `weather-tool` alone) are now the closest reference scaffolds for the Epic 7 tools; `weather-tool`
  remains the canonical minimal `createTool` + zod shape these deterministic tools mirror (`createTool`
  + zod input/output).
- Technology stack: Mastra `@mastra/core ^1.38.0` `createTool`; `zod ^4` on every tool boundary; git
  invoked with `cwd: workingDir` (or in the bound sandbox); TS strict / ES2022 / bundler. No new
  dependency — git, status greps, and artifact verification are shell-equivalent operations wrapped
  as tools.
- Integration points: every tool resolves the per-run **`workingDir` / `repoRoot`** through the
  single FR21 re-rooting seam Epic 6 establishes — concretely, the `repoRoot(requestContext)` helper
  in `src/mastra/tools/develop-story/repo-root.ts` (reuse it; do **not** re-read
  `requestContext.get('workingDir')` independently in each tool) — and runs against the per-run clone,
  never the framework cwd. Tools are registered additively in `src/mastra/index.ts`; commit/push
  consumes the `GitAuth`-resolved credential from Story 6.4 — now implemented at
  `src/mastra/tools/develop-story/auth/git-auth.ts` (whose header already names the Story 7.2 push
  tool as a consumer).

**Enhancement Details:**

- What's being added/changed: a set of deterministic `createTool` functions — a branch tool (guarded
  epic-branch ensure + story-branch create per `git-strategy.md` / CR5), a commit & push tool
  (Conventional Commits + report exclusion), status & artifact-verification tools (CR6 canonical
  artifact patterns), a QA-cycle counter + plan-freshness pair, and the always-load context resolver
  (FR20). No lock-file tool is built — per-`runId` isolation retires it (FR22).
- How it integrates: purely **additive** to `src/mastra/index.ts` — no rewrite of existing agents,
  scorers, or the one existing tool. Every tool is parameterized by the per-run working dir via
  `requestContext` (FR21); no tool relies on `process.cwd()`. Tools are consumed by the control-flow
  wiring (global **Epic 10 — Control Flow & Loops**) and the resume gates (global **Epic 11 — Resume,
  Durability & Observability**); they hold no agent reasoning.
- Success criteria: the branch tool is idempotent and never bases a story branch on `develop`;
  commit/push produces Conventional-Commit messages and excludes the in-progress implementation
  report; status/artifact tools resolve existence against the CR6 canonical patterns inside the
  clone; the cycle counter reconstructs the QA cycle count from artifact names; the context resolver
  reads `devLoadAlwaysFiles` and skips missing files without throwing — all against the per-run clone,
  with existing workflows unaffected and `tsc --noEmit` clean.

## Stories Breakdown

**Epic Story Guidelines:**

- **User-Value First:** organized by mechanical capability (branch → commit/push → verify → count →
  context), each delivering a usable deterministic tool the spine wires in.
- **No Forward Dependencies:** each tool is independently completable; no story depends on a later
  story within the epic. Commit/push (7.2) consumes the credential resolver from global Story 6.4
  (Epic 6) — now implemented at `src/mastra/tools/develop-story/auth/git-auth.ts`.
- **Incremental Technical Setup:** each tool is introduced only where the pipeline first needs it; no
  shared infrastructure is created here beyond the tools themselves.

> **Scope note:** This epic carries **5 stories**, above the `create-epic` 1–3-story guideline. It is
> transcribed faithfully from the already-approved, multi-epic `develop-story-workflow` PRD (which
> sized the work via `create-prd`), not authored as a fresh small enhancement — so the epic structure
> follows the PRD rather than the small-enhancement cap.

### Stories Overview

| Story | PRD ref | Status         | Priority | Description                                              |
| ----- | ------- | -------------- | -------- | -------------------------------------------------------- |
| 7.1   | 2.1     | ✅ Complete    | High     | Branch tool (guarded epic-branch ensure + story-branch create) |
| 7.2   | 2.2     | ✅ Complete    | High     | Commit & push tool                                       |
| 7.3   | 2.3     | ✅ Complete    | High     | Status & artifact-verification tools                     |
| 7.4   | 2.4     | ✅ Complete    | Medium   | QA-cycle counter + plan-freshness tools                  |
| 7.5   | 2.5     | ❌ Not Started | Medium   | Always-load context resolver (FR20)                      |

### Story 7.1: Branch tool (guarded epic-branch ensure + story-branch create)

As a workflow author,
I want a deterministic tool that ensures the parent epic branch exists and creates the story branch
from it,
So that branching follows `git-strategy.md` (CR5) idempotently against the per-run clone.

**Acceptance Criteria:**

**Given** a resolved story (epic/story IDs + epic branch name) inside `state.workingDir`,
**When** the branch tool runs,
**Then** it idempotently creates/checks out branches in the clone per `git-strategy.md` / CR5 — the
epic branch `feature/epic.{n}.{name}` from `baseBranch` (the integration / `develop` branch, **not**
hard-coded `develop`),
**And** the story branch `feature/story.{epic}.{story}.{name}` (matching the story filename) from the
epic branch,
**And** story branches are never based on `develop`,
**And** it is safe under a pre-existing branch and returns the branch name to state.

**Integration Verification:** a re-run is a no-op; existing branches are untouched; the epic branch
uses the `feature/epic.*` prefix (not the legacy `epic/epic.*`); `tsc --noEmit` is clean.

**Rollback:** branch deletion is manual and documented.

### Story 7.2: Commit & push tool

As a workflow author,
I want a deterministic tool that stages intended changes, commits them as a Conventional Commit, and
pushes to `origin`,
So that every stage boundary is durably committed using the per-run resolved credential.

**Acceptance Criteria:**

**Given** a working tree in the clone with changes to commit,
**When** the commit & push tool runs,
**Then** it stages the intended changes **excluding the in-progress implementation report**,
**And** commits with a Conventional-Commit message per `git-strategy.md` / CR5
(`<type>(<scope>): <description>`, from the allowed type set),
**And** pushes to `origin` using the `GitAuth`-resolved credential (global Story 6.4, Epic 6),
**And** returns the commit hash.

**Integration Verification:** the dry-run path is verified on a scratch branch in a cloned-repo
fixture; the commit message validates against the Conventional-Commit format; existing workflows are
unaffected; `tsc --noEmit` is clean.

> **Re-entry note (ADR 0001):** this tool intentionally **throws** on empty staging (`No staged changes
> to commit`) — that is a real error signal and must **not** be softened to swallow the empty case.
> Resume/retry **idempotency of the commit stage** is therefore owned by the *commit-stage wiring*
> (global Epic 10 / Epic 11 Story 11.3), not this tool: a stage re-entered after its commit already
> landed pushes a committed-but-unpushed HEAD or no-ops, rather than calling this tool again. Keeping
> the tool pure (throw-on-empty) is the point — the engine owns idempotent re-entry.

### Story 7.3: Status & artifact-verification tools

As a workflow author,
I want deterministic tools that read a story's status and assert the existence of its pipeline
artifacts,
So that the skip and resume gates can decide deterministically what work is already done.

**Acceptance Criteria:**

**Given** a story and its co-located artifacts under `state.workingDir`,
**When** the verification tools run,
**Then** they read the story status,
**And** assert the existence of review / qa / gate / dod artifacts matched by the canonical
`story.{epic}.{story}.{type}.{num}.{name}.{ext}` patterns of CR6 (`.qa.{num}.…md`,
`.gate.{num}.…yml`, `.dod.{num}.…md`),
**And** expose those existence signals for consumption by the skip and resume gates.

**Integration Verification:** fixtures with artifacts present / absent resolve the documented
existence flags; resolution is rooted at the clone, never the framework `docs/`; existing workflows
are unaffected; `tsc --noEmit` is clean.

### Story 7.4: QA-cycle counter + plan-freshness tools

As a workflow author,
I want deterministic tools that reconstruct the QA cycle count and compare plan freshness,
So that the bounded QA loop and develop stage can gate on real artifact state rather than re-deriving
it.

**Acceptance Criteria:**

**Given** a clone containing QA-cycle artifacts and (optionally) a plan file,
**When** the counter / freshness tools run,
**Then** the cycle counter reconstructs the cycle count from artifacts in the clone (counting the
incrementing `{num}` in the CR6 `.qa.{num}.` / `.gate.{num}.` artifact names),
**And** the plan-freshness tool compares plan vs story mtime,
**And** a still-stale plan after the single re-discovery retry proceeds with the latest plan and logs
a warning — **no loop, no HALT** (R3-22).

**Integration Verification:** counts match a multi-cycle fixture; a still-stale plan fixture proceeds
with a logged warning rather than looping or halting; `tsc --noEmit` is clean.

### Story 7.5: Always-load context resolver (FR20)

As a workflow author,
I want a deterministic tool that resolves the always-load context files from the target repo,
So that the develop agent is primed with the repo's standing conventions on its first iteration.

**Acceptance Criteria:**

**Given** the cloned target repo,
**When** the context resolver runs,
**Then** it reads the `devLoadAlwaysFiles` list from the **clone's** `skills-config.yaml` (or falls
back to the three `docs/architecture/concepts/` defaults resolved **inside the clone**),
**And** returns the existing files' contents for prepending to the develop agent,
**And** logs + skips any missing file without throwing.

**Integration Verification:** a missing-file fixture and a configured-list fixture both resolve
without error; existing workflows are unaffected; `tsc --noEmit` is clean.

**Status Indicators**:

- ❌ Not Started
- 🔄 In Progress
- ⚠️ Blocked
- ✅ Complete

> **Epic-wide IV:** No story in this epic modifies existing behaviour — additions only. The per-story
> IV is uniformly "existing workflows unaffected; `tsc --noEmit` clean," and no lock-file tool is
> built (FR22).

## Story Flow

```yaml
---
title: Epic 7 — Deterministic Tool Layer Value Stream
type: Value Stream (flowchart)
assumptions: >
  Every tool depends on Epic 6 (global) provisioning for the per-run clone and the
  requestContext re-rooting seam (FR21). The five tools are otherwise independent
  siblings and can be built in parallel; 7.2 additionally consumes Story 6.4's
  GitAuth credential resolver to push.
---
```

```mermaid
flowchart TD
    E6["Epic 6 (global) — Workspace Provisioning<br/>per-run clone + requestContext (FR21)"]
    S64["Story 6.4 — GitAuth credential resolver"]

    S71["7.1 Branch tool<br/>(epic-branch ensure + story-branch create)"]
    S72["7.2 Commit & push tool"]
    S73["7.3 Status & artifact-verification tools"]
    S74["7.4 QA-cycle counter + plan-freshness"]
    S75["7.5 Always-load context resolver (FR20)"]

    E6 --> S71
    E6 --> S72
    E6 --> S73
    E6 --> S74
    E6 --> S75
    S64 --> S72
```

## Compatibility Requirements

- [ ] Existing APIs remain unchanged — tools are registered additively in `src/mastra/index.ts`; the
      `weatherAgent` / `weather-tool` / composite-store / `PinoLogger` / `Observability` /
      `MastraEditor` composition loads and runs unchanged.
- [ ] Database schema changes backward compatible — n/a; these tools touch git and the filesystem in
      the clone, not the LibSQL/DuckDB store.
- [ ] UI changes follow existing patterns — n/a (headless workflow); tools surface in Mastra Studio
      as part of the workflow graph.
- [ ] Performance impact minimal — each tool is a bounded shell-equivalent operation scoped to the
      per-run clone.
- [ ] Re-rooting honoured — every tool resolves `workingDir` / `repoRoot` from `requestContext`
      (FR21); no tool reads `process.cwd()`.

## Risk Mitigation

- **Primary Risk:** a tool operating on the framework cwd instead of the per-run clone — corrupting
  `syntact`'s own working tree or reading the wrong `docs/`.
- **Mitigation:** every tool takes `workingDir` / `repoRoot` from `requestContext` (FR21) and runs git
  with `cwd: workingDir` (or in the bound sandbox); the branch tool is idempotent and never bases a
  story branch on `develop`; the commit tool excludes the in-progress report and uses the per-run
  `GitAuth` credential (Story 6.4); artifact resolution is rooted at the clone via the CR6 canonical
  patterns. No lock-file tool is built — per-`runId` isolation removes the need (FR22).
- **Rollback Plan:** the epic is purely additive — remove the tool registration lines in
  `src/mastra/index.ts`; no existing shared state is touched. Branch deletion (Story 7.1) is manual
  and documented.

## Definition of Done

- [ ] All 5 stories completed with acceptance criteria met
- [ ] Existing functionality verified (`weatherAgent` + `weather-tool` + composition load/run
      unchanged; `tsc --noEmit` clean)
- [ ] Integration points working correctly (branch, commit/push, status/artifact verification,
      cycle/freshness, context resolution — all rooted at the per-run clone via `requestContext`)
- [ ] Documentation updated appropriately (PRD cross-references intact)
- [ ] No regression in existing features

## Completion Tracking

**Review**: ✅ All review recommendations from `epic.7.review.1.deterministic-tool-layer.md` implemented 2026-06-05
· ✅ All review recommendations from `epic.7.review.2.deterministic-tool-layer.md` (m1, m2 — Epic 6 freshness + concrete seam wiring) implemented 2026-06-07

**Epic Progress**: [80%] (4/5 stories complete; only 7.5 remaining)

**Timeline**:

- **Started**: 2026-06-07
- **Target**: 2026-07-24 *(estimate — adjust at sprint planning)*
- **Completed**: TBD (pending Story 7.5, then epic branch → develop)

**Story Completion**:

- Story 7.1: ✅ Complete
- Story 7.2: ✅ Complete
- Story 7.3: ✅ Complete
- Story 7.4: ✅ Complete (PR #71, accepted 2026-06-08)
- Story 7.5: ❌ Not Started

**Update Progress**: Calculate as (completed stories / total stories) × 100

<!-- github-sync-changelog-start -->
## Change Log

| Date (UTC)       | Change                                                          |
|------------------|----------------------------------------------------------------|
| 2026-06-07 15:38 | Synced to GitHub #43: added `priority:high` label + board Priority (P1); body no-diff; state open |
| 2026-06-07 15:41 | Branch pushed; synced GitHub #43: Document link refreshed to `feature/epic.7.deterministic-tool-layer` |
| 2026-06-08 | Stories 7.1–7.4 marked ✅ Complete (merged to epic branch); epic status → 🔄 In Progress (80%); only 7.5 remains. Synced develop into epic branch (ADR 0001 + Story 7.2 re-entry note). |
| 2026-06-10 14:20 | Re-synced #43: added `📋 Parent PRD` link; Document link corrected to `develop` (was stale `feature/epic.7.deterministic-tool-layer` branch); Metadata Status → 🔄 In Progress to match frontmatter |
<!-- github-sync-changelog-end -->
