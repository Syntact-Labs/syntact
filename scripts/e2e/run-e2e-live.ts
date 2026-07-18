/**
 * Real-token LIVE e2e runner for the closed-loop eval framework (task.66 task path; task.70 story path).
 *
 * The zero-token sibling `run-e2e-file.ts` drives the develop-task AND develop-story spines against a local
 * `file://` origin with every agent stubbed — great for composition/routing, but it never exercises the
 * real models, real GitHub, or real token cost. THIS runner is the live variant: it drives
 * `developTaskWorkflow` OR `developStoryWorkflow` end-to-end against the LIVE `Gamaroff/syntact-dogfood`
 * repo with real agents and real tokens, then emits the SAME machine-readable {@link RunReport}
 * (`variant: 'live'`, real `tokenUsage`).
 *
 * KIND-AWARE (task.70). `--kind task` (default) drives develop-task against the dogfood `task.1` fixture
 * — task.66's original, unchanged behaviour. `--kind story` drives develop-story against a dogfood
 * `epic.1` story (default `story.1.1`), emits the first machine-verifiable develop-story live-accept
 * proof, and asserts the story-only structural Invariant 4 (the PR targets the epic branch). `--file <ref>`
 * overrides the work-item ref (taskRef / storyRef).
 *
 * It is `scripts/pipeline.ts` MINUS the readline clarification loop (fully autonomous — no approval
 * gates), reusing the same seams: the develop-{task,story} input schema + `createRun().start({
 * includeState:true })` + `classifyRunOutcome` + `formatRunTokenUsage`. (pipeline.ts's `buildInput` is not
 * importable here — that module calls `main()` at load — so its schema-selection branch is mirrored inline.)
 *
 * Because a live run is NON-deterministic (F5: the QA judge flips PASS↔CONCERNS on identical input), the
 * gate is tolerant: it asserts only INVARIANTS + BUDGET via `diffRunReport(mode: 'structural')` against an
 * in-memory expected-good baseline — accepted, terminalReason accept-class, PR opened, (story) PR targets
 * the epic branch, and duration/token ceilings — NEVER exact gate verdicts. The process exit code is 0
 * only when the run accepted AND the structural gate passed.
 *
 * Teardown (net-new — `workspace/cleanup.ts` sweeps only the LOCAL clone, never a pushed remote branch):
 * runs in a `finally` (even on failure) and deletes the pushed dogfood `feature/*` branch(es) on the
 * remote — for a story run that is BOTH the `feature/epic.{N}.*` and the `feature/story.{N}.{M}.*` branch —
 * then resets the clone's `docs/` fixtures to committed state. [project memory — syntact-dogfood-repo-invariant]
 * task.82 — branch deletion is SKIPPED when the run suspended at an approval gate or `E2E_LIVE_KEEP_BRANCHES`
 * is set, leaving the PR OPEN for review; the `docs/` fixture reset always runs.
 *
 * Usage (always via the npm script so the env-file + tsx flags are present):
 *   npm run e2e:live               # --kind task (dogfood task.1)
 *   npm run e2e:live:story         # --kind story (dogfood story.1.1)
 *   npm run e2e:live -- --kind story --file 1.2
 * Requires (opt-in, never echoed): GOOGLE_API_KEY + CRED_GAMAROFF_GIT_TOKEN (+ optional
 * CRED_GAMAROFF_GIT_USERNAME). Budget overrides: E2E_LIVE_MAX_DURATION_MS / E2E_LIVE_MAX_TOKENS.
 * HITL (task.82): E2E_LIVE_APPROVAL_GATES (comma gate list ⇒ suspend at the gate, exit 4) /
 * E2E_LIVE_KEEP_BRANCHES (leave branch + PR intact after the run).
 */
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { modelTierIds } from '../../src/mastra/agents/model-config.ts';
import {
  buildEvalRecord,
  evalRecordFilename,
  writeEvalRecord,
} from '../../src/mastra/evals/eval-record.ts';
import { serializeFindings } from '../../src/mastra/evals/finding.ts';
import { buildRunReport, serializeRunReport } from '../../src/mastra/evals/run-report.ts';
import type { RunReport } from '../../src/mastra/evals/run-report.ts';
import { recordLiveRunTokens } from '../../src/mastra/evals/record-live-run-tokens.ts';
import type { StageEvent } from '../../src/mastra/pipeline/state/stage-events.ts';
import {
  type BudgetCeilings,
  diffRunReport,
  formatRegressions,
} from '../../src/mastra/evals/run-report-diff.ts';
import { mastra } from '../../src/mastra/index.ts';
import { classifyRunOutcome } from '../../src/mastra/pipeline/agents/run-outcome.ts';
import {
  formatRunTokenUsage,
  type RunTokenUsage,
} from '../../src/mastra/pipeline/agents/usage-accounting.ts';
import { resolveApprovalGates } from '../../src/mastra/pipeline/gates/resolve-approval-gates.ts';
import { developStoryInputSchema } from '../../src/mastra/pipelines/develop-story/input-schema.ts';
import { developTaskInputSchema } from '../../src/mastra/pipelines/develop-task/input-schema.ts';
import { CYCLE_EXIT } from './dogfood-cycle-core.ts';
import { filterUnifiedDiff } from './eval-matrix-core.ts';
import { fetchPrDiff, parsePrNumber } from './pr-diff.ts';
import { deleteRemoteBranch, dogfoodToken, listDogfoodFeatureBranches } from './dogfood-remote.ts';
// task.71 — dogfood target constants + per-kind configs and the git remote helpers moved to the shared
// dogfood-remote modules (so the reset/cycle scripts can reuse them); imported back, behaviour unchanged.
import {
  configForKind,
  DEFAULT_MAX_DURATION_MS,
  DEFAULT_MAX_TOKENS,
  DOGFOOD_BASE_BRANCH,
  DOGFOOD_CREDENTIALS_REF,
  DOGFOOD_OWNER,
  DOGFOOD_REPO,
  DOGFOOD_REPO_URL,
  type KindConfig,
  type RunKind,
} from './dogfood-remote-core.ts';

