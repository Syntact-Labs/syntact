---
epic_number: 6
title: "Workspace Provisioning & Multi-Repo Isolation"
domain: "development"
status: "✅ Complete"
priority: "Critical"
estimated_stories: 6
created: 2026-06-05
target_completion: 2026-07-17
prd_source: "docs/prd/development/prd.develop-story-workflow/prd.develop-story-workflow.md"
github_issue: 42
last_reviewed: 2026-06-05
---

# Epic 6: Workspace Provisioning & Multi-Repo Isolation - Brownfield Enhancement

> **Numbering note:** This epic is the `develop-story-workflow` PRD's **relative Epic 0** — the
> outermost spine prerequisite. The PRD numbers its epics relatively (Epic 0…7) and defers real,
> globally-unique numbers to `docs/development/epic-registry.md` at generation time. The next
> available global number was **6**, so relative *Epic 0* is filed here as **Epic 6** and its
> relative Stories *0.1–0.6* are filed as Stories **6.1–6.6** (the PRD-relative IDs are kept in the
> Stories Overview for traceability). Sibling PRD epics (relative 1…7) will take subsequent global
> numbers as they are generated.

## Epic Goal

Make the `developStoryWorkflow` operate on an **arbitrary remote target repository** supplied as run
input — never on the directory in which the Mastra process runs — by provisioning an isolated,
per-`runId` working copy of that repo and re-rooting every downstream stage at it. This is the new
outermost prerequisite that turns the ported pipeline into a generic, repo-agnostic
development-agent framework.

## Epic Description

**Existing System Context:**

- Current relevant functionality: `syntact` is a working Mastra application (ESM, Node ≥22.13,
  `@mastra/core ^1.38.0`, `zod ^4`). The composition root (`src/mastra/index.ts`) registers one
  agent (`weatherAgent`, which wires one tool, `weatherTool`), two scorers, a composite LibSQL+DuckDB
  store, `PinoLogger`, `Observability`, and `MastraEditor` — and **zero workflows**. This epic adds
  the provisioning substrate the new `developStoryWorkflow` (global Epic 12 — Workflow Foundation &
  State Model; global Epic 7 is the Deterministic Tool Layer) builds on.
- Technology stack: Mastra `@mastra/core ^1.38.0`; the `@mastra/core/workspace` subpath ships the
  load-bearing values `Workspace`, `LocalFilesystem`, and `LocalSandbox` (no new dependency for the
  local-first default); LibSQL run/snapshot store; TS strict / ES2022 / bundler.
- Integration points: additive registration in `src/mastra/index.ts`; per-run secret backend wiring
  for the `credentialsRef` resolver via existing `.env`; `requestContext` threaded through steps and
  tools as the single re-rooting seam.

**Enhancement Details:**

- What's being added/changed: a Run-Input Contract (`repoUrl` / `baseBranch` / `storyRef` /
  `credentialsRef` / optional `jiraBaseUrl` / `trackerOverride`); a **Phase -1** stage that clones
  the target repo into a per-`runId` working dir via a `Workspace` + `LocalFilesystem` resolver; a
  pluggable per-run sandbox (`LocalSandbox` default, remote-swappable); a `credentialsRef`→token
  resolver; a re-materialize-on-resume gate; and working-dir / sandbox cleanup + orphan GC. The
  single per-repo lock file is retired entirely — per-`runId` working dirs make concurrent runs
  isolated by construction (FR22).
- How it integrates: purely **additive** to `src/mastra/index.ts` — no rewrite of existing agents
  or scorers. Every cwd-dependent operation in downstream epics resolves against `state.workingDir`
  via the `repoRoot(requestContext)` accessor (FR21); no stage may rely on `process.cwd()`.
- Success criteria: a conforming target repo clones into an isolated per-run working dir and HALTs
  fast if it lacks a `docs/` tree; two concurrent runs receive distinct working dirs; all
  target-repo code execution is confined to the sandbox; resolved secrets never appear in
  state/snapshots/traces; a killed run re-materializes its working tree from `origin` on resume; and
  clean completion / deny leaves no working dir while suspend / HALT preserve the snapshot.

