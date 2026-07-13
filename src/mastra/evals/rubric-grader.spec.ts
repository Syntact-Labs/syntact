/**
 * Specs for the fixed-grader rubric scorer (task.109 Phase 3): K-sample averaging, spread (variance
 * bound), blindness to code-model identity, and the 1..5 → 0..1 weighting math — all against a scripted
 * stub grader (no live model). Runs under `node --experimental-strip-types`.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { withRubric, buildScorecard, scoreObjective } from './eval-scorecard.ts';
import {
  assertPromptBlind,
  averageRubricSamples,
  buildRubricPrompt,
  gradeArtifact,
  type InvokeGrader,
  type RubricSample,
  rubricScoreOf,
} from './rubric-grader.ts';

const INPUT = {
  diff: '+ const btn = getByRole("button", { name: /submit/i });',
  acs: ['User can submit the form', 'Errors are announced accessibly'],
  codingStandards: 'Prefer role/label queries over data-testid.',
};

/** A stub grader that returns pre-scripted samples in order, recording the prompt it was given. */
function scriptedGrader(samples: RubricSample[]): { invoke: InvokeGrader; prompts: string[] } {
  const prompts: string[] = [];
  let i = 0;
  return {
    prompts,
    invoke: async (prompt: string) => {
      prompts.push(prompt);
      return samples[Math.min(i++, samples.length - 1)];
    },
  };
}

const S = (n: number): RubricSample => ({
  correctness: n,
  testQuality: n,
  a11y: n,
  maintainability: n,
  standards: n,
});

describe('buildRubricPrompt (blindness)', () => {
  it('embeds diff, ACs, and standards but no model identity', () => {
    const prompt = buildRubricPrompt(INPUT);
    assert.ok(prompt.includes('getByRole'), 'includes the diff');
    assert.ok(prompt.includes('User can submit the form'), 'includes ACs');
    assert.ok(prompt.includes('Prefer role/label queries'), 'includes coding standards');
    // The prompt must NOT contain any code-model identity — assert against a realistic forbidden set.
    assertPromptBlind(prompt, ['deepseek/deepseek-v4-pro', 'google/gemini-2.5-pro', 'MODEL_TIER_CODE']);
  });

  it('assertPromptBlind throws when a model tag leaks', () => {
    assert.throws(
      () => assertPromptBlind('graded output from deepseek/deepseek-v4-pro', ['deepseek/deepseek-v4-pro']),
      /leaked code-model identity/,
    );
  });
});

describe('averageRubricSamples', () => {
  it('averages per dimension and records the max spread', () => {
    const { subScores, maxSpread } = averageRubricSamples([S(2), S(4), S(3)]);
    assert.equal(subScores.correctness, 3); // (2+4+3)/3
    assert.equal(maxSpread, 2); // 4 - 2
  });
  it('identical samples ⇒ zero spread', () => {
    assert.equal(averageRubricSamples([S(5), S(5)]).maxSpread, 0);
  });
  it('throws on an empty sample set', () => {
    assert.throws(() => averageRubricSamples([]), /no samples/);
  });
});

describe('rubricScoreOf', () => {
  it('maps a 1..5 mean to 0..1', () => {
    assert.equal(rubricScoreOf(S(5)), 1);
    assert.equal(rubricScoreOf(S(1)), 0);
    assert.equal(rubricScoreOf(S(3)), 0.5);
  });
});

describe('gradeArtifact', () => {
  it('calls the grader K times with the same blind prompt and averages', async () => {
    const g = scriptedGrader([S(4), S(5), S(3)]);
    const rubric = await gradeArtifact(INPUT, { k: 3, invokeGrader: g.invoke, graderModel: 'google/gemini-2.5-flash' });
    assert.equal(g.prompts.length, 3, 'called K=3 times');
    assert.equal(g.prompts[0], g.prompts[1], 'same prompt each sample');
    assert.equal(rubric.k, 3);
    assert.equal(rubric.subScores.correctness, 4); // (4+5+3)/3
    assert.equal(rubric.maxSpread, 2); // 5 - 3
    assert.equal(rubric.graderModel, 'google/gemini-2.5-flash');
    assert.equal(rubric.score, rubricScoreOf(S(4)));
  });

  it('enforces blindness before invoking the grader', async () => {
    const g = scriptedGrader([S(4)]);
    // Craft an input whose diff leaks a model tag; gradeArtifact must throw before any grader call.
    await assert.rejects(
      gradeArtifact(
        { ...INPUT, diff: 'produced by deepseek/deepseek-v4-pro' },
        { k: 1, invokeGrader: g.invoke, blindnessTokens: ['deepseek/deepseek-v4-pro'] },
      ),
      /leaked code-model identity/,
    );
    assert.equal(g.prompts.length, 0, 'grader never called when blindness fails');
  });

  it('rejects an out-of-range grader sample (schema-validated)', async () => {
    const badGrader: InvokeGrader = async () => ({ correctness: 9, testQuality: 3, a11y: 3, maintainability: 3, standards: 3 }) as RubricSample;
    await assert.rejects(gradeArtifact(INPUT, { k: 1, invokeGrader: badGrader }));
  });

  it('produces a rubric block that merges into a scorecard weighted total', async () => {
    const objective = scoreObjective({
      gates: { typecheck: 'pass', test: 'pass', build: 'pass', lint: 'pass', format: 'pass' },
      coveragePct: 100,
      testSources: ['expect(screen.getByRole("button")).toBeInTheDocument();'],
      acCoverage: { total: 2, covered: [1, 2] },
      convergence: { qaCycleCount: 1, tokens: 100 },
    });
    const sc = buildScorecard({
      scenario: 'dogfood-story1',
      runId: 'r1',
      modelTiers: [
        { tier: 'code', primary: 'deepseek/deepseek-v4-pro', fallbacks: [] },
        { tier: 'review', primary: 'r', fallbacks: [] },
        { tier: 'analysis', primary: 'a', fallbacks: [] },
      ],
      objective,
    });
    const g = scriptedGrader([S(4), S(4), S(4)]);
    const rubric = await gradeArtifact(INPUT, { k: 3, invokeGrader: g.invoke });
    const merged = withRubric(sc, rubric);
    assert.ok(merged.weightedTotal !== null && merged.weightedTotal > 0);
    assert.equal(merged.weightedTotal, 0.6 * sc.objectiveScore + 0.4 * rubric.score);
  });
});
