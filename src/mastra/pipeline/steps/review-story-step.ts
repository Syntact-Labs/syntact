import path from 'node:path';
import type { Agent } from '@mastra/core/agent';
import { createStep } from '@mastra/core/workflows';
import { z } from 'zod';
// Story 14.4 (Task 2) — the `review` role agent is supplied by the factory via descriptor.agents.review.
import { type ReviewOutput, reviewOutputSchema } from '../../agents/develop-story/review-agent';
import {
  appendStageTransition,
  ensureReportForStory,
} from '../../tools/develop-story/implementation-report';
import {
  generateStructuredResilient,
  jsonStructuredOutput,
  withStepInfraBoundary,
} from '../agents/require-agent-object';
import { INFRA_ERROR_TERMINAL_REASON } from '../agents/run-outcome';
import { appendApprovalLog } from '../gates/approval-decision';
import { suspendForApproval } from '../gates/approval-gate-step';
import { gatesForStage } from '../gates/approval-gates';
import { makeClarificationOnSuspend } from '../gates/clarification-transport';
import {
  buildReviewClarificationsPayload,
  extractAnswers,
  reviewClarificationsResumeSchema,
} from '../gates/payloads/review-clarifications-payload';
import { withStageEvent } from '../state/stage-events';
import {
  type WorkItemPipelineState,
  workItemPipelineStateSchema,
} from '../state/work-item-extension';
import { repoRoot } from '../tools/repo-root';
import { withToolCallRepair } from '../tools/tool-call-repair';
import {
  postIssueCommentHook,
  postPRCommentHook,
  resolveTrackerAdapter,
} from '../tracker/tracker-hooks';

const reviewStoryOutputSchema = z.discriminatedUnion('ok', [
  z.object({ ok: z.literal(true), review: z.any() }),
  z.object({ ok: z.literal(false), blockingIssues: z.array(z.string()) }),
]);

/**
 * Stage 2 — review-story (Story 10.1, Task 6).
 *
 * Runs `reviewAgent` (pure reasoning node) over the resolved story file (clone-relative) and reads
 * `result.object`. On a HALT signal (`out.halt.shouldHalt`) writes `terminalReason: 'halt'` to state
 * and returns a blocking outcome; otherwise passes the review object forward.
 *
 * Story 10.2 adds the review-skip branch; here the agent always runs in the linear spine.
 * [Source: story.10.1 Task 6]
 *
 * Story 13.7 (FR27) — wires the optional `review-clarifications` gate into this step. When the gate is
 * active (`gatesForStage('review-story', state.approvalGates)` includes it) AND the agent produced ≥1
 * clarification, the step `suspend()`s with the questions payload (delegating all suspend/resume/audit
 * mechanics to the Story 13.2 `suspendForApproval` primitive); the operator's answers ride an extended
 * resume schema and are persisted to `state.reviewClarificationAnswers` for the develop loop (FR6). With
 * the gate unset (the default), zero questions, or the Stage-2a skip arm, the step is byte-behaviour-
 * identical to HEAD — the autonomous baseline (FR19) is preserved. [Source: story.13.7 AC1-AC5; FR27]
 *
 * Story 14.4 (Task 2) — re-expressed as a factory parameterized by the `review` role agent so the
 * `createDevelopPipeline` factory wires it from `descriptor.agents.review` (FR3). Byte-identical to the
 * prior `reviewStoryStep` object when called with the story agent.
 */
