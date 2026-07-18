/**
 * Artifact-quality **model × workload matrix** runner (task.109 Phase 4).
 *
 * For each {code model} × {scenario} cell it drives the EXISTING dogfood cycle (`dogfood-cycle.ts`, spawned
 * — that module calls `main()` at load and must never be imported) with `MODEL_TIER_CODE` set to the cell's
 * model and `E2E_EVAL_CAPTURE=1`, holding review/analysis + the fixed grader (`SCORER_MODEL`) constant. It
 * then scores the captured artifact — the deterministic objective scorer plus the fixed-grader rubric — and
 * appends one scorecard per cell to the committed `eval-scorecard-trend.jsonl`. Finally it prints a per-model
 * comparison grouped on the reused model fingerprint, so quality is attributed to the CODE model on an
 * identical workload.
 *
 * `--dry-run` spends ZERO tokens: it re-scores the last captured artifact per scenario with the
 * deterministic objective scorer ONLY (no grader call) — the determinism gate (identical objective scorecard
 * on re-run of the same artifact).
 *
 * Usage (via the npm script so the env-file + tsx flags are present):
 *   npm run eval:matrix -- --models deepseek/deepseek-v4-pro,google/gemini-2.5-pro --scenarios story --k 3
 *   npm run eval:matrix -- --dry-run --json      # re-score captured artifacts offline, JSON output
 * Requires (live only): the dogfood cycle's creds (GOOGLE_API_KEY + CRED_GAMAROFF_GIT_TOKEN) and a grader
 * key for SCORER_MODEL. The grader is NEVER varied — it is the fixed, blind observer.
 */
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { Agent } from '@mastra/core/agent';
import {
  modelTierIds,
  SCORER_DEFAULT_MODEL,
  SCORER_MODEL_ENV_VAR,
  scorerModel,
} from '../../src/mastra/agents/model-config.ts';
import {
  appendEvalScorecardTrendRow,
  buildEvalScorecardTrendRow,
  buildScorecard,
  type EvalScorecard,
  EVAL_SCORECARD_TREND_PATH,
  loadEvalScorecardTrend,
  scoreObjective,
  withRubric,
} from '../../src/mastra/evals/eval-scorecard.ts';
import { readEvalRecord } from '../../src/mastra/evals/eval-record.ts';
import { parseRunReport, type RunReport } from '../../src/mastra/evals/run-report.ts';
import {
  generateStructuredResilient,
  jsonStructuredOutput,
} from '../../src/mastra/pipeline/agents/require-agent-object.ts';
import { gradeArtifact, type RubricSample, rubricSampleSchema } from '../../src/mastra/evals/rubric-grader.ts';
import { archivePathFor, CYCLE_EXIT } from './dogfood-cycle-core.ts';
import { configForKind, type RunKind } from './dogfood-remote-core.ts';
import {
  buildCellPlan,
  buildComparison,
  extractAddedTestSources,
  foldMatrixExits,
  type MatrixArgs,
  parseMatrixArgs,
  renderComparison,
} from './eval-matrix-core.ts';

const REPORT_DIR = '.e2e';
const CODING_STANDARDS_PATH = 'docs/architecture/concepts/coding-standards.md';
/** Cap the diff sent to the grader so an unusually large change can't blow the token budget. */
const MAX_GRADER_DIFF_CHARS = 24_000;

/** The fixed grader model id (for provenance + blindness set). Mirrors resolveScorerModel's env precedence. */
function graderModelId(): string {
  return process.env[SCORER_MODEL_ENV_VAR]?.trim() || SCORER_DEFAULT_MODEL;
}

/** A shared, fixed grader agent (temperature 0 applied per call). Never varied across cells. */
const graderAgent = new Agent({
  id: 'eval-rubric-grader',
  name: 'Eval Rubric Grader',
  instructions:
    'You are a strict, impartial code-quality grader. Score the diff on the five requested dimensions ' +
    '(1-5 each). Never speculate about who or what produced the code. Return only the JSON object.',
  model: scorerModel,
});

/**
 * Invoke the fixed grader once at temperature 0, recovering fenced/prose-wrapped JSON (DeepSeek et al.).
 * Wrapped in the transport-retry layer (task.96) so a transient grader blip (EPIPE / ECONNRESET / "Cannot
 * connect to API") rides out with bounded backoff instead of losing the whole cell's score — observed
 * costing the flash cells their inline score in the n=3 benchmark batch.
 */
async function invokeGrader(prompt: string): Promise<RubricSample> {
  return generateStructuredResilient(
    () =>
      graderAgent.generate(prompt, {
        structuredOutput: jsonStructuredOutput(rubricSampleSchema),
        maxSteps: 1,
        modelSettings: { temperature: 0 },
      }),
    'eval/rubric-grader',
    { schema: rubricSampleSchema },
  );
}

