import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import type { Agent } from '@mastra/core/agent';
import { createStep } from '@mastra/core/workflows';
import type { WorkspaceSandbox } from '@mastra/core/workspace';
import { z } from 'zod';
// Story 14.4 (Task 2) — the `finalise` role agent is supplied by the factory via descriptor.agents.finalise.
import { finaliseOutputSchema } from '../../agents/develop-story/finalise-agent';
// task.43 — deterministic acceptance + DoD helpers (call directly in the STEP, ADR 0001).
import {
  acceptByGate,
  buildDodBody,
  checkNfrValidation,
  evaluateAcceptance,
  type QaGate,
} from '../../agents/shared/finalise-output';
import {
  appendApprovalDecisions,
  appendStageTransition,
  ensureReportForStory,
} from '../../tools/develop-story/implementation-report';
import { applyStoryEdits } from '../../tools/develop-story/story-edit';
import {
  generateStructuredResilient,
  jsonStructuredOutput,
  withStepInfraBoundary,
} from '../agents/require-agent-object';
import { INFRA_ERROR_TERMINAL_REASON } from '../agents/run-outcome';
import { readRunTokenUsage } from '../agents/usage-accounting';
import { type ApprovalOutcome, approvalResumeSchema } from '../gates/approval-decision';
import { suspendForApproval } from '../gates/approval-gate-step';
import { gatesForStage } from '../gates/approval-gates';
import {
  renderApprovalDecisionRows,
  renderApprovalRequestComment,
} from '../gates/approval-transport';
import { buildPreFinalisePayload } from '../gates/payloads/pre-finalise-payload';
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
  TRACKER_MARKERS,
} from '../tracker/tracker-hooks';
import { wireFinalised } from '../tracker/tracker-stage-wiring';
import { formatGeneratedArtifacts } from '../workspace/format-artifacts';
import { runRepoCommand } from '../workspace/sandbox';
import { computeAcDimension } from './finalise-ac';
import {
  buildWorkItemStem,
  deriveDodSlug,
  extractPrNumber,
  extractTitle,
  isStatusAccepted,
  loadFinaliseGate,
  resolveDodArtifact,
} from './finalise-deterministic';

// task.43 — the accepted status vocabulary. Identical for both work-item kinds (story + task descriptors
// both set `statusLifecycle.accepted = 'accepted'`); the body `## Status` line is the Title-Case form.
const ACCEPTED_FRONTMATTER = 'accepted';
const ACCEPTED_BODY = 'Accepted';

const finaliseStepOutputSchema = z.discriminatedUnion('ok', [
  z.object({ ok: z.literal(true), finalise: z.any() }),
  z.object({ ok: z.literal(false), blockingIssues: z.array(z.string()) }),
]);

/**
 * Stage 7 — finalise (Story 10.1, Task 11; Story 13.3 pre-finalise gate).
 *
 * Runs `finaliseAgent` (DoD verification) over the resolved story file and reads `result.object`.
 * On the blocker signal (`out.blocker.halted`) writes `terminalReason: 'halt'` and returns a
 * blocking outcome; otherwise passes the finalise object forward. [Source: story.10.1 Task 11]
 *
 * Story 13.3 — when `pre-finalise` is active in `state.approvalGates`, a thin pre-flight branch at the
 * TOP of `execute` delegates to the Story-13.2 `suspendForApproval` primitive BEFORE the `finaliseAgent`
 * accept-write: it suspends with a DoD-summary + PR-URL payload (gate context only — NFR8). An approve
 * resume falls through to the unchanged finalise body; a deny `bail()`s the run so the spine's
 * UNCONDITIONAL `.then(commitStep)` (Stage 8 tracker-close) never fires — the story is left un-accepted
 * and the tracker untouched (AC3/IV2). With the gate unset the branch is skipped and the step is
 * byte-behaviour-identical to HEAD (FR19/IV3). [Source: epic.13 §Story 13.3; approval-gate-step.ts:50-85]
 *
 * Story 14.4 (Task 2) — re-expressed as a factory parameterized by the `finalise` role agent so the
 * `createDevelopPipeline` factory wires it from `descriptor.agents.finalise` (FR3). Byte-identical to the
 * prior `finaliseStep` object when called with the story agent.
 */
