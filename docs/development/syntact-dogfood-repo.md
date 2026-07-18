# The `syntact-dogfood` repo and its relation to syntact

**Purpose:** Document the concrete dogfood instance — `Gamaroff/syntact-dogfood` — what it is, how it
relates to this project, and the invariants you must respect when working with it.
**Audience:** Anyone validating the pipeline, fixing pipeline bugs, or tempted to "just edit the dogfood repo".
**See also:** [`dogfood-test-repo.md`](./dogfood-test-repo.md) — the generic how-to for *scaffolding* a dogfood
target (this doc describes the specific living instance built from that guide).

---

## What it is

`Gamaroff/syntact-dogfood` is a small, self-contained **test sandbox** — a Vite + React + TypeScript + Vitest
todo app. It is **not** product code and shares no runtime with syntact. Its *only* job is to be built
end-to-end by syntact's pipeline so we can dogfood (exercise) the framework against realistic work items
instead of toy fixtures.

- **Remote / pipeline `repoUrl`:** `https://github.com/Gamaroff/syntact-dogfood.git` — the HTTPS `.git` form
  the pipeline's `repoUrl` input expects (`git@github.com:Gamaroff/syntact-dogfood.git` also works for a manual
  clone, but use the HTTPS form when triggering the pipeline so credential resolution behaves as documented).
- **Local checkout (this machine):** `~/Development/Projects/syntact-dogfood`
- **Branches:** work commits land directly on `develop` (the repo's own history does this); `main` is the
  release line. It does not use the per-task feature-branch flow that syntact itself uses.

## How it relates to syntact

syntact's pipeline (`developStoryWorkflow` / `developTaskWorkflow`, and the `/develop-story` /
`/develop-task` skills) does **not** build syntact's own code. It takes a `repoUrl`, clones that external
repo, reads its `docs/` tree, resolves one story or task, and drives
**branch → review → develop → PR → QA → finalise → commit** against the clone. `syntact-dogfood` is the
repo we point it at.

