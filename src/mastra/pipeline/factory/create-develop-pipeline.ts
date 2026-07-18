import { createWorkflow } from '@mastra/core/workflows';
import type {
  Step,
  WorkflowFinishCallbackResult,
  WorkflowErrorCallbackInfo,
} from '@mastra/core/workflows';
import { z } from 'zod';
import { pipelineInputSchema } from '../state/input-schema';
import { workItemPipelineStateSchema } from '../state/work-item-extension';
import { createCleanupHooks, createReportFinalisationHooks } from '../workspace/cleanup';
import { createMetricsHooks } from './metrics-hooks';
import { bindRunLogger } from '../../logging';
// Phase -1 steps (generic — Epic 6 / relocated by 14.1-14.3.1).
import { rematerializeGateStep } from '../workspace/steps/rematerialize-gate-step';
import { parseRepoUrlStep } from '../workspace/steps/parse-repo-url-step';
import { provisionStep } from '../workspace/steps/provision-step';
import { bindSandboxStep } from '../workspace/steps/bind-sandbox-step';
import { resolveCredentialsStep } from '../workspace/steps/resolve-credentials-step';
// Phase 0 steps (generic).
import { resolveTrackerStep } from '../tracker/steps/resolve-tracker-step';
import { detectLiteModeStep } from '../steps/detect-lite-mode-step';
import { resumeDetectorGateStep } from '../steps/resume-detector-gate-step';
// Stages 1–8 — generic steps + the descriptor-parameterized step factories (Story 14.4).
import { createCreateBranchStep } from '../steps/create-branch-step';
import { reviewSkipCheckStep } from '../steps/review-skip-check-step';
import { skipReviewStep } from '../steps/skip-review-step';
import { createReviewStep } from '../steps/review-story-step';
import { createDevelopLoopBodyStep } from '../loops/develop-loop-body-step';
import { shouldExitDevelopLoop } from '../loops/develop-loop-check';
import { createPrStep } from '../steps/create-pr-step';
import { createQaLoopBodyStep } from '../loops/qa-loop-body-step';
import { shouldExitQaLoop } from '../loops/qa-loop-check';
import { createFinaliseStep } from '../steps/finalise-step';
import { createCommitStep } from '../steps/commit-step';
import type { WorkItemDescriptor } from '../descriptor/work-item-descriptor';

/**
 * `createDevelopPipeline(descriptor)` — the FR3 factory that assembles the full develop pipeline spine
 * from a `WorkItemDescriptor`. It reproduces the assembly that was inline in
 * `workflows/develop-story/develop-story-workflow.ts` **byte-equivalently**: Phase -1 (provision) →
 * Phase 0 (resolve / lite-mode / resume gate) → Stages 1→8 (create-branch, conditional review, bounded
 * develop loop, create-pr, bounded QA loop, finalise, commit), with the same `.then`/`.branch`/`.dountil`
 * operators, the same `asLinkedStep` type relaxations, the same single `onFinish`/`onError` composition
 * (report-finalisation BEFORE cleanup), and the same output schema.
 *
 * Everything the spine needs that is GENERIC comes from `pipeline/` (the imports above). Everything that
 * is WORK-ITEM-specific comes from the `descriptor` argument:
 *   - `descriptor.resolveStep`        → the Phase-0 resolve step (was `resolveStoryStep`)
 *   - `descriptor.branchStrategy`     → the Stage-1 create-branch step's branch derivation
 *   - `descriptor.agents.{review,develop,qa,qaFix,finalise,commit}` → the six role agents the
 *      (factory-assembled) review/develop-loop/QA-loop/finalise/commit stages call
 *   - `descriptor.kind`               → the workflow id (`'story'` ⇒ `develop-story-workflow`, CR1)
 *
 * The factory NEVER imports a story-specific module — the layering direction is
 * `pipelines/` → factory → `pipeline/`, never the reverse (AC2; Task 7 grep). [Source: prd FR3 lines
 * 150-153; epic.14 §Story 14.4 AC; develop-story-workflow.ts:97-159]
 *
 * Epic.14 contract seam (escalation E1, Story 15.1): `descriptor.stateSchema`/`inputSchema` are
 * OPTIONAL overrides. `stateSchema` is omitted by storyDescriptor, so its `??` fallback selects the
 * work-item-neutral `workItemPipelineStateSchema` (the historical story state), keeping
 * `developStoryWorkflow` byte-equivalent (CR1/CR2). `inputSchema` is supplied by BOTH descriptors
 * (storyDescriptor ⇒ `developStoryInputSchema`, taskDescriptor ⇒ `developTaskInputSchema`); its `??`
 * fallback is the work-item-neutral `pipelineInputSchema` (task.22 — the generic layer no longer hosts
 * a story-shaped default). A task descriptor also supplies `developTaskStateSchema`. Recorded as an
 * epic.14 finding per NFR7 — a principled additive extension, not a local fork/patch.
 *
 * @see story.14.4 Dev Notes §Decomposition — `artifactNaming`/`statusLifecycle`/`writableSections` are
 * carried + typed + populated on the descriptor; their deeper deterministic-step rewiring (report
 * naming, status vocabulary, per-agent write surface) is the inherited 14.3.1 tool-coupling (D2/D3)
 * work deferred to 14.5. `agents` + `resolveStep` + `branchStrategy` are consumed here.
 *
 * @see .agents/skills/develop-task/SKILL.md — the Claude Code orchestrator surface of this same
 * 8-stage pipeline (the two surfaces share the logic; their human-in-the-loop + HALT-artifact models
 * differ — see the skill's "Execution Surfaces" section). Likewise `.agents/skills/develop-story/SKILL.md`.
 * @see ../gates/approval-gates.ts — the four opt-in supervised-execution gates
 * (`review-clarifications`, `qa-clarifications`, `pre-finalise`, `on-halt`); default empty
 * `state.approvalGates` = fully autonomous, matching the skill's autonomous defaults. (task.16 / M2)
 */

