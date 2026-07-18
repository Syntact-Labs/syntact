# Storage / State Contract (deploy-time)

> **Audience:** whoever deploys syntact. This document is the **contract** between the portable syntact
> codebase and your infrastructure's storage/state backend. Everything here is **deploy-time config** —
> which managed backend you use, how you inject its connection details, and how you satisfy retention are
> your decisions. The repo supplies a portable **selection seam** and this contract; it bakes in no
> specific database, cluster, or secret-store.
>
> _This file is part of syntact's portable deployment-contract set. Sibling contracts
> (`index.md`, `deployment-contract.md`, `model-provider-contract.md`, `observability-metrics-contract.md`)
> are authored by their own tasks (103/101/105) and may not all exist yet — this contract is self-contained
> and does not depend on them. It picks up where `deployment-contract.md` §5 (writable storage path) leaves
> off, adding the backend requirements, the selection seam, and retention._

## 1. What syntact persists (the two domains)

syntact is a portable Mastra workflow framework. Its runtime keeps two kinds of state, both wired in the
composition root (`src/mastra/index.ts`) as one `MastraCompositeStore` (`id: 'composite-storage'`):

| Domain | Default engine (the `local` backend) | Backs | Contract: a durable backend must provide | Implemented durable option (`postgres`) |
|--------|--------------------------------------|-------|------------------------------------------|------------------------------------------|
| `default` | **LibSQL** — `file:./mastra.db` (`id: 'mastra-storage'`) | Mastra memory, workflows, scores, agents state | A **relational/SQL store** the `MastraCompositeStore` `default` domain can bind to (a LibSQL-equivalent). The durable system-of-record for run state. | `@mastra/pg` `PostgresStore` — the `default` domain (all of memory/workflows/scores/agents) on PostgreSQL. |
| `observability` | **DuckDB** — `./observability.duckdb` | The `MastraStorageExporter` target — observability spans/traces | A store for the `observability` domain that accepts the exporter's writes and supports the **retention/rotation** requirement in §4. | `PostgresStore`'s observability domain — retention-capable (unlike DuckDB), so `prune()` bounds it (§4). |

### Backends required + why (the T14/RAPP-550 determination)

syntact's runtime needs **both** domains durable in a long-running deployment, not just observability:

- **`default` (run state) — durable, cross-process.** The pipeline persists workflow snapshots and resumes
  interrupted runs (the resume-detector re-enters a run after a restart), and background/unattended runs must
  survive pod restarts and span replicas. On an ephemeral pod filesystem the local `mastra.db` is lost on
  restart, which breaks resumability. → a durable relational store is **required**, implemented as `postgres`.
- **`observability` — persistent + bounded.** Traces must persist for post-hoc analysis but must not grow
  without limit. → retention/rotation is **required** for a long-running deployment (§4).

The `postgres` backend satisfies both in one store. `local` remains the correct default for development and
CI (ephemeral, zero-config).

Every requirement above traces to a concrete construction in `src/mastra/index.ts` — there is no storage
need beyond these two domains. (The `MASTRA_PLATFORM_ACCESS_TOKEN` Mastra Cloud **exporter** toggle is a
separate, generic Mastra feature — it ships traces to Mastra Cloud when set, absent ⇒ local-only. It is
orthogonal to the storage backend and is not part of this contract.)

## 2. The selection seam (what you set)

The backend is selected through an additive seam — `createCompositeStorage` / `resolveStorageBackend` in
`src/mastra/storage-backend.ts` — that mirrors syntact's sandbox provider seam (`resolveProvider` /
`SYNTACT_SANDBOX_PROVIDER`). You point the runtime at a durable backend by **config, not code**:

