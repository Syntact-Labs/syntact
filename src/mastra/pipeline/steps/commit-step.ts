import { readFileSync, writeFileSync } from 'node:fs';
import { basename, join as joinPath } from 'node:path';
import type { Agent } from '@mastra/core/agent';
import { createStep } from '@mastra/core/workflows';
import type { WorkspaceSandbox } from '@mastra/core/workspace';
import { z } from 'zod';
// Story 14.4 (Task 2) — the `commit` role agent is supplied by the factory via `descriptor.agents.commit`
// (no longer statically imported). The output schema stays imported (output contract; 14.5 templatises it).
import { commitOutputSchema } from '../../agents/develop-story/commit-agent';
import {
  appendExcludedUntracked,
  appendStageTransition,
  assertReportFinalised,
  ensureReportForStory,
  finaliseReport,
} from '../../tools/develop-story/implementation-report';
import { upsertTokenCostLedger } from '../../tools/develop-story/token-cost-ledger';
import {
  type DocHeadings,
  STORY_HEADINGS,
  upsertDevRecordTokenUsage,
} from '../../tools/develop-story/dev-record';
import {
  generateStructuredResilient,
  jsonStructuredOutput,
  withStepInfraBoundary,
} from '../agents/require-agent-object';
import { INFRA_ERROR_TERMINAL_REASON } from '../agents/run-outcome';
import {
  formatRunTokenCost,
  formatRunTokenUsage,
  readRunTokenUsage,
} from '../agents/usage-accounting';
import { perStageTokenDeltas, withStageEvent } from '../state/stage-events';
import { workItemPipelineStateSchema } from '../state/work-item-extension';
import {
  buildCommitMessage,
  buildCommitPrompt,
  commitAndPush,
  hasUncommittedChanges,
  hasUnpushedCommits,
  listChangedPaths,
  pushExisting,
  reportOutOfScopeUntracked,
  resolveHead,
  stageChanges,
  stageReport,
} from '../tools/commit';
import { resolveWorkItemDisplay } from '../tools/pr-title';
import { repoRoot } from '../tools/repo-root';
import { withToolCallRepair } from '../tools/tool-call-repair';
import type { GitCredential } from '../tracker/auth/git-auth';
import { closeIssueHook, resolveTrackerAdapter } from '../tracker/tracker-hooks';
import { formatGeneratedArtifacts } from '../workspace/format-artifacts';
import { runRepoCommand } from '../workspace/sandbox';
import { extractTitle } from './finalise-deterministic';

const commitStepOutputSchema = z.discriminatedUnion('ok', [
  z.object({ ok: z.literal(true), commitHash: z.string() }),
  z.object({ ok: z.literal(false), blockingIssues: z.array(z.string()) }),
]);

/**
 * Stage 8 — commit (Story 10.1, Task 12).
 *
 * Runs `commitAgent` (reasoning node) to compose the Conventional-Commit message, then performs the
 * deterministic side-effects (ADR 0001): the `commitPushTool` git logic (`buildCommitMessage` →
 * `stageChanges` → `commitAndPush`) with the composed message, and `closeIssueHook` to close the
 * tracker issue (non-blocking, FR16). Returns the commit hash.
 *
 * As in create-pr, the push invokes the tool's extracted helpers directly (the v1.38.0 `Tool.execute`
 * type requires a full `ToolExecutionContext` not available in workflow-step scope) — identical
 * deterministic operation, ADR-0001-compliant, clean types (IV3).
 * [Source: story.10.1 Task 12; ADR 0001; FR16; src/mastra/pipeline/tools/commit-push-tool.ts]
 *
 * Story 14.4 (Task 2) — re-expressed as a factory parameterized by the `commit` role agent so the
 * `createDevelopPipeline` factory wires it from `descriptor.agents.commit` (FR3). The assembled step is
 * byte-identical to the prior `commitStep` object (same id, same body) when called with the story agent.
 */
