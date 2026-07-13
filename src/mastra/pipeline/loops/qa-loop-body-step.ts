import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import type { Agent } from '@mastra/core/agent';
import type { RequestContext } from '@mastra/core/request-context';
import { createStep } from '@mastra/core/workflows';
import type { WorkspaceSandbox } from '@mastra/core/workspace';
import { z } from 'zod';
import {
  mapCodeReviewToTopIssues,
  type QaCodeReviewOutput,
  qaCodeReviewOutputSchema,
  serializeCodeReview,
  type TraceabilityMapOutput,
  testTriageOutputSchema,
  traceabilityMapOutputSchema,
} from '../../agents/shared/analysis-outputs';
import { qaCodeReviewAgent } from '../../agents/shared/qa-code-review-agent';
import { prioritizeIssues, qaFixOutputSchema } from '../../agents/shared/qa-fix-output';
import type { GateReason, QaGate } from '../../agents/shared/qa-gate-output';
// Story 14.4 (Task 2) — the `qa` (qaStory) + `qaFix` role agents are supplied by the factory via
// descriptor.agents.qa / .qaFix (no longer statically imported). Output schemas + the analysis-helper
// agents (testTriage, traceabilityMapper) stay imported (deferred to 14.5).
import {
  distilGateReason,
  gateFileName,
  qaAgentOutputSchema,
  serializeGateYaml,
} from '../../agents/shared/qa-gate-output';
import { testTriageAgent as defaultTestTriageAgent } from '../../agents/shared/test-triage-agent';
import { traceabilityMapperAgent } from '../../agents/shared/traceability-mapper-agent';
import type { WorkItemKind } from '../../agents/shared/work-item-stem';
import { openBugReports, upsertBugReports } from '../../tools/develop-story/bug-report';
import {
  appendExcludedUntracked,
  appendGitLedgerRow,
  appendStageTransition,
} from '../../tools/develop-story/implementation-report';
import {
  generateStructuredResilient,
  jsonStructuredOutput,
  withStepInfraBoundary,
} from '../agents/require-agent-object';
import { BUDGET_EXCEEDED_TERMINAL_REASON, type TerminalReason } from '../agents/run-outcome';
import {
  elapsedSinceStart,
  isRunOverBudget,
  readRunTokenUsage,
  resolveRunBudget,
} from '../agents/usage-accounting';
import { appendApprovalLog } from '../gates/approval-decision';
import { suspendForApproval } from '../gates/approval-gate-step';
// Story 13.8 — the qa-clarifications gate (FR28). gatesForStage (13.1 registry) gates activation;
// suspendForApproval (13.2 primitive) owns the suspend/resume/audit mechanics; appendApprovalLog (13.2
// reducer) reconstructs the resolved approvalLog in the onResolve hook; the payload module supplies the
// two suspend payloads, the superset resume schema, the answer extractor, and the pure waiver resolver.
// onHaltResumeSchema is no longer the step's resumeSchema (qaClarificationsResumeSchema is its superset —
// it accepts the on-halt continue/override/abort decisions too); suspendOnHalt still parses the on-halt
// subset internally, so on-halt behaviour is unchanged. [Source: story.13.8 Tasks 4–5; on-halt-decision.ts:20-23]
import { gatesForStage } from '../gates/approval-gates';
import { makeClarificationOnSuspend } from '../gates/clarification-transport';
// Task 26 — pre-judge programmatic gates (Tasks 24/25 primitives wired into the QA loop critical path).
import {
  buildGateFromFormatVerdict,
  resolveFormatCommands,
  runFormatGate,
} from '../gates/format-gate';
import { buildGateFromLintVerdict, runLintGate } from '../gates/lint-gate';
// task.36 — changed-file lint scoping: pure helpers that scope the lint run to the change's own files.
import {
  changedLintFiles,
  DEFAULT_CHANGED_FILE_CAP,
  hasChangedToken,
  stripChangedToken,
  substituteChangedToken,
} from '../gates/lint-scope';
import { suspendOnHalt } from '../gates/on-halt-gate-step';
import {
  applyWaiverDecision,
  buildQaClarificationsPayload,
  extractAnswers,
  qaClarificationsResumeSchema,
} from '../gates/payloads/qa-clarifications-payload';
import { extractLintCommand } from '../gates/run-lint';
import { runStaticGate } from '../gates/static-gate';
import type { TestRunnerVerdict } from '../gates/test-runner-gate';
import { runTestRunnerGate } from '../gates/test-runner-gate';
import { withStageEvent } from '../state/stage-events';
import { resolveLedgerDebugCaptureDir } from './ledger-debug-gate';
import {
  readCodeReviewBlockingFrontmatter,
  readQaEarlyAcceptFrontmatter,
  resolveCodeReviewPolicy,
  resolveFormatPolicy,
  resolveLintPolicy,
  resolveQaEarlyAcceptPolicy,
  resolveStaticGateConstraints,
} from '../state/work-item-dod';
import {
  type WorkItemPipelineState,
  workItemPipelineStateSchema,
} from '../state/work-item-extension';
import { shouldRunCodeReview, shouldRunTraceabilityMapper } from '../steps/lite-mode-check';
import {
  buildCommitMessage,
  commitAndPush,
  reportOutOfScopeUntracked,
  stageChanges,
  stageFormatHeal,
  workItemCommitScope,
} from '../tools/commit';
import { repoRoot } from '../tools/repo-root';
import { classifyTestRun, extractTestCommand } from '../tools/run-tests';
import { withToolCallRepair } from '../tools/tool-call-repair';
import type { GitCredential } from '../tracker/auth/git-auth';
import {
  postIssueCommentHook,
  postPRCommentHook,
  resolveTrackerAdapter,
} from '../tracker/tracker-hooks';
import {
  wireQaCodeReviewComment,
  wireQaCycleComment,
  wireQaFixComment,
} from '../tracker/tracker-stage-wiring';
import { formatGeneratedArtifacts, isGeneratedArtifact } from '../workspace/format-artifacts';
import { runRepoCommand } from '../workspace/sandbox';
import {
  appendQaLedgerEntry,
  buildQaLedgerEntry,
  renderDecisionLedger,
} from './qa-decision-ledger';
import {
  isGeneratedArtifactFormatConcern,
  isNonActionableConcerns,
  isQaGateEarlyAccept,
  isQaGateExit,
  MAX_QA_CYCLES,
} from './qa-loop-check';
import { buildDiffPathspecs } from './qa-loop-diff';

// NOTE: trackerPollAgent is intentionally NOT imported — the PR-state check (step 10) is a
// deterministic direct REST fetch (fetchPrState), not an agent call (ADR 0001). [story.10.4 I2/O1]

/**
 * Stage 5–6 (Story 10.4) — bounded QA loop body. One full QA cycle, re-entered by the
 * `.dountil(qaLoopBodyStep, shouldExitQaLoop)` operator until `state.qaHalted === true`.
 *
 * Per-cycle flow (faithful to the plan / AC / R3-5 / R3-8 / R3-19 / FR9):
 *   1. increment the cycle counter (state.qaCycleCount + 1)
 *   2. cap check BEFORE the agents — cycleNum > MAX_QA_CYCLES ⇒ HALT + escalation (NFR1)
 *   3. invoke qaStoryAgent → gate object
 *   4. truncated-findings check — re-run tests via runRepoTests (in-memory, NFR9), triage, HALT if
 *      truncated_count > 0 ("issues exceed one-pass capacity")
 *   5. gate-exit check (R3-19) — PASS+empty OR WAIVED+documented ⇒ write gate file + HALT (success)
 *   7. status backward edge (FR9) — Ready for Review → In Progress (dual frontmatter+body sync)
 *   8. invoke qaFixAgent on prioritised issues; HALT on a structural blocker
 *  8b. no-op-fix check AFTER qa-fix (task.19; skill parity, develop-pipeline-step-5-6-qa-loop.md:246-253)
 *      — qa-fix produced no working-tree diff (work-item doc + in-progress report excluded, review C1) ⇒
 *      HALT ("unfixable"). Lives INSIDE the !skipToCommit block so a qa-fix resume — whose fix ran on the
 *      first pass — is never false-halted (review I2). Relocated from the old pre-fix "Step 6": the tree is
 *      clean entering QA (develop loop commits nothing; create-pr commits), so a pre-fix check pre-empted
 *      legitimate cycle-1 fixes (hence the 5→7 numbering gap above).
 *   9. commit/push the fix, EXCLUDING the in-progress implementation report (R3-5) — direct commit.ts
 *      helpers (a step cannot synthesise the v1.38.0 ToolExecutionContext)
 *  10. PR-diverged check (R3-8) — deterministic fetchPrState; MERGED/CLOSED ⇒ HALT; null ⇒ one re-poll
 *      then proceed optimistically as OPEN
 *  11. write gate file for the non-exit cycle (Resume Artifact Contract — Story 7.3/7.4/11.3)
 *  12. append the QA cycle log to the implementation report
 *
 * State-driven (reads/writes via state + setState, like develop-loop-body-step); `inputSchema` is a
 * passthrough so the prior stage's output chains in. The cap and every HALT live HERE — never in the
 * pure `shouldExitQaLoop` predicate, which only reads. [Source: story.10.4 Tasks 4–5; ADR 0001]
 *
 * Story 14.4 (Task 2) — re-expressed as a factory parameterized by the `qa` (qaStory) + `qaFix` role
 * agents so the `createDevelopPipeline` factory wires them from `descriptor.agents.qa` / `.qaFix` (FR3).
 * The analysis helpers (testTriageAgent, traceabilityMapperAgent) stay where 14.3 placed them
 * (Decomposition (A) — deferred to 14.5). Byte-identical to the prior `qaLoopBodyStep` object when
 * called with the story qa/qa-fix agents.
 */

/**
 * Re-run the target repo's tests inside the per-run sandbox to capture raw stdout+stderr for triage.
 * Mirrors the local helper in `develop-loop-body-step.ts` (kept local rather than imported — that
 * function is not exported; replicating avoids a cross-step refactor on a working file). Routes
 * through `runRepoCommand` (never host child_process) → NFR9-compliant. There is NO persisted
 * `.test-output.txt` scratch file; the in-memory output is fed straight to triage. [story.10.4 I4]
 */
async function runRepoTests(requestContext: RequestContext): Promise<string> {
  const sandbox = requestContext.get('sandbox') as WorkspaceSandbox | undefined;
  if (!sandbox) return '';
  const pkg = await runRepoCommand(sandbox, 'cat', ['package.json']);
  const command = extractTestCommand(pkg.stdout);
  if (!command) return '';
  // Run via npm so node_modules/.bin is on PATH (raw script values like "vitest run" fail
  // when the binary isn't globally installed).
  const result = await runRepoCommand(sandbox, 'npm', ['test']);
  return classifyTestRun(
    { exitCode: result.exitCode, stdout: result.stdout, stderr: result.stderr },
    '',
  ).rawOutput;
}

/**
 * Append a single QA escalation/issue entry via the deterministic audit-trail tool (Story 11.4) —
 * lands as a bullet under `## Issues` and flips the `qa` Pipeline-Progress row. No-op when
 * `reportPath` is unset. A leading markdown heading (legacy `## QA Escalation — …` callers) is
 * normalised to a plain issue line.
 */
