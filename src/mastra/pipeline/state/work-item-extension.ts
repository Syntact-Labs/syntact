import { z } from 'zod';
import { pipelineStateSchema } from './pipeline-state.ts';
// Story 13.8 (Task 2) — reuse the canonical QA gate schema for the additive qaStoryGateDraft field.
// qa-gate-output.ts is zod-only (no `@mastra/core`), so this keeps this module's dependency surface
// zod-only (loads under `node --experimental-strip-types`). The `agents/develop-story/*` edge is NOT
// matched by the Task 7 layering grep (which matches only `pipelines/` and `workflows/develop-story`);
// it is carried as D2/D3-class known debt, cleared in Story 14.4. [Source: qa-gate-output.ts:1-11; story.14.3.1 §Known Debt]
import { qaGateSchema } from '../../agents/shared/qa-gate-output.ts';
// task.27 — schema-driven Definition of Done (shared across develop-task + develop-story). zod-only.
import { WorkItemDoDSchema } from './work-item-dod.ts';

/**
 * Work-item state extension — the SINGLE SOURCE of the story-specific (work-item) state fields that
 * extend the base, work-item-agnostic `pipelineStateSchema`. Story 14.3.1 relocates the develop-story
 * spine step wrappers into `pipeline/`; under `@mastra/core` 1.38.0 a step's `setState` writes are
 * committed only for fields present in that step's own `stateSchema` (validateInputs defaults true; zod
 * strips unknown keys before commit). Declaring the bare base schema on a relocated step would therefore
 * silently DROP its writes to these fields. So every relocated step (and the workflow) declares the
 * composed `workItemPipelineStateSchema` below instead — value-identical to `developStoryStateSchema`,
 * but owned by `pipeline/state/` so the steps no longer import `workflows/develop-story/state` (AC2 /
 * Task 7 layering invariant). The genericization of this extension into a descriptor concept is Story 14.4.
 * [Source: epic.14 Story 14.3.1 D1 (Extended pipeline-owned schema); ADR 0001]
 *
 * Field definitions are byte-identical to the former inline `.extend({...})` in
 * `workflows/develop-story/state.ts` (same zod types, defaults, optionality, nullability, and
 * `.describe()` text, in the same order) — `developStoryStateSchema` is now `workItemPipelineStateSchema`
 * by value, so a pre-reshape LibSQL snapshot deserializes cleanly (CR2).
 */
