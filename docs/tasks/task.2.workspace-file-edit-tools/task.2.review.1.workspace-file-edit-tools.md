# Task Review Report: Task 2 — Workspace file-edit tools for `developAgent` and `qaFixAgent`

**Reviewed:** 2026-06-12
**Review Depth:** Standard (pipeline — develop-task Step 2)
**Task Status:** 📋 Planned → (promoted by this review)
**Overall Assessment:** GOOD (architecturally sound; technical-accuracy corrections applied)

> **Implementation Status**: ✅ All critical + important recommendations implemented — 2026-06-12 (see Step 8.5 below)

---

## Executive Summary

The task is well-structured, faithfully grounded in the codebase, and ready to implement after correcting one critical and three important technical-accuracy issues about the Mastra workspace API. All architectural citations were verified accurate against source (line numbers match). The single critical issue: the plan adds a non-existent dependency (`@mastra/workspace-fs-local`) when the needed primitives (`LocalFilesystem`, `createWorkspaceTools`, the file tools) are already exported from `@mastra/core/workspace` (v1.38.0, installed). Corrected in-place.

**Critical Issues:** 1 🚨 (fixed)
**Important Issues:** 3 ⚠️ (fixed)
**Optional Improvements:** 2 💡

**User Clarifications:** 0 (autonomous pipeline mode)
**Implementation Readiness:** 8/10
**Recommendation:** ✅ READY TO IMPLEMENT (corrections applied)

---

## Pre-pass Findings (2 Explore subagents)

**Agent B — Architecture alignment:** `aligned` (all 11 cited code anchors ACCURATE; the two "drift" items are simply the not-yet-written code this task adds). Verified:
- `develop-agent.ts:107` tool set is exactly `{ alwaysLoadContextTool, planFreshnessTool, storyStatusTool, runTestsTool, devRecordTool }` — no write tool. ✅ (confirms F1)
- `develop-agent.ts:54` "Write code edits to the sandbox filesystem" instruction exists. ✅
- `qa-fix-agent.ts:109` has `runCommandTool`. ✅
- `run-command-tool.ts:34-42` resolves sandbox off `requestContext`, throws when absent. ✅ (guard pattern to mirror)
- `bind-sandbox-step.ts:44-47` calls `createRunSandbox({ workingDir })`, `await sandbox.start?.()`, `requestContext.set('sandbox', sandbox)`; clean-halt try/catch present. ✅
- `story-edit-tool.ts` + `story-edit.ts` tool/pure-helper split exists. ✅
- `repo-root.ts:22-28` `repoRoot(requestContext)` (FR21 seam). ✅
- `isWritableStorySection` at `develop-output.ts:41-43`. ✅
- `develop-loop-body-step.ts:288-292` — `filesModified` is self-reported via `developOut = result.object`. ✅
- `index.ts:30-46` — agents registered statically. ✅

**Agent C — Codebase + Mastra API scan:** `implementation_status: not-started` for the deliverables (no `file-edit-tools.ts`, no `workspace-path-guard.ts`, no `workspace` on `requestContext`). Surfaced the critical API correction below.

---

## User Decisions & Clarifications

Autonomous pipeline mode — no clarifying questions asked. All corrections applied directly to the task doc + plan under Step 8.5 per `develop-task` autonomous defaults.

---

## 1. Template Structure Compliance

**Status:** PASS

All required sections present (Overview, Motivation, Technical Background, Scope, Breaking Changes, Implementation Plan with 4 phases, Files Summary, Testing Strategy, Success Criteria, Risk Assessment, Rollback Plan). Filename follows `task.2.workspace-file-edit-tools.md` DOT/hyphen convention. Metadata complete (status, priority Critical, risk_level medium, effort 8h). No unfilled placeholders.

- **Optional**: `github_issue: null` — no linked tracker issue. Resolved in Step 10 (issue created + linked).

---

## 2. Technical Accuracy

**Status:** ISSUES FOUND (corrected)
**Hallucinations Detected:** 1 (non-existent dependency)

### Critical 🚨 (fixed)

