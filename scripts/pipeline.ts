// Interactive single-session pipeline runner (task.32) — draws the developer who runs the workflow into
// the clarification loop. Starts a gated `developStoryWorkflow` / `developTaskWorkflow` run, and on each
// clarification suspend renders the structured questions in the terminal, reads the developer's picks,
// maps them with task.30's `mapClarificationsToResume`, and resumes via the existing
// `resumeDevelopStoryRun` entrypoint — passing the IN-MEMORY suspended `state` straight back as
// `snapshotState` (single process; no storage load). The loop exits on a terminal status.
//
// `approvalGates` (and repoUrl / ref / credentialsRef / baseBranch) are fields of the RUN INPUT
// (developStoryInputSchema / developTaskInputSchema) — the spine's provision/parse/resolve steps build
// all workspace state from the input, so NO `initialState` is passed (unlike the gate harnesses, which
// are throwaway passthrough-input workflows that skip provisioning).
//
// Run:  npm run pipeline -- --kind story --file <ref> --gates review-clarifications,qa-clarifications
//   (package.json wires `node --env-file-if-exists=.env --import tsx scripts/pipeline.ts`; `tsx` is
//   required because this pulls `src/mastra/index.ts` → `@mastra/core`, which does not load under
//   `node --experimental-strip-types`. Relative imports carry `.ts` per the scripts/ convention.)
import { execFileSync } from 'node:child_process';
import { createInterface } from 'node:readline/promises';
import { stdin as input, stdout as output } from 'node:process';
import { mastra } from '../src/mastra/index.ts';
import { recordLiveRunTokens } from '../src/mastra/evals/record-live-run-tokens.ts';
import type { StageEvent } from '../src/mastra/pipeline/state/stage-events.ts';
import {
  resumeDevelopStoryRun,
  type ResumableWorkflow,
} from '../src/mastra/pipeline/workspace/resume-run.ts';
import { developStoryInputSchema } from '../src/mastra/pipelines/develop-story/input-schema.ts';
import { developTaskInputSchema } from '../src/mastra/pipelines/develop-task/input-schema.ts';
import { reviewClarificationsResumeSchema } from '../src/mastra/pipeline/gates/payloads/review-clarifications-payload.ts';
import { qaClarificationsResumeSchema } from '../src/mastra/pipeline/gates/payloads/qa-clarifications-payload.ts';
import {
  mapClarificationsToResume,
  type ClarificationsPayload,
} from '../src/mastra/pipeline/gates/clarification-surface.ts';
import { resolveApprovalGates } from '../src/mastra/pipeline/gates/resolve-approval-gates.ts';
import { approvalResumeSchema } from '../src/mastra/pipeline/gates/approval-decision.ts';
import type { WorkItemPipelineState } from '../src/mastra/pipeline/state/work-item-extension.ts';
import { formatRunTokenUsage } from '../src/mastra/pipeline/agents/usage-accounting.ts';
import { classifyRunOutcome } from '../src/mastra/pipeline/agents/run-outcome.ts';
import { parseClarificationAnswers, printBatches } from './clarification-prompt.ts';

/** QA gates carry the optional waiver leg; review gates do not. Both accept `{ decision, answers }`. */
const schemaForGate = (gate: string) =>
  gate.startsWith('qa') ? qaClarificationsResumeSchema : reviewClarificationsResumeSchema;

/**
 * The `pre-finalise` suspend payload (`buildPreFinalisePayload`) — gate context only, NO batches. Every
 * field is optional here because this runner only reads it for display. [gates/payloads/pre-finalise-payload.ts]
 */
type PreFinalisePayload = {
  gate?: string;
  dodSummary?: string;
  prUrl?: string;
  qaGate?: string;
};

/** The suspend payload for any driven gate: a clarification batch, a pre-finalise context, or neither. */
type ApprovalPayload = ClarificationsPayload | PreFinalisePayload;

/** The shape `run.start` / `resumeDevelopStoryRun` return with `{ includeState: true }`. */
type RunResult = {
  status: string;
  state: WorkItemPipelineState & {
    pendingApproval?: { gate?: string; payload?: ApprovalPayload };
  };
};

/**
 * task.82 — prompt the developer to approve/deny the `pre-finalise` gate. Prints the DoD summary + PR URL
 * carried in the gate payload (built by `buildPreFinalisePayload` BEFORE the accept-write), then reads a
 * y/N answer + optional note. Maps to the canonical `{ decision, note? }` resume shape: `y`/`yes` ⇒
 * `approve` (fall through to accept + DoD-comment + tracker-close), anything else ⇒ `deny` (the finalise
 * step `bail()`s, leaving the work item un-accepted and the tracker untouched). [approval-decision.ts]
 */