/** Spawn the dogfood cycle for one scenario with the cell's code model + eval-capture enabled. */
function spawnCycleForCell(scenario: RunKind, model: string, args: MatrixArgs): number {
  const cycleArgs = [
    '--env-file-if-exists=.env',
    '--import',
    'tsx',
    'scripts/e2e/dogfood-cycle.ts',
    '--kind',
    scenario,
    ...(args.maxTokens ? ['--max-tokens', String(args.maxTokens)] : []),
  ];
  const env = {
    ...process.env,
    MODEL_TIER_CODE: model, // the ONLY tier varied — review/analysis + SCORER_MODEL are held fixed
    E2E_EVAL_CAPTURE: '1',
    // NB: the token ceiling is passed as the --max-tokens CLI arg above; dogfood-cycle re-derives and
    // forwards E2E_LIVE_MAX_TOKENS to the runner from it, so injecting the env var here too is redundant.
  };
  const res = spawnSync(process.execPath, cycleArgs, { stdio: 'inherit', env });
  return res.status ?? CYCLE_EXIT.regression;
}

/** Find the freshest eval record for a scenario: the just-written `.e2e/eval/…`, else the newest archived one. */
function findLatestEvalRecordPath(scenario: string): string | null {
  const fresh = path.join(REPORT_DIR, 'eval', `${scenario}.record.json`);
  if (existsSync(fresh)) return fresh;
  const archiveDir = path.dirname(archivePathFor(scenario, null, null));
  if (!existsSync(archiveDir)) return null;
  const records = readdirSync(archiveDir)
    .filter((f) => f.endsWith('.record.json'))
    .sort(); // ISO-timestamp-prefixed names ⇒ lexical max is newest
  return records.length ? path.join(archiveDir, records[records.length - 1]) : null;
}

/** Find the freshest run report for a scenario (fresh live report, else newest archived report). */
function findLatestReport(scenario: string): RunReport | null {
  const fresh = path.join(REPORT_DIR, `live.${scenario}.report.json`);
  if (existsSync(fresh)) {
    try {
      return parseRunReport(readFileSync(fresh, 'utf8'));
    } catch {
      /* fall through to archive */
    }
  }
  const archiveDir = path.dirname(archivePathFor(scenario, null, null));
  if (!existsSync(archiveDir)) return null;
  const reports = readdirSync(archiveDir)
    .filter((f) => f.endsWith('.report.json'))
    .sort();
  if (!reports.length) return null;
  try {
    return parseRunReport(readFileSync(path.join(archiveDir, reports[reports.length - 1]), 'utf8'));
  } catch {
    return null;
  }
}

/**
 * Score the captured artifact for one scenario: objective (always, deterministic) + rubric (unless dry-run).
 * Appends the resulting scorecard to the committed trend. Returns the scorecard, or null when nothing was
 * captured (a non-fatal warning). `blindnessTokens` proves the grader prompt never names a compared model.
 */
async function scoreScenario(
  scenario: string,
  opts: { dryRun: boolean; k: number; codingStandards: string; blindnessTokens: string[] },
): Promise<EvalScorecard | null> {
  const recordPath = findLatestEvalRecordPath(scenario);
  const record = recordPath ? readEvalRecord(recordPath) : null;
  if (!record) {
    console.warn(`  ⚠ no eval record for ${scenario} — skipping scorecard (run with E2E_EVAL_CAPTURE first)`);
    return null;
  }
  const report = findLatestReport(scenario);
  const accepted = report?.stable.accepted ?? false;
  // A non-accepted run is a real quality miss: map its gates to 'fail' (penalised in the roll-up), NOT
  // 'unknown' (which would be excluded from the denominator and drop the 0.4 gate weight entirely, letting
  // a failed run score equal-to or above a passing one and defeating the scorecard's regression-guard role).
  const gate = (accepted ? 'pass' : 'fail') as 'pass' | 'fail';
  const objective = scoreObjective({
    gates: { typecheck: gate, test: gate, build: gate, lint: gate, format: gate },
    // Line coverage of the GENERATED artifact would have to come from the dogfood repo's own coverage
    // run (this grades a dogfood diff, not syntact). syntact's `npm run test:coverage` number measures
    // the framework, not the artifact, so injecting it here would score the wrong subject. Left null —
    // weightObjective renormalises over present signals, so an absent signal neither helps nor penalises.
    coveragePct: null,
    testSources: extractAddedTestSources(record.diff),
    // AC → test mapping needs the dogfood work-item ACs (in the dogfood repo, not here); left unscored in v1.
    acCoverage: { total: 0, covered: [] },
    convergence: {
      qaCycleCount: report?.stable.qaCycleCount ?? null,
      tokens: report?.volatile.tokenUsage ?? null,
    },
  });
  const modelTiers = report?.volatile.modelTiers ?? modelTierIds();
  let scorecard = buildScorecard({
    scenario,
    runId: record.runId ?? report?.volatile.runId ?? null,
    modelTiers,
    objective,
  });

  if (!opts.dryRun) {
    const diff =
      record.diff.length > MAX_GRADER_DIFF_CHARS
        ? `${record.diff.slice(0, MAX_GRADER_DIFF_CHARS)}\n… [diff truncated for grading]`
        : record.diff;
    const rubric = await gradeArtifact(
      { diff, acs: [], codingStandards: opts.codingStandards },
      { k: opts.k, invokeGrader, graderModel: graderModelId(), blindnessTokens: opts.blindnessTokens },
    );
    scorecard = withRubric(scorecard, rubric);
    console.log(
      `  ↳ rubric: score=${rubric.score.toFixed(3)} spread=${rubric.maxSpread} (k=${rubric.k}, grader=${rubric.graderModel})`,
    );
  }

  const row = buildEvalScorecardTrendRow(scorecard, { timestamp: new Date().toISOString() });
  const written = appendEvalScorecardTrendRow(row);
  console.log(
    `  ↳ scorecard: objective=${scorecard.objectiveScore.toFixed(3)} weighted=${scorecard.weightedTotal?.toFixed(3) ?? '—'} ` +
      `${written ? `→ ${EVAL_SCORECARD_TREND_PATH}` : '(trend row already recorded — idempotent)'}`,
  );
  return scorecard;
}

