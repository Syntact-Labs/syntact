# Scaffolding a dogfood test repo for the dev framework

**Purpose:** Stand up a small, self-contained **target repo** that the `developStoryWorkflow` /
`developTaskWorkflow` pipelines can build end-to-end — so you can dogfood (exercise) the framework
against real work items instead of toy fixtures.
**Audience:** Developers validating the pipeline, writing harnesses, or reproducing pipeline bugs.
**Last verified:** 2026-06-18 against `src/mastra/pipeline/steps/resolve-story.ts` and
`src/mastra/pipeline/state/input-schema.ts`.
**See also:** [`syntact-dogfood-repo.md`](./syntact-dogfood-repo.md) — the concrete `Gamaroff/syntact-dogfood`
instance built from this guide, its backlog, and the "built by the pipeline, never hand-edited" invariant.

---

## What a dogfood repo is (and why)

The pipeline does not build syntact's own code. It takes a **`repoUrl`**, clones that **external**
repo, reads its `docs/` tree, resolves a single story or task, and drives
branch → review → develop → PR → QA → finalise → commit against the clone. A "dogfood repo" is a
throwaway target whose only job is to be built by that pipeline.

This is different from running the `/develop-story` *skill* on syntact's own docs:

| | `/develop-story` skill (local) | `developStoryWorkflow` (pipeline) |
|---|---|---|
| Operates on | syntact's own `docs/` in your checkout | a **cloned external repo** at `repoUrl` |
| Entry | slash command in this repo | Mastra workflow input (see Step 5) |
| Use for | building syntact features | **dogfooding the pipeline itself** |

A good dogfood repo is **small, has no database, and is green from the first commit** — so the
pipeline's QA stage (`npm test`) has something that passes to build on top of. The
worked example below is a Vite + React + TypeScript + Vitest todo app.

> The QA stage runs **only the `test` script** (auto-detected from `package.json` by the `run-tests`
> tool). `npm run build` and `npm run typecheck` are run by CI (`ci.yml`) and by the develop agent —
> **not** by the QA gate. Keep the `test` script as `vitest run` so QA stays green; see the coverage
> note in Step 1.

---

## Non-negotiable layout rules

These are enforced by the resolver (`src/mastra/pipeline/steps/resolve-story.ts`). Get any of them
wrong and the run **HALTs before doing anything** — usually with a confusing "unresolved ref" or
"parent epic file not found". Lead with these:

1. **Each story lives in its own subdirectory.** The resolver computes the epic directory as the
   **grandparent of the story file's directory**, so the story must be at
   `docs/prd/<domain>/prd.<feature>/epics/epic.<N>.<name>/stories/story.<N>.<M>.<name>/story.<N>.<M>.<name>.md`.
   A story file dropped flat into `stories/` will not resolve.
2. **Story frontmatter must contain a literal `epic:` field.** The guard tests `/^epic:\s*\S+/m`.
   `epic_number:` does **not** satisfy it (the `_` breaks the match). Include **both** `epic:` (for the
   resolver) and `epic_number:` (for the create-story / registry skills). Same for `story:` /
   `story_number:`.
3. **Story `status` must be non-terminal.** `draft`, `planned`, `ready-for-development`, and
   `in-progress` build. `ready-for-review`, `accepted`, and `cancelled` HALT before any branch or
   tracker side effect. Ship dogfood stories as `ready-for-development`. (An absent status is treated
   as `draft` and proceeds.)
4. **A parent `epic.<N>.*.md` must exist** beside the `stories/` dir (in `epics/epic.<N>.<name>/`).
5. **IDs come from the filename, not frontmatter.** `story.<N>.<M>.<name>.md` must be exact —
   `story.1.1.add-and-list-tasks.md` → epic `1`, story `1`.

Filenames follow the repo-wide **DOTS-for-structure, hyphens-in-names** rule — see
[`naming-conventions.md`](./naming-conventions.md) and
[`documentation-standards.md`](./documentation-standards.md). Do not restate those here; the target
repo's docs must obey them.

---

## Optional — Teach the agents with repo skills (`.agents/skills/`)

