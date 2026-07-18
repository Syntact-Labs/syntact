import type { Step } from '@mastra/core/workflows';
import type { Agent } from '@mastra/core/agent';
import type { z } from 'zod';

/**
 * `WorkItemDescriptor` — the generic contract (FR2) that turns "the next pipeline is a fork" into
 * "the next pipeline is a descriptor". It carries everything `createDevelopPipeline` (the factory,
 * `../factory/create-develop-pipeline.ts`) needs that is *work-item-specific*; the factory supplies
 * everything that is generic (the spine wiring, the Phase -1 provision chain, the approval gates, the
 * bounded develop/QA loops, the resume/re-materialization machinery — all from `pipeline/`).
 *
 * The contract carries NO import dependency on a story-specific type or path — it is generic over the
 * work item. `storyDescriptor` (`pipelines/develop-story/story-descriptor.ts`) is its sole consumer in
 * Epic 14; a `taskDescriptor` is prd.B / Epic 15. The layering direction is one-way:
 * `pipelines/` → factory → `pipeline/`, never the reverse — so this module (in the generic `pipeline/`
 * layer) imports only `@mastra/core` *types*.
 *
 * Each field is the *abstraction of an existing develop-story behaviour*, not an invention:
 *   - `artifactNaming`   ⇐ `ensureReportForStory` (`tools/develop-story/implementation-report.ts`)
 *   - `branchStrategy`   ⇐ `deriveStoryBranch` (`pipelines/develop-story/resolve-story.ts`) + `ensureBranches`
 *   - `statusLifecycle`  ⇐ the status vocabulary `normalizeStatus` recognises, read by `shouldExitDevelopLoop`
 *   - `writableSections` ⇐ the FR6 write-surface rules (doc sections the agents may write)
 *   - `resolveStep`      ⇐ a Phase-0 workflow `Step` (story-ref → storyFile/epicId/storyId/epicBranch)
 *   - `agents`           ⇐ the six pipeline agent roles registered in `index.ts`
 *
 * [Source: prd FR2 lines 146-149; epic.14 §Story 14.4 AC; story.14.4 Dev Notes §Decomposition]
 */

/**
 * Work-item identity for artifact naming — story (`epic.story`) or task (`id`). The discriminated
 * union keeps `artifactNaming.report` work-item-agnostic (FR8/FR11) without a story-shaped param
 * leaking into the generic contract. [Story 15.3 / E3 — epic.14 NFR7 escalation]
 */
export type WorkItemReportIds =
  | { kind: 'story'; epicId: string; storyId: string }
  | { kind: 'task'; taskId: string };

/** How a work item names its co-located artifacts (the implementation report today; FR8/FR11). */
export interface ArtifactNaming {
  /**
   * Report base STEM (NOT the full filename), e.g. story => `'story.10.1'`, task => `'task.8'`.
   * The `{N}` run-number and the `.implementation.{N}.md` suffix are owned by
   * `ensureReportForStory`/`bootstrapReport` (`tools/develop-story/implementation-report.ts`) — the
   * descriptor abstracts only the stem. Consumed by the descriptor-supplied resolve step, which writes
   * the stem into `state.reportBaseName` (read by the report-creation call sites as
   * `ensureReportForStory({ reportStem })`). [Story 15.3 / E3]
   */
  report: (ids: WorkItemReportIds) => string;
}

/** How a work item derives its VCS branches (mirrors `deriveStoryBranch` + `ensureBranches`). */
export interface BranchStrategy {
  /**
   * Derive the work-item branch from the resolved doc file, e.g.
   * `/clone/.../story.10.1.linear-then-spine.md => 'feature/story.10.1.linear-then-spine'`.
   * Returns `null` for a non-work-item basename (the `deriveStoryBranch` contract). Consumed by the
   * factory's Stage-1 create-branch step.
   */
  workItemBranch: (resolvedFile: string) => string | null;

