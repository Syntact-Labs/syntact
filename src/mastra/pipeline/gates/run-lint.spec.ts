// Strip-types-safe imports only (no `@mastra/core`) — runs under `node --experimental-strip-types --test`.
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { extractLintCommand, classifyLintRun } from './run-lint.ts';

describe('extractLintCommand', () => {
  test('returns the lint script when present', () => {
    const pkg = JSON.stringify({ scripts: { lint: 'biome lint .' } });
    assert.equal(extractLintCommand(pkg), 'biome lint .');
  });

  test('trims surrounding whitespace', () => {
    const pkg = JSON.stringify({ scripts: { lint: '  eslint .  ' } });
    assert.equal(extractLintCommand(pkg), 'eslint .');
  });

  test('returns null when scripts.lint is absent', () => {
    const pkg = JSON.stringify({ scripts: { test: 'node --test', build: 'tsc' } });
    assert.equal(extractLintCommand(pkg), null);
  });

  test('returns null when there is no scripts object', () => {
    assert.equal(extractLintCommand(JSON.stringify({ name: 'x' })), null);
  });

  test('returns null for empty / whitespace input', () => {
    assert.equal(extractLintCommand(''), null);
    assert.equal(extractLintCommand('   '), null);
  });

  test('returns null for unparseable JSON (never throws)', () => {
    assert.equal(extractLintCommand('{ not json }'), null);
  });

  test('returns null when lint is non-string (e.g. an object)', () => {
    const pkg = JSON.stringify({ scripts: { lint: { run: 'x' } } });
    assert.equal(extractLintCommand(pkg), null);
  });

  test('returns null when lint is an empty string', () => {
    assert.equal(extractLintCommand(JSON.stringify({ scripts: { lint: '' } })), null);
  });
});

describe('classifyLintRun', () => {
  test('exit 0 → pass', () => {
    const r = classifyLintRun({ exitCode: 0, stdout: 'Checked 12 files', stderr: '' });
    assert.equal(r.lintStatus, 'pass');
  });

  test('non-zero exit → fail', () => {
    const r = classifyLintRun({ exitCode: 1, stdout: 'lint error in foo.ts', stderr: '' });
    assert.equal(r.lintStatus, 'fail');
  });

  test('rawOutput combines and trims stdout + stderr', () => {
    const r = classifyLintRun({ exitCode: 1, stdout: 'OUT', stderr: 'ERR' });
    assert.equal(r.rawOutput, 'OUT\nERR');
  });
});
