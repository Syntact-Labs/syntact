---
epic: epic.9.functional-agents
epic_number: 9
story_number: 4
title: "qaFixAgent — targeted fixes per the gate"
status: "accepted"
priority: "High"
prd_source: "prd.develop-story-workflow.md (relative Story 4.4)"
story_type: "backend / Mastra agent"
risk_level: "medium"
estimated_effort_hours: 4
created: 2026-06-08
updated: 2026-06-09
completed_date: 2026-06-09
pr_number: 97
dependencies:
  - "epic.6.workspace-provisioning-multi-repo-isolation (per-run clone + workingDir + per-run sandbox bound to workingDir, FR21/NFR9 — repoRoot() + createRunSandbox()/runRepoCommand() seams)"
  - "epic.7.deterministic-tool-layer (storyStatusTool + artifactVerificationTool + qaCycleTool — the read/count tools qaFixAgent leans on to locate the latest gate)"
  - "story.9.3.qa-story-agent (qaGateSchema + gate-file co-location convention; shares runTestsTool / runRepoCommand for in-sandbox test execution)"
github_issue: 90
---

# Story 9.4: `qaFixAgent` — targeted fixes per the gate

| Field | Value |
|-------|-------|
| GitHub Issue | [#90](https://github.com/Gamaroff/syntact/issues/90) |
| Parent Epic | [#45](https://github.com/Gamaroff/syntact/issues/45) |

## Status

accepted

**Review**: ✅ Validate-and-apply pass (review.2) — GO 9/10 — promoted to Ready for Development 2026-06-09
**QA**: ✅ PASS (gate.1) — 100/100 — 2026-06-09
**DoD**: ✅ ACCEPTED — 2026-06-09 — see `story.9.4.dod.1.qa-fix-agent.md`

## Definition of Done - PASSED ✅

**Status:** ACCEPTED

### QA Report Summary

**QA Report**: `story.9.4.qa.1.qa-fix-agent.md`
**Gate File**: `story.9.4.gate.1.qa-fix-agent.yml`
**Gate Status**: ✅ PASS — Quality Score 100/100

All Definition of Done criteria verified:

✅ **Acceptance Criteria:** 4/4 met + IV1–IV4 verified (live harness + regression gate)
✅ **Tests:** 346/346 passing (17 new in `qa-fix-output.spec.ts`); `tsc --noEmit` clean
✅ **PR:** #97 (targets epic branch); CI green — autonomous run, QA gate is the authoritative quality signal
✅ **Documentation:** Change Log + Dev Agent Record complete; all new src files self-documenting
✅ **Security Review:** ✅ PASS — NFR9 sandbox isolation enforced; no host exec; no secrets
✅ **Compliance Review:** Frameworks N/A (internal headless agent); coding standards + NFR9 PASS

**Story marked as ACCEPTED on:** 2026-06-09

**Detailed Verification Log:** See `story.9.4.dod.1.qa-fix-agent.md` for complete verification evidence.

## Story

**As a** workflow author,
**I want** a `qaFixAgent` that applies targeted fixes per the QA gate,
**so that** the QA loop can resolve findings and re-review toward a passing gate.

## Acceptance Criteria

1. **Given** a QA gate result (the `qaGateSchema` object from Story 9.3, with `top_issues[]` and
   `nfr_validation`) and the ported qa-fix instructions running tools in the sandbox bound to
   `workingDir` (NFR9), **when** the `qaFixAgent` runs, **then** it **applies targeted fixes** per the
   gate's `top_issues[]` — processing issues in the deterministic priority order from the source skill
   (`high` severity → NFR `FAIL` → `medium` severity → NFR `CONCERNS` → `low` severity), limiting work
   to items where `suggested_owner === 'dev'`, and returns a `structuredOutput` object (read via
   `result.object` — synchronous property, not a Promise) reporting `filesModified[]`, `issuesAddressed[]` (the IDs of issues acted on),
   `testStatus ∈ {pass, fail, none}` (post-fix test run), `fixApproach`, `clarifications[]`, and
   `blocker { halted, reason }`.
2. Its **tools operate in the sandbox bound to `workingDir`, never the host process** (NFR9) — every
   target-repo command (test/lint/patch/run) routes through the `runRepoCommand(sandbox, …)` seam
   reading the per-run sandbox handle off `requestContext`, never host `node:child_process`.
3. It exposes a **structured-clarifications output** — an array of
   `{ question, header, options: { label, description }[] }` (the **same shape as Stories 9.1 and 9.3**)
   covering the source skill's **Step-2a fix-approach ambiguity** decision points (conflicting
   recommendations, vague `suggested_action`, multiple valid approaches, unclear scope) — **produced
   regardless** but only suspended-on when the `qa-clarifications` gate (FR28, global Epic 13) is active.
4. It follows the **autonomous default for fix-approach ambiguity** (D1 / FR19): **picks and records an
   approach** without pausing for human input — the chosen approach and its rationale are captured in
   `fixApproach { chosen, rationale }` in the output; halt-on-ambiguity is opt-in via the optional
   `qa-clarifications` gate (FR28 / global Epic 13), never the agent's own decision.

**Integration Verification (IV):**

- **IV1**: invoked from a throwaway harness against a **gated fixture** (a story in the clone with a
  `CONCERNS` or `FAIL` gate containing at least one `top_issues[]` entry where `suggested_owner === 'dev'`),
  the agent applies fixes and returns `out.filesModified.length ≥ 1`, `out.issuesAddressed.length ≥ 1`,
  and a non-null `out.fixApproach.chosen`.
- **IV2**: the host **never execs target-repo code** — test/lint/fix commands are observable on the
  sandbox handle (`runRepoCommand`), and no `child_process`/`execSync` call originates in the host
  process for repo commands.
- **IV3**: an **ambiguous fix-approach fixture** (a gate with a vague `suggested_action` or multiple
  valid approaches) yields `out.clarifications.length ≥ 1`, each item shaped
  `{ question, header, options:[{label, description}] }`, and `out.blocker.halted === false` (the
  autonomous default was applied — agent did NOT halt).
- **IV4**: existing workflows unaffected — the `weatherAgent` / `weather-tool` / scorers / composition
  load and run unchanged; **`tsc --noEmit` clean**; existing `.spec.ts` suite still green.

## Tasks / Subtasks

> Detailed implementation guide: [story.9.4.plan.qa-fix-agent.md](story.9.4.plan.qa-fix-agent.md)

- [x] **Task 1: Type-strip-safe QA-fix output core** (AC: 1, 3, 4)
  - [x] Create `src/mastra/agents/develop-story/qa-fix-output.ts` — a **pure, `@mastra/core`-free**
        module (loads under `node --experimental-strip-types`, per the test-runner constraint).
        [Source: project memory — test-runner-strip-types-constraints]
  - [x] Define `qaFixOutputSchema` (zod ^4): `filesModified` (`string[]`, clone-relative target-repo
        paths), `issuesAddressed` (`string[]`, issue IDs from `gate.top_issues[]` acted on),
        `testStatus` (`z.enum(['pass', 'fail', 'none'])`), `fixApproach`
        (`{ chosen: string, rationale: string }` — D1 recording of the autonomous approach decision),
        `clarifications` (`clarificationSchema[]` — same shape as 9.1/9.3),
        `blocker` (`{ halted: boolean, reason: string | null }`).
        [Source: .claude/skills/qa-fix/SKILL.md §Step 3 / §Step 5; prd FR19/D1/FR28; architecture/concepts/coding-standards.md#schemas-zod]
  - [x] **Reuse Story 9.1's `clarificationSchema`** (`{ question, header, options: { label, description }[] }`) if that story has landed — import from the same module family; otherwise define it here and note the consolidation for the wiring epic. Same batch-shape guard: ≤ 3 batches of 1–4 questions. [Source: story.9.1.review-agent.md §Data Models; prd FR28] — _defined locally (matching 9.3's `qa-gate-output.ts` "free of cross-agent imports" precedent); options `.min(2).max(4)` (the actual landed shape — the plan's `.min(1)` was stale); `isValidClarificationBatching` guard included; consolidation note left for wiring epic._
  - [x] Implement `prioritizeIssues(topIssues[], nfrValidation)` → sorted issue list: `high` severity
        first, then `NFR FAIL` alignment, then `medium`, then `low`; filter to `suggested_owner === 'dev'`
        only (sm/po items are not code-fixable by the dev agent). [Source: .claude/skills/qa-fix/SKILL.md §Step 2 Priority Order] — _5-band stable sort; explicit `issueNfrDomain` prefix→domain map (the plan's `substring(0,4)` match was buggy — `"sec-1"` does not start with `"secu"`)._
  - [x] Write `qa-fix-output.spec.ts` (node:test) covering `prioritizeIssues` (all priority branches +
        owner filter), `qaFixOutputSchema` parse accept/reject (incl. enum rejection for `testStatus`,
        null-safe `blocker.reason`), and `clarificationSchema` batch-shape guard. — _17 tests, all green._
- [x] **Task 2: Sandbox-bound code-fix + test execution seam** (AC: 1, 2)
  - [x] **Reuse the sandbox test-run seam from Story 9.2/9.3** (`runTestsTool` →
        `runRepoCommand(sandbox, …)` reading `requestContext.get('sandbox')`) for post-fix test
        verification. If neither 9.2 nor 9.3 has landed, introduce the same seam here and note
        consolidation for the wiring epic. [Source: src/mastra/workspace/develop-story/sandbox.ts; story.9.3.qa-story-agent.md §Task 3] — _reused existing `run-tests-tool.ts`._
  - [x] **Assess and implement the sandbox-bound file-edit seam**: the agent needs to modify source
        files in the clone (not just run tests). At implementation time, choose **one** of:
        (a) a thin `runCommandTool` wrapping `runRepoCommand(sandbox, command, args)` for arbitrary
        sandbox command execution (e.g., `patch`, `node -e`, `sed`); or
        (b) confirm that the `runTestsTool` pattern suffices and the agent drives edits via
        `runRepoCommand` directly through the tool. Document the chosen approach in the Dev Agent Record.
        Every file-modification command MUST route through `runRepoCommand` — **never** host
        `node:child_process`/`execSync` (NFR9). [Source: src/mastra/workspace/develop-story/sandbox.ts §runRepoCommand; story.9.2.develop-agent.md §Task 2] — _**Option A chosen**: `runTestsTool` only runs the test command and cannot edit files, so a general `run-command-tool.ts` is required. See Dev Agent Record._
  - [x] The sandbox handle is obtained from `requestContext.get('sandbox')` — throw if absent (Phase-1
        bind has not run). [Source: src/mastra/workspace/develop-story/sandbox.ts; bind-sandbox-step.ts]
- [x] **Task 3: Build the `qaFixAgent`** (AC: 1, 2, 3, 4)
  - [x] Create `src/mastra/agents/develop-story/qa-fix-agent.ts` exporting
        `export const qaFixAgent` (`new Agent` from `@mastra/core/agent`), `id: 'qa-fix-agent'`,
        `name: 'QA Fix Agent'`, `model: agentModelConfig` (imported from `../model-config` — shared
        fallback chain, same as all sibling agents 9.1–9.3; per FR7).
        [Source: src/mastra/agents/develop-story/qa-story-agent.ts; architecture/concepts/coding-standards.md#agents]
  - [x] Port the **qa-fix instructions**: (1) ingest the gate (`top_issues[]`, `nfr_validation`,
        `gate` verdict) from the invocation context; (2) call `prioritizeIssues` to establish fix order;
        (3) apply targeted code + test fixes in priority order using the sandbox-bound tools; (4) run
        the post-fix test suite via `runTestsTool`; (5) report `filesModified`, `issuesAddressed`,
        `testStatus`. [Source: .claude/skills/qa-fix/SKILL.md §Step 2 / §Step 3 / §Step 5]
  - [x] Encode the **FR19 / D1 autonomous default**: when a fix-approach is ambiguous, the agent **picks
        an approach and records it** in `fixApproach { chosen, rationale }` — it never pauses for
        human input. The clarifications output carries the open question for the optional
        `qa-clarifications` gate (Epic 13) to surface; the agent itself never halts on ambiguity.
        [Source: prd FR19; prd FR28; prd.develop-story-workflow.review.1.skill-alignment-audit.md §D1] — _verified live: agent picked "input validation" for the ambiguous MNT-1 issue and recorded it; `blocker.halted === false`._
  - [x] Encode the **clarifications contract** (AC3/AC4): always produce `clarifications[]` from the
        source's Step-2a fix-approach decision points (conflicting recommendations, vague
        `suggested_action`, multiple valid approaches, unclear scope) — the output is produced
        regardless; whether it suspends the stage is the optional gate's concern (Epic 13), not this
        agent's. [Source: prd FR28; .claude/skills/qa-fix/SKILL.md §Step 2a]
  - [x] The agent's **story-document writes are confined to the FR6 restricted surface**: Tasks/Subtasks
        checkboxes, Dev Agent Record (Completion Notes / File List / Debug Log), Change Log, Status.
        **ACs / Dev Notes / Testing sections are read-only** (never altered by a fix agent). The gate
        file is **not modified** by this agent — gate ownership stays with QA (`qaStoryAgent`).
        [Source: .claude/skills/qa-fix/SKILL.md §Step 6 ("Do NOT Edit Gate Files"); prd FR5/FR6; adr.0001] — _encoded in instructions; agent holds no gate-write/tracker/commit tools (ADR 0001)._
  - [x] Wire `structuredOutput: { schema: qaFixOutputSchema }` (read via `await result.object`); wire
        `tools: { alwaysLoadContextTool, storyStatusTool, artifactVerificationTool, qaCycleTool,
        runTestsTool, <sandbox-edit tool from Task 2> }`.
        [Source: architecture/concepts/coding-standards.md#schemas-zod; architecture/concepts/coding-standards.md#agents] — _`structuredOutput` is a `.generate()` call-site option (NOT a constructor field, per qa-story-agent NOTE 1); schema re-exported. `runCommandTool` wired as the sandbox-edit tool._
- [x] **Task 4: Register additively** (AC: IV4)
  - [x] In `src/mastra/index.ts`, extend `agents: { weatherAgent, …, qaFixAgent }` — **additive
        only**; do not touch the existing `weatherAgent` / scorers / storage / logger / observability /
        editor. [Source: architecture/concepts/coding-standards.md#registration; src/mastra/index.ts]
- [x] **Task 5: Throwaway harness verification (IV1–IV3)**
  - [x] From a throwaway harness (NOT a committed `.spec.ts` — `@mastra/core` will not load under
        `node --experimental-strip-types`), provision a cloned-repo fixture, `createRunSandbox` +
        `start`, stash it on `requestContext` (plus `workingDir`), inject a gate object with at least
        one `suggested_owner === 'dev'` + `high` severity issue and one ambiguous `suggested_action`,
        and run `qaFixAgent.generate(...)`. Confirm `out.filesModified.length ≥ 1` and
        `out.issuesAddressed.length ≥ 1` (IV1); no host `child_process` for repo commands (IV2);
        `out.clarifications.length ≥ 1` and `out.blocker.halted === false` on the ambiguous fixture (IV3).
        [Source: project memory — test-runner-strip-types-constraints] — _**All IV1–IV3 passed** against a live `gemini-2.5-flash` run. Harness + fixture deleted after. Caller must pass `maxSteps` ≥ tool-loop depth — see Dev Agent Record._
- [x] **Task 6: Regression gate (IV4)**
  - [x] `npx tsc --noEmit` clean; `npm test` (existing `.spec.ts` suite) green; the
        `weatherAgent`/composition still loads. — _`tsc --noEmit` clean; `npm test` = 346/346 passing._

## Dev Notes

### Previous Story Insights

This is the **fourth functional agent in Epic 9** (after `reviewAgent` 9.1, `developAgent` 9.2, and
`qaStoryAgent` 9.3) and follows the **same construction pattern** those established: `new Agent({ id,
name, instructions, model, tools })` with a provider-prefixed model string, tools wired by import, and
`structuredOutput` added. All unit-testable logic lives in a **pure, `@mastra/core`-free** module so it
runs under the strip-types test runner; the `Agent` + `createTool` wrappers have **no `.spec.ts`** and
are verified by `tsc --noEmit` + a throwaway harness.
[Source: story.9.3.qa-story-agent.md §Previous Story Insights]

`qaFixAgent` is the **action sibling** of `qaStoryAgent` (9.3): where 9.3 produces the gate, 9.4 acts
on it. It shares **9.1/9.3's clarifications + structured-output** shape (the `clarificationSchema` is
the *same* `{ question, header, options }[]`), and **9.2/9.3's sandbox-bound (NFR9) tooling** (every
target-repo command goes through `runRepoCommand`). Its **new surface** compared to its siblings is the
`fixApproach` field (D1 autonomous recording) and the `prioritizeIssues` helper — the gate itself is
consumed as an input (not produced here).

**Critical project constraint (`test-runner-strip-types-constraints`):** `@mastra/core` (and
`octokit`/`jira.js`) **do not load** under `node --experimental-strip-types` — the configured runner
(`npm test` → `node --experimental-strip-types --test "src/**/*.spec.ts"`). So the Agent file and tool
files have **no `.spec.ts`** (matching every existing `*-tool.ts`/`*-agent.ts`); all testable logic
lives in pure helpers (`qa-fix-output.ts`) importing only `zod` + `node:*`. `zod` loads fine under
strip-types. [Source: project memory — test-runner-strip-types-constraints; src/mastra/tools/develop-story/story-status.spec.ts]

**D1 ruling — autonomous vs halt-by-default**: PRD review #1 confirmed the autonomous default for
fix-approach ambiguity: `qaFixAgent` **picks an approach and records it** in `fixApproach.chosen` +
`fixApproach.rationale`; halt-on-ambiguity is **opt-in via `qa-clarifications`** (FR28, Epic 13). This
means the agent always completes a fix pass — it never halts on ambiguity alone. The clarifications
output carries the open question for the optional gate to surface.
[Source: prd.develop-story-workflow.review.1.skill-alignment-audit.md §D1; prd FR19; prd FR28]

**Gate-file ownership**: the `qaFixAgent` is a **consumer** of the gate, not a producer. It reads
`top_issues[]` from the gate (injected into its invocation context or read via `qaCycleTool` +
`artifactVerificationTool`), applies fixes, and reports. It does NOT write or modify the gate YAML —
gate ownership stays with `qaStoryAgent` (9.3) and the deterministic QA-cycle tools. The **per-cycle
commit/push and report-exclusion** are deterministic step concerns wired in global Epic 10, not
agent-callable here (ADR 0001).
[Source: .claude/skills/qa-fix/SKILL.md §Step 6; docs/architecture/decisions/adr.0001.pipeline-lifecycle-and-side-effect-ownership.md]

### Data Models

No DB entities. The agent's data contract is `qaFixOutputSchema` read via `result.object` (synchronous
property — the verified Mastra pattern for `@mastra/core` 1.38.0, never `await result.object` /
`output`/`experimental_output`).
[Source: architecture/concepts/coding-standards.md#schemas-zod]

`qaFixOutput` carries:
- **`filesModified`** (`string[]`) — clone-relative target-repo paths of files changed by the fix
- **`issuesAddressed`** (`string[]`) — issue IDs from `gate.top_issues[]` that were acted on
- **`testStatus`** (`'pass' | 'fail' | 'none'`) — result of the post-fix `runTestsTool` run
- **`fixApproach`** (`{ chosen: string, rationale: string }`) — D1: the autonomous approach chosen
  for any ambiguous fix decision, plus why; always populated (even when unambiguous, records the
  dominant approach)
- **`clarifications`** (`clarificationSchema[]`) — fix-approach ambiguity questions from Step-2a;
  always produced; suspension is Epic 13's concern
- **`blocker`** (`{ halted: boolean, reason: string | null }`) — `halted: false` under normal
  operation (the autonomous default); `halted: true` only when a fix is structurally impossible
  (e.g., the referenced file does not exist in the clone)

**`clarificationSchema`** (same as Stories 9.1 and 9.3 — reuse or consolidate):
`{ question: string, header: string, options: { label: string, description: string }[] }`,
emitted as ≤ 3 batches of 1–4 questions. The source decision-point group is **Step-2a fix-approach
ambiguity**: conflicting recommendations (e.g., "caching OR query optimisation OR CDN"), vague
`suggested_action` ("improve error handling"), unclear scope, and multiple valid implementation
approaches. The output is **always produced**; whether it suspends the stage is the gate's concern
(Epic 13), not this agent's.
[Source: prd FR28; .claude/skills/qa-fix/SKILL.md §Step 2a; story.9.1.review-agent.md §Data Models; story.9.3.qa-story-agent.md §Data Models]

**Gate input shape** (consumed from `qaStoryAgent` output or injected context):
```
gate ∈ {PASS, CONCERNS, FAIL, WAIVED}
top_issues[]: { id, severity ∈ {low, medium, high}, finding, suggested_action,
                suggested_owner ∈ {dev, sm, po} }
nfr_validation: { security, performance, reliability, maintainability }
                 each { status ∈ {PASS, CONCERNS, FAIL}, notes }
```
The agent only acts on items where `suggested_owner === 'dev'` (sm/po items are not code-fixable
by the dev agent and are passed through to the deterministic step's output reporting without action).
[Source: .claude/skills/qa-gate/SKILL.md §Issue Classification; story.9.3.qa-story-agent.md §Data Models]

**Priority sort** (from `prioritizeIssues`): high severity → items where `nfr_validation` has a `FAIL`
for the same domain → medium severity → items where `nfr_validation` has `CONCERNS` → low severity.
Within a tier, items are processed in the order they appear in `top_issues[]`.
[Source: .claude/skills/qa-fix/SKILL.md §Step 2 Priority Order]

### API Specifications

No HTTP. The "API" is the Mastra `Agent` surface:

- **Construction**: `new Agent({ id: 'qa-fix-agent', name: 'QA Fix Agent', instructions, model, tools })`.
  (`structuredOutput` is a `.generate()` call-site option in `@mastra/core` 1.38.0 — NOT a constructor
  field. See NOTE in qa-story-agent.ts.) [Source: architecture/concepts/coding-standards.md#agents;
  src/mastra/agents/develop-story/qa-story-agent.ts NOTE 1]
- **Invocation (harness/Epic 10)**:
  ```ts
  const result = await qaFixAgent.generate(prompt, {
    requestContext,
    structuredOutput: { schema: qaFixOutputSchema, jsonPromptInjection: true },
  });
  const out = result.object;  // synchronous — result.object is NOT a Promise
  ```
  Callers MUST pass `jsonPromptInjection: true` — omitting it causes Gemini to reject with
  "Function calling with a response mime type: 'application/json' is unsupported" (confirmed in
  Stories 9.1–9.3 IV findings). `requestContext` MUST carry **`workingDir`** (FR21) **and** the
  live **`sandbox`** handle (NFR9). The gate object is injected via the prompt or a context message
  — it is NOT fetched by the agent autonomously (the caller already holds `out.gate` from the
  preceding `qaStoryAgent` run).
  [Source: src/mastra/tools/develop-story/repo-root.ts; bind-sandbox-step.ts;
  src/mastra/agents/develop-story/qa-story-agent.ts NOTE 2]
- **Model**: `import { agentModelConfig } from '../model-config';` — use `model: agentModelConfig`
  in the constructor (shared fallback chain: `google/gemini-2.5-flash → google/gemini-3.5-flash`,
  per FR7). Same config as all sibling agents 9.1–9.3. If a single reasoning model is needed for
  structured output without `jsonPromptInjection`, import `structuredOutputModel` instead (see
  qa-story-agent.ts NOTE 2). Record any model deviation in the Dev Agent Record.
  [Source: src/mastra/agents/develop-story/qa-story-agent.ts; prd FR7]

### Component Specifications

n/a — headless workflow. The agent appears in Mastra Studio alongside `weatherAgent` / other Epic 9
agents once registered.

### File Locations

- **Agent**: `src/mastra/agents/develop-story/qa-fix-agent.ts` (imports `@mastra/core/agent` → **no spec**).
- **Pure core**: `src/mastra/agents/develop-story/qa-fix-output.ts` (+ `qa-fix-output.spec.ts`).
- **Test-run tool**: reuse `src/mastra/tools/develop-story/run-tests-tool.ts` (Story 9.2/9.3); introduce only if neither has landed.
- **Sandbox-edit tool** (if needed): `src/mastra/tools/develop-story/run-command-tool.ts` — same pattern as `run-tests-tool.ts` but for arbitrary `runRepoCommand` invocations; introduce only if the existing tool set is insufficient.
- **Registration**: `src/mastra/index.ts` (additive `agents` entry).

**Project Structure Note** — matching Stories 9.1–9.3: `source-tree.md` specifies a flat
`agents/<name>-agent.ts`, but the develop-story tools already live in `tools/develop-story/` and
9.1–9.3 placed their agents at `agents/develop-story/`. This story follows the same **subdir grouping**.
Naming follows kebab-case `*-agent.ts` suffix and `camelCase` exports.
[Source: architecture/concepts/{source-tree,coding-standards}.md; story.9.3.qa-story-agent.md §File Locations]

### Testing Requirements

- **Runner**: `npm test` → `node --experimental-strip-types --test "src/**/*.spec.ts"`. Co-located
  `.spec.ts` (no `__tests__/`). Use `node:test` + `node:assert/strict`, importing the `.ts` source
  with its extension (`from './qa-fix-output.ts'`) — match the existing `story-status.spec.ts` exactly.
  [Source: src/mastra/tools/develop-story/story-status.spec.ts]
- **What is unit-tested** (strip-types safe): `prioritizeIssues` (all priority branches + owner filter
  + empty input), `qaFixOutputSchema` parse accept/reject (enum rejection for `testStatus`, nullable
  `blocker.reason`, `fixApproach` required fields), `clarificationSchema` batch-shape guard.
- **What is NOT unit-tested** (loads `@mastra/core`): the `qaFixAgent` construction and `createTool`
  wrappers — verified by `tsc --noEmit` + the **throwaway harness** (Task 5), never a committed spec.
  [Source: project memory — test-runner-strip-types-constraints]
- **Fixtures** (throwaway harness): a cloned-repo fixture in a temp dir containing a target story at
  `Ready for QA` status, a trivial source file + test, and a gate object with (a) at least one
  `high` severity `dev`-owned issue with a clear `suggested_action`, and (b) one issue with an
  ambiguous/vague `suggested_action` for the IV3 clarification check.

### Manual Testing Steps

This is a headless Mastra agent — "manual testing" is the throwaway harness run, not an app screen.

**Prerequisites**:
- Model credentials in `.env` for the chosen provider; `npm install` done.
- A cloned-repo fixture under a temp dir, e.g. `/tmp/syntact-fix-fixture/` containing: a story doc at
  `Ready for QA`, a trivial source file + failing/incomplete test, and a gate object (from a prior
  `qaStoryAgent` run or hand-crafted) with:
  - At least one `{ severity: 'high', suggested_owner: 'dev', suggested_action: '<clear action>' }` issue
  - One `{ suggested_action: 'consider caching OR optimize queries OR use CDN' }` issue for IV3

**Procedure** (throwaway harness, deleted after — do **not** commit):
1. Write `scratch-fix-harness.ts`: `createRunSandbox({ workingDir })`, `await sandbox.start()`, build
   a `requestContext` with `workingDir` = fixture clone **and** `sandbox` = the handle, inject the
   gate object in the prompt, call
   `await qaFixAgent.generate(prompt, { requestContext, structuredOutput: { schema: qaFixOutputSchema, jsonPromptInjection: true } })`,
   `const out = result.object`.
2. Run with `node --import tsx scratch-fix-harness.ts` (or `mastra dev` + Studio "QA Fix Agent").

**Verification Steps**:
- **AC1 / IV1**: → `out.filesModified.length ≥ 1`, `out.issuesAddressed` includes the ID of the
  high-severity issue; `out.testStatus` reflects the post-fix test run result.
- **AC2 / IV2**: instrument/observe the sandbox handle → fix commands and test runs are observable on
  `runRepoCommand` (sandbox `executeCommand`); the host process never execs repo code.
- **AC3 / IV3**: run against the **ambiguous-action** fixture → `out.clarifications.length ≥ 1`,
  each item shaped `{ question, header, options:[{label, description}] }`; **and**
  `out.blocker.halted === false` (agent applied the autonomous default — did not halt).
- **AC4**: confirm `out.fixApproach.chosen` is non-empty and `out.fixApproach.rationale` explains the
  decision; confirm no `AskUserQuestion`/suspend occurs in any run.

**Edge Cases / Key Risks**:
- **Host-exec leak** — code-fix and test commands must never run via host `child_process`; all repo
  commands go through `runRepoCommand` (NFR9). Verify in IV2.
- **Agent halts on ambiguity** — must NOT happen (D1 autonomous default); the agent picks and records
  an approach. `out.blocker.halted` MUST be `false` for ambiguous fixtures.
- **Gate written / modified** — the agent must never write or modify a `.gate.*.yml` file; gate
  ownership stays with `qaStoryAgent` (9.3).
- **Story ACs / Dev Notes overwritten** — writes must be confined to Tasks / Dev Agent Record / Status;
  the fixture story's AC and Dev Notes sections must be byte-for-byte unchanged after the fix run.
- **`suggested_owner !== 'dev'` items acted on** — the agent must skip `sm` and `po` items; only
  `dev`-owned issues produce code changes.

### Sequence

```yaml
title: qaFixAgent — ingest gate → prioritize → apply fixes → verify flow
type: flowchart
assumptions: >
  qaFixAgent runs one targeted-fix pass against the implemented story in the per-run clone
  (workingDir/FR21). It ingests the gate from the invocation context (provided by the caller,
  typically the output of the preceding qaStoryAgent run), prioritizes dev-owned top_issues[],
  applies targeted code fixes in the sandbox (runRepoCommand, NFR9), runs the post-fix test suite
  via runTestsTool, and returns a structured report. It always produces clarifications[] (for
  Step-2a ambiguity) and fixApproach (D1 autonomous recording) — suspension is Epic 13's concern.
  The per-cycle commit/push, report-exclusion, and QA re-review scheduling are deterministic
  Epic 10 concerns.
```

```mermaid
flowchart TD
    A["qaFixAgent.generate(gate + story context, requestContext{workingDir, sandbox})"] --> B["Read story status + locate artifacts<br/>(storyStatusTool / artifactVerificationTool / qaCycleTool, FR21 clone)"]
    B --> C["Ingest gate: top_issues[] + nfr_validation<br/>Filter to suggested_owner === 'dev'"]
    C --> D["prioritizeIssues() — deterministic order<br/>high → NFR FAIL → medium → NFR CONCERNS → low"]
    D --> E{"Fix-approach ambiguous?<br/>(vague / conflicting suggested_action)"}
    E -->|"yes"| F["D1: pick + record autonomous approach<br/>fixApproach.chosen + .rationale<br/>emit clarification[] (always)"]
    E -->|"no"| G["Apply fixes in priority order<br/>via runRepoCommand(sandbox) — NFR9"]
    F --> G
    G --> H["runTestsTool → post-fix testStatus<br/>(pass | fail | none)"]
    H --> I["result.object: { filesModified, issuesAddressed,<br/>testStatus, fixApproach, clarifications, blocker }"]
```

**Architectural assumptions**: the agent is a **pure reasoning node** — it reads the gate, applies
targeted code fixes in the per-run sandbox (NFR9), and reports; it holds **no** gate-write, tracker,
or commit tools (ADR 0001). Gate-file ownership stays with `qaStoryAgent` (9.3). The bounded QA loop,
per-cycle commit/push, and re-review scheduling are deterministic Epic 10 concerns.

### Rollback Plan

- **What to revert**: the additive `qaFixAgent` entry in `src/mastra/index.ts`; the new files under
  `agents/develop-story/qa-fix-output*` + `qa-fix-agent.ts` and any new tool file
  (`run-command-tool.ts` if introduced).
- **Revert steps**: revert the PR. No migration, no shared-state mutation, no DB change.
- **Impact of rollback**: the develop-story pipeline loses its QA-fix node (not yet wired into any
  workflow — global Epic 10 does that), so **zero** runtime impact on the live composition;
  `weatherAgent` and the existing scorers/store are untouched.
- **Rollback complexity**: **Simple** (revert PR). No database migration involved.

### Technical Constraints

- **Runtime/lang**: Node ≥ 22.13, native ESM, TypeScript `^6.0.3` strict, ES2022, `moduleResolution:
  bundler` → **no file extensions on relative imports**; `zod ^4.4.3` for all schemas.
  [Source: architecture/concepts/tech-stack.md]
- **Imports**: subpath imports (`@mastra/core/agent`, `@mastra/core/tools`,
  `@mastra/core/workspace`); **named exports** only. [Source: architecture/concepts/coding-standards.md#modules-imports]
- **NFR9 seam**: every target-repo command resolves through `runRepoCommand(sandbox, …)` reading
  `requestContext.get('sandbox')` — **never** host `node:child_process`/`execSync`. Throw if the
  sandbox handle is absent. [Source: src/mastra/workspace/develop-story/sandbox.ts]
- **FR21 seam**: every story/artifact read/write resolves through `repoRoot(requestContext)` — **never**
  `process.cwd()`; throw if `requestContext`/`workingDir` is absent.
  [Source: src/mastra/tools/develop-story/repo-root.ts]
- **ADR 0001**: the agent is a **pure reasoning node** — it applies fixes in the sandbox and reports;
  it holds **no** gate-write, tracker, or commit tools. Per-cycle commit/push stay deterministic (Epic
  10 wiring). [Source: docs/architecture/decisions/adr.0001.pipeline-lifecycle-and-side-effect-ownership.md]
- **Gate canon**: gate is consumed (never written) — `gate ∈ {PASS, CONCERNS, FAIL, WAIVED}`;
  `severity ∈ {low, medium, high}` only; `suggested_owner ∈ {dev, sm, po}`.
  [Source: .claude/skills/qa-gate/SKILL.md; story.9.3.qa-story-agent.md §Technical Constraints]
- **FR6 write surface**: agent story-document writes confined to Tasks / Dev Agent Record / Status;
  ACs / Dev Notes / Testing are **read-only** for this agent (same as developAgent 9.2).
  [Source: prd FR6; story.9.2.develop-agent.md §AC4]
- **Additive only**: `src/mastra/index.ts` registration must not alter existing entries (NFR5).
  [Source: architecture/concepts/coding-standards.md#registration]
- **Security**: no secrets in code/traces; the agent execs target-repo code **only** inside the sandbox
  (NFR9), never the host. [Source: prd NFR9]

## Dev Agent Record

**Start Date**: 2026-06-09
**Completion Date**: 2026-06-09

### Completion Notes

Built `qaFixAgent` — the develop-story pipeline's QA-fix reasoning node (action sibling of
`qaStoryAgent` 9.3). Follows the established 4-file shape of Stories 9.1–9.3: a pure
`@mastra/core`-free output core + spec (strip-types-safe), the `Agent` file (no spec — verified by
`tsc --noEmit` + throwaway harness), and an additive registration. All 4 ACs and IV1–IV4 verified.

**Implementation approach:**
- **`qa-fix-output.ts`** (pure, zod-only): `qaFixOutputSchema` (`filesModified`, `issuesAddressed`,
  `testStatus` enum, `fixApproach{chosen,rationale}`, `clarifications[]`, `blocker{halted,reason}`),
  `prioritizeIssues()` (5-band stable sort, dev-owner filter), `issueNfrDomain()` (id-prefix→NFR
  domain), local `clarificationSchema` + `isValidClarificationBatching()`.
- **`run-command-tool.ts`** (new tool): general sandbox-bound command seam (`runRepoCommand` wrapper).
- **`qa-fix-agent.ts`**: `new Agent` with `model: agentModelConfig`, ported qa-fix instructions
  (ingest gate → prioritise → fix via sandbox tools → verify), D1 autonomous default + clarifications
  contract encoded, FR6 write-surface + ADR 0001 (no gate-write/tracker/commit tools) constraints in
  the prompt. Schema re-exported for call-site `structuredOutput`.
- **`index.ts`**: additive `qaFixAgent` entry.

### Key Decisions & Deviations

1. **Task 2 — Option A (new `runCommandTool`).** `runTestsTool` only runs the repo's *test* command;
   the fix agent must also *modify* files in the clone. `runTestsTool` cannot do that, so Option B is
   insufficient. Added a thin `run-command-tool.ts` wrapping `runRepoCommand(sandbox, command, args)`
   for arbitrary sandbox-bound commands (NFR9). Confirmed live: the agent used it to rewrite `add.ts`
   inside the sandbox — no host `child_process`.

2. **`clarificationSchema` defined locally** (not imported from 9.1/9.3). Followed 9.3's
   `qa-gate-output.ts` precedent ("free of cross-agent runtime imports"). Three identical copies now
   exist (`review-output.ts`, `qa-gate-output.ts`, `qa-fix-output.ts`) — **consolidation noted for the
   wiring epic** in a code comment. Used the actual landed shape `options.min(2).max(4)` (the plan's
   `.min(1)` was stale relative to the shipped 9.1/9.3 schemas).

3. **`prioritizeIssues` domain matching corrected.** The plan's `issue.id.startsWith(d.substring(0,4))`
   is buggy — `"sec-1"` does not start with `"secu"`. Replaced with an explicit `issueNfrDomain()`
   prefix map (SEC-→security, PERF-→performance, REL-→reliability, MNT-/MAINT-→maintainability,
   case-insensitive) and a clean 5-band stable sort (high → NFR-FAIL → medium → NFR-CONCERNS → low),
   matching the source skill's order and the example lowercase ids (`sec-1`, `perf-1`).

4. **`structuredOutput` is a `.generate()` call-site option, not a constructor field** (per
   qa-story-agent NOTE 1). The constructor omits it; the schema is re-exported so Epic 10 callers pass
   `structuredOutput: { schema: qaFixOutputSchema, jsonPromptInjection: true }`.

5. **Caller `maxSteps` finding (for Epic 10 wiring).** With the default `maxSteps` (5) the agent was
   truncated mid-tool-loop (`finishReason: 'tool-calls'`, `result.object` undefined) — it makes ~7
   tool calls (status/artifact/context reads + edits + test run) before emitting the structured object.
   Callers MUST pass a sufficient `maxSteps` (harness used `25`) **and** `jsonPromptInjection: true`.
   This is a caller/wiring concern, not an agent-definition defect — analogous to the 9.1–9.3
   `jsonPromptInjection` IV finding.

### IV Verification (throwaway harness — live `gemini-2.5-flash`)

Fixture: a clone with a buggy `add()` (returns `a-b`), a failing `add.spec.ts`, a `Ready for QA`
story, and an injected `FAIL` gate (high-severity dev-owned `TEST-1`, ambiguous medium dev-owned
`MNT-1` with "improve error handling OR add input validation OR use a math library", and po-owned
`DOC-1`). Harness + fixture deleted after the run.

- **IV1** ✅ `filesModified=['add.ts']`, `issuesAddressed=['TEST-1','MNT-1']`, `fixApproach.chosen`
  non-empty, `testStatus='pass'` (post-fix). Priority order respected (TEST-1 high before MNT-1 medium).
- **IV2** ✅ All repo commands routed through `runCommandTool`/`runTestsTool`; `add.ts` was edited
  *inside the sandbox*; no host `child_process` for repo commands.
- **IV3** ✅ `clarifications.length=1` (the ambiguous MNT-1 error-handling question), `blocker.halted
  === false` — autonomous default applied (agent chose "input validation" and recorded it; did NOT halt).
- **AC owner filter** ✅ po-owned `DOC-1` was NOT addressed.
- **IV4** ✅ `tsc --noEmit` clean; `npm test` = **346/346** passing; `weatherAgent`/composition unchanged.

### File List

**Created:**
- `src/mastra/agents/develop-story/qa-fix-output.ts` — pure output core (schemas + `prioritizeIssues` + `issueNfrDomain`)
- `src/mastra/agents/develop-story/qa-fix-output.spec.ts` — node:test spec (17 tests)
- `src/mastra/agents/develop-story/qa-fix-agent.ts` — the `qaFixAgent` (`@mastra/core/agent`)
- `src/mastra/tools/develop-story/run-command-tool.ts` — sandbox-bound arbitrary-command tool (NFR9)

**Modified:**
- `src/mastra/index.ts` — additive `qaFixAgent` registration

### Debug Log

- Initial harness run: `result.object` undefined, `finishReason: 'tool-calls'` → root-caused to
  default `maxSteps=5` truncating the tool loop. Fixed by passing `maxSteps: 25` at the call site;
  re-run produced a fully schema-valid object with all IVs green. Documented as an Epic-10 caller note.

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

## QA Testing Results

**QA Status**: ✅ PASS
**QA Engineer**: QA Story Agent
**Testing Date**: 2026-06-09
**Quality Score**: 100/100
**Gate Decision**: PASS

### QA Report

- **Full Report**: [story.9.4.qa.1.qa-fix-agent.md](./story.9.4.qa.1.qa-fix-agent.md)
- **Gate File**: [story.9.4.gate.1.qa-fix-agent.yml](./story.9.4.gate.1.qa-fix-agent.yml)

### Test Coverage Summary

- **Acceptance Criteria Tested**: 4/4 (+ IV1–IV4 verified)
- **Tests Executed**: 346 (17 new in `qa-fix-output.spec.ts`)
- **Critical Issues**: 0
- **NFR Status**: Security: PASS, Performance: PASS, Reliability: PASS, Maintainability: PASS

### Key Findings

No critical issues identified. Two LOW non-blocking notes (deferred to wiring epic): consolidate the three identical `clarificationSchema` copies; Epic 10 callers must pass `jsonPromptInjection=true` + sufficient `maxSteps`.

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
| 2026-06-09 | 1.1     | Review fixes applied: structuredOutput call-site, result.object sync, jsonPromptInjection, agentModelConfig, Dev Agent Record stub | Review-Story |
| 2026-06-09 | 1.2     | Validate-and-apply pass (review.2): GO 9/10 — status promoted to Ready for Development | Review-Story |
| 2026-06-09 | 1.3     | Implemented qaFixAgent: qa-fix-output core + spec (17 tests), run-command-tool, qa-fix-agent, additive registration. IV1–IV4 verified (live harness + tsc + 346 tests). Status → Ready for Review | Dev Agent |
| 2026-06-09 | 1.4     | QA review (gate.1): PASS 100/100 — all ACs covered, IV1–IV4 verified, NFRs PASS. Status → Ready for Done | QA Story Agent |
| 2026-06-09 | 1.5     | DoD verified (dod.1): ACCEPTED — all criteria met. Status → accepted | Finalise |
