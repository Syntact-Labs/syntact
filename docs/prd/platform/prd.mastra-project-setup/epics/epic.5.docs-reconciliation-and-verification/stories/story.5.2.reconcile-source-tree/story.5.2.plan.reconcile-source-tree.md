---
id: story.5.2.plan
title: "Implementation Plan: Reconcile source-tree.md & flag develop-story divergences"
type: plan
story-ref: story.5.2.reconcile-source-tree.md
---

# Implementation Plan: Reconcile source-tree.md & flag develop-story divergences

> Requirements and acceptance criteria: [story.5.2.reconcile-source-tree.md](story.5.2.reconcile-source-tree.md)

## Overview

Doc-only reconcile in three moves: (1) rewrite `source-tree.md` so its "Top-level layout" block
matches what `find src` actually shows — demoting **`workflows/`** (and `README.md`/`AGENTS.md`) from
"exists" to "planned/convention", **keeping `scorers/` as a real existing directory** (Epic 4 merged),
and adding the missing `project.yml`; (2) re-confirm the FR11 operator verdicts against the **committed
lockfile** (`@mastra/core` resolves **1.38.0** — Story 5.1 landed the `^1.38.0` bump) and append a
CR5-safe "Develop-story flagging (Story 5.2)" entry to the PRD's Reconcile Findings; (3) raise a GitHub
issue for the develop-story `createRunAsync` follow-up. The `prd.develop-story-workflow.md` PRD is
read-only throughout (IV1).

> **Baseline note:** Epic 4 (memory/evals/editor) is merged and this branch is rebased onto it.
> `@mastra/memory`/`@mastra/evals`/`@mastra/editor` are installed; `src/mastra/scorers/weather-scorer.ts`
> exists; `index.ts` registers `agents, scorers, storage, logger, observability, editor`. **`workflows`
> is the only constructor key in the doc that is not yet registered** (no workflows authored). There is
> no separate `*-memory.db` file — `Memory()` inherits the LibSQL default, so memory threads live in
> `mastra.db`. The PRD Reconcile-Findings version row still reads `1.37.1` because **Story 5.1 owns that
> correction** and is not yet developed — cite `1.38.0` in the flag and cross-reference 5.1.

## Task-by-Task Implementation Guide

### Task 1: Capture the actual on-disk layout

**No file changes — discovery only.**

```bash
find src -maxdepth 3 | sort
ls -a | grep -vE '^\.git$|node_modules'
git show HEAD:package-lock.json | grep -A2 '"node_modules/@mastra/core"'   # version truth
```

Expected (verify live): `src/mastra/{index.ts, agents/weather-agent.ts, tools/weather-tool.ts,
scorers/weather-scorer.ts, public/{mastra.db, observability.duckdb}}`; **no `workflows/`**; root has
`project.yml`, `skills-lock.json`, `.mastra/`, etc.; `@mastra/core` resolves **`1.38.0`**. Cross-check
against the reconciliation table in the story's Dev Notes.

### Task 2: Reconcile the "Top-level layout" tree block

**File to modify:** `docs/architecture/concepts/source-tree.md`

**Exact change — the `src/mastra/` subtree.** Before (current on disk — verify the exact strings with
`Read` before editing, as the file was last touched by commit `54ad077`):

```
│   └── mastra/                 # all application code lives under the mastra root
│       ├── index.ts            # the Mastra instance — single registration point
│       ├── agents/             # Agent definitions (one file per agent)
│       ├── workflows/          # createWorkflow pipelines (one file per workflow)
│       ├── tools/              # createTool definitions (one file per tool)
│       ├── scorers/            # eval scorers (grouped by domain)
│       └── public/             # generated runtime DBs (mastra.db incl. memory threads, *.duckdb) — not authored
```

After (`workflows/` demoted to planned; `scorers/` kept as real with its file; tools annotated):

```
│   └── mastra/                 # all application code lives under the mastra root
│       ├── index.ts            # the Mastra instance — single registration point
│       ├── agents/             # Agent definitions (one file per agent)   e.g. weather-agent.ts
│       ├── tools/              # createTool definitions (one file per tool)  e.g. weather-tool.ts
│       ├── scorers/            # eval scorers (grouped by domain)  e.g. weather-scorer.ts
│       ├── workflows/          # (planned) createWorkflow pipelines — not yet created
│       └── public/             # generated runtime DBs — not authored
│                               #   present: mastra.db (LibSQL, incl. memory threads), observability.duckdb (DuckDB)
```

**Exact change — repo-root entries.** Add the missing `project.yml`; represent `README.md`/`AGENTS.md`
as planned (Story 5.3 will create them). In the root section of the same tree block:

```
├── skills-config.yaml          # agent-skills config: PRD/architecture roots, devLoadAlwaysFiles
├── skills-lock.json
├── project.yml                 # GitHub tracker-sync config (consumed by sync sub-skills)
├── AGENTS.md                   # (planned, Story 5.3) agent/contributor guidance
├── README.md                   # (planned, Story 5.3)
├── package.json / package-lock.json
├── tsconfig.json
├── .env / .env.example
└── .mastra/                    # build/runtime cache (generated): bundler-config.mjs, mastra-packages.json, output/
```

