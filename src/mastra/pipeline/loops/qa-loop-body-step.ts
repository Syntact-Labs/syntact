import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import type { Agent } from '@mastra/core/agent';
import type { RequestContext } from '@mastra/core/request-context';
import { createStep } from '@mastra/core/workflows';
import type { CommandResult, WorkspaceSandbox } from '@mastra/core/workspace';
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
import { resolveLedgerDebugCaptureDir } from './ledger-debug-gate';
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

/**
 * task.115 — the result of one extracted QA-cycle phase function.
 *
 * WHY A UNION AND NOT `QaGate` (or `void`): the `execute` closure holds **7** `onHaltAt` early-returns
 * (L678, L802, L1454, L1599, L1657, L1714, L1807) and **2** suspend sentinels (the qa-gate suspend and the
 * qa-fix suspend) spread across 5 of the 12 phase units. Each is `return (await …) as never` — a return
 * from **`execute` itself**, not from a helper. A phase typed `Promise<QaGate>` (or `Promise<void>`) has
 * nowhere to put them, so an implementer would either drop them — changing terminal behavior — or throw,
 * which changes the `withStepInfraBoundary` interaction (non-infra throws are rethrown unchanged).
 * `commitPhase` is included deliberately: Steps 9–10 read like a fire-and-forget tail, but L1807's
 * `qa-pr-diverged` halt lives there. [Source: task.115 §3 (normative orchestrator); review.2 C1]
 *
 * Modelled on the in-file precedent `OnHaltOutcome` (gates/on-halt-gate-step.ts), which this step already
 * imports and consumes. `sentinel` is `unknown`, matching that precedent's `suspend: unknown` and the
 * actual return types of `onHaltAt` (`Promise<unknown>`) and `suspendForApproval`
 * (`Promise<ApprovalOutcome | unknown>`) — NOT `never`, which is uninhabitable and could not be
 * constructed at any call site.
 */
export type PhaseResult =
  /** Continue the cycle — the caller reads the gate from the threaded per-cycle state. */
  | { kind: 'gate' }
  /** An `onHaltAt(...)` result — propagate verbatim; never re-wrap or re-throw. */
  | { kind: 'halt'; sentinel: unknown }
  /** A `suspendForApproval(...)` sentinel — propagate verbatim. */
  | { kind: 'suspend'; sentinel: unknown }
  /** A budget/time-cap preserve-RETURN terminal — the caller returns this state patch. */
  | { kind: 'terminal'; statePatch: Partial<WorkItemPipelineState> };

/**
 * task.115 (Phase 2) — the per-cycle state a phase function needs, threaded explicitly instead of read
 * from the `execute` closure. Deliberately minimal here: only the fields `commitPhase` (its first
 * consumer) reads or writes. Later phases (3–5) grow this interface as each remaining unit is extracted
 * — the context is NOT built all at once up front, on purpose (task.115 §6 Phase 1 note): doing so while
 * ~1,475 lines still read/reassign the original closure locals (`gate`, `resolved`, `cycleNum`,
 * `skipToCommit`) would create two sources of truth for the same mutable state that could silently
 * diverge. This literal is constructed fresh at each call site from the live closure locals and consumed
 * synchronously, so there is no such window.
 *
 * `onHaltAt` and `persistGateOnce` are threaded as function REFERENCES, not re-derived: both are closures
 * already defined inside `execute` over the live `gate`/`resolved`/`cycleNum`/`resumeData` locals, so
 * `ctx.onHaltAt(...)` reads whatever those locals hold at call time — identical to the inline code, no
 * snapshot, no drift.
 *
 * `fixCommitHash` is the one OUTPUT field: `commitPhase` sets it (Step 9 always runs before the Step 10
 * halt check), and the still-inline Step 12 return reads it back via `ctx.fixCommitHash`.
 */
interface QaCycleContext {
  state: WorkItemPipelineState;
  setState: (state: WorkItemPipelineState) => Promise<void>;
  requestContext: RequestContext;
  reportPath: string | undefined;
  epicId: string;
  storyId: string;
  workItemKind: WorkItemKind;
  workingDir: string;
  cycleNum: number;
  gate: QaGate;
  trackerAdapter: ReturnType<typeof resolveTrackerAdapter>;
  trackerIssueRef: string;
  onHaltAt: (
    site: string,
    escalation: string,
    qaGate: string,
    terminalReason?: TerminalReason,
  ) => Promise<unknown>;
  persistGateOnce: (num: number) => void;
  /** Output — written by `commitPhase`; read by `reportTailPhase`'s Step 12 return. */
  fixCommitHash?: string;
  /**
   * task.115 (Phase 3) — `resolved` is `state` on the autonomous first pass, or the reconstructed
   * post-resume state on a qa-gate/qa-fix resume (set by the still-inline resume branches — Phase 5).
   * `reportTailPhase`'s Step 12 `setState` spreads this, not `state`, so a resume's approvalLog/
   * suspendedFor/pendingApproval clearing survives the non-exit-cycle write.
   */
  resolved: WorkItemPipelineState;
  /** The files THIS cycle's qa-fix changed (task.50) — [] on a qa-fix resume. Read by `reportTailPhase`. */
  qaFixFilesModified: string[];
  /**
   * Outputs — written by `runPreGateGuards` (unit 1), read back into the closure locals of the same name
   * immediately after the call (synchronous, no window — same idiom as `fixCommitHash`). Optional because
   * they are unset for every OTHER phase's ctx literal (e.g. `commitCtx`) and for `runPreGateGuards`'s own
   * ctx before the call completes. `storyFileAbs` doubles as an INPUT to `runStaticGatePhase` (unit 2) —
   * by the time that unit's ctx is constructed, the outer local (and thus this field) already holds
   * unit 1's output, so the read is never stale.
   */
  storyFileAbs?: string;
  storyDirAbs?: string;
  storyText?: string;
  /**
   * Output — written by `resumeQaFix` (unit 12b) only: the fix already ran on the first pass, so this
   * resume jumps straight to `commitPhase` (Step 9), bypassing `evaluateDecision`/`runQaFixPhase`
   * (units 8/9) entirely. Copied back into the closure local of the same name immediately after the
   * call, before the `if (!skipToCommit)` guard reads it.
   */
  skipToCommit?: boolean;
  /** `true` once a pre-judge deterministic gate (Test/Lint/Format FAIL) means the mapper+judge are skipped. */
  skipJudge?: boolean;
  /** Cross-cycle code-review summary cache (task.40) — threads into `resolved` once the judge region persists it. */
  codeReviewContext?: string;
  /**
   * `true` once ANY deterministic gate (Test/Lint/Format FAIL) has fired this cycle (task.58) — read by
   * the still-inline Step 5b non-actionable-CONCERNS guard. Written by `runTestGatePhase` (unit 3) and
   * `runLintGatePhase` (unit 4); the still-inline Format Gate (Step 2f) also writes it — each writer only
   * ever sets it `true`, never resets it, so write order across units never matters.
   */
  hadDeterministicGateSignalThisCycle?: boolean;
  /**
   * Output — written by `runTestGatePhase` (unit 3): the sandboxed `cat package.json` result. The original
   * inline code read `package.json` ONCE and reused it for the Test, Lint, and Format Gates; now that the
   * read lives inside this function, it is threaded back out here and copied into a `pkg` local at the
   * call site so the still-inline Lint/Format Gates (units 4-5) keep reading the SAME result instead of
   * re-invoking the sandbox command a second/third time per cycle.
   */
  pkg?: CommandResult;
  /**
   * Output — written by `runCodeReviewPhase` (unit 6): the fully-assembled judge preamble (traceability
   * mapper + code-review summary + cross-cycle decision ledger, in that prepend order). Read back into
   * the `qaStoryPromptPreamble` closure local immediately after the call and consumed by the still-inline
   * Step 3 `qaStoryAgent.generate()` invocation (unit 7, not yet extracted).
   */
  qaStoryPromptPreamble?: string;
  /**
   * Outputs — written by `runCodeReviewPhase` (unit 6): the RAW (unpersisted, task.40 REL-1) code-review
   * findings from a fresh review THIS cycle, and whether a fresh review actually ran. Read back into the
   * closure locals of the same name immediately after the call; consumed much later by the still-inline
   * task.40 deterministic-blocking check (after the judge, before the qa-gate suspend — unit 7/8
   * territory, not yet extracted). `codeReviewOut` stays `undefined` on a cache-reuse cycle.
   */
  codeReviewOut?: QaCodeReviewOutput;
  codeReviewRanThisCycle?: boolean;
  /**
   * Inputs (task.115 Phase 3, unit 7 `runJudgePhase`) — the judge agent itself (a `createQaLoopBodyStep`
   * factory parameter, not a module-level import, so it must thread through `ctx` like `testTriageAgent`
   * does NOT need to — that one stays a closure-captured factory default), the run id (for the
   * `memory: { resource, thread }` correlation option — task.79), the engine's native `suspend` primitive,
   * the live `resumeData` (read-only here — unit 7 only ever checks `=== undefined`, never reassigns it),
   * and `qaClarGate` (the Story 13.8 gate-activation flag computed once in the prologue). None of these are
   * mutated by any unit; they are pure inputs threaded through unchanged.
   */
  qaStoryAgent?: Agent;
  runId?: string;
  suspend?: (
    payload: Record<string, unknown>,
    options?: { resumeLabel?: string | string[] },
  ) => unknown;
  resumeData?: unknown;
  qaClarGate?: boolean;
  /**
   * Input (task.115 Phase 4, unit 8 `evaluateDecision`) — the test-triage agent (Step 4's truncated-
   * findings check). Threaded through `ctx` for the same reason `qaStoryAgent` is: a module-scope phase
   * function has no closure over `createQaLoopBodyStep`'s 3rd param. Unlike `qaStoryAgent`, this one DOES
   * have a module-level default (`defaultTestTriageAgent`) — the closure local still shadows it with the
   * factory-injected value (task.99), and that is what gets threaded here, byte-identical to the inline
   * call. Read-only; never mutated by this or any other unit.
   */
  testTriageAgent?: Agent;
  /**
   * Input (task.115 Phase 4, unit 9 `runQaFixPhase`) — the qa-fix agent (Step 8's `qaFixAgent.generate(...)`
   * call). Threaded through `ctx` for the same reason `qaStoryAgent` is: a module-scope phase function has
   * no closure over `createQaLoopBodyStep`'s 2nd param, and — like `qaStoryAgent`, unlike `testTriageAgent`
   * — it has no module-level default. Read-only; never mutated by this or any other unit.
   */
  qaFixAgent?: Agent;
}

/**
 * task.115 (Phase 2) — unit 10: Steps 9–10 (commit/push the qa-fix, EXCLUDING the in-progress report,
 * then the PR-diverged check). Moved verbatim from the `execute` closure; runs on BOTH the normal
 * continue path and the qa-fix-resume `skipToCommit` path — it sits outside the `if (!skipToCommit)`
 * guard in the orchestrator, exactly as it did inline.
 *
 * Returns `PhaseResult`, never `void`: Step 10's `qa-pr-diverged` halt
 * (`return (await onHaltAt(...)) as never` in the original inline code) must propagate through
 * `{ kind: 'halt', sentinel }` — a `void` signature would silently drop that terminal, which had zero
 * pre-existing test coverage before the Phase-0 characterization tests closed the gap.
 * [Source: task.115 §3, §6 Phase 2]
 */
async function commitPhase(ctx: QaCycleContext): Promise<PhaseResult> {
  ctx.persistGateOnce(ctx.cycleNum);
  // ── Step 9 — commit/push the fix, EXCLUDING the in-progress report (R3-5) ──
  // Direct commit.ts helpers (commit-step.ts / create-pr-step.ts precedent): a step cannot
  // synthesise the v1.38.0 Tool.execute ToolExecutionContext. R3-5 exclusion = the single
  // reportPath argument to stageChanges (which already excludes it by default).
  const credential = ctx.requestContext.get('gitCredential') as GitCredential | undefined;
  // task.52 (Finding C) — kind-correct commit scope (`task.{id}` / `story.{epic}.{story}`). The old
  // hardcoded `story-${epicId}.${storyId}` was story-shaped on every path, so a task (empty `epicId`
  // + bare dotted `storyId`) sanitised to `story--1`.
  const message = buildCommitMessage({
    type: 'fix',
    scope: workItemCommitScope({
      kind: ctx.workItemKind,
      epicId: ctx.epicId,
      storyId: ctx.storyId,
    }),
    description: `qa-fix cycle ${ctx.cycleNum}`,
  });
  // task.18 — opt-in allowlist: tracked mods + this work item's dir/files, never `git add -A`, so a
  // QA-fix commit can't sweep untracked loop artifacts from the per-run clone. `reportPath` still
  // excludes the in-progress report inside scope. Empty scope → prior denylist (no regression).
  const scope = [
    ctx.state.workItemDir ?? ctx.state.storyDir,
    ...(ctx.state.lastFilesModified ?? []),
  ].filter(Boolean) as string[];
  // task.51 (F1) — format the pipeline's generated artifacts (gate/bug/review/report) with the
  // consumer's formatter before the qa-fix commit so a whole-tree format gate stays green;
  // best-effort, no-op without a sandbox/formatter (NFR9 seam).
  const sbx = ctx.requestContext.get('sandbox') as WorkspaceSandbox | undefined;
  await formatGeneratedArtifacts({
    workItemDirAbs: ctx.state.workItemDir ?? ctx.state.storyDir ?? '',
    workingDir: ctx.workingDir,
    run: sbx ? (cmd, args) => runRepoCommand(sbx, cmd, args) : null,
  });
  await stageChanges({ workingDir: ctx.workingDir, reportPath: ctx.reportPath, scope });
  // task.20 — capture the deliberately-excluded out-of-scope untracked files (was console.warn-only).
  if (scope.length > 0) {
    const excluded = await reportOutOfScopeUntracked({ workingDir: ctx.workingDir, scope });
    if (ctx.reportPath)
      appendExcludedUntracked({ reportPath: ctx.reportPath, stage: 'qa-fix', paths: excluded });
  }
  // task.20 — capture the per-cycle push result and write a Git Ledger row (stage `qa-fix`, this cycle).
  const { commitHash: fixCommitHash, pushed: fixPushed } = await commitAndPush({
    workingDir: ctx.workingDir,
    message,
    branch: ctx.state.storyBranch ?? '',
    credential,
    dryRun: false,
  });
  ctx.fixCommitHash = fixCommitHash;
  if (ctx.reportPath)
    appendGitLedgerRow({
      reportPath: ctx.reportPath,
      stage: 'qa-fix',
      cycle: ctx.cycleNum,
      commitHash: fixCommitHash,
      pushed: fixPushed,
    });

  // ── Task 15 (Phase 2) — per-cycle qa-fix comment (distinct marker per cycle). Reached only on the
  // continue path (a fix was committed) AND the qa-fix resume path — both committed a fix above.
  // Non-blocking; post-only. [Source: task.15 Phase 2] ──
  await wireQaFixComment(ctx.trackerAdapter, undefined, {
    issueRef: ctx.trackerIssueRef,
    prUrl: ctx.state.prUrl,
    cycle: ctx.cycleNum,
  });

  // ── Step 10 — PR-diverged check (R3-8) — deterministic direct fetch, one re-poll on null ──
  let prState = await fetchPrState(
    ctx.state.repoOwner,
    ctx.state.repoName,
    ctx.state.prUrl,
    credential,
  );
  if (!prState) {
    prState = await fetchPrState(
      ctx.state.repoOwner,
      ctx.state.repoName,
      ctx.state.prUrl,
      credential,
    ); // one re-poll
  }
  if (prState && ['MERGED', 'CLOSED'].includes(prState.toUpperCase())) {
    return {
      kind: 'halt',
      sentinel: await ctx.onHaltAt(
        'qa-pr-diverged',
        `## QA Escalation — Cycle ${ctx.cycleNum}: PR diverged (${prState})`,
        ctx.gate.gate,
      ),
    };
  }
  // null/indeterminate after the re-poll → proceed optimistically as OPEN (do NOT halt — R3-8).
  return { kind: 'gate' };
}