// The workflow output mirrors the final stage's discriminated-union contract (verbatim from HEAD).
const developPipelineOutputSchema = z.discriminatedUnion('ok', [
  z.object({ ok: z.literal(true), commitHash: z.string() }),
  z.object({ ok: z.literal(false), blockingIssues: z.array(z.string()) }),
]);

/**
 * The Phase -1 steps (Epic 6) and `resolveTrackerStep` (Epic 8) are STATE-DRIVEN: each reads its
 * inputs from `state` / `getInitData()`, never from the previous step's `inputData`. Their declared
 * `inputSchema`s therefore intentionally do not match the prior step's discriminated-union output,
 * which the strongly-typed `.then()` input-chaining constraint would otherwise reject (IV3). This
 * helper threads such a step into the linear spine without altering its runtime behaviour — the
 * framework still routes `state` correctly; only the unused `inputData` type link is relaxed.
 *
 * Verbatim from `develop-story-workflow.ts:70-95` — the factory reproduces the SAME relaxation, not a
 * new one. The one additional application vs. HEAD is on `descriptor.resolveStep`: the contract types
 * it as the opaque `Step`, so the factory cannot see its concrete (passthrough-input) type the inline
 * spine relied on; wrapping it in `asLinkedStep` is a TYPE-ONLY cast (zero runtime effect — the
 * resolve step is itself state-driven), so byte-equivalence holds (IV3).
 */
// biome-ignore lint/suspicious/noExplicitAny: state/input/RC links deliberately relaxed — see JSDoc above
type LinkedStep = Step<string, any, any, Record<string, unknown>, any, any, any, any>;
const asLinkedStep = (step: unknown): LinkedStep => step as LinkedStep;

/** Map the work-item kind to the registered workflow id — story ⇒ `develop-story-workflow` (CR1). */
const workflowIdFor = (kind: WorkItemDescriptor['kind']): string =>
  kind === 'story' ? 'develop-story-workflow' : 'develop-task-workflow';

