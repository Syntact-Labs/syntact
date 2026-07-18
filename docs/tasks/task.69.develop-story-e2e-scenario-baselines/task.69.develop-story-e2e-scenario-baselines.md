---
id: task.69
title: "Closed-loop e2e for develop-story: scenario baselines across story-specific terminal/gate paths (epic-branch, review/qa clarification suspend-resume, bug-report emission)"
type: task
description: "task.68 gives develop-story a fullspine harness + happy baseline. This task broadens coverage with a baseline per story-specific terminal/gate path the task matrix does not exercise: epic-branch creation (feature/epic.N → feature/story.N.M), review-clarifications suspend/resume, qa-clarifications waiver/fix suspend/resume, bug-report artifact emission (HIGH/MEDIUM top_issues), and the non-acceptance / concerns-unfixable terminals. Reuses the task.65 e2e-report.ts trend reporter unchanged (kind-agnostic; story reports just carry meta.kind='story')."
tags: [eval, e2e, testing, develop-story, tooling]
category: infrastructure
status: accepted
priority: Low
created: 2026-07-01
updated: 2026-07-02
completed_date: 2026-07-02
estimated_effort_hours: 6
risk_level: medium
epic: null
assignee: unassigned
github_issue: 331
pr_number: 332
---

# Task 69 — develop-story e2e scenario baselines