/**
 * task.115 (Phase 3) — unit 1: Steps 2, 2b (the cap + budget guards BEFORE any agent runs, resolve the
 * work-item file/text, and the anti-stagnation warning). Moved verbatim from the `execute` closure's
 * first-pass (`else`) branch — the resume branches (unit 12, Phase 5) return/fall-through before this
 * point and are untouched.
 *
 * **Step 1 (the counter increment) deliberately stays inline at the call site, NOT here.** `onHaltAt` —
 * passed in as `ctx.onHaltAt`, a function reference to the still-un-extracted closure — reads the
 * OUTER `cycleNum` local directly (`haltedOutput = { qaCycleCount: cycleNum, ... }`), not any ctx field.
 * An earlier draft incremented `ctx.cycleNum` here and copied it back to the outer local only AFTER this
 * function returned — but the Step 2 cap check calls `ctx.onHaltAt` from INSIDE this function, before
 * that copy-back ever runs, so `onHaltAt` read the outer local's STALE (unassigned-this-cycle) value.
 * Two live e2e scenarios that reach the cycle cap regressed `qaCycleCount` to 0 as a result — caught by
 * the Phase-3 unit-1 gate, fixed by keeping the increment inline (the outer local IS the source of truth
 * until `onHaltAt` itself is threaded through `ctx`, deferred to Phase 6). `ctx.cycleNum` is passed in
 * ALREADY correct and this function only reads it, never reassigns it.
 *
 * Two early-return sites, none dropped:
 * - Step 2 cap check → `onHaltAt('qa-cap', ...)` → `{ kind: 'halt', sentinel }`.
 * - task.105 budget check → a NON-INTERACTIVE preserve-RETURN terminal (NOT `onHaltAt`) →
 *   `{ kind: 'terminal', statePatch }`.
 * - story-file-unresolved check → another preserve-RETURN terminal (NOT `onHaltAt`) →
 *   `{ kind: 'terminal', statePatch }`.
 *
 * Four outputs written onto `ctx` and read back into the closure locals of the same name immediately
 * after the call (`storyFileAbs`, `storyDirAbs`, `storyText`, `skipJudge`, `codeReviewContext`) — same
 * synchronous-consume idiom as `fixCommitHash` (Phase 2). The still-inline Steps 2c–8 (units 2–9, not
 * yet extracted) read/write these as plain locals, unchanged.
 */
async function runPreGateGuards(ctx: QaCycleContext): Promise<PhaseResult> {
  // ── Step 2 — cap check BEFORE running the agents (NFR1; off-by-one guarded by pre-increment) ──
  if (ctx.cycleNum > MAX_QA_CYCLES) {
    return {
      kind: 'halt',
      sentinel: await ctx.onHaltAt(
        'qa-cap',
        `## QA Escalation — Cycle cap reached (${MAX_QA_CYCLES})`,
        'NONE',
      ),
    };
  }

  // ── task.105 — in-spine budget check, SAME checkpoint as the cap check (before the expensive
  // agents), but using the NON-INTERACTIVE `infra-error`-class preserve-RETURN shape (a plain
  // setState+return), NOT the interactive `onHaltAt` → suspendOnHalt path the cap uses. Inert
  // unless a deployer set a ceiling: `isRunOverBudget` returns false on undefined bounds, so the
  // uncapped default path never touches state here. `state.runBudget` was captured at run start;
  // the `?? resolveRunBudget(process.env)` fallback covers pre-task.105 resumed snapshots. Elapsed
  // is derived from durable `state.startedAt` so the duration bound survives suspend/resume.
  const qaBudget = ctx.state.runBudget ?? resolveRunBudget(process.env);
  const qaUsage = readRunTokenUsage(ctx.requestContext);
  if (isRunOverBudget(qaUsage, qaBudget, elapsedSinceStart(ctx.state.startedAt, Date.now()))) {
    console.warn(
      `[qa-loop-body] run budget exceeded (tokens=${qaUsage.totalTokens}, ` +
        `maxTokens=${qaBudget.maxTokens ?? 'unset'}, maxDurationMs=${qaBudget.maxDurationMs ?? 'unset'}) ` +
        `— degrading to a clean budget-exceeded terminal (cycle ${ctx.cycleNum}) before the next agent call`,
    );
    appendToReport(
      ctx.reportPath,
      `## QA Escalation — Cycle ${ctx.cycleNum}: run budget exceeded (tokens=${qaUsage.totalTokens}) — halted to budget-exceeded terminal`,
    );
    // Preserve-RETURN terminal (mirrors the task.96 infra-error handler below): write the
    // budget-exceeded reason + the spend snapshot, then return a valid halted output so the
    // workflow completes status=success and classifyRunOutcome treats it as INCONCLUSIVE.
    await ctx.setState({
      ...ctx.resolved,
      qaCycleCount: ctx.cycleNum,
      qaHalted: true,
      lastQaGate: 'NONE',
      terminalReason: BUDGET_EXCEEDED_TERMINAL_REASON,
      tokenUsage: qaUsage,
      ...withStageEvent(ctx.resolved, 'qa-loop-body', {
        detail: `budget-exceeded tokens=${qaUsage.totalTokens} cycle=${ctx.cycleNum}`,
        tokensTotal: qaUsage.totalTokens,
      }),
    });
    return {
      kind: 'terminal',
      statePatch: { qaCycleCount: ctx.cycleNum, qaHalted: true, lastQaGate: 'NONE' },
    };
  }

  // `resolvedWorkItemFile` is the work-item-agnostic doc path (story OR task); the `?? resolvedStoryFile`
  // tail covers a pre-genericization snapshot (CR2). It is already absolute clone-rooted (Story 10.3
  // pattern) — do NOT re-join repoRoot(); derive the dir with path.dirname.
  const maybeStoryFile = ctx.state.resolvedWorkItemFile ?? ctx.state.resolvedStoryFile;
  if (!maybeStoryFile) {
    appendToReport(
      ctx.reportPath,
      `## QA Escalation — Cycle ${ctx.cycleNum}: story file unresolved`,
    );
    await ctx.setState({
      ...ctx.state,
      qaCycleCount: ctx.cycleNum,
      qaHalted: true,
      lastQaGate: 'NONE',
      terminalGateReason: null, // task.86 — no gate parsed this cycle (pre-gate halt)
      ...withStageEvent(ctx.state, 'qa-loop-body', {
        detail: `gate=NONE cycle=${ctx.cycleNum}`,
        tokensTotal: readRunTokenUsage(ctx.requestContext).totalTokens,
      }),
    });
    return {
      kind: 'terminal',
      statePatch: { qaCycleCount: ctx.cycleNum, qaHalted: true, lastQaGate: 'NONE' },
    };
  }
  ctx.storyFileAbs = maybeStoryFile;
  ctx.storyDirAbs = path.dirname(ctx.storyFileAbs);
  ctx.storyText = readFileSync(ctx.storyFileAbs, 'utf8');

  // ════════════ Task 26 — pre-judge programmatic gates (run BEFORE the mapper + LLM judge) ════════════
  // First-pass path only (the resume branches above return before reaching here), AFTER storyText is
  // read and BEFORE the lite-mode/traceability-mapper block — so a gate FAIL also skips the mapper LLM
  // call, not just the judge. [Source: task.26 Technical Background; agent-loops.md Hybrid Architecture]
  ctx.skipJudge = false;
  // task.40 — hoisted to FIRST-PASS scope (not the `if (!skipJudge)` block) so it survives into
  // `resolved` (~L993) and the continue-path setState (~L1232). `setState` REPLACES state with the
  // passed object, so a value written by an intermediate `setState({...state, …})` is dropped by a
  // later one that re-spreads the entry `state` snapshot. Threading `codeReviewContext` through
  // `resolved` is what makes the cross-cycle cache actually persist (cycles ≥2 reuse it, no re-run).
  ctx.codeReviewContext = ctx.state.codeReviewContext ?? '';

  // ── Step 2b — Anti-stagnation indicator ──
  // Warn at the penultimate cycle so the operator can act before the hard cap fires next cycle.
  if (ctx.cycleNum === MAX_QA_CYCLES - 1) {
    console.warn(
      `[qa-loop] Anti-Loop Indicator: stagnant failure pattern at cycle ` +
        `${ctx.cycleNum}/${MAX_QA_CYCLES} — escalation imminent if this cycle does not PASS.`,
    );
    appendToReport(
      ctx.reportPath,
      `⚠️ Stagnation warning: QA cycle ${ctx.cycleNum} of ${MAX_QA_CYCLES} — ` +
        `escalation is imminent if this cycle does not PASS.`,
    );
  }

  return { kind: 'gate' };
}

/**
 * task.115 (Phase 3) — unit 2: Step 2c, the Static Gate (zero tokens — no model call). Moved verbatim
 * from the `execute` closure's first-pass `else` branch, immediately after `runPreGateGuards` (unit 1).
 *
 * A missing doc section is operator/dev-owned, not LLM-fixable — routing it into qa-fix dead-ends at the
 * Step 8b empty-diff HALT, so this FAILs straight to `onHaltAt` instead of synthesizing a `QaGate` for the
 * judge/qa-fix to consume. That is why this function returns `PhaseResult`'s `{ kind: 'halt' }` branch
 * (an `onHaltAt(...)` result), not `{ kind: 'terminal' }` — the latter is reserved for the non-interactive
 * budget/story-file preserve-RETURN terminals `runPreGateGuards` owns. The task doc's §3 prose called this
 * a "DIRECT terminal HALT", which describes the effect (no `QaGate` is synthesized, unlike Steps 2d/2e/2f)
 * but is not the `PhaseResult` discriminant — re-verified against the live code 2026-07-15: this is the
 * one `onHaltAt` site (`qa-static-gate`) the §3 distribution table already attributes to unit 2, and it is
 * the ONLY early return this unit owns.
 *
 * Reads `ctx.state.workItemDod` / `ctx.workingDir` (constraint resolution), `ctx.storyFileAbs` (the file
 * the gate runs against, written earlier this cycle by `runPreGateGuards`), and `ctx.cycleNum` / `ctx.gate`
 * (both already correct in the outer scope from Step 1 / not-yet-assigned respectively — this unit reads
 * them but writes neither). Writes nothing back onto `ctx` — no output fields, no outer-scope-first
 * hazard: unlike unit 1's Step 1 counter, nothing here is read by `onHaltAt` or `persistGateOnce` before a
 * copy-back could occur, because there is no copy-back — this unit produces no state for later steps to
 * consume on the PASS path.
 */
async function runStaticGatePhase(ctx: QaCycleContext): Promise<PhaseResult> {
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
    ctx.state.workItemDod,
    fallbackConstraints,
    ctx.workingDir,
  );
  const staticVerdict = runStaticGate(ctx.storyFileAbs as string, staticConstraints);
  if (staticVerdict.status === 'FAIL') {
    console.log(`[qa-loop] Static Gate FAIL (cycle ${ctx.cycleNum}): ${staticVerdict.failedCheck}`);
    return {
      kind: 'halt',
      sentinel: await ctx.onHaltAt(
        'qa-static-gate',
        `## QA Escalation — Cycle ${ctx.cycleNum}: Static Gate FAIL — ${staticVerdict.actionableFeedback}`,
        'FAIL',
      ),
    };
  }
  return { kind: 'gate' };
}

