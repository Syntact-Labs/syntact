import type {
  AgentArtifactNaming,
  AgentInstructionFragments,
} from '../../pipeline/agents/instruction-templates.ts';

/**
 * The develop-task work item's FR6 writable-section labels — the SINGLE SOURCE OF TRUTH for both
 * `taskAgentFragments` (below, for instruction assembly) and `taskDescriptor.writableSections` (the
 * `WorkItemDescriptor` contract field assembled in Story 15.4). Mirrors `storyWritableSections`
 * (`pipelines/develop-story/story-agent-fragments.ts`) but carries the TASK doc headings.
 *
 * Lives in this `@mastra/core`-free module so the instruction-assembly + fragment specs can import it
 * under `--experimental-strip-types` (`task-descriptor.ts` pulls in `@mastra/core` via the Agent objects
 * and cannot be spec-loaded, so the fragment DATA is split out here — same split as the story side).
 *
 * The four labels the develop builder names explicitly (`sectionLabels` below — tasks/devAgentRecord/
 * changeLog/status) MUST each be present in this list, or `buildDevelopInstructions(taskAgentFragments)`
 * throws via the `section()` guard. The remaining entries (Completion Notes / File List / Debug Log
 * References) are the dev-record subsections the task doc carries.
 * [Source: develop-task skill §Authorized Task Updates; docs/tasks/* headings; story.15.4 AC1 / Task 2]
 */
export const taskWritableSections: readonly string[] = [
  'Progress Tracking', // ≈ Tasks / Subtasks (subtask/phase ticks)
  'Implementation Record', // ≈ Dev Agent Record
  'Completion Notes',
  'File List',
  'Debug Log References',
  'Change Log',
  'Status',
];

/**
 * The actual task-doc markdown headings the deterministic dev-record tool writes to (FR9(b)). Mirrors
 * the story heading literals hardcoded in `tools/develop-story/dev-record.ts`, re-flavoured for a task
 * doc. Consumed by `resolveTaskStep`, which sets them on `requestContext` so the (work-item-neutral)
 * dev-record tool sources its heading-target regexes from these instead of the hardcoded story headings.
 * Story headings default in the tool ⇒ develop-story stays byte-equivalent. [Story 15.4 / FR9(b)]
 */
export const taskDocHeadings = {
  tasks: 'Progress Tracking',
  devAgentRecord: 'Implementation Record',
  changeLog: 'Change Log',
  status: 'Status',
} as const;

/** How the develop-task work item names its co-located QA gate + bug files (FR8/FR11 — supplied here, NOT in `descriptor.artifactNaming`, per Story 15.3 scoping; bug pattern task.44). */
const taskArtifactNamingFragment: AgentArtifactNaming = {
  gateFilePattern: 'task.{id}.gate.{num}.{name}.yml',
  bugFilePattern: 'task.{id}.bug.{num}.{slug}.md',
};

/**
 * `taskAgentFragments` — the develop-task descriptor's instruction fragments. Supplies the work-item
 * label, the FR6 writable-section labels, artifact naming, the work-item nouns, the re-labelled review
 * dimensions, and the task doc section labels that the shared role templates
 * (`pipeline/agents/instruction-templates.ts`) interpolate to rebuild the six task agents' instructions
 * from templates rather than forked prose (FR8).
 *
 * Lives in the descriptor layer (`pipelines/`) and references only the generic template TYPES — the
 * allowed `pipelines/` → `pipeline/` direction. `@mastra/core`-free (the assembly spec imports it).
 * [Source: story.15.4 AC1 / Task 2; story-agent-fragments.ts]
 */
export const taskAgentFragments: AgentInstructionFragments = {
  pipelineLabel: 'develop-task',
  writableSections: taskWritableSections,
  artifactNaming: taskArtifactNamingFragment,
  workItemNoun: 'task',
  criteriaLabel: 'Success Criteria',
  reviewDimensionLabels: {
    // A task has no parent epic + no prior-story chain — re-label the two story-shaped review dimensions
    // to their task equivalents (scope/PRD alignment + dependency continuity). The seven
    // `reviewOutputSchema` discriminator keys are UNCHANGED — only the human-facing prose labels differ.
    alignment: 'PRD / Scope Alignment',
    continuity: 'Dependency Continuity',
  },
  sectionLabels: {
    tasks: 'Progress Tracking',
    devAgentRecord: 'Implementation Record',
    changeLog: 'Change Log',
    status: 'Status',
  },
};
