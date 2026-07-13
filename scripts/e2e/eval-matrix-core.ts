/**
 * Pure, strip-types-safe core for `eval-matrix.ts` (task.109 Phase 4): CLI parsing, the {model × scenario}
 * cell plan, the exit-code fold (reused from the cycle contract), and the per-model comparison table built
 * from committed scorecard-trend rows. Spec-pinned in `eval-matrix-core.spec.ts` without loading the
 * tsx/@mastra/core-only runner.
 *
 * The matrix varies `MODEL_TIER_CODE` per cell and holds review/analysis + the fixed grader (`SCORER_MODEL`)
 * constant, so the comparison attributes artifact quality to the CODE model on an identical workload.
 */
import type { EvalScorecardTrendRow } from '../../src/mastra/evals/eval-scorecard.ts';
import { CYCLE_EXIT, mapCycleExits } from './dogfood-cycle-core.ts';
import type { RunKind } from './dogfood-remote-core.ts';

/** The matrix runner's exit-code contract — reuses the cycle codes (worst cell wins). */
export const MATRIX_EXIT = CYCLE_EXIT;

export interface MatrixArgs {
  /** Code-model ids to vary `MODEL_TIER_CODE` across (one matrix column each). */
  models: string[];
  /** Workload scenarios (as run kinds) to run each model against (one matrix row each). */
  scenarios: RunKind[];
  /** Grader samples per artifact (forwarded to the rubric grader). */
  k: number;
  /** Per-cell token ceiling (forwarded as E2E_LIVE_MAX_TOKENS), or null for the default. */
  maxTokens: number | null;
  /** Re-score the last captured artifacts offline (zero tokens) instead of running live cells. */
  dryRun: boolean;
  /** Emit the comparison as JSON instead of a text table. */
  json: boolean;
}

/** Default grader K when `--k` is omitted (matches rubric-grader's DEFAULT_RUBRIC_K). */
export const DEFAULT_MATRIX_K = 3;

/** Normalise a `--scenarios` token to a run kind. Accepts `task` / `story` and `task.1` / `story.1.1` aliases. */
export function parseScenarioToken(token: string): RunKind {
  const t = token.trim().toLowerCase();
  if (t === 'task' || t.startsWith('task.') || t.startsWith('task-')) return 'task';
  if (t === 'story' || t.startsWith('story.') || t.startsWith('story-')) return 'story';
  throw new Error(`--scenarios entry must be a task or story scenario (got "${token}")`);
}

/** Split a comma list, trimming and dropping empties. */
function splitList(v: string): string[] {
  return v
    .split(',')
    .map((s) => s.trim())
    .filter((s) => s.length > 0);
}

/**
 * Parse the matrix CLI (`--k v` and `--k=v` forms). `--models` is required for a live run but optional for
 * `--dry-run` (which re-scores whatever is already captured). Throws on unknown flags / bad values (usage).
 */
export function parseMatrixArgs(argv: string[]): MatrixArgs {
  const rest = argv.slice(2);
  const args: MatrixArgs = {
    models: [],
    scenarios: [],
    k: DEFAULT_MATRIX_K,
    maxTokens: null,
    dryRun: false,
    json: false,
  };
  const takeValue = (flag: string, inline: string | undefined, next: () => string | undefined) => {
    const v = inline ?? next();
    if (v === undefined || v.length === 0) throw new Error(`${flag} requires a value`);
    return v;
  };
  for (let i = 0; i < rest.length; i++) {
    const a = rest[i];
    const eq = a.indexOf('=');
    const flag = eq !== -1 ? a.slice(0, eq) : a;
    const inline = eq !== -1 ? a.slice(eq + 1) : undefined;
    switch (flag) {
      case '--models':
        args.models = splitList(takeValue(flag, inline, () => rest[++i]));
        break;
      case '--scenarios':
        args.scenarios = splitList(takeValue(flag, inline, () => rest[++i])).map(parseScenarioToken);
        break;
      case '--k': {
        const v = Number(takeValue(flag, inline, () => rest[++i]));
        if (!Number.isInteger(v) || v < 1) throw new Error('--k must be a positive integer');
        args.k = v;
        break;
      }
      case '--max-tokens': {
        const v = Number(takeValue(flag, inline, () => rest[++i]));
        if (!Number.isFinite(v) || v <= 0) throw new Error('--max-tokens must be a positive number');
        args.maxTokens = v;
        break;
      }
      case '--dry-run':
        args.dryRun = true;
        break;
      case '--json':
        args.json = true;
        break;
      default:
        throw new Error(
          `Unknown flag "${a}" (expected --models <a,b,c>, --scenarios <task,story>, --k <n>, --max-tokens <n>, --dry-run, --json)`,
        );
    }
  }
  // Default scenario workload: the two clean-reset scenarios (task.1 + story.1.1).
  if (args.scenarios.length === 0) args.scenarios = ['task', 'story'];
  if (!args.dryRun && args.models.length === 0) {
    throw new Error('--models is required for a live matrix (or pass --dry-run to re-score captured artifacts)');
  }
  return args;
}

