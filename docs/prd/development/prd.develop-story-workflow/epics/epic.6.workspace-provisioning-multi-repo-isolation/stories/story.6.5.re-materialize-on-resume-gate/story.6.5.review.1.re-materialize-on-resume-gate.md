# Story Review Report: Story 6.5 — Re-materialize-on-resume gate

**Reviewed:** 2026-06-06
**Review Depth:** Standard
**Story Status:** Draft
**Overall Assessment:** GOOD (high quality; one stale dependency note to correct)

---

## Executive Summary

Story 6.5 is a well-structured, source-traceable, and technically accurate spec for a deterministic re-materialize-on-resume gate. Every implementation-level claim verifies against the codebase (sibling module signatures, `state` field types, the discriminated-union step pattern, `@mastra/core@1.38.0`, tsconfig, and the `npm test` script). The single material issue is a **stale dependency note**: the story (drafted 2026-06-06) says siblings 6.2/6.3/6.4 are "Draft — modules not on disk," but all three are now `accepted` + merged and their modules are present.

**Critical Issues:** 0 🚨
**Important Issues:** 1 ⚠️
**Optional Improvements:** 2 💡

**User Clarifications:** 1 question asked and answered
**Implementation Readiness:** 8.9/10
**Recommendation:** ✅ READY TO IMPLEMENT (after the Important doc correction is applied)

> **Implementation Status**: ✅ Critical/Important recommendations implemented — 2026-06-06

---

## User Decisions & Clarifications

### Unified Question Point: Consolidated Clarifications

**Q1: Siblings 6.2/6.3/6.4 are now landed (modules on disk), but the story's Dependency Note, Previous Story Insights, and Task 4 still say "Draft / not on disk / inject a stub / develop after they land." How should Task 3 wire its dependencies?**

- **User Decision:** **Wire real modules now (Recommended)** — update the stale notes to reflect that siblings have landed (modules on disk at their real paths); Task 3 imports the real `cloneRepo` / `createRunSandbox` / `resolveGitAuth` / `resolveSecret`; Task 1 helper keeps dependency injection for node:test; remove the obsolete "develop after siblings land" gate.
- **Impact:** Converts the headline finding into a concrete, applyable fix. Task 1 (DI helper + tests) is unaffected; Task 3 wiring guidance is made decisive; the "wait for siblings" gating note is removed.

---

## 1. Template Structure Compliance

**Status:** PASS

Section structure matches the project's de-facto story template, confirmed identical to accepted sibling `story.6.4.gitauth-credentials-resolver.md`: Status, Story, Acceptance Criteria, Tasks / Subtasks, Dev Notes (with Testing + Manual Testing Steps subsections), QA Handoff, QA Report, Bug Reports, Change Log. The generic "Dev Agent Record" heading from the skill's section list is **not** this project's convention (the project uses QA Handoff + QA Report), so its absence is not a gap.

- File naming `story.6.5.re-materialize-on-resume-gate.md` — DOTS for structural separators, hyphens within the name. ✅
- Story Statement uses As-a / I-want / So-that. ✅
- ACs numbered; Tasks use checkbox + subtask format; Change Log is a table. ✅
- Tracker linkage present: `github_issue: 55` in frontmatter and body cross-reference `[#55](...)` + parent epic `[#42](...)`. Verified consistent. ✅

### Issues
- **Critical:** none
- **Important:** none
- **Optional:** none

---

## 2. Epic Alignment

**Status:** ALIGNED

The story delivers exactly what Epic 6 assigns to 6.5 (FR12a deterministic re-materialize gate: warm no-op | cold re-clone+fetch+checkout | branch-absent HALT, then sandbox re-bind). Scope boundaries are crisp and consistent with epic guidance ("Workspace/sandbox/credential resolver introduced only in the story that first needs them"): resume-detector + artifact re-verification deferred to Epic 11.3; suspend/resume wiring to Epic 11.2; cleanup/GC to Story 6.6; workflow assembly + `index.ts` registration to the Workflow Foundation epic.

### Issues
- **Critical:** none
- **Important:** none
- **Optional:**
  - Story frontmatter `status: "Draft"` / `## Status: Draft` vs the epic registry showing "❌ Not Started" for 6.5. Minor metadata drift; the story file is the current source of truth.

---

## 3. Technical Accuracy

**Status:** ISSUES FOUND (one stale context claim; implementation spec itself accurate)
**Hallucinations Detected:** 0

All implementation-level technical claims verified against disk:

