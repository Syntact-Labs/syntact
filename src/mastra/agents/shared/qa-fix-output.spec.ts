import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  prioritizeIssues,
  issueNfrDomain,
  isValidClarificationBatching,
  qaFixOutputSchema,
  clarificationSchema,
  type GateIssue,
  type NfrValidation,
} from './qa-fix-output.ts';

// --- fixtures ---

const ALL_PASS: NfrValidation = {
  security: { status: 'PASS', notes: '' },
  performance: { status: 'PASS', notes: '' },
  reliability: { status: 'PASS', notes: '' },
  maintainability: { status: 'PASS', notes: '' },
};

const issue = (over: Partial<GateIssue>): GateIssue => ({
  id: 'TEST-1',
  severity: 'medium',
  finding: 'f',
  suggested_action: 'do x',
  suggested_owner: 'dev',
  ...over,
});

// --- issueNfrDomain ---

test('issueNfrDomain: maps standard prefixes (case-insensitive)', () => {
  assert.equal(issueNfrDomain('SEC-1'), 'security');
  assert.equal(issueNfrDomain('sec-1'), 'security');
  assert.equal(issueNfrDomain('PERF-2'), 'performance');
  assert.equal(issueNfrDomain('REL-3'), 'reliability');
  assert.equal(issueNfrDomain('MNT-4'), 'maintainability');
  assert.equal(issueNfrDomain('maint-4'), 'maintainability');
});

test('issueNfrDomain: non-NFR prefixes → null', () => {
  assert.equal(issueNfrDomain('TEST-1'), null);
  assert.equal(issueNfrDomain('ARCH-1'), null);
  assert.equal(issueNfrDomain('DOC-1'), null);
  assert.equal(issueNfrDomain('REQ-1'), null);
});

// --- prioritizeIssues: severity ordering ---

test('prioritizeIssues: high before medium before low', () => {
  const result = prioritizeIssues(
    [
      issue({ id: 'TEST-low', severity: 'low' }),
      issue({ id: 'TEST-high', severity: 'high' }),
      issue({ id: 'TEST-med', severity: 'medium' }),
    ],
    ALL_PASS,
  );
  assert.deepEqual(
    result.map((i) => i.id),
    ['TEST-high', 'TEST-med', 'TEST-low'],
  );
});

// --- prioritizeIssues: owner filter ---

test('prioritizeIssues: filters out sm and po owners', () => {
  const result = prioritizeIssues(
    [
      issue({ id: 'TEST-dev', suggested_owner: 'dev' }),
      issue({ id: 'TEST-sm', suggested_owner: 'sm' }),
      issue({ id: 'TEST-po', suggested_owner: 'po' }),
    ],
    ALL_PASS,
  );
  assert.deepEqual(
    result.map((i) => i.id),
    ['TEST-dev'],
  );
});

// --- prioritizeIssues: NFR FAIL outranks medium ---

test('prioritizeIssues: NFR FAIL domain (band 1) outranks plain medium (band 2)', () => {
  const nfr: NfrValidation = { ...ALL_PASS, performance: { status: 'FAIL', notes: '' } };
  const result = prioritizeIssues(
    [
      issue({ id: 'TEST-med', severity: 'medium' }),
      // low severity, but its perf domain is FAIL → band 1, jumps ahead of the medium
      issue({ id: 'PERF-1', severity: 'low' }),
    ],
    nfr,
  );
  assert.deepEqual(
    result.map((i) => i.id),
    ['PERF-1', 'TEST-med'],
  );
});

test('prioritizeIssues: high always outranks an NFR FAIL on another issue', () => {
  const nfr: NfrValidation = { ...ALL_PASS, performance: { status: 'FAIL', notes: '' } };
  const result = prioritizeIssues(
    [issue({ id: 'PERF-1', severity: 'low' }), issue({ id: 'SEC-high', severity: 'high' })],
    nfr,
  );
  assert.deepEqual(
    result.map((i) => i.id),
    ['SEC-high', 'PERF-1'],
  );
});