  /**
   * Whether the work-item branch is cut from a parent (epic) branch (story) or directly from
   * `baseBranch` with no parent (task). Defaults to `true` (story) when omitted ⇒ develop-story stays
   * byte-equivalent. `taskBranchStrategy` sets `false`, selecting the no-epic `ensureStandaloneBranch`
   * path in `create-branch-step` and the `base = baseBranch` target in `create-pr-step`.
   * [E2 escalation — Story 15.2; epic.14 contract change, NFR7]
   */
  hasParentBranch?: boolean;
}

/**
 * The status vocabulary the develop-loop exit predicate / status audit recognise (Draft→…→Done).
 * Abstracts `normalizeStatus` + the `['in-progress','ready-for-review','accepted']` set the develop
 * loop body audits against. In 14.4 this is typed + populated; the develop-loop-check ⇒ story-status
 * rewiring is a later pass (story Dev Notes §Decomposition — "confirm / later pass").
 */
export interface StatusLifecycle {
  /**
   * The normalized statuses an iteration may legitimately leave the doc in (R3-1 audit set).
   *
   * Note (task.16 / L1): `ready-for-development` is deliberately ABSENT. It is the review-promotion
   * target (`reviewStep`/`reviewTaskAgent` sets it), not a develop-loop audit state — the loop only
   * transitions a doc through in-progress / ready-for-review / accepted. `normalizeStatus` still
   * recognises `Ready for Development → ready-for-development` for the review surface; it just is not
   * part of the lifecycle triple the exit predicate audits against.
   */
  inProgress: string;
  readyForReview: string;
  accepted: string;
}

/** The six pipeline agent roles the factory-assembled stages / loop bodies call (pure reasoning nodes). */
export interface PipelineAgents {
  review: Agent;
  develop: Agent;
  qa: Agent;
  qaFix: Agent;
  finalise: Agent;
  commit: Agent;
}

export interface WorkItemDescriptor {
  /** Discriminant: `'story'` here; `'task'` is prd.B / Epic 15. The factory maps it to the workflow id. */
  kind: 'story' | 'task';

  /** How this work item names its artifacts (implementation report, co-located docs). */
  artifactNaming: ArtifactNaming;

  /** How epic/story branches are derived (mirrors `deriveStoryBranch` + `ensureBranches` today). */
  branchStrategy: BranchStrategy;

  /** The status vocabulary the develop-loop exit predicate / status audit recognise. */
  statusLifecycle: StatusLifecycle;

  /** FR6 write-surface rules — which doc sections agents may write (writes confined to `workingDir`). */
  writableSections: string[];

  /** Phase 0 resolve step (work-item-ref → resolvedFile/epicId/storyId/epicBranch). */
  resolveStep: Step;

  /**
   * The six pipeline agent roles. In 14.4 these are the existing hand-authored agents — 14.5 rebuilds
   * them from templates. The factory threads them into the (factory-assembled) loop bodies + the
   * review/finalise/commit stages.
   */
  agents: PipelineAgents;

  /**
   * Optional workflow-level state schema installed by `createDevelopPipeline`. Defaults (via `??`) to
   * `workItemPipelineStateSchema` — the develop-story state. A task pipeline supplies
   * `developTaskStateSchema` here (Story 15.1). Epic.14 contract seam for escalation E1 (NFR7): additive
   * + optional, so omitting it (as `storyDescriptor` does) preserves develop-story byte-for-byte (CR1).
   */
  stateSchema?: z.ZodTypeAny;

  /**
   * Optional workflow-level input schema installed by `createDevelopPipeline`. Defaults (via `??`) to
   * the work-item-neutral `pipelineInputSchema` (task.22 — the generic layer no longer hosts a
   * story-shaped default). Each concrete pipeline supplies its own work-item-ref-shaped schema here:
   * `storyDescriptor` ⇒ `developStoryInputSchema`, `taskDescriptor` ⇒ `developTaskInputSchema`.
   * Epic.14 contract seam for E1; additive + optional (CR1/NFR7).
   */
  inputSchema?: z.ZodTypeAny;
}
