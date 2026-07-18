# Sprint Review Summary — Task 37

**Task:** Full-spine deterministic harness for the develop-task Mastra workflow
**Status:** ✅ Accepted — 2026-06-25
**PR:** [#251](https://github.com/Gamaroff/syntact/pull/251) → `develop`
**Issue:** [#248](https://github.com/Gamaroff/syntact/issues/248)
**QA Gate:** PASS (95/100)

## Summary

Added a deterministic, model-free harness that drives the **real** `createDevelopPipeline(taskDescriptor)` spine end-to-end — provision → resolve → branch → develop loop → PR → QA gates → finalise → commit — against a seeded `file://` origin at **zero model/API cost**. It is the CI-safe regression net proving the assembled spine's `.then`/`.branch`/`.dountil` wiring and gate routing are correct.

## Success Criteria Met

- ✅ Harness green 6/6, deterministic across runs (Phase-0 `mock.module` spike · happy path → `{ ok:true, commitHash }` · Test Runner Gate route · scoped Lint block E1 + inverse E2 · Static Gate HALT)
- ✅ Zero outbound model/tracker calls (call-count spy + null-token tracker)
- ✅ `npm run typecheck` + biome lint clean; `npm test` 1088/0 (harness excluded)
- ✅ No production source modified; docs + dogfood note updated

## Key Implementation Details

- Stubs the six descriptor role agents and replaces the five module-singleton analysis helpers via `node:test` `mock.module` (first use in the repo); stubs are `.parse()`d through the real output schemas so schema drift fails at author time.
- Establishes a reusable stub-descriptor + helper-mock seam that task.38 (live agent-contract smoke) will mirror.

## Files

- **New:** `src/mastra/pipelines/develop-task/develop-task-fullspine.harness.ts`
- **Config:** `package.json` — `harness` script gains `--experimental-test-module-mocks`
- **Docs:** `docs/development/dogfood-test-repo.md`; `docs/tasks/task-registry.md`

## Integration Findings (surfaced by the first real full-spine run)

1. `mock.module` requires Node's `--experimental-test-module-mocks` flag (now wired into `npm run harness`).
2. A hostless `file://` URL needs an explicit `repoHost` or `parse-repo-url` HALTs; the tracker then no-ops via `resolveTracker`'s null-token fallback (not the `provider==='none'` path the task assumed).
3. A stubbed develop agent must write a real source file, else `create-pr` has nothing to ship (the report is FR8-excluded).

## Known Limitations / Future Work

- Wall-clock ~90s for 6 full-spine runs (non-blocking; future clone-pooling).
- Pre-existing flake in `resume-run.harness.ts:222`'s `< 2000ms` NFR3 assertion under full-suite load (separate hardening task).

## Demo Notes

`npm run harness` (or run the single file with `--experimental-test-module-mocks`) → 6/6 green, no network, no tokens.
