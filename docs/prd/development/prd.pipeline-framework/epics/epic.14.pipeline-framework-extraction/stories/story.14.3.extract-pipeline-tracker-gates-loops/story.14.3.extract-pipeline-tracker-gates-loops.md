---
epic: epic.14.pipeline-framework-extraction
epic_number: 14
story_number: 3
title: "Extract pipeline/tracker + pipeline/gates + pipeline/loops (move-only)"
status: "accepted"
priority: "High"
pr_number: 178
completed_date: 2026-06-15
prd_source: "docs/prd/development/prd.pipeline-framework/prd.pipeline-framework.md"
story_type: "refactor (move-only relocation; no behavioural change)"
risk_level: "medium"
estimated_effort_hours: 8
created: 2026-06-13
updated: 2026-06-13
dependencies: [story.14.1.extract-pipeline-state, story.14.2.extract-pipeline-workspace-tools]
github_issue: 167
---

# Story 14.3: Extract `pipeline/tracker` + `pipeline/gates` + `pipeline/loops` (move-only)

| Field | Value |
|-------|-------|
| GitHub Issue | [#167](https://github.com/Gamaroff/syntact/issues/167) |
| Parent Epic | [#163](https://github.com/Gamaroff/syntact/issues/163) — Pipeline Framework Extraction |
| PRD source | `docs/prd/development/prd.pipeline-framework/prd.pipeline-framework.md` |
| Remediation finding | F10 — ~183 of 189 `.ts` files live under `develop-story/` but are substantively generic |
| Governing ADR | [ADR 0001](../../../../../../../architecture/decisions/adr.0001.pipeline-lifecycle-and-side-effect-ownership.md) — pipeline lifecycle & side-effect ownership |
| Position in code chain | 14.1 (state) → 14.2 (workspace/tools) → **14.3 (tracker/gates/loops)** → 14.4 (factory) → 14.5 (agents) |
| Depends on | Story 14.1 (`pipeline/` layer + base-schema pattern) **and** Story 14.2 (`pipeline/workspace/` + `pipeline/tools/`; leaves `auth/` + `tracker/` for this story) |

> **Third code story of Epic 14.** Story 14.1 created the `src/mastra/pipeline/` layer (durable state)
> and Story 14.2 relocated the workspace lifecycle + the six generic tool families. This story
> relocates the next three subsystems — the **tracker integration seam** (github/jira/bitbucket
> adapters, hooks, credential resolution, retry), the **approval-gate machinery** (the four Epic 13
> gates + decision vocabularies + on-halt teardown), and the **bounded-loop guards** (`MAX_ITER` /
> `MAX_QA_CYCLES` exit predicates + stall detection) — into `pipeline/tracker/`, `pipeline/gates/`,
> and `pipeline/loops/`. **Move-only: no behavioural change, byte-equivalent runtime.** The proof is
> the 57 specs + 12 harnesses passing with assertions unedited and `tsc --noEmit` clean.

## Status

accepted

> **Review**: ✅ All review recommendations from `story.14.3.review.1.extract-pipeline-tracker-gates-loops.md` implemented 2026-06-15 (completed Task 4 consumer enumeration; corrected Scope Partition; refreshed spec/consumer counts).

## Story

**As a** pipeline maintainer,
**I want** the tracker adapters, approval-gate machinery, and bounded-loop logic moved into `pipeline/`,
**so that** the integration seams and control-flow guards are shared, single-owned, and idempotent across descriptors.

## Acceptance Criteria

1. **`pipeline/tracker/` owns the tracker integration seam and credential resolution.**
   `src/mastra/pipeline/tracker/` contains the relocated tracker subsystem — the provider-agnostic
   **contract** (`tracker-adapter.ts`), the three **adapters** + their **factories**
   (`github-adapter.ts`+spec / `github-factory.ts`, `jira-adapter.ts`+spec / `jira-factory.ts`,
   `bitbucket-adapter.ts`+spec / `bitbucket-factory.ts`), **resolution** (`resolve-tracker.ts`+spec),
   **hooks** (`tracker-hooks.ts`+spec), **publish** (`publish-tracker-adapter.ts`+spec), **retry**
   (`with-retry.ts`+spec), and **tracker creds** (`creds.ts`+spec). The credential family from
   `tools/develop-story/auth/` (`git-auth.ts`+spec, `secret-backend.ts`+spec) relocates to
   `src/mastra/pipeline/tracker/auth/` — see the **Scope Partition** for why `auth/` lands here (14.2
   deferred it to this story). No file is renamed, no export is changed, no logic is touched.
2. **`pipeline/gates/` owns the approval-gate machinery.** `src/mastra/pipeline/gates/` contains the
   relocated **gate registry** (`approval-gates.ts`+spec), the **decision vocabularies**
   (`approval-decision.ts`+spec, `on-halt-decision.ts`+spec), the **suspend orchestration**
   (`approval-gate-step.ts`, `on-halt-gate-step.ts`), the **gate→tracker transport**
   (`approval-transport.ts`+spec), and the **resume gate decision** (`resume-gate-decision.ts`+spec,
   flattened out of `steps/`). The four Epic 13 approval gates (review-clarifications,
   qa-clarifications, pre-finalise, on-halt) are unchanged in behaviour. The **stage payload builders**
   (`qa-clarifications-payload.ts`, `review-clarifications-payload.ts`) **stay** in
   `workflows/develop-story/` — see Scope Partition.
3. **`pipeline/loops/` owns the bounded-loop guards.** `src/mastra/pipeline/loops/` contains the
   relocated **exit predicates + caps** (`develop-loop-check.ts`+spec with `MAX_ITER=5`,
   `qa-loop-check.ts`+spec with `MAX_QA_CYCLES=5` and `isQaGateExit`) and the **stall detector**
   (`loop-audit-agent.ts`). Both bounded loops are unchanged in behaviour. The story-flavoured
   per-iteration **body steps** (`develop-loop-body-step.ts`, `qa-loop-body-step.ts`) and the
   `.dountil` wiring in `develop-story-workflow.ts` **stay** — they orchestrate story agents/tools and
   belong to the factory (14.4) / agent (14.5) passes. All import paths are updated, all relocated
   specs/harnesses pass unchanged, and **no re-export shim is left behind** in any old location.

**Integration Verification:**

- **IV1:** All 57 specs + 12 harnesses pass unchanged — especially the gate harnesses
  (`approval-gate-step.harness.ts`, `on-halt-gate-step.harness.ts`, `approval-transport.harness.ts`
  move with the machinery; `pre-finalise-gate.harness.ts`, `review-clarifications-gate.harness.ts`,
  `qa-clarifications-gate.harness.ts`, `deny-teardown.harness.ts`, `resume-represent.harness.ts` stay
  but consume the moved machinery at its new path).
- **IV2:** GitHub/Jira/Bitbucket adapter behaviour identical (marker-keyed upsert, no-op transitions,
  board-move warnings) — proven by the 8 tracker specs plus the gate/transport harnesses that
  exercise the adapters (CR4); credential resolution (`resolveGitAuth`, `resolveSecret`,
  `resolveTrackerToken`) behaves identically from `pipeline/tracker/auth/` + `pipeline/tracker/creds`.
- **IV3:** Gate suspend/resume payloads byte-identical; loop bounds (`MAX_ITER`, `MAX_QA_CYCLES`) and
  HALT-with-snapshot unchanged; tracker side-effects remain idempotent and single-owned (ADR 0001
  inv 4); `tsc --noEmit` clean.

## Tasks / Subtasks

> Detailed implementation guide: [story.14.3.plan.extract-pipeline-tracker-gates-loops.md](story.14.3.plan.extract-pipeline-tracker-gates-loops.md)
>
> **Scope reminder:** this is a *move-only* relocation. No file is renamed, no symbol is renamed or
> retyped, no logic changes. The only structural change is the directory each file lives in plus the
> relative import paths that point at it. The three new directories are `src/mastra/pipeline/tracker/`
> (with an `auth/` subdir), `src/mastra/pipeline/gates/`, and `src/mastra/pipeline/loops/`. The one
> design judgment is the **Scope Partition** (below) — which files are generic seam/guard machinery
> (move now) vs. story-flavoured composition (stay → 14.4/14.5).

- [x] Task 1: Move the tracker seam + credential resolution into `pipeline/tracker/` (AC: 1)
  - [x] `git mv` the entire `src/mastra/tools/develop-story/tracker/` set into
        `src/mastra/pipeline/tracker/`: `tracker-adapter.ts`, `github-adapter.ts`(+spec),
        `github-factory.ts`, `jira-adapter.ts`(+spec), `jira-factory.ts`, `bitbucket-adapter.ts`(+spec),
        `bitbucket-factory.ts`, `resolve-tracker.ts`(+spec), `tracker-hooks.ts`(+spec),
        `publish-tracker-adapter.ts`(+spec), `with-retry.ts`(+spec), `creds.ts`(+spec)
        [Source: src/mastra/tools/develop-story/tracker/ listing]
  - [x] `git mv` `src/mastra/tools/develop-story/auth/` → `src/mastra/pipeline/tracker/auth/`:
        `git-auth.ts`(+spec), `secret-backend.ts`(+spec) — keeps the `auth/` grouping inside `tracker/`
        (Scope Partition judgment) [Source: story.14.2 §Scope Partition — auth → 14.3 `pipeline/tracker/…creds`]
  - [x] Preserve every **intra-tracker `./` import** unchanged (all targets move together):
        `resolve-tracker.ts` → `./creds.ts` + `./tracker-adapter`; `publish-tracker-adapter.ts` →
        `./resolve-tracker.ts` + `./tracker-adapter`; `tracker-hooks.ts` → `./with-retry.ts` +
        `./resolve-tracker.ts` + `./tracker-adapter` — keep the `.ts` extension on runtime imports
        [Source: resolve-tracker.ts:15-21; publish-tracker-adapter.ts:15-21; tracker-hooks.ts:15-17]
  - [x] Delete the now-empty `src/mastra/tools/develop-story/tracker/` and `…/auth/` directories (no
        shim) [Source: AC1; AC3]

- [x] Task 2: Move the approval-gate machinery into `pipeline/gates/` (AC: 2)
  - [x] `git mv` from `src/mastra/workflows/develop-story/` to `src/mastra/pipeline/gates/`:
        `approval-gates.ts`(+spec), `approval-decision.ts`(+spec), `on-halt-decision.ts`(+spec),
        `approval-gate-step.ts`, `on-halt-gate-step.ts`, `approval-transport.ts`(+spec), and the three
        moving harnesses `approval-gate-step.harness.ts`, `on-halt-gate-step.harness.ts`,
        `approval-transport.harness.ts` [Source: gates subsystem map]
  - [x] `git mv` `src/mastra/workflows/develop-story/steps/resume-gate-decision.ts`(+spec) →
        `src/mastra/pipeline/gates/` (flatten out of `steps/`, matching 14.2's flat `pipeline/tools/`)
        [Source: steps/resume-gate-decision.ts]
  - [x] Preserve the **intra-gate `./` imports** (targets move together): `approval-gate-step.ts` →
        `./approval-decision`; `on-halt-gate-step.ts` → `./approval-gates` + `./approval-decision` +
        `./on-halt-decision`; `approval-transport.ts` → `./approval-decision`
        [Source: approval-gate-step.ts:8; on-halt-gate-step.ts:2-4; approval-transport.ts:1]
  - [x] **Leave** the stage payload builders `qa-clarifications-payload.ts` /
        `review-clarifications-payload.ts` and the three stage/finalise harnesses
        (`pre-finalise-gate.harness.ts`, `review-clarifications-gate.harness.ts`,
        `qa-clarifications-gate.harness.ts`) in `workflows/develop-story/` (Scope Partition)
        [Source: Dev Notes — Scope Partition]

- [x] Task 3: Move the bounded-loop guards into `pipeline/loops/` (AC: 3)
  - [x] `git mv` `src/mastra/workflows/develop-story/steps/develop-loop-check.ts`(+spec) and
        `qa-loop-check.ts`(+spec) → `src/mastra/pipeline/loops/` (the `MAX_ITER` / `MAX_QA_CYCLES` caps
        and `isQaGateExit` live in these files) [Source: develop-loop-check.ts; qa-loop-check.ts]
  - [x] `git mv` `src/mastra/agents/develop-story/loop-audit-agent.ts` → `src/mastra/pipeline/loops/`
        (the stall detector named by the loops AC) [Source: loop-audit-agent.ts]
  - [x] **Leave** the body steps `develop-loop-body-step.ts` / `qa-loop-body-step.ts` and the
        `.dountil` wiring in `develop-story-workflow.ts` in place (Scope Partition — story-flavoured
        orchestration; → 14.4 factory / 14.5 agents) [Source: Dev Notes — Scope Partition]
  - [x] Keep `qa-loop-check.ts` relative-import-free (it imports nothing) so its spec keeps loading
        under `--experimental-strip-types`; keep the `.ts` extension on
        `develop-loop-check.ts` → `story-status.ts` (transitional seam, see below)
        [Source: develop-loop-check.ts:6; project memory — test-runner-strip-types-constraints]

- [x] Task 4: Update the cross-directory import sites (AC: 1, 2, 3)
  - [x] **Tracker/auth consumers** → new `pipeline/tracker/…` paths: `resolve-tracker-step.ts`
        (factories + publish + secret-backend), `resolve-credentials-step.ts` (secret-backend +
        git-auth + creds), `create-branch-step.ts` / `create-pr-step.ts` / `commit-step.ts` /
        `finalise-step.ts` (tracker-hooks), `rematerialize-gate-step.ts` (auth), `qa-loop-body-step.ts`
        (GitCredential type from auth) [Source: grep — tracker/auth importers]
  - [x] **`pipeline/workspace/` → `pipeline/tracker/auth/`** (resolves 14.2's transitional seam):
        `provision.ts` (type `GitCredential`), `re-materialize.ts` (type `GitCredential`),
        `resume-run.ts` (runtime `resolveGitAuth`, `resolveSecret`), and **`provision.spec.ts`**
        (runtime `toAuthenticatedUrl` from `git-auth.ts` — **keep the `.ts` extension**) now import
        from `../tracker/auth/…` [Source: story.14.2 §Transitional outbound seams — "Resolves in 14.3";
        grep — pipeline/workspace auth importers]
  - [x] **`pipeline/tools/` (the commit family, also from 14.2) → `pipeline/tracker/auth/`**: the
        Scope Partition narrative implies only `pipeline/workspace/` reaches `auth/`, but the commit
        tools do too — re-path `commit.ts` (type `GitCredential`), `commit-push-tool.ts` (type
        `GitCredential`), and **`commit.spec.ts`** (runtime `toAuthenticatedUrl` from `git-auth.ts` —
        **keep the `.ts` extension**) to `../tracker/auth/git-auth…`
        [Source: grep — pipeline/tools auth importers]
  - [x] **Gate consumers** → new `pipeline/gates/…` paths: `review-story-step.ts`, `finalise-step.ts`,
        `qa-loop-body-step.ts`, `develop-loop-body-step.ts`, **`steps/resume-detector-gate-step.ts`**
        (imports moved `resume-gate-decision` via `./resume-gate-decision`), the staying payload
        builders (`qa-clarifications-payload.ts`, `review-clarifications-payload.ts` → moved
        `approval-decision`), the staying harnesses (`deny-teardown.harness.ts`,
        `resume-represent.harness.ts`, `pre-finalise-gate.harness.ts`,
        `review-clarifications-gate.harness.ts`, `qa-clarifications-gate.harness.ts`), and
        **`pipeline/workspace/resume-gate.harness.ts`** (from 14.2 — imports moved
        `resume-gate-decision`) [Source: grep — gate importers]
  - [x] **Loop consumers** → new `pipeline/loops/…` paths: `develop-story-workflow.ts`
        (`shouldExitDevelopLoop`, `shouldExitQaLoop`), `develop-loop-body-step.ts` (`MAX_ITER`,
        `loopAuditAgent` + `loopAuditOutputSchema`), `qa-loop-body-step.ts` (`MAX_QA_CYCLES`,
        `isQaGateExit`), **`qa-clarifications-payload.spec.ts`** (runtime `isQaGateExit` from
        `qa-loop-check.ts` — **keep the `.ts` extension**), and `src/mastra/index.ts` (the
        `loopAuditAgent` import path) [Source: develop-story-workflow.ts:31,34; index.ts:20,57]
  - [x] Re-path the **transitional outbound seams** (update path only — do NOT move the targets, they
        belong to later passes): `pipeline/gates/approval-gate-step.ts` &
        `pipeline/gates/on-halt-gate-step.ts` → `../../workflows/develop-story/state` (type-only);
        `pipeline/gates/resume-gate-decision.ts` → `../../tools/develop-story/artifacts` (type-only);
        `pipeline/loops/develop-loop-check.ts` → `../../tools/develop-story/story-status.ts` (runtime,
        keep `.ts`); `pipeline/loops/loop-audit-agent.ts` → `../../agents/develop-story/model-config`
        + `../../agents/develop-story/analysis-outputs` (runtime) [Source: Dev Notes — Transitional seams]

- [x] Task 5: Verify the moved harnesses + specs run at the new paths (AC: 1, 2, 3; IV1, IV2)
  - [x] Confirm the moved tracker specs (8) + auth specs (2) + gate specs (5:
        `approval-gates`, `approval-decision`, `on-halt-decision`, `approval-transport`,
        `resume-gate-decision`) + loop specs (2: `develop-loop-check`, `qa-loop-check`) load under
        `--experimental-strip-types` from their new locations with assertions **unedited**
        [Source: epic.14 §Risk Mitigation]
  - [x] Confirm `approval-gate-step.harness.ts`, `on-halt-gate-step.harness.ts`,
        `approval-transport.harness.ts` run green from `pipeline/gates/`; confirm the staying gate
        harnesses (`pre-finalise`, `review-clarifications`, `qa-clarifications`, `deny-teardown`,
        `resume-represent`) run green consuming the moved machinery (IV1)
  - [x] Confirm tracker adapter behaviour + credential resolution are identical (IV2)

- [x] Task 6: Full-suite + typecheck gate (AC: 1, 2, 3; IV1, IV2, IV3)
  - [x] `npm test` — all 57 specs + 12 harnesses pass with assertions unedited
  - [x] `npx tsc --noEmit` — clean (no stale path, no missing module, no dropped `.ts` extension)
  - [x] Confirm no re-export shim remains; `tools/develop-story/tracker/`, `tools/develop-story/auth/`
        no longer exist; the moved gate/loop files no longer live under `workflows/develop-story/`
        (`git grep` proves no stale path)
  - [x] Spot-check gate suspend/resume payloads + loop bounds + tracker idempotency unchanged (IV3)

## Dev Notes

> **Reading guide:** the work is mechanical but wide — three new directories (one with an `auth/`
> subdir), ~35 files moved, ~30 consumer files re-pathed. The single design judgment is the **Scope
> Partition**: which files are generic seam/guard machinery (move now) versus story-flavoured
> composition claimed by later stories (stage payload builders, loop body steps → 14.4/14.5). The hard
> constraints are **no behavioural change** and **assertions unedited** (drift cannot hide behind a
> rewritten test).

### Previous Story Insights

- **Story 14.1 (predecessor)** created `src/mastra/pipeline/` and proved the base-schema + `.extend()`
  pattern, keeping `state.ts` *in place* (re-exporting the composed schema) to avoid import churn.
  That is why the moved gate steps still import `DevelopStoryState` from
  `workflows/develop-story/state` — a transitional type-only seam that resolves in 14.4 when the
  factory genericises state. [Source: story.14.1; story.14.2 §Transitional outbound seams]
- **Story 14.2 (predecessor)** relocated the workspace lifecycle + the six generic tools and
  **explicitly deferred `auth/` and `tracker/` to this story** (its Scope Partition routes `auth/` to
  "`pipeline/tracker/…creds`"). 14.2 left three transitional seams pointing *into* `auth/`
  (`pipeline/workspace/provision.ts`, `resume-run.ts`, `re-materialize.ts` → `tools/develop-story/auth`)
  marked "Resolves in 14.3". **This story resolves them** by moving `auth/` into `pipeline/tracker/auth/`
  and re-pathing those three workspace files. [Source: story.14.2 §Scope Partition; §Transitional outbound seams]
- The relative-import-free discipline (no `./` runtime imports in modules with co-located specs) keeps
  the pure helpers loadable under `--experimental-strip-types`. The tracker pure helpers
  (`tracker-adapter`, `creds`, `with-retry`, the factories) and `qa-loop-check.ts` are already
  relative-import-free; moving them is safe because the only `./` imports that exist between moved
  files (e.g. `resolve-tracker` → `./creds.ts`) move together. [Source: project memory — test-runner-strip-types-constraints]

### Scope Partition — what moves, what stays

This is the one design judgment of the story. Move the **generic integration seam and control-flow
guards**; leave the **story-flavoured composition** that the factory (14.4) and agent (14.5) passes
own. Follow this table so 14.4 inherits a clean boundary.

| Subsystem / file | Current location | 14.3 disposition | Rationale |
|------------------|------------------|:----------------:|-----------|
| `tracker-adapter.ts`, `github-adapter.ts`(+spec)/`github-factory.ts`, `jira-adapter.ts`(+spec)/`jira-factory.ts`, `bitbucket-adapter.ts`(+spec)/`bitbucket-factory.ts`, `resolve-tracker.ts`(+spec), `tracker-hooks.ts`(+spec), `publish-tracker-adapter.ts`(+spec), `with-retry.ts`(+spec), `creds.ts`(+spec) | `tools/develop-story/tracker/` | **→ `pipeline/tracker/`** | Provider-agnostic integration seam (AC1) |
| `git-auth.ts`(+spec), `secret-backend.ts`(+spec) | `tools/develop-story/auth/` | **→ `pipeline/tracker/auth/`** | Credential resolution — 14.2 deferred it here ("`pipeline/tracker/…creds`"); grouped under `tracker/` per epic's "creds" deliverable. **Judgment call** (see note) |
| `approval-gates.ts`(+spec), `approval-decision.ts`(+spec), `on-halt-decision.ts`(+spec), `approval-gate-step.ts`, `on-halt-gate-step.ts`, `approval-transport.ts`(+spec), `resume-gate-decision.ts`(+spec) | `workflows/develop-story/` (+`steps/`) | **→ `pipeline/gates/`** | Generic gate registry + decision vocabularies + suspend/transport machinery (AC2) |
| `develop-loop-check.ts`(+spec), `qa-loop-check.ts`(+spec) | `workflows/develop-story/steps/` | **→ `pipeline/loops/`** | Pure exit predicates + `MAX_ITER`/`MAX_QA_CYCLES` caps + `isQaGateExit` (AC3) |
| `loop-audit-agent.ts` | `agents/develop-story/` | **→ `pipeline/loops/`** | Stall detector — named by the loops AC ("stall detection"). **Judgment call** (see note) |
| `qa-clarifications-payload.ts`, `review-clarifications-payload.ts` | `workflows/develop-story/` | **STAY** | Stage-specific payload builders importing qa/review **agent** output types (`QaGate`, `Clarification`) — descriptor/stage composition; the factory (14.4) owns stage-payload wiring, 14.5 owns the agents whose types they consume |
| `develop-loop-body-step.ts`, `qa-loop-body-step.ts` | `workflows/develop-story/steps/` | **STAY** | Per-iteration orchestration importing story agents (`developAgent`, `qaStoryAgent`, `qaFixAgent`), story tools (`story-status`, `bug-report`), and gate machinery — story-flavoured; → 14.4 factory assembles the loops, 14.5 parameterizes the agents they call |
| `tracker-poll-agent.ts` | `agents/develop-story/` | **STAY** | An agent (not part of the tracker seam — imports only `model-config` + `analysis-outputs`, no `tracker/` adapter); agents are the 14.5 pass |
| `.dountil` wiring + step graph | `develop-story-workflow.ts` | **STAY** | Loop *composition* lives in the workflow graph (ADR 0001 inv 1 — engine owns lifecycle); only the *guards* move |

> **Judgment-call rows (alternatives considered):**
> - **`auth/` → `pipeline/tracker/auth/`.** The epic's tracker deliverable lists "creds", and 14.2
>   explicitly routed `auth/` to "`pipeline/tracker/…creds`". `git-auth` is git clone/push credentials
>   (used by workspace) and `secret-backend` is the generic secret resolver, so a neutral
>   `pipeline/auth/` peer dir was considered — **rejected** because the epic names only
>   tracker/gates/loops as 14.3's directories, and credential resolution is the tracker seam's
>   dependency. Kept as an `auth/` subdir (not flattened) to preserve the family's cohesion vs. the
>   tracker-token `creds.ts`.
> - **`loop-audit-agent.ts` → `pipeline/loops/`.** It is an Agent (and the 14.5 pass owns agents), so
>   leaving it in `agents/develop-story/` was considered — **rejected** because the loops AC explicitly
>   names "stall detection" and this agent is the stall detector; it is *not* one of the six pipeline
>   agent roles 14.5 parameterizes (review/develop/qa/qaFix/finalise/commit), so leaving it would
>   orphan the named deliverable. Its `model-config` / `analysis-outputs` references become transitional
>   outbound seams (below) — the accepted mid-extraction pattern from 14.2.

### Transitional outbound seams (update path, do NOT move the target)

After the move, several `pipeline/` files still point at modules that belong to *later* passes. This
is expected mid-extraction — `pipeline/` reaching sideways at generic-or-not-yet-moved code is **not**
a layering violation (the targets are generic or agent-infra, just unmoved). Update only the relative
path; the targets relocate later. Do not flag these as layering violations in QA.

| From (moved) | Imports | Target (stays) | Kind | Resolves in |
|--------------|---------|----------------|------|-------------|
| `pipeline/gates/approval-gate-step.ts` | `DevelopStoryState` | `workflows/develop-story/state` | type-only (erased) | 14.4 (factory genericises state) |
| `pipeline/gates/on-halt-gate-step.ts` | `DevelopStoryState` | `workflows/develop-story/state` | type-only (erased) | 14.4 |
| `pipeline/gates/resume-gate-decision.ts` | `ArtifactReport` | `tools/develop-story/artifacts` | type-only (erased) | later (artifacts is story-flavoured) |
| `pipeline/loops/develop-loop-check.ts` | `normalizeStatus` | `tools/develop-story/story-status.ts` | runtime (keep `.ts` ext) | later (story-status is story-flavoured) |
| `pipeline/loops/loop-audit-agent.ts` | `agentModelConfig` | `agents/develop-story/model-config` | runtime | 14.5 (agent pass) |
| `pipeline/loops/loop-audit-agent.ts` | `loopAuditOutputSchema` | `agents/develop-story/analysis-outputs` | runtime | 14.5 (agent pass) |

> **Intra-`pipeline/` cross-subsystem imports are fine** (generic → generic): `pipeline/gates/`
> machinery and the moving gate harnesses reach `pipeline/tracker/tracker-hooks` (gate→tracker), and
> `pipeline/workspace/` **and `pipeline/tools/` (the commit family — `commit.ts` / `commit-push-tool.ts`,
> both from 14.2)** reach `pipeline/tracker/auth/` (workspace/tools→tracker). One generic
> subsystem depending on another is expected; the forbidden direction is `pipeline/` → descriptor
> (`workflows/develop-story` runtime, story agents/tools) — kept to the type-only / agent-infra
> transitional seams above.

[Source: approval-gate-step.ts:1; on-halt-gate-step.ts:1; resume-gate-decision.ts:6; develop-loop-check.ts:6; loop-audit-agent.ts:2-6]

### File Locations

- **NEW** `src/mastra/pipeline/tracker/` — receives the 12 tracker modules (8 with specs).
- **NEW** `src/mastra/pipeline/tracker/auth/` — receives `git-auth`/`secret-backend` (+specs).
- **NEW** `src/mastra/pipeline/gates/` — receives the 7 gate modules (5 with specs) + 3 harnesses.
- **NEW** `src/mastra/pipeline/loops/` — receives the 2 check files (+specs) + `loop-audit-agent`.
- **DELETED** `src/mastra/tools/develop-story/tracker/` and `…/auth/` — empty after the move; no shim.
- **MODIFIED (path-only)** ~30 consumer files: tracker/auth importers (workflow steps + the 3
  `pipeline/workspace/` files from 14.2), gate importers (steps + staying payload builders + staying
  harnesses), loop importers (`develop-story-workflow.ts`, body steps, `index.ts`).
- **UNCHANGED** `tracker-poll-agent.ts`, the stage payload builders, the loop body steps, the
  `.dountil` wiring, and `agents/develop-story/{model-config,analysis-outputs}` stay put.
- Naming: lower-`kebab-case`, exported symbols `camelCase`, **no file extensions on relative imports**
  — except the deliberate `.ts` on runtime imports that must load under strip-types
  (`resolve-tracker.ts` → `./creds.ts`, `tracker-hooks.ts` → `./with-retry.ts`/`./resolve-tracker.ts`,
  `develop-loop-check.ts` → `story-status.ts`); preserve every existing `.ts` extension on the move.
  [Source: docs/architecture/concepts/coding-standards.md#naming]

> **Project-structure note:** `source-tree.md` does not yet document the `pipeline/` layer (it predates
> the as-built `workspace/develop-story/` and lists `workflows/` as a planned placeholder). A
> `source-tree.md` refresh is **out of scope** here (tracked under the docs-truth pass, task.4); do not
> edit it in this move-only PR. [Source: docs/architecture/concepts/source-tree.md]

### Testing Requirements

- **Runner:** `npm test` = `node --experimental-strip-types --test "src/**/*.spec.ts"`. Every moved
  module with a co-located spec must stay loadable under strip-types — preserved automatically because
  each pure helper keeps its relative-import-free form and each tool/helper pair (and the intra-tracker
  `./` neighbours) moves together. [Source: package.json scripts; project memory — test-runner-strip-types-constraints]
- **Co-location:** specs move *with* their source into `pipeline/tracker/`, `pipeline/gates/`,
  `pipeline/loops/`; no `__tests__/` dir is introduced. [Source: test-co-location convention]
- **Unedited assertions are the drift-proof:** the 57 specs + 12 harnesses pass **without editing a
  single assertion or expectation** — only `import` path strings change. Touch nothing below the import
  block. [Source: epic.14 §Risk Mitigation]
- **Harnesses exercising the move:** the 3 moving gate harnesses (`approval-gate-step`,
  `on-halt-gate-step`, `approval-transport`) plus the 5 staying gate/teardown/resume harnesses must run
  green from their (new or current) paths against the moved machinery. [Source: gates subsystem map]
- **Typecheck:** `npx tsc --noEmit` clean after every path update — the canary for a missed import, a
  wrong `../` depth, or a dropped `.ts` extension. [Source: epic.14 §Definition of Done — NFR2]

### Manual Testing Steps

> **No running app / UI.** This story moves deterministic modules + agents and their specs/harnesses.
> "Manual testing" is the suite + typecheck + a grep proving no stale path and no shim remain.

**Prerequisites:**

- Clean working tree; `node >= 22.13`; deps installed; Stories 14.1 (`pipeline/state/`) and 14.2
  (`pipeline/workspace/` + `pipeline/tools/`) merged.

**Verification Steps:**

- **AC1:** `ls src/mastra/pipeline/tracker/` → expect the 12 tracker modules (+8 specs) and an `auth/`
  subdir with `git-auth`/`secret-backend` (+specs). `ls src/mastra/tools/develop-story/tracker` and
  `…/auth` → expect **no such directories**.
- **AC2:** `ls src/mastra/pipeline/gates/` → expect `approval-gates`, `approval-decision`,
  `on-halt-decision`, `approval-gate-step`, `on-halt-gate-step`, `approval-transport`,
  `resume-gate-decision` (+specs) and the 3 moving harnesses. Confirm `qa-clarifications-payload` /
  `review-clarifications-payload` still live in `workflows/develop-story/`.
- **AC3:** `ls src/mastra/pipeline/loops/` → expect `develop-loop-check`(+spec),
  `qa-loop-check`(+spec), `loop-audit-agent`. Confirm `develop-loop-body-step` / `qa-loop-body-step`
  still live in `workflows/develop-story/steps/`.
- **IV1 / AC (all):** `npm test` → all specs + harnesses green, assertions unedited.
  `git grep -nE "tools/develop-story/(tracker|auth)/"` and
  `git grep -nE "workflows/develop-story/(approval-|on-halt-|steps/resume-gate-decision|steps/develop-loop-check|steps/qa-loop-check)"`
  and `git grep -n "agents/develop-story/loop-audit-agent"` → **only** the new `pipeline/...` paths
  (no stale path, no shim). `npx tsc --noEmit` → clean.
- **IV2:** Run the tracker specs + the gate/transport harnesses → expect identical adapter behaviour
  (marker-keyed upsert, no-op transitions, board-move warnings) and identical credential resolution.
- **IV3:** Run the gate harnesses → expect byte-identical suspend/resume payloads; run the loop specs →
  expect `MAX_ITER`/`MAX_QA_CYCLES` and HALT outcomes unchanged.

**Edge Cases / Key Risks:**

- **`.ts` extension preservation** — runtime imports carrying `.ts` (`resolve-tracker` → `./creds.ts`,
  `tracker-hooks` → `./with-retry.ts`/`./resolve-tracker.ts`, `develop-loop-check` →
  `story-status.ts`) **must keep the extension** or the strip-types loader fails to resolve them.
- **`../` depth recomputation** — moving from `tools/develop-story/tracker/` (3 deep) and
  `workflows/develop-story/steps/` (4 deep) to `pipeline/tracker|gates|loops/` (2 deep) changes the
  relative distance to every *unmoved* target (state, artifacts, story-status, model-config,
  analysis-outputs). Re-derive each `../` count; `tsc --noEmit` is the canary.
- **Type-only vs runtime imports** — keep `DevelopStoryState`, `GitCredential`, `ArtifactReport`
  imports `import type` (erased) so the relative-import-free property and strip-types loading are
  preserved; promoting them to runtime imports would break the spec loader.
- **Agent tool-wiring invariant (ADR 0001 inv 2)** — when re-pathing tracker imports in the steps, do
  not wire any tracker mutation into an agent's `tools`; tracker writes stay deterministic-step-only.
- **`index.ts` is path-only** — only the `loopAuditAgent` import source changes
  (`./pipeline/loops/loop-audit-agent`); the registered agent set and the `developStoryWorkflow` handle
  are **unchanged** (additive — NFR5).

### Rollback Plan

- **What to revert:** a single move-only PR — the three new `pipeline/tracker/` (+`auth/`),
  `pipeline/gates/`, `pipeline/loops/` directories and the ~30 re-pathed import statements.
- **Revert steps:** revert the PR. `git mv` is reversed, files return to `tools/develop-story/`,
  `workflows/develop-story/`, and `agents/develop-story/`, and consumer imports revert with them. No
  durable state, migration, or data is touched (code-only), so no suspended run is stranded.
- **Impact of rollback:** none at runtime — the relocated modules are byte-identical; only their
  directory and import paths differ.
- **Rollback complexity:** Simple (revert one PR; no migration, no data mutation).

### Technical Constraints

- **Byte-equivalent runtime (NFR4):** every moved module is identical byte-for-byte except its position
  in the tree; the only diffs in the PR are `git mv` renames + `import` path strings. No symbol renamed,
  retyped, or re-exported. [Source: epic.14 §Definition of Done; §Risk Mitigation]
- **ADR 0001 invariants restated (CR3):**
  - *inv 1 — engine owns lifecycle:* the `.dountil` loop composition and gate sequencing stay in the
    workflow graph; only the guards/seam machinery move (no lifecycle migrates into a tool/agent).
  - *inv 2 — tools pure/single-purpose, never agent-callable for commit/tracker:* the tracker adapters
    + hooks stay deterministic-step-only on the move; no tracker mutation gets wired into an agent.
  - *inv 4 — every mutating side-effect single-owned + idempotent on re-entry:* tracker upsert
    idempotency (marker-keyed comments, no-op transitions) is behaviour, not location — unchanged.
  [Source: adr.0001…md#decision (invariants 1,2,4)]
- **No re-export shim, full re-path:** like 14.2, this story deletes the old directories and updates
  every consumer — the blast radius is the ~30 import sites, intentionally, to leave a clean tree for
  14.4. [Source: AC3; epic.14 §Risk Mitigation — one subsystem per story]
- **`tsc --noEmit` clean + additive `index.ts` (NFR2/NFR5):** no workflow registration change — this
  story moves no workflow; the only `index.ts` edit is the `loopAuditAgent` import path. [Source: epic.14 §Definition of Done]

## QA Handoff

**Completed**: [Date]
**Developer**: [Name]
**Branch**: [branch-name]
**PR**: [PR link]

### Summary of Changes

[Developer: confirm the scope boundary you landed on — which files moved to `pipeline/tracker/`
(+`auth/`), `pipeline/gates/`, `pipeline/loops/`; that the stage payload builders, loop body steps,
`tracker-poll-agent`, and the `.dountil` wiring stayed; how you resolved 14.2's `auth/` transitional
seams; and that the diff is byte-equivalent (only renames + import strings).]

### Testing Instructions for QA

[Developer: step-by-step to re-run `npm test`, `npx tsc --noEmit`, the gate harnesses, and the
`git grep` proving no stale `tools/develop-story/{tracker,auth}/...`,
`workflows/develop-story/{moved gate/loop}`, or `agents/develop-story/loop-audit-agent` path and no
shim remain — see Manual Testing Steps.]

### Areas Requiring Special Attention

[Developer: the `.ts`-extension runtime imports (`creds.ts`, `with-retry.ts`, `story-status.ts`);
`../` depth recomputation for the unmoved targets (state, artifacts, story-status, model-config,
analysis-outputs); type-only imports staying type-only; and that no tracker mutation got wired into an
agent during re-pathing.]

### Known Limitations

[Developer: the transitional outbound seams (`pipeline/gates/` → `workflows/develop-story/state` &
`tools/develop-story/artifacts`; `pipeline/loops/` → `tools/develop-story/story-status` &
`agents/develop-story/{model-config,analysis-outputs}`) remain until 14.4 / the agent pass — note this
so QA does not flag them as layering violations.]

### QA Prerequisites Checklist

- [ ] AC1–AC3 + IV1–IV3 verified
- [ ] All 57 specs + 12 harnesses pass with assertions unedited
- [ ] `npx tsc --noEmit` clean
- [ ] `tools/develop-story/tracker/` + `…/auth/` deleted; gate/loop files gone from `workflows`/`agents`; no re-export shim anywhere
- [ ] `git grep` shows no stale moved-file import paths
- [ ] All `.ts` runtime-import extensions preserved (`creds.ts`, `with-retry.ts`, `resolve-tracker.ts`, `story-status.ts`)
- [ ] No tracker mutation wired into any agent's `tools` (ADR 0001 inv 2)
- [ ] `src/mastra/index.ts` change is path-only (`loopAuditAgent`); registered set + `developStoryWorkflow` handle unchanged (NFR5)
- [ ] No console.log / debugging code left in
- [ ] CI/CD pipeline passing

## QA Report

## QA Testing Results

**QA Status**: ✅ PASS
**QA Engineer**: QA Engineer
**Testing Date**: 2026-06-15
**Quality Score**: 100/100
**Gate Decision**: PASS

### QA Report

- **Full Report**: [story.14.3.qa.1.tracker-gates-loops.md](./story.14.3.qa.1.tracker-gates-loops.md)
- **Gate File**: [story.14.3.gate.1.tracker-gates-loops.yml](./story.14.3.gate.1.tracker-gates-loops.yml)

### Test Coverage Summary

- **Acceptance Criteria Tested**: 3/3 (+ IV1–IV3)
- **Tests Executed**: 667 specs + 12 harnesses (all passing)
- **Critical Issues**: 0
- **NFR Status**: Security: PASS, Performance: PASS, Reliability: PASS, Maintainability: PASS

### Key Findings

Move-only relocation verified byte-equivalent — 74-file diff is import-path strings only (84 ins / 84 del, symmetric); all specs + harnesses pass with assertions unedited; `tsc --noEmit` clean; stale-path greps empty. One LOW out-of-scope observation: the `npm run harness` script is stale (pre-existing on the base branch) — harnesses must run via the `tsx` loader.

## Definition of Done - PASSED ✅

**Status:** ACCEPTED

### QA Report Summary

- **QA Report**: [story.14.3.qa.1.tracker-gates-loops.md](./story.14.3.qa.1.tracker-gates-loops.md)
- **Gate File**: [story.14.3.gate.1.tracker-gates-loops.yml](./story.14.3.gate.1.tracker-gates-loops.yml)
- **Gate Status**: ✅ PASS · **Quality Score**: 100/100

All Definition of Done criteria verified:

✅ **Acceptance Criteria:** 3/3 met (+ IV1–IV3 verified) — `pipeline/tracker/`, `pipeline/gates/`, `pipeline/loops/` own the relocated subsystems
✅ **Tests:** 667/667 specs + 12/12 harnesses (via `tsx`); `tsc --noEmit` clean; stale-path greps empty
✅ **PR:** #178 → epic branch `feature/epic.14.pipeline-framework-extraction`
✅ **Documentation:** Dev Agent Record + Change Log updated (root CHANGELOG N/A — internal refactor)
✅ **Security:** PASS — credential family relocated byte-equivalent, no new secrets
✅ **Maintainability:** PASS (improved) — seam/gate/loop machinery now single-owned under `pipeline/`
⚠️ **Compliance:** N/A — internal framework refactor

Move-only relocation verified **byte-equivalent**: 74-file diff is import-path strings only (84 ins / 84 del, symmetric).

**Story marked as ACCEPTED on:** 2026-06-15

**Detailed Verification Log:** See [story.14.3.dod.1.tracker-gates-loops.md](./story.14.3.dod.1.tracker-gates-loops.md).

## Bug Reports

### Open Bugs

[No open bugs]

### In QA Verification

[No bugs in verification]

### Closed Bugs

[No closed bugs]

## Dev Agent Record

### Implementation Summary

Move-only relocation of three generic subsystems into the `src/mastra/pipeline/` layer, completed in one pass. **74 files changed, 84 insertions / 84 deletions — perfectly symmetric**, confirming a pure path-only change (every edited line is a 1:1 import-string replacement; zero net lines added or removed; no symbol, type, or logic change). 44 files relocated via `git mv` (history preserved); 41 files re-pathed (consumers + moved files' transitional seams). Proof: `npm test` 667/667 specs pass, all 12 harnesses pass (via the `tsx` loader — see Testing Results), `tsc --noEmit` clean, and the `git grep` stale-path gates return no hits.

**Start Date**: 2026-06-15
**Completion Date**: 2026-06-15

### Implementation Approach

- **Task 1 — `pipeline/tracker/`**: `git mv` the 20-file tracker seam + the 4-file `auth/` credential family (→ `pipeline/tracker/auth/`). Intra-set `./` imports left unchanged (all targets moved together). Source dirs `tools/develop-story/{tracker,auth}/` removed (no shim).
- **Task 2 — `pipeline/gates/`**: `git mv` the gate machinery (approval-gates, approval-decision, on-halt-decision, approval-gate-step, on-halt-gate-step, approval-transport + specs + 3 moving harnesses) and `resume-gate-decision`(+spec) flattened out of `steps/`. Scope-Partition stays (payload builders + pre-finalise/review-/qa-clarifications harnesses) left in `workflows/develop-story/`.
- **Task 3 — `pipeline/loops/`**: `git mv` `develop-loop-check`(+spec), `qa-loop-check`(+spec), `loop-audit-agent`. Body steps + `.dountil` wiring left in place (Scope Partition).
- **Task 4 — consumer re-path sweep**: 73 import strings re-pathed across 34 files via a quote-bounded exact-match script (each replacement asserted to match exactly once), plus 11 more for the 14.2-created `pipeline/tools/` + `pipeline/workspace/` auth consumers and 3 stale path references in comments. Strip-types `.ts` runtime extensions preserved on the documented seams (`develop-loop-check`→`story-status.ts`, the `.spec.ts` runtime imports).
- **Tasks 5–6 — verify + gate**: `tsc --noEmit` run after the sweep (clean), full spec + harness suites green, stale-path greps empty, source dirs confirmed gone.

**Deviation from plan (corrected):** the plan's Task-4 seam table (and story line 196) directed `pipeline/loops/loop-audit-agent.ts` → `../../agents/develop-story/model-config`. The actual file is `src/mastra/agents/model-config.ts` (not under `develop-story/`), so the correct re-path is **`../../agents/model-config`** — verified by `find` before editing and confirmed by `tsc`. `analysis-outputs` → `../../agents/develop-story/analysis-outputs` was correct as written.

### Testing Results

- **Specs (`npm test`)**: 667 tests / 21 suites — **667 pass, 0 fail**. Assertions unedited.
- **Harnesses**: 12/12 pass — **must be run via the `tsx` loader**: `node --import tsx --test "src/**/*.harness.ts"`. ⚠️ The `npm run harness` script (`node --experimental-strip-types ...`) is **stale/broken independent of this story** — bare strip-types cannot resolve the harnesses' extensionless relative imports. Confirmed identically 0/12 on the untouched base commit `3a7bb85`, so this is a pre-existing tooling gap (out of scope for a move-only story), not a regression. **QA: use the `tsx` command above for harnesses.**
- **Typecheck (`tsc --noEmit`)**: clean.
- **Stale-path gates**: `git grep` for `tools/develop-story/(tracker|auth)/`, `agents/develop-story/loop-audit-agent`, and the moved gate machinery outside `pipeline/gates/` — all return no import hits. Source dirs `tools/develop-story/{tracker,auth}/` no longer exist.

### File List

**Moved (44, via `git mv` — history preserved):**
- `pipeline/tracker/` ← `tools/develop-story/tracker/` (20): tracker-adapter, github/jira/bitbucket adapters(+specs) + factories, resolve-tracker(+spec), tracker-hooks(+spec), publish-tracker-adapter(+spec), with-retry(+spec), creds(+spec)
- `pipeline/tracker/auth/` ← `tools/develop-story/auth/` (4): git-auth(+spec), secret-backend(+spec)
- `pipeline/gates/` ← `workflows/develop-story/` (+`/steps`) (15): approval-gates(+spec), approval-decision(+spec), on-halt-decision(+spec), approval-gate-step, on-halt-gate-step, approval-transport(+spec), resume-gate-decision(+spec), and harnesses approval-gate-step/on-halt-gate-step/approval-transport
- `pipeline/loops/` ← `workflows/develop-story/steps` + `agents/develop-story` (5): develop-loop-check(+spec), qa-loop-check(+spec), loop-audit-agent

**Modified (41, import path strings only):** moved files' transitional seams (gates→`workflows/develop-story/state`, `tools/develop-story/artifacts`, `../tracker/...`; loops→`../../tools/develop-story/story-status.ts`, `../../agents/model-config`, `../../agents/develop-story/analysis-outputs`); tracker/auth consumers in `workflows/develop-story/steps/` (resolve-tracker-step, resolve-credentials-step, create-branch-step, create-pr-step, commit-step, finalise-step, rematerialize-gate-step, qa-loop-body-step); gate consumers (review-story-step, finalise-step, qa-loop-body-step, develop-loop-body-step, resume-detector-gate-step, qa-/review-clarifications-payload(+spec), deny-teardown/resume-represent/pre-finalise/review-/qa-clarifications harnesses); loop consumers (develop-story-workflow, develop-loop-body-step, qa-loop-body-step, `src/mastra/index.ts`); 14.2 pipeline-internal auth consumers (`pipeline/tools/commit.ts`/`commit-push-tool.ts`/`commit.spec.ts`, `pipeline/workspace/provision.ts`/`provision.spec.ts`/`re-materialize.ts`/`resume-run.ts`, `pipeline/workspace/resume-gate.harness.ts`); 3 comment path references (`pipeline/workspace/provision.ts`, `pipeline/state/pipeline-state.ts`, `pipeline/tracker/tracker-hooks.ts`).

### Notes

- `tracker-poll-agent.ts` left untouched (imports only `model-config` + `analysis-outputs`, not a tracker consumer) — confirmed.
- Some valid-but-non-idiomatic `../../pipeline/workspace/...` imports inside the moved gate harnesses were left as-is (they still resolve correctly from `pipeline/gates/`); only broken paths were changed, minimizing diff surface per the move-only principle.

## Change Log

| Date | Version | Description | Author |
|------|---------|-------------|--------|
| 2026-06-15 | 1.3 | Move-only relocation implemented: 44 files `git mv`'d into `pipeline/{tracker,gates,loops}` (+`tracker/auth/`), 41 consumers re-pathed. 74 files changed, 84 ins / 84 del (symmetric — path-only). Specs 667/667, harnesses 12/12 (via `tsx`), `tsc` clean, stale-path greps empty. Corrected plan's `model-config` seam target (`agents/` not `agents/develop-story/`). Status → Ready for Review. | Dev Agent |
| 2026-06-13 | 1.0 | Initial draft created by Scrum Master — third code story of Epic 14: relocate the tracker seam (+`auth/` creds), the approval-gate machinery, and the bounded-loop guards into `pipeline/tracker/`, `pipeline/gates/`, `pipeline/loops/` (move-only, byte-equivalent). Scope Partition (payload builders + loop body steps stay; `auth/` + `loop-audit-agent` judgment calls), transitional outbound seams, and ~30-file blast radius documented. Effort 8h, risk medium. | SM Agent |
| 2026-06-15 | 1.2 | Review passed (8.5/10, no critical) — status promoted Draft → Ready for Development. | Review-Story |
| 2026-06-15 | 1.1 | Review pass (review.1): completed Task 4 consumer enumeration — added 7 missed importers of moved files: `pipeline/tools/commit.ts` / `commit-push-tool.ts` / `commit.spec.ts` + `pipeline/workspace/provision.spec.ts` (auth), `steps/resume-detector-gate-step.ts` + `pipeline/workspace/resume-gate.harness.ts` (resume-gate-decision), `qa-clarifications-payload.spec.ts` (qa-loop-check). Flagged the 3 runtime `.ts`-extension imports among them. Corrected the Scope Partition intra-pipeline note (the `pipeline/tools/` commit family also reaches `auth/`, not just `pipeline/workspace/`). Refreshed stale counts: 56→57 specs, ~25→~30 consumer files; fixed `[Source]` line refs for `develop-story-workflow.ts`/`index.ts`. | Review-Story |

<!-- github-sync-changelog-start -->
## GitHub Sync Log

| Date (UTC) | Change |
|------------|--------|
| 2026-06-15 07:54 | Updated #167: refreshed spec count (56→57) + durable `## Document` link pinned to `develop`; mirrored Estimate (8h); state reconciled (open). |
<!-- github-sync-changelog-end -->
