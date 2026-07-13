/**
 * Cross-run live analytics report (task.72) — `npm run live-report`.
 *
 * A pure, read-only aggregator over the durable evidence task.71 leaves behind:
 *   • `.e2e/archive/live/<scenario>/<ISO-ts>.<runId>.report.json` — full {@link RunReport}s (parsed via
 *     `parseRunReport`); the archive is gitignored, so these live only on the runner that produced them.
 *   • `docs/testing/live-trend.jsonl` — the COMMITTED cross-machine history ({@link LiveTrendRow} rows),
 *     covering runs whose full report lives on another machine.
 *
 * The two sources are unified into a common {@link LiveRunRow} and deduped by `runId` (a run present in
 * both counts once; the full archive report wins, backfilling `findingsCount` from the trend row since the
 * RunReport does not carry it). Per scenario it computes: run count, accept rate, terminalReason /
 * lastQaGate / lastCompleted distributions, avg+max qa-cycle & develop-iteration counts, duration & token
 * min/avg/max with a first-half-vs-second-half trend direction, and total findings. A pure
 * {@link findAnomalies} pass ranks non-accepted runs, cycle-cap hits, duration/token outliers, and
 * early-stall runs, each with a suggested action.
 *
 * ⚠️ Distinct from the sibling `report.ts` (`npm run eval-report`): that reads the live `@mastra/core`
 * observability stores and is NOT strip-types-safe. THIS module stays **`@mastra/core`-free** (zod-free;
 * node:fs + the pure `run-report` / `live-trend` / loop-cap modules only) so it and its `.spec.ts` load
 * under `node --experimental-strip-types --test` (`npm test`). [Source: project memory —
 * test-runner-strip-types-constraints]
 *
 * Forward-compatible: a report whose schema version exceeds the one this build understands (task.73's v4
 * and beyond) is skipped with a warning, not a crash.
 *
 * Usage:
 *   npm run live-report                              # human table for all scenarios
 *   npm run live-report -- --json                    # machine-readable { meta, scenarios, anomalies }
 *   npm run live-report -- --scenario dogfood-task1  # one scenario only
 *   npm run live-report -- --since 2026-07-01        # runs on/after an ISO date
 *   npm run live-report -- --outlier-multiple 3      # duration/token outlier threshold (default 2×)
 */
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { MAX_ITER } from '../pipeline/loops/develop-loop-check.ts';
import { MAX_QA_CYCLES } from '../pipeline/loops/qa-loop-check.ts';
import {
  type StageEvent,
  stageDurations,
  stageTokenDeltas,
} from '../pipeline/state/stage-events.ts';
import {
  LIVE_TREND_PATH,
  type LiveTrendRow,
  loadLiveTrend,
  projectModelTiers,
} from './live-trend.ts';
import { parseRunReportObject, RUN_REPORT_SCHEMA_VERSION, type RunReport } from './run-report.ts';
// Pure aggregation is a static import (no `@libsql/client` — stays strip-types-safe for the spec). The
// LibSQL reader (`scorer-store.ts`) is loaded via a dynamic import inside `main()` so this module's
// static graph — and thus `live-report.spec.ts` — never pulls in `@libsql/client` (task.78 SC3).
import {
  aggregateScorers,
  aggregateScorersByModel,
  type ModelScorerStat,
  type ScorerAggregate,
} from './scorer-aggregate.ts';

/** Root of the durable per-run archive (mirrors `dogfood-cycle-core.ARCHIVE_ROOT`; kept local so this
 * evals module never imports from `scripts/e2e/`). */
export const LIVE_ARCHIVE_ROOT = path.join('.e2e', 'archive', 'live');

/** Highest RunReport schema version this build can parse — reports above it are skipped (forward-compat). */
export const SUPPORTED_SCHEMA = RUN_REPORT_SCHEMA_VERSION;

/** Default outlier threshold: a value strictly greater than this multiple of the scenario median flags. */
export const DEFAULT_OUTLIER_MULTIPLE = 2;

/** Relative (outlier) rules need at least this many data points before they fire — small-N is noise. */
export const MIN_OUTLIER_N = 3;

/** How many anomalies the compact cycle summary prints. */
const TOP_ANOMALIES = 5;

/**
 * Canonical pipeline stage order (state.currentStage values, = RunReport.stable.lastCompleted). Used only
 * to rank "furthest reached" for the early-stall rule; an unknown stage ranks -1 and never triggers a
 * false early-stall (the rule requires BOTH the run's stage and the scenario's modal stage to be known).
 */
const STAGE_ORDER = [
  'resume-detector-gate',
  'detect-lite-mode',
  'create-branch',
  'review-skip-check',
  'skip-review',
  'review',
  'review-story',
  'review-task',
  'develop',
  'develop-loop-body',
  'create-pr',
  'qa',
  'qa-loop-body',
  'finalise',
  'commit',
] as const;

/** A single live run, unified across the archive (full report) and trend (committed row) sources. */
export interface LiveRunRow {
  scenario: string;
  runId: string | null;
  /** ISO timestamp (finishedAt ?? startedAt for archive rows; the trend row's timestamp otherwise). */
  timestamp: string;
  accepted: boolean;
  terminalReason: string | null;
  lastQaGate: string | null;
  qaCycleCount: number | null;
  developIterCount: number | null;
  lastCompleted: string | null;
  durationMs: number | null;
  tokenUsage: number | null;
  /** Structural/budget findings the run emitted; null for archive-sourced rows (RunReport omits it). */
  findingsCount: number | null;
  source: 'archive' | 'trend';
  /** Filesystem path of the archived report (archive rows only); null for trend-only rows. */
  archivePath: string | null;
  /** task.73 — the run's per-stage event log (archive rows, v4+); null for trend rows and pre-v4 archives. */
  stageEvents: StageEvent[] | null;
  /** task.73 — run-start ISO (report volatile.startedAt), the anchor for the first stage's duration. */
  startedAtIso: string | null;
  /** task.74 — the run's primary model id per attributed tier; null for pre-v5 runs (grouped as
   * "unknown"). `structuredOutput` only on legacy ≤task.74 rows (seam removed in task.75). */
  modelTiers: { code: string; review: string; analysis: string; structuredOutput?: string } | null;
  /** task.86 — the run's distilled terminal gate reason; null for pre-v6 runs / runs with no gate. Used
   * to split a CONCERNS terminal into cosmetic vs substantive in the per-(scenario, model) breakdown. */
  gateReason: {
    verdict: string;
    issueCount: number;
    topFindings: string[];
    severities: Record<string, number>;
    cosmetic: boolean;
  } | null;
}

