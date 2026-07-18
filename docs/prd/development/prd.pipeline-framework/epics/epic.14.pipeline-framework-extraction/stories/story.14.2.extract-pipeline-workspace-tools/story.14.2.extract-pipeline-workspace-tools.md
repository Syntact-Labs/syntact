---
epic: epic.14.pipeline-framework-extraction
epic_number: 14
story_number: 2
title: "Extract pipeline/workspace + pipeline/tools (move-only)"
status: "accepted"
priority: "High"
prd_source: "docs/prd/development/prd.pipeline-framework/prd.pipeline-framework.md"
story_type: "refactor (move-only relocation; no behavioural change)"
risk_level: "medium"
estimated_effort_hours: 8
created: 2026-06-13
updated: 2026-06-15
completed_date: 2026-06-15
pr_number: 177
dependencies: [story.14.1.extract-pipeline-state]
github_issue: 166
---

# [Story 14.2] Extract `pipeline/workspace` + `pipeline/tools` (move-only)

| Field | Value |
|-------|-------|
| GitHub Issue | [#166](https://github.com/Gamaroff/syntact/issues/166) |
| Parent Epic | [#163](https://github.com/Gamaroff/syntact/issues/163) — Pipeline Framework Extraction |
| PRD source | `docs/prd/development/prd.pipeline-framework/prd.pipeline-framework.md` |
| Remediation finding | F10 — ~183 of 189 `.ts` files live under `develop-story/` but are substantively generic |
| Governing ADR | [ADR 0001](../../../../../../../architecture/decisions/adr.0001.pipeline-lifecycle-and-side-effect-ownership.md) — pipeline lifecycle & side-effect ownership |
| Position in code chain | 14.1 (state) → **14.2 (workspace/tools)** → 14.3 (tracker/gates/loops) → 14.4 (factory) → 14.5 (agents) |
| Depends on | Story 14.1 (establishes the `src/mastra/pipeline/` layer + base-schema pattern) |

> **Second code story of Epic 14.** Story 14.1 created the `src/mastra/pipeline/` layer with the
> durable-state subsystem. This story relocates the next two lowest-coupling subsystems — the
> **workspace lifecycle** (provision → sandbox → re-materialize → resume → cleanup) and the **generic
> deterministic tools** (run-command, file-edit, run-tests, repo-root, commit, branch) — into
> `pipeline/workspace/` and `pipeline/tools/`. **Move-only: no behavioural change, byte-equivalent
> runtime.** The proof is the 56 specs + 12 harnesses passing with assertions unedited and
> `tsc --noEmit` clean.

## Status

accepted

**Review**: ✅ Review passed (9.5/10, READY) — recommendations from `story.14.2.review.1.extract-pipeline-workspace-tools.md` implemented 2026-06-14
**Development**: ✅ Complete 2026-06-15 — 25 files relocated via `git mv`; ~40 consumer files re-pathed (import strings only). `tsc --noEmit` clean; 667/667 specs pass; 12/12 harnesses pass via tsx; byte-equivalent (diff is renames + import lines only).
**QA**: ✅ PASS (100/100, `story.14.2.gate.1.*.yml`, 0 issues).
**Accepted**: ✅ 2026-06-15 — all DoD criteria verified (`story.14.2.dod.1.extract-pipeline-workspace-tools.md`).

## Definition of Done - PASSED ✅

**Status:** ACCEPTED

**QA Gate**: ✅ PASS (100/100) — `story.14.2.gate.1.extract-pipeline-workspace-tools.yml`

All Definition of Done criteria verified:

- ✅ **Acceptance Criteria:** AC1–AC3 + IV1–IV3 all met (byte-equivalent move verified against the live tree)
- ✅ **Tests:** 667/667 specs pass with assertions unedited; 12/12 harnesses pass via tsx; `tsc --noEmit` clean
- ✅ **PR:** [#177](https://github.com/Gamaroff/syntact/pull/177) → epic branch; QA gate PASS
- ✅ **Documentation:** story doc + Change Log v1.2 complete (user-facing docs / source-tree refresh N/A — out of scope for move-only)
- ✅ **Security:** no surface changed; FR6 path guard verified identical at new path (IV2)
- ✅ **Compliance:** ADR 0001 invariants (1/2/4) preserved; `index.ts` untouched (NFR5); no CHANGELOG required (internal refactor)

**Detailed Verification Log:** See `story.14.2.dod.1.extract-pipeline-workspace-tools.md`.
**Story marked as ACCEPTED on:** 2026-06-15

## Story

**As a** pipeline maintainer,
**I want** the workspace lifecycle and generic deterministic tools moved into `pipeline/`,
**so that** all descriptors share one provisioning/sandbox/tooling implementation.

## Acceptance Criteria

1. **`pipeline/workspace/` owns the workspace lifecycle.** `src/mastra/pipeline/workspace/` contains
   the relocated workspace subsystems — **provision** (`provision.ts`), **sandbox** (`sandbox.ts`),
   **re-materialize** (`re-materialize.ts`), **resume** (`resume-readiness.ts` + `resume-run.ts`),
   **cleanup** (`cleanup.ts`), and the per-run **workspace factory** (`workspace.ts`) — each with its
   co-located `.spec.ts` (where one exists) and integration harness relocated alongside it. No file is
   renamed, no export is changed, no logic is touched.
2. **`pipeline/tools/` owns the six generic tool families.** `src/mastra/pipeline/tools/` contains the
   relocated **run-command** (`run-command-tool.ts`), **file-edit**
   (`file-edit-tools.ts` + `file-edit-ops.ts` + `file-edit-tracking.ts` + `workspace-path-guard.ts`),
   **run-tests** (`run-tests-tool.ts` + `run-tests.ts`), **repo-root** (`repo-root.ts`), **commit**
   (`commit.ts` + `commit-push-tool.ts`), and **branch** (`branch.ts` + `branch-tool.ts`) — **each
   with its tool / pure-helper split intact** (the `createTool(...)` wrapper and the type-strip-safe
   pure helper move together, keeping the wrapper importing the helper).
3. **All import paths updated; no re-export shim left behind.** Every consumer of the moved modules —
   the ~16 workspace importers and ~19 tool-object importers (workflow steps, agents, harnesses) plus
   the 8 story-flavoured tools that import `repo-root` — is updated to the new `pipeline/...` paths.
   `src/mastra/workspace/develop-story/` is deleted (now empty); no compatibility re-export is left in
   either old location. The moved tools retain their ADR 0001 properties — pure, single-purpose, and
   never agent-callable for commit (commit/push remains deterministic-step-only, never wired into an
   agent's `tools`).

**Integration Verification:**

- **IV1:** All 56 specs + 12 harnesses pass unchanged; the file-edit and workspace harnesses
  (`file-edit-tools.harness.ts`, `resume-run.harness.ts`, `resume-gate.harness.ts`) exercise the moved
  code at its new path.
- **IV2:** Sandbox/filesystem provider selection (`SYNTACT_SANDBOX_PROVIDER` → `local` | `remote-stub`)
  and the FR6 path guard (`workspace-path-guard.ts` — story/task-doc refusal, `..`/absolute escape
  denial, `contained: true` confinement) behave identically.
- **IV3:** `tsc --noEmit` clean; no behavioural change in commit/push re-entry semantics (ADR 0001
  inv 4 — deterministic commit throws on empty staging; stage wiring owns verify-then-retry).

## Tasks / Subtasks

> Detailed implementation guide: [story.14.2.plan.extract-pipeline-workspace-tools.md](story.14.2.plan.extract-pipeline-workspace-tools.md)
>
> **Scope reminder:** this is a *move-only* relocation. No file is renamed, no symbol is renamed or
> retyped, no logic changes. The only structural change is the directory each file lives in plus the
> relative import paths that point at it. The two new directories are `src/mastra/pipeline/workspace/`
> and `src/mastra/pipeline/tools/`; `src/mastra/workspace/develop-story/` is removed.

- [x] Task 1: Move the workspace lifecycle into `pipeline/workspace/` (AC: 1)
  - [x] `git mv` the six subsystems + their specs/harnesses from
        `src/mastra/workspace/develop-story/` to `src/mastra/pipeline/workspace/`: `provision.ts`(+spec),
        `sandbox.ts`(+spec), `re-materialize.ts`(+spec), `resume-readiness.ts`(+spec), `resume-run.ts`,
        `cleanup.ts`(+spec), `workspace.ts`, `file-edit-tools.harness.ts`, `resume-run.harness.ts`,
        `resume-gate.harness.ts` [Source: src/mastra/workspace/develop-story/ listing]
  - [x] Relocate `bug-report.harness.ts` to `src/mastra/tools/develop-story/` (beside its subject
        `bug-report.ts`, which is **out of 14.2 scope**) so `workspace/develop-story/` empties cleanly
        — judgment-call row, see Dev Notes [Source: src/mastra/workspace/develop-story/bug-report.harness.ts]
  - [x] Update intra-workspace relative imports that stay within the moved set (they keep their `./`
        form — `resume-run.ts` → `./re-materialize`, `./sandbox`, `./provision`, `./resume-readiness`)
        [Source: src/mastra/workspace/develop-story/resume-run.ts:5-10]
  - [x] Delete the now-empty `src/mastra/workspace/develop-story/` directory (no shim) [Source: AC3]
  - [x] Keep every moved module **relative-import-free where it already is** (provision, sandbox,
        re-materialize, resume-readiness, cleanup) so co-located specs still load under
        `node --experimental-strip-types` [Source: project memory — test-runner-strip-types-constraints]

- [x] Task 2: Move the six generic tool families into `pipeline/tools/` (AC: 2)
  - [x] `git mv` from `src/mastra/tools/develop-story/` to `src/mastra/pipeline/tools/`:
        `run-command-tool.ts`; `file-edit-tools.ts`, `file-edit-ops.ts`(+spec),
        `file-edit-tracking.ts`(+spec), `workspace-path-guard.ts`(+spec); `run-tests-tool.ts`,
        `run-tests.ts`(+spec); `repo-root.ts`(+spec); `commit.ts`(+spec), `commit-push-tool.ts`;
        `branch.ts`(+spec), `branch-tool.ts` [Source: src/mastra/tools/develop-story/ listing]
  - [x] Preserve each **tool / pure-helper split**: the `*-tool.ts` wrapper keeps importing its pure
        helper by the (now co-located) `./` path — `commit-push-tool.ts` → `./commit`, `branch-tool.ts`
        → `./branch`, `run-tests-tool.ts` → `./run-tests`, `file-edit-tools.ts` → `./file-edit-ops` /
        `./file-edit-tracking` / `./workspace-path-guard` [Source: file-edit-tools.ts; commit-push-tool.ts; branch-tool.ts; run-tests-tool.ts]
  - [x] Update the two tools that import the moved sandbox: `run-command-tool.ts` and
        `run-tests-tool.ts` now import `runRepoCommand` from `../workspace/sandbox` (both ends moved)
        [Source: src/mastra/tools/develop-story/run-command-tool.ts; run-tests-tool.ts]
  - [x] Leave the **out-of-scope** tools in place: `auth/` and `tracker/` (→ Story 14.3), and the
        story-flavoured tools (`dev-record`, `story-edit`, `story-status`, `bug-report`,
        `implementation-report`, `gate-file`, `qa-cycle`, `plan-freshness`, `always-load-context`,
        `artifacts` + their `*-tool.ts`/specs) [Source: Dev Notes — scope partition]

- [x] Task 3: Update the cross-directory import sites (AC: 3)
  - [x] Update the ~19 **tool-object** importers (workflow steps + agents) to the new
        `pipeline/tools/...` paths — `create-branch-step`, `commit-step`, `create-pr-step`,
        `provision-step`, `bind-sandbox-step`, `develop-step`, `develop-loop-body-step`,
        `review-story-step`, `resolve-story-step`, `qa-story-step`, `qa-fix-step`, `qa-loop-body-step`,
        `finalise-step`, `resume-detector-gate-step`; agents `develop-agent`, `qa-fix-agent`,
        `qa-story-agent` [Source: grep — 19 tool-object importers]
  - [x] Update the ~16 **workspace-lifecycle** importers to the new `pipeline/workspace/...` paths —
        `develop-story-workflow.ts`, `provision-step`, `bind-sandbox-step`, `rematerialize-gate-step`,
        `develop-loop-body-step`, `qa-loop-body-step`, and the gate/transport/resume harnesses
        [Source: grep — 16 workspace importers]
  - [x] Update the **8 story-flavoured tools that import `repo-root`** (`dev-record-tool`,
        `story-edit-tool`, `story-status-tool`, `qa-cycle-tool`, `gate-file-tool`,
        `plan-freshness-tool`, `always-load-context-tool`, `artifact-verification-tool`) to
        `../../pipeline/tools/repo-root` — descriptor-layer → generic-layer, the correct direction
        [Source: grep — staying tools importing repo-root]
  - [x] Fix the three **transitional outbound seams** by relative-path only (do **not** move the
        targets — they belong to later stories): `pipeline/workspace/provision.ts` →
        `../../tools/develop-story/auth/git-auth` (type-only); `pipeline/workspace/resume-run.ts` →
        `../../tools/develop-story/auth/{git-auth,secret-backend}` (runtime) and
        `../../workflows/develop-story/state` (type-only); `pipeline/workspace/cleanup.ts` →
        `../../tools/develop-story/implementation-report.ts` (runtime, keep the `.ts` extension)
        [Source: provision.ts:7; resume-run.ts:8-11; cleanup.ts:13]

- [x] Task 4: Verify the moved harnesses + specs run at the new paths (AC: 1, 3; IV1, IV2)
  - [x] Confirm the moved co-located specs (`provision.spec.ts`, `sandbox.spec.ts`,
        `re-materialize.spec.ts`, `resume-readiness.spec.ts`, `cleanup.spec.ts`, `file-edit-ops.spec.ts`,
        `file-edit-tracking.spec.ts`, `workspace-path-guard.spec.ts`, `run-tests.spec.ts`,
        `repo-root.spec.ts`, `commit.spec.ts`, `branch.spec.ts`) load under `--experimental-strip-types`
        from their new location with assertions **unedited** [Source: epic.14 Risk Mitigation]
  - [x] Confirm `file-edit-tools.harness.ts`, `resume-run.harness.ts`, `resume-gate.harness.ts`
        exercise the moved code (FR6 containment + resume path) [Source: epic.14 Story 14.2 IV1]
  - [x] Confirm `SYNTACT_SANDBOX_PROVIDER` selection and the FR6 guard behave identically (IV2)

- [x] Task 5: Full-suite + typecheck gate (AC: 3; IV1, IV2, IV3)
  - [x] `npm test` — all 56 specs + 12 harnesses pass with assertions unedited
  - [x] `npx tsc --noEmit` — clean (no stale path, no missing module, no `.ts`-extension regression)
  - [x] Confirm no re-export shim remains and `src/mastra/workspace/develop-story/` no longer exists
  - [x] Spot-check commit/push re-entry semantics unchanged via the commit harness/specs (IV3)

## Dev Notes

> **Reading guide:** the work is mechanical but wide — two directories created, ~25 files moved, ~43
> consumer files re-pathed. The single design judgment is the **scope boundary**: exactly which files
> are "workspace lifecycle" + "the six generic tools" (move now) versus generic-but-claimed-by-a-later-
> story (`auth/`, `tracker/` → 14.3) versus story-flavoured (`dev-record`, `story-edit`, … → stay).
> The hard constraints are **no behavioural change** and **assertions unedited** (drift cannot hide
> behind a rewritten test).

### Previous Story Insights

- **Story 14.1 (predecessor)** created `src/mastra/pipeline/` and proved the base-schema + `.extend()`
  pattern on the durable state. It kept `state.ts` *in place* (re-exporting the composed schema) to
  avoid import churn. **14.2 differs: it relocates files**, so the import-churn that 14.1 avoided is
  the core of this story — there is no shim, paths update at every call site.
  [Source: story.14.1.extract-pipeline-state.md#technical-constraints]
- **Task 2 (workspace file-edit tools, Done)** authored `workspace.ts` (the per-run `Workspace`
  factory), the FR6 file-edit tools, and `workspace-path-guard.ts`. **Task 3 (QA bug-report artifacts,
  Done)** added `bug-report.harness.ts`. Both land in the dirs this story moves — no field/behaviour
  changes are owed, only relocation. [Source: git log — `ce8d540` (task.2), `f82cbd9` (task.3)]
- The relative-import-free discipline (no `./` runtime imports in modules with co-located specs) is
  why provision/sandbox/re-materialize/resume-readiness/commit/branch each test under
  `--experimental-strip-types`. Moving a file does not threaten this **as long as the new co-located
  neighbours keep the same `./` relationship** — which they do, because each tool/helper pair moves
  together. [Source: project memory — test-runner-strip-types-constraints; sandbox.ts:13-14]

### Scope Partition — what moves, what stays

This is the one design judgment of the story. The epic reserves later subsystems for later stories;
follow this table so 14.3/14.4 inherit a clean boundary.

| Subsystem / file | Current location | 14.2 disposition | Rationale |
|------------------|------------------|:----------------:|-----------|
| `provision.ts`, `sandbox.ts`, `re-materialize.ts`, `resume-readiness.ts`, `resume-run.ts`, `cleanup.ts`, `workspace.ts` (+specs/harnesses) | `workspace/develop-story/` | **→ `pipeline/workspace/`** | Workspace lifecycle — AC1 names these exactly |
| `run-command-tool.ts` | `tools/develop-story/` | **→ `pipeline/tools/`** | Generic command tool (AC2) |
| `file-edit-tools.ts`, `file-edit-ops.ts`, `file-edit-tracking.ts`, `workspace-path-guard.ts` (+specs) | `tools/develop-story/` | **→ `pipeline/tools/`** | Generic file-edit family + FR6 guard (AC2) |
| `run-tests-tool.ts`, `run-tests.ts` (+spec) | `tools/develop-story/` | **→ `pipeline/tools/`** | Generic test runner (AC2) |
| `repo-root.ts` (+spec) | `tools/develop-story/` | **→ `pipeline/tools/`** | FR21 re-rooting seam — used by 8 staying tools too (AC2) |
| `commit.ts`, `commit-push-tool.ts` (+spec) | `tools/develop-story/` | **→ `pipeline/tools/`** | Generic commit/push (AC2) |
| `branch.ts`, `branch-tool.ts` (+spec) | `tools/develop-story/` | **→ `pipeline/tools/`** | Generic branch tool (AC2) |
| `auth/git-auth.ts`, `auth/secret-backend.ts` (+specs) | `tools/develop-story/auth/` | **STAY** | Credential resolution → **Story 14.3** (`pipeline/tracker/…creds`) |
| `tracker/` (github/jira/bitbucket adapters) | `tools/develop-story/tracker/` | **STAY** | → **Story 14.3** (`pipeline/tracker/`) |
| `dev-record`, `story-edit`, `story-status`, `bug-report`, `implementation-report`, `gate-file`, `qa-cycle`, `plan-freshness`, `always-load-context`, `artifacts` (+ `*-tool.ts`/specs) | `tools/develop-story/` | **STAY** | Story-flavoured (read/write story docs, AC tables, gate files) — descriptor-specific, out of the generic six |

> **Judgment-call row:** `bug-report.harness.ts` physically lives in `workspace/develop-story/` but its
> subject (`bug-report.ts`) is a *staying* tool. To empty `workspace/develop-story/` cleanly, relocate
> the harness to `tools/develop-story/` next to `bug-report.ts`. (Alternative: leave it under a new
> `pipeline/workspace/` — rejected, because its subject is not a pipeline-layer file.)

### Transitional outbound seams (update path, do NOT move the target)

After the move, three `pipeline/workspace/` files still point at modules that belong to *later*
stories. This is expected mid-extraction — `pipeline/` reaching sideways at generic-code-not-yet-moved
is **not** a layering violation (the targets are generic, just unmoved). Update only the relative path;
the targets relocate in 14.3 (auth) and remain story-adjacent (implementation-report) until a later
pass.

| From (moved) | Imports | Target (stays) | Kind | Resolves in |
|--------------|---------|----------------|------|-------------|
| `pipeline/workspace/provision.ts` | `GitCredential` | `tools/develop-story/auth/git-auth` | type-only (erased) | 14.3 |
| `pipeline/workspace/resume-run.ts` | `resolveGitAuth`, `resolveSecret` | `tools/develop-story/auth/{git-auth,secret-backend}` | runtime | 14.3 |
| `pipeline/workspace/resume-run.ts` | `DevelopStoryState` | `workflows/develop-story/state` | type-only (erased) | 14.4 (factory genericises) |
| `pipeline/workspace/cleanup.ts` | `finaliseReport`, `FinalStatus` | `tools/develop-story/implementation-report.ts` | runtime (keep `.ts` ext) | later |

[Source: provision.ts:7; resume-run.ts:5-11; cleanup.ts:13]

### File Locations

- **NEW** `src/mastra/pipeline/workspace/` — receives the 6 workspace subsystems + their specs/harnesses.
- **NEW** `src/mastra/pipeline/tools/` — receives the 6 generic tool families (tool wrapper + pure helper + specs).
- **DELETED** `src/mastra/workspace/develop-story/` — empty after the move; remove the directory, no shim.
- **MODIFIED (path-only)** ~43 consumer files: ~16 workspace importers, ~19 tool-object importers, 8
  `repo-root` importers (some overlap). Inbound imports flip to `pipeline/...`; the moved files' own
  `./` neighbour imports are unchanged where the neighbour moved too.
- **UNCHANGED** `tools/develop-story/auth/`, `tools/develop-story/tracker/`, and the 10 story-flavoured
  tools stay put (14.3 / descriptor-specific).
- Naming: lower-`kebab-case`, exported symbols `camelCase`, **no file extensions on relative imports**
  — except `cleanup.ts`'s deliberate `.ts` on the `implementation-report` runtime import (strip-types
  caveat; preserve it). [Source: docs/architecture/concepts/coding-standards.md#naming; cleanup.ts:13]

> **Project-structure note:** `src/mastra/pipeline/` exists as of Story 14.1 (`pipeline/state/`). This
> story adds `pipeline/workspace/` and `pipeline/tools/` as siblings. `source-tree.md` does not yet
> document the `pipeline/` layer (it still lists `workflows/` as a planned placeholder and predates the
> as-built `workspace/develop-story/`). A `source-tree.md` refresh is **out of scope** here (tracked
> under the docs-truth pass, task.4); do not edit it in this move-only PR. [Source: docs/architecture/concepts/source-tree.md]

### Testing Requirements

- **Runner:** `npm test` = `node --experimental-strip-types --test "src/**/*.spec.ts"`. Every moved
  module that has a co-located spec **must** stay loadable under strip-types — preserved automatically
  because each pure helper keeps its relative-import-free form and each tool/helper pair moves together.
  [Source: package.json scripts; project memory — test-runner-strip-types-constraints]
- **Co-location:** specs move *with* their source into `pipeline/workspace/` / `pipeline/tools/`; no
  `__tests__/` dir is introduced. [Source: test-co-location convention]
- **Unedited assertions are the drift-proof:** the 56 specs + 12 harnesses pass **without editing a
  single assertion or expectation** — only `import` path strings change. A relocated-but-rewritten test
  could mask drift, so touch nothing below the import block. [Source: epic.14 Risk Mitigation]
- **Harnesses exercising the move:** `file-edit-tools.harness.ts` (FR6 containment + LocalFilesystem),
  `resume-run.harness.ts` / `resume-gate.harness.ts` (resume path) must run green from the new path.
  [Source: src/mastra/workspace/develop-story/ harness listing]
- **Typecheck:** `npx tsc --noEmit` clean after every path update — the canary for a missed import,
  a wrong `../` depth, or a dropped `.ts` extension. [Source: epic.14 §Definition of Done — NFR2]

### Manual Testing Steps

> **No running app / UI.** This story moves deterministic modules and their specs/harnesses.
> "Manual testing" is the suite + typecheck + a grep proving no stale path and no shim remain.

**Prerequisites:**

- Clean working tree; `node >= 22.13`; deps installed; Story 14.1's `pipeline/state/` present.

**Verification Steps:**

- **AC1:** `ls src/mastra/pipeline/workspace/` → expect provision/sandbox/re-materialize/
  resume-readiness/resume-run/cleanup/workspace `.ts` (+ specs + the 3 harnesses). `ls
  src/mastra/workspace/develop-story` → expect **no such directory**.
- **AC2:** `ls src/mastra/pipeline/tools/` → expect run-command-tool, file-edit-tools/file-edit-ops/
  file-edit-tracking/workspace-path-guard, run-tests-tool/run-tests, repo-root, commit/commit-push-tool,
  branch/branch-tool (+ specs). Confirm each `*-tool.ts` still imports its pure helper by `./`.
- **AC3 / IV1:** `npm test` → all specs + harnesses green, assertions unedited. `git grep -n
  "workspace/develop-story/\(provision\|sandbox\|re-materialize\|resume\|cleanup\|workspace\)"` → **no
  hits** (every consumer re-pathed; no shim). `npx tsc --noEmit` → clean.
- **IV2:** Run the file-edit harness with a story-doc path and a `..` escape → expect refusal; toggle
  `SYNTACT_SANDBOX_PROVIDER=remote-stub` → expect the stub path selected, identical command results.
- **IV3:** Run the commit specs/harness → expect deterministic commit throws on empty staging and
  verify-then-retry re-entry is unchanged (ADR 0001 inv 4).

**Edge Cases / Key Risks:**

- **`.ts` extension on `cleanup.ts` → `implementation-report`** — this runtime import deliberately
  carries `.ts` so strip-types loads it. When re-pathing to `../../tools/develop-story/
  implementation-report.ts`, **keep the extension** or the cleanup spec stops loading.
- **`../` depth miscount** — moving from `tools/develop-story/` (3 deep under `src/mastra`) to
  `pipeline/tools/` (2 deep) changes the relative distance to *unmoved* targets (auth, state,
  implementation-report). Re-derive each `../` count; `tsc --noEmit` is the canary.
- **Type-only vs runtime imports** — `provision.ts`→auth and `resume-run.ts`→state are `import type`
  (erased). Keep them `import type` so the relative-import-free property and strip-types loading are
  preserved; promoting them to runtime imports would break the spec loader.
- **Agent tool-wiring invariant (ADR 0001 inv 2)** — when re-pathing the tool objects in
  `develop-agent.ts` / `qa-fix-agent.ts` / `qa-story-agent.ts`, do not accidentally add the commit tool
  to any agent's `tools`. Commit/push stays deterministic-step-only.

### Rollback Plan

- **What to revert:** a single move-only PR — the two new `pipeline/workspace/` + `pipeline/tools/`
  directories and the ~43 re-pathed import statements.
- **Revert steps:** revert the PR. `git mv` is reversed, files return to `workspace/develop-story/` and
  `tools/develop-story/`, and consumer imports revert with them. No durable state, migration, or data
  is touched (this story moves code only), so no suspended run is stranded.
- **Impact of rollback:** none at runtime — the relocated modules are byte-identical; only their
  directory and import paths differ.
- **Rollback complexity:** Simple (revert one PR; no migration, no data mutation).

### Technical Constraints

- **Byte-equivalent runtime (NFR4):** every moved module is identical byte-for-byte except its position
  in the tree; the only diffs in the PR are `git mv` renames + `import` path strings. No symbol renamed,
  retyped, or re-exported. [Source: epic.14 §Definition of Done; §Risk Mitigation]
- **ADR 0001 invariants restated (CR3):**
  - *inv 1 — engine owns lifecycle:* moving tools/workspace helpers carries no lifecycle into a tool;
    step sequencing/loop bounds stay in the workflow graph (untouched here).
  - *inv 2 — tools pure/single-purpose, never agent-callable for commit/tracker:* preserve the
    tool/pure-helper split on the move; commit/push stays deterministic-step-only (do not wire it into
    an agent during re-pathing).
  - *inv 4 — every mutating side-effect single-owned + idempotent on re-entry:* commit/push re-entry
    semantics (throw-on-empty-staging, committed-but-unpushed vs no-op) are behaviour, not location —
    unchanged by the move. [Source: adr.0001…md#decision (invariants 1,2,4)]
- **No re-export shim, full re-path (CR1-adjacent):** unlike 14.1 (which kept `state.ts` in place), this
  story deletes the old directory and updates every consumer — the blast radius is the ~43 import sites,
  intentionally, to leave a clean tree for 14.3. [Source: AC3; epic.14 §Risk Mitigation — one subsystem per story]
- **`tsc --noEmit` clean + additive `index.ts` (NFR2/NFR5):** no workflow registration change — this
  story adds/moves no workflow and does not touch `src/mastra/index.ts`. [Source: epic.14 §Definition of Done]

## QA Handoff

**Completed**: 2026-06-15
**Developer**: Dev Agent (develop-story pipeline)
**Branch**: `feature/story.14.2.extract-pipeline-workspace-tools`
**PR**: [added at Step 4]

### Summary of Changes

**Scope boundary landed exactly as specified.**

- **→ `src/mastra/pipeline/workspace/` (15 files):** `provision.ts`(+spec), `sandbox.ts`(+spec),
  `re-materialize.ts`(+spec), `resume-readiness.ts`(+spec), `resume-run.ts`, `cleanup.ts`(+spec),
  `workspace.ts`, and the 3 harnesses `file-edit-tools.harness.ts`, `resume-run.harness.ts`,
  `resume-gate.harness.ts`. All via `git mv` (history preserved).
- **→ `src/mastra/pipeline/tools/` (19 files):** `run-command-tool.ts`; the file-edit family
  (`file-edit-tools.ts`, `file-edit-ops.ts`+spec, `file-edit-tracking.ts`+spec,
  `workspace-path-guard.ts`+spec); `run-tests-tool.ts`, `run-tests.ts`+spec; `repo-root.ts`+spec;
  `commit.ts`+spec, `commit-push-tool.ts`; `branch.ts`+spec, `branch-tool.ts`.
- **`bug-report.harness.ts`** relocated to `src/mastra/tools/develop-story/` (beside its subject
  `bug-report.ts`, which stays) — its own imports already resolve from there (`../../` reaches
  `src/mastra`), only its self-run doc-comment path was updated.
- **Stayed put:** `tools/develop-story/auth/`, `tracker/`, and the 10 story-flavoured tool families.
- **`src/mastra/workspace/develop-story/` deleted** (and the now-empty `src/mastra/workspace/` parent
  removed). No re-export shim anywhere.
- **Consumers re-pathed (~32 files):** ~12 workspace-lifecycle importers (workflow + harnesses + steps),
  the tool-object importers in 3 agents + ~12 steps, and the 8 story-flavoured `*-tool.ts` files that
  import `repo-root` (descriptor-layer → generic-layer).
- **Transitional outbound seams — path-updated, targets NOT moved:** `provision.ts`/`re-materialize.ts`
  → `tools/develop-story/auth/git-auth` (type-only); `resume-run.ts` → `auth/{git-auth,secret-backend}`
  + `workflows/develop-story/state`; `cleanup.ts` → `implementation-report.ts` (kept `.ts`). These kept
  their `../../` prefix (depth unchanged: both old/new dirs are 2 levels under `src/mastra`).
- **Extra seam discovered & fixed (not in the original plan):** the moved `commit.ts`,
  `commit-push-tool.ts`, `commit.spec.ts` imported `./auth/git-auth` (auth stayed) — re-pointed to
  `../../tools/develop-story/auth/git-auth` (spec keeps `.ts`). `tsc` was the canary that caught it.
- **Byte-equivalence:** the non-doc diff is **35 renames + import/comment-path lines only** — a filtered
  `git diff` shows zero changed lines that are not an `import`/`from`/path-comment line. No symbol
  renamed, retyped, or re-exported.

### Testing Instructions for QA

1. `npx tsc --noEmit` → expect exit 0 (verified clean).
2. `npm test` (`node --experimental-strip-types --test "src/**/*.spec.ts"`) → 667/667 pass, 0 fail.
3. Harnesses run via **tsx** (their documented runner — `node --test` can't resolve their extensionless
   ESM imports, a pre-existing constraint, not introduced here): for each
   `git ls-files 'src/**/*.harness.ts'`, run `node_modules/.bin/tsx <file>` → all 12 exit 0. Spot-check
   the moved ones: `tsx src/mastra/pipeline/workspace/file-edit-tools.harness.ts` (FR6/IV2),
   `…/resume-gate.harness.ts` (commit re-entry/IV3), `…/resume-run.harness.ts` (warm resume).
4. `git grep -n "workspace/develop-story/"` → **zero hits**. `git grep -nE
   "tools/develop-story/(commit|branch|run-tests|run-command|file-edit|repo-root|workspace-path-guard)"`
   → **zero hits**. `ls src/mastra/workspace/develop-story` → no such directory.

### Areas Requiring Special Attention

- The `.ts`-extension imports preserved deliberately for the strip-types loader: `cleanup.ts` →
  `implementation-report.ts`; `dev-record-tool.ts` → `repo-root.ts`; `run-command-tool.ts` /
  `run-tests-tool.ts` → `../workspace/sandbox.ts`; `commit.spec.ts` → `auth/git-auth.ts`.
- `../` depth was unchanged for the transitional seams (both dirs 2-deep under `src/mastra`); the one
  recompute that mattered was the moved-together sandbox edge (`../../workspace/develop-story/sandbox.ts`
  → `../workspace/sandbox.ts`) and the harness→moved-tool edges (`../../tools/develop-story/X` →
  `../tools/X`).
- Type-only imports (`provision`/`re-materialize`/`resume-run` → auth/state) remained `import type`.
- No commit/push tool was wired into any agent's `tools` (ADR 0001 inv 2) — verified by grep.

### Known Limitations

- The transitional outbound seams (`pipeline/workspace/` → `tools/develop-story/auth` and
  `→ implementation-report`; `pipeline/tools/commit*` → `tools/develop-story/auth`) are **expected
  mid-extraction** and resolve in Story 14.3 (auth) / a later pass. Not layering violations — the
  targets are generic, just not yet moved.
- Harnesses are not covered by `npm test` / `npm run harness` (the `node --test` strip-types runner
  cannot resolve their extensionless imports — true on `develop` baseline too); they are exercised via
  `tsx` as above.

### QA Prerequisites Checklist

- [x] AC1–AC3 + IV1–IV3 verified
- [x] All 56 specs + 12 harnesses pass with assertions unedited
- [x] `npx tsc --noEmit` clean
- [x] `src/mastra/workspace/develop-story/` deleted; no re-export shim in either old location
- [x] `git grep` shows no stale `workspace/develop-story/...` or `tools/develop-story/{moved}` import
- [x] `cleanup.ts` keeps the `.ts` extension on the `implementation-report` import
- [x] No commit tool wired into any agent's `tools` (ADR 0001 inv 2)
- [x] No `src/mastra/index.ts` registration change (additive — NFR5)
- [x] No console.log / debugging code left in
- [x] CI/CD pipeline passing

## QA Report

**QA Status**: ✅ PASS · **Quality Score**: 100/100 · **Date**: 2026-06-15 (Cycle 1)

- **Full Report**: [story.14.2.qa.1.extract-pipeline-workspace-tools.md](./story.14.2.qa.1.extract-pipeline-workspace-tools.md)
- **Gate File**: [story.14.2.gate.1.extract-pipeline-workspace-tools.yml](./story.14.2.gate.1.extract-pipeline-workspace-tools.yml)

**Coverage**: AC1–AC3 + IV1–IV3 all verified. 667/667 specs pass (assertions unedited); 12/12 harnesses pass via tsx. **NFRs**: Security PASS, Performance PASS, Reliability PASS, Maintainability PASS. **Issues**: none. Byte-equivalent move; ADR 0001 invariants preserved; `index.ts` untouched.

## Bug Reports

### Open Bugs

[No open bugs]

### In QA Verification

[No bugs in verification]

### Closed Bugs

[No closed bugs]

## Change Log

| Date | Version | Description | Author |
|------|---------|-------------|--------|
| 2026-06-13 | 1.0 | Initial draft created by Scrum Master — second code story of Epic 14: relocate workspace lifecycle + the six generic tools into `pipeline/workspace/` and `pipeline/tools/` (move-only, byte-equivalent). Scope boundary, transitional outbound seams, and ~43-file blast radius documented. Effort 8h, risk medium. | SM Agent |
| 2026-06-14 | 1.1 | Review passed (9.5/10, READY). Verified AC1/AC2 file sets, scope partition, all 3 transitional seams, and importer counts against the live codebase — all accurate. Applied heading bracket-form fix (`# [Story 14.2]`, matching 14.1). Status promoted Draft → Ready for Development. | Review-Story |
| 2026-06-15 | 1.2 | **Implemented (move-only).** 34 files relocated via `git mv` (15 → `pipeline/workspace/`, 19 → `pipeline/tools/`) + `bug-report.harness.ts` → `tools/develop-story/`; `workspace/develop-story/` (and empty `workspace/` parent) deleted, no shim. ~32 consumer files re-pathed (import strings only). Found+fixed an extra seam beyond the plan: moved `commit*` → `tools/develop-story/auth/git-auth`. Gates: `tsc --noEmit` clean; 667/667 specs pass; 12/12 harnesses pass via tsx (IV1/IV2/IV3); byte-equivalent diff (renames + import lines only); ADR 0001 inv 2 preserved; `index.ts` untouched. Status → Ready for Review. | Dev Agent |
