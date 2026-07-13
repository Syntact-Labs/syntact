import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, it } from 'node:test';
import {
  aggregateByModel,
  aggregateByScenario,
  aggregateStages,
  DEFAULT_OUTLIER_MULTIPLE,
  dedupeRows,
  filterRows,
  findAnomalies,
  type LiveRunRow,
  loadAllRows,
  loadArchiveRows,
  loadTrendRows,
  modelFingerprint,
  rowFromReport,
  rowFromTrend,
  stageRank,
  summariseScenarioForCycle,
} from './live-report.ts';
import type { LiveTrendRow } from './live-trend.ts';
import type { RunReport } from './run-report.ts';

// ─── fixtures ──────────────────────────────────────────────────────────────────────────────────────

let seq = 0;
function row(over: Partial<LiveRunRow> = {}): LiveRunRow {
  seq += 1;
  return {
    scenario: 'dogfood-task1',
    runId: `r${seq}`,
    timestamp: '2026-07-01T00:00:00.000Z',
    accepted: true,
    terminalReason: 'completed',
    lastQaGate: 'PASS',
    qaCycleCount: 1,
    developIterCount: 1,
    lastCompleted: 'commit',
    durationMs: 1000,
    tokenUsage: 1000,
    findingsCount: 0,
    source: 'trend',
    archivePath: null,
    stageEvents: null,
    startedAtIso: null,
    modelTiers: null,
    gateReason: null,
    ...over,
  };
}

function validReport(over: { schema?: number; runId?: string } = {}): RunReport {
  return {
    meta: {
      schema: over.schema ?? 3,
      variant: 'live',
      kind: 'dogfood-task1',
      workItemRef: 'docs/tasks/task.1/task.1.md',
      frameworkSha: 'sha123',
    },
    stable: {
      status: 'success',
      terminalReason: 'completed',
      accepted: true,
      exitCode: 0,
      pipelineMode: 'standard',
      reviewSkip: false,
      developHalted: false,
      qaHalted: false,
      lastQaGate: 'PASS',
      developIterCount: 1,
      qaCycleCount: 1,
      lastCompleted: 'commit',
      bugReportsEmitted: 0,
      prBaseBranch: 'develop',
    },
    volatile: {
      runId: over.runId ?? 'r1',
      startedAt: '2026-07-01T00:00:00.000Z',
      finishedAt: '2026-07-01T00:10:00.000Z',
      durationMs: 600000,
      tokenUsage: 12345,
      lastCommitHash: 'abc',
      prUrl: '',
    },
  } as RunReport;
}

// ─── aggregation ─────────────────────────────────────────────────────────────────────────────────