A dogfood (or any target) repo **may opt in** to repo-specific [Agent-Skills](https://agentskills.io)
that the pipeline's implementing agents (`developAgent`, `qaFixAgent`) discover and load **per run**.
Commit them at the agent-neutral convention path:

```
.agents/skills/<skill-name>/
├── SKILL.md            # required — YAML frontmatter (name, description) + markdown body
├── references/         # optional — text files the agent can read on demand
└── scripts/            # optional — text helper scripts the agent can read
```

- **What it's for.** Encode build/test conventions, codemod recipes, or domain rules the agent should
  follow when implementing in *this* repo — knowledge that has nowhere else to live machine-readably.
- **How the agent uses it.** Each run, the develop/qa-fix agents call the `workspace-skill` tool
  (`list` to enumerate, `get` to load a skill's full `SKILL.md` body) and `workspace-skill-read`
  (to read a `references/…` or `scripts/…` file). Discovery is bounded to `.agents/skills/` — it never
  scans `node_modules` or the wider tree.
- **Opt-in, with a syntact baseline underneath.** A repo that ships **no** `.agents/skills/` dir is
  never empty-handed: syntact layers a small curated **baseline** skill set (e.g. `repo-conventions`)
  *beneath* the repo's skills, so the agents always have develop-relevant defaults. Precedence is
  **repo-wins**: a repo skill with the same `name` as a baseline skill **overrides** it; baseline-only
  skills still appear alongside the repo's. With no repo skills, the agents see the baseline only.
  Committing the dir is still the entire contract — there is nothing to configure on the syntact side.
- **Telling the layers apart.** `workspace-skill` `list` tags each skill with `source` — `'repo'` for a
  target-repo skill, `'baseline'` for a syntact baseline skill. That label is how an operator reads, from
  `list` output, which layer a given skill came from (and therefore which one won a name collision). The
  baseline is host-resident syntact source (`src/mastra/skills/`, read via a separate module-singleton
  provider) — it never enters the clone, so it can never land in the target repo's working tree or PR.
- **`SKILL.md` frontmatter** follows the Agent-Skills spec: `name` (1–64 chars, lowercase + hyphens)
  and a `description` (what it does and when to use it). Example:

  ```markdown
  ---
  name: build-conventions
  description: How to build, test, and lint this repo before marking work done
  ---

  # Build conventions

  Run `npm test` and `npm run typecheck` before completing any task. Never edit files under `dist/`.
  ```

> This is independent of the `docs/` layout rules above — skills teach the *agent how to implement*,
> while `docs/` defines *what to implement*. Binary `assets/` in a skill are not read by the agents in
> the current pipeline (text `references/`/`scripts/` only).

---

## Step 1 — Create the repo with a minimal *green* scaffold

Recommended stack: **Vite + React + TypeScript + Vitest** — one package, no DB, and
`npm test` / `npm run build` work out of the box. The scaffold exists so the repo is green from commit
1; the pipeline then *adds* features story by story.

Files to create:

| File | Purpose |
|---|---|
| `package.json` | scripts: `dev`, `build` (`tsc -b && vite build`), `preview`, `test` (`vitest run`), `typecheck` (`tsc --noEmit`); deps `react`, `react-dom`; devDeps `vite`, `@vitejs/plugin-react`, `typescript`, `vitest`, `jsdom`, `@testing-library/react`, `@testing-library/jest-dom`, `@testing-library/user-event` |
| `tsconfig.json`, `tsconfig.node.json` | `strict: true` |
| `vite.config.ts` | `@vitejs/plugin-react` + `test: { environment: 'jsdom', globals: true, setupFiles: './src/setupTests.ts', include: ['src/**/*.{test,spec}.{ts,tsx}'], exclude: ['.agents/**', '.claude/**', 'node_modules', 'dist'] }` and coverage thresholds (~80%). The scoped `include`/`exclude` keeps the test run inside `src/**` so Vitest never follows the vendored `.claude/skills` → `.agents/skills` symlink (its node-test scripts otherwise fail to load and turn `npm test` red) |
| `index.html` | Vite entry |
| `src/main.tsx` | React DOM mount |
| `src/App.tsx` | minimal placeholder shell (the pipeline fleshes this out) |
| `src/App.test.tsx` | **one passing render assertion** so `npm test` is green before any story runs |
| `src/setupTests.ts` | `import '@testing-library/jest-dom'` |
| `.gitignore` | `node_modules`, `dist`, `coverage` |
| `.prettierignore` | `node_modules`, `dist`, `coverage`, `.agents`, `.claude` — keeps prettier / `format:check` off the vendored tooling tree (the `.claude/skills` → `.agents/skills` symlink) so a freshly-scaffolded repo is green out of the box. Inert until `task.1.eslint-prettier-config` introduces prettier (see note below) |
| `.github/workflows/ci.yml` | Node 22 → `npm ci` → `npm run typecheck` → `npm test` → `npm run build` |
| `README.md` | one paragraph: "dogfood target for the syntact dev pipeline" + how to run |

Initialise git here so Step 4 has a repo to commit into:

```bash
git init                                                        # before the first commit
```

Verify locally before going further:

```bash
npm install && npm run typecheck && npm test && npm run build   # all must pass
```

> **Coverage gate vs. "green from commit 1".** Keep the `test` script as `vitest run` (no
> `--coverage`). The vite.config thresholds (~80%) only fire under `--coverage`, so the single render
> test stays green at commit 1. The QA coverage gate (`extractCoveragePercent` in
> `run-tests.ts`) parses coverage **from test stdout**, so with `vitest run` it reads `null` and the
> gate is inert. To actually exercise the coverage gate, add a separate `test:coverage` script
> (`vitest run --coverage`) and only point the pipeline at it once the backlog produces enough tests
> to clear the threshold — pointing `test` itself at `--coverage` would fail QA from commit 1.

> **`.prettierignore` ships now but is inert until `task.1`.** The Step 1 scaffold has **no** prettier:
> `npm run format:check` (`prettier --check .`) only exists once the pipeline develops
> `task.1.eslint-prettier-config`, which adds the Prettier config and the `lint`/`format` scripts. The
> `.prettierignore` is shipped in the initial scaffold anyway so the tree is already correctly scoped the
> moment prettier appears — without it, `prettier --check .` walks the git-tracked `.claude/skills` →
> `.agents/skills` symlink and the unformatted vendored tree makes `format:check` exit non-zero (and a
> `prettier --write .` would reformat hundreds of vendored files). Excluding `.agents`/`.claude` (plus
> `node_modules`/`dist`/`coverage`) keeps a freshly-scaffolded repo green from the first commit through
> `task.1` and beyond.

---

## Step 2 — Author the `docs/` tree

Minimum viable backlog: one PRD, one epic, a few stories (each in its own subdir), and one standalone
task. Add the small set of governance/architecture docs the develop agent reads for context.

```
docs/
├── architecture/
│   ├── index.md
│   └── concepts/
│       ├── tech-stack.md        # pinned versions + why
│       ├── coding-standards.md  # TS strict, co-located *.test.tsx, a11y labels
│       └── source-tree.md       # where state / components / tests live
├── development/
│   ├── naming-conventions.md    # DOTS rule (mirror this repo's)
│   └── epic-registry.md         # next number + the epics table
├── tasks/
│   ├── task-registry.md         # next id + the tasks table
│   └── task.1.<name>/
│       └── task.1.<name>.md
└── prd/
    └── <domain>/
        └── prd.<feature>/
            ├── prd.<feature>.md
            └── epics/
                └── epic.1.<name>/
                    ├── epic.1.<name>.md
                    └── stories/
                        ├── story.1.1.<name>/story.1.1.<name>.md
                        ├── story.1.2.<name>/story.1.2.<name>.md
                        └── …
```

---

## Step 3 — Frontmatter & body templates (copy-paste)

### PRD (greenfield)

```yaml
---
title: "<Feature> — Greenfield PRD"
domain: product
feature: <feature>
type: prd
status: 🔄 In Progress
mode: greenfield
version: 1.0
created: 2026-06-18
updated: 2026-06-18
author: you@example.com
stepsCompleted: []
---
```
Body: Overview & context · Functional Requirements (`FR1`, `FR2`, …) ·
Non-Functional Requirements (`NFR1`, …) · Change Log table · Epics list.

### Epic

```yaml
---
epic_number: 1
title: "<Epic title>"
domain: product
status: 🔄 In Progress
priority: High
estimated_stories: 4
created: 2026-06-18
target_completion: 2026-07-15
prd_source: "prd.<feature>.md"
last_reviewed: 2026-06-18
---
```
Body: Epic Goal · Epic Description (context / stack / success criteria) · Stories Breakdown table ·
Risk Mitigation.

### Story — note the `epic:` / `epic_number:` belt-and-braces

```yaml
---
epic: 1            # ← REQUIRED by the resolver (rule 2). Do not omit.
story: 1           # ← companion to `epic:`
epic_number: 1     # ← for the create-story / registry tooling
story_number: 1
title: "<Story title>"
status: ready-for-development   # ← non-terminal (rule 3)
priority: High
estimated_effort_hours: 6
created: 2026-06-18
prd_source: "prd.<feature>.md"
story_type: feature
risk_level: medium
dependencies: []   # e.g. [1] if this story needs story 1 first — informational only (see note)
---
```
> `dependencies:` is **informational** (for humans / registry tooling). The resolver
> (`resolve-story.ts`) resolves one story in isolation and does **not** sequence stories by it — you
> drive ordering yourself by invoking the pipeline per story in the right order.
Body (syntact story skeleton): `## Status` · `## Story` (As a / I want / so that) ·
`## Acceptance Criteria` (`AC1`…) · `## Integration Verification` (`IV1`…) ·
`## Tasks / Subtasks` (checkboxes mapped to ACs, each citing `[Source: …]` into the architecture
docs) · `## Dev Notes` (Data Models, File Locations, Testing Requirements) · `## Change Log`.

### Task (standalone — not under an epic)

```yaml
---
id: task.1
title: "<Task title>"
type: task
category: tooling
priority: Medium
status: ready-for-development
created: 2026-06-18
updated: 2026-06-18
estimated_effort_hours: 4
risk_level: low
epic: null
assignee: unassigned
---
```
Body: Overview · Motivation · Implementation Approach · Success Criteria · Dependencies.

---

## Step 4 — Git & branch setup

```bash
git add -A
git commit -m "chore: scaffold dogfood target + backlog docs"

# Create the remote and attach origin (skip if origin already exists):
gh repo create <owner>/<dogfood-repo> --private --source=. --remote=origin
# …or manually: git remote add origin https://github.com/<owner>/<dogfood-repo>.git

git branch develop                # pipeline default baseBranch; epic/story branches fork from it
git push -u origin main
git push -u origin develop
```

(`git init` was run in Step 1.) The pipeline clones from `repoUrl`, so the backlog must be pushed to
the remote — a local-only repo will not resolve.

The pipeline's default `baseBranch` is **`develop`** (`input-schema.ts`). Either create that branch
(above) or pass `baseBranch: "main"` at invocation time.

---

## Step 5 — Verify end-to-end

**(a) Scaffold green** (already done in Step 1): `npm install && npm run typecheck && npm test &&
npm run build`.

**(b) The story resolves.** A ref must classify and resolve without HALT — mirrors `classifyRef` /
`resolveStoryRef` in `src/mastra/pipeline/steps/resolve-story.ts`. If it HALTs, re-check the five
layout rules (almost always a missing `epic:` field or a flat story dir). **Which forms resolve, and
how, depends on `classifyRef`** — this trips people up:

- **Full path** (`docs/prd/.../stories/story.1.1.<name>/story.1.1.<name>.md`) or **directory path**
  (the same minus the filename) — resolved as a literal path inside the clone. **Unambiguous; use
  this in real invocations.**
- **Bare numeric / name fragment** (`1.1`, or `add-and-list`) — substring-matched against story
  filenames. So `1.1` would *also* match `story.1.10.*` or `story.11.1.*`. Fine for a tiny backlog;
  as it grows, pass the full path to avoid ambiguous-match HALTs.
- ⚠️ **A bare *dotted* ref like `story.1.1.<name>` does NOT work as a name** — any string whose
  basename matches `story.<N>.<M>.` is classified as a **directory** ref (`classifyRef`), so it's
  looked up as a literal path relative to the clone root and HALTs with "no story file in directory"
  unless it happens to be a real path. Use the full path or the bare number instead.

> **Tasks resolve differently — `classifyTaskRef` / `resolveTaskRef` (`src/mastra/pipelines/develop-task/resolve-task.ts`), not the story `classifyRef`.** The develop-**task** pipeline has its own resolver. The forms:
> - **Full path / directory path** (`docs/tasks/task.<id>.<name>/task.<id>.<name>.md`) → `rel-path`/`abs-path`/`dir`. **Unambiguous; use in real invocations.**
> - **Bare id** (`1`) → `bare-id` → exact recursive glob `**/task.{id}.*.md` (NOT a substring match like the story `1.1` form; ambiguity arises only from multiple `task.{id}.*` docs / a registry cross-check, `resolve-task.spec.ts:139`).
> - ⚠️ **A bare *dotted* `task.<id>.<name>` does NOT work as a name** — `classifyTaskRef` classifies any basename matching `^task\.\d+\.` as a **directory** ref (`'dir'`, `resolve-task.spec.ts:69`), looked up as a literal path → HALT unless it is a real dir. Use the full path or the bare id.

**(c) Drive the pipeline.** Invoke `developStoryWorkflow` with the full input
(`src/mastra/pipeline/state/input-schema.ts`):

```jsonc
{
  "repoUrl": "https://github.com/<owner>/<dogfood-repo>.git",
  // full path (unambiguous) or bare number "1.1" — NOT the dotted "story.1.1.<name>" (see 5b)
  "storyRef": "docs/prd/<domain>/prd.<feature>/epics/epic.1.<name>/stories/story.1.1.<name>/story.1.1.<name>.md",
  "credentialsRef": "<opaque-secret-ref>", // resolved per-run to git + tracker tokens, never the secret
  "baseBranch": "develop"
  // optional: jiraBaseUrl, trackerOverride, repoHost, approvalGates
}
```

Confirm it branches → develops → opens a PR → QA passes. Repeat for the standalone task through
`developTaskWorkflow`.

To drive this from curl / Postman instead of Studio (note: the REST id is the **camelCase**
`developStoryWorkflow`, not the hyphenated display id), see
[`../runbooks/trigger-develop-pipeline.md`](../runbooks/trigger-develop-pipeline.md).

**Offline / cold-run option.** To drive a run without live network or real credentials, follow the
existing harness pattern: a `*.harness.ts` that builds the workflow state against a local **`file://`**
origin with fake `credentialsRef` (see `src/mastra/pipeline/**/**.harness.ts`, e.g.
`src/mastra/pipeline/gates/approval-gate-step.harness.ts`). Harnesses run via `npm run harness` and are
the fastest way to reproduce a resolver/branching issue. See also project memory
*cold-resume-harness-via-file-origin*.

**Full-spine integration example (task.37).** `src/mastra/pipelines/develop-task/develop-task-fullspine.harness.ts`
drives the **real** `createDevelopPipeline(taskDescriptor)` spine end-to-end (provision → resolve →
branch → develop loop → PR → QA gates → finalise → commit) against a seeded `file://` origin at **zero
model cost** — every role agent is descriptor-stubbed and the five module-singleton analysis helpers are
replaced with `node:test` `mock.module(...)`. It's the deterministic, CI-safe net for "the whole task
pipeline still composes and routes gates correctly". Two gotchas it encodes (both are real constraints of
driving the *full* spine offline, beyond the state-building harnesses above):
- `mock.module` needs Node's `--experimental-test-module-mocks` flag — `npm run harness` passes it.
- a `file://` URL has no host, so the run input MUST set `repoHost` (e.g. `'github'`) or the
  `parse-repo-url` step HALTs; the tracker then no-ops via `resolveTracker`'s null-token fallback (no
  `CRED_*_TRACKER_TOKEN` env), so `openPR` returns `{ url: '' }`.