/** One matrix cell: a (code model, scenario) pair with its ordinal index. */
export interface MatrixCell {
  index: number;
  model: string;
  scenario: RunKind;
}

/** Build the {model × scenario} cell plan (models outer, scenarios inner — one model's runs stay together). */
export function buildCellPlan(models: string[], scenarios: RunKind[]): MatrixCell[] {
  const cells: MatrixCell[] = [];
  let index = 0;
  for (const model of models) {
    for (const scenario of scenarios) {
      cells.push({ index: index++, model, scenario });
    }
  }
  return cells;
}

/** Fold per-cell exit codes into the matrix exit (worst wins) — reuses the cycle severity contract. */
export function foldMatrixExits(codes: number[]): number {
  return mapCycleExits(codes);
}

/** Mean over the non-null values (null when none present). Pure. */
function meanOrNull(values: Array<number | null>): number | null {
  const present = values.filter((v): v is number => v !== null);
  if (present.length === 0) return null;
  return present.reduce((s, v) => s + v, 0) / present.length;
}

/** One row of the per-model comparison — averages of a model's scorecards on the shared workload. */
export interface ComparisonRow {
  /** The full model fingerprint (`code=… review=… analysis=…`) — the grouping key (reuses attribution). */
  model: string;
  /** The varied axis surfaced for readability: the code-tier primary. */
  codeModel: string;
  runCount: number;
  objectiveAvg: number | null;
  rubricAvg: number | null;
  weightedAvg: number | null;
  testRealnessAvg: number | null;
  qaCyclesAvg: number | null;
  tokensAvg: number | null;
  /** Worst (largest) recorded K-sample rubric spread across the group — the variance-bound signal. */
  rubricSpreadMax: number | null;
}

/**
 * Build the per-model comparison from committed scorecard-trend rows. Groups by `modelFingerprint` (the
 * reused attribution key — with review/analysis/grader held fixed, this partitions exactly on the varied
 * code model), ordered by fingerprint. Optionally filtered to a single scenario. Pure.
 */
export function buildComparison(
  rows: EvalScorecardTrendRow[],
  opts: { scenario?: string } = {},
): ComparisonRow[] {
  const filtered = opts.scenario ? rows.filter((r) => r.scenario === opts.scenario) : rows;
  const groups = new Map<string, EvalScorecardTrendRow[]>();
  for (const r of filtered) {
    const g = groups.get(r.modelFingerprint);
    if (g) g.push(r);
    else groups.set(r.modelFingerprint, [r]);
  }
  return [...groups.entries()]
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
    .map(([model, group]) => ({
      model,
      codeModel: group[0].codeModel,
      runCount: group.length,
      objectiveAvg: meanOrNull(group.map((r) => r.objectiveScore)),
      rubricAvg: meanOrNull(group.map((r) => r.rubricScore)),
      weightedAvg: meanOrNull(group.map((r) => r.weightedTotal)),
      testRealnessAvg: meanOrNull(group.map((r) => r.testRealness)),
      qaCyclesAvg: meanOrNull(group.map((r) => r.qaCycleCount)),
      tokensAvg: meanOrNull(group.map((r) => r.tokenUsage)),
      rubricSpreadMax: (() => {
        const spreads = group.map((r) => r.rubricSpread).filter((v): v is number => v !== null);
        return spreads.length ? Math.max(...spreads) : null;
      })(),
    }));
}

