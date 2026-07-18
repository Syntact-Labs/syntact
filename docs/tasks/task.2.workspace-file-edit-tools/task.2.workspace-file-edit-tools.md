---
id: task.2
title: "Workspace file-edit tools for developAgent and qaFixAgent"
type: task
category: infrastructure
priority: Critical
status: accepted
created: 2026-06-12
updated: 2026-06-12
completed_date: 2026-06-12
assignee: unassigned
estimated_effort_hours: 8
risk_level: medium
epic: null
github_issue: 151
pr_number: 152
source-plan: "docs/development/pipeline-review-remediation-plan.md (task.2, Phase 0)"
---

# Task 2: Workspace file-edit tools for `developAgent` and `qaFixAgent`

**Review**: ✅ All critical + important recommendations from `task.2.review.1.workspace-file-edit-tools.md` implemented 2026-06-12 (no new dependency; `@mastra/core/workspace` primitives; `workspace.init()`; native `contained` containment).

> Detailed implementation guide: [task.2.plan.workspace-file-edit-tools.md](task.2.plan.workspace-file-edit-tools.md)
>
> Source: [pipeline-review-remediation-plan.md](../../development/pipeline-review-remediation-plan.md) — finding **F1** (critical functional defect), Phase 0.

## 1. Overview

**One-sentence description:** Give the `developAgent` (and confirm for `qaFixAgent`) a real, sandbox-confined way to create and edit source files in the per-run clone by adopting Mastra's native workspace filesystem tools (`writeFileTool` + `editFileTool` + `readFileTool`), wrapped with the project's FR6 write-surface guard.

**Scope:** Introduce a per-run `Workspace` (local filesystem provider bound to `state.workingDir` + the existing per-run sandbox), expose the native file tools to the implementing agents, and enforce the FR6 deny-list so source edits are allowed but story-doc sections remain owned by `devRecordTool`/`storyEditTool`.

**Key deliverables:**
1. A per-run `Workspace` seam (filesystem bound to `workingDir`) resolved from `requestContext`, parallel to the existing per-run sandbox binding.
2. `writeFileTool` (full-file create/overwrite) + `editFileTool` (targeted old→new) wired onto `developAgent` and `qaFixAgent`, guarded by an FR6 path validator.
3. Deterministic capture of written paths so `developAgent.filesModified` is verifiable, not self-reported.

**Expected outcome:** A real end-to-end develop-loop run modifies files in the sandbox clone; `out.filesModified.length ≥ 1` (story 9.2 AC1) is satisfied by actual writes, and the pipeline can be executed against a live story for the first time.

## 2. Motivation

**Current problems:**
1. `developAgent` is instructed to "write code edits to the sandbox filesystem" (`develop-agent.ts:54`) and story 9.2 AC1 requires `filesModified.length ≥ 1`, but its tool set — `{ alwaysLoadContextTool, planFreshnessTool, storyStatusTool, runTestsTool, devRecordTool }` (`develop-agent.ts:107`) — contains **no tool that can write arbitrary source files**.
2. `devRecordTool` is deliberately restricted to the story doc's FR6 write surface; `runTestsTool` only runs the repo's test command. Neither can implement code.
3. No Mastra `workspace:` is configured on the instance or agents, so no filesystem tools are auto-injected either.
4. Net effect: the develop loop cannot actually change code — the central capability of the whole pipeline is missing. The stall detector and `filesModified` assertions operate on a value the agent can only fabricate.
5. `qaFixAgent` was given the shell-based `runCommandTool` as a workaround for the same need (`run-command-tool.ts:9-11`), confirming the gap is real; driving file content through `sed`/`tee`/`node -e` is brittle for an LLM (quoting, escaping, multi-line content).

**Benefits of the solution:**
1. Unblocks the first real end-to-end pipeline run (hard prerequisite for every downstream item in the remediation plan).
2. Framework-native: reuses Mastra's `writeFileTool`/`editFileTool` (encoding-correct, `requireReadBeforeWrite` + approval semantics for free) instead of re-implementing file I/O over `executeCommand`.
3. `filesModified` becomes deterministically verifiable — the workspace records writes, removing reliance on agent self-report.
4. Establishes a reusable `Workspace` seam that the future `develop-task` pipeline (epic.15) inherits unchanged.
5. Keeps the FR6 boundary intact — source edits allowed, story-doc sections still owned by the existing restricted tools.