export type AnomalyRule =
  | 'non-accepted'
  | 'cap-hit'
  | 'duration-outlier'
  | 'token-outlier'
  | 'early-stall';

/** One ranked anomaly naming the run, when it happened, where to find it, and what to do next. */
export interface Anomaly {
  rule: AnomalyRule;
  runId: string;
  timestamp: string;
  archivePath: string;
  suggestedAction: string;
  /** task.74 — the run's model-config fingerprint, so a duration/token outlier can be read as "just a
   * slower/cheaper model" rather than a regression. `'unknown'` for pre-v5 runs. */
  model: string;
}

/** min/avg/max of a metric plus a first-half-vs-second-half trend direction. */
export interface StatSummary {
  min: number | null;
  avg: number | null;
  max: number | null;
  /** 'up' = second-half mean higher, 'down' = lower, 'flat' = equal, 'n/a' = not enough data. */
  trend: 'up' | 'down' | 'flat' | 'n/a';
}

export type Distribution = Record<string, number>;

/** The metric core shared by a scenario aggregate and its per-model (task.74) sub-aggregates. */
export interface AggregateCore {
  runCount: number;
  acceptCount: number;
  acceptRate: number;
  terminalReason: Distribution;
  lastQaGate: Distribution;
  lastCompleted: Distribution;
  qaCycle: { avg: number | null; max: number | null };
  developIter: { avg: number | null; max: number | null };
  duration: StatSummary;
  tokens: StatSummary;
  findingsTotal: number;
  /** task.86 — CONCERNS-terminal rows split by `gateReason.cosmetic`: cosmetic (non-actionable) vs
   * substantive. Rows with no captured gateReason (pre-v6) count as substantive (conservative — an
   * un-diagnosable CONCERNS is not assumed cosmetic). Sums ≤ the `lastQaGate.CONCERNS` distribution count. */
  concernsBreakdown: { cosmetic: number; substantive: number };
}

/** task.74 — one model-config group's aggregate within a scenario (same metric core, keyed by fingerprint). */
export interface ModelAggregate extends AggregateCore {
  /** The model fingerprint (`code=… review=… analysis=… so=…`), or `'unknown'` for pre-v5 runs. */
  model: string;
}

/** Per-scenario cross-run aggregate, with a task.74 per-model-config breakdown. */
export interface ScenarioAggregate extends AggregateCore {
  scenario: string;
  /** task.74 — the same aggregate split by model-config fingerprint, ordered by fingerprint. */
  byModel: ModelAggregate[];
}

export interface LoadResult {
  rows: LiveRunRow[];
  skipped: { path: string; reason: string }[];
}

/** task.73 — one stage's cross-run timing/token aggregate. */
export interface StageStat {
  stage: string;
  /** Number of stage events for this label across all runs (a loop stage recurs per iteration/cycle). */
  occurrences: number;
  avgDurationMs: number | null;
  /** Mean per-occurrence token delta; null when no occurrence carried a token total (spine stages). */
  avgTokenDelta: number | null;
}

/** task.73 — cross-run per-stage analytics: durations, token deltas, slowest stage, and stall stages. */
export interface StageAnalytics {
  /** Per-stage stats, ordered by the canonical STAGE_ORDER (unknown stages appended). */
  perStage: StageStat[];
  /** The stage with the highest average duration, or null when no run carried stage telemetry. */
  slowestStage: { stage: string; avgDurationMs: number } | null;
  /** Distribution of the LAST stage reached by NON-accepted runs — where failed runs stall. */
  stallStages: Distribution;
  /** Runs (v4+) that carried a stage event log — the basis of the stats above. */
  runsWithStageData: number;
  /** Runs whose report predates v4 (no stageEvents) — excluded from the stats, surfaced as a note. */
  runsWithoutStageData: number;
}

// ─── source → unified row mappers ──────────────────────────────────────────────────────────────────

/** Map a full archived {@link RunReport} into a {@link LiveRunRow} (findingsCount is not in the report). */
export function rowFromReport(report: RunReport, archivePath: string): LiveRunRow {
  return {
    scenario: report.meta.kind,
    runId: report.volatile.runId,
    timestamp: report.volatile.finishedAt ?? report.volatile.startedAt ?? '',
    accepted: report.stable.accepted,
    terminalReason: report.stable.terminalReason,
    lastQaGate: report.stable.lastQaGate,
    qaCycleCount: report.stable.qaCycleCount,
    developIterCount: report.stable.developIterCount,
    lastCompleted: report.stable.lastCompleted,
    durationMs: report.volatile.durationMs,
    tokenUsage: report.volatile.tokenUsage,
    findingsCount: null,
    source: 'archive',
    archivePath,
    // task.73 — the full event log rides on the archived report; null for pre-v4 archives.
    stageEvents: report.volatile.stageEvents ?? null,
    startedAtIso: report.volatile.startedAt,
    // task.74 — project the report's full modelTiers to per-tier primaries; null for pre-v5 archives.
    modelTiers: projectModelTiers(report.volatile.modelTiers),
    // task.86 — the distilled terminal gate reason rides on the archived report; null pre-v6 / no gate.
    gateReason: report.volatile.gateReason ?? null,
  };
}