export const createCommitStep = (commitAgent: Agent) =>
  createStep({
    id: 'commit',
    description:
      'Stage 8: compose the commit message, push the commit, and close the tracker issue.',
    inputSchema: z.object({}).passthrough(),
    outputSchema: commitStepOutputSchema,
    stateSchema: workItemPipelineStateSchema,
    execute: async ({ state, setState, requestContext }) => {
      const storyBranch = state.storyBranch;
      if (!storyBranch) {
        return { ok: false as const, blockingIssues: ['commit: storyBranch unset — cannot push'] };
      }
      // task.46 — kind-aware id: a standalone task has no parent epic, so render `task.{id}` instead of
      // a meaningless `?.{id}` prefix (and don't miscall the task a "story" in the commit-message prompt).
      // The story branch is a no-op for this fix (`epicId` is always set ⇒ `{epicId}.{workItemId}`, "story").
      const workItemDisplay = resolveWorkItemDisplay({
        workItemKind: state.workItemKind,
        epicId: state.epicId,
        workItemId: state.workItemId ?? state.storyId,
      });
      console.log(`[pipeline:stage-8] commit — ${workItemDisplay.logId} on ${storyBranch}`);

      // Deterministic commit + push (ADR 0001) — commitPushTool git logic.
      const workingDir = repoRoot(requestContext); // FR21 seam
      const credential = requestContext.get('gitCredential') as GitCredential | undefined;

      // task.53 bug 3 — ground the commit-message prompt in the REAL change set + a terminal-commit hint
      // so the agent stops mislabelling the finalisation commit as `feat: implement … functionality`.
      // Read here (BEFORE staging) so the working-tree finalisation artifacts (DoD doc, QA gate, status
      // promotion) are in the set; read-only, best-effort (an empty list degrades to the prior bare ref).
      const changedPaths = await listChangedPaths({ workingDir });
      // task.111 (SC3) — degrade a structured-output flake (empty exhaustion OR a transport blackout past
      // the bounded transport-retry) at the commit-message seam to the graceful `infra-error` inconclusive
      // terminal + a valid halted output, instead of an uncaught throw → `terminalReason=null`. The
      // deterministic stage/commit/push + tracker-close below never run on a degrade. Any other error
      // rethrows UNCHANGED.
      const commitBoundary = await withStepInfraBoundary<
        | { degraded: false; commit: z.infer<typeof commitOutputSchema> }
        | { degraded: true; output: { ok: false; blockingIssues: string[] } }
      >(
        async () => ({
          degraded: false,
          commit: await generateStructuredResilient(
            () =>
              commitAgent.generate(
                buildCommitPrompt({ messageRef: workItemDisplay.messageRef, changedPaths }),
                withToolCallRepair({
                  requestContext,
                  structuredOutput: jsonStructuredOutput(commitOutputSchema),
                }),
              ),
            'commit/commitMessageAgent',
            { schema: commitOutputSchema, requestContext },
          ),
        }),
        async (err, kind) => {
          console.warn(
            `[pipeline:stage-8] commit: ${kind} structured-output exhaustion after retries — degrading ` +
              `to a graceful ${INFRA_ERROR_TERMINAL_REASON} terminal (inconclusive): ${
                (err as { message?: unknown })?.message ?? String(err)
              }`,
          );
          await setState({
            ...state,
            terminalReason: INFRA_ERROR_TERMINAL_REASON,
            ...withStageEvent(state, 'commit', {
              tokensTotal: readRunTokenUsage(requestContext).totalTokens,
            }),
            tokenUsage: readRunTokenUsage(requestContext),
          });
          return {
            degraded: true,
            output: {
              ok: false,
              blockingIssues: [
                `commit: commit-message agent returned no usable structured output after retries ` +
                  `(${kind} flake); run degraded to ${INFRA_ERROR_TERMINAL_REASON} (inconclusive). ` +
                  `Re-run when the provider is stable.`,
              ],
            },
          };
        },
      );
      if (commitBoundary.degraded) return commitBoundary.output;
      const commit = commitBoundary.commit;

      // ── Story 11.4 (Task 4) — finalise + assert the audit-trail report on the SUCCESS path ──
      // Flip the commit row, finalise the report deterministically (so it can be asserted + committed —
      // the lifecycle hook owns ONLY the failure/abort/halt path), then run the R3-23 completion gate
      // BEFORE any commit/emit. A placeholder Finished timestamp, a non-terminal Final Status, or any
      // ⏳ Pending Pipeline-Progress row blocks completion (IV2 — a run never completes unfinalised).
      // R3-28: there is NO per-iteration test-output scratch file under Mastra step-scoped durable
      // state (the legacy skill's side-file is replaced by state) — moot-but-asserted, not a deletion.
      let reportPath = state.reportPath;
      // `resolvedWorkItemFile` is the work-item-agnostic doc path (story OR task); the `?? resolvedStoryFile`
      // tail covers a pre-genericization snapshot (CR2). The `storyFileAbs` helper key stays story-named.
      const workItemFileAbs = state.resolvedWorkItemFile ?? state.resolvedStoryFile;
      if (!reportPath && workItemFileAbs) {
        reportPath = ensureReportForStory({
          storyFileAbs: workItemFileAbs,
          epicId: state.epicId ?? '',
          storyId: state.workItemId ?? state.storyId ?? '',
          reportStem: state.reportBaseName,
          startedAt: new Date().toISOString(),
        });
      }
      if (reportPath) {
        appendStageTransition({ reportPath, stage: 'commit' });
        finaliseReport({
          reportPath,
          finalStatus: 'Completed',
          finishedAt: new Date().toISOString(),
          tokenCost: formatRunTokenCost(readRunTokenUsage(requestContext)),
        });
        const blockingIssues = assertReportFinalised(readFileSync(reportPath, 'utf8'));
        if (blockingIssues.length) {
          await setState({
            ...state,
            ...withStageEvent(state, 'commit', {
              tokensTotal: readRunTokenUsage(requestContext).totalTokens,
            }),
            reportPath,
          });
          return { ok: false as const, blockingIssues };
        }
      }

      const message = buildCommitMessage({
        type: commit.type,
        scope: commit.scope,
        description: commit.description,
      });
      // Re-entry idempotency (Story 11.3, ADR 0001 §4): a stage re-entered after a crash must
      // CONVERGE, not surface commitAndPush's `No staged changes to commit` throw as a failure.
      //   uncommitted changes      → normal stage + commit + push (first pass)
      //   committed-but-unpushed   → push the existing HEAD (close the crash-between-commit-and-push window)
      //   committed-and-pushed     → no-op, return the existing HEAD hash
      let commitHash: string;
      if (await hasUncommittedChanges({ workingDir })) {
        // task.18 — opt-in allowlist: tracked mods + this work item's dir/files, never `git add -A`.
        // Empty scope falls back to the prior denylist (no regression). The finalised-report staging
        // (`stageReport`, FR11) below is unchanged and still re-adds the completed report after.
        const scope = [
          state.workItemDir ?? state.storyDir,
          ...(state.lastFilesModified ?? []),
        ].filter(Boolean) as string[];
        // task.60 — roll this run's (vendor-neutral) token cost into the cross-task ledger so it is
        // committed with this PR. Keyed by the report stem (`{id}.implementation.{N}`) so a resume
        // re-entry is idempotent; the running total is summed across the work item's runs. The ledger
        // lives outside workItemDir, so its path is pushed onto `scope` for the scoped staging below.
        // Best-effort: a ledger hiccup must never fail the commit (the upsert is internally no-throw).
        // task.113 — compute the run's token total + per-stage series ONCE; both the in-repo ledger
        // (below) and the Phase-6 dev-record injection reuse them.
        const runUsage = readRunTokenUsage(requestContext);
        const runPerStage = perStageTokenDeltas(state.stageEvents ?? []);
        const tokenLedgerRel = 'docs/development/token-cost-ledger.md';
        try {
          upsertTokenCostLedger({
            ledgerPath: joinPath(workingDir, tokenLedgerRel),
            runId: reportPath
              ? basename(reportPath).replace(/\.md$/, '')
              : (state.reportBaseName ?? workItemDisplay.logId),
            workItemId: state.reportBaseName ?? workItemDisplay.logId,
            title: workItemFileAbs
              ? extractTitle(readFileSync(workItemFileAbs, 'utf8'), workItemDisplay.messageRef)
              : workItemDisplay.messageRef,
            usage: runUsage,
            lastRun: new Date().toISOString().slice(0, 10),
            // task.113 — per-stage detail from task.73 stageEvents (null spine stages already dropped).
            perStage: runPerStage.map((d) => ({ stage: d.stage, tokens: d.tokenDelta })),
          });
          scope.push(tokenLedgerRel);
        } catch (err) {
          console.warn(
            `[pipeline:stage-8] token-cost ledger upsert failed — ${err instanceof Error ? err.message : String(err)}`,
          );
        }

        // task.113 (Phase 6) — inject a `### Token Usage` block into the work item's Dev/Implementation
        // Record. Deterministic (the agent cannot know the token count) and gated by an EXPLICIT signal
        // (PIPELINE_WRITE_DEV_RECORD_TOKENS=1) computed INDEPENDENTLY of the central-ledger flag — the two
        // axes invert: the file/dogfood harnesses record centrally yet their docs are baseline-compared
        // golden (must be excluded, so they never set this env), while a genuine production run of an
        // external target repo doesn't write syntact's central ledger yet its record SHOULD carry the block
        // (pipeline.ts sets the env). Unset ⇒ no write ⇒ baselines/golden docs untouched. Best-effort no-throw.
        if (process.env.PIPELINE_WRITE_DEV_RECORD_TOKENS === '1' && workItemFileAbs) {
          try {
            const docHeadings =
              (requestContext.get('docHeadings') as DocHeadings | undefined) ?? STORY_HEADINGS;
            const rawSections = requestContext.get('docWritableSections') as string[] | undefined;
            const res = upsertDevRecordTokenUsage(
              readFileSync(workItemFileAbs, 'utf8'),
              {
                totalLine: formatRunTokenUsage(runUsage),
                perStage: runPerStage,
              },
              {
                headings: docHeadings,
                allowedSections: rawSections ? new Set(rawSections) : undefined,
              },
            );
            if (res.written) writeFileSync(workItemFileAbs, res.content, 'utf8');
          } catch (err) {
            console.warn(
              `[pipeline:stage-8] dev-record token summary injection failed — ${err instanceof Error ? err.message : String(err)}`,
            );
          }
        }
        // task.51 (F1) — format the pipeline's generated artifacts with the consumer's formatter before
        // staging so a whole-tree format gate stays green; best-effort, no-op without sandbox/formatter.
        const sbx = requestContext.get('sandbox') as WorkspaceSandbox | undefined;
        await formatGeneratedArtifacts({
          workItemDirAbs: state.workItemDir ?? state.storyDir ?? '',
          workingDir,
          run: sbx ? (cmd, args) => runRepoCommand(sbx, cmd, args) : null,
        });
        await stageChanges({ workingDir, scope });
        // task.20 — capture the deliberately-excluded out-of-scope untracked files (was console.warn-only)
        // and record them durably. Written BEFORE `stageReport` below, so they land in the pushed report.
        // NO Git Ledger row for the commit stage: its hash is born at :143, AFTER the report is finalised
        // (:105), gate-checked (:110), and committed — so a row here would never reach the pushed report
        // (review Q3). The final hash is surfaced via this step's `{ ok, commitHash }` output instead.
        if (scope.length > 0) {
          const excluded = await reportOutOfScopeUntracked({ workingDir, scope });
          if (reportPath) appendExcludedUntracked({ reportPath, stage: 'commit', paths: excluded });
        }
        // FR11 — explicitly stage the FINALISED report so it lands in the PR (create-pr left it out, FR8).
        if (reportPath) await stageReport({ workingDir, reportPath });
        const pushed = await commitAndPush({
          workingDir,
          message,
          branch: storyBranch,
          credential,
        });
        commitHash = pushed.commitHash;
      } else if (await hasUnpushedCommits({ workingDir, branch: storyBranch })) {
        const pushed = await pushExisting({ workingDir, branch: storyBranch, credential });
        commitHash = pushed.commitHash;
      } else {
        commitHash = await resolveHead({ workingDir }); // committed-and-pushed → no-op
      }

      // Non-blocking issue close (FR16) — no-ops via noTrackerAdapter when no tracker is wired.
      const adapter = resolveTrackerAdapter(requestContext);
      // issueRef = the REAL linked tracker issue (trackerIssueRef) or '' when none is linked. No
      // workItemId / storyId / branch fallback — those fabricate a bogus issue number (see
      // create-branch-step). Empty ⇒ adapter skips (debug log), non-blocking (FR16).
      await closeIssueHook(adapter, undefined, {
        issueRef: state.trackerIssueRef ?? '',
      });

      // task.46 — copy the per-run token total (folded into requestContext by every agent call this run)
      // into the final state so the single-process runner can read + print it off `RunResult.state`.
      await setState({
        ...state,
        terminalReason: 'completed',
        ...withStageEvent(state, 'commit', {
          tokensTotal: readRunTokenUsage(requestContext).totalTokens,
        }),
        reportPath,
        tokenUsage: readRunTokenUsage(requestContext),
      });
      return { ok: true as const, commitHash };
    },
  });