export const workItemStateExtensionSchema = z.object({
  // ── Story 10.1 (Task 4): story-identity / artifact-resolution fields ──
  // Additive-only. Written by the Phase-0 resolve / lite-mode steps and the stage spine; read by
  // downstream stages for re-rooting, tracker refs, and resume/audit tracing.
  resolvedStoryFile: z
    .string()
    .optional()
    .describe('Clone-rooted path to the story file after Phase-0 resolve (resolve-story step).'),
  epicId: z.string().optional().describe('Epic number segment (e.g. "10").'),
  storyId: z.string().optional().describe('Story number segment (e.g. "1").'),
  epicBranch: z
    .string()
    .optional()
    .describe('feature/epic.{n}.{name} — the story branch is cut from it by Stage 1.'),
  storyBranch: z
    .string()
    .optional()
    .describe(
      'Durable story branch (feature/story.{epic}.{story}.{name}). Written by the create-branch ' +
        'stage (Workflow Foundation / git epic); first read here by the re-materialize gate to ' +
        'restore the in-progress checkout on resume (FR12a).',
    ),
  // ── Story 15.2 (E2 escalation, NFR7): work-item-agnostic durable branch field ──
  workItemBranch: z
    .string()
    .optional()
    .describe(
      'Work-item-agnostic durable branch (feature/story.* OR feature/task.*). Written by the work-item ' +
        'resolve step and the create-branch stage; read by create-branch / create-pr / resume-run as ' +
        '`workItemBranch ?? storyBranch`. Optional + additive — a pre-reshape LibSQL snapshot ' +
        'deserializes cleanly (CR2). [E2 escalation — Story 15.2]',
    ),
  // ── Story 15.3 (E3 escalation, NFR7): work-item-agnostic report stem field ──
  reportBaseName: z
    .string()
    .optional()
    .describe(
      'Work-item report stem (e.g. "task.8"), written by a descriptor-supplied resolve step and read by ' +
        'the report-creation call sites as ensureReportForStory({ reportStem }). Absent ⇒ story.{epic}.{story} ' +
        'fallback (develop-story byte-equivalent). Additive; base pipelineStateSchema untouched (CR2, E3).',
    ),
  // ── Story 10.2 (Task 1): review-skip branch field ──
  reviewSkip: z
    .boolean()
    .optional()
    .describe(
      'Written by review-skip-check-step. true = skip the reviewStoryStep; false = run it. ' +
        'Derived from the FR5 matrix: (status is promoted) AND (review report exists).',
    ),
  // ── Story 10.5 (Task 1): traceability-mapper gate signals (R3-24 / FR17) ──
  // Additive-only. Written by detect-lite-mode-step at Phase 0; read by shouldRunTraceabilityMapper
  // in the QA loop (qa-loop-body-step) to gate the traceabilityMapperAgent call + lite directive.
  hasSuccessCriteriaTable: z
    .boolean()
    .default(false)
    .describe(
      'True when the story has an Acceptance Criteria section with ≥1 numbered item (R3-24). ' +
        'Written by detect-lite-mode-step at Phase 0; read by shouldRunTraceabilityMapper in the QA loop.',
    ),
  acCount: z
    .number()
    .int()
    .default(0)
    .describe(
      'Number of numbered Acceptance Criteria items in the story (R3-24). ' +
        'Written by detect-lite-mode-step at Phase 0; read by shouldRunTraceabilityMapper.',
    ),
  mapperContext: z
    .string()
    .optional()
    .describe(
      'Serialized traceability-mapper output from QA cycle 1 (coverage summary string). ' +
        'Written by qa-loop-body-step on cycle 1; reused in cycles 2+ to avoid re-invoking the mapper agent.',
    ),
  // ── task.40: diff-level code-review gate state (additive-only; mirrors mapperContext) ──
  // Written by qa-loop-body-step on cycle 1 (standard mode only); reused on cycles 2+ to avoid
  // re-invoking the qaCodeReviewAgent. Absent on the lite path and on a pre-task.40 LibSQL snapshot (CR2).
  // NOTE: only the serialized SUMMARY is persisted — the raw findings are intentionally cycle-local
  // (REL-1: deterministic blocking acts on a fresh code-review run, never on a cached/stale object).
  codeReviewContext: z
    .string()
    .optional()
    .describe(
      'Serialized qaCodeReviewAgent output from QA cycle 1 (one-line-per-finding summary string). ' +
        'Written by qa-loop-body-step on cycle 1; reused in cycles 2+ to avoid re-invoking the agent. ' +
        'Injected into the QA judge preamble and posted as the advisory code-review comment.',
    ),
  // ── Story 13.7 (Task 2): review-clarifications answers (additive-only) ──
  // Written by review-story-step on the resume pass (operator answers to the FR27 review interview);
  // read by develop-loop-body-step at iteration 1 to thread the answers into the develop agent context
  // (FR6), and mirrored into the audit report alongside the approvalLog entry. Rides the existing
  // stateSchema — no new entity, no migration (CR2/NFR6), in the additive-only style of the Story 10.4 /
  // 10.5 / 11.3 field additions. [Source: epic.13 §Story 13.7 AC2/AC4; state.ts additive-only convention]
  reviewClarificationAnswers: z
    .array(z.object({ question: z.string(), answer: z.string() }))
    .optional()
    .describe(
      'Operator answers to the review-clarifications gate (FR27); read by the develop loop (FR6).',
    ),
  // ── Story 12.1: State-Model completion — story-identity field (additive-only) ──
  // Identity / timing (lock task_or_story_directory). [Source: prd §State Model lines 512-540]
  storyDir: z
    .string()
    .optional()
    .describe(
      'Clone-rooted story directory (lock task_or_story_directory) — resolved INSIDE workingDir, never the framework cwd (FR21).',
    ),
  // ── Story 13.8 (Task 2): qa-clarifications resume fields (additive-only) ──
  // All three are written by qa-loop-body-step ONLY on the gate path (qa-clarifications active + ≥1
  // clarification); the autonomous path (FR19/D1) never sets them, so older LibSQL snapshots deserialize
  // cleanly. They ride the existing stateSchema — no new entity, no migration (CR2/NFR6) — in the
  // additive-only style of the Story 10.4 / 10.5 / 11.3 / 12.1 / 13.7 field additions.
  // [Source: epic.13 §Story 13.8 AC1/AC2/AC5; state.ts additive-only convention]
  qaResumePoint: z
    .enum(['qa-gate', 'qa-fix'])
    .optional()
    .describe(
      'Which qa-clarifications suspend point a resumed cycle returns to (the multi-point ' +
        'disambiguator). Written before each qa-clarifications suspend; cleared on resolution. Absent ' +
        'on the autonomous path and on an on-halt resume (which routes by its own markers, not this).',
    ),
  qaStoryGateDraft: qaGateSchema
    .optional()
    .describe(
      'The qaStoryAgent gate persisted BEFORE the qa-gate suspend; reused on resume so the agent is ' +
        'NOT re-run (resume idempotency) and so applyWaiverDecision transforms the same gate the ' +
        'operator saw. Written on the qa-gate suspend pass; read on the qa-gate/qa-fix resume pass.',
    ),
  qaClarificationAnswers: z
    .array(z.object({ question: z.string(), answer: z.string() }))
    .optional()
    .describe(
      'Operator answers to the qa-clarifications gate (FR28) — audit + report, and threaded into the ' +
        'qa-fix prompt so the fix reflects the operator severity/priority judgement (AC1/AC5).',
    ),
  testCommand: z
    .array(z.string())
    .optional()
    .describe(
      'Resolved test command segments for the Test Runner Gate ' +
        "(e.g. ['node', '--import', 'tsx', '--test']). Written by " +
        'resolveTaskStep / resolveStoryStep. Absent = Test Runner Gate skipped.',
    ),
  // Additive-only: the real tracker issue ref read from the work-item document's frontmatter
  // (`github_issue` number → numeric string, or `jira_key`). Written by resolve-task-step; absent on
  // the story path (story pipeline uses `storyId` as before — existing behaviour preserved). Used as
  // the first-priority `issueRef` in all tracker call sites so the correct issue is signalled instead
  // of a digit incidentally extracted from the branch name. (CR2 — optional, no migration needed.)
  trackerIssueRef: z
    .string()
    .optional()
    .describe(
      'GitHub issue number or Jira key from the work-item frontmatter (github_issue / jira_key). ' +
        'Written by resolveTaskStep; absent on the story path. First-priority issueRef in all tracker calls.',
    ),
  // task.27 — additive-only, appended after all existing fields (CR2 snapshot order preserved).
  workItemDod: WorkItemDoDSchema.optional().describe(
    'Schema-driven Definition of Done parsed from the work-item document’s `## Success ' +
      'Criteria` `dod-json` block (task.27). When present it is the authoritative Static Gate ' +
      'contract (required sections + files). Absent = the Static Gate enforces NO doc sections ' +
      '(doc-existence only; section structure is left to the LLM judge). Applies to both ' +
      'develop-task and develop-story pipelines.',
  ),
  // ── Work-item-agnostic identity fields — genericization of the story-named resolvedStoryFile /
  // storyId / storyDir, completing the same neutral-field pattern already applied to the branch
  // (`workItemBranch`, E2) and report stem (`reportBaseName`, E3). Written at Phase 0 by BOTH resolve
  // steps (story: =storyFile/storyId/storyDir; task: =taskFile/taskId/taskDir), so the shared spine no
  // longer depends on the task pipeline aliasing its identity into story-named fields. Every shared
  // read site uses `resolvedWorkItemFile ?? resolvedStoryFile` (and the id/dir equivalents) — the
  // `?? story…` tail covers a pre-genericization LibSQL snapshot whose neutral field is unset (CR2 —
  // optional, no migration). The story-named siblings are RETAINED as that fallback and for the
  // story-only cosmetic labels (`Story {epicId}.{storyId}`). Additive; appended after all existing
  // fields (CR2 snapshot order preserved).
  resolvedWorkItemFile: z
    .string()
    .optional()
    .describe(
      'Work-item-agnostic clone-rooted path to the resolved work-item doc (story OR task). Written at ' +
        'Phase 0 by both resolve steps; read across the spine as `resolvedWorkItemFile ?? resolvedStoryFile`.',
    ),
  workItemId: z
    .string()
    .optional()
    .describe(
      'Work-item-agnostic id segment (story id OR task id). Written at Phase 0 by both resolve steps; ' +
        'read across the spine as `workItemId ?? storyId`.',
    ),
  workItemDir: z
    .string()
    .optional()
    .describe(
      'Work-item-agnostic clone-rooted work-item directory (story dir OR task dir). Written at Phase 0 ' +
        'by both resolve steps; read across the spine as `workItemDir ?? storyDir`.',
    ),
  workItemKind: z
    .enum(['story', 'task'])
    .optional()
    .describe(
      'Work-item discriminant (mirrors `WorkItemDescriptor.kind`). Written at Phase 0 by both resolve ' +
        'steps so downstream cosmetics — e.g. the create-pr title prefix (`Story {e}.{s}` vs `Task {id}`) ' +
        '— do not have to parse the branch name. Optional: a pre-genericization snapshot leaves it unset, ' +
        "so read it as `workItemKind ?? (epicId ? 'story' : 'task')`.",
    ),
  // task.46 — per-run aggregated token usage. Mastra's WorkflowResult does NOT expose usage, so each
  // agent call folds its usage into a shared `requestContext` counter (see agents/usage-accounting.ts);
  // the Stage-8 commit step copies the running total here so the single-process runner reads + prints it
  // off `RunResult.state`. Optional + appended last (CR2 snapshot order preserved).
  tokenUsage: z
    .object({
      inputTokens: z.number(),
      outputTokens: z.number(),
      totalTokens: z.number(),
      calls: z.number(),
      callsWithoutUsage: z.number(),
    })
    .optional()
    .describe(
      'Per-run aggregated token usage written by the Stage-8 commit step from the requestContext counter ' +
        'each agent call feeds (task.46). `callsWithoutUsage > 0` ⇒ the total is a documented undercount.',
    ),
  // task.77 — per-run trust tier for target-repo skills. Written by parse-repo-url-step from the run
  // input (`skillTrust`); read by bind-sandbox-step to seed `requestContext` for the resolveRunSkills
  // fail-closed gate (Control C). Optional + appended last: a pre-task.77 LibSQL snapshot deserializes
  // cleanly (CR2), and an absent value is treated as `'untrusted'` at the gate.
  skillTrust: z
    .enum(['trusted', 'untrusted'])
    .optional()
    .describe(
      'Per-run trust tier for target-repo Agent-Skills (task.77). Written by parse-repo-url-step from ' +
        "run input; read by bind-sandbox-step. Absent ⇒ treated as 'untrusted' (fail-closed) at resolveRunSkills.",
    ),
});

export type WorkItemStateExtension = z.infer<typeof workItemStateExtensionSchema>;

/**
 * The composed work-item pipeline state schema = base `pipelineStateSchema` additively extended with the
 * work-item extension fields. This is the SINGLE schema every relocated spine step declares as its
 * `stateSchema`, and the one `workflows/develop-story/state.ts` re-exports as `developStoryStateSchema`
 * (value byte-identical). The 14.4 factory composes the workflow-level state schema the same way.
 */
export const workItemPipelineStateSchema = pipelineStateSchema.extend(
  workItemStateExtensionSchema.shape,
);
export type WorkItemPipelineState = z.infer<typeof workItemPipelineStateSchema>;