## 3. Technical Background

**Current architecture:**
- Phase -1 `bind-sandbox-step` (`steps/bind-sandbox-step.ts`) constructs a per-run `WorkspaceSandbox` via `createRunSandbox({ workingDir })` (`workspace/develop-story/sandbox.ts`), starts it, and stashes the live handle on `requestContext` under `'sandbox'`.
- All target-repo commands route through `runRepoCommand(sandbox, cmd, args)` → `sandbox.executeCommand` — never host `node:child_process` (NFR9).
- Tools resolve the sandbox off `requestContext` (e.g. `run-command-tool.ts`, `run-tests-tool.ts`). The FR21 seam (`repoRoot(requestContext)`) resolves `workingDir`; tools never use `process.cwd()`.
- Agents are registered once at construction in `index.ts` (static), but `workingDir` is **per-run** — so any file capability must resolve per-run from `requestContext`, exactly as the sandbox handle does today.

**Target architecture:**
- A per-run `Workspace` (`@mastra/core/workspace`) combining a `LocalFilesystem({ basePath: workingDir, contained: true })` with the existing per-run sandbox, constructed in (or alongside) `bind-sandbox-step` and stashed on `requestContext` under `'workspace'`. **No new package** — `Workspace`, `LocalFilesystem`, `createWorkspaceTools`, and the `writeFileTool`/`editFileTool`/`readFileTool` are all exported from `@mastra/core/workspace` (v1.38.0, installed; `src/mastra/workspace/develop-story/workspace.ts` already imports `LocalFilesystem` from there). Lifecycle is `await workspace.init()` (not `.start()`).
- `developAgent` and `qaFixAgent` receive `writeFileTool` + `editFileTool` + `readFileTool` (imported from `@mastra/core/workspace`, or assembled via `createWorkspaceTools(workspace)`), wrapped by a thin FR6 guard adapter whose **primary** job is (c) rejecting story-doc paths — the FR6 surface stays with `devRecordTool`/`storyEditTool`. Outside-`workingDir` containment (a/b) is enforced **natively** by `LocalFilesystem({ contained: true })` (path-traversal + symlink-escape protection); the guard's traversal check is defence-in-depth.
- `tools` config sets `requireApproval: false` (the pipeline is autonomous, FR19) and `requireReadBeforeWrite: true` for `editFileTool`.
- The loop body cross-checks `developAgent.filesModified` against the workspace's recorded writes.

> Current vs Target — see the Decision Flow in the plan file. The key shift: from "no write path" to a per-run `Workspace` seam mirroring the per-run sandbox seam, with FR6 enforced by a project-owned guard the native tools don't provide.

**Clarifications / constraints:**
- **NFR9 honesty:** `LocalFilesystem({ basePath })` performs file ops in the **host process**, not inside the sandbox. For the trusted-local default this matches the existing `LocalSandbox` default and is acceptable. For untrusted/remote repos a remote filesystem provider (parallel to the `remote-stub` sandbox seam) is required — explicitly **out of scope** here and tracked as a follow-up (see Scope).
- **ADR 0001:** the tools are deterministic; FR6 path logic lives in a pure, injectable helper with a co-located spec.

## 4. Scope

**In scope:**
- ✅ **No new dependency.** Source `Workspace`, `LocalFilesystem`, `createWorkspaceTools`, and `writeFileTool`/`editFileTool`/`readFileTool` from `@mastra/core/workspace` (v1.38.0, already installed). *(Corrected by review.1 — the original `@mastra/workspace-fs-local` package does not exist and is not needed.)*
- ✅ Per-run `Workspace` construction + `requestContext` binding (in/adjacent to `bind-sandbox-step`).
- ✅ FR6 path-guard pure helper (`workspace-path-guard.ts` + spec).
- ✅ `writeFileTool` + `editFileTool` + `readFileTool` exposed to `developAgent` and `qaFixAgent` through the guard.
- ✅ `develop-agent.ts` instruction update to reference the real tools; `filesModified` cross-check in `develop-loop-body-step.ts`.
- ✅ Co-located specs for the guard and the binding; harness updated if it asserts the tool set.

