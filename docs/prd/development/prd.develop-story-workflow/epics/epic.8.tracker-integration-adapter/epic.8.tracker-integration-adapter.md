---
epic_number: 8
title: "Tracker Integration Adapter"
domain: "development"
status: "✅ Complete"
priority: "Medium"
estimated_stories: 5
created: 2026-06-05
target_completion: 2026-07-31
prd_source: "docs/prd/development/prd.develop-story-workflow/prd.develop-story-workflow.md"
github_issue: 44
last_reviewed: 2026-06-05
---

# Epic 8: Tracker Integration Adapter - Brownfield Enhancement

> **Numbering note:** This epic is the `develop-story-workflow` PRD's **relative Epic 3** — the
> provider-agnostic tracker glue (GitHub / Jira / Bitbucket) the pipeline's tracker side-effects
> resolve to. The PRD numbers its epics relatively (Epic 0…7) and defers real, globally-unique numbers
> to `docs/development/epic-registry.md` at generation time. The next available global number was
> **8**, so relative *Epic 3* is filed here as **Epic 8** and its relative Stories *3.1–3.5* are filed
> as Stories **8.1–8.5** (the PRD-relative IDs are kept in the Stories Overview for traceability). The
> PRD's **relative Epic 0** and **relative Epic 2** were filed earlier as global **Epic 6** (Workspace
> Provisioning) and global **Epic 7** (Deterministic Tool Layer); global numbers track generation
> order, not relative order, so relative Epic 1 (Workflow Foundation) was filed as global **Epic 12**
> (Workflow Foundation & State Model). Epic generation is now complete — every sibling (global Epics
> 6–13) exists and the registry's Next Available Number is 14 — so all cross-references below use
> global numbers.

## Epic Goal

Provide a single provider-agnostic `TrackerAdapter` — with native GitHub, Jira, and Bitbucket
implementations behind it — so the `developStoryWorkflow` can signal work-started, transition status,
set priority, open PRs, post PR comments, and close issues against whichever tracker the **input
repo** uses, auto-detected per run, with every call non-blocking so a tracker failure never halts the
pipeline.

## Epic Description

**Existing System Context:**

- Current relevant functionality: `syntact` is a working Mastra application (ESM, Node ≥22.13,
  `@mastra/core ^1.38.0`, `zod ^4`). The composition root (`src/mastra/index.ts`) registers one
  agent (`weatherAgent`, which carries the `weather-tool`), two scorers, a composite LibSQL+DuckDB
  store, `PinoLogger`, `Observability`, and `MastraEditor` — and **zero workflows**. There is no external
  tracker integration today; this epic adds the first one as a standalone provider-agnostic layer.
- Technology stack: native provider SDK/REST behind one adapter — GitHub via `octokit` (REST +
  GraphQL Projects), Jira via REST + ADF rendering, Bitbucket via REST v2 over `fetch`. `zod ^4` on
  every tool boundary; TS strict / ES2022 / bundler. The GitHub/Jira clients are new dependencies;
  Bitbucket rides `fetch` with no new dependency.
- Integration points: the adapter is selected from the **input `repoUrl` host + per-run
  `jiraBaseUrl`** (FR15 / CR4 — never the local `git remote`), honouring `trackerOverride`; it
  resolves its provider token from `credentialsRef` via the `GitAuth` resolver (global Story 6.4,
  Epic 6); it reads `repoOwner` / `repoName` from workflow state (established by Epic 6 provisioning);
  and its calls are wired into the pipeline stages (global Epic 10 — Control Flow & Loops). Every call is non-blocking
  (FR16) with bounded retry (NFR2).

**Enhancement Details:**

- What's being added/changed: a `TrackerAdapter` interface + `resolveTracker()` auto-detection, three
  native provider implementations (GitHub octokit REST/GraphQL, Jira REST/ADF/transitions, Bitbucket
  REST v2), and the wiring that routes each stage's tracker side-effects through the adapter. The
  workflow does **not** create epic/story issues — it assumes the tracker issue already exists,
  resolved from story frontmatter (FR14, out-of-scope per PRD).
- How it integrates: purely **additive** to `src/mastra/index.ts` — no rewrite of existing agents,
  scorers, or the one existing tool. The adapter is the only seam that talks to a tracker; the
  pipeline stages call it and proceed regardless of the result. Consequential transitions are
  post-condition-verified via the poller and retried once before a non-blocking warning (R3-4);
  absent / failed board moves emit an operator-facing warning comment rather than silently degrading
  (R3-7).
