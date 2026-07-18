# Sprint Review Summary — Task 67

**Task:** task.67 — Closed-loop e2e: findings → advisory draft task-doc stubs
**Status:** ✅ Accepted (2026-07-02)
**PR:** [#329](https://github.com/Gamaroff/syntact/pull/329) → develop · **Issue:** [#328](https://github.com/Gamaroff/syntact/issues/328)
**QA Gate:** PASS (100/100) · **QA Cycles:** 1 (CONCERNS → PASS)

## Summary

Closed the eval framework's detect→fix loop. task.64–66 detect structural regressions as `Finding`s; task.67
formalises the `Finding` schema, persists findings from both e2e runners, and adds an advisory generator that
turns a findings JSON into a draft task-doc stub + a `/create-task` hint — feeding the same create-task →
develop-task cycle that develops everything else. Deliberately advisory: no auto-numbering, no `docs/tasks/`
dir, no `task-registry.md` mutation.

## Success Criteria Met (5/5)

1. `diffRunReport` emits `Finding`s validated by a shared zod schema, each carrying `frameworkSha`.
2. Both runners persist `result.regressions` to `./.e2e/findings/` on regression.
3. `npm run e2e:findings` renders a valid draft stub + `/create-task` hint; re-run does not re-ingest its own stubs.
4. Generator makes NO change under `docs/tasks/` or to `task-registry.md` (advisory only — verified).
5. CI uploads findings + prints the hint on regression; `npm test`/`typecheck`/`lint` green.

## Key Features Implemented

- **`src/mastra/evals/finding.ts`** — enriched `Finding` zod schema (`frameworkSha` required, `stage` optional) + `parseFindings`/`serializeFindings` (`@mastra/core`-free).
- **`run-report-diff.ts`** — imports/re-exports `Finding`; `strict`/`structural` builders populate `frameworkSha` + stage-scoped `stage`.
- **Findings persistence** — both e2e runners write validated findings JSON to `.e2e/findings/` on regression and clear stale findings at startup.
- **`scripts/e2e/findings-to-task-stub.ts`** (`npm run e2e:findings`) — advisory generator: pure `renderTaskStub` + guarded `main`, per-file parse isolation, `*.stub.md` output (never re-ingested).
- **CI** — `e2e.yml`/`e2e-live.yml` echo the `/create-task` hint (scoped to the gate step's conclusion) and upload `.e2e/findings/*.json`.

## Testing & QA

- Unit: full suite **1352/1352** pass (new `finding.spec.ts`, `findings-to-task-stub.spec.ts`; updated `run-report-diff.spec.ts`).
- Static: `tsc --noEmit` + `biome lint` clean.
- Manual: synthetic findings → stub + hint; re-run safe; no `docs/tasks/`/registry mutation.
- QA: adversarial diff code review (blocking mode) — 1 low-sev CI finding + cleanups, all fixed in qa-fix cycle 1.

## Files Modified

`src/mastra/evals/finding.ts` (+spec), `run-report-diff.ts` (+spec), `scripts/e2e/run-e2e-file.ts`,
`run-e2e-live.ts`, `findings-to-task-stub.ts` (+spec), `package.json`, `.github/workflows/e2e.yml`,
`e2e-live.yml`.

## Known Limitations / Future Work

- Optional grouped-vs-per-finding stub mode (review Optional #2) deferred — safe to decide if stub sprawl appears.

## Impact

The framework's own quality now feeds the same pipeline that develops everything else — a genuine closed loop
from "the framework regressed" to "a ready-to-run draft fix task."