/**
 * task.115 (Phase 3) — unit 3: Step 2d, the Test Runner Gate (async; NFR9 sandbox seam — every command
 * runs THROUGH `runRepoCommand`, never host `child_process`). Moved verbatim from the `execute` closure's
 * `if (sandbox) { ... }` block, immediately after `runStaticGatePhase` (unit 2).
 *
 * Owns the sandbox-presence check itself (`if (!sandbox) return { kind: 'gate' }`) rather than relying on
 * the call site's wrapping `if (sandbox)` — that inline wrapper still exists (and still must, since the
 * still-inline Lint/Format Gates, Step 2e/2f, units 4–5, live inside it too) but is now a second,
 * independent derivation of the same `requestContext.get('sandbox')` value, which is a pure lookup and so
 * safe to read twice (the same idiom `commitPhase` already uses). No/stub test script, or no sandbox,
 * falls through to the judge unchanged — the "SKIP" path the original inline comment described. Unlike
 * the Static Gate, a FAIL here does NOT halt: a failing test suite is exactly the kind of finding qa-fix
 * exists to consume, so it synthesizes a full `QaGate` and routes it to `qaFixAgent` instead.
 *
 * Owns THREE mutation outputs, not one: `ctx.gate` (only overwritten on FAIL), `ctx.skipJudge` (flips to
 * `true` on FAIL), and `ctx.hadDeterministicGateSignalThisCycle` (task.58 — flips to `true` on FAIL; also
 * written, still inline, by the Lint/Format Gates — each a one-way `true` so write order across units
 * never matters). All three are copied back into their closure locals of the same name immediately after
 * the call, before Step 2e's `if (!skipJudge)` guard runs — no window where the outer locals could read a
 * stale value. `ctx.pkg` is a FOURTH output with no closure-local counterpart before this refactor (see
 * its field doc on `QaCycleContext`): copied into a `pkg` local at the call site so the still-inline
 * Lint/Format Gates keep reading it, preserving the original "read `package.json` once per cycle" behavior
 * — re-reading it inline a second/third time would be an extra sandbox round-trip, a real behavior change
 * this task exists to avoid.
 *
 * No `onHaltAt`/`persistGateOnce` outer-scope-first hazard: this unit calls neither closure, and none of
 * its outputs (`gate`, `skipJudge`, `hadDeterministicGateSignalThisCycle`) are read by `onHaltAt` or
 * `persistGateOnce` — those two read `gate` (and `resolved`/`cycleNum`/`storyDirAbs`/etc.), never
 * `skipJudge` or the deterministic-signal flag. This unit also owns no halt/suspend/terminal site of its
 * own — re-verified against the live code 2026-07-15: `PhaseResult` is always `{ kind: 'gate' }` here — but
 * the call site still checks `kind === 'halt'` for the uniform composition contract (§3), matching
 * `runStaticGatePhase`'s call site.
 */
async function runTestGatePhase(ctx: QaCycleContext): Promise<PhaseResult> {
  // ── Step 2d — Test Runner Gate (async; NFR9 sandbox seam). FAIL → synthesize a full QaGate ──
  // Reads package.json AND runs the suite THROUGH the sandbox (never host child_process). FAIL routes
  // the literal test output straight to qaFixAgent via the synthesized gate and skips the LLM judge +
  // mapper. SKIP (no/stub test script, or no sandbox) falls through to the judge unchanged.
  const sandbox = ctx.requestContext.get('sandbox') as WorkspaceSandbox | undefined;
  if (!sandbox) return { kind: 'gate' };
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
    console.log(`[qa-loop] Test Runner Gate FAIL (cycle ${ctx.cycleNum})`);
    ctx.gate = buildGateFromTestVerdict(testVerdict, ctx.cycleNum, ctx.epicId, ctx.storyId);
    ctx.skipJudge = true;
    ctx.hadDeterministicGateSignalThisCycle = true; // task.58
  }
  ctx.pkg = pkg;
  return { kind: 'gate' };
}

/**
 * task.115 (Phase 3) — unit 4: Step 2e, the Lint Gate (async; NFR9 sandbox seam — every command runs
 * THROUGH `runRepoCommand`, never host `child_process`). Moved verbatim from the `execute` closure's
 * `if (sandbox) { ... }` block, immediately after `runTestGatePhase` (unit 3). Steps 2d/2e/2f (units 3/4/5)
 * share that ONE inline `if (sandbox)` wrapper and ONE `pkg` read — this function is the second of the
 * three consumers; the still-inline Format Gate (Step 2f, unit 5) is the third and is untouched here.
 *
 * Runs the target repo's OWN lint script — the repo's lint config is the single source of truth
 * (ADR 0003/0004); this gate carries no rules of its own. Only runs when the test gate did NOT already
 * FAIL (`ctx.skipJudge`) — a test FAIL already routes to qa-fix, and re-linting would overwrite that gate.
 * Advisory by default (`failOnLint:false`): a FAIL is recorded but does not gate; a per-doc `dod-json` may
 * set `failOnLint:true` to block + route to qaFixAgent (plus `lintCommandOverride` for a non-`lint`
 * script). SKIP (no lint script) falls through to the judge unchanged. [task.34]
 *
 * task.36 — changed-file scoping: when the resolved command carries the generic `{{changed}}` token, the
 * run is scoped to the change's own files (`ctx.state.baseBranch...HEAD`) via a `git diff` through the
 * same injected sandbox seam, so a repo with pre-existing lint debt can opt into blocking without FAILing
 * on debt the change never touched. SAFE-DEGRADE: any diff failure/throw, an unresolvable base ref, or an
 * over-cap changeset falls back to an UNSCOPED whole-repo run with blocking forced to advisory (a
 * whole-repo BLOCKING run would re-introduce exactly the pre-existing-debt FAIL task.36 exists to avoid).
 * An empty changeset SKIPs the gate entirely (nothing the change touched to lint).
 *
 * Owns no halt/suspend/terminal site — re-verified against the live code 2026-07-15 (the task doc's §3
 * distribution table already attributed none to unit 4): a lint FAIL either stays advisory (record +
 * continue) or synthesizes a full `QaGate` with `ctx.skipJudge = true` (routing to qa-fix); it never calls
 * `onHaltAt`. `PhaseResult` is always `{ kind: 'gate' }` here — the call site still checks `kind ===
 * 'halt'` for the uniform composition contract (§3), matching units 2/3's call sites.
 *
 * Consumes `ctx.pkg` — the `cat package.json` result `runTestGatePhase` (unit 3) already read and threaded
 * out via the context — rather than re-invoking the sandbox a second time per cycle (a real extra
 * round-trip this task exists to avoid; see `QaCycleContext.pkg`'s field doc). Independently re-derives
 * `sandbox` from `ctx.requestContext` for the changed-file diff — a pure lookup, safe to read twice, the
 * same idiom `commitPhase` and `runTestGatePhase` already use; the inline `if (sandbox)` wrapper at the
 * call site still scopes this call (and the still-inline Format Gate) so the derivation here is never
 * actually undefined at runtime, but the guard keeps the type narrowed without relying on that invariant.
 *
 * Mutates THREE outer locals via `ctx` (only on a FAIL): `gate` and `skipJudge` (only on a BLOCKING FAIL),
 * and `hadDeterministicGateSignalThisCycle` (task.58 — set `true` on EITHER a blocking or advisory FAIL,
 * since either is a signal). All three are copied back into their closure locals immediately after the
 * call, the same synchronous no-window idiom as units 1 and 3 — no `onHaltAt`/`persistGateOnce` hazard:
 * neither closure reads `skipJudge` or the deterministic-signal flag, and `gate` is read back before Step
 * 2f (unit 5, not yet extracted) or Step 3 could observe a stale value.
 */
async function runLintGatePhase(ctx: QaCycleContext): Promise<PhaseResult> {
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
  if (ctx.skipJudge) return { kind: 'gate' };
  const sandbox = ctx.requestContext.get('sandbox') as WorkspaceSandbox | undefined;
  if (!sandbox) return { kind: 'gate' };
  const pkg = ctx.pkg as CommandResult;
  const lintPolicy = resolveLintPolicy(ctx.state.workItemDod, { failOnLint: false });
  const lintScript = extractLintCommand(pkg.stdout); // null on absent script
  // Run via npm so node_modules/.bin is on PATH (raw values like "biome lint ." fail when the
  // binary isn't globally installed); an override (e.g. `["npm","run","lint:ci"]`) wins.
  const baseLintCmd =
    lintPolicy.lintCommandOverride ?? (lintScript ? ['npm', 'run', 'lint'] : undefined);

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
        `${ctx.state.baseBranch}...HEAD`,
      ]);
      if (diff.exitCode === 0) {
        changed = changedLintFiles(diff.stdout);
      } else {
        console.log(
          `[qa-loop] Lint Gate (cycle ${ctx.cycleNum}): base-relative diff exited ${diff.exitCode} ` +
            `(base '${ctx.state.baseBranch}' unresolvable?) — running unscoped + advisory (safe-degrade).`,
        );
      }
    } catch (err) {
      console.log(
        `[qa-loop] Lint Gate (cycle ${ctx.cycleNum}): base-relative diff threw — running unscoped + ` +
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
            `[qa-loop] Lint Gate (cycle ${ctx.cycleNum}): scoped to ${outcome.fileCount} changed file(s).`,
          );
          break;
        case 'empty':
          // The change touched no files → nothing to gate → SKIP (do not run the linter).
          lintCmd = undefined;
          console.log(
            `[qa-loop] Lint Gate (cycle ${ctx.cycleNum}): empty changeset (${ctx.state.baseBranch}...HEAD) — SKIP.`,
          );
          break;
        case 'over-cap':
          // Too many files to expand on the command line safely → unscoped + advisory (Risk #2).
          lintCmd = stripChangedToken(baseLintCmd);
          scopedBlockingAllowed = false;
          console.log(
            `[qa-loop] Lint Gate (cycle ${ctx.cycleNum}): changed set ${outcome.fileCount} > cap ` +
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
      ctx.hadDeterministicGateSignalThisCycle = true; // task.58 — blocking OR advisory is a signal
      if (scopedBlockingAllowed) {
        console.log(`[qa-loop] Lint Gate FAIL (cycle ${ctx.cycleNum}) — blocking`);
        ctx.gate = buildGateFromLintVerdict(lintVerdict, ctx.cycleNum, ctx.epicId, ctx.storyId);
        ctx.skipJudge = true;
      } else {
        console.log(`[qa-loop] Lint Gate FAIL (cycle ${ctx.cycleNum}) — advisory (not gating)`);
        appendToReport(
          ctx.reportPath,
          `Lint Gate FAIL (advisory) — the target repo's linter reported violations; ` +
            `run its lint script to see them. Set failOnLint:true in the doc's dod-json to block.`,
        );
      }
    }
  }

  return { kind: 'gate' };
}

/**
 * task.115 (Phase 3) — unit 5: Step 2f, the Format Gate (task.56; async; NFR9 sandbox seam — every
 * command runs THROUGH `runRepoCommand`, never host `child_process`). Moved verbatim from the `execute`
 * closure's `if (sandbox) { ... }` block, immediately after `runLintGatePhase` (unit 4) — this is the
 * THIRD and LAST of the three consumers sharing that ONE inline `if (sandbox)` wrapper and ONE `pkg` read
 * (see `runLintGatePhase`'s doc comment). After this call site returns, the still-inline code exits the
 * `if (sandbox)` block and moves on to Step 3 (the code-review mapper + judge, units 6/7 — out of scope
 * here).
 *
 * Self-healing sibling of the Lint Gate: runs the target repo's OWN `format:check`, and on failure runs
 * its `format:write` ONCE and re-checks (`runFormatGate`'s HEALED/FAIL/SKIP verdict) — a materially
 * different control flow from the Lint Gate's read-only check. HEALED → this function stages + commits
 * the SOURCE formatting diff itself (its own `style(...)` commit via `stageFormatHeal`/`commitAndPush`,
 * work-item dir + report + vendored trees excluded — task.18/task.51) so `format:check` is green at the
 * PR; a failed heal-commit degrades to advisory (record + continue) rather than aborting an otherwise-
 * green cycle — the auto-heal is a best-effort convenience only. This heal commit is independent of, and
 * runs well before, `commitPhase`'s (unit 10) Steps 9–10 commit later in the cycle. Residual FAIL is
 * advisory by default (`failOnFormat:false`, record-only); a per-doc `dod-json` may set
 * `failOnFormat:true` to block + route to qaFixAgent. Only runs when no prior gate FAILed (`ctx.skipJudge`)
 * — mirrors the Lint Gate guard, since a prior FAIL is already routing to qa-fix and re-formatting would
 * not change that routing. [task.56]
 *
 * Owns no halt/suspend/terminal site — verified against the live code (matching the task doc's §3
 * distribution table, which attributes none to unit 5): the HEALED branch only ever commits or degrades
 * to advisory, and the FAIL branch either synthesizes a `QaGate` with `ctx.skipJudge = true` (routing to
 * qa-fix) or records advisory — neither calls `onHaltAt`. `PhaseResult` is always `{ kind: 'gate' }` here
 * — the call site still checks `kind === 'halt'` for the uniform composition contract (§3), matching
 * units 2/3/4's call sites.
 *
 * Consumes `ctx.pkg` — the same `cat package.json` result `runTestGatePhase` (unit 3) read and
 * `runLintGatePhase` (unit 4) already reused — rather than re-invoking the sandbox a third time per
 * cycle. Independently re-derives `sandbox` from `ctx.requestContext` for the format runner, the same
 * idiom `commitPhase`/`runTestGatePhase`/`runLintGatePhase` already use; the inline `if (sandbox)`
 * wrapper at the call site still scopes this call so the derivation here is never actually undefined at
 * runtime.
 *
 * Mutates THREE outer locals via `ctx` (only on a residual FAIL): `gate` and `skipJudge` (only on a
 * BLOCKING FAIL), and `hadDeterministicGateSignalThisCycle` (task.58 — set `true` on the residual FAIL
 * only, blocking or advisory). A HEALED result deliberately does NOT set that flag — a self-healed format
 * issue leaves no signal for the still-inline Step 5b non-actionable-CONCERNS guard, since the repo's own
 * formatter already fixed it before the judge ever sees the diff. All three fields are copied back into
 * their closure locals immediately after the call, the same synchronous no-window idiom as units 3 and 4
 * — no `onHaltAt`/`persistGateOnce` hazard: neither closure reads `skipJudge` or the deterministic-signal
 * flag, and `gate` is read back before Step 3 (still inline) could observe a stale value.
 */