async function promptPreFinalise(
  rl: ReturnType<typeof createInterface>,
  payload: PreFinalisePayload | undefined,
): Promise<unknown> {
  console.log(
    '\n⏸  pre-finalise gate — review before the run accepts the work item and closes the PR.',
  );
  if (payload?.dodSummary) console.log(`   ${payload.dodSummary}`);
  console.log(`   PR: ${payload?.prUrl ?? '(no PR URL in state)'}`);
  if (payload?.qaGate) console.log(`   QA gate: ${payload.qaGate}`);
  const answer = (await rl.question('Approve finalise? [y/N] ')).trim().toLowerCase();
  const decision = answer === 'y' || answer === 'yes' ? 'approve' : 'deny';
  const note = (await rl.question('Optional note (blank to skip) > ')).trim();
  return approvalResumeSchema.parse({ decision, ...(note ? { note } : {}) });
}

/**
 * task.82 — prompt the developer to resolve the cross-cutting `on-halt` gate: continue (proceed past the
 * HALT), abort (teardown), or override. Maps to `approvalResumeSchema` decisions continue/abort/override.
 * Anything unrecognised defaults to `abort` — the safe teardown choice for an unanswered HALT.
 */
async function promptOnHalt(
  rl: ReturnType<typeof createInterface>,
  payload: PreFinalisePayload | undefined,
): Promise<unknown> {
  console.log('\n⏸  on-halt gate — the run reached a terminal HALT and is awaiting your decision.');
  if (payload?.dodSummary) console.log(`   ${payload.dodSummary}`);
  const answer = (await rl.question('Decision — [c]ontinue / [a]bort / [o]verride? '))
    .trim()
    .toLowerCase();
  const decision =
    answer === 'c' || answer === 'continue'
      ? 'continue'
      : answer === 'o' || answer === 'override'
        ? 'override'
        : 'abort';
  const note = (await rl.question('Optional note (blank to skip) > ')).trim();
  return approvalResumeSchema.parse({ decision, ...(note ? { note } : {}) });
}

/** Minimal structural surface of a startable run — avoids importing the heavily-generic Workflow type. */
interface StartableRun {
  runId: string;
  start(opts: { inputData: unknown; outputOptions?: { includeState?: boolean } }): Promise<unknown>;
}
interface StartableWorkflow {
  createRun(): Promise<StartableRun>;
}

/** Parse `--key value` and `--key=value`; a flag with no value (or followed by `--x`) becomes `true`. */
function parseArgs(argv: string[]): Record<string, string | boolean> {
  const out: Record<string, string | boolean> = {};
  const rest = argv.slice(2);
  for (let i = 0; i < rest.length; i++) {
    const a = rest[i];
    if (!a.startsWith('--')) continue;
    const eq = a.indexOf('=');
    if (eq !== -1) {
      out[a.slice(2, eq)] = a.slice(eq + 1);
      continue;
    }
    const key = a.slice(2);
    const next = rest[i + 1];
    if (next === undefined || next.startsWith('--')) {
      out[key] = true;
    } else {
      out[key] = next;
      i++;
    }
  }
  return out;
}

const USAGE = `Interactive pipeline runner (task.32)

Usage:
  npm run pipeline -- --kind <story|task> --file <ref> [--gates a,b] [run-input flags]

Required:
  --kind story|task        Which workflow to start.
  --file <ref>             Work-item reference (path / dir / bare id / GH issue / Jira key),
                           relative to the target repo clone. Maps to storyRef / taskRef.

Common:
  --gates a,b              Opt-in approval gates (env PIPELINE_APPROVAL_GATES; default: none ⇒ fully
                           autonomous, no prompts). Comma list, validated — an unknown name fails loud.
                           All four gates are interactively driven by this runner:
                             review-clarifications  restore the review clarifying-question interview
                             qa-clarifications      restore the QA interview / waiver prompt
                             pre-finalise           approve/deny before the run accepts + closes the PR
                             on-halt                continue/abort/override a terminal HALT

Run input (CLI flag, else env, else schema default):
  --repo-url <url>         repoUrl            (env PIPELINE_REPO_URL)
  --credentials-ref <ref>  credentialsRef     (env PIPELINE_CREDENTIALS_REF)
  --base-branch <name>     baseBranch         (env PIPELINE_BASE_BRANCH; default "develop")
  --jira-base-url <url>    jiraBaseUrl        (env PIPELINE_JIRA_BASE_URL, else JIRA_URL)
  --tracker <github|jira|bitbucket>           (env PIPELINE_TRACKER)
  --repo-host <github|bitbucket>              (env PIPELINE_REPO_HOST)
  --trust-repo             skillTrust=trusted (default untrusted/fail-closed; task.77 — only for repos whose .agents/skills you author)

The runner answers clarification questions in the SAME session that started the run; cross-process
resume by runId is out of scope (the suspended snapshot lives only in this process's memory).`;