/** Output dir for the freshly-emitted live report (gitignored, same as the file runner). */
const REPORT_DIR = '.e2e';
/** Where a regression's findings JSON is persisted — the input the advisory `e2e:findings` generator reads. */
const FINDINGS_DIR = path.join(REPORT_DIR, 'findings');
/** task.109 — where the opt-in captured artifact (eval record) is written, relocated by the archive step. */
const EVAL_DIR = path.join(REPORT_DIR, 'eval');
/** task.109 — pathspec scoping the captured diff to product code (excludes docs fixtures + the e2e scratch). */
const EVAL_PRODUCT_PATHS = ['.', ':(exclude)docs/**', ':(exclude).e2e/**'];

// Budget ceilings (env-overridable) — the volatile numbers the structural gate asserts. The defaults
// are shared via dogfood-remote-core so the cycle's preflight print never drifts (task.71 QA CR-2).

/** Minimal structural surface of a startable run — avoids the heavily-generic Workflow type (pipeline.ts). */
interface StartableRun {
  runId: string;
  start(opts: { inputData: unknown; outputOptions?: { includeState?: boolean } }): Promise<unknown>;
}
interface StartableWorkflow {
  createRun(): Promise<StartableRun>;
}

/** The subset of live-run state this runner reads (defensive — every field may be absent on early halt). */
interface LiveRunState {
  terminalReason?: string;
  tokenUsage?: RunTokenUsage | null;
  workItemBranch?: string;
  storyBranch?: string;
  /** task.70 — the parent epic branch a story run cuts (`feature/epic.{N}.*`); must be deleted in teardown. */
  epicBranch?: string;
  /** task.70 — the integration base (`develop`); recorded into the report's `prBaseBranch` for task runs. */
  baseBranch?: string;
  workingDir?: string;
  prUrl?: string;
  /** task.82 — set when the run suspends at an approval gate (e.g. pre-finalise); read to log the pause. */
  pendingApproval?: { gate?: string };
  [key: string]: unknown;
}
type RunResult = { status: string; state?: LiveRunState };