async function main(): Promise<number> {
  let args: MatrixArgs;
  try {
    args = parseMatrixArgs(process.argv);
  } catch (err) {
    console.error('✖', err instanceof Error ? err.message : err);
    return CYCLE_EXIT.usage;
  }
  const codingStandards = existsSync(CODING_STANDARDS_PATH)
    ? readFileSync(CODING_STANDARDS_PATH, 'utf8')
    : '';
  // Blindness set: the compared code models + the committed tier defaults must never appear in a grader prompt.
  const blindnessTokens = [...new Set([...args.models, ...modelTierIds().flatMap((t) => [t.primary, ...t.fallbacks])])];

  mkdirSync(path.join(REPORT_DIR, 'eval'), { recursive: true });
  const codes: number[] = [];

  if (args.dryRun) {
    console.log('▶ eval:matrix (dry-run, zero tokens) — re-scoring captured artifacts (objective only)');
    for (const scenario of args.scenarios) {
      const config = configForKind(scenario);
      console.log(`\n═══ ${config.scenario} (dry-run objective re-score) ═══`);
      await scoreScenario(config.scenario, { dryRun: true, k: args.k, codingStandards, blindnessTokens });
    }
  } else {
    const cells = buildCellPlan(args.models, args.scenarios);
    console.log(
      `▶ eval:matrix — ${args.models.length} model(s) × ${args.scenarios.length} scenario(s) = ${cells.length} cell(s), k=${args.k}, grader=${graderModelId()} (fixed)`,
    );
    for (const cell of cells) {
      const config = configForKind(cell.scenario);
      console.log(`\n═══ cell ${cell.index + 1}/${cells.length}: MODEL_TIER_CODE=${cell.model} × ${config.scenario} ═══`);
      const cycleCode = spawnCycleForCell(cell.scenario, cell.model, args);
      codes.push(cycleCode);
      // Score whatever was captured even if the cycle flagged a regression (an artifact still exists to grade).
      try {
        await scoreScenario(config.scenario, { dryRun: false, k: args.k, codingStandards, blindnessTokens });
      } catch (err) {
        console.warn(`  ⚠ scoring failed for ${config.scenario}: ${err instanceof Error ? err.message : err}`);
      }
    }
  }

  // Comparison report — grouped by model fingerprint, per scenario, from the committed trend.
  const trend = loadEvalScorecardTrend();
  console.log('\n══════════ comparison ══════════');
  const scenarioIds = [...new Set(args.scenarios.map((s) => configForKind(s).scenario))];
  if (args.json) {
    const payload = scenarioIds.map((scenario) => ({ scenario, comparison: buildComparison(trend, { scenario }) }));
    console.log(JSON.stringify(payload, null, 2));
  } else {
    for (const scenario of scenarioIds) {
      console.log(`\n${renderComparison(buildComparison(trend, { scenario }), scenario)}`);
    }
  }

  const exit = foldMatrixExits(codes);
  console.log(`\n▶ eval:matrix complete — exit ${exit}`);
  return exit;
}

main()
  .then((code) => process.exit(code))
  .catch((err) => {
    console.error(err);
    process.exit(1);
  });