/** Map a committed {@link LiveTrendRow} into a {@link LiveRunRow}. */
export function rowFromTrend(row: LiveTrendRow): LiveRunRow {
  return {
    scenario: row.scenario,
    runId: row.runId,
    timestamp: row.timestamp,
    accepted: row.accepted,
    terminalReason: row.terminalReason,
    lastQaGate: row.lastQaGate,
    qaCycleCount: row.qaCycleCount,
    developIterCount: row.developIterCount,
    lastCompleted: row.lastCompleted,
    durationMs: row.durationMs,
    tokenUsage: row.tokenUsage,
    findingsCount: row.findingsCount,
    source: 'trend',
    archivePath: null,
    // task.73 — the committed trend row carries only stageCount, not the full event log; no per-stage data.
    stageEvents: null,
    startedAtIso: null,
    // task.74 — the trend row carries the per-tier primaries directly (already the projected shape).
    modelTiers: row.modelTiers ?? null,
    // task.86 — the committed trend row carries the distilled gate reason directly; null pre-v6 / no gate.
    gateReason: row.gateReason ?? null,
  };
}

/**
 * Dedupe by `runId`: a run present in both sources counts once and the full archive report wins,
 * backfilling `findingsCount` from the trend row (the report does not carry it). Rows with a null runId
 * (early crash — rare) cannot be deduped and are all kept. Pure.
 */
export function dedupeRows(rows: LiveRunRow[]): LiveRunRow[] {
  const byId = new Map<string, LiveRunRow>();
  const nullId: LiveRunRow[] = [];
  // Archive first so it wins the runId slot; trend second only backfills what the report lacks.
  const ordered = [
    ...rows.filter((r) => r.source === 'archive'),
    ...rows.filter((r) => r.source === 'trend'),
  ];
  for (const r of ordered) {
    if (r.runId === null) {
      nullId.push(r);
      continue;
    }
    const existing = byId.get(r.runId);
    if (!existing) {
      byId.set(r.runId, r);
      continue;
    }
    // Archive wins the slot; the trend row only backfills fields the archive report lacks.
    if (
      (existing.findingsCount === null && r.findingsCount !== null) ||
      (existing.modelTiers === null && r.modelTiers !== null)
    ) {
      byId.set(r.runId, {
        ...existing,
        findingsCount: existing.findingsCount ?? r.findingsCount,
        modelTiers: existing.modelTiers ?? r.modelTiers,
      });
    }
  }
  return [...byId.values(), ...nullId];
}

/** Filter by scenario (exact) and/or `--since` ISO date (lexicographic ≥; empty timestamps excluded). Pure. */
export function filterRows(
  rows: LiveRunRow[],
  opts: { scenario?: string | null; since?: string | null },
): LiveRunRow[] {
  return rows.filter((r) => {
    if (opts.scenario && r.scenario !== opts.scenario) return false;
    if (opts.since && (r.timestamp === '' || r.timestamp < opts.since)) return false;
    return true;
  });
}

// ─── stat helpers (pure) ────────────────────────────────────────────────────────────────────────────

function pickNums(rows: LiveRunRow[], sel: (r: LiveRunRow) => number | null): number[] {
  return rows.map(sel).filter((n): n is number => n !== null);
}

function mean(ns: number[]): number | null {
  return ns.length ? ns.reduce((s, n) => s + n, 0) / ns.length : null;
}

function median(ns: number[]): number | null {
  if (ns.length === 0) return null;
  const sorted = [...ns].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0 ? (sorted[mid - 1] + sorted[mid]) / 2 : sorted[mid];
}

/** first-half vs second-half mean direction over rows already sorted ascending by timestamp. */
function trendDirection(
  sortedRows: LiveRunRow[],
  sel: (r: LiveRunRow) => number | null,
): StatSummary['trend'] {
  if (sortedRows.length < 2) return 'n/a';
  const mid = Math.floor(sortedRows.length / 2);
  const first = mean(pickNums(sortedRows.slice(0, mid), sel));
  const second = mean(pickNums(sortedRows.slice(mid), sel));
  if (first === null || second === null) return 'n/a';
  if (second > first) return 'up';
  if (second < first) return 'down';
  return 'flat';
}

function statSummary(sortedRows: LiveRunRow[], sel: (r: LiveRunRow) => number | null): StatSummary {
  const ns = pickNums(sortedRows, sel);
  return {
    min: ns.length ? Math.min(...ns) : null,
    avg: mean(ns),
    max: ns.length ? Math.max(...ns) : null,
    trend: trendDirection(sortedRows, sel),
  };
}

function distribution(rows: LiveRunRow[], sel: (r: LiveRunRow) => string | null): Distribution {
  const dist: Distribution = {};
  for (const r of rows) {
    const key = sel(r) ?? 'null';
    dist[key] = (dist[key] ?? 0) + 1;
  }
  return dist;
}

/** Group rows into a Map keyed by `keyFn`, preserving each row's relative order within its group. Pure. */
function groupBy<K>(rows: LiveRunRow[], keyFn: (r: LiveRunRow) => K): Map<K, LiveRunRow[]> {
  const groups = new Map<K, LiveRunRow[]>();
  for (const r of rows) {
    const key = keyFn(r);
    const g = groups.get(key);
    if (g) g.push(r);
    else groups.set(key, [r]);
  }
  return groups;
}