/** CLI options: which pipeline and (optionally) which work-item ref to drive. */
interface CliArgs {
  kind: RunKind;
  file: string | null;
}

/** Parse `--kind <task|story>` and `--file <ref>` (both `--k v` and `--k=v` forms). Throws on a bad `--kind`. */
function parseArgs(argv: string[]): CliArgs {
  const rest = argv.slice(2);
  let kind: RunKind = 'task';
  let file: string | null = null;
  for (let i = 0; i < rest.length; i++) {
    const a = rest[i];
    const eq = a.indexOf('=');
    const flag = eq !== -1 ? a.slice(0, eq) : a;
    const inline = eq !== -1 ? a.slice(eq + 1) : undefined;
    if (flag === '--kind') {
      const v = inline ?? rest[++i];
      if (v !== 'task' && v !== 'story') {
        throw new Error(`--kind must be "task" or "story" (got "${String(v ?? '')}")`);
      }
      kind = v;
    } else if (flag === '--file') {
      // Empty inline (`--file=`) is treated as absent → falls back to the kind default like an omitted
      // flag, and must NOT consume the next token (`inline` is '' only for the `=` form, so `??` keeps it).
      const v = inline ?? rest[++i];
      file = v && v.length > 0 ? v : null;
    }
  }
  return { kind, file };
}

function gitHeadSha(): string {
  try {
    return execFileSync('git', ['rev-parse', 'HEAD']).toString().trim();
  } catch {
    return 'unknown';
  }
}

/** A positive finite env number, else the fallback. */
function envNum(value: string | undefined, fallback: number): number {
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? n : fallback;
}

function resolveBudget(): BudgetCeilings {
  return {
    maxDurationMs: envNum(process.env.E2E_LIVE_MAX_DURATION_MS, DEFAULT_MAX_DURATION_MS),
    maxTokens: envNum(process.env.E2E_LIVE_MAX_TOKENS, DEFAULT_MAX_TOKENS),
  };
}

/**
 * The pushed feature branch(es) this run created, read from state. A task run has one (`workItemBranch ??
 * storyBranch`); a story run additionally pushed its parent `epicBranch` (task.70 — BOTH must be deleted).
 * De-duplicated, empty-filtered.
 */
function branchesFromState(state: LiveRunState | undefined): string[] {
  if (!state) return [];
  const candidates = [state.workItemBranch ?? state.storyBranch, state.epicBranch];
  return candidates.filter(
    (b, i): b is string => typeof b === 'string' && b.length > 0 && candidates.indexOf(b) === i,
  );
}

/** Reset the clone's `docs/` fixtures to committed state (the manual precondition, now automated). */
function resetDogfoodDocsFixtures(workingDir: string | undefined): void {
  if (!workingDir) {
    console.log(
      '  ↳ docs/ fixture reset: no workingDir in state (remote base branch was never mutated) — nothing to reset',
    );
    return;
  }
  if (!existsSync(workingDir)) {
    console.log(`  ↳ docs/ fixture reset: clone ${workingDir} already swept — nothing to reset`);
    return;
  }
  try {
    execFileSync('git', ['-C', workingDir, 'checkout', '--', 'docs/'], { stdio: 'pipe' });
    execFileSync('git', ['-C', workingDir, 'clean', '-fd', 'docs/'], { stdio: 'pipe' });
    console.log(`  ↳ docs/ fixtures reset to committed state in ${workingDir}`);
  } catch {
    console.warn(`  ⚠ docs/ fixture reset failed in ${workingDir} (non-fatal)`);
  }
}