**C1 — Non-existent dependency `@mastra/workspace-fs-local`.**
- **Location:** Scope ("✅ @mastra/workspace-fs-local dependency"), Phase 1, Files Summary #1, plan `workspace-fs.ts` sketch.
- **Issue:** No such package is installed, and none is needed. `@mastra/core@1.38.0` (installed) exports from `@mastra/core/workspace`: `LocalFilesystem`, `createWorkspaceTools`, `readFileTool`, `writeFileTool`, `editFileTool`, `requireWorkspace`, `requireFilesystem`, `WorkspaceToolConfig`, `WorkspaceToolsConfig`, `ToolConfigContext`. Verified in `node_modules/@mastra/core/dist/workspace/index.d.ts`. The repo's own `src/mastra/workspace/develop-story/workspace.ts:1` already imports `LocalFilesystem` from `@mastra/core/workspace`.
- **Recommendation (applied):** Remove the new-dependency requirement everywhere. Source all workspace primitives from `@mastra/core/workspace`. The plan's own "hybrid fallback" hedge is now the primary path — but with the full `Workspace`/`LocalFilesystem`, since both live in core.

### Important ⚠️ (fixed)

**I1 — Workspace lifecycle method is `.init()`, not `.start()`.**
- **Location:** plan `bind-sandbox-step.ts` sketch (`await workspace.start?.()`).
- **Issue:** The `Workspace` class exposes `init(): Promise<void>` / `destroy(): Promise<void>`; there is no `.start()`. (Verified in `workspace.d.ts`.) Note the bound sandbox still uses `.start?.()` — that is correct for the sandbox, just not the workspace.
- **Recommendation (applied):** Use `await workspace.init()`.

**I2 — `Workspace` has no `.writeFile()`/`.readFile()`; use the native file tools or the filesystem provider.**
- **Location:** plan `file-edit-tools.ts` wrapper sketch (`await ws.writeFile(rel, content)`).
- **Issue:** File I/O lives on the filesystem provider, not the `Workspace`. Two viable shapes: (a) `createWorkspaceTools(workspace)` returns a `Record` keyed `mastra_workspace_write_file` / `_edit_file` / `_read_file`; or (b) import the exported `writeFileTool`/`editFileTool`/`readFileTool` directly. `WorkspaceToolConfig` supports `enabled`, `requireApproval` (default false), `requireReadBeforeWrite` (write/edit only), `name`. Use `requireWorkspace`/`requireFilesystem` to resolve from context inside a wrapper.
- **Recommendation (applied):** Replace the `ws.writeFile(...)` call with the native-tools approach; keep the project FR6 guard as a thin pre-validation wrapper.

**I3 — `LocalFilesystem` already provides native path-containment (`contained: true`).**
- **Location:** plan FR6 guard scope.
- **Issue:** `LocalFilesystemOptions.contained` (default `true`) restricts all file ops to `basePath` and "prevents path traversal attacks and symlink escapes" (verified in `local-filesystem.d.ts`). So the guard's "outside `workingDir`" rejection is belt-and-suspenders, not the load-bearing check.
- **Recommendation (applied):** Keep the project guard, but scope its *primary* responsibility to the FR6 **story-doc deny** (which the native containment does not cover). Document `contained: true` as the outside-clone defence; the guard's traversal check is defence-in-depth.

### Optional 💡

**O1 — Dead helper `createDevelopStoryWorkspace()` (`workspace.ts`).** Defined but used nowhere in `src/`. It already models per-run filesystem resolution via `({ requestContext }) => new LocalFilesystem({ basePath: repoRoot(requestContext) })` but pairs it with a fresh `LocalSandbox`, not the per-run `createRunSandbox` handle. The new `createRunWorkspace({ workingDir, sandbox })` should either supersede it (preferred — delete or fold in) or be implemented as the live successor. Flag for the implementer to reconcile rather than leave two parallel helpers.

**O2 — `createWorkspaceTools` is async** (`Promise<Record<...>>`). If the agent tool set is assembled at module load, ensure the await happens where async is allowed, or prefer importing the individual exported tools (sync) for the static agent `tools:` map.

