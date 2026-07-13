/**
 * Fixed-grader **rubric scorer** (task.109 Phase 3) — the LLM half of the eval scorecard.
 *
 * A single fixed grader model (routed via the `SCORER_MODEL` seam, temperature 0) scores a captured diff
 * 1–5 on five dimensions — correctness, test quality, a11y, maintainability, standards-adherence — given
 * the story/task ACs and `coding-standards.md` as rubric context. The call is repeated K times and the
 * per-dimension scores are averaged (temperature-0 + K-sample averaging damps judge variance — the
 * `judge-replay.ts` methodology); the largest per-dimension spread is recorded as the variance bound.
 *
 * BLINDNESS: the grader must never learn which CODE model produced the diff (that would bias the score).
 * {@link buildRubricPrompt} receives only { diff, acs, codingStandards } — no model identity — and
 * {@link assertPromptBlind} is a defensive guard the caller/tests use to prove no model tag leaked in.
 *
 * ⚠️ `@mastra/core`-free: the actual model invocation is INJECTED as an `InvokeGrader` callback (wired by
 * the `eval-matrix.ts` script, which may import `@mastra/core`). This keeps the module + its `.spec.ts`
 * loadable under `node --experimental-strip-types` and makes grading unit-testable with a scripted stub.
 */
import { z } from 'zod';
import { type RubricScorecard, normaliseRubricScore } from './eval-scorecard.ts';

/** Default number of grader samples averaged per artifact (damps temperature-0 residual variance). */
export const DEFAULT_RUBRIC_K = 3;

/** The five rubric dimensions, in a stable order. */
export const RUBRIC_DIMENSIONS = [
  'correctness',
  'testQuality',
  'a11y',
  'maintainability',
  'standards',
] as const;
export type RubricDimension = (typeof RUBRIC_DIMENSIONS)[number];

/** One grader sample: an integer-ish 1..5 per dimension, plus an optional free-text rationale (ignored in scoring). */
export const rubricSampleSchema = z
  .object({
    correctness: z.number().min(1).max(5),
    testQuality: z.number().min(1).max(5),
    a11y: z.number().min(1).max(5),
    maintainability: z.number().min(1).max(5),
    standards: z.number().min(1).max(5),
    rationale: z.string().optional(),
  })
  .describe('One fixed-grader sample scoring the diff 1..5 per dimension');
export type RubricSample = z.infer<typeof rubricSampleSchema>;

/** The rubric context — everything the grader sees. Deliberately carries NO code-model identity (blindness). */
export interface RubricInput {
  /** The captured generated diff (`git diff <base>...<head> -- <product paths>`). */
  diff: string;
  /** The story ACs / task success-criteria, one per string. */
  acs: string[];
  /** The project coding standards (rubric context). */
  codingStandards: string;
}

/** Injected model caller: given the rubric prompt, return one validated sample. Stubbed in tests. */
export type InvokeGrader = (prompt: string) => Promise<RubricSample>;

/**
 * Build the (blind) rubric prompt. Contains ONLY the diff, ACs, and coding standards — never a model id —
 * so the grader cannot be biased by which code model produced the artifact. Deterministic given its input.
 */
export function buildRubricPrompt(input: RubricInput): string {
  const acs = input.acs.length
    ? input.acs.map((a, i) => `${i + 1}. ${a}`).join('\n')
    : '(none provided)';
  return [
    'You are a strict, impartial code-quality grader. Score the change below on FIVE dimensions,',
    'each an integer 1 (poor) to 5 (excellent). Do NOT speculate about who or what produced the code.',
    '',
    'Dimensions:',
    '- correctness: does the change do what the acceptance criteria require, without obvious bugs?',
    '- testQuality: are the tests meaningful (real assertions, resilient queries — role/label over data-*/testid)?',
    '- a11y: is the UI/markup accessible (semantic roles, labels) where applicable?',
    '- maintainability: is the code clear, cohesive, and free of test-only scaffolding leaking into production?',
    '- standards: does it follow the project coding standards below?',
    '',
    'Return ONLY a JSON object: { "correctness", "testQuality", "a11y", "maintainability", "standards" } (each 1-5).',
    '',
    '=== ACCEPTANCE CRITERIA ===',
    acs,
    '',
    '=== CODING STANDARDS (rubric context) ===',
    input.codingStandards.trim(),
    '',
    '=== GENERATED DIFF ===',
    input.diff.trim(),
  ].join('\n');
}