**Status:** Accepted
**GitHub Issue**: [#331](https://github.com/Gamaroff/syntact/issues/331)
**Review**: ✅ All review recommendations from `task.69.review.1.e2e-scenario-baselines.md` implemented 2026-07-02

> Depends on **task.68** (story fullspine harness + fixture + story-parameterised runner) and reuses the
> **task.65** reporter unchanged. Story-path sibling of task.65.

## 1. Overview

**One-sentence description.** Commit a `RunReport` baseline for each story-specific terminal/gate path —
epic-branch creation, review + qa clarification suspend/resume, bug-report emission, and the
non-acceptance / concerns-unfixable terminals — reusing the task.65 trend reporter as-is.

**Scope (key deliverable).** A story scenario registry + one baseline per story-specific path.

## 2. Motivation

**Problem.** task.68's story MVP diffs only the happy path. The story workflow has routes the task
matrix never exercises — the epic-branch→story-branch Stage-1 path, and the two clarification gates that
have dedicated (but isolated, synthetic-state) harnesses today (`review-clarifications-gate`,
`qa-clarifications-gate`) but no whole-spine baseline. Bug-report artifact emission, though shared code,
is also uncovered end-to-end.

**Benefit.** Every story-specific gate/terminal route gains a committed expectation, so a regression on
(e.g.) clarification suspend/resume or epic-branch derivation fails the nightly diff with a concrete
`Finding` — the same protection the task path gets in task.65.

## 3. Technical Background

- **Story scenarios to baseline** (fold into the story fullspine driven by the REAL `createDevelopPipeline`
  spine via `runStoryPipeline`):

  > **Mechanism note (corrected).** The isolated harnesses (`review-clarifications-gate.harness.ts`,
  > `qa-clarifications-gate.harness.ts`) drive **throwaway single-step gate stubs**, NOT the real spine.
  > Their *setups are not liftable wholesale*. What transfers is the resume **payload/schema shapes**
  > (`reviewClarificationsResumeSchema`, the qa waiver/fix resume payloads) and the suspend-point ids.
  > The e2e route instead makes the fixture's REAL stubbed `review`/`qa` agent outputs carry a non-empty
  > `clarifications` array (currently `[]`), so the production `reviewStoryStep` / `qaLoopBodyStep`
  > suspend; the runner then resumes via `resumeDevelopStoryRun`. See §6 Phase 1 for the required
  > `runStoryPipeline` resume-seam and `Scenario` registry surface.

  - **epic-branch creation** — assert `feature/epic.{N}.{name}` cut from base then `feature/story.{N}.{M}`
    from it; PR targets the epic branch. (Stage-1 path; no task equivalent.) Already exercised by the
    `story-happy` fullspine; this scenario adds the explicit branch-derivation assertions.
  - **review-clarifications suspend/resume** — give the fixture's stubbed `review` output a non-empty
    `clarifications` array (needs a new `reviewOut` override on `buildStoryStubDescriptor` + a
    clarification-bearing `REVIEW_CLARIFY` constant) so `reviewStoryStep`'s branch arm suspends; resume via
    `resumeDevelopStoryRun` with a `reviewClarificationsResumeSchema` payload; a clean doc does not suspend.
  - **qa-clarifications waiver + qa-fix approach** — give the stubbed `qa` output a FAIL gate + ≥1 qa-gate
    clarification (waiver-granted / waiver-rejected) and a qa-fix output with ≥1 clarification (fix
    approach): the two suspend points under `.dountil`; assert counter idempotency across the resume.
  - **bug-report emission** — supply HIGH/MEDIUM `top_issues` on the stubbed `qa` output so the shared
    `qa-loop-body-step.ts`→`bug-report.ts` writes `story.{epic}.{story}.bug.{N}.{slug}.md` (note: the real
    filename carries a `.{slug}` segment). Because `RunReport.stable` captures **no** emitted-artifact list
    today, this scenario adds an additive `bugReportsEmitted` field to `RunReport.stable` (schema bump) so
    the emission is a diffable baseline signal — see §4 and §6 Phase 2.
  - **terminal paths** — non-acceptance (QA gate not PASS/WAIVED) and concerns-unfixable (advisory
    CONCERNS no-op, reuse the exported `QA_CONCERNS_NONACTIONABLE` fixture constant), mirroring the
    task.58/task.61 terminals but on the story spine.
- **Reporter reuse** — `src/mastra/evals/e2e-report.ts` (task.65) reads `./.e2e/*.report.json`
  irrespective of `meta.kind`; story reports land in the same dir and aggregate for free (add an
  optional per-kind grouping only if the report is noisy — not required). The `bugReportsEmitted` field is
  additive to `RunReport.stable` and requires no change to the aggregator itself.
- **Determinism** — the task.64 stable/volatile split already excludes volatile fields; suspend/resume
  scenarios assert the resumed terminal, not timing.

## 4. Scope

**In scope.**
- ✅ Extend the story scenario registry in `run-e2e-file.ts` with the paths above (drive the REAL spine;
  make the fixture's stubbed agent outputs carry clarifications / `top_issues`, per §3 mechanism note).
- ✅ **Test-infra seam work** (not spine behaviour): extend `runStoryPipeline` to detect a `suspended`
  status and resume via `resumeDevelopStoryRun` (looping the two QA suspend points), and add a
  resume-payload + expected-suspend-point surface to the `Scenario` registry / `FixtureBinding`.
- ✅ Add a `reviewOut` override to `buildStoryStubDescriptor` + clarification-bearing `REVIEW_*` / qa
  `top_issues` fixture constants.
- ✅ Add an **additive** `bugReportsEmitted` field to `RunReport.stable` (schema-version bump) so the
  bug-report scenario has a diffable baseline signal.
- ✅ One committed baseline per story scenario under `src/mastra/evals/e2e/story-*.baseline.json`.
- ✅ Confirm the nightly `e2e.yml` `--check` gate picks up the new scenarios — **no workflow edit is
  expected** (the runner auto-loops every registered `Scenario`); this is a verification step.

**Out of scope.**
- ❌ Live real-token story variant → task.70.
- ❌ `e2e-report.ts` aggregator changes and any findings-generator change (task.67, kind-neutral). The
  `bugReportsEmitted` addition is confined to the single-run `RunReport.stable` contract; the aggregator
  is untouched.
- ❌ New story **spine** behaviour — reuse existing gate/clarification logic (the seam work above is in the
  file-runner harness, not the `develop-story` workflow).

## 5. Breaking Changes
None functional. Additive story baselines + scenario-registry entries; the `e2e-report.ts` aggregator is
untouched. The one contract change is an **additive** `bugReportsEmitted` field on `RunReport.stable` with
a schema-version bump — existing baselines are regenerated in this PR (already the review discipline), so
no external consumer breaks.

## 6. Implementation Plan

### Phase 1a — resume seam + scenario surface (Risk: Medium — the flagged unknown)
Files: `scripts/e2e/run-e2e-file.ts`, `src/mastra/pipelines/develop-story/develop-story-fullspine-fixture.ts`
- [x] Extend `runStoryPipeline` (currently single-shot `run.start`): when the result `status==='suspended'`,
      read the suspend point, call the production `resumeDevelopStoryRun` with the scenario's resume payload,
      and loop until terminal (the QA `.dountil` path has **two** suspend points — qa-gate then qa-fix).
      Return the resumed terminal `RunResult`.
- [x] Add a resume surface to the `Scenario` registry (e.g. `resume?: { atSuspend: string; payload: unknown }[]`
      or an ordered resume-payload list) and thread it through `FixtureBinding.runPipeline` (task path passes
      none). Assert the expected suspend point before each resume so a route change fails loudly.
- [x] Add a `reviewOut` override to `buildStoryStubDescriptor` and clarification-bearing constants
      (`REVIEW_CLARIFY`, a FAIL-gate qa output with qa-gate `clarifications`, a qa-fix output with
      `clarifications`, a HIGH/MEDIUM `top_issues` qa output for bug-report).

### Phase 1b — story scenario registry (Risk: Low)
Files: `scripts/e2e/run-e2e-file.ts`
- [x] Register the seven story scenarios (epic-branch, review-clarifications, qa-clarifications waiver,
      qa-clarifications fix, bug-report, non-acceptance, concerns-unfixable), each driving the REAL spine via
      the fixture stubs from Phase 1a. Clarification scenarios supply their resume payload(s); a clean-doc
      control asserts no suspend.

### Phase 2 — RunReport field + baselines (Risk: Low)
Files: `src/mastra/evals/run-report.ts`, `src/mastra/evals/e2e/story-*.baseline.json`
- [x] Add the additive `bugReportsEmitted` field to `runReportStableSchema` (+ schema-version bump) and
      populate it in `buildRunReport` from run state / the emitted bug-file list.
- [x] Generate + commit one baseline per story scenario via `--update-baselines`; regenerate the existing
      task baselines (schema bump) and review all diffs in PR.

### Phase 3 — CI verification (Risk: Low)
Files: (none expected — verification only)
- [x] Confirm the existing nightly `npm run e2e:file -- --check` step auto-runs the new story scenarios (the
      runner loops every registered `Scenario`) and the task.65 reporter aggregates them (report includes
      story rows). Only edit `.github/workflows/e2e.yml` if a real gap surfaces.

## 7. Files Summary
1. `scripts/e2e/run-e2e-file.ts` — resume seam in `runStoryPipeline`, `Scenario` resume surface, seven
   story scenario registry entries (modify).
2. `src/mastra/pipelines/develop-story/develop-story-fullspine-fixture.ts` — `reviewOut` override on
   `buildStoryStubDescriptor` + clarification-bearing / `top_issues` stub constants (modify).
3. `src/mastra/evals/run-report.ts` — additive `bugReportsEmitted` field on `RunReport.stable` + schema
   bump + `buildRunReport` population (modify).
4. `src/mastra/evals/e2e/story-*.baseline.json` — one baseline per story scenario (new); existing task
   baselines regenerated for the schema bump (modify).
5. `.github/workflows/e2e.yml` — **no change expected**; verification only (the `--check` step auto-loops
   every registered scenario).

## 8. Testing Strategy
- `npm run e2e:file` across all story scenarios → all green vs baselines (incl. suspend/resume terminals).
- `npm run e2e-report` (task.65, unchanged) aggregates story + task rows.
- A forced story-route regression → non-zero `-- --check` + a `Finding`.

## 9. Success Criteria
- [x] A committed baseline exists for each story-specific scenario (epic-branch, review-clarifications,
      qa-clarifications waiver + fix, bug-report emission, non-acceptance, concerns-unfixable).
- [x] The bug-report scenario's baseline captures the emitted artifact via the new `RunReport.stable`
      `bugReportsEmitted` field (a forced non-emission or wrong count fails `--check`).
- [x] `npm run e2e:file -- --check` passes for all story scenarios; a forced regression fails with a `Finding`.
- [x] `npm run e2e-report` aggregates story runs with no reporter change.
- [x] `npm test`/`typecheck`/`lint`/`harness` green.

## 10. Risk Assessment
**MEDIUM — clarification suspend/resume in-runner.** Driving the suspend→resume round-trip inside the
file runner (vs a bespoke single-step harness) is the trickiest part, because `runStoryPipeline` is
currently single-shot and the isolated harnesses drive throwaway gate stubs, **not** the real spine (see
§3 mechanism note) — so their setups are not liftable wholesale. Mitigation: reuse the proven resume
**payload/schema shapes** and suspend-point ids from those harnesses, drive the REAL spine by making the
fixture's stubbed `review`/`qa` outputs carry `clarifications`, resume via the production
`resumeDevelopStoryRun` seam, and assert the expected suspend point before each resume; review committed
baselines in PR. Land Phase 1a (the seam) and prove one clarification scenario green before registering
the rest.

## 11. Rollback Plan
Revert the PR; story scenarios + baselines are removed. No pipeline or reporter change to unwind.

## 12. Implementation Notes (2026-07-02)

**Status:** Complete — all phases and success criteria met.

### What was built
- **Resume seam (`runStoryPipeline`)** — now accepts `RunStoryPipelineOpts { approvalGates?, resumes? }`,
  threads `approvalGates` into the `developStoryInputSchema` input, and — when the real spine returns
  `status: 'suspended'` — loops the production `resumeDevelopStoryRun` entrypoint until terminal. Each
  iteration classifies the live suspend point (`detectSuspendPoint`: `qaResumePoint` takes precedence over
  `pendingApproval.gate`) and **asserts** it against the scenario's ordered `resume[]` before resuming, so a
  route change fails loudly. The QA `.dountil` re-suspends at `qa-fix` every cycle to the `MAX_QA_CYCLES=5`
  cap; the last `resume[]` entry is reused for those repeats (guarded by a `RESUME_ITER_CAP=10` backstop).
- **`Scenario` / `FixtureBinding` resume surface** — `Scenario` gained `approvalGates?` + `resume?:
  StoryResumeSpec[]`; `FixtureBinding.runPipeline` gained an optional 4th `opts` arg (the task binding's
  3-arg `runPipeline` is structurally assignable and ignores it).
- **Fixture stubs** — `buildStoryStubDescriptor` gained a `reviewOut` override; new exported constants
  `REVIEW_CLARIFY` (+ `REVIEW_CLARIFY_Q`), FAIL-gate qa outputs (`QA_FAIL_GATE_CLARIFY`,
  `QA_FAIL_NO_GATE_CLARIFY`, `QA_FAIL_WITH_BUGS`, `QA_FAIL_PLAIN`) via a `makeQaOut` builder, and
  `qaFixWithClarifications`.
- **`RunReport.stable.bugReportsEmitted`** — additive nullable field + `RUN_REPORT_SCHEMA_VERSION` bump
  `1 → 2`; populated from a runner-supplied `BuildRunReportMeta.bugReportsEmitted`; added to
  `run-report-diff.ts` `FIELD_SEVERITY` (`medium`, compile-time exhaustive).
- **Seven story scenarios** registered in `run-e2e-file.ts`: `story-epic-branch`,
  `story-review-clarifications`, `story-qa-clarifications-waiver`, `story-qa-clarifications-fix`,
  `story-bug-report`, `story-non-acceptance`, `story-concerns-unfixable`.

### Key mechanism findings (deviations from the plan's assumptions, resolved)
- **Every story terminal completes as `status: 'success'`** (a non-acceptance is still a clean workflow
  completion), so `classifyCleanup` REMOVES the working clone before `run.start` resolves — the runner
  cannot inspect the clone post-run. `bugReportsEmitted` is therefore counted from the **origin bare repo's
  story branch** (`git ls-tree`), which persists across clone cleanup. The bug-report scenario uses a
  file-writing qa-fix so each cycle reaches Step-9 commit/push and the two `story.910.1.bug.*.md` files land
  on the origin → `bugReportsEmitted: 2`. (The qa-fix-clarifications scenario likewise pushes its single
  HIGH bug file → `1`; accepted/early-exit scenarios push none → `0`.)
- **All new story scenarios run in LITE mode** (default `risk_level: low`) to avoid the shared
  single-process `qa-code-review-agent` `mock.module` collision the fixture header documents (the task
  fixture's mock wins the cache); the clarification suspends are independent of lite/standard.

### Verification (all green)
- `npm run typecheck` · `npm run lint` (biome) · `npm test` — 1352/1352 · `npm run harness` — 58/58.
- `npm run e2e:file -- --check` — 17/17 scenarios match baselines (2 full runs; deterministic).
- `npm run e2e-report` — aggregates all 17 rows (task + story) with **no reporter change**, 100% pass.
- Phase 3: `.github/workflows/e2e.yml:38` already runs `npm run e2e:file -- --check`, which loops every
  registered `Scenario` → the 7 new scenarios auto-run; **no workflow edit** (verification-only, confirmed).

### Files changed
1. `scripts/e2e/run-e2e-file.ts` — resume surface on `Scenario`/`FixtureBinding`, `bugReportsEmitted` wiring,
   7 story scenario entries.
2. `src/mastra/pipelines/develop-story/develop-story-fullspine-fixture.ts` — resume seam in
   `runStoryPipeline`, `reviewOut` override, clarification/qa fixture constants, origin-based
   `countBugReports`.
3. `src/mastra/evals/run-report.ts` — additive `bugReportsEmitted` on `stable` + schema bump `1 → 2` +
   `BuildRunReportMeta` field + population.
4. `src/mastra/evals/run-report-diff.ts` — `bugReportsEmitted` severity (`medium`).
5. `src/mastra/evals/e2e/*.baseline.json` — 7 new `story-*.baseline.json`; all 10 pre-existing baselines
   regenerated for the schema-v2 bump.
6. `.github/workflows/e2e.yml` — **unchanged** (verified sufficient).

## QA Testing Results

**QA Status**: PASS
**QA Engineer**: QA Engineer
**Testing Date**: 2026-07-02
**Quality Score**: 100/100
**Gate Decision**: PASS

### QA Report
- **Full Report**: [task.69.qa.1.e2e-scenario-baselines.md](./task.69.qa.1.e2e-scenario-baselines.md)
- **Gate File**: [task.69.gate.1.e2e-scenario-baselines.yml](./task.69.gate.1.e2e-scenario-baselines.yml)

### Test Coverage Summary
- **Tests Executed**: 1352 (unit) + 58 (harness) + 17 (e2e --check)
- **Phases Verified**: 4/4
- **Critical Issues**: 0
- **NFR Status**: Security: PASS, Performance: PASS, Reliability: PASS, Maintainability: PASS

### Key Findings
No blocking issues. Code review surfaced one confidence-medium robustness finding (`countBugReports` error
handling), applied in-cycle; one intentional design note (`bugReportsEmitted` requiredness).

## Definition of Done - PASSED ✅

**Status:** ACCEPTED

All Definition of Done criteria have been verified:

- ✅ **Success Criteria:** 5/5 met (7 committed story baselines; bug-report captures `bugReportsEmitted: 2`; `e2e --check` 17/17; reporter aggregates unchanged; typecheck/lint/test/harness green)
- ✅ **Implementation Phases:** 4/4 verified (resume seam, scenario registry, RunReport field + baselines, CI verification)
- ✅ **Tests & PR:** PR [#332](https://github.com/Gamaroff/syntact/pull/332); 1352 unit + 58 harness + 17 e2e --check green and deterministic
- ✅ **QA Gate:** PASS (100/100) — `task.69.gate.1.e2e-scenario-baselines.yml`
- ⚠️ **Security / Compliance:** N/A — test-infrastructure / eval code, no runtime path or user-facing surface
- ✅ **Documentation:** task doc + QA artifacts updated; CHANGELOG skip justified (internal tooling)

**Detailed Verification Log:** See [task.69.dod.1.e2e-scenario-baselines.md](./task.69.dod.1.e2e-scenario-baselines.md).

**Task marked as ACCEPTED on:** 2026-07-02

## Change Log
| Date | Change |
|------|--------|
| 2026-07-02 | Implemented resume seam + 7 story scenarios + `bugReportsEmitted` (schema v2); all baselines regenerated; typecheck/lint/test/harness/e2e-check green. Status → Ready for Review. |
| 2026-07-02 | QA cycle 1 — gate PASS (100/100). Hardened `countBugReports` error handling per code review; re-verified e2e --check 17/17. |
| 2026-07-02 | Finalise — DoD verified PASS; status → accepted; PR #332 canonical summary posted; issue #331 closed + board Done. |
