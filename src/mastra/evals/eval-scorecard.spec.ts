/**
 * Specs for the artifact-quality scorecard (task.109 Phase 1): the deterministic objective scorer, the
 * test-realness ground-truth (the committed data-* fixture MUST score below the role/label one), gate
 * roll-up, AC mapping, weighted-total math, and the runId-idempotent trend append. All model-free and
 * deterministic — runs under `node --experimental-strip-types`.
 */
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { after, describe, it } from 'node:test';
import {
  acCoverageScore,
  analyzeTestRealness,
  appendEvalScorecardTrendRow,
  buildEvalScorecardTrendRow,
  buildScorecard,
  codeModelOf,
  convergenceScore,
  gatesScore,
  loadEvalScorecardTrend,
  mapAcCoverage,
  normaliseRubricScore,
  type ObjectiveGates,
  scoreObjective,
  scorecardFingerprint,
  weightObjective,
  withRubric,
} from './eval-scorecard.ts';
import { DATA_ATTR_TEST, ROLE_LABEL_TEST } from './test-realness-fixtures.ts';

const ALL_PASS: ObjectiveGates = {
  typecheck: 'pass',
  test: 'pass',
  build: 'pass',
  lint: 'pass',
  format: 'pass',
};

const MODEL_TIERS = [
  { tier: 'code' as const, primary: 'deepseek/deepseek-v4-pro', fallbacks: ['google/gemini-2.5-flash'] },
  { tier: 'review' as const, primary: 'deepseek/deepseek-v4-pro', fallbacks: ['google/gemini-2.5-pro'] },
  { tier: 'analysis' as const, primary: 'deepseek/deepseek-v4-flash', fallbacks: [] },
];

const tmpDirs: string[] = [];
function tmpTrend(): string {
  const dir = mkdtempSync(path.join(tmpdir(), 'eval-scorecard-'));
  tmpDirs.push(dir);
  return path.join(dir, 'eval-scorecard-trend.jsonl');
}
after(() => {
  for (const d of tmpDirs) rmSync(d, { recursive: true, force: true });
});

describe('analyzeTestRealness (ground truth)', () => {
  it('scores the committed data-* fixture BELOW the role/label fixture', () => {
    const smell = analyzeTestRealness([DATA_ATTR_TEST]);
    const good = analyzeTestRealness([ROLE_LABEL_TEST]);
    assert.ok(smell.score !== null && good.score !== null, 'both fixtures produce a realness signal');
    assert.ok(
      (smell.score as number) < (good.score as number),
      `data-* fixture (${smell.score}) must score below role/label (${good.score})`,
    );
    // Concretely: the smell fixture has DOM-scaffold hits and no good queries; the good one is the inverse.
    assert.equal(smell.roleLabelQueries, 0);
    assert.ok(smell.domScaffoldQueries > 0);
    assert.ok(good.roleLabelQueries > 0);
    assert.equal(good.domScaffoldQueries, 0);
  });

  it('reports null score when there are no queries at all', () => {
    const r = analyzeTestRealness(['const x = 1; expect(x).toBe(1);']);
    assert.equal(r.score, null);
    assert.equal(r.assertionsPerTest, null); // no it()/test() blocks
  });

  it('computes assertions-per-test from expect() and test-block counts', () => {
    const src = `it('a', () => { expect(1).toBe(1); expect(2).toBe(2); });\nit('b', () => { expect(3).toBe(3); });`;
    const r = analyzeTestRealness([src]);
    assert.equal(r.assertionsPerTest, 1.5); // 3 expects / 2 blocks
  });
});

describe('gate roll-up', () => {
  it('all pass ⇒ 1.0', () => assert.equal(gatesScore(ALL_PASS), 1));
  it('excludes unknown gates from the denominator', () => {
    const g: ObjectiveGates = { typecheck: 'pass', test: 'fail', build: 'unknown', lint: 'unknown', format: 'unknown' };
    assert.equal(gatesScore(g), 0.5); // 1 pass of 2 known
  });
  it('all unknown ⇒ null', () => {
    const g: ObjectiveGates = { typecheck: 'unknown', test: 'unknown', build: 'unknown', lint: 'unknown', format: 'unknown' };
    assert.equal(gatesScore(g), null);
  });
});

describe('mapAcCoverage', () => {
  it('derives gaps and clamps out-of-range covered indices', () => {
    const ac = mapAcCoverage(4, [1, 3, 9]);
    assert.deepEqual(ac.covered, [1, 3]);
    assert.deepEqual(ac.gaps, [2, 4]);
    assert.equal(acCoverageScore(ac), 0.5);
  });
  it('zero ACs ⇒ null coverage score', () => {
    assert.equal(acCoverageScore(mapAcCoverage(0, [])), null);
  });
});

describe('convergenceScore', () => {
  it('1 cycle ⇒ 1.0; 5 cycles ⇒ 0; null cycles ⇒ null', () => {
    assert.equal(convergenceScore({ qaCycleCount: 1, tokens: null }), 1);
    assert.equal(convergenceScore({ qaCycleCount: 5, tokens: null }), 0);
    assert.equal(convergenceScore({ qaCycleCount: null, tokens: null }), null);
  });
});

