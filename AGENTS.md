# AGENTS.md

Guidance for humans and AI agents working in this repo.

## What this repo is

A [Mastra](https://mastra.ai) runtime project. All application code lives under the `src/mastra/`
composition root (`index.ts` is the single registration point; agents, tools, and scorers each get
one file per concept). Development is **docs-driven**: PRDs / epics / stories live under `docs/prd/`,
and reusable workflow skills live under `.agents/` and `.claude/`.

The pipeline (`developStoryWorkflow` / `developTaskWorkflow` and the `/develop-*` skills) builds
**external** target repos, not syntact's own code. The canonical target is the `Gamaroff/syntact-dogfood`
sandbox — see [`docs/development/syntact-dogfood-repo.md`](docs/development/syntact-dogfood-repo.md) (what it
is, the backlog, and the "built by the pipeline, never hand-edited" invariant) and
[`docs/runbooks/trigger-develop-pipeline.md`](docs/runbooks/trigger-develop-pipeline.md) (how to invoke it).

## Before you start

Read the always-load architecture concepts — new code must read like the code already here:

- [`docs/architecture/concepts/coding-standards.md`](docs/architecture/concepts/coding-standards.md)
- [`docs/architecture/concepts/tech-stack.md`](docs/architecture/concepts/tech-stack.md)
- [`docs/architecture/concepts/source-tree.md`](docs/architecture/concepts/source-tree.md)

## Verifying your change

**Pre-PR gate (run all four, in order):**

```bash
npm run typecheck && npm run lint && npm run sync-registry -- --check && npm run test:coverage
```

These are the exact checks CI enforces on every PR (see the CI contract below), so running them
locally first means no surprises.

> **Registry drift gate.** `npm run sync-registry -- --check` fails when the Status column of
> `docs/development/epic-registry.md` or `docs/tasks/task-registry.md` — or a keyed row of
> `docs/development/pipeline-review-remediation-plan.md` — has drifted from the work item's own
> frontmatter (the source of truth). If you changed a `status:` field, run `npm run sync-registry`
> (no flag) to regenerate the two registries, and hand-edit the remediation-plan row it names (the
> plan is reported but never auto-written). One command fixes the registries; the check then passes. Then run the runtime procedure in the
[README](README.md#verify-the-runtime-repeatable-procedure)
(`npm install` → `npm run typecheck` → `npm run lint` → `npm run test:coverage` → `npm run build` → `npm run dev`
→ invoke the example agent). The README is the single source of truth for the procedure; the deep
reference (env setup, troubleshooting, rollback) is
[`docs/runbooks/run-mastra-server.md`](docs/runbooks/run-mastra-server.md).

> `npm test` is a real runner
> (`node --experimental-strip-types --test "src/**/*.spec.ts" "scripts/**/*.spec.ts"`, 133 spec
> files) and must stay green. **CI and `pre-push` run `npm run test:coverage`** — the same suite plus
> `--experimental-test-coverage` and a 95% line-coverage floor — so that is the command to run before a
> PR. Pair it with the runtime procedure above and a content/`git status` review.

### Tooling scripts

| Script | What it does |
| --- | --- |
| `npm run typecheck` | `tsc --noEmit` over the strict `tsconfig.json` — type errors only, no emit. |
| `npm run lint` | `biome lint .` — lints `src/**` (config: `biome.jsonc`). Must report **0 errors**; warnings are a tracked backlog. |
| `npm run lint:fix` | `biome lint --write .` — applies safe lint auto-fixes. |
| `npm run format` | `biome format --write .` — formats `src/**` in place. |
| `npm run format:check` | `biome format .` — fails if any file is unformatted (no writes). |
| `npm run test:coverage` | The `test` suite plus `--experimental-test-coverage`, enforcing a **95% line-coverage floor** (`--test-coverage-lines=95`); writes `coverage/lcov.info` (gitignored). **This is the gate CI and `pre-push` run** — it replaces `npm test` rather than supplementing it. Read the denominator caveat in [`tech-stack.md`](docs/architecture/concepts/tech-stack.md) before trusting the number. |
| `npm run harness` | `node --import tsx --test "src/**/*.harness.ts"` — the 24 integration harnesses. Uses `tsx` because harness files import `@mastra/core` which is incompatible with `--experimental-strip-types`. Credential/network-dependent; runs nightly in CI, not per-PR. |
| `npm run publish:public` | `bash scripts/publish-public.sh` — republishes the public mirror (see [Publishing to the public mirror](#publishing-to-the-public-mirror)). Supports `--dry-run`, `--yes`, `--source=<branch>`, `--tag=<name>`. |

### CI contract

- **`.github/workflows/ci.yml`** runs on every PR and on pushes to `develop`/`main`: `npm ci` →
  `npm run typecheck` → `npm run lint` → `npm run sync-registry -- --check` → `npm run test:coverage`
  on Node 22.x. A PR must be green here to merge. `.githooks/pre-push` mirrors this sequence locally —
  keep the two in lockstep when changing either.
- **`.github/workflows/harness.yml`** runs the 24 harnesses **nightly** (and via
  `workflow_dispatch`), gated on the `RUN_HARNESSES` repo variable so secret-less contexts skip
  cleanly. Branch protection (require the `verify` check) is configured in the GitHub UI, not here.

## Publishing to the public mirror

This repo (`Gamaroff/syntact`, private) is where all development happens. The public,
source-available home is **[`Syntact-Labs/syntact`](https://github.com/Syntact-Labs/syntact)** — a
**one-way mirror** with a single `main` branch, force-pushed from `develop` on demand. Maintainers
develop here; external contributors fork the public repo and PR against its `main` (see
[`CONTRIBUTING.md`](CONTRIBUTING.md)).

To refresh the public mirror, from a clean `develop`:

```bash
git checkout develop && git pull
npm run publish:public -- --dry-run   # preview the snapshot + tag; pushes nothing
npm run publish:public                # squash → strip private CI → gate → force-push + tag
```

The script (`scripts/publish-public.sh`) squashes `develop` into a single orphan commit, removes
the credential-dependent workflows (`harness.yml`, `e2e.yml`, `e2e-live.yml` — only `ci.yml` ships
publicly), sanity-gates the snapshot (no DB/env files, `package.json` points at Syntact-Labs, and no
unexpected divergence from the source branch), then force-pushes over SSH and pushes the snapshot
tag. Private history is never touched.

### Pin the tag, not `main`

Every publish creates and pushes an annotated tag — `snapshot-YYYY-MM-DD` by default, override with
`--tag=<name>`. **Downstream consumers must pin the tag, never `main`.** Each publish force-pushes a
fresh orphan commit, which orphans its predecessor, so a `main` SHA is unreachable after the next
publish and cannot serve as a durable pin. The current pinnable ref is **`snapshot-2026-07-18`**:

```bash
git clone --branch snapshot-2026-07-18 --depth 1 git@github.com:Syntact-Labs/syntact.git
```

Published tags are never moved. Publishing twice in one day aborts on the tag collision — pass
`--tag=<name>` for the second publish. Publishing untagged is not possible.

### The divergence gate

The script **hard-fails** if the snapshot differs from the source branch by anything beyond the three
private workflow deletions. This is the only check that runs *after* the source branch is checked
out, so it is the only one that inspects the tree that actually ships — in particular it is the only
defence against a file that the current branch's `.gitignore` hides from the dirty-tree precondition
but `develop`'s does not, which `git add -A` then sweeps into the snapshot.

Fix a failure by adding the path to `.gitignore` (or cleaning it up) — not by bypassing the gate. If
a divergence is genuinely intended, extend `PRIVATE_WORKFLOWS` in the script, which is the single
source of truth for both the deletion and the gate. An allowlisted path that is *absent* warns rather
than aborts: nothing private leaked, but the allowlist has gone stale.

> **`--dry-run` is no longer fully offline.** The tag-collision check queries the public remote with
> `git ls-remote` (a read — it still pushes nothing). For offline validation, point `PUBLIC_REMOTE`
> at a local bare repo, which is also how the task's integration tests exercise the script.

> **Order matters.** Because public `main` is force-pushed, any accepted external PR must be merged
> into private `develop` **first**, or the next publish overwrites it. `develop` is always the
> single source of truth.

## Conventions

- **Strict ESM** (`package.json#type: module`), **Node ≥ 22.13.0**; named exports, kebab-case files
  suffixed by kind (`*-agent.ts`, `*-tool.ts`, `*-scorer.ts`).
- **Register additively** in `src/mastra/index.ts` — never alter or remove existing registrations.
- **Gitflow v3.0 + Conventional Commits** for branches and commit messages.
- **Never commit `.env` or secrets** — only `.env.example` (placeholders) is tracked.
- **Per-role model tiers** — agents are grouped into `code` / `review` / `analysis` tiers in
  `src/mastra/agents/model-config.ts`. Override a tier's primary model at deploy time via
  `MODEL_TIER_CODE` / `MODEL_TIER_REVIEW` / `MODEL_TIER_ANALYSIS` (a `provider/model-name` string).
  An override replaces the primary only; the committed fallback is always retained (FR7). Committed
  defaults: `code` → `deepseek/deepseek-v4-pro`, `review`/`analysis` → `deepseek/deepseek-v4-flash`
  (each with a `google/*` fallback). DeepSeek needs `DEEPSEEK_API_KEY`; keyless-safe (the `deepseek/*`
  primary passes through unmapped when the key is absent, so module load never throws — calls then fall
  over to the Google fallback). See `.env.example` and the README "Per-role model tiers" table.
- **Do not edit generated artifacts**: `.mastra/` and `src/mastra/public/` are git-ignored runtime output.
- **Plan files** are mirrored into the tracked `.plans/` directory by a `Stop` hook
  (`.claude/hooks/sync-plans.sh`): it copies plan-mode output from the global `~/.claude/plans/`,
  drops the harness's random-word suffix, and appends a 4-digit disambiguator
  (`…-lively-candy.md` → `…-3908.md`). The per-machine sync ledger (`.plans/.synced`) is git-ignored.

## Agent tooling

This repo is driven by many agent harnesses, so tooling stays vendor-neutral. `.agents/` is the
single canonical home; `.claude/*` are thin symlinks into it (`.claude/skills` → `.agents/skills`).
Reviewer/agent logic lives as a frontmatter-free `*.prompt.md` under `.agents/` with a thin
per-harness adapter — never in a vendor directory (there is no `.claude/agents/`). The last two
rules in the section above (never commit secrets; do not edit generated artifacts) are also enforced
for Claude Code by a `PreToolUse` guard hook
(`.claude/hooks/block-protected-paths.sh`). To add a Mastra tool/agent/scorer, use the
`new-mastra-component` skill. Full reference: [`docs/development/agent-tooling.md`](docs/development/agent-tooling.md).

## graphify (knowledge graph)

graphify is **manual/opt-in** here — it runs only when someone invokes `/graphify` (no PreToolUse
or git hooks). But if `graphify-out/graph.json` exists, the repo is already indexed, and for a
question about architecture, file relationships, call flow, or "where/how is X wired" you **may**
consult the graph instead of grepping cold: read `graphify-out/GRAPH_REPORT.md` (god nodes,
communities, surprising connections) for orientation, then use the CLI for detail —
`graphify query "<question>"`, `graphify explain "<concept>"`, `graphify path "<A>" "<B>"`. It's a
point-in-time snapshot (excludes `.agents/`); refresh with `/graphify . --update`. If `graphify` is
not on a subshell's `PATH`, invoke it as `$(cat graphify-out/.graphify_python) -m graphify …`. The
graph output under `graphify-out/` is git-ignored (machine-local), so its absence is normal.
