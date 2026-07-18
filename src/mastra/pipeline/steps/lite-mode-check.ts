/**
 * Pure routing predicate for the FR17 traceability-mapper gate (Story 10.5, Task 3).
 *
 * No `@mastra/core` imports — this module MUST load under `node --experimental-strip-types` so it
 * can carry a co-located `.spec.ts`. Mirrors the `shouldExitDevelopLoop` / `shouldExitQaLoop`
 * pure-predicate pattern: a single exported function, no side-effects.
 *
 * The traceability mapper runs ONLY when all three hold (FR17 / R3-24):
 *   - pipelineMode === 'standard'   (never in lite mode)
 *   - hasSuccessCriteriaTable       (the story has an AC section with ≥1 numbered item)
 *   - acCount > 2                   (more than two numbered ACs)
 *
 * Every other combination (lite mode, no AC section, ≤2 ACs, undefined pipelineMode) returns false.
 */
export function shouldRunTraceabilityMapper(state: {
  pipelineMode?: string;
  hasSuccessCriteriaTable?: boolean;
  acCount?: number;
}): boolean {
  return (
    state.pipelineMode === 'standard' &&
    state.hasSuccessCriteriaTable === true &&
    (state.acCount ?? 0) > 2
  );
}

/**
 * Pure routing predicate for the task.40 diff-level code-review gate. Mirrors
 * {@link shouldRunTraceabilityMapper}'s single-function, side-effect-free shape.
 *
 * The code-review agent runs ONLY in standard mode — lite mode (low-risk, single-module, <3-task work
 * items) skips it to keep the lite path cheap (per-cycle review cost across the 5-cycle loop, task.40
 * Risk #3). Unlike the mapper it does NOT key on the AC table / count: a change's diff is reviewable
 * regardless of how many success criteria the doc enumerates. Every non-standard mode (lite, undefined
 * pipelineMode) returns false.
 */
export function shouldRunCodeReview(state: { pipelineMode?: string }): boolean {
  return state.pipelineMode === 'standard';
}
