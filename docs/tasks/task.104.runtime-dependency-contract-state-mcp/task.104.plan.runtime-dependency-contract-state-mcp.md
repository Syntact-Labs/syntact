---
id: task.104.plan
title: "Implementation Plan: Storage/state backend contract + selection seam & MCP surface"
type: plan
task-ref: task.104.runtime-dependency-contract-state-mcp.md
---

# Implementation Plan: Storage/state backend contract + selection seam & MCP surface

> Requirements and success criteria:
> [task.104.runtime-dependency-contract-state-mcp.md](task.104.runtime-dependency-contract-state-mcp.md)

## Overview

syntact is a portable Mastra workflow framework deployable to any cloud or local infrastructure. This
task keeps it portable by making one runtime seam **selectable** and one runtime surface **documented**,
pushing every infrastructure-specific choice out to whoever deploys it:

1. **Storage/state selection seam + contract (A5).** Build an additive `resolveStorageBackend` selector
   (env-driven, `local` default) so a deployer can point the runtime at a durable backend without editing
   framework source, and document the backend contract generically in `docs/deployment/storage-state-contract.md`.
2. **MCP surface audit (A6).** Record the least-privilege MCP surface a run actually reaches — the evidence
   shows **zero** — so a deployment over-grants nothing.

The guiding principle is **portable seam + documented contract in-repo; infrastructure specifics to the
deployer**. The build-vs-spec question is resolved toward **BUILD**: the additive `local`-default seam and
its unit test land in this task; which managed backend a deployment actually uses is deploy-time config.

## Ground-truth references (verified before planning)

- `src/mastra/index.ts` (storage block) — `storage: new MastraCompositeStore({ id: 'composite-storage',
  default: new LibSQLStore({ id: 'mastra-storage', url: 'file:./mastra.db' }), domains: { observability:
  new DuckDBStore({ path: './observability.duckdb' }).observability } })`. The in-file comment confirms the
  paths are "relative to the runtime CWD" and that `mastra dev` runs with `cwd = src/mastra/public/`.
- `src/mastra/index.ts` (observability block) — `Observability` config: `exporters: [ new MastraStorageExporter(),
  ...(process.env.MASTRA_PLATFORM_ACCESS_TOKEN ? [new MastraPlatformExporter()] : []) ]`. `MASTRA_PLATFORM_ACCESS_TOKEN`
  is a generic, optional Mastra Cloud exporter toggle — orthogonal to this task and left untouched. The
  *storage backends* are hard-coded to local files; that is the seam this task makes selectable.
- `src/mastra/pipeline/workspace/sandbox.ts` — `export type SandboxProvider = 'local' | 'remote-stub';`
  and `resolveProvider(provider?) => provider ?? process.env.SYNTACT_SANDBOX_PROVIDER ?? 'local'`. This is
  the config-driven-backend precedent to mirror in Phase 1.
- MCP audit baseline: `grep -rniE '\bmcp\b|mcpclient|mcpserver|@mastra/mcp' src/` returns **no matches**;
  `grep -niE 'mcp' package.json` returns **nothing**. Direct SDK clients live under `src/mastra/pipeline/tracker/`
  for git and (optional) tracker operations — the tracker adapters use direct vendor SDKs, not MCP.
- Tool-bearing agents: `develop-agent`, `finalise-task-agent`, and `qa-fix-task-agent` declare non-empty
  `tools`, but they import `readFileTool`/`writeFileTool`/`editFileTool` from
  `src/mastra/pipeline/tools/file-edit-tools.ts` — **filesystem** operations backed by the Mastra
  `WorkspaceFilesystem`, not MCP proxies.
- Observed artifact: a `~5.7G observability.duckdb` and an `18M mastra.db` at the repo root during dogfood.

## Phase-by-Phase Implementation Guide

### Phase 1 — Build the storage-backend selection seam (SC: Functional #1, #2; Code Quality) · Risk: Medium

**Goal:** an additive, `local`-defaulting `resolveStorageBackend` seam so a deployer selects a durable
backend by config, and an unconfigured runtime is byte-for-byte unchanged.

**Steps:**

1. **Add the selector in its own module** `src/mastra/storage-backend.ts` (NOT inline in `index.ts` — see the import-safety note below), mirroring `sandbox.ts` exactly (explicit arg → env var → `local` default):

   ```ts
   // src/mastra/storage-backend.ts
   // SYNTACT_STORAGE_BACKEND = 'local' (default) | <deployer-selected durable backend id>
   export type StorageBackend = 'local' | (string & {});
   export function resolveStorageBackend(explicit?: StorageBackend): StorageBackend {
     return explicit ?? (process.env.SYNTACT_STORAGE_BACKEND as StorageBackend) ?? 'local';
   }
   ```

   > **Import-safety (review.2):** `src/mastra/index.ts` runs `import './agents/openmodel-env'` and constructs a live `new Mastra({...})` at module top-level, so it is NOT import-safe — a co-located `index.spec.ts` would boot the whole composition root. Keep the resolver + type in `storage-backend.ts` with **package imports only** (no relative imports), mirroring `sandbox.ts`, so `node --experimental-strip-types --test` can run the co-located `storage-backend.spec.ts` standalone.

2. **Import the resolver into `index.ts` and route `MastraCompositeStore` construction through it.** The `local` branch MUST construct
   the identical store the composition root builds today (LibSQL `file:./mastra.db` default + DuckDB
   `./observability.duckdb` observability), so an unconfigured runtime is unchanged. Non-`local` branches
   are extension points the deployer wires to a durable backend — the repo does not pick one. Do **not**
   touch the `MASTRA_PLATFORM_ACCESS_TOKEN` exporter gate — that is an orthogonal, already-config-driven,
   generic Mastra Cloud seam.

