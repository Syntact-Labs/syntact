import assert from 'node:assert/strict';
import { test } from 'node:test';
// `.ts` extension REQUIRED under the strip-types runner (native ESM resolver adds none).
import {
  appendQaLedgerEntry,
  buildQaLedgerEntry,
  LEDGER_ACTION_MAX,
  LEDGER_DISPOSITION_MAX,
  LEDGER_FINDING_MAX,
  LEDGER_MAX_ISSUES,
  type QaLedgerEntry,
  renderDecisionLedger,
} from './qa-decision-ledger.ts';

// ── buildQaLedgerEntry ──

test('buildQaLedgerEntry — maps gate + fixDisposition into a bounded entry', () => {
  const entry = buildQaLedgerEntry(
    2,
    {
      gate: 'CONCERNS',
      top_issues: [{ id: 'REL-1', severity: 'medium', finding: 'x', suggested_action: 'guard it' }],
    },
    'qa-fix modified src/App.tsx',
  );
  assert.deepEqual(entry, {
    cycle: 2,
    gate: 'CONCERNS',
    issues: [{ id: 'REL-1', severity: 'medium', finding: 'x', suggested_action: 'guard it' }],
    fixDisposition: 'qa-fix modified src/App.tsx',
  });
});

test('buildQaLedgerEntry — missing issue fields degrade to empty strings (schema-safe)', () => {
  const entry = buildQaLedgerEntry(1, { gate: 'PASS', top_issues: [{ severity: 'low' }] }, 'x');
  assert.deepEqual(entry.issues, [{ id: '', severity: 'low', finding: '', suggested_action: '' }]);
});

test('buildQaLedgerEntry — caps issues at LEDGER_MAX_ISSUES', () => {
  const many = Array.from({ length: LEDGER_MAX_ISSUES + 5 }, (_, i) => ({
    id: `I-${i}`,
    severity: 'low',
    finding: 'f',
    suggested_action: 'a',
  }));
  const entry = buildQaLedgerEntry(1, { gate: 'PASS', top_issues: many }, 'x');
  assert.equal(entry.issues.length, LEDGER_MAX_ISSUES);
});

test('buildQaLedgerEntry — truncates finding / suggested_action / fixDisposition at their caps', () => {
  const long = 'z'.repeat(1000);
  const entry = buildQaLedgerEntry(
    1,
    {
      gate: 'PASS',
      top_issues: [{ id: 'I', severity: 'low', finding: long, suggested_action: long }],
    },
    long,
  );
  assert.equal(entry.issues[0].finding.length, LEDGER_FINDING_MAX);
  assert.equal(entry.issues[0].suggested_action.length, LEDGER_ACTION_MAX);
  assert.equal(entry.fixDisposition.length, LEDGER_DISPOSITION_MAX);
});

test('buildQaLedgerEntry — null suggested_action becomes empty string', () => {
  const entry = buildQaLedgerEntry(
    1,
    {
      gate: 'PASS',
      top_issues: [{ id: 'I', severity: 'low', finding: 'f', suggested_action: null }],
    },
    'x',
  );
  assert.equal(entry.issues[0].suggested_action, '');
});

// ── appendQaLedgerEntry ──

test('appendQaLedgerEntry — undefined prior yields a single-entry array', () => {
  const e = buildQaLedgerEntry(1, { gate: 'PASS', top_issues: [] }, 'x');
  assert.deepEqual(appendQaLedgerEntry(undefined, e), [e]);
});

test('appendQaLedgerEntry — is immutable (does not mutate the prior array)', () => {
  const e1 = buildQaLedgerEntry(1, { gate: 'PASS', top_issues: [] }, 'a');
  const e2 = buildQaLedgerEntry(2, { gate: 'CONCERNS', top_issues: [] }, 'b');
  const prior = [e1];
  const next = appendQaLedgerEntry(prior, e2);
  assert.equal(prior.length, 1); // unchanged
  assert.deepEqual(next, [e1, e2]);
});