export const createFinaliseStep = (finaliseAgent: Agent) =>
  createStep({
    id: 'finalise',
    description:
      'Stage 7: run the finalise agent to verify Definition of Done; HALT on a blocker. ' +
      'A pre-finalise gate may suspend before the accept-write when active (Story 13.3).',
    inputSchema: z.object({}).passthrough(),
    outputSchema: finaliseStepOutputSchema,
    stateSchema: workItemPipelineStateSchema,
    // Inert when the gate is unset (the step never suspends); pins engine-level resume validation when it does.
    suspendSchema: z.object({}).passthrough(),
    resumeSchema: approvalResumeSchema,
    execute: async ({ state, setState, requestContext, suspend, resumeData, bail, runId }) => {
      // ── pre-finalise gate (Story 13.3) — BEFORE accept / DoD-comment / tracker-close ──
      if (gatesForStage('finalise', state.approvalGates).includes('pre-finalise')) {
        // Story 13.5 — optional transport + audit closures retrofitted onto the 13.3 gate. onSuspend posts
        // a non-blocking, marker-keyed approval-request comment (PR when a PR ref exists, else the issue);
        // onResolve appends the decision row to the implementation report's `## Approvals` section. Both
        // are best-effort: a tracker throw is swallowed by the `nonBlocking` hook (FR16), and a missing
        // report section is a safe no-op (NFR7). The gate-context-only payload carries no token (NFR8).
        const narrowed = state as WorkItemPipelineState;
        const adapter = resolveTrackerAdapter(requestContext);
        const preFinaliseResumeLabel =
          'Approve finalise — accept story, comment DoD, close tracker?';
        const r = await suspendForApproval(
          // Engine state is z.input-flavored (defaults optional); narrow at the boundary (start()/resume()
          // have already applied the schema defaults at runtime).
          { state: narrowed, setState, resumeData, suspend },
          {
            gate: 'pre-finalise',
            buildPayload: () => buildPreFinalisePayload(narrowed),
            resumeLabel: preFinaliseResumeLabel,
            onSuspend: async (pending) => {
              const body = renderApprovalRequestComment(pending, {
                resumeLabel: preFinaliseResumeLabel,
              });
              const marker = TRACKER_MARKERS.approvalRequested;
              if (narrowed.prUrl) {
                await postPRCommentHook(adapter, undefined, {
                  pr: { url: narrowed.prUrl },
                  marker,
                  body,
                });
              } else {
                await postIssueCommentHook(adapter, undefined, {
                  // The REAL linked tracker issue (trackerIssueRef) or '' when none is linked. No
                  // workItemId / storyId / branch fallback — those fabricate a bogus issue number
                  // (see create-branch-step).
                  issueRef: narrowed.trackerIssueRef ?? '',
                  marker,
                  body,
                });
              }
            },
            onResolve: async (outcome) => {
              if (narrowed.reportPath) {
                appendApprovalDecisions({
                  reportPath: narrowed.reportPath,
                  rows: renderApprovalDecisionRows([outcome.logEntry]),
                });
              }
            },
          },
        );
        if (resumeData === undefined) return r as never; // first pass — propagate the suspend sentinel
        const outcome = r as ApprovalOutcome;
        if (outcome.kind === 'teardown') {
          // deny/abort → primitive already set terminalReason + appended approvalLog[deny] (AC3/IV2).
          // MUST be bail(), not a plain return: the spine `.then(finaliseStep).then(commitStep)` is
          // unconditional and commitStep ignores inputData, so only bail() early-finishes the run and
          // prevents Stage 8's closeIssueHook (tracker-close) from firing on a deny.
          return bail({
            ok: false as const,
            blockingIssues: ['pre-finalise: denied — story left un-accepted; tracker untouched'],
          });
        }
        // proceed (approve) → fall through to the EXISTING finalise body, unchanged.
      }

      // `resolvedWorkItemFile` is the work-item-agnostic doc path (story OR task); the `?? resolvedStoryFile`
      // tail covers a pre-genericization snapshot (CR2).
      const workItemFileAbs = state.resolvedWorkItemFile ?? state.resolvedStoryFile;
      if (!workItemFileAbs) {
        return {
          ok: false as const,
          blockingIssues: ['finalise: resolvedWorkItemFile unset (Phase 0 did not resolve)'],
        };
      }
      const workItemFileCloneRelative = path.relative(repoRoot(requestContext), workItemFileAbs);
      console.log(
        `[pipeline:stage-7] finalise — verifying definition of done for ${workItemFileCloneRelative}`,
      );

      // task.111 (SC3) — degrade a structured-output flake (empty exhaustion OR a transport blackout past
      // the bounded transport-retry) at the finalise judge seam to the graceful `infra-error` inconclusive
      // terminal + a valid halted output, instead of letting it propagate uncaught → `status=failed,
      // terminalReason=null`. Shared `withStepInfraBoundary` helper; any OTHER error (a schema-invalid
      // exhaustion, a substantive failure, a bug) rethrows UNCHANGED. The discriminated result keeps the
      // large deterministic-acceptance body below on the success path untouched.
      const boundary = await withStepInfraBoundary<
        | { degraded: false; out: z.infer<typeof finaliseOutputSchema> }
        | { degraded: true; output: { ok: false; blockingIssues: string[] } }
      >(
        async () => ({
          degraded: false,
          out: await generateStructuredResilient(
            () =>
              finaliseAgent.generate(
                // task.55 — work-item-noun prompt (was hardcoded "story"); the DoD/gate helpers already key off
                // state.workItemKind, this aligns the agent-facing prompt on a task run.
                `Verify Definition of Done for the ${state.workItemKind ?? 'story'} at: ${workItemFileCloneRelative}`,
                withToolCallRepair({
                  requestContext,
                  // Tool-using agent — budget for the tool loop AND the final structured emission. [dogfood debug]
                  maxSteps: 50,
                  structuredOutput: jsonStructuredOutput(finaliseOutputSchema),
                  // task.79 — correlate sampled observer-scorer rows to this pipeline run via
                  // `memory.resource` (the modern agent path ignores a top-level `resourceId:`). `thread` is
                  // required by the type; passing runId there is harmless (no Memory store → warn + skip). See
                  // the review-step call site for the full rationale.
                  memory: { resource: runId, thread: runId },
                }),
              ),
            'finalise/finaliseAgent',
            { schema: finaliseOutputSchema, requestContext },
          ),
        }),
        async (err, kind) => {
          console.warn(
            `[pipeline:stage-7] finalise: ${kind} structured-output exhaustion after retries — degrading ` +
              `to a graceful ${INFRA_ERROR_TERMINAL_REASON} terminal (inconclusive, not a substantive ` +
              `non-acceptance): ${(err as { message?: unknown })?.message ?? String(err)}`,
          );
          await setState({
            ...state,
            terminalReason: INFRA_ERROR_TERMINAL_REASON,
            ...withStageEvent(state, 'finalise', {
              tokensTotal: readRunTokenUsage(requestContext).totalTokens,
            }),
            tokenUsage: readRunTokenUsage(requestContext),
          });
          return {
            degraded: true,
            output: {
              ok: false,
              blockingIssues: [
                `finalise: DoD-verification agent returned no usable structured output after retries ` +
                  `(${kind} flake); run degraded to ${INFRA_ERROR_TERMINAL_REASON} (inconclusive). ` +
                  `Re-run when the provider is stable.`,
              ],
            },
          };
        },
      );
      if (boundary.degraded) return boundary.output;
      const out = boundary.out;

      // task.57 — compute the AC dimension DETERMINISTICALLY from the work-item doc (read in code),
      // replacing the agent's value. The agent derived `ac` via `readFileTool`, but a provider
      // JSON-escaping defect (DeepSeek/OpenModel) dropped those tool calls, degrading `ac` to
      // NEEDS_MANUAL_REVIEW ("readFileTool unavailable") and surfacing a spurious ❌ on the DoD. Reading
      // the doc here removes that dependency entirely. The doc read is reused below for the title/PR
      // parse. ADVISORY only — acceptance stays gate-authoritative (`acceptByGate`, task.52); this only
      // changes the AC *row* in the DoD artifact + the advisory log, never the accept/reject verdict.
      const workItemDoc = readFileSync(workItemFileAbs, 'utf8');
      out.dimensions.ac = computeAcDimension(workItemDoc, state.workItemKind);

      // task.52 (Finding E) — the agent's `out.blocker.halted` is ADVISORY only; the deterministic
      // `evaluateAcceptance` below owns the verdict (task.43). It is deliberately NOT short-circuited
      // here: the previous early `return { ok:false }` (a) ran BEFORE the stage-transition flip (leaving
      // the finalise Pipeline-Progress row `⏳ Pending` → finalised to `n/a`), (b) pre-empted a
      // deterministically-acceptable run, and (c) was a plain return, not a `bail()` — so the spine's
      // unconditional `.then(commitStep)` still ran and laundered the halt into a `success` with the doc
      // left un-accepted (the 2026-06-28 dogfood symptom). The halt now feeds the acceptance branch below.

      // Story 11.4 — append the finalise stage transition (flips the `finalise` Pipeline-Progress row).
      const reportPath = ensureReportForStory({
        storyFileAbs: workItemFileAbs,
        epicId: state.epicId ?? '',
        storyId: state.workItemId ?? state.storyId ?? '',
        reportStem: state.reportBaseName,
        startedAt: new Date().toISOString(),
        existingReportPath: state.reportPath,
      });
      appendStageTransition({ reportPath, stage: 'finalise' });

      // task.81 (Phase 3) — the finalise-time report append above lands AFTER the qa-loop's last
      // `formatGeneratedArtifacts` pass, so the freshly-appended stage-transition rows are UNFORMATTED
      // markdown. A whole-tree `format:check` (the QA `nfr` Reliability gate on a re-run, or CI) then
      // fails on the pipeline's OWN committed implementation report — a real formatting gap qa-fix cannot
      // action (it excludes the impl report from its diff). Re-run the EXISTING task.51 artifact formatter
      // over the work-item dir here — immediately after the append, before any downstream format:check —
      // so the report is formatted-on-write. Reuses the seam; adds no new formatter. Best-effort / no-op
      // without a sandbox or detected formatter (mirrors commit-step.ts + create-pr-step.ts). [task.81 §3 In(3)]
      const finaliseSandbox = requestContext.get('sandbox') as WorkspaceSandbox | undefined;
      await formatGeneratedArtifacts({
        workItemDirAbs: path.dirname(workItemFileAbs),
        workingDir: repoRoot(requestContext),
        run: finaliseSandbox ? (cmd, args) => runRepoCommand(finaliseSandbox, cmd, args) : null,
      });

      // ── task.43 + task.52 — GATE-AUTHORITATIVE deterministic acceptance (ADR 0001) ───────────────
      // The STEP — not the agent — owns acceptance, status promotion, and the DoD-artifact write. task.43
      // made the WRITE side deterministic but still gated acceptance on the finalise agent's five DoD
      // DIMENSIONS; task.52 (Finding E) removes that last dependency. The agent's dimensions proved
      // unreliable on a genuinely-passing run (2026-06-28 dogfood): its workspace read tool-calls don't
      // fire, so it reports "no gate/QA artifacts exist" and fails `ac` on the not-yet-promoted
      // "In Progress" status — which finalise itself flips — a CIRCULAR veto. Acceptance is now decided
      // SOLELY by the deterministic QA gate (`acceptByGate`): the product of the Static/TestRunner/Lint
      // gates + the QA judge, which already gated rigorously before the spine reached finalise. The agent's
      // dimensions + `blocker.halted` are ADVISORY — logged, and still detailed in the DoD artifact body —
      // but never block.
      // The work-item dir is simply the directory holding the (already-absolute) work-item file —
      // deriving it from `workItemFileAbs` avoids re-rooting an already-absolute `state.workItemDir`.
      const workItemDirAbs = path.dirname(workItemFileAbs);
      const loadedGate = loadFinaliseGate(workItemDirAbs);
      const gate: QaGate | null =
        loadedGate ??
        (state.lastQaGate && state.lastQaGate !== 'NONE'
          ? { gate: state.lastQaGate as QaGate['gate'] }
          : null);

      // task.94 SC1 — announce WHY the NFR dimension may degrade to NEEDS_MANUAL_REVIEW so the 2026-07-09
      // task-path divergence (task nfr:NEEDS_MANUAL_REVIEW while the story path reported PASS in the SAME
      // cycle) is diagnosable from committed logs without a re-run. Observability only — the value of
      // `gate`/`out.dimensions.nfr` is unchanged. Three distinguishable states:
      if (!loadedGate) {
        // Verdict-only fallback taken — `loadFinaliseGate` has already warned which of file-absent /
        // readFile-race fired (SC1 branches 1/2). This was the actual 2026-07-09 task-path condition.
        console.warn(
          `[pipeline:stage-7] NFR unassessed — gate file not loaded from ${workItemDirAbs}; using ` +
            `verdict-only lastQaGate=${state.lastQaGate ?? 'NONE'} (no nfr_validation).`,
        );
      } else if (!loadedGate.nfr_validation) {
        // SC1 branch 3 — the gate parsed non-null but its `nfr_validation` block did not (parser desync).
        // With task.94's exact serialize↔parse round-trip this should not occur for a serializer-written
        // gate; if it fires, a hand-rolled/legacy gate file desynced `parseNfrValidation`.
        console.warn(
          `[pipeline:stage-7] NFR unassessed — gate loaded but nfr_validation absent (parse mismatch) ` +
            `from ${workItemDirAbs}.`,
        );
      }

      // task.92 — compute the NFR dimension DETERMINISTICALLY from the loaded gate's `nfr_validation`,
      // replacing the agent's value — mirroring the task.57 `ac` override above (`out.dimensions.ac`).
      // The finalise agent self-discovers the gate via qaCycleTool/readFileTool to assess NFR; on the
      // develop-STORY path that re-discovery misses the file (kind/epic/story param mismatch, or
      // committed-vs-working-tree), so it degraded `nfr` to `NEEDS_MANUAL_REVIEW — no .gate.*.yml found`
      // while the identical task run reported `nfr:PASS`. The gate IS on disk and IS bound deterministically
      // here (`loadFinaliseGate` → `gate=PASS`); now that `parseGateYaml` also parses `nfr_validation`
      // (task.92 plumbing), `checkNfrValidation` re-asserts the gate's REAL NFR content with no agent
      // tool-call in the loop — restoring story/task parity (defence in depth). ADVISORY only: acceptance
      // stays gate-authoritative (`acceptByGate` below); this only changes the NFR row in the DoD body +
      // the advisory log, never the accept/reject verdict. When the gate is absent or verdict-only (the
      // `lastQaGate` fallback), `checkNfrValidation` still returns NEEDS_MANUAL_REVIEW — correct, no gate.
      out.dimensions.nfr = checkNfrValidation(gate);

      // Authoritative gate decision; the agent dimensions are computed only for ADVISORY logging/DoD detail.
      const { accepted, gaps } = acceptByGate(gate);
      const advisory = evaluateAcceptance(out.dimensions, gate);

      // task.52 — observability: the authoritative verdict + resolved gate, plus the advisory agent signals
      // (per-dimension overalls, halt, dimension gaps). The original Finding E was hard to diagnose
      // precisely BECAUSE finalise logged nothing about WHY it did/didn't accept.
      console.log(
        `[pipeline:stage-7] finalise verdict — accepted=${accepted}; gate=${gate?.gate ?? 'none'}; ` +
          `advisory(dimensions)=${Object.entries(out.dimensions)
            .map(([d, r]) => `${d}:${r.overall}`)
            .join(',')}; blocker.halted=${out.blocker.halted}` +
          `${gaps.length ? `; gateGaps=${gaps.join(' | ')}` : ''}` +
          `${advisory.accepted ? '' : `; advisoryGaps=${advisory.gaps.join(' | ')}`}`,
      );

      // Gate `success` on acceptance: a non-accepted (gate not PASS/WAIVED) verdict sets the DISTINCT
      // `non-acceptance` terminal reason and `bail()`s — the spine's UNCONDITIONAL `.then(commitStep)`
      // (which would overwrite `terminalReason` with `completed`) never fires, so `success`/`completed`
      // can NEVER be reported without acceptance (task.43 terminal contract).
      if (!accepted) {
        // task.58 — when the QA loop already stopped at a DISTINCT, legible terminal (a non-actionable
        // advisory CONCERNS → `concerns-unfixable`), PRESERVE that reason instead of flattening it to the
        // generic `non-acceptance`. Acceptance is unchanged (still NOT accepted, still bail, still exit 1
        // via classifyRunOutcome) — only the operator-facing terminal LABEL is kept so the cause stays
        // legible (review.4 F-QA1). Any other upstream reason (or none) takes the standard non-acceptance.
        const nonAcceptReason =
          state.terminalReason === 'concerns-unfixable' ? 'concerns-unfixable' : 'non-acceptance';
        await setState({
          ...state,
          terminalReason: nonAcceptReason,
          ...withStageEvent(state, 'finalise', {
            tokensTotal: readRunTokenUsage(requestContext).totalTokens,
          }),
          reportPath,
          // task.46 follow-up — this terminal bails BEFORE Stage-8 commit (the only other tokenUsage
          // writer), so copy the per-run token total here too; otherwise a not-accepted run that spent
          // real tokens surfaces "unavailable" in the runner. [dogfood 2026-06-30]
          tokenUsage: readRunTokenUsage(requestContext),
        });
        return bail({
          ok: false as const,
          blockingIssues: [`finalise: not accepted — ${gaps.join('; ')}`],
        });
      }

      // task.52 — the QA gate accepts; advisory agent signals (a halt or non-PASS dimensions) do NOT
      // block. Surface the disagreement so an operator can spot a flaky finalise agent without it
      // vetoing a passing run.
      if (out.blocker.halted || !advisory.accepted) {
        console.warn(
          `[pipeline:stage-7] finalise — QA gate (${gate?.gate}) is authoritative and accepts; ` +
            `agent advisory dissent ignored (blocker.halted=${out.blocker.halted}` +
            `${advisory.accepted ? '' : `; dimensionGaps=${advisory.gaps.join(' | ')}`})`,
        );
      }

      // Build the canonical DoD body ONCE — reused verbatim for the artifact AND the tracker comment so
      // they are byte-identical (task.43). Title from the work-item frontmatter; PR number parsed from prUrl.
      // `workItemDoc` was read once above (for the deterministic AC dimension) and is reused here — the
      // doc is unchanged until `applyStoryEdits` below, so a single read is correct.
      const title = extractTitle(workItemDoc, state.workItemId ?? state.storyId ?? 'work item');
      const prNumber = extractPrNumber(state.prUrl);
      const dodBody = buildDodBody(out.dimensions, gate, title, prNumber);

      // Promote status deterministically (frontmatter `status: accepted` + body `## Status: Accepted`),
      // bumping `completed_date` / `updated` (+ `pr_number` when resolved). Idempotent — re-running on a
      // resume rewrites the same values.
      const today = new Date().toISOString().slice(0, 10);
      applyStoryEdits({
        storyFileAbs: workItemFileAbs,
        promoteTo: { frontmatter: ACCEPTED_FRONTMATTER, body: ACCEPTED_BODY },
        frontmatterFields: {
          completed_date: today,
          updated: today,
          ...(prNumber ? { pr_number: String(prNumber) } : {}),
        },
      });

      // Write the DoD artifact in the work-item dir (idempotent: reuse the highest existing `*.dod.N.*`).
      const stem = buildWorkItemStem({
        kind: state.workItemKind,
        workItemId: state.workItemId,
        storyId: state.storyId,
        epicId: state.epicId,
      });
      const { fileName: dodFileName } = resolveDodArtifact({
        dirAbs: workItemDirAbs,
        stem,
        slug: deriveDodSlug(path.basename(workItemDirAbs), stem),
      });
      const dodPathAbs = path.join(workItemDirAbs, dodFileName);
      writeFileSync(dodPathAbs, `${dodBody}\n`, 'utf8');

      // Re-read to verify the promotion persisted BEFORE returning success (task.43).
      if (!isStatusAccepted(readFileSync(workItemFileAbs, 'utf8'))) {
        await setState({
          ...state,
          terminalReason: 'halt',
          ...withStageEvent(state, 'finalise', {
            tokensTotal: readRunTokenUsage(requestContext).totalTokens,
          }),
          reportPath,
          tokenUsage: readRunTokenUsage(requestContext), // surface real spend on this pre-commit terminal too
        });
        return {
          ok: false as const,
          blockingIssues: [
            `finalise: status promotion did not persist for ${workItemFileCloneRelative} — frontmatter not 'accepted' after write`,
          ],
        };
      }
      console.log(
        `[pipeline:stage-7] finalise — accepted; status promoted + DoD artifact written: ${path.relative(repoRoot(requestContext), dodPathAbs)}`,
      );

      // Task 15 (Phase 3) — post the DoD-summary comment (`finalised` marker) and move the issue to Done.
      // `closeIssueHook` in Stage 8 (commit-step) is a distinct action and stays — Done transition ≠
      // issue close. Re-resolve the adapter here: the earlier `adapter` is block-scoped to the
      // pre-finalise gate branch. Non-blocking (FR16). [Source: task.15 Phase 3; tracker-stage-wiring.ts]
      const adapter = resolveTrackerAdapter(requestContext);
      // The REAL linked tracker issue (trackerIssueRef) or '' when none is linked. No workItemId /
      // storyId / branch fallback — those fabricate a bogus issue number (see create-branch-step).
      const issueRef = state.trackerIssueRef ?? '';
      await wireFinalised(adapter, undefined, { issueRef, prUrl: state.prUrl, body: dodBody });

      await setState({
        ...state,
        ...withStageEvent(state, 'finalise', {
          tokensTotal: readRunTokenUsage(requestContext).totalTokens,
        }),
        reportPath,
      });
      return { ok: true as const, finalise: out };
    },
  });