**Pre-dogfood agent-contract gate (task.38).** Before spending a full live `npm run pipeline` run, run
the **agent-contract smoke** — `npm run smoke:agents -- --run` — to confirm the *actually configured*
model tier emits schema-valid structured output for every develop-task role agent. Where task.37 stubs
all agents to prove *wiring* at zero cost, this spends a handful of tokens to prove the **real agents**
clear the structured-output contract — the single highest-likelihood blocker of a live run (reasoning
models fencing JSON; see project memory `deepseek-structured-output-fence`). It provisions no
repo/branch/PR/tracker (just a throwaway `mkdtempSync` working dir), reports per-agent PASS/FAIL and
whether the fence-fallback fired, and exits non-zero on any FAIL. Re-run it after any `MODEL_TIER_*`
change (e.g. switching to the OpenModel/DeepSeek gateway) — it doubles as a tier-swap gate. The bare
`npm run smoke:agents` (no `--run`) prints usage and spends nothing.

---

## Worked example: the `syntact-dogfood` todo app

A concrete instantiation of every step above.

- **PRD** `docs/prd/product/prd.todo-app/prd.todo-app.md` — `FR1` add, `FR2` list, `FR3` toggle
  complete, `FR4` delete, `FR5` filter, `FR6` persist; NFRs: load < 2s, a11y labels, TS strict,
  coverage ≥ 80%.
