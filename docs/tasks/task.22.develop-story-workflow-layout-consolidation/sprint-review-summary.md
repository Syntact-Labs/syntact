# Sprint Review Summary — Task 22

**Task:** Consolidate develop-story under `pipelines/` + neutralise the shared `pipeline/` layer
**Status:** ✅ Accepted (2026-06-20)
**PR:** [#221](https://github.com/Gamaroff/syntact/pull/221) → develop
**Issue:** [#220](https://github.com/Gamaroff/syntact/issues/220)

## Summary

Behaviour-preserving structural refactor of the Mastra develop pipelines. Consolidated all develop-story workflow files into a single `src/mastra/pipelines/develop-story/` directory (mirroring `pipelines/develop-task/`) and relocated the story-specific code that still lived in the generic `src/mastra/pipeline/` layer, making the shared layer genuinely work-item-neutral.

## Key Changes

- Moved `state.ts`, `resolve-story-step.ts` (flattened from `steps/`), and 5 `*.harness.ts` into `pipelines/develop-story/`; removed `workflows/develop-story/`.
- Moved `resolve-story.ts` + spec out of the generic layer into `pipelines/develop-story/`.
- Replaced the generic story-shaped input schema with a work-item-neutral `pipelineInputSchema`/`PipelineInput`; relocated the story schema to a self-contained `pipelines/develop-story/input-schema.ts` supplied via the descriptor `inputSchema?` seam.
- Swept all importers (state ×8, resolve-story ×5, resolve-story-step ×1, input-schema fixtures ×2).

## Testing & QA

- `npm run typecheck` + `npm run lint`: green
- `npm test`: 935/935 pass (56 suites, 0 fail)
- Touched pipeline harnesses: 12/12 pass
- `git grep`: zero dangling imports for the old paths
- QA Gate: PASS (100/100)

## Impact

- One directory per pipeline — symmetric, navigable layout.
- Generic `pipeline/` production code is now work-item-neutral.
- Durable composed state schema (`work-item-extension.ts`) untouched — both develop-story and develop-task paths byte-equivalent.
- Unblocks task.23 (resolve-step/helper deduplication).

## Known Limitations / Future Work

- task.23 — collapse the duplicated `resolveStoryRef`/`resolveTaskRef` logic now that both sit in symmetric `pipelines/` locations.
- Out of scope (by design): residual generic→`agents/`/`tools/develop-story` coupling in `work-item-extension.ts` / `workspace/cleanup.ts` (defended in their own comments).
