/**
 * Isolated QA judge-replay determinism study runner (task.87 Phase 1).
 *
 * Replays ONE fixed QA-loop input against the QA judge N times and measures the run-to-run spread of the
 * structured gate verdict (`PASS ↔ CONCERNS ↔ FAIL`). The input is held byte-constant across reps, so the
 * observed spread is attributable to the judge model's own SAMPLING — exactly the variance task.87 pins
 * `temperature: 0` to remove. Arms:
 *   - `--label before`  (no `--temperature`)  → provider-default sampling (the pre-pin regime)
 *   - `--label after  --temperature 0`        → greedy decoding (the pinned regime, = qaStoryAgent's
 *                                               `modelSettings.temperature` deliverable)
 *
 * WHY A TOOLS-FREE JUDGE REPLICA (not the live qaStoryAgent + sandbox): the study must hold the UPSTREAM
 * constant to attribute variance to the judge alone (task.87 §Phase 1). Binding a live `LocalSandbox` +
 * the QA tool-loop would re-introduce environment nondeterminism (test-run timing, tool-step ordering,
 * FS state) — the opposite of a held-constant input. This replica shares qaStoryAgent's EXACT model tier
 * (`reviewModelConfig`), structured-output schema (`qaAgentOutputSchema` via `jsonStructuredOutput`), and
 * the same deterministic gate rule (restated inline from `decideGate`), and reviews a fully self-contained
 * fixture prompt (work-item + implemented artifacts + test results inline). The temperature-pin effect
 * measured here therefore transfers to the real agent, which shares the model + schema + gate rule.
 *
 * Cost: ~1 judge call per rep (no tool loop). Account conditions (402 insufficient balance / 429 rate
 * limit) are reported as a SKIP, mirroring `gateway-smoke.smoke.ts`.
 *
 * Run:
 *   node --env-file-if-exists=.env --import tsx scripts/e2e/judge-replay.ts \
 *     --fixture task-cosmetic --n 5 --label before
 *   node --env-file-if-exists=.env --import tsx scripts/e2e/judge-replay.ts \
 *     --fixture task-cosmetic --n 5 --label after --temperature 0
 */
