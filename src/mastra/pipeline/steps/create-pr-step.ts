import path from 'node:path';
import { createStep } from '@mastra/core/workflows';
import type { WorkspaceSandbox } from '@mastra/core/workspace';
import { z } from 'zod';
import {
  prBodyOutputSchema,
  prBodySummariserAgent,
} from '../../agents/shared/pr-body-summariser-agent';
import {
  appendExcludedUntracked,
  appendGitLedgerRow,
  appendStageTransition,
  ensureReportForStory,
} from '../../tools/develop-story/implementation-report';
import {
  generateStructuredResilient,
  jsonStructuredOutput,
  withStepInfraBoundary,
} from '../agents/require-agent-object';
import { INFRA_ERROR_TERMINAL_REASON } from '../agents/run-outcome';
import { withStageEvent } from '../state/stage-events';
import { workItemPipelineStateSchema } from '../state/work-item-extension';
import {
  buildCommitMessage,
  commitAndPush,
  hasCommitsAheadOf,
  hasUncommittedChanges,
  hasUnpushedCommits,
  pushBranch,
  pushExisting,
  reportOutOfScopeUntracked,
  resolveHead,
  stageChanges,
} from '../tools/commit';
import { buildPrTitle } from '../tools/pr-title';
import { repoRoot } from '../tools/repo-root';
import { withToolCallRepair } from '../tools/tool-call-repair';
import type { GitCredential } from '../tracker/auth/git-auth';
import { openPRHook, resolveTrackerAdapter } from '../tracker/tracker-hooks';
import { wirePrOpened } from '../tracker/tracker-stage-wiring';
import { formatGeneratedArtifacts } from '../workspace/format-artifacts';
import { runRepoCommand } from '../workspace/sandbox';

const createPrOutputSchema = z.discriminatedUnion('ok', [
  // task.20 — `commitHash` surfaces the Stage-4 push hash in the Mastra run record (additive;
  // downstream `.then` steps use a passthrough input schema, so the extra field is non-breaking).
  z.object({ ok: z.literal(true), prUrl: z.string(), commitHash: z.string() }),
  z.object({ ok: z.literal(false), blockingIssues: z.array(z.string()) }),
]);

/**
 * Stage 4 — create-pr (Story 10.1, Task 8).
 *
 * Executes, in order: (1) `prBodySummariserAgent` builds the PR body (reasoning node), (2) the
 * deterministic `commitPushTool` git logic pushes the final commit (ADR 0001), (3) `openPRHook`
 * opens the PR head=storyBranch → base=epicBranch (non-blocking, FR16). The body is generated
 * BEFORE the push so it is ready when the PR opens. Writes `currentStage` and returns the PR URL.
 *
 * The push invokes the tool's extracted helpers (`buildCommitMessage` → `stageChanges` →
 * `commitAndPush`) directly — exactly what `commitPushTool.execute()` wraps — because the v1.38.0
 * `Tool.execute` type requires a full `ToolExecutionContext` (with `observe`) that workflow-step
 * scope cannot synthesise. Same deterministic operation, ADR-0001-compliant, clean types (IV3); the
 * per-run credential is read from `requestContext` and the implementation report is excluded from
 * staging by `stageChanges`' default pathspec, mirroring the tool exactly.
 * [Source: story.10.1 Task 8; ADR 0001; FR16; src/mastra/pipeline/tools/commit-push-tool.ts]
 */