3. **Add the unit test** `src/mastra/storage-backend.spec.ts` (co-located, mirroring `sandbox.spec.ts`:
   `node:test` + `node:assert/strict`, relative import of `./storage-backend.ts`): assert `resolveStorageBackend`
   returns `local` when `SYNTACT_STORAGE_BACKEND` is unset and honours the explicit-arg / env precedence. Keep
   `npm test` / `npm run typecheck` / `npm run lint` clean.

**Deliverable:** the `resolveStorageBackend` seam (`src/mastra/storage-backend.ts`) + co-located
`storage-backend.spec.ts`, wired into `src/mastra/index.ts`.

### Phase 2 — Audit the MCP surface (SC: Functional #3) · Risk: Low

**Goal:** record the least-privilege MCP surface a run reaches (evidence: zero).

**Steps:**

1. **Reproduce and document the source audit:**
   - `grep -rniE '\bmcp\b|mcpclient|mcpserver|@mastra/mcp' src/` → expect no matches.
   - `grep -niE 'mcp' package.json` → expect nothing (no MCP dependency).

2. **Inspect every tool-bearing agent (exhaustive, review.2).** Enumerate all **11** agents in
   `src/mastra/agents/**` that declare a non-empty `tools` field — `develop-agent`, `qa-fix-agent`,
   `qa-story-agent`, `finalise-agent`, `review-agent` (develop-story), and `develop-task-agent`,
   `qa-task-agent`, `qa-fix-task-agent`, `finalise-task-agent`, `review-task-agent` (develop-task) — this is
   the one place a superficial "no MCP" grep could be wrong. Confirm each composes only local `createTool`
   definitions: `readFileTool`/`writeFileTool`/`editFileTool` (filesystem via the Mastra `WorkspaceFilesystem`),
   the sandbox git/run-command tools, and in-repo story/skill/qa helper tools — **none proxy an MCP server**.
   Note the demo/smoke fixtures (`weather-agent`, `gateway-smoke.smoke.ts`) as non-runtime, and that the
   analysis/reasoning agents (`pr-body-summariser`, `test-triage`, `surface-map`, etc.) carry empty `tools: {}`.

3. **Confirm the direct-client path.** Show the core loop's external effects — git operations and (optional)
   tracker (issue/PR) operations — route through git and the direct-SDK-client tracker seam under
   `src/mastra/pipeline/tracker/*`, i.e. **not** MCP.

4. **Record the least-privilege surface** with an explicit "don't over-grant" rationale: the minimal set is
   **empty**, each declined server justified by the audit. Whether any MCP server is exposed at deploy time
   is the deployer's call; the framework requires none.

**Deliverable:** the MCP-surface audit result, folded into `docs/deployment/storage-state-contract.md`.

### Phase 3 — Document the portable backend contract (SC: Performance; Migration/Docs) · Risk: Low

**Goal:** author `docs/deployment/storage-state-contract.md` — the generic, deployer-facing contract.

**Steps:**

1. **Describe what a durable backend must provide**, tracing each requirement to the code:
   - A relational store for the `default` `MastraCompositeStore` domain (LibSQL-equivalent) — backs Mastra
     memory/workflows/scores/agents state.
   - A store for the `observability` domain (DuckDB today) — the `MastraStorageExporter` target.

2. **Document the selection seam.** Explain `SYNTACT_STORAGE_BACKEND`, the `local` default (byte-for-byte
   unchanged), and that non-`local` values select a deployer-provided durable backend. State that connection
   detail injection (env var vs. mounted file) and the specific managed backend are **deployer decisions**,
   pushed out of the repo. Cross-reference `docs/deployment/deployment-contract.md` and the `docs/deployment/index.md`
   entry point for the containerisation/secrets concerns that consume this seam.

3. **Name the observability retention/rotation requirement.** Given the observed multi-GB `observability.duckdb`
   growth, state generically that a durable observability backend MUST provide retention/rotation (or bounded
   growth) so a deployment does not fill its filesystem or lose data on restart. Do **not** design a specific
   policy — that is the deployer's backend concern.

4. **Fold in the MCP audit result** from Phase 2: the runtime requires no MCP surface; any MCP provisioning
   is a deploy-time decision.

**Deliverable:** `docs/deployment/storage-state-contract.md`.

## Sequencing & Dependencies

- **Phase 2 (MCP audit)** is independent and low-risk — it can run in parallel with Phase 1.
- **Phases 1 + 2 → Phase 3:** the contract doc consumes the seam design (Phase 1) and the audit result (Phase 2).
- **No external stakeholder gate.** Every decision is settled by in-repo evidence (code + reproducible
  commands). Infrastructure specifics are deliberately deferred to the deployer, not blocked on an external
  answer.

## Verification

- **Config seam:** a unit test asserts `resolveStorageBackend` defaults to `local` when unset and constructs
  the current composite store unchanged; gates stay green.
- **No-regression:** with no config set, `src/mastra/index.ts` builds the identical `MastraCompositeStore` as
  today (LibSQL default + DuckDB observability).
- **MCP:** the least-privilege surface (none) is backed by the reproducible grep/dependency command trail plus
  the tool-bearing-agent inspection (filesystem tools, not MCP), so "none" is falsifiable.
- **Contract:** every backend requirement in `docs/deployment/storage-state-contract.md` traces to a
  `default`/`observability` domain in `src/mastra/index.ts`.

## Rollback

The seam is additive and `local`-defaulting: removing it or forcing the default restores the exact prior
local-file construction. The contract is documentation — a superseding decision is a new doc revision. No
change can silently alter the runtime's current local-file behaviour.
</content>