| Env var | Required? | Meaning |
|---------|-----------|---------|
| `SYNTACT_STORAGE_BACKEND` | **Optional** | Selects the storage backend. **Unset ⇒ `local`** — the byte-for-byte current construction (LibSQL `file:./mastra.db` + DuckDB `./observability.duckdb`). Set to **`postgres`** for the shipped durable backend (both domains on Postgres). Any other value is an unwired extension point (throws). |
| `SYNTACT_STORAGE_POSTGRES_URL` | **When `postgres`** | PostgreSQL connection string (`postgresql://user:pass@host:5432/db`). The seam reads only this; selecting `postgres` without it throws rather than connecting to a silent default. Injected like every other secret (§3). |
| `SYNTACT_STORAGE_RETENTION` | **Optional** | A JSON [`RetentionConfig`](#4-retention--rotation-now-a-shipped-mechanism) — per-domain, per-table `maxAge`. Unset ⇒ nothing is pruned (keep forever; `local` default unchanged). Applied by `prune()` / `npm run prune-storage`. |

**Resolution order:** explicit argument → env → `'local'` (identical precedence to the sandbox seam).

**`local`-default invariant.** With `SYNTACT_STORAGE_BACKEND` unset (and no retention configured),
`createCompositeStorage()` builds the exact `MastraCompositeStore` the runtime has always used — an
unconfigured runtime is unchanged. A co-located unit test (`src/mastra/storage-backend.spec.ts`) pins this
default (a retention config is threaded in only when present, so the retention-less construction is untouched).

**`postgres` is the shipped durable backend (task.123).** Selecting `postgres` binds a single
`@mastra/pg` `PostgresStore` to **both** domains — so run state survives restarts and the observability
domain becomes retention-capable. Construction is lazy (a `pg.Pool` that connects on first query/init), so
no database round-trip happens at import time. Any backend id other than `local`/`postgres` is still an
unwired extension point: it raises a clear, actionable error (naming the backend and pointing here) rather
than silently falling back to local. This contract states what a durable backend must provide (§1) and what
it must satisfy (§4); the `postgres` backend meets both.

## 3. Connection details & the managed backend are yours

The **specific managed backend** (which relational store, which observability sink) and the **injection
mechanism** for its connection details (env var vs. mounted file, and the secret store behind it) are
**deployer decisions**, pushed out of the repo:

- The seam reads only `SYNTACT_STORAGE_BACKEND`. Any connection string / credentials your backend needs are
  injected the same way as syntact's other secrets — see `deployment-contract.md` §6 (secret list) and §4b
  (`CRED_<REF>_*` credential surface). The **mapping is 1:1** whether you use env vars, Kubernetes secret
  volumes, or a Vault agent.
- The repo commits **no** endpoint, cluster topology, or secret-store choice.

## 4. Retention / rotation (now a shipped mechanism)

The `observability` store **grows unbounded** under sustained use — an `~8.7 GB observability.duckdb`
(alongside an `~18 MB mastra.db`) has been observed at the repo root during dogfood runs. In a long-running
deployment this either **fills the volume** or, on an ephemeral filesystem, is **lost on restart**.

**The mechanism is now implemented (task.123).** syntact wires Mastra's native, table-granular, age-based
retention:

- **Declare policies** in `SYNTACT_STORAGE_RETENTION` — a JSON `RetentionConfig` mapping each domain's
  growth tables to a `maxAge` (`{ "observability": { "spans": { "maxAge": "7d" } }, "memory": { "messages":
  { "maxAge": "30d" } } }`). Unset ⇒ nothing is pruned (keep forever).
- **Apply them** by running `npm run prune-storage` on a **cron tick** (or call `pruneStorage(storage)` /
  `storage.prune()` directly). Prune is bounded, batched, resumable and cancellable — a `PruneResult` with
  `done: false` means eligible rows remain, so the next tick continues. `--drain` loops until every table is
  drained for a manual cleanup.

**The deployer still owns the policy, not the mechanism** — the window (`maxAge`), the cron cadence, and the
archival target are your choices; syntact ships the wiring, not a specific number. (In-run cost/metric
ceilings are a separate concern — see `observability-metrics-contract.md`, task 105.)

> **Caveat — the `local` DuckDB observability store has no native retention.** DuckDB (the `local`
> observability engine) implements no age-based retention primitive, so `prune()` **cannot** bound
> `./observability.duckdb`; a `retention.observability` policy is silently skipped for that adapter. Under
> `local`, observability retention therefore has two paths: (a) select the **`postgres`** backend, whose
> observability domain **is** retention-capable and is pruned by `prune()`; or (b) treat the gitignored
> local DuckDB file as a dev artifact and rotate/delete it operationally. `local`'s `default` (LibSQL) domain
> **is** retention-capable, so run-state growth is pruned under `local` too. This is why bounded observability
> is framed as a property of the **durable** backend (§1).

The `default` (run-state) domain does not strictly require rotation, but it **does** require durability across
restarts — back it with a writable, persistent path or a managed store (`deployment-contract.md` §5); the
`postgres` backend provides this.

## 5. MCP surface audit (least-privilege = none)

A deployment should grant a runtime exactly the external surface it reaches and **over-grant nothing**. An
audit of syntact's **actual** MCP dependency finds it is **empty** — the runtime uses **no MCP server**. A
deployment therefore needs to expose **no MCP surface**; provisioning any MCP server is a purely deploy-time
decision the framework does not require.

**Evidence (reproducible):**

| Check | Command / scope | Result |
|-------|-----------------|--------|
| Source scan | `grep -rniE '\bmcp\b\|mcpclient\|mcpserver\|@mastra/mcp' src/` | **0 matches** |
| Dependency scan | `grep -niE 'mcp' package.json` | **no matches** (no `@mastra/mcp`; `@mastra/*` deps are `core, duckdb, editor, evals, libsql, loggers, memory, observability`) |
| Tool-bearing agents | all **11** agents in `src/mastra/agents/**` that declare non-empty `tools` — `develop-agent`, `qa-fix-agent`, `qa-story-agent`, `finalise-agent`, `review-agent` (develop-story) and `develop-task-agent`, `qa-task-agent`, `qa-fix-task-agent`, `finalise-task-agent`, `review-task-agent` (develop-task) | every tool is a local `@mastra/core/tools` `createTool` — filesystem (`readFileTool`/`writeFileTool`/`editFileTool` via the Mastra `WorkspaceFilesystem`, `src/mastra/pipeline/tools/file-edit-tools.ts`), the sandbox git/run-command surface, or in-repo story/skill/qa helper tools. **None proxy an MCP server.** |
| Non-runtime fixtures | `weather-agent`, `gateway-smoke.smoke.ts` | Mastra starter/demo + smoke fixtures — not part of a production run. |
| External effects | git operations + (optional) tracker (issue/PR) operations | **Direct SDK clients**, not MCP: GitHub via `Octokit` (`octokit`), Jira via `Version3Client` (`jira.js`), Bitbucket via direct `fetch`, git via the local git tools — all under `src/mastra/pipeline/tracker/*` + the sandbox command seam. |

The analysis/reasoning agents (`pr-body-summariser`, `test-triage`, `surface-map`, `traceability-mapper`,
`loop-audit`, `resume-detector`, `qa-code-review`, `tracker-poll`, `commit-agent`, `commit-task-agent`)
declare empty `tools: {}` — no surface at all. The "least-privilege MCP surface = **none**" claim is thus
**exhaustive and falsifiable**, not a sampled assertion: re-run the two greps and re-inspect the agent
`tools` fields to reconfirm.

## 6. Rollback

The seam is additive and `local`-defaulting, so rollback is instant:

- **Config-level (instant):** unset `SYNTACT_STORAGE_BACKEND` (or set it to `local`). The runtime rebuilds
  the exact prior `MastraCompositeStore` (`file:./mastra.db` + `./observability.duckdb`) — no behavioural
  change.
- **Code-level:** because the `local` branch is byte-for-byte the historical construction, removing the seam
  and inlining the store again is a mechanical revert that cannot silently change the runtime's current
  local-file behaviour.
- The contract itself is documentation — a superseding backend decision is a new revision of this doc, not a
  code rollback.

## 7. References

- `src/mastra/storage-backend.ts` — the `resolveStorageBackend` / `createCompositeStorage` selection seam
  (`SYNTACT_STORAGE_BACKEND`, `local` default; the `postgres` durable branch via `@mastra/pg`;
  `resolvePostgresConnectionString`, `resolveRetention`, `pruneStorage`) + `src/mastra/storage-backend.spec.ts`
  (pins the default + backend selection + retention) and `storage-backend.postgres.spec.ts` (opt-in live proof).
- `scripts/prune-storage.ts` (`npm run prune-storage`) — the cron/rotation entry point that applies
  `SYNTACT_STORAGE_RETENTION` via `prune()`.
- `src/mastra/index.ts` — composition root: `storage: createCompositeStorage()`; the `MASTRA_PLATFORM_ACCESS_TOKEN`
  observability-exporter gate (orthogonal, untouched).
- `src/mastra/pipeline/workspace/sandbox.ts` — `resolveProvider` / `SYNTACT_SANDBOX_PROVIDER`, the
  config-driven-backend precedent this seam mirrors.
- `src/mastra/pipeline/tools/file-edit-tools.ts`, `src/mastra/pipeline/tracker/*` — the MCP-audit evidence
  (filesystem tools + direct-SDK external effects, not MCP).
- [`index.md`](index.md) — deployment overview + contract index.
- [`deployment-contract.md`](deployment-contract.md) — §5 writable storage path / volume / egress, §4b + §6
  the credential/secret surface this contract's connection-detail injection reuses.
- `docs/production/production-roadmap.md` — Track A A5 (state/storage contract) and A6 (MCP tool-surface audit).
