/**
 * Pure, `@mastra/core`-free lite-mode decision helper for `detectLiteModeStep`.
 *
 * Imports nothing — loads under the configured test runner
 * (`node --experimental-strip-types --test "src/**\/*.spec.ts"`). The `createStep` wrapper in
 * `detect-lite-mode-step.ts` (which imports `@mastra/core/workflows`) has no `.spec.ts`.
 * [Source: project memory — test-runner-strip-types-constraints]
 */

export type PipelineMode = 'lite' | 'standard';

/**
 * Work-item-derived inputs to the FR3 lite-mode rule (Story 12.3). Replaces the Story-10.1
 * `approvalGates` array — `pipelineMode` no longer keys on approval gates. The inputs are produced by
 * the dual-vocabulary parsers in `lite-mode-inputs.ts` (Task 14), so the field meanings below apply to
 * both develop-story and develop-task documents.
 */
export interface LiteModeInputs {
  /** lowercased `risk_level` frontmatter value; `undefined` when the field is absent (passes). */
  riskLevel?: string;
  /** count of top-level items: story Tasks under `## Tasks / Subtasks`, or task phases under `## Progress Tracking`. */
  taskCount: number;
  /** count of distinct module roots referenced by the story Dev-Notes File Locations, or the task Files Summary. */
  moduleCount: number;
}

/**
 * FR3 lite-mode rule (Story 12.3): `lite` ⟺ `risk_level` low/absent AND `< 3` Tasks AND
 * single-module scope. If ANY condition fails — including the two-of-three boundary — the mode is
 * `standard` (the default). Pure, import-free (strip-types-safe); the only source of the decision.
 * [Source: prd §FR3 line 218; references/develop-pipeline-lite-mode.md §Trigger Conditions]
 */
export function decideLiteMode(inputs: LiteModeInputs): PipelineMode {
  const riskOk = inputs.riskLevel === undefined || inputs.riskLevel.toLowerCase() === 'low';
  const tasksOk = inputs.taskCount < 3;
  const moduleOk = inputs.moduleCount === 1;
  return riskOk && tasksOk && moduleOk ? 'lite' : 'standard';
}