- **Epic** `epic.1.task-management`.
- **Stories** (each in its own subdir, `status: ready-for-development`):
  - `story.1.1.add-and-list-tasks` — input + add, render list, `useState`. (FR1/FR2)
  - `story.1.2.toggle-and-delete-tasks` — checkbox toggles `completed`, delete removes. (FR3/FR4) — `dependencies: [1]`
  - `story.1.3.filter-tasks-by-status` — All / Active / Completed control. (FR5)
  - `story.1.4.persist-tasks-to-localstorage` — load on mount, save on change. (FR6)
- **Task** `task.1.eslint-prettier-config` — add ESLint + Prettier config and `lint`/`format` scripts,
  wire into CI. Exercises the **develop-task** pipeline.
- **Data model:** `Task { id: string; title: string; completed: boolean; createdAt: number }`.

---

## Before the full sweep — run the controlled single-item run first

Do **not** jump straight from a freshly-scaffolded dogfood repo to an unattended multi-item sweep.
Run **one** smallest real item through the live pipeline first, observed end-to-end, and gate the sweep
on its result. This bridge run catches live-only failures (auth/tracker wiring, base branch, ref
resolution, commit-staging scope, finalise/accept) before they multiply across many items.

- **Runbook**: [`../tasks/task.39.dogfood-controlled-run/task.39.plan.dogfood-controlled-run.md`](../tasks/task.39.dogfood-controlled-run/task.39.plan.dogfood-controlled-run.md)
  — exact command, env (`CRED_<REF>_GIT_TOKEN`/`_TRACKER_TOKEN`), gate selection, and cleanup.