/**
 * Defensive blindness guard: throw if any forbidden token (a code-model id) appears in the prompt. Used by
 * the caller/tests to prove {@link buildRubricPrompt} never leaks the code model's identity. Returns the
 * prompt unchanged on success so it can wrap a build call inline.
 */
export function assertPromptBlind(prompt: string, forbiddenTokens: string[]): string {
  for (const token of forbiddenTokens) {
    if (token && prompt.includes(token)) {
      throw new Error(`Rubric prompt leaked code-model identity: "${token}"`);
    }
  }
  return prompt;
}

/** Mean of an array (assumes non-empty). */
function mean(xs: number[]): number {
  return xs.reduce((s, x) => s + x, 0) / xs.length;
}

/**
 * Average K samples into per-dimension means and record the largest per-dimension spread (max-min) as the
 * variance bound (the judge-replay flip-rate analogue). Pure. Throws on an empty sample set.
 */
export function averageRubricSamples(samples: RubricSample[]): {
  subScores: Record<RubricDimension, number>;
  maxSpread: number;
} {
  if (samples.length === 0) throw new Error('averageRubricSamples: no samples');
  const subScores = {} as Record<RubricDimension, number>;
  let maxSpread = 0;
  for (const dim of RUBRIC_DIMENSIONS) {
    const values = samples.map((s) => s[dim]);
    subScores[dim] = mean(values);
    maxSpread = Math.max(maxSpread, Math.max(...values) - Math.min(...values));
  }
  return { subScores, maxSpread };
}

/** Overall normalised 0..1 rubric score: mean of the five dimension means, mapped from 1..5. Pure. */
export function rubricScoreOf(subScores: Record<RubricDimension, number>): number {
  return normaliseRubricScore(mean(RUBRIC_DIMENSIONS.map((d) => subScores[d])));
}

export interface GradeArtifactOptions {
  /** Number of grader samples to average (default {@link DEFAULT_RUBRIC_K}). */
  k?: number;
  /** Injected model caller (temperature-0 fixed grader). Called `k` times with the same blind prompt. */
  invokeGrader: InvokeGrader;
  /** The fixed grader model id (SCORER_MODEL) recorded on the scorecard for provenance. */
  graderModel?: string | null;
  /** Optional code-model tokens to assert are absent from the prompt (blindness guard). */
  blindnessTokens?: string[];
}

/**
 * Grade a captured artifact: build the blind prompt, call the injected fixed grader `k` times, average the
 * samples, and return a {@link RubricScorecard} block ready to merge via `withRubric`. The prompt is built
 * once and reused across samples (identical input ⇒ identical prompt); blindness is asserted before any call.
 */
export async function gradeArtifact(
  input: RubricInput,
  opts: GradeArtifactOptions,
): Promise<RubricScorecard> {
  const k = opts.k ?? DEFAULT_RUBRIC_K;
  if (k < 1) throw new Error('gradeArtifact: k must be >= 1');
  const prompt = assertPromptBlind(buildRubricPrompt(input), opts.blindnessTokens ?? []);
  const samples: RubricSample[] = [];
  for (let i = 0; i < k; i++) {
    samples.push(rubricSampleSchema.parse(await opts.invokeGrader(prompt)));
  }
  const { subScores, maxSpread } = averageRubricSamples(samples);
  return {
    subScores,
    score: rubricScoreOf(subScores),
    k,
    maxSpread,
    graderModel: opts.graderModel ?? null,
  };
}