/** Assemble + validate the run input from CLI flags / env, applying schema defaults. */
function buildInput(kind: 'story' | 'task', args: Record<string, string | boolean>) {
  const str = (k: string) => (typeof args[k] === 'string' ? (args[k] as string) : undefined);
  // task.82 — resolve gates through the shared resolver: `--gates a,b`, else env PIPELINE_APPROVAL_GATES,
  // else [] (autonomous). Validates each name against approvalGateEnum and throws on an unknown one, so a
  // typo fails loud here (surfaced as an "Invalid run input" usage error) rather than silently running
  // autonomously. Empty ⇒ [] is left in `raw` so the schema `.default([])` is a no-op either way.
  const approvalGates = resolveApprovalGates(str('gates'));
  const refKey = kind === 'task' ? 'taskRef' : 'storyRef';
  const raw: Record<string, unknown> = {
    repoUrl: str('repo-url') ?? process.env.PIPELINE_REPO_URL,
    [refKey]: str('file'),
    credentialsRef: str('credentials-ref') ?? process.env.PIPELINE_CREDENTIALS_REF,
    baseBranch: str('base-branch') ?? process.env.PIPELINE_BASE_BRANCH,
    jiraBaseUrl: str('jira-base-url') ?? process.env.PIPELINE_JIRA_BASE_URL ?? process.env.JIRA_URL,
    trackerOverride: str('tracker') ?? process.env.PIPELINE_TRACKER,
    repoHost: str('repo-host') ?? process.env.PIPELINE_REPO_HOST,
    approvalGates,
    // task.77 — opt-in trust seam. Absent ⇒ undefined ⇒ dropped below ⇒ schema default 'untrusted'
    // (fail-closed). Pass --trust-repo only when running against a repo whose .agents/skills you author.
    skillTrust: args['trust-repo'] ? 'trusted' : undefined,
  };
  // Drop undefined so zod `.default()` / `.optional()` apply cleanly instead of failing on explicit undefined.
  for (const k of Object.keys(raw)) if (raw[k] === undefined) delete raw[k];
  const schema = kind === 'task' ? developTaskInputSchema : developStoryInputSchema;
  return schema.parse(raw);
}

/** git HEAD of the syntact framework at run time (for the task.113 token-ledger row). Empty on failure. */
function resolveFrameworkSha(): string {
  try {
    return execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim();
  } catch {
    return '';
  }
}

