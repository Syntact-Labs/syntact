/**
 * Specs for the matrix runner's pure core (task.109 Phase 4): CLI parsing, the {model × scenario} cell
 * plan, the exit-code fold, and the per-model comparison build/render from committed trend rows. Model-free
 * and deterministic — runs under `node --experimental-strip-types`.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type { EvalScorecardTrendRow } from '../../src/mastra/evals/eval-scorecard.ts';
import {
  buildCellPlan,
  buildComparison,
  DEFAULT_MATRIX_K,
  extractAddedTestSources,
  filterUnifiedDiff,
  foldMatrixExits,
  MATRIX_EXIT,
  parseMatrixArgs,
  parseScenarioToken,
  renderComparison,
} from './eval-matrix-core.ts';

const argv = (...flags: string[]) => ['node', 'eval-matrix.ts', ...flags];

describe('parseScenarioToken', () => {
  it('normalises task/story and their aliases', () => {
    assert.equal(parseScenarioToken('task'), 'task');
    assert.equal(parseScenarioToken('task.1'), 'task');
    assert.equal(parseScenarioToken('story'), 'story');
    assert.equal(parseScenarioToken('story.1.1'), 'story');
  });
  it('throws on an unknown scenario', () => {
    assert.throws(() => parseScenarioToken('epic.1'), /task or story/);
  });
});

describe('parseMatrixArgs', () => {
  it('parses models, scenarios, k, and max-tokens', () => {
    const a = parseMatrixArgs(
      argv('--models', 'deepseek/deepseek-v4-pro,google/gemini-2.5-pro', '--scenarios', 'story', '--k', '5', '--max-tokens', '2000000'),
    );
    assert.deepEqual(a.models, ['deepseek/deepseek-v4-pro', 'google/gemini-2.5-pro']);
    assert.deepEqual(a.scenarios, ['story']);
    assert.equal(a.k, 5);
    assert.equal(a.maxTokens, 2_000_000);
  });

  it('defaults k and the two-scenario workload', () => {
    const a = parseMatrixArgs(argv('--models', 'm1'));
    assert.equal(a.k, DEFAULT_MATRIX_K);
    assert.deepEqual(a.scenarios, ['task', 'story']);
  });

  it('requires --models for a live run but not for --dry-run', () => {
    assert.throws(() => parseMatrixArgs(argv('--scenarios', 'story')), /--models is required/);
    const dry = parseMatrixArgs(argv('--dry-run', '--json'));
    assert.equal(dry.dryRun, true);
    assert.equal(dry.json, true);
    assert.deepEqual(dry.models, []);
  });

  it('rejects unknown flags and bad values', () => {
    assert.throws(() => parseMatrixArgs(argv('--bogus')), /Unknown flag/);
    assert.throws(() => parseMatrixArgs(argv('--models', 'm', '--k', '0')), /--k must be/);
  });
});

describe('buildCellPlan', () => {
  it('builds the cartesian product, models outer', () => {
    const cells = buildCellPlan(['m1', 'm2'], ['task', 'story']);
    assert.equal(cells.length, 4);
    assert.deepEqual(
      cells.map((c) => `${c.index}:${c.model}:${c.scenario}`),
      ['0:m1:task', '1:m1:story', '2:m2:task', '3:m2:story'],
    );
  });
});

describe('foldMatrixExits', () => {
  it('worst cell wins; empty ⇒ ok', () => {
    assert.equal(foldMatrixExits([]), MATRIX_EXIT.ok);
    assert.equal(foldMatrixExits([MATRIX_EXIT.ok, MATRIX_EXIT.regression, MATRIX_EXIT.ok]), MATRIX_EXIT.regression);
    assert.equal(foldMatrixExits([MATRIX_EXIT.regression, MATRIX_EXIT.suspended]), MATRIX_EXIT.regression);
  });
});

const row = (over: Partial<EvalScorecardTrendRow>): EvalScorecardTrendRow => ({
  timestamp: '2026-07-11T00:00:00Z',
  scenario: 'dogfood-story1',
  runId: `r-${Math.round((over.objectiveScore ?? 0) * 1000)}-${over.codeModel ?? 'x'}`,
  codeModel: 'deepseek/deepseek-v4-pro',
  modelFingerprint: 'code=deepseek/deepseek-v4-pro review=r analysis=a',
  objectiveScore: 0.9,
  rubricScore: 0.8,
  weightedTotal: 0.86,
  testRealness: 1,
  acCoverage: 1,
  qaCycleCount: 1,
  tokenUsage: 1000,
  rubricSpread: 0.5,
  ...over,
});

describe('buildComparison', () => {
  it('groups by model fingerprint and averages per group', () => {
    const rows = [
      row({ modelFingerprint: 'code=A review=r analysis=a', codeModel: 'A', objectiveScore: 0.8, rubricScore: 0.6, weightedTotal: 0.72 }),
      row({ modelFingerprint: 'code=A review=r analysis=a', codeModel: 'A', objectiveScore: 1.0, rubricScore: 0.8, weightedTotal: 0.92 }),
      row({ modelFingerprint: 'code=B review=r analysis=a', codeModel: 'B', objectiveScore: 0.5, rubricScore: 0.4, weightedTotal: 0.46 }),
    ];
    const cmp = buildComparison(rows);
    assert.equal(cmp.length, 2);
    const a = cmp.find((c) => c.codeModel === 'A');
    assert.ok(a);
    assert.equal(a?.runCount, 2);
    assert.equal(a?.objectiveAvg, 0.9); // (0.8 + 1.0)/2
    assert.ok(Math.abs((a?.weightedAvg as number) - 0.82) < 1e-9); // (0.72 + 0.92)/2
    assert.equal(cmp.find((c) => c.codeModel === 'B')?.runCount, 1);
    // Sorted by fingerprint: code=A before code=B.
    assert.deepEqual(cmp.map((c) => c.codeModel), ['A', 'B']);
  });

  it('treats a null rubric as absent in the average (objective still averaged)', () => {
    const rows = [
      row({ codeModel: 'A', rubricScore: null, weightedTotal: null, objectiveScore: 0.8, rubricSpread: null }),
      row({ codeModel: 'A', rubricScore: 0.6, weightedTotal: 0.7, objectiveScore: 1.0 }),
    ];
    const cmp = buildComparison(rows);
    assert.equal(cmp[0].objectiveAvg, 0.9);
    assert.equal(cmp[0].rubricAvg, 0.6); // only the non-null rubric counts
    assert.equal(cmp[0].rubricSpreadMax, 0.5);
  });

  it('filters by scenario', () => {
    const rows = [
      row({ scenario: 'dogfood-story1', codeModel: 'A' }),
      row({ scenario: 'dogfood-task1', modelFingerprint: 'code=A review=r analysis=a', codeModel: 'A' }),
    ];
    assert.equal(buildComparison(rows, { scenario: 'dogfood-task1' }).length, 1);
  });
});

describe('extractAddedTestSources', () => {
  it('collects added lines only from test files, ignoring production files', () => {
    const diff = [
      'diff --git a/src/App.tsx b/src/App.tsx',
      '--- a/src/App.tsx',
      '+++ b/src/App.tsx',
      '@@ -1,1 +1,2 @@',
      '+export const App = () => <button>Submit</button>;',
      'diff --git a/src/App.spec.tsx b/src/App.spec.tsx',
      '--- /dev/null',
      '+++ b/src/App.spec.tsx',
      '@@ -0,0 +1,2 @@',
      "+it('submits', () => { expect(screen.getByRole('button')).toBeInTheDocument(); });",
      '+// end',
    ].join('\n');
    const sources = extractAddedTestSources(diff);
    assert.equal(sources.length, 1, 'only the .spec.tsx file');
    assert.match(sources[0], /getByRole/);
    assert.doesNotMatch(sources[0], /export const App/); // production file excluded
  });

  it('returns [] when the diff has no test files', () => {
    assert.deepEqual(extractAddedTestSources('+++ b/src/App.tsx\n+const x = 1;'), []);
  });
});

describe('filterUnifiedDiff', () => {
  const diff = [
    'diff --git a/src/App.tsx b/src/App.tsx',
    '--- a/src/App.tsx',
    '+++ b/src/App.tsx',
    '@@ -1 +1 @@',
    '+export const App = () => null;',
    'diff --git a/docs/story.md b/docs/story.md',
    '--- a/docs/story.md',
    '+++ b/docs/story.md',
    '@@ -1 +1 @@',
    '+# story',
  ].join('\n');

  it('keeps product sections and drops excluded-prefix sections', () => {
    const out = filterUnifiedDiff(diff, ['docs/', '.e2e/']);
    assert.match(out, /src\/App\.tsx/);
    assert.doesNotMatch(out, /docs\/story\.md/);
  });

  it('returns the input unchanged when it has no git sections', () => {
    assert.equal(filterUnifiedDiff('not a diff', ['docs/']), 'not a diff');
  });

  it('keeps a section whose path cannot be parsed rather than dropping it', () => {
    const weird = 'diff --git\n+something';
    assert.equal(filterUnifiedDiff(weird, ['docs/']), weird);
  });
});

describe('renderComparison', () => {
  it('renders a header + one row per model, and an empty-state line', () => {
    assert.match(renderComparison([], 'dogfood-story1'), /no scorecards recorded yet/);
    const rows = buildComparison([row({ codeModel: 'deepseek/deepseek-v4-pro' })]);
    const out = renderComparison(rows, 'dogfood-story1');
    assert.match(out, /scenario: dogfood-story1/);
    assert.match(out, /deepseek\/deepseek-v4-pro/);
  });
});