| | syntact (this repo) | `syntact-dogfood` |
|---|---|---|
| Role | the framework being built | the **target** the framework builds |
| Contains | the pipeline, skills, agents | a curated backlog + a tiny app |
| Who writes its code | humans + the pipeline | **the pipeline** (that's the point) |
| Its `docs/` backlog | real syntact work | **test fixtures** that exercise the pipeline |

## The core invariant — it is built *by* the pipeline

**Do not hand-write the dogfood repo's source or pre-place artifacts the pipeline is supposed to
generate.** Doing so contaminates the test: a pipeline run that finds its expected output already present
no longer tells you whether the workflow produces it correctly. The right way to "change" the dogfood repo
is to run the pipeline against one of its work items, or to fix a **fixture** (a `docs/` backlog spec) so
the next run produces the right result.

> **Worked lesson (task.45).** A `.prettierignore` was hand-added to the dogfood repo, then reverted —
> because the dogfood `task.1.eslint-prettier-config` fixture *generates* that file (its Phase 3). The fix
> was not to hand-place the file but to correct the **fixture** so the pipeline generates a vendored-aware
> ignore. See "Vendored tooling" below.

> **Worked lesson (review artifact, 2026-06-28).** `task.1.review.1.*` was found hand-committed to
> `develop` (commit `e425525`) — real `/review-task` output, but placed by hand, not by a merged pipeline
> run (no task PR ever merged; PR #8 was rejected). It was removed (`cd1ecd6`). Generated-type artifacts
> (`*.review.*`, `*.implementation.*`, `*.gate.*`, `*.qa.*`, `*.dod.*`, `*.bug.*`) must **never** be
> hand-committed to the dogfood repo — they may only land on `develop` via a **merged** pipeline PR.
> Running `/review-task` or `/develop-task` against a dogfood fixture for experimentation is fine, but do
> not commit the resulting artifacts; restore the fixture to spec-only before pushing.

## The curated backlog (test fixtures)

```
docs/
├── prd/product/prd.todo-app/prd.todo-app.md         # 1 PRD (FR1–FR6 + NFRs)
│   └── epics/epic.1.task-management/                 # 1 epic
│       └── stories/                                  # 4 stories (exercise develop-story)
│           ├── story.1.1.add-and-list-tasks
│           ├── story.1.2.toggle-and-delete-tasks
│           ├── story.1.3.filter-tasks-by-status
│           └── story.1.4.persist-tasks-to-localstorage
└── tasks/task.1.eslint-prettier-config/             # 1 standalone task (exercises develop-task)
```

`task.1.eslint-prettier-config` exists specifically to exercise the **develop-task** pipeline (adds ESLint +
Prettier + `lint`/`format`/`format:check` scripts + CI wiring). It is a fixture, not a feature.

## Vendored tooling and the prettier/vitest scoping rule

The dogfood repo vendors the agent tooling: `.claude/skills` is a **git-tracked symlink** to `.agents/skills`.
Default tool globs follow that symlink:

- **Vitest** must scope `test.include`/`exclude` to `src/**` (excluding `.agents`/`.claude`), or it walks the
  vendored node-test scripts and `npm test` goes red. (Fixed in dogfood commit `d5b27e9`.)
- **Prettier**, once introduced by `task.1`, must ship a `.prettierignore` excluding `node_modules`, `dist`,
  `coverage`, `.agents`, `.claude`, or `prettier --check .` walks the vendored tree and `format:check` fails.

This is the bug syntact **task.45** addresses on two fronts:
1. **syntact deliverable:** `dogfood-test-repo.md` now documents both exclusions in the default Step 1
   scaffold, so *future* dogfood repos ship them and are green from commit 1.
2. **existing dogfood repo:** the `task.1` fixture was corrected so its *pipeline-generated* `.prettierignore`
   is vendored-aware (dogfood commit `ca1748d`). When the dogfood `task.1` develop-task run executes,
   `npm run format:check` and `npm test` should be green from a fresh clone — that run is the authentic
   end-to-end check of the develop-task workflow.

## Running a dogfood pass

Three complementary docs cover this:
- [`../runbooks/live-e2e-dogfood-run.md`](../runbooks/live-e2e-dogfood-run.md) — the **live proof-run**
  runbook: the one-command cycle end to end, budget/exit-code contract, result interpretation, and
  multi-LLM comparison runs. **Start here for a live run.**
- [`dogfood-test-repo.md`](./dogfood-test-repo.md) — full setup of a target repo (scaffold, backlog layout).
- [`../runbooks/trigger-develop-pipeline.md`](../runbooks/trigger-develop-pipeline.md) — the **invocation**
  runbook (REST trigger against `mastra dev`, the camelCase workflow-id gotcha, credential resolution).

In short: point the pipeline at `repoUrl = https://github.com/Gamaroff/syntact-dogfood.git`, pick a
story/task from the backlog above (`storyRef` / `taskRef`), and let it run; then verify the produced clone
with `npm ci && npm run typecheck && npm test && npm run build` (and, after `task.1`,
`npm run lint && npm run format:check`).

> **Observability caveat (task.57) — run against `mastra start`, not `mastra dev`.** A real dogfood pass
> must be triggered against the built, non-watching server (`npm run build && npm run start`). `mastra dev`
> watches the tree and rebundles + SIGINT-restarts on file changes; the QA Format Gate commits a formatting
> diff each cycle, which trips the watcher mid-run and tears down the tracker/observability exporter — so
> late PR comments (`qa-cycle-2`, the finalise DoD) silently never post even though the git branch
> completes. See the runbook's "Run real pipelines against `mastra start`" section. (DeepSeek/OpenModel
> tiers additionally rely on the `tool-call-repair` seam — on by default; `PIPELINE_TOOLCALL_REPAIR=0` to
> disable.)

The formal end-to-end proof of this is tracked as `story.15.5.dogfood-end-to-end-proof` under
`epic.15.develop-task-pipeline` (`docs/prd/development/prd.develop-task-workflow/`).

## Resetting between runs (task.71 — one command)

The canonical live exercise is now the one-command cycle, which resets, runs, archives the per-run
report, and appends the committed trend history:

```bash
npm run dogfood:cycle          # task.1 (dogfood-task1): reset → live run → archive → trend → findings
npm run dogfood:cycle:story    # story.1.1 (dogfood-story1)
npm run dogfood:reset -- --kind task --dry-run   # standalone reset preview (read-only)
```

The full procedure — prerequisites, budget ceilings, result interpretation, and multi-LLM comparison
runs — is the [`live-e2e-dogfood-run.md`](../runbooks/live-e2e-dogfood-run.md) runbook.

The reset (`scripts/e2e/dogfood-reset.ts`) automates the old task.39 manual runbook: it closes
leftover OPEN pipeline PRs (heads matching `feature/{task,story,epic}.*` ONLY — human PRs are never
swept), deletes leftover feature branches, and verifies the work item's frontmatter `status` on
`develop` is still `ready-for-development`. If a merged pipeline PR flipped the fixture to a terminal
status, the reset aborts with exit 3 — per the invariant above, fix that with a **revert PR on the
dogfood repo**, never a hand-push. Exit codes: 0 clean · 1 run regression (findings + draft fix-task
stub emitted) · 2 usage · 3 precondition. `scripts/dogfood-task1-run.sh` (the task.53/62 HTTP-poll
proof driver) is retired.

---

**Last verified:** 2026-06-26 against `~/Development/Projects/syntact-dogfood` (`develop` @ `ca1748d`).
