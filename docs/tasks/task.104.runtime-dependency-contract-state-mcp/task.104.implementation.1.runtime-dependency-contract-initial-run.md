# Implementation Report: Storage/state backend contract + selection seam & MCP surface audit

**Task**: `task.104.runtime-dependency-contract-state-mcp.md`
**Run Number**: 1
**Started**: 2026-07-13 00:00
**Status**: Completed

---

## Summary

Build the additive local-default storage-backend selection seam, document the portable storage/state backend contract, and audit the runtime's MCP surface — initial pipeline run.

---

## Pipeline Configuration

| Setting | Value |
|---------|-------|
| Feature branch base | develop (auto) |
| PR target | develop (auto) |
| qa-planning gate | skipped (auto) |
| Task risk level | absent (not set) |
| Pipeline mode | standard |
| Always-load files | 1 file — docs/architecture/concepts/coding-standards.md |
| Board status | In Progress ✅ |

---

## Pipeline Progress

| Step | Status | Required Artifacts | Notes | Subagent summary ref |
|------|--------|--------------------|-------|----------------------|
| 1. create-branch | ✅ Done | Branch `feature/task.104.*` exists in git | Branch created from develop at `5c5b640`; pushed; issue #401 → In Progress | — |
| 2. review-task | ✅ Done | `task.104.review.2.state-storage-mcp-contract.md` | READY TO IMPLEMENT (9/10); 2 codebase pre-pass agents verified all claims (0 hallucinations); 2 Important fixes applied; status → Ready for Development | 2 Explore agents (arch align + MCP audit) — see Decisions Log |
| 3. develop | ✅ Done | Task status == `Ready for Review` | 3 phases; +`storage-backend.ts`+spec (5/5), wired `index.ts`, MCP audit (surface=none), `storage-state-contract.md`. Gates: typecheck+lint clean, full suite 1759/1759 | Step-2 pre-pass map reused (no redundant Explore) |
| 4. create-pr | ✅ Done | PR URL; issue comment posted | PR #423 → develop (Closes #401); registry synced (104 → In Progress); board → In Review; PR state OPEN/MERGEABLE | — |
| 5–6. qa-task / qa-fix loop | ✅ Done | `task.104.qa.1.state-storage-mcp.md`; `task.104.gate.1.state-storage-mcp.yml`; PR comment posted | 2 cycles: cycle 1 CONCERNS (1 MEDIUM, TASK-104-QA-1) → qa-fix → cycle 2 PASS (100/100) | code-review + traceability + re-review (Explore) |
| 7. finalise | ✅ Done | `task.104.dod.1.state-storage-mcp.md`; task `status: accepted` | DoD PASS (8/8 SC, security PASS, compliance N/A); canonical PR comment + DoD body posted; issue #401 closed + board Done; sprint-review-summary written | 4 DoD checks verified inline (PASS gate) |
| 8. commit-changes | ✅ Done | All artifacts committed and pushed | Final report + DoD + sprint review committed; registry synced (104 → Accepted); branch pushed | — |

> The `Subagent summary ref` column points to the JSON artifact described in `references/subagent-summary-artifact.md`. Use `—` for steps that don't dispatch a subagent.

---

## Decisions Log

### Pipeline Startup — 2026-07-13

- Dispatched via `/develop-next` (roadmap item 104, PHASE 2).
- Phase 0 agents: lite-mode CLI run inline (risk_level=absent, phase_count=5, single_module=false → **standard**; recompute agrees with CLI). Tracker/resolver known from develop-next selection.
- Feature branch base: develop — autonomous default (develop-next: base branch for tasks)
- PR target branch: develop — autonomous default (develop-next: base branch for tasks)
- qa-planning gate: skipped (auto — no prompt)
- Always-load files resolved: 1 file — docs/architecture/concepts/coding-standards.md (from skills-config.yaml devLoadAlwaysFiles)
- Tracker: GitHub issue #401 (OPEN)
- Task status at start: `planned` — Step 2 (`/review-task`) will validate and update autonomously.

### Step 2 — review-task — 2026-07-13

- Output format: Comprehensive report (auto — pipeline audit trail).
- Step 0a branch setup: auto-skipped (already on `feature/task.104.*`).
- Dispatched 2 read-only Explore pre-pass agents in parallel:
  - **Agent B (architecture alignment): `verified`** — all 6 claims VERIFIED (store construction `index.ts:90-101`, exporter gate `index.ts:115-118`, `resolveProvider`/`SYNTACT_SANDBOX_PROVIDER` at `sandbox.ts:16,26-28`, no existing seam, `docs/deployment/` tree state, `sandbox.spec.ts` convention). Key gotcha: `index.ts` is NOT import-safe (module-level `new Mastra()` + `openmodel-env`) → resolver needs its own module.
  - **Agent C (MCP audit): `mcp_surface: none`** — 0 src matches, no `@mastra/mcp` dep, all tool-bearing agents are filesystem/local `createTool` (no MCP proxy), direct-SDK tracker clients (octokit/jira.js/fetch). Found 11 tool-bearing agents vs the 3 named → audit scope widened.