- Success criteria: `resolveTracker()` picks the right provider per host/`jiraBaseUrl` fixture and
  defaults to "no tracker / log only" when none is detected; the GitHub implementation posts /
  transitions / sets priority / opens PRs / comments / closes issues and moves the board (with the
  case-insensitive "Done" match and the no-board warning comment); the Jira implementation renders
  ADF and selects the first available transition from an ordered candidate list with **no fallback**;
  the Bitbucket implementation opens PRs and posts comments; and an end-to-end run with tracker
  credentials absent completes successfully — all non-blocking, with existing workflows unaffected and
  `tsc --noEmit` clean.

## Stories Breakdown

**Epic Story Guidelines:**

- **User-Value First:** organized by capability — define the seam (8.1), then each provider behind it
  (8.2 GitHub, 8.3 Jira, 8.4 Bitbucket), then wire it into the pipeline (8.5). Each delivers a usable
  slice of tracker integration.
- **No Forward Dependencies:** the interface (8.1) lands first; the three provider stories (8.2–8.4)
  each depend only on 8.1 and are independent siblings; the wiring story (8.5) depends on the adapter
  existing (8.1) and is the terminal integration — it depends on earlier stories only, never a later
  one.
- **Incremental Technical Setup:** the adapter interface and `resolveTracker()` are introduced in 8.1
  where first needed; each provider client (octokit, Jira REST, Bitbucket fetch) is introduced only in
  the story that implements that provider.

> **Scope note:** This epic carries **5 stories**, above the `create-epic` 1–3-story guideline. It is
> transcribed faithfully from the already-approved, multi-epic `develop-story-workflow` PRD (which
> sized the work via `create-prd`), not authored as a fresh small enhancement — so the epic structure
> follows the PRD rather than the small-enhancement cap.

### Stories Overview

| Story | PRD ref | Status         | Priority | Description                                                  |
| ----- | ------- | -------------- | -------- | ------------------------------------------------------------ |
| 8.1   | 3.1     | ❌ Not Started | High     | `TrackerAdapter` interface + `resolveTracker()` auto-detection |
| 8.2   | 3.2     | ❌ Not Started | High     | GitHub implementation (octokit REST + GraphQL Projects)      |
| 8.3   | 3.3     | ❌ Not Started | Medium   | Jira implementation (REST + ADF + transitions)               |
| 8.4   | 3.4     | ❌ Not Started | Low      | Bitbucket implementation (REST v2 PRs)                       |
| 8.5   | 3.5     | ❌ Not Started | High     | Wire adapter calls into stages (non-blocking)                |

### Story 8.1: `TrackerAdapter` interface + `resolveTracker()` auto-detection

As a workflow author,
I want a provider-agnostic `TrackerAdapter` interface and a `resolveTracker()` that picks the right
provider per run,
So that the pipeline talks to one tracker seam regardless of which host the target repo lives on.

**Acceptance Criteria:**

**Given** an input `repoUrl`, an optional per-run `jiraBaseUrl`, and an optional `trackerOverride`,
**When** `resolveTracker()` runs,
**Then** the `TrackerAdapter` interface is defined and the provider is chosen from the **input
`repoUrl` host + per-run `jiraBaseUrl`** (FR15 / CR4 — **not** the local `git remote`),
**And** `trackerOverride` takes precedence when supplied,
**And** the provider token is resolved from `credentialsRef` via the `GitAuth` resolver (global Story
6.4, Epic 6),
**And** the interface contract requires every mutating method to be **idempotent on re-entry** and
**single-owned** (per ADR 0001): comments are marker-keyed upserts (edit-in-place, never duplicate),
status transitions no-op when the issue is already in the target state, and board moves are
set-same-option no-ops — and the **adapter** (never the caller) owns any verify-then-retry loop, so
callers invoke each method exactly once. This is what makes a resumed/retried run converge rather than
post duplicate comments or re-fire transitions.

**Integration Verification:** detection is unit-tested for each provider / host fixture; re-invoking any
mutating method against an already-applied state is asserted to be a no-op (no duplicate comment, no
redundant transition); `tsc --noEmit` is clean.

**Rollback:** detection defaults to "no tracker / log only," so the adapter is safe to leave wired
with no provider configured.

### Story 8.2: GitHub implementation (octokit REST + GraphQL Projects)

As a workflow author,
I want a GitHub `TrackerAdapter` implementation,
So that runs against GitHub repos can signal status, set priority, open PRs, comment, close issues,
and move the project board.

**Acceptance Criteria:**

