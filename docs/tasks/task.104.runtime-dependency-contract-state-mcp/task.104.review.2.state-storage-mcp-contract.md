# Task Review Report: Task 104 — Storage/state backend contract + selection seam & MCP surface audit

**Reviewed:** 2026-07-13
**Review Depth:** Standard (with 2 parallel codebase pre-pass agents)
**Task Status:** Planned
**Overall Assessment:** GOOD

> **Implementation Status**: ✅ All 2 Important recommendations implemented — 2026-07-13

---

## Executive Summary

Task 104 is a well-scoped, portability-focused task (already reframed once in review.1) that builds an additive `resolveStorageBackend` selection seam, documents a generic storage/state backend contract, and audits the runtime's (empty) MCP surface. A two-agent codebase pre-pass VERIFIED every ground-truth claim the task makes — store construction, exporter gate, the `resolveProvider`/`SYNTACT_SANDBOX_PROVIDER` precedent, the absence of any existing seam, the `docs/deployment/` tree state, and the zero-MCP surface. Two Important findings were identified and fixed: the resolver's module placement (needed because `index.ts` is not import-safe) and the completeness of the MCP audit's tool-bearing-agent inventory.

**Critical Issues:** 0 🚨
**Important Issues:** 2 ⚠️ (both fixed)
**Optional Improvements:** 2 💡

**User Clarifications:** 0 (autonomous pipeline run — no interactive Q&A)
**Implementation Readiness:** 9/10
**Recommendation:** ✅ READY TO IMPLEMENT

---

## Pre-pass Verification (2 parallel Explore agents)

### Agent B — Architecture alignment: `verified`

All 6 verified claims (exact evidence):

| Claim | Verdict | Evidence |
|-------|---------|----------|
| Composite store construction (ids/url/path) | VERIFIED | `src/mastra/index.ts:90-101` — `MastraCompositeStore` id `composite-storage`, `LibSQLStore` id `mastra-storage` url `file:./mastra.db`, `DuckDBStore` path `./observability.duckdb`. Imports L3/L4/L6. |
| Observability exporter gate | VERIFIED | `src/mastra/index.ts:115-118` — `exporters: [ new MastraStorageExporter(), ...(process.env.MASTRA_PLATFORM_ACCESS_TOKEN ? [new MastraPlatformExporter()] : []) ]`. |
| `resolveProvider` / `SYNTACT_SANDBOX_PROVIDER` precedent | VERIFIED | `sandbox.ts:16` type union `'local' \| 'remote-stub'`; `sandbox.ts:26-28` `resolveProvider` with arg → env (`as SandboxProvider` cast) → `'local'`. |
| No existing `resolveStorageBackend` / `SYNTACT_STORAGE_BACKEND` | VERIFIED | grep of `src/` → 0 matches; built fresh. |
| `docs/deployment/` tree state | VERIFIED | `deployment-contract.md`, `index.md`, `model-provider-contract.md` present; `storage-state-contract.md` absent (correctly NEW). |
| Co-located spec convention | VERIFIED | `sandbox.spec.ts` next to `sandbox.ts`; framework `node:test` + `node:assert/strict`; runner `node --experimental-strip-types --test "src/**/*.spec.ts"` (package.json:18). No `index.spec.ts` — `index.ts` currently untested. |

**Critical gotcha surfaced:** `src/mastra/index.ts` is **not import-safe** — its first line runs `import './agents/openmodel-env'` (side-effecting) and it constructs a live `new Mastra({...})` at module top-level. A co-located `index.spec.ts` importing it would boot the entire composition root. → drives Important finding #1.

### Agent C — MCP surface audit: `mcp_surface: none` (complete + accurate)

- `grep -rniE '\bmcp\b|mcpclient|mcpserver|@mastra/mcp' src/` → **0 matches**.
- `grep -niE 'mcp' package.json` → no matches; no `@mastra/mcp` dependency.
- All 3 named tool-bearing agents (`develop-agent`, `finalise-task-agent`, `qa-fix-task-agent`) declare only filesystem tools (`readFileTool`/`writeFileTool`/`editFileTool` from `file-edit-tools.ts`, WorkspaceFilesystem-backed) — no MCP proxy.
- `file-edit-tools.ts` confirmed filesystem-backed via `@mastra/core/workspace`.
- External effects route through direct SDK clients: GitHub `Octokit` (octokit), Jira `Version3Client` (jira.js), Bitbucket direct `fetch`; git via local git tools — **not MCP**.
- **Completeness note:** the audit narrative names 3 agents, but **11 agents** declare non-empty tools (plus `weather-agent` / `gateway-smoke` demo fixtures). None hides an MCP proxy — all are local `createTool` definitions. → drives Important finding #2.

---

## 1. Template Structure Compliance

**Status:** PASS

- OKF frontmatter: `type: task` ✅, `description` ✅, `github_issue: 401` ✅, `priority`/`created`/`updated`/`estimated_effort_hours` all present.
- All required sections present (Overview, Motivation, Technical Background, Scope, Breaking Changes, Implementation Plan, Files Summary, Testing Strategy, Success Criteria, Risk Assessment, Rollback Plan, Progress Tracking, References).
- Filename follows `task.104.{descriptive-name}.md` DOT convention. Co-located plan file present.
- No unfilled placeholders. Tracker linkage valid (`github_issue: 401`, body link matches, issue OPEN).

