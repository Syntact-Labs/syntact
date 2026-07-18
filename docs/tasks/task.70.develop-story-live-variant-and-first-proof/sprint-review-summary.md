# Sprint Review Summary — Task 70

**Task:** develop-story live variant (`--kind story`) + first live-accept proof machinery
**Status:** ✅ Accepted (2026-07-02)
**PR:** [#334](https://github.com/Gamaroff/syntact/pull/334) → develop
**Issue:** [#333](https://github.com/Gamaroff/syntact/issues/333)
**QA Gate:** PASS (95/100)

## Summary

Extended the closed-loop eval framework's real-token **live** e2e runner to the develop-**story** path. The live runner is now kind-aware (`--kind story`), drives `developStoryWorkflow` against the dogfood `epic.1` stories, and asserts a new story-only structural invariant (the PR targets its epic branch). This delivers all the machinery for develop-story's first machine-verifiable autonomous live-accept — retiring the "rests on shared-spine equivalence, not its own proof" caveat once the opt-in run is executed.

## Key features delivered

- **Kind-aware live runner** — `--kind task|story` + `--file <ref>`; `STORY_CONFIG`/`TASK_CONFIG`; `developStoryWorkflow` selection; epic **and** story branch teardown (both levels) with a non-throwing `finally`.
- **`prBaseBranch` RunReport field** (schema v2 → v3), sourced `state.epicBranch ?? state.baseBranch`.
- **Structural Invariant 4** — story runs must target `feature/epic.{N}.*` (gated on `meta.kind.includes('story')`; tolerant to F5 QA-judge non-determinism).
- **Opt-in `e2e-live-story` CI job** — nightly/manual, gated behind `RUN_E2E_LIVE`, secrets never echoed, always-teardown of both branch levels; `e2e:live:story` npm script.

## Technical details

- Files: `scripts/e2e/run-e2e-live.ts`, `src/mastra/evals/run-report.ts`, `src/mastra/evals/run-report-diff.ts`, `.github/workflows/e2e-live.yml`, `package.json`, 2 spec files, 17 regenerated baselines.
- Additive throughout — task.66's task-path live behaviour is byte-unchanged.

## Testing & QA

- `npm test` **1358/1358** · `tsc --noEmit` clean · `biome lint` 0 errors · `e2e:file --check` **17/17**.
- Independent adversarial diff code review: **0 correctness bugs** (1 low advisory cleanup applied).
- NFR: Security / Performance / Reliability / Maintainability all PASS.

## Known limitations / follow-up

- **Success Criterion 5 (first live-accept RUN) deferred by design** — opt-in/manual (`RUN_E2E_LIVE`), token-spending + external-repo mutation. Trigger the `e2e-live-story` job post-merge to capture the proof and record the run id in the task doc.

## Demo notes

`RUN_E2E_LIVE=true … npm run e2e:live:story` (with `GOOGLE_API_KEY` + `CRED_GAMAROFF_GIT_TOKEN`) drives dogfood `story.1.1` end-to-end, emits `./.e2e/live.dogfood-story1.report.json`, gates on invariants + budget, and tears down both pushed branches.