## Stories Breakdown

**Epic Story Guidelines:**

- **User-Value First:** organized by the provisioning lifecycle (contract → clone → sandbox → auth →
  re-materialize → cleanup), each delivering a usable provisioning capability.
- **No Forward Dependencies:** each story is independently completable in sequence; nothing depends
  on a later story within the epic.
- **Incremental Technical Setup:** the `Workspace`, sandbox, and credential resolver are introduced
  only in the story that first needs them.

> **Scope note:** This epic carries **6 stories**, above the `create-epic` 1–3-story guideline. It
> is transcribed faithfully from the already-approved, multi-epic `develop-story-workflow` PRD (which
> sized the work via `create-prd`), not authored as a fresh small enhancement — so the epic structure
> follows the PRD rather than the small-enhancement cap.

### Stories Overview

| Story | PRD ref | Status         | Priority | Description                                                          |
| ----- | ------- | -------------- | -------- | ------------------------------------------------------------------- |
| 6.1   | 0.1     | ✅ Complete (PR #51) | High     | Run-Input Contract + repo-URL parsing                              |
| 6.2   | 0.2     | ✅ Complete (PR #57) | High     | Phase -1 provisioning (clone into per-`runId` working dir)         |
| 6.3   | 0.3     | ✅ Complete (PR #58) | High     | Pluggable per-run sandbox                                          |
| 6.4   | 0.4     | ✅ Complete (PR #59) | High     | GitAuth + credentials resolver                                    |
| 6.5   | 0.5     | ✅ Complete (PR #60) | Medium   | Re-materialize-on-resume gate                                      |
| 6.6   | 0.6     | ✅ Complete (PR #61) | Medium   | Working-dir / sandbox cleanup + orphan GC                         |

### Story 6.1: Run-Input Contract + repo-URL parsing

As a framework operator,
I want to start a run by naming a target repo + story + credentials reference,
So that one Mastra service can drive any conforming GitHub/Bitbucket repo.

**Acceptance Criteria:**

**Given** a run-input payload,
**When** the workflow starts,
**Then** the `inputSchema` carries `repoUrl`, `baseBranch` (default `develop`), `storyRef`,
`credentialsRef`, and optional `jiraBaseUrl` / `trackerOverride`,
**And** a deterministic parser derives `repoHost` / `repoOwner` / `repoName` from `repoUrl` and
writes them to state,
**And** an invalid `repoUrl` HALTs cleanly.

**Integration Verification:** github.com, bitbucket.org, and an enterprise-host fixture each parse
to the documented fields; existing workflows/registrations are unaffected; `tsc --noEmit` is clean.

### Story 6.2: Phase -1 provisioning (clone into per-`runId` working dir)

As a framework operator,
I want each run to clone its target repo into an isolated per-`runId` working directory,
So that concurrent runs never collide and every stage operates on its own checkout.

**Acceptance Criteria:**

**Given** a parsed run input,
**When** Phase -1 runs,
**Then** a `Workspace({ filesystem resolver, sandbox })` routes a per-`runId` working dir,
**And** the provision step clones `repoUrl`@`baseBranch` into it and writes `workingDir` /
`provisioned` to state and `requestContext`,
**And** it **HALTs fast if the clone lacks a `docs/` tree** (conforming per CR6) — before any branch
or tracker side-effect,
**And** it wires the `repoRoot(requestContext)` re-rooting accessor (FR21).

**Integration Verification:** a seed target-repo fixture clones and resolves `workingDir`; a repo
without `docs/` HALTs; two concurrent runs get distinct working dirs (FR22).

**Rollback:** provisioning is additive; on failure the partial working dir is removed by cleanup
(Story 6.6).

### Story 6.3: Pluggable per-run sandbox

As a framework operator,
I want all target-repo command execution confined to a per-run sandbox bound to the clone,
So that untrusted repo code can never run in the Mastra host process.

**Acceptance Criteria:**

**Given** a provisioned working dir,
**When** the sandbox is bound,
**Then** a sandbox abstraction binds to `workingDir` and carries `sandboxId`,
**And** `LocalSandbox` is the default (trusted repos) while the interface allows a remote sandbox
(E2B/Modal/Daytona/Blaxel) to be selected per run without code change (NFR9),
**And** all target-repo command execution (tests/build/install) goes through the sandbox, never the
host process.

**Integration Verification:** a fixture command runs in the sandbox bound to the clone; selecting a
stub "remote" sandbox routes through the same interface; the host process never execs target-repo
code.

### Story 6.4: GitAuth + credentials resolver

As a framework operator,
I want git and tracker credentials resolved per-run from an opaque reference,
So that one service can span many repos and orgs without global tokens or leaked secrets.

**Acceptance Criteria:**

**Given** a `credentialsRef` and a configured secret backend,
**When** clone/push and tracker calls need credentials,
**Then** `credentialsRef` resolves per-run to a scoped git credential (GitHub App installation token
preferred; Bitbucket app-password / Jira API-token equivalents) used by clone + push, and to the
tracker API token via `resolveTracker()`,
**And** only the reference is persisted while resolved secrets are redacted from traces/snapshots
(NFR8),
**And** an env-namespace map is the MVP backend,
**And** a missing ref degrades to "log and continue" for non-blocking tracker calls (FR16).

**Integration Verification:** a fixture `credentialsRef` resolves to a token used for a (mocked)
clone+push; the token never appears in state/snapshot/trace; a missing ref degrades gracefully for
non-blocking tracker calls.

### Story 6.5: Re-materialize-on-resume gate

As a framework operator,
I want a resumed run to reconstruct its working tree from `origin`,
So that durability and approval suspends survive a cold process without losing committed work.

**Acceptance Criteria:**

**Given** a resumed run whose `workingDir` is missing or incomplete,
**When** the gate runs before the resume-detector (FR13),
**Then** a deterministic gate re-runs Phase -1 — re-clone + `git fetch` + `git checkout
state.storyBranch` — then re-attaches/re-provisions the sandbox (FR12a),
**And** it relies on the "push at every stage boundary" invariant,
**And** if the story branch is absent on `origin` after re-clone it emits a `blockingIssues[]` entry
and HALTs for manual recovery.

**Integration Verification:** killing a run mid-develop and resuming in a fresh process reconstructs
`workingDir` from `origin` and continues from the correct stage in <2s warm (NFR3); a deleted
artifact still forces an idempotent stage re-run (composes with the resume-detector, global Epic 11 —
Resume, Durability & Observability, Story 11.3).

### Story 6.6: Working-dir / sandbox cleanup + orphan GC

As a framework operator,
I want per-run working dirs and sandboxes torn down on completion but preserved on suspend/HALT,
So that resources are reclaimed without destroying a resumable run's recovery anchor.

**Acceptance Criteria:**

**Given** a run reaching a terminal or paused state,
**When** cleanup runs,
**Then** `options.onFinish` / `onError` remove the per-run working dir and tear down the sandbox on
**clean completion** and on a gate **deny/abort**,
**And** they do **NOT** clean up on **suspend** or on **HALT/escalation** (decision D2 — a halt
preserves its snapshot and leaves the working dir for re-materialization, FR23),
**And** an out-of-band TTL sweeper GCs orphaned working dirs/sandboxes left by hard kills without
deleting a preserved halt/suspend snapshot before its retention TTL.

**Integration Verification:** a clean completion leaves no working dir and no live sandbox; a
suspended **and** a HALTed run each leave the working dir/snapshot intact for re-materialization/
resume; an aged orphan dir is swept; the snapshot survives the filesystem sweep.

**Status Indicators**:

- ❌ Not Started
- 🔄 In Progress
- ⚠️ Blocked
- ✅ Complete

## Story Flow

```yaml
---
title: Epic 6 — Workspace Provisioning Value Stream
type: Value Stream (flowchart)
assumptions: >
  Contract + provisioning land first; sandbox and auth build in parallel atop the
  clone; re-materialize and cleanup layer on top. 6.5 reuses 6.4's credential
  resolver to re-clone; 6.6 hangs off the workflow lifecycle hooks.
---
```

```mermaid
flowchart TD
    S61["6.1 Run-Input Contract<br/>+ repo-URL parsing"]
    S62["6.2 Phase -1 provisioning<br/>(clone → per-runId workingDir)"]
    S63["6.3 Pluggable per-run sandbox"]
    S64["6.4 GitAuth + credentials resolver"]
    S65["6.5 Re-materialize-on-resume gate"]
    S66["6.6 Cleanup + orphan GC"]

    S61 --> S62
    S62 --> S63
    S62 --> S64
    S63 --> S65
    S64 --> S65
    S65 --> S66
```

## Compatibility Requirements

- [ ] Existing APIs remain unchanged — registration is additive to `src/mastra/index.ts`; the
      `weatherAgent` / composite-store / `PinoLogger` / `Observability` / `MastraEditor` composition
      loads and runs unchanged.
- [ ] Database schema changes backward compatible — reuses the existing LibSQL run/snapshot store;
      no schema migration.
- [ ] UI changes follow existing patterns — n/a (headless workflow); the new workflow renders in
      Mastra Studio.
- [ ] Performance impact minimal — warm resume continues in <2s (NFR3); provisioning cost is per-run
      and isolated.
- [ ] No global secrets — credentials resolved per-run from `credentialsRef`; only the reference is
      persisted (NFR8).

## Risk Mitigation

- **Primary Risk:** arbitrary code execution — running a target repo's tests/build/install scripts
  is ACE on the executing host.
- **Mitigation:** all target-repo code runs in a per-run sandbox (NFR9); the `LocalSandbox`/host
  default is gated to **trusted** repos and untrusted repos require a remote sandbox; clone/push
  credentials are repo-scoped and short-lived; the workspace root isolates per-run dirs. Durability
  risk is covered by the re-materialize-on-resume gate (FR12a) plus the "push at every stage
  boundary" invariant; auth/secret-leak risk by per-run `credentialsRef` resolution with redaction
  (NFR8); resource-leak risk by terminal-state teardown plus a TTL garbage collector (FR23).
- **Rollback Plan:** the epic is purely additive — remove the workflow registration line in
  `src/mastra/index.ts`; no existing shared state is touched, and partial working dirs are removed by
  Story 6.6 cleanup / TTL GC.

## Definition of Done

- [ ] All 6 stories completed with acceptance criteria met
- [ ] Existing functionality verified (`weatherAgent` + composition load/run unchanged; `tsc
      --noEmit` clean)
- [ ] Integration points working correctly (Phase -1 clone, sandbox binding, credential resolution,
      re-materialize, cleanup)
- [ ] Documentation updated appropriately (PRD cross-references intact)
- [ ] No regression in existing features

## Completion Tracking

**Review**: ✅ All review recommendations from `epic.6.review.1.workspace-provisioning-multi-repo-isolation.md` implemented 2026-06-05

**Epic Progress**: [50%] (3 of 6 stories accepted)

**Timeline**:

- **Started**: 2026-06-05
- **Target**: 2026-07-17 *(estimate — adjust at sprint planning)*
- **Completed**: TBD

**Story Completion**:

- Story 6.1: ✅ Complete (PR #51)
- Story 6.2: ✅ Complete (PR #57)
- Story 6.3: ✅ Complete (PR #58)
- Story 6.4: 📝 Ready for Development
- Story 6.5: 📝 Ready for Development
- Story 6.6: ❌ Not Started

**Update Progress**: Calculate as (completed stories / total stories) × 100

<!-- github-sync-changelog-start -->
## Change Log

| Date (UTC)       | Change                                                                 |
|------------------|------------------------------------------------------------------------|
| 2026-06-06 | Status reconciled → 🔄 In Progress (6.1/6.2/6.3 accepted, 6.4 ready); synced to GitHub issue #42 |
| 2026-06-10 14:20 | Re-synced #42: added `📋 Parent PRD` link; dropped stale `PRD source` metadata row (`prd_source` now a resolvable path); `priority:critical` label + board P0 mirrored |
<!-- github-sync-changelog-end -->