---

## 2. Technical Accuracy

**Status:** ACCURATE — **Hallucinations Detected: 0**

Every technical claim traces to verified code (see Agent B table). The `resolveProvider` precedent, store construction, and exporter gate are all exact. The `as SandboxProvider` cast idiom (no runtime validation of the env value) is the pattern to mirror — noted as Optional #1.

---

## 3. Implementation Plan Completeness

**Status:** GAPS FOUND (1 Important — fixed)

### Important
- **IMP-1 — Resolver module placement (implementability).** The task's Files Summary said "Modify `src/mastra/index.ts` — add `resolveStorageBackend`" **and** "Add a co-located unit test … mirroring the sandbox spec". These are in tension: `index.ts` is not import-safe (module-level `new Mastra()` + `openmodel-env` side effect), so an `index.spec.ts` mirroring `sandbox.spec.ts` would boot the whole composition root instead of unit-testing a pure resolver. **Fix applied:** the resolver + `StorageBackend` type live in their **own module** (`src/mastra/storage-backend.ts`, package-imports-only so native type-stripping can run its co-located `storage-backend.spec.ts`); `index.ts` imports it and routes `MastraCompositeStore` construction through it. This makes "mirror the sandbox spec" literally achievable and keeps the test hermetic.

---

## 4. Consistency & Completeness

**Status:** GAPS FOUND (1 Important — fixed)

### Important
- **IMP-2 — MCP audit inventory completeness.** Phase 2 / Success Criteria Functional #3 anchors the least-privilege "none" claim on inspecting the 3 tool-bearing agents. Agent C confirmed the conclusion but found **11** agents declare non-empty tools (plus 2 demo/smoke fixtures). To make the A6 audit exhaustive rather than sampled, **fix applied:** Phase 2 and the acceptance now require inspecting/recording **all** tool-bearing agents (enumerated), with the demo `weather-agent`/`gateway-smoke` fixtures explicitly noted as non-runtime. The "none" claim becomes exhaustive, not a 3-agent sample.

Task ↔ plan are otherwise fully consistent; Success Criteria are measurable and trace to code.

---

## 5. Risk & Rollback Assessment

**Status:** ADEQUATE

Risk table covers the five real risks (default-behaviour regression, audit under-count, infra leak, DuckDB growth, docs decay) with concrete mitigations. Rollback is genuinely low-cost (additive, `local`-defaulting seam + doc). No gaps.

---

## Summary of Recommendations

### Must Fix (Critical) — 0
_None._

### Should Fix (Important) — 2 (both applied in Step 8.5)
1. **IMP-1** — Place `resolveStorageBackend` + `StorageBackend` type in their own module (`src/mastra/storage-backend.ts`) with a co-located `storage-backend.spec.ts`; `index.ts` imports it. (index.ts is not import-safe.)
2. **IMP-2** — Make the MCP audit exhaustive: inspect/record all tool-bearing agents (11 + demo fixtures), not just the 3 named.

### Consider (Optional) — 2
1. Mirror the `as SandboxProvider` cast idiom exactly (env value read as `as StorageBackend`, no runtime validation) for consistency with the precedent.
2. Use the existing `docs/deployment/model-provider-contract.md` as the structural template for the new `storage-state-contract.md` (sibling contract, same tree).

---

## Implementation Readiness Assessment

**Score:** 9/10

- Template Compliance: 10/10
- Technical Accuracy: 10/10 (zero hallucinations, all claims verified)
- Implementation Clarity: 8/10 (IMP-1 resolved a real module-placement trap)
- Consistency: 9/10 (IMP-2 tightened audit scope)
- Risk Management: 9/10

**Confidence Level:** High

**Recommendation:** ✅ **READY TO IMPLEMENT** — no critical issues; both Important findings applied to the task document; the plan is concrete and every claim is code-verified.

---

## Next Steps

Task is ready for `/develop`. Implementer should:
1. Create `src/mastra/storage-backend.ts` (resolver + `StorageBackend` type, package-imports-only) mirroring `sandbox.ts`; add `storage-backend.spec.ts`.
2. Route `MastraCompositeStore` construction in `index.ts` through the resolver; `local` branch = byte-for-byte current construction.
3. Run the reproducible MCP audit; record the exhaustive tool-bearing-agent inventory.
4. Author `docs/deployment/storage-state-contract.md` (backend contract + seam + observability retention requirement + MCP audit result), using `model-provider-contract.md` as the structural template.
5. Keep `npm test` / `npm run typecheck` / `npm run lint` green.

---

## Review Metadata

- **Reviewer:** Claude (review-task via develop-task pipeline, autonomous /develop-next run)
- **Review Date:** 2026-07-13
- **Review Depth:** Standard + 2 parallel codebase pre-pass agents
- **Task File:** `docs/tasks/task.104.runtime-dependency-contract-state-mcp/task.104.runtime-dependency-contract-state-mcp.md`
- **Sources Consulted:** `src/mastra/index.ts`, `src/mastra/pipeline/workspace/sandbox.ts` (+`.spec.ts`), `src/mastra/pipeline/tools/file-edit-tools.ts`, `src/mastra/pipeline/tracker/*`, all `src/mastra/agents/**`, `package.json`, `docs/deployment/`