**Out of scope:**
- ❌ Remote/untrusted filesystem provider for NFR9 (follow-up task, mirrors `remote-stub` sandbox seam).
- ❌ Removing `runCommandTool` from `qaFixAgent` — it stays for codemods/auxiliary commands (`patch`, `git apply`, formatters).
- ❌ Story-doc editing via these tools — FR6 surface remains owned by `devRecordTool`/`storyEditTool`.
- ❌ `develop-task` pipeline reuse — inherited later via epic.15.
- ❌ `deleteFileTool`/`mkdirTool`/`searchTool` exposure — add only if a concrete need surfaces during implementation.

## 5. Breaking Changes

**Agent tool sets change (internal, no public API):**
- `developAgent.tools` gains `writeFileTool`, `editFileTool`, `readFileTool` (guarded). Before: read/test/story-doc only. After: can write source. Affected: the develop-loop body and any spec asserting `developAgent`'s exact tool set — update those assertions.
- A new per-run object (`workspace`) is required on `requestContext` for the file tools to resolve. Affected: any test/harness that drives these agents must stash a `workspace` (or the tools throw, mirroring the existing sandbox-missing guard). **Migration:** extend the existing test fixtures that already stash `sandbox` to also stash `workspace`; provide a shared test helper.

No external/consumer breaking changes — this is internal pipeline machinery.

## 6. Implementation Plan

> Detailed implementation guide: [task.2.plan.workspace-file-edit-tools.md](task.2.plan.workspace-file-edit-tools.md)

**Phase 1 — Dependency + Workspace seam (Risk: Medium)**
- Files: `src/mastra/workspace/develop-story/workspace.ts` (extend — `createRunWorkspace`; reconcile/supersede the dead `createDevelopStoryWorkspace`), `src/mastra/workflows/develop-story/steps/bind-sandbox-step.ts`
- [x] **No dependency to add** — import from `@mastra/core/workspace`.
- [x] Added `createRunWorkspace({ workingDir, sandbox })` to `workspace.ts` (`LocalFilesystem({ basePath, contained: true })` + bound sandbox + tool config); **removed** the dead `createDevelopStoryWorkspace()`.
- [x] In `bind-sandbox-step`, after the sandbox is bound: `createRunWorkspace` → `await workspace.init()` → `requestContext.set('workspace', workspace)`; no new state field (request-scoped).
- Dependencies: none.

**Phase 2 — FR6 guard + guarded tool exports (Risk: Medium)**
- Files: `workspace-path-guard.ts` (+`.spec.ts`), `file-edit-tracking.ts` (+`.spec.ts`), `file-edit-ops.ts` (+`.spec.ts`), `file-edit-tools.ts`
- [x] Pure `isWritableRepoPath(relPath)` → `{ ok, reason }`: rejects absolute/traversal paths and the story/task document family (docs + `.gate.`/`.qa.`/`.bug.`/`.implementation.`/`.review.` siblings). Type-strip-safe (`node:path` only).
- [x] Built `writeFileTool`/`editFileTool`/`readFileTool` (createTool) delegating to type-strip-safe ops (`file-edit-ops.ts`); guard applied; edit is read-before-write + throws on missing/oldText-absent.
- [x] Tools resolve `workspace` off `requestContext` (`resolveRunFilesystem`); throw a clear error when absent (mirrors `runCommandTool`).
- Dependencies: Phase 1.

**Phase 3 — Wire agents + verifiable filesModified (Risk: Low)**
- Files: `src/mastra/agents/develop-story/develop-agent.ts`, `qa-fix-agent.ts`, `src/mastra/workflows/develop-story/steps/develop-loop-body-step.ts`
- [x] Added the guarded tools to `developAgent.tools` and `qaFixAgent.tools` (kept `runCommandTool` on qaFix for codemods).
- [x] Updated `developAgent` + `qaFixAgent` instructions to name the real file-edit tools and reaffirm FR6 (story/task doc via devRecordTool only); kept the "no tracker/commit" rule.
- [x] Loop body reconciles `developOut.filesModified` against the workspace write-log (`reconcileFilesModified`), prefers the recorded set, persists `lastFilesModified` to state (additive), and logs any discrepancy to the implementation report.
- Dependencies: Phases 1–2.