- Findings: 0 Critical, 2 Important (both applied via Step 8.5), 2 Optional. Readiness 9/10 → READY TO IMPLEMENT.
  - IMP-1: resolver + type moved to own module `src/mastra/storage-backend.ts` + co-located spec (task doc + plan updated).
  - IMP-2: MCP audit made exhaustive across all 11 tool-bearing agents (task doc + plan updated).
- review-task Step 8.5 auto-answered: "Yes, apply all critical + important fixes" — pipeline proceeds autonomously.
- review-task Step 9 auto-answered: "Yes, fixes complete" — status promoted. Body `**Status:**` → `Ready for Development`; frontmatter `status:` → `in progress` (kept in registry-sync-valid vocabulary per task-status-vocabulary — "Ready for Development" is invalid in frontmatter and breaks `sync-registry --check`).
- Review outcome comment posted to GitHub issue #401.

### Step 3 — develop — 2026-07-13

- Pre-develop surface map: reused the two Step-2 pre-pass agents' verified map (no redundant Explore) — 10 files identified across the composition root, sandbox precedent, MCP-audit evidence, and docs/deployment tree:
  - `src/mastra/index.ts` — storage block `:90-101` (route through resolver), observability `:115-118` (leave untouched), `:1` openmodel-env import + `:51` `new Mastra()` → NOT import-safe.
  - `src/mastra/pipeline/workspace/sandbox.ts:16,26-28` — `resolveProvider`/`SandboxProvider` precedent to mirror.
  - `src/mastra/pipeline/workspace/sandbox.spec.ts` — test convention: `node:test` + `node:assert/strict`, relative SUT import WITH `.ts` extension.
  - **NEW** `src/mastra/storage-backend.ts` (resolver + type, package-imports-only) + `src/mastra/storage-backend.spec.ts`.
  - `src/mastra/pipeline/tools/file-edit-tools.ts` — MCP-audit evidence (WorkspaceFilesystem, not MCP).
  - `src/mastra/pipeline/tracker/*` (github/jira/bitbucket adapter+factory) — direct-SDK evidence.
  - `src/mastra/agents/**` — 11 tool-bearing agents for the exhaustive audit.
  - `docs/deployment/` — `model-provider-contract.md` (structural template), **NEW** `storage-state-contract.md`, `index.md`/`deployment-contract.md` (referenced).
  - `package.json:18` test runner, `:59-68` deps.
- Plan file found: `task.104.plan.runtime-dependency-contract-state-mcp.md` — included as implementation context for /develop (already updated with IMP-1/IMP-2 in Step 2).
- Always-load files: `docs/architecture/concepts/coding-standards.md` read and passed to /develop.

---

## Issues Log

*Problems encountered and how they were resolved or escalated.*

---

## QA Iteration History

### QA Cycle 1 — 2026-07-13
**Gate Result**: CONCERNS (90/100)
**Issues Found**: 1 MEDIUM — TASK-104-QA-1: local-branch test asserts only `instanceof`, doesn't pin the composite-store id / LibSQL url / DuckDB path invariant. (Code review also flagged a low/parity empty-string-env bug — advisory, mirrors sandbox.ts, not promoted.)
**Action**: Running qa-fix (cycle 1 of 5).
**Method**: direct tools + 1 Explore code-review subagent (code_review_blocking=true); traceability matrix (8 SCs). Gates re-verified: typecheck 0, lint 0, full suite 1759/1759.
**Fixes Applied**: qa-fix strengthened the local-branch test (composite id + LibSQL default + DuckDB observability). Commit `5eb983a`.

### QA Cycle 2 (re-review) — 2026-07-13
**Gate Result**: PASS (100/100) — gate.1 updated in place (quick verification: test-only fix, no source logic change).
**Issues Found**: none — TASK-104-QA-1 closed. Maintainability NFR CONCERNS → PASS. Deployment APPROVED.
**Action**: Proceeding to finalise.

---

## Completion

**Finished**: 2026-07-13
**Final Status**: Completed (Accepted)
**Branch**: feature/task.104.runtime-dependency-contract-state-mcp
**PR**: [#423](https://github.com/Gamaroff/syntact/pull/423) → develop (Closes #401)
**QA Iterations**: 2 (cycle 1 CONCERNS → qa-fix → cycle 2 PASS 100/100)
**DoD Summary**: docs/tasks/task.104.runtime-dependency-contract-state-mcp/task.104.dod.1.state-storage-mcp.md

### Completion Summary

Delivered the additive `SYNTACT_STORAGE_BACKEND` selection seam (`local` default, byte-for-byte unchanged), the exhaustive MCP-surface audit (surface = none), and the portable `docs/deployment/storage-state-contract.md`. All gates green; QA PASS 100/100 after one qa-fix cycle (strengthened the local-branch construction test). Accepted and ready for merge to develop.