/**
 * task.74 — the run's model-config fingerprint: the per-tier PRIMARIES only (`code=… review=…
 * analysis=…`), or `'unknown'` when the run predates v5. Grouping on primaries — not the full fallback
 * chain — so a committed-fallback change never regroups history (task doc risk §10). Legacy ≤task.74 rows
 * append their ` so=…` segment so historical fingerprints stay byte-identical; new rows (task.75, seam
 * removed) are 3-part. Pure.
 */
export function modelFingerprint(row: LiveRunRow): string {
  const m = row.modelTiers;
  if (!m) return 'unknown';
  const so = m.structuredOutput !== undefined ? ` so=${m.structuredOutput}` : '';
  return `code=${m.code} review=${m.review} analysis=${m.analysis}${so}`;
}

function sortByTimestamp(rows: LiveRunRow[]): LiveRunRow[] {
  return [...rows].sort((a, b) =>
    a.timestamp < b.timestamp ? -1 : a.timestamp > b.timestamp ? 1 : 0,
  );
}

/** Rank of a pipeline stage in {@link STAGE_ORDER}; -1 for an unknown stage or null. Pure. */
export function stageRank(stage: string | null): number {
  if (stage === null) return -1;
  return (STAGE_ORDER as readonly string[]).indexOf(stage);
}

/** The scenario's most common `lastCompleted` stage; ties break toward the furthest-progressed stage. */
function modalStage(rows: LiveRunRow[]): string | null {
  const counts = new Map<string, number>();
  for (const r of rows) {
    if (r.lastCompleted !== null)
      counts.set(r.lastCompleted, (counts.get(r.lastCompleted) ?? 0) + 1);
  }
  let best: string | null = null;
  let bestCount = -1;
  let bestRank = -1;
  for (const [stage, count] of counts) {
    const rank = stageRank(stage);
    if (count > bestCount || (count === bestCount && rank > bestRank)) {
      best = stage;
      bestCount = count;
      bestRank = rank;
    }
  }
  return best;
}

// ─── aggregation (pure) ─────────────────────────────────────────────────────────────────────────────

/**
 * The shared metric core — reused by scenario and per-model (task.74) aggregates.
 * **Precondition:** `sortedRows` is already sorted ascending by timestamp (trend direction depends on
 * order). Callers sort once at the group boundary; `groupBy` preserves order, so a fingerprint sub-group
 * of an already-sorted scenario group is itself sorted and needs no re-sort. Pure.
 */
function aggregateCore(sortedRows: LiveRunRow[]): AggregateCore {
  const acceptCount = sortedRows.filter((r) => r.accepted).length;
  const qaCycles = pickNums(sortedRows, (r) => r.qaCycleCount);
  const developIters = pickNums(sortedRows, (r) => r.developIterCount);
  const findings = pickNums(sortedRows, (r) => r.findingsCount);
  // task.86 — split CONCERNS-terminal rows by gateReason.cosmetic. A row with no captured gateReason
  // (pre-v6) is counted substantive — an un-diagnosable CONCERNS is conservatively NOT assumed cosmetic.
  const concernsRows = sortedRows.filter((r) => r.lastQaGate === 'CONCERNS');
  const cosmetic = concernsRows.filter((r) => r.gateReason?.cosmetic === true).length;
  return {
    runCount: sortedRows.length,
    acceptCount,
    acceptRate: sortedRows.length ? acceptCount / sortedRows.length : 0,
    terminalReason: distribution(sortedRows, (r) => r.terminalReason),
    lastQaGate: distribution(sortedRows, (r) => r.lastQaGate),
    lastCompleted: distribution(sortedRows, (r) => r.lastCompleted),
    qaCycle: { avg: mean(qaCycles), max: qaCycles.length ? Math.max(...qaCycles) : null },
    developIter: {
      avg: mean(developIters),
      max: developIters.length ? Math.max(...developIters) : null,
    },
    duration: statSummary(sortedRows, (r) => r.durationMs),
    tokens: statSummary(sortedRows, (r) => r.tokenUsage),
    findingsTotal: findings.reduce((s, n) => s + n, 0),
    // task.86 — per-(scenario, model) cosmetic-vs-substantive CONCERNS split (surfaced in --json).
    concernsBreakdown: { cosmetic, substantive: concernsRows.length - cosmetic },
  };
}

/** Per-model aggregates from ALREADY-sorted rows — `groupBy` preserves order so each sub-group stays sorted. */
function modelAggregatesFromSorted(sortedRows: LiveRunRow[]): ModelAggregate[] {
  return [...groupBy(sortedRows, modelFingerprint).entries()]
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
    .map(([model, group]) => ({ model, ...aggregateCore(group) }));
}

/**
 * task.74 — split rows by model-config fingerprint into per-model aggregates (same metric core), ordered
 * by fingerprint. Pre-v5 runs collect under a single `'unknown'` group. Pure.
 */
export function aggregateByModel(rows: LiveRunRow[]): ModelAggregate[] {
  return modelAggregatesFromSorted(sortByTimestamp(rows));
}

/** Aggregate rows into one {@link ScenarioAggregate} per scenario, ordered by scenario name. Pure. */
export function aggregateByScenario(rows: LiveRunRow[]): ScenarioAggregate[] {
  return [...groupBy(rows, (r) => r.scenario).entries()]
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
    .map(([scenario, group]) => {
      // Sort the scenario group ONCE; aggregateCore + the byModel sub-groups reuse this order.
      const sorted = sortByTimestamp(group);
      return {
        scenario,
        ...aggregateCore(sorted),
        byModel: modelAggregatesFromSorted(sorted),
      };
    });
}

// ─── anomaly detection (pure) ───────────────────────────────────────────────────────────────────────

export interface FindAnomaliesOptions {
  /** Duration/token outlier threshold as a multiple of the scenario median (default {@link DEFAULT_OUTLIER_MULTIPLE}). */
  outlierMultiple?: number;
}