> Optional: add a one-line note that `.agents/` and `.claude/` (agent tooling) also live at root and are
> intentionally omitted from the application-layout view.

### Task 3: Reconcile "Where things go" / "Registration"

**File to modify:** `docs/architecture/concepts/source-tree.md`

- **"Where things go":** keep the agent/workflow/tool/scorer bullets (forward placement conventions),
  but the **workflow** bullet should read as *where workflow code will go* (none authored yet). The
  scorer bullet can read as present (a scorer exists).
- **"Registration":** the doc's example reads
  `new Mastra({ workflows, agents, scorers, storage, logger, observability, editor })`. The real
  `src/mastra/index.ts` registers `agents`, `scorers`, `storage`, `logger`, `observability`, `editor` —
  **`workflows` is the one key not yet registered** (no workflows exist). Reconcile the prose so it does
  not assert `workflows` is registered; note it as the additive future registration. Cross-check against
  `src/mastra/index.ts` (read-only).

### Task 4: Re-confirm checklist + flag develop-story divergence

**File to modify:** `docs/prd/platform/prd.mastra-project-setup/prd.mastra-project-setup.md`
(the `## Reconcile Findings` section only — append, do not rewrite Story 1.5's tables).

Append after the Story 1.5 operator table / summary:

```markdown
### Develop-story flagging (Story 5.2)

_Re-confirmed against the committed lockfile (`@mastra/core` resolves **1.38.0**) on 2026-06-03 — the
Story 1.5 verdicts still hold (7/8 present, 1 changed, zero breaking). NB: the Version row above still
reads `1.37.1`; that row is corrected by **Story 5.1** (version-row reconcile), not by this story._

| Divergence | Recommended follow-up (owner-reviewed; out of Epic 5 scope per CR5) | Affected file (read-only) |
| --- | --- | --- |
| `createRunAsync` → `createRun()` + `run.startAsync()` (non-breaking rename/split) | Update the references to `workflow.createRun()` + `run.startAsync()` | `prd.develop-story-workflow.md` lines 286, 323, 361, 483, 616, 770 |

_Recorded by Story 5.2 — 2026-06-03._
```

> **Do not** re-flag an "Epic-4-not-installed gap" — Epic 4 (memory/evals/editor) is merged and installed;
> `scorers/` exists and `index.ts` registers `scorers`/`editor`. That gap is resolved.

**GitHub issue (AC2 second channel):** create an issue titled
`[develop-story PRD] Update createRunAsync references to createRun() + run.startAsync()` describing the
six lines and linking the reconcile-findings entry. Use `/create-issue` or the create-story tracker
sub-routine. Do **not** edit `prd.develop-story-workflow.md`.

### Task 5: Verify

```bash
# AC1 — layout match
find src -maxdepth 3 | sort
# AC2 — flag recorded
grep -n "Develop-story flagging (Story 5.2)" docs/prd/platform/prd.mastra-project-setup/prd.mastra-project-setup.md
# AC2 — version truth (expect 1.38.0)
git show HEAD:package-lock.json | grep -A2 '"node_modules/@mastra/core"'
# IV1 — develop-story PRD untouched
git diff --name-only | grep -i 'develop-story\|prd.develop' && echo "VIOLATION" || echo "OK"
```

## Key Patterns and References

- **Mirror Story 5.1's reconcile discipline:** lockfile/disk is authoritative; recorded numbers (incl.
  the stale `1.37.1` verification) are superseded by the committed lockfile (`1.38.0`). Use the
  "mark-as-planned, not delete" pattern for not-yet-built scaffold entries — here it applies to
  `workflows/`/`README.md`/`AGENTS.md` (`scorers/` is real and stays). [Source: story.5.1 Dev Notes]
- **CR5 destination:** all flags land in `prd.mastra-project-setup.md ## Reconcile Findings` (+ a GitHub
  issue), never in `prd.develop-story-workflow.md`. Story 1.5 established this destination. [Source:
  prd.mastra-project-setup.md#reconcile-findings; story.1.5 File List]
- **Layout source of truth:** the working tree (`find src`), confirmed against `src/mastra/index.ts` for
  the registration list (`agents, scorers, storage, logger, observability, editor` — no `workflows`).

## Testing Approach

No test runner (`npm test` is a stub). Verification is content cross-check:
1. Every dir/file `source-tree.md` presents as existing is in `find src` / `ls -a` output (incl.
   `scorers/weather-scorer.ts`).
2. `workflows/`, `README.md`, `AGENTS.md` appear only as planned/convention; `scorers/` is shown as real.
3. `project.yml` is now in the doc.
4. The Reconcile Findings entry exists and cites the committed-lockfile version (`1.38.0`).
5. `git diff --name-only` shows no change to any develop-story PRD file (IV1).
