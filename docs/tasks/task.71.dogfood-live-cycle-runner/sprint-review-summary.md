# Sprint Review Summary — Task 71

**Task:** One-command live dogfood cycle (reset → run → archive → trend)
**Status:** ✅ ACCEPTED (2026-07-03)
**PR:** [#335](https://github.com/Gamaroff/syntact/pull/335) → develop
**Epic:** epic.16 (Live Dogfood Test & Analytics Loop)
**QA Gate:** PASS (100/100)

## What shipped

A single command (`npm run dogfood:cycle`) that turns the live dogfood exercise into a repeatable
loop — reset → run → archive → trend → analytics-hook → findings — replacing the manual task.39
runbook end to end.

- **`npm run dogfood:reset`** — closes leftover pipeline PRs (heads matching `feature/{task,story,epic}.*`
  only), sweeps leftover branches, verifies the work item is still `ready-for-development` (terminal
  status → exit 3, never a hand-push). `--kind` + `--dry-run`.
- **`npm run dogfood:cycle[:story]`** — composes the existing live runner (spawned as a child) with
  durable timestamped report archiving under `.e2e/archive/live/`, a committed
  `docs/testing/live-trend.jsonl` (one row/run, runId-idempotent), an analytics hook (task.72), and
  auto findings→task-stub on regression. Exit contract: 0 accepted / 1 regression / 2 usage / 3 precondition.
- Retired `scripts/dogfood-task1-run.sh` (the third, spec-unguarded copy of the NON_ACCEPT reasons).

## Key technical details

- Pure logic split into strip-types-safe `*-core` modules (`dogfood-remote-core`, `dogfood-cycle-core`,
  `live-trend`) with 24 new specs; octokit PR surface isolated to the tsx-only `dogfood-remote.ts`.
- Credentials via the `resolveSecret` tracker-auth seam; authed URLs never logged.
- Composes the existing e2e framework (run-report, finding, findings-to-task-stub) rather than forking it.

## Testing & QA

- 1382/1382 tests pass; `e2e:file --check` PASSED (helper extraction byte-equivalent); typecheck + lint clean.
- Live `dogfood:reset --dry-run` verified against the real remote (found PR #23, read status, scoped sweep) —
  which surfaced and fixed a stale `workItemRef` path.
- Adversarial diff review: 2 low findings (unguarded PR-list call; duplicated budget constants), both fixed in-cycle.

## Known limitations / follow-up

- **SC3 (live archive/trend) and SC5 (close task.53.bug.4)** require a real-token live run — deferred to
  the epic.16 live proof cycle (opt-in; the task.70 pattern).
- **task.72** (cross-run `live-report` analytics) and **task.73** (per-stage telemetry) are the planned
  epic.16 follow-ups; the analytics step is currently a placeholder print.

## Impact

Live dogfood runs now leave durable, queryable evidence and re-run with one command — the foundation for
the iterate → debug → analyse → fix loop the user asked for.
