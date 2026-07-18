# Story Review Report: Story 6.3 — Pluggable per-run sandbox

**Reviewed:** 2026-06-06
**Review Depth:** Standard
**Story Status:** Draft
**Overall Assessment:** EXCELLENT

> **Implementation Status**: ✅ All recommendations implemented (1 Important + 2 Optional) — 2026-06-06

---

## Executive Summary

Story 6.3 is a well-structured, tightly-sourced framework story that delivers a provider-agnostic per-run sandbox seam (`createRunSandbox` / `runRepoCommand`), a thin `bind-sandbox-step`, and an additive `sandboxId` state field. Every Mastra API claim was verified against the installed `@mastra/core@1.38.0` dist and is accurate; epic alignment is exact and all file-location references match the on-disk 6.1/6.2 modules. One material staleness issue (the dependency note still described 6.2 as un-implemented) has been corrected during review.

**Critical Issues:** 0 🚨
**Important Issues:** 1 ⚠️ (resolved)
**Optional Improvements:** 2 💡

**User Clarifications:** 2 questions asked and answered
**Implementation Readiness:** 9/10
**Recommendation:** READY TO IMPLEMENT

---

## User Decisions & Clarifications

### Unified Question Point: Consolidated Clarifications

**Q1: Output format?**
- **User Decision**: Comprehensive report
- **Impact**: This report saved to `story.6.3.review.1.pluggable-per-run-sandbox.md`.

**Q2: How to handle the stale dependency note (6.2 described as Draft / not on disk, but 6.2 is now accepted and merged)?**
- **User Decision**: Refresh to current reality
- **Impact**: Dependency note rewritten to state 6.2 is accepted, its modules are on disk (enumerated), and 6.3 is unblocked. Change Log entry added (v1.1).

---

## 1. Template Structure Compliance

**Status:** PASS

