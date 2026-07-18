/**
 * Score a dogfood PR's generated artifact into an eval scorecard (task.109).
 *
 * The live `eval:matrix` run captures + scores each cell automatically. This standalone tool re-scores an
 * ALREADY-RUN dogfood PR from its retained diff + archived run report — useful when a matrix cell's inline
 * capture missed (the workflow swept its clone before the runner could diff, before the capture-via-PR fix),
 * or to re-grade a historical run without re-spending pipeline tokens. It reuses the exact objective scorer
 * + fixed rubric grader the matrix uses, so the scorecards are directly comparable.
 *
 * Usage (grader via the fixed SCORER_MODEL; needs the dogfood git token to read the PR diff):
 *   npm run eval:grade-pr -- 76:.e2e/archive/live/dogfood-story1/<ts>.<runId>.report.json \
 *                             77:.e2e/archive/live/dogfood-story1/<ts>.<runId>.report.json
 * Prints one scorecard per PR, appends to eval-scorecard-trend.jsonl (idempotent by runId), then the
 * per-model comparison table.
 */
import { readFileSync } from 'node:fs';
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
  EVAL_SCORECARD_TREND_PATH,
  loadEvalScorecardTrend,
  scoreObjective,
  withRubric,
} from '../../src/mastra/evals/eval-scorecard.ts';
import { parseRunReport } from '../../src/mastra/evals/run-report.ts';
import {
  generateStructuredResilient,
  jsonStructuredOutput,
} from '../../src/mastra/pipeline/agents/require-agent-object.ts';
import {
  gradeArtifact,
  type RubricSample,
  rubricSampleSchema,
} from '../../src/mastra/evals/rubric-grader.ts';
import { dogfoodToken } from './dogfood-remote.ts';
import { DOGFOOD_OWNER, DOGFOOD_REPO } from './dogfood-remote-core.ts';
import {
  buildComparison,
  extractAddedTestSources,
  filterUnifiedDiff,
  renderComparison,
} from './eval-matrix-core.ts';
import { fetchPrDiff } from './pr-diff.ts';

const CODING_STANDARDS_PATH = 'docs/architecture/concepts/coding-standards.md';
const MAX_GRADER_DIFF_CHARS = 24_000;

function graderModelId(): string {
  return process.env[SCORER_MODEL_ENV_VAR]?.trim() || SCORER_DEFAULT_MODEL;
}

const graderAgent = new Agent({
  id: 'eval-rubric-grader',
  name: 'Eval Rubric Grader',
  instructions:
    'You are a strict, impartial code-quality grader. Score the diff on the five requested dimensions ' +
    '(1-5 each). Never speculate about who or what produced the code. Return only the JSON object.',
  model: scorerModel,
});

