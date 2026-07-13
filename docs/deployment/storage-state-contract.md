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

| Domain | Default engine (the `local` backend) | Backs | Contract: a durable backend must provide |
|--------|--------------------------------------|-------|------------------------------------------|
| `default` | **LibSQL** — `file:./mastra.db` (`id: 'mastra-storage'`) | Mastra memory, workflows, scores, agents state | A **relational/SQL store** the `MastraCompositeStore` `default` domain can bind to (a LibSQL-equivalent). This is the durable system-of-record for run state. |
| `observability` | **DuckDB** — `./observability.duckdb` | The `MastraStorageExporter` target — observability spans/traces | A store for the `observability` domain that accepts the exporter's writes and supports the **retention/rotation** requirement in §4. |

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
| `SYNTACT_STORAGE_BACKEND` | **Optional** | Selects the storage backend. **Unset ⇒ `local`** — the byte-for-byte current construction (LibSQL `file:./mastra.db` + DuckDB `./observability.duckdb`). A non-`local` value names the durable backend you wire for a long-running deployment. |

**Resolution order:** explicit argument → `SYNTACT_STORAGE_BACKEND` env → `'local'` (identical precedence to
the sandbox seam).

**`local`-default invariant.** With `SYNTACT_STORAGE_BACKEND` unset, `createCompositeStorage()` builds the
exact `MastraCompositeStore` the runtime has always used — an unconfigured runtime is unchanged. A co-located
unit test (`src/mastra/storage-backend.spec.ts`) pins this default.

**Non-`local` is a deployer extension point.** The framework deliberately ships only the `local` backend —
which managed store you use is a deploy-time decision, so selecting an unbundled backend raises a clear,
actionable error (naming the backend and pointing here) rather than silently falling back to local. Wiring a
specific durable backend to the `default`/`observability` domains is the deployer's step; this contract
states only what that backend must provide (§1) and what it must satisfy (§4).

## 3. Connection details & the managed backend are yours

The **specific managed backend** (which relational store, which observability sink) and the **injection
mechanism** for its connection details (env var vs. mounted file, and the secret store behind it) are
**deployer decisions**, pushed out of the repo:

- The seam reads only `SYNTACT_STORAGE_BACKEND`. Any connection string / credentials your backend needs are
  injected the same way as syntact's other secrets — see `deployment-contract.md` §6 (secret list) and §4b
  (`CRED_<REF>_*` credential surface). The **mapping is 1:1** whether you use env vars, Kubernetes secret
  volumes, or a Vault agent.
- The repo commits **no** endpoint, cluster topology, or secret-store choice.

## 4. Retention / rotation (a hard requirement for the observability domain)

The `observability` DuckDB file **grows unbounded** under sustained use — a `~5.7 GB observability.duckdb`
(alongside an `~18 MB mastra.db`) has been observed at the repo root during dogfood runs. In a long-running
deployment this either **fills the volume** or, on an ephemeral filesystem, is **lost on restart**.

**Requirement (not a shipped policy):** a durable observability backend **MUST** provide retention/rotation
or otherwise **bounded growth** so a deployment does not exhaust its storage or lose observability across
restarts. syntact does **not** design a specific retention policy — the window, rotation cadence, and
archival target are the deployer's backend concern. (In-run cost/metric ceilings are a separate concern —
see `observability-metrics-contract.md`, task 105.)

The `default` (run-state) domain does not require rotation, but it **does** require durability across
restarts — back it with a writable, persistent path or a managed store (`deployment-contract.md` §5).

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
  (`SYNTACT_STORAGE_BACKEND`, `local` default) + `src/mastra/storage-backend.spec.ts` (pins the default).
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