/** Sort key so absolute rules (non-accept, cap-hit) rank before relative ones — see task §10 mitigation. */
const RULE_PRIORITY: Record<AnomalyRule, number> = {
  'non-accepted': 0,
  'cap-hit': 1,
  'early-stall': 2,
  'duration-outlier': 3,
  'token-outlier': 4,
};

/**
 * Pure anomaly pass. Absolute rules (non-accepted, cap-hit) are evaluated before relative ones
 * (duration/token outliers, early-stall); outlier rules require ≥ {@link MIN_OUTLIER_N} data points in the
 * scenario so a 2–3-run sample never manufactures outliers. A single run may match multiple rules.
 */
export function findAnomalies(rows: LiveRunRow[], options: FindAnomaliesOptions = {}): Anomaly[] {
  const mult = options.outlierMultiple ?? DEFAULT_OUTLIER_MULTIPLE;
  const anomalies: Anomaly[] = [];
  const push = (r: LiveRunRow, rule: AnomalyRule, suggestedAction: string) => {
    anomalies.push({
      rule,
      runId: r.runId ?? 'unknown-run',
      timestamp: r.timestamp,
      archivePath: r.archivePath ?? '(trend-only — archived report not on this machine)',
      suggestedAction,
      // task.74 — attach the offending run's model fingerprint so outliers carry model context.
      model: modelFingerprint(r),
    });
  };

  for (const [, group] of groupBy(rows, (r) => r.scenario)) {
    const durations = pickNums(group, (r) => r.durationMs);
    const tokens = pickNums(group, (r) => r.tokenUsage);
    const durMedian = median(durations);
    const tokMedian = median(tokens);
    const modal = modalStage(group);
    const modalRank = stageRank(modal);

    for (const r of group) {
      if (!r.accepted) {
        push(
          r,
          'non-accepted',
          'inspect archived report; run `npm run e2e:findings` to draft a fix',
        );
      }
      if (
        (r.qaCycleCount !== null && r.qaCycleCount >= MAX_QA_CYCLES) ||
        (r.developIterCount !== null && r.developIterCount >= MAX_ITER)
      ) {
        push(
          r,
          'cap-hit',
          `loop hit its cap (qaCycles≥${MAX_QA_CYCLES} or developIters≥${MAX_ITER}) — inspect archived report`,
        );
      }
      if (
        durations.length >= MIN_OUTLIER_N &&
        durMedian !== null &&
        durMedian > 0 &&
        r.durationMs !== null &&
        r.durationMs > mult * durMedian
      ) {
        push(
          r,
          'duration-outlier',
          `duration ${r.durationMs}ms > ${mult}× scenario median ${durMedian}ms — inspect archived report`,
        );
      }
      if (
        tokens.length >= MIN_OUTLIER_N &&
        tokMedian !== null &&
        tokMedian > 0 &&
        r.tokenUsage !== null &&
        r.tokenUsage > mult * tokMedian
      ) {
        push(
          r,
          'token-outlier',
          `tokens ${r.tokenUsage} > ${mult}× scenario median ${tokMedian} — inspect archived report`,
        );
      }
      if (modal !== null && modalRank >= 0 && r.lastCompleted !== null) {
        const rank = stageRank(r.lastCompleted);
        if (rank >= 0 && rank < modalRank) {
          push(
            r,
            'early-stall',
            `stalled at "${r.lastCompleted}" — earlier than scenario modal stage "${modal}"; draft fix task via /create-task`,
          );
        }
      }
    }
  }

  return anomalies.sort((a, b) => {
    if (RULE_PRIORITY[a.rule] !== RULE_PRIORITY[b.rule]) {
      return RULE_PRIORITY[a.rule] - RULE_PRIORITY[b.rule];
    }
    return a.timestamp < b.timestamp ? -1 : a.timestamp > b.timestamp ? 1 : 0;
  });
}

/**
 * task.73 — cross-run per-stage analytics over the loaded rows. Only ARCHIVE rows (v4+) carry a stage
 * event log; trend rows and pre-v4 archives contribute nothing but are counted as `runsWithoutStageData`
 * so the report can note the skip. Durations are `stageDurations` (first stage anchored to the run's
 * `startedAt`); token deltas are `stageTokenDeltas` (null deltas — spine stages — excluded from the mean).
 * A loop stage (develop-loop-body / qa-loop-body) recurs per iteration/cycle, so its `occurrences` can
 * exceed the run count. Pure.
 */
export function aggregateStages(rows: LiveRunRow[]): StageAnalytics {
  const durationsByStage = new Map<string, number[]>();
  const deltasByStage = new Map<string, number[]>();
  const stallStages: Distribution = {};
  let runsWithStageData = 0;
  let runsWithoutStageData = 0;

  for (const r of rows) {
    if (!r.stageEvents || r.stageEvents.length === 0) {
      runsWithoutStageData++;
      continue;
    }
    runsWithStageData++;
    for (const d of stageDurations(r.stageEvents, r.startedAtIso)) {
      (durationsByStage.get(d.stage) ?? durationsByStage.set(d.stage, []).get(d.stage)!).push(
        d.durationMs,
      );
    }
    for (const d of stageTokenDeltas(r.stageEvents)) {
      if (d.tokenDelta === null) continue;
      (deltasByStage.get(d.stage) ?? deltasByStage.set(d.stage, []).get(d.stage)!).push(
        d.tokenDelta,
      );
    }
    if (!r.accepted) {
      const last = r.stageEvents[r.stageEvents.length - 1].stage;
      stallStages[last] = (stallStages[last] ?? 0) + 1;
    }
  }

  // Order by the canonical pipeline sequence; any unknown stage label is appended in first-seen order.
  const seen = new Set<string>([...durationsByStage.keys(), ...deltasByStage.keys()]);
  const known = STAGE_ORDER.filter((s) => seen.has(s));
  const unknown = [...seen].filter((s) => !(STAGE_ORDER as readonly string[]).includes(s));
  const perStage: StageStat[] = [...known, ...unknown].map((stage) => ({
    stage,
    occurrences: (durationsByStage.get(stage) ?? []).length,
    avgDurationMs: mean(durationsByStage.get(stage) ?? []),
    avgTokenDelta: mean(deltasByStage.get(stage) ?? []),
  }));

  let slowestStage: StageAnalytics['slowestStage'] = null;
  for (const s of perStage) {
    if (
      s.avgDurationMs !== null &&
      (slowestStage === null || s.avgDurationMs > slowestStage.avgDurationMs)
    ) {
      slowestStage = { stage: s.stage, avgDurationMs: s.avgDurationMs };
    }
  }

  return { perStage, slowestStage, stallStages, runsWithStageData, runsWithoutStageData };
}

