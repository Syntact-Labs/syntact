---
title: Develop-Story Mastra Workflow — Brownfield Enhancement PRD
domain: development
feature: develop-story-workflow
type: prd
status: ✅ Complete
mode: brownfield
version: 1.23
created: 2026-05-30
updated: 2026-06-18
author: gamaroff@gmail.com
stepsCompleted: [1, 2, 3, 4, 5, 6]
---

# Develop-Story Mastra Workflow — Brownfield Enhancement PRD

## Intro Project Analysis and Context

### Existing Project Overview

**Analysis Source:** IDE-based fresh analysis of the `syntact` repository (no
`document-existing-project` output present; the architecture concept docs under
`docs/architecture/concepts/` — `coding-standards.md`, `tech-stack.md`, `source-tree.md` — were
placeholders at first draft and have since been populated from the repo's actual
`package.json`/`tsconfig.json` and observed `src/mastra` patterns, so they now form the real
always-load context set FR20 points at).

**Current Project State:** `syntact` is a working Mastra application (ESM, Node ≥22.13,
`@mastra/core ^1.38.0`, `zod ^4`). The Mastra instance (`src/mastra/index.ts`) registers **one
agent** (`weatherAgent`) and **two scorers** (`weatherScorer`, `answerRelevancyScorer` — from
`weather-scorer.ts` + `answer-relevancy-scorer.ts`); **no workflows are registered** (there is no
`src/mastra/workflows/` directory yet). The composition root is already substantial: a
`MastraCompositeStore` (LibSQL `default` for memory/workflows/scores + a DuckDB `observability`
domain), a `PinoLogger`, an `Observability` stack (storage exporter + optional Mastra-Platform
exporter), and a `MastraEditor`. **One tool** lives under `src/mastra/tools/` (`weather-tool.ts`),
wired directly into the agent that consumes it rather than registered on the instance. It currently
serves as a reference scaffold demonstrating Mastra agent/tool + storage/observability patterns — no
production domain logic. (A richer agent/workflow scaffold described in earlier drafts traced to the
sibling `prd.mastra-project-setup` PRD, which has since bootstrapped this repo's runtime; the live repo
is as described here.)

The repository also carries the **agent-skills** toolchain under `.agents/skills/` (mirrored to
`.claude/skills/`), including the `develop-story` skill — an 8-step Claude Code pipeline that
automates the full story-development lifecycle. This PRD covers re-implementing that pipeline as a
**native Mastra workflow** inside `src/mastra/`.

> **`syntact` is the framework build repo, not a target.** The source `develop-story` skill
> assumes `cwd = the repo it is operating on` — it reads docs from the local `docs/` tree and runs
> git against the local checkout. That assumption is wrong for this workflow's actual purpose. The
> `developStoryWorkflow` is a **generic development-agent framework**: a long-lived Mastra service
> that is **pointed at an arbitrary remote GitHub/Bitbucket repository** (supplied as run input) and
> operates on a fresh, isolated **per-run clone** of that repo — never on `syntact` itself.
> `syntact` is only where the framework's code lives and where the Mastra runtime executes. Every
> document read, code edit, test run, branch, commit, push, and PR targets the cloned **target repo**.
> See the Run-Input Contract, the Phase -1 provisioning stage, and Epic 6.
>
> **Load-bearing assumption:** the target repo MUST itself carry a conforming `docs/` tree (PRD/epic/
> story shards, `skills-config.yaml`, architecture concept files) and a story matching
> `story.{epic}.{story}.*.md`. "Any repo" means "any repo that follows the agent-skills documentation
> convention" — code and docs live in the **same** repo (one clone; `docsRoot == codeRoot`).

### Available Documentation Analysis

- [x] Tech Stack Documentation — derived from `package.json` / `tsconfig.json` (LibSQL/DuckDB, ESM, TS strict)
- [x] Source Tree/Architecture — `src/mastra/{agents,workflows,tools,scorers}` convention observed directly
- [x] Coding Standards — `docs/architecture/concepts/{coding-standards,tech-stack,source-tree}.md` now populated from the repo's real config/source (ESM, TS-strict idioms, zod-on-every-tool/step, named exports, additive registration); these are the FR20 always-load defaults
- [ ] API Documentation — n/a (no HTTP API surface)
- [x] External API Documentation — GitHub REST/GraphQL, Jira REST + ADF, Bitbucket REST v2 (target integrations)
- [ ] UX/UI Guidelines — n/a (headless workflow)
- [x] Technical Debt Documentation — the `develop-story` skill itself is the canonical source spec being ported
- [x] Git Strategy — `git-strategy.md` (Gitflow v3.1: `feature/epic.*` + `feature/story.*` conventions, PR process, Conventional Commits, branch protection) — **NORMATIVE** for all branching/commit/PR behavior in this PRD (see CR5). The `develop-story` skill and `git-strategy.md` use the same epic-branch convention (`feature/epic.{n}.{name}`), so no reconciliation is required.
- [x] Documentation Structure & Artifact Naming — `documentation-standards.md` (epic-subdirectory + `stories/` layout, YAML frontmatter, status values) and the *"Story Artifact Naming — Complete Canonical Pattern"* section of `naming-conventions.md` (`story.{epic}.{story}.{type}.{num}.{name}.{ext}` for qa/gate/bug/risk/test-design/dod) — **NORMATIVE** for the conforming-`docs/`-tree assertion, story-ref resolution, and artifact-existence/QA-cycle verification (see CR6). Two reconciliations apply (branch naming defers to git-strategy; status vocabulary aligns to `Draft`/`Ready for Review`/`accepted`) — see CR6. These docs live in `docs/development/` alongside `git-strategy.md`.

> The architecture concept docs are now populated (coding-standards / tech-stack / source-tree),
> but they describe **repo conventions and the dependency set — not the Mastra API surface.** The
> source of truth for Mastra APIs remains the embedded documentation in the `mastra` skill; **every
> API must still be verified against the installed `@mastra/core`** before implementation (skill text
> occasionally references a newer line, and the concept docs deliberately defer to the pinned package
> rather than restate operator signatures). The core
> workflow/agent operators this PRD depends on were verified against **1.36.0** on 2026-05-30 and
> **re-verified against the installed `@mastra/core ^1.38.0`** on 2026-06-04 (Story 12.5; one drift
> folded in — `createRunAsync()`→`createRun()`) — see the Change Log and Integration Approach
> for the three clarifications.

### Enhancement Scope Definition

**Enhancement Type:** New Feature Addition (a new workflow subsystem) with Integration with New
Systems (GitHub / Jira / Bitbucket).

**Enhancement Description:** Re-implement the `develop-story` skill's 8-step pipeline as a native
Mastra workflow (`developStoryWorkflow`) that operates on an **arbitrary remote target repository**
supplied as run input, not on the local working directory. A new **Phase -1** clones the target repo
into a per-run isolated working dir (via a Mastra `Workspace` + pluggable sandbox) and every stage is
re-rooted at that clone. Deterministic shell logic (git, status greps, artifact verification) becomes
deterministic TypeScript tools parameterized by the per-run working dir; LLM sub-skill nodes
(review/develop/qa/finalise/commit) become real functional Mastra agents operating in the sandbox;
Explore subagents become agents with zod-structured output; the lock-file + 2-hook resume apparatus is
replaced by Mastra's native suspend/resume + storage snapshots, with a re-materialize-on-resume gate
that re-clones the working tree (the snapshot persists state, not the filesystem). The single per-repo
lock file is retired entirely — per-`runId` working dirs make concurrent runs (across or within repos)
isolated by construction.

**Impact Assessment:** Significant Impact — substantial new code across workflows/agents/tools and a
new external-integration layer, but **purely additive** to `src/mastra/index.ts` (no rewrite of
existing agents/workflows).

**Out of Scope (Non-Goals):**

- **Epic-branch → `develop` merge, and PR merges generally.** The pipeline opens story PRs against the
  epic branch; merging the epic branch to `develop` once all stories are accepted remains a **manual**
  operation (matches the source skill and `git-strategy.md`). The workflow never merges to `develop`.
  The workflow also does **not** auto-merge the story→epic PR — that merge is human/review-gated per the
  strategy's branch-protection rules (≥1 review, passing checks); the workflow only opens it (FR8).
- **Non-story branch lanes.** This PRD implements only the **story-branch lane** of `git-strategy.md`
  (`feature/epic.*` + `feature/story.*`). Task branches (`feature/task.{id}.{name}`, cut from `develop`)
  are the sibling `develop-task` workflow's concern; standalone feature (`feature/{name}`), `release/*`,
  and `hotfix/*` branches are out of scope here.
- **Tracker issue/epic creation.** The workflow assumes the tracker issue already exists (resolved
  from story frontmatter). Creating epic/story issues stays with the upstream create-story/review-story
  flow (see FR14).
- **Eval-harness instrumentation.** The skill's `EVAL_MODE` iteration markers are a test-harness
  concern and are not reproduced.
- **Sprint-Review summary artifact.** The source `finalise` skill also generates a
  `sprint-review-summary.md`. That ceremony artifact is out of scope here — the committed implementation
  report (NFR7) and the DoD PR comment (FR10) are the workflow's completion record. It can be added as a
  future enhancement without affecting the spine.
- **Re-running completed stories.** A story already at `Ready for Review`/`accepted` halts at resolve
  (FR2) rather than re-executing the pipeline.
- **Replacing the existing agent-skills toolchain.** The `.agents/skills/develop-story` skill is the
  source spec; this PRD adds a Mastra-native equivalent alongside it, it does not delete or modify the
  skill.
- **Repos that do not follow the agent-skills documentation convention.** A target repo without a
  conforming `docs/` tree and a matching `story.{epic}.{story}.*.md` is not in scope — Phase -1 halts
  fast when the `docs/` tree is absent. Ingesting story content from a separate docs repo, or passing
  it inline, is a future enhancement (the locked decision is single-repo, `docsRoot == codeRoot`).
- **Hardened isolation for fully untrusted repos in v1.** The sandbox is designed pluggable, but the
  shipped default is local-first (`LocalSandbox`/host), appropriate for **trusted** target repos.
  Running fully untrusted third-party repos requires swapping in a remote sandbox (E2B/Modal/Daytona/
  Blaxel); that swap is a config change, but provisioning/operating that remote infrastructure is out
  of scope here (see the security NFR and Story 6.3).
- **Tool-level `requireApproval` HITL.** Mastra's `requireApproval` tool hook (and its
  `tool-call-approval` stream chunks) is **not** used: it only fires on agent-initiated tool calls,
  whereas this design keeps every consequential side-effect in deterministic step code (Epic 9).
  Human-in-the-loop is instead step-level `suspend()`/`run.resume()` (FR24–FR26, Epic 13).
- **Before-PR and before-every-push approval gates in v1.** Only `pre-finalise` and `on-halt` ship
  (FR25/FR26). The gate registry is extensible by design, but a gate before opening the PR (stage 4) or
  before every `origin` push is a future enhancement, not a v1 deliverable.

### Goals and Background Context

**Goals**

- Deliver a **generic, repo-agnostic development-agent framework**: one long-lived Mastra service that can be pointed at **any** conforming remote GitHub/Bitbucket repository (supplied as run input) and drive its story-development lifecycle — never bound to the directory in which the framework runs.
- Replicate the full `develop-story` pipeline (all 8 steps), plus a Phase -1 provisioning stage, as an idiomatic Mastra workflow.
- Operate on an **isolated per-run clone** of the target repo, re-rooting every document read, code edit, test run, and git operation at that clone so concurrent runs across different repos stay isolated.
- Push every mechanical, shell-equivalent operation into deterministic TypeScript tools.
- Realize each LLM reasoning node as a functional Mastra agent that performs its job against the cloned target repo, with all target-repo code execution confined to a per-run sandbox.
- Replace the lock-file + 2-hook (`PreCompact`/`Stop`) resume machinery with Mastra-native suspend/resume + snapshot persistence, re-materializing the working tree from `origin` on resume.
- Authenticate per run across many repos and orgs via a `credentialsRef`-resolved secret model (no global tokens).
- Integrate GitHub, Jira, and Bitbucket via native SDK/REST behind one provider-agnostic adapter, auto-detected from the input repo.
- Enforce both loop bounds (develop ≤5 iterations, QA ≤5 cycles) so the workflow can never run unbounded.
- Run the full pipeline unattended by encoding the skill's autonomous gate-answer defaults into the agents.

**Background Context**

The `develop-story` skill is reliable but is stitched together from shell scripts, Claude Code hooks,
and a JSON lock file — infrastructure that exists only because a prompt-driven skill has no native
state or durable control flow, and which assumes it runs *inside* the one repo it operates on. That
local-cwd assumption is the core limitation this PRD removes: the goal is a framework that a single
Mastra service can aim at an arbitrary remote repo, clone it, and develop a story in it. Mastra
provides the needed primitives first-class: typed workflow state, bounded loop operators, conditional
branches, snapshot-backed suspend/resume, and a `Workspace` abstraction (filesystem resolver + sandbox)
for per-run, per-repo working directories. Porting the pipeline to Mastra collapses the accidental
complexity (lock file, hooks, `.summaries` JSONs) into framework features, replaces the single-repo
lock with per-run isolation, yields a testable/observable workflow inspectable in Mastra Studio, and
turns the deterministic-vs-reasoning split — implicit in the skill — into an explicit tool-vs-agent
boundary.

### Change Log