describe('aggregateByScenario', () => {
  it('computes accept rate and distributions', () => {
    const rows = [
      row({ accepted: true, terminalReason: 'completed', lastQaGate: 'PASS' }),
      row({ accepted: true, terminalReason: 'completed', lastQaGate: 'PASS' }),
      row({ accepted: true, terminalReason: 'completed', lastQaGate: 'CONCERNS' }),
      row({ accepted: false, terminalReason: 'non-acceptance', lastQaGate: 'FAIL' }),
    ];
    const [agg] = aggregateByScenario(rows);
    assert.equal(agg.runCount, 4);
    assert.equal(agg.acceptCount, 3);
    assert.equal(agg.acceptRate, 0.75);
    assert.deepEqual(agg.terminalReason, { completed: 3, 'non-acceptance': 1 });
    assert.deepEqual(agg.lastQaGate, { PASS: 2, CONCERNS: 1, FAIL: 1 });
  });

  it('computes qa-cycle/develop-iter avg+max and duration/token min-avg-max, ignoring nulls', () => {
    const rows = [
      row({ qaCycleCount: 1, developIterCount: 2, durationMs: 100, tokenUsage: null }),
      row({ qaCycleCount: 3, developIterCount: null, durationMs: 300, tokenUsage: 500 }),
    ];
    const [agg] = aggregateByScenario(rows);
    assert.equal(agg.qaCycle.avg, 2);
    assert.equal(agg.qaCycle.max, 3);
    assert.equal(agg.developIter.avg, 2); // null ignored
    assert.equal(agg.developIter.max, 2);
    assert.equal(agg.duration.min, 100);
    assert.equal(agg.duration.max, 300);
    assert.equal(agg.duration.avg, 200);
    assert.equal(agg.tokens.min, 500); // the single non-null
    assert.equal(agg.tokens.max, 500);
  });

  it('derives trend direction from first-half vs second-half means (sorted by timestamp)', () => {
    const rising = [
      row({ timestamp: '2026-07-01T00:00:00Z', durationMs: 100 }),
      row({ timestamp: '2026-07-02T00:00:00Z', durationMs: 100 }),
      row({ timestamp: '2026-07-03T00:00:00Z', durationMs: 900 }),
      row({ timestamp: '2026-07-04T00:00:00Z', durationMs: 900 }),
    ];
    assert.equal(aggregateByScenario(rising)[0].duration.trend, 'up');

    const falling = rising.map((r, i) => ({ ...r, durationMs: i < 2 ? 900 : 100 }));
    assert.equal(aggregateByScenario(falling)[0].duration.trend, 'down');
  });

  it("trend is 'n/a' with fewer than two runs", () => {
    assert.equal(aggregateByScenario([row()])[0].duration.trend, 'n/a');
  });

  it('sums findings and separates scenarios (ordered by name)', () => {
    const rows = [
      row({ scenario: 'dogfood-story1', findingsCount: 2 }),
      row({ scenario: 'dogfood-task1', findingsCount: 1 }),
      row({ scenario: 'dogfood-task1', findingsCount: null }), // null treated as no findings
    ];
    const aggs = aggregateByScenario(rows);
    assert.deepEqual(
      aggs.map((a) => a.scenario),
      ['dogfood-story1', 'dogfood-task1'],
    );
    assert.equal(aggs[1].findingsTotal, 1);
  });

  it('returns [] for zero rows', () => {
    assert.deepEqual(aggregateByScenario([]), []);
  });

  it('task.86 — splits CONCERNS terminals into cosmetic vs substantive via gateReason.cosmetic', () => {
    const cosmetic = {
      verdict: 'CONCERNS',
      issueCount: 1,
      topFindings: ['nit'],
      severities: { low: 1 },
      cosmetic: true,
    };
    const substantive = { ...cosmetic, cosmetic: false };
    const rows = [
      row({ lastQaGate: 'CONCERNS', gateReason: cosmetic }),
      row({ lastQaGate: 'CONCERNS', gateReason: substantive }),
      row({ lastQaGate: 'CONCERNS', gateReason: null }), // pre-v6 / no reason ⇒ counted substantive
      row({ lastQaGate: 'PASS', gateReason: null }), // non-CONCERNS ⇒ excluded from the split
    ];
    const [agg] = aggregateByScenario(rows);
    assert.deepEqual(agg.concernsBreakdown, { cosmetic: 1, substantive: 2 });
  });
});

// ─── anomalies ───────────────────────────────────────────────────────────────────────────────────

