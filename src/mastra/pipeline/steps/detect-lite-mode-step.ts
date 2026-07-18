import * as fs from 'node:fs';
import { createStep } from '@mastra/core/workflows';
import { z } from 'zod';
import { withStageEvent } from '../state/stage-events';
import { workItemPipelineStateSchema } from '../state/work-item-extension';
import { decideLiteMode } from './detect-lite-mode';
import { parseLiteModeInputs, parseSuccessCriteria } from './lite-mode-inputs';

const detectLiteModeOutputSchema = z.object({
  ok: z.literal(true),
  pipelineMode: z.enum(['lite', 'standard']),
  // Story 10.5: traceability-mapper gate signals (R3-24 / FR17)
  hasSuccessCriteriaTable: z.boolean(),
  acCount: z.number().int(),
});

/**
 * Phase-0 lite-mode classification step (Story 10.1, Task 3; Story 12.3, Task 3).
 *
 * Writes `pipelineMode` to state through the pure `decideLiteMode` helper. Non-blocking by
 * construction — always `{ ok: true }`, never HALTs.
 *
 * Story 12.3 (Task 3): the `pipelineMode` decision is now the deterministic FR3 three-condition rule
 * — `risk_level` low/absent AND `< 3` Tasks AND single-module scope — derived from the resolved story
 * file by `parseLiteModeInputs` and decided by `decideLiteMode`. The Story-10.1 `approvalGates` input
 * no longer determines the mode.
 *
 * Story 10.5 (Task 2): additionally parses the resolved work-item file for its criteria count and
 * emits `hasSuccessCriteriaTable` / `acCount` (R3-24), sharing the single `content` read with the FR3
 * classification. Task 14: that parsing is now delegated to the pure, dual-vocabulary
 * `parseSuccessCriteria` helper so a develop-task `## N. Success Criteria` section (checkbox items,
 * numeric heading prefix) is recognised the same way a develop-story `## Acceptance Criteria` section
 * is — output stays byte-equivalent for stories.
 * [Source: story.10.1 Task 3; story.10.5 Task 2; story.12.3 Task 3; task.14; prd §FR3/§FR17]
 */
export const detectLiteModeStep = createStep({
  id: 'detect-lite-mode',
  description: 'Phase 0: classify the run as lite or standard, and emit the AC-count gate signals.',
  inputSchema: z.object({}).passthrough(),
  outputSchema: detectLiteModeOutputSchema,
  stateSchema: workItemPipelineStateSchema,
  execute: async ({ state, setState }) => {
    // `resolvedWorkItemFile` is the work-item-agnostic doc path (story OR task), written at Phase 0 by
    // both resolve steps. The `?? resolvedStoryFile` tail covers a pre-genericization snapshot (CR2).
    // It is ALREADY an absolute clone-rooted path (Story 10.3 pattern; see qa-loop-body-step.ts "do NOT
    // re-join repoRoot()"), so read it directly.
    const workItemFileAbs = state.resolvedWorkItemFile ?? state.resolvedStoryFile;
    let hasSuccessCriteriaTable = false;
    let acCount = 0;
    // Fail-safe default: an absent/unreadable resolved work-item file → `standard`, so an
    // undiagnosable work item gets full QA depth, never the lighter path. The parsers run only inside
    // the existsSync branch — never on a missing file. [Source: story.12.3 Task 3 fail-safe; review #1 Q2]
    let pipelineMode: 'lite' | 'standard' = 'standard';

    if (workItemFileAbs && fs.existsSync(workItemFileAbs)) {
      const content = fs.readFileSync(workItemFileAbs, 'utf8');

      // FR3 three-condition classification (Story 12.3) — reuses the single `content` read below.
      pipelineMode = decideLiteMode(parseLiteModeInputs(content));

      // FR17 traceability-mapper gate signals — delegated to the pure, dual-vocabulary
      // `parseSuccessCriteria` helper (Task 14). Byte-equivalent for stories; now also recognises a
      // task `## [N.] Success Criteria` section with checkbox items.
      const sc = parseSuccessCriteria(content);
      hasSuccessCriteriaTable = sc.hasSuccessCriteriaTable;
      acCount = sc.acCount;
    }

    // Spread `...state` first (matches the existing write below) so no live fields are dropped.
    await setState({
      ...state,
      pipelineMode,
      hasSuccessCriteriaTable,
      acCount,
      ...withStageEvent(state, 'detect-lite-mode'),
    });
    return { ok: true as const, pipelineMode, hasSuccessCriteriaTable, acCount };
  },
});
