import { appendFileSync } from 'node:fs';
import path from 'node:path';
import { createStep } from '@mastra/core/workflows';
import { z } from 'zod';
import {
  resumeDetectorAgent,
  resumeDetectorOutputSchema,
} from '../../agents/shared/resume-detector-agent';
import { verifyArtifacts } from '../../tools/develop-story/artifacts';
import { readStoryStatus } from '../../tools/develop-story/story-status';
import {
  generateStructuredResilient,
  jsonStructuredOutput,
  withStepInfraBoundary,
} from '../agents/require-agent-object';
import { INFRA_ERROR_TERMINAL_REASON } from '../agents/run-outcome';
import {
  classifyResumeSuspend,
  earlierStageBlockers,
  isApprovalSuspend,
  isFreshRun,
  resolveResumeChoice,
  verifyStages,
} from '../gates/resume-gate-decision';
import { withStageEvent } from '../state/stage-events';
import { workItemPipelineStateSchema } from '../state/work-item-extension';
import { defaultGitRunner, hasUncommittedChanges, hasUnpushedCommits } from '../tools/commit';
import { repoRoot } from '../tools/repo-root';
import { withToolCallRepair } from '../tools/tool-call-repair';

/**
 * Stage 0 (Phase 0) — resume-detector + artifact re-verification gate (Story 11.3).
 *
 * Sits AFTER `detectLiteModeStep` (Phase 0 — `resolvedStoryFile`/`epicId`/`storyId` are set) and
 * BEFORE `createBranchStep` (Stage 1), so it gates the stages. On resume the Epic 6 re-materialize
 * gate (FR12a) has already rebuilt `workingDir` from origin, so this gate always re-verifies against
 * a PRESENT clone via the FR21 `repoRoot(requestContext)` seam.
 *
 * The gate is the deterministic CALLING step around the pure-reasoning `resumeDetectorAgent`
 * (Story 9.7) — the agent stays tool-less (ADR 0001 §2); this step assembles the summary, runs the
 * agent, and ENFORCES its HALT contract (FR13) deterministically:
 *
 *   1. Fresh-run short-circuit — a brand-new run (no work artifacts, status ≤ ready-for-development,
 *      no PR) continues at stage 0 WITHOUT calling the agent (no wasted model call; Task 2).
 *   2. Preserved-halt recognition — a `terminalReason === 'halt'` snapshot (D2/FR26, on-halt gate
 *      unset) is recognized as a halted run; the gate sets `resumeChoice` (default `from-halt`),
 *      offering resume-from-halt-step vs start-fresh (Task 4; full UX is Epic 13).
 *   2b. Approval-aware re-present (Story 13.6) — an `isApprovalSuspend` snapshot (`suspendedFor ===
 *      'approval'` + a live `pendingApproval`; a DISTINCT axis from terminalReason — an approval
 *      suspend has none while paused) re-presents the pending approval rather than advancing to a
 *      downstream skip stage: markers left INTACT, a report note appended, stage 0 recommended so the
 *      owning gate re-suspends. Gate-agnostic — covers both the approval gate (13.2) and the on-halt
 *      gate (13.4). A `'durability'`/absent suspend is byte-identical to Story 11.3.
 *   3. Restore-not-redispatch (R3-26) — completed-stage analysis outputs are read from the persisted
 *      snapshot via `getStepResult`, never re-dispatched (Task 5).
 *   4. HALT (FR13 / R3-16) — a non-empty `blockingIssues[]` OR a failed proof for a stage EARLIER
 *      than `recommendedStage` HALTs before any stage runs, via `setState(terminalReason='halt')`
 *      (cleanup PRESERVES the snapshot — D2) then `bail({ ok:false, blockingIssues })`.
 *   5. Deltas (R3-15) — `deltasSincePause[]` is appended to the report as a WARNING before any skip;
 *      a non-empty delta with empty blockers is NOT a HALT.
 *
 * The per-stage SKIP itself is realised by each stage's existing artifact-driven idempotency (the
 * review-skip check reads status; the develop/QA loop bodies read checkbox/gate state) — this gate
 * only sets the signals and HALTs on blockers. [Source: story.11.3 Tasks 1–5; ADR 0001; prd FR13/R3-15/R3-16/R3-26/D2]
 *
 * HALT mechanism (Task 1 settled decision): mechanism (A) — deterministic `terminalReason='halt'` —
 * realised via the engine's native `bail()` early-finish rather than a literal `.branch` terminal
 * step (`.branch` rejoins the spine and is NOT terminal). `bail` stops the run before any stage with
 * the workflow's `{ ok:false, blockingIssues }` output; `terminalReason='halt'` (set first) makes
 * `classifyCleanup` PRESERVE the snapshot, keeping the halted run resumable (D2). The snapshot
 * step-result read API is `getStepResult` on the step `execute` context, confirmed against
 * `@mastra/core` 1.38.0 typings — no `WorkflowRunState`-read fallback needed.
 */
