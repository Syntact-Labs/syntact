import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  extractTestCommand,
  extractCoveragePercent,
  looksLikeNoTests,
  classifyTestRun,
} from './run-tests.ts';

// ---------------------------------------------------------------------------
// extractTestCommand
// ---------------------------------------------------------------------------

test('extractTestCommand: returns the test script from a normal package.json', () => {
  const pkg = JSON.stringify({ scripts: { test: 'jest --coverage' } });
  assert.equal(extractTestCommand(pkg), 'jest --coverage');
});

test('extractTestCommand: returns npm run test variant', () => {
  const pkg = JSON.stringify({ scripts: { test: 'npm run test:unit' } });
  assert.equal(extractTestCommand(pkg), 'npm run test:unit');
});

test('extractTestCommand: returns null for default Node.js no-op stub', () => {
  const pkg = JSON.stringify({ scripts: { test: 'echo "Error: no test specified" && exit 1' } });
  assert.equal(extractTestCommand(pkg), null);
});

test('extractTestCommand: returns null when scripts is absent', () => {
  const pkg = JSON.stringify({ name: 'my-pkg', version: '1.0.0' });
  assert.equal(extractTestCommand(pkg), null);
});

test('extractTestCommand: returns null when test field is absent', () => {
  const pkg = JSON.stringify({ scripts: { build: 'tsc' } });
  assert.equal(extractTestCommand(pkg), null);
});

test('extractTestCommand: returns null for empty string', () => {
  assert.equal(extractTestCommand(''), null);
});

test('extractTestCommand: returns null for invalid JSON', () => {
  assert.equal(extractTestCommand('{ not valid json }'), null);
});

test('extractTestCommand: returns null for an empty test script', () => {
  const pkg = JSON.stringify({ scripts: { test: '' } });
  assert.equal(extractTestCommand(pkg), null);
});

// ---------------------------------------------------------------------------
// looksLikeNoTests
// ---------------------------------------------------------------------------

test('looksLikeNoTests: detects "no tests found"', () => {
  assert.equal(looksLikeNoTests('no tests found', ''), true);
});

test('looksLikeNoTests: detects "No test files found" (case insensitive)', () => {
  assert.equal(looksLikeNoTests('No test files found', ''), true);
});

test('looksLikeNoTests: detects "0 tests ran"', () => {
  assert.equal(looksLikeNoTests('0 tests ran', ''), true);
});

test('looksLikeNoTests: detects "tests: 0 total" (Jest summary)', () => {
  assert.equal(looksLikeNoTests('Tests:       0 total', ''), true);
});

test('looksLikeNoTests: detects pattern in stderr', () => {
  assert.equal(looksLikeNoTests('', 'no test files found'), true);
});

test('looksLikeNoTests: returns false for normal passing test output', () => {
  assert.equal(looksLikeNoTests('Tests: 5 passed, 5 total', ''), false);
});

test('looksLikeNoTests: returns false for normal failing test output', () => {
  assert.equal(looksLikeNoTests('Tests: 2 failed, 5 total', ''), false);
});

test('looksLikeNoTests: returns false for empty output', () => {
  assert.equal(looksLikeNoTests('', ''), false);
});

// ---------------------------------------------------------------------------
// extractCoveragePercent
// ---------------------------------------------------------------------------

test('extractCoveragePercent: parses Istanbul/c8 table format "All files | ... | 85.00 |"', () => {
  const stdout = `
------------|---------|----------|---------|---------|
File        | % Stmts | % Branch | % Funcs | % Lines |
------------|---------|----------|---------|---------|
All files   |   92.00 |    88.00 |   75.00 |   85.00 |
 src/foo.ts |   92.00 |    88.00 |   75.00 |   85.00 |
------------|---------|----------|---------|---------|
`;
  const result = extractCoveragePercent(stdout);
  assert.ok(result !== null, 'expected a coverage number to be extracted');
  assert.ok(result >= 0 && result <= 100);
});

test('extractCoveragePercent: parses Jest "Lines: 85.00%" format', () => {
  const stdout = `
Statements : 90.00% ( 63/70 )
Branches   : 80.00% ( 32/40 )
Functions  : 88.00% ( 22/25 )
Lines      : 85.00% ( 51/60 )
`;
  assert.equal(extractCoveragePercent(stdout), 85);
});

test('extractCoveragePercent: returns null when no coverage output', () => {
  assert.equal(extractCoveragePercent('✓ All tests passed'), null);
});

test('extractCoveragePercent: returns null for empty string', () => {
  assert.equal(extractCoveragePercent(''), null);
});

// ---------------------------------------------------------------------------
// classifyTestRun — testStatus
// ---------------------------------------------------------------------------