// ─── I/O loaders ────────────────────────────────────────────────────────────────────────────────────

/** Load + parse every archived report under `archiveRoot`, skipping unparseable / unknown-schema files. */
export function loadArchiveRows(archiveRoot: string = LIVE_ARCHIVE_ROOT): LoadResult {
  const rows: LiveRunRow[] = [];
  const skipped: LoadResult['skipped'] = [];
  if (!existsSync(archiveRoot)) return { rows, skipped };

  for (const scenario of readdirSync(archiveRoot).sort()) {
    const dir = path.join(archiveRoot, scenario);
    let files: string[];
    try {
      files = readdirSync(dir); // throws ENOTDIR on a stray file — treat as "no reports here"
    } catch {
      continue;
    }
    for (const f of files.filter((x) => x.endsWith('.report.json')).sort()) {
      const fp = path.join(dir, f);
      // Decode ONCE: peek meta.schema for forward-compat, then validate the same object (no re-parse).
      let obj: unknown;
      try {
        obj = JSON.parse(readFileSync(fp, 'utf8'));
      } catch {
        skipped.push({ path: fp, reason: 'invalid JSON' });
        continue;
      }
      const schema = (obj as { meta?: { schema?: unknown } })?.meta?.schema;
      if (typeof schema === 'number' && schema > SUPPORTED_SCHEMA) {
        skipped.push({
          path: fp,
          reason: `unknown schema v${schema} (supported ≤ v${SUPPORTED_SCHEMA})`,
        });
        continue;
      }
      try {
        rows.push(rowFromReport(parseRunReportObject(obj), fp));
      } catch (err) {
        skipped.push({ path: fp, reason: err instanceof Error ? err.message : String(err) });
      }
    }
  }
  return { rows, skipped };
}

/** Load the committed trend history as unified rows (a corrupt file is reported as skipped, not thrown). */
export function loadTrendRows(trendPath: string = LIVE_TREND_PATH): LoadResult {
  try {
    return { rows: loadLiveTrend(trendPath).map(rowFromTrend), skipped: [] };
  } catch (err) {
    return {
      rows: [],
      skipped: [
        {
          path: trendPath,
          reason: `trend load failed: ${err instanceof Error ? err.message : String(err)}`,
        },
      ],
    };
  }
}

/** Load + dedupe rows from both sources. */
export function loadAllRows(opts: { archiveRoot?: string; trendPath?: string } = {}): LoadResult {
  const archive = loadArchiveRows(opts.archiveRoot);
  const trend = loadTrendRows(opts.trendPath);
  return {
    rows: dedupeRows([...archive.rows, ...trend.rows]),
    skipped: [...archive.skipped, ...trend.skipped],
  };
}

/**
 * Compact analyse-step summary for one scenario, consumed by `dogfood-cycle.ts`. Returns the lines to
 * print (accept rate + top anomalies), or a single friendly line when the scenario has no archived runs.
 */
export function summariseScenarioForCycle(
  scenario: string,
  opts: { archiveRoot?: string; trendPath?: string; outlierMultiple?: number } = {},
): string[] {
  const { rows } = loadAllRows(opts);
  const scoped = filterRows(rows, { scenario });
  if (scoped.length === 0) {
    return [
      `analytics: no live runs recorded yet for ${scenario} — \`npm run live-report\` once runs accumulate`,
    ];
  }
  const agg = aggregateByScenario(scoped)[0];
  const anomalies = findAnomalies(scoped, { outlierMultiple: opts.outlierMultiple });
  const lines = [
    `analytics: ${scenario} — ${agg.runCount} run(s), accept-rate ${fmtPct(agg.acceptRate)}, ` +
      `duration trend ${agg.duration.trend}, ${anomalies.length} anomaly(ies)`,
  ];
  for (const a of anomalies.slice(0, TOP_ANOMALIES)) {
    lines.push(
      `  • [${a.rule}] ${a.runId} @ ${a.timestamp || 'unknown-time'} [${a.model}] — ${a.suggestedAction}`,
    );
  }
  if (anomalies.length > TOP_ANOMALIES) {
    lines.push(
      `  • …and ${anomalies.length - TOP_ANOMALIES} more (\`npm run live-report --scenario ${scenario}\`)`,
    );
  }
  return lines;
}

// ─── rendering + CLI ──────────────────────────────────────────────────────────────────────────────

function fmtNum(n: number | null): string {
  return n === null ? 'n/a' : String(Math.round(n));
}
function fmtPct(rate: number): string {
  return `${(rate * 100).toFixed(1)}%`;
}
function fmtDist(dist: Distribution): string {
  const entries = Object.entries(dist).sort(([, a], [, b]) => b - a);
  return entries.length ? entries.map(([k, v]) => `${k}=${v}`).join(', ') : '(none)';
}

