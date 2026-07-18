---
epic_number: 1
story_number: 4
title: "Composition root & example agent/tool"
status: "accepted"
priority: "High"
estimated_effort: 4
created: 2026-06-01
updated: 2026-06-01
completed_date: 2026-06-01
pr_number: 9
prd_source: "prd.mastra-project-setup.md"
story_type: "feature"
risk_level: "medium"
github_issue: 8
---

# Story 1.4: Composition root & example agent/tool

**GitHub Issue**: [#8](https://github.com/Gamaroff/syntact/issues/8)

## Status

✅ Accepted

**Review**: ✅ Critical/Important review recommendations from `story.1.4.review.1.composition-root-example-agent.md` implemented 2026-06-01.

## Story

**As a** maintainer,
**I want** the `src/mastra/` root with a working example agent,
**so that** the install is end-to-end verifiable.

## Acceptance Criteria

1. **AC1:** `src/mastra/{index.ts,agents/weather-agent.ts,tools/weather-tool.ts}` exist per the manual-install shapes; the weather tool uses zod input/output schemas. (FR5/FR6)
2. **AC2:** the agent's `model` is a provider-agnostic `"provider/model-name"` string validated via the model router (`provider-registry.mjs`). (FR7)
3. **AC3:** `index.ts` exports `mastra` with the example agent registered, additively. (FR5/FR10)
4. **AC4:** `tsc --noEmit` is clean and imports are extension-less ESM. (NFR1/NFR2/CR2)

**Integration Verification:**

- **IV1:** file naming/layout conforms to `source-tree.md` (kebab-case, named exports). (CR2)

## Tasks / Subtasks

> Detailed implementation guide: [story.1.4.plan.composition-root-example-agent.md](story.1.4.plan.composition-root-example-agent.md)

- [x] **Task 1: Create the weather tool** (AC: 1, 4)
  - [x] Create `src/mastra/tools/weather-tool.ts` exporting `export const weatherTool = createTool({...})` [Source: coding-standards.md#tools] [Source: prd.mastra-project-setup.md#FR6]
  - [x] Declare both `inputSchema` and `outputSchema` with zod; use `.describe(...)` on LLM/Studio-facing fields [Source: coding-standards.md#schemas-zod]
  - [x] Import from the `@mastra/core/tools` subpath; use `id: 'get-weather'` (kebab-case id) [Source: coding-standards.md#modules-imports] [Source: coding-standards.md#naming]
  - [x] The `execute` MAY return a stubbed result (purpose is to prove the runtime, not fetch real weather) [Source: prd.mastra-project-setup.md#FR6]
- [x] **Task 2: Create the weather agent with a provider-agnostic model** (AC: 1, 2, 4)
  - [x] Create `src/mastra/agents/weather-agent.ts` exporting `export const weatherAgent = new Agent({...})` [Source: coding-standards.md#agents] [Source: prd.mastra-project-setup.md#FR6]
  - [x] Set `id: 'weather-agent'` (kebab-case), `name: 'Weather Agent'` (Title Case), clear `instructions` [Source: coding-standards.md#naming]
  - [x] Set `model` to a `"provider/model-name"` string and **validate it against the model router** (`provider-registry.mjs`) at implementation time — do not guess [Source: prd.mastra-project-setup.md#FR7]
  - [x] Wire the tool in by import: `tools: { weatherTool }` (tools are NOT registered on the instance) [Source: source-tree.md#registration] [Source: coding-standards.md#agents]
  - [x] Import from the `@mastra/core/agent` subpath [Source: coding-standards.md#modules-imports]
- [x] **Task 3: Create the composition root `index.ts`** (AC: 3, 4)
  - [x] Create `src/mastra/index.ts` exporting `export const mastra = new Mastra({ agents: { weatherAgent } })` [Source: prd.mastra-project-setup.md#integration-approach] [Source: source-tree.md#registration]
  - [x] Import `Mastra` from the `@mastra/core/mastra` subpath; import `weatherAgent` relatively, extension-less [Source: coding-standards.md#modules-imports]
  - [x] Structure registration additively so later epics can add `{ storage, logger, observability, scorers, editor }` without mutating the agents entry [Source: source-tree.md#registration] [Source: prd.mastra-project-setup.md#FR5]
- [x] **Task 4: Verify type-check and conventions** (AC: 4; IV1)
  - [x] Run `npx tsc --noEmit` — expect zero errors [Source: prd.mastra-project-setup.md#NFR1]
  - [x] Confirm all relative imports are extension-less and ESM-only (no `require`/`module.exports`, no default exports) [Source: coding-standards.md#modules-imports] [Source: coding-standards.md#patterns-to-avoid]
  - [x] Confirm file naming is kebab-case `*-agent.ts`/`*-tool.ts` and exported symbols are camelCase [Source: coding-standards.md#naming]

## Dev Notes

### Previous Story Insights

- Depends on **Story 1.2** (the strict `tsconfig.json` — for `tsc --noEmit` to mean anything) **and Story 1.3** (the `.env.example`/`.gitignore` scaffolding — the agent's model needs a provider key, and the public-DB ignores must be in place before Story 1.6 boots Studio). [Source: epic.1.mastra-runtime-foundation.md#story-flow]
- Story 1.1 installed `@mastra/core` at `@latest`. **Verify the installed `@mastra/core` API shape against the package's embedded docs (`node_modules/@mastra/core/dist/docs/`) before writing code — do not rely on memory or skill text for the API.** [Source: prd.mastra-project-setup.md#integration-approach] [Source: coding-standards.md#patterns-to-avoid]

### Data Models

- **Tool schemas (zod `^4`):** every tool declares `inputSchema` + `outputSchema`. The weather tool's input is a location (e.g. `z.object({ location: z.string().describe('City name') })`); output is a stubbed weather shape (the `execute` may return canned data). [Source: coding-standards.md#schemas-zod] [Source: coding-standards.md#tools] [Source: prd.mastra-project-setup.md#FR6]

### API Specifications

- **No HTTP API.** The runtime surface is Mastra Studio + the `mastra api` CLI; registered agents are discoverable there (verified in Story 1.6). [Source: prd.mastra-project-setup.md#FR10]
- **Model router:** `model` is a `"provider/model-name"` string resolved by the model router; validate the chosen string against `provider-registry.mjs` (from the `mastra` skill) at implementation time. [Source: prd.mastra-project-setup.md#FR7]

### Component Specifications

- **Tool** (`createTool`): thin `execute`, network/IO helper as a separate function below the export, `throw new Error(...)` on unrecoverable conditions, local `interface` for any typed external response. [Source: coding-standards.md#tools]
- **Agent** (`new Agent`): `id`/`name`/`instructions`/`model`/`tools`; tools wired by import, not on the instance. Memory/scorers are added in Epic 4 — **not** in this story. [Source: coding-standards.md#agents]

### File Locations

- `src/mastra/tools/weather-tool.ts` — the tool. [Source: source-tree.md#where-things-go]
- `src/mastra/agents/weather-agent.ts` — the agent. [Source: source-tree.md#where-things-go]
- `src/mastra/index.ts` — the single composition root / `Mastra` instance. [Source: source-tree.md#registration]
- Subpath imports: `@mastra/core/agent`, `@mastra/core/tools`, `@mastra/core/mastra`. [Source: coding-standards.md#modules-imports]

### Testing Requirements

- No test runner (Out of Scope) — verification is `tsc --noEmit` (this story) and the Studio smoke test (Story 1.6). [Source: prd.mastra-project-setup.md#verification-seam]

### Manual Testing Steps

**Prerequisites:**

- Stories 1.1–1.3 complete (deps installed, `tsconfig.json` present, `.env.example`/`.gitignore` in place).
- A `.env` populated with at least one provider key matching the chosen model string (needed for the live invoke, fully exercised in Story 1.6).

**Navigation Path:**

- Code + CLI story. The in-app (Studio) verification is owned by Story 1.6; this story's gate is the type-check and convention review in a terminal.

**Verification Steps:**

- **AC1:** Confirm the three files exist at the paths above; open `weather-tool.ts` and confirm `inputSchema` + `outputSchema` are zod.
- **AC2:** Open `weather-agent.ts` → `model` is a `"provider/model-name"` string; confirm it was validated against the model router (note the validated string in the Dev Agent Record).
- **AC3:** Open `index.ts` → `export const mastra = new Mastra({ agents: { weatherAgent } })`; the agents object is the only registration so far and is structured for additive extension.
- **AC4 / IV1:** Run `npx tsc --noEmit` → zero errors; grep imports for file extensions/`require`/default exports → none; confirm kebab-case filenames + camelCase exports.

**Edge Cases / Key Risks:**

- **API drift:** the installed `@mastra/core@latest` may differ from the docs' `1.36.0` (constructor signature, `createTool`/`Agent` shape, subpath names). Verify against embedded package docs before coding. [Source: prd.mastra-project-setup.md#version-divergence-risk]
- **Invalid model string:** a guessed `"provider/model-name"` may not exist — validate via `provider-registry.mjs`. [Source: prd.mastra-project-setup.md#provider-availability-risk]
- Adding memory/scorers here would be **out of scope** (those are Epic 4) — keep the agent minimal.

### Rollback Plan

- **What to revert:** the entire `src/mastra/` tree created by this story.
- **Revert steps:** `rm -rf src/mastra` (or revert the commit). [Source: epic.1.mastra-runtime-foundation.md#story-1.4]
- **Impact of rollback:** no example agent / composition root; the runtime cannot be smoke-tested (Story 1.6 blocked).
- **Rollback complexity:** Simple (delete the new directory; nothing else references it yet).

### Technical Constraints

- **ESM-only, extension-less relative imports, subpath framework imports, named exports.** [Source: coding-standards.md#modules-imports] [Source: prd.mastra-project-setup.md#NFR2]
- **zod `^4` on every tool input/output.** [Source: coding-standards.md#schemas-zod]
- **Additive registration** in `index.ts`; tools imported into the agent, not registered on the instance. [Source: source-tree.md#registration]
- **Type-clean** (`tsc --noEmit`, NFR1); **kebab-case file naming / camelCase exports** (CR2). [Source: prd.mastra-project-setup.md#NFR1] [Source: coding-standards.md#naming]
- **Verify the API against the installed package**, not memory. [Source: coding-standards.md#patterns-to-avoid]

### Project Structure Notes

- Layout matches `source-tree.md` exactly (`src/mastra/{index.ts,agents/,tools/}`); no deviation. `coding-standards.md#agents` shows a `model: 'google/gemini-3.5-flash'` example — treat the concrete provider/model as a **choice made at impl time** (provider-agnostic per FR7), not a mandate; validate whatever string is chosen. [Source: source-tree.md#top-level-layout] [Source: coding-standards.md#agents] [Source: prd.mastra-project-setup.md#FR7]

## Change Log

| Date       | Version | Description                            | Author   |
| ---------- | ------- | -------------------------------------- | -------- |
| 2026-06-01 | 1.0     | Initial draft created by Scrum Master  | SM Agent |
| 2026-06-01 | 1.1     | Review pass — reconciled status (frontmatter→`planned`, body→📋 Planned); linked GitHub issue #8 | Review-Story |
| 2026-06-01 | 1.2     | Review passed (9/10, 0 critical) — status → Ready for Development | Review-Story |
| 2026-06-01 | 1.3     | Implemented composition root + weather agent/tool; `tsc --noEmit` clean; status → Ready for Review | Dev Agent |

## Dev Agent Record

### Agent Model Used

Opus 4.8 (claude-opus-4-8) — via `/develop-story` pipeline.

### Debug Log References

- `npx tsc --noEmit` → exit 0 (zero errors). AC4 gate.
- `grep -rn "from '\..*\.ts'" src/` → no matches (no extension-ful relative imports). IV1.
- `grep -rnE "require\(|module\.exports|export default" src/` → no matches (ESM-only, named exports). IV1.

### Completion Notes List

- **API-drift resolved (the story's key risk):** verified `createTool`'s `execute` signature against the installed `@mastra/core@1.37.1` type definitions (`node_modules/@mastra/core/dist/tools/types.d.ts:427`): `execute?: (inputData: TSchemaIn, context: TContext) => Promise<...>`. The first parameter is the validated **input data** (doc example at line 387: `execute: async ({ userId }, { observe }) => {...}`), so the tool destructures `{ location }` from the first arg — **not** `{ context }` as the plan's draft snippet showed (that form targeted an older API shape). This matches `coding-standards.md#tools`.
- **Model string validated (AC2):** chose `openai/gpt-4o-mini` and confirmed it exists in the model router via `node .agents/skills/mastra/scripts/provider-registry.mjs --provider openai` (registry: `node_modules/@mastra/core/dist/provider-registry.json`).
- **Subpaths confirmed:** `@mastra/core/{tools,agent,mastra}` all resolve in the package `exports` field.
- **Additive registration (AC3):** `index.ts` registers only `agents: { weatherAgent }`; structured so later epics add `storage`/`logger`/`observability`/`scorers`/`editor` without mutating the `agents` entry.
- **Scope:** no `memory`/`scorers` on the agent (those are Epic 4); `execute` returns a stubbed result (live invoke is owned by Story 1.6).
- No test runner exists (out of scope per the story); verification gate is `tsc --noEmit` + convention greps.

### File List

**Created:**

- `src/mastra/tools/weather-tool.ts` — `weatherTool` (`createTool`, zod input/output schemas, stubbed `execute`).
- `src/mastra/agents/weather-agent.ts` — `weatherAgent` (`new Agent`, model `openai/gpt-4o-mini`, `tools: { weatherTool }`).
- `src/mastra/index.ts` — composition root `export const mastra = new Mastra({ agents: { weatherAgent } })`.

## QA Handoff

**Completed**: [Date]
**Developer**: [Name]
**Branch**: [branch-name]
**PR**: [PR link]

### Summary of Changes

[Developer: describe what was built and any implementation decisions that affect testing]

### Testing Instructions for QA

[Developer: step-by-step instructions to verify the acceptance criteria manually]

### Areas Requiring Special Attention

[Developer: edge cases, integration points, or regressions most likely to surface]

### Known Limitations

[Developer: constraints, workarounds, or descoped items the QA tester should know]

### QA Prerequisites Checklist

- [ ] All acceptance criteria implemented
- [ ] Unit tests written and passing
- [ ] Integration tests passing (if applicable)
- [ ] Code review completed and approved
- [ ] PR merged to develop branch
- [ ] No console.log statements or debugging code left in
- [ ] CI/CD pipeline passing

## QA Report

## QA Testing Results

**QA Status**: ✅ PASS
**QA Engineer**: QA Engineer (automated, develop-story pipeline)
**Testing Date**: 2026-06-01
**Quality Score**: 100/100
**Gate Decision**: PASS

### QA Report

- **Full Report**: [story.1.4.qa.1.composition-root-example-agent.md](./story.1.4.qa.1.composition-root-example-agent.md)
- **Gate File**: [story.1.4.gate.1.composition-root-example-agent.yml](./story.1.4.gate.1.composition-root-example-agent.yml)

### Test Coverage Summary

- **Acceptance Criteria Tested**: 5/5 (AC1–AC4 + IV1)
- **Tests Executed**: static analysis (`tsc --noEmit` + convention greps); no test runner (out of scope)
- **Critical Issues**: 0
- **NFR Status**: Security: PASS, Performance: PASS, Reliability: PASS, Maintainability: PASS

### Key Findings

No issues identified across any severity. API-drift risk on `createTool.execute` was correctly resolved against the installed `@mastra/core@1.37.1` type definitions.

## Definition of Done - PASSED ✅

**Status:** ACCEPTED

**QA Gate**: ✅ PASS (100/100) — `story.1.4.gate.1.composition-root-example-agent.yml`

All Definition of Done criteria verified:

- ✅ **Acceptance Criteria:** 5/5 met (AC1–AC4 + IV1)
- ✅ **Verification:** `npx tsc --noEmit` clean + convention greps (no test runner — out of scope per story; live invoke owned by Story 1.6)
- ✅ **PR:** #9 → `feature/epic.1.mastra-runtime-foundation`
- ✅ **Documentation:** Dev Agent Record + Change Log complete
- ✅ **Security Review:** PASS — no secrets, no auth/crypto surface
- ⚠️ **Compliance:** N/A — no PII/UI/data/external-API surface

**Story marked as ACCEPTED on:** 2026-06-01

**Detailed Verification Log:** See [story.1.4.dod.1.composition-root-example-agent.md](./story.1.4.dod.1.composition-root-example-agent.md).

## Bug Reports

### Open Bugs

[No open bugs]

### In QA Verification

[No bugs in verification]

### Closed Bugs

[No closed bugs]