describe('findAnomalies', () => {
  it('flags non-accepted runs', () => {
    const anomalies = findAnomalies([
      row({ accepted: false, runId: 'bad', archivePath: '/a/bad.json' }),
    ]);
    assert.equal(anomalies.length, 1);
    assert.equal(anomalies[0].rule, 'non-accepted');
    assert.equal(anomalies[0].runId, 'bad');
    assert.equal(anomalies[0].archivePath, '/a/bad.json');
    assert.match(anomalies[0].suggestedAction, /e2e:findings/);
  });

  it('cap-hit fires at exactly MAX (qaCycles) and MAX (developIters), not below', () => {
    // qaCycleCount 5 = cap; developIterCount 5 = cap; 4 = below.
    const capped = findAnomalies([row({ qaCycleCount: 5 })]);
    assert.ok(capped.some((a) => a.rule === 'cap-hit'));
    const cappedDev = findAnomalies([row({ qaCycleCount: 1, developIterCount: 5 })]);
    assert.ok(cappedDev.some((a) => a.rule === 'cap-hit'));
    const below = findAnomalies([row({ qaCycleCount: 4, developIterCount: 4 })]);
    assert.ok(!below.some((a) => a.rule === 'cap-hit'));
  });

  it('duration-outlier fires strictly above the multiple, not exactly at the threshold', () => {
    // median of [100,100,100,X] = 100; 2× threshold = 200.
    const base = () => [
      row({ durationMs: 100 }),
      row({ durationMs: 100 }),
      row({ durationMs: 100 }),
    ];
    const atThreshold = findAnomalies([...base(), row({ durationMs: 200, runId: 'edge' })]);
    assert.ok(!atThreshold.some((a) => a.rule === 'duration-outlier'), 'exactly 2× must NOT flag');
    const above = findAnomalies([...base(), row({ durationMs: 201, runId: 'edge' })]);
    const hit = above.find((a) => a.rule === 'duration-outlier');
    assert.ok(hit, 'just over 2× must flag');
    assert.equal(hit?.runId, 'edge');
  });

  it('token-outlier respects a custom outlier multiple', () => {
    const rows = [
      row({ tokenUsage: 100 }),
      row({ tokenUsage: 100 }),
      row({ tokenUsage: 100 }),
      row({ tokenUsage: 350, runId: 'spendy' }),
    ];
    // 3× median(100)=300 → 350 flags at mult=3 but not at default 2× would also flag (200); use 4× to gate it out.
    assert.ok(findAnomalies(rows, { outlierMultiple: 3 }).some((a) => a.rule === 'token-outlier'));
    assert.ok(!findAnomalies(rows, { outlierMultiple: 4 }).some((a) => a.rule === 'token-outlier'));
  });

  it('does NOT compute outliers below the minimum sample size (small-N)', () => {
    // Only 2 duration points — one huge — must not manufacture an outlier.
    const rows = [row({ durationMs: 100 }), row({ durationMs: 100000, runId: 'huge' })];
    assert.ok(!findAnomalies(rows).some((a) => a.rule === 'duration-outlier'));
  });

  it('flags early-stall runs that stopped before the scenario modal stage', () => {
    const rows = [
      row({ lastCompleted: 'commit' }),
      row({ lastCompleted: 'commit' }),
      row({
        lastCompleted: 'develop-loop-body',
        accepted: false,
        runId: 'stalled',
        archivePath: '/a/s.json',
      }),
    ];
    const stall = findAnomalies(rows).find((a) => a.rule === 'early-stall');
    assert.ok(stall);
    assert.equal(stall?.runId, 'stalled');
    assert.match(stall?.suggestedAction ?? '', /create-task/);
  });

  it('does NOT flag early-stall when the stage is unknown (no false ordering)', () => {
    const rows = [
      row({ lastCompleted: 'commit' }),
      row({ lastCompleted: 'commit' }),
      row({ lastCompleted: 'made-up-stage', runId: 'weird' }),
    ];
    assert.ok(!findAnomalies(rows).some((a) => a.rule === 'early-stall'));
  });

  it('orders absolute rules before relative ones', () => {
    const rows = [
      row({ durationMs: 100 }),
      row({ durationMs: 100 }),
      row({ durationMs: 100 }),
      row({ durationMs: 1000, accepted: false, runId: 'both' }), // non-accepted AND duration-outlier
    ];
    const anomalies = findAnomalies(rows);
    assert.equal(anomalies[0].rule, 'non-accepted');
    assert.ok(anomalies.some((a) => a.rule === 'duration-outlier'));
    assert.ok(
      anomalies.findIndex((a) => a.rule === 'non-accepted') <
        anomalies.findIndex((a) => a.rule === 'duration-outlier'),
    );
  });

  it('uses placeholders for trend-only rows (null runId / no archive path)', () => {
    const anomalies = findAnomalies([row({ accepted: false, runId: null, archivePath: null })]);
    assert.equal(anomalies[0].runId, 'unknown-run');
    assert.match(anomalies[0].archivePath, /trend-only/);
  });

  it('returns [] for zero rows', () => {
    assert.deepEqual(findAnomalies([]), []);
  });

  it('DEFAULT_OUTLIER_MULTIPLE is 2', () => {
    assert.equal(DEFAULT_OUTLIER_MULTIPLE, 2);
  });
});

// ─── dedupe / filter / mappers ─────────────────────────────────────────────────────────────────────