async function invokeGrader(prompt: string): Promise<RubricSample> {
  // Transport-retry wrapped (task.96) so a transient grader blip (EPIPE / "Cannot connect to API") rides
  // out with bounded backoff instead of failing the re-grade — the same blip cost the matrix's flash cells.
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

/** Parse a `<pr>:<reportPath>` token. Throws on a bad shape (usage error). */
function parseCell(token: string): { pr: number; reportPath: string } {
  const idx = token.indexOf(':');
  const pr = Number(token.slice(0, idx));
  const reportPath = token.slice(idx + 1);
  if (!Number.isInteger(pr) || pr <= 0 || !reportPath) {
    throw new Error(`Expected <pr>:<reportPath> (got "${token}")`);
  }
  return { pr, reportPath };
}

async function main(): Promise<number> {
  const rest = process.argv.slice(2);
  const json = rest.includes('--json');
  const cells = rest.filter((a) => !a.startsWith('--')).map(parseCell);
  if (cells.length === 0) {
    console.error('✖ usage: eval:grade-pr -- <pr>:<reportPath> [<pr>:<reportPath> ...] [--json]');
    return 2;
  }
  const token = dogfoodToken();
  if (!token) {
    console.error('✖ no dogfood git token (CRED_GAMAROFF_GIT_TOKEN) — cannot read PR diffs');
    return 3;
  }
  const codingStandards = readFileSync(CODING_STANDARDS_PATH, 'utf8');
  // Blind the grader to every compared code model + the committed tier defaults.
  const reports = cells.map((c) => parseRunReport(readFileSync(c.reportPath, 'utf8')));
  const codeModels = reports.map(
    (r) => r.volatile.modelTiers?.find((t) => t.tier === 'code')?.primary ?? 'unknown',
  );
  const blindnessTokens = [
    ...new Set([...codeModels, ...modelTierIds().flatMap((t) => [t.primary, ...t.fallbacks])]),
  ];

  console.log(`▶ eval:grade-pr — ${cells.length} PR(s), k=3, grader=${graderModelId()} (fixed)`);
  let scenario = 'dogfood-story1';

  for (let i = 0; i < cells.length; i++) {
    const { pr, reportPath } = cells[i];
    const report = reports[i];
    scenario = report.meta.kind;
    console.log(`\n═══ PR #${pr} · code=${codeModels[i]} · runId=${report.volatile.runId} ═══`);

    const full = await fetchPrDiff({ owner: DOGFOOD_OWNER, repo: DOGFOOD_REPO, number: pr, token });
    const diff = filterUnifiedDiff(full, ['docs/', '.e2e/']);
    const gate = (report.stable.accepted ? 'pass' : 'fail') as 'pass' | 'fail';

    const objective = scoreObjective({
      gates: { typecheck: gate, test: gate, build: gate, lint: gate, format: gate },
      // Same rationale as eval-matrix.ts: this grades a dogfood PR diff, so a coverage figure would
      // have to come from that repo's own coverage run. syntact's own number measures the framework,
      // not the artifact. Left null rather than filled with a semantically wrong value.
      coveragePct: null,
      testSources: extractAddedTestSources(diff),
      // AC → test mapping needs the dogfood work-item ACs (in the dogfood repo, not here); left unscored.
      acCoverage: { total: 0, covered: [] },
      convergence: {
        qaCycleCount: report.stable.qaCycleCount,
        tokens: report.volatile.tokenUsage,
      },
    });
    let scorecard = buildScorecard({
      scenario,
      runId: report.volatile.runId,
      modelTiers: report.volatile.modelTiers ?? modelTierIds(),
      objective,
    });

    const graderDiff =
      diff.length > MAX_GRADER_DIFF_CHARS
        ? `${diff.slice(0, MAX_GRADER_DIFF_CHARS)}\n… [diff truncated for grading]`
        : diff;
    const rubric = await gradeArtifact(
      { diff: graderDiff, acs: [], codingStandards },
      { k: 3, invokeGrader, graderModel: graderModelId(), blindnessTokens },
    );
    scorecard = withRubric(scorecard, rubric);

    const written = appendEvalScorecardTrendRow(
      buildEvalScorecardTrendRow(scorecard, { timestamp: report.volatile.finishedAt ?? '' }),
    );
    console.log(
      `  objective=${scorecard.objectiveScore.toFixed(3)} rubric=${rubric.score.toFixed(3)} ` +
        `weighted=${scorecard.weightedTotal?.toFixed(3)} spread=${rubric.maxSpread} testRealness=${objective.testRealness.score ?? '—'} ` +
        `${written ? `→ ${EVAL_SCORECARD_TREND_PATH}` : '(already recorded — idempotent)'}`,
    );
  }

  const trend = loadEvalScorecardTrend();
  console.log('\n══════════ comparison ══════════');
  if (json) {
    console.log(JSON.stringify(buildComparison(trend, { scenario }), null, 2));
  } else {
    console.log(renderComparison(buildComparison(trend, { scenario }), scenario));
  }
  return 0;
}

main()
  .then((code) => process.exit(code))
  .catch((err) => {
    console.error(err);
    process.exit(1);
  });
