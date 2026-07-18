---
title: "Pipeline Review Remediation Plan — develop-story Mastra implementation"
type: remediation-plan
status: "✅ Complete"
created: 2026-06-12
source-review: "Project review of the /develop-story skill → Mastra port (2026-06-12 session)"
---

# Pipeline Review Remediation Plan

Outcome of a full review comparing the `/develop-story` skill specification against the Mastra
implementation in `src/mastra/`, plus an audit of project scaffolding and an extensibility
assessment ahead of `/develop-task`. This document outlines every work item, grouped into
delivery phases, with proposed epic/task mappings ready for `/create-epic` and `/create-task`.

> **Numbering is now claimed.** Tasks 2–11 are registered (`docs/tasks/task-registry.md`, next #12)
> and epics 14–15 are registered (`docs/development/epic-registry.md`, next #16). Epic 14's six
> stories (14.1–14.6) and both PRDs exist. The proposed numbers in the original plan held — no
> renumbering was needed.

---

## 📍 Ordered Backlog (single source of truth)

**This is the canonical, priority-ordered to-do list — work top to bottom.** Every task and story
below carries its live status, GitHub issue, and dependencies. The **Seq** column is the recommended
execution order (priority first, then dependency/readiness). Verified against frontmatter + GitHub
issue state on **2026-06-14**.

> ⚠️ **The `task-registry.md` / `epic-registry.md` Status columns are stale** (they predate
> task.3/task.4 completion). This backlog and each item's own frontmatter — **not** the registries —
> are the truth until `task.10` automation lands. GitHub issue open/closed state was the tiebreaker.

**Status legend:** `📋 Planned` (doc exists, ready to develop) · `🔄 In progress` (implementation
underway) · `✅ Done` (merged + accepted; issue closed) · `⛔ Blocked` (waiting on a dependency).
**Issue legend:** ✅ closed · ⭕ open · — none.

### ✅ Completed (no action needed)

| Item | Work item | Type | Issue | Notes |
| --- | --- | --- | --- | --- |
| task.1 | Answer-relevancy eval scorer (weather agent) | task | [#40](https://github.com/Gamaroff/syntact/issues/40) ✅ | Pre-plan; scorer infra seed |
| task.2 | Workspace file-edit tools (developAgent/qaFixAgent) — F1 | task | [#151](https://github.com/Gamaroff/syntact/issues/151) ✅ | PR #152. Unblocked real e2e runs |
| task.3 | QA bug-report artifact parity — F2 | task | [#153](https://github.com/Gamaroff/syntact/issues/153) ✅ | PR #154 |
| task.4 | Documentation truth pass — F4,F5,F6,F8-comment,F9 | task | [#155](https://github.com/Gamaroff/syntact/issues/155) ✅ | PR #174 |
| task.12 | Agent tooling hardening (guard hook, mastra-component skill, creds-review) | task | [#171](https://github.com/Gamaroff/syntact/issues/171) ✅ | PR #173. Not in original plan |
| task.6 | CI + typecheck + lint + nightly harness — F3 | task | [#157](https://github.com/Gamaroff/syntact/issues/157) ✅ | PR #175. Biome + GitHub Actions; CI gates every PR on typecheck+lint+test |

### 🔭 Active backlog — work in this order

| Seq | Item | Work item | Type | Priority | Status | Issue | Depends on |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | epic.14 | Pipeline framework extraction + WorkItemDescriptor — F10 | epic | **High** | ✅ Done | [#163](https://github.com/Gamaroff/syntact/issues/163) ✅ | All 7 stories done (14.1–14.6 incl. 14.3.1); PR #186 → develop (merged) |
| 1a | story.14.1 | Extract `pipeline/state` — base schema + `.extend()` | story | High | ✅ Done | [#165](https://github.com/Gamaroff/syntact/issues/165) ✅ | epic.14 start |
| 1b | story.14.2 | Extract `pipeline/workspace` + `pipeline/tools` (move-only) | story | High | ✅ Done | [#166](https://github.com/Gamaroff/syntact/issues/166) ✅ | 14.1 |
| 1c | story.14.3 | Extract `pipeline/tracker` + `gates` + `loops` (move-only) | story | High | ✅ Done | [#167](https://github.com/Gamaroff/syntact/issues/167) ✅ | 14.2 |
| 1c2 | story.14.3.1 | **Relocate + genericize the 18 spine `createStep` wrappers into `pipeline/`** (precursor — unblocked the factory) | story | High | ✅ Done | [#179](https://github.com/Gamaroff/syntact/issues/179) ✅ | 14.3 |
| 1d | story.14.4 | Define `WorkItemDescriptor` + `createDevelopPipeline` factory | story | High | ✅ Done | [#168](https://github.com/Gamaroff/syntact/issues/168) ✅ | 14.3.1 |
| 1e | story.14.5 | Parameterize agent instructions (templates + fragments) | story | Medium | ✅ Done | [#169](https://github.com/Gamaroff/syntact/issues/169) ✅ | 14.4 |
| 1f | story.14.6 | ADR 0002 skill→workflow porting map (**acceptance gate** — accepts task.7's ADR, does not author it) | story | High | ✅ Done | [#164](https://github.com/Gamaroff/syntact/issues/164) ✅ | **Accepted** — gate PASS (100/100), PR #185 merged to epic branch. **Last epic.14 story → all 6 stories now done; epic.14 ready to merge to develop** |

> **Story 14.3.1 (inserted 2026-06-15, now ✅ Done — PR #180, issue #179)** — discovered when the
> `/develop-story` pipeline halted at Step 3 of the **14.4** run: the generic `createDevelopPipeline`
> factory (must live in `pipeline/`) couldn't assemble the spine because all **18** spine `createStep`
> wrappers still lived in `workflows/develop-story/steps/` and statically imported the story state
> schema (7 also imported story agents). 14.1–14.3 moved the underlying functions/tools/gates/loops but
> **not** the wrappers. 14.3.1 relocated + decoupled them, which unblocked **14.4** (now ✅ Done, PR
> #181) and **14.5** (✅ Done, PR #182). **14.6 (ADR porting map) is now ✅ Done (PR #185 merged to the
> epic branch) — all six epic.14 stories are complete; epic.14 merged to `develop` via PR #186.**
| 2 | epic.15 | develop-task pipeline (second descriptor) | epic | **High** | ✅ Done | [#170](https://github.com/Gamaroff/syntact/issues/170) ✅ | All 5 stories done (15.1–15.4 accepted; 15.5 WAIVED/superseded); PR #197 → develop (merged) |
| 2a | story.15.1 | Extend pipeline state for tasks — `developTaskStateSchema` + factory schema seam | story | High | ✅ Done | [#187](https://github.com/Gamaroff/syntact/issues/187) ✅ | epic.15 start |
| 2b | story.15.2 | Task resolve step (`docs/tasks/` + registry) + branch-from-develop strategy | story | High | ✅ Done | [#188](https://github.com/Gamaroff/syntact/issues/188) ✅ | 15.1 |
| 2c | story.15.3 | Task artifact naming (`task.{id}.*`) + standalone tracker linkage (no epic parent) | story | High | ✅ Done | [#189](https://github.com/Gamaroff/syntact/issues/189) ✅ | 15.2 |
| 2d | story.15.4 | Task agent fragments, descriptor assembly, factory wiring & registration | story | High | ✅ Done | [#190](https://github.com/Gamaroff/syntact/issues/190) ✅ | 15.3 |
| 2e | story.15.5 | Dogfood end-to-end proof — drive a real task through `developTaskWorkflow` + resume harness | story | High | ✅ Done (WAIVED gate; AC2/AC4 superseded) | [#191](https://github.com/Gamaroff/syntact/issues/191) ✅ | 15.4 |
| 3 | task.8 | Per-role, env-overridable model config — F8-models | task | Medium | ✅ Done | [#159](https://github.com/Gamaroff/syntact/issues/159) ✅ | PR #198 → develop (merged); issue #159 closed; QA gate PASS (100/100) |
| 4 | task.9 | Scorers/evals on production agents — F11 | task | Medium | ✅ Done | [#160](https://github.com/Gamaroff/syntact/issues/160) ✅ | PR #199 → develop (merged); issue #160 closed; QA gate PASS (95/100) |
| 5 | task.13 | Scrub creds from non-blocking tracker error logs | task | Medium | ✅ Done | [#172](https://github.com/Gamaroff/syntact/issues/172) ✅ | PR #202 → develop (merged); accepted. Security; not in orig plan |
| 6 | task.10 | Registry status automation (durable F4 fix) **+ `--check` drift-guard for this plan** | task | Medium | ✅ Done | [#161](https://github.com/Gamaroff/syntact/issues/161) ✅ | task.4 ✅, task.6 ✅; PR #200 → develop |
| 7 | task.7 | ADR 0002 porting map (standalone) — **authored** [`adr.0002`](../architecture/decisions/adr.0002.skill-to-workflow-porting-map.md) | task | Medium | ✅ Done | [#158](https://github.com/Gamaroff/syntact/issues/158) ✅ | **Done** — ADR authored + accepted (PR #184 merged). Unblocks story.14.6 (its acceptance gate) |
| 8 | task.11 | NFR9 remote-filesystem provider (follow-up from task.2) | task | Medium | ✅ Done | [#162](https://github.com/Gamaroff/syntact/issues/162) ✅ | task.2 ✅. Stub seam **implemented** (`StubRemoteFilesystem` + type-strip-safe routing helper; `StubRemoteSandbox.processes` passthrough; coherent fs selection in `createRunWorkspace`); PR #201 → develop (merged); accepted. A real remote *backend* is deferred until a real remote sandbox provider lands |
| 9 | task.5 | Skill step-3 Q3 staleness — F7 (cross-repo) | task | Low | ✅ Done | [#156](https://github.com/Gamaroff/syntact/issues/156) ✅ | Released agent-skills v0.15.2; re-vendored via PR #183 |

**PRD parents (not directly developable — they gate their epics):**

| Item | Work item | Status | Gates |
| --- | --- | --- | --- |
| prd.A | PRD: pipeline framework | ✅ Approved | epic.14 ✅ unblocked |
| prd.B | PRD: develop-task workflow | ✅ Approved | epic.15 ✅ Done (all 5 stories merged) |

> **Notes on ordering.** Priority is the primary sort (High → Medium → Low); within a band, readiness
> and dependencies break ties. Both `epic.14` (all 7 stories, PR #186) and `epic.15` (all 5 stories,
> PR #197) are ✅ Done and merged to `develop`. **All backlog items are now ✅ Done** — tasks 8–11 and 13 have
> landed and been accepted (the last two, task.11 PR #201 and task.13 PR #202, merged on 2026-06-18).
> task.11 shipped the stub filesystem seam (`StubRemoteFilesystem`, proven offline, mirroring `StubRemoteSandbox`);
> only its real fs *backend* remains deferred until a real remote sandbox provider lands.

> **Mid-item resume is NOT tracked here.** Once an item is `🔄 In progress`, "where did I stop inside
> it" lives in its own implementation report, its feature branch, and the develop-story/develop-task
> resume mechanics — not in this plan. See "How to resume" below.

### How to use this backlog / how to resume after a context clear

> **✅ Backlog fully drained as of 2026-06-18.** Every Active-backlog item (task.1–task.13, epic.14,
> epic.15, prd.A, prd.B) has landed and been accepted — there is no `📋 Planned` row left to pick.
> The `task.10` registry automation has also landed, so the `task-registry.md` / `epic-registry.md`
> Status columns are now regenerated from frontmatter (run `npm run sync-registry -- --check`). The
> steps below are retained as the historical resume playbook; treat any "next actionable item" or
> `📋 Planned` reference in this section as a point-in-time snapshot, not current state.

A fresh agent (or you, after `/clear`) can pick up from **this file alone**:

1. **Read the Active backlog.** The first `📋 Planned` row by **Seq** order (skipping `⛔ Blocked`) is
   the next item — respecting its `Depends on` column.
2. **Tasks** → run `/develop-task <doc-path>`. **Epic stories** → run `/develop-story <story-path>` in
   Seq order (1a→1f, with 1c2=14.3.1 before 1d=14.4). Mark the row `🔄 In progress`, then `✅ Done` (move it to the Completed table) on
   merge/accept, and append a Change Log row.
3. **epic.14 and epic.15 are both complete** (all stories merged to `develop`). The next actionable
   items are the Phase 4 tasks starting at **Seq 4 (task.9)** (task.8 ✅ Done, PR #198) — they are independent and can run in
   parallel.
4. **If an item is `🔄 In progress`:** do **not** restart it from this plan. Resume from its own
   artifacts — feature branch + co-located implementation report; the pipeline's resume gate re-verifies
   per-step artifacts and tells you where to continue.
5. **`task.11` (stub seam — actionable now):** `📋 Planned` and pickable. It proves the filesystem seam offline with a `StubRemoteFilesystem` (no real remote sandbox needed); only the real fs *backend* is deferred until a real remote sandbox provider lands.
6. **Always re-verify against live frontmatter** before trusting a status here — and never trust the
   `task-registry.md` / `epic-registry.md` Status columns (stale until task.10 lands).

**What this plan does and does NOT give a resuming agent:** it gives the complete *map* (every item,
order, dependencies, per-item skill + prompt strategy). It does **not** encode the verified internal
design of an unstarted item — that is produced when the item's doc is authored (as task.2 showed: the
plan's "bespoke tool" hypothesis became "adopt Mastra Workspace" only after grounding in code). Treat
each item's "What" below as a starting hypothesis to verify, not a finished spec.

---

## Review Verdict (summary)

The Mastra port is faithful and mature: the full spine (Phase -1 provision → Phase 0 resolve →
Stages 1–8), bounded develop/QA loops (MAX_ITER=5 / MAX_QA_CYCLES=5), all four Epic 13 approval
gates, resume/re-materialization, tracker adapters (GitHub/Jira/Bitbucket), and lite-mode routing
are implemented and tested (52 co-located specs, 10 harnesses). The skill's CLI-specific machinery
(PreCompact/Stop hooks, lock files, context-hygiene prose) is correctly *replaced* by durable
workflow state and suspend/resume — not ported.

Findings that drive this plan:

| # | Finding | Severity | Reference |
| --- | --- | --- | --- |
| F1 | `developAgent` has no tool that can write arbitrary source files — instructions say "write code edits" but its tool set is read/test/story-doc-restricted only | **Critical (functional defect)** | `src/mastra/agents/develop-story/develop-agent.ts:54,107`; story 9.2 AC1 requires `filesModified.length ≥ 1` |
| F2 | QA bug-report artifacts (`.bug.N.*.md`) are never created or consumed — qa-story skill creates them (SKILL.md:119), qa-fix skill loads them (SKILL.md:71-73); Mastra has zero handling | High | `src/mastra/agents/develop-story/qa-fix-agent.ts:59` (gate-only input) |
| F3 | No CI, no typecheck script, no lint config — yet `eslint-disable` directives exist in source | High | `develop-story-workflow.ts:86`; `package.json` scripts |
| F4 | `docs/development/epic-registry.md` statuses badly stale (epics 9–13 complete in their files, registry says Planned/In Progress; epics 1–5 delivered but Planned). Already flagged in epic.13.review.2:78 and still unfixed | Medium | `docs/development/epic-registry.md:19-33` |
| F5 | `AGENTS.md:28` claims "no automated test suite — `npm test` is a stub"; 52 spec files exist and run | Medium | `AGENTS.md:28`, `README.md` verification §  |
| F6 | Orphaned superseded steps on disk: `develop-step.ts`, `qa-story-step.ts`, `qa-fix-step.ts` (replaced by loop-body steps; imported by nothing but their specs) | Low | `src/mastra/workflows/develop-story/steps/` |
| F7 | Skill-internal inconsistency: step-3 reference still documents the removed Q3 high-risk prompt ("Pause at that gate") while step-0 says "No Q3 — qa-planning skip is silent". The Mastra port matches step-0 (correct); the step-3 doc is stale | Low | `.agents/skills/develop-story/references/develop-pipeline-step-3-develop-loop.md:78` vs `...step-0-resolve-and-prepare.md:573` (auto-generated — fix at `shared/resources` source, regenerate via `npm run bundle`) |
| F8 | Stale comments: `model-config.ts` says "three develop-story agents" (there are 13); single flash-tier model chain shared by all agents incl. code-writing ones | Low/Medium | `src/mastra/agents/model-config.ts` |
| F9 | Template code (`weatherAgent`, `weatherScorer`) registered in the production composition root | Low | `src/mastra/index.ts:31,49` |
| F10 | ~83 source files are coupled to `*/develop-story/` paths though most machinery (workspace, sandbox, tracker, gates, loops, generic tools) is pipeline-generic — blocks cheap `/develop-task` reuse | Structural | `src/mastra/{tools,workflows,workspace,agents}/develop-story/` |
| F11 | Scorers/evals unused on production agents; completed-story artifacts (review reports, gates, DoD files) are ready-made eval datasets going unused | Opportunity | `src/mastra/scorers/`, `docs/prd/.../stories/**` |

---

## Phase 0 — Defect fixes & hygiene (do first, small, independent)

### Task 2 — Workspace file-edit tools for `developAgent` (fixes F1)

> **Created** as `docs/tasks/task.2.workspace-file-edit-tools/` (2026-06-12). **Design decision
> (user-confirmed):** adopt Mastra's **native workspace filesystem tools** (`writeFileTool` +
> `editFileTool` + `readFileTool` via a per-run `Workspace`) rather than a bespoke
> sandbox-command tool — chosen for Mastra-native idiom and encoding correctness. Edit modes:
> full-file write **and** targeted old→new edit. This makes the item an architectural change
> (introduce the filesystem seam), slightly larger than the original bespoke-tool scoping below.

- **Type**: standalone task (`docs/tasks/task.2.workspace-file-edit-tools/`)
- **What** (per the created task doc + plan):
  - New dep `@mastra/workspace-fs-local`; per-run `Workspace` (`LocalFilesystem({ basePath:
    workingDir })` + the bound sandbox), constructed in `bind-sandbox-step` and stashed on
    `requestContext` (request-scoped, like the sandbox handle — agents are static, `workingDir`
    is per-run).
  - Expose `writeFileTool`/`editFileTool`/`readFileTool` to `developAgent` and `qaFixAgent`,
    wrapped by a project-owned **FR6 path guard** (pure, type-strip-safe helper): writes confined
    inside `workingDir`; story-doc paths refused (surface stays with `devRecordTool`/`storyEditTool`).
  - `requireApproval: false` (autonomous, FR19); `requireReadBeforeWrite: true` for edits.
  - Record written paths so `filesModified` is reconciled deterministically, not self-reported.
  - **NFR9 caveat:** `LocalFilesystem` writes in the host process — fine for the trusted-local
    default (matches `LocalSandbox`); a remote filesystem provider is an explicit follow-up
    (mirrors `StubRemoteSandbox`).
- **Wire to**: `developAgent` AND `qaFixAgent` (keep `runCommandTool` on qaFix for codemods).
- **Acceptance sketch**: develop-loop harness run produces real file modifications in the clone;
  `out.filesModified` reconciled against the workspace write record; FR6 guard spec rejects
  story-doc + outside-clone paths.
- **Depends on**: nothing. **Blocks**: any real end-to-end pipeline run.

### Task 3 — QA bug-report artifact parity (fixes F2)

- **Type**: standalone task (`docs/tasks/task.3.qa-bug-report-artifacts/`)
- **What**: Per ADR 0001, bug-report file I/O is a deterministic step side-effect, not an
  agent tool:
  - In `qa-loop-body-step.ts`, after the `qaStoryAgent` gate result: create
    `story.{epic}.{story}.bug.{n}.{slug}.md` files for HIGH/MEDIUM `top_issues[]` (sequential
    numbering, co-located in the story directory — mirror `gate-file.ts` patterns; new helper
    `bug-report.ts` + `bug-report.spec.ts`).
  - Before the `qaFixAgent` call: enumerate existing `.bug.*.md` files and inject their
    contents into the fix prompt (qa-fix skill input contract #4).
  - Resume Artifact Contract: include bug reports in the resume-detector's artifact set.
- **Acceptance sketch**: QA harness run with a CONCERNS/FAIL gate leaves `.bug.N.*.md` files
  on disk matching the naming canon; second cycle's fix prompt contains them.
- **Depends on**: nothing (Task 2 recommended first so e2e runs exercise it).

### Task 4 — Documentation truth pass (fixes F4, F5, F6, F8-comment, F9)

- **Type**: standalone task (`docs/tasks/task.4.docs-truth-pass/`)
- **What** (one PR, mechanical):
  - Update `epic-registry.md` Status column from epic-file frontmatter (epics 1–5, 9–13 →
    actual status; 6, 7, 8 → verify against their files).
  - Fix `AGENTS.md:28` and add `npm test` to the README verification procedure.
  - Delete orphaned `steps/develop-step.ts`, `steps/qa-story-step.ts`, `steps/qa-fix-step.ts`
    (+ their specs); git history preserves them.
  - Fix the stale "three develop-story agents" comment in `model-config.ts`.
  - Move `weatherAgent`/`weatherScorer` registration behind a dev-only flag (e.g.
    `process.env.ENABLE_REFERENCE_AGENTS`) or delete, and update README's smoke-test section
    accordingly.
- **Depends on**: nothing.

### Task 5 — Skill bundle fix: remove stale Q3 text (fixes F7)

- **Type**: standalone task (`docs/tasks/task.5.skill-step3-q3-staleness/`)
- **What**: In the skills source repo (`shared/resources/develop-pipeline-step-3-develop-loop.md`
  — the file in `.agents/skills/.../references/` is AUTO-GENERATED), rewrite the high-risk-gate
  paragraph to match step-0's "No Q3 — qa-planning skip is silent" contract; regenerate via
  `npm run bundle`; re-vendor into this repo.
- **Note**: touches the skills repo, not `src/mastra` — schedule independently.

---

## Phase 1 — Engineering infrastructure (fixes F3)

### Task 6 — CI, typecheck, lint

- **Type**: standalone task (`docs/tasks/task.6.ci-typecheck-lint/`)
- **What**:
  - `package.json`: add `"typecheck": "tsc --noEmit"`; with `--experimental-strip-types` as
    the test runner nothing currently type-checks except `mastra build`.
  - Adopt a linter — **Biome recommended** (single tool/config, fast); ESLint+Prettier
    acceptable if ecosystem rules are wanted. Either legitimizes the existing
    `eslint-disable` directives (convert or remove them).
  - `.github/workflows/ci.yml`: on PR → `npm ci && npm run typecheck && npm run lint &&
    npm test` (Node 22.x matching `engines`).
  - Add `"harness": "..."` script enumerating the 10 `.harness.ts` integration harnesses;
    scheduled (nightly) CI job — they need credentials/network, so not per-PR. Gate on
    repo secrets availability.
- **Depends on**: Task 4 (orphan deletion first avoids linting dead code).

---

## Phase 2 — Framework extraction (fixes F10) — **proposed Epic 14**

### prd.A — PRD: pipeline framework (precondition for Epic 14)

- **Type**: PRD (`/create-prd`) → `docs/prd/development/prd.pipeline-framework/` (recommended home —
  the scope outgrows `prd.develop-story-workflow`).
- **Why a discrete item**: an epic needs a PRD parent to be numbered/registered and to give the
  extraction a requirements frame (FR/NFR for the shared `pipeline/` layer + `WorkItemDescriptor`
  contract). This is real `/create-prd` work, not a free precondition.
- **Depends on**: nothing (can be authored once Phase 0/1 are underway). **Blocks**: Epic 14 creation.

### Epic 14 — Pipeline framework extraction & work-item descriptor

- **Type**: epic (`docs/prd/development/prd.pipeline-framework/epics/epic.14.pipeline-framework-extraction/`)
  — lives under **prd.A** (above).
- **Goal**: separate pipeline-generic machinery from story-specific composition so
  `/develop-task` (and future `/develop-*`) are descriptors, not forks. Target layout:

  ```
  src/mastra/
  ├── pipeline/                  # shared, work-item-agnostic
  │   ├── workspace/             # provision, sandbox, re-materialize, resume, cleanup
  │   ├── tracker/               # adapters (github/jira/bitbucket), hooks, creds, retry
  │   ├── gates/                 # approval-gate machinery, decisions, on-halt
  │   ├── loops/                 # bounded-loop checks, stall detection, caps
  │   ├── tools/                 # run-command, write-file, run-tests, repo-root, commit, branch
  │   └── state/                 # base pipelineStateSchema (shared fields)
  ├── pipelines/
  │   ├── develop-story/         # descriptor + thin step compositions + story agents
  │   └── develop-task/          # Epic 15
  ```

- **Core abstraction** (story 14.x): a `WorkItemDescriptor` —
  `{ kind, artifactNaming, branchStrategy, statusLifecycle, writableSections, resolveStep,
  agents: { review, develop, qa, qaFix, finalise, commit } }` — consumed by a
  `createDevelopPipeline(descriptor)` factory that assembles the spine.
- **Story breakdown sketch** (refine via `/create-epic`):
  1. Extract `pipeline/state` — base schema + `.extend()` pattern; develop-story state becomes
     base + story-specific fields (additive-only discipline preserved). ✅ **Done (14.1)**
  2. Extract `pipeline/workspace` + `pipeline/tools` (move-only refactor; specs move with code).
     ✅ **Done (14.2)**
  3. Extract `pipeline/tracker` + `pipeline/gates` + `pipeline/loops`. ✅ **Done (14.3)**
  3.5. **Relocate + genericize the 18 spine `createStep` wrappers into `pipeline/`** (story 14.3.1 —
     *inserted 2026-06-15 after the 14.4 develop halt*). 14.1–14.3 moved the underlying
     functions/tools/gates/loops but left the spine wrappers in `workflows/develop-story/steps/`, all
     statically importing the story state schema (7 import story agents) — so a generic factory in
     `pipeline/` can't assemble the spine. This story moves them and decouples them from
     `developStoryStateSchema` (→ base `PipelineState`). 📋 **Draft**
  4. Define `WorkItemDescriptor` + `createDevelopPipeline` factory; re-express
     `developStoryWorkflow` as `createDevelopPipeline(storyDescriptor)` —
     byte-equivalent runtime behaviour (harnesses as the proof). ⛔ **Blocked on 14.3.1.** (Its
     Task 3 — re-typing `pipeline/gates/{approval,on-halt}-gate-step.ts` + `pipeline/workspace/resume-run.ts`
     off `DevelopStoryState` — stays in 14.4: gate helpers need genericizing over
     `<TState extends PipelineState>`; `resume-run` needs `PipelineState & ResumableSnapshot` for `storyBranch`.)
  5. Parameterize agent instructions: shared prompt templates + descriptor-supplied fragments
     (story/task wording, write-surface rules); story agents rebuilt from templates.
  6. Porting-map ADR (see Task 7 below — can land first).
- **Invariants**: ADR 0001 (pure agents / deterministic side-effects) holds everywhere; all 57
  specs + 12 harnesses green after each story; `index.ts` registration stays additive.
- **Depends on**: Phase 0 (defect fixes), Phase 1 (CI guards the refactor).
- **Dogfood**: run these stories through the develop-story pipeline itself where practical.

### Task 7 — ADR 0002: skill-to-workflow porting map

- **Type**: standalone task (`docs/tasks/task.7.adr-porting-map/`), can precede Epic 14
- **What**: `docs/architecture/decisions/adr.0002.skill-to-workflow-porting-map.md` recording,
  for each skill mechanism, its Mastra replacement or deliberate omission:
  hooks/locks → durable workflow state + suspend/resume; context hygiene → step boundaries;
  Q3/high-risk gate → silent skip (per step-0) with the Epic 13 gate system as the future home
  for a supervised variant; bug reports → Task 3; banners → observability spans; etc.
  This becomes the porting template for `/develop-task` and prevents re-litigating decisions.

---

## Phase 3 — develop-task pipeline — **proposed Epic 15**

### prd.B — PRD: develop-task workflow (precondition for Epic 15)

- **Type**: PRD (`/create-prd`) → `docs/prd/development/prd.develop-task-workflow/`.
- **Why a discrete item**: no develop-task PRD exists today (tasks live only in `docs/tasks/`); Epic 15
  needs a PRD parent to be registered and to frame the `taskDescriptor` requirements. The `/develop-task`
  *skill* (`.claude/skills/develop-task/`) is the behavioural spec to mine for this PRD.
- **Depends on**: Epic 14 (the descriptor pattern it builds against). **Blocks**: Epic 15 creation.

### Epic 15 — develop-task pipeline (second descriptor)

- **Type**: epic under **prd.B** (above).
- **What**: implement `taskDescriptor` + `developTaskWorkflow = createDevelopPipeline(taskDescriptor)`:
  - Artifact naming: `task.{n}.*` canon (gate/report/review/bug files per naming-conventions.md).
  - Branch strategy: branch from `develop` (no epic parent); PR targets `develop`.
  - Resolve step: `docs/tasks/` + task-registry resolution (vs story/epic resolution).
  - Tracker linkage: standalone issue (no parent epic sub-issue) — mirrors
    `ensure-task-github-issue` / `sync-jira-task` semantics.
  - Status lifecycle + write surface per the task template.
  - Review/QA agent instruction fragments (review-task / qa-task wording).
- **Acceptance sketch**: a real technical task (candidates: Tasks 8–9 below) executed
  end-to-end by `developTaskWorkflow` — the dogfood proof.
- **Depends on**: Epic 14 complete.

---

## Phase 4 — Agentic quality (fixes F8-models, F11; plus registry automation)

### Task 8 — Per-role, env-overridable model configuration

- **Type**: standalone task
- **What**: replace the single shared chain in `model-config.ts` with per-role tiers:
  - `code` tier (developAgent, qaFixAgent): stronger reasoning model primary.
  - `review` tier (reviewAgent, qaStoryAgent, finaliseAgent): mid tier.
  - `analysis` tier (triage/summariser/poll/detector nodes): flash tier (current chain fine).
  - Env overrides (`MODEL_TIER_CODE=...` etc.) so models can be A/B'd per stage without
    code changes; keep the fallback-chain + retries pattern per tier.
- **Depends on**: nothing; pairs well with Task 9 (evals measure the change).

### Task 9 — Scorers/evals on production agents

- **Type**: standalone task (possibly promoted to an epic if dataset tooling grows)
- **What**:
  - Attach relevant scorers to pipeline agents in `index.ts` (live sampling).
  - Build eval datasets from completed-story artifacts: score `reviewAgent` against historical
    `*.review.*.md`, `qaStoryAgent` gate decisions against historical `*.gate.*.yml`.
  - Small aggregate report over workflow runs (iterations, QA cycles, halts, gate decisions)
    from the observability store — the pipeline's own velocity/quality dashboard.
- **Depends on**: nothing hard; more valuable after Task 8.

### Task 10 — Epic-registry automation (durable fix for F4) — **+ drift-guard for this plan**

- **Type**: standalone task (`docs/tasks/task.10.registry-sync-automation/`)
- **What**: small script (`npm run sync-registry`) that regenerates the Status column of **both**
  the epic and task registries from frontmatter (`--write`), plus a `--check` mode wired into CI
  that fails on drift. Task 4 fixes the data once; this keeps it fixed.
- **Scope addendum (2026-06-15)**: `--check` **also drift-checks this remediation plan** (check-only,
  no rewrite) — resolves each keyed row (`task.N`/`story.N.M`/`epic.N`/`prd.A|B`) to its frontmatter
  status and compares by coarse bucket, failing CI on any mismatch. This closes the exact gap that
  let this plan's epic.14 rows go stale twice on 2026-06-15. The plan is never auto-written (rows
  relocate, items are dual-listed, issue glyphs are GitHub-sourced).
- **Depends on**: Task 4, Task 6 (CI).

### Task 11 — NFR9 remote-filesystem provider (follow-up from task.2)

- **Type**: standalone task (create after task.2 lands)
- **Why**: task.2 adopts `LocalFilesystem({ basePath: workingDir })`, which performs file ops in the
  **host process** — safe for the trusted-local default (matches `LocalSandbox`) but a confidentiality/
  isolation gap for untrusted/remote repos (NFR9). task.2 ships the trusted-local path and defers this.
- **What**: add a remote filesystem provider (or route writes through the sandbox's own fs) so file
  edits for untrusted repos never touch the host fs — the filesystem analogue of the existing
  `StubRemoteSandbox` seam. Selectable per run via config (mirror `SYNTACT_SANDBOX_PROVIDER`).
- **Depends on**: task.2. Schedule when a remote/untrusted sandbox provider is actually wired.

---

## Post-plan additions (not in the original review)

These items were not findings (F1–F11) in the original review — they surfaced during execution and
were added to the backlog afterwards. They are documented here for parity with the Active Backlog.

### Task 12 — Agent tooling hardening (✅ Done)

- **Type**: standalone task (`docs/tasks/task.12.agent-tooling-hardening/`). **Not in the original
  plan** — surfaced as a tooling-quality improvement during Phase 0/1 work.
- **What** (three net-new, low-risk automations + an agent-agnostic layout convention):
  - A `PreToolUse` **protected-paths guard hook** (Claude adapter) that turns `AGENTS.md`'s prose
    "do not edit" rules into a hard block — generated artifacts (`.mastra/`, `src/mastra/public/`)
    and secrets (`.env`) can no longer be edited by accident.
  - A `new-mastra-component` **scaffold skill** so new tools/agents/scorers are born compliant with
    the kebab-case naming, pure-helper/`createTool`-wrapper split, strip-types-safe co-located spec,
    and additive `index.ts` registration conventions.
  - A vendor-neutral `creds-security-review` reviewer (neutral `*.prompt.md` + thin per-harness
    adapter) for the credential surface (`auth/`, `tracker/creds.ts`, `*-factory.ts`, `*-adapter.ts`).
  - Codified the **agent-agnostic tooling layout** (`.agents/` canonical, `.claude/*` symlinks) in
    `docs/development/agent-tooling.md` so neutral logic never drifts into vendor dirs.
- **Outcome**: PR #173 → develop (merged), issue #171 closed. Effort 4h, risk Low.
- **Spawned**: task.13 (below) — the `creds-security-review` run flagged an unscrubbed log path.

### Task 13 — Scrub credentials from non-blocking tracker error logs (✅ Done)

- **Type**: standalone task (`docs/tasks/task.13.scrub-nonblocking-error-logs/`). **Not in the
  original plan** — surfaced by the `creds-security-review` run during task.12 verification.
- **What** (security hardening; one focused PR):
  - `nonBlocking()` in `tracker/with-retry.ts:52` logs the raw SDK error message (octokit / jira.js)
    **without** the credential scrubbing already applied to git push errors (`commit.ts:75`, NFR8).
    The module comment promises "NEVER logs the token", but that holds only because today's SDK error
    text happens not to embed credentials — it is unguarded, not enforced.
  - Extract `scrub()` into a shared strip-types-safe helper (e.g. `tracker/scrub.ts`) and call it from
    both `commit.ts` and `nonBlocking()`; optionally broaden the regex to mask bearer tokens /
    `Authorization` headers and common token shapes (`gh[pous]_…`, `xox[baprs]-…`).
- **Depends on**: nothing (task.12 surfaced it). Priority Medium, effort 2h, risk Low. Issue #172.

---

## Sequencing & dependency summary

```
Phase 0:  task.2 ✅, task.3 ✅, task.4 ✅  (Done — F1/F2 fixed, docs truth-pass landed)
          task.5 ✅                    (Done — skill text fix)
Phase 1:  task.6 ✅                       (Done — CI gates every PR; F3 fixed)
Phase 2:  task.7 ✅, prd.A ✅ ──► epic.14  ✅  (all 7 stories done; PR #186 → develop)
Phase 3:  prd.B ──► epic.15  ✅        (all 5 stories done; PR #197 → develop)
Phase 4:  task.9 ✅, task.10 ✅         (Done — PRs #199/#200 → develop)  [task.8 ✅ Done]
          task.11 ✅                   (Done — stub seam shipped, PR #201; real fs backend awaits a real remote sandbox)
          task.13 ✅                   (Done — post-plan security hardening, PR #202)

All remediation items are complete as of 2026-06-18.
```

| Work item | Proposed ID | Size | Phase | Status |
| --- | --- | --- | --- | --- |
| Workspace file-edit tools (developAgent/qaFixAgent) | task.2 | M | 0 | ✅ Done |
| QA bug-report artifact parity | task.3 | M | 0 | ✅ Done |
| Documentation truth pass | task.4 | S | 0 | ✅ Done |
| Skill step-3 Q3 staleness fix | task.5 | S | 0 | ✅ Done |
| CI + typecheck + lint + harness script | task.6 | M | 1 | ✅ Done |
| ADR 0002 porting map | task.7 | S | 2 | ✅ Done (authored `adr.0002.skill-to-workflow-porting-map.md`; PR #184 merged; story.14.6 is its acceptance gate) |
| PRD: pipeline framework | prd.A | M | 2 | ✅ Approved |
| Pipeline framework extraction | epic.14 | XL (7 stories incl. 14.3.1 precursor) | 2 | ✅ Done (all 7 stories accepted; PR #186 → develop) |
| └ Relocate + genericize spine `createStep` wrappers | story.14.3.1 | M (~13h) | 2 | ✅ Done |
| PRD: develop-task workflow | prd.B | M | 3 | ✅ Approved |
| develop-task pipeline | epic.15 | L (5 stories) | 3 | ✅ Done (15.1–15.4 accepted; 15.5 WAIVED/superseded; PR #197) |
| Per-role model config | task.8 | S | 4 | ✅ Done |
| Scorers/evals on production agents | task.9 | M | 4 | ✅ Done |
| Epic-registry automation | task.10 | S | 4 | ✅ Done |
| NFR9 remote-filesystem provider | task.11 | M | 4 (follow-up) | ✅ Done |
| Agent tooling hardening (post-plan) | task.12 | S (4h) | — | ✅ Done |
| Scrub creds from non-blocking error logs (post-plan) | task.13 | S (2h) | — (security) | ✅ Done |

> **Totals (backlog drained, as of 2026-06-18).** Completed: **all items** — task.1–task.13, task.12,
> prd.A, prd.B, epic.14 (all 7 stories, PR #186), and epic.15 (all 5 stories, PR #197). The final two,
> task.11 (NFR9 remote-filesystem stub seam, PR #201) and task.13 (scrub creds, PR #202), merged on
> 2026-06-18. **No remaining active work.** The only deferral is task.11's real fs *backend*, which
> awaits a real remote sandbox provider (tracked as out-of-scope, not a backlog item). Live,
> priority-ordered status is in the **📍 Ordered Backlog** at the top — this table is the static sizing view.

---

## Execution Guide — how to tackle these work items

### Tracking model: docs are the source of truth, GitHub mirrors automatically

**Keep this plan as the portfolio index; make each work item a formal doc; let the pipeline create the GitHub tracking.** Do **not** hand-create GitHub issues up front.

- The `develop-story` / `develop-task` pipelines **consume structured task/story docs** — a bullet in this plan is not executable; a `task.N.*.md` (or `epic.N` + its stories) is. The doc is the executable unit.
- GitHub issues are created **for free**: when an item enters its pipeline (the `review-task` / `review-story` step), the `ensure-task-github-issue` / `ensure-story-github-issue` sub-routine creates the issue, adds it to the project board, links it (story → parent epic), and sets the Priority field. Manually creating issues duplicates this and risks drift.
- Net effect: **this plan = the map · task/story docs = source of truth + pipeline input · GitHub = the live board, populated by the pipeline.** Update this plan's Work-item table status as items land.

### How many docs to create

| Mechanism | Count | Items |
| --- | --- | --- |
| `/create-task` | **9** (8 in-repo) | task.2–task.10. `task.5` targets the **skills source repo**, not `src/mastra` — track it here as a pointer and do the work there. |
| `/create-epic` | **2** | epic.14, epic.15. Each needs a PRD/epic doc-tree home first (epic.14 → recommend a new `prd.pipeline-framework`; epic.15 → a `develop-task` PRD, which does not exist today). |
| `/create-story` | **~10–11** | authored *after* each epic exists: ~6 stories in epic.14, ~4–5 in epic.15. |

**Minimum that genuinely warrant the full create → review → develop cycle** (net-new code, real design decisions): **task.2, task.3, task.6, task.8, task.9** (5). The lighter four — task.4 (docs), task.5 (skill text), task.7 (ADR), task.10 (script) — can be lightweight task docs or just direct edits committed via `/commit-changes`. Choose ceremony to match risk.

> **Dogfood note.** The `/develop-task` *skill* already works (it is the Claude Code pipeline). Running these remediation tasks through it both ships the work **and** exercises the exact pipeline that **epic.15** will port to Mastra — the best possible eval. Use it for the design-bearing tasks.

### Per-item playbook

| Item | Skills to invoke | Prompt strategy |
| --- | --- | --- |
| **task.2** file-edit tool | `/create-task` → `/develop-task` | Anchor to the template: "Build `write-file-tool.ts` mirroring `story-edit-tool.ts`'s tool+pure-helper split and its `requestContext`/sandbox guard." State hard constraints inline: **NFR9** (route through the sandbox, never host `node:child_process`), **ADR 0001** (deterministic tool), path guard inside `workingDir`, refuse FR6 story-doc paths. Cite `run-command-tool.ts` + `dev-record-tool.ts` as references. |
| **task.3** bug-report parity | `/create-task` → `/develop-task` | "A deterministic **step side-effect** in `qa-loop-body-step`, **not** an agent tool (ADR 0001). New helper `bug-report.ts` mirroring `gate-file.ts`." Cite the contract: `qa-story` SKILL.md:119 (create) + `qa-fix` SKILL.md:71-73 (consume) and the `.bug.{n}.` naming canon. |
| **task.4** docs truth pass | Direct `Edit` + `/commit-changes` (no pipeline) | Give the explicit 5-file list (registry, AGENTS.md, README, 3 orphan steps, model-config comment, weather registration). One mechanical PR. |
| **task.5** skill Q3 fix | Edit in **skills repo** `shared/resources/…step-3…` → `npm run bundle` → re-vendor → `/commit-changes` | Cross-repo. Make step-3 match step-0's "No Q3 — qa-planning skip is silent." Never edit the auto-generated copy under `.agents/skills/`. |
| **task.6** CI/lint/typecheck | `/create-task` → `/develop-task`; reference the `run-mastra-server` runbook | Mostly deterministic. **Decide Biome vs ESLint first** (recommend Biome — one tool/config). Provide the exact CI matrix (Node 22.x; `typecheck && lint && test`; nightly `harness` job gated on secrets). |
| **task.7** ADR 0002 | Direct write or light `/create-task` | Use **ADR 0001 as the structural template**; enumerate each skill mechanism → its Mastra replacement or deliberate omission. Most content already exists in this plan's §"Phase 2". |
| **task.8** per-role models | `/create-task` → `/develop-task`; **invoke `/mastra` + Context7 first** | **Verify the current `ModelWithRetries` / `AgentConfig.model` API before coding — do not work from memory.** Then: code/review/analysis tiers, env overrides (`MODEL_TIER_*`), keep the fallback-chain+retries pattern per tier. |
| **task.9** scorers/evals | `/create-task` (→ `/create-epic` if it grows); `/mastra` for the scorer API | Start from `answer-relevancy-scorer.ts`. Build datasets from `docs/prd/.../stories/**` (historical `*.review.*.md`, `*.gate.*.yml`). Score `reviewAgent`/`qaStoryAgent` against them. |
| **task.10** registry automation | `/create-task` → `/develop-task` | Small script regenerating the registry Status column from epic frontmatter; wire into CI from task.6 (fail on drift). |
| **epic.14** extraction | `/create-epic` → `/review-epic` → `/create-story` ×7 → `/develop-story` each | **One subsystem per story; move-only refactors** (14.4 is the one exception — it adds the contract+factory abstraction). Acceptance = byte-equivalent runtime + **all 57 specs and 12 harnesses green unchanged** — name that as the proof in every story's AC. Note the **14.3.1 precursor** (relocate spine wrappers) sits between 14.3 and 14.4. Dogfood through `develop-story`. |
| **epic.15** develop-task pipeline | `/create-epic` → `/create-story` ×4-5 → `/develop-story`; needs a PRD first | Implement `taskDescriptor` + `createDevelopPipeline(taskDescriptor)` mirroring `storyDescriptor`. Acceptance = a real technical task run end-to-end by the new workflow (the dogfood proof). |

### Prompt strategies that work best here (general)

1. **Anchor to an existing file by name.** Every net-new artifact in this plan has an in-repo template — "mirror `story-edit-tool.ts`" beats describing the pattern abstractly. The codebase's tool/helper split, `requestContext` guards, and discriminated-union outputs are consistent enough to copy.
2. **State invariants as hard constraints, in the acceptance criteria.** ADR 0001 (pure agents / deterministic side-effects), NFR9 (sandbox confinement), FR6 (story-doc write surface), additive-only state, "all specs green." Put them in the task doc's AC so `review-task` and `qa-task` *enforce* them — the gates are only as strong as the criteria you write.
3. **Write acceptance up front; vague AC → weak gate.** The pipeline's quality comes from its review/QA gates, which grade against your AC. Spend the effort there.
4. **Verify framework/LLM APIs before coding.** For task.8/task.9, use the `/mastra` skill and Context7 to confirm current Mastra APIs rather than coding from memory.
5. **Match ceremony to risk.** Mechanical, low-risk items (task.4, task.10) → direct edits or let the pipeline pick **lite mode**. Design-bearing items (task.2, task.3, epic.14 stories) → **full cycle with interactive `/review-task`** to resolve ambiguity *before* `/develop` runs.
6. **For refactors, assert behavioural equivalence and name the proof.** "Move-only; no behavioural change; proof = existing specs + harnesses pass unchanged." This keeps epic.14 honest and reviewable.
7. **One concern per task/story.** Never merge "file-edit tool" with "bug reports" — separate docs keep gates focused and PRs reviewable, and let the dependency graph above stay accurate.

### Suggested first move

Run `/create-task` for **task.2** (the file-edit tool) — it is the only item that blocks a real end-to-end pipeline run, so everything downstream benefits from it landing first. task.4 (docs truth pass) can go in parallel as a quick direct-edit PR.

---

## Change Log

| Date | Change |
| --- | --- |
| 2026-06-18 | **Backlog drained — all remediation items landed.** task.11 (PR #201) and task.13 (PR #202) merged to `develop` and accepted; Seq-5 (task.13) `📋 Planned → ✅ Done` and Seq-8 (task.11) `🔄 In Progress → ✅ Done` in the Active backlog. Regenerated `task-registry.md` from frontmatter via `sync-registry --write` (tasks 11 & 13 → ✅ Completed); `sync-registry --check` now clean. Every Active-backlog row is ✅ Done. |
| 2026-06-18 | **task.11 implemented (Ready for Review, `feature/task.11.nfr9-remote-filesystem-provider`).** All 3 phases done: `StubRemoteFilesystem extends MastraFilesystem` (full 11-member surface) routing reads via `sandbox.executeCommand` and content writes via `sandbox.processes.spawn` stdin (never argv); routing core extracted into a type-strip-safe `remote-filesystem-routing.ts` so the spec runs under the strip-types runner; `StubRemoteSandbox.processes` passthrough added; `createRunWorkspace` selects the fs provider coherently from `sandbox.provider` (`local` byte-identical, non-local → off-host). New spec (10 tests) + full suite **824/824 green**; `tsc --noEmit` clean; biome lint/format clean. Seq-8 → 🔄 In Progress (→ ✅ Done on merge via finalise). Optional `remote-stub` harness extension deferred (unit spec already proves remote routing end-to-end). |
| 2026-06-18 | **task.11 re-reviewed (`task.11.review.2`).** develop-task pipeline Step 2 confirmation pass: 0 critical / 0 important, readiness 9/10, READY TO IMPLEMENT. Verified all review.1 fixes hold and cross-checked every technical claim against the live codebase + `@mastra/core` types. Status promoted 📋 Planned → Ready for Development. |
| 2026-06-18 | **task.11 reviewed (`task.11.review.1`).** Reconciled the readiness framing: task.11 is **actionable now as a stub seam** (proves the filesystem seam offline via `StubRemoteFilesystem`, mirroring `StubRemoteSandbox`) — *not* gated on a real remote sandbox; only its real fs *backend* is deferred. Updated the Seq-8 row, ordering notes, dependency diagram, and totals to drop the "skip / blocked / dependency-gated" language. Review also corrected task.11's stale file paths (post-reorg `pipeline/workspace/`, `pipeline/tools/`) and its `writeFile` design (the API has no `executeCommand` stdin — use `processes.spawn` + stdin; adds a `processes` passthrough to `StubRemoteSandbox`). |
| 2026-06-18 | **task.10 accepted (registry status automation, PR #200 → develop).** task.10 → ✅ Done. The new `sync-registry --check` drift-guard (this plan included) surfaced stale source-of-truth frontmatter, corrected to reality: epic.14/epic.15 → ✅ Complete (PRs #186/#197 merged), prd.B → Approved. Aligned task.11 status → 📋 Planned (was ⛔ Blocked; frontmatter is the source of truth — kept the dependency note). Registries reconciled from frontmatter via `--write` (tasks 3–9/12 → ✅ Completed, epic.15 → ✅ Complete). |
| 2026-06-12 | Initial plan created from pipeline review findings. |
| 2026-06-12 | Added Execution Guide: tracking model (docs-first / GitHub auto-mirror), doc counts, per-item skill+prompt playbook, and prompt strategies. |
| 2026-06-12 | task.2 created (`docs/tasks/task.2.workspace-file-edit-tools/`). Design decision: adopt Mastra native Workspace filesystem tools (full-write + targeted-edit) over a bespoke sandbox-command tool. Registry → next task #3. |
| 2026-06-12 | Promoted to a living tracker: added 📍 Status Tracker + resume protocol at top. Registered two follow-ups — task.11 (NFR9 remote-filesystem provider) and prd.A/prd.B (PRD parents for epic.14/epic.15). Updated sequencing + sizing tables. |
| 2026-06-12 | task.2 → 🔄 In progress: started `/develop-task` on `docs/tasks/task.2.workspace-file-edit-tools/`. |
| 2026-06-12 | task.2 → ✅ Done. `/develop-task` completed end-to-end: review.1 corrected the dependency assumption (no `@mastra/workspace-fs-local` — primitives are in `@mastra/core/workspace`); implemented FR6-guarded workspace file-edit tools on developAgent/qaFixAgent + deterministic filesModified reconciliation. QA PASS (95/100), DoD accepted. PR #152 → develop, issue #151 closed. **F1 fixed — unblocks real end-to-end pipeline runs.** |
| 2026-06-13 | task.3 created (`docs/tasks/task.3.qa-bug-report-artifacts/`). Design decisions (user-confirmed): **ID-keyed upsert** (bug files keyed to `top_issue.id` via an embedded marker — idempotent across cycles/resume per ADR 0001 inv. 4); **scope = create + inject + resume only** (status-lifecycle closing deferred as a follow-up); bug I/O is a deterministic step side-effect, not an agent tool. Effort 8h. Registry → next task #4. |
| 2026-06-13 | task.3 → ✅ Done. `/develop-task` completed end-to-end: new pure `bug-report.ts` helper (ID-keyed idempotent upsert mirroring `gate-file.ts`), create-after-gate + inject-before-fix wiring in `qa-loop-body-step.ts`, and `bug` arm added to the Resume Artifact Contract (`artifacts.ts` + tool output schema). QA PASS (95/100), DoD accepted, 1 QA cycle. Full suite 661/661 + `tsc --noEmit` clean. PR #154 → develop (merged), issue #153 closed. **F2 fixed — qa-story/qa-fix bug-report contract now honoured in the Mastra loop.** |
| 2026-06-13 | task.5 created (`docs/tasks/task.5.skill-step3-q3-staleness/`) → 📝 Doc created. Cross-repo (skills source). Verification correction vs plan: the stale Q3/"Pause at that gate" text appears in **both** vendored step-3 copies — develop-story (line 78) **and** develop-task (line 84) — not develop-story only; both derive from the single source `shared/resources/develop-pipeline-step-3-develop-loop.md`, so one source edit + `npm run bundle` + re-vendor fixes both. Scope = skill text only (Mastra port already matches step-0's silent-skip contract; no `src/mastra` change). Priority Low, effort 2h. Registry → next task #6. |
| 2026-06-13 | task.6 created (`docs/tasks/task.6.ci-typecheck-lint/`) → 📝 Doc created. Decisions (user-confirmed): **Biome** over ESLint+Prettier (one tool for lint+format); **nightly harness CI job included now** (secret-gated, separate from the fast per-PR `typecheck+lint+test`); effort **8h**, priority High. Verification corrections vs plan: **12** harnesses (plan says 10), **56** specs (plan says 52); `tsc --noEmit` is already green on the tree, so `typecheck` passes from day one (plan's "nothing type-checks except `mastra build`" = no script exists, not that it fails). Depends on task.4 (delete orphan steps before linting). Registry → next task #7. |
| 2026-06-13 | task.7 created (`docs/tasks/task.7.adr-porting-map/`) → 📝 Doc created. Decisions (user-confirmed): ADR scope = **both (A) mechanism→disposition inventory + (B) reusable porting template** (PORT/REPLACE/OMIT classification for future `/develop-*` ports); implementation path = **full `/develop-task` cycle** (dogfood + accuracy gate). ADR 0001 is the structural template; task.2 (workspace edits) + task.3 (bug reports) dispositions are real (both Done), so the inventory's two PORT rows are grounded, not provisional. Doc-only — no `src/mastra` change. Priority Medium, effort 4h, risk Low. Synced to GitHub issue #158 (board P2, est 4h). Registry → next task #8. |
| 2026-06-13 | task.8 created (`docs/tasks/task.8.per-role-model-config/`) → 📝 Doc created. Decisions (user-confirmed): **tier defaults = "Pro for code, flash rest"** — `code` tier (developAgent, qaFixAgent) → `google/gemini-2.5-pro` primary / flash fallback; `review` (reviewAgent, qaStoryAgent, finaliseAgent) + `analysis` (8 nodes + weatherAgent) keep the current flash chain; all three env-overridable via `MODEL_TIER_{CODE,REVIEW,ANALYSIS}`. Verification corrections vs plan: **13** develop-story agents share the single chain (plan's F8 note matches), **14** total consumers incl. weatherAgent; `structuredOutputModel` is a single flash model left out of tiering; no existing `model-config.spec.ts` → add a pure resolver spec. Effort **4h** (plan sizing 'S'), priority Medium, risk Medium. Synced to GitHub issue #159 (board P2, est 4h). Registry → next task #9. |
| 2026-06-13 | task.9 created (`docs/tasks/task.9.scorers-evals-production-agents/`) → 📝 Doc created. Decisions (user-confirmed): **Full scope** — all three deliverables in one task: (a) live sampled scoring via construction-time `scorers:` on reviewAgent/qaStoryAgent/finaliseAgent, (b) offline eval harness grading the agents against the historical artifacts, (c) aggregate velocity/quality report from the stores. **Small scorer suite** — two new heuristic scorers (`gate-consistency`, `review-completeness`) + reuse `answerRelevancyScorer`. Verification corrections vs plan: scorer infra is real but `answerRelevancyScorer` is registered yet **attached to no agent**; datasets are **99** `*.review.*.md` + **65** `*.gate.*.yml` (plan said "ready-made"); scores persist to the LibSQL `default` store, spans to the DuckDB `observability` domain. Key design nuance captured: live scorers measure *intrinsic* quality (no ground truth at call time); the offline runner computes *agreement vs recorded labels*. Carries blocking Mastra scorer/eval **API-verification gate** (Phase 1, via `/mastra` + Context7). Full scope sits at the upper bound of a task — promote remaining dataset tooling to an epic if it grows. Priority Medium, effort **16h**, risk Medium. Synced to GitHub issue #160 (board P2, est 16h). Registry → next task #10. |
| 2026-06-13 | task.10 created (`docs/tasks/task.10.registry-sync-automation/`) → 📝 Doc created. Decisions (user-confirmed): **scope widened to both registries** (epic + task), **finalise-stage auto-sync deferred** (CI `--check` drift gate is the durable mechanism), script runs via **`node --experimental-strip-types`** (no new dep). Verification corrections vs plan: the two registries are **asymmetric** — epic-registry is a 1:1 frontmatter→cell passthrough (same vocabulary), task-registry needs a **lifecycle→label normalization** (`accepted`→`✅ Completed`) tolerant of quote/case variance; the `scripts/` spec needs the `npm test` glob extended to `scripts/**/*.spec.ts` to stay discoverable. CI wiring = add a `--check` step to **task.6's `ci.yml`**. Priority Medium, effort **4h**, risk Low. Depends on task.4 (data) + task.6 (CI). Synced to GitHub issue #161 (board P2, Backlog, est 4h). Registry → next task #11. |
| 2026-06-13 | task.11 created (`docs/tasks/task.11.nfr9-remote-filesystem-provider/`) → 📝 Doc created. Decisions (user-confirmed): **(1) route through the sandbox's own fs** — a `StubRemoteFilesystem implements WorkspaceFilesystem` delegating every op to `sandbox.executeCommand` (cat/tee/test/…), no second isolation boundary; **(2) reuse `SYNTACT_SANDBOX_PROVIDER`** — `createRunWorkspace` derives the fs provider from `sandbox.provider`, so sandbox+fs are always coherent with no new env var; **(3) prove the seam now with a stub** (task.2's `StubRemoteSandbox` precedent) — offline, no SDK/network; a real remote backend is deferred until a real remote *sandbox* provider is wired. Verification grounding: task.2's `createRunWorkspace` hardcodes `LocalFilesystem` (host-process writes) — the NFR9 gap its own comment names as this follow-up; the sandbox seam (`createRunSandbox` + `StubRemoteSandbox`) is already pluggable, the fs is not; the file-edit ops are filesystem-agnostic (call only `exists`/`readFile`/`writeFile`), so FR6 guard + `filesModified` reconciliation hold unchanged. `StubRemoteFilesystem extends MastraFilesystem` (lifecycle from the base; full abstract surface needed for `tsc`). **User directive: do NOT auto-run the full `/develop-task` cycle** — doc-only handoff. Priority Medium, effort 8h, risk Medium. Synced to GitHub issue #162 (board P2, Backlog, est 8h). Registry → next task #12. |
| 2026-06-13 | prd.A created (`docs/prd/development/prd.pipeline-framework/prd.pipeline-framework.md`) → 📝 Doc created via `/create-prd`. Brownfield PRD, single epic (relative Epic 1 → registry epic.14, 6 stories), fixes F10. Decisions (user-confirmed): **physical move** to `pipeline/` ⊕ `pipelines/` (plan layout, not re-export shims); proof bar = **all 56 specs + 12 harnesses pass unchanged** + `tsc --noEmit` clean per story (byte-equivalent behaviour); **full `WorkItemDescriptor` contract specified here**, develop-task consumer deferred to prd.B/epic.15. Verification corrections vs plan: **183 of 189** source files coupled to `*/develop-story/` paths (concrete F10 measure); **56 specs / 12 harnesses** (review's 52/10 already corrected in earlier change-log rows). Includes a system-topology Mermaid diagram (new layering justified it) and an integration-focused Architect handoff prompt. Doc-only — no `src/mastra` change; no epic claimed yet (that is `/create-epic`'s job). |
| 2026-06-13 | **Status sync.** Phase 0 confirmed complete (task.2, task.3 → ✅ Done). task.4–task.11 + prd.A/prd.B confirmed 📝 Doc created (frontmatter `📋 Planned`/`Draft`; registries advanced — next task #12, next epic #16). prd.A (pipeline-framework) → ✅ **Approved** (review report `prd.review.1` present); prd.B (develop-task) reviewed (`prd.review.1`), status still Draft. Plan-level `status` → 🔄 In progress. |
| 2026-06-13 | **epic.14 created & registered** (`docs/prd/development/prd.pipeline-framework/epics/epic.14.pipeline-framework-extraction/`) → 📝 Doc created. Registry #14 (`📋 Planned`), GitHub issue #163. **All 6 stories drafted** (story.14.1 extract-pipeline-state #165, 14.2 extract-pipeline-workspace-tools #166, 14.3 extract-pipeline-tracker-gates-loops #167, 14.4 descriptor-and-factory #168, 14.5 parameterize-agent-instructions #169, 14.6 adr-porting-map #164 — each with a plan file, all status `Draft`). Epic is now ready for `/develop-story` per story, in sequence. Note: story.14.6 (ADR porting map) subsumes standalone task.7 — develop it as the epic story. **[Corrected 2026-06-15 — wrong: task.7 *authors* the ADR, story.14.6 is its *acceptance gate*; both retained. See the 2026-06-15 correction entry below.]** |
| 2026-06-13 | **epic.15 created & registered** (`docs/prd/development/prd.develop-task-workflow/epics/epic.15.develop-task-pipeline/`) → 📝 Doc created. Registry #15 (`📋 Planned`), GitHub issue #170. Epic doc only — **stories not yet authored** (`/create-story` ×4–5 pending); develops only after epic.14 lands. |
| 2026-06-13 | prd.B created (`docs/prd/development/prd.develop-task-workflow/prd.develop-task-workflow.md`) → 📝 Doc created via `/create-prd`. Brownfield PRD, single epic (relative Epic 1 → registry epic.15), frames Phase 3 of the plan. Decisions (user-confirmed): **descriptor-only scope** (taskDescriptor consumes epic.14's `createDevelopPipeline` factory; develop-story untouched; contract consumed unmodified, gaps escalated to epic.14 per NFR7); **full production-invocation parity** (cold-resume entrypoint mirroring `resume-run.ts` + additive `index.ts` registration); **dogfood target chosen at story time** (candidates task.8/task.9); **5 stories** (task state `.extend` → resolve+branch → artifact naming+standalone tracker linkage → agent fragments+descriptor wiring+registration+cold-resume → dogfood end-to-end). Grounded against the `/develop-task` skill spec + the live develop-story tree (`state.ts`, `resolve-story-step.ts`, `tracker/`, `resume-run.ts`, task-template, task-registry); existing 56 specs / 12 harnesses are the develop-story regression guard. Includes a system-topology Mermaid diagram and an integration-focused Architect handoff. Doc-only — no `src/mastra` change; no epic claimed yet (that is `/create-epic`'s job). **Authorable now; epic.15 stories develop only after epic.14 lands.** | gamaroff@gmail.com |
| 2026-06-13 | task.4 created (`docs/tasks/task.4.docs-truth-pass/`) → 📝 Doc created. Scope = F4 (registry reconcile), F5 (AGENTS.md/README test claim), F6 (delete 3 orphan steps), F8-**comment** only (model-config comment; F8-models is task.8), F9 (gate weather agent/scorer behind `ENABLE_REFERENCE_AGENTS` — dev-flag, user-confirmed). Verification corrections vs plan: `npm test` is already a real 56-spec runner (not a stub to add); orphan steps have **no** specs to delete; epic 7 is the only genuine In-Progress epic (1–5, 9–13 = Complete). Effort 4h. Synced to GitHub issue #155 (board P2). Registry → next task #5. |
| 2026-06-14 | task.4 → ✅ Done. `/develop-task` completed end-to-end: registry/AGENTS.md/README truth-pass (F4, F5, F9), reference-agent gating + orphan-step prune + stale comment fixes (F6, F8-comment, F9). QA PASS, DoD accepted. PR #174 → develop (merged), issue #155 closed. **F4, F5, F6, F8-comment, F9 fixed.** Phase 0 now fully complete; task.6 (Phase 1) is unblocked (its task.4 dependency — delete orphans before linting — is satisfied). |
| 2026-06-14 | task.6 → ✅ Done. `/develop-task` completed end-to-end: added `typecheck`/`lint`/`lint:fix`/`format`/`format:check`/`harness` npm scripts + `@biomejs/biome ^2.5.0` + `biome.jsonc`; `.github/workflows/ci.yml` (per-PR/push typecheck+lint+test, Node 22.x) + `harness.yml` (nightly, `RUN_HARNESSES`-gated); converted 2 `eslint-disable` → `biome-ignore`, removed 1 (rule satisfied); one-time `biome format` baseline (121 files, whitespace-only). QA PASS (100/100), DoD accepted, 1 QA cycle (no fixes). **Live CI `verify` check passed (57s)**; 661 tests/56 specs green; typecheck/lint/format clean. PR #175 → develop (pending merge), issue #157 closed. **F3 fixed — CI now gates every PR; the `eslint-disable` directives finally map to a real enforced linter.** Moved task.6 (Seq 1) → ✅ Completed; backlog renumbered (epic.14 now Seq 1). |
| 2026-06-14 | **Restructured the Status Tracker into a priority-ordered Active Backlog** (verified against live frontmatter + GitHub issue state, not the registries). Corrected drift: `task.2/task.3/task.4` were already merged + issues closed (registry still said Planned) → moved to a new **✅ Completed** table alongside `task.1` (#40) and **`task.12`** (#171, agent-tooling-hardening) — neither was in the original tracker. Added **`task.13`** (#172, scrub creds from non-blocking error logs) to the backlog (Seq 6). Every row now carries its GitHub issue + open/closed glyph. Enumerated all **6 epic.14 stories** (14.1–14.6, issues #164–169, all `Draft`) as Seq 2a–2f with their internal sequence. Flagged `task.7` (#158) as **superseded by story.14.6** **[Corrected 2026-06-15 — wrong, see below: task.7 authors the ADR; story.14.6 accepts it]**, and `task.11` (#162) as `⛔ Blocked` (needs a real remote sandbox). Noted `prd.B` must be finalized + its ~5 stories authored before epic.15. **Next actionable item: task.6 (#157), High, ready now.** |
| 2026-06-15 | **task.10 scope extended to guard this plan** (user-confirmed). Root cause of the two drift corrections above: this plan's status columns are hand-edited and rot on every merge, despite the plan claiming to be a living tracker. Folded a **check-only drift-guard for this file** into task.10 (rather than a new task): its CI `--check` will now resolve each keyed plan row (`task.N`/`story.N.M`/`epic.N`/`prd.A|B`) to its frontmatter status, compare by coarse bucket, and fail on mismatch — no auto-write (rows relocate / are dual-listed / carry GitHub-sourced glyphs). task.10 doc + effort (4h → ~7h) updated accordingly. Until task.10 lands, this plan stays hand-maintained — re-verify against live frontmatter before trusting any status here. |
| 2026-06-15 | **epic.14 status drift correction.** Re-verified live frontmatter: stories **14.3.1, 14.4, 14.5 are all `accepted`** (PRs #180/#181/#182, issues #179/#168/#169 closed) — the plan had them as 📋 Draft / ⛔ Blocked / 📋 Draft. 14.3.1 unblocked 14.4 (the descriptor+factory) and 14.5 (agent-instruction parameterization) the same day it landed. Updated the Active Backlog rows (1c2/1d/1e → ✅ Done), the resolved-14.3.1 note, the sizing-table rows, the sequencing summary, and the Totals note. **epic.14 now has one story left: 14.6 (ADR 0002 porting map, still Draft, issue #164) — epic.14 closes on its merge.** |
| 2026-06-15 | **Body/sizing-table parity pass.** Brought the detailed sections in line with the Active Backlog (the SSOT): added a **"Post-plan additions"** section with full write-ups for `task.12` (agent tooling hardening, ✅ Done) and `task.13` (scrub creds from non-blocking error logs, 📋 Planned) — both previously only in the backlog tables; added a **Status column** to the sizing table and the missing `task.12`, `task.13`, and `story.14.3.1` rows; rewrote the stale **Totals** note (it claimed "9 remaining /create-task (task.3–task.11)" — all task docs now exist; task.3/4/6 are Done). No work-item scope change — documentation-consistency only. |
| 2026-06-15 | **task.7 ↔ story.14.6 relationship correction.** Earlier rows/entries framed story.14.6 as *subsuming* task.7 (and task.7 as *superseded* — "close if done there"). Re-verified against live frontmatter (per the standing "re-verify before trusting any status here" caveat): this was **backwards**. **task.7 authors `docs/architecture/decisions/adr.0002.skill-to-workflow-porting-map.md`** (the executable vehicle); **story.14.6 is the FR8 acceptance gate** that verifies the ADR against its criteria without re-authoring it. Both docs carry reciprocal pointers and were reviewed READY (2026-06-15); they are intentionally retained, **not** duplicates. story.14.6 `depends_on: task.7` and is **blocked until the ADR is authored**. Corrected the backlog rows (1f, 7), the sizing table, and the Totals note; annotated the two stale change-log entries above. **Actionable consequence: develop `task.7` first — it gates epic.14's last remaining story (14.6).** task.5 (Low, cross-repo Q3 fix) also → ✅ Complete this session (PR #183, issue #156 closed; agent-skills v0.15.2). |
| 2026-06-16 | **task.7 → ✅ Done.** `/develop-task` ran end-to-end: review skipped (already 9.2/10), **authored [`adr.0002.skill-to-workflow-porting-map.md`](../architecture/decisions/adr.0002.skill-to-workflow-porting-map.md)** (12-row PORT/REPLACE/OMIT inventory, each cited with file-level evidence verified against `src/mastra/`; + porting template & Mermaid), QA cycle 1 PASS (96/100), finalise accepted. PR #184 → develop (merged), issue #158 closed + board Done. ADR 0001 gained a See-also line. Backlog rows (Seq 7, sizing table) → Done; **story.14.6 (#164) now unblocked** — epic.14's last story. Updated here on the epic.14 branch (where this plan is maintained). |
| 2026-06-16 | **story.14.6 → ✅ Done (accepted).** `/develop-story` ran end-to-end as a **forced re-run** (story was already `accepted`; user override). Acceptance gate over ADR 0002 re-verified: review skipped (story past review, review.1/2 exist), develop performed **verification not authoring** (doc-only, IV1: no `src/mastra` change) — re-confirmed ADR 0002 structure, 12-row inventory vs the seed table, all evidence paths resolving under `src/mastra/pipeline/*`, OMIT-row absence, and the IV2 PORT rows (task.2/task.3); ticked the 16-item checklist; **status retained `accepted` (not downgraded)**. QA cycle 1 gate PASS (100/100), finalise's 4 parallel DoD checks all PASS → ACCEPTED. PR #185 → epic branch (merged), issue #164 closed + board Done. Artifacts: gate.1, qa.1, dod.1, traceability matrix, sprint-review-summary. **All six epic.14 stories (14.1–14.6) are now done — epic.14's story track is complete and ready to merge to `develop`.** Updated backlog rows (1, 1f), the 14.3.1 note, the phase graph, sizing table, and Totals. |
| 2026-06-17 | **epic.15 → ✅ Done.** All 5 stories merged to `develop` via their feature branches (PRs #192–#196); epic.15 branch merged via PR #197, issue #170 closed. Stories 15.1–15.4 fully accepted; 15.5 (dogfood end-to-end proof) WAIVED gate with AC2/AC4 deferred (deterministic resume harness delivered; live pipeline run deferred as a follow-up). **epic.14 also confirmed ✅ Done** — PR #186 → develop (merged), issue #163 closed; updated here alongside epic.15. Active backlog is now tasks only: task.8, task.9, task.13, task.10 (all independent, Phase 4). task.11 remains ⛔ Blocked. Updated backlog rows (1, 2, 2a–2e), prd.B row, ordering notes, "how to resume" step 3, sequencing summary, sizing table, and Totals. |
| 2026-06-17 | **task.8 → ✅ Done.** Per-role, env-overridable model config (F8-models) implemented end-to-end via the `/develop-task` pipeline (the deferred story.15.5 dogfood). Single `agentModelConfig` chain split into 3 env-overridable tiers (`code`/`review`/`analysis`) by a pure `resolveTierModel`; all 20 consumers re-pointed; `MODEL_TIER_*` overrides documented in README/`.env.example`/AGENTS.md. tsc+lint clean, 752/752 specs (incl. 12 new resolver tests), zero `agentModelConfig` hits. QA gate PASS (100/100), 1 cycle. PR #198 → develop (merged), issue #159 closed + board → Done. Updated backlog row 3 + sizing table → ✅ Done. Active backlog now: task.9, task.13, task.10 (task.11 ⛔ Blocked). | gamaroff@gmail.com |
| 2026-06-18 | **task.9 → ✅ Done.** Scorers/evals on production agents (F11) implemented end-to-end via the `/develop-task` pipeline. Heuristic scorer suite (`gate-consistency`, `review-completeness`) + reuse of `answerRelevancyScorer`, wired construction-time at `ratio` 0.2 onto `reviewAgent`/`qaStoryAgent`/`finaliseAgent` (observer-only, ADR 0001); additive `index.ts` registration. Offline eval harness (`src/mastra/evals/`: pure `dataset-loaders` over 82 gate + 127 review artifacts, `run-evals` → `npm run eval`) + aggregate report (`report.ts` → `npm run eval-report`, LibSQL scores + DuckDB observability). README documents both commands. tsc clean, 786/786 specs, biome clean; bounded live `npm run eval` proved end-to-end wiring (baseline number deferred — Gemini-503-throttled). QA gate PASS (95/100), 1 cycle. PR #199 → develop (merged), issue #160 closed + board → Done. Updated backlog row 4 + sizing table → ✅ Done. Active backlog now: task.13, task.10 (task.11 ⛔ Blocked). | gamaroff@gmail.com |
| 2026-06-15 | **epic.14 progress + 14.3.1 precursor inserted.** Verified live: stories **14.1/14.2/14.3 → ✅ Done** (issues #165/#166/#167 closed); epic.14 → 🔄 In progress. **story.14.4 → ⛔ Blocked.** Running `/develop-story` on 14.4 halted at Step 3 (develop): the generic `createDevelopPipeline` factory must live in `pipeline/` (AC2/File Locations) but the spine is built from **18 `createStep` wrappers** that all still live in `workflows/develop-story/steps/` and statically import `developStoryStateSchema` (7 also import story agents, 9 import story tools) — 14.1–14.3 moved the underlying functions/tools/gates/loops but never the wrappers, so the factory can't assemble the spine without tripping the Task 7 layering grep. Drafted **story.14.3.1 `relocate-genericize-spine-steps`** (`…/stories/story.14.3.1.relocate-genericize-spine-steps/`, Draft, High, ~13h) to relocate + decouple the wrappers first; added it to 14.4's `dependencies`; flagged D1 (state-field reads), D2 (story-agent imports), D3 (story tools) as `/review-story` decisions. 14.4's Task 3 (gate-step + `resume-run.ts` re-typing off `DevelopStoryState`) stays in 14.4 — captured the exact fix (gate helpers → `<TState extends PipelineState>`; `resume-run` → `PipelineState & ResumableSnapshot`). Full analysis in `story.14.4.implementation.1.descriptor-and-factory-initial-run.md`. Spec/harness counts corrected to **57/12** throughout. **Next actionable epic.14 item: review + develop 14.3.1.** |
