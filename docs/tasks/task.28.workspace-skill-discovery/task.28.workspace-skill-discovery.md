---
id: task.28
title: "Per-run workspace skill discovery — target-repo .agents/skills via hand-rolled skill tools"
status: accepted
category: infrastructure
priority: Medium
created: 2026-06-21
updated: 2026-06-21
completed_date: 2026-06-21
estimated_effort_hours: 8
github_issue: 233
pr_number: 234
---

# Task 28 — Per-Run Workspace Skill Discovery (Target-Repo `.agents/skills/`)

**Status**: Accepted
**GitHub Issue**: [#233](https://github.com/Gamaroff/syntact/issues/233)
**Review**: ✅ All review recommendations from `task.28.review.1.workspace-skill-discovery.md` implemented 2026-06-21

## Overview

Give the implementing pipeline agents (`developAgent`, `qaFixAgent`) the ability to discover and load
[Agent-Skills](https://agentskills.io) (`SKILL.md`) committed in the **target repo being developed**,
at the convention path `.agents/skills/`. Because this codebase deliberately bypasses Mastra's
workspace→agent auto-injection (the per-run `Workspace` lives on `requestContext`, never on the
`Agent`), the skill tools must be **hand-rolled** `createTool` wrappers that resolve the per-run
workspace's `skills` interface at execution time — exactly mirroring the existing file-edit-tools seam.

**Key Deliverables:**
- `src/mastra/pipeline/workspace/workspace.ts` — add `skills: ['.agents/skills']` to `createRunWorkspace`
- `src/mastra/pipeline/tools/skill-ops.ts` — type-strip-safe skill resolution/merge helpers (no runtime `@mastra/core` import; a type-only `import type` is acceptable, as in `file-edit-ops.ts`)
- `src/mastra/pipeline/tools/skill-ops.spec.ts` — unit tests for the helpers
- `src/mastra/pipeline/tools/skill-tools.ts` — `skillTool` / `skillReadTool` (`createTool`), resolving `requestContext.get('workspace').skills` (search tool deferred to Task 29)
- `src/mastra/pipeline/tools/skill-tools.harness.ts` — type-strip-safe runtime harness
- `developAgent` + `qaFixAgent` — register the two tools + a short instruction fragment
- `docs/development/dogfood-test-repo.md` — document the opt-in `.agents/skills/` convention

**Expected Outcome:** A target repo that commits `.agents/skills/<skill>/SKILL.md` makes those skills
discoverable and loadable by the develop/qa-fix agents during a pipeline run. A target repo that ships
no skills dir behaves exactly as today (empty discovery, no errors).

---

## Motivation

### Current Problems

1. **No skill surface on the implementing agents.** `developAgent`/`qaFixAgent` (`agents/develop-story/{develop-agent,qa-fix-agent}.ts`) carry only file-edit + run-command/test tools. They cannot consult repo-specific, reusable instructions (build/test conventions, codemod recipes, domain rules).
2. **Repo-specific knowledge has nowhere to live.** Each target repo the pipeline clones may have its own conventions, but there is no machine-discoverable contract the agent can load per run.
3. **The obvious Mastra path doesn't apply here.** Mastra surfaces skill tools by assigning a `Workspace` to an `Agent`. This repo never does that — the per-run workspace is created in `bind-sandbox-step.ts` and stashed on `requestContext`, so `skills:` on the workspace alone surfaces nothing.

### Benefits of Solution

- **Per-repo extensibility** — a repo teaches the agent by committing skills; zero syntact-side change.
- **Architecturally consistent** — reuses the proven `requestContext`-resolved hand-rolled tool pattern from `file-edit-tools.ts`; no change to the workspace↔agent wiring or the resume model.
- **Provider-agnostic** — discovery goes through the per-run `Workspace` filesystem, so it works for both `local` and `remote-stub` (routes through the sandbox) with no extra code.
- **Safe-by-default** — discovery is scoped to one bounded path; absent dir ⇒ empty list, never an error.

---

## Technical Background

### Current Architecture

- Per-run workspace built in `createRunWorkspace` (`workspace.ts:52`) with `filesystem` (selected coherently with the sandbox via `SYNTACT_SANDBOX_PROVIDER`), `sandbox`, and `tools` config. **No `skills`.**
- `bind-sandbox-step.ts:56` calls `createRunWorkspace`, `workspace.init()`, then `requestContext.set('workspace', workspace)`.
- File-edit tools (`pipeline/tools/file-edit-tools.ts:50`) are hand-rolled `createTool`s whose `execute` calls `resolveRunFilesystem(requestContext)` → `requestContext.get('workspace').resolveFilesystem(...)`. Pure ops live in `file-edit-ops.ts` (type-strip-safe; tested separately).
- Agents list tools statically: `develop-agent.ts:53` and `qa-fix-agent.ts` include `writeFileTool/editFileTool/readFileTool`. **No `workspace:` property on either agent.**

### Target Architecture

- `createRunWorkspace` gains `skills: ['.agents/skills']`. The `Workspace.skills` getter (`@mastra/core` `dist/workspace/workspace.d.ts:574`, returns `WorkspaceSkills | undefined` — defined whenever `skills` paths are configured) then exposes a `WorkspaceSkills` interface — `list()`, `get(name)`, `has(name)`, `refresh()`, plus typed file accessors `getReference()`/`getScript()`/`getAsset()` (`dist/workspace/skills/types.d.ts`, `workspace-skills.d.ts`).
- Two hand-rolled tools resolve `requestContext.get('workspace').skills` and delegate to type-strip-safe ops in `skill-ops.ts`:
  - `skillTool` — list available skills and load a named skill's full `SKILL.md` body (Mastra exposes the body as `Skill.instructions`; the adapter maps `instructions → content`).
  - `skillReadTool` — read a `references/` or `scripts/` file (text) from a named skill, dispatching by path prefix to `getReference()`/`getScript()`. Binary `assets/` (`getAsset()` → `Buffer`) are **deferred** — not needed by the agents in this task.
- `skillSearchTool` (text search across skill content) is **deferred to Task 29**: `WorkspaceSkills.search()` requires a `searchEngine` that `createRunWorkspace` does not configure here (BM25/vector are out of scope), so a real search lands with the baseline layer.
- `skill-ops.ts` is structured around an **ordered list of skill providers** so Task 29 can add the syntact baseline as a second provider (and the search helper) without reworking the tools.
- Mastra version: `@mastra/core@^1.43.0` (workspace skills added in `1.1.0`).

### Convention path

Target repos place skills at `.agents/skills/<skill-name>/SKILL.md` — agent-neutral, consistent with the
`.agents/` tooling-layout convention. Discovery is bounded to that path (never scans `node_modules`).

---

## Scope

### In Scope
- ✅ `skills: ['.agents/skills']` on the per-run workspace.
- ✅ Two hand-rolled skill tools (`skillTool`, `skillReadTool`) + type-strip-safe ops + spec + harness.
- ✅ Registration + instruction fragment on `developAgent` and `qaFixAgent`.
- ✅ Graceful empty-discovery when the clone has no `.agents/skills/`.
- ✅ Dogfood-doc update describing the convention.

### Out of Scope
- ❌ The syntact-shipped **baseline** skills source and repo-wins merge → **Task 29**.
- ❌ `skillSearchTool` / text search across skills → **Task 29** (depends on a configured `searchEngine`).
- ❌ Binary `assets/` reads via `getAsset()` (deferred; `skillReadTool` is text-only references/scripts).
- ❌ BM25 / vector skill search (needs a search engine + vector store).
- ❌ Refactoring to Mastra workspace→agent auto-injection / making `/workspaces` non-empty.
- ❌ Committing any real skills into the dogfood target repos (separate, repo-owned change).

---

## Breaking Changes

**None — purely additive.** `createRunWorkspace` gains an optional capability; agents gain two tools.
Repos without `.agents/skills/` see identical behavior. No state-schema, signature, or persisted-shape
change; the resume path is unaffected (the workspace is reconstructed by `bind-sandbox-step` and now
simply carries the `skills` config too).

---

## Implementation Plan

> Detailed implementation guide: [task.28.plan.workspace-skill-discovery.md](task.28.plan.workspace-skill-discovery.md)

### Phase 1 — Type-strip-safe ops + spec (Risk: Low)
- Files: `pipeline/tools/skill-ops.ts`, `pipeline/tools/skill-ops.spec.ts`
- [x] Define a minimal `SkillProvider` shape (`list/get/has/readFile`) the tools can satisfy. (`search` is added by Task 29.)
- [x] `resolveSkillProviders(...)` returns an ordered provider list (single entry in this task).
- [x] `listSkills` / `getSkill` / `readSkillFile` operate over the ordered list (first-match wins) — Task 29 adds the second provider and `searchSkills`.
- [x] Unit tests: single-provider list/get/read, missing-skill, empty-provider.

### Phase 2 — Per-run workspace skill config (Risk: Low)
- Files: `pipeline/workspace/workspace.ts`
- [x] Add `skills: ['.agents/skills']` to the `new Workspace({...})` in `createRunWorkspace`.
- [x] Confirm `workspace.skills` is defined and tolerant of an absent dir.

### Phase 3 — Hand-rolled tools + harness (Risk: Low)
- Files: `pipeline/tools/skill-tools.ts`, `pipeline/tools/skill-tools.harness.ts`
- [x] `resolveRunSkills(requestContext)` mirrors `resolveRunFilesystem` (clear throw if requestContext/workspace absent).
- [x] `skillTool`, `skillReadTool` via `createTool`, delegating to `skill-ops.ts` (search tool deferred to Task 29).
- [x] Harness exercises `createRunWorkspace` + tools against a temp clone holding a sample `SKILL.md` (+ a `references/` file).

### Phase 4 — Agent registration + instructions (Risk: Low)
- Files: `agents/develop-story/develop-agent.ts`, `agents/develop-story/qa-fix-agent.ts` (+ their instruction fragments)
- [x] Import and add the two tools (`skillTool`, `skillReadTool`) to each agent's `tools` map.
- [x] Add a concise instruction fragment: skill tools exist, when to consult them, repo `.agents/skills/` is the source.

### Phase 5 — Docs (Risk: Low)
- Files: `docs/development/dogfood-test-repo.md`
- [x] Add an opt-in `.agents/skills/` convention section (the doc currently has no skills-dir note to replace).

---

## Files Summary

### New Files
1. ✅ `src/mastra/pipeline/tools/skill-ops.ts` — type-strip-safe skill helpers
2. ✅ `src/mastra/pipeline/tools/skill-ops.spec.ts` — unit tests
3. ✅ `src/mastra/pipeline/tools/skill-tools.ts` — the two `createTool` wrappers (`skillTool`, `skillReadTool`; search tool → Task 29)
4. ✅ `src/mastra/pipeline/tools/skill-tools.harness.ts` — runtime harness

### Modified Files
5. ✅ `src/mastra/pipeline/workspace/workspace.ts` — add `skills: ['.agents/skills']`
6. ✅ `src/mastra/agents/develop-story/develop-agent.ts` — register tools + instruction fragment
7. ✅ `src/mastra/agents/develop-story/qa-fix-agent.ts` — register tools + instruction fragment
8. ✅ `docs/development/dogfood-test-repo.md` — `.agents/skills/` convention

---

## Testing Strategy

### Unit Tests (`skill-ops.spec.ts`)
- Single-provider list/get/read; missing skill returns null/empty; empty provider returns `[]`.
- Run via `npm test` (Biome/Node test runner). Logic must load under `node --experimental-strip-types` — hence the ops/tools split.

### Runtime Harness (`skill-tools.harness.ts`)
- `npm run harness` (runs via `node --import tsx --test`). Build a temp dir with `.agents/skills/demo/SKILL.md`, point `createRunWorkspace` at it, assert `skillTool` lists/loads it and `skillReadTool` reads a `references/` file. Assert empty-dir ⇒ empty list, no throw.

### Full Suite Regression
- `npm run typecheck && npm run lint && npm test` — no regressions in existing file-edit/agent tests.

---

## Success Criteria

### Functional
- [x] A `SKILL.md` under a clone's `.agents/skills/` is discoverable via `skillTool.list` and loadable via `skillTool.get`.
- [x] `skillReadTool` reads a skill's `references/` or `scripts/` file (text).
- [x] A clone with no `.agents/skills/` yields empty discovery and no error.
- [x] Both agents expose the two tools (`skillTool`, `skillReadTool`).

### Performance
- [x] Skill discovery adds no measurable overhead to a run when the dir is absent (single bounded path stat).
- [x] No additional per-run network or sandbox cost beyond the existing filesystem provider.

### Code Quality
- [x] `skill-ops.ts` has no **runtime** `@mastra/core` import (a type-only `import type` is acceptable, as in `file-edit-ops.ts`); loads under `node --experimental-strip-types`; ≥1 spec per public helper.
- [x] `npm run typecheck`, `npm run lint`, `npm test` all pass.

### Migration
- [x] `dogfood-test-repo.md` documents the convention; no behavioral change for repos without skills.

---

## Risk Assessment

### LOW RISK
1. **Auto-injection misunderstanding** — *Risk*: assuming `skills:` alone surfaces tools. *Mitigation*: this task explicitly hand-rolls the tools; documented in the plan. *Probability*: Low *Impact*: Medium.
2. **Unbounded discovery** — *Risk*: a glob scanning `node_modules`/large trees. *Mitigation*: fixed single path `.agents/skills`, not a glob. *Probability*: Low *Impact*: Low.
3. **`mastra dev` cwd surprise** — *Risk*: relative path resolved against `src/mastra/public/`. *Mitigation*: skill path is clone-relative (resolved by the workspace fs rooted at `workingDir`), so cwd is irrelevant here. *Probability*: Low *Impact*: Low.
4. **remote-stub read routing** — *Risk*: skill reads fail under `remote-stub`. *Mitigation*: discovery uses the workspace fs abstraction, which routes through the sandbox; covered by harness under both providers. *Probability*: Low *Impact*: Low.

---

## Rollback Plan

### Immediate Rollback (< 10 minutes)
- **Triggers**: skill tools throw in a real run; discovery breaks an existing develop/qa-fix run.
- **Steps**: revert the two agent registrations (Phase 4) — agents lose the tools and run exactly as before; the `skills:` config and new files are inert without the registrations.
- **Validation**: `npm test` green; a develop-story run completes without the skill tools.

### Partial Rollback
- Keep `skill-ops.ts`/`skill-tools.ts` but remove `skills: ['.agents/skills']` from the workspace — tools resolve an undefined skills interface and return empty (guarded).

### Forward Fix
- Non-critical discovery bugs (e.g. a malformed `SKILL.md`) are fixed forward in `skill-ops.ts` with an added spec case.

---

## Progress Tracking

### Phase 1: ops + spec
- [x] `skill-ops.ts` + `skill-ops.spec.ts`
### Phase 2: workspace skill config
- [x] `skills: ['.agents/skills']`
### Phase 3: tools + harness
- [x] `skill-tools.ts` + `skill-tools.harness.ts`
### Phase 4: agent registration
- [x] developAgent + qaFixAgent tools + instructions
### Phase 5: docs
- [x] dogfood convention

### Quality Gates
- [x] typecheck / lint / test / harness pass

---

## Implementation Record

**Start Date**: 2026-06-21
**Completion Date**: 2026-06-21
**Status**: Ready for Review

### Implementation Summary

Added a hand-rolled per-run skill-discovery seam mirroring the file-edit-tools pattern: a type-strip-safe
ops module over an ordered provider list, two `createTool` wrappers resolving `workspace.skills` off
`requestContext`, the `skills: ['.agents/skills']` workspace config, registration + an instruction
fragment on both implementing agents, and an opt-in convention section in the dogfood doc.

### Implementation Approach

- **Phase 1 — `skill-ops.ts` (+ spec).** Self-contained `SkillProvider`/`SkillSummary`/`LoadedSkill`
  contract (zero `@mastra/core` reference → loads under `--experimental-strip-types`). `listSkills`
  (merge + dedupe-by-name, first provider wins), `getSkill` (first provider that has it), `readSkillFile`
  (the first provider that *owns* the skill reads its file). 11 unit tests including the ordered-provider
  precedence that sets up Task 29.
- **Phase 2 — workspace config.** One line: `skills: ['.agents/skills']` on `createRunWorkspace`,
  clone-relative so it works for `local` and (when a real remote fs lands) `remote-stub`.
- **Phase 3 — tools + harness.** `skillTool` (list/get) and `skillReadTool` (references/scripts text).
  `adaptWorkspaceSkills` maps Mastra `WorkspaceSkills` → `SkillProvider`: `Skill.instructions → content`,
  and `readFile` dispatches by `references/`/`scripts/` prefix to `getReference()`/`getScript()`.
  `resolveRunSkills` mirrors `resolveRunFilesystem` (throws on missing requestContext/workspace; returns
  an empty provider list when no skills interface — safe-by-default). Harness drives the real
  resolve+adapter+ops seam over a real Mastra `Workspace` (IV1–IV5 local; IV6 remote-stub degradation).
- **Phase 4 — agent registration.** `skillTool`/`skillReadTool` added to `developAgent` and `qaFixAgent`;
  a shared `workspaceSkillInstructionFragment` appended at the agent construction site (NOT woven into
  `instruction-templates.ts`, which is byte-equivalence-locked against `instruction-baselines.ts`).
- **Phase 5 — docs.** Opt-in `.agents/skills/` section added to `dogfood-test-repo.md`.

### Key Decisions / Findings

1. **`getReference`/`getScript` path contract** — verified against `@mastra/core` 1.43 that these expect
   the path INCLUDING its `references/`/`scripts/` prefix (the `.d.ts` comment "relative to references/
   directory" describes the `Skill.references` *listing*, not the accessor argument). The prefix-stripped
   form returns `null`. The adapter passes the prefix-qualified path through verbatim.
2. **`remote-stub` discovery degrades gracefully** — the offline `StubRemoteFilesystem` deliberately does
   not implement `readdir` (it proves routing, not isolation — the same deferral as `StubRemoteSandbox`).
   `WorkspaceSkills` catches the scan failure and returns an empty list, so the tool boundary degrades to
   "no skills" WITHOUT throwing. A real remote fs provider implements `readdir`, at which point remote
   discovery matches local with no skill-tools change. The harness asserts this (IV6).
3. **Instruction fragment placement** — appended at construction (`buildDevelopInstructions(...) +
   fragment`) to keep the shared builders byte-identical to their baselines.

### Testing Results

- `npm run typecheck` — clean.
- `npm run lint` — 0 errors (44 pre-existing repo-wide warnings unchanged; the 7 task files lint clean).
- `npm test` — **982/982 pass** (includes the instruction byte-equivalence specs, unaffected).
- `skill-ops.spec.ts` — 11/11.
- `skill-tools.harness.ts` — 4/4 (local IV1–IV5 + remote-stub IV6).

### File List

- New: `src/mastra/pipeline/tools/skill-ops.ts`, `skill-ops.spec.ts`, `skill-tools.ts`, `skill-tools.harness.ts`
- Modified: `src/mastra/pipeline/workspace/workspace.ts`, `src/mastra/agents/develop-story/develop-agent.ts`,
  `src/mastra/agents/develop-story/qa-fix-agent.ts`, `docs/development/dogfood-test-repo.md`

### Change Log

| Date | Change |
|------|--------|
| 2026-06-21 | Implemented Phases 1–5; all quality gates green; status → Ready for Review. |

---

## Definition of Done - PASSED ✅

**Status:** ACCEPTED

**QA Gate**: PASS (100/100) — `task.28.gate.1.workspace-skill-discovery.yml`

All Definition of Done criteria have been verified:

- ✅ **Success Criteria:** 9/9 met (Functional, Performance, Code Quality, Migration); 5/5 phases complete
- ✅ **Tests:** Full suite green — 982 unit + 11 ops (`skill-ops.spec.ts`) + 4 harness (`skill-tools.harness.ts`)
- ✅ **PR:** #234 → develop
- ✅ **Documentation:** `.agents/skills/` convention added to `dogfood-test-repo.md`
- ✅ **Security:** PASS — bounded discovery path, NFR9 routing, no secrets
- ✅ **Compliance:** N/A — internal dev-pipeline tooling (no CHANGELOG/OpenAPI required)
- ✅ **NFRs:** Security / Performance / Reliability / Maintainability all PASS

**Detailed Verification Log:** See [task.28.dod.1.workspace-skill-discovery.md](./task.28.dod.1.workspace-skill-discovery.md).

**Task marked as ACCEPTED on:** 2026-06-21

---

## QA Testing Results

**QA Status**: PASS
**QA Engineer**: QA Engineer
**Testing Date**: 2026-06-21
**Quality Score**: 100/100
**Gate Decision**: PASS

### QA Report
- **Full Report**: [task.28.qa.1.workspace-skill-discovery.md](./task.28.qa.1.workspace-skill-discovery.md)
- **Gate File**: [task.28.gate.1.workspace-skill-discovery.yml](./task.28.gate.1.workspace-skill-discovery.yml)

### Test Coverage Summary
- **Tests Executed**: 982 unit (full suite) + 11 ops + 4 harness
- **Phases Verified**: 5/5
- **Critical Issues**: 0
- **NFR Status**: Security: PASS, Performance: PASS, Reliability: PASS, Maintainability: PASS

### Key Findings
No critical issues identified. Two contract findings (getReference path argument; remote-stub readdir
graceful degradation) resolved/documented during development; neither gate-affecting. Purely additive —
no breaking changes.

---

## References
- Plan: [task.28.plan.workspace-skill-discovery.md](task.28.plan.workspace-skill-discovery.md)
- Follow-on: `task.29.workspace-skill-baseline` (syntact baseline layer)
- Mirrors: `src/mastra/pipeline/tools/file-edit-tools.ts` + `file-edit-ops.ts`
- Mastra docs: workspace skills (`@mastra/core` `dist/workspace/skills/`)
- `docs/architecture/concepts/agent-loops.md`

## QA Artifacts (to be created by QA)
- QA report: `task.28.qa.1.workspace-skill-discovery.md`
- Bug reports (if any): `task.28.bug.[N].[name].md`
- Quality gate: `task.28.gate.1.workspace-skill-discovery.yml`