async function main(): Promise<number> {
  const args = parseArgs(process.argv);
  if (args.help || args.h) {
    console.log(USAGE);
    return 0;
  }
  if (args.kind !== 'story' && args.kind !== 'task') {
    console.error(
      `--kind must be "story" or "task" (got "${String(args.kind ?? '')}")\n\n${USAGE}`,
    );
    return 2;
  }
  if (typeof args.file !== 'string') {
    console.error(`--file <ref> is required\n\n${USAGE}`);
    return 2;
  }
  const kind = args.kind;

  let inputData: ReturnType<typeof buildInput>;
  try {
    inputData = buildInput(kind, args);
  } catch (err) {
    console.error('✖ Invalid run input:', err instanceof Error ? err.message : err);
    return 2;
  }

  const workflow = (kind === 'task'
    ? mastra.getWorkflow('developTaskWorkflow')
    : mastra.getWorkflow('developStoryWorkflow')) as unknown as StartableWorkflow;

  // task.113 (Phase 6) — pipeline.ts is the genuine production entrypoint, so its work item's
  // Dev/Implementation Record SHOULD carry the `### Token Usage` block. Signal the in-process commit step
  // (which reads this env), unless a deployer explicitly overrode it. The file/dogfood harnesses never set
  // this, so their baseline-compared golden docs stay untouched — the inverse of `writeCentralLedger`.
  if (process.env.PIPELINE_WRITE_DEV_RECORD_TOKENS === undefined) {
    process.env.PIPELINE_WRITE_DEV_RECORD_TOKENS = '1';
  }

  const run = await workflow.createRun();
  const { runId } = run;
  const frameworkSha = resolveFrameworkSha();
  const gatesLabel = inputData.approvalGates.join(', ') || 'none — fully autonomous';
  console.log(`▶ Starting ${kind} run ${runId} (gates: ${gatesLabel})`);

  const rl = createInterface({ input, output });
  // task.113 — `state` is hoisted (and `reachedTerminal` tracked) so the `finally` can record the central
  // token-ledger row even when the run crashes before its terminal (a `partial: true` tokens-so-far row).
  let state: RunResult['state'] | undefined;
  let reachedTerminal = false;
  try {
    let status: string;
    ({ status, state } = (await run.start({
      inputData,
      outputOptions: { includeState: true },
    })) as RunResult);

    while (status === 'suspended') {
      const gate = state.pendingApproval?.gate ?? '(unknown)';
      const payload = state.pendingApproval?.payload;
      let resumeData: unknown;

      if (payload && 'batches' in payload && payload.batches) {
        // ── clarification gate (review-clarifications / qa-clarifications) — UNCHANGED answer flow ──
        console.log(`\n${printBatches(payload)}\n`);
        const rawLines: string[] = [];
        for (const b of payload.batches) {
          // One line per question so a free-text "Other:" answer may itself contain commas.
          rawLines.push(await rl.question(`${b.header} > `));
        }
        try {
          const selections = parseClarificationAnswers(rawLines, payload.batches);
          resumeData = mapClarificationsToResume(
            payload.batches,
            selections,
            schemaForGate(payload.gate),
          );
        } catch (err) {
          console.error(
            '\n✖ Could not map your answers:',
            err instanceof Error ? err.message : err,
          );
          console.error(
            'Re-run and answer each question with an option number, an option label, or "Other: <text>".',
          );
          return 2;
        }
      } else if (gate === 'pre-finalise') {
        // task.82 — approve/deny the accept-and-close checkpoint.
        resumeData = await promptPreFinalise(rl, payload as PreFinalisePayload | undefined);
      } else if (gate === 'on-halt') {
        // task.82 — continue/abort/override a terminal HALT.
        resumeData = await promptOnHalt(rl, payload as PreFinalisePayload | undefined);
      } else {
        console.error(`\n⚠ Suspended on a gate this runner cannot drive: ${gate}.`);
        console.error(
          'Driven gates: review-clarifications, qa-clarifications, pre-finalise, on-halt.',
        );
        console.error('Resume it from Studio or a dedicated decision runner. Exiting.');
        return 2;
      }

      ({ status, state } = (await resumeDevelopStoryRun({
        workflow: workflow as unknown as ResumableWorkflow<RunResult>,
        runId,
        snapshotState: state,
        resumeData,
        outputOptions: { includeState: true },
      })) as RunResult);
    }

    reachedTerminal = true;
    // A `bail()`-based terminal (finalise non-acceptance, on-halt/abort/deny teardown) arrives as
    // `status === 'success'` even though the work item was NOT accepted — so reconcile the workflow status
    // with `state.terminalReason` (the state-schema contract) into a single operator-facing verdict +
    // exit code, instead of keying success on `status` alone. [dogfood 2026-06-30 — false-success report]
    const outcome = classifyRunOutcome(status, state.terminalReason);
    console.log(`\n${outcome.label}`);
    // task.46 — per-run token total. The running total lives on the shared requestContext counter every
    // agent call feeds; finalise + the Stage-8 commit step copy it into `state.tokenUsage` (finalise now
    // also writes it on its non-acceptance terminal, so real spend is surfaced even when commit is skipped).
    console.log(formatRunTokenUsage(state.tokenUsage));
    return outcome.exitCode;
  } finally {
    rl.close();
    // task.113 — universal per-run token ledger. `writeCentralLedger` is an EXPLICIT opt-in
    // (PIPELINE_WRITE_CENTRAL_LEDGER=1) for a syntact self-run; a production run of an external target repo
    // leaves it unset — its per-repo docs/development/token-cost-ledger.md is the record there, and writing
    // syntact's docs/testing/ would be wrong. NOT a git-basename sniff (brittle for forks / renames).
    const st = state as (RunResult['state'] & { stageEvents?: unknown }) | undefined;
    recordLiveRunTokens({
      entrypoint: 'pipeline',
      runId,
      usage: st?.tokenUsage ?? undefined,
      stageEvents: Array.isArray(st?.stageEvents) ? (st?.stageEvents as StageEvent[]) : undefined,
      workItem: typeof args.file === 'string' ? args.file : null,
      frameworkSha,
      terminalReason: st?.terminalReason ?? null,
      partial: !reachedTerminal,
      writeCentralLedger: process.env.PIPELINE_WRITE_CENTRAL_LEDGER === '1',
    });
  }
}

main()
  .then((code) => process.exit(code))
  .catch((err) => {
    console.error(err);
    process.exit(1);
  });