**Phase 4 — Tests + harness (Risk: Low)**
- Files: `workspace-path-guard.spec.ts`, `file-edit-tracking.spec.ts`, `file-edit-ops.spec.ts`, `file-edit-tools.harness.ts`
- [x] Guard unit tests (writable source path; rejected outside-clone path; rejected story/task-doc path) + tracking/reconcile tests + ops tests (write/read/edit, requireReadBeforeWrite, oldText-absent, FR6 reject).
- [x] Binding/seam proof via **`file-edit-tools.harness.ts`** (real `LocalFilesystem` in a temp clone — write/read/edit on disk, containment, reconciliation). A `bind-sandbox-step.spec.ts` is NOT feasible under the strip-types runner (it imports `@mastra/core`) — same constraint as every other step; the harness is the canonical proof.
- [x] No spec asserts the `developAgent`/`qaFixAgent` tool sets (agents import `@mastra/core`, so they have no strip-types specs) — full suite (649 tests) green, no tool-set assertions to update.
- [x] `--experimental-strip-types` compatibility confirmed: `workspace-path-guard.ts`, `file-edit-tracking.ts`, `file-edit-ops.ts` are type-strip-safe (`file-edit-ops.ts` uses only `import type` from `@mastra/core`); all relative imports carry `.ts` extensions.
- Dependencies: Phases 1–3.

## 7. Files Summary

**Core implementation:**
1. ✅ ~~`package.json` — add `@mastra/workspace-fs-local`~~ **No dependency change** — all primitives are in `@mastra/core/workspace`.
2. ✅ `src/mastra/workspace/develop-story/workspace.ts` — added `createRunWorkspace()`; removed the dead `createDevelopStoryWorkspace()`
3. ✅ `src/mastra/workflows/develop-story/steps/bind-sandbox-step.ts` — construct + `init()` + stash workspace
4. ✅ `src/mastra/tools/develop-story/workspace-path-guard.ts` — FR6 pure guard (new)
5. ✅ `src/mastra/tools/develop-story/file-edit-tracking.ts` — pure write-log + `reconcileFilesModified` (new)
6. ✅ `src/mastra/tools/develop-story/file-edit-ops.ts` — type-strip-safe write/read/edit ops (new)
7. ✅ `src/mastra/tools/develop-story/file-edit-tools.ts` — guarded write/edit/read `createTool` wrappers (new)
8. ✅ `src/mastra/agents/develop-story/develop-agent.ts` — add tools + instruction update
9. ✅ `src/mastra/agents/develop-story/qa-fix-agent.ts` — add tools + instruction update
10. ✅ `src/mastra/workflows/develop-story/steps/develop-loop-body-step.ts` — filesModified reconciliation
11. ✅ `src/mastra/workflows/develop-story/state.ts` — additive `lastFilesModified` field

**Tests:**
12. ✅ `workspace-path-guard.spec.ts` · `file-edit-tracking.spec.ts` · `file-edit-ops.spec.ts` (new unit specs)
13. ✅ `src/mastra/workspace/develop-story/file-edit-tools.harness.ts` — real-fs end-to-end seam proof (new; replaces the infeasible bind-sandbox-step spec)
14. ✅ No agent tool-set assertion specs exist — full suite (649) green

**Dependencies:**
12. ✅ None — no `package.json`/lockfile change (corrected by review.1).

**Documentation:**
13. ✅ `docs/development/pipeline-review-remediation-plan.md` — mark task.2 status
14. ✅ `docs/tasks/task-registry.md` — already registered (this task)
15. ✅ Consider an ADR note if the Workspace seam is deemed architecturally significant (cross-ref ADR 0001)

## 8. Testing Strategy

