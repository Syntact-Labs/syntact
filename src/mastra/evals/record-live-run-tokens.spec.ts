/**
 * Specs for the shared token-recording funnel (task.113): row-building from a full RunReport vs a raw
 * usage/stageEvents fallback, the `writeCentralLedger` gate, and the crash `partial` path. Runs under
 * `node --experimental-strip-types`.
 */
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { after, describe, it } from 'node:test';
import { buildTokenLedgerRow, recordLiveRunTokens } from './record-live-run-tokens.ts';
import { buildRunReport } from './run-report.ts';
import { loadTokenLedger } from './token-run-ledger.ts';

const tmp = mkdtempSync(path.join(tmpdir(), 'record-live-run-tokens-'));
after(() => rmSync(tmp, { recursive: true, force: true }));
let seq = 0;
const freshPath = () => path.join(tmp, `ledger-${seq++}.jsonl`);

function reportFixture() {
  return buildRunReport(
    {
      status: 'success',
      state: {
        terminalReason: 'completed',
        currentStage: 'commit',
        tokenUsage: {
          inputTokens: 100,
          outputTokens: 50,
          totalTokens: 150,
          calls: 4,
          callsWithoutUsage: 0,
        },
        stageEvents: [
          { stage: 'develop-loop-body', at: '2026-07-14T00:00:00.000Z', tokensTotal: 100 },
          { stage: 'spine', at: '2026-07-14T00:00:05.000Z' },
          { stage: 'qa-loop-body', at: '2026-07-14T00:00:10.000Z', tokensTotal: 150 },
        ],
      },
    },
    {
      variant: 'live',
      kind: 'dogfood-task1',
      workItemRef: 'docs/tasks/task.1/task.1.md',
      frameworkSha: 'sha123',
      runId: 'run-abc',
      modelTiers: [
        { tier: 'code', primary: 'code-model', fallbacks: [] },
        { tier: 'review', primary: 'review-model', fallbacks: [] },
        { tier: 'analysis', primary: 'analysis-model', fallbacks: [] },
      ],
    },
  );
}

describe('buildTokenLedgerRow', () => {
  it('derives total, tiers, and null-filtered perStage from a RunReport', () => {
    const row = buildTokenLedgerRow({
      entrypoint: 'live-runner',
      runId: 'run-abc',
      report: reportFixture(),
      workItem: 'dogfood-task1',
      frameworkSha: 'sha123',
      partial: false,
      writeCentralLedger: true,
    });
    assert.equal(row.total?.totalTokens, 150);
    assert.deepEqual(row.modelTiers, {
      code: 'code-model',
      review: 'review-model',
      analysis: 'analysis-model',
    });
    // 'spine' (no tokensTotal) dropped; deltas measured from a 0 baseline.
    assert.deepEqual(row.perStage, [
      { stage: 'develop-loop-body', tokenDelta: 100 },
      { stage: 'qa-loop-body', tokenDelta: 50 },
    ]);
    assert.equal(row.terminalReason, 'completed');
    assert.equal(row.accepted, true);
  });

  it('falls back to raw usage/stageEvents when no report was built (early crash)', () => {
    const row = buildTokenLedgerRow({
      entrypoint: 'pipeline',
      runId: 'run-crash',
      usage: { inputTokens: 8, outputTokens: 2, totalTokens: 10, calls: 1, callsWithoutUsage: 0 },
      stageEvents: [
        { stage: 'develop-loop-body', at: '2026-07-14T00:00:00.000Z', tokensTotal: 10 },
      ],
      workItem: 'task.1',
      frameworkSha: 'sha',
      terminalReason: null,
      partial: true,
      writeCentralLedger: true,
    });
    assert.equal(row.total?.totalTokens, 10);
    assert.equal(row.modelTiers, null);
    assert.deepEqual(row.perStage, [{ stage: 'develop-loop-body', tokenDelta: 10 }]);
    assert.equal(row.partial, true);
  });
});

describe('recordLiveRunTokens', () => {
  it('writeCentralLedger: false is a no-op (external target repo)', () => {
    const p = freshPath();
    recordLiveRunTokens({
      entrypoint: 'pipeline',
      runId: 'r',
      report: reportFixture(),
      workItem: 'x',
      frameworkSha: 's',
      partial: false,
      writeCentralLedger: false,
      ledgerPath: p,
    });
    assert.deepEqual(loadTokenLedger(p), []);
  });

  it('writeCentralLedger: true appends exactly one row (idempotent on re-call)', () => {
    const p = freshPath();
    const args = {
      entrypoint: 'live-runner' as const,
      runId: 'run-abc',
      report: reportFixture(),
      workItem: 'dogfood-task1',
      frameworkSha: 'sha123',
      partial: false,
      writeCentralLedger: true,
      ledgerPath: p,
    };
    recordLiveRunTokens(args);
    recordLiveRunTokens(args); // cycle→runner wrap / resume — idempotent by runId
    const loaded = loadTokenLedger(p);
    assert.equal(loaded.length, 1);
    assert.equal(loaded[0].entrypoint, 'live-runner');
  });
});
