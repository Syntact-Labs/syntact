import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  upsertTokenCostLedger,
  parseLedger,
  renderLedger,
  type LedgerRecord,
} from './token-cost-ledger.ts';

/** Tiny in-memory FS so the ledger writer runs fully under `node --experimental-strip-types --test`. */
function memFs(seed: Record<string, string> = {}) {
  const files = new Map<string, string>(Object.entries(seed));
  return {
    files,
    read: (f: string) => {
      if (!files.has(f)) throw new Error(`ENOENT ${f}`);
      return files.get(f)!;
    },
    write: (f: string, c: string) => {
      files.set(f, c);
    },
    exists: (f: string) => files.has(f),
  };
}

const PATH = 'docs/development/token-cost-ledger.md';
const usage = (totalTokens: number) => ({ totalTokens });

test('first write bootstraps the file, header, table row and hidden data block', () => {
  const fs = memFs();
  upsertTokenCostLedger({
    ledgerPath: PATH,
    runId: 'task.60.implementation.1',
    workItemId: 'task.60',
    title: 'Token cost ledger',
    usage: usage(12_345),
    lastRun: '2026-06-30',
    ...fs,
  });

  const out = fs.files.get(PATH)!;
  assert.match(out, /^# Token Cost Ledger/);
  assert.match(out, /\| Work item \| Title \| Total tokens \| Runs \| Last run \|/);
  assert.match(out, /\| task\.60 \| Token cost ledger \| 12,345 \| 1 \| 2026-06-30 \|/);
  assert.match(out, /<!-- token-cost-ledger:data:v2/);
  assert.match(out, /task\.60\.implementation\.1\|task\.60\|Token cost ledger\|12345\|2026-06-30/);
});

test('a second distinct run of the same work item sums tokens and increments Runs (no duplicate row)', () => {
  const fs = memFs();
  const base = { ledgerPath: PATH, workItemId: 'task.60', title: 'T', ...fs };
  upsertTokenCostLedger({
    ...base,
    runId: 'task.60.implementation.1',
    usage: usage(100),
    lastRun: '2026-06-30',
  });
  upsertTokenCostLedger({
    ...base,
    runId: 'task.60.implementation.2',
    usage: usage(250),
    lastRun: '2026-07-01',
  });

  const out = fs.files.get(PATH)!;
  // summed total, runs=2, latest date
  assert.match(out, /\| task\.60 \| T \| 350 \| 2 \| 2026-07-01 \|/);
  // exactly one VISIBLE table row for task.60 (the data block has 2 records, table has 1 aggregated row)
  const visibleRows = out.split('\n').filter((l) => /^\| task\.60 /.test(l));
  assert.equal(visibleRows.length, 1);
});

test('re-applying the SAME runId is idempotent (resume-safe — no double count)', () => {
  const fs = memFs();
  const same = {
    ledgerPath: PATH,
    runId: 'task.60.implementation.1',
    workItemId: 'task.60',
    title: 'T',
    usage: usage(500),
    lastRun: '2026-06-30',
    ...fs,
  };
  upsertTokenCostLedger(same);
  upsertTokenCostLedger(same); // resume re-entry of the same run

  const out = fs.files.get(PATH)!;
  assert.match(out, /\| task\.60 \| T \| 500 \| 1 \| 2026-06-30 \|/); // total + runs unchanged
});

test('a different work item adds a new row, preserving the first', () => {
  const fs = memFs();
  const common = { ledgerPath: PATH, lastRun: '2026-06-30', ...fs };
  upsertTokenCostLedger({
    ...common,
    runId: 'task.59.implementation.1',
    workItemId: 'task.59',
    title: 'A',
    usage: usage(1_000),
  });
  upsertTokenCostLedger({
    ...common,
    runId: 'story.10.1.implementation.1',
    workItemId: 'story.10.1',
    title: 'B',
    usage: usage(2_000),
  });

  const out = fs.files.get(PATH)!;
  assert.match(out, /\| task\.59 \| A \| 1,000 \| 1 \| 2026-06-30 \|/);
  assert.match(out, /\| story\.10\.1 \| B \| 2,000 \| 1 \| 2026-06-30 \|/);
});

test('malformed/garbage file is tolerated — re-bootstraps from this write, never throws', () => {
  const fs = memFs({ [PATH]: 'not a ledger\n| broken |\n' });
  assert.doesNotThrow(() =>
    upsertTokenCostLedger({
      ledgerPath: PATH,
      runId: 'task.60.implementation.1',
      workItemId: 'task.60',
      title: 'T',
      usage: usage(42),
      lastRun: '2026-06-30',
      ...fs,
    }),
  );
  assert.match(fs.files.get(PATH)!, /\| task\.60 \| T \| 42 \| 1 \| 2026-06-30 \|/);
});

test('undefined/zero usage records a 0-token run rather than crashing', () => {
  const fs = memFs();
  upsertTokenCostLedger({
    ledgerPath: PATH,
    runId: 'task.60.implementation.1',
    workItemId: 'task.60',
    title: 'T',
    usage: undefined,
    lastRun: '2026-06-30',
    ...fs,
  });
  assert.match(fs.files.get(PATH)!, /\| task\.60 \| T \| 0 \| 1 \| 2026-06-30 \|/);
});

test('title pipes/newlines are sanitised so the table + data block stay well-formed', () => {
  const fs = memFs();
  upsertTokenCostLedger({
    ledgerPath: PATH,
    runId: 'task.60.implementation.1',
    workItemId: 'task.60',
    title: 'Has | pipe\nand newline',
    usage: usage(5),
    lastRun: '2026-06-30',
    ...fs,
  });
  const out = fs.files.get(PATH)!;
  assert.match(out, /\| task\.60 \| Has \/ pipe and newline \| 5 \| 1 \| 2026-06-30 \|/);
});

test('parseLedger / renderLedger round-trip preserves records (v2 — perStage present)', () => {
  const records: LedgerRecord[] = [
    {
      runId: 'task.1.implementation.1',
      workItemId: 'task.1',
      title: 'One',
      tokens: 10,
      date: '2026-06-01',
      perStage: [],
    },
    {
      runId: 'task.1.implementation.2',
      workItemId: 'task.1',
      title: 'One',
      tokens: 20,
      date: '2026-06-02',
      perStage: [
        { stage: 'develop-loop-body', tokens: 12 },
        { stage: 'qa-loop-body', tokens: 8 },
      ],
    },
  ];
  const round = parseLedger(renderLedger(records));
  assert.deepEqual(round, records);
});

test('task.113 — a legacy v1 data line (no per-stage field) parses with perStage: []', () => {
  // A hand-authored pre-113 file: v1 sentinel, 5 pipe-fields, no trailing per-stage segment.
  const v1 = [
    '# Token Cost Ledger',
    '',
    '| Work item | Title | Total tokens | Runs | Last run |',
    '|-----------|-------|-------------:|-----:|----------|',
    '| task.1 | One | 10 | 1 | 2026-06-01 |',
    '',
    '<!-- token-cost-ledger:data:v1',
    'task.1.implementation.1|task.1|One|10|2026-06-01',
    '-->',
    '',
  ].join('\n');
  const records = parseLedger(v1);
  assert.deepEqual(records, [
    {
      runId: 'task.1.implementation.1',
      workItemId: 'task.1',
      title: 'One',
      tokens: 10,
      date: '2026-06-01',
      perStage: [],
    },
  ]);
});

test('task.113 — render includes a per-stage detail sub-table for the latest run', () => {
  const fs = memFs();
  upsertTokenCostLedger({
    ledgerPath: PATH,
    runId: 'task.113.implementation.1',
    workItemId: 'task.113',
    title: 'Ledger',
    usage: usage(20),
    lastRun: '2026-07-14',
    perStage: [
      { stage: 'develop-loop-body', tokens: 12 },
      { stage: 'qa-loop-body', tokens: 8 },
    ],
    ...fs,
  });
  const out = fs.files.get(PATH)!;
  assert.match(out, /<summary>Per-stage token breakdown/);
  assert.match(out, /\| task\.113 \| develop-loop-body \| 12 \|/);
  assert.match(out, /\| task\.113 \| qa-loop-body \| 8 \|/);
  // v2 data line carries the encoded per-stage segment after the 5 base fields.
  assert.match(
    out,
    /task\.113\.implementation\.1\|task\.113\|Ledger\|20\|2026-07-14\|develop-loop-body:12,qa-loop-body:8/,
  );
});