**Unit tests:**
- `isWritableRepoPath`: writable source path → true; outside-`workingDir` path → false; story-doc path (`story.{e}.{s}.{name}.md`) → false; nested/`..` traversal → false.
- Command: `npm test` (native `node --experimental-strip-types --test "src/**/*.spec.ts"`).
- Keep the guard helper free of `@mastra/core` imports so its spec type-strips (per `[[test-runner-strip-types-constraints]]`).

**Integration tests:**
- `bind-sandbox-step` end state: `requestContext.get('workspace')` is a started `Workspace` bound to the temp clone; a `writeFile` then `readFile` round-trips inside the clone.
- Guarded `editFileTool` honours `requireReadBeforeWrite` (write without prior read is rejected).

**Behavioural / harness:**
- Extend the develop-loop harness (or add a focused one) so a single develop iteration produces a real file modification and `filesModified` matches the workspace record. Network/credential-free where possible.

**Consumer tests:**
- All existing develop-loop / qa-loop specs and the 10 `.harness.ts` files remain green (the additive-registration + requestContext patterns should keep them unaffected except where they assert tool sets).

## 9. Success Criteria

**Functional:**
- [x] `developAgent` and `qaFixAgent` hold the guarded `write`/`edit`/`read` file tools; harness IV1–IV2 prove real create+edit on disk in the clone.
- [x] `develop-loop-body-step` reconciles `developOut.filesModified` against the workspace write-log and persists `lastFilesModified`; harness IV5 proves the recorded set wins over a self-report (story 9.2 AC1 met by actual writes).
- [x] FR6 enforced: writing a story/task-doc path is rejected (guard spec + ops spec + harness IV3).
- [x] No regressions — full suite **649 tests pass**; `mastra build` clean; Task 2 harness passes.

**Performance / robustness:**
- [x] File tools route through the workspace `LocalFilesystem`, never host `node:child_process`; `contained: true` blocks escapes (harness IV4). NFR9 host-process caveat documented; remote follow-up = task.11.
- [x] Missing-`workspace` on `requestContext` throws a clear error (`resolveRunFilesystem`), not a silent no-op.

**Code quality:**
- [x] FR6 guard + ops + tracking are pure, injectable, co-located specs; type-strip-safe (verified under `--experimental-strip-types`).
- [x] Additive registration preserved (`index.ts` unchanged; agents extended, not rebuilt; state field additive-only).
- [x] No TypeScript errors — `tsc --noEmit` reports 0 errors; `mastra build` clean.

**Migration:**
- [x] No shared test fixture needed — steps have no strip-types specs (constraint); the harness stashes the live `workspace` via `createRunWorkspace`. Existing sandbox harnesses/specs unaffected (suite green).
- [x] Remediation plan + task registry status updated (see Change Log / pipeline Step 8).

## 10. Risk Assessment

**HIGH**
1. **NFR9 boundary erosion** — `LocalFilesystem` writes in the host process. *Probability: Medium · Impact: High (security boundary).* **Mitigation:** scope to trusted-local default (matches existing `LocalSandbox`); document explicitly; create the remote-filesystem follow-up task so it is not forgotten. **Rollback:** revert tool wiring; agents lose write capability (back to current broken-but-contained state).

**MEDIUM**
2. ~~**`@mastra/workspace-fs-local` version/API drift vs core 1.38**~~ — **RESOLVED by review.1 (LOW).** There is no external dependency: `Workspace`, `LocalFilesystem`, `createWorkspaceTools`, and the file tools are exported from `@mastra/core/workspace` (v1.38.0, installed) — API confirmed against the installed `.d.ts` (`init()` lifecycle; `WorkspaceToolConfig` = `enabled`/`requireApproval`/`requireReadBeforeWrite`/`name`; `LocalFilesystem({ basePath, contained })`). Residual risk is only ordinary in-repo integration.
3. **Per-run workspace resolution** — agents are static; `workingDir` is per-run. *Probability: Low · Impact: Medium.* **Mitigation:** resolve workspace from `requestContext` exactly like the sandbox; do not attach a static workspace to the agent at construction.

**LOW**
4. **Tool-set spec breakage** — assertions on exact agent tool sets fail. *Mitigation:* update them in Phase 4 (expected, mechanical).
5. **`requireReadBeforeWrite` friction** — agent must read before targeted edit. *Mitigation:* `writeFileTool` (full create/overwrite) needs no prior read; instructions guide the agent to read-then-edit for surgical changes.