/**
 * task.82 — should the pushed feature branch(es) + PR be LEFT INTACT after this run? True when the run
 * suspended at an approval gate (the PR must stay open for the human to review/merge) or when the
 * operator forced it via `E2E_LIVE_KEEP_BRANCHES`. When neither holds, teardown deletes the branches as
 * before (autonomous runs are byte-identical to today ⇒ PR auto-closes).
 */
function shouldKeepBranches(result: RunResult | undefined): boolean {
  return result?.status === 'suspended' || Boolean(process.env.E2E_LIVE_KEEP_BRANCHES);
}

/**
 * Net-new teardown (runs in a `finally`, even on failure). Deletes the pushed dogfood feature branch(es)
 * — a story run deletes BOTH the epic and story branches — and resets the clone's `docs/` fixtures. Never
 * throws: each deletion is individually guarded so a partial failure cannot mask the run's verdict.
 *
 * task.82 — when `keepBranches` is set (suspended run or `E2E_LIVE_KEEP_BRANCHES`), the remote branch
 * deletion is SKIPPED so the PR stays open for review; the local `docs/` fixture reset still runs (it is
 * clone hygiene, harmless with an open PR). Kept branches are swept by `dogfood-reset.ts` on the next cycle.
 */
function teardownDogfood(
  state: LiveRunState | undefined,
  config: KindConfig,
  keepBranches: boolean,
): void {
  console.log('\n== teardown: dogfood remote branch(es) + docs/ fixtures ==');
  if (keepBranches) {
    console.log(
      '  ↳ keep-branches — remote feature branch(es) + PR left OPEN for review (next cycle reset sweeps them)',
    );
  } else if (!dogfoodToken()) {
    console.warn('  ⚠ CRED_GAMAROFF_GIT_TOKEN unset — skipping remote branch deletion');
  } else {
    const fromState = branchesFromState(state);
    const branches =
      fromState.length > 0 ? fromState : listDogfoodFeatureBranches(config.teardownGlobs);
    if (branches.length === 0) {
      console.log(`  ↳ no ${config.teardownGlobs.join(' / ')} branch to delete`);
    }
    for (const b of branches) deleteRemoteBranch(b);
  }
  resetDogfoodDocsFixtures(state?.workingDir);
}

/**
 * The expected-good invariant baseline the actual live report is diffed against in structural mode:
 * accepted (status success + `completed`), a PR opened, no stable per-gate detail. Built in-memory so no
 * committed live baseline (which would only ever encode these same invariants) needs managing. The
 * story-only Invariant 4 (PR targets the epic branch) pattern-matches the ACTUAL report, not this baseline,
 * so the baseline's null `prBaseBranch` is intentional.
 */
function expectedInvariantBaseline(frameworkSha: string, config: KindConfig) {
  return buildRunReport(
    {
      status: 'success',
      state: {
        terminalReason: 'completed',
        prUrl: `${DOGFOOD_REPO_URL.replace(/\.git$/, '')}/pull/0`,
      },
    },
    { variant: 'live', kind: config.scenario, workItemRef: config.workItemRef, frameworkSha },
  );
}

/**
 * task.109 — opt-in generated-artifact capture. When `E2E_EVAL_CAPTURE` is set, capture the diff of the
 * run's generated code and write an eval record to `.e2e/eval/<scenario>.record.json`.
 *
 * Capture strategy (clone-independent by design): the develop workflow sweeps its own working clone BEFORE
 * `run.start()` returns, so `state.workingDir` is usually already gone by the time this runs. The robust
 * source is therefore the pushed PR's diff via the GitHub API — the feature branch + PR still exist here
 * (teardown deletes them only in the later `finally`). A still-present local clone is used as a fast path
 * when available. Fully additive + guarded: a no-op unless the env flag is set, and every failure is a
 * non-fatal warning so a normal run is byte-unchanged and never broken by capture.
 */