test('prioritizeIssues: NFR CONCERNS (band 3) outranks low (band 4)', () => {
  const nfr: NfrValidation = { ...ALL_PASS, reliability: { status: 'CONCERNS', notes: '' } };
  const result = prioritizeIssues(
    [issue({ id: 'TEST-low', severity: 'low' }), issue({ id: 'REL-1', severity: 'low' })],
    nfr,
  );
  assert.deepEqual(
    result.map((i) => i.id),
    ['REL-1', 'TEST-low'],
  );
});

// --- prioritizeIssues: stability within a band ---

test('prioritizeIssues: preserves input order within a band (stable)', () => {
  const result = prioritizeIssues(
    [
      issue({ id: 'TEST-a', severity: 'medium' }),
      issue({ id: 'TEST-b', severity: 'medium' }),
      issue({ id: 'TEST-c', severity: 'medium' }),
    ],
    ALL_PASS,
  );
  assert.deepEqual(
    result.map((i) => i.id),
    ['TEST-a', 'TEST-b', 'TEST-c'],
  );
});

// --- prioritizeIssues: empty input ---

test('prioritizeIssues: empty input → empty output', () => {
  assert.deepEqual(prioritizeIssues([], ALL_PASS), []);
});

// --- qaFixOutputSchema: accept/reject ---

const VALID_OUTPUT = {
  filesModified: ['src/foo.ts'],
  issuesAddressed: ['TEST-1'],
  testStatus: 'pass' as const,
  fixApproach: { chosen: 'patch', rationale: 'smallest change' },
  clarifications: [],
  blocker: { halted: false, reason: null },
};

test('qaFixOutputSchema: accepts a well-formed object', () => {
  assert.equal(qaFixOutputSchema.safeParse(VALID_OUTPUT).success, true);
});

test('qaFixOutputSchema: rejects invalid testStatus enum', () => {
  const bad = { ...VALID_OUTPUT, testStatus: 'passed' };
  assert.equal(qaFixOutputSchema.safeParse(bad).success, false);
});

test('qaFixOutputSchema: allows null blocker.reason', () => {
  const r = qaFixOutputSchema.safeParse({
    ...VALID_OUTPUT,
    blocker: { halted: false, reason: null },
  });
  assert.equal(r.success, true);
});

test('qaFixOutputSchema: requires fixApproach.chosen + rationale', () => {
  const bad = { ...VALID_OUTPUT, fixApproach: { chosen: 'patch' } };
  assert.equal(qaFixOutputSchema.safeParse(bad).success, false);
});

// --- clarificationSchema: option-count guard ---

test('clarificationSchema: rejects fewer than 2 options', () => {
  const bad = { question: 'q', header: 'h', options: [{ label: 'a', description: 'd' }] };
  assert.equal(clarificationSchema.safeParse(bad).success, false);
});

test('clarificationSchema: accepts 2–4 options', () => {
  const ok = {
    question: 'q',
    header: 'h',
    options: [
      { label: 'a', description: 'd' },
      { label: 'b', description: 'e' },
    ],
  };
  assert.equal(clarificationSchema.safeParse(ok).success, true);
});

test('clarificationSchema: rejects more than 4 options', () => {
  const bad = {
    question: 'q',
    header: 'h',
    options: Array.from({ length: 5 }, (_, i) => ({ label: `l${i}`, description: `d${i}` })),
  };
  assert.equal(clarificationSchema.safeParse(bad).success, false);
});

// --- isValidClarificationBatching: batch-shape guard ---

test('isValidClarificationBatching: ≤ 12 valid, > 12 invalid', () => {
  assert.equal(isValidClarificationBatching(new Array(12).fill({})), true);
  assert.equal(isValidClarificationBatching(new Array(13).fill({})), false);
  assert.equal(isValidClarificationBatching([]), true);
});