function appendToReport(reportPath: string | undefined, entry: string): void {
  if (!reportPath) return;
  appendStageTransition({ reportPath, stage: 'qa', issues: [entry.replace(/^#+\s*/, '')] });
}

/** Append the per-cycle QA log line as a `## QA Cycle History` row (every non-cap cycle, incl. exit). */
function appendQaCycleLog(
  reportPath: string | undefined,
  cycle: number,
  gate: string,
  issueCount: number,
  // task.98 — `'early-accept'` renders distinctly from a plain `'exit'` (and never as "fix applied"),
  // so the report history shows a PASS+all-low accepted exit was NOT a qa-fix cycle.
  action: 'exit' | 'continue' | 'early-accept',
): void {
  if (!reportPath) return;
  const disposition =
    action === 'exit'
      ? 'exit'
      : action === 'early-accept'
        ? 'early-accept (residuals advisory)'
        : 'fix applied';
  appendStageTransition({
    reportPath,
    stage: 'qa',
    historyRow: `Cycle ${cycle} — Gate: ${gate} — Issues: ${issueCount} — ${disposition}`,
  });
}

/**
 * Write the canonical gate file (`{base}.gate.{num}.qa-story.yml`) to the work-item dir. The
 * `storyDirAbs`/`storyId` params are work-item-generic (task dir / task id on a task run); the
 * story-named params are kept as a stable internal contract for state byte-equivalence (CR1).
 */
// Exported for the task.55 harness: round-trip a persisted task/story gate through `loadFinaliseGate`
// (proving the artifact `persistGateOnce` writes is exactly what finalise consumes).
export function writeGateFile(
  storyDirAbs: string,
  epicId: string,
  storyId: string,
  num: number,
  gate: QaGate,
  workItemKind: WorkItemKind,
): void {
  // task.44 — route gate naming through the kind-aware stem: a task run emits
  // `task.{id}.gate.{num}.qa-task.yml`; a story run stays `story.{e}.{s}.gate.{num}.qa-story.yml`.
  const fileName = gateFileName({
    kind: workItemKind,
    epic: epicId,
    story: storyId,
    num,
    name: workItemKind === 'task' ? 'qa-task' : 'qa-story',
  });
  writeFileSync(path.join(storyDirAbs, fileName), serializeGateYaml(gate), 'utf8');
}

/**
 * Task 26 — synthesize a full, valid `QaGate` from a Test Runner Gate FAIL so the loop can skip the
 * LLM judge (and the traceability mapper) yet feed every downstream consumer (`writeGateFile` →
 * `serializeGateYaml`, `prioritizeIssues`, the per-cycle comment) a real gate. The literal (truncated)
 * test output rides in `top_issues[0].finding` straight to `qaFixAgent`. Exported so the harness can
 * assert the synthesized shape directly. Fields match `qa-gate-output.ts` exactly (verdict is `gate`,
 * issues live in `top_issues`, severity ∈ {low,medium,high}, owner ∈ {dev,sm,po}).
 */
export function buildGateFromTestVerdict(
  v: TestRunnerVerdict,
  cycleNum: number,
  epicId: string,
  storyId: string,
): QaGate {
  return {
    schema: 1,
    story: `${epicId}.${storyId}`,
    story_title: 'Test Runner Gate failure',
    gate: 'FAIL',
    status_reason: 'Deterministic Test Runner Gate failed before the LLM judge.',
    reviewer: 'Test Runner Gate',
    updated: new Date().toISOString(),
    top_issues: [
      {
        id: `TEST-${cycleNum}`,
        severity: 'high',
        finding: v.actionableFeedback, // literal (truncated) test output → reaches qa-fix
        suggested_action: 'Fix the failing tests; see the literal output above.',
        suggested_owner: 'dev',
      },
    ],
    waiver: { active: false, reason: null, approved_by: null },
    quality_score: 0,
    evidence: { tests_reviewed: 0, risks_identified: 1, trace: { ac_covered: [], ac_gaps: [] } },
    nfr_validation: {
      security: { status: 'PASS', notes: '' },
      performance: { status: 'PASS', notes: '' },
      reliability: { status: 'FAIL', notes: 'Tests failing' },
      maintainability: { status: 'PASS', notes: '' },
    },
  } satisfies QaGate;
}

/**
 * True when the working tree has an uncommitted diff (read-only git, NFR9 governs code execution).
 *
 * `excludePaths` (optional, task.19) are pathspec-excluded from the diff so the post-qa-fix "no-op fix"
 * check (Step 8b) ignores everything the loop writes BEFORE qa-fix runs — it passes the whole work-item
 * directory (which holds the doc dirtied by Step 7, the in-progress report, and earlier-cycle bug reports),
 * so the diff reflects ONLY qa-fix's own source/test edits outside that dir (review C1, plus the
 * bug-report later-cycle edge). With no `excludePaths` (the default) the pathspec list is `['.']`, byte-equivalent to the
 * original whole-tree `git diff HEAD -- .` (CR1). `execFileSync` (not a shell string) passes the
 * `:(exclude)…` magic pathspecs verbatim, avoiding shell-quoting of their `()` metacharacters.
 */
function hasWorkingDiff(
  workingDir: string,
  excludePaths: readonly (string | undefined)[] = [],
): boolean {
  try {
    const diff = execFileSync(
      'git',
      ['diff', 'HEAD', '--', ...buildDiffPathspecs(workingDir, excludePaths)],
      { cwd: workingDir, encoding: 'utf8' },
    );
    return diff.trim().length > 0;
  } catch {
    // No HEAD yet / git error → treat as having work to do rather than falsely flag "unfixable".
    return true;
  }
}

/**
 * FR9 status backward edge — write `Ready for Review → In Progress` in BOTH the YAML frontmatter
 * (`status: "..."`) and the body `## Status` heading, in a single write (dual status-field sync).
 * `storyFileAbs` is the work-item doc path (task doc on a task run); the story-named param is kept as a
 * stable internal contract for state byte-equivalence (CR1).
 */
function writeStoryStatusInProgress(storyFileAbs: string): void {
  let content = readFileSync(storyFileAbs, 'utf8');
  content = content.replace(/^status:\s*.+$/m, 'status: "In Progress"');
  content = content.replace(/^(##\s+Status\s*\n\s*\n?)[^\n]+$/m, `$1In Progress`);
  writeFileSync(storyFileAbs, content, 'utf8');
}

/**
 * Deterministic PR-state read (R3-8) — direct GitHub REST, NO trackerPollAgent. Returns
 * `'MERGED' | 'CLOSED' | 'OPEN' | null`; `null` means indeterminate (no URL / parse fail / fetch
 * error) so the caller can cleanly re-poll once then proceed optimistically. Threads the per-run
 * git token (NFR8) when available. [story.10.4 §PR-Diverged Check]
 */
async function fetchPrState(
  repoOwner: string | undefined,
  repoName: string | undefined,
  prUrl: string | undefined,
  credential?: GitCredential,
): Promise<string | null> {
  if (!repoOwner || !repoName || !prUrl) return null;
  const match = prUrl.match(/\/pull\/(\d+)(?:[/?#].*)?$/);
  if (!match) return null;
  const prNumber = match[1];
  const headers: Record<string, string> = { Accept: 'application/vnd.github.v3+json' };
  if (credential?.token) headers.Authorization = `token ${credential.token}`;
  try {
    const resp = await fetch(
      `https://api.github.com/repos/${repoOwner}/${repoName}/pulls/${prNumber}`,
      { headers },
    );
    if (!resp.ok) return null;
    const json = (await resp.json()) as { merged?: boolean; state?: string };
    if (json.merged) return 'MERGED';
    return json.state ? json.state.toUpperCase() : null;
  } catch {
    return null;
  }
}

const qaLoopBodyOutputSchema = z.object({
  qaCycleCount: z.number().int(),
  qaHalted: z.boolean(),
  lastQaGate: z.string(),
  // task.20 — the per-cycle qa-fix commit hash, surfaced in the Mastra run record. Optional: only the
  // continue path (a fix was committed + pushed) sets it; gate-exit / halt returns leave it absent.
  lastFixCommitHash: z.string().optional(),
});

// task.99 — `testTriageAgent` is constructor-injectable (3rd param), mirroring the already-injected
// judge (`qaStoryAgent`) and fix (`qaFixAgent`) agents. It defaults to the module-level agent so
// production wiring (create-develop-pipeline.ts) stays byte-unchanged; the injection point exists purely
// so a deterministic harness can drive a full multi-cycle `execute` (a non-HALT continue cycle reaches
// this agent before the Step-5 early-accept exit) with zero model calls. [Source: task.99 SC1]
export const createQaLoopBodyStep = (
  qaStoryAgent: Agent,
  qaFixAgent: Agent,
  testTriageAgent: Agent = defaultTestTriageAgent,
) =>
  createStep({
    id: 'qa-loop-body',
    description:
      'Stage 5–6 (bounded): one QA cycle — qaStory → truncation check → gate-exit (R3-19) → status ' +
      'backward edge (FR9) → qaFix → commit/push (report excluded, R3-5) → PR-diverged check (R3-8). ' +
      'Re-entered by .dountil until shouldExitQaLoop is true. MAX_QA_CYCLES cap enforced here.',
    inputSchema: z.object({}).passthrough(),
    outputSchema: qaLoopBodyOutputSchema,
    stateSchema: workItemPipelineStateSchema,
    // Story 13.4 — the cross-cutting `on-halt` gate may suspend at any QA terminal-escalation HALT for a
    // continue/override/abort decision. Inert by default: when `on-halt` is absent from
    // state.approvalGates, `suspendOnHalt` returns `{ kind:'halt' }` and each site takes its existing
    // preserve path (now with an explicit terminalReason:'halt' — IV2). [Source: story.13.4 AC1/AC3]
    // Story 13.8 — the suspend payload is gate context (questions + verdict); the resume schema is the
    // documented SUPERSET of `{ decision, note? }` (answers + optional waiver), which also accepts the
    // on-halt continue/override/abort decisions, so on-halt resumes still validate at the engine boundary.
    suspendSchema: z.object({}).passthrough(),
    resumeSchema: qaClarificationsResumeSchema,
    execute: async ({
      state,
      setState,
      requestContext,
      suspend,
      resumeData: incomingResume,
      bail,
      runId,
    }) => {
      // `resumeData` is a `let` (not the destructured const) so it can be NULLED after a qa-clarifications
      // resume is consumed — that keeps the downstream on-halt sites (and the qa-fix suspend point) on
      // their first-pass path (they suspend fresh) instead of mis-consuming the clarifications payload,
      // which preserves on-halt orthogonality (AC4). [Source: story.13.8 AC4; on-halt-gate-step.ts]
      let resumeData = incomingResume;
      const workingDir = repoRoot(requestContext); // FR21 seam
      const epicId = state.epicId ?? '';
      // `workItemId` / `resolvedWorkItemFile` (read in the branches below) are the work-item-agnostic
      // identity fields (story OR task), written at Phase 0 by both resolve steps; the `?? storyId` /
      // `?? resolvedStoryFile` tails cover a pre-genericization snapshot (CR2). These `let storyFileAbs/
      // storyDirAbs/storyText` locals and the module-local helpers' story-named params (writeGateFile,
      // writeStoryStatusInProgress) keep their story-named contract to match the shared gate/bug
      // helpers; read them as "work-item id / file / dir / text".
      const storyId = state.workItemId ?? state.storyId ?? '';
      // task.44 — work-item discriminant drives kind-aware artifact naming (gate + bug files). Mirrors the
      // documented `state.workItemKind` fallback (`epicId ? 'story' : 'task'`) for a pre-genericization snapshot.
      const workItemKind: WorkItemKind = state.workItemKind ?? (epicId ? 'story' : 'task');
      const reportPath = state.reportPath;

      // Task 15 (Phase 2) — per-cycle tracker comment wiring. Resolved once; both posts are
      // non-blocking (FR16) and post-only — they never read or alter the loop counters or exit
      // predicates. issueRef = the REAL linked tracker issue (trackerIssueRef) or '' when none is
      // linked — same convention as the spine steps (create-branch / create-pr / finalise). No
      // workItemId / storyId / branch fallback: those fabricate a bogus issue number (see
      // create-branch-step). [Source: task.15 Phase 2]
      const trackerAdapter = resolveTrackerAdapter(requestContext);
      const trackerIssueRef = state.trackerIssueRef ?? '';

      // ── Story 13.8 — qa-clarifications gate activation (FR28). Inert when the gate is absent from
      // approvalGates: `qaClarGate` is false, the suspend points are skipped, the resume branches are
      // never taken (qaResumePoint is only ever set on the gate path), and the body is byte-behaviour-
      // identical to HEAD (FR19/D1/IV4). [Source: approval-gates.ts:72-82; story.13.8 AC3/AC6/IV4]
      const qaClarGate = gatesForStage('qa-loop-body', state.approvalGates).includes(
        'qa-clarifications',
      );
      const resumingClar =
        resumeData !== undefined &&
        state.suspendedFor === 'approval' &&
        state.qaResumePoint !== undefined;

      // `resolved` threads the post-resume State (markers cleared + approvalLog appended via the primitive's
      // onResolve hook + answers persisted) through the rest of the body. On the autonomous / first-pass
      // path it is set to `{ ...state, qaCycleCount }` after Step 3 and is otherwise === the entry state.
      let resolved: WorkItemPipelineState = state as WorkItemPipelineState;

      // Per-cycle vars set by EITHER a clarifications-resume branch (no re-increment, no agent re-run) OR
      // the first-pass body below.
      let cycleNum: number;
      // Definite-assignment assertion (Task 26): `gate` is assigned on every path that reaches Step 4 —
      // the qa-clarifications resume branch (qaStoryGateDraft), the Test Runner Gate FAIL synthesis
      // (skipJudge=true), or the LLM judge (skipJudge=false). The Static Gate FAIL path returns before
      // any read. TS cannot correlate `skipJudge` with the synthesis, so assert the invariant explicitly.
      let gate!: QaGate;
      // task.58 — `true` once any deterministic gate (Test/Lint/Format) reports a FAIL this cycle,
      // whether it BLOCKED (synthesized a FAIL gate) or stayed ADVISORY (failOnLint/Format:false). It is
      // the call-site half of the non-actionable-CONCERNS definition: the pure `isNonActionableConcerns`
      // predicate cannot see deterministic-gate state, so the "all deterministic gates PASS/SKIP this
      // cycle" condition is enforced HERE. The advisory case is the one that matters — an advisory lint
      // FAIL leaves the judge's CONCERNS verdict intact yet is a real dev-actionable signal, so it must
      // NOT be escaped as "non-actionable". (Blocking FAILs already set gate.gate='FAIL', so the predicate
      // returns false regardless — setting the flag there too is defensive.) [task.58 Phase 2]
      let hadDeterministicGateSignalThisCycle = false;
      let storyFileAbs: string;
      let storyDirAbs: string;
      let storyText: string;
      // qa-fix resume: the fix already ran on the first pass — skip Steps 4–8 and jump to commit/push.
      let skipToCommit = false;

      // ── Story 13.4 — uniform on-halt delegation for every QA terminal-escalation HALT site.
      // Writes the escalation entry (AC2), then delegates to the on-halt gate: gate inactive (default) →
      // existing preserve path with explicit terminalReason:'halt' (IV2); active first pass → suspend
      // sentinel (AC1); resume abort → bail teardown (terminalReason='abort' set by helper); resume
      // continue/override → loop-exit output WITHOUT terminalReason:'halt' so the run advances past the
      // halt without re-running the bounded body (NFR1 — AC4). Returns the exact value the step must
      // `return`. [Source: story.13.4 Task 4; on-halt-gate-step.ts]
      const onHaltAt = async (
        site: string,
        escalation: string,
        qaGate: string,
        // task.58 — the terminalReason written ONLY on the gate-inactive (autonomous) preserve path below
        // (`r.kind === 'halt'`). Defaults to 'halt' so all six existing 3-arg call sites are byte-unchanged;
        // the non-actionable-CONCERNS site passes 'concerns-unfixable' for a distinct, legible terminal.
        terminalReason: TerminalReason = 'halt',
      ): Promise<unknown> => {
        appendToReport(reportPath, escalation);
        // task.86 — distil the terminal gate reason from the closure `gate`, guarded: the pre-gate halt
        // sites (qa-cap 'NONE', static/test-gate 'FAIL') reach here before `gate` is assigned, so `g` is
        // undefined and the reason is null. Post-gate sites (qa-truncated/qa-empty-diff/qa-pr-diverged pass
        // gate.gate) carry the distilled reason. Written in the SAME setState objects as lastQaGate below.
        const g = gate as QaGate | undefined;
        const gateReason: GateReason | null = g
          ? distilGateReason(g, isNonActionableConcerns(g))
          : null;
        const haltedOutput = { qaCycleCount: cycleNum, qaHalted: true, lastQaGate: qaGate };
        const r = await suspendOnHalt(
          // Spread `resolved` (== state on the autonomous path; the cleared-markers + appended-approvalLog
          // post-resume state on a qa-clarifications resume that fell through to a HALT). `resumeData` is
          // already undefined on that fall-through (nulled after the clarifications resume), so the on-halt
          // gate takes its FIRST pass and suspends fresh — the AC4 orthogonality guarantee.
          { state: resolved, setState, resumeData, suspend },
          {
            stage: 'qa-loop-body',
            site,
            escalation,
            resumeLabel: 'Stuck run (QA) — continue / override / abort?',
          },
        );
        if (r.kind === 'suspend') return r.suspend; // first pass — propagate the suspend sentinel
        if (r.kind === 'teardown') return bail(haltedOutput); // abort — terminalReason='abort' set by helper
        if (r.kind === 'proceed') {
          // Spread r.state (markers cleared + approvalLog appended by the helper), not the stale `state`.
          await setState({
            ...r.state,
            qaCycleCount: cycleNum,
            qaHalted: true,
            lastQaGate: qaGate,
            terminalGateReason: gateReason, // task.86 — alongside lastQaGate (never diverges)
            // task.73 — one stage event per QA cycle (new site; qa-loop never wrote currentStage before).
            ...withStageEvent(r.state, 'qa-loop-body', {
              detail: `gate=${qaGate} cycle=${cycleNum}`,
              tokensTotal: readRunTokenUsage(requestContext).totalTokens,
            }),
          });
          return haltedOutput;
        }
        // r.kind === 'halt' — gate inactive: preserve path (explicit terminalReason — IV2/AC3; defaults to
        // 'halt', task.58 passes 'concerns-unfixable' for the non-actionable-CONCERNS escape).
        await setState({
          ...resolved,
          qaCycleCount: cycleNum,
          qaHalted: true,
          lastQaGate: qaGate,
          terminalGateReason: gateReason, // task.86 — alongside lastQaGate (never diverges)
          terminalReason,
          // task.73 — one stage event per QA cycle (new site; qa-loop never wrote currentStage before).
          ...withStageEvent(resolved, 'qa-loop-body', {
            detail: `gate=${qaGate} cycle=${cycleNum}`,
            tokensTotal: readRunTokenUsage(requestContext).totalTokens,
          }),
        });
        return haltedOutput;
      };

      // ── task.55 — durable gate persistence: write the parsed gate ONCE per cycle, as early as the gate
      // object exists, so EVERY downstream terminal path leaves a `.gate.{num}.*.yml` on disk for
      // `loadFinaliseGate` to read (with nfr_validation) — instead of finalise degrading to the verdict-only
      // `state.lastQaGate` fallback. The four `onHaltAt` early returns AFTER the gate is parsed
      // (qa-truncated, qa-fix-blocker, qa-empty-diff, qa-pr-diverged) previously bypassed `writeGateFile`;
      // the gate-exit (Step 5) and continue (Step 11) writes become idempotent no-ops via this helper. The
      // pre-gate halts (qa-cap 'NONE', static/test-gate FAIL) fire BEFORE `gate` exists and are correctly
      // left to finalise's lastQaGate fallback (acceptance is denied there regardless). [task.55 Phase 3]
      let gatePersistedCycle = -1;
      const persistGateOnce = (num: number): void => {
        if (gatePersistedCycle === num) return;
        writeGateFile(storyDirAbs, epicId, storyId, num, gate, workItemKind);
        gatePersistedCycle = num;
      };

      // ── task.96 / task.111 — structured-output resilience boundary. Every model-call seam in this cycle
      // routes through `generateStructuredResilient` (bounded transport-retry above `generateStructured`).
      // If a real connectivity blackout EXHAUSTS those retries (transport) OR the provider returns HTTP 200
      // with no object across every attempt (empty), the error surfaces here rather than crashing the
      // pipeline: we degrade the run to a graceful, INCONCLUSIVE `infra-error` terminal — a preserve-RETURN
      // (status stays `success`, the clone is left inspectable), NOT an unhandled throw that Mastra records
      // as `status=failed` with `terminalReason=null` and mis-reports as a substantive QA non-acceptance
      // (the 2026-07-10 dogfood symptom). task.111 (SC2) — this is now the SHARED `withStepInfraBoundary`
      // helper, INTENTIONALLY WIDENED from task.96's transport-only catch to ALSO catch an empty-exhaustion,
      // unifying every model-calling seam onto one degrade path. A NON-infra error (a substantive QA
      // failure, a programming bug) is rethrown unchanged inside the helper — never masked. [task.96 SC3]
      return withStepInfraBoundary(
        async () => {
          // ════════════ Story 13.8 (Task 4) — qa-clarifications RESUME passes ════════════
          // Mastra re-executes `execute` from the top on resume. Branch on `state.qaResumePoint` BEFORE Step 1
          // so the counter is NOT re-incremented and qaStoryAgent/qaFixAgent are NOT re-run — the central
          // idempotency guard for suspend-from-inside-a-`.dountil`-loop-body (the highest design risk). The
          // qa-gate resume reuses `state.qaStoryGateDraft` and applies the waiver; the qa-fix resume reuses the
          // gate that already stood and jumps straight to commit/push. Both persist the extra fields via the
          // primitive's `onResolve` hook (NOT a naive second `setState` — that would clobber the resume-leg
          // approvalLog append + re-set the cleared markers; mirrors the accepted 13.7 review-story-step.ts:56-78)
          // and THREAD the reconstructed `resolved` through the rest of the body — unlike 13.7, 13.8 CONTINUES
          // the loop body, it does not return. [Source: story.13.8 Task 4 / Design decision; approval-gate-step.ts:94-103]
          if (resumingClar && state.qaResumePoint === 'qa-gate') {
            await suspendForApproval(
              { state: state as WorkItemPipelineState, setState, resumeData, suspend },
              {
                gate: 'qa-clarifications',
                buildPayload: () => ({}),
                onResolve: async (outcome) => {
                  resolved = {
                    ...(state as WorkItemPipelineState),
                    suspendedFor: undefined,
                    pendingApproval: undefined,
                    approvalLog: appendApprovalLog(
                      state.approvalLog,
                      outcome.logEntry,
                    ) as WorkItemPipelineState['approvalLog'],
                    qaResumePoint: undefined,
                    qaClarificationAnswers: extractAnswers(resumeData),
                  };
                  await setState(resolved);
                },
              },
            );
            cycleNum = state.qaCycleCount ?? 1;
            // Apply the waiver to the SAME gate the operator saw — WAIVED only with approver+reason (AC2); the
            // unchanged isQaGateExit (Step 5) enforces the WAIVED+attribution exit (IV1).
            gate = applyWaiverDecision(state.qaStoryGateDraft as QaGate, resumeData);
            storyFileAbs = (state.resolvedWorkItemFile ?? state.resolvedStoryFile) as string;
            storyDirAbs = path.dirname(storyFileAbs);
            storyText = readFileSync(storyFileAbs, 'utf8');
            resumeData = undefined; // consumed — downstream on-halt sites must suspend fresh (AC4)
            // FALL THROUGH to Step 4 onward reading `resolved` + the WAIVED-aware `gate`.
          } else if (resumingClar && state.qaResumePoint === 'qa-fix') {
            await suspendForApproval(
              { state: state as WorkItemPipelineState, setState, resumeData, suspend },
              {
                gate: 'qa-clarifications',
                buildPayload: () => ({}),
                onResolve: async (outcome) => {
                  resolved = {
                    ...(state as WorkItemPipelineState),
                    suspendedFor: undefined,
                    pendingApproval: undefined,
                    approvalLog: appendApprovalLog(
                      state.approvalLog,
                      outcome.logEntry,
                    ) as WorkItemPipelineState['approvalLog'],
                    qaResumePoint: undefined,
                    qaClarificationAnswers: extractAnswers(resumeData),
                  };
                  await setState(resolved);
                },
              },
            );
            cycleNum = state.qaCycleCount ?? 1;
            gate = state.qaStoryGateDraft as QaGate; // the gate that stood from the qa-gate pass / first gate
            storyFileAbs = (state.resolvedWorkItemFile ?? state.resolvedStoryFile) as string;
            storyDirAbs = path.dirname(storyFileAbs);
            storyText = readFileSync(storyFileAbs, 'utf8');
            resumeData = undefined;
            skipToCommit = true; // the fix already ran on the first pass — jump straight to commit/push (Step 9)
          } else {
            // ════════════ FIRST PASS — the existing body through Step 3 + the qa-gate suspend ════════════
            // ── Step 1 — increment the cycle counter ──
            cycleNum = (state.qaCycleCount ?? 0) + 1;
            await setState({ ...state, qaCycleCount: cycleNum });
            console.log(`[pipeline:stage-5-6] qa cycle ${cycleNum}/${MAX_QA_CYCLES}`);

            // ── Step 2 — cap check BEFORE running the agents (NFR1; off-by-one guarded by pre-increment) ──
            if (cycleNum > MAX_QA_CYCLES) {
              return (await onHaltAt(
                'qa-cap',
                `## QA Escalation — Cycle cap reached (${MAX_QA_CYCLES})`,
                'NONE',
              )) as never;
            }

            // ── task.105 — in-spine budget check, SAME checkpoint as the cap check (before the expensive
            // agents), but using the NON-INTERACTIVE `infra-error`-class preserve-RETURN shape (a plain
            // setState+return), NOT the interactive `onHaltAt` → suspendOnHalt path the cap uses. Inert
            // unless a deployer set a ceiling: `isRunOverBudget` returns false on undefined bounds, so the
            // uncapped default path never touches state here. `state.runBudget` was captured at run start;
            // the `?? resolveRunBudget(process.env)` fallback covers pre-task.105 resumed snapshots. Elapsed
            // is derived from durable `state.startedAt` so the duration bound survives suspend/resume.
            const qaBudget = state.runBudget ?? resolveRunBudget(process.env);
            const qaUsage = readRunTokenUsage(requestContext);
            if (isRunOverBudget(qaUsage, qaBudget, elapsedSinceStart(state.startedAt, Date.now()))) {
              console.warn(
                `[qa-loop-body] run budget exceeded (tokens=${qaUsage.totalTokens}, ` +
                  `maxTokens=${qaBudget.maxTokens ?? 'unset'}, maxDurationMs=${qaBudget.maxDurationMs ?? 'unset'}) ` +
                  `— degrading to a clean budget-exceeded terminal (cycle ${cycleNum}) before the next agent call`,
              );
              appendToReport(
                reportPath,
                `## QA Escalation — Cycle ${cycleNum}: run budget exceeded (tokens=${qaUsage.totalTokens}) — halted to budget-exceeded terminal`,
              );
              // Preserve-RETURN terminal (mirrors the task.96 infra-error handler below): write the
              // budget-exceeded reason + the spend snapshot, then return a valid halted output so the
              // workflow completes status=success and classifyRunOutcome treats it as INCONCLUSIVE.
              await setState({
                ...resolved,
                qaCycleCount: cycleNum,
                qaHalted: true,
                lastQaGate: 'NONE',
                terminalReason: BUDGET_EXCEEDED_TERMINAL_REASON,
                tokenUsage: qaUsage,
                ...withStageEvent(resolved, 'qa-loop-body', {
                  detail: `budget-exceeded tokens=${qaUsage.totalTokens} cycle=${cycleNum}`,
                  tokensTotal: qaUsage.totalTokens,
                }),
              });
              return { qaCycleCount: cycleNum, qaHalted: true, lastQaGate: 'NONE' } as never;
            }

            // `resolvedWorkItemFile` is the work-item-agnostic doc path (story OR task); the `?? resolvedStoryFile`
            // tail covers a pre-genericization snapshot (CR2). It is already absolute clone-rooted (Story 10.3
            // pattern) — do NOT re-join repoRoot(); derive the dir with path.dirname.
            const maybeStoryFile = state.resolvedWorkItemFile ?? state.resolvedStoryFile;
            if (!maybeStoryFile) {
              appendToReport(
                reportPath,
                `## QA Escalation — Cycle ${cycleNum}: story file unresolved`,
              );
              await setState({
                ...state,
                qaCycleCount: cycleNum,
                qaHalted: true,
                lastQaGate: 'NONE',
                terminalGateReason: null, // task.86 — no gate parsed this cycle (pre-gate halt)
                ...withStageEvent(state, 'qa-loop-body', {
                  detail: `gate=NONE cycle=${cycleNum}`,
                  tokensTotal: readRunTokenUsage(requestContext).totalTokens,
                }),
              });
              return { qaCycleCount: cycleNum, qaHalted: true, lastQaGate: 'NONE' };
            }
            storyFileAbs = maybeStoryFile;
            storyDirAbs = path.dirname(storyFileAbs);
            storyText = readFileSync(storyFileAbs, 'utf8');

            // ════════════ Task 26 — pre-judge programmatic gates (run BEFORE the mapper + LLM judge) ════════════
            // First-pass path only (the resume branches above return before reaching here), AFTER storyText is
            // read and BEFORE the lite-mode/traceability-mapper block — so a gate FAIL also skips the mapper LLM
            // call, not just the judge. [Source: task.26 Technical Background; agent-loops.md Hybrid Architecture]
            let skipJudge = false;
            // task.40 — hoisted to FIRST-PASS scope (not the `if (!skipJudge)` block) so it survives into
            // `resolved` (~L993) and the continue-path setState (~L1232). `setState` REPLACES state with the
            // passed object, so a value written by an intermediate `setState({...state, …})` is dropped by a
            // later one that re-spreads the entry `state` snapshot. Threading `codeReviewContext` through
            // `resolved` is what makes the cross-cycle cache actually persist (cycles ≥2 reuse it, no re-run).
            let codeReviewContext = state.codeReviewContext ?? '';

            // ── Step 2b — Anti-stagnation indicator ──
            // Warn at the penultimate cycle so the operator can act before the hard cap fires next cycle.
            if (cycleNum === MAX_QA_CYCLES - 1) {
              console.warn(
                `[qa-loop] Anti-Loop Indicator: stagnant failure pattern at cycle ` +
                  `${cycleNum}/${MAX_QA_CYCLES} — escalation imminent if this cycle does not PASS.`,
              );
              appendToReport(
                reportPath,
                `⚠️ Stagnation warning: QA cycle ${cycleNum} of ${MAX_QA_CYCLES} — ` +
                  `escalation is imminent if this cycle does not PASS.`,
              );
            }

            // ── Step 2c — Static Gate (zero tokens). FAIL → DIRECT terminal HALT (no QaGate synthesized) ──
            // A missing doc section is operator/dev-owned, not LLM-fixable — routing it into qa-fix dead-ends
            // at the Step 8b empty-diff HALT, so HALT here instead.
            //
            // The `dod-json` block (state.workItemDod) is the AUTHORITATIVE structural contract: when a doc
            // declares one, its deterministicConstraints (required sections + files) are enforced. When it
            // does NOT (the common case — most docs carry no dod-json), we do NOT hard-require any doc
            // sections — the gate still enforces doc-existence (runStaticGate) and any declared requiredFiles,
            // but section structure is left to the LLM judge. An earlier fallback hard-required dev-written /
            // frontmatter-only headings (Progress Tracking / Implementation Record / Status) that minimally-
            // authored docs lack — and that don't even match the task-vs-story heading vocabularies (0/29 task
            // docs carry a `## Status` body heading; tasks use Success Criteria / Implementation Record, stories
            // use Acceptance Criteria / Dev Agent Record) — so it false-HALTed cycle-1 QA on a doc technicality.
            // [dogfood: task.1 Static Gate FAIL; review finding — fallback vocabulary mismatch]
            const fallbackConstraints = { requiredDocSections: [] as string[] };
            // A parsed WorkItemDoD (state.workItemDod) takes priority over the (now empty) fallback; relative
            // requiredFiles are resolved clone-rooted against workingDir (a false FAIL here is a direct terminal
            // HALT). See resolveStaticGateConstraints (spec'd). [task.27]
            const staticConstraints = resolveStaticGateConstraints(
              state.workItemDod,
              fallbackConstraints,
              workingDir,
            );
            const staticVerdict = runStaticGate(storyFileAbs, staticConstraints);
            if (staticVerdict.status === 'FAIL') {
              console.log(
                `[qa-loop] Static Gate FAIL (cycle ${cycleNum}): ${staticVerdict.failedCheck}`,
              );
              return (await onHaltAt(
                'qa-static-gate',
                `## QA Escalation — Cycle ${cycleNum}: Static Gate FAIL — ${staticVerdict.actionableFeedback}`,
                'FAIL',
              )) as never;
            }

            // ── Step 2d — Test Runner Gate (async; NFR9 sandbox seam). FAIL → synthesize a full QaGate ──
            // Reads package.json AND runs the suite THROUGH the sandbox (never host child_process). FAIL routes
            // the literal test output straight to qaFixAgent via the synthesized gate and skips the LLM judge +
            // mapper. SKIP (no/stub test script, or no sandbox) falls through to the judge unchanged.
            const sandbox = requestContext.get('sandbox') as WorkspaceSandbox | undefined;
            if (sandbox) {
              const pkg = await runRepoCommand(sandbox, 'cat', ['package.json']);
              const cmdStr = extractTestCommand(pkg.stdout); // null on absent/stub script
              // Run via npm so node_modules/.bin is on PATH (raw values like "vitest run" fail
              // when the binary isn't globally installed).
              const testCmd = cmdStr ? ['npm', 'test'] : undefined;
              const testVerdict = await runTestRunnerGate(
                (cmd, args) => runRepoCommand(sandbox, cmd, args), // gate spawns no host process
                testCmd,
              );
              if (testVerdict.status === 'FAIL') {
                console.log(`[qa-loop] Test Runner Gate FAIL (cycle ${cycleNum})`);
                gate = buildGateFromTestVerdict(testVerdict, cycleNum, epicId, storyId);
                skipJudge = true;
                hadDeterministicGateSignalThisCycle = true; // task.58
              }

              // ── Step 2e — Lint Gate (async; NFR9 sandbox seam). Runs the target repo's OWN lint script ──
              // The repo's lint config is the single source of truth (ADR 0003/0004) — this gate carries no
              // rules. Reuses the `pkg` read above. Only runs when the test gate did NOT already FAIL (a test
              // FAIL is already routing to qa-fix; re-linting would overwrite that gate). Advisory by default
              // (`failOnLint:false`): a FAIL is recorded but does NOT gate; a per-doc `dod-json` may set
              // `failOnLint:true` to block + route to qaFixAgent (and `lintCommandOverride` for a non-`lint`
              // script). SKIP (no lint script) falls through to the judge unchanged. [task.34]
              // task.36 — when the resolved command carries the generic `{{changed}}` token, the run is SCOPED
              // to the change's own files (base...HEAD) so blocking is safe on repos with pre-existing debt;
              // see the changed-file scoping block below for the diff + substitute + safe-degrade routing.
              if (!skipJudge) {
                const lintPolicy = resolveLintPolicy(state.workItemDod, { failOnLint: false });
                const lintScript = extractLintCommand(pkg.stdout); // null on absent script
                // Run via npm so node_modules/.bin is on PATH (raw values like "biome lint ." fail when the
                // binary isn't globally installed); an override (e.g. `["npm","run","lint:ci"]`) wins.
                const baseLintCmd =
                  lintPolicy.lintCommandOverride ??
                  (lintScript ? ['npm', 'run', 'lint'] : undefined);

                // ── task.36 — changed-file scoping ──
                // When the resolved command carries the generic `{{changed}}` token, scope the lint run to ONLY
                // the files this change touched (base...HEAD), so a repo with pre-existing lint debt can opt into
                // blocking (failOnLint:true) without FAILing on debt the change never touched. The pipeline owns
                // the base ref; the repo owns the tool (the token lives in its lintCommandOverride) — NO product
                // strings here. Repos that set no token are byte-identical to task.34 (no diff computed, whole-repo).
                // SAFE-DEGRADE: any diff failure / unresolvable base ref / over-cap changeset → run whole-repo AND
                // force advisory for that cycle (a whole-repo BLOCKING run would re-introduce the pre-existing-debt
                // FAIL this task exists to avoid). Empty changeset → SKIP the gate (nothing the change touched to lint).
                let lintCmd = baseLintCmd;
                let scopedBlockingAllowed = lintPolicy.failOnLint; // degrade flips this to advisory (false)

                if (baseLintCmd && hasChangedToken(baseLintCmd)) {
                  let changed: string[] | undefined;
                  try {
                    // Base-relative (merge-base) diff via the SAME injected sandbox seam (NFR9 — no host process).
                    // baseBranch always has a value at runtime (defaults to 'develop'), so degrade keys on the diff
                    // result, not an unset branch. [input-schema.ts]
                    const diff = await runRepoCommand(sandbox, 'git', [
                      'diff',
                      '--name-only',
                      `${state.baseBranch}...HEAD`,
                    ]);
                    if (diff.exitCode === 0) {
                      changed = changedLintFiles(diff.stdout);
                    } else {
                      console.log(
                        `[qa-loop] Lint Gate (cycle ${cycleNum}): base-relative diff exited ${diff.exitCode} ` +
                          `(base '${state.baseBranch}' unresolvable?) — running unscoped + advisory (safe-degrade).`,
                      );
                    }
                  } catch (err) {
                    console.log(
                      `[qa-loop] Lint Gate (cycle ${cycleNum}): base-relative diff threw — running unscoped + ` +
                        `advisory (safe-degrade): ${String(err)}`,
                    );
                  }

                  if (changed === undefined) {
                    // Diff unavailable → strip the token (never pass a literal `{{changed}}` to the linter), run
                    // whole-repo, force advisory.
                    lintCmd = stripChangedToken(baseLintCmd);
                    scopedBlockingAllowed = false;
                  } else {
                    const outcome = substituteChangedToken(baseLintCmd, changed);
                    switch (outcome.status) {
                      case 'substituted':
                        lintCmd = outcome.cmd;
                        console.log(
                          `[qa-loop] Lint Gate (cycle ${cycleNum}): scoped to ${outcome.fileCount} changed file(s).`,
                        );
                        break;
                      case 'empty':
                        // The change touched no files → nothing to gate → SKIP (do not run the linter).
                        lintCmd = undefined;
                        console.log(
                          `[qa-loop] Lint Gate (cycle ${cycleNum}): empty changeset (${state.baseBranch}...HEAD) — SKIP.`,
                        );
                        break;
                      case 'over-cap':
                        // Too many files to expand on the command line safely → unscoped + advisory (Risk #2).
                        lintCmd = stripChangedToken(baseLintCmd);
                        scopedBlockingAllowed = false;
                        console.log(
                          `[qa-loop] Lint Gate (cycle ${cycleNum}): changed set ${outcome.fileCount} > cap ` +
                            `${DEFAULT_CHANGED_FILE_CAP} — running unscoped + advisory (safe-degrade).`,
                        );
                        break;
                      case 'no-token':
                        break; // unreachable — guarded by hasChangedToken above
                    }
                  }
                }

                if (lintCmd) {
                  const lintVerdict = await runLintGate(
                    (cmd, args) => runRepoCommand(sandbox, cmd, args), // gate spawns no host process
                    lintCmd,
                  );
                  if (lintVerdict.status === 'FAIL') {
                    hadDeterministicGateSignalThisCycle = true; // task.58 — blocking OR advisory is a signal
                    if (scopedBlockingAllowed) {
                      console.log(`[qa-loop] Lint Gate FAIL (cycle ${cycleNum}) — blocking`);
                      gate = buildGateFromLintVerdict(lintVerdict, cycleNum, epicId, storyId);
                      skipJudge = true;
                    } else {
                      console.log(
                        `[qa-loop] Lint Gate FAIL (cycle ${cycleNum}) — advisory (not gating)`,
                      );
                      appendToReport(
                        reportPath,
                        `Lint Gate FAIL (advisory) — the target repo's linter reported violations; ` +
                          `run its lint script to see them. Set failOnLint:true in the doc's dod-json to block.`,
                      );
                    }
                  }
                }
              }

              // ── Step 2f — Format Gate (task.56; async; NFR9 sandbox seam). Self-healing sibling of the Lint
              // Gate: runs the target repo's OWN format:check, and on failure runs its format:write + re-checks
              // ONCE. HEALED → commit the SOURCE formatting diff into this cycle (excluding the work-item dir,
              // task.18/task.51) so format:check is green at the PR. Residual FAIL is advisory by default
              // (record-only); a doc's dod-json may set failOnFormat:true to block + route to qaFixAgent. Reuses
              // the `pkg` read above. Only runs when no prior gate FAILed (mirrors the Lint Gate guard — a prior
              // FAIL is already routing to qa-fix, and re-formatting would not change that routing). [task.56]
              if (!skipJudge) {
                const fmtRunner = (cmd: string, args: string[]) =>
                  runRepoCommand(sandbox, cmd, args);
                const { check: fmtCheck, write: fmtWrite } = await resolveFormatCommands(
                  fmtRunner,
                  pkg.stdout,
                );
                const fmtVerdict = await runFormatGate(fmtRunner, fmtCheck, fmtWrite);

                if (fmtVerdict.status === 'HEALED') {
                  console.log(
                    `[qa-loop] Format Gate HEALED (cycle ${cycleNum}) — committing source formatting diff (work-item dir excluded)`,
                  );
                  const fmtCredential = requestContext.get('gitCredential') as
                    | GitCredential
                    | undefined;
                  // Stage everything the formatter rewrote EXCEPT the work-item dir + report + vendored trees,
                  // then commit it as its own `style(...)` commit so format:check is green at the PR.
                  // `stageFormatHeal` returns false (skip the commit) when nothing was staged — e.g. the only
                  // diff was inside the excluded work-item dir — so `commitAndPush`'s empty-stage throw is never
                  // reached. The commit/push is wrapped: the auto-heal is a best-effort convenience, so a
                  // transient push failure mid-cycle degrades to advisory (record + continue) rather than
                  // aborting an otherwise-green QA cycle. [task.56 QA STY-2]
                  const fmtStaged = await stageFormatHeal({
                    workingDir,
                    workItemDir: state.workItemDir ?? state.storyDir,
                    reportPath,
                  });
                  let fmtCommitted = false;
                  if (fmtStaged) {
                    try {
                      const { commitHash: fmtHash, pushed: fmtPushed } = await commitAndPush({
                        workingDir,
                        message: buildCommitMessage({
                          type: 'style',
                          scope: workItemCommitScope({ kind: workItemKind, epicId, storyId }),
                          description: `auto-format via Format Gate (cycle ${cycleNum})`,
                        }),
                        branch: state.storyBranch ?? '',
                        credential: fmtCredential,
                        dryRun: false,
                      });
                      fmtCommitted = true;
                      if (reportPath)
                        appendGitLedgerRow({
                          reportPath,
                          stage: 'format-heal',
                          cycle: cycleNum,
                          commitHash: fmtHash,
                          pushed: fmtPushed,
                        });
                    } catch (err) {
                      console.warn(
                        `[qa-loop] Format Gate HEALED but the format-heal commit/push failed (cycle ${cycleNum}) — advisory, continuing: ${String(err)}`,
                      );
                      appendToReport(
                        reportPath,
                        `Format Gate HEALED (cycle ${cycleNum}) — auto-formatted, but the format-heal commit/push FAILED (advisory, cycle not aborted): ${String(err)}`,
                      );
                    }
                  }
                  if (fmtCommitted) {
                    appendToReport(
                      reportPath,
                      `Format Gate HEALED (cycle ${cycleNum}) — ran the repo formatter; committed the source ` +
                        `formatting diff (work-item + vendored dirs excluded) so format:check is green at the PR.`,
                    );
                  } else if (!fmtStaged) {
                    appendToReport(
                      reportPath,
                      `Format Gate HEALED (cycle ${cycleNum}) — ran the repo formatter; nothing to commit ` +
                        `(the only changes were inside the excluded work-item/vendored dirs).`,
                    );
                  }
                } else if (fmtVerdict.status === 'FAIL') {
                  hadDeterministicGateSignalThisCycle = true; // task.58 — residual format FAIL is a signal
                  const formatPolicy = resolveFormatPolicy(state.workItemDod, {
                    failOnFormat: false,
                  });
                  if (formatPolicy.failOnFormat) {
                    console.log(`[qa-loop] Format Gate FAIL (cycle ${cycleNum}) — blocking`);
                    gate = buildGateFromFormatVerdict(fmtVerdict, cycleNum, epicId, storyId);
                    skipJudge = true;
                  } else {
                    console.log(
                      `[qa-loop] Format Gate FAIL (cycle ${cycleNum}) — advisory (not gating)`,
                    );
                    appendToReport(
                      reportPath,
                      `Format Gate FAIL (advisory) — format:check failed and the repo formatter could not ` +
                        `auto-fix it. Set failOnFormat:true in the doc's dod-json to block.`,
                    );
                  }
                }
              }
            }

            // ── Step 3 (mapper + LLM judge + qa-gate suspend) — GUARDED: only when no pre-judge gate FAILed ──
            if (!skipJudge) {
              // ── task.40: diff-level code review (advisory by default; opt-in blocking below) ──
              // Runs ONLY in standard mode (shouldRunCodeReview) and only on cycle 1, or when the cached
              // context is absent after a resume — cycles 2+ reuse state.codeReviewContext, avoiding a
              // redundant agent call (mirrors the mapperContext caching). Scopes to the change's OWN files via
              // the SAME lint-scope seam (base...HEAD + changedLintFiles + DEFAULT_CHANGED_FILE_CAP). Pure
              // reasoning node — the diff is injected as content (ADR 0001). The deterministic static/test/lint
              // gates above are untouched; this is an LLM-judge extension inside the !skipJudge path, NEVER a
              // deterministic gate. Every failure path is non-fatal — a diff/agent error logs and skips so code
              // review never breaks the QA cycle (advisory-first, like the Lint Gate). [task.40 Phase 3]
              // `codeReviewContext` is hoisted to first-pass scope (above) so it threads into `resolved` and
              // the continue-path setState — that is what persists the cache across cycles. Here we only read
              // and (on a fresh run) update it.
              // `codeReviewOut` holds ONLY this cycle's fresh findings — it is deliberately NOT seeded from a
              // persisted field. task.40 REL-1: the cached summary (codeReviewContext) still informs the judge
              // preamble on cycles ≥2 (cost optimization preserved), but the DETERMINISTIC blocking append below
              // must act only on FRESH evidence — findings produced against THIS cycle's diff. Code review reads
              // the diff (unlike the document-anchored mapper), and the diff changes after each qa-fix; reusing a
              // cached cycle-1 finding would re-block an already-fixed bug and never converge. `codeReviewOut`
              // stays undefined on a cache-reuse cycle, so the blocking guard naturally skips it.
              let codeReviewOut: QaCodeReviewOutput | undefined;
              let codeReviewRanThisCycle = false;
              // task.50: re-review on fix cycles. The prior cycle's qa-fix may have changed code; if so, re-run
              // the reviewer scoped to THAT change set so the review→fix loop closes (cycle-1-only review would
              // cache stale findings forever). `priorFiles` is the prior qa-fix `filesModified`, persisted in
              // state below; `priorQaFixChangedCode` is the cycle-≥2 re-review trigger.
              const priorFiles = cycleNum >= 2 ? (state.priorQaFixFilesModified ?? []) : [];
              const priorQaFixChangedCode = priorFiles.length > 0;
              if (
                sandbox &&
                shouldRunCodeReview(state) &&
                (cycleNum === 1 || !codeReviewContext || priorQaFixChangedCode)
              ) {
                try {
                  const diffNames = await runRepoCommand(sandbox, 'git', [
                    'diff',
                    '--name-only',
                    `${state.baseBranch}...HEAD`,
                  ]);
                  const changed =
                    diffNames.exitCode === 0 ? changedLintFiles(diffNames.stdout) : [];
                  // Cycle 1 reviews the full base...HEAD diff. On cycle ≥2, scope to the prior qa-fix files
                  // intersected with the changed set, mirroring cycle 1's own direct-file-list pattern (NOT
                  // buildDiffPathspecs). Over-cap is a skip guard (as in cycle 1), never a slice.
                  let scoped = changed;
                  if (cycleNum >= 2 && priorFiles.length > 0) {
                    const priorSet = new Set(priorFiles);
                    scoped = changed.filter((f) => priorSet.has(f));
                  }
                  if (scoped.length > 0 && scoped.length <= DEFAULT_CHANGED_FILE_CAP) {
                    const patch = await runRepoCommand(sandbox, 'git', [
                      'diff',
                      `${state.baseBranch}...HEAD`,
                      '--',
                      ...scoped,
                    ]);
                    // task.96 — bounded transport-retry ABOVE the seam; an exhausted transport error
                    // propagates to the execute boundary catch (→ graceful `infra-error` terminal).
                    codeReviewOut = await generateStructuredResilient(
                      () =>
                        qaCodeReviewAgent.generate(
                          `Review this diff for correctness bugs and cleanups.\n\n${patch.stdout}`,
                          withToolCallRepair({
                            requestContext,
                            structuredOutput: jsonStructuredOutput(qaCodeReviewOutputSchema),
                          }),
                        ),
                      'qa/qaCodeReviewAgent',
                      { schema: qaCodeReviewOutputSchema, requestContext },
                    );
                    codeReviewContext = serializeCodeReview(codeReviewOut);
                    codeReviewRanThisCycle = true; // fresh findings against this cycle's diff (REL-1 gate)
                    // Persist the serialized summary so cycles ≥2 skip the agent call and reuse it for the
                    // judge preamble (mirrors the mapperContext caching pattern). The raw findings are NOT
                    // persisted — they are intentionally cycle-local (REL-1: blocking acts on fresh runs only).
                    await setState({ ...state, qaCycleCount: cycleNum, codeReviewContext });
                    // Advisory always (FR16 non-blocking) — surface findings on the PR/issue + report.
                    await wireQaCodeReviewComment(trackerAdapter, undefined, {
                      issueRef: trackerIssueRef,
                      prUrl: state.prUrl,
                      cycle: cycleNum,
                      summary: codeReviewContext,
                    });
                    appendToReport(
                      reportPath,
                      `Code Review (cycle ${cycleNum}): ${codeReviewOut.findings.length} finding(s)` +
                        `${codeReviewOut.truncated_count > 0 ? ` (+${codeReviewOut.truncated_count} truncated)` : ''}`,
                    );
                  } else if (scoped.length > DEFAULT_CHANGED_FILE_CAP) {
                    console.log(
                      `[qa-loop] Code Review (cycle ${cycleNum}): changed set ${scoped.length} > cap ` +
                        `${DEFAULT_CHANGED_FILE_CAP} — skipped (too large to review in one pass).`,
                    );
                  }
                  // scoped.length === 0 (cycle ≥2 with no prior-file overlap, or empty diff) ⇒ skip re-review
                  // this cycle: codeReviewRanThisCycle stays false, cache (codeReviewContext) stays advisory.
                  // REL-1 preserved — never invent findings, never gate on a skipped cycle.
                } catch (err) {
                  // Non-fatal: code review is advisory infrastructure, never a gate — log and continue.
                  console.log(
                    `[qa-loop] Code Review (cycle ${cycleNum}) skipped — diff/agent error: ${String(err)}`,
                  );
                }
              }

              // ── Story 10.5: lite-mode routing (FR17) — sits between step 2 and step 3 ──
              // Read the routing signals from `state` (NOT inputData — this step is re-entered by .dountil and
              // its inputData is the loop body's own output). `workingDir` and `storyText` are already in scope.
              const {
                pipelineMode,
                hasSuccessCriteriaTable,
                acCount,
                mapperContext: existingMapperCtx,
              } = state;
              const runMapper = shouldRunTraceabilityMapper({
                pipelineMode,
                hasSuccessCriteriaTable,
                acCount,
              });

              let qaStoryPromptPreamble = '';

              if (runMapper) {
                // Run the mapper only on cycle 1 (or if context is absent after a resume); cycles 2+ reuse the
                // serialized coverage summary persisted to state, avoiding a redundant agent call per cycle.
                let contextStr = existingMapperCtx ?? '';
                if (cycleNum === 1 || !contextStr) {
                  // Reuse the already-read `storyText` (never re-read / re-join repoRoot onto resolvedStoryFile).
                  // ADR 0001: the step decides whether to run the mapper; the agent is called via .generate() only.
                  const mapOut: TraceabilityMapOutput = await generateStructuredResilient(
                    () =>
                      traceabilityMapperAgent.generate(
                        `Map each acceptance criterion to its code/test coverage.\n\n` +
                          `Story:\n${storyText}\n\nWorking directory: ${workingDir}`,
                        withToolCallRepair({
                          requestContext,
                          structuredOutput: jsonStructuredOutput(traceabilityMapOutputSchema),
                        }),
                      ),
                    'qa/traceabilityMapperAgent',
                    { schema: traceabilityMapOutputSchema, requestContext },
                  );
                  contextStr =
                    `[Traceability Coverage — ${mapOut.uncoveredCount} uncovered AC(s)]\n` +
                    mapOut.mappings
                      .map(
                        (m) =>
                          `AC ${m.ac}: ${m.covered ? 'covered' : 'UNCOVERED'} — ${m.evidence.join(', ') || 'no evidence'}`,
                      )
                      .join('\n');
                  // Persist so cycles 2+ skip the mapper call — spread `...state` (existing setState pattern).
                  await setState({ ...state, qaCycleCount: cycleNum, mapperContext: contextStr });
                }
                qaStoryPromptPreamble = `${contextStr}\n\n`;
              } else if (pipelineMode === 'lite') {
                // Lite mode: prepend the direct-tools-only directive (FR17 / FR19). The mapper check is
                // evaluated first, so this directive is never sent to a run that has coverage context.
                qaStoryPromptPreamble =
                  '[Lite Mode: direct tools only — skip cross-file traceability analysis]\n\n';
              }
              // Standard mode with ≤2 ACs / no AC section: no preamble — the standard prompt is unchanged.
              // ── end Story 10.5 ──

              // task.40 — prepend the code-review findings summary to the judge preamble so the document-
              // anchored judge sees the diff-level findings it structurally cannot derive itself. Empty when
              // code review did not run (lite mode / no diff / error) ⇒ preamble byte-identical to HEAD.
              if (codeReviewContext) {
                qaStoryPromptPreamble = `${codeReviewContext}\n\n${qaStoryPromptPreamble}`;
              }

              // task.98 — render the cross-cycle decision ledger on cycle ≥ 2 so the judge sees its prior
              // verdicts + the anti-relitigation instruction (prepended LAST → sits at the very top of the
              // preamble). This is the input-contract change that addresses the trigger-run ping-pong: pinned
              // temperature:0 (task.87) cannot help because each cycle's INPUT differs — the ledger makes the
              // prior adjudications part of that input. The loop body is SHARED (createQaLoopBodyStep), so this
              // reaches both qaStoryAgent (story) and qaTaskAgent (task) — parity is automatic.
              if (cycleNum > 1 && (state.qaDecisionLedger?.length ?? 0) > 0) {
                qaStoryPromptPreamble = `${renderDecisionLedger(state.qaDecisionLedger)}\n\n${qaStoryPromptPreamble}`;
              }

              // ── task.83 — pre-judge format pass: format the pipeline's OWN generated artifacts (work-item
              // dir) IMMEDIATELY before the LLM judge runs its live `format:check`, so the judge never sees an
              // unformatted impl report. The QA loop appends stage-transition rows to the report throughout the
              // cycle (`appendStageTransition` via appendToReport/appendQaCycleLog) AND the Format Gate above
              // (~L850-941) both re-formats the whole tree on HEAL and then appends further rows — leaving the
              // report unformatted markdown by the time the judge assesses the workspace. With `.prettierignore`
              // Mode A (task.53) re-including artifact globs, the judge's whole-tree `format:check` then flags
              // that self-authored artifact → a deterministic format-only CONCERNS → `concerns-unfixable` at
              // cycle 1 (task.83 root cause). Placement is AFTER every pre-judge report append (the plan's
              // ~L643 spot is re-dirtied by the Format Gate's own appends) and BEFORE the judge — the exact
              // mirror of the task.81 finalise-time pass (finalise-step.ts). Reuses the task.51 seam; best-
              // effort / no-op without a sandbox or a detected formatter. The existing post-judge call (~L1490)
              // is the distinct qa-fix pre-commit pass and is retained. [task.83 Phase 2]
              await formatGeneratedArtifacts({
                workItemDirAbs: storyDirAbs,
                workingDir,
                run: sandbox ? (cmd, args) => runRepoCommand(sandbox, cmd, args) : null,
              });

              // task.99 SC4 — live observability (no-op unless QA_LEDGER_DEBUG_DIR is set → production
              // byte-unchanged). Captures the exact per-cycle judge PREAMBLE so a live oscillation run can
              // CONFIRM end-to-end that the decision ledger is threaded into the cycle-≥2 judge context —
              // the emergent behaviour the Tier-1 harness proves deterministically. [task.99 SC4]
              // task.108 (A12) — additionally gated behind an explicit debug-build flag (inert when
              // NODE_ENV === 'production') so the seam is unambiguously off in a production build even if
              // QA_LEDGER_DEBUG_DIR is set; the sole consumer is the task.99 dev/test harness. See
              // ./ledger-debug-gate.ts. `ledgerDebugDir` is undefined unless BOTH the dir and the flag are on.
              const ledgerDebugDir = resolveLedgerDebugCaptureDir(
                process.env.QA_LEDGER_DEBUG_DIR,
                process.env.NODE_ENV,
              );
              if (ledgerDebugDir) {
                try {
                  mkdirSync(ledgerDebugDir, { recursive: true });
                  writeFileSync(
                    path.join(ledgerDebugDir, `judge-preamble.cycle-${cycleNum}.txt`),
                    qaStoryPromptPreamble || '(empty preamble — no prior ledger)',
                    'utf8',
                  );
                } catch {
                  /* best-effort observability — never affects the run */
                }
              }

              // ── Step 3 — invoke qaStoryAgent (Story 10.5: preamble prepended) ──
              // task.96 — the qaStoryAgent call is the exact site that crashed the 2026-07-10 dogfood run
              // (ETIMEDOUT burst mid-QA-cycle-3). Bounded transport-retry above the seam; exhaustion
              // degrades to the `infra-error` terminal via the execute boundary catch.
              const out = await generateStructuredResilient(
                () =>
                  qaStoryAgent.generate(
                    `${qaStoryPromptPreamble}Review the implemented story for a QA gate decision (cycle ${cycleNum}` +
                      `${cycleNum > 1 ? '; this is a re-review after a prior qa-fix pass' : ''}).\n\n${storyText}`,
                    withToolCallRepair({
                      requestContext,
                      // Tool-using agent — budget for the tool loop AND the final structured emission. [dogfood debug]
                      maxSteps: 50,
                      // task.87 — pin greedy decoding on the acceptance-gating judge to cut its run-to-run
                      // PASS↔CONCERNS sampling variance (the reliability ceiling; task.80→86 lineage). This is
                      // the SINGLE qaStoryAgent invocation, so pinning here covers the whole gate path;
                      // `modelSettings` is a per-call `.generate()` option (not an Agent constructor field in
                      // @mastra/core 1.45) and is preserved by withToolCallRepair's passthrough. Applies across
                      // the review tier's model-fallback chain but ONLY to this judge call — reviewAgent /
                      // finaliseAgent / qaTaskAgent are untouched. Before/after flip-rate measured by
                      // scripts/e2e/judge-replay.ts → docs/testing/gate-determinism-study.md. [qaStoryAgent NOTE 4]
                      modelSettings: { temperature: 0 },
                      structuredOutput: jsonStructuredOutput(qaAgentOutputSchema),
                      // task.79 — correlate sampled observer-scorer rows to this pipeline run via
                      // `memory.resource` (the modern agent path ignores a top-level `resourceId:`). `thread`
                      // is required by the type; passing runId there is harmless (no Memory store → warn +
                      // skip). See the review-step call site for the full rationale.
                      memory: { resource: runId, thread: runId },
                    }),
                  ),
                'qa/qaStoryAgent',
                { schema: qaAgentOutputSchema, requestContext },
              );
              gate = out.gate;

              // ── task.40 — opt-in deterministic blocking (after the judge, before the qa-gate suspend) ──
              // When the doc sets `codeReviewBlocking`, append each HIGH-CONFIDENCE correctness bug
              // (mapCodeReviewToTopIssues filters to category:'bug' + confidence:'high' only) to the gate's
              // top_issues as a `CR-{cycle}-{n}` entry; the unchanged isQaGateExit router then sees the
              // non-empty top_issues and routes to qaFix. Cleanups / non-high-confidence findings NEVER block —
              // they stay advisory (surfaced above). A bumped reliability NFR FAIL records the cause. Absent
              // task.50 (agent-skills v0.17.1 parity): blocking-by-default via the run-level override
              // (`state.codeReviewBlocking`, default true). A per-doc `code_review_blocking: false` (or dod-json
              // `codeReviewBlocking: false`) is the escape hatch and always wins; dod-json beats frontmatter.
              const crPolicy = resolveCodeReviewPolicy(state.workItemDod, {
                runLevelDefault: state.codeReviewBlocking ?? true,
                frontmatter: readCodeReviewBlockingFrontmatter(storyText),
              });
              // REL-1: block ONLY on a code-review run that happened this cycle (codeReviewRanThisCycle).
              // On a cache-reuse cycle the agent did not re-review the (post-fix) diff, so its stale findings
              // must not re-gate — the cached summary remains advisory (judge preamble) only.
              if (crPolicy.codeReviewBlocking && codeReviewRanThisCycle && codeReviewOut) {
                const crIssues = mapCodeReviewToTopIssues(codeReviewOut.findings, cycleNum);
                if (crIssues.length > 0) {
                  gate.top_issues.push(...crIssues);
                  gate.nfr_validation.reliability = {
                    status: 'FAIL',
                    notes: `Code-review correctness bug(s): ${crIssues.length} high-confidence finding(s)`,
                  };
                  // Drive the verdict to FAIL so the PERSISTED gate is self-consistent (a high-severity issue
                  // + reliability FAIL ⇒ FAIL by decideGate semantics) and matches the synthesized-gate
                  // precedent (buildGateFromLintVerdict / buildGateFromTestVerdict both emit gate:FAIL). The
                  // router keys on top_issues, so routing is unchanged — this only fixes the recorded verdict.
                  gate.gate = 'FAIL';
                }
              }

              // ── Story 13.8 (Task 4b) — qa-gate suspend point (after Step 3, before Step 4) ──
              // Suspend ONLY when the gate is active AND this is a genuine first pass (resumeData === undefined —
              // an on-halt resume re-running the body has resumeData set, so it falls through WITHOUT re-suspending,
              // preserving on-halt orthogonality, AC4) AND the agent produced ≥1 clarification. Persist
              // qaStoryGateDraft (reused on resume — no agent re-run) + qaResumePoint='qa-gate' (the resume
              // disambiguator) BEFORE suspending. An empty approvalGates / zero clarifications fall straight
              // through to the unchanged Step 4 — byte-behaviour-identical to HEAD (FR19/D1/IV4/AC3).
              if (qaClarGate && resumeData === undefined && out.clarifications.length > 0) {
                const suspendState: WorkItemPipelineState = {
                  ...(state as WorkItemPipelineState),
                  qaCycleCount: cycleNum,
                  qaStoryGateDraft: out.gate,
                  qaResumePoint: 'qa-gate',
                };
                await setState(suspendState);
                const qaGateResumeLabel =
                  'Answer QA gate clarifications (severity / waiver / priority) before the cycle proceeds';
                return (await suspendForApproval(
                  { state: suspendState, setState, resumeData, suspend },
                  {
                    gate: 'qa-clarifications',
                    buildPayload: () =>
                      buildQaClarificationsPayload('qa-gate', out.clarifications, {
                        gateVerdict: out.gate.gate,
                      }),
                    resumeLabel: qaGateResumeLabel,
                    // Task 31 — surface the QA gate questions on the PR/issue, keyed by the shared
                    // CLARIFICATION_REQUEST_MARKER so qa-gate and qa-fix upsert one rolling comment across
                    // the loop's re-suspends (the points are temporally separated). Non-blocking.
                    onSuspend: makeClarificationOnSuspend(
                      { prUrl: state.prUrl, issueRef: trackerIssueRef },
                      {
                        adapter: trackerAdapter,
                        postPRComment: postPRCommentHook,
                        postIssueComment: postIssueCommentHook,
                        resumeLabel: qaGateResumeLabel,
                      },
                    ),
                  },
                )) as never; // first pass — propagate the suspend sentinel
              }
            } // end if (!skipJudge) — Task 26: mapper/judge/qa-gate suspend skipped when a pre-judge gate FAILed
            // No gate / no questions / on-halt-resume re-run → fall through to Step 4 unchanged. `resolved`
            // carries the cycle-count increment for the downstream setState reads (identical to HEAD). Set on
            // BOTH paths (judge ran, or Test Runner Gate FAIL synthesized `gate`). task.40: also carry
            // `codeReviewContext` so the continue-path setState (~L1232, which spreads `resolved`) PERSISTS the
            // cache to the next cycle — otherwise it is dropped and code review re-runs every cycle.
            resolved = {
              ...(state as WorkItemPipelineState),
              qaCycleCount: cycleNum,
              codeReviewContext,
            };
          }

          // task.50 — the files THIS cycle's qa-fix changed, persisted into state below so the NEXT cycle's
          // code-review run-condition re-reviews them (scoped). Stays [] on a qa-fix resume (the fix ran on the
          // first pass; its file list is not available here) ⇒ safe-degrade: next cycle skips the scoped
          // re-review rather than inventing one.
          let qaFixFilesModified: string[] = [];
          // ════════════ Steps 4–8 — skipped on a qa-fix resume (the fix already ran on the first pass) ════════════
          if (!skipToCommit) {
            // task.55 — persist the gate the moment we enter the verdict-consuming body, BEFORE the Step 4
            // truncated-findings / Step 5 gate-exit / Step 8 qa-fix `onHaltAt` returns can fire. Idempotent.
            persistGateOnce(cycleNum);
            // ── Task 3 (F2) — deterministic bug-report side-effect (ADR 0001 inv. 2: file I/O is the step's,
            // the qaStoryAgent stays a pure reasoning node). ID-keyed upsert (marker = top_issue.id) so the
            // per-cycle re-review / resume re-entry updates one file per issue rather than duplicating (inv. 4).
            // HIGH/MEDIUM only; LOW stays in the gate/QA report. Placed inside `!skipToCommit` (a qa-fix resume
            // jumps straight to commit and must NOT re-create) and BEFORE the Step 4 truncated / Step 5 exit
            // returns, so a WAIVED-with-issues exit or a truncated halt still leaves the bug trail on disk.
            upsertBugReports({
              storyDirAbs,
              kind: workItemKind, // task.44 — task bug files become task.{id}.bug.*.md (was story..{id}.bug.*)
              epic: epicId,
              story: storyId,
              issues: gate.top_issues,
            });

            // ── Task 15 (Phase 2) — per-cycle gate-result comment (distinct marker per cycle). Posted on
            // every gate-producing pass (incl. the PASS/WAIVED exit cycle below) so the audit trail records
            // the verdict for each cycle. Skipped on a qa-fix resume (skipToCommit) — that cycle's gate
            // comment was already posted on its first pass. Non-blocking. [Source: task.15 Phase 2]
            await wireQaCycleComment(trackerAdapter, undefined, {
              issueRef: trackerIssueRef,
              prUrl: state.prUrl,
              cycle: cycleNum,
              gate: gate.gate,
              summary: gate.top_issues
                .slice(0, 3)
                .map((i) => `- [${i.severity}] ${i.id}: ${i.finding}`)
                .join('\n'),
            });

            // ── Step 4 — truncated-findings check (in-memory test output; NO scratch file) ──
            const testOutput = await runRepoTests(requestContext);
            const triageOut = await generateStructuredResilient(
              () =>
                testTriageAgent.generate(
                  testOutput,
                  withToolCallRepair({
                    requestContext,
                    structuredOutput: jsonStructuredOutput(testTriageOutputSchema),
                  }),
                ),
              'qa/testTriageAgent',
              { schema: testTriageOutputSchema, requestContext },
            );
            if (triageOut.truncated_count > 0) {
              // lastQaGate kept within its documented domain (gate verdict, not 'TRUNCATED'). [O3]
              return (await onHaltAt(
                'qa-truncated',
                `## QA Escalation — Cycle ${cycleNum}: findings truncated (${triageOut.truncated_count} issues exceed one-pass capacity)`,
                gate.gate,
              )) as never;
            }

            // ── Step 5 — gate-exit check (R3-19): PASS+empty OR WAIVED+documented → successful exit ──
            // WAIVED-aware: on a qa-gate resume `gate` is applyWaiverDecision(draft, resumeData), so a granted
            // attributable waiver exits the loop here via the unchanged isQaGateExit (AC2/IV1).
            if (isQaGateExit(gate)) {
              persistGateOnce(cycleNum); // task.55 — idempotent (already persisted on block entry)
              appendQaCycleLog(reportPath, cycleNum, gate.gate, gate.top_issues.length, 'exit');
              await setState({
                ...resolved,
                qaCycleCount: cycleNum,
                qaHalted: true,
                lastQaGate: gate.gate,
                // task.86 — distilled reason alongside lastQaGate (never diverges); cosmetic single-sourced.
                terminalGateReason: distilGateReason(gate, isNonActionableConcerns(gate)),
                ...withStageEvent(resolved, 'qa-loop-body', {
                  detail: `gate=${gate.gate} cycle=${cycleNum}`,
                  tokensTotal: readRunTokenUsage(requestContext).totalTokens,
                }),
              });
              return { qaCycleCount: cycleNum, qaHalted: true, lastQaGate: gate.gate };
            }

            // ── Step 5a (task.98) — early-accept: PASS + all-low residuals → accepted, residuals advisory ──
            // The judge accepted the tree (gate=PASS) and left only advisory low-severity polish. Routing
            // that to qa-fix produced the trigger-run churn (dogfood 2026-07-10 run3, syntact-dogfood PR #67:
            // 4 extra cycles / ~1.54M tokens after a score-100 PASS, one of which introduced a regression a
            // later cycle had to remove). Exit as accepted — the SAME shape as Step 5 — recording the residual
            // lows as advisory (they are already in the persisted gate YAML `top_issues`). Blocking signals
            // can NEVER reach here: high-confidence code-review findings already drove `gate.gate='FAIL'` above
            // (task.40/50) and deterministic Static/Test/Lint/Format gate failures never yield PASS — so a
            // cycle-4-style genuine regression is still caught. NO `resumeData === undefined` guard: like Step 5
            // (a granted waiver exits through it on resume), an EXIT check must mirror Step 5's resume semantics,
            // NOT the task.83 Step-5b re-eval first-pass guard (different semantics — re-eval, not exit). The
            // escape hatch `qa_early_accept: false` (per-doc / dod-json) disables this and restores strict
            // PASS+zero-issue exit. Legibility (review.1 O2 reconciliation): `terminalGateReason` is the task.86
            // STRUCTURED observability object (not a free string), so the distinct early-accept marker lives in
            // (a) the `early-accept` cycle-log disposition, (b) the stage-event `early-accept residualLow=N`
            // detail, and (c) the reason roll-up itself — issueCount>0 + severities:{low:N} distinguishes it
            // from a plain PASS exit (Step 5, issueCount 0).
            // Resolve the early-accept escape hatch here (Step 5a's scope) — same precedence as the CR
            // policy: dod-json → frontmatter (`qa_early_accept: false`) → run-level default `true`.
            const earlyAcceptPolicy = resolveQaEarlyAcceptPolicy(state.workItemDod, {
              runLevelDefault: state.qaEarlyAccept ?? true,
              frontmatter: readQaEarlyAcceptFrontmatter(storyText),
            });
            if (earlyAcceptPolicy.enabled && isQaGateEarlyAccept(gate)) {
              persistGateOnce(cycleNum); // idempotent (already persisted on block entry)
              appendQaCycleLog(
                reportPath,
                cycleNum,
                gate.gate,
                gate.top_issues.length,
                'early-accept',
              );
              await setState({
                ...resolved,
                qaCycleCount: cycleNum,
                qaHalted: true,
                lastQaGate: gate.gate,
                // Mirror Step 5's reason exactly: distilGateReason(gate, isNonActionableConcerns(gate)) —
                // for a PASS gate the cosmetic flag is false; the roll-up carries the low residuals.
                terminalGateReason: distilGateReason(gate, isNonActionableConcerns(gate)),
                ...withStageEvent(resolved, 'qa-loop-body', {
                  detail: `gate=${gate.gate} cycle=${cycleNum} early-accept residualLow=${gate.top_issues.length}`,
                  tokensTotal: readRunTokenUsage(requestContext).totalTokens,
                }),
              });
              return { qaCycleCount: cycleNum, qaHalted: true, lastQaGate: gate.gate };
            }

            // ── Step 5b (task.83) — generated-artifact format-only CONCERNS → re-evaluate, don't terminate ──
            // Belt-and-braces behind the Step-3 pre-judge format pass. In the common case that pass cleans the
            // report before the judge, so this never fires. If a residual CONCERNS survives whose issues are
            // ALL about the *formatting* of the pipeline's OWN generated artifacts (impl report / gate / qa /
            // review / bug / dod — via `isGeneratedArtifact`), the verdict was formed against a tree the pass
            // has since cleaned. Routing it to the Step-6 non-actionable escape or the Step-8b empty-diff HALT
            // would brand it `concerns-unfixable` at cycle 1 — a self-inflicted non-acceptance on a self-
            // authored artifact (task.83 root cause). Instead continue the loop: the next cycle's pre-judge pass
            // + judge re-assess the freshly-formatted tree and PASS. Bounded by MAX_QA_CYCLES — a genuinely
            // unformattable case (no sandbox / detected formatter) still terminates via the cap, not a false
            // cycle-1 unfixable. Strictly scoped to generated-artifact globs; a consumer-source format failure
            // does NOT match (`isGeneratedArtifactFormatConcern` requires every named file to be an artifact)
            // and stays terminal exactly as before. First-pass only (`resumeData === undefined`), mirroring the
            // Step-6 escape's resume guard. [task.83 Phase 3; risk R2 — leniency scoped to isGeneratedArtifact.]
            if (
              resumeData === undefined &&
              cycleNum < MAX_QA_CYCLES &&
              isGeneratedArtifactFormatConcern(gate, isGeneratedArtifact)
            ) {
              appendQaCycleLog(reportPath, cycleNum, gate.gate, gate.top_issues.length, 'continue');
              await setState({
                ...resolved,
                qaCycleCount: cycleNum,
                lastQaGate: gate.gate,
                // task.86 — keep the reason fresh on the continue path too (alongside lastQaGate).
                terminalGateReason: distilGateReason(gate, isNonActionableConcerns(gate)),
                qaHalted: false,
                // Parity with the Step-12 continue path: this cycle ran no qa-fix, so carry the empty
                // `qaFixFilesModified` (not a stale prior value) into the next cycle's code-review scope.
                priorQaFixFilesModified: qaFixFilesModified,
                // task.98 — record this cycle's verdict in the decision ledger; no qa-fix ran here.
                qaDecisionLedger: appendQaLedgerEntry(
                  state.qaDecisionLedger,
                  buildQaLedgerEntry(cycleNum, gate, 'no qa-fix (task.83 format re-eval)'),
                ),
                ...withStageEvent(resolved, 'qa-loop-body', {
                  detail: `gate=${gate.gate} cycle=${cycleNum} task83-format-reeval`,
                  tokensTotal: readRunTokenUsage(requestContext).totalTokens,
                }),
              });
              return { qaCycleCount: cycleNum, qaHalted: false, lastQaGate: gate.gate };
            }

            // ── Step 6 (task.58) — non-actionable advisory CONCERNS escape ──
            // A judge CONCERNS whose top_issues are ALL low-severity, non-dev-owned, non-code-edit (or empty)
            // carries nothing qaFixAgent can act on: routing it to qa-fix yields a no-op diff that dead-ends at
            // the generic Step-8b `qa-empty-diff` "unfixable" HALT (task.39 F-QA1). Route it instead to the
            // DISTINCT, legible `concerns-unfixable` terminal so the runner (run-outcome.ts) names the cause.
            // The third definitional condition — "all deterministic gates PASS/SKIP this cycle" — is enforced
            // HERE via `hadDeterministicGateSignalThisCycle` (the pure predicate cannot see gate state): a
            // blocking Static/Test/Lint/Format FAIL already drove gate.gate to 'FAIL' (or HALTed) and never
            // reaches a CONCERNS verdict, while an ADVISORY lint/format FAIL leaves the judge's CONCERNS intact
            // yet IS a real dev-actionable signal — so such a cycle keeps routing to qa-fix (no QA weakening).
            // The gate was already persisted on entry to this block (persistGateOnce ~L1185), so finalise/audit
            // still find the `.gate.*.yml`. [task.58 Phase 2 (Option B); review.1 I1/I2; review.2 §6]
            //
            // `resumeData === undefined` (first-pass only): the deterministic gates run only on a genuine
            // first pass. On a qa-clarifications qa-gate RESUME they do NOT re-run, so the in-memory
            // `hadDeterministicGateSignalThisCycle` flag would falsely read `false` and an advisory-signal
            // CONCERNS could wrongly escape. Restricting the escape to the first pass keeps it correct without
            // threading the bit through suspend/resume state; a resumed cycle conservatively routes to qa-fix.
            // (Autonomous no-gate runs — this task's target — always have `resumeData === undefined` here, so
            // the escape fires as designed.) [task.58 review.3 CR-1]
            if (
              resumeData === undefined &&
              isNonActionableConcerns(gate) &&
              !hadDeterministicGateSignalThisCycle
            ) {
              appendQaCycleLog(reportPath, cycleNum, gate.gate, gate.top_issues.length, 'exit');
              return (await onHaltAt(
                'qa-concerns-unfixable',
                `## QA — Cycle ${cycleNum}: advisory CONCERNS with no fixable issue — ` +
                  `${gate.top_issues.length} low-severity, non-dev-owned note(s); nothing qa-fix can act on.`,
                gate.gate,
                'concerns-unfixable',
              )) as never;
            }

            // ── Step 7 — status backward transition (FR9) ──
            // NOTE (task.19): the empty-diff "unfixable" HALT used to sit HERE, BEFORE qa-fix. It was
            // relocated to AFTER qa-fix (Step 8b below) — the tree is clean entering QA, so a pre-fix check
            // pre-empted legitimate cycle-1 fixes. This write dirties the work-item doc, which is why Step 8b
            // excludes the doc (+ report) from its diff (review C1).
            writeStoryStatusInProgress(storyFileAbs);

            // ── Step 8 — invoke qaFixAgent on prioritised issues ──
            // Story 13.8 (Task 5): when the qa-gate suspend resolved this cycle, `resolved.qaClarificationAnswers`
            // carries the operator's severity/priority judgement — append it so the fix reflects it. Empty/absent
            // → '' → the prompt is byte-identical to HEAD (IV4). [Source: story.13.8 AC1/Task 5]
            const sortedIssues = prioritizeIssues(gate.top_issues, gate.nfr_validation);
            const answersBlock = resolved.qaClarificationAnswers?.length
              ? `\n## QA Clarifications (operator answers)\n${resolved.qaClarificationAnswers
                  .map((a) => `- ${a.question} → ${a.answer}`)
                  .join('\n')}\n`
              : '';
            // ── Task 3 (F2) — inject open (New/Reopened) bug reports as qa-fix input #4 (qa-fix SKILL.md:71-73,
            // 386-387). Mirrors the answersBlock "append only when non-empty" idiom: no open bugs ⇒ '' ⇒ the
            // prompt is byte-identical to HEAD (IV: parity with the existing answersBlock path).
            const openBugs = openBugReports({
              storyDirAbs,
              kind: workItemKind,
              epic: epicId,
              story: storyId,
            });
            const bugBlock = openBugs.length
              ? `\n## Open Bug Reports\n${openBugs.join('\n\n---\n\n')}\n`
              : '';
            // 2 attempts (not the default 3): qa-fix mutates the workspace and is expensive, so cap retry
            // latency at a single re-run on an empty structured-output miss (same rationale as developAgent).
            const fixOut = await generateStructuredResilient(
              () =>
                qaFixAgent.generate(
                  `Apply fixes for the QA gate '${gate.gate}' (cycle ${cycleNum}). ` +
                    `Address these dev-owned issues in priority order:\n` +
                    `${sortedIssues.map((i) => `- [${i.severity}] ${i.id}: ${i.finding} → ${i.suggested_action}`).join('\n')}\n\n${storyText}${answersBlock}${bugBlock}`,
                  withToolCallRepair({
                    requestContext,
                    // Tool-heavy editor like developAgent — needs budget for the fix tool loop AND the
                    // final structured emission, else `result.object` is undefined. [Source: dogfood debug]
                    maxSteps: 50,
                    structuredOutput: jsonStructuredOutput(qaFixOutputSchema),
                  }),
                ),
              'qa/qaFixAgent',
              { attempts: 2, schema: qaFixOutputSchema, requestContext },
            );
            if (fixOut.blocker.halted) {
              return (await onHaltAt(
                'qa-fix-blocker',
                `## QA Escalation — Cycle ${cycleNum}: qa-fix blocker — ${fixOut.blocker.reason ?? 'fix structurally impossible'}`,
                gate.gate,
              )) as never;
            }
            // task.50 — record the files this fix changed so the next cycle re-reviews them (Phase 4d).
            qaFixFilesModified = fixOut.filesModified ?? [];

            // ── Story 13.8 (Task 4c) — qa-fix suspend point (after Step 8, before Step 9) ──
            // A qa-fix RESUME is handled by the top `else if (… === 'qa-fix')` branch (which skips to commit),
            // so this point is only reached on a genuine first arrival; the resumeData === undefined guard keeps
            // an on-halt resume re-run from mis-consuming its decision here. Persist qaStoryGateDraft = gate so
            // the qa-fix resume continues with the same gate, and qaResumePoint='qa-fix' to route the resume.
            if (qaClarGate && resumeData === undefined && fixOut.clarifications.length > 0) {
              const suspendState: WorkItemPipelineState = {
                ...resolved,
                qaCycleCount: cycleNum,
                qaStoryGateDraft: gate,
                qaResumePoint: 'qa-fix',
              };
              await setState(suspendState);
              const qaFixResumeLabel = 'Choose the qa-fix approach before the fix is committed';
              return (await suspendForApproval(
                { state: suspendState, setState, resumeData, suspend },
                {
                  gate: 'qa-clarifications',
                  buildPayload: () => buildQaClarificationsPayload('qa-fix', fixOut.clarifications),
                  resumeLabel: qaFixResumeLabel,
                  // Task 31 — same shared-marker upsert as the qa-gate point: qa-fix's comment replaces the
                  // qa-gate one (one rolling "current questions" comment per the marker). Non-blocking.
                  onSuspend: makeClarificationOnSuspend(
                    { prUrl: state.prUrl, issueRef: trackerIssueRef },
                    {
                      adapter: trackerAdapter,
                      postPRComment: postPRCommentHook,
                      postIssueComment: postIssueCommentHook,
                      resumeLabel: qaFixResumeLabel,
                    },
                  ),
                },
              )) as never; // first pass — propagate the suspend sentinel
            }

            // ── Step 8b — no-op-fix check AFTER qa-fix (task.19; skill parity with
            //    develop-pipeline-step-5-6-qa-loop.md:246-253) ──
            // qa-fix is the step that PRODUCES the working-tree diff; declare "unfixable" ONLY when the fix
            // itself changed nothing. Scope the diff to EXCLUDE the entire work-item directory so it reflects
            // qa-fix's edits alone. `qaFixAgent` only edits source/test files (outside the work-item dir), so
            // "any diff outside `storyDirAbs`" == "qa-fix changed something". Excluding the whole dir is a
            // SUPERSET of review C1's doc+report requirement (both live in `storyDirAbs`, and Step 7's status
            // backward-edge dirties the doc before qa-fix) AND covers the loop's other pre-qa-fix writes — the
            // bug-report files `upsertBugReports` commits in earlier cycles (:567), which would otherwise mask a
            // no-op fix on cycle ≥2. A whole-tree `hasWorkingDiff()` would always be dirty here and never fire.
            // Inside `!skipToCommit`: a qa-fix RESUME ran its fix on the first pass, so its committable diff
            // predates this point and must not be re-evaluated here (review I2).
            if (!hasWorkingDiff(workingDir, [storyDirAbs])) {
              return (await onHaltAt(
                'qa-empty-diff',
                `## QA Escalation — Cycle ${cycleNum}: qa-fix produced no changes — unfixable`,
                gate.gate,
                // task.61 F1 — "qa-fix produced no diff on a CONCERNS" is the precise unfixable condition
                // task.58 meant to name; the empty-diff site is where it actually manifests (the
                // actionable-vs-non-actionable split fires earlier, at the escape). Route it to the legible
                // `concerns-unfixable` terminal instead of the generic `halt` that finalise flattens to
                // `non-acceptance`. Acceptance is unchanged (both are non-accept); only the terminal is
                // legible. Leave FAIL / non-CONCERNS empty-diff cases on the default 'halt'.
                gate.gate === 'CONCERNS' ? 'concerns-unfixable' : 'halt',
              )) as never;
            }
          }

          // ════════════ Steps 9–12 — reached by the first-pass-after-fix AND the qa-fix-resume paths ════════════
          // task.55 — the qa-fix-RESUME path skips the `if (!skipToCommit)` block above, so persist here too
          // (before the qa-pr-diverged `onHaltAt` and the Step 11 write). Idempotent — a no-op on the
          // first-pass continue path (already persisted on entry to the Steps 4–8 block).
          persistGateOnce(cycleNum);
          // ── Step 9 — commit/push the fix, EXCLUDING the in-progress report (R3-5) ──
          // Direct commit.ts helpers (commit-step.ts / create-pr-step.ts precedent): a step cannot
          // synthesise the v1.38.0 Tool.execute ToolExecutionContext. R3-5 exclusion = the single
          // reportPath argument to stageChanges (which already excludes it by default).
          const credential = requestContext.get('gitCredential') as GitCredential | undefined;
          // task.52 (Finding C) — kind-correct commit scope (`task.{id}` / `story.{epic}.{story}`). The old
          // hardcoded `story-${epicId}.${storyId}` was story-shaped on every path, so a task (empty `epicId`
          // + bare dotted `storyId`) sanitised to `story--1`.
          const message = buildCommitMessage({
            type: 'fix',
            scope: workItemCommitScope({ kind: workItemKind, epicId, storyId }),
            description: `qa-fix cycle ${cycleNum}`,
          });
          // task.18 — opt-in allowlist: tracked mods + this work item's dir/files, never `git add -A`, so a
          // QA-fix commit can't sweep untracked loop artifacts from the per-run clone. `reportPath` still
          // excludes the in-progress report inside scope. Empty scope → prior denylist (no regression).
          const scope = [
            state.workItemDir ?? state.storyDir,
            ...(state.lastFilesModified ?? []),
          ].filter(Boolean) as string[];
          // task.51 (F1) — format the pipeline's generated artifacts (gate/bug/review/report) with the
          // consumer's formatter before the qa-fix commit so a whole-tree format gate stays green;
          // best-effort, no-op without a sandbox/formatter (NFR9 seam).
          const sbx = requestContext.get('sandbox') as WorkspaceSandbox | undefined;
          await formatGeneratedArtifacts({
            workItemDirAbs: state.workItemDir ?? state.storyDir ?? '',
            workingDir,
            run: sbx ? (cmd, args) => runRepoCommand(sbx, cmd, args) : null,
          });
          await stageChanges({ workingDir, reportPath, scope });
          // task.20 — capture the deliberately-excluded out-of-scope untracked files (was console.warn-only).
          if (scope.length > 0) {
            const excluded = await reportOutOfScopeUntracked({ workingDir, scope });
            if (reportPath)
              appendExcludedUntracked({ reportPath, stage: 'qa-fix', paths: excluded });
          }
          // task.20 — capture the per-cycle push result and write a Git Ledger row (stage `qa-fix`, this cycle).
          const { commitHash: fixCommitHash, pushed: fixPushed } = await commitAndPush({
            workingDir,
            message,
            branch: state.storyBranch ?? '',
            credential,
            dryRun: false,
          });
          if (reportPath)
            appendGitLedgerRow({
              reportPath,
              stage: 'qa-fix',
              cycle: cycleNum,
              commitHash: fixCommitHash,
              pushed: fixPushed,
            });

          // ── Task 15 (Phase 2) — per-cycle qa-fix comment (distinct marker per cycle). Reached only on the
          // continue path (a fix was committed) AND the qa-fix resume path — both committed a fix above.
          // Non-blocking; post-only. [Source: task.15 Phase 2] ──
          await wireQaFixComment(trackerAdapter, undefined, {
            issueRef: trackerIssueRef,
            prUrl: state.prUrl,
            cycle: cycleNum,
          });

          // ── Step 10 — PR-diverged check (R3-8) — deterministic direct fetch, one re-poll on null ──
          let prState = await fetchPrState(
            state.repoOwner,
            state.repoName,
            state.prUrl,
            credential,
          );
          if (!prState) {
            prState = await fetchPrState(state.repoOwner, state.repoName, state.prUrl, credential); // one re-poll
          }
          if (prState && ['MERGED', 'CLOSED'].includes(prState.toUpperCase())) {
            return (await onHaltAt(
              'qa-pr-diverged',
              `## QA Escalation — Cycle ${cycleNum}: PR diverged (${prState})`,
              gate.gate,
            )) as never;
          }
          // null/indeterminate after the re-poll → proceed optimistically as OPEN (do NOT halt — R3-8).

          // ── Step 11 — write gate file for the non-exit cycle (Resume Artifact Contract) ──
          persistGateOnce(cycleNum); // task.55 — idempotent (already persisted above); preserves the contract

          // ── Step 12 — append the QA cycle log; continue the loop ──
          appendQaCycleLog(reportPath, cycleNum, gate.gate, gate.top_issues.length, 'continue');
          await setState({
            ...resolved,
            qaCycleCount: cycleNum,
            lastQaGate: gate.gate,
            // task.86 — distilled reason alongside lastQaGate (never diverges) on the non-exit cycle write.
            terminalGateReason: distilGateReason(gate, isNonActionableConcerns(gate)),
            qaHalted: false,
            // task.50 — carry this cycle's qa-fix file list to the next cycle's code-review run-condition.
            priorQaFixFilesModified: qaFixFilesModified,
            // task.98 — record this cycle's verdict + the real qa-fix disposition in the decision ledger.
            // This is the entry that knows `qaFixFilesModified`; the next cycle's judge sees it in its
            // preamble with the anti-relitigation instruction.
            qaDecisionLedger: appendQaLedgerEntry(
              state.qaDecisionLedger,
              buildQaLedgerEntry(
                cycleNum,
                gate,
                qaFixFilesModified.length > 0
                  ? `qa-fix modified ${qaFixFilesModified.join(',')}`
                  : 'qa-fix changed no files',
              ),
            ),
            // task.73 — one stage event per QA cycle (new site). The continue path chains events across
            // cycles: the next cycle's entry state carries this event, and appends its own.
            ...withStageEvent(resolved, 'qa-loop-body', {
              detail: `gate=${gate.gate} cycle=${cycleNum}`,
              tokensTotal: readRunTokenUsage(requestContext).totalTokens,
            }),
          });

          return {
            qaCycleCount: cycleNum,
            qaHalted: false,
            lastQaGate: gate.gate,
            lastFixCommitHash: fixCommitHash,
          };
        },
        async (err, kind) => {
          // task.111 (SC2) — the shared boundary already classified `err` as an infra flake (transport OR
          // empty); anything else was rethrown inside the helper (never masked as a transient blip).
          // `cycleNum` may be unassigned if the flake hit before Step 1's counter write — fall back to the
          // entry state's count. `resolved` is `state` on the autonomous first pass.
          const cycle = state.qaCycleCount ?? 0;
          console.warn(
            `[qa-loop-body] ${kind} structured-output exhaustion — degrading to a graceful ` +
              `infra-error terminal (cycle ${cycle}): ${
                (err as { message?: unknown })?.message ?? String(err)
              }`,
          );
          // Preserve-RETURN terminal: write `terminalReason='infra-error'` (the inconclusive third class;
          // NOT in NON_ACCEPT_TERMINAL_REASONS) + best-effort partial token spend, then return a valid
          // halted output so the workflow completes `status=success`. The e2e runner's pre-gate branch and
          // `classifyRunOutcome` both read `terminalReason` and treat it as inconclusive (not accepted=false).
          // `infra-error` ⇒ preserve on cleanup (classifyCleanup only tears down bailed+deny/abort), so the
          // clone is left inspectable/recoverable.
          await setState({
            ...resolved,
            qaCycleCount: cycle,
            qaHalted: true,
            terminalReason: 'infra-error',
            tokenUsage: readRunTokenUsage(requestContext),
            ...withStageEvent(resolved, 'qa-loop-body', {
              detail: `infra-error cycle=${cycle}`,
              tokensTotal: readRunTokenUsage(requestContext).totalTokens,
            }),
          });
          return {
            qaCycleCount: cycle,
            qaHalted: true,
            lastQaGate: state.lastQaGate ?? 'NONE',
          };
        },
      );
    },
  });