All required sections present: Status, Story, Acceptance Criteria, Tasks/Subtasks, Dev Notes (with Testing, Manual Testing Steps, Data Models, File Locations, Constraints, Flow), QA Handoff, QA Report, Bug Reports, Change Log. Frontmatter complete with `github_issue: 53`, body cross-reference link present and matching ([#53](https://github.com/Gamaroff/syntact/issues/53)). File naming follows `story.6.3.pluggable-per-run-sandbox.md` (DOTS as structural separators, hyphens within the descriptive slug). Story Statement uses As-a / I-want / So-that. ACs numbered; Tasks use checkbox + subtask format; Change Log is a table.

### Issues

None.

---

## 2. Epic Alignment

**Status:** ALIGNED

The three story ACs map exactly to the epic's 3-part Given/When/Then for Story 6.3:
- Epic "a sandbox abstraction binds to `workingDir` and carries `sandboxId`" → **AC1**
- Epic "`LocalSandbox` default … remote (E2B/Modal/Daytona/Blaxel) selected per run without code change (NFR9)" → **AC2**
- Epic "all target-repo command execution (tests/build/install) goes through the sandbox, never the host process" → **AC3**

The story's IV1–IV3 mirror the epic's Integration Verification (fixture command in the sandbox; stub remote routes through the same interface; host never execs target-repo code). Scope boundaries (clone stays host-side per 6.2; credentials → 6.4; re-attach → 6.5; teardown → 6.6) are explicitly drawn and each attributed to its sibling story. No scope expansion or unjustified reduction.

### Issues

None.

---

## 3. Technical Accuracy

**Status:** ACCURATE
**Hallucinations Detected:** 0

Every `@mastra/core/workspace` claim verified against the installed `1.38.0` dist:

| Story claim | Verified against | Result |
|---|---|---|
| `WorkspaceSandbox`: `id`/`name`/`provider` required readonly; lifecycle + `executeCommand` optional | `dist/workspace/sandbox/sandbox.d.ts` | ✅ exact |
| `LocalSandbox({ workingDirectory?, id?, env?, timeout?, isolation? })`; `name='LocalSandbox'`, `provider='local'` | `dist/workspace/sandbox/local-sandbox.d.ts` | ✅ exact |
| `isolation` defaults to `'none'` (direct host exec) | `local-sandbox.d.ts` (`@default 'none'`) | ✅ exact |
| `CommandResult` / `ExecuteCommandOptions` / `WorkspaceSandbox` exported as types; `LocalSandbox`/`MastraSandbox` as values | `dist/workspace/index.d.ts` | ✅ exact |
| `repoRoot(requestContext)` accessor from 6.2 | `src/mastra/tools/develop-story/repo-root.ts` | ✅ present |
| `state.workingDir` / `provisioned` fields | `src/mastra/workflows/develop-story/state.ts` | ✅ present |
| `allowImportingTsExtensions: true`, `moduleResolution: bundler`, `strict`, `noEmit` | `tsconfig.json` | ✅ present |
| `npm test` = `node --experimental-strip-types --test "src/**/*.spec.ts"`; Node `>=22.13.0` | `package.json` | ✅ exact |

The architectural note (the Mastra `Workspace.sandbox` is a single static instance, not a per-request resolver — so per-run binding must be achieved by constructing the sandbox per run) is correct and well-reasoned. The node:test relative-import caveat and the spec-only `.ts`-extension exception are accurately carried forward from 6.1/6.2.

### Issues

None (all `[Source: ...]` references resolve to real files/sections).

---

## 4. Completeness & Gaps

**Status:** COMPLETE

Every AC maps to tasks: AC1 → Tasks 1, 3, 4; AC2 → Tasks 1, 5; AC3 → Tasks 2, 5. IV1–IV5 each have explicit verification steps in Task 5 and Manual Testing Steps. File locations are concrete and correct. Testing section specifies framework, location, fixture strategy (offline `node -e`, temp `fs.mkdtemp` workingDir, `after`-hook cleanup + `destroy()`), and the bind-step type-only coverage rationale. Error handling is addressed (bad provider / missing `executeCommand` throws; bind step catches construction/start failure → blocking variant). Edge cases enumerated. `estimated_effort_hours: 8` present and consistent with the rubric (3 ACs, 5 tasks, medium risk).

### Issues

#### Optional

- **💡 Plan bind-step `workingDir` resolution order may bypass the clean-halt contract.** In `story.6.3.plan…md` Task 3, the resolution is `const workingDir = state.workingDir ?? inputData?.workingDir ?? repoRoot(requestContext);` placed **outside** the `try/catch`. The verified 6.2 `repoRoot()` **throws** (it does not return `undefined`) when `workingDir` is unset. So if both `state.workingDir` and `inputData.workingDir` are absent, `repoRoot(requestContext)` throws and escapes the step as an uncaught error rather than returning the intended `{ ok: false, blockingIssues }` clean halt. **Recommendation:** resolve `state.workingDir ?? inputData?.workingDir` first, guard on absence with the existing `if (!workingDir)` blocking return, and only call `repoRoot(requestContext)` *inside* the `try` (or wrap the whole resolution in the try). This is plan-guidance only — the story's Task 3 prose ("resolves `workingDir` (via `repoRoot(requestContext)` or `state.workingDir`)") is fine; the nuance is the ordering in the illustrative snippet.

---

## 5. Consistency & Conflicts

**Status:** CONSISTENT

Internal consistency holds: ACs ↔ Story Statement ↔ Tasks ↔ Dev Notes ↔ File Locations all agree on the same module set (`sandbox.ts`, `runRepoCommand`, `bind-sandbox-step.ts`, `sandboxId`). The state-schema header comment already anticipates a "sandbox" field, so Task 4's "keep header accurate" is coherent. Frontmatter `status: Draft` matches the `## Status` body. The Flow sequence diagram matches the prose (construct → start → setState/requestContext → proceed; clean-halt on failure). Continuity with 6.1/6.2 patterns (discriminated `outputSchema`, catch-not-rethrow, `setState` not `getState`) is maintained and explicitly referenced.

### Issues

None.

---

## 6. Quality & Clarity

**Clarity Scores:**

- Story Statement: 10/10
- Acceptance Criteria: 9/10 (specific, testable, each with sources; IV bound to concrete fixtures)
- Tasks/Subtasks: 9/10 (granular, AC-tagged, file-pathed)
- Dev Notes: 10/10 (exceptional — verified API shapes, scope boundaries, prior-story insights, edge cases)
- Testing Guidance: 10/10 (concrete fixture + cleanup strategy, coverage rationale)

**Overall Clarity:** 9.5/10

Scope/complexity: 5 tasks, single concern (the sandbox seam), ~8h estimate — appropriately sized; no split needed. No UI → no wireframe needed (Step 6.6 N/A). The embedded Mermaid sequence diagram is the correct type for the request/response interaction and is syntactically valid (Step 6.5 PASS).

### Issues

#### Optional

- **💡 Stub-remote `isReady()` delegates to a deprecated method.** The plan's `StubRemoteSandbox.isReady()` calls `this.inner.isReady()`, which the dist marks `@deprecated` ("Use `status === 'running'`"). Harmless for a stub, but a one-line note in the plan to prefer the non-deprecated path (or simply omit the optional `isReady` from the stub) would avoid a future lint/deprecation flag.

---

## 7. Previous Story Context

**Status:** CONSISTENT

Story explicitly carries forward 6.1 (accepted, PR #51) and 6.2 (accepted, PR #57) insights: the discriminated-`outputSchema` halt pattern, the verified `execute` context shape against `@mastra/core@1.38.0`, the node:test relative-import caveat, and the `allowImportingTsExtensions` tsconfig state. The exemplar reference (`provision-step.ts`, `parse-repo-url-step.ts`) is accurate — both exist on disk and match the cited shape.

### Issue (resolved)

- **⚠️ → ✅ Stale dependency note (Important).** The note claimed "6.2 is still `Draft` (not yet implemented) — its modules are not on disk." 6.2 is now `accepted`/merged and `repo-root.ts`, `provision.ts`, `workspace.ts`, and `state.ts` (with `workingDir`/`provisioned`) are all on disk. **Fixed during review** (per user decision Q2): note rewritten to reflect 6.2 accepted + modules enumerated + 6.3 unblocked; Change Log v1.1 added.

---

## 8. Summary of Recommendations

### Must Fix (Critical) — 0

None.

### Should Fix (Important) — 1 (resolved)

1. ✅ Refresh the stale dependency note to reflect 6.2 accepted + on disk. **Done during review.**

### Consider (Optional) — 2 (both resolved)

1. ✅ Reorder the plan bind-step `workingDir` resolution so `repoRoot()`'s throw can't escape the clean-halt contract (call it inside `try`, after guarding `state`/`input`). **Done during review.**
2. ✅ Avoid the deprecated `isReady()` in the plan's `StubRemoteSandbox` (omitted). **Done during review.**

---

## Implementation Readiness Assessment

**Score:** 9/10

**Scoring Breakdown:**

- Template Compliance: 10/10
- Epic Alignment: 10/10
- Technical Accuracy: 10/10
- Completeness: 9/10
- Consistency: 10/10
- Quality & Clarity: 9.5/10
- Previous Story Continuity: 10/10

**Confidence Level for Successful Implementation:** High

**Recommendation:** ✅ **READY TO IMPLEMENT**

**Justification:** Zero critical issues, the one Important issue is resolved, and the two remaining items are Optional plan-snippet refinements that do not block implementation. The story is exceptionally well-grounded in the verified Mastra API and on-disk 6.1/6.2 substrate.

---

## Next Steps

Story is ready for implementation. Developer should:

1. Read Dev Notes thoroughly (especially the architectural note on per-run construction and the node:test relative-import caveat).
2. When implementing the bind step, apply Optional fix #1 (resolve `workingDir` so `repoRoot()`'s throw is inside the `try`).
3. Follow the task sequence; verify IV4 (`src/mastra/index.ts` unchanged) and IV5 (`npx tsc --noEmit` clean) before handoff.

---

## Review Metadata

- **Reviewer:** Review-Story (interactive)
- **Review Date:** 2026-06-06
- **Review Depth:** Standard
- **Story File:** docs/prd/development/prd.develop-story-workflow/epics/epic.6.workspace-provisioning-multi-repo-isolation/stories/story.6.3.pluggable-per-run-sandbox/story.6.3.pluggable-per-run-sandbox.md
- **Parent Epic:** docs/prd/development/prd.develop-story-workflow/epics/epic.6.workspace-provisioning-multi-repo-isolation/epic.6.workspace-provisioning-multi-repo-isolation.md
- **Architecture Docs Consulted:** node_modules/@mastra/core/dist/workspace/* (1.38.0), tsconfig.json, package.json, src/mastra/{tools,workspace,workflows}/develop-story/*