| Change | Date | Version | Description | Author |
| --- | --- | --- | --- | --- |
| Epic numbering globalized | 2026-06-05 | 1.24 | Renumbered every epic/story reference in the normative body (Requirements, Epic & Story Structure, Epic Details, Checklist Results) from the PRD-relative scheme (Epic 0…7) to the globally-unique numbers in `docs/development/epic-registry.md`: Epic 0→**6** (Workspace Provisioning), 1→**12** (Workflow Foundation), 2→**7** (Deterministic Tool Layer), 3→**8** (Tracker Integration), 4→**9** (Functional Agents), 5→**10** (Control Flow & Loops), 6→**11** (Resume/Durability), 7→**13** (Supervised Execution); story IDs follow their epic (e.g. Story 4.1→9.1). Reserved global **12**/**13** in the registry for the not-yet-generated Workflow Foundation and Supervised Execution epics (Next Available → 14). Epics stay in dependency/pipeline order, so global headers are non-sequential (6→12→7→8→9→10→11→13). Change Log rows above retain the relative numbers in effect when written. No requirement content changed — numbering only. | Claude (create-epic) |
| Host repo renamed `test-mastra` → `syntact` | 2026-06-05 | 1.23 | Renamed the **host/build repo** throughout this PRD and the companion diagram from `test-mastra` (the original reference repo) to **`syntact`**, the current project (`package.json` name `syntact`, "AI Development Framework"; `syntact` descends from the `test-mastra` reference and had its runtime bootstrapped by the now-complete `prd.mastra-project-setup` PRD). The rename is **name-only** — `syntact`'s live composition root (`src/mastra/index.ts`) matches the documented *Current Project State* **exactly**: 1 agent `weatherAgent`, 2 scorers `weatherScorer`/`answerRelevancyScorer`, 1 tool `weather-tool`, the composite LibSQL+DuckDB store, `PinoLogger`/`Observability`/`MastraEditor`, **0 workflows**, `@mastra/core ^1.38.0` (Node ≥22.13, TS ES2022/bundler) — so every factual claim stands. Updated the **6** host-repo references (Analysis Source, Current Project State, the "build repo, not a target" callout ×3, FR6's coverage-threshold note) and corrected the now-stale parenthetical that claimed the sibling setup PRD was "no longer present under `docs/`" (it exists and is Complete). The host-vs-target framing is unchanged: the framework runs in the single host project (`syntact`) but operates on many arbitrary **target** repos (the per-run clones). Historical review artifacts and the lineage note in `prd.mastra-project-setup` left intact. Companion diagram bumped v3.0 → v3.1. | Claude (review-prd) |
| Companion diagram refreshed (v2.0 → v3.0) | 2026-06-05 | 1.22 | Closed the long-deferred **m1** item (carried since Review #4 m5 / #5 / #6): refreshed the stale companion `prd.diagram.1.develop-story-workflow.md` (was v2.0 / 2026-05-30, predating the v1.6–v1.8 HITL work and the v1.13–v1.21 skill-alignment audits) to match this PRD via `mermaid-architect`. **Structural:** added a new **§10 supervised-execution diagram** for the opt-in approval-gates subsystem (FR24–FR28); grew the epic diagram to **8 epics** (added E7 + its E1/E5/E6 deps, "Seven"→"Eight"); added a **7th state group** (Approvals — `approvalGates`/`suspendedFor`/`pendingApproval`/`approvalLog`); expanded the Phase-1 run-input node to the full 9-field contract. **Flow corrections:** QA loop now shows **4** non-cap halts (added `truncated_count > 0`) + the precise `PASS`-empty/`WAIVED`-active exit predicate (FR9); develop loop shows the **4-outcome status audit** + three-strikes (FR6/FR7); resolve shows the `epic:`-frontmatter / unexpected-status / `cancelled` HALTs + `Planned`-like-`Draft` (FR2); resume shows the `blockingIssues[]` / branch-absent HALTs + `deltasSincePause[]` and **"three hooks" → two** (`PreCompact`/`Stop`, R3-27); finalise shows the **5 DoD dimensions** + accept matrix + Document-link re-point (FR10); architecture shows **seven** analysis agents + the gate registry. Lint clean. **No PRD requirement content changed** — diagram-only reconciliation. | Claude (mermaid-architect) |
| Review #6 fixes applied | 2026-06-04 | 1.21 | Applied the 3 Major findings from `prd.develop-story-workflow.review.6.checklist-refresh-accuracy.md` (a fresh codebase re-verification + the long-deferred `pm-checklist` re-run). **M1:** corrected Story 1.1 **IV1** — it still claimed "existing **three** workflows still load and run" (a phantom-scaffold remnant Review #4's C1/C3 missed); the live repo registers **zero** workflows (NFR5), so reworded to the `weatherAgent`/composition wording. **M2 (technical accuracy):** corrected the `@mastra/core/workspace` export claim in 4 spots (Change Log v1.5/v1.19, Story 1.5 AC + follow-up) — only `Workspace`/`LocalFilesystem`/`LocalSandbox` are exported **values**; `WorkspaceFilesystem` is **type-only** and `WorkspaceFilesystemResolver` is **not re-exported** from the subpath barrel (design unaffected — the resolver is supplied structurally as an inline function, no named import needed). **M3:** **re-ran `pm-checklist` against v1.20** (the recurring item deferred across Reviews #4 m5 / #5 m2) — verdict **holds: READY FOR ARCHITECT, ~93%, no category flips**; Epic 7 / FR24–FR28 (never assessed at v1.13) confirmed complete/testable/additive; re-stamped the stale Checklist Results banner. **Closed (info):** Review #5's "skill files uncommitted" process note — the reconciliation landed in commit `7a105f5`, working tree clean. **Deferred (Minor):** business KPIs (m2), explicit MVP-validation/timeline (m3), and a `mermaid-architect` refresh of the stale companion `prd.diagram.1` (m1 — "three hooks" → 2-hook). | Claude (review-prd) |
| Verification re-audit fixes applied | 2026-06-04 | 1.20 | Applied 3 of 4 recommendations from `prd.develop-story-workflow.review.5.verification-reaudit.md` (a fresh re-verification of codebase + source-skill claims; all 11 codebase claims re-confirmed PASS against the live repo post `answer-relevancy-scorer` merge). **Major M1 (finalise DoD dims):** FR10/Story 4.5 claimed "five dimensions fanned out as independent checks (a port of `finalise-dod-{ac,security,compliance,docs}-prompt`)" — but the source `finalise` skill fans out only **four** and carries NFR validation **over from the QA gate**. Per user ruling, NFR validation is a **deliberate 5th independent fan-out** (enhancement over source); reworded FR10 + Story 4.5 to "4 ported + 1 added = 5" and removed the 4-prompts/5-dimensions inconsistency. **Major M2 (`Planned` status):** CR6 reconciliation #2 wrongly called `Planned` "task-only / deliberate omission" — `document-status-lifecycle.md`'s canonical lifecycle and `ALLOW` list include `planned` for **all** docs (a human author may set a story to it). Per user ruling, **added `Planned` to FR2's recognized enum and route it like `Draft`** (review runs); corrected the false rationale in CR6 #2 and the Story 1.2 resolve AC/IV. **Minor m1:** relabeled FR1 stage 5 "qa-review" → "qa-story" to match the source `/qa-story` step. **Deferred (m2):** re-run `pm-checklist` against v1.20 (Checklist Results still reflects v1.13; already self-flagged). | Claude (review-prd) |
| Initial draft | 2026-05-30 | 1.0 | First PRD covering the full develop-story → Mastra port | gamaroff@gmail.com |
| Operator spike re-verified against 1.38.0 | 2026-06-04 | 1.19 | Resolved the non-doc follow-up from review #4 (M1): **re-ran the Story 1.5 Mastra operator/export verification against the installed `@mastra/core 1.38.0`** (the spike originally ran against `1.36.0`). All required workflow operators (`.then`/`.branch`/`.dountil`/`.dowhile`/`.map`/`.parallel`/`.foreach`/`.commit`/`.sleep`), `stateSchema`/`setState`/`getStepResult`, `suspend`/`run.resume`/`resumeSchema`/`bail`, agent `structuredOutput`, and `options.onError`/`onFinish` confirmed present and compatibly shaped; the `@mastra/core/workspace` subpath still exports the three load-bearing **values** `Workspace`/`LocalFilesystem`/`LocalSandbox` (`WorkspaceFilesystem` is a **type-only** export and `WorkspaceFilesystemResolver` is **not re-exported** from the subpath barrel — the per-`requestContext` resolver is supplied structurally as an inline `({ requestContext }) => new LocalFilesystem(…)` function, so no named import is required). **One API drift caught and folded in: `createRunAsync()` was renamed to `workflow.createRun()` (async, returns `Promise<Run>`) in 1.38.0** — updated the Run-Input Contract "Triggering a run" note, the Integration-Approach resume/loop notes, Story 1.5 AC/IV, the tech-stack row, the Risk Assessment (back to RESOLVED → low residual), Epic 1, the concept-docs callout, and the Architect Prompt. **Confirmed unchanged:** `structuredOutput` results are read via `await result.object`. Dependency stays at `^1.38.0`. | Claude (review-prd) |
| Codebase-accuracy review fixes applied | 2026-06-04 | 1.18 | Applied all 11 findings from `prd.develop-story-workflow.review.4.codebase-accuracy-audit.md` (a codebase-verification + traceability + staleness pass, distinct from the R1–R3 skill-alignment audits). **Critical:** C1 — rewrote *Current Project State* to the live composition root (1 agent `weatherAgent`, 0 workflows, 2 scorers, 1 tool, + composite LibSQL/DuckDB store / PinoLogger / Observability / MastraEditor) — the prior 3-agent/3-workflow/5-scorer scaffold never existed in this repo; C2 — corrected CR1 to name real registered symbols (removed phantom `weatherWorkflow`/`textProcessingWorkflow`/`dailyStandupWorkflow`/`testAgent`/`standupAgent`); C3 — corrected NFR5 to real agent/scorer counts. **Major:** M1 — reconciled the `@mastra/core` version story (`package.json` is `^1.38.0`, installed `1.38.0`; the "pinned to exactly 1.36.0" claim was false) across the tech-stack table, Epic 1, Story 1.5 IV, Risk Assessment, checklist, and the Architect Prompt, and flagged the owed re-verification of the Story 1.5 operator spike against 1.38.0; M2 — fixed the Code-Organization "mirror these files" reference (`daily-standup-workflow.ts`/`test-agent.ts` don't exist) to real exemplars. **Minor:** added `cancelled` to Story 1.2's halt set (FR2 parity); replaced "no diagram / deferred" with a reference to the existing companion `prd.diagram.1.*`; reworded Story 1.5 context to drop phantom-workflow framing; noted `document-status-lifecycle.md`'s skills-tree location; flagged the pm-checklist verdict as predating R1–R4. | Claude (review-prd) |
| Review fixes applied | 2026-05-30 | 1.1 | Applied review-prd recommendations: corrected scorer/tool description; clarified Phase-0 vs `currentStep` 1..8 numbering; added FR19 (unattended autonomous defaults), no-code-change/PR-diverged HALT (FR9), DoD-to-PR at finalise (FR10), already-complete guard (FR2), signal-work-started (FR4/FR14); trimmed issue-ensure from the tracker adapter; made the implementation report a committed, incrementally-written file (`state.reportPath`, Story 6.4) | Claude (review-prd) |
| Review fixes applied (pass 2) | 2026-05-30 | 1.2 | Captured missing develop-story features after full source-skill cross-walk: added FR20 (always-load context files) and FR6 surface-map/plan-file context; added "In Review" transition to FR14; corrected FR8/Story 6.4 report-in-PR wording to match source behavior; added Out of Scope section; added Mastra operator-verification spike (Story 1.5); traced FR2 already-complete guard (Story 1.2), FR10 DoD-to-PR and FR19 defaults (Stories 4.5/4.1) to story ACs; noted Phase-0 parallel fan-out; added per-story IV to functional-agent stories | Claude (review-prd) |
| Operator spike executed | 2026-05-30 | 1.3 | Ran the Story 1.5 verification against installed `@mastra/core 1.36.0`: all required operators (`stateSchema`/`setState`, `.branch`, `.dountil`/`.dowhile`, `.map`, `.parallel`/`.foreach`, `suspend`/`run.resume`, agent `structuredOutput`, `options.onError`/`onFinish`) confirmed present. Folded in three clarifications — loop caps enforced via state counter + exit condition (`.dountil` has no `maxIterations`), standardize on `structuredOutput` + `result.object`, runs created via `createRunAsync()` and `.branch` conditions must be mutually exclusive. Downgraded the integration risk from "unverified gating spike" to "verified — low residual" | Claude (review-prd) |
| Review fixes applied | 2026-05-30 | 1.5 | Applied review-prd recommendations (score 4.7/5): updated **Goals and Background Context** to state the generic remote multi-repo framework intent — previously the headline reframing lived only in the Enhancement Description / Requirements while Goals still read as a local port, leaving FR0/FR21/FR22/NFR8/NFR9 with no goal to trace to (the one Major finding). Also verified the load-bearing multi-repo primitives against installed `1.36.0` (`@mastra/core/workspace` exports the values `Workspace`/`LocalFilesystem`/`LocalSandbox` and accepts a `filesystem` resolver; note — re-checked in Review #6 — `WorkspaceFilesystem` is type-only and `WorkspaceFilesystemResolver` is not re-exported from the subpath, but the resolver is supplied structurally as an inline function so no named import is needed) and softened the Story 1.5 follow-up accordingly; added a tech-stack row noting the workspace/sandbox primitive ships in `@mastra/core` (no new dep for the local-first default) | Claude (review-prd) |
| Human-in-the-loop added | 2026-05-30 | 1.6 | Added optional human-in-the-loop / supervised execution: an opt-in `approvalGates` Run-Input field, FR24–FR26, NFR10, four State Model approval fields, an Integration-Approach subsection, and a new **Epic 7 — Supervised Execution & Approvals**. Autonomous (FR19) stays the default — an empty/absent `approvalGates` reproduces the unattended happy path exactly. The HITL seam is **step-level `suspend()`+`resumeSchema`/`run.resume()`** (NOT tool-level `requireApproval`, which only fires on agent-initiated tool calls — this design keeps all side-effects deterministic, not agent-mediated). Approval pauses reuse the durability suspend/resume + re-materialize machinery (FR12/FR12a/FR23), so they are safe for arbitrary duration. v1 ships two gates — `pre-finalise` and `on-halt`; before-PR / before-every-push are left to an extensible gate registry. APIs (`suspend`/`resumeSchema`/`run.resume`/`bail`/`resumeLabel`) confirmed present in installed `1.36.0`; the suspend→resume round-trip behaviour is added to the Epic 1.5 follow-up spike | Claude (review-prd) |
| Review-interview gate added | 2026-05-31 | 1.7 | Closed a HITL gap: the source pipeline's **review-stage clarifying-question interview** (review-story/review-task Question Points QP1–QP3, surfaced via `AskUserQuestion`) was silently dropped by the v1 autonomous design and FR19 mischaracterized it as a gate the source "answers automatically" — in fact the source *asks the human*. Added a third opt-in gate `review-clarifications` (FR27 + Story 7.7): the review agent emits its clarifications as structured `{question, header, options}[]`, the review stage `suspend()`s with them, and the human's answers feed the review recommendations and the develop context (FR6). Corrected FR19 to state that running unattended **suppresses** this interview by default (restorable via the gate), rather than answering it automatically. This is a richer question/answer gate than the approve/deny shape of FR25/FR26, but rides the same `suspend()`/`run.resume()` mechanism | Claude (review-prd) |
| QA-interview gate added | 2026-05-31 | 1.8 | Closed the parallel HITL gap in the **QA loop**: the source pauses transparently for three human-decision points the v1 autonomous design suppressed — qa-story Phase-1 risk-context elicitation, qa-gate's ambiguous-gate questions (severity assessment, **waiver decisions**, priority/business-vs-security conflicts), and qa-fix Step-2a fix-approach ambiguity. Added a fourth opt-in gate `qa-clarifications` (FR28 + Story 7.8) covering all three across the QA loop (FR9), including **waiver approval** — a human may turn a CONCERNS/FAIL gate into WAIVED, which by definition requires an approver name + reason (recorded per NFR10). The `qaStoryAgent`/`qaFixAgent` (Stories 4.3/4.4) gain the structured-clarifications output the gate consumes, mirroring the `reviewAgent` change. Extended FR19's divergence note to cover the QA interview too | Claude (review-prd) |
| Git-strategy alignment | 2026-05-31 | 1.9 | Aligned branching/commit/PR behavior to the new canonical `git-strategy.md` (Gitflow v3.0). Pinned epic-branch naming to the then-canonical git-strategy convention (the epic-branch prefix was later standardized to **`feature/epic.{n}.{name}`** in v1.12 — see below); made the story-branch rules explicit (branch name matches the story filename; story branches MUST NOT branch from/merge to `develop`); cited Conventional Commits + the PR template; clarified `baseBranch` = the integration/`develop` branch epics are cut from; and added **CR5** as the normative anchor referenced by FR2/FR4/FR8/FR11. Corrected FR19: the source's upfront branching Q&A (create-epic / story-branch base / PR target) is **policy-fixed** by git-strategy, not a free choice, so the deterministic epic-centric branching is required compliance — no gate/input added. Scoped: this PRD implements only the story-branch lane (task/standalone/release/hotfix branches out of scope); the story→epic PR is review-gated, not auto-merged | Claude (review-prd) |
| Concept docs populated | 2026-05-31 | 1.11 | Filled the three architecture concept docs (`docs/architecture/concepts/{coding-standards,tech-stack,source-tree}.md`) that were placeholders at first draft — authored from the repo's actual `package.json`/`tsconfig.json` and observed `src/mastra` patterns (ESM, TS-strict/ES2022/bundler, pinned `@mastra/core 1.36.0`, zod-on-every-tool/step, named exports, kebab-case file naming, additive registration). These are the real FR20 always-load defaults now. Updated the four PRD references that called them placeholders (Analysis Source, Available-Documentation checklist, the concept-docs callout, and the Risk-Assessment tech-debt note) while **preserving** the standing caution: the concept docs describe repo conventions + the dependency set, not the Mastra API surface — every API is still verified against the pinned `1.36.0`, not memory or skill text | Claude (review-prd) |
| Epic-branch naming standardized | 2026-06-04 | 1.12 | Standardized the epic-branch prefix to **`feature/epic.{n}.{name}`** across the PRD, removing the v1.9 `epic/epic.*` divergence. `git-strategy.md` (bumped to **v3.1**), `naming-conventions.md`, and `documentation-standards.md` were updated to the same convention, so the source `develop-story` skill, git-strategy, and this PRD now agree — CR5 is a faithful port with no branch-naming reconciliation. Branch **semantics are unchanged** (epic from `develop`, merges to `develop`; stories cut from / PR to the epic branch). Updated CR5, CR6 reconciliation #1, FR2, the Available-Documentation Git-Strategy bullet, the State Model `epicBranch` note, and the Epic-2 branch-tool ACs accordingly | Claude (review-prd) |
| Skill-alignment audit applied | 2026-06-04 | 1.13 | Applied all 17 gap findings (G1–G17) and both decision rulings (D1/D2) from `prd.develop-story-workflow.review.1.skill-alignment-audit.md`, after re-verifying every specific against the current skill source. **Critical:** G1 — replaced the stale "3-hook" / `PostToolUse` references with the actual 2-hook (`PreCompact`/`Stop`) apparatus and noted no Mastra equivalent; G2 — FR5/Story 4.1 now state the review stage **edits the story doc** (applies critical+important fixes) and promotes `Draft → Ready for Development`; G3 — added the 4th QA-loop halt (`truncated_count > 0` → unconditional "issues exceed one-pass capacity") to FR9/Story 5.4; G4 — specified the implementation-report required sections (Integration Approach + NFR7); G5 — added the per-stage Resume Artifact Contract table (Integration Approach + FR13). **Important/Minor:** G6 full status lifecycle (`Draft→Ready for Development→In Progress→Ready for Review→Accepted`, CR6 #2); G7 review skip-matrix (status × report-exists, FR5); G8 develop three-strikes (FR7/Story 5.3); G9 finalise Document-link re-point (FR10/FR14/Story 4.5); G10 PR-body summariser as a 7th analysis agent (FR8/Story 4.7); G11 full autonomous-defaults set inc. qa-planning silent-skip + 1s/2s/4s retry (FR19/NFR2); G12 exact lite thresholds (FR3/Story 1.3); G13 traceability AC-count precondition (FR17/Story 5.5); G14 dual status-field sync note (State Model); G15 default Priority `P2 (Medium)` (FR4/FR14); G16 optional non-blocking suspend tracker comment (FR12); G17 scoped the Sprint-Review summary **out** (Out of Scope). **Decisions:** D1 — **confirmed the autonomous default** for qa-fix ambiguity (picks + records an approach; halt only via `qa-clarifications`), recorded as a deliberate divergence in FR28; D2 — **preserve the halt snapshot** so a default HALT stays resumable-from-halt-step (reconciled FR23/FR26/Stories 0.6/6.3, matching the skill's `last-halt.json`) | Claude (review-prd) |
| pm-checklist validation + cleanup | 2026-06-04 | 1.14 | Ran `pm-checklist` (comprehensive mode) over the v1.13 content and the four brownfield requirement-quality checks; populated the previously-placeholder **Checklist Results** section with the executive summary, 9-category analysis, brownfield checks, prioritized issues, and a **READY FOR ARCHITECT** decision (no blockers; HIGH = add business success metrics/KPIs, MEDIUM = explicit MVP-validation/timeline). Also fixed a stale v1.12 typo in Story 2.1's IV (the "legacy" epic-branch prefix should read `epic/epic.*`, not `feature/epic.*`) | Claude (pm-checklist) |
| Skill reconciliation (audit #2 → skill fixes landed) | 2026-06-04 | 1.16 | The source skills were reconciled to the audit #2 rulings; the PRD is updated to match the now-fixed behaviour. **SF-1 (R2-1/R2-D3):** `review-story` gained a dedicated **validate-and-apply** sub-mode (`MODE=validate` + `APPLY=true`) — standalone `--validate` stays strictly read-only (`.validate.{date}.md`), the orchestrated invocation applies critical+important fixes, promotes `Draft → Ready for Development` on a GO (≥8/0-crit), and writes the **canonical `story.{epic}.{story}.review.{n}.{name}.md`** report (so the Step-2 `…review.*.md` lookup finds it — the prior mislog is gone). PRD corrected: FR5, the Resume Artifact Contract stage-2 row, CR6's artifact list, and Story 6.3 now name `.review.{n}.{name}.md` as the orchestrated output (was provisionally `.validate.{date}.md` in v1.15) and record R2-D3 as **reconciled in the skill**, not merely ruled. **SF-2:** the QA-loop outcome branch now exits on a `WAIVED` gate (`waiver.active` + reason/approver) alongside `PASS` (already in PRD FR9/FR10 — no change needed). **SF-3:** the Step-7 reference now documents finalise's tracker Document-link re-point (already in PRD FR10/FR14 — no change needed). | Claude (review-prd) |
| Skill-alignment audit #3 applied | 2026-06-04 | 1.17 | Applied all 28 findings from `prd.develop-story-workflow.review.3.skill-alignment-audit.md` after re-verifying each against current skill source. **Critical:** R3-1 develop-loop status switch now exits on `Ready for Review`/`accepted` and HALTs on any other status (FR6/Story 5.3); R3-2 resolve "any unrecognized status → HALT" catch-all (FR2/CR6 #2/Story 1.2); R3-3 **drift fix** — P2 priority default is GitHub-Projects-only, Jira MUST NOT auto-set priority (FR4/FR14/Story 3.2); R3-4 tracker write-then-verify (post-condition poller read-back + retry-once on close/transition/board-move) (FR4/FR10/FR14/Resume-Contract stage-7/Story 3.2/4.5); R3-5 qa-fix per-cycle commits exclude the impl report, commit stage is sole committer (FR9/FR11/Story 5.4). **Important:** R3-6 start-signal post-condition verify (FR4); R3-7 **drift fix** — absent/failed board + failed close emit an operator warning comment (not silent degrade) + case-insensitive "Done" (FR14/Integration-Approach/Story 3.2/4.5); R3-8 null/indeterminate post-fix PR state re-polls once then proceeds as OPEN (FR9/Story 5.4); R3-9 missing `epic:` frontmatter HALT (FR2/Story 1.2); R3-10 **drift fix** — Jira re-point IS the transition (sync-driven), MCP transition is fallback (FR10/FR14/Story 4.5); R3-11 acceptance writes `completed_date`/`updated`/`pr_number` (FR10/State-Model/Story 4.5); R3-12 loop-audit caller-failure contract (initial→inline fallback, per-iteration→HALT) (FR6/Story 4.7); R3-13 stall = checkbox-count OR new-commit (FR6/State-Model/Story 5.3); R3-14 branch-missing-on-origin → blockingIssues HALT (FR12a); R3-15 `deltasSincePause[]` external-edit detection (FR13/Story 6.3); R3-16 earlier-stage proof gap → blocking HALT (FR13/Story 6.3). **Minor:** R3-17 per-stage "Step N/8" comments suppressed on HALT (FR14); R3-18 test-triage schema (counts + per-failure file/line) (Story 4.7); R3-19 WAIVED exit predicate `gate==WAIVED && waiver.active` co-located (FR9/Story 5.4); R3-20 deprecated-synonym normalization on read (FR2/CR6 #2); R3-21 `cancelled` is read-only, never written (CR6 #2/State-Model); R3-22 plan-freshness still-stale → proceed-with-latest + warn (FR6/Story 2.4); R3-23 commit-stage terminal-report assertions (Finished set, no ⏳ rows) (Story 6.4); R3-24 stored `hasSuccessCriteriaTable` signal (FR3/Story 1.3); R3-25 per-iteration remaining-work banner (FR6/Story 5.3); R3-26 completed-stage agent outputs restored from snapshot, not re-dispatched (FR13/Story 6.3); R3-27 `Stop` hook's never-yield guarantee structurally inherited from `.then()`/`.dountil` (Integration Approach); R3-28 per-iteration test-output scratch cleanup (FR11/Story 6.4). | Claude (review-prd) |
| Skill-alignment audit #2 applied | 2026-06-04 | 1.15 | Applied the 15 findings + 1 decision from `prd.develop-story-workflow.review.2.skill-alignment-audit.md` after re-verifying each against current skill source. **Critical:** R2-1 — corrected the review stage's orchestrated behaviour (validate/GO-NO-GO mode producing `…validate.{date}.md`, not the interactive `.review.{n}.md`) and re-keyed the Resume Artifact Contract stage-2 proof to the **`Ready for Development` status promotion** (FR5/FR13/Story 6.3); R2-2 — specified the load-bearing **QA gate-file schema** (`.gate.{num}.yml`) and tied `qaStoryAgent` to it (Integration Approach + Stories 4.3/4.4); R2-3 — enumerated finalise's **five DoD dimensions** + accept-decision matrix (FR10/Story 4.5). **Important:** R2-4 status lifecycle now includes `Cancelled` (terminal; FR2 halt) and the `Ready for Review → In Progress` QA back-edge (FR9/CR6 #2/State-Model note); R2-5 finalise PR comment is a marker-keyed **idempotent upsert** (FR10/FR14/Story 4.5); R2-6 finalise accepts only on QA gate `PASS`/`WAIVED`, `FAIL` halts (FR10); R2-7 precise QA-loop exit = `PASS` **with empty `top_issues`** (FR9/Story 5.4); R2-8 develop agent's restricted story-doc write surface (FR6/Story 4.2); R2-9 Jira `transitionStatus` ordered-candidate/no-fallback contract (FR14/Story 3.3). **Minor:** R2-10 review promotion bar ≥8/10/0-critical (FR5); R2-11 test-triage ≤10/`truncated_count` cap (Story 4.7); R2-12 resume-detector `blockingIssues → HALT` (FR13/Stories 4.7/6.3); R2-13 coverage thresholds scoped as target-repo policy, not framework constants (FR6); R2-14 corrected the Phase-0 "analysis agents" mislabel (resolution + lite-mode are deterministic tools); R2-15 added review/validate artifacts to the CR6 pattern list. **Decision R2-D3:** ruled **validate-and-apply** the canonical orchestrated-review behaviour (the corrected+promoted story is the stage output); flagged the source skill's read-only-vs-apply self-contradiction for skill-side reconciliation | Claude (review-prd) |
| Docs-tree & artifact-naming alignment | 2026-05-31 | 1.10 | Added two normative companion docs (alongside `git-strategy.md`) in `docs/development/`: `documentation-standards.md` (conforming `docs/` tree — epic-subdir + `stories/` layout, frontmatter) and the *Story Artifact Naming — Complete Canonical Pattern* of `naming-conventions.md` (`story.{epic}.{story}.{type}.{num}.{name}.{ext}`). Added **CR6** as the normative anchor for the conforming-`docs/`-tree assertion (FR0/Story 0.2), story-ref resolution (FR2), and artifact-existence / QA-cycle / resume re-verification (Stories 2.3/2.4, FR13/6.3), and threaded `(CR6)` references through FR0/FR2/Stories 2.3/2.4 and the Available-Documentation analysis. Captured **two reconciliations** so the imported docs don't introduce contradictions: (1) branch naming defers to git-strategy/CR5 — `naming-conventions.md`'s pre-v3.0 `feature/*` branch section is **not** used (epic branches stay `feature/epic.{n}.{name}`), the doc is cited only for document/artifact file naming; (2) the gate-driving status vocabulary stays the source skill's `Draft`/`Ready for Review`/`accepted` (FR2/FR5/FR10), not `documentation-standards.md`'s `not-started`/`in-progress`/… enum (treated as illustrative). Noted the `story.{e}.{s}.implementation.{N}.md` report type as a new artifact following the same pattern (gap in the source table, not a conflict) | Claude (review-prd) |
| Remote-repo reframing | 2026-05-30 | 1.4 | Corrected a foundational scope error: the prior drafts assumed `cwd = the target repo` (inherited from the source skill), which made the workflow only able to develop a story **in the repo where Mastra itself runs**. The intended design is a **generic development-agent framework** that is pointed at **any** remote GitHub/Bitbucket repo. Added: a Run-Input Contract (`repoUrl`/`baseBranch`/`storyRef`/`credentialsRef`/`jiraBaseUrl`); a new pre-resolve **Phase -1** that clones the target repo into a per-`runId` isolated working dir via a Mastra `Workspace` + pluggable sandbox; State Model repo/workspace fields; a re-root requirement (every cwd-dependent op resolves against `state.workingDir`); a per-run `credentialsRef`→secret-manager credentials model (GitHub App tokens, replacing global-env-only NFR8); a security NFR (no untrusted repo code in the host process); re-materialize-on-resume (re-clone + checkout the already-pushed branch); retirement of the lock file in favour of per-run isolation; FR15/CR4 rekeyed off the input `repoUrl` instead of the local `git remote`; and a new **Epic 0 — Workspace Provisioning & Multi-Repo Isolation** as the new spine prerequisite. Decisions locked by the user: pluggable local-first sandbox, GitHub-App-tokens-from-secret-manager, single repo carries both code and `docs/` | Claude (review-prd) |

---

## Requirements

### Functional Requirements

- **FR0 (Phase -1 — workspace provisioning):** Before Phase-0 resolve, the workflow MUST provision an isolated per-run working copy of the **target repository named in the run input**: parse `repoUrl` into host/owner/name, resolve git credentials from `credentialsRef`, clone the repo at `baseBranch` into a working directory keyed by `runId`, bind a sandbox to that directory, and thread the working-dir path through both workflow state (`state.workingDir`) and `requestContext`. The stage MUST assert that the cloned repo carries a conforming `docs/` tree — conforming as defined by `documentation-standards.md` / `naming-conventions.md` (CR6) — and HALT fast if absent — before any branch or tracker side-effect. All subsequent stages operate on this clone, never on the directory in which the Mastra process runs.
- **FR1:** The workflow MUST execute Phase -1 (provision) and a Phase-0 resolve/prepare stage, then the eight numbered pipeline stages in order — (1) create-branch, (2) review-story, (3) develop, (4) create-pr, (5) qa-story, (6) qa-fix, (7) finalise, (8) commit — with state carried between stages via the workflow `stateSchema`. Stages 5–6 together form the bounded QA loop (FR9); `state.currentStep` (1..8) numbers these stages, with provision as Phase -1 and resolve/prepare as the pre-step Phase 0.
- **FR2:** A Phase-0 resolve stage MUST accept a story reference (absolute path, directory, bare filename, GitHub issue number/URL, or Jira key), resolve it to an absolute story file (per the `documentation-standards.md` epic/`stories/` layout and the `story.{epic}.{story}.{name}.md` / `epic.{n}.{name}.md` naming of CR6), and derive the epic number, story number, and epic branch name — the epic branch name being **`feature/epic.{n}.{name}`** per `git-strategy.md` (CR5). If the resolved story is at a **terminal or already-complete status — `Ready for Review`, `accepted`, or `cancelled`** (the latter a terminal state per `document-status-lifecycle.md`; see CR6 reconciliation #2) — the stage MUST halt before any branch/tracker side-effects rather than re-running the pipeline. The resolve stage also enforces two structural preconditions and one read normalization: (a) the resolved story MUST carry an `epic:` frontmatter field referencing its parent epic — if absent, HALT before any side-effect (distinct from, and prior to, the epic-file-not-found HALT); and (b) **any status not in the recognized lifecycle enum** (`Draft`/`Planned`/`Ready for Development`/`In Progress`/`Ready for Review`/`Accepted`/`Cancelled`) MUST HALT as an "unexpected status" rather than silently proceeding. A story at **`Planned`** is a valid pre-development status (the source lifecycle allows it for all docs, set by a human author or `create-task`) and MUST be routed exactly like `Draft` — the review stage runs (FR5); it is **not** an "unexpected status" and **not** a terminal halt. When reading the status field, the stage MUST first **normalize documented deprecated synonyms** (`Ready for QA → Ready for Review`; `Completed`/`Ready for Done → Accepted`; `ready-for-dev → ready-for-development`) to their canonical values before gating (per `document-status-lifecycle.md`). (R3-2/R3-9/R3-20)
- **FR3:** The resolve stage MUST detect pipeline mode (lite vs standard) from the story's risk level, task count, and module breadth, and record the result in workflow state. **Lite mode requires all three** conditions: `risk_level` is `low` or absent, **AND** the story defines fewer than 3 Tasks, **AND** the story touches a single module (single app or lib). If any condition fails, the mode is `standard` (the default). The detection tool also emits a stored `hasSuccessCriteriaTable` signal (an Acceptance Criteria section with ≥1 numbered item) that the traceability-mapper precondition (FR17) consumes, so the mapper gate reads a state field rather than re-deriving it (R3-24).
- **FR4:** The create-branch stage MUST ensure the parent epic branch **`feature/epic.{n}.{name}`** exists (create from `baseBranch` — the integration/`develop` branch — if absent, idempotently) and create the story branch **`feature/story.{epic}.{story}.{name}`** (the name matching the story's filename) **from the epic branch**, per `git-strategy.md` (CR5). Story branches MUST NOT be based on, or merge into, `develop` directly (git-strategy §2B). Immediately after the branch and initial state are committed, the stage MUST signal work-started through the tracker adapter — post a start comment, move the tracker/board status to "In Progress", and set a default Priority of **P2 (Medium)** — on the **GitHub Projects board only**, when the field exists and is unset (the Jira adapter MUST NOT auto-set priority; Jira priority schemes are project-specific and auto-setting risks overwriting team conventions — R3-3) — sequenced after branch creation so an early halt never leaves stale "In Progress" tracker state. The "In Progress" transition MUST be **post-condition verified**: after the move, re-read the issue/board status via the tracker poller and, on a failed verification, retry the transition once before logging a non-blocking warning and continuing (FR16). (R3-6)
- **FR5:** The review-story stage MUST decide skip-vs-run from a **matrix of story status × review-report-existence**, not status alone: a `Draft` story runs the review agent; a story already promoted (`Ready for Development` / `In Progress`) **with** a co-located review report skips it; a story promoted **without** a review report still runs it (a status set without a completed review). When it runs, the review agent runs in **validate-and-apply mode** — the autonomous-pipeline variant of `review-story --validate` (`MODE=validate` + `APPLY=true`), scoring readiness and never pausing for the interactive QP1–QP3 interview (that interview is restored only by the opt-in `review-clarifications` gate, FR27). In that mode the agent MUST NOT merely produce a validation report — it MUST **apply the critical and important corrections to the story document itself** and then **promote the story `Draft → Ready for Development`** (the explicit post-review promotion target the develop stage's skip/readiness gates key off), so develop runs against a corrected, promoted document. Promotion is gated on the review's own bar — a readiness score **≥ 8/10 with 0 critical issues** (a GO); an outcome of `NEEDS REVISION` / `REQUIRES REWORK` (a NO-GO, or any outcome that leaves the story un-promoted) MUST halt the workflow. **Ruling (R2-D3): "validate-and-apply" is the canonical orchestrated-review behaviour** — i.e. the corrected-and-promoted story *is* the stage output. (The source skill was internally inconsistent here — its generic validate mode is read-only while its pipeline notes auto-applied fixes; it has since been **reconciled (2026-06-04)** by adding the dedicated `APPLY=true` validate-and-apply sub-mode: standalone `--validate` stays strictly read-only, the orchestrated invocation applies fixes + promotes.) The report artifact produced on the orchestrated path is the **canonical `story.{epic}.{story}.review.{n}.{name}.md`** (the same name interactive mode uses, so the resume/skip lookups find it); standalone read-only validate writes `…validate.{date}.md` instead (see CR6 and the Resume Artifact Contract — the most robust proof-of-completion is still the **status promotion**, with the `.review.{n}` report a co-occurring confirming signal). The gate-driving status vocabulary the resolve/skip/finalise stages read is the full source lifecycle — `Draft → Ready for Development → In Progress → Ready for Review → Accepted`, with `Cancelled` a terminal state and `Ready for Review → In Progress` a backward edge on QA failure (plus the un-promoted review outcomes above); see CR6 reconciliation #2.
- **FR6:** The develop stage MUST run as a bounded loop that re-invokes the develop agent until the story reaches a "ready for review" state, enforcing a hard maximum of five iterations and halting if no forward progress is made between iterations (stall detection). On the first iteration the develop agent MUST be invoked with the pre-develop codebase surface map (from the surface-map analysis agent, capped at ~20 files), any discovered plan file (`story.{epic}.{story}.plan.*.md`), and the always-load context set (FR20) as context; on resume, a stale plan (plan older than the story file) MUST trigger a single surface-map re-run. The develop agent's writes to the **story document** MUST be confined to a restricted surface — the Tasks/Subtasks checkboxes, the Dev Agent Record, and the Status field only; it MUST NOT modify the Acceptance Criteria, Dev Notes, or Testing sections (those are read-only to develop, edited only by the review stage, FR5). Any **test-coverage gate** the develop/QA stages enforce is **target-repo policy read from the cloned repo's own config** (e.g. its test/CI settings), not a framework constant — the source skill's `80%`/`95%` thresholds are `syntact`-specific and MUST NOT be hard-coded into the generic framework. The loop's per-iteration audit branches on the verbatim story status with four outcomes: `Ready for Review` **or `accepted`** → exit the loop as success (`accepted` logged as an unexpected-but-terminal exit; finalise re-runs regardless); `In Progress` → apply stall/cap; **any other status → HALT and log the actual status** (R3-1). **Forward progress** (the stall test) is satisfied when **either** the completed-checkbox count increased **or** `lastCommitHash` changed between iterations; a stall is neither advancing (R3-13). The progress audit is a loop-audit agent whose caller retries once on a parse failure: the **initial** audit then falls back to deterministic inline checkbox/commit counting, but a **per-iteration** audit parse failure **HALTs** (it MUST NOT silently fall back — it drives stall detection) (R3-12). If, after the single stale-plan surface-map re-run, the plan is **still** stale, the stage proceeds with the latest plan and logs a warning (no loop, no HALT) (R3-22). Each `In Progress` iteration appends a remaining-work entry (tasks completed / total) to the implementation report before re-invoking (R3-25).
- **FR7:** On a failing test run during develop, a triage agent MUST classify failures (real/flaky/unrelated) with structured output, and the loop MUST act on that classification rather than raw logs. Within a single develop iteration, repeated test failures on the same fix MUST follow a bounded **three-strikes** escalation operating on the triage summary (not raw logs): 1st failure → analyse the triage summary and fix; 2nd → re-examine the approach using the triage `next_file` hint / consider an alternative; 3rd → HALT and document the blocker (per-attempt triage summaries, strategies already tried, remaining suspected root causes) for human guidance. This in-iteration cap is orthogonal to the ≤5 develop-iteration cap of FR6/NFR1 — both bound the loop.
- **FR8:** The create-pr stage MUST open a pull request targeting the epic branch (`feature/epic.{n}.{name}`) and record the PR identifier in workflow state. The PR **title** MUST follow Conventional-Commit format and the **description** MUST follow the `git-strategy.md` PR template (CR5), rendered from the branch diff by a dedicated **PR-body summariser** agent (a port of the source skill's `pr-body-summariser-prompt`, with `Closes #N`) so the diff is summarised out-of-band rather than read into the orchestration context. The workflow MUST only **open** the story→epic PR; it MUST NOT auto-merge it — the story→epic merge is human/review-gated per the strategy's branch-protection rules (≥1 review, passing checks). The create-pr commit MUST exclude the (still-partial) implementation report — the report is mid-pipeline at this point and the commit stage (FR11) is its sole committer. (The finalised report is committed to the story branch by the commit stage and therefore appears in the PR; "excluded" here means excluded from the create-pr step's commit, not kept out of the PR permanently.)
- **FR9:** The QA stage MUST run as a bounded loop: invoke the QA-review agent to produce a gate result, exit **only on a `PASS` gate whose `top_issues` list is empty** (a `WAIVED` gate also exits — see FR10/FR28 — but `WAIVED` arises only via the `qa-clarifications` waiver path; a `PASS` that still carries `top_issues`, or a `CONCERNS`/`FAIL` gate, does NOT exit), otherwise invoke the QA-fix agent (which transitions the story `Ready for Review → In Progress` for the re-work, per the lifecycle backward edge of CR6 reconciliation #2), commit/push the fix, and repeat — to a hard maximum of five cycles, halting with an escalation artifact if the limit is reached without a pass. The loop has **four** non-cap halt conditions: (1) a QA-fix iteration that produces no code change (empty diff after the fix) MUST halt with an "unfixable issues" signal rather than re-cycling; (2) a QA-fix that diverges the PR (PR merged/closed mid-loop) MUST halt; (3) when the QA-findings ingest reports more findings than fit in a single pass (`truncated_count > 0` against the ingester cap), the loop MUST halt unconditionally with an "issues exceed one-pass capacity" escalation — directing the operator to review the full gate/report manually and re-invoke — rather than silently acting on a partial finding set (this halt fires even under fully autonomous operation); and (4) the five-cycle cap. (Ambiguous findings do **not** halt by default — qa-fix picks and records an approach autonomously per FR19/FR28-default; see the FR28 divergence ruling.) Two precision rules bind the loop: (i) the exit predicate is `gate == PASS` **with an empty `top_issues`**, or `gate == WAIVED` **with `waiver.active == true`** and a documented reason+approver (per the gate-file schema) — the enum value alone never exits (R3-19); and (ii) each QA-fix cycle's `fix(...)` commit MUST **unstage and exclude the in-progress implementation report** — the commit stage (FR11) remains its sole committer (R3-5). The post-fix PR-state check treats a **null/indeterminate** poller state as non-fatal: re-poll once and, if still indeterminate, log a non-blocking warning and proceed treating the PR as OPEN — only a confirmed `MERGED`/`CLOSED` is the PR-diverged halt (R3-8).
- **FR10:** The finalise stage MUST invoke the finalise agent to verify Definition-of-Done criteria across **five dimensions** — AC-traceability, security review, compliance review, docs/changelog, and NFR validation (security/performance/reliability/maintainability) — each producing a structured `overall ∈ {PASS, FAIL, PARTIAL, NEEDS_MANUAL_REVIEW}` result, fanned out as independent checks. **Four of the five are faithful ports of the source `finalise-dod-{ac,security,compliance,docs}-prompt` agents** (AC-traceability, security, compliance, docs/changelog); the **fifth, NFR validation, is a deliberate enhancement over the source** — the source `finalise` skill records NFR status by **carrying it over from the QA gate** rather than fanning out a dedicated check, whereas this workflow promotes it to its **own independent fan-out agent** (consuming the QA gate's `nfr_validation` as input but re-asserting it as a first-class DoD dimension). So the dimension count is **4 ported + 1 added = 5**, not a 1:1 port of four prompts. Acceptance is a decision matrix over those dimensions **AND** the latest QA gate: the story is promoted to `accepted` **only when every DoD dimension passes AND the latest QA gate is `PASS` or `WAIVED`** (a documented `waiver`); a `FAIL` QA gate, or any DoD gap/`NEEDS_MANUAL_REVIEW`, MUST halt the workflow with the gaps listed (status left non-accepted). On acceptance the stage MUST post the full Definition-of-Done body as a PR comment (in both lite and standard modes) — as an **idempotent upsert keyed by a stable marker** (e.g. `<!-- finalise-canonical-summary -->`): if a marked comment already exists (a re-finalise), it is **edited in place**, never duplicated — and — **before** closing/transitioning the tracker issue — **re-point the tracker issue's Document link to the durable branch** (`baseBranch`/`develop` or the repo default), because the feature branch the link currently targets is deleted after merge and a closed issue would otherwise link to a dead branch. Both the DoD comment and the link re-point precede the close/transition. On acceptance the stage also writes `completed_date` and refreshes `updated` in the story frontmatter and ensures `pr_number` is present (alongside the dual `status:`/`Status:` sync) (R3-11). The close/transition MUST be **post-condition verified** — re-read the issue via the tracker poller to confirm it reached `CLOSED` (GitHub) / `Done`|`Closed`|`Resolved` (Jira) and that the board column is `Done`; on a failed verification, retry once then post a non-blocking operator-facing warning comment (R3-4). **Jira note:** the Document-link re-point is performed by re-running the tracker sync with the durable branch pinned, which **also drives the `accepted → Done` transition idempotently** — so for Jira the re-point *is* the transition, with the candidate-list MCP transition (FR14) only a fallback when the sync is unavailable; the strict "re-point before transition" ordering above describes the GitHub path (R3-10).
- **FR11:** The commit stage MUST commit and push remaining changes (including the implementation-report-equivalent artifact) and clear transient workflow state on clean completion. It is the **sole committer of the implementation report** — every prior stage (create-pr, FR8; each QA-fix cycle, FR9/R3-5) excludes the still-partial report from its commits. Clearing transient state includes any per-iteration test-output scratch the develop loop produced (R3-28; moot under Mastra step-scoped state but asserted on clean completion). All commit messages MUST follow the Conventional Commits format defined in `git-strategy.md` (`<type>(<scope>): <description>`, with the strategy's allowed type set) (CR5).
- **FR12:** The workflow MUST be suspendable mid-run and resumable from its persisted snapshot, continuing from the correct stage with state intact, using Mastra's native suspend/resume. Because the LibSQL snapshot persists workflow state but NOT the filesystem, resume MUST NOT assume the per-run working dir still exists. On `suspend()` the workflow MAY post an **optional, non-blocking** "pipeline suspended/paused" comment to the tracker (PR/issue) via the adapter — best-effort per FR16, never gating the suspend (replacing the source `PreCompact` hook's pause comment, which has no Mastra equivalent).
- **FR12a (re-materialize on resume):** Before the resume-detector runs, a deterministic re-materialize gate MUST verify that `state.workingDir` exists, contains the clone, and has the in-progress story branch checked out; if not (the normal cold-resume case) it MUST re-run Phase -1 — re-clone the target repo using `credentialsRef`, then `git fetch` and `git checkout state.storyBranch` — and re-attach or re-provision the sandbox. This is safe because every stage pushes its commits to `origin` at each stage boundary (an explicit pipeline invariant); only uncommitted work can be lost. If `git checkout state.storyBranch` fails after the re-clone because the branch is **absent on `origin`** (e.g. deleted after a premature merge), the gate MUST emit a `blockingIssues[]` entry and HALT for manual recovery rather than proceeding (R3-14).
- **FR13:** On resume, a resume-detector agent MUST recommend the stage to continue from **and emit a `blockingIssues[]` list; a non-empty list MUST HALT the resume for manual resolution** (a port of the source `pipeline-resume-detector` contract) rather than silently continuing. When clear to proceed, a deterministic gate MUST re-verify the artifacts of stages marked complete before skipping them — re-verifying against the freshly re-materialized clone (FR12a), so an `origin`-recovered state cannot let a half-finished local edit masquerade as a completed stage. The per-stage proof-of-completion artifact each ✅ stage is checked against is the **Resume Artifact Contract** table (see *Integration Approach → Resume Artifact Contract*); the QA-cycle count is reconstructed from the `{num}` in the `.qa.{num}`/`.gate.{num}` artifact names (CR6), not stored. The resume-detector MUST additionally emit a `deltasSincePause[]` list — artifacts modified since their owning stage completed (detectable via snapshot timestamps or commit hashes now that `.summaries` is gone) — surfaced to the operator/audit report before any completed stage is skipped (R3-15). A failed proof-of-completion for a stage **earlier** than the recommended resume stage MUST be treated as a `blockingIssues[]` HALT (it signals a skipped/corrupted stage), not a silent idempotent re-run (R3-16). Completed-stage analysis-agent outputs are restored from the persisted snapshot (`getStepResult`) on resume and MUST NOT be re-dispatched — the snapshot is the replacement for the source skill's `.summaries` replay (R3-26).
- **FR14:** A provider-agnostic tracker adapter MUST mirror pipeline progress to the detected tracker — posting comments, transitioning issue/board status (including the "In Progress" start signal of FR4, an "In Review" / "Code Review" transition when the PR is opened at create-pr, and the "Done" close at finalise), setting a default Priority of **P2 (Medium)** on the **GitHub Projects board only** when the field exists and is unset (Jira MUST NOT auto-set priority — R3-3), re-pointing the issue's Document link to the durable branch at finalise (FR10), opening PRs, posting PR comments (the DoD/finalise comment as a **marker-keyed idempotent upsert**, FR10), and closing issues — for GitHub, Jira, and Bitbucket. The `transitionStatus` operation MUST take an **ordered list of candidate target statuses** and select the first that the issue's available transitions expose (PR-open candidates `["In Review", "Code Review", "Ready for Review"]`; finalise candidates `["Done", "Closed", "Resolved"]`); if **none** match it MUST **log-and-skip, leaving the issue's state unchanged** — it MUST NOT fall back to any non-matching transition (a faithful port of `jira-transition-protocol.md`'s binding MUST-NOT clauses). The adapter assumes the tracker issue already exists (resolved from story frontmatter); it does NOT create epic/story issues — issue creation remains the responsibility of the upstream create-story/review-story flow. The board "Done" option MUST be matched **case-insensitively** (R3-7). A board that is **absent or whose mutation fails**, and a **failed issue close**, MUST emit a non-blocking operator-facing PR/issue **warning comment** (never a silent skip — R3-7). Consequential transitions (start "In Progress", finalise close/Done, board moves) MUST be **post-condition verified** via the tracker poller and retried once on a failed verification before the warning (R3-4/R3-6). Each pipeline stage also posts a structured "Step N/8" progress comment to the tracker, **suppressed on a blocking-HALT path** (R3-17).
- **FR15:** The tracker provider MUST be auto-detected from the **run input**: Jira when a per-run `jiraBaseUrl` is supplied, otherwise GitHub or Bitbucket from the input `repoUrl` host (not from the local `git remote`). An explicit `trackerOverride` input takes precedence when present.
- **FR16:** Every tracker side-effect MUST be non-blocking — a failed tracker call is logged and the pipeline continues; it MUST never abort a stage.
- **FR17:** The QA traceability-mapper stage MUST run only when **all** of: pipeline mode is `standard` (not lite), the story has an Acceptance Criteria section, and that section defines **more than 2** ACs. In lite mode the mapper MUST be skipped and the QA-review agent directed to use direct tools only; in standard mode it MUST also be skipped when the AC precondition is not met (no AC section, or ≤2 ACs). finalise/commit MUST still run in full regardless.
- **FR18:** The workflow MUST be registered on the existing Mastra instance so it is discoverable and runnable via Mastra Studio (`mastra dev`) and the `mastra api` CLI.
- **FR19:** The workflow MUST run unattended end-to-end, applying canonical autonomous defaults in place of every interactive sub-skill gate the original pipeline answers automatically — so no stage blocks on human input on the happy path. The **full default set** (a faithful port of the source skill's `develop-pipeline-autonomous-defaults` table) is: review output = "comprehensive report"; review applies all critical + important fixes and promotes `Draft → Ready for Development` (FR5); the develop-stage Draft-readiness gate answered affirmatively (review already validated it); the alignment-mismatch gate resolved to "align code to the document" (document is source of truth); the high-risk gate driven from resolved state; **qa-planning silently skipped** (no upfront Q3 risk-gate prompt); **qa-fix ambiguity resolved autonomously** — qa-fix picks the best approach and records its reasoning rather than halting (the deliberate D1 divergence; restorable via `qa-clarifications`, FR28); lite-mode detection per FR3 with the lite directive prepended to the qa invocation (FR17); commit style = Conventional Commits at multiple logical commits; the implementation report excluded from the create-pr commit and committed by the final commit stage, which always pushes (FR8/FR11); canonical completion status = `accepted` (lowercase in frontmatter; body `Status:` in Title Case — see the dual-field-sync note); and the tracker-mutation retry policy = 3× exponential backoff (1s/2s/4s), non-blocking (NFR2/FR16). These defaults MUST be encoded in the relevant functional agents' instructions and deterministic step code, not left to per-run agent judgment. **Two clarifying-question interviews are NOT auto-answered by the source and are therefore deliberate divergences, not defaults:** (a) the review-story/review-task **clarifying-question interview** (Question Points QP1–QP3, surfaced interactively via `AskUserQuestion`) asks the human to resolve ambiguities/conflicts/gaps before development; and (b) the **QA loop's human-decision points** — qa-story Phase-1 risk-context elicitation, qa-gate's ambiguous-gate questions (severity assessment, **waiver decisions**, priority/business-vs-security conflicts), and qa-fix Step-2a fix-approach ambiguity — which the source pipeline pauses for transparently. Running unattended **suppresses** both by default (the review and QA agents proceed on their own analysis, promoting/gating/HALTing per FR5/FR9), and both are **restorable as opt-in gates** — `review-clarifications` (FR27) and `qa-clarifications` (FR28) — not silently dropped. The source's third upfront interview — the **branching Q&A** (create-epic-branch? / story-branch base / PR target) — is a **different case**: `git-strategy.md` (CR5) makes the story-branch topology **policy-mandated** (epic branch from the integration branch; story branch from and PR-targeted at the epic branch; never `develop`), so there is no free choice to surface. The deterministic, epic-centric branching (FR2/FR4/FR8) is therefore *required compliance*, not a suppressed interview, and is intentionally NOT exposed as a gate or override input.
- **FR20:** The develop stage MUST resolve an always-load context set — the skill's `devLoadAlwaysFiles` list (from the **cloned target repo's** `skills-config.yaml` when present, otherwise defaulting to `docs/architecture/concepts/{coding-standards,tech-stack,source-tree}.md` under `${ARCH_ROOT}` resolved inside the clone) — and prepend the full contents of those files to the develop agent's context on the first develop iteration (FR6). Files that do not exist MUST be logged and skipped without aborting the stage (non-blocking). The resolution itself MUST be a deterministic tool, not agent-mediated.
- **FR21 (re-root at the per-run working dir):** Every operation that reads or writes repository content — story/epic/PRD document discovery, `${PRD_ROOT}`/`${ARCH_ROOT}` resolution, always-load context (FR20), plan-freshness checks, git branch/commit/push/diff, artifact existence checks, and the implementation report path — MUST resolve against `state.workingDir` (the per-run clone), never against the Mastra process's current working directory. No stage may rely on an implicit `process.cwd()`.
- **FR22 (per-run isolation replaces the lock file):** The source skill's single per-repo `.claude/state/develop-pipeline.lock` MUST NOT be reproduced. Per-`runId` working directories make concurrent runs — across different repos or the same repo — isolated by construction. If a "one active run per (repo, story)" policy is desired, it MUST be enforced by querying the run store (LibSQL) for an active run with the same `repoUrl`+`storyId`, not via a filesystem lock.
- **FR23 (working-dir / sandbox cleanup):** On **clean completion** (and on a gate **deny/abort**, FR24), the workflow MUST remove the per-run working dir and tear down the bound sandbox via `options.onFinish`/`onError`. It MUST NOT eagerly delete the working dir on *suspend* (FR12) **or on a terminal HALT/escalation** (decision D2): a HALT MUST **preserve the workflow snapshot** and leave the working dir for re-materialization (FR12a), so a halted run stays resumable from its halt step — matching the source skill's halt-snapshot/"Resume from {step}" behaviour. Both suspend and HALT leave the working dir to be re-materialized from `origin` on resume or swept by TTL. Because a hard kill skips `onError`, an out-of-band garbage collector MUST sweep orphaned per-run working dirs (and sandboxes) by TTL; the GC reclaims the *filesystem* but MUST NOT delete a preserved HALT/suspend **snapshot** (the resume anchor) before its own retention TTL.
- **FR24 (opt-in approval gates):** When a run's `approvalGates` names a gate, the corresponding stage MUST `suspend()` with a typed payload (validated by the step's `resumeSchema`) **before** its consequential side-effect, and MUST proceed only on `run.resume({ step, resumeData })` carrying an approve decision; a deny MUST `bail()`/HALT with clean teardown (FR23). The HITL primitive is the workflow step's native `suspend()`/`run.resume()` — NOT tool-level `requireApproval`, which only fires on agent-initiated tool calls and does not apply here because every consequential side-effect runs in deterministic step code (not agent-mediated). With no gates configured (the default), behaviour is exactly FR19 — gates add no happy-path branching or latency when unset.
- **FR25 (pre-finalise gate):** With `pre-finalise` in `approvalGates`, the finalise stage (FR10) MUST `suspend()` before promoting the story to "accepted", posting the Definition-of-Done PR comment, and closing/transitioning the tracker issue; the suspend payload MUST carry the DoD summary and PR URL for the approver. An approve resume proceeds with the full FR10 path; a deny MUST HALT without accepting the story and without any tracker side-effect.
- **FR26 (HALT/escalation → human decision):** With `on-halt` in `approvalGates`, the terminal HALT/escalation conditions — the develop-loop cap (FR6), the develop three-strikes blocker (FR7), the QA-loop cap and the QA-loop halts (FR9), the alignment-mismatch gate and the high-risk gate (FR19) — MUST `suspend()` for a decision (`continue` / `abort` / `override`) and actively await it, instead of ending the run with only an escalation artifact. The escalation artifact MUST still be written and travel as the suspend payload's context. With the gate unset (the default), the condition ends the *active* run — but per decision D2 it MUST still **preserve the workflow snapshot and the escalation artifact** (not eagerly tear down, FR23), so a halted run is **resumable from its halt step** on the next invocation (the resume-detector recognizing a halted run and offering resume-from-halt-step vs start-fresh, a port of the skill's `last-halt.json`). The difference the gate makes is therefore *active suspension-and-await* (gate set) vs *preserved-but-passive halt* (gate unset), not resumable vs unrecoverable. The loop bounds of NFR1 remain intact either way.
- **FR27 (review-clarifications gate — restores the review interview):** With `review-clarifications` in `approvalGates`, the review stage (FR5) MUST, after the review agent analyzes the document, surface the agent's clarifying questions to the human before promoting the story/task. The review agent MUST emit its clarifications as **structured output** — an array mirroring the source skills' format (`{ question, header, options: { label, description }[] }`, batched ≤3 batches of 1–4 questions, preserving the QP1→QP2→QP3 structure→technical→quality grouping) — and the stage MUST `suspend()` with that payload; the human's answers (`resumeData`, validated by the `resumeSchema`) MUST feed both the review agent's recommendations/document edits and the develop stage's context (FR6). If the review agent produces **no** questions (a clean document), the stage MUST proceed without suspending (no spurious pause). With the gate unset (the default), this interview is suppressed and the review stage runs fully autonomously (FR19). This is a richer question/answer gate than the approve/deny gates of FR25/FR26 but rides the same `suspend()`/`run.resume()` mechanism (FR24).
- **FR28 (qa-clarifications gate — restores the QA-loop interview):** With `qa-clarifications` in `approvalGates`, the QA loop (FR9) MUST surface its human-decision points to the human via `suspend()` before acting on them, restoring the three points the source pauses for: (a) **qa-story Phase-1 risk-context elicitation** (which components are critical, security/performance concerns, expected coverage) before the QA strategy is chosen; (b) **qa-gate ambiguous-gate decisions** — severity assessment, **waiver decisions**, and priority/business-vs-security conflicts — when the gate result is not deterministically clear; and (c) **qa-fix Step-2a fix-approach ambiguity** (which option, mandatory vs optional, scope of a vague recommendation) before a fix is implemented. The `qaStoryAgent`/`qaFixAgent` (Stories 9.3/9.4) MUST emit these as **structured clarifications** (the same `{ question, header, options }[]` shape as FR27); answers (`resumeData`) feed the gate decision and the fix implementation. **Waiver approval is a first-class case:** when the human elects to waive, the gate becomes `WAIVED` only if the resume carries an **approver identity and reason** (required, not optional — recorded in `approvalLog` and the audit report per NFR10); without them the waiver is rejected and the gate stands. If a QA cycle raises no clarifications and the gate is deterministically clear, the loop MUST proceed without suspending (no spurious pause). With the gate unset (the default), the QA loop runs fully autonomously (FR9/FR19). This gate operates *within* the QA loop and is orthogonal to `on-halt` (FR26), which fires only at the QA cycle-cap; both may be enabled together. **Recorded divergence (D1):** the source `qa-fix` skill *halts and asks the human* on an ambiguous finding (Step 2a). This workflow's autonomous default **diverges deliberately** — with `qa-clarifications` unset, qa-fix MUST **pick the best-supported approach and record its reasoning in the report's Decisions Log** rather than halting; halt-on-ambiguity is restored only by enabling this gate. (This divergence is scoped to *ambiguity* — the `truncated_count > 0` findings-overflow halt of FR9 still fires unconditionally, gate or no gate.)

### Non-Functional Requirements

- **NFR1:** The develop loop MUST terminate within 5 iterations and the QA loop within 5 cycles under all inputs — no code path may produce an unbounded loop.
- **NFR2:** A single tracker API failure MUST add no more than its own retry budget (≤3 attempts, exponential backoff 1s/2s/4s) to stage latency and MUST never change the stage's success/failure outcome; a final failure logs a warning to the report's Issues Log and continues (FR16).
- **NFR3:** Resuming a suspended run from a warm process MUST restore state and continue in under 2 seconds (excluding agent inference time).
- **NFR4:** All new modules MUST type-check under the existing strict ESM `tsconfig.json` (`target ES2022`, `moduleResolution bundler`) with `tsc --noEmit` clean.
- **NFR5:** Registration MUST be additive — the existing `weatherAgent` and the registered scorers (`weatherScorer`, `answerRelevancyScorer`) MUST continue to load and run unchanged, and the existing storage/logger/observability/editor composition MUST be preserved (no existing registration entry mutated). There are currently no registered workflows; the new `developStoryWorkflow` is the first.
- **NFR6:** Snapshot persistence MUST reuse the existing LibSQL store with no destructive schema migration to existing tables.
- **NFR7:** Workflow runs MUST emit step-level traces visible in Mastra Studio / the configured observability exporters for post-hoc audit, alongside the committed implementation-report-equivalent (`story.{epic}.{story}.implementation.{N}.md`, `state.reportPath`) whose required sections — header, Summary, Pipeline Configuration, Pipeline Progress (one row per stage), Decisions Log, Issues Log, QA Iteration History, Completion — are specified under *Integration Approach → Audit report*. The report MUST be appended to at every stage transition, not only at the end.
- **NFR8 (per-run credentials):** Git and tracker credentials MUST be resolved **per run** from the opaque `credentialsRef` input against a configured secret backend (the locked design: GitHub App installation tokens — and Bitbucket/Jira equivalents — from an external secret manager; an env-namespace map is the MVP fallback). Only the `credentialsRef` reference MAY be persisted to state/snapshots; resolved secrets MUST NOT appear in state, snapshots, traces, or logs (covered by the existing `SensitiveDataFilter`). No hard-coded secrets. A single global env token is insufficient because the framework spans multiple repos and orgs.
- **NFR9 (sandbox isolation / no untrusted code in the host):** The workflow MUST NOT execute untrusted target-repo code — tests, build scripts, dependency-install/lifecycle scripts, lint hooks — in the Mastra host process. Such execution MUST occur in an isolated, per-run sandbox bound to the run's clone, with no access to the framework's secrets, other runs' working dirs, or the host filesystem beyond the run's clone. The shipped default (`LocalSandbox`/host) is gated to **trusted** repos; targeting untrusted third-party repos requires a remote sandbox (E2B/Modal/Daytona/Blaxel), which the sandbox abstraction MUST allow to be swapped in per run without code changes. The clone/push credential MUST be scoped to the single target repo and short-lived.
- **NFR10 (approval pauses compose with durability + audit):** An approval `suspend()` (FR24–FR26) MUST be safe for arbitrary duration. It MUST NOT clean up the per-run working dir (FR23 already excludes cleanup on suspend) and MUST re-materialize on resume (FR12a) — a TTL-swept working dir is reconstructed from `origin` exactly as for a durability suspend, so a human may take hours or days to respond. The approver's decision (and, where the transport supplies it, identity) MUST be recorded in the audit report (NFR7) and step traces, and MUST contain no resolved secrets (NFR8 / the existing `SensitiveDataFilter`). For a **waiver approval** (FR28) the approver identity and reason are **required** (not "where available") and MUST be persisted in `approvalLog` and the report, matching the source qa-gate waiver contract.

### Compatibility Requirements

- **CR1 (Existing API/registration compatibility):** The new workflow, agents, and tools attach to `src/mastra/index.ts` additively; the existing registered `weatherAgent`, the `weatherScorer`/`answerRelevancyScorer` scorers, and the composite-store / `PinoLogger` / `Observability` / `MastraEditor` composition keep working with no signature changes. No existing registration entry is mutated.
- **CR2 (Storage/snapshot compatibility):** Workflow snapshots use the existing LibSQL composite store; no existing table is altered or dropped.
- **CR3 (Build/toolchain compatibility):** Code stays ESM, strict, `ES2022`, no-emit; no change to `tsconfig.json` module/target settings or to the Mastra bundler pipeline.
- **CR4 (Tracker-detection compatibility):** Provider auto-detection preserves the *intent* of the existing `resolve-platform.sh` semantics (Jira when a Jira URL is set, otherwise GitHub/Bitbucket) but rekeys the source of truth from the **local `git remote`** to the **input `repoUrl` host** (and the per-run `jiraBaseUrl`), because the workflow operates on a remote target repo, not the local checkout. The provider precedence and non-blocking behavior otherwise match the rest of the agent-skills suite.
- **CR5 (Git-strategy compliance — normative):** All branch naming, branch source/target, commit-message format, and PR title/description MUST conform to `git-strategy.md` (Gitflow v3.1). Specifically: epic branches are **`feature/epic.{n}.{name}`**, cut from `baseBranch` (the integration/`develop` branch) and merged to `develop` (manual, out of scope); story branches are **`feature/story.{epic}.{story}.{name}`** (the name matching the story's filename on disk), cut from and PR-targeted at the parent epic branch, and **MUST NOT** branch from or merge into `develop` directly; commit messages follow **Conventional Commits** (`<type>(<scope>): <description>`); PR titles use Conventional-Commit format and PR bodies follow the strategy's PR template. The source `develop-story` skill already uses these same conventions, so this is a faithful port with no branch-naming divergence. FR2/FR4/FR8/FR11 are the functional expressions of this requirement. This PRD implements **only the story-branch lane** of the strategy (see Out of Scope).
- **CR6 (Docs-tree & artifact-naming compliance — normative):** The "conforming `docs/` tree" the workflow asserts (FR0/Story 6.2) and resolves against (FR2) MUST follow `documentation-standards.md` (the epic-subdirectory + `stories/` layout, YAML frontmatter, and per-file naming) and the *"Story Artifact Naming — Complete Canonical Pattern"* section of `naming-conventions.md`. Specifically: epic files are `epic.{n}.{name}.md` inside `epic.{n}.{name}/`; story files are `story.{epic}.{story}.{name}.md` inside that epic's `stories/`; and all QA/completion artifacts the verify/counter/resume stages key off (FR2, Stories 7.3/7.4, FR13/Story 11.3) follow `story.{epic}.{story}.{type}.{num}.{name}.{ext}` — `.qa.{num}.…md`, `.gate.{num}.…yml`, `.bug.{num}.…md`, `.risk.{num}.…md`, `.test-design.{num}.…md`, `.dod.{num}.…md`, plus the review-stage report — `.review.{num}.{name}.md` (the canonical name written by **both interactive mode and the orchestrated validate-and-apply path the autonomous pipeline uses**, FR5) or `.validate.{date}.md` (standalone read-only validate only; date-stamped rather than `{num}`-incremented) — all co-located in the story's own directory (no centralized QA directory). `{num}` starts at 1 and increments per re-run. **Two reconciliations resolve conflicts between these source docs and this PRD; where they conflict, this PRD's resolution wins:**
  1. **Branch naming defers to git-strategy (CR5).** For all branch naming/source/target, **CR5 / `git-strategy.md` (Gitflow v3.1) is normative** — epic branches are `feature/epic.{n}.{name}`, story branches `feature/story.{epic}.{story}.{name}`. `naming-conventions.md` and `documentation-standards.md` point to git-strategy for branches and are consistent with it; cite them only for **document/artifact** file naming.
  2. **Status vocabulary aligns to this PRD's gate statuses.** `documentation-standards.md`'s frontmatter status enum (`not-started`/`in-progress`/`ready-for-qa`/`qa-in-progress`/`completed`/`blocked`) is **not** the vocabulary this workflow's gates key off. The resolve/skip/develop/finalise gates (FR2/FR5/FR6/FR10) read the source skill's full lifecycle (`document-status-lifecycle.md` — note: this doc ships inside the agent-skills toolchain at `.agents/skills/*/references/document-status-lifecycle.md`, not under `docs/`) — **`Draft → Planned → Ready for Development → In Progress → Ready for Review → Accepted`**, with **`Cancelled` a terminal state reachable from any non-terminal status**, and a **backward edge `Ready for Review → In Progress`** taken by qa-fix on a non-passing gate (FR9) (plus the un-promoted/`NEEDS REVISION`/`REQUIRES REWORK` review outcomes of FR5). The source `Planned` state is a **valid pre-development status for all docs** (`document-status-lifecycle.md`'s canonical lifecycle and its `ALLOW=(… planned …)` validation list include it; a human author may set a story to `Planned`, and `create-task` sets it for tasks). This workflow **recognizes and handles `Planned`**: the resolve stage routes it **exactly like `Draft`** (review runs, FR5) — it is neither an "unexpected status" HALT nor a terminal/already-complete halt. Key gates: `Ready for Development` is the post-review promotion target (FR5) and the develop-stage readiness precondition; `In Progress` is set during develop (and re-entered by qa-fix); `Ready for Review` / `accepted` are the already-complete halt (FR2) and finalise target (FR10); **`cancelled` is a terminal status the resolve stage halts on (FR2)** alongside `Ready for Review`/`accepted`. Each transition writes **both** the frontmatter `status:` (lowercase-kebab, e.g. `ready-for-development`) **and** the body `Status:` (Title Case) in the same edit (see the dual-field-sync note under the State Model). Treat the doc's structural rules as normative and its own status list as illustrative; the gate-driving status enum is this lifecycle. The status reader normalizes the documented deprecated synonyms (`Ready for QA → Ready for Review`; `Completed`/`Ready for Done → Accepted`; `ready-for-dev → ready-for-development`) to their canonical values before gating (R3-20); `cancelled` is **only ever read** as a halt precondition — no pipeline stage writes it (R3-21); and any status outside this enum HALTs as "unexpected" (R3-2).
  3. **Report-file naming gap (note, not a conflict).** This PRD's implementation-report artifact `story.{epic}.{story}.implementation.{N}.md` (FR8/FR11, `state.reportPath`) is a *new* artifact type not listed in `naming-conventions.md`'s canonical table; it nonetheless follows the same `story.{epic}.{story}.{type}.{num}.{name}.{ext}` shape (`type=implementation`). Architecture/implementation MAY add it to the source doc's table, but the PRD pattern stands.
  FR0/FR2 and Stories 6.2/12.2/7.3/7.4/11.3 are the functional expressions of this requirement.

---

## Technical Constraints and Integration Requirements

### Existing Technology Stack

| Layer | Technology | Version |
| --- | --- | --- |
| Runtime | Node.js | ≥22.13.0 |
| Language | TypeScript (ESM, strict) | `^6.0.3`, `target ES2022`, `moduleResolution bundler` |
| Framework | `@mastra/core` | `^1.38.0` (installed `1.38.0`; operators **re-verified against 1.38.0 on 2026-06-04** — Story 12.5; one drift folded in: `createRunAsync()`→`createRun()`) |
| Schemas | `zod` | `^4.4.3` |
| Storage | `@mastra/libsql` (default) + `@mastra/duckdb` (observability) | `^1.11.1` / `^1.4.0` |
| Memory / Observability | `@mastra/memory`, `@mastra/observability`, `@mastra/loggers` | installed |
| Workspace/sandbox | `Workspace`, `LocalFilesystem`, `LocalSandbox` from `@mastra/core/workspace` | **already installed** (exports present in installed `1.38.0`) — no new dep for the local-first default |
| New deps (this PRD) | `octokit` (GitHub), `jira.js` or REST (Jira), native `fetch` (Bitbucket REST v2); a remote-sandbox SDK (E2B/Modal/Daytona/Blaxel) only if/when untrusted repos are targeted | to add |

### Run-Input Contract

A run identifies the **target repo**, the **work item**, and **how to authenticate** — the workflow
operates on the named remote repo, never on the directory where Mastra runs. The `inputSchema` (zod):

| Field | Type | Required | Purpose |
| --- | --- | --- | --- |
| `repoUrl` | `string` (url) | yes | Canonical clone URL (e.g. `https://github.com/org/name.git`); source of truth for host/owner/name. |
| `repoHost` | `enum('github','bitbucket')` | derived | Parsed from `repoUrl`; overridable for enterprise/self-hosted hosts. |
| `repoOwner` / `repoName` | `string` | derived | Parsed from `repoUrl`; used by the tracker adapter and PR APIs (replaces `gh repo view`). |
| `baseBranch` | `string` (default `develop`) | no | The integration/`develop` branch epic branches are cut from, per `git-strategy.md` §2A (CR5); parameterizes the skill's hard-coded `develop` for arbitrary target repos. |
| `storyRef` | `string` | yes | Story reference (in-repo path / dir / bare filename / GitHub issue number-or-URL / Jira key), interpreted **relative to the per-run clone**, never the framework cwd. |
| `credentialsRef` | `string` | yes (private/push/tracker) | Opaque secret **reference** resolved per-run to git + tracker tokens (NFR8); never the secret itself. |
| `jiraBaseUrl` | `string` (url) | no | Per-run Jira base URL (replaces the global `JIRA_URL` env); its presence selects Jira as tracker. |
| `trackerOverride` | `enum('github','jira','bitbucket')` | no | Explicit tracker; otherwise auto-detected per FR15. |
| `approvalGates` | `enum('review-clarifications','qa-clarifications','pre-finalise','on-halt')[]` (default `[]`) | no | Opt-in supervised-execution gates (FR24). Empty/absent ⇒ fully autonomous (FR19) — no stage suspends for human input. The registry is extensible; four ship in v1: `review-clarifications` (FR27), `qa-clarifications` (FR28), `pre-finalise` (FR25), `on-halt` (FR26). |