export const createPrStep = createStep({
  id: 'create-pr',
  description:
    'Stage 4: summarise PR body, push the final commit, and open the PR (epic-branch target).',
  inputSchema: z.object({}).passthrough(),
  outputSchema: createPrOutputSchema,
  stateSchema: workItemPipelineStateSchema,
  execute: async ({ state, setState, requestContext }) => {
    // Generic, work-item-agnostic head/base resolution (E2): head = `workItemBranch ?? storyBranch`;
    // base = `epicBranch ?? baseBranch`. Story path is byte-equivalent (epicBranch set ⇒ base=epicBranch,
    // and workItemBranch === storyBranch after create-branch). A task has no epicBranch ⇒ base=develop.
    // [Story 15.2]
    const headBranch = state.workItemBranch ?? state.storyBranch;
    const baseBranch = state.epicBranch ?? state.baseBranch ?? 'develop';
    if (!headBranch) {
      return {
        ok: false as const,
        blockingIssues: [`create-pr: missing head branch (workItemBranch/storyBranch unset)`],
      };
    }

    // `resolvedWorkItemFile` is the work-item-agnostic doc path (story OR task); the `?? resolvedStoryFile`
    // tail covers a pre-genericization snapshot (CR2). `workItemId` likewise falls back to `storyId`.
    const workingDir = repoRoot(requestContext); // FR21 seam — hoisted so the early-exit guard below can use it
    const workItemFileAbs = state.resolvedWorkItemFile ?? state.resolvedStoryFile;
    const workItemId = state.workItemId ?? state.storyId ?? '?';
    // Work-item kind drives the PR label + number shape (story `Story {e}.{s}: …` vs task `Task {id}: …`)
    // and the body-prompt framing below. Pure logic lives in `pr-title.ts` so it carries a co-located spec
    // the step itself cannot (the step imports `@mastra/core/workflows`, which the strip-types runner
    // can't load). The resolved `kind`/`number` are reused for the body prompt + file-relative fallback.
    const {
      kind: workItemKind,
      number: titleNumber,
      title,
    } = buildPrTitle({
      workItemKind: state.workItemKind,
      epicId: state.epicId,
      workItemId,
      headBranch,
    });
    const workItemFileRelative = workItemFileAbs
      ? path.relative(workingDir, workItemFileAbs)
      : `${workItemKind}.${titleNumber}`;

    console.log(`[pipeline:stage-4] create-pr — ${headBranch} → ${baseBranch}`);
    // Early-exit only when there is genuinely nothing to ship — NEITHER a commit ahead of
    // origin/{baseBranch} NOR uncommitted working-tree changes. The develop agent never commits (ADR
    // 0001 — commit/push are deterministic and `create-pr` is the first committer below), so its output
    // arrives here as UNCOMMITTED edits; a commits-only check would always fire on a fresh branch and
    // silently drop that work. Avoids the expensive PR-body agent call and silences the GitHub 422
    // "No commits between …" non-blocking warning when the loop really did halt before writing anything.
    const nothingToShip =
      !(await hasCommitsAheadOf({ workingDir, base: `origin/${baseBranch}` })) &&
      !(await hasUncommittedChanges({ workingDir }));
    if (nothingToShip) {
      await setState({ ...state, ...withStageEvent(state, 'create-pr'), prUrl: '' });
      return { ok: true as const, prUrl: '', commitHash: await resolveHead({ workingDir }) };
    }

    // 1. PR body (reasoning node). task.111 (SC3) — degrade a structured-output flake (empty exhaustion
    // OR a transport blackout past the bounded transport-retry) at this seam to the graceful `infra-error`
    // inconclusive terminal + a valid halted output, instead of an uncaught throw → `terminalReason=null`.
    // The push/PR-open side-effects below never run on a degrade. Any other error rethrows UNCHANGED.
    const bodyBoundary = await withStepInfraBoundary<
      | { degraded: false; body: string }
      | { degraded: true; output: { ok: false; blockingIssues: string[] } }
    >(
      async () => ({
        degraded: false,
        body: (
          await generateStructuredResilient(
            () =>
              prBodySummariserAgent.generate(
                `Summarise a pull-request body for the implemented ${workItemKind} at: ${workItemFileRelative}`,
                withToolCallRepair({
                  requestContext,
                  structuredOutput: jsonStructuredOutput(prBodyOutputSchema),
                }),
              ),
            'create-pr/prBodySummariserAgent',
            { schema: prBodyOutputSchema, requestContext },
          )
        ).prBody,
      }),
      async (err, kind) => {
        console.warn(
          `[pipeline:stage-4] create-pr: ${kind} structured-output exhaustion after retries — degrading ` +
            `to a graceful ${INFRA_ERROR_TERMINAL_REASON} terminal (inconclusive): ${
              (err as { message?: unknown })?.message ?? String(err)
            }`,
        );
        await setState({
          ...state,
          terminalReason: INFRA_ERROR_TERMINAL_REASON,
          ...withStageEvent(state, 'create-pr'),
        });
        return {
          degraded: true,
          output: {
            ok: false,
            blockingIssues: [
              `create-pr: PR-body agent returned no usable structured output after retries (${kind} ` +
                `flake); run degraded to ${INFRA_ERROR_TERMINAL_REASON} (inconclusive). Re-run when the ` +
                `provider is stable.`,
            ],
          },
        };
      },
    );
    if (bodyBoundary.degraded) return bodyBoundary.output;
    const body = bodyBoundary.body;

    // 2. Push the final commit (deterministic side-effect, ADR 0001) — branchTool/commitPushTool logic.
    const credential = requestContext.get('gitCredential') as GitCredential | undefined;
    const message = buildCommitMessage({ type: 'feat', description: `implement ${title}` });
    // task.18 — opt-in allowlist staging: tracked mods (`git add -u`) + this work item's dir/files,
    // never `git add -A`, so untracked loop artifacts elsewhere in the per-run full-repo clone can't be
    // swept into the PR. Empty scope (state not yet populated) → falls back to the prior denylist (no
    // regression). No stageReport here — the in-progress report stays out of the PR-open commit (FR8).
    // task.20 — resolve the report path BEFORE the push so the Git Ledger row + excluded-file record
    // are written against it. FR8 is preserved: `stageChanges` below uses the DEFAULT pathspec (excludes
    // *.implementation.*.md) and there is no `stageReport` here, so these report writes stay OUT of the
    // PR-open commit — the create-pr ledger row is committed later by the commit stage's `stageReport`.
    const reportPath = workItemFileAbs
      ? ensureReportForStory({
          storyFileAbs: workItemFileAbs,
          epicId: state.epicId ?? '',
          storyId: state.workItemId ?? state.storyId ?? '',
          reportStem: state.reportBaseName,
          startedAt: new Date().toISOString(),
          existingReportPath: state.reportPath,
        })
      : state.reportPath;

    // Re-entry idempotency (ADR 0001 §4): mirrors commit-step's 3-case guard so a crash-and-resume
    // converges rather than surfacing commitAndPush's `No staged changes to commit` as a failure.
    //   uncommitted changes      → normal stage + commit + push
    //   committed-but-unpushed   → push the existing HEAD (close crash-between-commit-and-push window)
    //   committed-and-pushed     → no-op, return the existing HEAD hash
    let commitHash: string;
    let pushed: boolean;
    const scope = [state.workItemDir ?? state.storyDir, ...(state.lastFilesModified ?? [])].filter(
      Boolean,
    ) as string[];
    if (await hasUncommittedChanges({ workingDir })) {
      // task.51 (F1) — format the pipeline's own generated artifacts with the consumer's formatter so a
      // whole-tree format gate stays green; best-effort, no-op without a sandbox/formatter (NFR9 seam).
      const sbx = requestContext.get('sandbox') as WorkspaceSandbox | undefined;
      await formatGeneratedArtifacts({
        workItemDirAbs: state.workItemDir ?? state.storyDir ?? '',
        workingDir,
        run: sbx ? (cmd, args) => runRepoCommand(sbx, cmd, args) : null,
      });
      await stageChanges({ workingDir, scope });
      if (scope.length > 0) {
        const excluded = await reportOutOfScopeUntracked({ workingDir, scope });
        if (reportPath)
          appendExcludedUntracked({ reportPath, stage: 'create-pr', paths: excluded });
      }
      const result = await commitAndPush({ workingDir, message, branch: headBranch, credential });
      commitHash = result.commitHash;
      pushed = result.pushed;
      if (reportPath) appendGitLedgerRow({ reportPath, stage: 'create-pr', commitHash, pushed });
    } else if (await hasUnpushedCommits({ workingDir, branch: headBranch })) {
      const result = await pushExisting({ workingDir, branch: headBranch, credential });
      commitHash = result.commitHash;
      pushed = result.pushed;
    } else {
      commitHash = await resolveHead({ workingDir });
      pushed = true;
    }

    // task.90 (Phase 1) — publish the parent epic branch so the story PR's base exists on origin BEFORE
    // openPR. `ensureBranches` creates the epic branch LOCALLY only (`git branch <epic> <base>`), so on a
    // clean remote `base=<epicBranch>` 422s (base:invalid) and the PR silently never opens. Story path
    // only: `state.epicBranch` set ⇒ base is the epic branch. Task path base = develop (already on the
    // remote) ⇒ `epicBranch` unset ⇒ skip. A ref publish only (no new commit); the head push above
    // already shipped the story commit. `pushBranch` pushes the epic ref BY NAME (never HEAD).
    if (state.epicBranch && state.epicBranch !== state.baseBranch) {
      await pushBranch({ workingDir, branch: state.epicBranch, credential });
    }

    // 3. Open the PR (non-blocking, FR16) — head=work-item branch, base=epic branch (story) or develop (task).
    const adapter = resolveTrackerAdapter(requestContext);
    const prRef = await openPRHook(adapter, undefined, {
      head: headBranch,
      base: baseBranch,
      title,
      body,
    });

    // task.90 (Phase 2) — a work item reaching create-pr with an epic-branch base always EXPECTS a PR;
    // an empty `prRef.url` there is a real failure (e.g. the base missing on origin), not a benign
    // tracker skip. Surface it loudly + record it so `accepted=true` cannot SILENTLY coexist with "no
    // PR". Decision (review 2026-07-09, Q3): loud + recorded, `accepted` STAYS true — we do NOT flip
    // acceptance; the external structural gate (`prUrl` expected) remains the hard backstop. `openPRHook`
    // stays non-blocking (FR16) — this only adds INTERNAL visibility on top of that existing external
    // check. (`epicBranch` alone suffices: `commitHash` is always set here, so an `&& commitHash` guard
    // would be redundant.)
    if (state.epicBranch && !prRef.url) {
      console.warn(
        `[pipeline:stage-4] create-pr — expected a PR but none opened (head=${headBranch}, ` +
          `base=${baseBranch}); verify the base branch exists on origin`,
      );
      if (reportPath)
        appendStageTransition({
          reportPath,
          stage: 'create-pr',
          issues: [
            `PR did not open — expected a PR (epic-branch base \`${baseBranch}\`) but openPR returned an empty URL; verify the base branch exists on origin.`,
          ],
        });
    }

    // Task 15 (Phase 1) — drive the tracker to In Review and post the PR-opened comment. issueRef =
    // the REAL linked tracker issue (trackerIssueRef) or '' when none is linked. No workItemId /
    // storyId / branch fallback — those fabricate a bogus issue number (see create-branch-step).
    // Non-blocking (FR16): the transition silently skips when no candidate matches and the comment
    // only posts when the PR actually opened (prRef.url non-empty). [Source: task.15 Phase 1; tracker-stage-wiring.ts]
    const issueRef = state.trackerIssueRef ?? '';
    await wirePrOpened(adapter, undefined, { issueRef, pr: prRef });

    // Story 11.4 — append the create-pr stage transition (`reportPath` resolved above, before the push).
    if (reportPath) appendStageTransition({ reportPath, stage: 'create-pr' });

    // Persist the PR URL to state (Story 10.4 Task 1) so the bounded QA loop (a state-driven step) can
    // read it for the R3-8 PR-diverged check. The discriminated-union return below stays for the chain;
    // the state write is the new addition.
    await setState({
      ...state,
      ...withStageEvent(state, 'create-pr'),
      prUrl: prRef.url,
      reportPath,
    });
    return { ok: true as const, prUrl: prRef.url, commitHash };
  },
});
