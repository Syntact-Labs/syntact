/**
 * Persistent TREND reporter for the closed-loop e2e framework (task.65).
 *
 * ⚠️ NOT the sibling `report.ts` (that is the live scores/observability dashboard, `npm run eval-report`,
 * and imports `@mastra/core`). THIS reporter is a pure, read-only aggregator over the machine-readable
 * artifacts the file:// runner emits (`.e2e/*.report.json`, task.64) plus an append-only trend history
 * (`docs/testing/e2e-trend.jsonl`). It stays **`@mastra/core`-free** (only the pure `run-report` +
 * `run-report-diff` modules) so it and its `.spec.ts` load under `node --experimental-strip-types --test`.
 *
 * Each emitted report is diffed against its committed baseline (`src/mastra/evals/e2e/<kind>.baseline.json`,
 * the same pair `npm run e2e:file -- --check` compares) to classify the scenario pass/regress. The run's
 * aggregate — pass-rate, regression count, and duration — is printed as a console table (or `--json`), and
 * `--append` extends the committed JSONL so the trend survives across runs without per-run artifact churn.
 *
 * Usage:
 *   npm run e2e-report                 # console table for the current `.e2e/` reports
 *   npm run e2e-report -- --json       # machine-readable { rows, aggregate, history }
 *   npm run e2e-report -- --append     # ALSO append this run's aggregate to docs/testing/e2e-trend.jsonl
 *
 * TOKEN column: the file variant always emits `tokenUsage: null` (real tokens arrive with task.66's live
 * variant), so the token trend renders `n/a` and no trend is derived from all-null data. The column is kept
 * so the reporter is future-ready.
 */
import { appendFileSync, existsSync, mkdirSync, readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { diffRunReport } from './run-report-diff.ts';
import { parseRunReport, type RunReport } from './run-report.ts';

/** Freshly-emitted reports (gitignored) — the runner writes one `<scenario>.report.json` here per run. */
const REPORT_DIR = '.e2e';
/** Committed baselines — the same set `--check` diffs against. */
const BASELINE_DIR = path.join('src', 'mastra', 'evals', 'e2e');
/** Append-only trend history (committed; created on first `--append`). */
const TREND_PATH = path.join('docs', 'testing', 'e2e-trend.jsonl');

/** Per-scenario pass/regress classification for one emitted report. */
interface ScenarioRow {
  scenario: string;
  variant: string;
  /** `pass` = matches baseline; `regress` = ≥1 stable-field regression; `no-baseline` = uncommitted. */
  status: 'pass' | 'regress' | 'no-baseline';
  regressionCount: number;
  durationMs: number | null;
  tokenUsage: number | null;
}

/** Whole-run rollup — the shape appended to the trend JSONL (plus timestamp + frameworkSha). */
interface Aggregate {
  scenarios: number;
  passed: number;
  regressed: number;
  /** Fraction of scenarios that matched their baseline (0..1); 0 when there are no scenarios. */
  passRate: number;
  totalRegressions: number;
  totalDurationMs: number;
  /** Mean duration across reports with a recorded duration, or null when none. */
  avgDurationMs: number | null;
  /** Summed token spend, or null when every report is token-null (the file variant) — never a fake 0. */
  tokenUsage: number | null;
}

interface TrendEntry extends Aggregate {
  timestamp: string;
  frameworkSha: string;
}

/** Load every emitted `*.report.json` from `.e2e/`, sorted by filename for stable ordering. */
function loadReports(): RunReport[] {
  if (!existsSync(REPORT_DIR)) return [];
  return readdirSync(REPORT_DIR)
    .filter((f) => f.endsWith('.report.json'))
    .sort()
    .map((f) => parseRunReport(readFileSync(path.join(REPORT_DIR, f), 'utf8')));
}

/** Classify one report against its committed baseline via the same diff `--check` uses. */
function rowFor(report: RunReport): ScenarioRow {
  const scenario = report.meta.kind;
  const baselinePath = path.join(BASELINE_DIR, `${scenario}.baseline.json`);
  let status: ScenarioRow['status'] = 'no-baseline';
  let regressionCount = 0;
  if (existsSync(baselinePath)) {
    const baseline = parseRunReport(readFileSync(baselinePath, 'utf8'));
    const diff = diffRunReport(baseline, report);
    status = diff.ok ? 'pass' : 'regress';
    regressionCount = diff.regressions.length;
  }
  return {
    scenario,
    variant: report.meta.variant,
    status,
    regressionCount,
    durationMs: report.volatile.durationMs,
    tokenUsage: report.volatile.tokenUsage,
  };
}

/** Roll per-scenario rows up into the whole-run aggregate. */
function aggregate(rows: ScenarioRow[]): Aggregate {
  const scenarios = rows.length;
  const passed = rows.filter((r) => r.status === 'pass').length;
  const regressed = rows.filter((r) => r.status === 'regress').length;
  const totalRegressions = rows.reduce((sum, r) => sum + r.regressionCount, 0);

  const durations = rows.map((r) => r.durationMs).filter((d): d is number => d !== null);
  const totalDurationMs = durations.reduce((sum, d) => sum + d, 0);
  const avgDurationMs = durations.length ? Math.round(totalDurationMs / durations.length) : null;

  // Sum tokens ONLY across reports that actually recorded a number; all-null ⇒ null (never a fake 0).
  const tokens = rows.map((r) => r.tokenUsage).filter((t): t is number => t !== null);
  const tokenUsage = tokens.length ? tokens.reduce((sum, t) => sum + t, 0) : null;

  return {
    scenarios,
    passed,
    regressed,
    passRate: scenarios ? passed / scenarios : 0,
    totalRegressions,
    totalDurationMs,
    avgDurationMs,
    tokenUsage,
  };
}

/** Read the committed trend history (one JSON object per line). Missing/blank file ⇒ []. */
function loadTrend(): TrendEntry[] {
  if (!existsSync(TREND_PATH)) return [];
  return readFileSync(TREND_PATH, 'utf8')
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => l.length > 0)
    .map((l) => JSON.parse(l) as TrendEntry);
}