async function runFormatGatePhase(ctx: QaCycleContext): Promise<PhaseResult> {
  // ── Step 2f — Format Gate (task.56; async; NFR9 sandbox seam). Self-healing sibling of the Lint
  // Gate: runs the target repo's OWN format:check, and on failure runs its format:write + re-checks
  // ONCE. HEALED → commit the SOURCE formatting diff into this cycle (excluding the work-item dir,
  // task.18/task.51) so format:check is green at the PR. Residual FAIL is advisory by default
  // (record-only); a doc's dod-json may set failOnFormat:true to block + route to qaFixAgent. Reuses
  // the `pkg` read above. Only runs when no prior gate FAILed (mirrors the Lint Gate guard — a prior
  // FAIL is already routing to qa-fix, and re-formatting would not change that routing). [task.56]
  if (ctx.skipJudge) return { kind: 'gate' };
  const sandbox = ctx.requestContext.get('sandbox') as WorkspaceSandbox | undefined;
  if (!sandbox) return { kind: 'gate' };
  const pkg = ctx.pkg as CommandResult;
  const fmtRunner = (cmd: string, args: string[]) => runRepoCommand(sandbox, cmd, args);
  const { check: fmtCheck, write: fmtWrite } = await resolveFormatCommands(fmtRunner, pkg.stdout);
  const fmtVerdict = await runFormatGate(fmtRunner, fmtCheck, fmtWrite);

  if (fmtVerdict.status === 'HEALED') {
    console.log(
      `[qa-loop] Format Gate HEALED (cycle ${ctx.cycleNum}) — committing source formatting diff (work-item dir excluded)`,
    );
    const fmtCredential = ctx.requestContext.get('gitCredential') as GitCredential | undefined;
    // Stage everything the formatter rewrote EXCEPT the work-item dir + report + vendored trees,
    // then commit it as its own `style(...)` commit so format:check is green at the PR.
    // `stageFormatHeal` returns false (skip the commit) when nothing was staged — e.g. the only
    // diff was inside the excluded work-item dir — so `commitAndPush`'s empty-stage throw is never
    // reached. The commit/push is wrapped: the auto-heal is a best-effort convenience, so a
    // transient push failure mid-cycle degrades to advisory (record + continue) rather than
    // aborting an otherwise-green QA cycle. [task.56 QA STY-2]
    const fmtStaged = await stageFormatHeal({
      workingDir: ctx.workingDir,
      workItemDir: ctx.state.workItemDir ?? ctx.state.storyDir,
      reportPath: ctx.reportPath,
    });
    let fmtCommitted = false;
    if (fmtStaged) {
      try {
        const { commitHash: fmtHash, pushed: fmtPushed } = await commitAndPush({
          workingDir: ctx.workingDir,
          message: buildCommitMessage({
            type: 'style',
            scope: workItemCommitScope({
              kind: ctx.workItemKind,
              epicId: ctx.epicId,
              storyId: ctx.storyId,
            }),
            description: `auto-format via Format Gate (cycle ${ctx.cycleNum})`,
          }),
          branch: ctx.state.storyBranch ?? '',
          credential: fmtCredential,
          dryRun: false,
        });
        fmtCommitted = true;
        if (ctx.reportPath)
          appendGitLedgerRow({
            reportPath: ctx.reportPath,
            stage: 'format-heal',
            cycle: ctx.cycleNum,
            commitHash: fmtHash,
            pushed: fmtPushed,
          });
      } catch (err) {
        console.warn(
          `[qa-loop] Format Gate HEALED but the format-heal commit/push failed (cycle ${ctx.cycleNum}) — advisory, continuing: ${String(err)}`,
        );
        appendToReport(
          ctx.reportPath,
          `Format Gate HEALED (cycle ${ctx.cycleNum}) — auto-formatted, but the format-heal commit/push FAILED (advisory, cycle not aborted): ${String(err)}`,
        );
      }
    }
    if (fmtCommitted) {
      appendToReport(
        ctx.reportPath,
        `Format Gate HEALED (cycle ${ctx.cycleNum}) — ran the repo formatter; committed the source ` +
          `formatting diff (work-item + vendored dirs excluded) so format:check is green at the PR.`,
      );
    } else if (!fmtStaged) {
      appendToReport(
        ctx.reportPath,
        `Format Gate HEALED (cycle ${ctx.cycleNum}) — ran the repo formatter; nothing to commit ` +
          `(the only changes were inside the excluded work-item/vendored dirs).`,
      );
    }
  } else if (fmtVerdict.status === 'FAIL') {
    ctx.hadDeterministicGateSignalThisCycle = true; // task.58 — residual format FAIL is a signal
    const formatPolicy = resolveFormatPolicy(ctx.state.workItemDod, {
      failOnFormat: false,
    });
    if (formatPolicy.failOnFormat) {
      console.log(`[qa-loop] Format Gate FAIL (cycle ${ctx.cycleNum}) — blocking`);
      ctx.gate = buildGateFromFormatVerdict(fmtVerdict, ctx.cycleNum, ctx.epicId, ctx.storyId);
      ctx.skipJudge = true;
    } else {
      console.log(`[qa-loop] Format Gate FAIL (cycle ${ctx.cycleNum}) — advisory (not gating)`);
      appendToReport(
        ctx.reportPath,
        `Format Gate FAIL (advisory) — format:check failed and the repo formatter could not ` +
          `auto-fix it. Set failOnFormat:true in the doc's dod-json to block.`,
      );
    }
  }

  return { kind: 'gate' };
}

/**
 * task.115 (Phase 3) — unit 6: the Step 3 "mapper" region — task.40 diff-level code review, the Story
 * 10.5 traceability-mapper / lite-mode routing, the task.98 cross-cycle decision-ledger render, and the
 * task.83 pre-judge format pass. Moved verbatim from the `execute` closure's `if (!skipJudge) { ... }`
 * block, EXCLUDING the guard itself (which stays inline at the call site, same idiom as the still-inline
 * `if (sandbox)` wrapper around units 3–5) and the Step 3 judge invocation that follows this region
 * (unit 7, not yet extracted).
 *
 * Owns no halt/suspend site — re-verified against the live code 2026-07-15: every failure path here is
 * caught and logged (code review is advisory-first infrastructure, task.40), so `PhaseResult` is always
 * `{ kind: 'gate' }`. Still returns `PhaseResult` for the uniform composition contract (§3), matching
 * units 2–5's call sites.
 *
 * Four outputs, all copied back into the closure locals of the same name immediately after the call
 * (synchronous, no window — same idiom as `fixCommitHash`/units 1/3/4/5):
 * - `codeReviewContext` — the serialized code-review summary (task.40 cache); later spread into
 *   `resolved` (still inline, well after this unit closes) so it persists across cycles.
 * - `qaStoryPromptPreamble` — the fully-assembled judge preamble; consumed by the still-inline Step 3
 *   `qaStoryAgent.generate()` call immediately after this unit.
 * - `codeReviewOut` / `codeReviewRanThisCycle` — the RAW, cycle-local findings (task.40 REL-1), consumed
 *   much later by the still-inline deterministic-blocking check (after the judge, before the qa-gate
 *   suspend — unit 7/8 territory, not yet extracted).
 *
 * No outer-scope-first hazard: neither `onHaltAt` nor `persistGateOnce` (the two not-yet-extracted
 * closures threaded through as `ctx.onHaltAt`/`ctx.persistGateOnce`) reads any of these four fields —
 * `onHaltAt` reads only `gate`/`resolved`/`cycleNum`/`resumeData`/`suspend` from the outer scope (see its
 * definition above `withStepInfraBoundary`), and this unit is never on a code path that calls it (it owns
 * no halt site). `sandbox` is independently re-derived from `ctx.requestContext` — the same idiom
 * `commitPhase`/`runTestGatePhase`/`runLintGatePhase`/`runFormatGatePhase` already use — a pure lookup,
 * safe to read twice per cycle.
 */
async function runCodeReviewPhase(ctx: QaCycleContext): Promise<PhaseResult> {
  const sandbox = ctx.requestContext.get('sandbox') as WorkspaceSandbox | undefined;
  const storyText = ctx.storyText as string;
  const storyDirAbs = ctx.storyDirAbs as string;
  let codeReviewContext = ctx.codeReviewContext as string;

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
  const priorFiles = ctx.cycleNum >= 2 ? (ctx.state.priorQaFixFilesModified ?? []) : [];
  const priorQaFixChangedCode = priorFiles.length > 0;
  if (
    sandbox &&
    shouldRunCodeReview(ctx.state) &&
    (ctx.cycleNum === 1 || !codeReviewContext || priorQaFixChangedCode)
  ) {
    try {
      const diffNames = await runRepoCommand(sandbox, 'git', [
        'diff',
        '--name-only',
        `${ctx.state.baseBranch}...HEAD`,
      ]);
      const changed = diffNames.exitCode === 0 ? changedLintFiles(diffNames.stdout) : [];
      // Cycle 1 reviews the full base...HEAD diff. On cycle ≥2, scope to the prior qa-fix files
      // intersected with the changed set, mirroring cycle 1's own direct-file-list pattern (NOT
      // buildDiffPathspecs). Over-cap is a skip guard (as in cycle 1), never a slice.
      let scoped = changed;
      if (ctx.cycleNum >= 2 && priorFiles.length > 0) {
        const priorSet = new Set(priorFiles);
        scoped = changed.filter((f) => priorSet.has(f));
      }
      if (scoped.length > 0 && scoped.length <= DEFAULT_CHANGED_FILE_CAP) {
        const patch = await runRepoCommand(sandbox, 'git', [
          'diff',
          `${ctx.state.baseBranch}...HEAD`,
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
                requestContext: ctx.requestContext,
                structuredOutput: jsonStructuredOutput(qaCodeReviewOutputSchema),
              }),
            ),
          'qa/qaCodeReviewAgent',
          { schema: qaCodeReviewOutputSchema, requestContext: ctx.requestContext },
        );
        codeReviewContext = serializeCodeReview(codeReviewOut);
        codeReviewRanThisCycle = true; // fresh findings against this cycle's diff (REL-1 gate)
        // Persist the serialized summary so cycles ≥2 skip the agent call and reuse it for the
        // judge preamble (mirrors the mapperContext caching pattern). The raw findings are NOT
        // persisted — they are intentionally cycle-local (REL-1: blocking acts on fresh runs only).
        await ctx.setState({ ...ctx.state, qaCycleCount: ctx.cycleNum, codeReviewContext });
        // Advisory always (FR16 non-blocking) — surface findings on the PR/issue + report.
        await wireQaCodeReviewComment(ctx.trackerAdapter, undefined, {
          issueRef: ctx.trackerIssueRef,
          prUrl: ctx.state.prUrl,
          cycle: ctx.cycleNum,
          summary: codeReviewContext,
        });
        appendToReport(
          ctx.reportPath,
          `Code Review (cycle ${ctx.cycleNum}): ${codeReviewOut.findings.length} finding(s)` +
            `${codeReviewOut.truncated_count > 0 ? ` (+${codeReviewOut.truncated_count} truncated)` : ''}`,
        );
      } else if (scoped.length > DEFAULT_CHANGED_FILE_CAP) {
        console.log(
          `[qa-loop] Code Review (cycle ${ctx.cycleNum}): changed set ${scoped.length} > cap ` +
            `${DEFAULT_CHANGED_FILE_CAP} — skipped (too large to review in one pass).`,
        );
      }
      // scoped.length === 0 (cycle ≥2 with no prior-file overlap, or empty diff) ⇒ skip re-review
      // this cycle: codeReviewRanThisCycle stays false, cache (codeReviewContext) stays advisory.
      // REL-1 preserved — never invent findings, never gate on a skipped cycle.
    } catch (err) {
      // Non-fatal: code review is advisory infrastructure, never a gate — log and continue.
      console.log(
        `[qa-loop] Code Review (cycle ${ctx.cycleNum}) skipped — diff/agent error: ${String(err)}`,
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
  } = ctx.state;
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
    if (ctx.cycleNum === 1 || !contextStr) {
      // Reuse the already-read `storyText` (never re-read / re-join repoRoot onto resolvedStoryFile).
      // ADR 0001: the step decides whether to run the mapper; the agent is called via .generate() only.
      const mapOut: TraceabilityMapOutput = await generateStructuredResilient(
        () =>
          traceabilityMapperAgent.generate(
            `Map each acceptance criterion to its code/test coverage.\n\n` +
              `Story:\n${storyText}\n\nWorking directory: ${ctx.workingDir}`,
            withToolCallRepair({
              requestContext: ctx.requestContext,
              structuredOutput: jsonStructuredOutput(traceabilityMapOutputSchema),
            }),
          ),
        'qa/traceabilityMapperAgent',
        { schema: traceabilityMapOutputSchema, requestContext: ctx.requestContext },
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
      await ctx.setState({ ...ctx.state, qaCycleCount: ctx.cycleNum, mapperContext: contextStr });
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
  if (ctx.cycleNum > 1 && (ctx.state.qaDecisionLedger?.length ?? 0) > 0) {
    qaStoryPromptPreamble = `${renderDecisionLedger(ctx.state.qaDecisionLedger)}\n\n${qaStoryPromptPreamble}`;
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
    workingDir: ctx.workingDir,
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
        path.join(ledgerDebugDir, `judge-preamble.cycle-${ctx.cycleNum}.txt`),
        qaStoryPromptPreamble || '(empty preamble — no prior ledger)',
        'utf8',
      );
    } catch {
      /* best-effort observability — never affects the run */
    }
  }

  ctx.codeReviewContext = codeReviewContext;
  ctx.qaStoryPromptPreamble = qaStoryPromptPreamble;
  ctx.codeReviewOut = codeReviewOut;
  ctx.codeReviewRanThisCycle = codeReviewRanThisCycle;
  return { kind: 'gate' };
}

