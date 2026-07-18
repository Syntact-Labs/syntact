/**
 * Durable token report over the universal ledger (task.113, Phase 5).
 *
 * Per-stage `Δtokens` (which shows `develop-loop-body` / `qa-loop-body` dominate) previously existed ONLY in
 * the gitignored `.e2e/archive` reports, re-derived on the fly by `live-report.ts`. This module renders the
 * same per-run + per-stage aggregates from the COMMITTED `docs/testing/token-ledger.jsonl` — so cost-hotspot
 * analysis survives an archive clean and works for every live entrypoint, not just archived dogfood runs.
 *
 * Pure + `@mastra/core`-free (mirrors `live-report.ts`'s aggregation style) so it and its `.spec.ts` load
 * under `node --experimental-strip-types --test`.
 */
import { type TokenLedgerRow, loadTokenLedger } from './token-run-ledger.ts';

export interface EntrypointAggregate {
  entrypoint: string;
  runs: number;
  totalTokens: number;
}

export interface StageAggregate {
  stage: string;
  meanTokens: number;
  runs: number;
  totalTokens: number;
}

export interface TokenLedgerAggregate {
  runCount: number;
  partialCount: number;
  totalTokens: number;
  byEntrypoint: EntrypointAggregate[];
  perStage: StageAggregate[];
}

/**
 * Aggregate the committed ledger rows into per-run and per-stage summaries. Per-stage entries are ordered by
 * mean tokens DESCENDING so the cost hotspots surface first. A row with a `null` total contributes 0 to the
 * token sums but still counts toward `runCount` (and `partialCount` when `partial`).
 */
export function aggregateTokenLedger(rows: TokenLedgerRow[]): TokenLedgerAggregate {
  let totalTokens = 0;
  let partialCount = 0;
  const byEntry = new Map<string, EntrypointAggregate>();
  const byStage = new Map<string, { total: number; runs: number }>();

  for (const r of rows) {
    if (r.partial) partialCount += 1;
    const runTokens = r.total?.totalTokens ?? 0;
    totalTokens += runTokens;

    const e = byEntry.get(r.entrypoint) ?? { entrypoint: r.entrypoint, runs: 0, totalTokens: 0 };
    e.runs += 1;
    e.totalTokens += runTokens;
    byEntry.set(r.entrypoint, e);

    for (const s of r.perStage) {
      const agg = byStage.get(s.stage) ?? { total: 0, runs: 0 };
      agg.total += s.tokenDelta;
      agg.runs += 1;
      byStage.set(s.stage, agg);
    }
  }

  const perStage: StageAggregate[] = [...byStage.entries()]
    .map(([stage, a]) => ({
      stage,
      meanTokens: a.runs > 0 ? Math.round(a.total / a.runs) : 0,
      runs: a.runs,
      totalTokens: a.total,
    }))
    .sort((a, b) => b.meanTokens - a.meanTokens);

  return {
    runCount: rows.length,
    partialCount,
    totalTokens,
    byEntrypoint: [...byEntry.values()].sort((a, b) => b.totalTokens - a.totalTokens),
    perStage,
  };
}

/** Render the aggregate as a human-readable markdown report. */
export function renderTokenReport(agg: TokenLedgerAggregate): string {
  const fmt = (n: number) => n.toLocaleString('en-US');
  const lines: string[] = [
    '# Token Ledger Report',
    '',
    `Runs: ${agg.runCount} (${agg.partialCount} partial/crash) · Total tokens: ${fmt(agg.totalTokens)}`,
    '',
    '## By entrypoint',
    '',
    '| Entrypoint | Runs | Total tokens |',
    '|------------|-----:|-------------:|',
    ...(agg.byEntrypoint.length
      ? agg.byEntrypoint.map((e) => `| ${e.entrypoint} | ${e.runs} | ${fmt(e.totalTokens)} |`)
      : ['| — | 0 | 0 |']),
    '',
    '## Per-stage (mean tokens, hotspots first)',
    '',
    '| Stage | Mean tokens | Runs | Total |',
    '|-------|------------:|-----:|------:|',
    ...(agg.perStage.length
      ? agg.perStage.map(
          (s) => `| ${s.stage} | ${fmt(s.meanTokens)} | ${s.runs} | ${fmt(s.totalTokens)} |`,
        )
      : ['| — | 0 | 0 | 0 |']),
  ];
  return lines.join('\n');
}

/** Load the committed ledger and render the report (the CLI entrypoint's one-liner). */
export function buildTokenReport(ledgerPath?: string): string {
  return renderTokenReport(aggregateTokenLedger(loadTokenLedger(ledgerPath)));
}