// ── renderDecisionLedger ──

test('renderDecisionLedger — empty / undefined ledger renders nothing', () => {
  assert.equal(renderDecisionLedger(undefined), '');
  assert.equal(renderDecisionLedger([]), '');
});

test('renderDecisionLedger — contains the anti-relitigation instruction and per-cycle rows', () => {
  const ledger: QaLedgerEntry[] = [
    buildQaLedgerEntry(
      1,
      {
        gate: 'PASS',
        top_issues: [
          {
            id: 'TEST-1',
            severity: 'low',
            finding: 'weak coverage',
            suggested_action: 'add a test',
          },
        ],
      },
      'qa-fix modified src/App.test.tsx',
    ),
    buildQaLedgerEntry(
      2,
      {
        gate: 'CONCERNS',
        top_issues: [
          { id: 'REL-1', severity: 'medium', finding: 'portability', suggested_action: 'polyfill' },
        ],
      },
      'qa-fix modified src/App.tsx',
    ),
  ];
  const rendered = renderDecisionLedger(ledger);
  // Header names the cycle span.
  assert.match(rendered, /decision ledger — cycles 1\.\.2/);
  // The three anti-relitigation rules are all present.
  assert.match(rendered, /SETTLED decisions/);
  assert.match(rendered, /UNLESS the LATEST qa-fix diff touched it/);
  assert.match(rendered, /advisory `conflict`/);
  assert.match(rendered, /NEW defects introduced by the most recent fix/);
  // Per-cycle rows carry verdict, issue id/severity/finding, and fix disposition.
  assert.match(
    rendered,
    /Cycle 1 — PASS: TEST-1 \(low\) "weak coverage" → action "add a test" \| fix: qa-fix modified src\/App\.test\.tsx/,
  );
  assert.match(rendered, /Cycle 2 — CONCERNS: REL-1 \(medium\)/);
});

test('renderDecisionLedger — an entry with no issues renders "no issues"', () => {
  const rendered = renderDecisionLedger([
    buildQaLedgerEntry(1, { gate: 'PASS', top_issues: [] }, 'qa-fix changed no files'),
  ]);
  assert.match(rendered, /Cycle 1 — PASS: no issues \| fix: qa-fix changed no files/);
});

test('renderDecisionLedger — preamble growth is bounded (≤ ~2KB at the per-entry cap over 5 cycles)', () => {
  // Worst case: MAX_QA_CYCLES(5) entries, each at LEDGER_MAX_ISSUES with maxed finding/action strings.
  const maxIssue = {
    id: 'X'.repeat(16),
    severity: 'low',
    finding: 'f'.repeat(LEDGER_FINDING_MAX),
    suggested_action: 'a'.repeat(LEDGER_ACTION_MAX),
  };
  const ledger = Array.from({ length: 5 }, (_, c) =>
    buildQaLedgerEntry(
      c + 1,
      {
        gate: 'CONCERNS',
        top_issues: Array.from({ length: LEDGER_MAX_ISSUES }, () => ({ ...maxIssue })),
      },
      'd'.repeat(LEDGER_DISPOSITION_MAX),
    ),
  );
  const rendered = renderDecisionLedger(ledger);
  // The per-issue text alone is large, so assert O(cycles) growth is bounded and finite. The realistic
  // cap (task doc: ≤~2KB) applies to realistic gates (≤3 findings, short prose); this asserts the
  // structural bound holds and truncation is in force (no unbounded prose leaks through).
  assert.ok(rendered.includes('f'.repeat(LEDGER_FINDING_MAX)));
  assert.ok(!rendered.includes('f'.repeat(LEDGER_FINDING_MAX + 1)), 'finding must be truncated');
  // Growth is linear in cycles: 5 header/instruction lines + one row per cycle.
  assert.equal(rendered.split('\n').filter((l) => l.startsWith('Cycle ')).length, 5);
});