const resumeDetectorGateOutputSchema = z.discriminatedUnion('ok', [
  z.object({ ok: z.literal(true), recommendedStage: z.number().int() }),
  z.object({ ok: z.literal(false), blockingIssues: z.array(z.string()) }),
]);

/** Append a delta/warning entry to the implementation report (no-op when reportPath unset). NFR8:
 *  writes only artifact paths, never a secret. Mirrors qa-loop-body-step's appendToReport. */
function appendToReport(reportPath: string | undefined, entry: string): void {
  if (!reportPath) return;
  appendFileSync(reportPath, `\n${entry}\n`, 'utf8');
}

/** Best-effort git read — returns `fallback` on any failure (missing ref, detached state, etc.) so
 *  re-verification never crashes the gate. */
async function safeGit(args: string[], cwd: string, fallback: string): Promise<string> {
  try {
    const { stdout } = await defaultGitRunner(args, cwd);
    return stdout.trim();
  } catch {
    return fallback;
  }
}

/** Restore a completed step's analysis output from the persisted snapshot (R3-26) — NEVER
 *  re-dispatch the agent. Returns null when the step did not run (fresh path) or the read throws. */
function restoreStepResult(getStepResult: <T>(step: string) => T, stepId: string): unknown {
  try {
    return getStepResult<unknown>(stepId) ?? null;
  } catch {
    return null;
  }
}

