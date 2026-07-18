---
epic: epic.7.deterministic-tool-layer
epic_number: 7
story_number: 4
title: "QA-cycle counter + plan-freshness tools"
status: "accepted"
priority: "Medium"
prd_source: "prd.develop-story-workflow.md (relative Story 2.4)"
story_type: "backend / deterministic tool"
risk_level: "low"
estimated_effort_hours: 4
created: 2026-06-07
updated: 2026-06-08
completed_date: 2026-06-08
pr_number: 71
dependencies:
  - "story.6.2.phase-minus-1-provisioning"
github_issue: 66
---

# Story 7.4: QA-cycle counter + plan-freshness tools

| Field | Value |
|-------|-------|
| GitHub Issue | [#66](https://github.com/Gamaroff/syntact/issues/66) |
| Parent Epic | [#43](https://github.com/Gamaroff/syntact/issues/43) |

## Status

Accepted

**Review**: ✅ All review recommendations from `story.7.4.review.1.qa-cycle-plan-freshness-tools.md` implemented 2026-06-07

## Definition of Done - PASSED ✅

**Status:** ACCEPTED

All Definition of Done criteria have been verified:

✅ **Acceptance Criteria:** 6/6 met + IV1–IV3 (qa-cycle + plan-freshness cores, wrappers, specs)
✅ **Unit Tests:** 9 new co-located `node:test` cases; full suite 94/94 green
✅ **PR Review:** PR #71 → epic branch; QA gate PASS (100/100)
✅ **Type Check:** `tsc --noEmit` exit 0; `src/mastra/index.ts` unchanged (IV3)
✅ **Security Review:** PASS — read-only, FR21-rooted, no secrets/network/mutation
✅ **Maintainability:** PASS — relative-import-free cores, injectable readers, mirrors 7.1/7.2/7.3
⚠️ **Compliance:** N/A — headless backend tools (no UI/PII/payments)

**QA Gate**: [story.7.4.gate.1.qa-cycle-plan-freshness-tools.yml](./story.7.4.gate.1.qa-cycle-plan-freshness-tools.yml) — PASS
**Detailed Verification Log:** See [story.7.4.dod.1.qa-cycle-plan-freshness-tools.md](./story.7.4.dod.1.qa-cycle-plan-freshness-tools.md).

**Story marked as ACCEPTED on:** 2026-06-08

## Story

**As a** workflow author,
**I want** deterministic tools that reconstruct the QA cycle count and compare plan freshness,
**so that** the bounded QA loop and develop stage can gate on real artifact state rather than re-deriving it.

## Acceptance Criteria

1. **Given** a story directory under `state.workingDir` (the per-run clone) containing QA-cycle artifacts, **when** the QA-cycle counter runs, **then** it reconstructs the cycle count from the artifacts in the clone — counting the incrementing `{num}` in the CR6 `story.{epic}.{story}.qa.{num}.{name}.md` and `story.{epic}.{story}.gate.{num}.{name}.yml` artifact names — and returns `cycleCount` = the highest `{num}` observed across either type (`0` when none are present), plus the per-type latest/count signals (`qaLatest`, `qaCount`, `gateLatest`, `gateCount`).
2. **Given** a story directory with a (gappy or partial) multi-cycle artifact set — e.g. `qa.1` / `qa.2` / `gate.2` (no `gate.1`) — **when** the counter runs, **then** `cycleCount === 2`, `qaLatest === 2`, `qaCount === 2`, `gateLatest === 2`, `gateCount === 1` (the cycle signal is the **max `{num}`**, not the match count), and an empty / missing directory resolves `cycleCount === 0` with every latest `null` and every count `0` **without throwing**.
3. **Given** a story file and (optionally) a co-located plan file `story.{epic}.{story}.plan.{name}.md` under `state.workingDir`, **when** the plan-freshness tool runs, **then** it discovers the plan in the story directory by the CR6 plan pattern, compares plan vs story mtime, and returns `{ planExists, planFile, planMtimeMs, storyMtimeMs, isStale }` where `isStale === (planExists && planMtimeMs < storyMtimeMs)` — a plan **older** than the story is stale (FR6).
4. **Given** no plan file exists in the story directory, **when** the plan-freshness tool runs, **then** it returns `{ planExists: false, planFile: null, planMtimeMs: null, storyMtimeMs, isStale: false }` — a missing plan is **not** stale and is **not** an error (there is nothing to re-discover); a missing **story** file, by contrast, throws a clear `ToolError` (the story being processed must exist).
5. **Given** a still-stale plan, **when** the plan-freshness tool runs, **then** it simply reports `isStale: true` and **never loops, retries, or HALTs** — the single re-discovery retry and the "proceed-with-latest + log a warning" fallback (R3-22) are the **consuming develop-stage gate's** responsibility (global Epic 10), not this deterministic tool's; the tool is a pure comparator that exposes the staleness signal.
6. Both tools are rooted at the per-run clone via `repoRoot(requestContext)` (FR21); resolution is anchored at the clone, **never** the framework `process.cwd()` / `docs/`. Both are pure filesystem reads — no git, no network, no credential, no mutation — and add **no new dependency**: artifact `{num}`s are matched by reading the directory and testing basenames against the CR6 regexes, and mtimes are read with `node:fs` `statSync`.

**Integration Verification:**

- **IV1:** A fixture story directory with a multi-cycle artifact set (`qa.1` / `qa.2` / `gate.2`, plus a stray `gate.1.…md` with the **wrong** extension) resolves `cycleCount === 2`, `qaCount === 2`, `gateCount === 1` (the mistyped `.md` gate does not count), and an empty fixture resolves `cycleCount === 0` / all-`null` latest / all-`0` count — without throwing.
- **IV2:** Plan-freshness resolution is rooted at the clone and behaves per R3-22: a fixture where the plan mtime is **older** than the story returns `isStale: true`; a fixture where the plan is **newer** returns `isStale: false`; a fixture with **no plan** returns `{ planExists: false, isStale: false }`; and a **stale** fixture returns the staleness flag **without looping or throwing**. A missing story file throws `ToolError`.
- **IV3:** `tsc --noEmit` is clean; existing workflows / `weatherAgent` composition are unaffected (additive — no edit to `src/mastra/index.ts`).

**Rollback:** the tools are importable-only, read-only, and side-effect-free; undo is deleting their files. No state, migration, or `index.ts` change to reverse (see Rollback Plan).

## Tasks / Subtasks

> Detailed implementation guide: [story.7.4.plan.qa-cycle-plan-freshness-tools.md](story.7.4.plan.qa-cycle-plan-freshness-tools.md)

- [x] **Task 1: Core QA-cycle module — relative-import-free, injectable dir reader** (AC: 1, 2, 6)
  - [x] Create `src/mastra/tools/develop-story/qa-cycle.ts` with an injectable `DirReader` type (`(dir: string) => string[]`) defaulting to a `node:fs` `readdirSync` reader that returns `[]` on a missing directory (pre-work state = "nothing run yet", **not** an error) [Source: story.7.3.status-artifact-verification-tools.md#data-models--state (defaultDirReader pattern); src/mastra/workflows/develop-story/steps/rematerialize-gate-step.ts:14-18 (injectable-runner pattern)]
  - [x] Implement a local CR6 `{num}` matcher for the two cycle-bearing types only — `qa`→`md`, `gate`→`yml` — building `^story\.{epic}\.{story}\.{type}\.(\d+)\..+\.{ext}$` with `epic`/`story` regex-escaped (mirrors 7.3's `artifactRegex`; **restated locally**, not imported, to keep the core relative-import-free for type-stripping — same rationale 7.3 uses for its per-module `ArtifactToolError`) [Source: docs/development/naming-conventions.md#story-artifact-naming-complete-canonical-pattern; story.7.3.status-artifact-verification-tools.md#testing-requirements (type-stripping constraint)]
  - [x] Implement `qaCycleCount({ storyDirAbs, epic, story, readDir })` → reads the directory, matches qa/gate basenames, and returns `{ cycleCount, qaLatest, qaCount, gateLatest, gateCount }` where `cycleCount = max(qaLatest ?? 0, gateLatest ?? 0)` and each `*Latest` is the max captured `{num}` (`null` when none); an empty/missing dir resolves `cycleCount: 0`, latest `null`, count `0` [Source: epic.7.deterministic-tool-layer.md#story-74-qa-cycle-counter--plan-freshness-tools]
  - [x] Keep `qa-cycle.ts` relative-import-free (`node:fs` / `node:path` only; no cross-module relative import) so `--experimental-strip-types` holds [Source: story.7.3.status-artifact-verification-tools.md#testing-requirements]
- [x] **Task 2: Core plan-freshness module — relative-import-free, injectable dir + stat readers** (AC: 3, 4, 5, 6)
  - [x] Create `src/mastra/tools/develop-story/plan-freshness.ts` exporting a local `ToolError extends Error` (define locally — no cross-import) and injectable `DirReader` + `StatReader` types (`StatReader = (file: string) => { mtimeMs: number }`) defaulting over `node:fs` `readdirSync` / `statSync` [Source: src/mastra/tools/develop-story/auth/git-auth.ts:4-7 (local error class); docs/prd/.../stories/story.6.6.cleanup-orphan-gc/story.6.6.cleanup-orphan-gc.md#testing-requirements (injected stat/now mtime pattern)]
  - [x] Implement `findPlanFile({ storyDirAbs, epic, story, readDir })` matching `^story\.{epic}\.{story}\.plan\..+\.md$` — returns the first matching basename or `null` when none (multiple matches: pick the lexicographically last so the freshest descriptive name wins, and document the edge case) [Source: docs/development/naming-conventions.md#story-files; existing story.7.3.plan.status-artifact-verification-tools.md (plan filename shape)]
  - [x] Implement `comparePlanFreshness({ storyDirAbs, storyFileAbs, epic, story, readDir, statFile })` → stat the story file (a missing story file throws `ToolError`); discover the plan; if none, return `{ planExists:false, planFile:null, planMtimeMs:null, storyMtimeMs, isStale:false }`; else stat the plan and return `isStale = planMtimeMs < storyMtimeMs` (equal ⇒ fresh) [Source: prd.develop-story-workflow.md#FR6 (plan older than story ⇒ stale); epic.7.deterministic-tool-layer.md#story-74-qa-cycle-counter--plan-freshness-tools]
  - [x] **No loop, no retry, no HALT in the tool** — it reports `isStale` only; the single re-discovery retry + proceed-with-latest + warn is the Epic 10 consumer's job (R3-22) [Source: prd.develop-story-workflow.review.3.skill-alignment-audit.md:320-326; prd.develop-story-workflow.md#FR6]
- [x] **Task 3: createTool wrappers (tsc-only, wire the real seam)** (AC: 1, 3, 6)
  - [x] Create `src/mastra/tools/develop-story/qa-cycle-tool.ts` exporting `qaCycleTool = createTool({ id: 'count-qa-cycles', ... })` with zod `inputSchema` (`epic`, `story`, `storyDir` — path relative to clone) and `outputSchema` (`storyDir`, `cycleCount`, `qaLatest` nullable, `qaCount`, `gateLatest` nullable, `gateCount`); in `execute`, **first guard `if (!requestContext) throw new Error('qaCycleTool: requestContext missing — cannot resolve the per-run clone (FR21)')`** (mirror 7.1/7.2/7.3 wrappers exactly), then resolve the clone via `repoRoot(requestContext)`, `path.join(repoRoot, storyDir)`, and delegate to `qaCycleCount` with the default reader [Source: src/mastra/tools/develop-story/story-status-tool.ts:22-26 (two-arg execute + requestContext guard); src/mastra/tools/develop-story/repo-root.ts:18-28; story.7.3.status-artifact-verification-tools.md#api--tool-specification]
  - [x] Create `src/mastra/tools/develop-story/plan-freshness-tool.ts` exporting `planFreshnessTool = createTool({ id: 'check-plan-freshness', ... })` with zod `inputSchema` (`epic`, `story`, `storyFile` — path relative to clone) and `outputSchema` (`storyFile`, `planFile` nullable, `planExists`, `planMtimeMs` nullable, `storyMtimeMs`, `isStale`); in `execute`, **first guard `if (!requestContext) throw new Error('planFreshnessTool: requestContext missing — cannot resolve the per-run clone (FR21)')`** (mirror 7.1/7.2/7.3 wrappers exactly), then resolve via `repoRoot`, derive `storyDirAbs = path.dirname(storyFileAbs)`, delegate to `comparePlanFreshness` [Source: src/mastra/tools/develop-story/branch-tool.ts:31-35 (two-arg execute + requestContext guard); src/mastra/tools/develop-story/repo-root.ts:18-28]
  - [x] Wrappers use **extension-less** relative imports (`./qa-cycle`, `./plan-freshness`, `./repo-root`) per the `moduleResolution: bundler` rule; only spec files use `.ts` extensions [Source: docs/architecture/concepts/coding-standards.md#modules--imports]
- [x] **Task 4: Co-located unit tests (`node:test`)** (AC: 1-5; IV1, IV2)
  - [x] Create `src/mastra/tools/develop-story/qa-cycle.spec.ts` — drive `qaCycleCount` with an injected `readDir` returning a multi-cycle listing (`story.7.4.qa.1.x.md`, `.qa.2.x.md`, `.gate.2.x.yml`, plus `.gate.1.x.md` wrong-ext and an `unrelated.txt`) → assert `cycleCount===2`, `qaCount===2`, `qaLatest===2`, `gateCount===1` (mistyped `.md` gate excluded), `gateLatest===2`; and with an empty listing → `cycleCount===0`, all latest `null`, all count `0` (IV1) [Source: src/mastra/tools/develop-story/repo-root.spec.ts:1-3 (node:test + `.ts` import); story.7.3.plan.status-artifact-verification-tools.md#task-5-co-located-specs]
  - [x] Create `src/mastra/tools/develop-story/plan-freshness.spec.ts` — drive `comparePlanFreshness` with an injected `readDir` (plan present/absent) + injected `statFile` returning fixed `mtimeMs`: plan older than story → `isStale:true`; plan newer → `isStale:false`; equal → `isStale:false`; no plan → `{ planExists:false, isStale:false }`; a `statFile` that throws on the **story** path → `ToolError` (IV2 / AC4) [Source: docs/prd/.../stories/story.6.6.cleanup-orphan-gc/story.6.6.cleanup-orphan-gc.md#testing-requirements (injected stat); src/mastra/tools/develop-story/repo-root.spec.ts:15-23 (throws assertion)]
  - [x] Import each SUT with the `.ts` extension (`from './qa-cycle.ts'`, `from './plan-freshness.ts'`) per the type-stripping spec convention [Source: src/mastra/tools/develop-story/repo-root.spec.ts:3]
- [x] **Task 5: Verification** (AC: 1-6; IV3)
  - [x] Run `npm test` (all specs green, including the two new suites) and `./node_modules/.bin/tsc --noEmit` (exit 0); confirm `git status src/mastra/index.ts` shows no change

## Dev Notes

### Previous Story Insights

This is the **fourth story of Epic 7**; Stories 7.1 (branch tool), 7.2 (commit & push), and 7.3 (status & artifact-verification) establish the module/wrapper split this story repeats exactly. Carry these decisions forward:

- **Module split (mirror 7.1 / 7.2 / 7.3):** logic lives in bare-named, relative-import-free modules (`qa-cycle.ts`, `plan-freshness.ts`) each with a co-located `node:test` spec; thin `createTool` wrappers (`qa-cycle-tool.ts`, `plan-freshness-tool.ts`, tsc-only) wire `repoRoot` + the default readers. The wrappers are **not** unit-tested under `node:test` (they import `@mastra/core` + relative `repo-root`); they are covered by `tsc --noEmit` only [Source: story.7.3.status-artifact-verification-tools.md#previous-story-insights].
- **Re-rooting seam (reuse, do not re-implement):** `repoRoot(requestContext)` is the single FR21 seam. Resolve `workingDir` through it; never read `requestContext.get('workingDir')` independently or touch `process.cwd()` [Source: src/mastra/tools/develop-story/repo-root.ts:18-28].
- **Injectable readers for testability:** 7.1/7.2 inject the git runner; 7.3 injects a filesystem `DirReader`/`FileReader`; this story injects `DirReader` (for `readdirSync`) **and** a `StatReader` (for `statSync` mtimes) — the same pattern (default impl over `node:` builtins, overridable in the spec) keeps the cores pure and the specs hermetic (no temp dirs, no real clock) [Source: src/mastra/workflows/develop-story/steps/rematerialize-gate-step.ts:14-18; story.6.6.cleanup-orphan-gc.md#testing-requirements].
- **`@mastra/core@1.38.0` signature:** `execute` receives validated input as the first arg and the request context on the second (`execute: async ({ … }, { requestContext }) => …`) — see the develop-story sibling wrappers for the real two-arg shape, **not** `weather-tool.ts` (its minimal example uses the single-arg form `({ location }) =>` and does not exercise `requestContext`). Coding-standards already pins `1.38.0` — **verify the API shape against the lockfile, not memory** [Source: src/mastra/tools/develop-story/story-status-tool.ts:22-26; src/mastra/tools/develop-story/branch-tool.ts:31-35; docs/architecture/concepts/coding-standards.md (anti-patterns)].
- **No new dependency:** the codebase ships no YAML parser and no extra fs helper (only `@mastra/*` + `zod`); read the directory with `node:fs` `readdirSync` and mtimes with `statSync` [Source: package.json#dependencies].

### Relationship to Story 7.3 (deliberately self-contained, not coupled)

Story 7.3 ships `artifacts.ts` with `verifyArtifacts` / `artifactRegex`, which already compute `qa`/`gate` `latestNum` + `count` for the **full** review/qa/gate/dod set. This story **does not import** that module. The reasons are deliberate and align with the epic, not an oversight:

- **Epic design:** the epic positions the five tools as **independent parallel siblings** with "no story depends on a [sibling] story" — only on Epic 6 provisioning [Source: epic.7.deterministic-tool-layer.md#stories-breakdown (No Forward Dependencies); #story-flow]. Re-using 7.3's core would couple 7.4 to 7.3's not-yet-merged file in a parallel-worktree build.
- **Type-stripping constraint:** a relative-import-free core **cannot** import a sibling core — `--experimental-strip-types` requires `.ts` extensions on relative imports, which `tsc` (bundler resolution) rejects; this is exactly why 7.3 re-declares `ArtifactToolError` per-module rather than sharing it [Source: story.7.3.status-artifact-verification-tools.md#testing-requirements].
- **Scope:** 7.4 needs **only** `qa`+`gate` (the cycle-bearing types), not the full four-type report. The local matcher is ~8 lines mirroring 7.3's `artifactRegex` shape — a small, intentional restatement consistent with the codebase's per-module-local convention, not duplicated business logic.

The cycle counter is therefore a focused superset-of-need-no-more: it reports the QA loop's current iteration index for the bounded-loop / skip gate (global Epic 10).

### Data Models / State

- This story ships **importable read-only tools only** and does **not** edit `state.ts`. The develop-story `state.ts` is a documented **partial port** ("Later stories extend this schema additively"); it carries `workingDir` (the re-rooting anchor) but no cycle/freshness result fields yet. The consuming control-flow epic (global **Epic 10**) wires these tools' outputs into the bounded QA loop and the develop stage's plan-freshness gate [Source: src/mastra/workflows/develop-story/state.ts:3-5,18].
- **CR6 canonical artifact pattern** — the shape this story matches against (cycle-bearing subset) [Source: docs/development/naming-conventions.md#story-artifact-naming-complete-canonical-pattern]:

  ```
  story.{epic}.{story}.{type}.{num}.{name}.{ext}
  ```

  | Type segment   | Extension | Cycle meaning |
  | -------------- | --------- | ------------- |
  | `.qa.{num}.`   | `.md`     | QA review report for cycle `{num}` (qa-review) |
  | `.gate.{num}.` | `.yml`    | Quality-gate decision for cycle `{num}` (PASS/FAIL/CONCERNS) |

  `{num}` starts at 1 and increments per QA re-run; a cycle normally produces a matched `qa.{num}` + `gate.{num}` pair, but mid-cycle a `qa.{num}` may exist before its `gate.{num}`. The **cycle count is the max `{num}` across either type** — the highest cycle that has produced *any* artifact — so a partial final cycle still counts. `count` (number of matches) is a secondary signal; `cycleCount`/`latestNum` is the loop's iteration index [Source: docs/development/naming-conventions.md#example--full-lifecycle-for-story-3121; epic.7.deterministic-tool-layer.md#story-74-qa-cycle-counter--plan-freshness-tools].

- **Plan filename** — discovered by the CR6 plan pattern in the story directory [Source: docs/development/naming-conventions.md#story-files; existing `story.7.3.plan.status-artifact-verification-tools.md`]:

  ```
  story.{epic}.{story}.plan.{name}.md
  ```

  Freshness is `plan mtime < story mtime ⇒ stale` (FR6: "a stale plan (plan older than the story file)"). Mtime, not content hash — the develop stage only needs "was the plan written before the story changed under it" [Source: prd.develop-story-workflow.md#FR6].

### API / Tool Specification

`createTool` shape (canonical minimal form is `weather-tool.ts`) [Source: src/mastra/tools/weather-tool.ts:4-21; docs/architecture/concepts/coding-standards.md#tools]:

```ts
export const qaCycleTool = createTool({
  id: 'count-qa-cycles',
  description:
    "Reconstruct the QA cycle count from a story's .qa.{num}/.gate.{num} CR6 artifacts in the per-run clone, for the bounded QA loop / skip gate.",
  inputSchema: z.object({
    epic: z.string().describe('Epic number segment, e.g. "7"'),
    story: z.string().describe('Story number segment, e.g. "4"'),
    storyDir: z.string().describe('Story directory path RELATIVE to the clone root (where artifacts co-locate)'),
  }),
  outputSchema: z.object({
    storyDir: z.string(),
    cycleCount: z.number().int().describe('Highest {num} across qa/gate artifacts; 0 when none'),
    qaLatest: z.number().int().nullable(),
    qaCount: z.number().int(),
    gateLatest: z.number().int().nullable(),
    gateCount: z.number().int(),
  }),
  execute: async ({ epic, story, storyDir }, { requestContext }) => { /* guard !requestContext (mirror 7.1-7.3); repoRoot, join, qaCycleCount */ },
});

export const planFreshnessTool = createTool({
  id: 'check-plan-freshness',
  description:
    "Compare a story's plan vs story mtime (plan older ⇒ stale, FR6), rooted at the per-run clone. Pure comparator — reports isStale only; the retry + proceed-with-latest fallback (R3-22) is the develop-stage gate's job.",
  inputSchema: z.object({
    epic: z.string().describe('Epic number segment, e.g. "7"'),
    story: z.string().describe('Story number segment, e.g. "4"'),
    storyFile: z.string().describe('Story document path RELATIVE to the clone root'),
  }),
  outputSchema: z.object({
    storyFile: z.string(),
    planFile: z.string().nullable().describe('Discovered plan basename, or null when none present'),
    planExists: z.boolean(),
    planMtimeMs: z.number().nullable(),
    storyMtimeMs: z.number(),
    isStale: z.boolean().describe('planExists && plan older than story; false when no plan'),
  }),
  execute: async ({ epic, story, storyFile }, { requestContext }) => { /* guard !requestContext (mirror 7.1-7.3); repoRoot, join, dirname, comparePlanFreshness */ },
});
```

- Throw a local `ToolError` (a plain `Error` subclass) with a clear message on a missing **story** file (plan-freshness tool); a missing plan or a missing/empty artifact directory is **not** an error (counter resolves `cycleCount:0`; freshness resolves `isStale:false`) [Source: docs/architecture/concepts/coding-standards.md#tools; src/mastra/tools/develop-story/auth/git-auth.ts:4-7,26-31].

### Flow

```yaml
title: Story 7.4 — QA-cycle counter + plan-freshness tools
type: flowchart
assumptions: >
  workingDir is a present clone (Epic 6 Phase -1 ran). storyDir / storyFile are
  paths RELATIVE to the clone root, supplied by the control-flow caller. Both
  tools are pure read-only filesystem operations — no git, no network, no
  credential, no mutation. A missing artifact directory yields cycleCount 0; a
  missing plan yields isStale false; a missing story file (freshness tool) throws
  ToolError. The R3-22 retry/proceed-with-latest+warn loop belongs to the Epic 10
  consumer, not these tools.
```

```mermaid
flowchart TD
    A["tool.execute(input)"] --> B["repoRoot(requestContext) → cloneRoot"]
    B --> C{"which tool?"}

    C -- "count-qa-cycles" --> D["path.join(cloneRoot, storyDir)"]
    D --> E["readDir(dir) — missing/empty ⇒ []"]
    E --> F["match basenames: qa·md / gate·yml<br/>capture {num}"]
    F --> G["cycleCount = max(qaLatest, gateLatest, 0)<br/>return { cycleCount, qa*, gate* }"]

    C -- "check-plan-freshness" --> H["path.join(cloneRoot, storyFile)<br/>storyDirAbs = dirname"]
    H --> I{"story file stat ok?"}
    I -- no --> X["throw ToolError (AC4)"]
    I -- yes --> J["findPlanFile(storyDirAbs) via CR6 plan regex"]
    J --> K{"plan found?"}
    K -- no --> L["return { planExists:false, isStale:false }"]
    K -- yes --> M["stat plan mtime"]
    M --> N["isStale = planMtimeMs < storyMtimeMs<br/>return { planExists:true, isStale }"]
```

**Architectural assumptions:** Both tools are read-only and side-effect-free, so they are safe to call from the QA loop / develop gate before any mutation and idempotent on re-run. The freshness tool deliberately treats a missing plan as "fresh" (`isStale:false`) — there is nothing to re-discover — and never implements the R3-22 retry itself; it surfaces the staleness signal and the consuming Epic 10 develop-stage gate owns the single re-run + proceed-with-latest + warn decision.

### File Locations

[Source: docs/architecture/concepts/source-tree.md#where-things-go; existing `src/mastra/tools/develop-story/` layout; story.7.3.status-artifact-verification-tools.md#file-locations]

- `src/mastra/tools/develop-story/qa-cycle.ts` — core cycle-count logic (relative-import-free, injectable `DirReader`, local CR6 qa/gate matcher, `qaCycleCount`)
- `src/mastra/tools/develop-story/qa-cycle.spec.ts` — co-located `node:test` suite
- `src/mastra/tools/develop-story/qa-cycle-tool.ts` — thin `createTool` wrapper (tsc-only; wires `repoRoot` + default reader)
- `src/mastra/tools/develop-story/plan-freshness.ts` — core freshness logic (relative-import-free, injectable `DirReader` + `StatReader`, `findPlanFile`, `comparePlanFreshness`, local `ToolError`)
- `src/mastra/tools/develop-story/plan-freshness.spec.ts` — co-located `node:test` suite
- `src/mastra/tools/develop-story/plan-freshness-tool.ts` — thin `createTool` wrapper (tsc-only; wires `repoRoot` + default readers)
- **No change** to `src/mastra/index.ts` (wiring deferred to Epic 10)

> **Naming note:** matches the 7.1 / 7.2 / 7.3 convention — logic in bare-named modules (`qa-cycle.ts`, `plan-freshness.ts`), the `createTool` exports in `*-tool.ts` to make the tool boundary explicit. Mirrors the source-tree rule "a tool → `src/mastra/tools/<name>-tool.ts`".

### Testing Requirements

[Source: package.json#scripts.test; src/mastra/tools/develop-story/repo-root.spec.ts; story.7.3.status-artifact-verification-tools.md#testing-requirements]

- **Runner:** `npm test` → `node --experimental-strip-types --test "src/**/*.spec.ts"`. No Jest/Vitest — Node's native test runner only.
- **Co-location:** `qa-cycle.spec.ts` beside `qa-cycle.ts`, `plan-freshness.spec.ts` beside `plan-freshness.ts`; import each SUT with the `.ts` extension (`from './qa-cycle.ts'`, `from './plan-freshness.ts'`).
- **Type-stripping constraint:** because the specs run under `--experimental-strip-types`, `qa-cycle.ts` and `plan-freshness.ts` must stay relative-import-free (inject the readers, define `ToolError` locally, `node:` builtins only). Do **not** unit-test the `*-tool.ts` wrappers under `node:test` (they import `@mastra/core` + relative `repo-root`); they are covered by `tsc --noEmit` only.
- **Fixtures — prefer injected readers (no real disk needed):** drive `qaCycleCount` with an injected `DirReader` returning a fixed basename list, and `comparePlanFreshness` with an injected `DirReader` + `StatReader` returning fixed `mtimeMs` values — fully hermetic, no temp dirs, no real clock. Assert: multi-cycle counts incl. wrong-ext exclusion + empty all-zero (IV1); plan older/newer/equal/absent staleness + missing-story throw (IV2 / AC3-5).

### Manual Testing Steps

This is a headless deterministic tool pair (no UI). "Manual" verification is a scratch-fixture run of the cores.

**Prerequisites:** Node ≥22.13, repo deps installed (`npm ci`).

**Verification Steps (scratch fixture):**
1. Create a temp story dir with a multi-cycle set:
   `d=$(mktemp -d); : > "$d/story.7.4.qa.1.x.md"; : > "$d/story.7.4.qa.2.x.md"; : > "$d/story.7.4.gate.2.x.yml"; : > "$d/story.7.4.gate.1.x.md"  # wrong ext`
2. **AC1/AC2 (multi-cycle):** call `qaCycleCount({ storyDirAbs: d, epic: '7', story: '4' })` → expect `cycleCount===2`, `qaCount===2`, `qaLatest===2`, `gateCount===1` (the `.md` gate excluded), `gateLatest===2`.
3. **AC2 (empty):** call against an empty `mktemp -d` → `cycleCount===0`, every latest `null`, every count `0`; no throw.
4. **AC3 (stale plan):** create `story.7.4.plan.x.md` then (a beat later) `touch` the story file so the story is newer; call `comparePlanFreshness` → `isStale===true`.
5. **AC3 (fresh plan):** `touch` the plan after the story → `isStale===false`.
6. **AC4 (no plan):** call against a dir with only the story file → `{ planExists:false, planFile:null, isStale:false }`; no throw.
7. **AC4 (missing story):** call `comparePlanFreshness` with a `storyFileAbs` that does not exist → throws `ToolError`.

**Edge Cases / Key Risks:**
- Running against the framework cwd / `docs/` instead of the clone (guard: only `repoRoot(requestContext)` + `path.join`/`path.dirname` supply the absolute base; no `process.cwd()`; inputs are clone-relative).
- A `gate` written with the wrong extension (`.md` instead of `.yml`) must **not** count toward the cycle — the regex pins `gate`→`yml` (and `qa`→`md`) so a mistyped artifact does not inflate `cycleCount`.
- Gappy `{num}` (e.g. only `qa.2`, no `qa.1`): `cycleCount` is the **max** found, so a partial final cycle still counts; `count` (number of matches) is the secondary signal — document that `cycleCount`/`latestNum`, not `count`, is the loop's iteration index.
- Plan vs story with **equal** mtime: treated as fresh (`isStale:false`) — only a strictly older plan is stale.
- The tool **must not** implement the R3-22 retry loop — surfacing `isStale:true` once is correct; re-discovery + proceed-with-latest + warn is the Epic 10 consumer's contract.

### Rollback Plan

- **What to revert:** the six new files (`qa-cycle.ts`, `qa-cycle.spec.ts`, `qa-cycle-tool.ts`, `plan-freshness.ts`, `plan-freshness.spec.ts`, `plan-freshness-tool.ts`). No shared state, no migration, no `index.ts` change.
- **Revert steps:** `git revert` / delete the PR; remove the six files.
- **Impact of rollback:** the develop-story spine loses its deterministic QA-cycle count and plan-freshness signals until re-added; the bounded QA loop (Epic 10) cannot read the real cycle index and the develop stage cannot gate on plan staleness. No existing feature regresses (the tools are un-wired and read-only).
- **Rollback complexity:** Simple — the tools are additive, read-only, and side-effect-free; there is nothing mutated to undo.

### Technical Constraints

[Source: docs/architecture/concepts/tech-stack.md; coding-standards.md]

- **Runtime/Lang:** Node ≥22.13, native ESM, TypeScript `strict`, ES2022, `moduleResolution: bundler` — relative imports **without** extensions in app code (`qa-cycle-tool.ts` imports `./qa-cycle`, `./repo-root`); spec files use the `.ts` extension.
- **Schemas:** `zod ^4` `inputSchema` + `outputSchema` on each tool, every field `.describe(...)`d.
- **Exports:** named exports only; no default exports; no CommonJS.
- **Read-only / no secrets:** these tools perform pure filesystem reads — no git, no network, no credential, no mutation; nothing to scrub or log.
- **No new dependency:** the directory is read with `node:fs` `readdirSync`, mtimes with `statSync` [Source: package.json#dependencies; epic.7 §Technology stack].
- **Verify API shape against the lockfile** (`@mastra/core` → `1.38.0`), not memory [Source: docs/architecture/concepts/coding-standards.md (anti-patterns)].

## Testing

- Co-located `qa-cycle.spec.ts` and `plan-freshness.spec.ts` using `node:test` + `node:assert/strict`, run via `npm test`.
- Injected-reader fixtures (no network, no real disk, no real clock); assert cycle counts/latest/count for multi-cycle, wrong-ext, and empty listings (IV1); plan older/newer/equal/absent staleness and the missing-story throw (IV2 / AC3-5).
- `./node_modules/.bin/tsc --noEmit` must exit 0 (covers the `createTool` wrappers).
- `git status src/mastra/index.ts` must show no change (IV3).

## QA Handoff

**Completed**: 2026-06-08
**Developer**: develop-story pipeline (Opus 4.8)
**Branch**: feature/story.7.4.qa-cycle-plan-freshness-tools
**PR**: [pending — created in Step 4]

### Summary of Changes

Implemented the two read-only deterministic tools per the co-located plan, following the Epic 7 module + wrapper + spec split (mirrors 7.1/7.2/7.3). Six new files, all under `src/mastra/tools/develop-story/`; **no change to `src/mastra/index.ts`** (wiring deferred to Epic 10 — IV3).

**File List (created):**
- `src/mastra/tools/develop-story/qa-cycle.ts` — core cycle counter. `qaCycleCount({ storyDirAbs, epic, story, readDir })` scans the directory for `qa.{num}.…md` / `gate.{num}.…yml` CR6 basenames (local regex, qa→md / gate→yml pinned), returns `{ cycleCount, qaLatest, qaCount, gateLatest, gateCount }` where `cycleCount = max(qaLatest ?? 0, gateLatest ?? 0)`. Injectable `DirReader` defaults to a `readdirSync` reader that returns `[]` on a missing dir.
- `src/mastra/tools/develop-story/qa-cycle.spec.ts` — 3 `node:test` cases (multi-cycle + wrong-ext exclusion, empty all-zero, partial-final-cycle max).
- `src/mastra/tools/develop-story/qa-cycle-tool.ts` — `qaCycleTool` (`id: count-qa-cycles`) createTool wrapper; `requestContext` guard then `repoRoot` + `path.join`.
- `src/mastra/tools/develop-story/plan-freshness.ts` — core comparator. `comparePlanFreshness(...)` stats the story (missing story ⇒ local `ToolError`), discovers the plan via the CR6 plan regex (`findPlanFile`, lexicographically-last on multiple), returns `{ planFile, planExists, planMtimeMs, storyMtimeMs, isStale }` with `isStale = planMtimeMs < storyMtimeMs` (equal ⇒ fresh; no plan ⇒ `isStale:false`). Injectable `DirReader` + `StatReader`. No retry/loop/HALT (R3-22 belongs to Epic 10).
- `src/mastra/tools/develop-story/plan-freshness.spec.ts` — 6 `node:test` cases (older/newer/equal staleness, no-plan, missing-story throw, no-match discovery).
- `src/mastra/tools/develop-story/plan-freshness-tool.ts` — `planFreshnessTool` (`id: check-plan-freshness`) createTool wrapper; `requestContext` guard then `repoRoot` + `path.join` + `path.dirname`.

**Implementation decisions:**
- Cores are relative-import-free (`node:fs` / `node:path` only, local `ToolError`) so the specs run under `--experimental-strip-types`; the qa/gate matcher is restated locally rather than imported from 7.3's `artifacts.ts` (epic-design + type-stripping rationale, per the story's "Relationship to Story 7.3" note).
- `plan-freshness.ts` uses `path.join` for the plan path (plan note's preference) — still `node:`-only / relative-import-free.
- Verified the `@mastra/core@1.38.0` two-arg `execute({ … }, { requestContext })` shape against the live `story-status-tool.ts` sibling, not memory.

### Testing Instructions for QA

1. `npm test` → all specs green, including `qa-cycle.spec.ts` (3) and `plan-freshness.spec.ts` (6). Full suite observed **94/94 passing**.
2. `./node_modules/.bin/tsc --noEmit` → exit 0 (covers the two createTool wrappers).
3. `git status src/mastra/index.ts` → no change (IV3).
4. Optional scratch-fixture run per the story's "Manual Testing Steps" (multi-cycle dir, empty dir, stale/fresh/absent plan, missing story throw).

### Areas Requiring Special Attention

- **Wrong-extension exclusion (IV1):** a `gate.{num}` written as `.md` (not `.yml`) must not count toward `cycleCount`/`gateCount` — the regex pins gate→yml. Covered by the multi-cycle spec.
- **`cycleCount` is the max `{num}`, not the match count** — a gappy/partial final cycle (e.g. `qa.3` without `gate.3`) still yields `cycleCount===3`.
- **Equal mtime is fresh** — only a strictly older plan is stale.
- **FR21 rooting:** both wrappers resolve only via `repoRoot(requestContext)` + `path` join/dirname — never `process.cwd()`.

### Known Limitations

- Tools are importable-only and un-wired; the QA-cycle/plan-freshness outputs are consumed by the Epic 10 control-flow layer (not part of this story). The wrappers are covered by `tsc` only (not `node:test`), as they import `@mastra/core`.

### QA Prerequisites Checklist

- [x] All acceptance criteria implemented
- [x] Unit tests written and passing (9 new; 94/94 suite green)
- [x] Integration tests passing (if applicable) — N/A (read-only deterministic tools; IV1–IV3 covered by unit specs + tsc)
- [ ] Code review completed and approved
- [ ] PR merged to develop branch
- [x] No console.log statements or debugging code left in
- [ ] CI/CD pipeline passing

## QA Testing Results

**QA Status**: ✅ PASS
**QA Engineer**: QA Engineer (develop-story pipeline, cycle 1)
**Testing Date**: 2026-06-08
**Quality Score**: 100/100
**Gate Decision**: PASS

### QA Report

- **Full Report**: [story.7.4.qa.1.qa-cycle-plan-freshness-tools.md](./story.7.4.qa.1.qa-cycle-plan-freshness-tools.md)
- **Gate File**: [story.7.4.gate.1.qa-cycle-plan-freshness-tools.yml](./story.7.4.gate.1.qa-cycle-plan-freshness-tools.yml)

### Test Coverage Summary

- **Acceptance Criteria Tested**: 6/6 (+ IV1–IV3)
- **Tests Executed**: 9 new (full suite 94/94 green)
- **Critical Issues**: 0
- **NFR Status**: Security: PASS, Performance: PASS, Reliability: PASS, Maintainability: PASS

### Key Findings

No critical issues identified. Complete AC + IV coverage; `tsc --noEmit` clean; `src/mastra/index.ts` unchanged (IV3). Read-only, FR21-rooted, no new dependency.

## Bug Reports

### Open Bugs

[No open bugs]

### In QA Verification

[No bugs in verification]

### Closed Bugs

[No closed bugs]

## Change Log

| Date       | Version | Description                            | Author   |
| ---------- | ------- | -------------------------------------- | -------- |
| 2026-06-07 | 1.0     | Initial draft created by Scrum Master  | SM Agent |
| 2026-06-07 | 1.1     | Review fixes: re-point two-arg `execute` citation to develop-story siblings, add `requestContext` guard to wrappers (story + plan), correct stale `1.36.0`→`1.38.0` premise | Review-Story |
| 2026-06-07 | 1.2     | Review passed (9/10, READY TO IMPLEMENT) — status promoted Draft → Ready for Development | Review-Story |
| 2026-06-08 | 1.3     | Implemented all 6 files (qa-cycle + plan-freshness cores, wrappers, specs); 94/94 tests green, tsc clean, index.ts unchanged. Status → Ready for Review | develop-story |