/** Append one run's aggregate to the trend JSONL, creating `docs/testing/` on first write. */
function appendTrend(entry: TrendEntry): void {
  mkdirSync(path.dirname(TREND_PATH), { recursive: true });
  appendFileSync(TREND_PATH, `${JSON.stringify(entry)}\n`);
}

function fmtMs(ms: number | null): string {
  return ms === null ? 'n/a' : `${ms}ms`;
}
function fmtTokens(t: number | null): string {
  return t === null ? 'n/a' : String(t);
}
function fmtPct(rate: number): string {
  return `${(rate * 100).toFixed(1)}%`;
}

function printScenarioTable(rows: ScenarioRow[]): void {
  console.log('\nPer-scenario (vs committed baseline):');
  console.log('  scenario                     status      regress  duration    tokens');
  console.log('  ---------------------------- ----------- -------  ----------  -------');
  for (const r of rows) {
    const mark =
      r.status === 'pass' ? '✔ pass' : r.status === 'regress' ? '✖ regress' : '– no-base';
    console.log(
      `  ${r.scenario.padEnd(28)} ${mark.padEnd(11)} ${String(r.regressionCount).padStart(5)}   ` +
        `${fmtMs(r.durationMs).padStart(9)}   ${fmtTokens(r.tokenUsage).padStart(6)}`,
    );
  }
}

function printAggregate(agg: Aggregate): void {
  console.log('\nAggregate (this run):');
  console.log(`  scenarios:          ${agg.scenarios}`);
  console.log(`  passed / regressed: ${agg.passed} / ${agg.regressed}`);
  console.log(`  pass-rate:          ${fmtPct(agg.passRate)}`);
  console.log(`  regressions:        ${agg.totalRegressions}`);
  console.log(`  total duration:     ${fmtMs(agg.totalDurationMs)}`);
  console.log(`  avg duration:       ${fmtMs(agg.avgDurationMs)}`);
  console.log(`  tokens:             ${fmtTokens(agg.tokenUsage)}`);
}

function printTrend(history: TrendEntry[]): void {
  if (history.length === 0) {
    console.log(
      '\nTrend history: (none yet — run with --append to start docs/testing/e2e-trend.jsonl)',
    );
    return;
  }
  const recent = history.slice(-5);
  console.log(`\nTrend history (last ${recent.length} of ${history.length}):`);
  console.log('  timestamp                 pass-rate  regress  avg-dur     tokens');
  console.log('  ------------------------- ---------  -------  ----------  -------');
  for (const e of recent) {
    console.log(
      `  ${e.timestamp.padEnd(25)} ${fmtPct(e.passRate).padStart(8)}  ${String(e.totalRegressions).padStart(5)}   ` +
        `${fmtMs(e.avgDurationMs).padStart(9)}   ${fmtTokens(e.tokenUsage).padStart(6)}`,
    );
  }
}

function frameworkShaOf(reports: RunReport[]): string {
  return reports[0]?.meta.frameworkSha ?? 'unknown';
}

function main(): void {
  const args = new Set(process.argv.slice(2));
  const json = args.has('--json');
  const append = args.has('--append');

  const reports = loadReports();
  const rows = reports.map(rowFor);
  const agg = aggregate(rows);

  if (reports.length === 0) {
    console.error(`⚠️  No reports found in ${REPORT_DIR}/ — run \`npm run e2e:file\` first.`);
  }

  // Timestamp/date are fine here: this is a plain node script (not a Workflow script).
  const entry: TrendEntry = {
    ...agg,
    timestamp: new Date().toISOString(),
    frameworkSha: frameworkShaOf(reports),
  };
  if (append && reports.length > 0) appendTrend(entry);

  const history = loadTrend();

  if (json) {
    console.log(JSON.stringify({ rows, aggregate: agg, current: entry, history }, null, 2));
    return;
  }

  console.log('=== e2e trend report (task.65) ===');
  printScenarioTable(rows);
  printAggregate(agg);
  printTrend(history);
  if (append && reports.length > 0) console.log(`\n✔ appended this run to ${TREND_PATH}`);
}

main();