`outputSchema` is the prior terminal result (final status, `prUrl`, story status, `reportPath`) plus
the echoed `repoUrl`/`workingDir` for audit.

**Triggering a run.** Runs are created via `workflow.createRun()` (async — returns `Promise<Run>`; **renamed from `createRunAsync()` in `@mastra/core 1.38.0`**, see Story 12.5) then started with
`run.start({ inputData, requestContext })` — `inputData` carries the contract above; `requestContext`
carries the resolved per-run values (`repoUrl`, `workingDir`, `branch`, `baseBranch`, `credentialsRef`)
that the `Workspace` filesystem resolver and the deterministic tools read. Via the CLI:
`mastra api workflow start developStoryWorkflow '{"repoUrl":"…","baseBranch":"develop","storyRef":"…","credentialsRef":"…"}'`;
Mastra Studio renders the same `inputSchema` as a form. Because each run has isolated state keyed by
`runId`, concurrent runs against different (or the same) repos need no coordination (FR22).

### Integration Approach

**Workspace/provisioning (Phase -1).** A reusable `Workspace({ filesystem, sandbox })` is the
multi-repo isolation primitive. Its `filesystem` is a **resolver** —
`({ requestContext }) => new LocalFilesystem({ basePath: workingDirFor(requestContext) })` — routing a
distinct per-`runId` working dir for each run; this centralizes the re-rooting (FR21) instead of
threading paths through ~20 tools by hand. Phase -1 resolves `credentialsRef` → a scoped git
credential (NFR8), `git clone --branch <baseBranch>` the target repo into the working dir, binds the
sandbox to it, writes the repo/workspace fields to `state` + `requestContext`, and HALTs fast if the
clone lacks a `docs/` tree. The **sandbox is pluggable**: `LocalSandbox({ workingDirectory })` ships as
the default for trusted repos; a remote sandbox (E2B/Modal/Daytona/Blaxel) swaps in per run for
untrusted repos with no code change (NFR9). All target-repo code execution (tests, build, installs)
runs in the sandbox, never the host process.

