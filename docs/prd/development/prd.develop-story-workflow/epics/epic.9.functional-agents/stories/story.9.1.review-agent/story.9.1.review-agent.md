---
epic: epic.9.functional-agents
epic_number: 9
story_number: 1
title: "reviewAgent — validate-and-apply + Draft → Ready for Development promotion"
status: "accepted"
priority: "High"
completed_date: 2026-06-08
pr_number: 94
prd_source: "prd.develop-story-workflow.md (relative Story 4.1)"
story_type: "backend / Mastra agent"
risk_level: "medium"
estimated_effort_hours: 4
created: 2026-06-08
updated: 2026-06-08
dependencies:
  - "epic.6.workspace-provisioning-multi-repo-isolation (per-run clone + workingDir on requestContext, FR21/NFR9 — repoRoot() seam)"
  - "epic.7.deterministic-tool-layer (storyStatusTool + artifactVerificationTool — the read tools reviewAgent leans on)"
github_issue: 87
---

# Story 9.1: `reviewAgent` — validate-and-apply + `Draft → Ready for Development` promotion

| Field | Value |
|-------|-------|
| GitHub Issue | [#87](https://github.com/Gamaroff/syntact/issues/87) |
| Parent Epic | [#45](https://github.com/Gamaroff/syntact/issues/45) |

## Status

Accepted
**Review**: ✅ All review recommendations from `story.9.1.review.1.review-agent.md` implemented 2026-06-08

## Definition of Done — PASSED ✅ (conditional)

**Status:** ACCEPTED (conditional — 1 tracked follow-up)

**QA Gate**: ⚠️ CONCERNS (90/100) — `story.9.1.gate.1.review-agent.yml`

All Definition of Done criteria verified (implementation complete, type-safe, fully unit-tested):

- ✅ **Acceptance Criteria**: AC1 full; AC2 pass; AC3/AC4 implemented + unit-tested (IV3 e2e deferred)
- ✅ **Unit Tests**: 200/200 (`npm test`); 24 new across `review-output.spec.ts` + `story-edit.spec.ts`
- ✅ **Type check**: `tsc --noEmit` clean
- ✅ **PR**: [#94](https://github.com/Gamaroff/syntact/pull/94) → `feature/epic.9.functional-agents`
- ✅ **Integration**: IV1 (promoted) ✅, IV2 (no-promote halt) ✅, IV4 (regression) ✅
- ✅ **Security**: PASS (FR21 guards, restricted FR5 surface, no tracker/commit tools, no secrets)
- ⚠️ **Compliance**: N/A (headless backend agent)

**Conditional follow-up (non-blocking for this PR; close before epic→develop merge):** IV3 (≥1 structured
clarification) + clean structured `result.object` end-to-end could not be exercised due to model
quota/credit exhaustion (environmental, not a code defect). Re-verify with a quota-available reasoning
model; Epic 10 caller passes `jsonPromptInjection:true` + retries the structuring pass.

**Detailed Verification Log:** See [story.9.1.dod.1.review-agent.md](./story.9.1.dod.1.review-agent.md).

**Story marked as ACCEPTED on:** 2026-06-08

## Story

**As a** workflow author,
**I want** a `reviewAgent` that scores the story, applies the critical + important corrections to the
story document, and promotes it,
**so that** the develop stage runs against a corrected, promoted document without a human in the loop.

## Acceptance Criteria

1. **Given** a resolved story file in `state.workingDir` and the ported review-story instructions +
   status tools, **when** the `reviewAgent` runs in **validate-and-apply mode** (the autonomous variant
   of `review-story --validate`), **then** it produces a review artifact, **applies the critical +
   important corrections to the story document itself**, and promotes the story
   **`Draft → Ready for Development`** — writing **both** frontmatter `status: ready-for-development`
   **and** body `Status: Ready for Development` (the dual status-field sync).
2. It encodes the **autonomous sub-gate defaults** (apply all critical + important fixes = yes; update
   status = yes) and **never pauses** for the interactive QP1–QP3 interview (that interview is restored
   only by the opt-in `review-clarifications` gate, FR27 / global Epic 13).
3. It surfaces a **HALT signal** on a `NEEDS REVISION` / `REQUIRES REWORK` outcome **and** on any
   **un-promoted (still-`Draft`) outcome** (FR5 / FR19). Promotion is gated on the review's own bar — a
   readiness score **≥ 8/10 with 0 critical issues** (a GO); a NO-GO (or any outcome leaving the story
   un-promoted) HALTs.
4. It exposes a **structured-clarifications output** — an array of
   `{ question, header, options: { label, description }[] }` mirroring the source QP1–QP3 batches
   (≤ 3 batches of 1–4 questions, preserving the QP1→QP2→QP3 structure→technical→quality grouping) —
   **produced regardless** but only suspended-on when the optional `review-clarifications` gate (FR27,
   global Epic 13) is active.

**Integration Verification (IV):**

- **IV1**: a Draft fixture is **promoted** (frontmatter + body both read `Ready for Development`).
- **IV2**: a needs-revision fixture **halts** (no promotion; HALT signal set with reason).
- **IV3**: a fixture with an ambiguous AC yields **≥ 1 structured clarification**.
- **IV4**: existing workflows unaffected — the `weatherAgent` / `weather-tool` / scorers / composition
  load and run unchanged; **`tsc --noEmit` clean**; existing `.spec.ts` suite still green.

## Tasks / Subtasks

> Detailed implementation guide: [story.9.1.plan.review-agent.md](story.9.1.plan.review-agent.md)

- [x] **Task 1: Type-strip-safe review-output core** (AC: 1, 3, 4)
  - [x] Create `src/mastra/agents/develop-story/review-output.ts` — a **pure, `@mastra/core`-free**
        module (so it loads under `node --experimental-strip-types`, per the test-runner constraint).
  - [x] Define `reviewOutputSchema` (zod ^4): `verdict ∈ {GO, NO-GO (Revision), NO-GO (Rework)}`,
        `score` (1–10), `criticalCount`, `importantCount`, category sub-scores, `summary`,
        `appliedCorrections[]` ({ section, severity ∈ {critical, important}, description }),
        `promotion` ({ promote: boolean, fromStatus, toStatus }), `clarifications[]`
        (see `clarificationSchema`), `halt` ({ shouldHalt: boolean, reason }).
        [Source: architecture/concepts/coding-standards.md#schemas-zod]
  - [x] Define `clarificationSchema` — `{ question, header, options: { label, description }[] }` —
        and a batch-shape guard (≤ 3 batches of 1–4 questions). [Source: prd FR27]
  - [x] Implement `decideOutcome({ score, criticalCount, technicalAccuracy, completeness })` →
        verdict + `promote` boolean: **GO ⇔ score ≥ 8 AND criticalCount === 0**; apply the score-cap
        rule (Technical Accuracy < 6 OR Completeness < 6 → cap score at 5 → forces NO-GO).
        [Source: review-story SKILL.md §Verdict rules; prd FR5 R2-10]
  - [x] Implement `promotionEdits()` → the dual status strings: frontmatter `status: ready-for-development`
        (lowercase-kebab) and body `Status: Ready for Development` (Title Case).
        [Source: prd FR5 / FR19 dual-field-sync]
  - [x] Write `review-output.spec.ts` (node:test) covering `decideOutcome` (GO/NO-GO/score-cap),
        `promotionEdits`, and `reviewOutputSchema`/`clarificationSchema` parse accept/reject.
- [x] **Task 2: Clone-rooted story-doc edit/promote write surface** (AC: 1)
  - [x] Add the agent's FR5 sanctioned write tool(s) under `src/mastra/tools/develop-story/`, mirroring
        `story-status-tool.ts`: a thin `createTool` that **reads** the story doc and **applies**
        targeted section replacements + the dual status promotion, rooted at
        `repoRoot(requestContext)` (the single FR21 seam — never `process.cwd()`).
        [Source: src/mastra/tools/develop-story/story-status-tool.ts; repo-root.ts]
  - [x] Keep the dual-status composition + section-targeting logic in a pure, strip-types-safe helper
        with its own `.spec.ts`; keep `execute` thin. [Source: architecture/concepts/coding-standards.md#tools]
  - [x] The write surface is **restricted** to fixes + status (FR5) — it MUST NOT be a general-purpose
        editor; do **not** give the agent tracker/commit tools (ADR 0001 — those side-effects stay
        deterministic). [Source: docs/architecture/decisions/adr.0001...md]
- [x] **Task 3: Build the `reviewAgent`** (AC: 1, 2, 3, 4)
  - [x] Create `src/mastra/agents/develop-story/review-agent.ts` exporting `export const reviewAgent`
        (`new Agent` from `@mastra/core/agent`), `id: 'review-agent'`, `name: 'Review Agent'`, a
        provider-prefixed `model` string (per FR7 / `weatherAgent` precedent).
        [Source: src/mastra/agents/weather-agent.ts; architecture/concepts/coding-standards.md#agents]
  - [x] Port the **review-story validate-and-apply** instructions: validate-and-apply mode (MODE=validate
        + APPLY=true), score readiness, apply critical + important fixes, promote on GO, never run the
        QP1–QP3 interview. [Source: .claude/skills/review-story/SKILL.md §Validate Sub-Modes]
  - [x] Encode the **autonomous defaults** + the **HALT** rules (AC 2/3) directly in `instructions`.
        [Source: prd FR19]
  - [x] Wire `structuredOutput: { schema: reviewOutputSchema }` and read via `await result.object`;
        wire `tools: { storyStatusTool, artifactVerificationTool, <story-edit-tool> }`.
        **Note:** against `@mastra/core` 1.38.0, `structuredOutput` is a `.generate()`/`.stream()`
        execution option (not an `Agent` constructor field) — wired at the call site; the schema is
        re-exported from `review-agent.ts`. See Dev Agent Record.
        [Source: architecture/concepts/coding-standards.md#schemas-zod; prd Change Log v1.19]
- [x] **Task 4: Register additively** (AC: IV4)
  - [x] In `src/mastra/index.ts`, extend `agents: { weatherAgent, reviewAgent }` — **additive only**;
        do not touch the existing `weatherAgent` / scorers / storage / logger / observability / editor.
        [Source: architecture/concepts/coding-standards.md#registration; src/mastra/index.ts]
- [x] **Task 5: Throwaway harness verification (IV1–IV3)**
  - [x] From a throwaway harness (NOT a committed `.spec.ts`), run `reviewAgent` against three fixtures
        via the live `mastra dev` server (`mastra api agent run`), since source files use extensionless
        relative imports that only the Mastra bundler resolves. **IV1 (Draft → promoted)** and **IV2
        (needs-revision → fixes applied, NOT promoted)** verified by the agent's actual on-disk fixture
        mutations through `storyEditTool` + `repoRoot(workingDir)`. **IV3 (≥1 clarification) + clean
        `result.object` capture BLOCKED** by model quota/credit exhaustion (gemini-2.5-pro free-tier=0,
        anthropic/openai credit=0, gemini-2.5-flash daily quota exhausted) + transient Gemini high-demand.
        See Dev Agent Record → Deferred Work. [Source: project memory — test-runner-strip-types-constraints]
- [x] **Task 6: Regression gate (IV4)**
  - [x] `tsc --noEmit` clean; `npm test` (full `.spec.ts` suite) green — **200/200**; the
        `weatherAgent` + `reviewAgent` composition loads in the live `mastra dev` server.

## Dev Notes

### Previous Story Insights

This is the **first agent** in Epic 9 and the **second agent overall** — the existing `weatherAgent`
(`src/mastra/agents/weather-agent.ts`) is the **reference pattern**: `new Agent({ id, name,
instructions, model, tools, memory })` with a provider-prefixed model string and tools wired by import
(not registered on the instance). `reviewAgent` follows that shape and **adds** `structuredOutput`.
[Source: src/mastra/agents/weather-agent.ts]

The Epic 7 read tools this story leans on already exist and demonstrate the FR21 re-rooting seam:
`storyStatusTool` (`tools/develop-story/story-status-tool.ts`) reads a story's status, and
`artifactVerificationTool` (`tools/develop-story/artifact-verification-tool.ts`) asserts artifact
existence. Both resolve paths through `repoRoot(requestContext)` and **throw** when `requestContext` is
missing — copy that guard. [Source: src/mastra/tools/develop-story/{story-status-tool,artifact-verification-tool}.ts]

**Critical project constraint (project memory `test-runner-strip-types-constraints`):**
`@mastra/core` (and `octokit`/`jira.js`) **do not load** under `node --experimental-strip-types` — the
configured test runner (`npm test` → `node --experimental-strip-types --test "src/**/*.spec.ts"`). So
the **Agent file and tool files have no `.spec.ts`** — exactly like every existing
`*-tool.ts`/`*-agent.ts` (none have specs; only the pure helpers like `story-status.ts` do). All
unit-testable logic MUST live in a **pure, `@mastra/core`-free** module (`review-output.ts` + the
edit-tool's pure helper) that imports only `zod` + `node:*`. `zod` loads fine under strip-types.
[Source: project memory — test-runner-strip-types-constraints; src/mastra/tools/develop-story/story-status.spec.ts]

### Data Models

No DB entities. The agent's data contract is the zod `reviewOutputSchema` (Task 1) read via
`await result.object`. `structuredOutput` + `result.object` is the **verified** Mastra pattern (Story
1.5 operator spike, re-confirmed against `@mastra/core 1.38.0`); the deprecated `output` /
`experimental_output` form is **not** used. [Source: architecture/concepts/coding-standards.md#schemas-zod;
prd Change Log v1.19 / Story 1.5 AC]

The `reviewOutput` object carries: `verdict`, `score`, `criticalCount`, `importantCount`,
per-category sub-scores (Template Compliance, Epic Alignment, Technical Accuracy, Completeness,
Consistency, Quality & Clarity, Previous Story Continuity), `summary`, `appliedCorrections[]`,
`promotion{ promote, fromStatus, toStatus }`, `clarifications[]`, and `halt{ shouldHalt, reason }`.
[Source: .claude/skills/review-story/SKILL.md §Report template / category table]

**Clarifications shape** (AC 4) — exact, mirrors the source and FR27:
`{ question: string, header: string, options: { label: string, description: string }[] }`, emitted as
≤ 3 batches of 1–4 questions, preserving QP1 (structure) → QP2 (technical) → QP3 (quality) grouping.
The output is **always produced**; whether it suspends the stage is the gate's concern (Epic 13), not
this agent's. [Source: prd FR27 / FR19]

### API Specifications

No HTTP. The "API" is the Mastra `Agent` surface:

- **Construction**: `new Agent({ id: 'review-agent', name: 'Review Agent', instructions, model,
  structuredOutput: { schema: reviewOutputSchema }, tools, memory? })`.
  [Source: architecture/concepts/coding-standards.md#agents]
- **Invocation (harness/Epic 10)**: `const result = await reviewAgent.generate(prompt, { requestContext });
  const out = await result.object;`. `requestContext` MUST carry `workingDir` so the agent's tools
  resolve the per-run clone (FR21). [Source: src/mastra/tools/develop-story/repo-root.ts]
- **Model**: a provider-prefixed string per FR7 (the `weatherAgent` precedent is
  `google/gemini-2.5-flash`); pick a capable **reasoning** model and validate it against the model
  router (`.agents/skills/mastra/scripts/provider-registry.mjs`) at implementation time. *No specific
  per-agent model is mandated by the architecture docs — convention only; record the chosen string in
  the Dev Agent Record.* [Source: src/mastra/agents/weather-agent.ts; prd FR7]

### Component Specifications

n/a — headless workflow. The agent appears in Mastra Studio alongside `weatherAgent` once registered.

### File Locations

- **Agent**: `src/mastra/agents/develop-story/review-agent.ts` (imports `@mastra/core/agent` → **no spec**).
- **Pure core**: `src/mastra/agents/develop-story/review-output.ts` (+ `review-output.spec.ts`).
- **Write tool**: `src/mastra/tools/develop-story/story-edit-tool.ts` (+ a pure helper `story-edit.ts`
  with `story-edit.spec.ts`), co-located with the existing `story-status-tool.ts`.
- **Registration**: `src/mastra/index.ts` (additive `agents` entry).

**Project Structure Note** — `source-tree.md` specifies agents at `src/mastra/agents/<name>-agent.ts`,
but the develop-story **tools** already live in a `tools/develop-story/` subdir. For consistency with
that package grouping, this story places the agent at `agents/develop-story/review-agent.ts`. This is a
deviation from the flat convention; **recommend the subdir grouping** so the six Epic-9 functional
agents + the seven Epic-9.7 analysis agents form a coherent package rather than littering the flat
`agents/` root. Naming follows the kebab-case `*-agent.ts` / `*-tool.ts` suffix rule and `camelCase`
exports. [Source: architecture/concepts/{source-tree,coding-standards}.md]

### Testing Requirements

- **Runner**: `npm test` → `node --experimental-strip-types --test "src/**/*.spec.ts"`. Co-located
  `.spec.ts` (no `__tests__/`). Use `node:test` + `node:assert/strict`, importing the `.ts` source with
  its extension (`from './review-output.ts'`) — match the existing `story-status.spec.ts` exactly.
  [Source: src/mastra/tools/develop-story/story-status.spec.ts]
- **What is unit-tested** (strip-types safe): `decideOutcome` (GO at 8/0-crit; NO-GO below; score-cap
  when TechAccuracy/Completeness < 6), `promotionEdits` (dual status strings), schema parse
  accept/reject for `reviewOutputSchema` + `clarificationSchema` (incl. the batch-shape guard), and the
  edit-tool's pure section-replacement helper.
- **What is NOT unit-tested** (loads `@mastra/core`): the `reviewAgent` construction and the
  `createTool` wrappers — verified by `tsc --noEmit` + the **throwaway harness** (Task 5), never a
  committed spec. [Source: project memory — test-runner-strip-types-constraints]
- **Fixtures**: three story-doc fixtures (Draft / needs-revision / ambiguous-AC) placed in a temp clone
  dir; the harness sets `workingDir` on `requestContext` to that dir.

### Manual Testing Steps

This is a headless Mastra agent — "manual testing" is the throwaway harness run, not an app screen.

**Prerequisites**:
- Model credentials in `.env` for the chosen provider; `npm install` done.
- Three fixture story docs created under a temp dir, e.g. `/tmp/syntact-rev-fixtures/{draft,needs-rev,ambiguous}/...`.

**Procedure** (throwaway harness, deleted after — do **not** commit):
1. Write a `scratch-review-harness.ts`: import `reviewAgent`, build a `requestContext` with
   `workingDir` = the fixture clone, call `await reviewAgent.generate(prompt, { requestContext })`,
   `const out = await result.object`.
2. Run with `node --import tsx scratch-review-harness.ts` (or `mastra dev` + Studio "Review Agent").

**Verification Steps**:
- **AC1 / IV1**: run against the **Draft** fixture → `out.promotion.promote === true`; re-read the
  fixture file → frontmatter `status: ready-for-development` **and** body `Status: Ready for Development`.
- **AC3 / IV2**: run against the **needs-revision** fixture → `out.halt.shouldHalt === true`,
  `out.promotion.promote === false`, fixture status still `Draft`.
- **AC4 / IV3**: run against the **ambiguous-AC** fixture → `out.clarifications.length >= 1`, each item
  shaped `{ question, header, options:[{label, description}] }`.
- **AC2**: confirm no `AskUserQuestion`/suspend occurs in any run (the agent never pauses).

**Edge Cases / Key Risks**:
- A `Planned` story routes like `Draft` (valid pre-development status) — promotion still applies.
- A story already `Ready for Development` **with** a co-located review report is a *skip* — but the
  skip matrix is Epic 10's concern, not this agent's; the agent run itself just re-reviews.
- Over-broad doc edits: the write tool must touch only the targeted fix sections + status, never
  AC/Dev-Notes/Testing wholesale.

### Flow

```yaml
title: reviewAgent — validate-and-apply decision flow
type: flowchart
assumptions: >
  reviewAgent runs against the resolved story file in the per-run clone (workingDir/FR21). It reads
  status via storyStatusTool, scores readiness, and on a GO applies critical+important fixes and
  promotes the doc via its restricted write surface (FR5). NO-GO or un-promoted outcomes set HALT.
  Clarifications are always produced; suspension is the optional gate's concern (Epic 13), not shown.
```

```mermaid
flowchart TD
    A["reviewAgent.generate(storyFile, requestContext{workingDir})"] --> B["Read status + analyze<br/>(storyStatusTool, FR21 clone)"]
    B --> C["Score readiness (1–10) + count critical/important<br/>+ emit clarifications[] (always)"]
    C --> D{"GO?<br/>score ≥ 8 AND 0 critical<br/>(score-capped if TechAcc/Compl < 6)"}
    D -->|"GO"| E["Apply critical + important fixes<br/>to the story doc (FR5 write surface)"]
    E --> F["Promote: frontmatter status: ready-for-development<br/>+ body Status: Ready for Development"]
    F --> G["result.object: { verdict: GO, promotion.promote: true, halt.shouldHalt: false }"]
    D -->|"NO-GO (Revision/Rework)<br/>or un-promoted"| H["halt.shouldHalt = true + reason<br/>(no promotion)"]
    H --> I["result.object: { verdict: NO-GO, promotion.promote: false, halt.shouldHalt: true }"]
```

**Architectural assumptions**: the agent owns its document/status side-effect (FR5 restricted write
surface) but holds **no** tracker/commit tools — those stay deterministic per ADR 0001. The HALT signal
is a field on the structured output; the *workflow* (Epic 10) routes on it — this story only produces it.

### Rollback Plan

- **What to revert**: the additive `reviewAgent` entry in `src/mastra/index.ts`; the new files under
  `agents/develop-story/` and `tools/develop-story/story-edit-tool.ts` (+ helpers/specs).
- **Revert steps**: revert the PR. No migration, no shared-state mutation, no DB change.
- **Impact of rollback**: the develop-story pipeline loses its review node (not yet wired into any
  workflow — Epic 10 does that), so **zero** runtime impact on the live composition; `weatherAgent`
  and the existing scorers/store are untouched.
- **Rollback complexity**: **Simple** (revert PR). No database migration involved.

### Technical Constraints

- **Runtime/lang**: Node ≥ 22.13, native ESM, TypeScript `^6.0.3` strict, ES2022, `moduleResolution:
  bundler` → **no file extensions on relative imports**; `zod ^4.4.3` for all schemas.
  [Source: architecture/concepts/tech-stack.md]
- **Imports**: subpath imports (`@mastra/core/agent`, `@mastra/core/tools`); **named exports** only.
  [Source: architecture/concepts/coding-standards.md#modules-imports]
- **FR21 seam**: every story-path read/write resolves through `repoRoot(requestContext)` — **never**
  `process.cwd()`; throw if `requestContext`/`workingDir` is absent.
  [Source: src/mastra/tools/develop-story/repo-root.ts]
- **ADR 0001**: the agent is a **pure reasoning node** that *produces* the review result + applies its
  sanctioned doc/status edits; it holds **no** tracker/commit tools and owns **no** orchestration
  state. [Source: docs/architecture/decisions/adr.0001.pipeline-lifecycle-and-side-effect-ownership.md]
- **Additive only**: `src/mastra/index.ts` registration must not alter existing entries (NFR5 — zero
  registered workflows today; one agent `weatherAgent`). [Source: architecture/concepts/coding-standards.md#registration]
- **Security**: no secrets in code/traces; the agent execs **no** target-repo code (it only reads/edits
  the story doc — review is not a sandbox-exec stage like develop/QA). [Source: prd NFR9 scope note]

## Dev Agent Record

### Implementation Summary

Built the `reviewAgent` Mastra agent and its supporting modules for the develop-story pipeline's review
node. The agent runs review-story **validate-and-apply** autonomously: scores readiness, applies
critical + important fixes to the story doc, and promotes `Draft → Ready for Development` on a GO — with
no human in the loop. All unit-testable logic lives in pure, `@mastra/core`-free modules tested under the
strip-types runner; the agent + tool wrappers are verified by `tsc --noEmit`, the live `mastra dev`
server, and a throwaway harness.

**Start Date**: 2026-06-08
**Completion Date**: 2026-06-08

### Implementation Approach

- **Task 1 — `review-output.ts` (pure core)**: zod ^4 `reviewOutputSchema` + `clarificationSchema`;
  `decideOutcome()` (GO ⇔ score ≥ 8 ∧ 0 critical; score-cap floor at TechAcc/Compl < 6),
  `promotionEdits()` (dual status strings), `isValidClarificationBatching()` (FR27 ≤ 3×4 guard).
  16 unit tests.
- **Task 2 — story-edit write surface**: pure `story-edit.ts` (`applyStoryEdits` / `replaceSection` /
  `applyPromotion`, injectable `FileReader`/`FileWriter`) + thin `story-edit-tool.ts` (`createTool`,
  `id: apply-story-edits`) rooted at `repoRoot(requestContext)` (FR21 seam, throws when missing). The
  surface is restricted to section replacements + dual-status promotion (FR5); no tracker/commit tools
  (ADR 0001). 8 unit tests.
- **Task 3 — `review-agent.ts`**: `new Agent({ id: 'review-agent', name: 'Review Agent', instructions,
  model, tools })`. Instructions encode validate-and-apply mode, the autonomous sub-gate defaults
  (apply-all-critical+important = yes, update-status = yes), the HALT rules, and always-produce
  clarifications — never the QP1–QP3 interview, never `AskUserQuestion`.
- **Task 4 — registration**: additive `agents: { weatherAgent, reviewAgent }` in `src/mastra/index.ts`.
- **Task 6 — regression**: `tsc --noEmit` clean; full `.spec.ts` suite 200/200; live server loads both
  agents.

### Key Implementation Decisions

1. **`structuredOutput` is a call-site option, not a constructor field** (verified against
   `@mastra/core` 1.38.0 `agent.d.ts` generate() overloads). The story's Dev Notes "Construction"
   example showed it inside `new Agent({...})`, which does **not** type-check. The verified pattern is
   `await reviewAgent.generate(prompt, { requestContext, structuredOutput: { schema: reviewOutputSchema } })`
   → `result.object`. The schema is re-exported from `review-agent.ts` so callers (Task-5 harness /
   Epic 10 workflow) can pass it. This matches the coding-standards "`structuredOutput: { schema }` +
   `result.object`" guidance, which describes the call site.
2. **Model = `google/gemini-2.5-flash`**: the only model with working credentials/quota on this account
   (gemini-2.5-pro free-tier limit = 0; anthropic + openai credit balances exhausted). The story
   recommended a stronger reasoning tier; that remains a one-line change once credentials allow. Chosen
   per user direction during the run.
3. **Gemini + tools + structured output requires `jsonPromptInjection: true`**: Gemini rejects native
   JSON response-format combined with function-calling ("Function calling with a response mime type:
   'application/json' is unsupported"). The harness/Epic 10 caller must pass
   `structuredOutput: { schema, jsonPromptInjection: true }` when using a Gemini model with tools.
4. **Agent placed at `agents/develop-story/review-agent.ts`** (subdir grouping), per the story's
   documented source-tree deviation recommendation.
5. **Strip-types constraint relaxed on Node 24.13**: `@mastra/core` *does* load under
   `--experimental-strip-types` on this Node version (the memory note predates it). The no-spec
   convention for agent/tool files is still kept — but the deeper reason a throwaway harness can't be
   `node`-run directly is the **extensionless relative imports** (`moduleResolution: bundler`), which
   only the Mastra bundler resolves; hence verification via `mastra dev` + `mastra api`.

### Testing Results

- **Unit (`npm test`)**: 200/200 pass (24 new across `review-output.spec.ts` + `story-edit.spec.ts`).
- **Type check (`tsc --noEmit`)**: clean.
- **IV4 (regression)**: ✅ `weatherAgent` + `reviewAgent` both load in the live `mastra dev` server.
- **IV1 (Draft → promoted)**: ✅ verified — the agent promoted the Draft fixture (frontmatter
  `status: ready-for-development` + body `## Status` → `Ready for Development`) and applied a fix, via
  `storyEditTool` re-rooted at `workingDir` (FR21).
- **IV2 (needs-revision → halt/no-promote)**: ✅ verified — the agent applied critical/important fixes
  to the fixture but left the status `Draft` (no promotion).
- **IV3 (ambiguous → ≥1 clarification)**: ⚠️ NOT verified — see Deferred Work.

### File List

**Added:**
- `src/mastra/agents/develop-story/review-output.ts`
- `src/mastra/agents/develop-story/review-output.spec.ts`
- `src/mastra/agents/develop-story/review-agent.ts`
- `src/mastra/tools/develop-story/story-edit.ts`
- `src/mastra/tools/develop-story/story-edit.spec.ts`
- `src/mastra/tools/develop-story/story-edit-tool.ts`

**Modified:**
- `src/mastra/index.ts` (additive `reviewAgent` registration)

### Deferred Work

- **IV3 (≥ 1 structured clarification) + clean `result.object` capture**: blocked by model
  quota/credit exhaustion on this account (gemini-2.5-pro free-tier = 0; anthropic/openai credit = 0;
  gemini-2.5-flash daily/usage quota exhausted during verification) compounded by transient Gemini
  "high demand" on the structuring pass. The agent's instructions populate `clarifications[]` and the
  schema/guard are unit-tested (`clarificationSchema`, `isValidClarificationBatching`), but the
  end-to-end emission against the ambiguous-AC fixture could not be observed. **Re-verify** by running
  the throwaway harness against the ambiguous-AC fixture once a model with available quota is
  configured (a stronger reasoning tier is also recommended for reliable structured-output-after-tools).

## QA Handoff

**Completed**: 2026-06-08
**Developer**: Dev Agent (develop-story pipeline)
**Branch**: feature/story.9.1.review-agent
**PR**: (opened by pipeline Step 4)

### Summary of Changes

Added the `reviewAgent` (validate-and-apply review node) + its pure core (`review-output.ts`), restricted
story-edit write tool (`story-edit-tool.ts` + `story-edit.ts`), and additive registration in
`src/mastra/index.ts`. Structured output is wired at the `.generate()` call site (not the constructor —
the Mastra 1.38.0 API). Model is `google/gemini-2.5-flash` (only credentialed model on this account).

### Testing Instructions for QA

1. `npx tsc --noEmit` → expect clean.
2. `npm test` → expect 200/200 pass (incl. `review-output.spec.ts`, `story-edit.spec.ts`).
3. `mastra dev` → `mastra api agent list` shows both `weather-agent` and `review-agent`.
4. To exercise IV1–IV3 end-to-end, create three fixtures (Draft / needs-revision / ambiguous-AC) under a
   temp dir, then `mastra api agent run review-agent '{messages, structuredOutput:{schema,jsonPromptInjection:true}, requestContext:{workingDir}}'`
   with a model that has available quota. Confirm `result.object` + the on-disk fixture mutations.

### Areas Requiring Special Attention

- The `structuredOutput`-at-call-site pattern (not constructor) and the Gemini `jsonPromptInjection: true`
  requirement when tools are present.
- `storyEditTool` must only touch targeted sections + status, never rewrite AC/Dev-Notes wholesale.
- FR21 re-rooting: `storyEditTool`/`storyStatusTool` resolve via `repoRoot(requestContext)`; both throw
  when `workingDir` is absent.

### Known Limitations

- IV3 (clarifications) + clean `result.object` capture unverified due to model quota/credit exhaustion
  (see Dev Agent Record → Deferred Work). Unit-level schema/guard coverage exists; end-to-end emission
  pending a quota-available model.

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

**QA Status**: ⚠️ CONCERNS
**QA Engineer**: QA Engineer
**Testing Date**: 2026-06-08
**Quality Score**: 90/100
**Gate Decision**: CONCERNS

### QA Artifacts

- **Full Report**: [story.9.1.qa.1.review-agent.md](./story.9.1.qa.1.review-agent.md)
- **Gate File**: [story.9.1.gate.1.review-agent.yml](./story.9.1.gate.1.review-agent.yml)

### Test Coverage Summary

- **Acceptance Criteria**: AC1 ✅ full; AC2 ✅; AC3/AC4 ⚠️ partial (unit + file-side; structured-field
  end-to-end deferred with IV3)
- **Integration Verifications**: IV1 ✅, IV2 ✅, IV4 ✅, IV3 ❌ not verified (model quota)
- **Unit tests**: 200/200 (24 new); `tsc --noEmit` clean
- **NFR Status**: Security PASS · Performance PASS · Reliability CONCERNS · Maintainability PASS

### Key Findings

No code-quality, type-safety, or security issues. One MEDIUM reliability concern: IV3 (≥1 clarification)
+ clean structured `result.object` could not be exercised end-to-end due to model quota/credit
exhaustion (environmental) — not a code defect. Re-verify with a quota-available, reasoning-tier model;
Epic 10 callers should pass `jsonPromptInjection: true` (Gemini + tools) and add retry on the
structuring pass.

## Bug Reports

### Open Bugs

[No open bugs]

### In QA Verification

[No bugs in verification]

### Closed Bugs

[No closed bugs]

## Change Log

| Date       | Version | Description                          | Author   |
| ---------- | ------- | ------------------------------------ | -------- |
| 2026-06-08 | 1.0     | Initial draft created by Scrum Master | SM Agent |
| 2026-06-08 | 1.1     | Review passed (9/10) — status promoted to Ready for Development | Review-Story |
| 2026-06-08 | 1.2     | Implemented reviewAgent + review-output core + story-edit write surface; additive registration; 200/200 unit tests + tsc clean; IV1/IV2/IV4 verified, IV3 deferred (model quota). Status → Ready for Review | Dev Agent |