export const resumeDetectorGateStep = createStep({
  id: 'resume-detector-gate',
  description:
    'Phase 0: recommend the resume stage, re-verify the Resume Artifact Contract in the clone, and ' +
    'HALT on blockers / earlier-stage failed proofs before any stage runs (FR13/R3-16).',
  inputSchema: z.object({}).passthrough(),
  outputSchema: resumeDetectorGateOutputSchema,
  stateSchema: workItemPipelineStateSchema,
  execute: async ({ state, setState, requestContext, getStepResult, bail }) => {
    const workingDir = repoRoot(requestContext); // FR21 seam — the re-materialized clone
    // `resolvedWorkItemFile`/`workItemId` are the work-item-agnostic identity fields (story OR task),
    // written at Phase 0; the `?? resolvedStoryFile` / `?? storyId` tails cover a pre-genericization
    // snapshot (CR2). `resolvedWorkItemFile` is ALREADY absolute clone-rooted. The `readStoryStatus`/
    // `verifyArtifacts` helpers keep their story-named params as a stable internal contract — only the
    // locals here are neutral.
    const workItemFileAbs = state.resolvedWorkItemFile ?? state.resolvedStoryFile;
    const epic = state.epicId ?? '';
    const workItemId = state.workItemId ?? state.storyId ?? '';

    // 1. Assemble deterministic ground-truth signals (read-only; NFR8 — no secrets touched).
    const canonicalStatus = workItemFileAbs
      ? readStoryStatus({ storyFileAbs: workItemFileAbs }).canonicalStatus
      : null;
    const workItemDirAbs = workItemFileAbs ? path.dirname(workItemFileAbs) : workingDir;
    const artifacts = verifyArtifacts({ storyDirAbs: workItemDirAbs, epic, story: workItemId });
    const prOpenOrMerged = Boolean(state.prUrl);

    // Preserved-halt recognition (Task 4 / D2/FR26): a halt snapshot is offered as
    // resume-from-halt-step vs start-fresh (the full supervised on-halt UX is Epic 13).
    const isPreservedHalt = state.terminalReason === 'halt';
    const resumeChoice = resolveResumeChoice(state.terminalReason, state.resumeChoice);

    // 1b. Approval-aware re-present (Story 13.6 Task 2 — AC2/AC3). An approval suspend is a DISTINCT
    // axis from preserved-halt: a suspended-for-approval run carries NO terminalReason while paused, so
    // the halt recognition above never sees it. `classifyResumeSuspend` keys on `state.suspendedFor` —
    // 'approval' ⇒ 're-present', 'durability'/absent ⇒ 'continue' (the durability/no-gate path below is
    // byte-identical to Story 11.3). `isApprovalSuspend` tightens 're-present' to require a live
    // `pendingApproval` (the only thing the gate can actually re-surface). On the re-invocation-over-
    // snapshot path the gate MUST NOT run the resume-detector agent and advance to a downstream skip
    // stage — that would silently skip PAST the still-pending approval (the corruption AC3 forbids).
    // Instead it leaves `suspendedFor`/`pendingApproval` INTACT (only a real decision via
    // `suspendForApproval` clears them — Story 13.2) and recommends stage 0 so the spine re-enters and
    // the owning gate (approval gate 13.2 OR on-halt gate 13.4 — discriminator is gate-agnostic)
    // re-suspends, re-presenting the same request. The native `run.resume()` path re-enters the
    // suspended step directly, where the 13.2 inherent re-present already holds; this guard covers the
    // Phase-0 re-invocation path. NFR8: the report note carries only the gate label, never a secret.
    // [Source: story.13.6 Task 2; resume-gate-decision.classifyResumeSuspend/isApprovalSuspend;
    // approval-gate-step.ts:56-68 re-suspend; on-halt-gate-step.ts]
    if (isApprovalSuspend(state)) {
      appendToReport(
        state.reportPath,
        `### ⏸️ Resume re-present (approval suspend) — request preserved, not skipped\n` +
          `Gate \`${state.pendingApproval?.gate ?? 'approval'}\` is still pending; routing back to it ` +
          `(suspendedFor/pendingApproval left intact, no downstream stage skip). ` +
          `Disposition: ${classifyResumeSuspend(state.suspendedFor)}.`,
      );
      await setState({
        ...state,
        recommendedStage: 0,
        ...withStageEvent(state, 'resume-detector-gate'),
      });
      return { ok: true as const, recommendedStage: 0 };
    }

    // 2. Fresh-run short-circuit (Task 2): a brand-new run has no resume work — continue at stage 0
    // WITHOUT the model call. A preserved-halt snapshot is never "fresh" (it must be re-verified).
    if (!isPreservedHalt && isFreshRun({ canonicalStatus, artifacts, prOpenOrMerged })) {
      await setState({
        ...state,
        recommendedStage: 0,
        ...withStageEvent(state, 'resume-detector-gate'),
      });
      return { ok: true as const, recommendedStage: 0 };
    }

    // 3. Restore completed-stage analysis outputs from the snapshot (R3-26) — never re-dispatch the
    // develop/QA/PR analysis agents. Their outputs ride the snapshot; the gate reads them to enrich
    // the resume-detector's summary instead of re-invoking surface-map / loop-audit / mapper / etc.
    const restoredOutputs = {
      develop: restoreStepResult(getStepResult, 'develop-loop-body'),
      qa: restoreStepResult(getStepResult, 'qa-loop-body'),
      createPr: restoreStepResult(getStepResult, 'create-pr'),
    };

    // 4. Run the pure-reasoning agent over the injected summary (the agent reads NO files/tools).
    const summary = JSON.stringify(
      {
        canonicalStatus,
        artifacts,
        prOpenOrMerged,
        restoredOutputs,
        preservedHalt: isPreservedHalt,
      },
      null,
      2,
    );
    // task.111 (SC3) — degrade a structured-output flake (empty exhaustion OR a transport blackout past
    // the bounded transport-retry) at the resume-detector seam to the graceful `infra-error` inconclusive
    // terminal, instead of an uncaught throw → `terminalReason=null`. This gate sits BEFORE any stage and
    // uses `bail()` to stop the spine, so the degrade must ALSO bail (a plain return would let the spine
    // advance to create-branch). The boundary just classifies; the bail runs in the main body where `bail`
    // is in scope. Any other error rethrows UNCHANGED.
    const boundary = await withStepInfraBoundary<
      | { degraded: false; out: z.infer<typeof resumeDetectorOutputSchema> }
      | { degraded: true; kind: 'empty' | 'transport'; message: string }
    >(
      async () => ({
        degraded: false,
        out: await generateStructuredResilient(
          () =>
            resumeDetectorAgent.generate(
              `Completed-stage artifact summary (re-materialized clone):\n${summary}\n\n` +
                `Frontmatter status: ${canonicalStatus ?? 'none'}`,
              withToolCallRepair({
                requestContext,
                structuredOutput: jsonStructuredOutput(resumeDetectorOutputSchema),
              }),
            ),
          'resume-detector/resumeDetectorAgent',
          { schema: resumeDetectorOutputSchema, requestContext },
        ),
      }),
      async (err, kind) => ({
        degraded: true,
        kind,
        message: (err as { message?: unknown })?.message
          ? String((err as { message?: unknown }).message)
          : String(err),
      }),
    );
    if (boundary.degraded) {
      console.warn(
        `[pipeline:stage-0] resume-detector: ${boundary.kind} structured-output exhaustion after retries ` +
          `— degrading to a graceful ${INFRA_ERROR_TERMINAL_REASON} terminal (inconclusive): ${boundary.message}`,
      );
      await setState({
        ...state,
        terminalReason: INFRA_ERROR_TERMINAL_REASON,
        ...withStageEvent(state, 'resume-detector-gate'),
      });
      return bail({
        ok: false as const,
        blockingIssues: [
          `resume-detector: agent returned no usable structured output after retries (${boundary.kind} ` +
            `flake); run degraded to ${INFRA_ERROR_TERMINAL_REASON} (inconclusive). Re-run when the ` +
            `provider is stable.`,
        ],
      });
    }
    const out = boundary.out; // { recommendedStage, blockingIssues, deltasSincePause }

    // 5. Surface deltas BEFORE any skip (R3-15) — warning only, not a HALT.
    if (out.deltasSincePause.length > 0) {
      appendToReport(
        state.reportPath,
        `### ⚠️ Resume deltas (warning — not a HALT)\nArtifacts edited since their owning stage ` +
          `completed:\n${out.deltasSincePause.map((p) => `- ${p}`).join('\n')}`,
      );
    }

    // 6. Deterministic Resume Artifact Contract re-verification in the clone (AC2/AC5/R3-16).
    const branchExists = state.storyBranch
      ? (
          await safeGit(
            ['rev-parse', '--verify', '--quiet', `refs/heads/${state.storyBranch}`],
            workingDir,
            '',
          )
        ).length > 0
      : false;
    const uncommitted = await hasUncommittedChanges({ workingDir });
    const unpushed = state.storyBranch
      ? await hasUnpushedCommits({ workingDir, branch: state.storyBranch }).catch(() => false)
      : false;
    const committedAndPushed = !uncommitted && !unpushed;

    const verdicts = verifyStages({
      canonicalStatus,
      artifacts,
      branchExists,
      prOpenOrMerged,
      committedAndPushed,
    });
    const earlierBlockers = earlierStageBlockers(verdicts, out.recommendedStage);

    // 7. Enforce the HALT contract (FR13 + R3-16): agent blockers OR an earlier-stage failed proof.
    const blockingIssues = [
      ...out.blockingIssues,
      ...earlierBlockers.map(
        (s) =>
          `Stage ${s} proof failed but is EARLIER than recommended resume stage ${out.recommendedStage} (R3-16) — manual resolution required`,
      ),
    ];

    if (blockingIssues.length > 0) {
      // terminalReason='halt' FIRST so cleanup PRESERVES the snapshot (D2), then bail before any stage.
      await setState({
        ...state,
        terminalReason: 'halt',
        recommendedStage: out.recommendedStage,
        deltasSincePause: out.deltasSincePause,
        resumeChoice,
        ...withStageEvent(state, 'resume-detector-gate'),
      });
      appendToReport(
        state.reportPath,
        `### ⛔ Resume HALT (FR13) — blocking issues, no stage runs\n${blockingIssues.map((b) => `- ${b}`).join('\n')}`,
      );
      return bail({ ok: false as const, blockingIssues });
    }

    // 8. No blockers — persist signals (additive) and continue from the recommended stage. The
    // per-stage skip is realised by each stage's own artifact-driven idempotency.
    await setState({
      ...state,
      recommendedStage: out.recommendedStage,
      deltasSincePause: out.deltasSincePause,
      resumeChoice,
      ...withStageEvent(state, 'resume-detector-gate'),
    });
    return { ok: true as const, recommendedStage: out.recommendedStage };
  },
});
