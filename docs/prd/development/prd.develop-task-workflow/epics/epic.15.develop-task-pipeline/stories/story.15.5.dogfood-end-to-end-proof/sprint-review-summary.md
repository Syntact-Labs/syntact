# Sprint Review Summary — Story 15.5: Dogfood end-to-end proof

**Status:** ✅ Accepted (Path B descope — 2026-06-18)
**Acceptance Date:** 2026-06-18
**PR:** [#196](https://github.com/Gamaroff/syntact/pull/196) (harness + gates → epic branch)
**Issue:** [#191](https://github.com/Gamaroff/syntact/issues/191)
**QA Gate:** WAIVED (90/100) — deterministic half PASS; AC2/AC4 formally superseded, not deferred

## Summary

Story 15.5 has two surfaces: a **deterministic resume harness** (AC3, delivered) and a
**model-backed dogfood run** of `task.8` (AC2/AC4, formally superseded). The deterministic half —
`src/mastra/pipelines/develop-task/develop-task-resume.harness.ts` — round-trips a task-shaped
snapshot through the production `resumeDevelopStoryRun` entrypoint on both warm (re-attach) and cold
(re-clone) paths, proving E4 (`workItemBranch ?? storyBranch`), FR12a, and NFR8.

**Path B descope (2026-06-18 maintainer decision):** AC2 (drive `task.8` resolve→commit through
`developTaskWorkflow`) and AC4 (recording that run as the epic.14 abstraction eval) are **formally
superseded by AC3** rather than deferred. The reserved subjects `task.8`, `task.9`, and `task.13`
have all since been driven through `developTaskWorkflow`/`developStoryWorkflow` in real development
(PRs #198, #199, #202), so the pipeline has been dogfooded end-to-end in practice; the deterministic
harness is the durable proof.

## Acceptance Criteria

- **AC1** — dogfood subject reserved + resolvable (verified: no merged `feature/task.8.*`; registry `📋 Planned` at run time). ✅
- **AC2** — model-backed dogfood run. **Superseded** — pipeline proven end-to-end by PRs #198/#199/#202. ✅ (ratified)
- **AC3** — deterministic resume harness (`develop-task-resume.harness.ts`); warm + cold green (2/2). ✅
- **AC4** — run recorded as epic.14 abstraction eval. **Superseded** — zero `pipeline/` patches required to build the harness; abstraction held clean (E1/E2/E3/E4+FR8+FR9(b) all zero gaps). ✅ (ratified)
- **AC5** — full suite 740/740 unchanged; `tsc --noEmit` clean; `mastra build` green; `git diff` = harness only (NFR7). ✅

## Technical Details

- **New file:** `src/mastra/pipelines/develop-task/develop-task-resume.harness.ts` (only new source file).
- **No `pipeline/` change** — reused `resumeDevelopStoryRun` verbatim on a task snapshot (NFR7).
- **E4 proof:** `storyBranch` intentionally unset; only `workItemBranch` carries the branch, exercising the `workItemBranch ?? storyBranch` read added by 15.4.

## QA & Compliance

- QA gate WAIVED (90/100): deterministic AC3/AC5 PASS with zero defects; AC2/AC4 waived per explicit maintainer decision.
- Security (NFR8): fake git token confirmed absent from serialized state/snapshot.
- No `pipeline/` behaviour change; tracker specs 8/8 green.

## Known Limitations

- The model-backed dogfood run (AC2) is superseded, not recorded with run-time loop-iteration counts.
  The abstraction's clean run is instead evidenced by the zero-patch harness build and PRs #198/#199/#202.

## Impact

Proves the `developTaskWorkflow` resume path and the epic.14 `WorkItemDescriptor`/factory abstraction
hold for a second concrete work-item type without any local `pipeline/` patch, closing epic 15 cleanly.
