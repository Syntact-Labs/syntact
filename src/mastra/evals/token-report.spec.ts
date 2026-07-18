/**
 * Specs for the durable token report (task.113, Phase 5): per-run + per-stage aggregation and render.
 * Runs under `node --experimental-strip-types`.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { aggregateTokenLedger, renderTokenReport } from './token-report.ts';
import { type TokenLedgerRow, tokenLedgerRowSchema } from './token-run-ledger.ts';

function row(overrides: Partial<TokenLedgerRow>): TokenLedgerRow {
  return tokenLedgerRowSchema.parse({
    timestamp: '2026-07-14T00:00:00.000Z',
    runId: 'r',
    entrypoint: 'live-runner',
    variant: 'live',
    workItem: 'w',
    frameworkSha: 's',
    modelTiers: null,
    total: { inputTokens: 0, outputTokens: 0, totalTokens: 0, calls: 0, callsWithoutUsage: 0 },
    perStage: [],
    terminalReason: 'completed',
    accepted: true,
    partial: false,
    ...overrides,
  });
}

describe('aggregateTokenLedger', () => {
  it('empty ⇒ zeroed aggregate', () => {
    const agg = aggregateTokenLedger([]);
    assert.equal(agg.runCount, 0);
    assert.equal(agg.totalTokens, 0);
    assert.deepEqual(agg.perStage, []);
  });

  it('sums totals, counts partials, groups by entrypoint, means per stage (hotspots first)', () => {
    const rows = [
      row({
        runId: 'a',
        entrypoint: 'live-runner',
        total: {
          inputTokens: 0,
          outputTokens: 0,
          totalTokens: 100,
          calls: 1,
          callsWithoutUsage: 0,
        },
        perStage: [
          { stage: 'develop-loop-body', tokenDelta: 60 },
          { stage: 'qa-loop-body', tokenDelta: 40 },
        ],
      }),
      row({
        runId: 'b',
        entrypoint: 'pipeline',
        partial: true,
        total: { inputTokens: 0, outputTokens: 0, totalTokens: 20, calls: 1, callsWithoutUsage: 0 },
        perStage: [{ stage: 'qa-loop-body', tokenDelta: 20 }],
      }),
    ];
    const agg = aggregateTokenLedger(rows);
    assert.equal(agg.runCount, 2);
    assert.equal(agg.partialCount, 1);
    assert.equal(agg.totalTokens, 120);
    assert.deepEqual(
      agg.byEntrypoint.map((e) => [e.entrypoint, e.runs, e.totalTokens]),
      [
        ['live-runner', 1, 100],
        ['pipeline', 1, 20],
      ],
    );
    // develop-loop-body mean 60 (1 run) > qa-loop-body mean 30 ((40+20)/2) — hotspot first.
    assert.equal(agg.perStage[0].stage, 'develop-loop-body');
    assert.equal(agg.perStage[0].meanTokens, 60);
    assert.equal(agg.perStage[1].stage, 'qa-loop-body');
    assert.equal(agg.perStage[1].meanTokens, 30);
    assert.equal(agg.perStage[1].runs, 2);
  });

  it('a null total contributes 0 tokens but still counts the run', () => {
    const agg = aggregateTokenLedger([row({ runId: 'x', total: null, partial: true })]);
    assert.equal(agg.runCount, 1);
    assert.equal(agg.partialCount, 1);
    assert.equal(agg.totalTokens, 0);
  });
});

describe('renderTokenReport', () => {
  it('renders headings and the per-stage table', () => {
    const out = renderTokenReport(
      aggregateTokenLedger([row({ perStage: [{ stage: 'develop-loop-body', tokenDelta: 5 }] })]),
    );
    assert.match(out, /# Token Ledger Report/);
    assert.match(out, /## By entrypoint/);
    assert.match(out, /## Per-stage/);
    assert.match(out, /develop-loop-body/);
  });
});
