---
epic_number: 16
title: "Live Dogfood Test & Analytics Loop"
domain: "development"
status: "📋 Planned"
priority: "High"
estimated_stories: 0
estimated_tasks: 3
created: 2026-07-02
target_completion: 2026-07-31
prd_source: "docs/prd/development/prd.pipeline-framework/prd.pipeline-framework.md"
github_issue: null
last_reviewed: 2026-07-02
---

# [Epic 16] Live Dogfood Test & Analytics Loop - Brownfield Enhancement

## Epic Goal

Turn the live dogfood exercise (`Gamaroff/syntact-dogfood` task.1 / story.1.1) into a repeatable,
one-command test cycle — **reset → run → archive → analyse → findings** — with durable per-run
analytics, so pipeline issues are found by data instead of by re-reading raw JSON and stdout logs,
and the iterative **debug → test → analyse → fix** loop closes without manual runbook steps.

## Epic Description

**Source PRD**: [View document](https://github.com/Gamaroff/syntact/blob/develop/docs/prd/development/prd.pipeline-framework/prd.pipeline-framework.md)

**Existing System Context:**

- Current relevant functionality: `scripts/e2e/run-e2e-live.ts` (task.66/task.70) drives real-token
  develop-task / develop-story runs against the dogfood repo, emits a `RunReport`
  (`src/mastra/evals/run-report.ts`, schema v3), gates on structural invariants + budget
  (`run-report-diff.ts` structural mode), tears down remote feature branches, and writes findings
  (`src/mastra/evals/finding.ts`) that `scripts/e2e/findings-to-task-stub.ts` turns into draft task
  stubs (task.67). The zero-token `file://` sibling (`run-e2e-file.ts`, task.64/68) diffs against
  committed baselines (`src/mastra/evals/e2e/*.baseline.json`).
- Technology stack: TypeScript (ESM, Node ≥22.13), Mastra `@mastra/core`, `zod ^4`, LibSQL durable
  state + DuckDB observability, test runner `node --experimental-strip-types`, tsx harnesses, Biome.
- Integration points: dogfood GitHub remote (branches, PRs) via `CRED_GAMAROFF_GIT_TOKEN`/octokit;
  `.e2e/` report/finding artifacts; `docs/testing/e2e-trend.jsonl` (file-variant trend);
  `pipelineStateSchema` (`src/mastra/pipeline/state/pipeline-state.ts`).

**Pain today (why this epic):**

- Per-run live reports are **overwritten** (fixed filename `.e2e/live.<scenario>.report.json`) — no
  durable history; live runs never feed a trend file.
- Gate/QA-cycle/stage progress is only visible in stdout `[pipeline:stage-N]` logs and
  version-fragile trace spans — not queryable after the fact.
- Reset between runs is split across a manual runbook (`task.39` plan §Cleanup: PR close, status
  check, branch delete) and the runner's partial teardown; leftover PRs accumulate on the dogfood
  remote.
- `scripts/dogfood-task1-run.sh` carries a third, spec-unguarded copy of the NON_ACCEPT terminal
  reasons (drift risk vs `run-outcome.ts` / `pipeline-state.ts`).

**Enhancement Details:**

- What's being added/changed: a one-command cycle orchestrator (`npm run dogfood:cycle`) composed of
  a standalone reset (`dogfood:reset`: PR close + branch sweep + work-item status precondition), the
  existing live runner as the run engine, timestamped per-run report archiving under
  `.e2e/archive/live/`, a committed `docs/testing/live-trend.jsonl`, a cross-run analytics report
  (`npm run live-report`: accept-rate, terminalReason/gate distributions, cycle counts,
  duration/token trends, anomalies), and — phase 2 — per-stage completion events
  (`stageEvents`: stage, ISO timestamp, running token total) in pipeline state, folded into
  RunReport v4 and the analytics.
- How it integrates: composes the existing e2e framework (run-report, run-report-diff, finding,
  findings-to-task-stub, run-e2e-live) rather than adding a parallel system; the state change is
  additive-only (`stageEvents` array via `withStageEvent`); the report bump follows the established
  baseline-regeneration pattern (v2→v3 precedent).
- Success criteria: see below.

## Success Criteria

1. `npm run dogfood:cycle` executes reset → live run → archive → analytics → findings for
   `--kind task|story` with a documented exit-code contract (0 accepted / 1 regression-or-non-accept
   / 2 usage / 3 precondition); no manual runbook steps remain for a re-run.
2. Every live run leaves a timestamped, never-overwritten report under `.e2e/archive/live/`;
   `docs/testing/live-trend.jsonl` accumulates one committed row per live run.
3. `npm run live-report` aggregates accept-rate, terminalReason/gate distributions, cycle counts,
   durations, tokens, and anomalies across archived live runs.
4. Pipeline state carries per-stage completion events; RunReport v4 exposes them
   (`volatile.stageEvents` + `stable.stageSequence`); analytics reports per-stage durations.
5. One live task.1 cycle and one live story.1.1 cycle executed via the new command; the story accept
   is recorded as the first develop-story live-accept proof (task.70 SC5). If the story run
   non-accepts, findings/stubs are emitted and a fix task drafted — the epic stays open on this
   criterion until a later cycle accepts (never waived).
6. `scripts/dogfood-task1-run.sh` retired; `task.53.bug.4` re-verified/closed off the task.1 run
   evidence.

## Tasks Breakdown

This epic ships as **standalone technical tasks** under `docs/tasks/` (frontmatter `epic: epic.16`),
not stories — the work is test/tooling infrastructure with no user-facing feature surface.

> **Execution order:** 71 → 72 → 73. Task 72 depends on 71 (archive layout + trend schema);
> task 73 is code-independent of 72 but lands last so analytics stay consumable at every step.

### Tasks Overview

| Task | Status         | Priority | Description                                                                 |
| ---- | -------------- | -------- | --------------------------------------------------------------------------- |
| 71   | ❌ Not Started | High     | One-command dogfood live cycle: reset (PR close + branch sweep + status precondition), run, archive, trend append; retire `dogfood-task1-run.sh` |
| 72   | ❌ Not Started | High     | Live-run analytics report (`npm run live-report`): cross-run aggregation + anomaly detection over archived reports/trend |
| 73   | ❌ Not Started | Medium   | Pipeline stage telemetry: `stageEvents` in state, RunReport v4 (`stageSequence`), per-stage duration/token analytics |

**Status Indicators**:

- ❌ Not Started
- 🔄 In Progress
- ⚠️ Blocked
- ✅ Complete

## Task Flow

```mermaid
---
title: Epic 16 value stream — one-command live dogfood loop
---
flowchart LR
  T71["Task 71<br/>dogfood:cycle + reset + archive<br/>(retire dogfood-task1-run.sh)"]
  T72["Task 72<br/>live-report analytics<br/>(accept-rate, distributions, anomalies)"]
  T73["Task 73<br/>stage telemetry<br/>(stageEvents → RunReport v4)"]
  PROOF["Live proofs<br/>task.1 cycle (closes task.53.bug.4)<br/>story.1.1 cycle (task.70 SC5)"]

  T71 --> T72 --> T73
  T71 --> PROOF
  T73 -. per-stage analytics enrich .-> PROOF
```

## Compatibility Requirements

- [ ] Existing e2e contracts unchanged — `run-e2e-live.ts` behaviour is preserved (helpers move to
  `scripts/e2e/dogfood-remote.ts` and are imported back); the fixed-filename report stays in place
  so existing tooling keeps working; `e2e-report`/`e2e-trend.jsonl` (file variant) untouched.
- [ ] State schema changes additive-only — `stageEvents` defaults to `[]`; pre-change suspended runs
  remain resumable.
- [ ] RunReport v4 follows the established schema-bump pattern — all committed baselines regenerate
  in the same PR; `live-report` skips pre-v4 archives with a warning.
- [ ] Dogfood repo invariant respected — reset never pushes to dogfood `develop`/`main`; a flipped
  work-item status aborts with exit 3 (fix goes through a revert PR, never a hand-push).
- [ ] PR-closure blast radius bounded — only PRs whose head matches
  `feature/{task,story,epic}.*` are swept; `--dry-run` previews every action.

## Risk Mitigation

- **Primary Risk:** the reset automation acting on the wrong dogfood remote objects (closing a human
  PR, deleting a non-pipeline branch).
- **Mitigation:** pure, spec-tested selection filters; `--dry-run` mode; never touches
  `develop`/`main`; branch globs come from the same `TASK_CONFIG`/`STORY_CONFIG` the runner already
  uses for teardown.
- **Secondary Risk:** RunReport v4 churn breaking the file-variant baseline gate — mitigated by
  regenerating all baselines in the same PR (v2→v3 precedent) and a compile-enforced
  `FIELD_SEVERITY` entry.
- **Rollback Plan:** each task is a single PR — revert the PR to undo it. Task 73's state field is
  additive; reverting it strands no runs. The retired shell script is recoverable from git history.

## Definition of Done

- [ ] All 3 tasks accepted with success criteria met.
- [ ] Full suite green after each task: `npm run typecheck && npm run lint && npm test`,
  `npm run harness`, `npm run e2e:file -- --check`.
- [ ] One live task.1 cycle and one live story.1.1 cycle executed via `dogfood:cycle`, evidence
  recorded (`task.53.bug.4` closure; task.70 SC5 proof or emitted findings + drafted fix task).
- [ ] `docs/testing/live-trend.jsonl` committed with the proof-run rows.
- [ ] Documentation updated: `docs/development/syntact-dogfood-repo.md` reset section points at
  `npm run dogfood:reset`; runbook references to `dogfood-task1-run.sh` marked superseded.

## Completion Tracking

**Epic Progress**: [0%] (0 of 3 tasks accepted)

**Timeline**:

- **Started**: [Date]
- **Target**: 2026-07-31
- **Completed**: [Date]

**Task Completion**:

- Task 71: ❌ Not Started
- Task 72: ❌ Not Started
- Task 73: ❌ Not Started

**Update Progress**: Calculate as (completed tasks / total tasks) × 100