## 11. Rollback Plan

**Immediate (< 1 hour):**
- Triggers: NFR9 boundary concern in review; broken pipeline run; dependency incompatibility.
- Steps: (1) revert the agent tool-wiring commit (Phase 3); (2) revert the workspace binding (Phase 1) leaving the sandbox intact; (3) `npm test`.
- Validation: existing sandbox-only behaviour restored; all specs green.

**Partial (1–2 hours):**
- Keep Phases 1–2 (workspace seam + guard) but unwire the agents — lets the seam land while deferring the behavioural change.

**Forward fix:**
- For the NFR9 remote case, fix forward by adding a remote filesystem provider rather than reverting (the trusted-local default is safe to ship).

**Rollback triggers:**
- Critical: file writes escape `workingDir`; story docs writable through the new tools; host-process execution of untrusted code.
- Non-critical: version/API mismatch (fall back to hybrid wrapper), spec churn.

---

## Definition of Done - PASSED ✅

**Status:** ACCEPTED (2026-06-12)

All Definition of Done criteria verified:

- ✅ **Success Criteria:** 13/13 full coverage (traceability matrix)
- ✅ **Tests & PR:** PR #152; full suite 649 pass / 0 fail; 21 new unit tests; `tsc --noEmit` 0 errors; `mastra build` clean; harness IV1–IV5 pass
- ✅ **Documentation:** task doc + plan + review + QA report complete (CHANGELOG N/A — internal pipeline machinery)
- ✅ **Security (NFR9/FR6):** workspace filesystem, never host child_process; `contained:true` blocks traversal; story/task-doc surface denied
- ⚠️ **Compliance:** N/A (internal backend tooling)
- ✅ **QA Gate:** PASS (95/100)

**Detailed Verification Log:** See [task.2.dod.1.workspace-file-edit-tools.md](./task.2.dod.1.workspace-file-edit-tools.md).

---

## QA Testing Results

**QA Status**: PASS
**QA Engineer**: QA Engineer (develop-task pipeline)
**Testing Date**: 2026-06-12
**Quality Score**: 95/100
**Gate Decision**: PASS

### QA Artifacts
- **Full Report**: [task.2.qa.1.workspace-file-edit-tools.md](./task.2.qa.1.workspace-file-edit-tools.md)
- **Gate File**: [task.2.gate.1.workspace-file-edit-tools.yml](./task.2.gate.1.workspace-file-edit-tools.yml)

### Summary
- **Phases Verified**: 4/4 · **Tests**: 649 suite pass / 0 fail; 21 new unit tests; `tsc --noEmit` 0 errors; `mastra build` clean; harness IV1–IV5 pass
- **NFR Status**: Security PASS · Performance PASS · Reliability PASS · Maintainability PASS
- **Issues**: HIGH 0 · MEDIUM 0 · LOW 2 (non-blocking future refinements: per-iteration write-log reset; tighten a type cast)

---

## Change Log

| Date | Change |
| --- | --- |
| 2026-06-12 | Reviewed (review.1, READY 8/10): corrected dependency (no `@mastra/workspace-fs-local` — use `@mastra/core/workspace`), `workspace.init()`, native `contained` guard. |
| 2026-06-12 | Implemented (status → Ready for Review). New: `workspace-path-guard.ts`, `file-edit-tracking.ts`, `file-edit-ops.ts`, `file-edit-tools.ts`, `file-edit-tools.harness.ts`. Wired `createRunWorkspace` into `bind-sandbox-step`; added file tools to `developAgent`/`qaFixAgent`; added `filesModified` reconciliation + additive `lastFilesModified` state field; removed dead `createDevelopStoryWorkspace`. Verification: 649 specs green, `mastra build` clean, `tsc --noEmit` 0 errors, harness IV1–IV5 pass, no dependency change. |

## Next Steps

- QA via `/qa-task`: `task.2.qa.{n}.workspace-file-edit-tools.md`, `task.2.bug.{N}.{name}.md`, `task.2.gate.{n}.workspace-file-edit-tools.yml`.