/**
 * task.115 (Phase 3) — unit 7: the Step 3 judge invocation (`qaStoryAgent.generate()`), the task.40
 * opt-in deterministic code-review blocking append, and the Story 13.8 qa-gate suspend point. Moved
 * verbatim from the `execute` closure's `if (!skipJudge) { ... }` block, immediately after
 * `runCodeReviewPhase` (unit 6) — the guard itself, and unit 6's region, stay untouched; this is
 * everything between unit 6's close and the block's closing brace.
 *
 * The **highest-complexity gate unit** (task.115 §6): it is the one Phase-3 unit that both calls the
 * judge agent AND owns a `PhaseResult.suspend` site — re-verified against the live code 2026-07-15, the
 * task doc's §3 halt/suspend distribution table already attributes the L1362-era suspend to this unit
 * and no `onHaltAt` site to it (the judge region has none; the 2 gate-phase `onHaltAt` sites belong to
 * units 1/2, and the deterministic Test/Lint/Format gates before it own none either).
 *
 * `qaStoryAgent` is threaded through `ctx` (not closure-captured) because — unlike `testTriageAgent`,
 * which defaults to a module-level agent and stays a closure local — it is a `createQaLoopBodyStep`
 * FACTORY PARAMETER with no module-level counterpart; a phase function defined at module scope has no
 * other way to reach it. `runId` (the `memory: { resource, thread }` correlation option, task.79) is
 * threaded the same way. `suspend` and `resumeData` are the engine primitives already threaded through
 * `onHaltAt`'s own closure (this unit reads `resumeData` read-only — only ever `=== undefined` — never
 * reassigns it, so no outer-scope-first hazard on that front). `qaClarGate` is the Story 13.8
 * gate-activation flag computed once in the prologue, passed through unchanged.
 *
 * Owns ONE mutation output: `ctx.gate` — first reassigned to the judge's `out.gate`, then (only when the
 * task.40 blocking policy fires) further mutated in place (`top_issues.push`, `nfr_validation.reliability`,
 * `gate.gate = 'FAIL'`). Copied back into the closure local immediately after the call, the same
 * synchronous no-window idiom as every prior unit — no `onHaltAt`/`persistGateOnce` hazard: neither
 * closure is called from ANYWHERE inside this unit (confirmed against the live code — the only early
 * return here is the qa-gate suspend, not a halt), and both are only called again by the still-inline
 * Step 4+ code well after this unit returns and `gate` has been copied back.
 *
 * The suspend site returns `{ kind: 'suspend', sentinel }` (NOT `{ kind: 'halt' }` — `suspendForApproval`
 * is a distinct primitive from `onHaltAt`/`suspendOnHalt`, matching `PhaseResult`'s dedicated `suspend`
 * variant); the call site propagates it verbatim, mirroring how every prior unit's call site checks
 * `kind === 'halt'`.
 */
async function runJudgePhase(ctx: QaCycleContext): Promise<PhaseResult> {
  const qaStoryPromptPreamble = ctx.qaStoryPromptPreamble as string;
  const storyText = ctx.storyText as string;
  const codeReviewOut = ctx.codeReviewOut;
  const codeReviewRanThisCycle = ctx.codeReviewRanThisCycle as boolean;

  // ── Step 3 — invoke qaStoryAgent (Story 10.5: preamble prepended) ──
  // task.96 — the qaStoryAgent call is the exact site that crashed the 2026-07-10 dogfood run
  // (ETIMEDOUT burst mid-QA-cycle-3). Bounded transport-retry above the seam; exhaustion
  // degrades to the `infra-error` terminal via the execute boundary catch.
  const out = await generateStructuredResilient(
    () =>
      (ctx.qaStoryAgent as Agent).generate(
        `${qaStoryPromptPreamble}Review the implemented story for a QA gate decision (cycle ${ctx.cycleNum}` +
          `${ctx.cycleNum > 1 ? '; this is a re-review after a prior qa-fix pass' : ''}).\n\n${storyText}`,
        withToolCallRepair({
          requestContext: ctx.requestContext,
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
          memory: { resource: ctx.runId as string, thread: ctx.runId as string },
        }),
      ),
    'qa/qaStoryAgent',
    { schema: qaAgentOutputSchema, requestContext: ctx.requestContext },
  );
  ctx.gate = out.gate;

  // ── task.40 — opt-in deterministic blocking (after the judge, before the qa-gate suspend) ──
  // When the doc sets `codeReviewBlocking`, append each HIGH-CONFIDENCE correctness bug
  // (mapCodeReviewToTopIssues filters to category:'bug' + confidence:'high' only) to the gate's
  // top_issues as a `CR-{cycle}-{n}` entry; the unchanged isQaGateExit router then sees the
  // non-empty top_issues and routes to qaFix. Cleanups / non-high-confidence findings NEVER block —
  // they stay advisory (surfaced above). A bumped reliability NFR FAIL records the cause. Absent
  // task.50 (agent-skills v0.17.1 parity): blocking-by-default via the run-level override
  // (`state.codeReviewBlocking`, default true). A per-doc `code_review_blocking: false` (or dod-json
  // `codeReviewBlocking: false`) is the escape hatch and always wins; dod-json beats frontmatter.
  const crPolicy = resolveCodeReviewPolicy(ctx.state.workItemDod, {
    runLevelDefault: ctx.state.codeReviewBlocking ?? true,
    frontmatter: readCodeReviewBlockingFrontmatter(storyText),
  });
  // REL-1: block ONLY on a code-review run that happened this cycle (codeReviewRanThisCycle).
  // On a cache-reuse cycle the agent did not re-review the (post-fix) diff, so its stale findings
  // must not re-gate — the cached summary remains advisory (judge preamble) only.
  if (crPolicy.codeReviewBlocking && codeReviewRanThisCycle && codeReviewOut) {
    const crIssues = mapCodeReviewToTopIssues(codeReviewOut.findings, ctx.cycleNum);
    if (crIssues.length > 0) {
      ctx.gate.top_issues.push(...crIssues);
      ctx.gate.nfr_validation.reliability = {
        status: 'FAIL',
        notes: `Code-review correctness bug(s): ${crIssues.length} high-confidence finding(s)`,
      };
      // Drive the verdict to FAIL so the PERSISTED gate is self-consistent (a high-severity issue
      // + reliability FAIL ⇒ FAIL by decideGate semantics) and matches the synthesized-gate
      // precedent (buildGateFromLintVerdict / buildGateFromTestVerdict both emit gate:FAIL). The
      // router keys on top_issues, so routing is unchanged — this only fixes the recorded verdict.
      ctx.gate.gate = 'FAIL';
    }
  }

  // ── Story 13.8 (Task 4b) — qa-gate suspend point (after Step 3, before Step 4) ──
  // Suspend ONLY when the gate is active AND this is a genuine first pass (resumeData === undefined —
  // an on-halt resume re-running the body has resumeData set, so it falls through WITHOUT re-suspending,
  // preserving on-halt orthogonality, AC4) AND the agent produced ≥1 clarification. Persist
  // qaStoryGateDraft (reused on resume — no agent re-run) + qaResumePoint='qa-gate' (the resume
  // disambiguator) BEFORE suspending. An empty approvalGates / zero clarifications fall straight
  // through to the unchanged Step 4 — byte-behaviour-identical to HEAD (FR19/D1/IV4/AC3).
  if (ctx.qaClarGate && ctx.resumeData === undefined && out.clarifications.length > 0) {
    const suspendState: WorkItemPipelineState = {
      ...(ctx.state as WorkItemPipelineState),
      qaCycleCount: ctx.cycleNum,
      qaStoryGateDraft: out.gate,
      qaResumePoint: 'qa-gate',
    };
    await ctx.setState(suspendState);
    const qaGateResumeLabel =
      'Answer QA gate clarifications (severity / waiver / priority) before the cycle proceeds';
    return {
      kind: 'suspend',
      sentinel: await suspendForApproval(
        {
          state: suspendState,
          setState: ctx.setState,
          resumeData: ctx.resumeData,
          suspend: ctx.suspend as NonNullable<QaCycleContext['suspend']>,
        },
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
            { prUrl: ctx.state.prUrl, issueRef: ctx.trackerIssueRef },
            {
              adapter: ctx.trackerAdapter,
              postPRComment: postPRCommentHook,
              postIssueComment: postIssueCommentHook,
              resumeLabel: qaGateResumeLabel,
            },
          ),
        },
      ),
    };
  }
  return { kind: 'gate' };
}

/**
 * task.115 (Phase 4) — unit 8: Steps 4, 5, 5a, 5b, 6 (truncated-findings check, gate-exit check,
 * early-accept exit, generated-artifact format re-eval, non-actionable-CONCERNS escape). Moved verbatim
 * from inside the `if (!skipToCommit)` block — that guard, and the pre-Step-4 side effects immediately
 * inside it (`persistGateOnce(cycleNum)`, `upsertBugReports`, `wireQaCycleComment`), stay INLINE at the
 * call site, in their current position and order (task.115 §6 Phase 4 checkbox) — they are NOT part of
 * this unit. `evaluateDecision` is the first thing the guard calls; Step 7 onward (unit 9
 * `runQaFixPhase`, not extracted in this pass) remains inline immediately after this unit's call site,
 * reached only on a `{ kind: 'gate' }` (fall-through) result.
 *
 * Owns exactly 2 of the file's 7 `onHaltAt` halt sites — Step 4 `qa-truncated` and Step 6
 * `qa-concerns-unfixable` (task.115 §3 distribution table: units 1/2/8/9/10 own 1/1/2/2/1 respectively;
 * unit 8 owns none of the suspend sites — those belong to units 7 and 9). Steps 5/5a/5b are direct
 * preserve-RETURNs (a `setState` + `return {...}` from `execute`, not `onHaltAt`), surfaced here as
 * `{ kind: 'terminal', statePatch }` per `PhaseResult` — the caller returns `d.statePatch` verbatim,
 * matching the exact object literal `execute` used to return inline.
 *
 * Owns NO mutation output: unlike every gate-phase unit (1–7), none of Steps 4/5/5a/5b/6 reassign `gate`,
 * `resolved`, `cycleNum`, or any other closure local — they only READ ctx fields and call the
 * already-threaded `setState`/`onHaltAt`/`persistGateOnce` side-effecting functions. So there is no
 * copy-back window and no outer-scope-first hazard to guard against: `resumeData` (read by Steps 5b/6) is
 * checked read-only (`=== undefined`), never reassigned, exactly as unit 7 reads it; `qaFixFilesModified`
 * (read by Step 5b) is still its pre-qa-fix `[]`/prior value at this point in the cycle, unchanged by this
 * unit. `testTriageAgent` (Step 4) is threaded via `ctx` for the same reason `qaStoryAgent` is: a
 * module-scope function has no closure over the factory param — but note it DOES have a module-level
 * default, unlike `qaStoryAgent`, so what threads through is the closure-shadowed injected value
 * (task.99), byte-identical to the inline call.
 */