- **Observation report + go/no-go baseline**: [`../tasks/task.39.dogfood-controlled-run/task.39.implementation.1.dogfood-controlled-run-initial-run.md`](../tasks/task.39.dogfood-controlled-run/task.39.implementation.1.dogfood-controlled-run-initial-run.md)
  — a healthy-run stage timeline + the explicit go/no-go checklist that gates the sweep.

Proceed to the full sweep only when that controlled run is **GO** (PR coherent, item reaches `accepted`,
loops bounded, no leakage, cleanup repeatable).

---

## Appendix — stand-up checklist

- [ ] Scaffold builds & tests green from the first commit (`npm test`, `npm run build`).
- [ ] `docs/` tree matches the layout (per-story subdirectories).
- [ ] Every story has a literal `epic:` field **and** `epic_number:`.
- [ ] Every story `status` is non-terminal (`ready-for-development`).
- [ ] A `epic.<N>.*.md` exists for each epic referenced by a story.
- [ ] Filenames use DOTS for structure, hyphens in names, all lowercase.
- [ ] `main` + `develop` branches pushed to the remote.
- [ ] A story ref resolves without HALT — full path or bare number `1.1`, not the dotted
      `story.1.1.<name>` (Step 5b).
- [ ] `epic-registry.md` / `task-registry.md` list the items and the next free number.

## References

- Resolver (constraints encoded here): `src/mastra/pipeline/steps/resolve-story.ts`
- Workflow input schema: `src/mastra/pipeline/state/input-schema.ts`
- Workflow definitions (end-to-end spine): `src/mastra/pipelines/develop-story/develop-story-workflow.ts`,
  `src/mastra/pipelines/develop-task/develop-task-workflow.ts` (note: `pipelines/`, plural — distinct
  from the `pipeline/` tree above)
- QA test runner (runs only the `test` script): `src/mastra/pipeline/tools/run-tests.ts`
- Naming / doc rules: [`naming-conventions.md`](./naming-conventions.md),
  [`documentation-standards.md`](./documentation-standards.md)
- Cold-run harness example: `src/mastra/pipeline/gates/approval-gate-step.harness.ts`
- Triggering the pipeline via REST/Postman: [`../runbooks/trigger-develop-pipeline.md`](../runbooks/trigger-develop-pipeline.md)
- Runbook format sibling: [`../runbooks/run-mastra-server.md`](../runbooks/run-mastra-server.md)