async function maybeCaptureEvalRecord(
  state: LiveRunState | undefined,
  config: KindConfig,
  runId: string | null,
): Promise<void> {
  if (!process.env.E2E_EVAL_CAPTURE) return;
  const baseRef = state?.baseBranch ?? DOGFOOD_BASE_BRANCH;
  let diff: string | null = null;
  let resolvedBase = baseRef;
  let headRef = 'HEAD';
  let productPaths: string[] = EVAL_PRODUCT_PATHS;

  // Fast path — a still-present local clone (some scenarios preserve it). `develop...HEAD` is the run's work.
  const workingDir = state?.workingDir;
  if (workingDir && existsSync(workingDir)) {
    const runGitDiff = (base: string): string =>
      execFileSync(
        'git',
        ['-C', workingDir, 'diff', `${base}...HEAD`, '--', ...EVAL_PRODUCT_PATHS],
        {
          encoding: 'utf8',
          maxBuffer: 64 * 1024 * 1024,
        },
      );
    try {
      diff = runGitDiff(baseRef);
    } catch {
      try {
        resolvedBase = `origin/${baseRef}`;
        diff = runGitDiff(resolvedBase);
      } catch {
        diff = null; // fall through to the PR-diff path
      }
    }
  }

  // Robust path — the clone is gone: fetch the pushed PR's diff via the GitHub API (product-scoped).
  if (diff === null) {
    const prNumber = parsePrNumber(state?.prUrl);
    const token = dogfoodToken();
    if (prNumber && token) {
      try {
        const full = await fetchPrDiff({
          owner: DOGFOOD_OWNER,
          repo: DOGFOOD_REPO,
          number: prNumber,
          token,
        });
        diff = filterUnifiedDiff(full, ['docs/', '.e2e/']);
        resolvedBase = `${baseRef} (via PR #${prNumber})`;
        headRef = `PR#${prNumber}`;
        productPaths = ['(PR diff, excluding docs/ and .e2e/)'];
      } catch (err) {
        console.warn(
          `⚠  eval-capture: PR diff fetch failed (${err instanceof Error ? err.message : err}) — skipping capture`,
        );
        return;
      }
    } else {
      console.warn(
        '⚠  eval-capture: no working clone and no PR to fetch — skipping artifact capture',
      );
      return;
    }
  }

  try {
    mkdirSync(EVAL_DIR, { recursive: true });
    const recordPath = path.join(EVAL_DIR, evalRecordFilename(config.scenario));
    writeEvalRecord(
      recordPath,
      buildEvalRecord({
        runId,
        scenario: config.scenario,
        baseRef: resolvedBase,
        headRef,
        productPaths,
        diff,
        capturedAt: new Date().toISOString(),
      }),
    );
    console.log(
      `↳ eval record captured: ${recordPath} (${diff.length} bytes diff, head=${headRef})`,
    );
  } catch (err) {
    console.warn(
      `⚠  eval-capture: failed to write eval record (${err instanceof Error ? err.message : err})`,
    );
  }
}