---

## 3. Implementation Plan Completeness

**Status:** COMPLETE (after corrections)

Four phases with explicit files, checkboxes, risk levels, and dependencies. Phase ordering (dep+seam → guard+tools → wire agents → tests) is sound. The pure-guard/type-strip discipline is correctly called out and matches `[[test-runner-strip-types-constraints]]`. With C1/I1/I2 corrected, a developer can execute without guesswork.

---

## 4. Consistency & Completeness

**Status:** CONSISTENT

Overview, Scope, Files Summary, and Phases align. Testing Strategy covers the pure guard (unit), the binding (integration round-trip), `requireReadBeforeWrite` rejection, and a harness for a real write + `filesModified` reconciliation. Success Criteria are measurable and map to F1 / story 9.2 AC1. The NFR9 honesty note (host-process writes, remote follow-up = task.11) is accurate and consistent with the `StubRemoteSandbox` seam.

- **Note:** `filesModified` reconciliation (plan Phase 3) requires capturing written paths from the guarded tools — the native tools don't expose a write log, so the wrapper must record paths into a `requestContext`-scoped log (`readWriteLog`). This is correctly implied; the implementer should make the write-log seam explicit.

---

## 5. Risk & Rollback Assessment

**Status:** ADEQUATE

HIGH (NFR9 boundary erosion) is correctly scoped to trusted-local with task.11 as the tracked remote follow-up. MEDIUM (dependency/API drift) is now **partially resolved by this review** — there is no external dependency, and the API is confirmed against installed types; the residual risk drops to LOW. Rollback plan (revert tool-wiring → revert binding → `npm test`) is realistic and phase-aligned.

---

## Summary of Recommendations

### Must Fix (Critical) — 1 (✅ applied)
1. **C1**: Drop `@mastra/workspace-fs-local`; source workspace primitives from `@mastra/core/workspace`.

### Should Fix (Important) — 3 (✅ applied)
1. **I1**: `workspace.init()` not `workspace.start()`.
2. **I2**: File I/O via native `writeFileTool`/`editFileTool`/`readFileTool` (or `createWorkspaceTools`), not `Workspace.writeFile()`.
3. **I3**: FR6 guard's primary job is the story-doc deny; rely on `LocalFilesystem({ contained: true })` for outside-clone containment.

### Consider (Optional) — 2
1. **O1**: Reconcile/delete the dead `createDevelopStoryWorkspace()` helper.
2. **O2**: Prefer the individually-exported (sync) file tools for the static agent `tools:` map; mind `createWorkspaceTools` being async.

---

## Implementation Readiness Assessment

**Score:** 8/10

- Template Compliance: 10/10
- Technical Accuracy: 6/10 → 9/10 after corrections
- Implementation Clarity: 8/10
- Consistency: 9/10
- Risk Management: 8/10

**Confidence Level:** High (after corrections).

**Recommendation:** ✅ **READY TO IMPLEMENT** — corrections applied in-place; no open blocking questions. The dependency risk that justified "verify before coding" is resolved: primitives are in `@mastra/core`, API confirmed against installed `.d.ts`.

---

## Next Steps

Proceed to `/develop`. Implement Phase 1→4 using `@mastra/core/workspace`, `workspace.init()`, native file tools, and a `requestContext` write-log for `filesModified` reconciliation. Keep the FR6 guard pure/type-strip-safe.

---

## Review Metadata

- **Reviewer:** develop-task pipeline (review-task, autonomous)
- **Review Date:** 2026-06-12
- **Review Depth:** Standard
- **Task File:** docs/tasks/task.2.workspace-file-edit-tools/task.2.workspace-file-edit-tools.md
- **Sources Consulted:** `@mastra/core@1.38.0` workspace `.d.ts` (index/workspace/local-filesystem), `src/mastra/workspace/develop-story/{workspace,sandbox}.ts`, `develop-agent.ts`, `qa-fix-agent.ts`, `run-command-tool.ts`, `bind-sandbox-step.ts`, `repo-root.ts`, `develop-output.ts`, `develop-loop-body-step.ts`, `index.ts`