async function evaluateDecision(ctx: QaCycleContext): Promise<PhaseResult> {
  // ── Step 4 — truncated-findings check (in-memory test output; NO scratch file) ──
  const testOutput = await runRepoTests(ctx.requestContext);
  const triageOut = await generateStructuredResilient(
    () =>
      (ctx.testTriageAgent as Agent).generate(
        testOutput,
        withToolCallRepair({
          requestContext: ctx.requestContext,
          structuredOutput: jsonStructuredOutput(testTriageOutputSchema),
        }),
      ),
    'qa/testTriageAgent',
    { schema: testTriageOutputSchema, requestContext: ctx.requestContext },
  );
  if (triageOut.truncated_count > 0) {
    // lastQaGate kept within its documented domain (gate verdict, not 'TRUNCATED'). [O3]
    return {
      kind: 'halt',
      sentinel: await ctx.onHaltAt(
        'qa-truncated',
        `## QA Escalation — Cycle ${ctx.cycleNum}: findings truncated (${triageOut.truncated_count} issues exceed one-pass capacity)`,
        ctx.gate.gate,
      ),
    };
  }

  // ── Step 5 — gate-exit check (R3-19): PASS+empty OR WAIVED+documented → successful exit ──
  // WAIVED-aware: on a qa-gate resume `gate` is applyWaiverDecision(draft, resumeData), so a granted
  // attributable waiver exits the loop here via the unchanged isQaGateExit (AC2/IV1).
  if (isQaGateExit(ctx.gate)) {
    ctx.persistGateOnce(ctx.cycleNum); // task.55 — idempotent (already persisted on block entry)
    appendQaCycleLog(
      ctx.reportPath,
      ctx.cycleNum,
      ctx.gate.gate,
      ctx.gate.top_issues.length,
      'exit',
    );
    await ctx.setState({
      ...ctx.resolved,
      qaCycleCount: ctx.cycleNum,
      qaHalted: true,
      lastQaGate: ctx.gate.gate,
      // task.86 — distilled reason alongside lastQaGate (never diverges); cosmetic single-sourced.
      terminalGateReason: distilGateReason(ctx.gate, isNonActionableConcerns(ctx.gate)),
      ...withStageEvent(ctx.resolved, 'qa-loop-body', {
        detail: `gate=${ctx.gate.gate} cycle=${ctx.cycleNum}`,
        tokensTotal: readRunTokenUsage(ctx.requestContext).totalTokens,
      }),
    });
    return {
      kind: 'terminal',
      statePatch: { qaCycleCount: ctx.cycleNum, qaHalted: true, lastQaGate: ctx.gate.gate },
    };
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
  const earlyAcceptPolicy = resolveQaEarlyAcceptPolicy(ctx.state.workItemDod, {
    runLevelDefault: ctx.state.qaEarlyAccept ?? true,
    frontmatter: readQaEarlyAcceptFrontmatter(ctx.storyText as string),
  });
  if (earlyAcceptPolicy.enabled && isQaGateEarlyAccept(ctx.gate)) {
    ctx.persistGateOnce(ctx.cycleNum); // idempotent (already persisted on block entry)
    appendQaCycleLog(
      ctx.reportPath,
      ctx.cycleNum,
      ctx.gate.gate,
      ctx.gate.top_issues.length,
      'early-accept',
    );
    await ctx.setState({
      ...ctx.resolved,
      qaCycleCount: ctx.cycleNum,
      qaHalted: true,
      lastQaGate: ctx.gate.gate,
      // Mirror Step 5's reason exactly: distilGateReason(gate, isNonActionableConcerns(gate)) —
      // for a PASS gate the cosmetic flag is false; the roll-up carries the low residuals.
      terminalGateReason: distilGateReason(ctx.gate, isNonActionableConcerns(ctx.gate)),
      ...withStageEvent(ctx.resolved, 'qa-loop-body', {
        detail: `gate=${ctx.gate.gate} cycle=${ctx.cycleNum} early-accept residualLow=${ctx.gate.top_issues.length}`,
        tokensTotal: readRunTokenUsage(ctx.requestContext).totalTokens,
      }),
    });
    return {
      kind: 'terminal',
      statePatch: { qaCycleCount: ctx.cycleNum, qaHalted: true, lastQaGate: ctx.gate.gate },
    };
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
    ctx.resumeData === undefined &&
    ctx.cycleNum < MAX_QA_CYCLES &&
    isGeneratedArtifactFormatConcern(ctx.gate, isGeneratedArtifact)
  ) {
    appendQaCycleLog(
      ctx.reportPath,
      ctx.cycleNum,
      ctx.gate.gate,
      ctx.gate.top_issues.length,
      'continue',
    );
    await ctx.setState({
      ...ctx.resolved,
      qaCycleCount: ctx.cycleNum,
      lastQaGate: ctx.gate.gate,
      // task.86 — keep the reason fresh on the continue path too (alongside lastQaGate).
      terminalGateReason: distilGateReason(ctx.gate, isNonActionableConcerns(ctx.gate)),
      qaHalted: false,
      // Parity with the Step-12 continue path: this cycle ran no qa-fix, so carry the empty
      // `qaFixFilesModified` (not a stale prior value) into the next cycle's code-review scope.
      priorQaFixFilesModified: ctx.qaFixFilesModified,
      // task.98 — record this cycle's verdict in the decision ledger; no qa-fix ran here.
      qaDecisionLedger: appendQaLedgerEntry(
        ctx.state.qaDecisionLedger,
        buildQaLedgerEntry(ctx.cycleNum, ctx.gate, 'no qa-fix (task.83 format re-eval)'),
      ),
      ...withStageEvent(ctx.resolved, 'qa-loop-body', {
        detail: `gate=${ctx.gate.gate} cycle=${ctx.cycleNum} task83-format-reeval`,
        tokensTotal: readRunTokenUsage(ctx.requestContext).totalTokens,
      }),
    });
    return {
      kind: 'terminal',
      statePatch: { qaCycleCount: ctx.cycleNum, qaHalted: false, lastQaGate: ctx.gate.gate },
    };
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
    ctx.resumeData === undefined &&
    isNonActionableConcerns(ctx.gate) &&
    !ctx.hadDeterministicGateSignalThisCycle
  ) {
    appendQaCycleLog(
      ctx.reportPath,
      ctx.cycleNum,
      ctx.gate.gate,
      ctx.gate.top_issues.length,
      'exit',
    );
    return {
      kind: 'halt',
      sentinel: await ctx.onHaltAt(
        'qa-concerns-unfixable',
        `## QA — Cycle ${ctx.cycleNum}: advisory CONCERNS with no fixable issue — ` +
          `${ctx.gate.top_issues.length} low-severity, non-dev-owned note(s); nothing qa-fix can act on.`,
        ctx.gate.gate,
        'concerns-unfixable',
      ),
    };
  }

  return { kind: 'gate' };
}

/**
 * task.115 (Phase 4) — unit 9: Steps 7, 8, 8b (status backward transition, the qaFixAgent invocation +
 * `qa-fix-blocker` halt, the qa-fix suspend point, and the post-fix empty-diff `qa-empty-diff` halt).
 * Moved verbatim from inside the `if (!skipToCommit)` block, immediately after unit 8 `evaluateDecision`'s
 * call site — reached only on `evaluateDecision`'s `{ kind: 'gate' }` fall-through (task.115 §3 normative
 * sketch). The `if (!skipToCommit)` guard itself, and the pre-Step-4 side effects inside it, stay INLINE at
 * the call site — same convention as unit 8.
 *
 * Owns 2 of the file's 7 `onHaltAt` halt sites — Step 8's `qa-fix-blocker` and Step 8b's `qa-empty-diff`
 * (task.115 §3 distribution table: units 1/2/8/9/10 own 1/1/2/2/1 respectively) — plus the file's SECOND
 * `PhaseResult.suspend` site (Story 13.8 Task 4c, the qa-fix suspend point; the first belongs to unit 7's
 * qa-gate suspend).
 *
 * Mutation output: `ctx.qaFixFilesModified` (task.50) — set once qa-fix returns, read back into the
 * `qaFixFilesModified` closure local immediately after the call, before the still-inline `commitPhase`
 * (unit 10) and `reportTailPhase` (unit 11) ctx literals are constructed. No outer-scope-first hazard: the
 * two not-yet-extracted closures this unit threads through `ctx` — `onHaltAt` and `persistGateOnce` — read
 * only `gate`/`resolved`/`cycleNum`/`resumeData`/`storyDirAbs`/`epicId`/`storyId`/`workItemKind` (verified
 * against their definitions above `withStepInfraBoundary`), never `qaFixFilesModified`, so there is no
 * window in which either could observe a stale value before the synchronous copy-back at the call site.
 *
 * `qaFixAgent` threads through `ctx` for the same reason `qaStoryAgent` does (unit 7): a module-scope phase
 * function has no closure over the factory's 2nd param, and it has no module-level default either.
 * `postIssueCommentHook`/`postPRCommentHook` and `suspendForApproval` are module-level imports (not closure
 * state) so, like unit 7, they are referenced directly rather than threaded through `ctx`.
 */
async function runQaFixPhase(ctx: QaCycleContext): Promise<PhaseResult> {
  const storyFileAbs = ctx.storyFileAbs as string;
  const storyDirAbs = ctx.storyDirAbs as string;
  const storyText = ctx.storyText as string;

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
  const sortedIssues = prioritizeIssues(ctx.gate.top_issues, ctx.gate.nfr_validation);
  const answersBlock = ctx.resolved.qaClarificationAnswers?.length
    ? `\n## QA Clarifications (operator answers)\n${ctx.resolved.qaClarificationAnswers
        .map((a) => `- ${a.question} → ${a.answer}`)
        .join('\n')}\n`
    : '';
  // ── Task 3 (F2) — inject open (New/Reopened) bug reports as qa-fix input #4 (qa-fix SKILL.md:71-73,
  // 386-387). Mirrors the answersBlock "append only when non-empty" idiom: no open bugs ⇒ '' ⇒ the
  // prompt is byte-identical to HEAD (IV: parity with the existing answersBlock path).
  const openBugs = openBugReports({
    storyDirAbs,
    kind: ctx.workItemKind,
    epic: ctx.epicId,
    story: ctx.storyId,
  });
  const bugBlock = openBugs.length
    ? `\n## Open Bug Reports\n${openBugs.join('\n\n---\n\n')}\n`
    : '';
  // 2 attempts (not the default 3): qa-fix mutates the workspace and is expensive, so cap retry
  // latency at a single re-run on an empty structured-output miss (same rationale as developAgent).
  const fixOut = await generateStructuredResilient(
    () =>
      (ctx.qaFixAgent as Agent).generate(
        `Apply fixes for the QA gate '${ctx.gate.gate}' (cycle ${ctx.cycleNum}). ` +
          `Address these dev-owned issues in priority order:\n` +
          `${sortedIssues.map((i) => `- [${i.severity}] ${i.id}: ${i.finding} → ${i.suggested_action}`).join('\n')}\n\n${storyText}${answersBlock}${bugBlock}`,
        withToolCallRepair({
          requestContext: ctx.requestContext,
          // Tool-heavy editor like developAgent — needs budget for the fix tool loop AND the
          // final structured emission, else `result.object` is undefined. [Source: dogfood debug]
          maxSteps: 50,
          structuredOutput: jsonStructuredOutput(qaFixOutputSchema),
        }),
      ),
    'qa/qaFixAgent',
    { attempts: 2, schema: qaFixOutputSchema, requestContext: ctx.requestContext },
  );
  if (fixOut.blocker.halted) {
    return {
      kind: 'halt',
      sentinel: await ctx.onHaltAt(
        'qa-fix-blocker',
        `## QA Escalation — Cycle ${ctx.cycleNum}: qa-fix blocker — ${fixOut.blocker.reason ?? 'fix structurally impossible'}`,
        ctx.gate.gate,
      ),
    };
  }
  // task.50 — record the files this fix changed so the next cycle re-reviews them (Phase 4d).
  ctx.qaFixFilesModified = fixOut.filesModified ?? [];

  // ── Story 13.8 (Task 4c) — qa-fix suspend point (after Step 8, before Step 9) ──
  // A qa-fix RESUME is handled by the top `else if (… === 'qa-fix')` branch (which skips to commit),
  // so this point is only reached on a genuine first arrival; the resumeData === undefined guard keeps
  // an on-halt resume re-run from mis-consuming its decision here. Persist qaStoryGateDraft = gate so
  // the qa-fix resume continues with the same gate, and qaResumePoint='qa-fix' to route the resume.
  if (ctx.qaClarGate && ctx.resumeData === undefined && fixOut.clarifications.length > 0) {
    const suspendState: WorkItemPipelineState = {
      ...ctx.resolved,
      qaCycleCount: ctx.cycleNum,
      qaStoryGateDraft: ctx.gate,
      qaResumePoint: 'qa-fix',
    };
    await ctx.setState(suspendState);
    const qaFixResumeLabel = 'Choose the qa-fix approach before the fix is committed';
    return {
      kind: 'suspend',
      sentinel: await suspendForApproval(
        {
          state: suspendState,
          setState: ctx.setState,
          resumeData: ctx.resumeData,
          suspend: ctx.suspend as NonNullable<QaCycleContext['suspend']>,
        },
        {
          gate: 'qa-clarifications',
          buildPayload: () => buildQaClarificationsPayload('qa-fix', fixOut.clarifications),
          resumeLabel: qaFixResumeLabel,
          // Task 31 — same shared-marker upsert as the qa-gate point: qa-fix's comment replaces the
          // qa-gate one (one rolling "current questions" comment per the marker). Non-blocking.
          onSuspend: makeClarificationOnSuspend(
            { prUrl: ctx.state.prUrl, issueRef: ctx.trackerIssueRef },
            {
              adapter: ctx.trackerAdapter,
              postPRComment: postPRCommentHook,
              postIssueComment: postIssueCommentHook,
              resumeLabel: qaFixResumeLabel,
            },
          ),
        },
      ),
    };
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
  if (!hasWorkingDiff(ctx.workingDir, [storyDirAbs])) {
    return {
      kind: 'halt',
      sentinel: await ctx.onHaltAt(
        'qa-empty-diff',
        `## QA Escalation — Cycle ${ctx.cycleNum}: qa-fix produced no changes — unfixable`,
        ctx.gate.gate,
        // task.61 F1 — "qa-fix produced no diff on a CONCERNS" is the precise unfixable condition
        // task.58 meant to name; the empty-diff site is where it actually manifests (the
        // actionable-vs-non-actionable split fires earlier, at the escape). Route it to the legible
        // `concerns-unfixable` terminal instead of the generic `halt` that finalise flattens to
        // `non-acceptance`. Acceptance is unchanged (both are non-accept); only the terminal is
        // legible. Leave FAIL / non-CONCERNS empty-diff cases on the default 'halt'.
        ctx.gate.gate === 'CONCERNS' ? 'concerns-unfixable' : 'halt',
      ),
    };
  }

  return { kind: 'gate' };
}

/**
 * task.115 (Phase 5) — unit 12a: the qa-gate RESUME branch of the Story 13.8 resume demux
 * (`resumingClar && state.qaResumePoint === 'qa-gate'`). Moved verbatim from the `execute` closure's
 * first `if` branch — the FIRST of the two resume branches lifted in Phase 5, the highest-risk phase
 * (§10 HIGH RISK #1), extracted last and one branch at a time. `resumeQaFix` (the `else if` branch) and
 * the first-pass `else` branch are NOT touched by this unit.
 *
 * Always returns `{ kind: 'gate' }` — it owns no halt/suspend site in the `PhaseResult` sense. The
 * `suspendForApproval` call inside it completes synchronously on this resume path (the primitive's
 * `onResolve` hook fires immediately because `resumeData` is already defined here) and is only ever
 * awaited, never returned — identical to the still-inline body before this extraction. The call site
 * still checks `result.kind === 'halt' || result.kind === 'suspend'` for the same uniform composition
 * contract every other unit's call site follows, even though that branch is structurally unreachable
 * here.
 *
 * Mutates SIX ctx fields — `resolved`, `cycleNum`, `gate`, `storyFileAbs`, `storyDirAbs`, `storyText` —
 * plus clears `resumeData` to `undefined` (consumed, AC4). All seven are copied back into the closure
 * locals of the same name at the call site immediately after the call returns, before the
 * `if (!skipToCommit)` block below (and the units 8–11 call sites nested inside it) read any of them —
 * the same copy-back idiom every prior unit's call site follows (task.115 §6 Phase 3 unit 1 note); there
 * is no stale-read window between the call and the copy-back.
 */
async function resumeQaGate(ctx: QaCycleContext): Promise<PhaseResult> {
  await suspendForApproval(
    {
      state: ctx.state,
      setState: ctx.setState,
      resumeData: ctx.resumeData,
      suspend: ctx.suspend as NonNullable<QaCycleContext['suspend']>,
    },
    {
      gate: 'qa-clarifications',
      buildPayload: () => ({}),
      onResolve: async (outcome) => {
        ctx.resolved = {
          ...ctx.state,
          suspendedFor: undefined,
          pendingApproval: undefined,
          approvalLog: appendApprovalLog(
            ctx.state.approvalLog,
            outcome.logEntry,
          ) as WorkItemPipelineState['approvalLog'],
          qaResumePoint: undefined,
          qaClarificationAnswers: extractAnswers(ctx.resumeData),
        };
        await ctx.setState(ctx.resolved);
      },
    },
  );
  ctx.cycleNum = ctx.state.qaCycleCount ?? 1;
  // Apply the waiver to the SAME gate the operator saw — WAIVED only with approver+reason (AC2); the
  // unchanged isQaGateExit (Step 5) enforces the WAIVED+attribution exit (IV1).
  ctx.gate = applyWaiverDecision(ctx.state.qaStoryGateDraft as QaGate, ctx.resumeData);
  ctx.storyFileAbs = (ctx.state.resolvedWorkItemFile ?? ctx.state.resolvedStoryFile) as string;
  ctx.storyDirAbs = path.dirname(ctx.storyFileAbs);
  ctx.storyText = readFileSync(ctx.storyFileAbs, 'utf8');
  ctx.resumeData = undefined; // consumed — downstream on-halt sites must suspend fresh (AC4)
  // FALL THROUGH to Step 4 onward reading `ctx.resolved` + the WAIVED-aware `ctx.gate` (copy-back at the
  // call site threads both into the closure locals `resolved`/`gate`).
  return { kind: 'gate' };
}

/**
 * task.115 (Phase 5) — unit 12b: the qa-fix RESUME branch of the Story 13.8 resume demux
 * (`resumingClar && state.qaResumePoint === 'qa-fix'`). Moved verbatim from the `execute` closure's
 * `else if` branch — the SECOND and final resume branch lifted in Phase 5. `resumeQaGate` (the `if`
 * branch, unit 12a, already extracted) and the first-pass `else` branch are NOT touched by this unit.
 * **Phase 5 completes with this extraction — Phase 6 (thinning the orchestrator + doc refresh) is all
 * that remains.**
 *
 * Always returns `{ kind: 'gate' }` — it owns no halt/suspend site in the `PhaseResult` sense, for the
 * same reason `resumeQaGate` does not: `suspendForApproval`'s `onResolve` hook fires synchronously on
 * this resume path (`resumeData` is already defined here). The call site still checks
 * `result.kind === 'halt' || result.kind === 'suspend'` for the same uniform composition contract every
 * other unit's call site follows, even though that branch is structurally unreachable here.
 *
 * Unlike `resumeQaGate`, this branch does NOT re-derive `gate` via `applyWaiverDecision` — the fix
 * already ran on the first pass against the gate that stood then (`state.qaStoryGateDraft`), so this
 * resume reuses that gate verbatim and additionally sets `skipToCommit = true` to jump straight to
 * commit/push (Step 9), bypassing `evaluateDecision`/`runQaFixPhase` (units 8/9) entirely — the ONE
 * extra mutation this branch has that `resumeQaGate` does not.
 *
 * Mutates SEVEN ctx fields — `resolved`, `cycleNum`, `gate`, `storyFileAbs`, `storyDirAbs`, `storyText`,
 * `skipToCommit` — plus clears `resumeData` to `undefined` (consumed, AC4). All eight are copied back
 * into the closure locals of the same name at the call site immediately after the call returns, before
 * the `if (!skipToCommit)` block below (and the units 8–11 call sites nested inside it) read any of
 * them — the same copy-back idiom `resumeQaGate`'s call site follows; there is no stale-read window
 * between the call and the copy-back.
 */
async function resumeQaFix(ctx: QaCycleContext): Promise<PhaseResult> {
  await suspendForApproval(
    {
      state: ctx.state,
      setState: ctx.setState,
      resumeData: ctx.resumeData,
      suspend: ctx.suspend as NonNullable<QaCycleContext['suspend']>,
    },
    {
      gate: 'qa-clarifications',
      buildPayload: () => ({}),
      onResolve: async (outcome) => {
        ctx.resolved = {
          ...ctx.state,
          suspendedFor: undefined,
          pendingApproval: undefined,
          approvalLog: appendApprovalLog(
            ctx.state.approvalLog,
            outcome.logEntry,
          ) as WorkItemPipelineState['approvalLog'],
          qaResumePoint: undefined,
          qaClarificationAnswers: extractAnswers(ctx.resumeData),
        };
        await ctx.setState(ctx.resolved);
      },
    },
  );
  ctx.cycleNum = ctx.state.qaCycleCount ?? 1;
  ctx.gate = ctx.state.qaStoryGateDraft as QaGate; // the gate that stood from the qa-gate pass / first gate
  ctx.storyFileAbs = (ctx.state.resolvedWorkItemFile ?? ctx.state.resolvedStoryFile) as string;
  ctx.storyDirAbs = path.dirname(ctx.storyFileAbs);
  ctx.storyText = readFileSync(ctx.storyFileAbs, 'utf8');
  ctx.resumeData = undefined; // consumed — downstream on-halt sites must suspend fresh (AC4)
  ctx.skipToCommit = true; // the fix already ran on the first pass — jump straight to commit/push (Step 9)
  // FALL THROUGH to Step 4 onward — the copy-back at the call site sets the closure `skipToCommit` local
  // to `true`, so `evaluateDecision`/`runQaFixPhase` are correctly SKIPPED, exactly as before this
  // extraction.
  return { kind: 'gate' };
}

/**
 * task.115 (Phase 3) — unit 11: Steps 11–12 (write the gate file for the non-exit cycle, append the QA
 * cycle log, persist the continue-path state patch, and return it). Moved verbatim from the `execute`
 * closure. Owns no halt/suspend site — this is the ONLY genuinely contiguous report region (§3); the
 * other 20+ report call sites stay in place across the still-inline gate/decision/qa-fix regions.
 *
 * Returns the plain output state patch directly, not `PhaseResult` — the normative orchestrator (§3) calls
 * this as the LAST expression in `execute`'s boundary callback (`return reportTailPhase(ctx);`), so its
 * return value IS `execute`'s return value and must match `qaLoopBodyOutputSchema`.
 */
async function reportTailPhase(
  ctx: QaCycleContext,
): Promise<z.infer<typeof qaLoopBodyOutputSchema>> {
  // ── Step 11 — write gate file for the non-exit cycle (Resume Artifact Contract) ──
  ctx.persistGateOnce(ctx.cycleNum); // task.55 — idempotent (already persisted above); preserves the contract

  // ── Step 12 — append the QA cycle log; continue the loop ──
  appendQaCycleLog(
    ctx.reportPath,
    ctx.cycleNum,
    ctx.gate.gate,
    ctx.gate.top_issues.length,
    'continue',
  );
  await ctx.setState({
    ...ctx.resolved,
    qaCycleCount: ctx.cycleNum,
    lastQaGate: ctx.gate.gate,
    // task.86 — distilled reason alongside lastQaGate (never diverges) on the non-exit cycle write.
    terminalGateReason: distilGateReason(ctx.gate, isNonActionableConcerns(ctx.gate)),
    qaHalted: false,
    // task.50 — carry this cycle's qa-fix file list to the next cycle's code-review run-condition.
    priorQaFixFilesModified: ctx.qaFixFilesModified,
    // task.98 — record this cycle's verdict + the real qa-fix disposition in the decision ledger.
    // This is the entry that knows `qaFixFilesModified`; the next cycle's judge sees it in its
    // preamble with the anti-relitigation instruction.
    qaDecisionLedger: appendQaLedgerEntry(
      ctx.state.qaDecisionLedger,
      buildQaLedgerEntry(
        ctx.cycleNum,
        ctx.gate,
        ctx.qaFixFilesModified.length > 0
          ? `qa-fix modified ${ctx.qaFixFilesModified.join(',')}`
          : 'qa-fix changed no files',
      ),
    ),
    // task.73 — one stage event per QA cycle (new site). The continue path chains events across
    // cycles: the next cycle's entry state carries this event, and appends its own.
    ...withStageEvent(ctx.resolved, 'qa-loop-body', {
      detail: `gate=${ctx.gate.gate} cycle=${ctx.cycleNum}`,
      tokensTotal: readRunTokenUsage(ctx.requestContext).totalTokens,
    }),
  });

  return {
    qaCycleCount: ctx.cycleNum,
    qaHalted: false,
    lastQaGate: ctx.gate.gate,
    lastFixCommitHash: ctx.fixCommitHash as string,
  };
}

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
      // task.50 — the files THIS cycle's qa-fix changed, persisted into state below so the NEXT cycle's
      // code-review run-condition re-reviews them (scoped). Stays [] on a qa-fix resume (the fix ran on the
      // first pass; its file list is not available here) ⇒ safe-degrade: next cycle skips the scoped
      // re-review rather than inventing one.
      // task.115 (Phase 3) — hoisted here (was declared just before the `if (!skipToCommit)` block) so
      // `runPreGateGuards` (unit 1) can construct a `QaCycleContext` before that point without a placeholder
      // value; still-`[]` until the qa-fix phase (unit 9) assigns it, unchanged from the original timing.
      let qaFixFilesModified: string[] = [];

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
            // task.115 (Phase 5) — unit 12a `resumeQaGate`. `resumeGateCtx` is constructed fresh here and
            // consumed synchronously; its six mutation outputs (`resolved`, `cycleNum`, `gate`,
            // `storyFileAbs`, `storyDirAbs`, `storyText`) plus the consumed `resumeData` are copied back
            // into the closure locals of the same name IMMEDIATELY below, before the `if (!skipToCommit)`
            // block reads any of them — same copy-back idiom as every prior unit (no stale-read window).
            const resumeGateCtx: QaCycleContext = {
              state,
              setState,
              requestContext,
              reportPath,
              epicId,
              storyId,
              workItemKind,
              workingDir,
              cycleNum,
              gate,
              trackerAdapter,
              trackerIssueRef,
              onHaltAt,
              persistGateOnce,
              resolved,
              qaFixFilesModified,
              suspend,
              resumeData,
            };
            const resumeGateResult = await resumeQaGate(resumeGateCtx);
            // `resumeQaGate` always returns `{ kind: 'gate' }` (it owns no halt/suspend site — see its doc
            // comment) — this check is kept for the same uniform composition contract every other unit's
            // call site follows.
            if (resumeGateResult.kind === 'halt' || resumeGateResult.kind === 'suspend') {
              return resumeGateResult.sentinel as never;
            }
            resolved = resumeGateCtx.resolved;
            cycleNum = resumeGateCtx.cycleNum;
            gate = resumeGateCtx.gate;
            storyFileAbs = resumeGateCtx.storyFileAbs as string;
            storyDirAbs = resumeGateCtx.storyDirAbs as string;
            storyText = resumeGateCtx.storyText as string;
            // `resumeQaGate` always clears `ctx.resumeData` to `undefined` (consumed, AC4) before
            // returning; assign the literal directly rather than copy `resumeGateCtx.resumeData` back —
            // `QaCycleContext['resumeData']` is typed `unknown` (a pure pass-through input elsewhere),
            // which is not assignable to the closure local's narrower resume-payload type.
            resumeData = undefined;
            // FALL THROUGH to Step 4 onward reading `resolved` + the WAIVED-aware `gate`.
          } else if (resumingClar && state.qaResumePoint === 'qa-fix') {
            // task.115 (Phase 5) — unit 12b `resumeQaFix` (final unit — Phase 5 completes here).
            // `resumeFixCtx` is constructed fresh here and consumed synchronously; its seven mutation
            // outputs (`resolved`, `cycleNum`, `gate`, `storyFileAbs`, `storyDirAbs`, `storyText`,
            // `skipToCommit`) plus the consumed `resumeData` are copied back into the closure locals of
            // the same name IMMEDIATELY below, before the `if (!skipToCommit)` block reads any of them —
            // same copy-back idiom as `resumeQaGate`'s call site (no stale-read window).
            const resumeFixCtx: QaCycleContext = {
              state,
              setState,
              requestContext,
              reportPath,
              epicId,
              storyId,
              workItemKind,
              workingDir,
              cycleNum,
              gate,
              trackerAdapter,
              trackerIssueRef,
              onHaltAt,
              persistGateOnce,
              resolved,
              qaFixFilesModified,
              suspend,
              resumeData,
            };
            const resumeFixResult = await resumeQaFix(resumeFixCtx);
            // `resumeQaFix` always returns `{ kind: 'gate' }` (it owns no halt/suspend site — see its
            // doc comment) — this check is kept for the same uniform composition contract every other
            // unit's call site follows.
            if (resumeFixResult.kind === 'halt' || resumeFixResult.kind === 'suspend') {
              return resumeFixResult.sentinel as never;
            }
            resolved = resumeFixCtx.resolved;
            cycleNum = resumeFixCtx.cycleNum;
            gate = resumeFixCtx.gate;
            storyFileAbs = resumeFixCtx.storyFileAbs as string;
            storyDirAbs = resumeFixCtx.storyDirAbs as string;
            storyText = resumeFixCtx.storyText as string;
            // `resumeQaFix` always clears `ctx.resumeData` to `undefined` (consumed, AC4) before
            // returning; assign the literal directly rather than copy `resumeFixCtx.resumeData` back —
            // same reasoning as `resumeQaGate`'s call site (the ctx field is typed `unknown`, narrower-
            // incompatible with the closure local's resume-payload type).
            resumeData = undefined;
            // `resumeQaFix` always sets `ctx.skipToCommit = true` — copy back before the `if
            // (!skipToCommit)` guard below reads it, so Steps 4–8 are correctly bypassed.
            skipToCommit = resumeFixCtx.skipToCommit as boolean;
            // FALL THROUGH to Step 4 onward reading `resolved` + `gate` with `skipToCommit` now `true`.
          } else {
            // ════════════ FIRST PASS — the existing body through Step 3 + the qa-gate suspend ════════════
            // ── Step 1 — increment the cycle counter ──
            // task.115 (Phase 3) — kept inline (NOT inside `runPreGateGuards`): `onHaltAt` reads this outer
            // `cycleNum` local directly, and unit 1's Step 2 cap check calls `ctx.onHaltAt` — so `cycleNum`
            // must already be correct in THIS scope before that call, not copied back after. See
            // `runPreGateGuards`'s doc comment for the regression this fixed.
            cycleNum = (state.qaCycleCount ?? 0) + 1;
            await setState({ ...state, qaCycleCount: cycleNum });
            console.log(`[pipeline:stage-5-6] qa cycle ${cycleNum}/${MAX_QA_CYCLES}`);

            // task.115 (Phase 3) — Steps 2, 2b are `runPreGateGuards`, unit 1 of the 12-unit extraction map.
            // `preGateCtx` is constructed fresh here and consumed synchronously — `gate` and
            // `qaFixFilesModified` are passed through unread/unassigned-this-cycle (runPreGateGuards never
            // touches them); the four real outputs are copied back into the closure locals of the same
            // name immediately below, before any other code runs (no dual-source-of-truth window).
            const preGateCtx: QaCycleContext = {
              state,
              setState,
              requestContext,
              reportPath,
              epicId,
              storyId,
              workItemKind,
              workingDir,
              cycleNum,
              gate,
              trackerAdapter,
              trackerIssueRef,
              onHaltAt,
              persistGateOnce,
              resolved,
              qaFixFilesModified,
            };
            const preGateResult = await runPreGateGuards(preGateCtx);
            if (preGateResult.kind === 'halt') return preGateResult.sentinel as never;
            if (preGateResult.kind === 'terminal') return preGateResult.statePatch as never;
            storyFileAbs = preGateCtx.storyFileAbs as string;
            storyDirAbs = preGateCtx.storyDirAbs as string;
            storyText = preGateCtx.storyText as string;
            let skipJudge = preGateCtx.skipJudge as boolean;
            let codeReviewContext = preGateCtx.codeReviewContext as string;

            // task.115 (Phase 3) — Step 2c is `runStaticGatePhase`, unit 2 of the 12-unit extraction map.
            // `staticGateCtx` is constructed fresh here and consumed synchronously; this unit produces no
            // output fields (see its doc comment), so there is nothing to copy back — only its `PhaseResult`
            // matters.
            const staticGateCtx: QaCycleContext = {
              state,
              setState,
              requestContext,
              reportPath,
              epicId,
              storyId,
              workItemKind,
              workingDir,
              cycleNum,
              gate,
              trackerAdapter,
              trackerIssueRef,
              onHaltAt,
              persistGateOnce,
              resolved,
              qaFixFilesModified,
              storyFileAbs,
            };
            const staticGateResult = await runStaticGatePhase(staticGateCtx);
            if (staticGateResult.kind === 'halt') return staticGateResult.sentinel as never;

            // task.115 (Phase 3) — Step 2d is `runTestGatePhase`, unit 3 of the 12-unit extraction map.
            // `testGateCtx` is constructed fresh here and consumed synchronously; its four outputs (`gate`,
            // `skipJudge`, `hadDeterministicGateSignalThisCycle`, `pkg`) are copied back into the closure
            // locals of the same name immediately below, before Step 2e (still inline, unit 4) reads any of
            // them. The `if (sandbox)` wrapper stays inline (unchanged) because it also scopes Step 2e/2f
            // (units 4-5, not yet extracted); `runTestGatePhase` independently re-derives `sandbox` from
            // `ctx.requestContext` (a pure lookup, safe to read twice).
            const sandbox = requestContext.get('sandbox') as WorkspaceSandbox | undefined;
            if (sandbox) {
              const testGateCtx: QaCycleContext = {
                state,
                setState,
                requestContext,
                reportPath,
                epicId,
                storyId,
                workItemKind,
                workingDir,
                cycleNum,
                gate,
                trackerAdapter,
                trackerIssueRef,
                onHaltAt,
                persistGateOnce,
                resolved,
                qaFixFilesModified,
                skipJudge,
                hadDeterministicGateSignalThisCycle,
              };
              const testGateResult = await runTestGatePhase(testGateCtx);
              if (testGateResult.kind === 'halt') return testGateResult.sentinel as never;
              gate = testGateCtx.gate;
              skipJudge = testGateCtx.skipJudge as boolean;
              hadDeterministicGateSignalThisCycle =
                testGateCtx.hadDeterministicGateSignalThisCycle as boolean;
              const pkg = testGateCtx.pkg as CommandResult;

              // task.115 (Phase 3) — Step 2e is `runLintGatePhase`, unit 4 of the 12-unit extraction map.
              // `lintGateCtx` is constructed fresh here and consumed synchronously; its three outputs
              // (`gate`, `skipJudge`, `hadDeterministicGateSignalThisCycle`) are copied back into the
              // closure locals of the same name immediately below, before Step 2f (still inline, unit 5)
              // reads any of them. `pkg` is unit 3's output, threaded through unchanged rather than
              // re-read (see `runLintGatePhase`'s doc comment).
              const lintGateCtx: QaCycleContext = {
                state,
                setState,
                requestContext,
                reportPath,
                epicId,
                storyId,
                workItemKind,
                workingDir,
                cycleNum,
                gate,
                trackerAdapter,
                trackerIssueRef,
                onHaltAt,
                persistGateOnce,
                resolved,
                qaFixFilesModified,
                skipJudge,
                hadDeterministicGateSignalThisCycle,
                pkg,
              };
              const lintGateResult = await runLintGatePhase(lintGateCtx);
              if (lintGateResult.kind === 'halt') return lintGateResult.sentinel as never;
              gate = lintGateCtx.gate;
              skipJudge = lintGateCtx.skipJudge as boolean;
              hadDeterministicGateSignalThisCycle =
                lintGateCtx.hadDeterministicGateSignalThisCycle as boolean;

              // task.115 (Phase 3) — Step 2f is `runFormatGatePhase`, unit 5 of the 12-unit extraction
              // map — the LAST of the three units sharing this `if (sandbox)` wrapper and the `pkg` read
              // (units 3/4/5). `formatGateCtx` is constructed fresh here and consumed synchronously; its
              // three outputs (`gate`, `skipJudge`, `hadDeterministicGateSignalThisCycle`) are copied
              // back into the closure locals of the same name immediately below, before Step 3 (still
              // inline) reads any of them. `pkg` is unit 3's output, threaded through unchanged rather
              // than re-read (see `runFormatGatePhase`'s doc comment).
              const formatGateCtx: QaCycleContext = {
                state,
                setState,
                requestContext,
                reportPath,
                epicId,
                storyId,
                workItemKind,
                workingDir,
                cycleNum,
                gate,
                trackerAdapter,
                trackerIssueRef,
                onHaltAt,
                persistGateOnce,
                resolved,
                qaFixFilesModified,
                skipJudge,
                hadDeterministicGateSignalThisCycle,
                pkg,
              };
              const formatGateResult = await runFormatGatePhase(formatGateCtx);
              if (formatGateResult.kind === 'halt') return formatGateResult.sentinel as never;
              gate = formatGateCtx.gate;
              skipJudge = formatGateCtx.skipJudge as boolean;
              hadDeterministicGateSignalThisCycle =
                formatGateCtx.hadDeterministicGateSignalThisCycle as boolean;
            }

            // ── Step 3 (mapper + LLM judge + qa-gate suspend) — GUARDED: only when no pre-judge gate FAILed ──
            if (!skipJudge) {
              // task.115 (Phase 3) — the task.40 code review, Story 10.5 mapper/lite-mode routing, task.98
              // ledger render, and task.83 pre-judge format pass are `runCodeReviewPhase`, unit 6 of the
              // 12-unit extraction map. `codeReviewCtx` is constructed fresh here and consumed synchronously;
              // its four outputs (`codeReviewContext`, `qaStoryPromptPreamble`, `codeReviewOut`,
              // `codeReviewRanThisCycle`) are copied back into the closure locals of the same name immediately
              // below, before the still-inline Step 3 judge invocation (unit 7, not yet extracted) reads any
              // of them.
              const codeReviewCtx: QaCycleContext = {
                state,
                setState,
                requestContext,
                reportPath,
                epicId,
                storyId,
                workItemKind,
                workingDir,
                cycleNum,
                gate,
                trackerAdapter,
                trackerIssueRef,
                onHaltAt,
                persistGateOnce,
                resolved,
                qaFixFilesModified,
                storyText,
                storyDirAbs,
                codeReviewContext,
              };
              const codeReviewResult = await runCodeReviewPhase(codeReviewCtx);
              if (codeReviewResult.kind === 'halt') return codeReviewResult.sentinel as never;
              codeReviewContext = codeReviewCtx.codeReviewContext as string;
              const qaStoryPromptPreamble = codeReviewCtx.qaStoryPromptPreamble as string;
              const codeReviewOut = codeReviewCtx.codeReviewOut;
              const codeReviewRanThisCycle = codeReviewCtx.codeReviewRanThisCycle as boolean;

              // task.115 (Phase 3) — the Step 3 judge invocation + the task.40 deterministic-blocking
              // append + the Story 13.8 qa-gate suspend point are `runJudgePhase`, unit 7 of the 12-unit
              // extraction map — the highest-complexity gate unit (it both calls the judge agent and owns
              // a suspend site). `judgeCtx` is constructed fresh here and consumed synchronously; its one
              // output (`gate`) is copied back into the closure local of the same name immediately below,
              // before Step 4 (still inline) reads it. A `{ kind: 'suspend' }` result propagates the
              // sentinel verbatim — the qa-gate suspend point's `as never` return, now surfaced through
              // `PhaseResult` instead of an inline `return (await suspendForApproval(...)) as never`.
              const judgeCtx: QaCycleContext = {
                state,
                setState,
                requestContext,
                reportPath,
                epicId,
                storyId,
                workItemKind,
                workingDir,
                cycleNum,
                gate,
                trackerAdapter,
                trackerIssueRef,
                onHaltAt,
                persistGateOnce,
                resolved,
                qaFixFilesModified,
                storyText,
                qaStoryPromptPreamble,
                codeReviewOut,
                codeReviewRanThisCycle,
                qaStoryAgent,
                runId,
                suspend,
                resumeData,
                qaClarGate,
              };
              const judgeResult = await runJudgePhase(judgeCtx);
              // `runJudgePhase` never returns `{ kind: 'halt' }` (it owns no `onHaltAt` site — confirmed
              // against the live code), but the check is kept for the same uniform composition contract
              // every prior unit's call site follows (codeReviewResult/formatGateResult/etc., §3).
              if (judgeResult.kind === 'halt' || judgeResult.kind === 'suspend') {
                return judgeResult.sentinel as never;
              }
              gate = judgeCtx.gate;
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

            // task.115 (Phase 4) — Steps 4, 5, 5a, 5b, 6 are `evaluateDecision`, unit 8 of the 12-unit
            // extraction map. `decisionCtx` is constructed fresh here and consumed synchronously; this
            // unit produces NO output fields (see its doc comment — none of Steps 4-6 mutate `gate`,
            // `resolved`, or any other closure local), so there is nothing to copy back — only its
            // `PhaseResult` matters. The `if (!skipToCommit)` guard and the pre-Step-4 side effects above
            // (persistGateOnce/upsertBugReports/wireQaCycleComment) stay inline, exactly where they are.
            const decisionCtx: QaCycleContext = {
              state,
              setState,
              requestContext,
              reportPath,
              epicId,
              storyId,
              workItemKind,
              workingDir,
              cycleNum,
              gate,
              trackerAdapter,
              trackerIssueRef,
              onHaltAt,
              persistGateOnce,
              resolved,
              qaFixFilesModified,
              storyText,
              resumeData,
              hadDeterministicGateSignalThisCycle,
              testTriageAgent,
            };
            const decisionResult = await evaluateDecision(decisionCtx);
            if (decisionResult.kind === 'halt') return decisionResult.sentinel as never;
            if (decisionResult.kind === 'terminal') {
              return decisionResult.statePatch as never;
            }

            // task.115 (Phase 4) — Steps 7, 8, 8b are `runQaFixPhase`, unit 9 of the 12-unit extraction
            // map, reached on `evaluateDecision`'s `{ kind: 'gate' }` fall-through. `qaFixCtx` is
            // constructed fresh here from the live closure locals; `qaFixFilesModified` is this unit's ONE
            // mutation output (task.50), copied back into the closure local synchronously right after the
            // call — before the still-inline `commitCtx`/`reportTailPhase` construction below reads it. See
            // the function's doc comment for why neither `onHaltAt` nor `persistGateOnce` can observe a
            // stale value in that window.
            const qaFixCtx: QaCycleContext = {
              state,
              setState,
              requestContext,
              reportPath,
              epicId,
              storyId,
              workItemKind,
              workingDir,
              cycleNum,
              gate,
              trackerAdapter,
              trackerIssueRef,
              onHaltAt,
              persistGateOnce,
              resolved,
              qaFixFilesModified,
              storyFileAbs,
              storyDirAbs,
              storyText,
              qaClarGate,
              resumeData,
              suspend,
              qaFixAgent,
            };
            const qaFixResult = await runQaFixPhase(qaFixCtx);
            if (qaFixResult.kind === 'halt') return qaFixResult.sentinel as never;
            if (qaFixResult.kind === 'suspend') return qaFixResult.sentinel as never;
            qaFixFilesModified = qaFixCtx.qaFixFilesModified;
          }

          // ════════════ Steps 9–12 — reached by the first-pass-after-fix AND the qa-fix-resume paths ════════════
          // task.55 — the qa-fix-RESUME path skips the `if (!skipToCommit)` block above, so persist here too
          // (before the qa-pr-diverged `onHaltAt` and the Step 11 write). Idempotent — a no-op on the
          // first-pass continue path (already persisted on entry to the Steps 4–8 block).
          //
          // task.115 (Phase 2) — Steps 9–10 (commit/push + the PR-diverged check) are `commitPhase`, unit
          // 10 of the 12-unit extraction map. `ctx` is constructed fresh from the live closure locals right
          // here and consumed synchronously — see the `QaCycleContext` doc comment for why this does not
          // create a dual-source-of-truth window.
          // task.115 (Phase 3) — the same `ctx` is reused for `reportTailPhase` (unit 11, Steps 11–12): both
          // `resolved` and `qaFixFilesModified` are already in scope from the still-inline gate/decision/
          // qa-fix regions, and `commitPhase` mutates `ctx.fixCommitHash` in place, so `reportTailPhase`
          // reads it back off the same object — no second construction, no snapshot.
          const commitCtx: QaCycleContext = {
            state,
            setState,
            requestContext,
            reportPath,
            epicId,
            storyId,
            workItemKind,
            workingDir,
            cycleNum,
            gate,
            trackerAdapter,
            trackerIssueRef,
            onHaltAt,
            persistGateOnce,
            resolved,
            qaFixFilesModified,
          };
          const commitResult = await commitPhase(commitCtx);
          if (commitResult.kind === 'halt') return commitResult.sentinel as never;
          return reportTailPhase(commitCtx);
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
