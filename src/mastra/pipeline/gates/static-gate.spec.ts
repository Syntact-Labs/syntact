import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { runStaticGate, StaticGateVerdictSchema } from './static-gate.ts';

describe('runStaticGate', () => {
  // ── helper ──────────────────────────────────────────────────────────────────
  let tmpDir: string;

  function setup(): { docPath: string } {
    tmpDir = mkdtempSync(join(tmpdir(), 'static-gate-test-'));
    const docPath = join(tmpDir, 'task.md');
    return { docPath };
  }

  function teardown() {
    rmSync(tmpDir, { recursive: true, force: true });
  }

  // ── Test a: doc not found ──────────────────────────────────────────────────
  test('returns FAIL/doc-exists when document path does not exist', () => {
    const result = runStaticGate('/nonexistent/path/task.md', { requiredDocSections: [] });
    StaticGateVerdictSchema.parse(result); // confirms schema
    assert.equal(result.status, 'FAIL');
    assert.equal(result.failedCheck, 'doc-exists');
    assert.ok(result.actionableFeedback.length > 0);
    assert.ok(result.actionableFeedback.includes('/nonexistent/path/task.md'));
  });

  // ── Test b: missing section heading ───────────────────────────────────────
  test('returns FAIL/missing-section when required heading is absent', () => {
    const { docPath } = setup();
    writeFileSync(docPath, '## Overview\n\nsome content\n');
    const result = runStaticGate(docPath, { requiredDocSections: ['Implementation Record'] });
    StaticGateVerdictSchema.parse(result);
    assert.equal(result.status, 'FAIL');
    assert.equal(result.failedCheck, 'missing-section:Implementation Record');
    assert.ok(result.actionableFeedback.includes('Implementation Record'));
    teardown();
  });

  // ── Test c: missing required file ─────────────────────────────────────────
  test('returns FAIL/missing-file when required output file is absent', () => {
    const { docPath } = setup();
    writeFileSync(docPath, '## Overview\n\n## Implementation Record\n\n## Status\n');
    const missingFile = join(tmpDir, 'output.ts');
    const result = runStaticGate(docPath, {
      requiredDocSections: ['Overview', 'Implementation Record', 'Status'],
      requiredFiles: [missingFile],
    });
    StaticGateVerdictSchema.parse(result);
    assert.equal(result.status, 'FAIL');
    assert.equal(result.failedCheck, `missing-file:${missingFile}`);
    teardown();
  });

  // ── Test d: all constraints satisfied ─────────────────────────────────────
  test('returns PASS when all constraints are satisfied', () => {
    const { docPath } = setup();
    const outputFile = join(tmpDir, 'output.ts');
    writeFileSync(docPath, '## Overview\n\n## Implementation Record\n\n## Status\n');
    writeFileSync(outputFile, 'export const x = 1;\n');
    const result = runStaticGate(docPath, {
      requiredDocSections: ['Overview', 'Implementation Record', 'Status'],
      requiredFiles: [outputFile],
    });
    StaticGateVerdictSchema.parse(result);
    assert.equal(result.status, 'PASS');
    assert.equal(result.actionableFeedback, '');
    teardown();
  });

  // ── Test e: empty constraints → always PASS ───────────────────────────────
  test('returns PASS for any existing document when constraints are empty', () => {
    const { docPath } = setup();
    writeFileSync(docPath, 'completely empty content\n');
    const result = runStaticGate(docPath, { requiredDocSections: [] });
    StaticGateVerdictSchema.parse(result);
    assert.equal(result.status, 'PASS');
    teardown();
  });

  // ── Test f: case-insensitive heading match ────────────────────────────────
  test('heading match is case-insensitive', () => {
    const { docPath } = setup();
    writeFileSync(docPath, '## IMPLEMENTATION RECORD\n\nsome content\n');
    const result = runStaticGate(docPath, { requiredDocSections: ['implementation record'] });
    StaticGateVerdictSchema.parse(result);
    assert.equal(result.status, 'PASS');
    teardown();
  });
});
