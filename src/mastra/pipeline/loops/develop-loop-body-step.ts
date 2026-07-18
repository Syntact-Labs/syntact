import { execSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import type { Agent } from '@mastra/core/agent';
import type { RequestContext } from '@mastra/core/request-context';
import { createStep } from '@mastra/core/workflows';
import type { WorkspaceSandbox } from '@mastra/core/workspace';
import { z } from 'zod';
import type { DevelopOutput } from '../../agents/develop-story/develop-agent';
// Story 14.4 (Task 2) — the `develop` role agent is supplied by the factory via descriptor.agents.develop
// (no longer statically imported). The output schema + type stay imported (output contract; 14.5 templatises).
// The analysis-helper agents below (surfaceMap, testTriage, loopAudit) are NOT pipeline roles — they stay
// imported per the story Decomposition (deferred to 14.5).
import { developOutputSchema } from '../../agents/develop-story/develop-agent';
import { loopAuditAgent, loopAuditOutputSchema } from '../../agents/shared/loop-audit-agent';
import { surfaceMapAgent, surfaceMapOutputSchema } from '../../agents/shared/surface-map-agent';
import { testTriageAgent, testTriageOutputSchema } from '../../agents/shared/test-triage-agent';
import { resolveAlwaysLoad } from '../../tools/develop-story/always-load-context';
import {
  appendStageTransition,
  ensureReportForStory,
} from '../../tools/develop-story/implementation-report';
import { comparePlanFreshness } from '../../tools/develop-story/plan-freshness';
import { normalizeStatus } from '../../tools/develop-story/story-status';
import {
  extractJsonObject,
  generateStructuredResilient,
  jsonStructuredOutput,
  withStepInfraBoundary,
  withTransportRetry,
} from '../agents/require-agent-object';
import {
  BUDGET_EXCEEDED_TERMINAL_REASON,
  INFRA_ERROR_TERMINAL_REASON,
} from '../agents/run-outcome';
import {
  elapsedSinceStart,
  isRunOverBudget,
  readRunTokenUsage,
  recordAgentResultUsage,
  resolveRunBudget,
} from '../agents/usage-accounting';
import { onHaltResumeSchema } from '../gates/on-halt-decision';
import { suspendOnHalt } from '../gates/on-halt-gate-step';
import { withStageEvent } from '../state/stage-events';
import {
  type WorkItemPipelineState,
  workItemPipelineStateSchema,
} from '../state/work-item-extension';
import {
  scaffoldDevAgentRecord,
  scaffoldProgressTracking,
} from '../steps/scaffold-progress-tracking';
import { readWriteLog, reconcileFilesModified } from '../tools/file-edit-tracking';
import { repoRoot } from '../tools/repo-root';
import { classifyTestRun, extractTestCommand } from '../tools/run-tests';
import { withToolCallRepair } from '../tools/tool-call-repair';
import { runRepoCommand } from '../workspace/sandbox';
import { MAX_ITER } from './develop-loop-check';

/**
 * Stage 3 (Story 10.3) — bounded develop loop body. One full develop iteration, re-entered by the
 * `.dountil(developLoopBodyStep, shouldExitDevelopLoop)` operator until a terminal state.
 *
 * Per-iteration flow (faithful to the plan / FR6 / FR7 / R3-1 / R3-13 / R3-25):
 *   1. increment the iteration counter (state.developIterCount + 1)
 *   2. cap check BEFORE the agent — iterNum > MAX_ITER ⇒ HALT (NFR1)
 *   3. context assembly — first iteration injects surface map + plan + always-load (FR6/FR20);
 *      later iterations build resume context only
 *   4. inner three-strikes test-failure escalation (FR7) — re-run tests via runRepoCommand (NFR9),
 *      feed raw output to testTriageAgent, re-prompt developAgent with the next_file hint, HALT on 3
 *   5. stall detection via loopAuditAgent (R3-13) — initial-audit deterministic fallback,
 *      per-iteration parse failure HALTs (R3-12, no silent fallback)
 *   6. status audit (R3-1) — normalize developAgent's storyStatusWritten; HALT on any value outside
 *      {in-progress, ready-for-review, accepted}
 *   7. implementation-report minimal bootstrap + remaining-work append (R3-25)
 *   8. persist the stall-detection snapshot to state (lastCompleted, lastCommitHash, developStatus,
 *      developHalted) for the exit condition and the next iteration's comparison
 *
 * State-driven (reads/writes via state + setState, like the prior state-driven steps); `inputSchema` is a
 * passthrough so the `.branch` union output chains in. The cap and every HALT live HERE — never in the
 * pure `shouldExitDevelopLoop` predicate, which only reads. [Source: story.10.3 Tasks 4–5; ADR 0001]
 *
 * Story 14.4 (Task 2) — re-expressed as a factory parameterized by the `develop` role agent so the
 * `createDevelopPipeline` factory wires it from `descriptor.agents.develop` (FR3). The story-flavoured
 * analysis helpers (surfaceMapAgent, testTriageAgent, loopAuditAgent) stay where 14.3 placed them
 * (Decomposition (A) — deferred to 14.5). Byte-identical to the prior `developLoopBodyStep` object when
 * called with the story develop agent.
 */

/** Read-only git history for the loop-audit prompt (NFR9 governs code execution, not git reads). */
function readGitLog(workingDir: string): string {
  try {
    return execSync('git log --oneline -15', { cwd: workingDir, encoding: 'utf8' }).trim();
  } catch {
    return '(git log unavailable)';
  }
}

/** First SHA from `git log --oneline` output, or null (initial-audit fallback baseline — R3-12). */
function firstShaFromGitLog(gitLog: string): string | null {
  const first = gitLog.split('\n')[0]?.trim();
  if (!first || first.startsWith('(')) return null;
  const sha = first.split(/\s+/)[0];
  return sha || null;
}

/** Extract the `## Acceptance Criteria` block (until the next `##` heading) for the surface-map prompt. */
function extractAcSection(storyText: string): string {
  const start = /^##\s+Acceptance Criteria\s*$/m.exec(storyText);
  if (!start) return '';
  const rest = storyText.slice(start.index + start[0].length);
  const next = /^##\s+/m.exec(rest);
  return (next ? rest.slice(0, next.index) : rest).trim();
}

/**
 * Re-run the target repo's tests inside the per-run sandbox to capture raw stdout+stderr for triage.
 * developAgent surfaces only `testStatus`, not raw output, so the loop body must re-run here. Routes
 * through `runRepoCommand` (never host child_process) → NFR9-compliant. Calls the extracted tool
 * helpers directly rather than `runTestsTool.execute()` (the v1.38.0 Tool.execute type requires a full
 * ToolExecutionContext a step cannot synthesise — same pattern as create-pr-step). [project memory]
 */
async function runRepoTests(requestContext: RequestContext): Promise<string> {
  const sandbox = requestContext.get('sandbox') as WorkspaceSandbox | undefined;
  if (!sandbox) return '';
  const pkg = await runRepoCommand(sandbox, 'cat', ['package.json']);
  const command = extractTestCommand(pkg.stdout);
  if (!command) return '';
  const [cmd, ...args] = command.split(/\s+/);
  const result = await runRepoCommand(sandbox, cmd, args);
  return classifyTestRun(
    { exitCode: result.exitCode, stdout: result.stdout, stderr: result.stderr },
    '',
  ).rawOutput;
}

const developLoopBodyOutputSchema = z.object({
  developIterCount: z.number().int(),
  developStatus: z.string(),
  lastCompleted: z.number().int(),
  lastCommitHash: z.string().nullable(),
  developHalted: z.boolean(),
  reportPath: z.string(),
});

export const createDevelopLoopBodyStep = (developAgent: Agent) =>
  createStep({
    id: 'develop-loop-body',
    description:
      'Stage 3 (bounded): one develop iteration with three-strikes test escalation, stall detection, ' +
      'status audit (R3-1), and MAX_ITER cap. Re-entered by .dountil until shouldExitDevelopLoop is true.',
    inputSchema: z.object({}).passthrough(),
    outputSchema: developLoopBodyOutputSchema,
    stateSchema: workItemPipelineStateSchema,
    // Story 13.4 — the cross-cutting `on-halt` gate may suspend at a terminal HALT for a
    // continue/override/abort decision. Inert by default: when `on-halt` is absent from
    // state.approvalGates, `suspendOnHalt` returns `{ kind:'halt' }` and the body runs its existing
    // D2 preserve path unchanged. [Source: story.13.4 AC1/AC3; on-halt-gate-step.ts]
    suspendSchema: z.object({}).passthrough(),
    resumeSchema: onHaltResumeSchema,
    execute: async ({ state, setState, requestContext, suspend, resumeData, bail }) => {
      const workingDir = repoRoot(requestContext); // FR21 seam
      const iterNum = (state.developIterCount ?? 0) + 1;
      console.log(
        `[pipeline:stage-3] develop iteration ${iterNum}/${MAX_ITER} — ${state.workItemId ?? state.storyId ?? '?'}`,
      );
      // `resolvedWorkItemFile`/`workItemId` are the work-item-agnostic identity fields (story OR task),
      // written at Phase 0 by both resolve steps; the `?? resolvedStoryFile` / `?? storyId` tails cover
      // a pre-genericization snapshot (CR2). The `comparePlanFreshness`/`ensureReportForStory` helper
      // param keys keep their story-named contract; only the locals here are neutral.
      const workItemFileAbs = state.resolvedWorkItemFile ?? state.resolvedStoryFile;

      // Defensive: Phase 0 must have resolved the work-item file before the loop runs.
      if (!workItemFileAbs) {
        await setState({
          ...state,
          developIterCount: iterNum,
          developHalted: true,
          terminalReason: 'halt',
          ...withStageEvent(state, 'develop-loop-body', {
            detail: `iter=${iterNum}`,
            tokensTotal: readRunTokenUsage(requestContext).totalTokens,
          }),
        });
        return {
          developIterCount: iterNum,
          developStatus: state.developStatus ?? '',
          lastCompleted: state.lastCompleted ?? 0,
          lastCommitHash: state.lastCommitHash ?? null,
          developHalted: true,
          reportPath: state.reportPath ?? '',
        };
      }

      const workItemDirAbs = path.dirname(workItemFileAbs);
      const epicId = state.epicId ?? '';
      const workItemId = state.workItemId ?? state.storyId ?? '';
      let reportPath = state.reportPath ?? '';

      // task.111 (SC3) — degrade ANY model seam in this loop body (surface-map / develop / test-triage)
      // that exhausts on an EMPTY structured-output miss OR a TRANSPORT blackout past the bounded
      // transport-retry to the graceful `infra-error` inconclusive terminal + a valid halted output,
      // instead of an uncaught throw → `status=failed, terminalReason=null`. Each seam wraps its
      // `generateStructuredResilient` call in the shared `withStepInfraBoundary`; a schema-invalid
      // exhaustion or any substantive error rethrows UNCHANGED. `haltedInfraOutput` mirrors the step's
      // existing defensive-halt output shape; `degradeInfra` writes the terminal + best-effort token spend.
      const haltedInfraOutput = () => ({
        developIterCount: iterNum,
        developStatus: state.developStatus ?? '',
        lastCompleted: state.lastCompleted ?? 0,
        lastCommitHash: state.lastCommitHash ?? null,
        developHalted: true,
        reportPath: reportPath || (state.reportPath ?? ''),
      });
      const degradeInfra = async (
        seam: string,
        kind: 'empty' | 'transport',
        err: unknown,
      ): Promise<void> => {
        console.warn(
          `[pipeline:stage-3] develop ${seam}: ${kind} structured-output exhaustion after retries — ` +
            `degrading to a graceful ${INFRA_ERROR_TERMINAL_REASON} terminal (inconclusive): ${
              (err as { message?: unknown })?.message ?? String(err)
            }`,
        );
        await setState({
          ...state,
          developIterCount: iterNum,
          developHalted: true,
          terminalReason: INFRA_ERROR_TERMINAL_REASON,
          ...withStageEvent(state, 'develop-loop-body', {
            detail: `infra-error iter=${iterNum}`,
            tokensTotal: readRunTokenUsage(requestContext).totalTokens,
          }),
        });
      };

      // ── Step 2 — cap check BEFORE running the agent (NFR1; off-by-one guarded by pre-increment) ──
      // FR19 note: no distinct alignment-mismatch / high-risk HALT site exists in HEAD — the only FR19
      // reference in step code is the develop-agent's non-halting Draft-readiness *proceed* gate
      // (develop-agent.ts), which never halts. The `suspendOnHalt` helper is ready to apply if such a HALT
      // site is later added; do NOT invent one. [Source: story.13.4 §Scope decision; anti-hallucination]
      if (iterNum > MAX_ITER) {
        const escalation = `cap-reached (MAX_ITER=${MAX_ITER}) at iteration ${iterNum} | progress ${state.lastCompleted ?? 0} | commit ${state.lastCommitHash ?? 'none'}`;
        // Escalation report entry is written on every path (AC2), before the suspendOnHalt delegation.
        if (reportPath) {
          appendStageTransition({ reportPath, stage: 'develop', issues: [escalation] });
        }
        const haltedOutput = {
          developIterCount: iterNum,
          developStatus: state.developStatus ?? '',
          lastCompleted: state.lastCompleted ?? 0,
          lastCommitHash: state.lastCommitHash ?? null,
          developHalted: true,
          reportPath,
        };
        const r = await suspendOnHalt(
          { state: state as WorkItemPipelineState, setState, resumeData, suspend },
          {
            stage: 'develop-loop-body',
            site: 'develop-cap',
            escalation,
            resumeLabel: 'Stuck run (develop cap) — continue / override / abort?',
          },
        );
        if (r.kind === 'halt') {
          // Gate inactive (default) — existing D2 preserve path, unchanged (AC3).
          await setState({
            ...state,
            developIterCount: iterNum,
            developHalted: true,
            terminalReason: 'halt',
            ...withStageEvent(state, 'develop-loop-body', {
              detail: `iter=${iterNum}`,
              tokensTotal: readRunTokenUsage(requestContext).totalTokens,
            }),
          });
          return haltedOutput;
        }
        if (r.kind === 'suspend') return r.suspend as never; // first pass — propagate the suspend sentinel
        if (r.kind === 'teardown') return bail(haltedOutput); // abort — terminalReason='abort' set by helper
        // proceed (continue / override) — EXIT the loop, advance past the halt, NO terminalReason:'halt'
        // so the run is not preserved-as-halt and the bounded body is NOT re-entered (NFR1 — AC4).
        // Spread r.state (markers cleared + approvalLog appended by the helper), not the stale `state`.
        await setState({
          ...r.state,
          developIterCount: iterNum,
          developHalted: true,
          ...withStageEvent(r.state, 'develop-loop-body', {
            detail: `iter=${iterNum}`,
            tokensTotal: readRunTokenUsage(requestContext).totalTokens,
          }),
        });
        return haltedOutput;
      }

      // ── task.105 — in-spine budget check, SAME checkpoint as the cap check (before the agent), using the
      // NON-INTERACTIVE `infra-error`-class preserve-RETURN shape (a plain setState+return), NOT the
      // interactive suspendOnHalt path the cap uses. Inert unless a deployer set a ceiling: `isRunOverBudget`
      // returns false on undefined bounds, so the uncapped default path never touches state here.
      // `state.runBudget` was captured at run start; the `?? resolveRunBudget(process.env)` fallback covers
      // pre-task.105 resumed snapshots. Elapsed derives from durable `state.startedAt` (survives resume).
      const devBudget = state.runBudget ?? resolveRunBudget(process.env);
      const devUsage = readRunTokenUsage(requestContext);
      if (isRunOverBudget(devUsage, devBudget, elapsedSinceStart(state.startedAt, Date.now()))) {
        console.warn(
          `[pipeline:stage-3] develop run budget exceeded (tokens=${devUsage.totalTokens}, ` +
            `maxTokens=${devBudget.maxTokens ?? 'unset'}, maxDurationMs=${devBudget.maxDurationMs ?? 'unset'}) ` +
            `— degrading to a clean budget-exceeded terminal (iter ${iterNum}) before the next agent call`,
        );
        if (reportPath) {
          appendStageTransition({
            reportPath,
            stage: 'develop',
            issues: [
              `budget-exceeded (tokens=${devUsage.totalTokens}) at iteration ${iterNum} — halted before the next agent call`,
            ],
          });
        }
        await setState({
          ...state,
          developIterCount: iterNum,
          developHalted: true,
          terminalReason: BUDGET_EXCEEDED_TERMINAL_REASON,
          tokenUsage: devUsage,
          ...withStageEvent(state, 'develop-loop-body', {
            detail: `budget-exceeded tokens=${devUsage.totalTokens} iter=${iterNum}`,
            tokensTotal: devUsage.totalTokens,
          }),
        });
        return haltedInfraOutput();
      }

      let halted = false;
      const storyText = readFileSync(workItemFileAbs, 'utf8');
      // Derived once here (early) — consumed by the task.93 Dev Agent Record seed (after context assembly,
      // before the agent runs) and by the task.81 Progress Tracking scaffold (post-develop, further below).
      const workItemKind = state.workItemKind ?? (epicId ? 'story' : 'task');

      // ── Step 3 — context assembly (first iteration vs resume) ──
      let developPrompt: string;
      if (iterNum === 1) {
        // Surface map (FR6) — directory listing + story ACs.
        const dirListing = (readdirSync(workingDir, { recursive: true }) as string[])
          .slice(0, 500)
          .join('\n');
        const acSection = extractAcSection(storyText);
        const surfaceMapBoundary = await withStepInfraBoundary<
          { degraded: false; value: z.infer<typeof surfaceMapOutputSchema> } | { degraded: true }
        >(
          async () => ({
            degraded: false,
            value: await generateStructuredResilient(
              () =>
                surfaceMapAgent.generate(
                  `Directory listing (clone-relative):\n${dirListing}\n\nAcceptance Criteria:\n${acSection}`,
                  withToolCallRepair({
                    requestContext,
                    structuredOutput: jsonStructuredOutput(surfaceMapOutputSchema),
                  }),
                ),
              'develop/surfaceMapAgent',
              { schema: surfaceMapOutputSchema, requestContext },
            ),
          }),
          async (err, kind) => {
            await degradeInfra('surfaceMapAgent', kind, err);
            return { degraded: true };
          },
        );
        if (surfaceMapBoundary.degraded) return haltedInfraOutput();
        const surfaceMap = surfaceMapBoundary.value;

        // Plan file (FR6 / R3-22) — re-run surface map once if stale, then proceed with the latest plan.
        const freshness = comparePlanFreshness({
          storyDirAbs: workItemDirAbs,
          storyFileAbs: workItemFileAbs,
          epic: epicId,
          story: workItemId,
        });
        let planContents = '';
        if (freshness.planFile) {
          if (freshness.isStale) {
            // Result is discarded (the re-map's value is the plan file the tool loop rewrites);
            // errorStrategy:'warn' (via jsonStructuredOutput) keeps a reasoning model's prose-wrapped
            // final turn from throwing here.
            // Result discarded (the re-map's value is the plan file the tool loop rewrites), but its
            // tokens still count toward the per-run total (task.46). This call bypasses generateStructured,
            // so record its usage explicitly.
            // task.108 (A12) — resilience parity with the QA-loop aux agents: ride out a transient
            // transport blip with bounded backoff instead of letting the first post-maxRetries error
            // crash the develop loop. Uses `withTransportRetry` directly (not generateStructuredResilient)
            // because the re-map result is consumed outside generateStructured — the plan file the tool
            // loop rewrites, not a parsed object.
            const reMap = await withTransportRetry(
              () =>
                surfaceMapAgent.generate(
                  `Plan stale — re-map. Directory listing:\n${dirListing}\n\nAcceptance Criteria:\n${acSection}`,
                  withToolCallRepair({
                    requestContext,
                    structuredOutput: jsonStructuredOutput(surfaceMapOutputSchema),
                  }),
                ),
              { label: 'develop/surfaceMapAgent-remap' },
            );
            recordAgentResultUsage(requestContext, reMap);
          }
          try {
            planContents = readFileSync(path.join(workItemDirAbs, freshness.planFile), 'utf8');
          } catch {
            planContents = '';
          }
        }

        // Always-load context (FR20) — non-blocking when files are missing.
        const alwaysLoad = resolveAlwaysLoad({ cloneRoot: workingDir });
        const alwaysLoadText = alwaysLoad.files
          .map((f) => `### ${f.path}\n${f.contents}`)
          .join('\n\n');

        // Story 13.7 (FR6) — thread the operator's review-clarifications answers (persisted by
        // reviewStoryStep on the resume pass) into the iteration-1 context. Additive: when the gate is unset
        // `state.reviewClarificationAnswers` is undefined and the block is the empty string, which the
        // `.filter(Boolean)` below drops — so the autonomous develop prompt is byte-identical to HEAD (IV3).
        // [Source: story.13.7 Task 5 / AC2 "feed … the develop stage's context (FR6)"]
        const reviewAnswers = state.reviewClarificationAnswers ?? [];
        const reviewAnswersBlock = reviewAnswers.length
          ? `## Review Clarifications (operator answers)\n${reviewAnswers
              .map((a) => `- ${a.question} → ${a.answer}`)
              .join('\n')}`
          : '';

        developPrompt = [
          `Story file: ${workItemFileAbs}`,
          `## Surface Map (${surfaceMap.files.length} relevant files)\n${surfaceMap.files
            .map((f) => `- ${f.path}: ${f.relevance}`)
            .join('\n')}`,
          freshness.planFile ? `## Plan File (${freshness.planFile})\n${planContents}` : '',
          reviewAnswersBlock,
          `## Always-Load Context\n${alwaysLoadText}`,
        ]
          .filter(Boolean)
          .join('\n\n');
      } else {
        developPrompt = [
          `Story file: ${workItemFileAbs}`,
          `## Resume Context`,
          `Prior iteration: ${state.lastCompleted ?? 0} task(s) completed; last commit: ${state.lastCommitHash ?? 'none'}.`,
          `Resume from the first unchecked Task/Subtask checkbox.`,
        ].join('\n\n');
      }

      // ── task.93 — seed an empty `## Dev Agent Record` heading before the agent runs (STORY path only) ──
      // finalise's `ac` dimension (`finalise-ac.ts`) requires a `## Dev Agent Record` section on a story
      // doc, and the develop-story agent's `writeDevAgentRecord` tool only FILLS a pre-existing heading —
      // it returns written:false when the heading is absent (`dev-record.ts`). Nothing on the story path
      // seeds that heading (the dogfood story template omits it), so the writer no-ops and finalise reports
      // the structural gap "Dev Agent Record section absent — implementation coverage not confirmed". Seed
      // the EMPTY heading here — AFTER context assembly (so this write's mtime bump can't make
      // comparePlanFreshness above see the plan as stale and trigger a redundant surface-map re-run — QA
      // cycle 1 code review) but BEFORE the develop agent runs — so the agent's writer populates real
      // per-AC content (agent-authored signal, not a synthesized body; contrast the task-path Progress
      // Tracking safety net below, which runs AFTER develop completes). Idempotent (no-op when present), so
      // it is safe to run every iteration. Best-effort — a write hiccup must never fail the loop. No-op on
      // a task (which tracks coverage via Progress Tracking). [task.93 review Q1]
      if (workItemKind === 'story') {
        try {
          const seed = scaffoldDevAgentRecord(storyText);
          if (seed.scaffolded) {
            writeFileSync(workItemFileAbs, seed.doc, 'utf8');
            console.log(
              `[pipeline:stage-3] develop — seeded absent '## Dev Agent Record' heading for the agent writer to fill (task.93)`,
            );
          }
        } catch (err) {
          console.warn(
            `[pipeline:stage-3] Dev Agent Record seed skipped (non-blocking): ${err instanceof Error ? err.message : String(err)}`,
          );
        }
      }

      // ── Step 4 — inner three-strikes test-failure escalation (FR7; counter is per-iteration) ──
      let strikeCount = 0;
      let developOut: DevelopOutput | null = null;
      let lastTriageNextFile: string | null = null;
      let blockerReason: string | null = null;

      while (strikeCount < 3) {
        const prompt =
          strikeCount === 0
            ? developPrompt
            : `${developPrompt}\n\n## Test-Failure Triage (attempt ${strikeCount + 1})\nPrevious attempt left failing tests. Re-examine the approach. Focus file: ${lastTriageNextFile ?? '(see triage output)'}.`;
        // 2 attempts (not the default 3): the develop agent is the most expensive call in the pipeline
        // (minutes/attempt) AND mutates the workspace, so cap retry latency at a single re-run on an
        // empty structured-output miss.
        const developBoundary = await withStepInfraBoundary<
          { degraded: false; value: DevelopOutput } | { degraded: true }
        >(
          async () => ({
            degraded: false,
            value: await generateStructuredResilient(
              () =>
                developAgent.generate(
                  prompt,
                  withToolCallRepair({
                    requestContext,
                    // The develop agent runs a tool-heavy loop (read context → edit files → run tests →
                    // iterate) and MUST still have budget left to emit the final structured output. The
                    // engine default is low (~5 steps), which the tool loop exhausts before the structured
                    // turn — yielding an undefined `result.object` (observed on BOTH Gemini and DeepSeek).
                    // A generous explicit cap gives room for the work AND the final structured emission;
                    // the inner three-strikes loop + QA cap bound any runaway. [Source: this dogfood debug session]
                    maxSteps: 50,
                    structuredOutput: jsonStructuredOutput(developOutputSchema),
                  }),
                ),
              `develop/developAgent (iteration ${iterNum}, strike ${strikeCount + 1})`,
              { attempts: 2, schema: developOutputSchema, requestContext },
            ),
          }),
          async (err, kind) => {
            await degradeInfra(
              `developAgent (iteration ${iterNum}, strike ${strikeCount + 1})`,
              kind,
              err,
            );
            return { degraded: true };
          },
        );
        if (developBoundary.degraded) return haltedInfraOutput();
        developOut = developBoundary.value;

        if (developOut.blocker.halted) {
          halted = true;
          blockerReason = developOut.blocker.reason ?? 'developAgent reported a blocker';
          break;
        }
        if (developOut.testStatus !== 'fail') break; // pass or none → proceed to stall check

        // Re-run tests via the sandbox to obtain raw output for triage (developAgent omits it).
        const rawOutput = await runRepoTests(requestContext);
        const triageBoundary = await withStepInfraBoundary<
          { degraded: false; value: z.infer<typeof testTriageOutputSchema> } | { degraded: true }
        >(
          async () => ({
            degraded: false,
            value: await generateStructuredResilient(
              () =>
                testTriageAgent.generate(
                  rawOutput,
                  withToolCallRepair({
                    requestContext,
                    structuredOutput: jsonStructuredOutput(testTriageOutputSchema),
                  }),
                ),
              'develop/testTriageAgent',
              { schema: testTriageOutputSchema, requestContext },
            ),
          }),
          async (err, kind) => {
            await degradeInfra('testTriageAgent', kind, err);
            return { degraded: true };
          },
        );
        if (triageBoundary.degraded) return haltedInfraOutput();
        lastTriageNextFile = triageBoundary.value.next_file;
        strikeCount++;

        if (strikeCount >= 3) {
          halted = true;
          blockerReason = `three-strikes (FR7): tests failed 3× in iteration ${iterNum}; last triage next_file=${lastTriageNextFile ?? 'none'}`;
          break;
        }
      }

      // ── Task 2 (F1) — reconcile self-reported filesModified against the workspace write-log ──
      // The file-edit tools record every clone-relative path they write into requestContext; prefer
      // that deterministic record over the agent's self-report (ADR 0001). A discrepancy is logged to
      // the implementation report but never halts the loop.
      const filesRecon = reconcileFilesModified(
        readWriteLog(requestContext),
        developOut?.filesModified ?? [],
      );
      // task.18 commit-scope capture gap (dogfood: .prettierrc.json / eslint.config.js dropped from the
      // PR). `reconcileFilesModified` prefers the deterministic write-log, but the agent can create real
      // deliverables via the (uninstrumented) command tool and SELF-REPORT them — those land in
      // `unrecordedClaims` and were excluded from `lastFilesModified`, so task.18's opt-in commit
      // allowlist silently left them untracked. Union the self-reported claims back in so they enter the
      // commit scope, keeping ONLY paths that ACTUALLY EXIST in the clone (drops hallucinated claims that
      // would otherwise fail `git add <path>`; existence is resolved clone-rooted since git status paths
      // are clone-relative). Build output / coverage / stray writes are never self-reported, so task.18's
      // exclusion of them is preserved. [Source: task.18 §2; file-edit-tracking.ts reconcile semantics]
      const filesModified = [
        ...new Set([...filesRecon.filesModified, ...filesRecon.unrecordedClaims]),
      ].filter((p) => existsSync(path.isAbsolute(p) ? p : path.join(workingDir, p)));

      // ── Step 5 — stall detection via loopAuditAgent (R3-12 / R3-13) ──
      let auditCompleted = state.lastCompleted ?? 0;
      let auditTotal = 0;
      let auditLastCommitHash: string | null = state.lastCommitHash ?? null;
      const gitLog = readGitLog(workingDir);

      if (!halted) {
        const prevHashCtx = state.lastCommitHash ? `previous hash: ${state.lastCommitHash}` : '';
        const prevComplCtx =
          state.lastCompleted != null ? `previous completed: ${state.lastCompleted}` : '';
        const auditPrompt = `${storyText}\n\nGit log (story branch, recent first):\n${gitLog}\n${prevHashCtx}\n${prevComplCtx}`;

        let auditObj: { completed: number; total: number; lastCommitHash: string | null } | null =
          null;
        try {
          // task.108 (A12) — resilience parity with the QA-loop aux agents: bounded transport-retry
          // around the stall-detection call. `withTransportRetry` directly (not generateStructuredResilient)
          // because auditResult is parsed manually below (extractJsonObject fallback), outside
          // generateStructured. On exhaustion the outer try/catch still degrades to auditObj = null.
          const auditResult = await withTransportRetry(
            () =>
              loopAuditAgent.generate(
                auditPrompt,
                withToolCallRepair({
                  requestContext,
                  structuredOutput: jsonStructuredOutput(loopAuditOutputSchema),
                }),
              ),
            { label: 'develop/loopAuditAgent' },
          );
          // Direct call (bypasses generateStructured) — count its tokens toward the per-run total (task.46).
          recordAgentResultUsage(requestContext, auditResult);
          auditObj = auditResult.object ?? null;
          // Reasoning models (DeepSeek) wrap the JSON in prose/```json that Mastra can't parse; recover
          // it from the raw text before falling back to the deterministic inline count below.
          if (!auditObj && auditResult.text) {
            const recovered = extractJsonObject(auditResult.text);
            const parsed =
              recovered !== undefined ? loopAuditOutputSchema.safeParse(recovered) : undefined;
            if (parsed?.success) auditObj = parsed.data;
          }
        } catch {
          auditObj = null;
        }

        if (!auditObj) {
          if (iterNum === 1) {
            // Initial audit only: deterministic inline checkbox count + git-log SHA baseline (R3-12).
            const lines = storyText.split('\n');
            auditCompleted = lines.filter((l) => /^\s*-\s+\[x\]/i.test(l)).length;
            auditTotal = lines.filter((l) => /^\s*-\s+\[(x| )\]/i.test(l)).length;
            auditLastCommitHash = firstShaFromGitLog(gitLog);
          } else {
            // Per-iteration parse failure → HALT, NO silent fallback (R3-12).
            halted = true;
          }
        } else {
          auditCompleted = auditObj.completed;
          auditTotal = auditObj.total;
          auditLastCommitHash = auditObj.lastCommitHash;
        }

        // Stall check — skipped on iteration 1 (no prior snapshot to compare).
        if (!halted && iterNum > 1) {
          const noNewCheckboxes = auditCompleted <= (state.lastCompleted ?? -1);
          const noNewCommit = auditLastCommitHash === (state.lastCommitHash ?? null);
          if (noNewCheckboxes && noNewCommit) halted = true; // R3-13: neither form of progress
        }
      }

      // ── Step 6 — status audit (R3-1) ──
      const rawStatus = developOut?.storyStatusWritten ?? '';
      const normalized = normalizeStatus(rawStatus); // 'Ready for Review' → 'ready-for-review' (NOT toLowerCase)
      if (
        !halted &&
        normalized &&
        !['in-progress', 'ready-for-review', 'accepted'].includes(normalized)
      ) {
        halted = true;
        blockerReason =
          blockerReason ??
          `unexpected story status '${rawStatus}' after iteration ${iterNum} (R3-1)`;
      }

      // ── task.81 (Phase 2) — deterministic `## Progress Tracking` safety net (TASK path only) ──
      // The finalise `ac` dimension requires a `## Progress Tracking` section on a task doc. The develop
      // agent is authorized to write it (FR6) but sometimes skips it, leaving an advisory `ac` gap the QA
      // judge correctly flags — one qa-fix cannot action (authoring the section is the develop agent's
      // job). Scaffold it deterministically from the reconciled filesModified + the agent's devAgentRecord
      // when absent, so the section always exists independent of model compliance. No-op when present
      // (the model authored it in place — the primary path) or on a story (develop-story tracks via the
      // Dev Agent Record, which its own agent writes — SC #6 keeps develop-story byte-identical). Runs on
      // the non-halted path only; best-effort — a write hiccup must never fail the loop. [task.81 §3 In(2)]
      // `workItemKind` is derived once, early, at the task.93 Dev Agent Record seed site above.
      // Only scaffold once development is COMPLETE (status ready-for-review/accepted) — NOT on an
      // intermediate in-progress iteration. Otherwise a premature deterministic "Implementation
      // completed" record could bias the next iteration (which re-reads the doc) toward an early
      // ready-for-review. `normalized` is the audited status from Step 6. [task.81 QA cycle 1 code review]
      const developComplete = normalized === 'ready-for-review' || normalized === 'accepted';
      if (!halted && developComplete && workItemKind === 'task') {
        try {
          const currentDoc = readFileSync(workItemFileAbs, 'utf8');
          const scaffold = scaffoldProgressTracking({
            doc: currentDoc,
            sectionLabel: 'Progress Tracking',
            filesModified,
            devAgentRecord: developOut?.devAgentRecord,
          });
          if (scaffold.scaffolded) {
            writeFileSync(workItemFileAbs, scaffold.doc, 'utf8');
            console.log(
              `[pipeline:stage-3] develop — scaffolded absent '## Progress Tracking' section (task.81 Phase 2)`,
            );
          }
        } catch (err) {
          console.warn(
            `[pipeline:stage-3] Progress Tracking scaffold skipped (non-blocking): ${err instanceof Error ? err.message : String(err)}`,
          );
        }
      }

      // ── Step 7 — implementation report bootstrap + stage-transition append (R3-25; Story 11.4) ──
      // The deterministic audit-trail tool subsumes the prior ad-hoc writeFileSync/appendFileSync.
      // ensureReportForStory is idempotent (existsSync-guarded): it no-ops on a resume, re-creates the
      // skeleton if the clone was re-materialised, and reuses the in-state report's {N} so the report is
      // appended-not-rewritten across re-entries (a fresh run picks the next free {N}).
      reportPath = ensureReportForStory({
        storyFileAbs: workItemFileAbs,
        epicId,
        storyId: workItemId,
        reportStem: state.reportBaseName,
        startedAt: new Date().toISOString(),
        existingReportPath: reportPath || undefined,
      });
      const reconDiscrepancy = filesRecon.discrepancy
        ? `filesModified discrepancy (iteration ${iterNum}): unrecorded claims [${filesRecon.unrecordedClaims.join(', ') || 'none'}], unreported writes [${filesRecon.unreportedWrites.join(', ') || 'none'}]`
        : null;
      appendStageTransition({
        reportPath,
        stage: 'develop',
        decisions: [
          `iteration ${iterNum}: status ${rawStatus || '(none)'}, progress ${auditCompleted}/${auditTotal}, commit ${auditLastCommitHash ?? 'none'}`,
          `filesModified (staged scope): ${filesModified.length} file(s)${filesModified.length ? ` — ${filesModified.join(', ')}` : ''}`,
        ],
        ...(blockerReason || reconDiscrepancy
          ? { issues: [blockerReason, reconDiscrepancy].filter((x): x is string => !!x) }
          : {}),
      });

      // ── Step 8 — persist the stall-detection snapshot to state ──
      const loopBodyOutput = {
        developIterCount: iterNum,
        developStatus: rawStatus,
        lastCompleted: auditCompleted,
        lastCommitHash: auditLastCommitHash,
        developHalted: halted,
        reportPath,
      };

      // ── Story 13.4 — consolidated three-strikes / stall / status-audit HALT (FR7): delegate to the
      // on-halt gate. The escalation report entry was already written at Step 7 (the blockerReason issue),
      // so the artifact exists on every path (AC2). When `on-halt` is inactive the helper returns
      // `kind:'halt'` and this site takes its existing D2 preserve path byte-for-byte. ──
      if (halted) {
        const escalation = blockerReason ?? `develop loop halt at iteration ${iterNum}`;
        const haltedOutput = { ...loopBodyOutput, developHalted: true };
        const r = await suspendOnHalt(
          { state: state as WorkItemPipelineState, setState, resumeData, suspend },
          {
            stage: 'develop-loop-body',
            site: 'develop-three-strikes',
            escalation,
            resumeLabel: 'Stuck run (develop) — continue / override / abort?',
          },
        );
        if (r.kind === 'suspend') return r.suspend as never;
        if (r.kind === 'teardown') return bail(haltedOutput);
        if (r.kind === 'proceed') {
          // EXIT the loop, advance past the halt, NO terminalReason:'halt' (NFR1 — AC4).
          // Spread r.state (markers cleared + approvalLog appended by the helper), not the stale `state`.
          await setState({
            ...r.state,
            developIterCount: iterNum,
            lastCompleted: auditCompleted,
            lastCommitHash: auditLastCommitHash,
            developStatus: rawStatus,
            developHalted: true,
            lastFilesModified: filesModified,
            reportPath,
            ...withStageEvent(r.state, 'develop-loop-body', {
              detail: `iter=${iterNum}`,
              tokensTotal: readRunTokenUsage(requestContext).totalTokens,
            }),
          });
          return haltedOutput;
        }
        // r.kind === 'halt' — gate inactive: existing D2 preserve path, unchanged (AC3).
        await setState({
          ...state,
          developIterCount: iterNum,
          lastCompleted: auditCompleted,
          lastCommitHash: auditLastCommitHash,
          developStatus: rawStatus,
          developHalted: true,
          lastFilesModified: filesModified,
          reportPath,
          terminalReason: 'halt',
          ...withStageEvent(state, 'develop-loop-body', {
            detail: `iter=${iterNum}`,
            tokensTotal: readRunTokenUsage(requestContext).totalTokens,
          }),
        });
        return haltedOutput;
      }

      // Not halted — unchanged persist; the loop continues or exits via shouldExitDevelopLoop.
      await setState({
        ...state,
        developIterCount: iterNum,
        lastCompleted: auditCompleted,
        lastCommitHash: auditLastCommitHash,
        developStatus: rawStatus,
        developHalted: false,
        lastFilesModified: filesModified,
        reportPath,
        ...withStageEvent(state, 'develop-loop-body', {
          detail: `iter=${iterNum}`,
          tokensTotal: readRunTokenUsage(requestContext).totalTokens,
        }),
      });

      return loopBodyOutput;
    },
  });