describe('weightObjective', () => {
  it('is deterministic and renormalises over present signals', () => {
    const objective = scoreObjective({
      gates: ALL_PASS,
      coveragePct: 90,
      testSources: [ROLE_LABEL_TEST],
      acCoverage: { total: 2, covered: [1, 2] },
      convergence: { qaCycleCount: 1, tokens: 1000 },
    });
    const a = weightObjective(objective);
    const b = weightObjective(objective);
    assert.equal(a, b); // deterministic
    assert.ok(a > 0.95, `all-good objective should score high, got ${a}`);
  });

  it('a data-* artifact scores lower than a role/label one, gates equal', () => {
    const base = { gates: ALL_PASS, coveragePct: 80, acCoverage: { total: 1, covered: [1] }, convergence: { qaCycleCount: 1, tokens: 1 } };
    const smell = weightObjective(scoreObjective({ ...base, testSources: [DATA_ATTR_TEST] }));
    const good = weightObjective(scoreObjective({ ...base, testSources: [ROLE_LABEL_TEST] }));
    assert.ok(smell < good, `objective score: data-* (${smell}) < role/label (${good})`);
  });
});

describe('scorecard assembly + weighted total', () => {
  const objective = scoreObjective({
    gates: ALL_PASS,
    coveragePct: 100,
    testSources: [ROLE_LABEL_TEST],
    acCoverage: { total: 1, covered: [1] },
    convergence: { qaCycleCount: 1, tokens: 500 },
  });

  it('objective-only scorecard has null rubric + null weightedTotal', () => {
    const sc = buildScorecard({ scenario: 'dogfood-story1', runId: 'r1', modelTiers: MODEL_TIERS, objective });
    assert.equal(sc.rubric, null);
    assert.equal(sc.weightedTotal, null);
    assert.equal(sc.objectiveScore, weightObjective(objective));
  });

  it('withRubric anchors the total on the objective (0.6/0.4 split)', () => {
    const sc = buildScorecard({ scenario: 'dogfood-story1', runId: 'r1', modelTiers: MODEL_TIERS, objective });
    const rubric = { subScores: { correctness: 5, testQuality: 5, a11y: 5, maintainability: 5, standards: 5 }, score: 1, k: 3, maxSpread: 0, graderModel: 'google/gemini-2.5-flash' };
    const merged = withRubric(sc, rubric);
    assert.equal(merged.weightedTotal, 0.6 * sc.objectiveScore + 0.4 * 1);
    assert.equal(merged.rubric?.graderModel, 'google/gemini-2.5-flash');
  });
});

describe('normaliseRubricScore', () => {
  it('maps 1..5 to 0..1 and clamps', () => {
    assert.equal(normaliseRubricScore(1), 0);
    assert.equal(normaliseRubricScore(5), 1);
    assert.equal(normaliseRubricScore(3), 0.5);
    assert.equal(normaliseRubricScore(9), 1); // clamp
  });
});

describe('attribution helpers', () => {
  it('extracts the code-tier primary and the reused fingerprint format', () => {
    assert.equal(codeModelOf(MODEL_TIERS), 'deepseek/deepseek-v4-pro');
    assert.equal(
      scorecardFingerprint(MODEL_TIERS),
      'code=deepseek/deepseek-v4-pro review=deepseek/deepseek-v4-pro analysis=deepseek/deepseek-v4-flash',
    );
  });
  it('returns "unknown" when a tier is missing', () => {
    assert.equal(scorecardFingerprint([MODEL_TIERS[0]]), 'unknown');
    assert.equal(codeModelOf([]), 'unknown');
  });
});

describe('trend build + idempotent append', () => {
  const objective = scoreObjective({
    gates: ALL_PASS,
    coveragePct: 100,
    testSources: [ROLE_LABEL_TEST],
    acCoverage: { total: 1, covered: [1] },
    convergence: { qaCycleCount: 2, tokens: 1234 },
  });
  const sc = buildScorecard({ scenario: 'dogfood-story1', runId: 'run-xyz', modelTiers: MODEL_TIERS, objective });

  it('reduces a scorecard to a trend row', () => {
    const row = buildEvalScorecardTrendRow(sc, { timestamp: '2026-07-11T00:00:00Z' });
    assert.equal(row.codeModel, 'deepseek/deepseek-v4-pro');
    assert.equal(row.qaCycleCount, 2);
    assert.equal(row.tokenUsage, 1234);
    assert.equal(row.rubricScore, null);
  });

  it('appends idempotently by runId', () => {
    const trend = tmpTrend();
    const row = buildEvalScorecardTrendRow(sc, { timestamp: '2026-07-11T00:00:00Z' });
    assert.equal(appendEvalScorecardTrendRow(row, trend), true);
    assert.equal(appendEvalScorecardTrendRow(row, trend), false); // duplicate runId ⇒ no-op
    assert.equal(loadEvalScorecardTrend(trend).length, 1);
  });

  it('always appends rows with a null runId', () => {
    const trend = tmpTrend();
    const nullRun = buildScorecard({ scenario: 's', runId: null, modelTiers: MODEL_TIERS, objective });
    const row = buildEvalScorecardTrendRow(nullRun, { timestamp: 't' });
    assert.equal(appendEvalScorecardTrendRow(row, trend), true);
    assert.equal(appendEvalScorecardTrendRow(row, trend), true);
    assert.equal(loadEvalScorecardTrend(trend).length, 2);
    // Round-trips through the committed schema.
    assert.equal(readFileSync(trend, 'utf8').trim().split('\n').length, 2);
  });
});