| Claim | Verified against | Result |
|---|---|---|
| `cloneRepo({ repoUrl, baseBranch, workingDir, credential? })` | `src/mastra/workspace/develop-story/provision.ts:61` | ✅ accepts optional `credential`; redacts token in logs |
| `createRunSandbox({ workingDir, provider? })` → `WorkspaceSandbox` | `src/mastra/workspace/develop-story/sandbox.ts:37` | ✅ exact shape; synchronous, optional `start()` |
| `resolveGitAuth({ credentialsRef, repoHost, resolveSecret })` + `toAuthenticatedUrl` | `src/mastra/tools/develop-story/auth/git-auth.ts:44,65` | ✅ present; `repoHost: 'github'\|'bitbucket'` |
| `resolveSecret` | `src/mastra/tools/develop-story/auth/secret-backend.ts:40` | ✅ present |
| `state.repoHost` enum | `state.ts:8` (`z.enum(['github','bitbucket'])`) | ✅ matches `resolveGitAuth` param |
| Discriminated-`outputSchema` halt pattern + explicit success variant | `steps/{parse-repo-url,provision,bind-sandbox,resolve-credentials}-step.ts` | ✅ pattern matches; `{ ok: literal(true), … }` / `{ ok: literal(false), blockingIssues }` |
| `storyBranch` not yet in state (to be added additively) | `state.ts` (no `branch`/`storyBranch` field) | ✅ correct — field is genuinely new |
| `@mastra/core` 1.38.0 | `node_modules/@mastra/core/package.json` | ✅ 1.38.0 |
| `allowImportingTsExtensions: true` | `tsconfig.json` | ✅ present |
| `npm test` = `node --experimental-strip-types --test "src/**/*.spec.ts"` | `package.json` | ✅ exact match |
| Architecture anchors (#modules-imports, #naming, #workflows, #schemas-zod, tech-stack) | `docs/architecture/concepts/*` | ✅ all present |

### Issues
- **Critical:** none
- **Important:**
  - **Stale dependency claim.** Dependency Note (lines 219–222), Previous Story Insights (line 235: "6.2/6.3/6.4 (drafted)"), and Task 4 (lines 148–153) state the siblings are "Draft (not yet implemented) — their modules are not on disk" and instruct "Develop 6.5 **after** 6.2/6.3/6.4 land" / "inject a stub `cloneRepo`… leave the real wiring to the assembly epic." All three siblings are now `accepted` + merged and their modules are on disk. **Evidence:** `provision.ts` (`cloneRepo` w/ `credential`), `sandbox.ts` (`createRunSandbox`), `auth/git-auth.ts` (`resolveGitAuth`/`toAuthenticatedUrl`), `auth/secret-backend.ts` (`resolveSecret`), and `state.ts` already carrying `repoUrl/repoHost/repoOwner/repoName/baseBranch/credentialsRef/workingDir/provisioned/sandboxId`. **Recommendation (per Q1):** update the three locations to "siblings landed; modules on disk at <paths>"; remove the "develop after siblings land" gate; mandate real-module wiring in Task 3 while keeping the Task 1 helper dependency-injected for node:test coverage.
- **Optional:** none

---

## 4. Completeness & Gaps

**Status:** COMPLETE

- **AC→Task mapping:** every task is tagged `(AC: …)`; all four ACs are covered (Task 1→1,2,3,4; Task 2→1,2,4; Task 3→1,2,3,4; Task 4→2; Task 5→1–4 + IV1–IV3,IV5). No orphaned ACs.
- **Dev Notes:** thorough — scope decision, dependency note, prior-story insights, data models, API specs (version-grounded), file locations (concrete paths), testing strategy (hermetic `file://` fixture, DI for coverage, spec-only `.ts` exception), rollback plan, technical constraints, git-history insights, and a Mermaid sequence diagram.
- **Testing:** specifies framework (node:test), exact file location, fixture construction, DI spies, the warm-path zero-clone assertion, and the branch-absent HALT fixture. Maps to IV1–IV5.
- **Manual Testing Steps:** present with Prerequisites / Navigation / per-AC Verification / Edge Cases — appropriate even though this is a headless (non-UI) story.
- **Effort estimate:** `estimated_effort_hours: 8` present; consistent with 4 ACs / 5 tasks / medium risk. No rubric divergence flag.
- **Error handling & edge cases:** explicitly enumerated (incomplete `workingDir`, `storyBranch` unset, pre-existing non-empty target dir, secret discipline, checkout ambiguity vs transient failure).

### Issues
- **Critical:** none
- **Important:** none
- **Optional:**
  - Task 1 / File Locations say "Create `re-materialize.ts`" inside `workspace/develop-story/` "created by 6.2" — accurate now that 6.2 has landed (the directory exists). No action needed; noted for the developer's awareness.

---

## 5. Consistency & Conflicts

**Status:** CONSISTENT

ACs ↔ tasks ↔ Dev Notes ↔ Mermaid flow all agree. The success-variant shape (`{ ok: true, reMaterialized }`) is consistent with the 6.1 QA finding and the on-disk exemplars. File paths are consistent across Tasks, File Locations, and Rollback Plan. The only internal tension is the stale dependency note vs. the (correct) on-disk reality — captured as the Important finding above.

### Issues
- **Critical:** none
- **Important:** none (the stale-note item is tracked under §3)
- **Optional:** none

---

## 6. Quality & Clarity

**Clarity Scores:**
- Story Statement: 9/10
- Acceptance Criteria: 9/10 (measurable, each with IVs and `[Source]` refs)
- Tasks/Subtasks: 9/10 (concrete file paths, AC tags, injected-dependency guidance)
- Dev Notes: 9/10 (comprehensive, source-traced)
- Testing Guidance: 9/10 (hermetic, deterministic, spy-asserted)

**Overall Clarity:** 9/10

**Mermaid diagram (Step 6.5):** PASS — a `sequenceDiagram` with a YAML metadata header; time-ordering is correct, the three branches (warm / cold-restored / branch-absent HALT) match the ACs, and no architectural violation is encoded. Appropriate diagram type; no change recommended.

**Wireframe (Step 6.6):** N/A — headless backend story, no UI surface.

**Scope/Split:** 5 tasks, single cohesive concern, ~8h. No split indicated.

### Issues
- **Critical:** none
- **Important:** none
- **Optional:** none

---

## 7. Previous Story Context

**Status:** CONSISTENT

The story faithfully carries forward the 6.1–6.4 patterns: discriminated-union halt with explicit success variant, `state` + `await setState(...)`, live handles on `requestContext` (not snapshotted), relative-import-free helper for node:test coverage, and the `file://` bare-repo fixture strategy. The only continuity defect is the "6.2/6.3/6.4 (drafted)" status reference (the stale note, §3).

---

## 8. Summary of Recommendations

### Must Fix (Critical) — 0
_None._

### Should Fix (Important) — 1
1. ✅ **Correct the stale dependency note and decisively wire real modules in Task 3** (per Q1) — **APPLIED 2026-06-06**:
   - Dependency Note (lines 219–222): replace "6.2, 6.3, and 6.4 are all `Draft` (not yet implemented) — their modules are not on disk. Develop 6.5 **after** 6.2/6.3/6.4 land." with a statement that all three are **accepted + merged** and on disk, listing the real paths (`workspace/develop-story/provision.ts`, `workspace/develop-story/sandbox.ts`, `tools/develop-story/auth/git-auth.ts`, `tools/develop-story/auth/secret-backend.ts`).
   - Previous Story Insights (line 235): change "Stories 6.2/6.3/6.4 (drafted)" → "(accepted)".
   - Task 4 (lines 148–153): drop the "If 6.2/6.4 have **not** landed, inject a stub… leave the real wiring to the assembly epic" hedge; state that the siblings have landed and Task 3 wires the real modules. Keep the Task 1 helper dependency-injected (stubs in `re-materialize.spec.ts`) for node:test coverage — that rationale is independent of sibling status and remains valid.

### Consider (Optional) — 2
1. Reconcile the status metadata: either promote the epic-registry entry for 6.5 from "❌ Not Started" or note the in-flight review, so the registry and the story agree.
2. (Informational) `workspace/develop-story/` now exists — Task 1's "Create `re-materialize.ts`" lands a new file into an existing directory; no change needed.

---

## Implementation Readiness Assessment

**Score:** 8.9/10

**Scoring Breakdown:**
- Template Compliance: 10/10
- Epic Alignment: 9/10
- Technical Accuracy: 8/10 (stale sibling-status context; implementation spec itself accurate — floor gate NOT triggered)
- Completeness: 9/10
- Consistency: 9/10
- Quality & Clarity: 9/10
- Previous Story Continuity: 9/10

**Confidence Level for Successful Implementation:** High

**Recommendation:** ✅ **READY TO IMPLEMENT** (score ≥ 8, zero critical issues). Apply the one Important doc correction so the developer wires real modules rather than stubs in Task 3.

**Justification:** The implementation spec is accurate, complete, and source-traceable; the only defect is contextual staleness about sibling readiness, which the user has elected to correct toward real-module wiring.

---

## Next Steps

Story is ready for implementation once the Important doc fix is applied:
1. Apply the dependency-note / Task 4 correction (offered in the next step).
2. Build Task 1 (DI helper + node:test fixtures) first — it is independent of all wiring.
3. Wire Task 3 against the real `cloneRepo` / `createRunSandbox` / `resolveGitAuth` / `resolveSecret` modules now on disk.
4. Run `npm test` and `npx tsc --noEmit`; confirm `src/mastra/index.ts` unchanged (IV4).

---

## Review Metadata

- **Reviewer:** review-story (interactive)
- **Review Date:** 2026-06-06
- **Review Depth:** Standard
- **Story File:** docs/prd/development/prd.develop-story-workflow/epics/epic.6.workspace-provisioning-multi-repo-isolation/stories/story.6.5.re-materialize-on-resume-gate/story.6.5.re-materialize-on-resume-gate.md
- **Parent Epic:** epic.6.workspace-provisioning-multi-repo-isolation.md
- **Architecture Docs Consulted:** concepts/coding-standards.md, concepts/tech-stack.md
- **Code Verified:** provision.ts, sandbox.ts, auth/git-auth.ts, auth/secret-backend.ts, workflows/develop-story/state.ts, steps/*.ts, tsconfig.json, package.json, node_modules/@mastra/core@1.38.0
