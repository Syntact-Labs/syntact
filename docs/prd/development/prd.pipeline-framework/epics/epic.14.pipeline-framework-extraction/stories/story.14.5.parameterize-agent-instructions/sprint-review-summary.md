# Sprint Review Summary — Story 14.5

**Story:** Parameterize agent instructions (shared templates + descriptor fragments)
**Status:** ✅ Accepted (2026-06-15)
**PR:** #182 (→ `feature/epic.14.pipeline-framework-extraction`)
**QA Gate:** PASS (100/100)

## Summary

Fifth and final code story of Epic 14. Factored the six develop-story pipeline agents' inline `instructions`
strings into shared, work-item-agnostic role templates (`pipeline/agents/instruction-templates.ts`) plus
descriptor-supplied fragments (`pipelines/develop-story/story-agent-fragments.ts`), and re-pointed each
agent's `instructions` field at the assembled string. A future descriptor's agents are now rebuilt from
templates rather than hand-authored per pipeline.

## Acceptance Criteria Met

- **AC1** — shared role templates exist for all six roles (review/develop/qa/qaFix/finalise/commit).
- **AC2** — agents rebuilt from templates + story fragments; identical structured outputs.
- **AC3** — agent-output discriminated-union schemas unchanged (frozen).
- **IV1–IV3** — 57 spec files + 12 harnesses pass with assertions unedited; enforcement path unchanged; assembled strings character-identical to baselines.

## Key Technical Details

- New `instruction-templates.ts` (six builders, shared sub-fragments, `section()` label helper) + `instruction-baselines.ts` (frozen byte-equivalence oracle).
- New `story-agent-fragments.ts` (`@mastra/core`-free) with single-source `storyWritableSections`, consumed by both the fragments and `storyDescriptor`.
- `pipelineLabel` interpolated into every role opening — the seam that lets a future develop-task descriptor reuse the templates.

## Testing & QA

- 675 tests across 58 spec files (57 pre-existing unedited + 1 added byte-equivalence spec) + 12 harnesses — all green.
- `tsc --noEmit` clean. Output schemas, `clarification.ts`, tools, and `isWritableStorySection` all frozen.

## Impact

- Removes six hand-authored instruction blobs in favour of role-generic templates; adds the first automated proof for the agent instruction prose (a previously untested surface). Behaviour-preserving — no runtime change.

## Known Limitations / Follow-ups

- The develop-task descriptor that consumes these templates is prd.B / Epic 15 (out of scope).
- `source-tree.md` refresh for the `pipeline/`/`pipelines/` layers is tracked under the docs-truth pass (task.4).
