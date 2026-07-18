---
id: task.65
title: "Closed-loop e2e: per-scenario baselines across all fullspine terminal/gate paths + persistent trend reporter"
type: task
description: "task.64 ships the RunReport schema, file:// runner, diff, and one happy baseline. This task broadens coverage by committing a baseline per existing fullspine scenario (each proves a distinct terminal/gate path — test-runner gate, lint E1/E2, static-gate FAIL, concerns-unfixable, code-review blocking/escape, gate-authoritative) and adds an e2e-report.ts trend reporter that aggregates the emitted RunReport artifacts + an append-only history into pass-rate/regression/duration/token trends, closing the ephemeral-reporting gap."
tags: [eval, e2e, testing, reporting, tooling]
category: infrastructure
status: accepted
priority: Low
created: 2026-07-01
updated: 2026-07-02
completed_date: 2026-07-02
estimated_effort_hours: 5
risk_level: low
epic: null
assignee: unassigned
github_issue: 324
pr_number: null
---

# Task 65 — e2e scenario baselines + trend reporter

**Status:** Accepted
**Review**: ✅ All review recommendations from `task.65.review.1.registry-shape-and-ci-trend.md` implemented 2026-07-01; re-verified ready by `task.65.review.2.pipeline-reverify.md` 2026-07-01