**Credentials (per-run, provider-agnostic).** Two resolver seams, both keyed on the run's
`credentialsRef`: a `GitAuth` resolver exchanges it for a git clone/push credential (preferred: a
GitHub App **installation token** — scoped, short-lived, auto-rotating — with Bitbucket app-password /
Jira API-token equivalents), and the `TrackerAdapter`'s `resolveTracker()` factory resolves the same
ref to the tracker API token (instead of reading a global env var). The MVP backend is a
`credentialsRef` → named-env map; the target backend is an external secret manager. Resolved tokens
are redacted from traces/snapshots via the existing `SensitiveDataFilter` (NFR8).

**Workflow/state.** `createWorkflow({ id, inputSchema, outputSchema, stateSchema, options })` composed
with `.then()` (sequence), `.branch()` (review-skip), `.dountil()` (both bounded loops), `.map()`
(reshape between stages), `.commit()` (finalize). The `stateSchema` is a direct port of the
`develop-pipeline.lock` JSON (see State Model). Steps read prior output via `getStepResult()` and
mutate shared state via `setState()`. **Verified against `@mastra/core 1.38.0` (Story 12.5, re-verified 2026-06-04).** Note:
`.dountil` carries no `maxIterations` parameter — the hard caps (NFR1) are enforced inside the loop
step by incrementing `state.developIter`/`state.qaCycle` and having the `.dountil` exit-condition
return `true` once the cap is hit. Runs are created via `workflow.createRun()`. `.branch`
executes *every* matching branch, so review-skip conditions are written mutually exclusive.

