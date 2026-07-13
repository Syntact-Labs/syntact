---
id: task.67
title: "Closed-loop e2e: turn diff Findings into advisory draft task-doc stubs feeding the create-task → develop-task cycle"
type: task
description: "Closes the loop. task.64–66 detect regressions as Findings; this task formalises the Finding schema and adds an advisory generator that turns a findings JSON into a draft task-doc stub (Overview/Motivation/Success Criteria pre-filled) in the docs/tasks/task.N.slug/ layout plus a suggested /create-task invocation — deliberately advisory (no auto-numbering/registry mutation) to respect the task-driven convention. Wires e2e.yml/e2e-live.yml to upload the findings artifact and print the hint on regression, keeping gate-fail and finding-emission decoupled."
tags: [eval, e2e, testing, tooling, loop-to-fix]
category: infrastructure
status: accepted
priority: Low
created: 2026-07-01
updated: 2026-07-02
completed_date: 2026-07-02
estimated_effort_hours: 4
risk_level: low
epic: null
assignee: unassigned
github_issue: 328
pr_number: 329
---

# Task 67 — findings → task-doc loop (closes the loop)

**Status:** Accepted — 2026-07-02 (DoD verified; QA gate PASS 100/100; PR #329 → develop).

**Review**: ✅ All review recommendations from `task.67.review.1.findings-loop-wiring.md` implemented 2026-07-02

**GitHub Issue**: [#328](https://github.com/Gamaroff/syntact/issues/328)

> Depends on **task.64** (emits `Finding`s). Final phase of the closed-loop eval framework (plan
> `~/.claude/plans/what-remains-to-be-ticklish-bird.md`). Turns detected regressions into actionable work.

## 1. Overview

**One-sentence description.** Formalise the `Finding` schema and add an advisory generator that converts
a findings JSON into a draft task-doc stub + a suggested `/create-task` invocation, closing the
detect → report → fix loop by feeding the existing create-task → develop-task cycle.

**Scope (key deliverable).** `finding.ts` + `findings-to-task-stub.ts` (`npm run e2e:findings`), plus a
CI hook that surfaces findings on regression.

## 2. Motivation

**Problem.** task.64–66 detect regressions and emit `Finding`s, but nothing turns a finding into
actionable work. The only fix loop that exists is the *product's* internal qa-fix loop — there is no
path from "the framework regressed" to "a task to fix the framework."

**Benefit.** A regression becomes a ready-to-run draft: a pre-filled task-doc stub + a `/create-task`
hint the maintainer runs, so the framework's own quality feeds the same pipeline that develops
everything else — a genuine closed loop.

## 3. Technical Background

- **`Finding`** is already emitted by `diffRunReport` (task.64), currently declared inline in
  `run-report-diff.ts` as a 6-field interface `{ scenario, variant, field, expected, actual, severity }`.
  This task lifts it into its own pure, `@mastra/core`-free module `src/mastra/evals/finding.ts` as a zod
  schema **and enriches it** with two fields:
  - `frameworkSha: string` — the framework commit that regressed, sourced from `actual.meta.frameworkSha`
    (already on every `RunReport`). Lets a stub name the exact SHA under test.
  - `stage?: string` — optional routing-stage context for field-level regressions (e.g. the stage whose
    `terminalReason`/`status` flipped); omitted when not stage-scoped.

  Final shape: `{ scenario, variant, field, stage?, expected, actual, severity, frameworkSha }` (+ a
  `.spec.ts`). Because this ADDS fields, it is **not** a pure type-only move — `run-report-diff.ts` must
  populate `frameworkSha` (and `stage` where applicable) when it builds each `Finding` (see §5).
- **Task-doc template** — the generator mirrors the existing task-doc shape (this very task /
  `docs/tasks/task.62.*` as reference): frontmatter + Overview / Motivation / Success Criteria pre-filled
  from the finding.
- **Advisory-only, by design** [project memory — feedback-encapsulate-plan-as-task,
  task-registry-drift-pr-scope] — the generator does NOT auto-number tasks, create dirs under
  `docs/tasks/`, or mutate `task-registry.md`. It writes a draft to gitignored `./.e2e/findings/` and
  prints a `/create-task` invocation for a human to run, so registry numbering + review stay human-owned.
- **Findings persistence (the generator's input)** — today the runners compute the diff but only
  `console.log(formatRegressions(...))` (`run-e2e-file.ts:246-248`, `run-e2e-live.ts:273`); **nothing
  writes a findings JSON**. This task adds serialization of `result.regressions` to
  `./.e2e/findings/<scenario>.json` in BOTH runners on regression, which is what the generator then reads.
  Without this the loop is only half-wired.
- **CI wiring** — `e2e.yml` / `e2e-live.yml` (task.64/66) **already** upload the whole `.e2e/` dir as an
  artifact on `always()`, so the new `./.e2e/findings/*.json` rides along for free. The task's CI increment
  is therefore narrow: **echo the `/create-task` hint on regression** (and confirm the findings JSON is in
  the uploaded set). Keep gate-fail (non-zero exit) and finding-emission decoupled — always surface the
  actionable artifact even when the build goes red.

## 4. Scope

**In scope.**
- ✅ `src/mastra/evals/finding.ts` (+ `.spec.ts`) — the enriched `Finding` zod schema (diff layer imports it).
- ✅ `run-e2e-file.ts` + `run-e2e-live.ts` — persist `result.regressions` to `./.e2e/findings/<scenario>.json`
  on regression (the generator's input; today they only `console.log`).
- ✅ `scripts/e2e/findings-to-task-stub.ts` (`npm run e2e:findings`) — findings JSON → draft task-doc stub
  (frontmatter + Overview/Motivation/Success Criteria) + a suggested `/create-task` command; writes to
  `./.e2e/findings/`.
- ✅ `e2e.yml` / `e2e-live.yml`: on regression, upload findings + print the `/create-task` hint.

**Out of scope.**
- ❌ Auto-creating/numbering tasks or editing `task-registry.md` (human-owned).
- ❌ Auto-invoking develop-task on the generated stub.

## 5. Breaking Changes
No external/public API break. Internally this is **more than a type move**: `run-report-diff.ts` stops
declaring `Finding` inline and imports the enriched zod-backed type from `finding.ts`, and its
`strictRegressions` / `structuralRegressions` builders must now populate the two new fields —
`frameworkSha` (from `actual.meta.frameworkSha`) and `stage` (when the regressed field is stage-scoped).
Emitted findings therefore carry additional data, so `run-report-diff.spec.ts` (which asserts `Finding` /
`DiffResult` shape) must be updated, and `formatRegressions` output may change if it renders the new
fields. The committed `*.baseline.json` files are `RunReport` snapshots — **not** `Finding`s, which are
computed at diff time — so they do **not** need regeneration. All existing `diffRunReport` call-sites
(`run-e2e-file.ts`, `run-e2e-live.ts`, `e2e-report.ts`) keep the same signature.

## 6. Implementation Plan

### Phase 1 — Finding module (Risk: Low)
Files: `src/mastra/evals/finding.ts` (+ `.spec.ts`), `src/mastra/evals/run-report-diff.ts`,
`src/mastra/evals/run-report-diff.spec.ts`
- [x] Move the `Finding` shape into `finding.ts` as a zod schema + exported type, **enriched** with
      `frameworkSha: z.string()` and `stage: z.string().optional()`; `run-report-diff.ts` imports it
      (and re-exports for back-compat).
- [x] Update `strictRegressions` / `structuralRegressions` to populate `frameworkSha` (from
      `actual.meta.frameworkSha`) on every emitted `Finding`, and `stage` (the run's furthest stage,
      `actual.stable.lastCompleted`) where the regressed field is stage-scoped (`status`/`terminalReason`).
      Updated `run-report-diff.spec.ts` for the new fields.
- [x] `finding.spec.ts`: parse/validate a representative enriched finding; reject one missing `frameworkSha`;
      reject bad severity; round-trip `parseFindings`/`serializeFindings`.

### Phase 2 — findings persistence + stub generator (Risk: Low)
Files: `scripts/e2e/run-e2e-file.ts`, `scripts/e2e/run-e2e-live.ts`,
`scripts/e2e/findings-to-task-stub.ts`, `package.json`
- [x] **Persist findings** — in both runners, on regression write `result.regressions` (validated via
      `serializeFindings`) to `./.e2e/findings/<scenario>.json` (file runner) / `live.<scenario>.json`
      (live runner — mirrors the existing `live.<scenario>.report.json` naming so file/live findings stay
      distinct; both match the generator's `*.json` glob).
- [x] Read the findings JSON — **glob `./.e2e/findings/*.json`**; stubs are emitted as `*.stub.md`, so the
      `.json`-only glob never re-ingests its own output (verified by a re-run test). Render one grouped draft
      task-doc stub **per findings file / scenario** with pre-filled frontmatter (`status: planned`,
      `github_issue: null`, advisory `id: task.N` placeholder) + Overview / Motivation / Regressed-fields /
      Success Criteria; write to `./.e2e/findings/`. Print the `/create-task` invocation.
      Advisory ONLY — no registry/dir mutation (verified: `docs/tasks` count + registry md5 unchanged).
- [x] `package.json`: `"e2e:findings": "node --import tsx scripts/e2e/findings-to-task-stub.ts"`.

### Phase 3 — CI surfacing (Risk: Low)
Files: `.github/workflows/e2e.yml`, `.github/workflows/e2e-live.yml`
- [x] On regression, **echo the `/create-task` hint** (`if: failure()` step in both workflows). The prior
      upload globs (`.e2e/*.report.json` / `.e2e/live.*.report.json`) did **not** match the `.e2e/findings/`
      subdir, so `.e2e/findings/*.json` was **added to both upload `path:` lists** (the review's "rides for
      free" assumption was inaccurate for the specific globs). Gate-fail (non-zero exit) and finding-emission
      stay decoupled — the hint is a separate `failure()` step, not part of the gate.

## 7. Files Summary
1. `src/mastra/evals/finding.ts` (+ `.spec.ts`) — enriched `Finding` schema (new).
2. `src/mastra/evals/run-report-diff.ts` — import `Finding`; populate `frameworkSha`/`stage` (modify).
3. `src/mastra/evals/run-report-diff.spec.ts` — assert the enriched shape (modify).
4. `scripts/e2e/run-e2e-file.ts`, `scripts/e2e/run-e2e-live.ts` — persist regressions to
   `./.e2e/findings/<scenario>.json` (modify).
5. `scripts/e2e/findings-to-task-stub.ts` (+ `.spec.ts`) — advisory stub generator (new).
6. `package.json` (`e2e:findings`), `.github/workflows/e2e.yml`, `.github/workflows/e2e-live.yml` (modify).

## 8. Testing Strategy
- **Unit (`npm test`):** `finding.spec.ts` validates the enriched schema (accepts a finding with
  `frameworkSha`; rejects one without); `run-report-diff.spec.ts` asserts emitted findings carry
  `frameworkSha`; a generator helper spec (pure render function) asserts a well-formed stub from a
  synthetic finding.
- **Manual (end-to-end):** run a scenario to regression so a runner writes `./.e2e/findings/<scenario>.json`
  (or hand-place a synthetic one), then `npm run e2e:findings`; confirm a well-formed draft task stub +
  a correct `/create-task` hint, that a re-run does NOT re-ingest its own emitted stub, and that NO
  `docs/tasks/` dir or `task-registry.md` row was created.

## 9. Success Criteria
- [x] `diffRunReport` emits `Finding`s validated by the shared schema, each carrying `frameworkSha`.
- [x] On regression, both runners persist `result.regressions` to `./.e2e/findings/<scenario>.json`
      (live runner uses the `live.` prefix, per §6 Phase 2).
- [x] `npm run e2e:findings` renders a valid draft task-doc stub + `/create-task` hint to `./.e2e/findings/`,
      and a re-run does not re-ingest its own emitted stubs (verified).
- [x] The generator makes NO change under `docs/tasks/` or to `task-registry.md` (advisory only — verified).
- [x] CI uploads findings (`.e2e/findings/*.json` added to both upload sets) + prints the hint on
      regression; `npm test` (1352/1352) / `typecheck` / `lint` green.

## Change Log
| Date | Change |
|------|--------|
| 2026-07-02 | Phase 1: added `src/mastra/evals/finding.ts` (+ `.spec.ts`) — enriched zod `Finding` (`frameworkSha`, optional `stage`) + `parseFindings`/`serializeFindings`; `run-report-diff.ts` now imports & re-exports it and its `strict`/`structural` builders populate the new fields; `run-report-diff.spec.ts` updated. |
| 2026-07-02 | Phase 2: both e2e runners persist regressions to `./.e2e/findings/` on regression; added advisory `scripts/e2e/findings-to-task-stub.ts` (+ `.spec.ts`) + `npm run e2e:findings`. |
| 2026-07-02 | Phase 3: `e2e.yml` / `e2e-live.yml` echo the `/create-task` hint on regression and upload `.e2e/findings/*.json`. |

## 10. Risk Assessment
**LOW — advisory tooling.** No pipeline impact; no auto-mutation of the task registry (numbering/review
stay human-owned). Mitigation: keep the generator write-to-gitignored-`.e2e/` only.

## 11. Rollback Plan
Revert the PR; the `Finding` module move reverts with the diff import, and the generator + CI hooks are
removed. No pipeline or registry state changed.

## QA Testing Results

**QA Status**: PASS (after qa-fix cycle 1)
**QA Engineer**: QA Engineer
**Testing Date**: 2026-07-02
**Quality Score**: 100/100
**Gate Decision**: PASS

### QA Report
- **Full Report**: [task.67.qa.1.findings-loop.md](./task.67.qa.1.findings-loop.md)
- **Gate File**: [task.67.gate.1.findings-loop.yml](./task.67.gate.1.findings-loop.yml)

### Test Coverage Summary
- **Tests Executed**: 1352/1352 pass (31 targeted eval/generator specs)
- **Phases Verified**: 3/3
- **Critical Issues**: 0 (1 low-severity CI code-review finding, fixed in qa-fix cycle 1)
- **NFR Status**: Security: PASS, Performance: PASS, Reliability: PASS, Maintainability: PASS

### Key Findings
All 5 success criteria met; suite green. One high-confidence low-severity CI correctness finding (over-broad
`failure()` guard) + advisory generator robustness cleanups, addressed in qa-fix cycle 1.

## Definition of Done - PASSED ✅

**Status:** ACCEPTED

**QA Gate**: `task.67.gate.1.findings-loop.yml` — ✅ PASS · Quality Score 100/100

All applicable Definition of Done criteria verified:

- ✅ **Success Criteria:** 5/5 met (traceability matrix; `finding.spec.ts`, `run-report-diff.spec.ts`, `findings-to-task-stub.spec.ts`)
- ✅ **Tests:** full suite 1352/1352; `typecheck` + `biome lint` clean
- ✅ **PR:** #329 → develop (`Closes #328`); adversarial diff code review clean after qa-fix cycle 1
- ✅ **Security:** no secrets/crypto/network surface; writes only to gitignored `.e2e/`
- ✅ **Documentation:** task doc + review + implementation + QA + DoD artifacts current
- ⚠️ **Compliance / CHANGELOG:** N/A — internal eval-framework tooling, no user-facing/API change

**Detailed Verification Log:** See [task.67.dod.1.findings-loop.md](./task.67.dod.1.findings-loop.md).

**Task marked as ACCEPTED on:** 2026-07-02