/**
 * Filter a unified diff to the file sections whose path does NOT start with any excluded prefix. Used to
 * scope a full PR/compare diff (which includes docs, gate files, etc.) down to product code before scoring.
 * Splits on `diff --git ` boundaries and reads each section's `b/<path>` target. Pure and deterministic.
 */
export function filterUnifiedDiff(diff: string, excludePrefixes: string[]): string {
  if (!diff.includes('diff --git ')) return diff;
  const sections = diff.split(/(?=^diff --git )/m).filter((s) => s.startsWith('diff --git '));
  const kept = sections.filter((section) => {
    const m = section.match(/^diff --git a\/\S+ b\/(\S+)/m) ?? section.match(/^\+\+\+ b\/(\S+)/m);
    const path = m?.[1];
    if (!path) return true; // can't determine the path — keep it rather than silently drop
    return !excludePrefixes.some((p) => path.startsWith(p));
  });
  return kept.join('');
}

/** Matches a co-located test file path (`*.spec.ts` / `*.test.tsx`, etc.) in a unified-diff `+++ b/…` header. */
const TEST_FILE_RE = /\.(spec|test)\.(t|j)sx?$/;

/**
 * Extract the ADDED lines of test files from a unified diff, one string per test file. Walks the diff
 * hunk-by-hunk, tracking the current `+++ b/<path>` target, and collects `+`-prefixed content lines (minus
 * the `+`) whenever that target is a test file. This is the test source the realness heuristic scores.
 * Pure and deterministic.
 */
export function extractAddedTestSources(diff: string): string[] {
  const perFile = new Map<string, string[]>();
  let current: string | null = null;
  for (const line of diff.split('\n')) {
    if (line.startsWith('+++ ')) {
      // "+++ b/path" (or "+++ /dev/null" for a deletion). Strip the "+++ " and an optional "b/" prefix.
      const target = line.slice(4).replace(/^b\//, '').trim();
      current = TEST_FILE_RE.test(target) ? target : null;
      if (current && !perFile.has(current)) perFile.set(current, []);
      continue;
    }
    if (line.startsWith('---') || line.startsWith('@@') || line.startsWith('diff ')) continue;
    // A `+`-prefixed content line (but not the `+++` header, already handled above).
    if (current && line.startsWith('+')) {
      perFile.get(current)?.push(line.slice(1));
    }
  }
  return [...perFile.values()].map((lines) => lines.join('\n')).filter((s) => s.trim().length > 0);
}

/** Format a nullable number to `n` decimals, or "—" when null. */
function fmt(v: number | null, digits = 3): string {
  return v === null ? '—' : v.toFixed(digits);
}

/** Render the comparison as a fixed-width text table (deterministic column order). Pure. */
export function renderComparison(rows: ComparisonRow[], scenario?: string): string {
  const header = scenario
    ? `Artifact-quality comparison — scenario: ${scenario}`
    : 'Artifact-quality comparison — all scenarios';
  if (rows.length === 0) return `${header}\n  (no scorecards recorded yet)`;
  const lines = [
    header,
    '  code model                         runs  objective  rubric  weighted  test-real  qaCyc   tokens  spread',
    '  ---------------------------------  ----  ---------  ------  --------  ---------  ------  -------  ------',
  ];
  for (const r of rows) {
    lines.push(
      `  ${r.codeModel.padEnd(33)}  ${String(r.runCount).padStart(4)}  ${fmt(r.objectiveAvg).padStart(9)}  ${fmt(r.rubricAvg).padStart(6)}  ${fmt(r.weightedAvg).padStart(8)}  ${fmt(r.testRealnessAvg).padStart(9)}  ${fmt(r.qaCyclesAvg, 1).padStart(6)}  ${fmt(r.tokensAvg, 0).padStart(7)}  ${fmt(r.rubricSpreadMax, 2).padStart(6)}`,
    );
  }
  return lines.join('\n');
}