**GitHub Issue**: [#324](https://github.com/Gamaroff/syntact/issues/324)

> Depends on **task.64** (RunReport schema + `run-e2e-file.ts` + diff). Second phase of the closed-loop
> eval framework (plan `~/.claude/plans/what-remains-to-be-ticklish-bird.md`).

## 1. Overview

**One-sentence description.** Commit a `RunReport` baseline for each existing fullspine scenario (free
coverage of every distinct terminal/gate path) and add a separate `e2e-report.ts` reporter that
aggregates the emitted artifacts + an append-only trend history into a console/JSON dashboard.

**Scope (key deliverable).** A scenario registry with one baseline per path, plus `npm run e2e-report`.

## 2. Motivation

**Problem.** task.64's MVP diffs only the `happy` path, and reporting is still ephemeral — `report.ts`
prints the scores/observability dashboard but nothing aggregates whole-workflow run artifacts or their
trend over time. The fullspine harness already exercises ~15 distinct terminal/gate scenarios; each is a
free regression baseline the MVP doesn't yet capture.

**Benefit.** Every gate/terminal route (not just the happy path) gains a committed expectation, and a
trend line surfaces slow drift (rising regression count, creeping duration/token) that a single-run
pass/fail hides.

## 3. Technical Background

- **Existing fullspine scenarios** (`develop-task-fullspine.harness.ts`, reused via the task.64
  fixture module) — each a distinct baseline: `happy`; `gate-authoritative` (adverse `ac:FAIL` still
  accepts); `test-runner-gate` (failing tests → qaFix); `lint-e1` (changed-file violation blocks);
  `lint-e2` (unchanged-file violation does NOT block); `static-gate-fail` (missing doc section halts
  pre-judge); `concerns-unfixable` (task.58 non-actionable advisory terminal); `code-review-blocking`
  (task.50a default-blocking); `code-review-escape` (task.50b advisory).
- **Per-scenario setup surface** — each fullspine `test(...)` mixes three inputs the registry must
  carry: (a) `seedOrigin` `SeedOpts` (`testScript`, `lintScript`, `seedFiles`, `successCriteriaExtra`
  dod-json, `riskLevel`, `codeReviewBlockingFrontmatter`); (b) module-level mutable state set BEFORE
  `runPipeline` — `setCodeReview(...)` / `setCodeReviewSequence([...])`, `resetQaFixWriteCounter()`;
  (c) `buildStubDescriptor({ developGenerate, qaFixGenerate, qaOut, finaliseOut })` overrides. The
  current `Scenario` shape (`{ name, build: () => WorkItemDescriptor }`) captures only (c) — see Phase 1.
- **Reporter idiom** — model `e2e-report.ts` on `src/mastra/evals/report.ts`'s hand-rolled console
  table + `--json` shape, but read the `./.e2e/*.report.json` set (task.64) instead of the stores. Keep
  it a **separate** reporter — `report.ts` stays the scores/observability dashboard.
- Trend history: append-only `docs/testing/e2e-trend.jsonl` (opt-in `--append`), committed so trends
  survive across runs without per-run artifact churn.

## 4. Scope

**In scope.**
- ✅ Scenario registry in `run-e2e-file.ts`; one seed/stub config per scenario above.
- ✅ One committed baseline per scenario under `src/mastra/evals/e2e/`.
- ✅ `src/mastra/evals/e2e-report.ts` (`npm run e2e-report`) — aggregate pass-rate, regression count,
  duration, and token trends from the artifacts + `e2e-trend.jsonl`; console + `--json`; `--append`.
- ✅ `e2e.yml`: run all scenarios; upload the aggregate report.

**Out of scope.**
- ❌ Live variant / real tokens → task.66. ❌ Findings→task loop → task.67.
- ❌ Changing the fullspine scenarios themselves (reuse their existing seed/stub configs).

## 5. Breaking Changes
None. Additive baselines + a new read-only reporter script.

## 6. Implementation Plan

### Phase 1 — scenario registry + baselines (Risk: Low)
Files: `scripts/e2e/run-e2e-file.ts`, `src/mastra/evals/e2e/*.baseline.json`
- [x] **Extend the `Scenario` interface** so it can express the per-scenario setup surface — the current
      `{ name, build: () => WorkItemDescriptor }` is insufficient (it captures only the descriptor stubs).
      Add `seed: SeedOpts` (or `seed: () => SeedOpts`) and an optional `setup?: () => void` hook:
      ```ts
      interface Scenario {
        name: string;
        seed: Omit<SeedOpts, 'label'>;              // testScript/lintScript/seedFiles/successCriteriaExtra/riskLevel/codeReviewBlockingFrontmatter
        setup?: () => void;                          // e.g. setCodeReviewSequence([CODE_REVIEW_HIGH_BUG, CODE_REVIEW_EMPTY])
        build: () => WorkItemDescriptor;             // buildStubDescriptor({ developGenerate, qaFixGenerate, qaOut, finaliseOut })
      }
      ```
- [x] **Rewire the main loop** in `run-e2e-file.ts`: after the blanket reset, call `scenario.setup?.()`
      and `seedOrigin({ label: scenario.name, ...scenario.seed })` instead of the current hardcoded
      `seedOrigin({ label })`. Keep the per-scenario `resetCalls()`/`setCodeReview(EMPTY)`/
      `setCodeReviewSequence(null)` reset so scenarios cannot cross-contaminate; `setup?()` runs AFTER it.
- [x] Populate the registry, mirroring each fullspine `test(...)` setup (e.g. `test-runner-gate` →
      `seed:{ testScript: 'node -e "process.exit(1)"' }`; `code-review-blocking` →
      `seed:{ riskLevel:'medium' }`, `setup:() => setCodeReviewSequence([CODE_REVIEW_HIGH_BUG, CODE_REVIEW_EMPTY])`,
      `build:() => buildStubDescriptor({ developGenerate: developWritingFile(...), qaFixGenerate: qaFixWritingUniqueFile })`).
- [x] Generate + commit one baseline per scenario via `--update-baselines`; review diffs in PR.

### Phase 2 — trend reporter (Risk: Low)
Files: `src/mastra/evals/e2e-report.ts`, `docs/testing/e2e-trend.jsonl`, `package.json`
- [x] `e2e-report.ts`: read `./.e2e/*.report.json` + `e2e-trend.jsonl`; print per-scenario pass/regress +
      aggregate pass-rate/duration/token trend; `--json`; `--append` appends the current run to the JSONL.
- [x] **Token column renders `n/a` for now** — the file variant always emits `tokenUsage: null` (real
      tokens arrive with task.66's live variant). Keep the column so the reporter is future-ready; it
      displays `n/a`/`—` until `tokenUsage` is populated. Do not derive a token trend from all-null data.
- [x] **`--append` must `mkdirSync(path.dirname(trendPath), { recursive: true })`** before writing —
      `docs/testing/` does not exist yet, so the first append creates it.
- [x] `package.json`: `"e2e-report": "node --import tsx src/mastra/evals/e2e-report.ts"`.

### Phase 3 — CI (Risk: Low → Medium: adds a repo-write step)
Files: `.github/workflows/e2e.yml`
- [x] Run all scenarios in the nightly job (`npm run e2e:file -- --check` already does this once the
      registry grows); then run `npm run e2e-report --` and upload the aggregate report artifact.
- [x] **Grow the committed trend in CI (decision: CI appends + commits back).** Add
      `permissions: { contents: write }` to the job, run `npm run e2e-report -- --append`, then commit and
      push `docs/testing/e2e-trend.jsonl`:
      - use a hermetic git identity (`git -c user.name=... -c user.email=...` or `GIT_*` env, mirroring the
        fixture) — no global config on the CI runner;
      - **guard against empty commits**: `git diff --quiet docs/testing/e2e-trend.jsonl || (git add … && git commit … && git push)`
        so a no-change run creates no commit;
      - push only the JSONL path; do not sweep other artifacts.
- [x] Keep `permissions` narrowly scoped to `contents: write` (no `pull-requests`/`issues` write needed).

## 7. Files Summary
1. `scripts/e2e/run-e2e-file.ts` — scenario registry (modify).
2. `src/mastra/evals/e2e/*.baseline.json` — one baseline per scenario (new).
3. `src/mastra/evals/e2e-report.ts` — trend reporter (new).
4. `docs/testing/e2e-trend.jsonl` — append-only trend history (new).
5. `package.json` (`e2e-report`), `.github/workflows/e2e.yml` (modify).

## 8. Testing Strategy
- `npm run e2e:file` across all scenarios → all green vs baselines (volatile split keeps them stable).
- `npm run e2e-report` prints the trend table + `--json`; `--append` grows `e2e-trend.jsonl` by one line.
- Any scenario's stable-field regression → non-zero `--check` + a `Finding`, as in task.64.

## 9. Success Criteria
- [x] A committed baseline exists for every registered scenario; `npm run e2e:file -- --check` passes for all.
- [x] `npm run e2e-report` aggregates the artifacts (pass-rate/regression/duration/token) + `--json`.
- [x] `--append` extends `e2e-trend.jsonl`; `npm test`/`typecheck`/`lint` green.

## 10. Risk Assessment
**LOW — additive** for Phases 1–2. Determinism is already handled by task.64's stable/volatile split.
Mitigation: review committed baselines in PR (baseline-drift discipline).
**Phase 3 introduces one residual risk**: the nightly job pushes to the repo (`contents: write`) to grow
`e2e-trend.jsonl`. Mitigation: narrowly-scoped permission, empty-commit guard, and pushing only the JSONL
path (never other artifacts).

## 11. Rollback Plan
Revert the PR; baselines, reporter, and trend file are removed. No pipeline impact.

## 12. Implementation Summary

**Completed 2026-07-01 — development done, Ready for Review.**

**Phase 1 — scenario registry + baselines.** Extended the `Scenario` interface in
`scripts/e2e/run-e2e-file.ts` with `seed?: Omit<SeedOpts, 'label'>` and an optional `setup?: () => void`
hook; rewired the main loop to run `scenario.setup?.()` after the blanket module-state reset and to pass
`seedOrigin({ label: name, ...scenario.seed })`. Populated the registry with **9 scenarios** — `happy`,
`gate-authoritative`, `test-runner-gate`, `lint-e1`, `lint-e2`, `static-gate-fail`, `concerns-unfixable`,
`code-review-blocking` (task.50a default-blocking recipe), `code-review-escape` (task.50b) — each mirroring
the exact seed/setup/build of its `develop-task-fullspine.harness.ts` `test(...)`. The two harness-local
dod-json blocks (`DOD_SCOPED_BLOCKING`, `DOD_REQUIRE_MISSING_SECTION`) are re-declared byte-identically in
the runner (they are not exported by the fixture). Generated + committed one baseline per scenario under
`src/mastra/evals/e2e/*.baseline.json`; `npm run e2e:file -- --check` passes for all 9 (deterministic
across a fresh re-run — the task.64 stable/volatile split holds).

**Phase 2 — trend reporter.** Added `src/mastra/evals/e2e-report.ts` (`npm run e2e-report`), a pure,
`@mastra/core`-free aggregator that diffs each emitted `.e2e/*.report.json` against its committed baseline
(same `diffRunReport` as `--check`), prints a per-scenario pass/regress table + aggregate
(pass-rate/regressions/duration) and `--json`. `--append` extends `docs/testing/e2e-trend.jsonl` by one
line, `mkdirSync`-ing `docs/testing/` on first write. The token column renders `n/a` (the file variant is
always `tokenUsage: null`; no trend is derived from all-null data — task.66's live variant populates it).

**Phase 3 — CI.** `.github/workflows/e2e.yml` now scopes `permissions: contents: write`, runs
`e2e-report -- --append` (record even on regression, `if: always()`) then commits + pushes ONLY
`docs/testing/e2e-trend.jsonl` behind a `git diff --quiet` empty-commit guard with a hermetic `git -c`
identity, and uploads the machine-readable aggregate (`e2e-report -- --json > e2e-aggregate.json`, gitignored)
alongside the per-scenario reports.

### Files

| File | Change |
|------|--------|
| `scripts/e2e/run-e2e-file.ts` | Extended `Scenario` (seed/setup); rewired loop; 9-scenario registry; local dod-json blocks (modify) |
| `src/mastra/evals/e2e/*.baseline.json` | 8 new committed baselines (+ existing `happy`) — one per scenario (new) |
| `src/mastra/evals/e2e-report.ts` | Trend reporter — console/`--json`/`--append` (new) |
| `docs/testing/e2e-trend.jsonl` | Append-only trend history, seeded with this run's aggregate (new) |
| `package.json` | `e2e-report` script (modify) |
| `.github/workflows/e2e.yml` | `contents: write`, append + guarded commit/push, aggregate upload (modify) |
| `.gitignore` | ignore `e2e-aggregate.json` CI artifact (modify) |
| `docs/tasks/.../task-registry.md` | task 65 row 📋 Planned → 🔄 In Progress (registry-sync reconcile) |

### Testing Results
- `npm run e2e:file -- --check` → **9/9 pass** vs committed baselines (deterministic).
- `npm run e2e-report` → per-scenario table + aggregate; `--json` shape verified; `--append` grows the JSONL by one line and creates `docs/testing/`.
- `npm test` → **1330/1330 pass**. `npm run typecheck` → clean. `biome lint`/`format` → clean on changed files. `sync-registry --check` → in sync.

**Testing note:** `e2e-report.ts` is integration-verified via `npm run e2e-report` (no co-located `.spec.ts`), matching the sibling eval-script convention (`run-e2e-file.ts` / `report.ts` carry none; only the pure `run-report`/`run-report-diff` library modules do).

## QA Testing Results

**QA Status**: PASS
**QA Engineer**: QA Engineer
**Testing Date**: 2026-07-01
**Quality Score**: 100/100
**Gate Decision**: PASS

### QA Report
- **Full Report**: [task.65.qa.1.e2e-scenario-baselines-and-reporter.md](./task.65.qa.1.e2e-scenario-baselines-and-reporter.md)
- **Gate File**: [task.65.gate.1.e2e-scenario-baselines-and-reporter.yml](./task.65.gate.1.e2e-scenario-baselines-and-reporter.yml)

### Test Coverage Summary
- **Tests Executed**: 1330 (all pass) + 9/9 e2e scenarios vs baselines
- **Phases Verified**: 3/3
- **Critical Issues**: 0
- **NFR Status**: Security: PASS, Performance: PASS, Reliability: PASS, Maintainability: PASS

### Key Findings
No critical issues. One low/low advisory code-review finding (CI trend push lacked fetch/rebase on concurrent runs) — proactively addressed with a push retry.

## Definition of Done - PASSED ✅

**Status:** ACCEPTED

**QA Gate**: ✅ PASS (100/100) — [gate](./task.65.gate.1.e2e-scenario-baselines-and-reporter.yml) · [report](./task.65.qa.1.e2e-scenario-baselines-and-reporter.md)

All Definition of Done criteria verified:
- ✅ **Success Criteria:** 3/3 met (9/9 `e2e:file --check`; `e2e-report` aggregates + `--json`; `--append` grows the JSONL)
- ✅ **Tests & PR:** PR #325; `npm test` 1330/1330; typecheck + lint clean; `sync-registry --check` in sync
- ✅ **Documentation:** task doc + doc-comment headers current (CHANGELOG N/A — internal tooling)
- ✅ **Security:** no secrets in baselines; CI trend-commit scoped to `contents: write`, pushes only the JSONL
- ⚠️ **Compliance:** N/A (internal test tooling)

**Detailed Verification Log:** See [task.65.dod.1.e2e-scenario-baselines-and-reporter.md](./task.65.dod.1.e2e-scenario-baselines-and-reporter.md).

**Task marked as ACCEPTED on:** 2026-07-02

## 13. Change Log
| Date | Change |
|------|--------|
| 2026-07-01 | Phases 1–3 implemented; 9 baselines committed; trend reporter + CI trend-commit added; all validations green; status → Ready for Review. |
| 2026-07-01 | QA cycle 1: PASS (100/100). Proactively hardened CI trend push (fetch+rebase retry) per advisory code-review finding CR-1. |
