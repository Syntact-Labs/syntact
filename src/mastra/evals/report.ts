/**
 * Aggregate velocity/quality report — the pipeline's own dashboard, read entirely from the stores.
 *
 * Two sources:
 *   1. LibSQL `default` scores store → per-scorer count + average (from live sampling).
 *   2. DuckDB `observability` domain → completed workflow runs, with a best-effort rollup of
 *      gate-decision distribution and halt markers from the recorded traces.
 *
 * Read-only (ADR 0001). Run: `npm run eval-report [-- --json]`. Reads whatever the local stores
 * contain (under `mastra dev` they live in `src/mastra/public/`); empty stores print zeroes.
 */
import { mastra } from '../index';

const SCORER_IDS = [
  'gate-consistency-scorer',
  'review-completeness-scorer',
  'answer-relevancy-scorer',
  'weather-scorer',
];

const WORKFLOW_IDS = ['developStoryWorkflow', 'developTaskWorkflow'];

interface ScorerRollup {
  scorerId: string;
  count: number;
  average: number | null;
}

// Tolerant structural view of the observability reader — the precise @mastra/core arg/response types
// are deeply re-exported and version-fragile; this best-effort surface is the plan's documented
// fallback and keeps the report decoupled from the exact span schema.
interface TraceLike {
  traceId?: string;
  name?: string;
  attributes?: Record<string, unknown>;
}
interface ObservabilityReader {
  listTraces(args: {
    pagination: { page: number; perPage: number | false };
  }): Promise<{ traces?: TraceLike[] }>;
}

async function scorerRollups(): Promise<ScorerRollup[]> {
  const scores = mastra.getStorage()?.stores?.scores;
  if (!scores) return SCORER_IDS.map((scorerId) => ({ scorerId, count: 0, average: null }));

  const out: ScorerRollup[] = [];
  for (const scorerId of SCORER_IDS) {
    try {
      const res = await scores.listScoresByScorerId({
        scorerId,
        pagination: { page: 0, perPage: false },
      });
      const values = res.scores.map((s) => s.score);
      const average = values.length ? values.reduce((a, b) => a + b, 0) / values.length : null;
      out.push({ scorerId, count: values.length, average });
    } catch {
      out.push({ scorerId, count: 0, average: null });
    }
  }
  return out;
}

interface RunRollup {
  totalRuns: number;
  gateDistribution: Record<string, number>;
  halts: number;
  note?: string;
}

async function runRollups(): Promise<RunRollup> {
  const obs = mastra.getStorage()?.stores?.observability as unknown as
    | ObservabilityReader
    | undefined;
  if (!obs)
    return {
      totalRuns: 0,
      gateDistribution: {},
      halts: 0,
      note: 'observability store unavailable',
    };

  try {
    const res = await obs.listTraces({ pagination: { page: 0, perPage: false } });
    const traces = res.traces ?? [];
    const runs = traces.filter((t) => WORKFLOW_IDS.some((id) => (t.name ?? '').includes(id)));
    const gateDistribution: Record<string, number> = {};
    let halts = 0;
    for (const t of runs) {
      const attrs = t.attributes ?? {};
      const gate = typeof attrs.gate === 'string' ? attrs.gate : undefined;
      if (gate) gateDistribution[gate] = (gateDistribution[gate] ?? 0) + 1;
      if (attrs.halted === true || attrs.terminalReason === 'halt') halts += 1;
    }
    return { totalRuns: runs.length, gateDistribution, halts };
  } catch (err) {
    return {
      totalRuns: 0,
      gateDistribution: {},
      halts: 0,
      note: `trace query failed: ${(err as Error).message}`,
    };
  }
}

function printTable(scorers: ScorerRollup[]): void {
  console.log('\nScorer averages (live sampling):');
  console.log('  scorer                       count    average');
  console.log('  ---------------------------- -----    -------');
  for (const s of scorers) {
    const avg = s.average === null ? '   n/a' : s.average.toFixed(3);
    console.log(`  ${s.scorerId.padEnd(28)} ${String(s.count).padStart(5)}    ${avg}`);
  }
}

async function main() {
  const json = process.argv.includes('--json');
  const scorers = await scorerRollups();
  const runs = await runRollups();
  const summary = { scorers, runs };

  if (json) {
    console.log(JSON.stringify(summary, null, 2));
    return;
  }

  console.log('=== Pipeline velocity / quality report ===');
  printTable(scorers);
  console.log('\nWorkflow runs (observability):');
  console.log(`  total runs:         ${runs.totalRuns}`);
  console.log(`  halts:              ${runs.halts}`);
  console.log(`  gate distribution:  ${JSON.stringify(runs.gateDistribution)}`);
  if (runs.note) console.log(`  note:               ${runs.note}`);
  console.log('\n=== JSON ===');
  console.log(JSON.stringify(summary, null, 2));
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
