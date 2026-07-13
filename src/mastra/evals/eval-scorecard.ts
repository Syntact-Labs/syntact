/**
 * Artifact-quality **eval scorecard** (task.109) — an independent, repeatable quality score for the
 * code/artifacts the develop-story / develop-task pipelines emit, layered on the existing run/attribution
 * substrate.
 *
 * A scorecard has two halves:
 *   • `objective` — DETERMINISTIC sub-scores computed with no model call (gate roll-up, coverage,
 *     test-realness heuristic, AC coverage, convergence cost). Same inputs → same score, so a captured
 *     artifact re-scores identically offline (`--dry-run`, zero tokens).
 *   • `rubric`    — the fixed-grader LLM sub-scores (see `rubric-grader.ts`), nullable until Phase 3 wires
 *     the grader. Merged in via {@link withRubric}; the objective half ANCHORS the weighted total so a
 *     flaky grader can never dominate.
 *
 * ⚠️ Like `run-report.ts` (and unlike the non-strip-safe `report.ts`), this module stays **`@mastra/core`-
 * free** (zod + local `.ts` type imports only) so it and `eval-scorecard.spec.ts` load under
 * `node --experimental-strip-types --test` (`npm test`). [Source: project memory — test-runner-strip-types-constraints]
 *
 * Model attribution REUSES `modelTierEntrySchema` / `ModelTierIdEntry` (from `run-report.ts` /
 * `model-config.ts`) — never a parallel attribution path (task.109 success criterion).
 */
import { appendFileSync, existsSync, readFileSync } from 'node:fs';
import { z } from 'zod';
import { modelTierEntrySchema } from './run-report.ts';

/** Current on-disk scorecard schema version — bump on any breaking change to the scorecard shape. */
export const EVAL_SCORECARD_SCHEMA_VERSION = 1;

/** The committed artifact-quality trend (sibling of `live-trend.jsonl`, distinct history). */
export const EVAL_SCORECARD_TREND_PATH = 'docs/testing/eval-scorecard-trend.jsonl';

// ─── objective-weight constants (documented, tunable) ────────────────────────────────────────────────
// The relative weight of each present objective signal. Missing signals are dropped and the remaining
// weights renormalized (see {@link weightObjective}), so a run that cannot measure coverage is scored on
// the signals it does have rather than penalised for the gap.
export const OBJECTIVE_WEIGHTS = {
  gates: 0.4,
  testRealness: 0.2,
  acCoverage: 0.2,
  coverage: 0.1,
  convergence: 0.1,
} as const;

// Objective vs rubric split for the weighted total. Objective is weighted higher so the deterministic
// signals anchor the score and a variance-prone grader can't swing the total on its own (task.109 §Risk 1).
export const WEIGHTED_TOTAL_SPLIT = { objective: 0.6, rubric: 0.4 } as const;

// Convergence normalisation: 1 QA cycle is ideal; the signal decays to 0 by this many cycles (the pipeline
// MAX_ITER). Fewer cycles ⇒ the pipeline converged on acceptable output faster ⇒ higher quality signal.
export const CONVERGENCE_MAX_CYCLES = 5;

// ─── test-realness heuristic (the key signal) ────────────────────────────────────────────────────────
// "Good" queries assert on user-facing semantics (role, label, visible text) — resilient, accessible.
// "Smell" queries reach for test-only DOM scaffolding (`data-testid` / `data-*` attributes) — brittle and,
// worse, they drive test-only attributes into production markup (the proven dogfood story.1.1 smell).
const GOOD_QUERY_RE =
  /\b(get|find|query)(All)?By(Role|LabelText|Text|PlaceholderText|AltText|Title|DisplayValue)\b/g;