/** task.79 — the per-model scorer means shown under a byModel line; empty when no correlated rows. */
function renderModelScorerLines(stats: readonly ModelScorerStat[]): string[] {
  if (stats.length === 0) return [];
  const lines = ['        scorers:'];
  for (const s of stats) {
    const flag = s.low ? ' ⚠ low' : '';
    lines.push(
      `          · ${s.scorerId} / ${s.entityId ?? '?'}  mean ${s.mean.toFixed(2)} ` +
        `(min ${s.min.toFixed(2)} / max ${s.max.toFixed(2)}) · ${s.n}×${flag}`,
    );
  }
  return lines;
}

/**
 * task.74 — render the per-model breakdown, skipped when the only group is the pre-v5 `unknown` bucket.
 * task.79 — each model line is followed by its run-correlated scorer means (looked up by fingerprint),
 * when any scorer rows correlated to that model.
 */
function renderByModel(
  byModel: ModelAggregate[],
  scorerByModel: ReadonlyMap<string, ModelScorerStat[]>,
): string[] {
  const informative =
    byModel.length > 1 || (byModel.length === 1 && byModel[0].model !== 'unknown');
  if (!informative) return [];
  const lines = ['    byModel:'];
  for (const m of byModel) {
    lines.push(
      `      · ${m.model} — ${m.runCount} run(s), accepted ${m.acceptCount}/${m.runCount} (${fmtPct(m.acceptRate)}), ` +
        `dur avg ${fmtNum(m.duration.avg)}ms, tok avg ${fmtNum(m.tokens.avg)}`,
    );
    lines.push(...renderModelScorerLines(scorerByModel.get(m.model) ?? []));
  }
  return lines;
}

function renderScenario(
  agg: ScenarioAggregate,
  scorerByModel: ReadonlyMap<string, ModelScorerStat[]>,
): string[] {
  return [
    `\n■ ${agg.scenario} — ${agg.runCount} run(s), accepted ${agg.acceptCount}/${agg.runCount} (${fmtPct(agg.acceptRate)})`,
    `    terminalReason:  ${fmtDist(agg.terminalReason)}`,
    `    lastQaGate:      ${fmtDist(agg.lastQaGate)}`,
    `    lastCompleted:   ${fmtDist(agg.lastCompleted)}`,
    `    qaCycleCount:    avg ${fmtNum(agg.qaCycle.avg)}, max ${fmtNum(agg.qaCycle.max)}`,
    `    developIter:     avg ${fmtNum(agg.developIter.avg)}, max ${fmtNum(agg.developIter.max)}`,
    `    durationMs:      min ${fmtNum(agg.duration.min)}, avg ${fmtNum(agg.duration.avg)}, max ${fmtNum(agg.duration.max)} (trend ${agg.duration.trend})`,
    `    tokenUsage:      min ${fmtNum(agg.tokens.min)}, avg ${fmtNum(agg.tokens.avg)}, max ${fmtNum(agg.tokens.max)} (trend ${agg.tokens.trend})`,
    `    findings total:  ${agg.findingsTotal}`,
    ...renderByModel(agg.byModel, scorerByModel),
  ];
}

function renderAnomalies(anomalies: Anomaly[]): string[] {
  if (anomalies.length === 0) return ['\n✔ anomalies: none'];
  const lines = [`\n⚠ anomalies (${anomalies.length}):`];
  for (const a of anomalies) {
    lines.push(`  • [${a.rule}] ${a.runId} @ ${a.timestamp || 'unknown-time'}`);
    lines.push(`      model:   ${a.model}`);
    lines.push(`      archive: ${a.archivePath}`);
    lines.push(`      action:  ${a.suggestedAction}`);
  }
  return lines;
}

function renderStageAnalytics(sa: StageAnalytics): string[] {
  const skipNote = sa.runsWithoutStageData
    ? `; ${sa.runsWithoutStageData} pre-v4 run(s) skipped (no stage telemetry)`
    : '';
  if (sa.runsWithStageData === 0) {
    return [`\n▶ per-stage analytics: no v4+ stage telemetry${skipNote || ' available'}`];
  }
  const lines = [
    `\n▶ per-stage analytics (${sa.runsWithStageData} run(s) with telemetry${skipNote}):`,
  ];
  for (const s of sa.perStage) {
    lines.push(
      `    ${s.stage.padEnd(22)} avg ${fmtNum(s.avgDurationMs)}ms · Δtokens ${fmtNum(s.avgTokenDelta)} · ${s.occurrences}×`,
    );
  }
  if (sa.slowestStage) {
    lines.push(
      `    slowest stage:         ${sa.slowestStage.stage} (avg ${fmtNum(sa.slowestStage.avgDurationMs)}ms)`,
    );
  }
  lines.push(`    stall stage (non-accepted): ${fmtDist(sa.stallStages)}`);
  return lines;
}

export interface LiveReportArgs {
  json: boolean;
  scenario: string | null;
  since: string | null;
  outlierMultiple: number;
}

/** Parse the CLI (`--k v` and `--k=v` forms). Throws on unknown flags / bad values (usage error). Pure. */
export function parseLiveReportArgs(argv: string[]): LiveReportArgs {
  const rest = argv.slice(2);
  const args: LiveReportArgs = {
    json: false,
    scenario: null,
    since: null,
    outlierMultiple: DEFAULT_OUTLIER_MULTIPLE,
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
      case '--json':
        args.json = true;
        break;
      case '--scenario':
        args.scenario = takeValue(flag, inline, () => rest[++i]);
        break;
      case '--since':
        args.since = takeValue(flag, inline, () => rest[++i]);
        break;
      case '--outlier-multiple': {
        const v = Number(takeValue(flag, inline, () => rest[++i]));
        if (!Number.isFinite(v) || v <= 0)
          throw new Error('--outlier-multiple must be a positive number');
        args.outlierMultiple = v;
        break;
      }
      default:
        throw new Error(
          `Unknown flag "${a}" (expected --json, --scenario <name>, --since <ISO-date>, --outlier-multiple <n>)`,
        );
    }
  }
  return args;
}

