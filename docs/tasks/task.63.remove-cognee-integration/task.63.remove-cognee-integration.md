---
id: task.63
title: "Remove Cognee integration from syntact"
type: task
description: "Fully revert the shipped Cognee pipeline feature (task.47) and the repo-side glue for the Cognee Claude Code plugin, leaving historical task docs intact."
tags: [cognee, cleanup, revert]
category: infrastructure
status: accepted
priority: Medium
created: 2026-07-01
updated: 2026-07-01
completed_date: 2026-07-01
pr_number: 313
assignee: TBD
estimated_effort_hours: 16
epic: null
github_issue: 312
---

# Task 63 — Remove Cognee Integration

**Status:** Accepted

**Review**: ✅ All review recommendations from `task.63.review.1.remove-cognee-integration.md` implemented 2026-07-01

**GitHub Issue**: [#312](https://github.com/Gamaroff/syntact/issues/312)

> Detailed implementation guide: [task.63.plan.remove-cognee-integration.md](task.63.plan.remove-cognee-integration.md)

> **Critical framing — two unrelated integrations share the "Cognee" name.** (1) The **Cognee Claude Code plugin** is a globally-installed (`~/.claude`-scoped) memory system for human Claude Code sessions — hooks that auto-inject/search/sync a knowledge graph. This repo only carries a *thin glue layer* for it (env vars, an ingest script, docs). (2) **Task 47** shipped a separate, Mastra-native `cogneeQueryTool` wired into the develop-story/develop-task pipeline agents — an opt-in, off-by-default per-run docs-recall capability that has nothing to do with the plugin. This task reverts **both** the pipeline feature (in full) and the repo-side plugin glue (leaving the plugin's own global uninstall as an out-of-band manual step — see Scope).

## 1. Overview

Remove the Cognee memory integration from syntact: fully revert task 47's shipped pipeline feature (`cogneeQueryTool`, the ingest step, and its agent/instruction wiring) and strip the repo-side glue that supports the globally-installed Cognee Claude Code plugin (env vars, ingest script, `package.json` script, `setup-dev.sh` section, onboarding docs).

**Scope**: All git-tracked code and docs in this repo that reference Cognee, except the historical `docs/tasks/task.47.cognee-knowledge-graph-memory/` record and incidental Cognee mentions in `task.48`/`task.49` docs, which are preserved as delivered-work history per this repo's convention of not rewriting past task records.

## 2. Motivation

### Current Problems

1. **Unwanted feature surface**: the pipeline ships an opt-in knowledge-recall tool (`cogneeQueryTool`) and its per-run ingest step that the project no longer wants to maintain or offer.
2. **Onboarding friction**: `scripts/setup-dev.sh` and `docs/development/getting-started.md` both spend a step guiding new developers to install a global Cognee plugin that is being discontinued.
3. **Instruction-prose upkeep cost**: the `cogneeRecall` fragment is duplicated into 3 agent-instruction builders and mirrored in a byte-equivalence baseline file (`instruction-baselines.ts`), adding an ongoing maintenance surface for a feature no longer in use.
4. **Dead repo-side glue**: `.claude/settings.json` env vars, `scripts/cognee-ingest-docs.sh`, and the `cognee:ingest` `package.json` script exist only to support a plugin the project is uninstalling.

### Benefits of Removal

1. **Smaller pipeline surface** — one fewer optional tool, one fewer Phase -1 step, 6 fewer agent tool registrations to reason about.
2. **Simpler onboarding** — `setup-dev.sh` and `getting-started.md` drop a whole guided step; new developers no longer need to evaluate whether to install a plugin the project itself doesn't use.
3. **Less instruction-prose upkeep** — removes the `cogneeRecall` fragment and its 3 baseline copies, shrinking the byte-equivalence surface `instruction-templates.spec.ts` guards.
4. **No functional regression** — the pipeline feature was OFF by default in every target repo; removing it changes no default runtime behavior.

## 3. Technical Background

### Current Architecture

- **Pipeline feature (task.47)**: `cogneeIngestStep` runs in Phase -1 of `create-develop-pipeline.ts` (gated on a `cognee:` block in the target repo's `skills-config.yaml`; a no-op when absent). It publishes `cogneeEnabled`/`cogneeDataDir` on `requestContext`. `cogneeQueryTool` (`src/mastra/pipeline/tools/cognee-query-tool.ts`) reads `cogneeEnabled` and returns `{enabled:false, results:[]}` when off. It's registered on 6 agents: `developAgent`, `qaStoryAgent`, `qaFixAgent` (develop-story) and their develop-task twins. The `cogneeRecall` fragment (`instruction-templates.ts`) is interpolated into the develop/qa/qaFix instruction builders, mirrored verbatim in `instruction-baselines.ts` for the byte-equivalence spec.
- **Plugin glue (repo-side only)**: `.claude/settings.json` sets `COGNEE_PLUGIN_DATASET`/`COGNEE_SESSION_STRATEGY` for the plugin when it runs in this repo. `scripts/cognee-ingest-docs.sh` + the `cognee:ingest` `package.json` script feed the plugin's own docs ingest. `scripts/setup-dev.sh` step 4 checks whether the plugin's local server (`:8011`) is reachable and prints setup guidance if not. `docs/development/cognee-memory.md` and a section of `docs/development/getting-started.md` document the plugin setup.
- **Historical record**: `docs/tasks/task.47.cognee-knowledge-graph-memory/` (task doc, plan, QA/gate/review artifacts) documents how the pipeline feature was built; `docs/tasks/task-registry.md` row 47 tracks it as `✅ Completed`.

### Target Architecture

- No `cognee-*` files remain under `src/mastra/`; `create-develop-pipeline.ts`'s step chain runs without a Cognee ingest step; none of the 6 agents register `cogneeQueryTool`; `instruction-templates.ts`/`instruction-baselines.ts` no longer mention Cognee.
- No repo-side plugin glue remains: no Cognee env vars in `.claude/settings.json`, no ingest script, no `package.json` script, no Cognee section in `setup-dev.sh` or `getting-started.md`, `docs/development/cognee-memory.md` deleted.
- `docs/tasks/task-registry.md` row 47 is annotated as reverted (not deleted); `docs/tasks/task.47.cognee-knowledge-graph-memory/` and incidental mentions in `task.48`/`task.49` are left untouched as historical record.

### Important Clarifications

- The actual Cognee Claude Code **plugin** (its global `~/.claude` config/hooks, `~/.cognee-plugin/`, `~/.cognee/` runtime data) lives **outside this git repo** and cannot be reverted via a PR here. Uninstalling it is a manual, one-time action against the user's global Claude Code environment (see Out of Scope) — and affects every project for that user, not just syntact.

## 4. Scope

### In Scope

✅ **Pipeline feature revert (task.47)**: delete `cognee-adapter.ts`, `cognee-factory.ts`, `cognee-ingest-core.ts`, `cognee-query-tool.ts` (+ specs), `cognee-ingest.harness.ts`, `cognee-ingest-step.ts`, `cognee-config.ts` (+ spec); remove the pipeline-wiring line + import in `create-develop-pipeline.ts`; remove the tool import/registration from all 6 agents.
✅ **Instruction prose**: remove the `cogneeRecall` fragment and its 3 interpolation sites from `instruction-templates.ts`; remove the matching 3 baseline blocks from `instruction-baselines.ts` (keeping `instruction-templates.spec.ts` passing unmodified).
✅ **Repo-side plugin glue**: `.claude/settings.json` env vars, `scripts/cognee-ingest-docs.sh`, the `cognee:ingest` `package.json` script, the Cognee section of `scripts/setup-dev.sh`, `docs/development/cognee-memory.md`, the Cognee section of `docs/development/getting-started.md`.
✅ **Registry annotation**: mark `docs/tasks/task-registry.md` row 47 as reverted by task.63 (append to its description; row stays).

### Out of Scope

❌ **Uninstalling the global Cognee Claude Code plugin itself** (`/plugin uninstall cognee-memory@cognee`, cleanup of `~/.claude/settings.json`'s `enabledPlugins`/`extraKnownMarketplaces`/env keys, deletion of `~/.cognee-plugin/` and `~/.cognee/`) — this is outside git, is a manual one-time action against the user's global environment, and affects every Claude Code project for that user, not just syntact. Documented here as a prerequisite the user performs separately; not part of this task's PR.
❌ **Rewriting historical task documentation** — `docs/tasks/task.47.cognee-knowledge-graph-memory/` and incidental Cognee mentions in `task.48`/`task.49` docs stay untouched; they are records of delivered work, not live code.
❌ **`.env.example` changes** — no Cognee entries exist there.

## 5. Breaking Changes

None — API stable for every consumer. This is a pure revert of an opt-in, off-by-default feature (task.47) plus removal of dev-tooling glue for a plugin nobody in the pipeline runtime depends on. The one deliberate, reviewed text change is to the agent instruction templates (`buildDevelopInstructions`/`buildQaInstructions`/`buildQaFixInstructions`) and their byte-equivalence baselines — mirroring how task.47 itself introduced that change (removal in the same commit as the trimmed baseline, so `instruction-templates.spec.ts` passes unmodified).

## 6. Implementation Plan

> Detailed implementation guide: [task.63.plan.remove-cognee-integration.md](task.63.plan.remove-cognee-integration.md)

### Phase 1 — Delete task.47's tool/step/config files · Risk: Low

- [x] Delete `src/mastra/pipeline/tools/cognee-adapter.ts` + `.spec.ts`
- [x] Delete `src/mastra/pipeline/tools/cognee-factory.ts`
- [x] Delete `src/mastra/pipeline/tools/cognee-ingest-core.ts` + `.spec.ts`
- [x] Delete `src/mastra/pipeline/tools/cognee-query-tool.ts`
- [x] Delete `src/mastra/pipeline/workspace/cognee-ingest.harness.ts`
- [x] Delete `src/mastra/pipeline/workspace/steps/cognee-ingest-step.ts`
- [x] Delete `src/mastra/tools/develop-story/cognee-config.ts` + `.spec.ts`

### Phase 2 — Unwire from the pipeline and agents · Risk: Medium

- [x] `create-develop-pipeline.ts` — remove the `cogneeIngestStep` import and its `.then(asLinkedStep(cogneeIngestStep))` line; confirm `asLinkedStep` stays (used by every other step)
- [x] Remove the `cogneeQueryTool` import + registration (+ preceding comment) from `develop-task-agent.ts`, `qa-fix-task-agent.ts`, `qa-task-agent.ts`, `develop-agent.ts`, `qa-story-agent.ts`, `qa-fix-agent.ts`
- [x] `instruction-templates.ts` — remove the `cogneeRecall` fragment function and its 3 interpolation sites
- [x] `instruction-baselines.ts` — remove the matching 3 "KNOWLEDGE RECALL (optional — cogneeQueryTool)" blocks
- [x] Run `instruction-templates.spec.ts` to confirm byte-equivalence still holds

### Phase 3 — Strip repo-side plugin glue · Risk: Low

- [x] `.claude/settings.json` — remove `COGNEE_PLUGIN_DATASET`/`COGNEE_SESSION_STRATEGY`
- [x] Delete `scripts/cognee-ingest-docs.sh`
- [x] `package.json` — remove the `cognee:ingest` script
- [x] `scripts/setup-dev.sh` — remove step 4 (Cognee health check + guidance) and every other Cognee mention; renumber remaining steps
- [x] Delete `docs/development/cognee-memory.md`
- [x] `docs/development/getting-started.md` — remove the Cognee section + intro mention; renumber remaining sections

### Phase 4 — Registry + verification · Risk: Low

- [x] `docs/tasks/task-registry.md` — annotate row 47 as reverted by task.63
- [x] Run `npm run typecheck` (primary orphaned-import guard), `npm run lint` (biome — CI gate), `npm test` (co-located `.spec.ts`), and `npm run harness` (`*.harness.ts` — the only suite that exercises the pipeline/agent path, since `npm test` runs under `--experimental-strip-types` and cannot load `@mastra/core`)
- [x] `grep -ri cognee` across `src/`, `scripts/`, `docs/development`, `.claude/settings.json`, `package.json` returns nothing except the preserved historical docs

## 7. Files Summary

**Deleted:**
1. ❌ `src/mastra/pipeline/tools/cognee-adapter.ts`
2. ❌ `src/mastra/pipeline/tools/cognee-adapter.spec.ts`
3. ❌ `src/mastra/pipeline/tools/cognee-factory.ts`
4. ❌ `src/mastra/pipeline/tools/cognee-ingest-core.ts`
5. ❌ `src/mastra/pipeline/tools/cognee-ingest-core.spec.ts`
6. ❌ `src/mastra/pipeline/tools/cognee-query-tool.ts`
7. ❌ `src/mastra/pipeline/workspace/cognee-ingest.harness.ts`
8. ❌ `src/mastra/pipeline/workspace/steps/cognee-ingest-step.ts`
9. ❌ `src/mastra/tools/develop-story/cognee-config.ts`
10. ❌ `src/mastra/tools/develop-story/cognee-config.spec.ts`
11. ❌ `scripts/cognee-ingest-docs.sh`
12. ❌ `docs/development/cognee-memory.md`

**Modified:**
13. ✅ `src/mastra/pipeline/factory/create-develop-pipeline.ts` — remove ingest-step wiring
14. ✅ `src/mastra/agents/develop-task/develop-task-agent.ts` — remove tool registration
15. ✅ `src/mastra/agents/develop-task/qa-fix-task-agent.ts` — remove tool registration
16. ✅ `src/mastra/agents/develop-task/qa-task-agent.ts` — remove tool registration
17. ✅ `src/mastra/agents/develop-story/develop-agent.ts` — remove tool registration
18. ✅ `src/mastra/agents/develop-story/qa-story-agent.ts` — remove tool registration
19. ✅ `src/mastra/agents/develop-story/qa-fix-agent.ts` — remove tool registration
20. ✅ `src/mastra/pipeline/agents/instruction-templates.ts` — remove `cogneeRecall` fragment + 3 call sites
21. ✅ `src/mastra/pipeline/agents/instruction-baselines.ts` — remove matching 3 baseline blocks
22. ✅ `.claude/settings.json` — remove 2 Cognee env entries
23. ✅ `package.json` — remove `cognee:ingest` script
24. ✅ `scripts/setup-dev.sh` — remove Cognee step + mentions; renumber
25. ✅ `docs/development/getting-started.md` — remove Cognee section + mention; renumber
26. ✅ `docs/tasks/task-registry.md` — annotate row 47 as reverted

**Untouched (historical, preserved deliberately):**
- `docs/tasks/task.47.cognee-knowledge-graph-memory/` (full directory)
- Incidental Cognee mentions in `docs/tasks/task.48.*` and `docs/tasks/task.49.*` docs
- `.env.example` (no Cognee entries)

## 8. Testing Strategy

**Unit/Spec Tests:**
- Scope: `instruction-templates.spec.ts` must pass unmodified against the trimmed `instruction-baselines.ts` (byte-equivalence).
- Actions: run the repo's test command; confirm no test references a deleted `cognee-*` module.
- Target: no regressions, no orphaned imports.

**Integration Tests:**
- Scope: `create-develop-pipeline.ts` step chain builds and runs end-to-end without the ingest step (existing pipeline harnesses/tests exercise this path already; no new integration test is needed since this is a pure subtraction of an already-optional step).
- Actions: run `npm run harness` — the `*.harness.ts` suite (not `npm test`) is what actually exercises the pipeline/agent path, because `npm test` runs under `--experimental-strip-types` which cannot load `@mastra/core`.

**Type/Build Check:**
- `npm run typecheck` passes with zero references to removed modules (no orphaned imports across the 6 agent files or the pipeline factory).

**Lint Check:**
- `npm run lint` (biome) passes — part of the CI `typecheck + lint + test` trio; confirms no unused imports or stray comment fragments left by the removals.

**Consumer/Regression Sweep:**
- `grep -ri cognee` across `src/`, `scripts/`, `docs/development`, `.claude/settings.json`, `package.json` returns nothing except the intentionally-preserved historical docs.

## 9. Success Criteria

**FUNCTIONAL:**
- [x] All `cognee-*.ts` tool/step/config files deleted, including co-located specs
- [x] `create-develop-pipeline.ts` no longer imports or wires `cogneeIngestStep`
- [x] None of the 6 agents (`develop-task-agent`, `qa-fix-task-agent`, `qa-task-agent`, `develop-agent`, `qa-story-agent`, `qa-fix-agent`) register `cogneeQueryTool`
- [x] `instruction-templates.ts` no longer defines or interpolates `cogneeRecall`

**PERFORMANCE:**
- [x] No performance claims made or measured — this is a pure code/doc removal with no runtime behavior change for any target repo (feature was off by default everywhere)

**CODE QUALITY:**
- [x] `npm run typecheck` passes
- [x] `npm run lint` (biome) passes
- [x] `npm test` passes, including `instruction-templates.spec.ts` byte-equivalence assertions
- [x] `npm run harness` passes (pipeline/agent path builds and runs without the ingest step)
- [x] No orphaned imports or unused exports left behind

**MIGRATION:**
- [x] `docs/tasks/task-registry.md` row 47 annotated as reverted by task.63
- [x] `docs/development/getting-started.md` and `scripts/setup-dev.sh` no longer reference Cognee, with remaining steps renumbered correctly
- [x] Historical `task.47`/`task.48`/`task.49` docs remain untouched and readable as a record of what was built and later reverted

## 10. Risk Assessment

**MEDIUM RISK:**
1. **Byte-equivalence spec breakage**
   - Risk: removing the `cogneeRecall` fragment from `instruction-templates.ts` without removing the matching text from `instruction-baselines.ts` breaks `instruction-templates.spec.ts`.
   - Probability: Medium (easy to forget one of the 3 baseline copies).
   - Impact: Medium (CI-visible test failure, not a runtime issue).
   - Mitigation: remove both sides in the same commit; run the spec locally before opening the PR.
   - Rollback: revert the single commit touching both files.

2. **setup-dev.sh / getting-started.md renumbering drift**
   - Risk: removing a numbered step without renumbering the rest leaves a confusing gap (e.g. jumps from step 3 to step 5).
   - Probability: Medium.
   - Impact: Low (cosmetic/doc-only).
   - Mitigation: review the full numbered list in both files after editing.

**LOW RISK:**
1. **Orphaned imports**
   - Risk: a deleted `cognee-*` file still imported somewhere missed by the file list.
   - Probability: Low (the file list above was generated from an exhaustive repo-wide grep).
   - Impact: Low (`npm run typecheck` fails loudly, not a silent runtime issue).
   - Mitigation: `npm run typecheck` as a required Phase 4 gate.

## 11. Rollback Plan

**IMMEDIATE ROLLBACK (< 1 hour):**
- Triggers: `npm run typecheck` or the test suite fails after the PR merges; any target repo's pipeline run breaks.
- Steps: `git revert` the merge commit for `feature/task.63.remove-cognee-integration`.
- Validation: `npm run typecheck` and full test suite pass again on `develop`.

**PARTIAL ROLLBACK (1-2 hours):**
- When to use: only the instruction-template/baseline change (Phase 2) causes issues, but the rest of the removal is fine.
- Steps: revert just the `instruction-templates.ts`/`instruction-baselines.ts` commit; re-run the spec.

**FORWARD FIX:**
- When to use: a minor renumbering or grep miss is found post-merge (non-critical).
- Approach: fix forward with a small follow-up commit rather than reverting the whole task.

**ROLLBACK TRIGGERS:**
- Critical: typecheck/test failure on `develop` after merge.
- Non-critical: doc renumbering gaps, stray Cognee mention missed by the grep sweep.

## QA Testing Results

**QA Status**: PASS
**QA Engineer**: QA Engineer
**Testing Date**: 2026-07-01
**Quality Score**: 100/100
**Gate Decision**: PASS

### QA Report
- **Full Report**: [task.63.qa.1.remove-cognee-integration.md](./task.63.qa.1.remove-cognee-integration.md)
- **Gate File**: [task.63.gate.1.remove-cognee-integration.yml](./task.63.gate.1.remove-cognee-integration.yml)

### Test Coverage Summary
- **Tests Executed**: 1307 (all passing) + harness 55 pass
- **Phases Verified**: 4/4
- **Critical Issues**: 0
- **NFR Status**: Security: PASS, Performance: PASS, Reliability: PASS, Maintainability: PASS

### Key Findings
No critical issues identified. Clean pure-subtraction; byte-equivalence spec passes unmodified; adversarial diff review found no bugs.

## Definition of Done - PASSED ✅

**Status:** ACCEPTED

**QA Report**: `task.63.qa.1.remove-cognee-integration.md`
**Gate File**: `task.63.gate.1.remove-cognee-integration.yml`
**Gate Status**: ✅ PASS — Quality Score 100/100

All Definition of Done criteria verified:

✅ **Success Criteria:** 13/13 verified (FUNCTIONAL / PERFORMANCE / CODE QUALITY / MIGRATION)
✅ **Tests:** typecheck ✅ · lint ✅ · `npm test` 1307/1307 (byte-equivalence 15/15) · harness 55 pass
✅ **PR:** #313 (commit 864cbb8), targets `develop`
✅ **Documentation:** onboarding docs (getting-started.md, setup-dev.sh) Cognee-free + renumbered; registry row 47 annotated. CHANGELOG N/A (internal removal, no external behaviour change)
✅ **Security Review:** PASS — no auth/crypto surface touched; net attack-surface reduction; valid JSON
✅ **Compliance Review:** N/A — no applicable areas (internal pipeline/tooling removal)
✅ **Maintainability:** net −1665/+626 lines; one fewer optional tool, 6 fewer agent registrations

**Task marked as ACCEPTED on:** 2026-07-01

**Detailed Verification Log:** See [task.63.dod.1.remove-cognee-integration.md](./task.63.dod.1.remove-cognee-integration.md) for complete verification evidence.