**Agents (functional LLM nodes).** Six functional agents — `reviewAgent`, `developAgent`,
`qaStoryAgent`, `qaFixAgent`, `finaliseAgent`, `commitAgent` — each a real `Agent({ instructions,
tools, model })` whose instructions are ported from the corresponding skill and which is invoked from
its step via `mastra.getAgentById(...).generate(...)`. The develop/qa/qa-fix/finalise/commit agents'
edit-and-test tools operate **in the sandbox bound to `workingDir`**, never the host process (NFR9).
Seven read-only analysis agents — surface-map,
loop-audit, test-failure-triage, traceability-mapper, tracker-poll, resume-detector, and a
**PR-body summariser** (diff → PR description per the template, FR8) — use
`structuredOutput: { schema }` (zod) so steps consume validated objects (read via `result.object`; the
deprecated `output`/`experimental_output` form is not used), replacing the Explore subagents (the
PR-body summariser returns a markdown string rather than a schema object). The Phase-0 resolve/prepare
work the source skill fanned out as three Explore subagents maps onto a **mix of deterministic tools
and one agent**: story-ref resolution (Story 12.2) and lite-mode + always-load detection (Story 12.3) are
deterministic **tools**, while tracker-poll is a read-only **agent**; these independent Phase-0 units
SHOULD still be dispatched **concurrently** (via `parallel`/`.map` over independent thunks), preserving
the source skill's parallel fan-out at resolve/prepare. (Story-resolution and lite-mode are therefore
*not* part of the seven-agent analysis roster above — they are tools.)