async function main(): Promise<number> {
  let args: CliArgs;
  try {
    args = parseArgs(process.argv);
  } catch (err) {
    console.error('✖', err instanceof Error ? err.message : err);
    return 2;
  }
  const config = configForKind(args.kind);
  const ref = args.file ?? config.defaultRef;

  const budget = resolveBudget();
  const frameworkSha = gitHeadSha();
  // task.74 — capture the effective per-tier model config (id strings only) at run start, so this live
  // run is attributable to the models it actually used (multi-LLM comparison under `MODEL_TIER_*`).
  const modelTiers = modelTierIds();
  mkdirSync(REPORT_DIR, { recursive: true });
  // Clear THIS scenario's stale findings from a prior run so a now-green run does not leave a stale
  // live.<scenario>.json that `npm run e2e:findings` would draft from. Scoped to the scenario file
  // (task.71) — a dir-wide sweep would also destroy file-variant findings and, under the cycle's
  // `--kind all`, the sibling scenario's findings. Recreated lazily by the persistence step on regression.
  rmSync(path.join(FINDINGS_DIR, `live.${config.scenario}.json`), { force: true });
  rmSync(path.join(FINDINGS_DIR, `live.${config.scenario}.stub.md`), { force: true });

  // Build the run input via the kind's schema (mirrors pipeline.ts's `buildInput` schema branch — that
  // module can't be imported here, it calls main() on load). task.82 — approvalGates now resolve from
  // E2E_LIVE_APPROVAL_GATES (unset ⇒ [] ⇒ fully autonomous, byte-identical to today's behaviour). When
  // set (e.g. `pre-finalise`), the run suspends at the gate and the `suspended` branch below leaves the
  // PR open for a human to review — the headless "pause-and-leave-open" HITL. resolveApprovalGates throws
  // on an unknown gate name, surfaced here as the usage-error exit.
  let approvalGates: string[];
  try {
    approvalGates = resolveApprovalGates(undefined, process.env.E2E_LIVE_APPROVAL_GATES);
  } catch (err) {
    console.error('✖ Invalid E2E_LIVE_APPROVAL_GATES:', err instanceof Error ? err.message : err);
    return 2;
  }
  let inputData: unknown;
  try {
    // task.99 SC4 — env-gated early-accept override: `E2E_LIVE_QA_EARLY_ACCEPT=false` disables the
    // task.98 early-accept exit for this live run, restoring strict PASS+zero-issue exit so a residual
    // finding routes to qa-fix and the loop oscillates to ≥2 cycles (the run3-style behaviour needed to
    // observe the cross-cycle decision ledger end-to-end). Unset ⇒ omitted ⇒ schema default (true) ⇒
    // byte-identical to today's autonomous behaviour. [task.99 SC4; escape hatch symmetric with qa_early_accept]
    const earlyAcceptOverride =
      process.env.E2E_LIVE_QA_EARLY_ACCEPT === 'false' ? { qaEarlyAccept: false } : {};
    inputData =
      args.kind === 'task'
        ? developTaskInputSchema.parse({
            repoUrl: DOGFOOD_REPO_URL,
            taskRef: ref,
            credentialsRef: DOGFOOD_CREDENTIALS_REF,
            baseBranch: DOGFOOD_BASE_BRANCH,
            // task.77 — the dogfood repo is self-owned (we author its .agents/skills), so this live
            // scenario opts in to the trusted tier; every other entry point stays fail-closed 'untrusted'.
            skillTrust: 'trusted',
            approvalGates,
            ...earlyAcceptOverride,
          })
        : developStoryInputSchema.parse({
            repoUrl: DOGFOOD_REPO_URL,
            storyRef: ref,
            credentialsRef: DOGFOOD_CREDENTIALS_REF,
            baseBranch: DOGFOOD_BASE_BRANCH,
            // task.77 — self-owned dogfood repo ⇒ trusted (see the task branch above).
            skillTrust: 'trusted',
            approvalGates,
            ...earlyAcceptOverride,
          });
  } catch (err) {
    console.error('✖ Invalid live run input:', err instanceof Error ? err.message : err);
    return 2;
  }

  const workflow = mastra.getWorkflow(config.workflowId) as unknown as StartableWorkflow;
  const run = await workflow.createRun();
  const gatesLabel = approvalGates.length > 0 ? approvalGates.join(', ') : 'autonomous, no gates';
  console.log(
    `▶ live e2e — dogfood ${config.scenario} (${args.kind}, ref=${ref}) run ${run.runId} (${gatesLabel}) · budget: ${budget.maxDurationMs}ms / ${budget.maxTokens} tokens`,
  );

  const startedAt = new Date().toISOString();
  const start = Date.now();
  let result: RunResult | undefined;
  let exitCode = 1;
  // task.113 — hoisted so the `finally` can record the central token-ledger row from the built report
  // (undefined ⇒ an early suspended/infra-error/crash exit → a `partial: true` tokens-so-far row).
  let report: RunReport | undefined;

  try {
    result = (await run.start({
      inputData,
      outputOptions: { includeState: true },
    })) as RunResult;

    // task.82 — pause-and-leave-open: the headless runner cannot interactively approve mid-run, so a
    // suspended terminal (gate active, e.g. pre-finalise) is NOT a regression. Branch BEFORE the tolerant
    // structural gate / buildRunReport (which assume an accept-class terminal): log the pending gate + PR
    // URL + the interactive resume hint, exit 4, and let the `finally` skip remote teardown
    // (shouldKeepBranches ⇒ true) so the PR stays open for a human to review/merge.
    if (result.status === 'suspended') {
      const state = result.state ?? {};
      console.log(
        `\n⏸  SUSPENDED at gate "${state.pendingApproval?.gate ?? '(unknown)'}" — PR left OPEN for review.`,
      );
      console.log(`   PR: ${state.prUrl ?? '(none)'}`);
      console.log(
        `   Resume interactively: npm run pipeline -- --kind ${args.kind} --file ${ref} --gates ${process.env.E2E_LIVE_APPROVAL_GATES ?? approvalGates.join(',')}`,
      );
      console.log(formatRunTokenUsage(state.tokenUsage ?? undefined));
      exitCode = CYCLE_EXIT.suspended;
      return exitCode;
    }

    // task.96 — INCONCLUSIVE terminal: a transport/infra blackout exhausted the bounded transport-retry
    // (`withTransportRetry`), so the QA-loop degraded to `terminalReason='infra-error'` (a preserve-return,
    // status stays `success`) instead of crashing with `terminalReason=null`. Like the task.82 suspended
    // branch, this is NOT a substantive regression — branch BEFORE `classifyRunOutcome` / the tolerant
    // structural gate / `buildRunReport` (which assume an accept-class terminal; `classifyRunOutcome`
    // reports `infra-error` as accepted=false, which would trip the [high] structural-regression detector
    // and drag the accept-rate trend on an environmental blip). Log an `[inconclusive]` line + partial
    // token usage, exit `CYCLE_EXIT.inconclusive`, and SKIP the accepted / structural-regression check
    // entirely. Remote teardown is left unchanged (a throwaway dogfood run — re-run when connectivity
    // returns); the run's own workspace clone is preserved by `classifyCleanup` (infra-error ⇒ preserve).
    const infraState = result.state ?? {};
    if (infraState.terminalReason === 'infra-error') {
      console.log(
        `\n⚠  [inconclusive] Run hit a transport/infra error (terminalReason=infra-error) that exhausted ` +
          `the bounded retry. This is NOT a QA regression — the accepted / structural-regression check and ` +
          `the accept-rate trend are skipped. Re-run when connectivity is restored.`,
      );
      console.log(`   PR: ${infraState.prUrl ?? '(none)'}`);
      console.log(formatRunTokenUsage(infraState.tokenUsage ?? undefined));
      exitCode = CYCLE_EXIT.inconclusive;
      return exitCode;
    }

    const durationMs = Date.now() - start;
    const state = result.state ?? {};
    const outcome = classifyRunOutcome(result.status, state.terminalReason);
    const tokenUsage = state.tokenUsage?.totalTokens ?? null;

    // Same artifact schema as the file variant — task.66 is where real tokens first populate the report.
    // task.70 — `prBaseBranch` is sourced from state (epicBranch ?? baseBranch) inside buildRunReport.
    report = buildRunReport(result, {
      variant: 'live',
      kind: config.scenario,
      workItemRef: config.workItemRef,
      frameworkSha,
      runId: run.runId,
      startedAt,
      finishedAt: new Date().toISOString(),
      durationMs,
      tokenUsage,
      // task.74 — the effective model config resolved at run start (real models; file variant omits it).
      modelTiers,
    });

    const reportPath = path.join(REPORT_DIR, `live.${config.scenario}.report.json`);
    writeFileSync(reportPath, serializeRunReport(report));

    // task.109 — capture the generated diff HERE, before the `finally` teardown deletes the branch/PR.
    // Opt-in (E2E_EVAL_CAPTURE) and non-fatal, so normal runs are byte-unchanged. Awaited: the robust path
    // fetches the pushed PR's diff via the GitHub API (the workflow already swept the local clone).
    await maybeCaptureEvalRecord(state, config, run.runId);

    console.log(`\n${outcome.label}`);
    console.log(formatRunTokenUsage(state.tokenUsage ?? undefined));
    console.log(
      `✓ ${config.scenario}: accepted=${report.stable.accepted} terminalReason=${report.stable.terminalReason} prBaseBranch=${report.stable.prBaseBranch} → ${reportPath} (${durationMs}ms)`,
    );

    // Tolerant gate: invariants (accepted / terminal class / PR opened / story PR→epic branch) + budget
    // ceilings. Never the exact QA gate verdict — a benign F5 PASS↔CONCERNS flip that still accepts stays green.
    const diff = diffRunReport(expectedInvariantBaseline(frameworkSha, config), report, {
      mode: 'structural',
      budget,
    });
    console.log(formatRegressions(diff));

    if (!diff.ok) {
      // Persist the findings so the advisory generator has a real input (task.67). Mirrors the file
      // runner; named with the `live.` prefix like the live report to keep file/live findings distinct.
      mkdirSync(FINDINGS_DIR, { recursive: true });
      const findingsPath = path.join(FINDINGS_DIR, `live.${config.scenario}.json`);
      writeFileSync(findingsPath, serializeFindings(diff.regressions));
      console.log(
        `↳ findings written: ${findingsPath} — run \`npm run e2e:findings\` to draft a fix task`,
      );
    }

    exitCode = outcome.exitCode !== 0 || !diff.ok ? 1 : 0;
  } finally {
    // task.113 — universal per-run token ledger: record BEFORE teardown so even a suspended/infra-error
    // early-return (report undefined ⇒ partial row) or a crash still leaves a central row (closes the
    // pre-commit null gap). run-e2e-live is the syntact self-run harness ⇒ writeCentralLedger: true. Its
    // work-item docs ARE baseline-compared (dogfood golden), so the Phase-6 Dev-Record token block is NOT
    // written on this path — that guard lives at the commit step (writeDevRecordTokens), independent of this.
    const st: LiveRunState = result?.state ?? {};
    // task.113 — 'live-runner' for a standalone `e2e:live`; dogfood-cycle sets TOKEN_LEDGER_ENTRYPOINT so a
    // cycle-launched run (and, transitively, eval-matrix) tags its row 'dogfood-cycle'. Guard the enum.
    const ledgerEntrypoint =
      process.env.TOKEN_LEDGER_ENTRYPOINT === 'dogfood-cycle' ? 'dogfood-cycle' : 'live-runner';
    recordLiveRunTokens({
      entrypoint: ledgerEntrypoint,
      runId: run.runId,
      report,
      usage: st.tokenUsage ?? undefined,
      stageEvents: Array.isArray(st.stageEvents) ? (st.stageEvents as StageEvent[]) : undefined,
      workItem: config.scenario,
      frameworkSha,
      terminalReason: st.terminalReason ?? null,
      partial: report === undefined,
      writeCentralLedger: true,
    });
    teardownDogfood(result?.state, config, shouldKeepBranches(result));
  }

  return exitCode;
}

// Force exit once main resolves: the Mastra runtime + LibSQLStore hold open handles that would otherwise
// keep the event loop alive and hang the nightly CI job. Mirrors run-e2e-file.ts / scripts/pipeline.ts.
main()
  .then((code) => process.exit(code))
  .catch((err) => {
    console.error(err);
    process.exit(1);
  });