export const createReviewStep = (reviewAgent: Agent, kind: 'story' | 'task' = 'story') => {
  const stageId = `review-${kind}` as const;
  return createStep({
    id: stageId,
    description: `Stage 2: run the review agent over the resolved ${kind} file; HALT on a NO-GO verdict.`,
    inputSchema: z.object({}).passthrough(),
    outputSchema: reviewStoryOutputSchema,
    stateSchema: workItemPipelineStateSchema,
    // Story 13.7 — both inert when the gate is unset (the step never suspends). The suspend payload is gate
    // context (the questions); the resume schema is the documented superset of `{ decision, note? }`.
    suspendSchema: z.object({}).passthrough(),
    resumeSchema: reviewClarificationsResumeSchema,
    execute: async ({ state, setState, requestContext, suspend, resumeData, runId }) => {
      // ── Resume pass (Story 13.7): the review agent already ran on the first pass. Persist the operator's
      // answers via the primitive's `onResolve` hook (fires AFTER its resume-pass setState) and proceed —
      // do NOT re-run the agent or re-append the report transition. Mastra re-executes `execute` from the
      // top on resume, so this guard prevents a second model call + a double report-transition (idempotency).
      //
      // ⚠️ onResolve (not a naive second setState): the primitive's resume leg already appended the decision
      //   to approvalLog and cleared the pending markers. The closure `state` here is the PRE-resolution
      //   snapshot — its approvalLog lacks the appended entry and its markers are still set. Reconstructing
      //   the resolved state from `outcome.logEntry` with the SAME appendApprovalLog reducer (so the single
      //   entry is appended exactly once) and adding the answers in the same write is correct under BOTH
      //   merge- and replace-style setState. [story.13.7 Task 4 / §API Specifications; verified in the harness]
      // Prefer the work-item-agnostic identity field; fall back to the kind-specific story/task field
      // for a pre-genericization snapshot (CR2).
      const resolvedFile =
        state.resolvedWorkItemFile ??
        (kind === 'task'
          ? (state as WorkItemPipelineState & { resolvedTaskFile?: string }).resolvedTaskFile
          : state.resolvedStoryFile);

      if (resumeData !== undefined) {
        const s = state as WorkItemPipelineState;
        await suspendForApproval(
          { state: s, setState, resumeData, suspend },
          {
            gate: 'review-clarifications',
            buildPayload: () => ({}),
            onResolve: async (outcome) =>
              await setState({
                ...s,
                suspendedFor: undefined,
                pendingApproval: undefined,
                approvalLog: appendApprovalLog(
                  s.approvalLog,
                  outcome.logEntry,
                ) as WorkItemPipelineState['approvalLog'],
                reviewClarificationAnswers: extractAnswers(resumeData),
              }),
          },
        );
        return { ok: true as const, review: { resumed: true } };
      }

      // ── First pass: existing review body (unchanged on the no-gate / no-question path). ──
      console.log(`[pipeline:stage-2] review — running ${kind} review agent`);
      if (!resolvedFile) {
        return {
          ok: false as const,
          blockingIssues: [`${stageId}: resolved file unset (Phase 0 did not resolve)`],
        };
      }
      // `resolvedFile` is the GENERIC work-item doc (resolvedTaskFile on a task run, resolvedStoryFile
      // on a story run — selected by `kind` above), so name the derived local neutrally.
      const workItemFileCloneRelative = path.relative(repoRoot(requestContext), resolvedFile);

      // task.110 (SC3) — the review agent runs the FIXED review tier and is the FIRST model call of the
      // run (before develop). A transient provider structured-output flake here (an EMPTY HTTP-200-no-object
      // burst, or a transport blackout past the bounded transport-retry) used to throw an error that
      // propagated uncaught out of this step → `status=failed, terminalReason=null` (the 2026-07-12
      // cross-family eval crash). task.111 (SC2) — this boundary is now the SHARED `withStepInfraBoundary`
      // helper, INTENTIONALLY WIDENED from task.110's empty-only catch to ALSO catch a transport
      // exhaustion (unifying every model-calling seam onto one degrade path — "close the whole class").
      // Either class degrades to the graceful `infra-error` inconclusive terminal + a valid halted output;
      // any OTHER error (a genuine schema-invalid exhaustion, a substantive failure, a bug) rethrows
      // UNCHANGED inside the helper so it is never masked. Discriminated result keeps the rest of the body
      // (halt check, gate branch) exactly as before on the success path.
      const boundary = await withStepInfraBoundary<
        | { degraded: false; out: ReviewOutput }
        | { degraded: true; output: { ok: false; blockingIssues: string[] } }
      >(
        async () => ({
          degraded: false,
          out: await generateStructuredResilient(
            () =>
              reviewAgent.generate(
                `Review ${kind} file: ${workItemFileCloneRelative}`,
                withToolCallRepair({
                  requestContext,
                  // Tool-using agent (status/verify/edit) — needs budget for the tool loop AND the final
                  // structured emission, else `result.object` is undefined after tools. [Source: dogfood debug]
                  maxSteps: 50,
                  structuredOutput: jsonStructuredOutput(reviewOutputSchema),
                  // task.79 — correlate sampled observer-scorer rows to THIS pipeline run. The persisted
                  // `mastra_scorers.resourceId` is derived from `memory.resource` (NOT a top-level
                  // `resourceId:`, which the modern agent path silently ignores — verified against
                  // @mastra/core 1.45.0 `#getAgentExecutionResourceId`). `thread` is required by
                  // `AgentMemoryOption`, so we pass the runId there too; no Memory store is wired on this agent,
                  // so Mastra logs a benign "no memory configured" warning and skips persistence but STILL
                  // derives resourceId=runId from this option. live-report joins that back to a run/model.
                  memory: { resource: runId, thread: runId },
                }),
              ),
            `${stageId}/reviewAgent`,
            { schema: reviewOutputSchema, requestContext },
          ),
        }),
        async (err, kind_) => {
          console.warn(
            `[pipeline:stage-2] ${stageId}: review agent ${kind_}-structured-output exhaustion after ` +
              `retries — degrading to a graceful ${INFRA_ERROR_TERMINAL_REASON} terminal (inconclusive, ` +
              `not a substantive non-acceptance): ${(err as { message?: unknown })?.message ?? String(err)}`,
          );
          await setState({
            ...state,
            terminalReason: INFRA_ERROR_TERMINAL_REASON,
            ...withStageEvent(state, stageId),
          });
          return {
            degraded: true,
            output: {
              ok: false,
              blockingIssues: [
                `${stageId}: review agent returned no usable structured output after retries ` +
                  `(${kind_} flake); run degraded to ${INFRA_ERROR_TERMINAL_REASON} (inconclusive). ` +
                  `Re-run when the provider is stable.`,
              ],
            },
          };
        },
      );
      if (boundary.degraded) return boundary.output;
      const out: ReviewOutput = boundary.out;

      if (out.halt.shouldHalt) {
        await setState({ ...state, terminalReason: 'halt', ...withStageEvent(state, stageId) });
        return {
          ok: false as const,
          blockingIssues: [out.halt.reason ?? `${stageId}: NO-GO verdict`],
        };
      }

      // Story 11.4 — append the review stage transition (flips the `review` Pipeline-Progress row).
      const reportPath = ensureReportForStory({
        storyFileAbs: resolvedFile,
        epicId: state.epicId ?? '',
        storyId: state.workItemId ?? state.storyId ?? '',
        reportStem: state.reportBaseName,
        startedAt: new Date().toISOString(),
        existingReportPath: state.reportPath,
      });
      appendStageTransition({ reportPath, stage: 'review' });

      await setState({ ...state, ...withStageEvent(state, stageId), reportPath });

      // ── Story 13.7 gate branch (FR27): suspend to ask the operator the QP1–QP3 clarifications, but only
      // when the gate is active AND the agent produced ≥1 question. An empty `approvalGates` (or zero
      // questions, or the Stage-2a skip arm which never runs the agent) falls straight through to the
      // unchanged baseline return — byte-behaviour-identical to HEAD (FR19/AC3/AC5). [story.13.7 Task 4]
      if (
        gatesForStage(stageId, state.approvalGates).includes('review-clarifications') &&
        out.clarifications.length > 0
      ) {
        // Task 31 — surface the questions on the PR/issue the run is operating on. Mirrors the
        // finalise-step pre-finalise closure: a PR comment when a PR exists, else the linked issue,
        // keyed by CLARIFICATION_REQUEST_MARKER so a re-suspend upserts one comment. Non-blocking.
        const narrowed = state as WorkItemPipelineState;
        const reviewClarificationsResumeLabel =
          'Answer review clarifications (QP1–QP3) before development proceeds';
        return (await suspendForApproval(
          {
            state: {
              ...state,
              ...withStageEvent(state, stageId),
              reportPath,
            } as WorkItemPipelineState,
            setState,
            resumeData,
            suspend,
          },
          {
            gate: 'review-clarifications',
            buildPayload: () => buildReviewClarificationsPayload(out.clarifications),
            resumeLabel: reviewClarificationsResumeLabel,
            onSuspend: makeClarificationOnSuspend(
              { prUrl: narrowed.prUrl, issueRef: narrowed.trackerIssueRef ?? '' },
              {
                adapter: resolveTrackerAdapter(requestContext),
                postPRComment: postPRCommentHook,
                postIssueComment: postIssueCommentHook,
                resumeLabel: reviewClarificationsResumeLabel,
              },
            ),
          },
        )) as never; // first pass — propagate the suspend sentinel
      }

      return { ok: true as const, review: out };
    },
  });
};

/** Backward-compatible alias — callers that already pass only the agent get the story step. */
export const createReviewStoryStep = (reviewAgent: Agent) => createReviewStep(reviewAgent, 'story');