**Given** a resolved GitHub tracker with `repoOwner` / `repoName` from state,
**When** its adapter methods run,
**Then** post / transition / setPriority / openPR / postPRComment / closeIssue and board moves are
implemented using `repoOwner` / `repoName` from state (board number from the clone's `project.yml`),
**And** an absent or failed board move emits an operator-facing PR / issue **warning comment** — not a
silent skip — and matches the "Done" option **case-insensitively** (R3-7),
**And** consequential transitions are **post-condition-verified** via the poller and retried once
before a non-blocking warning (R3-4),
**And** every mutating method is **idempotent on re-entry** (ADR 0001): `postPRComment` /
`postIssueComment` carry a per-purpose HTML-comment **marker** and **edit-in-place** an existing marked
comment rather than appending a duplicate; `transitionStatus` is a **no-op when the issue already holds
the target state** (read-before-write); `moveBoard` sets the option only when it differs (and the
operator-facing warning on an absent/failed move is itself marker-keyed so a resume does not stack
warnings),
**And** every call is wrapped in `withRetry` and is non-blocking (FR16 / NFR2).

**Integration Verification:** a forced failure logs and returns without throwing (FR16 / NFR2); a
no-board fixture posts the warning comment rather than silently skipping; **a re-run against an
already-commented / already-transitioned / already-moved fixture edits-or-no-ops rather than
duplicating** (ADR 0001); `tsc --noEmit` is clean.

### Story 8.3: Jira implementation (REST + ADF + transitions)

As a workflow author,
I want a Jira `TrackerAdapter` implementation with ADF rendering and ordered-candidate transitions,
So that runs against Jira-tracked repos transition status safely without overwriting team conventions.

**Acceptance Criteria:**

**Given** a resolved Jira tracker,
**When** comment / transition / setPriority run,
**Then** comments are rendered as ADF,
**And** `transitionStatus` takes an **ordered candidate list** and selects the first available
transition (PR-open `["In Review", "Code Review", "Ready for Review"]`; finalise
`["Done", "Closed", "Resolved"]`), **logging-and-skipping with no fallback** when none match (a port
of `jira-transition-protocol.md`, FR14),
**And** priority is **not** auto-set (Jira priority schemes are project-specific — R3-3).

**Integration Verification:** a fixture whose only available transition is unrelated leaves the issue
unchanged (no fallback); failure is non-blocking; `tsc --noEmit` is clean.

### Story 8.4: Bitbucket implementation (REST v2 PRs)

As a workflow author,
I want a Bitbucket `TrackerAdapter` implementation,
So that runs against Bitbucket repos can open PRs and post PR comments.

**Acceptance Criteria:**

**Given** a resolved Bitbucket tracker,
**When** its adapter methods run,
**Then** openPR and postPRComment are implemented via `fetch` against Bitbucket REST v2,
**And** every call is non-blocking.

**Integration Verification:** a forced failure is non-blocking (logs and returns without throwing);
`tsc --noEmit` is clean.

### Story 8.5: Wire adapter calls into stages (non-blocking)

As a workflow author,
I want each pipeline stage's tracker side-effects routed through the adapter,
So that the pipeline signals progress to the tracker yet proceeds on any tracker error.

**Acceptance Criteria:**

**Given** the resolved `TrackerAdapter` and the pipeline stages,
**When** a stage performs a tracker side-effect (start signal, status transition, PR open, PR comment,
issue close),
**Then** it is invoked **through the adapter**,
**And** the pipeline proceeds on any tracker error (non-blocking — FR16 / NFR2),
**And** each stage calls its tracker side-effect **exactly once** and relies on the adapter's
idempotency (Story 8.1 contract / ADR 0001) for safety on resume re-entry — the stage does **not** wrap
the adapter in its own verify/retry, and a stage **re-entered after its side-effect already landed**
converges to a no-op rather than re-firing.

**Integration Verification:** an end-to-end run with tracker credentials absent completes successfully;
**a kill-and-resume that re-enters a stage whose tracker side-effect already landed produces no
duplicate comment / transition / board move** (ADR 0001); existing workflows are unaffected;
`tsc --noEmit` is clean.

**Status Indicators**:

- ❌ Not Started
- 🔄 In Progress
- ⚠️ Blocked
- ✅ Complete

> **Epic-wide IV:** No story in this epic modifies existing behaviour — additions only. Every tracker
> call is non-blocking (FR16) with bounded retry (NFR2) **and idempotent on re-entry** (ADR 0001 —
> marker-keyed comment upsert, no-op-when-already-in-target transition, set-same-option board move),
> with the adapter the **single owner** of verify-then-retry; the per-story IV uniformly confirms a
> forced failure logs-and-continues, a re-run against already-applied state edits-or-no-ops rather than
> duplicating, existing workflows are unaffected, and `tsc --noEmit` is clean.

## Story Flow

```yaml
---
title: Epic 8 — Tracker Integration Adapter Value Stream
type: Value Stream (flowchart)
assumptions: >
  The adapter seam (8.1) depends on Epic 6 (global) provisioning for repoOwner/repoName
  state and Story 6.4's GitAuth credential resolver for the provider token. The three
  provider implementations (8.2–8.4) each depend only on the 8.1 interface and are
  independent siblings buildable in parallel. The wiring story (8.5) depends on the
  adapter existing (8.1); the provider implementations can land incrementally behind it.
---
```

```mermaid
flowchart TD
    E6["Epic 6 (global) — Workspace Provisioning<br/>repoOwner/repoName state + requestContext (FR21)"]
    S64["Story 6.4 — GitAuth credential resolver"]

    S81["8.1 TrackerAdapter interface<br/>+ resolveTracker() auto-detection"]
    S82["8.2 GitHub impl<br/>(octokit REST + GraphQL Projects)"]
    S83["8.3 Jira impl<br/>(REST + ADF + transitions)"]
    S84["8.4 Bitbucket impl<br/>(REST v2 PRs)"]
    S85["8.5 Wire adapter calls into stages<br/>(non-blocking)"]

    E6 --> S81
    S64 --> S81
    S81 --> S82
    S81 --> S83
    S81 --> S84
    S82 --> S85
    S83 --> S85
    S84 --> S85
```

## Compatibility Requirements

- [ ] Existing APIs remain unchanged — the adapter is registered additively; the `weatherAgent` /
      `weather-tool` / composite-store / `PinoLogger` / `Observability` / `MastraEditor` composition
      loads and runs unchanged.
- [ ] Database schema changes backward compatible — n/a; the adapter talks to external tracker REST/
      GraphQL APIs, not the LibSQL/DuckDB store.
- [ ] UI changes follow existing patterns — n/a (headless workflow).
- [ ] Performance impact minimal — every call is bounded by `withRetry` and is non-blocking; a slow or
      failing tracker never stalls the pipeline (FR16 / NFR2).
- [ ] Auto-detection respects the input contract — the provider is chosen from the input `repoUrl` /
      `jiraBaseUrl` (FR15 / CR4), never the local `git remote`.

## Risk Mitigation

- **Primary Risk:** a tracker failure (auth, rate limit, missing board, ambiguous transition) halting
  or corrupting the pipeline — or auto-detection binding to the wrong tracker because it read the local
  `git remote` instead of the input contract — or a **resume/retry re-firing a side-effect** (duplicate
  comments, redundant transitions) because operations are not idempotent (ADR 0001).
- **Mitigation:** every adapter call is **non-blocking** with bounded `withRetry` (FR16 / NFR2) — a
  failure logs and returns without throwing; provider selection keys off the input `repoUrl` host +
  per-run `jiraBaseUrl` with `trackerOverride` precedence (FR15 / CR4); consequential transitions are
  post-condition-verified and retried once (R3-4); absent / failed board moves emit an operator-facing
  warning comment rather than silently degrading (R3-7); Jira transitions use an ordered candidate
  list with no fallback to avoid stomping team workflow states (FR14), and Jira priority is never
  auto-set (R3-3); and every mutating method is **idempotent and single-owned** (ADR 0001) so a resume
  re-entry converges rather than duplicates.
- **Rollback Plan:** the epic is purely additive — remove the adapter wiring / registration in
  `src/mastra/index.ts` and the stages fall back to no tracker side-effects (`resolveTracker()`
  defaults to "no tracker / log only"). No existing shared state is touched.

## Definition of Done

- [ ] All 5 stories completed with acceptance criteria met
- [ ] Existing functionality verified (`weatherAgent` + `weather-tool` + composition load/run
      unchanged; `tsc --noEmit` clean)
- [ ] Integration points working correctly (auto-detection, GitHub / Jira / Bitbucket implementations,
      and stage wiring — all non-blocking, keyed off the input contract)
- [ ] Documentation updated appropriately (PRD cross-references intact)
- [ ] No regression in existing features

## Completion Tracking

**Review**: ✅ All review recommendations from `epic.8.review.1.tracker-integration-adapter.md` implemented 2026-06-05

**Epic Progress**: [0%] (Update as stories complete)

**Timeline**:

- **Started**: TBD
- **Target**: 2026-07-31 *(estimate — adjust at sprint planning)*
- **Completed**: TBD

**Story Completion**:

- Story 8.1: ❌ Not Started
- Story 8.2: ❌ Not Started
- Story 8.3: ❌ Not Started
- Story 8.4: ❌ Not Started
- Story 8.5: ❌ Not Started

**Update Progress**: Calculate as (completed stories / total stories) × 100

<!-- github-sync-changelog-start -->
## Change Log

| Date (UTC)       | Change                                                                                   |
|------------------|------------------------------------------------------------------------------------------|
| 2026-06-10 14:20 | Re-synced GitHub #44: added `📋 Parent PRD` link (`prd_source` now resolvable); `priority:medium` label + board P2 mirrored |
<!-- github-sync-changelog-end -->