describe('dedupeRows', () => {
  it('lets the archive report win over the trend row for the same runId, backfilling findingsCount', () => {
    const archive = row({
      runId: 'same',
      source: 'archive',
      archivePath: '/a/same.json',
      findingsCount: null,
    });
    const trend = row({ runId: 'same', source: 'trend', archivePath: null, findingsCount: 4 });
    const deduped = dedupeRows([trend, archive]); // order-independent
    assert.equal(deduped.length, 1);
    assert.equal(deduped[0].source, 'archive');
    assert.equal(deduped[0].archivePath, '/a/same.json');
    assert.equal(deduped[0].findingsCount, 4); // backfilled from trend
  });

  it('keeps every null-runId row (cannot dedupe an early crash)', () => {
    const deduped = dedupeRows([row({ runId: null }), row({ runId: null })]);
    assert.equal(deduped.length, 2);
  });
});

describe('filterRows', () => {
  const rows = [
    row({ scenario: 'a', timestamp: '2026-06-30T12:00:00Z' }),
    row({ scenario: 'a', timestamp: '2026-07-01T12:00:00Z' }),
    row({ scenario: 'b', timestamp: '2026-07-02T12:00:00Z' }),
  ];

  it('filters by scenario', () => {
    assert.equal(filterRows(rows, { scenario: 'a' }).length, 2);
  });

  it('filters by --since (inclusive of the day, excludes empty timestamps)', () => {
    assert.equal(filterRows(rows, { since: '2026-07-01' }).length, 2);
    const withEmpty = [...rows, row({ timestamp: '' })];
    assert.equal(filterRows(withEmpty, { since: '2026-07-01' }).length, 2); // empty excluded
  });
});

describe('mappers + stageRank', () => {
  it('rowFromReport maps a RunReport with null findingsCount + archive source', () => {
    const r = rowFromReport(validReport({ runId: 'rx' }), '/a/rx.json');
    assert.equal(r.scenario, 'dogfood-task1');
    assert.equal(r.runId, 'rx');
    assert.equal(r.timestamp, '2026-07-01T00:10:00.000Z'); // finishedAt preferred
    assert.equal(r.accepted, true);
    assert.equal(r.findingsCount, null);
    assert.equal(r.source, 'archive');
    assert.equal(r.archivePath, '/a/rx.json');
  });

  it('rowFromTrend carries findingsCount and trend source', () => {
    const trendRow: LiveTrendRow = {
      timestamp: '2026-07-01T00:00:00Z',
      scenario: 'dogfood-task1',
      variant: 'live',
      runId: 'rt',
      frameworkSha: 'sha',
      accepted: false,
      terminalReason: 'non-acceptance',
      lastQaGate: 'FAIL',
      qaCycleCount: 5,
      developIterCount: 2,
      lastCompleted: 'qa-loop-body',
      durationMs: 123,
      tokenUsage: 456,
      findingsCount: 3,
      prUrl: null,
    };
    const r = rowFromTrend(trendRow);
    assert.equal(r.findingsCount, 3);
    assert.equal(r.source, 'trend');
    assert.equal(r.archivePath, null);
  });

  it('stageRank orders known stages and returns -1 for unknown/null', () => {
    assert.ok(stageRank('develop-loop-body') < stageRank('commit'));
    assert.ok(stageRank('create-pr') < stageRank('qa-loop-body'));
    assert.equal(stageRank('nope'), -1);
    assert.equal(stageRank(null), -1);
  });
});

// ─── I/O loaders ────────────────────────────────────────────────────────────────────────────────