test('classifyTestRun: exitCode=0 → pass', () => {
  const r = classifyTestRun({ exitCode: 0, stdout: 'Tests: 5 passed', stderr: '' });
  assert.equal(r.testStatus, 'pass');
});

test('classifyTestRun: exitCode=1 → fail', () => {
  const r = classifyTestRun({ exitCode: 1, stdout: 'Tests: 2 failed', stderr: '' });
  assert.equal(r.testStatus, 'fail');
});

test('classifyTestRun: exitCode=127 (command not found) → fail', () => {
  const r = classifyTestRun({ exitCode: 127, stdout: '', stderr: 'jest: command not found' });
  assert.equal(r.testStatus, 'fail');
});

test('classifyTestRun: no tests found → testStatus=none', () => {
  const r = classifyTestRun({ exitCode: 0, stdout: 'no tests found', stderr: '' });
  assert.equal(r.testStatus, 'none');
});

test('classifyTestRun: no test files found → testStatus=none', () => {
  const r = classifyTestRun({ exitCode: 1, stdout: 'No test files found', stderr: '' });
  assert.equal(r.testStatus, 'none');
});

// ---------------------------------------------------------------------------
// classifyTestRun — coverage (no config → source none, threshold null, met null)
// ---------------------------------------------------------------------------

test('classifyTestRun: no coverageConfig → coverage.source=none, threshold=null, met=null', () => {
  const r = classifyTestRun({ exitCode: 0, stdout: 'Tests: 5 passed', stderr: '' });
  assert.equal(r.coverage.source, 'none');
  assert.equal(r.coverage.threshold, null);
  assert.equal(r.coverage.met, null);
});

test('classifyTestRun: empty coverageConfig → coverage.source=none', () => {
  const r = classifyTestRun({ exitCode: 0, stdout: 'Tests: 5 passed', stderr: '' }, '');
  assert.equal(r.coverage.source, 'none');
  assert.equal(r.coverage.threshold, null);
});

// ---------------------------------------------------------------------------
// classifyTestRun — coverage met when threshold parseable from output
// ---------------------------------------------------------------------------

test('classifyTestRun: coverage above threshold → met=true', () => {
  const coverageConfig = JSON.stringify({ coverageThreshold: { global: { lines: 80 } } });
  const stdout = 'Lines      : 85.00% ( 51/60 )';
  const r = classifyTestRun({ exitCode: 0, stdout, stderr: '' }, coverageConfig);
  assert.equal(r.coverage.source, 'repo-config');
  assert.equal(r.coverage.threshold, 80);
  assert.equal(r.coverage.met, true);
});

test('classifyTestRun: coverage below threshold → met=false', () => {
  const coverageConfig = JSON.stringify({ lines: 90 });
  const stdout = 'Lines      : 75.00% ( 45/60 )';
  const r = classifyTestRun({ exitCode: 0, stdout, stderr: '' }, coverageConfig);
  assert.equal(r.coverage.source, 'repo-config');
  assert.equal(r.coverage.threshold, 90);
  assert.equal(r.coverage.met, false);
});

test('classifyTestRun: threshold in config but no parseable coverage output → met=null', () => {
  const coverageConfig = JSON.stringify({ lines: 80 });
  const r = classifyTestRun(
    { exitCode: 0, stdout: '✓ all tests passed', stderr: '' },
    coverageConfig,
  );
  assert.equal(r.coverage.source, 'repo-config');
  assert.equal(r.coverage.threshold, 80);
  assert.equal(r.coverage.met, null);
});

// ---------------------------------------------------------------------------
// classifyTestRun — never returns a hard-coded coverage threshold
// ---------------------------------------------------------------------------

test('classifyTestRun: never fabricates threshold 80 from empty config', () => {
  const r = classifyTestRun({ exitCode: 0, stdout: '', stderr: '' }, '');
  assert.notEqual(r.coverage.threshold, 80);
  assert.equal(r.coverage.threshold, null);
});

test('classifyTestRun: never fabricates threshold 95 from empty config', () => {
  const r = classifyTestRun({ exitCode: 0, stdout: '', stderr: '' }, '');
  assert.notEqual(r.coverage.threshold, 95);
  assert.equal(r.coverage.threshold, null);
});

// ---------------------------------------------------------------------------
// classifyTestRun — rawOutput concatenation
// ---------------------------------------------------------------------------

test('classifyTestRun: rawOutput contains stdout + stderr', () => {
  const r = classifyTestRun({
    exitCode: 1,
    stdout: 'STDOUT_DATA',
    stderr: 'STDERR_DATA',
  });
  assert.ok(r.rawOutput.includes('STDOUT_DATA'));
  assert.ok(r.rawOutput.includes('STDERR_DATA'));
});