const SMELL_QUERY_RE = /\b(get|find|query)(All)?ByTestId\b/g;
// data-* attribute access: getAttribute('data-…'), a [data-…] CSS selector, or a bare data-testid literal.
const DATA_ATTR_RE = /(getAttribute\(\s*['"`]data-)|(\[data-[\w-]+[\]=])|(['"`]data-[\w-]+['"`])/g;
const ASSERTION_RE = /\bexpect\s*\(/g;
const TEST_BLOCK_RE = /\b(it|test)\s*\(/g;

export const gateVerdictSchema = z
  .enum(['pass', 'fail', 'unknown'])
  .describe('A single quality-gate verdict; "unknown" is excluded from the gate roll-up denominator');
export type GateVerdict = z.infer<typeof gateVerdictSchema>;

export const objectiveGatesSchema = z
  .object({
    typecheck: gateVerdictSchema,
    test: gateVerdictSchema,
    build: gateVerdictSchema,
    lint: gateVerdictSchema,
    format: gateVerdictSchema,
  })
  .describe('The five deterministic quality gates (task.109) — roll up to a pass fraction');
export type ObjectiveGates = z.infer<typeof objectiveGatesSchema>;

export const testRealnessSchema = z
  .object({
    assertionsPerTest: z
      .number()
      .nullable()
      .describe('expect() count / test-block count; null when no test blocks were found'),
    roleLabelQueries: z.number().int().describe('Count of role/label/text (good) query calls'),
    domScaffoldQueries: z
      .number()
      .int()
      .describe('Count of data-*/testid (smell) query + attribute accesses'),
    score: z
      .number()
      .nullable()
      .describe('roleLabel / (roleLabel + domScaffold), 0..1; null when neither appears (no signal)'),
  })
  .describe('task.109 — the test-realness heuristic; a data-*-asserting fixture MUST score below a role/label one');
export type TestRealness = z.infer<typeof testRealnessSchema>;

export const acCoverageSchema = z
  .object({
    total: z.number().int().describe('Total ACs/success-criteria in scope'),
    covered: z.array(z.number().int()).describe('AC indices with a mapped test'),
    gaps: z.array(z.number().int()).describe('AC indices with no mapped test'),
  })
  .describe('AC → test coverage map');
export type AcCoverage = z.infer<typeof acCoverageSchema>;

export const convergenceSchema = z
  .object({
    qaCycleCount: z.number().nullable().describe('RunReport.stable.qaCycleCount — QA cycles consumed'),
    tokens: z.number().nullable().describe('RunReport.volatile.tokenUsage — total token spend'),
  })
  .describe('Convergence cost (fewer cycles ⇒ faster convergence on acceptable output)');
export type Convergence = z.infer<typeof convergenceSchema>;

export const objectiveScorecardSchema = z
  .object({
    gates: objectiveGatesSchema,
    coveragePct: z.number().nullable().describe('Line-coverage percent when parseable; else null'),
    testRealness: testRealnessSchema,
    acCoverage: acCoverageSchema,
    convergence: convergenceSchema,
  })
  .describe('Deterministic, model-free objective sub-scores');
export type ObjectiveScorecard = z.infer<typeof objectiveScorecardSchema>;

// The rubric block shape (produced by rubric-grader.ts) is re-declared here as a zod object so this module
// stays self-contained and strip-safe. rubric-grader.ts's own schema must stay structurally identical.
export const rubricScorecardSchema = z
  .object({
    subScores: z
      .object({
        correctness: z.number(),
        testQuality: z.number(),
        a11y: z.number(),
        maintainability: z.number(),
        standards: z.number(),
      })
      .describe('Per-dimension averaged 1..5 rubric scores'),
    score: z.number().describe('Normalised 0..1 rubric score (mean of dimensions, mapped from 1..5)'),
    k: z.number().int().describe('Number of grader samples averaged'),
    maxSpread: z.number().describe('Largest per-dimension (max-min) across samples — the variance bound'),
    graderModel: z.string().nullable().describe('The fixed grader model id (SCORER_MODEL); blind to code model'),
  })
  .describe('Fixed-grader rubric sub-scores (task.109 Phase 3)');
export type RubricScorecard = z.infer<typeof rubricScorecardSchema>;

export const evalScorecardSchema = z
  .object({
    schema: z.number().int().describe('EVAL_SCORECARD_SCHEMA_VERSION'),
    scenario: z.string().describe('Scenario id, e.g. "dogfood-story1" / "dogfood-task1"'),
    runId: z.string().nullable().describe('Mastra run id (dedupe key; null on early crash)'),
    modelTiers: z
      .array(modelTierEntrySchema)
      .describe('Effective per-tier model ids at run start (reuse modelTierIds — id strings only)'),
    objective: objectiveScorecardSchema,
    rubric: rubricScorecardSchema.nullable().describe('Fixed-grader sub-scores; null until Phase 3 runs'),
    objectiveScore: z.number().describe('weightObjective(objective) — 0..1, always present'),
    weightedTotal: z
      .number()
      .nullable()
      .describe('wObj*objectiveScore + wRub*rubric.score; null when rubric is absent'),
  })
  .describe('A single artifact-quality scorecard (task.109)');
export type EvalScorecard = z.infer<typeof evalScorecardSchema>;

// ─── objective scoring (pure, deterministic) ─────────────────────────────────────────────────────────

/** Count non-overlapping matches of a global regex in `source` (resets lastIndex — safe to reuse). */
function countMatches(source: string, re: RegExp): number {
  re.lastIndex = 0;
  let n = 0;
  while (re.exec(source) !== null) n++;
  return n;
}

/**
 * Analyse test source(s) for the test-realness heuristic. Concatenates the sources and counts good
 * (role/label/text) queries vs DOM-scaffold (testid / data-*) queries + attribute accesses. `score` is the
 * good fraction (higher = better); null when neither kind appears (no signal to score). Pure.
 */
export function analyzeTestRealness(testSources: string[]): TestRealness {
  const src = testSources.join('\n');
  const roleLabelQueries = countMatches(src, GOOD_QUERY_RE);
  const domScaffoldQueries =
    countMatches(src, SMELL_QUERY_RE) + countMatches(src, DATA_ATTR_RE);
  const assertions = countMatches(src, ASSERTION_RE);
  const testBlocks = countMatches(src, TEST_BLOCK_RE);
  const totalQueries = roleLabelQueries + domScaffoldQueries;
  return testRealnessSchema.parse({
    assertionsPerTest: testBlocks > 0 ? assertions / testBlocks : null,
    roleLabelQueries,
    domScaffoldQueries,
    score: totalQueries > 0 ? roleLabelQueries / totalQueries : null,
  });
}

/** Compute AC → test coverage from the total AC count and the covered indices. Pure. */
export function mapAcCoverage(total: number, covered: number[]): AcCoverage {
  const coveredSet = new Set(covered.filter((i) => i >= 1 && i <= total));
  const gaps: number[] = [];
  for (let i = 1; i <= total; i++) if (!coveredSet.has(i)) gaps.push(i);
  return acCoverageSchema.parse({ total, covered: [...coveredSet].sort((a, b) => a - b), gaps });
}

/** Inputs the objective scorer needs — all deterministic, none require a model call. */
export interface ObjectiveInput {
  gates: ObjectiveGates;
  coveragePct?: number | null;
  /** Raw test-file contents for the test-realness heuristic. */
  testSources: string[];
  acCoverage: { total: number; covered: number[] };
  convergence: { qaCycleCount: number | null; tokens: number | null };
}

/** Build the deterministic objective sub-scores. Pure — identical inputs always yield an identical block. */
export function scoreObjective(input: ObjectiveInput): ObjectiveScorecard {
  return objectiveScorecardSchema.parse({
    gates: objectiveGatesSchema.parse(input.gates),
    coveragePct: input.coveragePct ?? null,
    testRealness: analyzeTestRealness(input.testSources),
    acCoverage: mapAcCoverage(input.acCoverage.total, input.acCoverage.covered),
    convergence: convergenceSchema.parse(input.convergence),
  });
}

/** Gate roll-up: fraction of KNOWN gates that pass; null when every gate is "unknown". Pure. */
export function gatesScore(gates: ObjectiveGates): number | null {
  const verdicts = Object.values(gates);
  const known = verdicts.filter((v) => v !== 'unknown');
  if (known.length === 0) return null;
  return known.filter((v) => v === 'pass').length / known.length;
}

/** AC-coverage fraction: covered / total; null when there are no ACs in scope. Pure. */
export function acCoverageScore(ac: AcCoverage): number | null {
  return ac.total > 0 ? ac.covered.length / ac.total : null;
}

/** Convergence signal: 1 cycle ⇒ 1.0, decaying linearly to 0 by CONVERGENCE_MAX_CYCLES; null when unknown. */
export function convergenceScore(c: Convergence): number | null {
  if (c.qaCycleCount === null) return null;
  const over = Math.max(0, c.qaCycleCount - 1);
  return Math.max(0, 1 - over / (CONVERGENCE_MAX_CYCLES - 1));
}

/**
 * Combine the present objective signals into a single 0..1 score, renormalising weights over the signals
 * that actually have a value (a missing signal neither helps nor penalises). Pure and deterministic.
 */
export function weightObjective(objective: ObjectiveScorecard): number {
  const signals: Array<{ weight: number; value: number | null }> = [
    { weight: OBJECTIVE_WEIGHTS.gates, value: gatesScore(objective.gates) },
    { weight: OBJECTIVE_WEIGHTS.testRealness, value: objective.testRealness.score },
    { weight: OBJECTIVE_WEIGHTS.acCoverage, value: acCoverageScore(objective.acCoverage) },
    {
      weight: OBJECTIVE_WEIGHTS.coverage,
      value: objective.coveragePct === null ? null : objective.coveragePct / 100,
    },
    { weight: OBJECTIVE_WEIGHTS.convergence, value: convergenceScore(objective.convergence) },
  ];
  const present = signals.filter((s) => s.value !== null) as Array<{ weight: number; value: number }>;
  const totalWeight = present.reduce((sum, s) => sum + s.weight, 0);
  if (totalWeight === 0) return 0;
  return present.reduce((sum, s) => sum + s.weight * s.value, 0) / totalWeight;
}

/** Map an averaged 1..5 rubric dimension mean to a normalised 0..1 score. Pure. */
export function normaliseRubricScore(mean1to5: number): number {
  return Math.max(0, Math.min(1, (mean1to5 - 1) / 4));
}

// ─── scorecard assembly ──────────────────────────────────────────────────────────────────────────────

/** Assemble the objective-only scorecard (rubric null, weightedTotal null). Pure. */
export function buildScorecard(input: {
  scenario: string;
  runId: string | null;
  modelTiers: z.infer<typeof modelTierEntrySchema>[];
  objective: ObjectiveScorecard;
}): EvalScorecard {
  const objectiveScore = weightObjective(input.objective);
  return evalScorecardSchema.parse({
    schema: EVAL_SCORECARD_SCHEMA_VERSION,
    scenario: input.scenario,
    runId: input.runId,
    modelTiers: input.modelTiers,
    objective: input.objective,
    rubric: null,
    objectiveScore,
    weightedTotal: null,
  });
}

/**
 * Merge a rubric block into a scorecard and compute the weighted total. The objective half anchors the
 * total (WEIGHTED_TOTAL_SPLIT.objective ≥ .rubric) so grader variance cannot dominate. Pure.
 */
export function withRubric(scorecard: EvalScorecard, rubric: RubricScorecard): EvalScorecard {
  const weightedTotal =
    WEIGHTED_TOTAL_SPLIT.objective * scorecard.objectiveScore +
    WEIGHTED_TOTAL_SPLIT.rubric * rubric.score;
  return evalScorecardSchema.parse({ ...scorecard, rubric, weightedTotal });
}

// ─── committed trend (mirrors live-trend.ts idempotent-append) ───────────────────────────────────────

export const evalScorecardTrendRowSchema = z
  .object({
    timestamp: z.string().describe('ISO timestamp of the row'),
    scenario: z.string(),
    runId: z.string().nullable().describe('Dedupe key; null on early crash'),
    codeModel: z.string().describe('The varied axis: the effective code-tier primary model id'),
    modelFingerprint: z.string().describe('code=… review=… analysis=… (mirrors live-report.modelFingerprint)'),
    objectiveScore: z.number(),
    rubricScore: z.number().nullable(),
    weightedTotal: z.number().nullable(),
    testRealness: z.number().nullable(),
    acCoverage: z.number().nullable(),
    qaCycleCount: z.number().nullable(),
    tokenUsage: z.number().nullable(),
    rubricSpread: z.number().nullable().describe('rubric.maxSpread — the K-sample variance bound; null when no rubric'),
  })
  .describe('One artifact-quality scorecard, reduced to its trend-relevant fields');
export type EvalScorecardTrendRow = z.infer<typeof evalScorecardTrendRowSchema>;

/** The code-tier primary model id — the axis a matrix varies. 'unknown' when absent (mirrors modelFingerprint). */
export function codeModelOf(modelTiers: z.infer<typeof modelTierEntrySchema>[]): string {
  return modelTiers.find((e) => e.tier === 'code')?.primary ?? 'unknown';
}

/**
 * Build the `code=… review=… analysis=…` fingerprint from the scorecard's modelTiers. Format-identical to
 * live-report's `modelFingerprint` (the reused attribution convention); 'unknown' when a tier is missing.
 */
export function scorecardFingerprint(modelTiers: z.infer<typeof modelTierEntrySchema>[]): string {
  const byTier = new Map(modelTiers.map((e) => [e.tier, e.primary]));
  const code = byTier.get('code');
  const review = byTier.get('review');
  const analysis = byTier.get('analysis');
  if (code === undefined || review === undefined || analysis === undefined) return 'unknown';
  return `code=${code} review=${review} analysis=${analysis}`;
}

/** Reduce a scorecard to a committed trend row. Pure. */
export function buildEvalScorecardTrendRow(
  scorecard: EvalScorecard,
  extras: { timestamp: string },
): EvalScorecardTrendRow {
  return evalScorecardTrendRowSchema.parse({
    timestamp: extras.timestamp,
    scenario: scorecard.scenario,
    runId: scorecard.runId,
    codeModel: codeModelOf(scorecard.modelTiers),
    modelFingerprint: scorecardFingerprint(scorecard.modelTiers),
    objectiveScore: scorecard.objectiveScore,
    rubricScore: scorecard.rubric?.score ?? null,
    weightedTotal: scorecard.weightedTotal,
    testRealness: scorecard.objective.testRealness.score,
    acCoverage: acCoverageScore(scorecard.objective.acCoverage),
    qaCycleCount: scorecard.objective.convergence.qaCycleCount,
    tokenUsage: scorecard.objective.convergence.tokens,
    rubricSpread: scorecard.rubric?.maxSpread ?? null,
  });
}

/** Load + validate all trend rows (missing file ⇒ []). Corruption fails loud (mirrors live-trend). */
export function loadEvalScorecardTrend(
  trendPath: string = EVAL_SCORECARD_TREND_PATH,
): EvalScorecardTrendRow[] {
  if (!existsSync(trendPath)) return [];
  return readFileSync(trendPath, 'utf8')
    .split('\n')
    .filter((line) => line.trim().length > 0)
    .map((line) => evalScorecardTrendRowSchema.parse(JSON.parse(line)));
}

/**
 * Append one trend row, idempotent by `runId` (mirrors {@link appendLiveTrendRow}). Rows with a null runId
 * are always appended (no dedupe key). Returns true when a row was written.
 */
export function appendEvalScorecardTrendRow(
  row: EvalScorecardTrendRow,
  trendPath: string = EVAL_SCORECARD_TREND_PATH,
): boolean {
  if (row.runId !== null) {
    const existing = loadEvalScorecardTrend(trendPath);
    if (existing.some((r) => r.runId === row.runId)) return false;
  }
  appendFileSync(trendPath, `${JSON.stringify(evalScorecardTrendRowSchema.parse(row))}\n`);
  return true;
}
