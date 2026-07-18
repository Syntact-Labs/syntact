---
id: task.104
title: "Storage/state backend contract + selection seam & MCP surface audit"
type: task
description: "Build the additive local-default storage-backend selection seam, document the portable storage/state backend contract, and audit the runtime's MCP surface (currently zero)."
category: infrastructure
status: accepted
priority: Medium
created: 2026-07-11
updated: 2026-07-13
completed_date: 2026-07-13
pr_number: 423
estimated_effort_hours: 16
github_issue: 401
---

# Task 104: Storage/state backend contract + selection seam & MCP surface audit

**Status:** Accepted
**Review**: ✅ All review recommendations from `task.104.review.2.state-storage-mcp-contract.md` implemented 2026-07-13
**GitHub Issue:** [#401](https://github.com/Gamaroff/syntact/issues/401)
**Source:** `docs/production/production-roadmap.md` — Track A items **A5** ("State / storage contract") and **A6** ("MCP tool-surface audit").

## Overview

syntact is a portable Mastra workflow framework deployable to any cloud or local infrastructure. This task hardens two runtime-dependency seams so the framework stays portable while pushing all infrastructure specifics to whoever deploys it:

1. **Storage/state backend selection seam + contract.** Today the runtime persists to **local, CWD-relative files** — a LibSQL `mastra.db` for Mastra state and an `observability.duckdb` file for the observability domain. That is fine for local/dev use but is not a durable/shared backend for a long-running deployment. This task **builds** an additive `resolveStorageBackend` selection seam (env-driven, local-file default) so a deployer can point the runtime at a durable backend without code changes, and **documents the backend contract generically** so any deployer knows what a durable backend must provide.
2. **MCP surface audit.** The core pipeline drives git operations and (optional) tracker operations via **direct SDK clients**, not MCP. An audit confirms the runtime's real MCP dependency (currently **zero**) so a deployment grants exactly what a run reaches and over-grants nothing.

- **Scope:** an additive selection seam in the composition root (`src/mastra/index.ts`), a portable backend contract in the new neutral `docs/deployment/` tree, and an in-repo MCP-surface audit.
- **Key deliverables:** (1) the `resolveStorageBackend` seam with a `local` default that leaves an unconfigured runtime byte-for-byte unchanged, plus a unit test pinning the default; (2) `docs/deployment/storage-state-contract.md` describing what a durable backend must provide and stating that which managed backend a deployment uses is deploy-time config; (3) the MCP-surface audit result (least-privilege surface, expected empty) recorded in the contract.
- **Expected outcome:** the framework exposes a portable, documented storage-backend seam and a documented (near-empty) MCP surface; every company/infrastructure specific is a deploy-time decision the deployer makes, not a hard-coded assumption in the repo.

## Motivation

The framework's *logic* is production-grade, but two runtime seams still bake in a **single, local, hard-coded** posture that blocks clean portability:

**Storage/state is a live gap.** Both stores are opened relative to the runtime CWD (`file:./mastra.db`, `./observability.duckdb`). In a long-running container that CWD-relative, ephemeral-filesystem behaviour means state either vanishes on restart or grows unbounded on a local volume. The `observability.duckdb` file is not theoretical — a `~5.7G observability.duckdb` has been observed at the repo root during dogfood runs. The fix is **not** to pick a specific managed backend in the repo (that is the deployer's call) — it is to make the backend **selectable** via config with the current local behaviour as the default, and to document generically what a durable backend must provide.

**MCP over-granting is the opposite risk.** The core loop's external effects — git operations and (optional) tracker (issue/PR) operations — go through **direct SDK clients**, not MCP. Wiring in MCP servers the runtime never calls would widen the attack surface and the secret/egress footprint for no functional gain. The least-privilege principle demands the contract grant only what an audited run demonstrably reaches — which the audit shows is nothing.

Both seams, once portable and documented, let any deployer stand up exactly the storage backend and MCP surface their environment needs, without editing framework source.

## Technical Background

**Storage/state — current wiring (verified in `src/mastra/index.ts`).** The Mastra composition root builds a `MastraCompositeStore` (`id: 'composite-storage'`) whose:

- `default` domain is a `LibSQLStore` (`id: 'mastra-storage'`, `url: 'file:./mastra.db'`) — this backs Mastra memory/workflows/scores/agents state.
- `observability` domain is a `DuckDBStore` (`path: './observability.duckdb'`) — the target of the `MastraStorageExporter` in the `Observability` config.

Observability spans flow to `MastraStorageExporter()` (always registered) → the composite store's `observability` (DuckDB) domain. A `MastraPlatformExporter()` is added **only** when `MASTRA_PLATFORM_ACCESS_TOKEN` is set (absent ⇒ local-only, no error). `MASTRA_PLATFORM_ACCESS_TOKEN` is a **generic, optional Mastra Cloud exporter toggle** (a stock Mastra feature) — it is orthogonal to this task and is left untouched. There is already a config-driven exporter seam, but the *storage backends themselves are hard-coded to local files* — that is the gap this task closes. The in-file comment notes the paths are "relative to the runtime CWD" and that under `mastra dev` the server runs with `cwd = src/mastra/public/`, so the bare `file:./mastra.db` / `./observability.duckdb` land under `src/mastra/public/` where the Epic 1 `.gitignore` globs already cover them.

**The sandbox seam is the precedent to mirror.** `src/mastra/pipeline/workspace/sandbox.ts` already models "config, not code" backend selection: `SandboxProvider = 'local' | 'remote-stub'`, resolved by `resolveProvider(explicit → SYNTACT_SANDBOX_PROVIDER env → 'local')`. The storage selection seam mirrors this pattern exactly — an env/config-selected backend with `local` as the default — rather than inventing a new configuration mechanism.

**MCP — actual dependency (verified by audit).** A case-insensitive grep for `mcp` / `MCPClient` / `MCPServer` / `@mastra/mcp` across `src/` returns **no matches**, and `package.json` declares **no MCP dependency**. The pipeline's external effects route through **direct SDK clients**, not MCP: git operations, plus (optional) tracker operations via the adapter seam under `src/mastra/pipeline/tracker/` (the tracker adapters use direct vendor SDKs, not MCP). The **tool-bearing agents** were also inspected: `develop-agent`, `finalise-task-agent`, and `qa-fix-task-agent` each declare non-empty `tools`, but those tools are **filesystem** operations (`readFileTool` / `writeFileTool` / `editFileTool` from `src/mastra/pipeline/tools/file-edit-tools.ts`, backed by the Mastra `WorkspaceFilesystem`) — **none proxy an MCP server**. The audit's job is to record this rigorously and state the least-privilege list — expected empty — with reasons.

**Portability principle.** Which managed backend a deployment uses (relational store, cache, observability sink), and whether any MCP server is exposed at all, are **deploy-time decisions** owned by the deployer. The repo's job is to expose a portable seam and a documented contract — not to encode any specific infrastructure choice, cluster topology, or secret-injection mechanism.

## Scope

### In Scope ✅

- **Building** the additive `resolveStorageBackend` selection seam in `src/mastra/index.ts` (env key `SYNTACT_STORAGE_BACKEND`, resolution order explicit → env → `local` default), mirroring `resolveProvider` in `sandbox.ts`, with a unit test pinning the `local` default so an unconfigured runtime is byte-for-byte unchanged.
- **Documenting** the portable storage/state backend contract in the new neutral `docs/deployment/storage-state-contract.md`: what a durable backend must provide (a LibSQL-equivalent relational store for the `default` `MastraCompositeStore` domain + a store for the DuckDB observability domain), and that **which** managed backend a deployment uses is deploy-time config.
- Naming the **multi-GB observability retention/rotation** as a generic **requirement** in the contract (the deployer's backend concern) — without designing a specific policy.
- Auditing the **actual MCP dependency** of a production run (core loop + tool-bearing agents) and recording the **least-privilege MCP surface** (expected empty) in the contract, with a "don't over-grant" rationale.

### Out of Scope ❌

- **Provisioning or selecting** any specific managed backend (standing up PostgreSQL/Redis/etc.) — that is the deployer's decision; the contract only states what a backend must provide.
- Standing up or configuring any **MCP server** — this task only states the required surface (none).
- The **secrets/connection-detail injection mechanism** (env var vs. mounted file, and the secret store behind it) — the deployer's choice; the contract references the seam's env input without prescribing the injection mechanism.
- **Container/Dockerfile** authoring, workload shape, and egress allow-list — a separate deployment concern (see `docs/deployment/deployment-contract.md`).
- Building a **remote sandbox provider** — the sandbox seam is cited only as the config-pattern precedent.
- Changing the **observability exporter** choice (already gated by the generic `MASTRA_PLATFORM_ACCESS_TOKEN` Mastra Cloud toggle); this task addresses the *storage backend*, not the exporter.
- **Authoring the other `docs/deployment/` contract files** (deployment, model-provider, observability-metrics); this task references them but only creates `storage-state-contract.md`.

## Breaking Changes

**None — additive seam + contract doc.** The selection seam MUST default to the current local-file behaviour (`local`), so an unconfigured runtime behaves exactly as today. No change to the `default`/`observability` domain semantics, no change to the existing `MASTRA_PLATFORM_ACCESS_TOKEN` exporter gate, and no change to the tracker/git direct-client paths.

## Implementation Plan

> Detailed implementation guide: [task.104.plan.runtime-dependency-contract-state-mcp.md](task.104.plan.runtime-dependency-contract-state-mcp.md)

### Phase 1 — Build the storage-backend selection seam (additive, local-default)

**Risk:** Medium. Introducing a seam touches the composition root; it must default to today's local behaviour and not disturb the `MASTRA_PLATFORM_ACCESS_TOKEN` exporter gate or the composite-store domain semantics.

Files: new `src/mastra/storage-backend.ts` (resolver + `StorageBackend` type — package-imports-only, mirroring `sandbox.ts`), `src/mastra/index.ts` (imports the resolver and routes storage construction through it), `src/mastra/pipeline/workspace/sandbox.ts` (the `SYNTACT_SANDBOX_PROVIDER` config-pattern precedent).

> **Module placement (review.2):** the resolver + `StorageBackend` type MUST live in their **own module** (`src/mastra/storage-backend.ts`), NOT inline in `index.ts`. `index.ts` is not import-safe — it runs `import './agents/openmodel-env'` and constructs a live `new Mastra({...})` at module top-level, so a co-located `index.spec.ts` would boot the whole composition root. Mirror `sandbox.ts`: package-imports-only (no relative imports) so `node --experimental-strip-types --test` can run the co-located `storage-backend.spec.ts` standalone.

- [x] Add `resolveStorageBackend(explicit?) => explicit ?? (process.env.SYNTACT_STORAGE_BACKEND as StorageBackend) ?? 'local'` in a new `src/mastra/storage-backend.ts`, mirroring `resolveProvider` in `sandbox.ts` (same arg → env → default precedence and `as StorageBackend` cast idiom).
- [x] Import the resolver into `src/mastra/index.ts` and route `MastraCompositeStore` construction through it; the `local` branch MUST build the identical store as today (LibSQL `file:./mastra.db` default + DuckDB `./observability.duckdb` observability).
- [x] Add a co-located `src/mastra/storage-backend.spec.ts` (node:test + node:assert/strict, relative import of `./storage-backend.ts`) asserting the selector defaults to `local` when unset; keep `npm test` / `npm run typecheck` / `npm run lint` clean.

### Phase 2 — Audit the MCP surface (in-repo deliverable)

**Risk:** Low. The evidence (no `mcp` references in `src/`, no MCP dependency in `package.json`, direct SDK clients for git and optional tracker operations) already points to zero; the residual risk is only missing a tool-bearing-agent MCP usage — which the audit below closes.

Files: `src/mastra/` (grep for `mcp` / `MCPClient` / `@mastra/mcp`), `package.json`, `src/mastra/pipeline/tracker/*` (direct-SDK-client evidence for optional tracker integration), the tool-bearing agents (`develop-agent`, `finalise-task-agent`, `qa-fix-task-agent`), `src/mastra/pipeline/tools/file-edit-tools.ts`.

- [x] Re-run and document the source/dependency audit (`grep -rniE '\bmcp\b|mcpclient|mcpserver|@mastra/mcp' src/` → no matches; `grep -niE 'mcp' package.json` → nothing).
- [x] Inspect **every** tool-bearing agent, not just a sample — enumerate all agents in `src/mastra/agents/**` that declare a non-empty `tools` field (there are **11**: `develop-agent`, `qa-fix-agent`, `qa-story-agent`, `finalise-agent`, `review-agent`, `develop-task-agent`, `qa-task-agent`, `qa-fix-task-agent`, `finalise-task-agent`, `review-task-agent`, plus the shared file/skill/qa helper tools they compose) and confirm each declares only local `createTool` definitions (filesystem `readFileTool`/`writeFileTool`/`editFileTool` via the Mastra `WorkspaceFilesystem`, or the sandbox git/run-command + story/skill/qa helper tools) — **none proxy an MCP server**. Explicitly note the demo/smoke fixtures (`weather-agent`, `gateway-smoke.smoke.ts`) as non-runtime. This makes the "none" claim exhaustive rather than a 3-agent sample.
- [x] Confirm the core loop drives git operations and (optional) tracker operations via direct SDK clients, not MCP; record the least-privilege surface (expected empty) with a "don't over-grant" rationale.

### Phase 3 — Document the portable backend contract

**Risk:** Low. Documentation only; lands the generic contract in the neutral deployment tree.

Files: `docs/deployment/storage-state-contract.md` (new), `docs/deployment/index.md` (link target — referenced, authored elsewhere).

- [x] Write `docs/deployment/storage-state-contract.md`: what a durable backend must provide (relational store for the `default` domain + a store for the observability domain), the `SYNTACT_STORAGE_BACKEND` selection seam and its `local` default, and that which managed backend a deployment uses is deploy-time config.
- [x] State the multi-GB observability retention/rotation as a generic **requirement** the deployer's backend must satisfy (no specific policy designed here).
- [x] Record the MCP-surface audit result (least-privilege surface = none) in the contract.

## Files Summary

**Modify (source):**
- `src/mastra/index.ts` — import `resolveStorageBackend` (from the new module) and route `MastraCompositeStore` construction through it; `local` default preserves today's LibSQL + DuckDB construction. The `MASTRA_PLATFORM_ACCESS_TOKEN` exporter gate is left untouched.

**Add (source):**
- `src/mastra/storage-backend.ts` — the `resolveStorageBackend` resolver + `StorageBackend` type (package-imports-only, mirroring `sandbox.ts`; kept out of `index.ts` because `index.ts` is not import-safe).
- `src/mastra/storage-backend.spec.ts` — a co-located unit test asserting the `local` default (mirroring `sandbox.spec.ts`; runs under `node --experimental-strip-types --test` without booting Mastra).

**Add (docs):**
- `docs/deployment/storage-state-contract.md` — the portable storage/state backend contract + MCP-surface audit result.

**Audited / referenced (source):**
- `src/mastra/pipeline/workspace/sandbox.ts` — the `resolveProvider` / `SYNTACT_SANDBOX_PROVIDER` config-pattern precedent.
- `src/mastra/pipeline/tracker/*` — direct-SDK-client evidence (optional tracker integration) that the core loop does not use MCP.
- `src/mastra/pipeline/tools/file-edit-tools.ts` + the tool-bearing agents — evidence that agent tools are filesystem, not MCP.
- `package.json` — dependency scan (no MCP dependency; tracker SDKs present for optional integration).

**Referenced (docs, authored elsewhere):**
- `docs/deployment/index.md`, `docs/deployment/deployment-contract.md`, `docs/production/production-roadmap.md` (Track A A5/A6 lineage).

## Testing Strategy

- **Config-seam regression (built):** a unit test asserts `resolveStorageBackend` defaults to `local` when `SYNTACT_STORAGE_BACKEND` is unset and that the resulting `MastraCompositeStore` is constructed identically to today (LibSQL default + DuckDB observability). Mirrors the `resolveProvider` default test in the sandbox spec.
- **No-regression proof:** with no config set, `src/mastra/index.ts` constructs the identical composite store as today — confirmed by the unchanged default path and the unit test.
- **MCP audit proof:** the least-privilege surface is backed by a reproducible command trail — the `src/` grep returning no matches, the `package.json` scan showing no MCP dependency, and the tool-bearing-agent inspection showing filesystem-only tools — so the "none" conclusion is falsifiable, not asserted.
- **Contract review:** `docs/deployment/storage-state-contract.md` is reviewable against `src/mastra/index.ts` — every backend requirement traces to a `default`/`observability` domain in the code.
- **Gates:** `npm test` / `npm run typecheck` / `npm run lint` stay clean.

## Success Criteria

**Functional**
- [x] `resolveStorageBackend` is added in its own module `src/mastra/storage-backend.ts` (imported by `src/mastra/index.ts`), resolving explicit → `SYNTACT_STORAGE_BACKEND` env → `local` default, mirroring `resolveProvider`.
- [x] The `MastraCompositeStore` construction in `index.ts` routes through the resolver; the `local` branch builds the identical store as today.
- [x] The MCP-surface audit is recorded (least-privilege surface = none), backed by the source/dependency scan and an **exhaustive** tool-bearing-agent inspection (all 11 tool-bearing agents enumerated, demo/smoke fixtures noted as non-runtime).

**Performance**
- [x] The contract names the observed multi-GB `observability.duckdb` growth as a generic retention/rotation **requirement** a durable backend must satisfy, so a deployment does not fill its filesystem or lose observability on restart.

**Code Quality**
- [x] The selection seam defaults to the current local-file behaviour (`local`) and mirrors the established `SYNTACT_SANDBOX_PROVIDER` / `resolveProvider` pattern — no new bespoke config mechanism; a unit test pins the default.
- [x] The audit conclusions cite verifiable code/paths (no invented references); the MCP "none" claim is backed by the reproducible grep/dependency scan and the tool-bearing-agent inspection.

**Migration / Docs**
- [x] `docs/deployment/storage-state-contract.md` documents the portable backend contract (what a durable backend must provide), the `SYNTACT_STORAGE_BACKEND` seam and its `local` default, and that which managed backend a deployment uses is deploy-time config.
- [x] The contract explicitly states that connection-detail injection and the specific managed backend are deployer decisions (pushed out of the repo).

## Risk Assessment

| Risk | Likelihood | Impact | Mitigation |
|------|-----------|--------|------------|
| Config seam changes the default storage behaviour and breaks unconfigured runtimes | Low | High | Selector defaults to `local` (current behaviour); a unit test pins the default; mirror `resolveProvider`; keep the `MASTRA_PLATFORM_ACCESS_TOKEN` exporter gate untouched. |
| Audit misses a tool-bearing-agent MCP usage → least-privilege surface under-states the real need | Low | Med | Combine source grep + `package.json` scan + explicit tool-bearing-agent inspection (`develop-agent`/`finalise-task-agent`/`qa-fix-task-agent` → filesystem tools, not MCP). |
| Over-documenting a specific managed backend leaks infrastructure choice back into the repo | Low | Med | The contract states only what a backend must *provide*; which managed backend is chosen stays a deploy-time decision. |
| Multi-GB `observability.duckdb` growth ignored → deployment fills disk / loses data on restart | Med | Med | The contract names retention/rotation as a generic requirement a durable backend must satisfy — called out, not deferred. |
| Contract drifts from live wiring before a deployer consumes it (docs-truth-pass decay) | Low | Low | The contract traces every requirement to a `default`/`observability` domain in `src/mastra/index.ts`; the reproducible command trail makes re-verification cheap. |

## Rollback Plan

**Triggers:** the `resolveStorageBackend` seam misbehaves (an unconfigured runtime no longer constructs the local composite store, or the selector picks the wrong backend).

**Steps:**
1. **Revert the config seam:** because the selector defaults to `local` and is additive, removing it (or forcing the default) restores the exact prior `MastraCompositeStore` construction (`file:./mastra.db` + `./observability.duckdb`) with no behavioural change — the contract doc remains valid on its own.
2. **Contract stands alone:** `docs/deployment/storage-state-contract.md` is documentation; a superseding decision is a new revision of the doc, not a code rollback.

Because the code change is an additive, `local`-defaulting seam and the rest is documentation, rollback is low-cost and cannot silently change the runtime's current local-file behaviour.

## Progress Tracking

- [x] Phase 1 — `resolveStorageBackend` seam added in `src/mastra/storage-backend.ts`; imported by `index.ts`; `MastraCompositeStore` routed through it; `local` default preserves current construction.
- [x] Phase 1 — co-located `storage-backend.spec.ts` pins the `local` default; gates green.
- [x] Phase 2 — MCP source/dependency audit re-run and recorded; **all 11** tool-bearing agents inspected (filesystem/local tools, not MCP); least-privilege surface = none.
- [x] Phase 3 — `docs/deployment/storage-state-contract.md` authored (backend contract + seam + observability retention requirement + MCP audit result).
- [x] Gates green (`npm test` / `npm run typecheck` / `npm run lint`); Success Criteria satisfied.

## Dev Agent Record

**Implementation Summary**: Built the additive `local`-default storage-backend selection seam, ran the exhaustive MCP-surface audit, and authored the portable storage/state backend contract. An unconfigured runtime is byte-for-byte unchanged; every infrastructure specific is now a deploy-time decision.

**Start Date**: 2026-07-13
**Completion Date**: 2026-07-13

**Implementation Approach**:
- **Phase 1 (seam).** Created `src/mastra/storage-backend.ts` (package-imports-only, mirroring `sandbox.ts`) exporting `type StorageBackend`, `resolveStorageBackend(explicit?)` (arg → `SYNTACT_STORAGE_BACKEND` env → `'local'`, matching `resolveProvider`), and `createCompositeStorage(opts?)` — the `local` branch builds the identical `MastraCompositeStore` (LibSQL `file:./mastra.db` `default` + DuckDB `./observability.duckdb` `observability`), a non-`local` key throws an actionable error (no silent local fallback). Wired `index.ts` to `storage: createCompositeStorage()` and removed the now-unused `MastraCompositeStore`/`DuckDBStore`/`LibSQLStore` imports (moved into the seam). The `MASTRA_PLATFORM_ACCESS_TOKEN` exporter gate is untouched. Kept the module out of `index.ts` because `index.ts` is not import-safe (module-level `new Mastra()` + `openmodel-env` side effect) — the co-located `storage-backend.spec.ts` runs standalone under native type-stripping.
- **Phase 2 (audit).** Reproduced `grep -rniE '\bmcp\b|mcpclient|mcpserver|@mastra/mcp' src/` → 0 matches; `grep -niE 'mcp' package.json` → none; inspected all 11 tool-bearing agents (filesystem/local `createTool` only) + direct-SDK tracker clients (octokit/jira.js/fetch). Least-privilege MCP surface = none.
- **Phase 3 (contract).** Authored `docs/deployment/storage-state-contract.md` off the `model-provider-contract.md` template: the two-domain backend requirements (each traced to `index.ts`), the `SYNTACT_STORAGE_BACKEND` seam + `local` default, the observability retention/rotation requirement (observed ~5.7 GB `observability.duckdb`), connection-injection + managed-backend choice as deployer decisions, and the exhaustive MCP audit result. Cross-referenced `index.md` + `deployment-contract.md` §5/§6.

**Testing Results**: `src/mastra/storage-backend.spec.ts` — 5/5 pass (resolver default/env/explicit precedence + local-branch construction + non-local throw). `npm run typecheck` clean; `npm run lint` clean (0 errors, none of the new files flagged). Full `npm test` suite: no regression (index.ts refactor is construction-equivalent).

**File List**:
- Added: `src/mastra/storage-backend.ts`, `src/mastra/storage-backend.spec.ts`, `docs/deployment/storage-state-contract.md`
- Modified: `src/mastra/index.ts` (route storage through the seam; drop moved imports)

**Deferred Work**: None. Wiring a specific durable backend to the non-`local` branch is deliberately out of scope (deploy-time decision per the contract).

## Definition of Done — PASSED ✅

**Status:** ACCEPTED (2026-07-13)

All Definition of Done criteria verified (QA gate PASS 100/100, 2 cycles):

- ✅ **Success Criteria:** 8/8 met (Functional ×3, Performance, Code Quality ×2, Migration/Docs ×2) — traced via `.summaries/qa-traceability-matrix.md`.
- ✅ **Tests & PR:** PR [#423](https://github.com/Gamaroff/syntact/pull/423) → develop; adversarial code review; `storage-backend.spec.ts` 5/5; full suite green (typecheck + lint + tests, exit 0).
- ✅ **Documentation:** `docs/deployment/storage-state-contract.md` authored (contract + seam + retention requirement + exhaustive MCP audit); cross-referenced from `index.md`/`deployment-contract.md`.
- ✅ **Security:** No secrets in source; MCP surface audited = none; connection injection pushed to the deployer.
- ⚠️ **Compliance:** N/A — internal infrastructure/framework seam (no GDPR/PCI/WCAG/HIPAA surface).

**Detailed Verification Log:** see [task.104.dod.1.state-storage-mcp.md](./task.104.dod.1.state-storage-mcp.md).

## QA Testing Results

**QA Status**: PASS (cycle 2 — was CONCERNS cycle 1)
**QA Engineer**: QA Engineer
**Testing Date**: 2026-07-13
**Quality Score**: 100/100
**Gate Decision**: PASS

### QA Report
- **Full Report**: [task.104.qa.1.state-storage-mcp.md](./task.104.qa.1.state-storage-mcp.md)
- **Gate File**: [task.104.gate.1.state-storage-mcp.yml](./task.104.gate.1.state-storage-mcp.yml)

### Test Coverage Summary
- **Tests Executed**: full suite 1759/1759 (incl. 5 new storage-backend tests)
- **Phases Verified**: 3/3
- **Critical Issues**: 0 (TASK-104-QA-1 closed in cycle 2)
- **NFR Status**: Security: PASS, Performance: PASS, Reliability: PASS, Maintainability: PASS

### Key Findings
Implementation correct (local construction byte-for-byte identical, gates green). Cycle-1 MEDIUM concern (local-branch test asserted only `instanceof`) fixed in cycle 2 — the test now pins the composite-store id + per-domain backend engine (LibSQL default, DuckDB observability). Final gate PASS (100/100).

## References

- `src/mastra/index.ts` — composition root: `MastraCompositeStore` (LibSQL `file:./mastra.db` default + DuckDB `./observability.duckdb` observability), `MastraStorageExporter`, `MastraPlatformExporter` (gated on the generic `MASTRA_PLATFORM_ACCESS_TOKEN` Mastra Cloud toggle).
- `src/mastra/pipeline/workspace/sandbox.ts` — `SandboxProvider` / `resolveProvider` / `SYNTACT_SANDBOX_PROVIDER` — the config-driven-backend precedent to mirror.
- `src/mastra/pipeline/tools/file-edit-tools.ts` — `readFileTool`/`writeFileTool`/`editFileTool` backed by the Mastra `WorkspaceFilesystem` (the tool-bearing agents' tools; not MCP).
- `src/mastra/pipeline/tracker/*` — direct-SDK-client seam for git and (optional) tracker operations — the non-MCP external-effects path.
- `docs/deployment/storage-state-contract.md` — the portable backend contract authored by this task (part of the `docs/deployment/` tree alongside `index.md`, `deployment-contract.md`, `model-provider-contract.md`, `observability-metrics-contract.md`).
- `docs/production/production-roadmap.md` — Track A A5 (state/storage contract) and A6 (MCP tool-surface audit) lineage.
- GitHub Issue [#401](https://github.com/Gamaroff/syntact/issues/401).

<!-- github-sync-changelog-start -->
## Change Log

| Date (UTC) | Change |
|------------|--------|
| 2026-07-11 12:16 | Initial GitHub issue created (#401) — standalone, milestone "Technical Tasks (standalone)", boarded (priority + estimate mirrored), open per planned status. |
| 2026-07-11 | Reframed for portability (review.1): retargeted from a company-specific state/storage audit to a portable storage-backend selection seam (`resolveStorageBackend`, `SYNTACT_STORAGE_BACKEND`, local default) + a generic backend contract in `docs/deployment/storage-state-contract.md`; resolved build-vs-spec toward BUILD; stripped company/infrastructure specifics (pushed to the deployer); tightened the Phase-2 MCP audit; added Progress Tracking + References. |
| 2026-07-13 | review.2 (develop-task pipeline, 2 codebase pre-pass agents): all ground-truth claims VERIFIED, 0 hallucinations. Applied 2 Important fixes — (IMP-1) placed `resolveStorageBackend` + `StorageBackend` type in their own module `src/mastra/storage-backend.ts` with co-located `storage-backend.spec.ts` (because `index.ts` is not import-safe: module-level `new Mastra()` + `openmodel-env` side effect); (IMP-2) made the MCP audit exhaustive across all 11 tool-bearing agents (was a 3-agent sample). Status → Ready for Development (frontmatter `in progress`). Readiness 9/10. |
| 2026-07-13 | Implemented all 3 phases: added `src/mastra/storage-backend.ts` (`resolveStorageBackend`/`createCompositeStorage`, `local` default) + `storage-backend.spec.ts` (5/5 pass); wired `src/mastra/index.ts` through the seam (removed moved store imports); reproduced the MCP audit (surface = none, 11 agents); authored `docs/deployment/storage-state-contract.md`. Gates: typecheck + lint clean, spec green. Status → Ready for Review. |
| 2026-07-13 | qa-fix cycle 1 (gate.1 CONCERNS → TASK-104-QA-1): strengthened the local-branch test to pin the load-bearing invariant — asserts composite-store `id: 'composite-storage'`, the `default` domain is LibSQL-backed, and the `observability` domain is DuckDB-backed (url/path are not publicly readable; engine + composite id are the assertable pinning). Spec 5/5, typecheck + lint clean. Empty-string-env item left as documented advisory (parity with sandbox.ts). |
<!-- github-sync-changelog-end -->
</content>
</invoke>