export function createDevelopPipeline(descriptor: WorkItemDescriptor) {
  // A workflow takes a SINGLE onFinish/onError pair (Story 11.4 Task 3). Three consumers are composed
  // ADDITIVELY, and the ORDER is load-bearing:
  //   1. metrics (task.117) runs FIRST — it only READS `state` + `requestContext` and mutates nothing, so
  //      it cannot perturb the two consumers after it, and it must observe the run BEFORE cleanup tears
  //      down the working dir (anything after cleanup risks observing a half-torn-down run).
  //   2. report-finalisation (failure/abort/halt path) finalises the audit-trail report in-place BEFORE
  //      cleanupRun removes workingDir on a cleanup disposition. On success the report is already
  //      committed/pushed (Stage 8) so the local delete is harmless; on a preserve disposition cleanup is a
  //      no-op and the finalised report survives (IV1).
  //   3. cleanup runs LAST.
  const cleanupHooks = createCleanupHooks();
  const reportHooks = createReportFinalisationHooks();
  const metricsHooks = createMetricsHooks();
  // task.124 (roadmap P1-6) — emit the run-boundary terminal line through a `runId`-bound child logger
  // (via the framework `logger`, not a bare `console.log`), so an operator can grep one run's terminal
  // status by its id — the log→trace→metric pivot. `bindRunLogger` is a no-op when runId is absent
  // (early-crash run) or the logger cannot spawn a child, so this never perturbs run teardown.
  const onFinish = async (result: WorkflowFinishCallbackResult) => {
    bindRunLogger(result.logger, result.runId).info(
      `[pipeline] finished — status=${result.status}`,
    );
    await metricsHooks.onFinish(result);
    await reportHooks.onFinish(result);
    await cleanupHooks.onFinish(result);
  };
  const onError = async (errorInfo: WorkflowErrorCallbackInfo) => {
    bindRunLogger(errorInfo.logger, errorInfo.runId).error(
      `[pipeline] error — status=${errorInfo.status}`,
    );
    await metricsHooks.onError(errorInfo);
    await reportHooks.onError(errorInfo);
    await cleanupHooks.onError(errorInfo);
  };

  // Descriptor-parameterized steps — assembled once per factory call from `descriptor.agents` /
  // `descriptor.branchStrategy`. Each is byte-identical to its prior step-object when the story
  // descriptor supplies the story agents / story branch strategy (FR3).
  const createBranchStep = createCreateBranchStep(descriptor.branchStrategy);
  const reviewStep = createReviewStep(descriptor.agents.review, descriptor.kind);
  const developLoopBodyStep = createDevelopLoopBodyStep(descriptor.agents.develop);
  const qaLoopBodyStep = createQaLoopBodyStep(descriptor.agents.qa, descriptor.agents.qaFix);
  const finaliseStep = createFinaliseStep(descriptor.agents.finalise);
  const commitStep = createCommitStep(descriptor.agents.commit);

  return (
    createWorkflow({
      id: workflowIdFor(descriptor.kind),
      // E1 seam (Story 15.1) — descriptor overrides default to the work-item-neutral generic schemas via
      // `??` (task.22: input fallback is `pipelineInputSchema`, state fallback `workItemPipelineStateSchema`).
      // The trailing casts are TYPE-ONLY (zero runtime effect, like `asLinkedStep` above):
      // `descriptor.{state,input}Schema` are typed `z.ZodTypeAny`, so the bare `??` would widen the workflow's
      // generic state/input type to `unknown` and break every downstream `.then`/`.branch`/`.dountil` that
      // reads `state`. Casting back to the neutral default schema type keeps `createWorkflow`'s concrete
      // inference. This is SOUND: the shared spine reads only the neutral composed/common fields; a concrete
      // pipeline's schema (e.g. `developTaskStateSchema` / `developTaskInputSchema`) is an additive superset,
      // and the work-item ref + extra state fields are written/read by the descriptor's own resolve step.
      inputSchema: (descriptor.inputSchema ?? pipelineInputSchema) as typeof pipelineInputSchema,
      outputSchema: developPipelineOutputSchema,
      stateSchema: (descriptor.stateSchema ??
        workItemPipelineStateSchema) as typeof workItemPipelineStateSchema,
      options: { onFinish, onError },
    })
      .then(rematerializeGateStep) // Phase -1 — re-entry guard (MUST be first)
      .then(asLinkedStep(parseRepoUrlStep)) // Phase -1 — parse repo URL (state-driven)
      .then(asLinkedStep(provisionStep)) // Phase -1 — clone (state-driven)
      .then(asLinkedStep(bindSandboxStep)) // Phase -1 — sandbox (state-driven)
      .then(asLinkedStep(resolveCredentialsStep)) // Phase -1 — credentials (state-driven)
      .then(asLinkedStep(resolveTrackerStep)) // Phase 0 — tracker adapter (state-driven)
      .then(asLinkedStep(descriptor.resolveStep)) // Phase 0 — work-item resolve (descriptor-supplied)
      .then(detectLiteModeStep) // Phase 0 — lite-mode classification
      .then(resumeDetectorGateStep) // Phase 0 — resume gate (Story 11.3)
      .then(createBranchStep) // Stage 1
      .then(reviewSkipCheckStep) // Stage 2a — evaluate FR5 skip matrix → state.reviewSkip
      // Stage 2 — conditional review (Story 10.2). `.branch` runs EVERY matching arm, so the two
      // predicates form a TOTAL PARTITION on `state.reviewSkip` (=== true vs !== true): exactly one
      // arm runs for any value (incl. unset → run-review). Reproduced verbatim from HEAD.
      .branch([
        [async ({ state }) => state.reviewSkip === true, asLinkedStep(skipReviewStep)], // skip arm — already reviewed
        [async ({ state }) => state.reviewSkip !== true, asLinkedStep(reviewStep)], // run-review arm (safe default)
      ])
      // Stage 3 — bounded develop loop (Story 10.3). `.dountil` re-enters until the PURE exit predicate
      // returns true; the MAX_ITER cap + every HALT live inside the step. Reproduced verbatim from HEAD.
      .dountil(asLinkedStep(developLoopBodyStep), async ({ state }) => shouldExitDevelopLoop(state))
      .then(createPrStep) // Stage 4
      // Stage 5–6 — bounded QA loop (Story 10.4). Reproduced verbatim from HEAD.
      .dountil(asLinkedStep(qaLoopBodyStep), async ({ state }) => shouldExitQaLoop(state))
      .then(finaliseStep) // Stage 7
      .then(commitStep) // Stage 8
      .commit()
  );
}