/**
 * Render the global sampled-scorer aggregate (task.78 SC3). This stays GLOBAL by design — it counts EVERY
 * sampled row, including legacy rows written before task.79 wired run-correlation (empty `resourceId`).
 * task.79 adds a per-model slice under each scenario's `byModel` breakdown (from rows whose `resourceId`
 * = the pipeline runId); this global view remains the catch-all. An empty aggregate (no DB / no samples
 * yet) renders a single explanatory line, never nothing.
 */
function renderScorerScores(aggs: ScorerAggregate[]): string[] {
  const out = ['\n── observer scorer scores (global, sampled; source=LIVE) ──'];
  if (aggs.length === 0) {
    out.push(
      '  (no sampled scorer results in ./mastra.db yet — scorers are ratio-sampled on the develop-story ' +
        'review/qa agents; run stories to accumulate. Run/model-correlated scores appear under byModel.)',
    );
    return out;
  }
  for (const a of aggs) {
    const flag = a.low ? '  ⚠ low' : '';
    out.push(
      `  ${a.scorerId} · ${a.entityId ?? '?'}  ` +
        `mean ${a.mean.toFixed(2)} (min ${a.min.toFixed(2)} / max ${a.max.toFixed(2)}) · ${a.n}×${flag}`,
    );
  }
  out.push(
    '  note: global aggregate over all sampled rows; per-model means (task.79) appear under byModel.',
  );
  return out;
}

async function main(): Promise<void> {
  let args: LiveReportArgs;
  try {
    args = parseLiveReportArgs(process.argv);
  } catch (err) {
    console.error('✖', err instanceof Error ? err.message : String(err));
    process.exitCode = 2;
    return;
  }

  const { rows, skipped } = loadAllRows();
  for (const s of skipped) console.warn(`⚠ skipped ${s.path} — ${s.reason}`);

  const filtered = filterRows(rows, { scenario: args.scenario, since: args.since });
  const scenarios = aggregateByScenario(filtered);
  const anomalies = findAnomalies(filtered, { outlierMultiple: args.outlierMultiple });
  const stageAnalytics = aggregateStages(filtered);

  // Sampled observer-scorer aggregate (task.78 SC3). Dynamic import keeps `@libsql/client` out of this
  // module's static graph; `readScorerRows` is tolerant (returns [] on a missing DB/table), so an
  // environment with no `mastra.db` degrades to an empty aggregate rather than an error.
  const { readScorerRows } = await import('./scorer-store.ts');
  const scorerRows = await readScorerRows();
  const scorerScores = aggregateScorers(scorerRows);
  // task.79 — per-model scorer means, computed PER SCENARIO so the scores sit beside that scenario's own
  // per-model cost/duration/acceptance (the byModel breakdown is nested under each scenario). For each
  // scenario we map its runIds → model fingerprint and two-hop-join the scorer rows
  // (mastra_scorers.resourceId = pipeline runId) onto it. Rows with an empty resourceId, or a resourceId
  // not among that scenario's runs, drop out and remain only in the global aggregate (never miscounted).
  const scorerByScenarioModel = new Map<string, Map<string, ModelScorerStat[]>>();
  for (const [scenario, group] of groupBy(filtered, (r) => r.scenario)) {
    const runIdToModel = new Map<string, string>();
    for (const row of group) if (row.runId) runIdToModel.set(row.runId, modelFingerprint(row));
    scorerByScenarioModel.set(scenario, aggregateScorersByModel(scorerRows, runIdToModel));
  }
  const emptyScorerByModel: ReadonlyMap<string, ModelScorerStat[]> = new Map();

  if (args.json) {
    console.log(
      JSON.stringify(
        {
          meta: {
            totalRows: filtered.length,
            scenario: args.scenario,
            since: args.since,
            outlierMultiple: args.outlierMultiple,
            skipped,
          },
          // task.79 — each scenario's byModel entries carry their run-correlated scorer means (per
          // scenario+fingerprint), so the JSON mirrors the human table. `scorers: []` when no correlated
          // rows exist for that model in that scenario.
          scenarios: scenarios.map((s) => {
            const sm = scorerByScenarioModel.get(s.scenario) ?? emptyScorerByModel;
            return {
              ...s,
              byModel: s.byModel.map((m) => ({ ...m, scorers: sm.get(m.model) ?? [] })),
            };
          }),
          stageAnalytics,
          scorerScores,
          anomalies,
        },
        null,
        2,
      ),
    );
    return;
  }

  console.log('=== live-run analytics report (task.72) ===');
  const filterNote = [
    args.scenario ? `scenario=${args.scenario}` : null,
    args.since ? `since=${args.since}` : null,
  ]
    .filter(Boolean)
    .join(' ');
  if (filterNote) console.log(`filters: ${filterNote}`);

  if (filtered.length === 0) {
    console.log(
      '\n(no live runs found — the archive is runner-local and docs/testing/live-trend.jsonl may be empty; ' +
        'run `npm run dogfood:cycle` to accumulate history)',
    );
    return;
  }

  for (const agg of scenarios)
    for (const line of renderScenario(
      agg,
      scorerByScenarioModel.get(agg.scenario) ?? emptyScorerByModel,
    ))
      console.log(line);
  for (const line of renderStageAnalytics(stageAnalytics)) console.log(line);
  for (const line of renderScorerScores(scorerScores)) console.log(line);
  for (const line of renderAnomalies(anomalies)) console.log(line);
}

// Run only when executed directly (`npm run live-report`), not when imported by the spec.
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((err) => {
    console.error('✖', err instanceof Error ? err.message : String(err));
    process.exitCode = 1;
  });
}
