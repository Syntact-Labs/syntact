/**
 * Specs for the universal per-run token ledger (task.113): append, idempotent re-append, partial→final
 * promotion, null-runId always-append, and schema rejection. Runs under `node --experimental-strip-types`.
 */
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { after, describe, it } from 'node:test';
import {
  type TokenLedgerRow,
  appendTokenLedgerRow,
  loadTokenLedger,
  tokenLedgerRowSchema,
} from './token-run-ledger.ts';

const tmp = mkdtempSync(path.join(tmpdir(), 'token-run-ledger-'));
after(() => rmSync(tmp, { recursive: true, force: true }));

let seq = 0;
const freshPath = () => path.join(tmp, `ledger-${seq++}.jsonl`);

function row(overrides: Partial<TokenLedgerRow> = {}): TokenLedgerRow {
  return tokenLedgerRowSchema.parse({
    timestamp: '2026-07-14T00:00:00.000Z',
    runId: 'run-1',
    entrypoint: 'live-runner',
    variant: 'live',
    workItem: 'dogfood-task1',
    frameworkSha: 'abc123',
    modelTiers: { code: 'x', review: 'y', analysis: 'z' },
    total: { inputTokens: 10, outputTokens: 5, totalTokens: 15, calls: 2, callsWithoutUsage: 0 },
    perStage: [{ stage: 'develop-loop-body', tokenDelta: 15 }],
    terminalReason: 'completed',
    accepted: true,
    partial: false,
    ...overrides,
  });
}

describe('token-run-ledger', () => {
  it('missing file ⇒ loadTokenLedger returns []', () => {
    assert.deepEqual(loadTokenLedger(path.join(tmp, 'nope.jsonl')), []);
  });

  it('appends a row and reads it back', () => {
    const p = freshPath();
    assert.equal(appendTokenLedgerRow(row(), p), true);
    const loaded = loadTokenLedger(p);
    assert.equal(loaded.length, 1);
    assert.equal(loaded[0].runId, 'run-1');
    assert.equal(loaded[0].total?.totalTokens, 15);
  });

  it('idempotent by runId — re-append of a final row is a no-op', () => {
    const p = freshPath();
    assert.equal(appendTokenLedgerRow(row(), p), true);
    assert.equal(appendTokenLedgerRow(row({ total: null }), p), false); // same runId, already final
    const loaded = loadTokenLedger(p);
    assert.equal(loaded.length, 1);
    assert.equal(loaded[0].total?.totalTokens, 15); // first (final) row wins, not overwritten
  });

  it('partial→final promotion: a recovered run REPLACES its crash snapshot', () => {
    const p = freshPath();
    // Crash row first (tokens-so-far), then the recovered final row for the same runId.
    assert.equal(
      appendTokenLedgerRow(row({ partial: true, terminalReason: null, accepted: null }), p),
      true,
    );
    assert.equal(appendTokenLedgerRow(row({ partial: false }), p), true);
    const loaded = loadTokenLedger(p);
    assert.equal(loaded.length, 1, 'still exactly one row for the runId');
    assert.equal(loaded[0].partial, false, 'the final row replaced the partial one');
    assert.equal(loaded[0].terminalReason, 'completed');
  });

  it('partial-over-partial is a no-op (keeps the first partial)', () => {
    const p = freshPath();
    assert.equal(appendTokenLedgerRow(row({ partial: true, timestamp: 'A' }), p), true);
    assert.equal(appendTokenLedgerRow(row({ partial: true, timestamp: 'B' }), p), false);
    const loaded = loadTokenLedger(p);
    assert.equal(loaded.length, 1);
    assert.equal(loaded[0].timestamp, 'A');
  });

  it('null runId is always appended (no dedupe key)', () => {
    const p = freshPath();
    assert.equal(appendTokenLedgerRow(row({ runId: null }), p), true);
    assert.equal(appendTokenLedgerRow(row({ runId: null }), p), true);
    assert.equal(loadTokenLedger(p).length, 2);
  });

  it('distinct runIds accumulate', () => {
    const p = freshPath();
    appendTokenLedgerRow(row({ runId: 'a' }), p);
    appendTokenLedgerRow(row({ runId: 'b' }), p);
    assert.equal(loadTokenLedger(p).length, 2);
  });

  it('schema rejects a malformed row (bad entrypoint)', () => {
    assert.throws(() =>
      tokenLedgerRowSchema.parse({
        timestamp: 't',
        runId: 'r',
        entrypoint: 'eval-matrix', // NOT a member — covered transitively via dogfood-cycle
        variant: 'live',
        workItem: null,
        frameworkSha: 's',
        modelTiers: null,
        total: null,
        perStage: [],
        terminalReason: null,
        accepted: null,
        partial: false,
      }),
    );
  });

  it('perStage defaults to [] when omitted', () => {
    const parsed = tokenLedgerRowSchema.parse({
      timestamp: 't',
      runId: 'r',
      entrypoint: 'pipeline',
      variant: 'live',
      workItem: null,
      frameworkSha: 's',
      modelTiers: null,
      total: null,
      terminalReason: null,
      accepted: null,
    });
    assert.deepEqual(parsed.perStage, []);
    assert.equal(parsed.partial, false);
  });
});