**Deterministic tools (shell-equivalent).** `createTool({...})` invoked **directly from step
`execute()`, never agent-mediated**, each taking the per-run **`workingDir`/`repoRoot` from
`requestContext`** (FR21) and running git with `cwd: workingDir` (or in the bound sandbox): the Phase-1
clone/checkout, guarded/idempotent branch create-checkout per `git-strategy.md`/CR5 (epic branch
`feature/epic.{n}.{name}` from `baseBranch`; story branch `feature/story.{epic}.{story}.{name}` from the
epic branch), commit+push with Conventional-Commit messages (push via
the `GitAuth`-resolved credential), status grep, artifact-existence verification, QA-cycle counter,
plan-freshness check, always-load context resolver (FR20, reading the clone's `skills-config.yaml`),
no-code-change (empty diff) detection, audit-report append/finalise, working-dir/sandbox cleanup
(FR23). These are the "replace agent prompting with deterministic TypeScript" surface. No lock-file
tool is reproduced (FR22).

**Tracker integration (native SDK/REST).** One `TrackerAdapter` interface —
`postComment / transitionStatus / setPriority / openPR / postPRComment / closeIssue` (the issue is
resolved from frontmatter, never created here) — with three implementations: GitHub (`octokit`,
REST + GraphQL for Projects boards),
Jira (`jira.js`/REST with hand-rolled ADF rendering + transitions), Bitbucket (`fetch` REST v2 for
PRs). A `resolveTracker()` factory picks the implementation from the **input `repoUrl` host** and
per-run `jiraBaseUrl` (FR15/CR4 — not the local `git remote`), and resolves the provider token from
`credentialsRef`; GitHub calls use `repoOwner`/`repoName` from state (the Projects board number is read
from the clone's `project.yml`; an absent or failed board move emits an operator-facing warning comment rather than silently degrading, and the "Done" option is matched case-insensitively, R3-7). Every method is
wrapped in `withRetry` (≤3 attempts) and best-effort/non-blocking.

**Resume/durability.** A run is created via `workflow.createRun()`; native `suspend()` inside a
step + `run.resume({ step, resumeData })`, backed by the existing LibSQL snapshot store. **The snapshot
persists workflow state but NOT the filesystem** — a cloned working tree is gone on a cold resume — so a
deterministic re-materialize gate (FR12a) runs before the resume-detector: if `state.workingDir` is
missing it re-runs Phase -1 (re-clone + `git checkout state.storyBranch`, safe because every stage
pushes to `origin`) and re-attaches/re-provisions the sandbox, then FR13's artifact re-verification runs
against the fresh clone. Working-dir/sandbox cleanup + orphan GC (FR23) hang off
`options.onError`/`options.onFinish`, which also finalise the audit report. This wholly replaces the
lock file, `.summaries/*.json`, and the two Claude Code harness hooks (`PreCompact`, `Stop`). Those
hooks were a harness concern with **no Mastra equivalent** — durability is native via
`suspend()`/`run.resume()` — and the earlier `PostToolUse:Skill` auto-advance hook is not ported at
all (it was removed from the source skill: the Skill tool runs inline, so a `PostToolUse` match fires
when the skill's instructions *load*, not when its work *completes*; Claude Code has no skill-completion
event). The `Stop` hook's "never yield mid-pipeline" guarantee is not lost in the port: it is
structurally inherited from deterministic `.then()`/`.dountil` stage sequencing, which has no
inter-stage agent-yield boundary; only `PreCompact`'s pause needed re-homing onto `suspend()` (R3-27).

**Human-in-the-loop / supervised execution (opt-in).** Approval gates reuse the **same step
`suspend()` + snapshot machinery** specified above for durability — only the *reason* and the *resume
payload* differ (`state.suspendedFor` records which). The chosen primitive is the workflow step's
native `suspend(payload, { resumeLabel })` + `resumeSchema`, resumed by `run.resume({ step, resumeData
})` — **not** the tool-level `requireApproval` hook. `requireApproval` (and its `tool-call-approval`
stream chunks) fires only when an *agent* calls a tool; this design deliberately keeps every
consequential side-effect (push, openPR, accept, closeIssue) in **deterministic step `execute()`
code, never agent-callable** (Epic 9), so a step-suspend at the stage boundary is the idiomatic seam.
A small **gate registry** maps a gate name → the stage that owns it (`review-clarifications` → review
stage; `qa-clarifications` → the QA loop; `pre-finalise` → finalise stage; `on-halt` → the develop-cap
/ QA-cap / alignment-mismatch / high-risk HALT points). When a run's `approvalGates` activates a gate,
the stage suspends with a typed payload. Two payload/resume shapes exist:
- **Approve/deny gates** (`pre-finalise`, `on-halt`) — payload carries context (the DoD summary + PR
  URL for `pre-finalise`; the escalation context for `on-halt`); `resumeSchema` is `{ decision:
  enum('approve','deny') | enum('continue','abort','override'), note?: string }`. An approve/continue
  resume re-enters the suspended step and proceeds; a deny/abort calls `bail()` and tears down (FR23).
- **Question/answer gates** (`review-clarifications` FR27, `qa-clarifications` FR28) — the owning
  agent first emits structured clarifications (`{ question, header, options: { label, description }[]
  }[]`, mirroring the source skills' QP1–QP3 `AskUserQuestion` batches); the stage suspends with that
  questions payload and the `resumeSchema` is the matching answers array. For `review-clarifications`
  the answers feed the review recommendations and the develop context (FR6); for `qa-clarifications`
  they feed the qa-gate decision and the qa-fix implementation across the QA loop, with **waiver
  approval** as a first-class sub-case (a `WAIVED` outcome requires an approver identity + reason in
  the resume — NFR10). A clean document / deterministically-clear gate (no questions) does not suspend
  at all.
Because the suspend is durable, the approval transport is decoupled and best-effort: the request
surfaces in Mastra Studio (suspended-run UI) and via programmatic `run.resume()`, and **may optionally
be mirrored as a PR/issue comment through the existing `TrackerAdapter`** (Epic 8, non-blocking per
FR16). The decision is appended to `state.approvalLog` and the audit report (NFR7/NFR10). The
suspend→`run.resume` round-trip (and any `mastra api` resume verb) is added to the Story 12.5 spike
follow-up — the operators were confirmed present in `1.36.0` and **re-confirmed in installed `1.38.0`
(2026-06-04)**; the round-trip behaviour is verified in Epic 12.

**Audit report (committed file).** A co-located `story.{epic}.{story}.implementation.{N}.md` markdown
report is the human-facing audit trail, kept in parallel with the machine traces (NFR7). A
deterministic report tool **appends to it at each stage transition** (decisions, issues, QA-cycle
history, pipeline-progress rows) — not only at the end; `options.onError`/`options.onFinish` finalise
it with terminal status. The report path is held in `state.reportPath`. The partial report is excluded from the **create-pr
step's** commit (FR8); the final commit stage commits the completed report to the story branch (FR11),
so it lands in the PR alongside the final push.

The report's **required structure is load-bearing** (it is the primary recovery and audit artifact, NFR7),
so it is specified here rather than left to the implementer — a faithful port of the source skill's
`develop-pipeline-step-0` §0e schema:

- **Header** — story title, story filename, run number `{N}`, started timestamp, current status.
- **`## Summary`** — one-line description.
- **`## Pipeline Configuration`** — a `Setting | Value` table: epic branch (+ exists/will-be-created),
  feature-branch base, PR target, qa-planning gate (`skipped (auto)`), story risk level, pipeline mode
  (lite/standard), always-load files (count + paths or "defaults"), board status.
- **`## Pipeline Progress`** — a table with columns **Status / Required Artifacts / Notes /
  Subagent-summary ref** and **one row per pipeline step** (create-branch, review, develop, create-pr,
  the qa-story/qa-fix loop, finalise, commit — the 8-stage spine of FR1, with create-branch split into
  epic-ensure + story-create), each row's *Required Artifacts* being exactly the resume-contract
  artifact for that step (see the Resume Artifact Contract below) so the progress table and the
  resume-verification gate read the same checklist.
- **`## Decisions Log`** — dated entries (where the autonomous defaults of FR19 / any gate answers of
  FR24–FR28 / the D1 qa-fix approach choice were exercised).
- **`## Issues Log`** — problems encountered (including non-blocking tracker failures, FR16).
- **`## QA Iteration History`** — one entry per QA cycle (gate result, fixes applied) — the
  source-of-truth the QA-cycle counter (Story 7.4) reconstructs from the `.qa.{num}`/`.gate.{num}`
  artifact names.
- **`## Completion`** — finished timestamp, final status, branch, PR, QA iteration count, DoD summary.

**QA gate-file schema (`.gate.{num}.yml`).** Like the audit report, the QA gate file is a load-bearing
control artifact — its shape drives the QA-loop exit (FR9), the resume QA-cycle counter (Story 7.4),
finalise's accept/halt decision (FR10), and the waiver contract (FR28/NFR10) — so it is specified here
rather than left to the implementer (a faithful port of the source qa-gate schema). The `qaStoryAgent`
(Story 9.3) MUST emit, via `structuredOutput`, a gate object persisted as
`story.{epic}.{story}.gate.{num}.{name}.yml` with at least:

- **`gate`** — `enum('PASS','CONCERNS','FAIL','WAIVED')` — the control signal the loop branches on.
- **`status_reason`** — one–two sentences justifying the gate.
- **`top_issues`** — `Array<{ issue, severity, suggested_action }>` (empty ⇒ together with `gate=PASS`
  is the **only** loop-exit condition, FR9).
- **`quality_score`** — `number` (source formula `100 − 20·#FAIL − 10·#CONCERNS`).
- **`nfr_validation`** — `{ security, performance, reliability, maintainability }`, each
  `{ status, notes }`.
- **`evidence.trace`** — `{ ac_covered: string[], ac_gaps: string[] }`.
- **`waiver`** — `{ active: boolean, reason?, approver? }`; a `WAIVED` gate requires `active=true` with
  a non-empty `reason` **and** `approver` (FR28/NFR10 — recorded in `approvalLog`).

A co-located `story.{epic}.{story}.qa.{num}.{name}.md` narrative report accompanies the gate file (CR6);
the pair is the stage-5–6 proof-of-completion in the Resume Artifact Contract below.

**Resume Artifact Contract.** On resume, the deterministic re-verification gate (FR13) skips a stage
marked complete **only** after asserting that stage's proof-of-completion artifact exists **in the
re-materialized clone** (FR12a). This is a port of the source skill's `develop-pipeline-resume-contract`
and is the canonical mapping the Pipeline-Progress table's *Required Artifacts* column also uses:

| Stage | Proof-of-completion artifact (re-verified before skip) |
| --- | --- |
| 1. create-branch | The story branch exists in git (`feature/story.{epic}.{story}.{name}`); the parent epic branch exists |
| 2. review-story | The story `Status:` reads **`Ready for Development`** (the most robust proof — the orchestrated validate-and-apply review promotes on a GO), confirmed by the co-located `story.{epic}.{story}.review.{num}.{name}.md` report the orchestrated path now reliably writes (or a skip was logged). (Standalone read-only validate would instead leave `…validate.{date}.md` — not the autonomous path.) |
| 3. develop | The story `Status:` reads `Ready for Review` (all tasks/checkboxes complete) |
| 4. create-pr | The PR is open (or merged) and targets the epic branch |
| 5–6. qa loop | **Both** `story.{epic}.{story}.qa.{num}.…md` **and** `story.{epic}.{story}.gate.{num}.…yml` exist **and** a QA comment was posted to the PR — a `gate.yml` alone (or one hand-written without running QA) does **not** satisfy this stage |
| 7. finalise | **All three**: `story.{epic}.{story}.dod.{num}.…md` exists **and** the story `status:` reads `accepted` **and** an acceptance comment was posted to the PR — *plus* the tracker issue verified `CLOSED`/`Done` with its board column `Done` (poller read-back, R3-4). Updating DoD checkboxes in the story doc does **not** substitute for the separate `dod.{num}.md` file |
| 8. commit | The final commit (including the finalised report) exists and is pushed to `origin` |

The QA-cycle count is **not** stored separately — it is reconstructed from the highest `{num}` in the
co-located `.qa.{num}`/`.gate.{num}` artifact names (CR6, Story 7.4), so an `origin`-recovered run resumes
the QA loop at the correct cycle. Because each artifact is keyed off the clone (not local scratch state),
a half-finished local edit can never masquerade as a completed stage.

### State Model (zod `stateSchema` — port of `develop-pipeline.lock`)

| Lock field | State field | Type |
| --- | --- | --- |
| `task_or_story_id` | `storyId` | `string` (`{epic}.{story}`) |
| `task_or_story_directory` | `storyDir` | `string` (now a path **inside `workingDir`**) |
| `report_path` | `reportPath` | `string` (co-located impl report, **inside `workingDir`**) |
| `epic_branch` | `epicBranch` | `string` (`feature/epic.{n}.{name}` per CR5) |
| `branch` | `storyBranch` | `string` (`feature/story.{epic}.{story}.{name}`, matching the story filename, per CR5) |
| `pr_url` | `prUrl` | `string` |
| `tracker` | `tracker` | `enum('github','jira','bitbucket')` |
| `tracker_issue` | `trackerIssue` | `string` |
| `current_step` | `currentStep` | `number (1..8)` |
| `started_at` | `startedAt` | `string (ISO)` |
| (new) | `pipelineMode` | `enum('lite','standard')` |
| (new) | `developIter` / `qaCycle` | `number` |
| (new) | `lastCompleted` / `lastCommitHash` | `number` / `string` (stall detection) |
| (new — repo) | `repoUrl` | `string` (url) |
| (new — repo) | `repoHost` | `enum('github','bitbucket')` |
| (new — repo) | `repoOwner` / `repoName` | `string` (replaces `gh repo view owner/name`) |
| (new — repo) | `baseBranch` | `string` (default `develop`) |
| (new — workspace) | `workingDir` | `string` (abs path; the per-run clone root and re-rooting anchor) |
| (new — auth) | `credentialsRef` | `string` (opaque reference; **never the secret**) |
| (new — sandbox) | `sandboxId` | `string?` (set when a sandbox is provisioned; used to reattach/tear down) |
| (new — resume) | `provisioned` | `boolean` (Phase -1 completed; drives re-materialization, FR12a) |
| (new — approvals) | `approvalGates` | `enum('review-clarifications','qa-clarifications','pre-finalise','on-halt')[]` (config echo of the input; default `[]`) |
| (new — approvals) | `suspendedFor` | `enum('durability','approval')?` (why the run is suspended — drives transport + resume-detector messaging; both reasons still skip working-dir cleanup) |
| (new — approvals) | `pendingApproval` | `{ gate, payload, requestedAt }?` (the in-flight approval request) |
| (new — approvals) | `approvalLog` | `Array<{ gate, decision, at, by? }>` (decision audit trail; mirrored into the report, NFR7/NFR10) |

> Existing path-typed fields (`storyDir`, `reportPath`) are unchanged in type but change **meaning**:
> they are now resolved inside `workingDir` (the clone), not the framework cwd (FR21).
>
> **Dual status-field sync (cross-cutting).** Every status change the workflow writes to a story
> document MUST update **both** the frontmatter `status:` (lowercase-kebab, e.g. `ready-for-development`)
> **and** the body `Status:` (Title Case, e.g. `Ready for Development`) in the same edit — they must
> never drift. This applies to every status-writing stage: resolve's already-complete/terminal read
> (FR2 — note `cancelled` is only ever **read** as a halt precondition; no pipeline stage ever writes it,
> R3-21), signal-work-started's `In Progress` (FR4), review's
> promotion to `Ready for Development` (FR5), develop's `In Progress`/`Ready for Review` transitions
> (FR6), the **QA-fix backward edge `Ready for Review → In Progress`** on a non-passing gate (FR9), and
> finalise's `accepted` (FR10). finalise additionally enforces the two fields agree before acceptance and,
> on acceptance, writes `completed_date`, refreshes `updated`, and ensures `pr_number` in the frontmatter
> (R3-11).

### Code Organization and Standards

```
src/mastra/
├── index.ts                                  # + register developStoryWorkflow, Workspace, agents, tools (additive)
├── workflows/develop-story/
│   ├── develop-story-workflow.ts             # createWorkflow(...).then()...dountil()...commit()
│   ├── state.ts                              # zod stateSchema (lock-file port + repo/workspace fields)
│   └── steps/*.ts                            # one module per stage (incl. phase -1 provision, re-materialize)
├── agents/develop-story/
│   ├── functional/{review,develop,qa-story,qa-fix,finalise,commit}-agent.ts
│   └── analysis/{surface-map,loop-audit,test-triage,traceability,tracker-poll,resume-detect}-agent.ts
├── workspace/develop-story/
│   ├── workspace.ts                          # Workspace({ filesystem resolver, pluggable sandbox })
│   ├── provision.ts                          # clone/checkout into per-runId workingDir; docs/ assert; re-materialize
│   ├── sandbox.ts                            # pluggable per-run sandbox (LocalSandbox default, remote swap-in)
│   └── cleanup.ts                            # terminal-state teardown + orphan-dir TTL GC (FR23)
└── tools/develop-story/
    ├── git-tools.ts                          # branch (feature/epic.* + feature/story.* per CR5)/commit(Conventional Commits)/push/status/cycle-count/artifact-verify (cwd: workingDir)
    ├── context-tools.ts                      # always-load resolver (FR20), plan-freshness, surface-map handoff
    ├── repo-root.ts                          # repoRoot(requestContext) accessor — single re-rooting seam (FR21)
    ├── auth/git-auth.ts                       # credentialsRef → scoped git credential (GitHub App token, etc.)
    └── tracker/{adapter.ts,github.ts,jira.ts,bitbucket.ts,resolve.ts,creds.ts}
```

Naming/structure follow the existing repo: lower-kebab filenames, named exports, zod schemas on every
tool/step, mirroring the existing exemplars `agents/weather-agent.ts`, `tools/weather-tool.ts`, and
the additive `index.ts` composition root.

### Deployment and Operations

- Runs via `mastra dev` (Studio, `localhost:4111`) and `mastra api`; production via `mastra build`/`start` — unchanged. A run is pointed at a target repo by passing the Run-Input Contract to `mastra api workflow start developStoryWorkflow '{…}'` or the Studio input form.
- Per-run working dirs live under a configurable workspace root (e.g. `/workspaces/${runId}`) on the Mastra host (or in the remote sandbox); they are ephemeral and GC'd (FR23) — not committed, not in the framework repo.
- Configuration through existing `.env` for runtime/model keys and the **secret-backend** wiring (the `credentialsRef` resolver, e.g. GitHub App id/private-key or a secret-manager endpoint); per-repo tokens are NOT global env vars (NFR8).
- Observability via existing exporters; workflow traces are the audit trail (NFR7); ensure `SensitiveDataFilter` covers resolved git/tracker tokens.

### Risk Assessment and Mitigation

- **Technical debt:** the architecture concept docs are now populated (repo conventions + dependency set), but they intentionally do **not** restate Mastra API signatures → still ground all API usage in the `mastra` skill embedded docs + the installed `@mastra/core` (`1.38.0`); do not rely on memory.
- **Integration risk (RESOLVED → low residual):** Mastra API drift between skill text and installed version. The Story 12.5 gating spike was **executed on 2026-05-30 against `1.36.0`** and **re-executed on 2026-06-04 against the now-installed `^1.38.0`** — every required operator and the workspace exports remain present and compatibly shaped. The re-run caught one drift, now folded in: `createRunAsync()` → `workflow.createRun()` (async); `structuredOutput`→`await result.object` is unchanged. Residual risk: a future bump could reintroduce drift → re-run the spike on any bump.
- **Integration risk:** three tracker providers, partial/flaky auth → adapter isolates providers; all calls non-blocking with retry; missing creds degrade to "log and continue."
- **Deployment risk:** snapshot persistence sharing existing LibSQL store → additive tables only; verify existing workflows still load (CR1/NFR5).
- **Runaway risk:** loops → hard iteration/cycle caps with stall detection (NFR1) enforced in deterministic step code, not left to agent judgment.
- **Security risk (arbitrary code execution):** running a target repo's tests/build/install scripts is ACE on the executing host → all target-repo code runs in a per-run sandbox (NFR9); the `LocalSandbox`/host default is gated to trusted repos and untrusted repos require a remote sandbox; clone/push credentials are repo-scoped and short-lived; the workspace root isolates per-run dirs.
- **Durability risk (resume loses the working tree):** the LibSQL snapshot persists state, not the filesystem → re-materialize-on-resume gate (FR12a) re-clones and checks out the already-pushed story branch; "push at every stage boundary" is an explicit invariant so only uncommitted work is at risk.
- **Auth/secrets risk (multi-repo, multi-org):** a single global token can't span orgs and is a leak risk → per-run `credentialsRef` resolved from a secret backend, only the reference persisted, tokens redacted from traces/snapshots (NFR8).
- **Resource-leak risk:** orphaned per-run clones/sandboxes from hard kills → terminal-state teardown plus a TTL garbage collector (FR23).

> **System topology diagram:** A companion visual walkthrough exists alongside this PRD —
> [`prd.diagram.1.develop-story-workflow.md`](./prd.diagram.1.develop-story-workflow.md) (the
> stage sequence and the deterministic-vs-agent boundary; the mapping table and file layout here are
> the textual counterpart). A formal C4/flowchart can still be added at architecture time if the
> tracker adapter or resume flow needs a deeper view.

---

## Epic and Story Structure

### Complexity Assessment — 6/6 signals → multiple epics

| Signal | Present | Note |
| --- | --- | --- |
| Domain breadth | ✓ | git ops + 3-provider tracker + QA + agents + durability |
| Parallelism opportunity | ✓ | tool layer, tracker adapter, and agents build independently |
| Story volume | ✓ | well over 8 stories total |
| Dependency isolation | ✓ | E12 + E7/E8/E9 ship atop E6's provisioning; E7/E8/E9 parallel |
| Risk isolation | ✓ | workspace provisioning/security (E6), resume/durability and loops (E10/E11) are the high-risk areas, isolated |
| Timeline variance | ✓ | foundation first; tracker glue can lag the core pipeline |

Eight epics proposed, one per functional area. Cross-epic dependencies: **E6 (workspace provisioning &
multi-repo isolation) is the new outermost prerequisite** — every other epic operates on the per-run
clone E6 produces; **E12** is the pipeline spine atop E6; **E7, E8, E9** are the parallel stream built on
E6+E12; **E10** depends on E7+E9; **E11** depends on E6+E12+E10 (resume re-materialization layers on E6's
provisioning); **E13 (supervised execution & approvals) is optional/opt-in** and depends on **E12** (the
spine), **E10** (the loops/HALT points it gates, FR26), and **E11** (it reuses the suspend/resume +
audit machinery), and **reuses E8** (the tracker adapter) for optionally surfacing approval requests.

> **Epic numbering:** epics below are listed in **dependency / pipeline order** (the PRD’s original
> relative sequence); each header carries its **globally-unique number** from
> `docs/development/epic-registry.md`. Because global numbers track epic-doc **generation order**, not
> pipeline order, the headers are **non-sequential** (6 → 12 → 7 → 8 → 9 → 10 → 11 → 13). Mapping:
> Epic 0 → **6** (Workspace Provisioning & Multi-Repo Isolation), Epic 1 → **12** (Workflow Foundation
> & State Model), Epic 2 → **7** (Deterministic Tool Layer), Epic 3 → **8** (Tracker Integration
> Adapter), Epic 4 → **9** (Functional Agents), Epic 5 → **10** (Control Flow & Loops), Epic 6 → **11**
> (Resume, Durability & Observability), Epic 7 → **13** (Supervised Execution & Approvals). Story IDs
> follow their epic (e.g. relative Story 4.1 → **9.1**). Change Log rows above keep the relative
> numbers in effect when written.

### Epic 6 — Workspace Provisioning & Multi-Repo Isolation

The new spine prerequisite that makes the workflow operate on an arbitrary remote target repo: the
Run-Input Contract, the Phase -1 clone/checkout into a per-`runId` working dir (Mastra `Workspace` +
`LocalFilesystem` resolver), the pluggable sandbox, the `credentialsRef`→token resolver, the
re-materialize-on-resume gate, and working-dir/sandbox cleanup + GC.

### Epic 12 — Workflow Foundation & State Model

A gating spike that verifies the required Mastra operators against the installed `@mastra/core` (`^1.38.0`; verified 1.36.0 then **re-verified against 1.38.0 on 2026-06-04**, Story 12.5), the Mastra
workflow skeleton, the `stateSchema` port of the lock file, Phase-0 resolve as deterministic tools
(including the already-complete guard), and additive registration.

### Epic 7 — Deterministic Tool Layer

The shell-equivalent `createTool` set (branch, commit/push, status grep, artifact verification, cycle
counter, plan freshness, always-load context resolver, cleanup) — pure TypeScript, no agent.

### Epic 8 — Tracker Integration Adapter

Provider-agnostic `TrackerAdapter` + native GitHub/Jira/Bitbucket implementations, auto-detection,
retry + non-blocking semantics.

### Epic 9 — Functional Agents

The six functional agents and six structured-output analysis agents that replace the LLM sub-skills
and Explore subagents. Each functional agent's instructions encode the pipeline's autonomous
gate-answer defaults (FR19) so the workflow runs unattended.

### Epic 10 — Control Flow & Loops

Wire the spine: sequence, conditional review-skip, bounded develop loop with stall detection, bounded
QA loop with gate-exit/PR-diverged handling, lite-mode routing, HALT-with-snapshot on bound breach.

### Epic 11 — Resume, Durability & Observability

Native suspend/resume, snapshot persistence on the existing store, resume-detector + artifact
re-verification gate, interrupt mapping, and the audit-trail artifact.

### Epic 13 — Supervised Execution & Approvals (opt-in)

Optional human-in-the-loop layer: the `approvalGates` Run-Input field + an extensible gate registry, a
reusable step-`suspend()`/`resumeSchema` gate primitive (deny→`bail()`), the four shipped gates
(`review-clarifications` and `qa-clarifications` — the restored review and QA interviews, the latter
including waiver approval; `pre-finalise`; `on-halt`), the approval transport (Studio/`run.resume()`,
optional tracker-comment surface), and deny/abort teardown + resume-detector awareness. Default (no
gates) ⇒ fully autonomous (FR19) — the epic is strictly additive.

---

## Epic Details

> Story sequencing across all epics is risk-minimizing: foundation and deterministic tools land before
> any agent or loop wiring; the QA loop is wired only after both QA agents exist; resume/durability is
> last so it is layered onto a working linear pipeline. Each story includes Integration Verification
> (IV) so existing functionality is protected, and rollback notes for any shared-surface change.

### Epic 6 — Workspace Provisioning & Multi-Repo Isolation

> This epic is the new outermost prerequisite — it must land before any pipeline stage can run against
> a real target repo. Sequencing within the epic: contract + provisioning first, then sandbox + auth,
> then resume re-materialization and cleanup.

**Story 6.1 — Run-Input Contract + repo-URL parsing**
- As a framework operator, I want to start a run by naming a target repo + story + credentials reference, so that one Mastra service can drive any conforming GitHub/Bitbucket repo.
- **AC:** `inputSchema` carries `repoUrl`, `baseBranch` (default `develop`), `storyRef`, `credentialsRef`, optional `jiraBaseUrl`/`trackerOverride`; a deterministic parser derives `repoHost`/`repoOwner`/`repoName` from `repoUrl` and writes them to state; invalid `repoUrl` HALTs cleanly.
- **IV:** github.com, bitbucket.org, and an enterprise-host fixture each parse to the documented fields; existing workflows unaffected; `tsc --noEmit` clean.

**Story 6.2 — Phase -1 provisioning (clone into per-runId working dir)**
- **AC:** a `Workspace({ filesystem resolver, sandbox })` routes a per-`runId` working dir; the provision step clones `repoUrl`@`baseBranch` into it, writes `workingDir`/`provisioned` to state and `requestContext`, and **HALTs fast if the clone lacks a `docs/` tree** — before any branch/tracker side-effect. Wires the `repoRoot(requestContext)` re-rooting accessor (FR21).
- **IV:** a seed target-repo fixture clones and resolves `workingDir`; a repo without `docs/` HALTs; two concurrent runs get distinct working dirs (FR22).
- **Rollback:** provisioning is additive; on failure the partial working dir is removed by cleanup (Story 6.6).

**Story 6.3 — Pluggable per-run sandbox**
- **AC:** a sandbox abstraction binds to `workingDir` and carries `sandboxId`; `LocalSandbox` is the default (trusted repos); the interface allows a remote sandbox (E2B/Modal/Daytona/Blaxel) to be selected per run without code change (NFR9). All target-repo command execution (tests/build/install) goes through the sandbox, never the host process.
- **IV:** a fixture command runs in the sandbox bound to the clone; selecting a stub "remote" sandbox routes through the same interface; host process never execs target-repo code.

**Story 6.4 — GitAuth + credentials resolver**
- **AC:** `credentialsRef` resolves per-run to a scoped git credential (GitHub App installation token preferred; Bitbucket app-password / Jira API-token equivalents) used by clone + push, and to the tracker API token via `resolveTracker()`; only the reference is persisted; resolved secrets are redacted from traces/snapshots (NFR8); an env-namespace map is the MVP backend.
- **IV:** a fixture `credentialsRef` resolves to a token used for a (mocked) clone+push; the token never appears in state/snapshot/trace; a missing ref degrades to "log and continue" for non-blocking tracker calls (FR16).

**Story 6.5 — Re-materialize-on-resume gate**
- **AC:** before the resume-detector (FR13), a deterministic gate detects a missing/incomplete `workingDir` and re-runs Phase -1 — re-clone + `git fetch` + `git checkout state.storyBranch` — then re-attaches/re-provisions the sandbox (FR12a). Relies on the "push at every stage boundary" invariant.
- **IV:** killing a run mid-develop and resuming in a fresh process reconstructs `workingDir` from `origin` and continues from the correct stage in <2s warm (NFR3); a deleted artifact still forces idempotent stage re-run (composes with Story 11.3).

**Story 6.6 — Working-dir / sandbox cleanup + orphan GC**
- **AC:** `options.onFinish`/`onError` remove the per-run working dir and tear down the sandbox on **clean completion** and on a gate **deny/abort**, but **NOT** on suspend **or on HALT/escalation** (D2 — a halt preserves its snapshot and leaves the working dir for re-materialization, FR23); an out-of-band TTL sweeper GCs orphaned working dirs/sandboxes left by hard kills, without deleting a preserved halt/suspend snapshot before its retention TTL (FR23).
- **IV:** a clean completion leaves no working dir and no live sandbox; a suspended **and** a HALTed run each leave the working dir/snapshot intact for re-materialization/resume; an aged orphan dir is swept; the snapshot survives the filesystem sweep.

### Epic 12 — Workflow Foundation & State Model

**Story 12.5 — Mastra operator/API verification spike (run first) — ✅ VERIFIED 2026-05-30**
- As a workflow author, I want every Mastra primitive this design depends on verified against the installed `@mastra/core`, so that the composition is built on confirmed APIs rather than skill-text assumptions.
- **Context:** no workflow exists in this repo yet, so `.branch()`, `.dountil()`, `.map()`, native `suspend()`/`run.resume()`, `stateSchema`/`setState()`, and agent `structuredOutput` had not been exercised here — hence the gating spike before any composition is built.
- **AC:** ✅ Verified against **1.36.0** (2026-05-30) and ✅ **re-verified against installed `1.38.0` (2026-06-04)** — all of `.branch`, `.dountil`/`.dowhile`, `.map`, `.parallel`/`.foreach`, `.then`/`.commit`/`.sleep`, `suspend`/`run.resume`/`resumeSchema`/`bail`, `stateSchema`/`setState`/`getStepResult`, agent `structuredOutput`, and `options.onError`/`onFinish` confirmed present and compatibly shaped in 1.38.0; the `@mastra/core/workspace` subpath still exports the three load-bearing **values** `Workspace`/`LocalFilesystem`/`LocalSandbox` (`WorkspaceFilesystem` is type-only and `WorkspaceFilesystemResolver` is not re-exported from the subpath barrel — the resolver is supplied structurally as an inline `({ requestContext }) => new LocalFilesystem(…)` function, so no named import is required; Review #6). Implementation clarifications: (1) loop caps live in step+exit-condition code (no `.dountil maxIterations`); (2) `structuredOutput` results are read via `await result.object` (confirmed unchanged in 1.38.0); (3) **API drift caught by the re-run — runs are now created via `workflow.createRun()` (async, returns `Promise<Run>`), `createRunAsync()` was removed/renamed in 1.38.0**; (4) `.branch` conditions written mutually exclusive.
- **IV:** spike code removed/quarantined; no change to existing registrations. ✅ **Re-verification complete (2026-06-04):** the operator/export check was re-run against installed `@mastra/core 1.38.0` — all required operators and the workspace exports are present and compatibly shaped. One API drift was caught and folded into the AC and Integration Approach: `createRunAsync()` → `workflow.createRun()` (async). `structuredOutput`→`await result.object` confirmed unchanged. The dependency stays at `^1.38.0`; re-run this check again on any future bump.
- **Follow-up (multi-repo primitives — exports confirmed present, runtime shape pending):** the remote-repo reframing (v1.4) adds primitives the original spike did not cover — `Workspace`, the `filesystem` resolver (per-`requestContext` `LocalFilesystem` basePath routing), `LocalSandbox`/the sandbox interface, and `requestContext` threading through steps/tools. A presence check against installed `1.38.0` (re-confirmed 2026-06-04, previously `1.36.0`) confirms the `@mastra/core/workspace` subpath exports the three load-bearing **values** `Workspace`, `LocalFilesystem`, and `LocalSandbox`, and that the constructor accepts a `filesystem` that may be either a filesystem instance or a per-`requestContext` resolver function. **Caveat (Review #6):** `WorkspaceFilesystem` is a **type-only** export and `WorkspaceFilesystemResolver` is **not re-exported** from the `workspace/index.d.ts` barrel — so neither can be imported *by name* from `@mastra/core/workspace`. This does not affect the design: the resolver is supplied structurally as an inline `({ requestContext }) => new LocalFilesystem({ basePath: … })` function (no named type import needed). The architect should type the resolver structurally rather than reaching for a `WorkspaceFilesystemResolver` import. The **runtime shape/behaviour** (resolver invocation timing, sandbox lifecycle, `requestContext` propagation across suspend/resume) MUST still be verified by extending this spike in Epic 6 before implementation — the workspace API surface is less battle-tested than the core workflow operators, and remote sandboxes (E2B/Modal/Daytona/Blaxel) are separate, not-yet-installed packages.

**Story 12.1 — Workflow skeleton + state schema**
- As a workflow author, I want a `developStoryWorkflow` skeleton with the ported `stateSchema`, so that subsequent stories attach steps to a typed spine.
- **AC:** `createWorkflow(...)` with input/output/`stateSchema` defined per the State Model (including the repo/workspace fields and the Run-Input Contract `inputSchema`) and `.commit()` called; placeholder no-op steps for Phase -1, Phase 0, and all 8 stages; workflow appears in Mastra Studio.
- **IV1:** the existing `weatherAgent` registration and the composite-store / `PinoLogger` / `Observability` / `MastraEditor` composition still load and run unchanged (the new `developStoryWorkflow` is the first registered workflow — there are currently none). **IV2:** `tsc --noEmit` clean. **IV3:** Studio renders the step graph.
- **Rollback:** remove the registration line in `index.ts`; no shared state touched.

**Story 12.2 — Phase-0 resolve tools (story-ref → absolute file + epic/story IDs + epic branch)**
- **Depends on Epic 6** (runs against the per-run clone produced by Phase -1).
- **AC:** deterministic tool resolves path/dir/bare-filename/issue-number/Jira-key to an absolute story file **inside `state.workingDir`** (all `grep -rl docs/`, epic/story globs, and `PRD_ROOT`/`ARCH_ROOT` resolution rooted at the clone, FR21) and derives `storyId`, `storyDir`, `epicBranch`; halts cleanly if unresolved; HALTs if the parent epic file cannot be located; and **halts before any branch/tracker side-effect if the resolved story is at a terminal/already-complete status (`Ready for Review`, `accepted`, or `cancelled`) (FR2)**; also HALTs if the story lacks an `epic:` frontmatter field (R3-9) and HALTs on any status outside the recognized lifecycle enum (`Draft`/`Planned`/`Ready for Development`/`In Progress`/`Ready for Review`/`Accepted`/`Cancelled`) (R3-2); a **`Planned`** story is recognized and routed like `Draft` (review runs), not halted.
- **IV:** runs against a seed story fixture inside a cloned-repo fixture; no write side-effects; an `accepted`-status fixture halts at resolve; a `Planned`-status fixture proceeds (routed to review, not halted); resolution never reads the framework repo's own `docs/`.

**Story 12.3 — Lite-mode detection tool**
- **AC:** tool sets `state.pipelineMode` from risk level, task count, and module breadth, matching the skill's three-condition rule — `lite` only when `risk_level` low/absent **AND** `< 3` Tasks **AND** single-module scope; `standard` if any condition fails (FR3); also emits a stored `hasSuccessCriteriaTable` signal consumed by the FR17 traceability-mapper gate (R3-24).
- **IV:** lite and standard fixtures produce the documented mode; a fixture that meets two of three conditions resolves to `standard`.

**Story 12.4 — Additive registration**
- **AC:** workflow + (later) agents/tools registered additively in `index.ts`; CR1/NFR5 verified.

### Epic 7 — Deterministic Tool Layer

> Every tool in this epic takes the per-run **`workingDir`/`repoRoot` from `requestContext`** (FR21) and
> runs git with `cwd: workingDir` (or in the bound sandbox) — never the framework cwd. Depends on Epic 6.

**Story 7.1 — Branch tool (guarded epic-branch ensure + story-branch create).** AC: idempotent create/checkout in the clone per `git-strategy.md`/CR5 — epic branch `feature/epic.{n}.{name}` from `baseBranch` (the integration/`develop` branch, not hard-coded `develop`); story branch `feature/story.{epic}.{story}.{name}` (matching the story filename) from the epic branch; story branches never based on `develop`; safe under a pre-existing branch; returns branch name to state. IV: re-run is a no-op; existing branches untouched; epic branch uses the `feature/epic.*` prefix (not the legacy `epic/epic.*`). Rollback: branch deletion is manual and documented.

**Story 7.2 — Commit & push tool.** AC: stages intended changes with report exclusion, commits with a Conventional-Commit message per `git-strategy.md`/CR5 (`<type>(<scope>): <description>`, allowed type set), pushes to `origin` using the `GitAuth`-resolved credential (Story 6.4); returns commit hash. IV: dry-run path verified on a scratch branch in a cloned-repo fixture; commit message validates against the Conventional-Commit format.

**Story 7.3 — Status & artifact-verification tools.** AC: read story status; assert existence of review/qa/gate/dod artifacts under `workingDir`, matched by the canonical `story.{epic}.{story}.{type}.{num}.{name}.{ext}` patterns of CR6 (`.qa.{num}.…md`, `.gate.{num}.…yml`, `.dod.{num}.…md`); used by skip and resume gates.

**Story 7.4 — QA-cycle counter + plan-freshness tools.** AC: reconstruct cycle count from artifacts in the clone (counting the incrementing `{num}` in the CR6 `.qa.{num}.`/`.gate.{num}.` artifact names); compare plan vs story mtime (a still-stale plan after the single re-discovery retry proceeds with the latest plan and logs a warning — no loop, no HALT, R3-22). IV: counts match a multi-cycle fixture.

**Story 7.5 — Always-load context resolver (FR20).** AC: deterministic tool reads the `devLoadAlwaysFiles` list from the **clone's** `skills-config.yaml` (or falls back to the three `docs/architecture/concepts/` defaults resolved inside the clone), returns the existing files' contents for prepending to the develop agent, and logs+skips any missing file without throwing. IV: missing-file and configured-list fixtures both resolve without error; existing workflows unaffected.

> No story in this epic modifies existing behavior — additions only; IV per story is "existing
> workflows unaffected; `tsc --noEmit` clean." No lock-file tool is built (FR22).

### Epic 8 — Tracker Integration Adapter

**Story 8.1 — `TrackerAdapter` interface + `resolveTracker()` auto-detection.** AC: interface defined; provider chosen from the **input `repoUrl` host + per-run `jiraBaseUrl`** (FR15/CR4 — not the local `git remote`), honoring `trackerOverride`; resolves the provider token from `credentialsRef` (Story 6.4). IV: detection unit-tested for each provider/host fixture; **rollback:** detection defaults to "no tracker / log only."

**Story 8.2 — GitHub implementation (octokit REST + GraphQL Projects).** AC: post/transition/setPriority/openPR/postPRComment/closeIssue + board moves implemented using `repoOwner`/`repoName` from state (board number from the clone's `project.yml`; an absent or failed board move emits an operator-facing PR/issue warning comment — **not** a silent skip — and matches the "Done" option case-insensitively, R3-7); consequential transitions are post-condition-verified via the poller and retried once before warning (R3-4); all `withRetry` + non-blocking. IV: a forced failure logs and returns without throwing (FR16/NFR2); a no-board fixture posts the warning comment rather than silently skipping.

**Story 8.3 — Jira implementation (REST + ADF + transitions).** AC: comment/transition/setPriority with ADF rendering; `transitionStatus` takes an **ordered candidate list** and selects the first available transition (PR-open `["In Review","Code Review","Ready for Review"]`; finalise `["Done","Closed","Resolved"]`), **logging-and-skipping with no fallback** when none match (port of `jira-transition-protocol.md`, FR14). IV: a fixture whose only available transition is unrelated leaves the issue unchanged (no fallback); failure is non-blocking.

**Story 8.4 — Bitbucket implementation (REST v2 PRs).** AC: openPR/postPRComment via `fetch`. IV: failure is non-blocking.

**Story 8.5 — Wire adapter calls into stages (non-blocking).** AC: each stage's tracker side-effects invoked through the adapter; pipeline proceeds on any tracker error. IV: end-to-end run with tracker creds absent completes successfully.

### Epic 9 — Functional Agents

**Story 9.1 — `reviewAgent`** (ported review-story instructions + status-tools). AC: produces a review artifact, **applies the critical + important corrections to the story document itself**, and promotes the story **`Draft → Ready for Development`** (writing both frontmatter `status: ready-for-development` and body `Status: Ready for Development`); encodes the review-story autonomous sub-gate defaults (apply all critical + important fixes = yes; update status = yes) but surfaces a HALT signal on a `NEEDS REVISION` / `REQUIRES REWORK` outcome and on any un-promoted (still-Draft) outcome (FR5/FR19). The stage's output is a corrected, promoted story — not merely a report. The agent MUST also expose a **structured-clarifications output** — an array of `{ question, header, options: { label, description }[] }` mirroring the source skills' QP1–QP3 batches — which the optional `review-clarifications` gate (FR27/Story 13.7) surfaces via `suspend()`; the output is produced regardless but only suspended-on when the gate is active. IV: a Draft fixture is promoted; a needs-revision fixture halts; a fixture with an ambiguous AC yields ≥1 structured clarification.

**Story 9.2 — `developAgent`** (ported develop instructions + edit/test tools). AC: edits code toward acceptance criteria and reports task completion + test status; **its edit/test tools operate in the sandbox bound to `workingDir`, never the host process (NFR9)**; is invoked on the first iteration with the surface map, any discovered plan file, and the always-load context set (FR6/FR20). Its writes to the **story document** are confined to the restricted surface of FR6 — Tasks/Subtasks checkboxes, Dev Agent Record, and Status only; ACs/Dev Notes/Testing are read-only to develop. Any coverage gate it enforces is read from the target repo's config, not hard-coded (FR6). IV: invoked from a harness against a fixture story in a cloned-repo fixture; produces edits + test status in the sandbox; the agent leaves the story's AC/Dev-Notes/Testing sections byte-for-byte unchanged; host never execs target-repo code; existing workflows unaffected.

**Story 9.3 — `qaStoryAgent`** (ported qa-story) + **Story 9.4 — `qaFixAgent`** (ported qa-fix). AC: qaStory emits a gate result **as a `structuredOutput` object conforming to the QA gate-file schema** (`gate ∈ {PASS,CONCERNS,FAIL,WAIVED}`, `status_reason`, `top_issues[]`, `quality_score`, `nfr_validation`, `evidence.trace`, `waiver{active,reason,approver}` — see *Integration Approach → QA gate-file schema*), persisted as `story.{epic}.{story}.gate.{num}.{name}.yml`; qaFix applies targeted fixes per the gate. Both run their tools (tests/edits) in the sandbox bound to `workingDir` (NFR9). Both MUST also expose a **structured-clarifications output** (same `{ question, header, options }[]` shape as Story 9.1) covering the source's QA human-decision points — qaStory: Phase-1 risk-context and ambiguous-gate questions (severity, waiver, priority); qaFix: Step-2a fix-approach ambiguity — which the optional `qa-clarifications` gate (FR28/Story 13.8) surfaces via `suspend()`; the output is produced regardless but only suspended-on when the gate is active. The qaStory gate result MUST also carry the deterministic-clarity signal the gate uses to decide whether to pause.

**Story 9.5 — `finaliseAgent`** + **Story 9.6 — `commitAgent`.** AC: finalise verifies DoD across the **five dimensions of FR10** — AC-traceability, security, compliance, docs/changelog, NFR validation — each fanned out as an independent structured check (the first four are ports of `finalise-dod-{ac,security,compliance,docs}-prompt`; the fifth, NFR validation, is a deliberate **new** independent fan-out — an enhancement over the source, which carries NFR over from the QA gate rather than fanning it out, FR10), and accepts **only when all dimensions pass AND the latest QA gate is `PASS` or `WAIVED`** (a `FAIL` gate or any DoD gap halts with gaps listed). On acceptance it posts the full Definition-of-Done body as a PR comment in **both** lite and standard modes — as a **marker-keyed idempotent upsert** (edit-in-place on re-finalise, never duplicate; FR10) — and **re-points the tracker issue's Document link to the durable branch** before the tracker close/transition (FR10); on acceptance it also writes `completed_date`, refreshes `updated`, and ensures `pr_number` in frontmatter (R3-11), **post-condition-verifies** that the close/transition reached `CLOSED`/`Done` and the board column is `Done` via the poller (retry once then warn — R3-4), and emits an operator-facing warning comment on a failed/absent board move (R3-7); for Jira the durable re-point is the sync that also drives the `accepted → Done` transition, with the MCP transition a fallback (R3-10). Commit crafts a Conventional-Commit message per `git-strategy.md`/CR5. IV: a complete-DoD + PASS-gate fixture is accepted, a marked PR comment is posted (and a second finalise edits rather than duplicates it), and the issue's Document link points at the durable branch (not the feature branch); a DoD-gap fixture and a `FAIL`-gate fixture both halt without accepting.

**Story 9.7 — Analysis agents (structured output).** AC: surface-map, loop-audit, test-triage, traceability-mapper, tracker-poll, resume-detector each return zod-validated objects; loop-audit returns `{status, completed, total, lastCommitHash}` and defines its caller-failure contract — an **initial** audit parse failure falls back to deterministic inline checkbox/commit counting, a **per-iteration** parse failure **HALTs** (no silent fallback — it drives stall detection, R3-12); test-triage biases to "real" when uncertain, returns `counts{real,flaky,unrelated}` plus per-failure `{classification, file, line, reason}`, caps its output at ≤10 failure bullets with a `truncated_count` overflow field, and emits the `next_file` hint the develop three-strikes escalation uses (FR7/R3-18); resume-detector returns its recommended stage plus a `blockingIssues[]` field whose non-emptiness halts the resume (FR13). A seventh analysis agent — the **PR-body summariser** — reads the branch diff (out-of-band, not into orchestration context) and returns the PR description as a markdown string per the `git-strategy.md` template with `Closes #N` (FR8). IV: each agent returns schema-valid output (the summariser, a non-empty templated body).

> IV for the epic: each functional-agent story (9.1–9.6) carries its own IV as noted above — the
> agent's artifact/status side-effect is produced from a throwaway harness and existing workflows
> remain unaffected (`tsc --noEmit` clean). Each analysis agent returns schema-valid output. No agent
> is given the deterministic tracker/commit tools as agent-callable (side-effects stay deterministic).

### Epic 10 — Control Flow & Loops

**Story 10.1 — Linear `.then()` wiring of Phase -1 → Phase 0 → stages 1→8** using the Epic-0 provisioning, Epic-2 tools, and Epic-4 agents. AC: a happy-path story runs end-to-end against a cloned target-repo fixture; every step reads `workingDir` from state. IV: artifacts (in the clone) match the original pipeline's outputs; a PR is opened against the target remote.

**Story 10.2 — Conditional review-skip via `.branch()`.** AC: already-reviewed story skips the review agent; Draft runs it; the two branch conditions are mutually exclusive (`.branch` runs every matching branch). IV: both paths covered by fixtures; no fixture triggers both branches.

**Story 10.3 — Bounded develop loop (`.dountil`, MAX_ITER=5) + stall detection.** AC: loop exits on `Ready for Review` **or `accepted`** (any other status HALTs and is logged — R3-1); halts at iteration 5; halts on no-progress (forward progress = checkbox-count increased **OR** `lastCommitHash` changed) between iterations, appending a remaining-work entry to the report each iteration (R3-13/R3-25); **within an iteration, repeated test failures follow the three-strikes escalation of FR7 (analyse → re-approach via `next_file` → HALT with documented blocker)**; first iteration passes the surface map, plan file, and always-load context to the develop agent (FR6/FR20), later iterations pass only resume context. IV: a never-completing story halts at exactly 5 (NFR1); a story whose tests fail three times in one iteration halts with a documented blocker; first-iteration context injection verified. **Rollback:** loop cap is a constant; lowering it is a one-line change.

**Story 10.4 — Bounded QA loop (`.dountil`, ≤5 cycles).** AC: exit **only on a `PASS` gate with empty `top_issues`** (or `WAIVED` with `waiver.active == true` + documented reason/approver — the enum alone never exits, R3-19); a `PASS`-with-`top_issues`, `CONCERNS`, or `FAIL` gate runs qa-fix → commit/push (qa-fix commits **exclude** the in-progress implementation report — R3-5) → re-review (qa-fix moves status `Ready for Review → In Progress`, FR9); empty-diff → halt ("unfixable"); PR-diverged (confirmed `MERGED`/`CLOSED`) → halt, while a **null/indeterminate** post-fix PR state re-polls once then proceeds optimistically as OPEN (R3-8); **findings-truncated (`truncated_count > 0`) → unconditional halt** ("issues exceed one-pass capacity") even when autonomous; escalation artifact at cycle limit. IV: a never-passing gate halts at 5 cycles with an escalation artifact; a truncated-findings fixture halts immediately with the one-pass-capacity escalation.

**Story 10.5 — Lite-mode routing.** AC: lite mode skips the traceability mapper and directs qaStory to direct-tools-only; the mapper runs **only** in standard mode AND when the story has an AC section with `> 2` ACs (FR17); finalise/commit still run. IV: lite fixture skips the mapper; a standard fixture with `> 2` ACs runs it; a standard fixture with ≤2 ACs (or no AC section) skips it.

### Epic 11 — Resume, Durability & Observability

**Story 11.1 — Snapshot persistence on existing LibSQL store.** AC: runs persist snapshots without altering existing tables (CR2/NFR6). IV: existing workflows still run; snapshot row written.

**Story 11.2 — `suspend()` / `run.resume()` round-trip.** AC: a run suspended mid-develop resumes from the correct stage with state intact (FR12); resume composes with the re-materialize gate (Story 6.5) so a cold-process resume reconstructs `workingDir` from `origin` first. IV: kill-and-resume in a fresh process restores state and working tree; continues in <2s warm (NFR3).

**Story 11.3 — Resume-detector + artifact re-verification gate.** AC: resume-detector recommends a stage and emits `blockingIssues[]` — **a non-empty list HALTs the resume for manual resolution** (FR13) before any stage runs; otherwise a deterministic gate re-verifies completed-stage artifacts **in the re-materialized clone** against the Resume Artifact Contract before skipping (stage-2's proof is the `Ready for Development` status promotion, confirmed by the `story.{epic}.{story}.review.{n}.{name}.md` report the orchestrated validate-and-apply review now reliably writes — R2-1/FR5); missing artifact re-runs that (idempotent) stage; a **preserved halt snapshot** (D2/FR26, gate unset) is recognized as a halted run and offered as resume-from-halt-step vs start-fresh (a port of the skill's `last-halt.json`). The detector also emits `deltasSincePause[]` — artifacts edited since their owning stage completed — surfaced to the operator/report before any completed stage is skipped (R3-15); a failed proof for a stage **earlier** than the recommended resume stage is a blocking HALT, not a silent re-run (R3-16); and completed-stage analysis-agent outputs are restored from the snapshot, never re-dispatched (R3-26). IV: deleting a stage artifact forces its re-run on resume; a HALTed-then-reinvoked run offers resume-from-halt-step; an externally-edited completed-stage artifact is surfaced as a delta before skip.

**Story 11.4 — Audit-trail report (committed file) + `onError`/`onFinish`.** AC: a deterministic tool creates and **incrementally appends to** a co-located `story.{epic}.{story}.implementation.{N}.md` report at each stage transition (decisions, issues, QA-cycle history, pipeline-progress rows), with its path in `state.reportPath`; lifecycle callbacks finalise terminal status; the partial report is excluded from the create-pr step's commit (FR8) and the completed report is committed by the commit stage (FR11), so it lands in the PR. Before emitting completion, the commit stage asserts the terminal report has a **non-placeholder Finished timestamp**, a Final Status of `Completed`/`Accepted`, and **no `⏳ Pending` Pipeline-Progress rows** (R3-23), and cleans any per-iteration test-output scratch (R3-28 — moot under Mastra step-scoped state, but asserted). IV: a forced failure still produces a finalised report file and a clean snapshot/state; a run never completes with an unfinalised (placeholder-timestamp / pending-row) report.

### Epic 13 — Supervised Execution & Approvals (opt-in)

> This epic is **optional and strictly additive** — every story preserves FR19 when no gate is
> configured. It depends on E12 (spine), E10 (the loops/HALT points it gates), and E11 (it reuses the
> suspend/resume + audit machinery), and reuses E8 (tracker) for optional approval surfacing.
> Sequencing within the epic: input/registry + the generic gate primitive first, then the concrete
> gates (`review-clarifications`, `qa-clarifications`, `pre-finalise`, `on-halt`), then transport, then
> the deny/teardown + resume-detector wiring.

**Story 13.1 — `approvalGates` input + gate registry + State fields**
- As a framework operator, I want to opt a run into approval gates, so that I can supervise high-consequence steps without losing the autonomous default for everything else.
- **AC:** `inputSchema` carries `approvalGates: enum('review-clarifications','qa-clarifications','pre-finalise','on-halt')[]` (default `[]`); the State Model approval fields (`approvalGates`, `suspendedFor`, `pendingApproval`, `approvalLog`) are added; a gate registry maps each gate name → the stage that owns it; an empty/absent `approvalGates` takes **no** approval path (FR19 preserved).
- **IV:** a default run (no gates) takes no suspend-for-approval path and matches the autonomous baseline; `tsc --noEmit` clean; existing workflows unaffected.

**Story 13.2 — Step-suspend gate primitive (`resumeSchema` + resume + deny→`bail`)**
- **AC:** a reusable wrapper that, when a gate is active, calls `suspend(payload, { resumeLabel })`, sets `state.suspendedFor='approval'` and `state.pendingApproval`, validates `resumeData` against the step `resumeSchema` (`{ decision, note? }`), proceeds on approve/continue, and `bail()`/HALTs + tears down (FR23) on deny/abort; the decision is appended to `state.approvalLog` (FR24).
- **IV:** approve and deny fixtures both round-trip through `suspend()`→`run.resume({ step, resumeData })`; the pause composes with FR12a/FR23 — the working dir is left intact, may be TTL-swept, and re-materializes from `origin` on resume (NFR10).

**Story 13.3 — Pre-finalise gate (FR25)**
- **AC:** with `pre-finalise` set, the finalise stage (FR10) suspends **before** accept / DoD-PR-comment / tracker-close, with the DoD summary + PR URL in the suspend payload; approve ⇒ the full FR10 path; deny ⇒ HALT with the story un-accepted and **no** tracker side-effect.
- **IV:** an approve fixture accepts the story and posts the DoD comment; a deny fixture leaves the story un-accepted and the tracker untouched.

**Story 13.4 — HALT/escalation → suspend-for-decision (FR26)**
- **AC:** with `on-halt` set, the develop-loop cap (FR6), the QA-loop cap (FR9), the alignment-mismatch gate and the high-risk gate (FR19) suspend for a `continue`/`abort`/`override` decision instead of terminating; the escalation artifact is still written and attached to the suspend payload.
- **IV:** a never-passing-QA fixture suspends at cycle 5 (instead of terminating) and resumes per the decision; a gate-unset fixture still terminates at the bound (NFR1 intact either way).

**Story 13.5 — Approval transport + audit**
- **AC:** a suspended run surfaces its request via Mastra Studio (suspended-run UI) and programmatic `run.resume()` (MVP); **optionally** the Epic 8 `TrackerAdapter` posts the request as a PR/issue comment (non-blocking, FR16); the decision (and identity where the transport supplies it) is recorded in the audit report (NFR7) and `state.approvalLog` with no secret leakage (NFR8/NFR10).
- **IV:** a suspended run is resumable from Studio and `run.resume()`; the decision appears in the report; the resolved token never appears in state/snapshot/trace. *(Verify the exact `mastra api` resume verb — and the suspend→resume round-trip — in the Story 12.5 spike follow-up before relying on a CLI resume.)*

**Story 13.6 — Deny/abort teardown + resume-detector awareness**
- **AC:** deny/abort → `bail()` + FR23 clean teardown (working dir removed, sandbox torn down); the resume-detector (FR13) distinguishes an approval suspend (`suspendedFor='approval'` → re-present the pending approval) from a durability suspend (`'durability'` → continue silently).
- **IV:** a deny leaves no working dir and no live sandbox; an approval-suspended run, resumed in a fresh process, re-materializes the clone (FR12a) and then re-presents the pending approval rather than skipping it.

**Story 13.7 — Review-clarifications gate (restores the review interview, FR27)**
- As a reviewer, I want the workflow to ask me the same clarifying questions the interactive review skills ask (QP1–QP3), so that ambiguities/conflicts/gaps are resolved before development burns iterations on a wrong assumption.
- **AC:** with `review-clarifications` set, the review stage (FR5) has the `reviewAgent` (Story 9.1) emit clarifications as **structured output** (`{ question, header, options: { label, description }[] }[]`, ≤3 batches of 1–4, preserving the source QP1→QP2→QP3 grouping); the stage `suspend()`s with the questions payload; the human's answers (`resumeData`, `resumeSchema`-validated) feed the review recommendations/doc edits and the develop stage context (FR6); a clean document (zero questions) proceeds **without** suspending; answers are recorded in `approvalLog` + the audit report (NFR7/NFR10). With the gate unset, the review stage runs fully autonomously (FR19).
- **IV:** a story fixture with an ambiguous AC suspends with ≥1 batched question and, on answer, the resolved decision appears in the review report and is visible to the develop agent; a clean-doc fixture does not suspend; a default run (no gate) takes the autonomous review path unchanged.
- **Note:** `reviewAgent` (Story 9.1) gains the structured-clarifications output mode this gate consumes; that output is produced regardless but only surfaced (suspended on) when the gate is active.

**Story 13.8 — QA-clarifications gate (restores the QA-loop interview + waiver approval, FR28)**
- As a QA reviewer, I want the workflow to ask me the QA-loop's human-decision questions (risk context, severity/waiver/priority, fix approach) the source pauses for, so that gate calls and fixes reflect my judgment instead of the agent's defaults — and so a waiver is a real, attributable human approval.
- **AC:** with `qa-clarifications` set, the QA loop (FR9) surfaces the `qaStoryAgent`/`qaFixAgent` structured clarifications (Stories 9.3/9.4) via `suspend()` at the three source points — qa-story Phase-1 risk-context (pre-strategy), qa-gate ambiguous-gate (severity / **waiver** / priority), qa-fix Step-2a approach ambiguity; answers (`resumeData`) feed the gate decision and the fix implementation. A **waiver** resume yields `WAIVED` **only** with an approver identity + reason, persisted in `approvalLog` + the audit report (NFR10); absent them the waiver is rejected and the gate stands. A deterministically-clear gate / no-ambiguity cycle proceeds **without** suspending. The gate is orthogonal to `on-halt` (FR26) and composes with it. With the gate unset, the QA loop runs fully autonomously (FR9/FR19).
- **IV:** a fixture with a HIGH-severity issue suspends at the gate and, on a waiver resume (approver+reason), records `WAIVED` with the approver in the report and exits the loop; a waiver resume *without* approver/reason is rejected and the gate stays FAIL; an ambiguous qa-fix fixture suspends for approach choice and applies the chosen option; a clean PASS fixture does not suspend; a default run (no gate) takes the autonomous QA path unchanged.
- **Note:** `qaStoryAgent`/`qaFixAgent` (Stories 9.3/9.4) gain the structured-clarifications + gate-clarity signal this gate consumes.

---

## Checklist Results

_Validated by `pm-checklist` (comprehensive mode) — **re-run against v1.20 on 2026-06-04** (Review #6),
plus the four brownfield requirement-quality checks (measurability, implementation-leakage, traceability,
SMART NFRs). The earlier run was against v1.13; the v1.20 re-run found **no category verdict flips** and
**re-assessed the Epic 13 / FR24–FR28 supervised-execution layer** (not present at v1.13) as complete,
testable, and strictly additive. The "READY FOR ARCHITECT" verdict **holds at v1.20**. The three standing
quality items (business KPIs, explicit MVP-validation statement, delivery timeline) carry forward
unaddressed but remain non-blocking — see `prd.develop-story-workflow.review.6.checklist-refresh-accuracy.md`._

### Executive Summary

- **Overall PRD completeness:** ~93% (technical brownfield enhancement; user-research / UX / market
  categories are **N/A by design** — a headless workflow with no UI surface and an internal "framework
  operator" as the sole user).
- **MVP scope appropriateness:** **Just Right** — the spine is the 8-stage pipeline + Phase -1; the
  Out-of-Scope section actively cuts epic-merge, non-story branch lanes, tracker-issue creation, the
  eval harness, the sprint-review artifact, hardened untrusted-repo isolation, and tool-level approval.
- **Readiness for architecture phase:** **Ready** — the integration-focused Architect Prompt is written,
  the load-bearing Mastra operators are verified against the installed `^1.38.0` (Story 12.5,
  re-verified 2026-06-04; one drift folded in — `createRunAsync()`→`createRun()`), and all locked
  decisions are recorded.
- **Most critical gaps:** (1) no quantified **business success metrics / KPIs** (only engineering NFRs
  are measurable); (2) **MVP validation / learning goals / timeline** are implicit in per-story IVs
  rather than stated; (3) **deliberate implementation-leakage** — FRs name specific Mastra operators/APIs
  (acceptable for a faithful port with locked tech decisions, but called out so the architect treats them
  as verified constraints, not accidental over-specification).

### Category Analysis

| Category | Status | Notes |
| --- | --- | --- |
| 1. Problem Definition & Context | **PARTIAL** | Problem/why/who clear (Background Context); no quantified business KPIs or success-metric baselines (1.2). User-research (1.3) **N/A** — internal tooling, implicit operator persona. |
| 2. MVP Scope Definition | **PASS** | Strong explicit Out-of-Scope + future-enhancement rationale; MVP-validation approach (2.3) is implicit in IVs/fixtures rather than a stated section. |
| 3. User Experience Requirements | **N/A** | Headless workflow, explicitly no UI (Studio/`mastra api` form is the only surface); no user journeys/usability/UI to specify. |
| 4. Functional Requirements | **PASS** | FR0–FR28 complete, testable, dependency-aware; ACs + IVs per story with local fixture testability. Minor: intentional WHAT/HOW blending (see implementation-leakage). |
| 5. Non-Functional Requirements | **PASS** | Performance (NFR1/3), security (NFR8/9), reliability (NFR2, FR12/12a/16/23), and technical constraints (CR1–CR6) all covered. Throughput/load N/A (per-run framework). |
| 6. Epic & Story Structure | **PASS** | 8 epics per functional area, dependencies mapped; first epics (E6 provisioning + E12 foundation/spike/registration) establish scaffolding and local testability early. |
| 7. Technical Guidance | **PASS** | Integration Approach + Architect Prompt + Risk Assessment; locked decisions and trade-offs recorded; high-risk areas (workspace API, resume, sandbox) flagged for architectural deep-dive. |
| 8. Cross-Functional Requirements | **PASS** | Data = zod `stateSchema` + LibSQL snapshots + TTL retention; integration = the 3-provider tracker adapter; operations = Deployment & Operations section. No traditional relational entities. |
| 9. Clarity & Communication | **PASS** | Well-structured, consistent terminology, versioned change log. A companion visual walkthrough (`prd.diagram.1.develop-story-workflow.md`) accompanies the PRD; a formal C4 can follow at architecture time. Minor: single author; no formal approval process (9.2). |

### Brownfield Requirement-Quality Checks

| Check | Verdict |
| --- | --- |
| **Measurability** | NFRs are measurable (≤5 iters/cycles, <2s warm resume, ≤3 retries @ 1s/2s/4s, `tsc --noEmit` clean). **Gap:** no quantified *business* success metric — acceptable for an internal-tooling port, flagged as HIGH. |
| **Implementation-leakage** | Present and **deliberate** — FRs cite `.dountil`/`suspend()`/`structuredOutput`/`Workspace` etc. Justified: a faithful port onto a locked, version-pinned framework. Architect should read these as verified constraints. |
| **Traceability** | **Strong** — goals → FRs → stories → CRs are cross-referenced bidirectionally; every FR has an owning epic/story; CR5/CR6 are cited at each functional expression. |
| **SMART NFRs** | NFR1/2/3 are specific+measurable+time/where-bound; NFR4/5/6 are binary-testable; NFR7–10 are testable via fixtures (audit-report shape, redaction, sandbox isolation, approval-log contents). |

### Top Issues by Priority

**BLOCKERS:** none.

**HIGH (should fix for quality, can proceed in parallel):**
- Add quantified success metrics / KPIs to Goals (e.g. unattended-completion rate, mean wall-clock per
  story, human-touch rate with gates off) so post-ship value is measurable (Category 1.2).

**MEDIUM (would improve clarity):**
- Make the MVP-validation approach explicit — promote the per-story IVs into a short "how we know the
  MVP works" statement with learning goals (Category 2.3).
- State a rough delivery sequence/timeline expectation across the 8 epics (Category 2.3 / 9).

**LOW (nice to have):**
- Note an approval/sign-off process and any second reviewer (Category 9.2).
- Consider adding the C4/flowchart at architecture time if the tracker-adapter or resume flow needs it
  (already conditionally deferred).

### Final Decision

**READY FOR ARCHITECT.** The PRD is comprehensive, well-structured, fully traceable, and scoped to a
true MVP. The remaining items are HIGH/MEDIUM quality improvements (success metrics, explicit
MVP-validation/timeline) that do not block architectural design and can be addressed in parallel —
none are blockers. Hand off via the Architect Prompt below.

---

## Next Steps

### Architect Prompt (integration-focused)

> Design the technical architecture for `developStoryWorkflow` in `src/mastra/` as a **generic,
> multi-repo development-agent framework** — pointed at an arbitrary remote GitHub/Bitbucket target repo
> via run input, never operating on the framework's own working directory. The core Mastra APIs
> (`createWorkflow`/`stateSchema`, `.then/.branch/.dountil/.map/.parallel/.commit`, `createStep` +
> `suspend`/`run.resume` via `createRun` (renamed from `createRunAsync` in 1.38.0), agent `structuredOutput`→`result.object`,
> `options.onError`/`onFinish`) are **verified against the installed `@mastra/core 1.38.0`** (Story 12.5,
> re-verified 2026-06-04); build on the captured clarifications (loop caps in step code,
> `await result.object`, **runs created via `workflow.createRun()` — `createRunAsync()` was renamed in
> 1.38.0**, mutually-exclusive `.branch`). The **multi-repo primitives** (`Workspace` + `filesystem`
> resolver, `LocalSandbox`/sandbox interface, `requestContext` threading) have their **exports**
> confirmed in 1.38.0 but their **runtime shape** is NOT yet verified — verify it against the installed
> `1.38.0` first (Story 12.5 follow-up / Epic 6).
> Define: the Run-Input Contract and Phase -1 provisioning (clone into a per-`runId` working dir via the
> `Workspace` filesystem resolver; the pluggable sandbox — `LocalSandbox` default, remote swap-in);
> the `repoRoot`/re-rooting seam (FR21) so all doc-discovery, git, artifact, always-load, and report
> paths resolve inside the clone; the per-run credentials model (`credentialsRef`→GitHub-App-token /
> secret-manager, with redaction); the re-materialize-on-resume gate (re-clone + checkout the
> already-pushed branch — the snapshot persists state, not the filesystem) and working-dir/sandbox
> cleanup + GC; the workflow composition and step contracts; the zod `stateSchema` (lock-file port +
> repo/workspace fields); the `TrackerAdapter` interface and the GitHub/Jira/Bitbucket native
> implementations with retry + non-blocking semantics and **input-`repoUrl`-keyed** auto-detection; and
> the deterministic-tool vs functional-agent boundary (side-effects deterministic, reasoning in agents;
> all target-repo code execution sandboxed). Emphasize additive registration (CR1/NFR5), no destructive
> storage migration (CR2), strict loop bounds (NFR1), sandbox isolation / no untrusted code in the host
> (NFR9), per-run credential secrecy (NFR8), and an integration test plan covering provisioning, loop
> caps, suspend/resume with re-materialization, lite mode, multi-repo concurrency, and tracker-failure
> resilience. Also design the **optional supervised-execution layer** (Epic 13, FR24–FR28/NFR10): a
> step-`suspend()`/`resumeSchema` gate registry with two payload shapes — the approve/deny gates
> (`pre-finalise`, `on-halt`) and the **question/answer gates** `review-clarifications` (FR27) and
> `qa-clarifications` (FR28), which restore the source review/QA skills' interactive interviews
> (review QP1–QP3; QA risk-context, severity/**waiver**/priority, and fix-approach ambiguity) by having
> the review/qa agents emit structured `{question, header, options}[]` clarifications, suspending with
> them, and feeding the answers into the review+develop / gate+fix contexts — with **waiver approval**
> requiring an attributable approver identity + reason (NFR10) — all reusing the durability
> suspend/resume + audit spine, explicitly
> **not** tool-level `requireApproval` (side-effects are deterministic, not agent-mediated) — with the deny→`bail()` path, the
> Studio/`run.resume()`/optional-tracker-comment transport, and the resume-detector's
> approval-vs-durability awareness; keep it strictly additive so a run with no `approvalGates` reproduces
> the autonomous path (FR19). Extend the Story 12.5 follow-up spike to verify the `suspend`→`run.resume`
> round-trip with `resumeData` (and any `mastra api` resume verb) against the installed `1.38.0`. All
> branch naming, branch source/target, commit messages, and PR title/description MUST follow
> `git-strategy.md` (CR5, normative): epic branch `feature/epic.{n}.{name}` cut from the integration
> branch (`baseBranch`); story branch `feature/story.{epic}.{story}.{name}` (matching the story
> filename) cut from and PR-targeted at the epic branch, never `develop`; Conventional Commits; the
> strategy's PR template — the same epic-branch convention the source skill uses (`feature/epic.*`).
> Branching is fully deterministic (no gate/override input). Provide a
> rollback note per shared-surface change.

### Handoff

This PRD is documentation-only. After validation, hand off to `/create-epics-from-shards` (or
`/create-epic` per area) to generate epic files with registry-assigned numbers. **Do not** auto-chain
into implementation.

_No UX Expert prompt — the workflow is headless (no UI surface)._
