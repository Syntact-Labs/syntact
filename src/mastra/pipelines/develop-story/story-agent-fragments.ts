import type {
  AgentArtifactNaming,
  AgentInstructionFragments,
} from '../../pipeline/agents/instruction-templates.ts';

/**
 * The develop-story work item's FR6 writable-section labels — the SINGLE SOURCE OF TRUTH for both
 * `storyAgentFragments` (below, for instruction assembly) and `storyDescriptor.writableSections` (the
 * `WorkItemDescriptor` contract field populated in 14.4, which imports it from here).
 *
 * It lives in this `@mastra/core`-free module so the instruction-assembly spec can import it under
 * `--experimental-strip-types`: `story-descriptor.ts` pulls in `@mastra/core` via the Agent objects and
 * therefore cannot be spec-loaded, so the fragment DATA is split out here (story.14.5 plan Task 5,
 * option a — keeps one definition rather than duplicating the list).
 * [Source: develop skill §Authorized Story Updates; story.14.4 storyDescriptor.writableSections]
 */
export const storyWritableSections: readonly string[] = [
  'Tasks / Subtasks',
  'Dev Agent Record',
  'Debug Log References',
  'Completion Notes List',
  'File List',
  'Change Log',
  'Status',
];

/** How the develop-story work item names its co-located QA gate + bug files (FR8/FR11; bug pattern task.44). */
const storyArtifactNaming: AgentArtifactNaming = {
  gateFilePattern: 'story.{epic}.{story}.gate.{num}.{name}.yml',
  bugFilePattern: 'story.{epic}.{story}.bug.{num}.{slug}.md',
};

/**
 * `storyAgentFragments` — the develop-story descriptor's instruction fragments. Supplies the work-item
 * label, the FR6 writable-section labels, and artifact naming that the shared role templates
 * (`pipeline/agents/instruction-templates.ts`) interpolate to rebuild the six story agents' instructions
 * (review / develop / qa / qaFix / finalise / commit) from templates rather than hand-authored prose.
 *
 * Lives in the descriptor layer (`pipelines/`) and references only the generic template TYPES — the
 * allowed `pipelines/` -> `pipeline/` direction. `@mastra/core`-free (the assembly spec imports it).
 * [Source: story.14.5 AC1 / Task 3; prd FR6 lines 160-162]
 */
export const storyAgentFragments: AgentInstructionFragments = {
  pipelineLabel: 'develop-story',
  writableSections: storyWritableSections,
  artifactNaming: storyArtifactNaming,
  // FR8 (Story 15.4) — the work-item nouns + review-dimension labels the shared builders interpolate.
  // These reproduce the EXACT pre-extraction story literals so `build*Instructions(storyAgentFragments)`
  // stays byte-identical to the `instruction-baselines.ts` baselines (proven by instruction-templates.spec.ts).
  workItemNoun: 'story',
  criteriaLabel: 'Acceptance Criteria',
  reviewDimensionLabels: {
    alignment: 'Epic Alignment',
    continuity: 'Previous Story Continuity',
  },
  // The FR6 write-surface labels the develop builder names (validated against storyWritableSections).
  // These exact strings reproduce the pre-extraction develop prose byte-for-byte.
  sectionLabels: {
    tasks: 'Tasks / Subtasks',
    devAgentRecord: 'Dev Agent Record',
    changeLog: 'Change Log',
    status: 'Status',
  },
};