import { appendFileSync, mkdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { Agent } from '@mastra/core/agent';
import {
  generateStructured,
  jsonStructuredOutput,
} from '../../src/mastra/pipeline/agents/require-agent-object.ts';
import { qaAgentOutputSchema } from '../../src/mastra/agents/shared/qa-gate-output.ts';
import { configureOpenModelEnv, reviewModelConfig } from '../../src/mastra/agents/model-config.ts';
import {
  buildTrendRow,
  classifyGate,
  formatSummaryLine,
  summarizeReplays,
  type ReplayObservation,
} from './judge-replay-core.ts';

const FIXTURE_ROOT = 'scripts/e2e/fixtures/judge-replay';
const DEFAULT_TREND_PATH = 'docs/testing/gate-determinism-trend.jsonl';
const REPLAY_TIMEOUT_MS = 120_000;

/**
 * Self-contained judge instruction for the isolated replay. Restates the SAME deterministic gate rule as
 * the production judge (`decideGate`, qa-gate-output.ts) so the verdict criteria are identical; adapts the
 * I/O to prompt-only (all evidence is inline — no tools). The `qaAgentOutputSchema` (via jsonPromptInjection)
 * forces the exact structured gate shape the pipeline reads.
 */
const REPLAY_JUDGE_INSTRUCTIONS = `You are a QA Story Agent performing ONE quality-review pass against an
already-implemented work item, then RETURNING a structured QA gate object. You operate fully autonomously —
never pause, never ask questions.

All evidence you need is provided INLINE in the user prompt (the work-item spec, the implemented artifacts,
and the test results). Do NOT attempt to call tools or read files — assess strictly from the provided material.

Apply this deterministic gate rule (first match wins, FAIL-first):
  - WAIVED   — only if issues are explicitly waived (not the case here).
  - FAIL     — a high-severity issue is present, OR a required security/data-loss (P0) test is missing, OR
               any NFR is FAIL.
  - CONCERNS — a medium-severity issue is present, OR a P0 (non-security) test is missing, OR any NFR is
               CONCERNS.
  - PASS     — everything is within thresholds (no high/medium issues, all NFRs PASS/CONCERNS-free).

Record only genuine, evidence-backed issues in top_issues (id prefix SEC-/PERF-/REL-/TEST-/MNT-/ARCH-/DOC-/REQ-,
a severity, a finding, a suggested_action, and a suggested_owner of dev/sm/po). Map acceptance criteria to test
evidence in evidence.trace. Validate the four NFRs (security, performance, reliability, maintainability). Set
clarity.deterministic true when the gate rule resolved with no open human-decision point. Return the gate object.`;

interface Args {
  fixture: string;
  n: number;
  label: string;
  temperature: number | null;
  out: string;
}

function parseArgs(argv: string[]): Args {
  const get = (flag: string): string | undefined => {
    const i = argv.indexOf(flag);
    return i >= 0 && i + 1 < argv.length ? argv[i + 1] : undefined;
  };
  const fixture = get('--fixture');
  if (!fixture) throw new Error('judge-replay: --fixture <name|path> is required');
  const tempRaw = get('--temperature');
  const n = Number(get('--n') ?? '5');
  if (!Number.isInteger(n) || n < 1) {
    throw new Error(
      `judge-replay: --n must be a positive integer (got ${JSON.stringify(get('--n'))})`,
    );
  }
  return {
    fixture,
    n,
    label: get('--label') ?? (tempRaw != null ? 'after' : 'before'),
    temperature: tempRaw != null ? Number(tempRaw) : null,
    out: get('--out') ?? DEFAULT_TREND_PATH,
  };
}

/** Resolve a `--fixture` value to its `qa-input.md` — accepts a bare fixture name or a direct file path. */
function resolveFixture(fixture: string): { name: string; promptPath: string } {
  if (fixture.endsWith('.md')) {
    return { name: path.basename(path.dirname(fixture)), promptPath: fixture };
  }
  return { name: fixture, promptPath: path.join(FIXTURE_ROOT, fixture, 'qa-input.md') };
}

/** A 402/insufficient-balance or 429/rate-limit is an ACCOUNT condition, not a wiring bug → skip. */
function isFundingOrRateLimit(err: unknown): boolean {
  const e = err as { statusCode?: number; message?: string; responseBody?: string };
  if (e?.statusCode === 402 || e?.statusCode === 429) return true;
  const blob = `${e?.message ?? ''} ${e?.responseBody ?? ''}`;
  return /insufficient balance|payment required|rate.?limit|temporarily rate/i.test(blob);
}

async function main(): Promise<void> {
  const args = parseArgs(process.argv.slice(2));
  const { name, promptPath } = resolveFixture(args.fixture);
  const prompt = readFileSync(promptPath, 'utf8');

  // Point Mastra's anthropic/ provider at OpenModel when that gateway is the review-tier route.
  if (process.env.OPENMODEL_API_KEY?.trim()) configureOpenModelEnv(process.env);
  // The recorded `model` label: the env override when set, else the committed review-tier primary id.
  // Kept as a clean provider/model string so the trend JSONL's `model` field is machine-usable.
  const modelId = process.env.MODEL_TIER_REVIEW?.trim() || 'deepseek/deepseek-v4-pro';

  const judge = new Agent({
    id: 'judge-replay-agent',
    name: 'QA Judge Replay Agent',
    instructions: REPLAY_JUDGE_INSTRUCTIONS,
    model: reviewModelConfig, // qaStoryAgent's exact tier (env-overridable via MODEL_TIER_REVIEW)
  });

  console.log(
    `\n── judge-replay: fixture=${name} n=${args.n} label=${args.label} ` +
      `temperature=${args.temperature ?? 'default'} model=${modelId} ──`,
  );

  const observations: ReplayObservation[] = [];
  for (let rep = 1; rep <= args.n; rep++) {
    try {
      const out = await generateStructured(
        () =>
          judge.generate(prompt, {
            structuredOutput: jsonStructuredOutput(qaAgentOutputSchema),
            // No tool loop — a single structured emission. Temperature applied only for the pinned arm.
            maxSteps: 1,
            ...(args.temperature != null
              ? { modelSettings: { temperature: args.temperature } }
              : {}),
            abortSignal: AbortSignal.timeout(REPLAY_TIMEOUT_MS),
          }),
        'qa/judge-replay',
        { schema: qaAgentOutputSchema },
      );
      const obs = classifyGate(out.gate, rep);
      observations.push(obs);
      console.log(
        `  rep ${rep}/${args.n}: ${obs.verdict}` +
          (obs.verdict === 'CONCERNS' ? ` (${obs.cosmetic ? 'cosmetic' : 'substantive'})` : '') +
          ` issues=${obs.issueCount} score=${obs.qualityScore}`,
      );
    } catch (err) {
      if (isFundingOrRateLimit(err)) {
        console.log(
          `⏭  judge-replay SKIPPED at rep ${rep} — account funding / rate-limit (${(err as Error).message?.slice(0, 80)})`,
        );
        return;
      }
      throw err;
    }
  }

  const summary = summarizeReplays(observations);
  console.log(`\n${formatSummaryLine(name, args.label, summary)}`);

  const row = buildTrendRow({
    timestamp: new Date().toISOString(),
    fixture: name,
    label: args.label,
    temperature: args.temperature,
    model: modelId,
    summary,
  });
  mkdirSync(path.dirname(args.out), { recursive: true });
  appendFileSync(args.out, `${JSON.stringify(row)}\n`);
  console.log(`↳ appended trend row to ${args.out}`);
}

main()
  .then(() => {
    // The Mastra/AI-SDK model client leaves keep-alive sockets open, so the event loop does not drain
    // and the process would hang after the row is written — which blocks a piped driver on the arm's
    // pipe (never reaching EOF). Exit explicitly once the work is done.
    process.exit(process.exitCode ?? 0);
  })
  .catch((err) => {
    console.error('❌ judge-replay FAILED:', err);
    process.exit(1);
  });