describe('loadArchiveRows (I/O)', () => {
  it('parses valid reports and skips unknown-schema / invalid-JSON files', () => {
    const root = mkdtempSync(path.join(os.tmpdir(), 'live-report-'));
    try {
      const dir = path.join(root, 'dogfood-task1');
      mkdirSync(dir, { recursive: true });
      writeFileSync(path.join(dir, 'a.report.json'), JSON.stringify(validReport({ runId: 'r1' })));
      writeFileSync(
        path.join(dir, 'b.report.json'),
        JSON.stringify(validReport({ runId: 'r2', schema: 99 })),
      );
      writeFileSync(path.join(dir, 'c.report.json'), '{ not json ');
      // a non-report file is ignored entirely
      writeFileSync(path.join(dir, 'notes.txt'), 'ignore me');

      const { rows, skipped } = loadArchiveRows(root);
      assert.equal(rows.length, 1);
      assert.equal(rows[0].runId, 'r1');
      assert.equal(rows[0].source, 'archive');
      assert.equal(skipped.length, 2);
      assert.ok(skipped.some((s) => /unknown schema v99/.test(s.reason)));
      assert.ok(skipped.some((s) => /invalid JSON/.test(s.reason)));
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });

  it('returns empty for a missing archive root', () => {
    assert.deepEqual(loadArchiveRows(path.join(os.tmpdir(), 'does-not-exist-live-report')), {
      rows: [],
      skipped: [],
    });
  });
});

describe('loadTrendRows / loadAllRows (zero-rows clean exit)', () => {
  it('missing trend file yields no rows and no skips', () => {
    const missing = path.join(os.tmpdir(), 'no-such-trend.jsonl');
    assert.deepEqual(loadTrendRows(missing), { rows: [], skipped: [] });
  });

  it('loadAllRows over an empty environment returns zero rows', () => {
    const root = path.join(os.tmpdir(), 'empty-live-report-archive');
    const trend = path.join(os.tmpdir(), 'empty-live-report-trend.jsonl');
    const { rows } = loadAllRows({ archiveRoot: root, trendPath: trend });
    assert.deepEqual(rows, []);
  });
});

describe('task.73 — aggregateStages', () => {
  const ev = (stage: string, at: string, tokensTotal?: number) =>
    tokensTotal === undefined ? { stage, at } : { stage, at, tokensTotal };

  it('averages per-stage durations + token deltas and picks the slowest stage', () => {
    const rows = [
      row({
        accepted: true,
        startedAtIso: '2026-07-01T00:00:00.000Z',
        stageEvents: [
          ev('create-branch', '2026-07-01T00:00:01.000Z', 0),
          ev('develop-loop-body', '2026-07-01T00:00:11.000Z', 1000),
          ev('commit', '2026-07-01T00:00:12.000Z', 1500),
        ],
      }),
    ];
    const sa = aggregateStages(rows);
    assert.equal(sa.runsWithStageData, 1);
    const develop = sa.perStage.find((s) => s.stage === 'develop-loop-body');
    assert.equal(develop?.avgDurationMs, 10_000); // 11s - 1s
    assert.equal(develop?.avgTokenDelta, 1000); // 1000 - 0
    assert.equal(sa.slowestStage?.stage, 'develop-loop-body');
  });

  it('records the stall stage of non-accepted runs and skips pre-v4 rows', () => {
    const rows = [
      row({
        accepted: false,
        startedAtIso: '2026-07-01T00:00:00.000Z',
        stageEvents: [
          ev('create-pr', '2026-07-01T00:00:02.000Z'),
          ev('qa-loop-body', '2026-07-01T00:00:09.000Z'),
        ],
      }),
      row({ stageEvents: null }), // pre-v4 / trend row — no stage telemetry
    ];
    const sa = aggregateStages(rows);
    assert.equal(sa.runsWithStageData, 1);
    assert.equal(sa.runsWithoutStageData, 1);
    assert.deepEqual(sa.stallStages, { 'qa-loop-body': 1 });
  });

  it('empty / all-pre-v4 input ⇒ no stage data, null slowest', () => {
    const sa = aggregateStages([row({ stageEvents: null })]);
    assert.equal(sa.runsWithStageData, 0);
    assert.equal(sa.slowestStage, null);
    assert.deepEqual(sa.perStage, []);
  });
});

describe('summariseScenarioForCycle', () => {
  it('returns a friendly empty line when a scenario has no runs', () => {
    const lines = summariseScenarioForCycle('dogfood-task1', {
      archiveRoot: path.join(os.tmpdir(), 'no-archive-x'),
      trendPath: path.join(os.tmpdir(), 'no-trend-x.jsonl'),
    });
    assert.equal(lines.length, 1);
    assert.match(lines[0], /no live runs recorded yet/);
  });
});

// ─── task.74 — model attribution / per-model breakdown ──────────────────────────────────────────────

// CONFIG_A/CONFIG_B are LEGACY ≤task.74 rows (carry the removed structuredOutput seam) — their 4-part
// `so=` fingerprints must stay byte-identical so history never regroups. CONFIG_C is a task.75+ row.
const CONFIG_A: NonNullable<LiveRunRow['modelTiers']> = {
  code: 'google/gemini-2.5-pro',
  review: 'google/gemini-2.5-flash',
  analysis: 'google/gemini-2.5-flash',
  structuredOutput: 'google/gemini-2.5-flash',
};
const CONFIG_B: NonNullable<LiveRunRow['modelTiers']> = {
  code: 'openmodel/deepseek-v4-pro',
  review: 'google/gemini-2.5-flash',
  analysis: 'google/gemini-2.5-flash',
  structuredOutput: 'google/gemini-2.5-flash',
};
const CONFIG_C: NonNullable<LiveRunRow['modelTiers']> = {
  code: 'deepseek/deepseek-v4-pro',
  review: 'deepseek/deepseek-v4-flash',
  analysis: 'deepseek/deepseek-v4-flash',
};
const FP_A =
  'code=google/gemini-2.5-pro review=google/gemini-2.5-flash analysis=google/gemini-2.5-flash so=google/gemini-2.5-flash';
const FP_B =
  'code=openmodel/deepseek-v4-pro review=google/gemini-2.5-flash analysis=google/gemini-2.5-flash so=google/gemini-2.5-flash';
const FP_C =
  'code=deepseek/deepseek-v4-pro review=deepseek/deepseek-v4-flash analysis=deepseek/deepseek-v4-flash';

describe('task.74 — modelFingerprint', () => {
  it('legacy rows keep their 4-part so= fingerprint; null modelTiers ⇒ "unknown"', () => {
    assert.equal(modelFingerprint(row({ modelTiers: CONFIG_A })), FP_A);
    assert.equal(modelFingerprint(row({ modelTiers: null })), 'unknown');
  });

  it('task.75+ rows (no structuredOutput) produce a 3-part fingerprint', () => {
    assert.equal(modelFingerprint(row({ modelTiers: CONFIG_C })), FP_C);
  });

  it('is stable regardless of fallback chain (primaries only — no fallback in the row)', () => {
    // The row carries only primaries, so two runs on the same primaries share a fingerprint by construction.
    assert.equal(
      modelFingerprint(row({ modelTiers: CONFIG_A })),
      modelFingerprint(row({ modelTiers: CONFIG_A })),
    );
  });
});

describe('task.74 — aggregateByModel + byModel breakdown', () => {
  const rows = [
    row({ modelTiers: CONFIG_A, accepted: true }),
    row({ modelTiers: CONFIG_A, accepted: false }),
    row({ modelTiers: CONFIG_B, accepted: true }),
    row({ modelTiers: null, accepted: true }), // pre-v5 ⇒ "unknown" bucket
  ];

  it('groups by fingerprint with per-group counts + accept rates, ordered by fingerprint', () => {
    const byModel = aggregateByModel(rows);
    assert.deepEqual(
      byModel.map((m) => m.model),
      [FP_A, FP_B, 'unknown'],
    );
    const a = byModel.find((m) => m.model === FP_A);
    assert.equal(a?.runCount, 2);
    assert.equal(a?.acceptCount, 1);
    assert.equal(a?.acceptRate, 0.5);
    assert.equal(byModel.find((m) => m.model === FP_B)?.acceptRate, 1);
    assert.equal(byModel.find((m) => m.model === 'unknown')?.runCount, 1);
  });

  it('aggregateByScenario nests the byModel breakdown (per-group runCount sums to the scenario runCount)', () => {
    const [agg] = aggregateByScenario(rows);
    assert.equal(agg.runCount, 4);
    assert.equal(
      agg.byModel.reduce((s, m) => s + m.runCount, 0),
      4,
    );
    assert.equal(agg.byModel.length, 3);
  });
});

describe('task.74 — anomaly model context + dedupe backfill', () => {
  it('anomalies carry the offending run’s model fingerprint', () => {
    const anomalies = findAnomalies([row({ modelTiers: CONFIG_B, accepted: false })]);
    const nonAccepted = anomalies.find((a) => a.rule === 'non-accepted');
    assert.equal(nonAccepted?.model, FP_B);
  });

  it('dedupe: archive wins the slot but backfills modelTiers from the trend row when the archive lacks it', () => {
    const archive = row({
      runId: 'shared',
      source: 'archive',
      archivePath: '/a.json',
      modelTiers: null,
    });
    const trend = row({ runId: 'shared', source: 'trend', modelTiers: CONFIG_A });
    const [merged, ...rest] = dedupeRows([archive, trend]);
    assert.equal(rest.length, 0, 'one run after dedupe');
    assert.equal(merged.source, 'archive', 'archive wins the slot');
    assert.deepEqual(merged.modelTiers, CONFIG_A, 'modelTiers backfilled from trend');
  });
});
